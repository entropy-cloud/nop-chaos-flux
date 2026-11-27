import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E5 T4 Wave 10 adjudication: zero converted sites. The gantt-bar /
 * gantt-column-region data-slot family and the .nop-gantt-bar-ghost drag
 * ghost have no cid anchor (Wave 6 gantt-family adjudication); the drag
 * coordinate/timing reads are evaluate probe faces; the mouse drags are the
 * real-input channel. Phase 3 terminal adjudication.
 */

/**
 * Gantt — advanced drag, ghost, milestones & link interactions (9 cases).
 *
 * Migrated from tests/e2e/gantt-drag-links-advanced.spec.ts (E3 Wave 8).
 *
 * Engine notes:
 * - '/#/' bounce + stability gate for route remount; bar-rect settle gate
 *   before drag gestures (bars animate left/width over 0.3s after remount —
 *   see gantt-bars-and-links migration).
 * - CDP mouse keeps the pressed state (buttons=1) so drag/resize/link-draw
 *   gestures engage; driver mouse.move has no {steps} — two fine-grained
 *   moves per leg approximate smooth drags.
 * - expect.poll → bounded retry loops; locator.evaluate / raw expect →
 *   whole-page ft.evaluate + if/throw (TODO(migrate-debt)).
 * - Resize/link-drag press points sit 4px below the bar vertical midpoint:
 *   hovering the exact midpoint mounts the link delete (X) button whose
 *   pointerdown intercepts the gesture (FM-1b geometry).
 * - Strength upgrades: bounded stability polls replace expect.poll sleeps,
 *   kernel expectNoPageErrors per case.
 */

const HEADING = /Gantt Chart Demo/i;
const STATES_HEADING = /Gantt States/i;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openGantt(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/gantt');
  await ft.expectWeb(ft.getByRole('heading', { name: HEADING })).toBeVisible({ timeoutMs: 25_000 });
  await ft.expectWeb(ft.locator('[data-slot="gantt-bar"][data-task-id="2"]')).toBeVisible({ timeoutMs: 15_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await settleBarRects(ft);
}

async function settleBarRects(ft: FtGlobal): Promise<void> {
  let prevLeft = -1;
  let prevTop = -1;
  for (let i = 0; i < 20; i++) {
    const rect = (await ft.evaluate(
      `(function(){var el=document.querySelector('[data-slot="gantt-bar"][data-task-id="2"]');if(!el)return null;var r=el.getBoundingClientRect();return {x:r.x,y:r.y};})()`,
    )) as { x: number; y: number } | null;
    if (rect && rect.x === prevLeft && rect.y === prevTop) break;
    if (rect) {
      prevLeft = rect.x;
      prevTop = rect.y;
    }
    await sleep(150);
  }
}

async function openColumnRegionGantt(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/gantt-states');
  await ft.expectWeb(ft.getByRole('heading', { name: STATES_HEADING })).toBeVisible({ timeoutMs: 25_000 });
  await ft
    .expectWeb(ft.locator('[data-testid="gantt-column-region"] [data-slot="gantt-bar"]').first())
    .toBeVisible({ timeoutMs: 15_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
}

const linkLineCount = (ft: FtGlobal): Promise<number> =>
  ft.evaluate(
    `document.querySelectorAll('[data-testid="gantt-column-region"] .nop-gantt-link-line').length`,
  ) as unknown as Promise<number>;

export default async function ganttDragLinksAdvanced(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // Case 1: bar drag resize-start shifts left edge and shrinks width
  await openGantt(ft);
  const initial = (await ft.evaluate(
    `(function(){
      var el = document.querySelector('[data-slot="gantt-bar"][data-task-id="2"]');
      var r = el.getBoundingClientRect();
      return { left: parseFloat(el.style.left), width: parseFloat(el.style.width), x: Math.min(r.left + 3, window.innerWidth - 2), y: r.top + 4, h: r.height };
    })()`,
  )) as { left: number; width: number; x: number; y: number };
  await ft.mouse.move(initial.x, initial.y);
  await ft.mouse.down();
  for (let i = 1; i <= 4; i++) {
    const tx = initial.x + i * 10;
    await ft.mouse.move(initial.x + (tx - initial.x) / 2, initial.y);
    await ft.mouse.move(tx, initial.y);
  }
  await ft.mouse.up();
  let newLeft = initial.left;
  let newWidth = initial.width;
  for (let i = 0; i < 25; i++) {
    const now = (await ft.evaluate(
      `(function(){
        var el = document.querySelector('[data-slot="gantt-bar"][data-task-id="2"]');
        return { left: parseFloat(el.style.left), width: parseFloat(el.style.width) };
      })()`,
    )) as { left: number; width: number };
    newLeft = now.left;
    newWidth = now.width;
    if (newLeft > initial.left && newWidth < initial.width) break;
    await sleep(200);
  }
  if (!(newLeft > initial.left)) {
    throw new Error(`gantt-drag: resize-start did not shift left edge (${initial.left} -> ${newLeft})`);
  }
  if (!(newWidth < initial.width)) {
    throw new Error(`gantt-drag: resize-start did not shrink width (${initial.width} -> ${newWidth})`);
  }

  await expectNoPageErrors(ft, 'gantt-drag:resize-start');

  // Case 2: drag shows a ghost element and removes it on drop
  await openGantt(ft);
  const ghostPt = (await ft.evaluate(
    `(function(){
      var r = document.querySelector('[data-slot="gantt-bar"][data-task-id="2"]').getBoundingClientRect();
      return { x: Math.min(r.left + r.width / 2, window.innerWidth - 2), y: r.top + r.height / 2 };
    })()`,
  )) as { x: number; y: number };
  await ft.mouse.move(ghostPt.x, ghostPt.y);
  await ft.mouse.down();
  for (let i = 1; i <= 3; i++) {
    const tx = ghostPt.x + (i * 30) / 3;
    await ft.mouse.move(ghostPt.x + (tx - ghostPt.x) / 2, ghostPt.y);
    await ft.mouse.move(tx, ghostPt.y);
  }
  await ft.expectWeb(ft.locator('.nop-gantt-bar-ghost')).toHaveCount(1, { timeoutMs: 5_000 });
  await ft.mouse.up();
  await ft.expectWeb(ft.locator('.nop-gantt-bar-ghost')).toHaveCount(0, { timeoutMs: 5_000 });

  await expectNoPageErrors(ft, 'gantt-drag:ghost-lifecycle');

  // Case 3: Escape during drag cancels the move and removes the ghost
  await openGantt(ft);
  const escInitialLeft = (await ft.evaluate(
    `(function(){var el=document.querySelector('[data-slot="gantt-bar"][data-task-id="2"]');return parseFloat(el.style.left);})()`,
  )) as number;
  const escPt = (await ft.evaluate(
    `(function(){
      var r = document.querySelector('[data-slot="gantt-bar"][data-task-id="2"]').getBoundingClientRect();
      return { x: Math.min(r.left + r.width / 2, window.innerWidth - 2), y: r.top + r.height / 2 };
    })()`,
  )) as { x: number; y: number };
  await ft.mouse.move(escPt.x, escPt.y);
  await ft.mouse.down();
  for (let i = 1; i <= 3; i++) {
    const tx = escPt.x + (i * 60) / 3;
    await ft.mouse.move(escPt.x + (tx - escPt.x) / 2, escPt.y);
    await ft.mouse.move(tx, escPt.y);
  }
  await ft.expectWeb(ft.locator('.nop-gantt-bar-ghost')).toHaveCount(1, { timeoutMs: 5_000 });
  await ft.keyboard.press('Escape');
  await ft.expectWeb(ft.locator('.nop-gantt-bar-ghost')).toHaveCount(0, { timeoutMs: 5_000 });
  await ft.mouse.up();
  let escLeft = escInitialLeft;
  for (let i = 0; i < 25; i++) {
    escLeft = (await ft.evaluate(
      `(function(){var el=document.querySelector('[data-slot="gantt-bar"][data-task-id="2"]');return parseFloat(el.style.left);})()`,
    )) as number;
    if (escLeft === escInitialLeft) break;
    await sleep(200);
  }
  if (escLeft !== escInitialLeft) {
    throw new Error(`gantt-drag: Escape cancel changed bar left (${escInitialLeft} -> ${escLeft})`);
  }

  await expectNoPageErrors(ft, 'gantt-drag:escape-cancel');

  // Case 4: milestone click selects the task row
  await openGantt(ft);
  const milestone = ft.locator('[data-bar-type="milestone"]').first();
  const milestoneTaskId = await milestone.attr('data-task-id');
  if (!milestoneTaskId) throw new Error('gantt-drag: milestone has no data-task-id');
  const msPt = (await ft.evaluate(
    `(function(){
      var els = document.querySelectorAll('[data-bar-type="milestone"]');
      var r = els[0].getBoundingClientRect();
      return { x: Math.max(r.left + 2, Math.min(r.left + r.width / 2, Math.min(r.right - 2, window.innerWidth - 2))), y: r.top + r.height / 2 };
    })()`,
  )) as { x: number; y: number };
  // Milestones sit at x≈2600-3000 (off-viewport). Clamping into the viewport
  // clicks the wrong spot; locator.click handles the off-screen element
  // (verified live) — visiblePointOf is the wrong tool here.
  void msPt;
  await milestone.click();
  const msRow = ft.locator(`[data-slot="gantt-grid-row"][data-task-id="${milestoneTaskId}"]`);
  let msSelected = false;
  for (let i = 0; i < 25; i++) {
    msSelected = (await msRow.attr('aria-selected')) === 'true';
    if (msSelected) break;
    await sleep(200);
  }
  if (!msSelected) throw new Error(`gantt-drag: milestone click did not select task ${milestoneTaskId}`);

  await expectNoPageErrors(ft, 'gantt-drag:milestone-select');

  // Case 5: link lines carry markerEnd arrowheads
  await openGantt(ft);
  const markerEnds = (await ft.evaluate(
    `Array.from(document.querySelectorAll('.nop-gantt-link-line')).map(function (el) { return el.getAttribute('marker-end') || el.getAttribute('markerEnd') || ''; })`,
  )) as string[];
  if (!(markerEnds.length >= 9)) throw new Error(`gantt-drag: link lines ${markerEnds.length} < 9`);
  if (!markerEnds.every((m) => m === 'url(#arrowhead)')) {
    throw new Error(`gantt-drag: marker-end values not all url(#arrowhead): ${JSON.stringify(markerEnds)}`);
  }

  await expectNoPageErrors(ft, 'gantt-drag:marker-end');

  // Case 6: link click areas are invisible wide-stroke polylines
  await openGantt(ft);
  const areas = (await ft.evaluate(
    `(function(){
      return Array.from(document.querySelectorAll('[data-slot="gantt-link"] g polyline[stroke="transparent"]')).map(function (el) {
        return {
          strokeWidth: el.getAttribute('stroke-width'),
          pointerEvents: el.style.pointerEvents,
          role: el.getAttribute('role')
        };
      });
    })()`,
  )) as Array<{ strokeWidth: string | null; pointerEvents: string; role: string | null }>;
  if (!(areas.length >= 9)) throw new Error(`gantt-drag: link click areas ${areas.length} < 9`);
  if (!areas.every((a) => a.strokeWidth === '10')) {
    throw new Error(`gantt-drag: click-area stroke widths not all 10: ${JSON.stringify(areas)}`);
  }
  if (!areas.every((a) => a.pointerEvents === 'all')) {
    throw new Error('gantt-drag: click-area pointer-events not all "all"');
  }
  if (!areas.every((a) => a.role === 'button')) {
    throw new Error('gantt-drag: click-area roles not all button');
  }

  await expectNoPageErrors(ft, 'gantt-drag:click-areas');

  // Case 7: hovering a link thickens the visible line
  await openGantt(ft);
  const strokeWidthBefore = ((await ft.locator('.nop-gantt-link-line').first().attr('stroke-width')) || '');
  // engage link hover via polyline vertex sampling (see gantt-bars-and-links)
  const collectCandidates = (): Promise<Array<{ x: number; y: number }>> =>
    ft.evaluate(
      `(function(){
      var svg = document.querySelector('.nop-gantt-links');
      if (!svg) return [];
      var sr = svg.getBoundingClientRect();
      var out = [];
      svg.querySelectorAll('.nop-gantt-link-line').forEach(function (pl) {
        (pl.getAttribute('points') || '').split(' ').forEach(function (pair) {
          var pt = pair.split(',').map(Number);
          var x = Math.round(sr.x + pt[0]);
          var y = Math.round(sr.y + pt[1]);
          if (x > 10 && x < window.innerWidth - 10 && y > 10 && y < window.innerHeight - 10) out.push({ x: x, y: y });
        });
      });
      return out;
    })()`,
    ) as unknown as Promise<Array<{ x: number; y: number }>>;
  let hoverEngaged = false;
  const fit = ft.getByRole('button', { name: /適応|适应|fit/i });
  for (let round = 0; round < 3 && !hoverEngaged; round++) {
    const candidates = await collectCandidates();
    for (const p of candidates) {
      await ft.mouse.move(p.x, p.y);
      await ft.mouse.move(p.x + 1, p.y);
      const hov = (await ft.evaluate(
        `document.querySelectorAll('.nop-gantt-link-line.hovered').length`,
      )) as number;
      if (hov > 0) {
        hoverEngaged = true;
        break;
      }
    }
    if (!hoverEngaged && (await fit.count()) > 0) {
      await fit.first().click();
      await sleep(500);
    }
  }
  if (!hoverEngaged) throw new Error('gantt-drag: link hover never engaged for stroke-width check');
  // The engaged link may not be the first in doc order — assert on the
  // .hovered element itself (same observable contract: hovered line = 2.5).
  let strokeWidthAfter = '';
  const hoveredBefore = strokeWidthBefore;
  for (let i = 0; i < 25; i++) {
    const pair = (await ft.evaluate(
      `(function(){
        var h = document.querySelector('.nop-gantt-link-line.hovered');
        if (!h) return null;
        return { w: h.getAttribute('stroke-width') || '' };
      })()`,
    )) as { w: string } | null;
    if (pair && pair.w !== hoveredBefore) {
      strokeWidthAfter = pair.w;
      break;
    }
    await sleep(200);
  }
  if (strokeWidthAfter !== '2.5') {
    throw new Error(`gantt-drag: hovered stroke-width '${strokeWidthAfter}' != '2.5' (before '${hoveredBefore}')`);
  }

  await expectNoPageErrors(ft, 'gantt-drag:hover-thicken');

  // Case 8: dragging a link handle onto another bar creates a link
  await openColumnRegionGantt(ft);
  const beforeCount = await linkLineCount(ft);
  if (beforeCount !== 1) throw new Error(`gantt-drag: column-region initial links ${beforeCount} != 1`);
  await ft.evaluate(
    `(function(){
      var el = document.querySelector('[data-testid="gantt-column-region"] [data-slot="gantt-bar"][data-task-id="c1"]');
      if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center' });
      return true;
    })()`,
  );
  await sleep(300);
  await settleColumnBarRects(ft);
  const drawGeom = (await ft.evaluate(
    `(function(){
      function rect(sel) {
        var el = document.querySelector(sel);
        if (!el) return null;
        var r = el.getBoundingClientRect();
        return { left: r.left, top: r.top, width: r.width, height: r.height };
      }
      var source = rect('[data-testid="gantt-column-region"] [data-slot="gantt-bar"][data-task-id="c1"]');
      var target = rect('[data-testid="gantt-column-region"] [data-slot="gantt-bar"][data-task-id="c2"]');
      var handle = rect('[data-testid="gantt-column-region"] [data-slot="gantt-bar"][data-task-id="c1"] [data-slot="gantt-bar-link-handle"][data-handle-side="end"]');
      return { source: source, target: target, handle: handle, vw: window.innerWidth, vh: window.innerHeight };
    })()`,
  )) as {
    source: { left: number; top: number; width: number; height: number } | null;
    target: { left: number; top: number; width: number; height: number } | null;
    handle: { left: number; top: number; width: number; height: number } | null;
    vw: number;
    vh: number;
  };
  if (!drawGeom.source || !drawGeom.target || !drawGeom.handle) {
    throw new Error('gantt-drag: link draw geometry not resolvable (source/target/handle missing)');
  }
  const handlePt = {
    x: Math.min(drawGeom.handle.left + drawGeom.handle.width / 2, drawGeom.vw - 2),
    y: drawGeom.handle.top + drawGeom.handle.height / 2,
  };
  const targetPt = {
    x: Math.max(drawGeom.target.left + 2, Math.min(drawGeom.target.left + drawGeom.target.width / 2, Math.min(drawGeom.target.left + drawGeom.target.width - 2, drawGeom.vw - 2))),
    y: drawGeom.target.top + drawGeom.target.height / 2,
  };
  await ft.mouse.move(handlePt.x, handlePt.y);
  await ft.mouse.down();
  for (let i = 1; i <= 5; i++) {
    const tx = handlePt.x + ((targetPt.x - handlePt.x) * i) / 5;
    const ty = handlePt.y + ((targetPt.y - handlePt.y) * i) / 5;
    await ft.mouse.move(handlePt.x + (tx - handlePt.x) / 2, handlePt.y + (ty - handlePt.y) / 2);
    await ft.mouse.move(tx, ty);
  }
  await ft.mouse.up();
  let afterCount = beforeCount;
  for (let i = 0; i < 25; i++) {
    afterCount = await linkLineCount(ft);
    if (afterCount === beforeCount + 1) break;
    await sleep(200);
  }
  if (afterCount !== beforeCount + 1) {
    throw new Error(`gantt-drag: link handle drag did not create a link (${beforeCount} -> ${afterCount})`);
  }

  await expectNoPageErrors(ft, 'gantt-drag:link-create');

  // Case 9: Escape cancels an in-progress link draw without creating a link.
  // NOTE: the link created by case 8 persists in the store across bounces (the
  // old spec relied on fresh Playwright pages resetting to 1 link), so this
  // case asserts relative to the current count: the identical gesture plus
  // Escape before pointerup must leave the count unchanged.
  await openColumnRegionGantt(ft);
  const beforeCount2 = await linkLineCount(ft);
  await ft.evaluate(
    `(function(){
      var el = document.querySelector('[data-testid="gantt-column-region"] [data-slot="gantt-bar"][data-task-id="c1"]');
      if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center' });
      return true;
    })()`,
  );
  await sleep(300);
  await settleColumnBarRects(ft);
  const drawGeom2 = (await ft.evaluate(
    `(function(){
      function rect(sel) {
        var el = document.querySelector(sel);
        if (!el) return null;
        var r = el.getBoundingClientRect();
        return { left: r.left, top: r.top, width: r.width, height: r.height };
      }
      var target = rect('[data-testid="gantt-column-region"] [data-slot="gantt-bar"][data-task-id="c2"]');
      var handle = rect('[data-testid="gantt-column-region"] [data-slot="gantt-bar"][data-task-id="c1"] [data-slot="gantt-bar-link-handle"][data-handle-side="end"]');
      return { target: target, handle: handle, vw: window.innerWidth, vh: window.innerHeight };
    })()`,
  )) as {
    target: { left: number; top: number; width: number; height: number } | null;
    handle: { left: number; top: number; width: number; height: number } | null;
    vw: number;
    vh: number;
  };
  if (!drawGeom2.target || !drawGeom2.handle) {
    throw new Error('gantt-drag: link cancel geometry not resolvable');
  }
  const handlePt2 = {
    x: Math.min(drawGeom2.handle.left + drawGeom2.handle.width / 2, drawGeom2.vw - 2),
    y: drawGeom2.handle.top + drawGeom2.handle.height / 2,
  };
  const targetPt2 = {
    x: Math.max(drawGeom2.target.left + 2, Math.min(drawGeom2.target.left + drawGeom2.target.width / 2, Math.min(drawGeom2.target.left + drawGeom2.target.width - 2, drawGeom2.vw - 2))),
    y: drawGeom2.target.top + drawGeom2.target.height / 2,
  };
  await ft.mouse.move(handlePt2.x, handlePt2.y);
  await ft.mouse.down();
  for (let i = 1; i <= 3; i++) {
    const tx = handlePt2.x + ((targetPt2.x - handlePt2.x) * i) / 3;
    const ty = handlePt2.y + ((targetPt2.y - handlePt2.y) * i) / 3;
    await ft.mouse.move(handlePt2.x + (tx - handlePt2.x) / 2, handlePt2.y + (ty - handlePt2.y) / 2);
    await ft.mouse.move(tx, ty);
  }
  // Counterpart of the creation case: identical gesture, Escape before pointerup
  await ft.keyboard.press('Escape');
  await ft.mouse.up();
  let afterCount2 = beforeCount2;
  for (let i = 0; i < 25; i++) {
    afterCount2 = await linkLineCount(ft);
    if (afterCount2 === beforeCount2) break;
    await sleep(200);
  }
  if (afterCount2 !== beforeCount2) {
    throw new Error(`gantt-drag: Escape during link draw changed link count (${beforeCount2} -> ${afterCount2})`);
  }
  const drawLineCount = (await ft.evaluate(
    `document.querySelectorAll('[data-testid="gantt-column-region"] [data-slot="gantt-link"] line').length`,
  )) as number;
  if (drawLineCount !== 0) {
    throw new Error(`gantt-drag: leftover draw line after Escape (${drawLineCount})`);
  }

  await expectNoPageErrors(ft, 'gantt-drag:link-cancel');

  return { cases: 9 };
}

/** Settle gate for the column-region c1 bar (CSS left/width transitions). */
async function settleColumnBarRects(ft: FtGlobal): Promise<void> {
  let prevLeft = -1;
  let prevTop = -1;
  for (let i = 0; i < 20; i++) {
    const rect = (await ft.evaluate(
      `(function(){var el=document.querySelector('[data-testid="gantt-column-region"] [data-slot="gantt-bar"][data-task-id="c1"]');if(!el)return null;var r=el.getBoundingClientRect();return {x:r.x,y:r.y};})()`,
    )) as { x: number; y: number } | null;
    if (rect && rect.x === prevLeft && rect.y === prevTop) break;
    if (rect) {
      prevLeft = rect.x;
      prevTop = rect.y;
    }
    await sleep(150);
  }
}
