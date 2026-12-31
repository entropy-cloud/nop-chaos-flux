import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E5 T4 Wave 11 adjudication: zero converted sites. The data-slot gantt
 * family has no cid anchor (Wave 6 gantt-family adjudication); the
 * aria-expanded/aria-label gates are a11y semantic faces; the evaluate sites
 * are geometry probe faces. Phase 3 terminal adjudication.
 */

/**
 * Gantt Demo — Foundation, Toolbar, Grid & Tree (17 cases).
 *
 * Migrated from tests/e2e/gantt-demo.spec.ts (E3 Wave 8).
 *
 * Engine notes:
 * - Route remount via '/#/' bounce + stability gate (fresh Playwright page per
 *   old test). The store persists across bounces, so the zoom level is
 *   deterministically reset to week before zoom-sensitive cases (same helper
 *   pattern as gantt-coverage-gaps).
 * - expect.poll → bounded retry loops; raw expect → if/throw on
 *   evaluate/locator reads; page.evaluate(fn) → whole-page JS strings
 *   (TODO(migrate-debt): no locator.evaluate / typed-arg evaluate in driver).
 * - toMatch regex → evaluate read + JS regex test.
 * - Keyboard interactions (splitter resize) focus via evaluate (no
 *   Locator.focus in driver).
 * - Strength upgrades: stability gating on scroll-sync and zoom transitions,
 *   kernel expectNoPageErrors per case.
 */

const HEADING = /Gantt Chart Demo/i;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openGantt(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/gantt');
  await ft.expectWeb(ft.getByRole('heading', { name: HEADING })).toBeVisible({ timeoutMs: 25_000 });
  await ft.expectWeb(ft.locator('[data-slot="gantt-bar"]').first()).toBeVisible({ timeoutMs: 15_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
}

const scaleLabels = (ft: FtGlobal): Promise<string[]> =>
  ft.evaluate(
    `Array.from(document.querySelectorAll('[data-slot="gantt-scale-cell"]')).map(function (el) { return (el.textContent || '').trim(); })`,
  ) as unknown as Promise<string[]>;

/** Walk the zoom ladder back to week (W\d+ top labels). Ladder probed
 * 2026-11-20: month ↔ week ↔ day (day level = 2 rows with day-of-month top
 * labels; zoom-out button is a no-op at day, zoom-in a no-op at month). */
async function resetZoomToWeek(ft: FtGlobal): Promise<void> {
  const atWeek = async (): Promise<boolean> => {
    const labels = await scaleLabels(ft);
    return labels.length > 0 && /^W\d+$/.test(labels[0]);
  };
  const zoomOut = ft.locator('[data-slot="gantt-toolbar"] button').nth(0);
  const zoomIn = ft.locator('[data-slot="gantt-toolbar"] button').nth(1);
  for (let i = 0; i < 5 && !(await atWeek()); i++) {
    const labels = await scaleLabels(ft);
    if (/^\d{1,2}$/.test(labels[0] || '')) {
      await zoomIn.click();
    } else {
      await zoomOut.click();
    }
    await sleep(400);
  }
  if (!(await atWeek())) throw new Error('gantt-demo: could not reset zoom to week level');
}

async function rowTexts(ft: FtGlobal): Promise<string[]> {
  return ft.evaluate(
    `Array.from(document.querySelectorAll('[data-slot="gantt-grid-row"]')).map(function (el) { return el.textContent || ''; })`,
  ) as unknown as Promise<string[]>;
}

async function dblclickRowIntoEdit(ft: FtGlobal): Promise<void> {
  await ft.locator('[data-slot="gantt-grid-row"]').nth(1).dblclick();
  const input = ft.locator('[data-slot="gantt-grid"] input');
  let visible = false;
  for (let i = 0; i < 15; i++) {
    visible = await input.isVisible();
    if (visible) return;
    await sleep(200);
  }
  throw new Error('gantt-demo: inline edit input did not appear after row dblclick');
}

export default async function ganttDemo(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // Case 1: root container and aria live region
  await openGantt(ft);
  await ft.expectWeb(ft.locator('[data-slot="gantt"]')).toBeVisible({ timeoutMs: 10_000 });
  const liveText = ((await ft
    .locator('[data-slot="gantt-visible-count-announcement"]')
    .text()) || '');
  if (!/\d+/.test(liveText) || !/(tasks? visible|个任务可见)/.test(liveText)) {
    throw new Error(`gantt-demo: live region text '${liveText}' lacks visible-count announcement`);
  }

  await expectNoPageErrors(ft, 'gantt-demo:live-region');

  // Case 2: root container has task bars visible with specific count
  await openGantt(ft);
  const barCount = await ft.locator('[data-slot="gantt-bar"]').count();
  if (!(barCount >= 8)) throw new Error(`gantt-demo: bar count ${barCount} < 8`);
  const barPos = (await ft.evaluate(
    `(function(){
      var el = document.querySelector('[data-slot="gantt-bar"]');
      return { left: parseFloat(el.style.left), top: parseFloat(el.style.top) };
    })()`,
  )) as { left: number; top: number };
  if (isNaN(barPos.left) || isNaN(barPos.top)) {
    throw new Error(`gantt-demo: first bar position NaN ${JSON.stringify(barPos)}`);
  }

  await expectNoPageErrors(ft, 'gantt-demo:bars');

  // Case 3: all toolbar buttons render
  await openGantt(ft);
  await ft.expectWeb(ft.locator('[data-slot="gantt-toolbar"]')).toBeVisible({ timeoutMs: 10_000 });
  const buttons = ft.locator('[data-slot="gantt-toolbar"] button');
  // toolbar grew to 6 buttons when undo/redo were added to the header
  // (gantt-header.tsx: zoomOut/zoomIn/zoomFit/today/undo/redo; undo/redo
  // appended last so nth(0)/nth(1) assertions below stay stable).
  await ft.expectWeb(buttons).toHaveCount(6);
  await ft.expectWeb(buttons.nth(0)).toHaveAttribute('aria-label', '缩小');
  await ft.expectWeb(buttons.nth(1)).toHaveAttribute('aria-label', '放大');

  await expectNoPageErrors(ft, 'gantt-demo:toolbar');

  // Case 4: zoom out changes scale header (zoom reset first — store persists)
  await openGantt(ft);
  await resetZoomToWeek(ft);
  const before = await scaleLabels(ft);
  if (!(before.length > 0)) throw new Error('gantt-demo: no scale labels before zoom out');
  await ft.locator('[data-slot="gantt-toolbar"] button').first().click();
  let after = before;
  for (let i = 0; i < 25; i++) {
    after = await scaleLabels(ft);
    if (after.join(' ') !== before.join(' ')) break;
    await sleep(200);
  }
  if (after.join(' ') === before.join(' ')) {
    throw new Error('gantt-demo: zoom-out did not change scale header labels');
  }

  await expectNoPageErrors(ft, 'gantt-demo:zoom-out');

  // Case 5: zoom in then zoom to fit
  await openGantt(ft);
  await resetZoomToWeek(ft);
  const labelsBefore = await scaleLabels(ft);
  await ft.locator('[data-slot="gantt-toolbar"] button').nth(1).click();
  let labelsAfterZoom = labelsBefore;
  for (let i = 0; i < 25; i++) {
    labelsAfterZoom = await scaleLabels(ft);
    if (labelsAfterZoom.join(' ') !== labelsBefore.join(' ')) break;
    await sleep(200);
  }
  if (labelsAfterZoom.join(' ') === labelsBefore.join(' ')) {
    throw new Error('gantt-demo: zoom-in did not change scale header labels');
  }
  await ft.locator('[data-slot="gantt-toolbar"] button').nth(2).click();
  let fitCells = 0;
  for (let i = 0; i < 25; i++) {
    fitCells = await ft.locator('[data-slot="gantt-scale-cell"]').count();
    if (fitCells > 0) break;
    await sleep(200);
  }
  if (!(fitCells > 0)) throw new Error('gantt-demo: zoom-to-fit left no scale cells');

  await expectNoPageErrors(ft, 'gantt-demo:zoom-fit');

  // Case 6: grid header cells render with correct column labels
  await openGantt(ft);
  await ft.expectWeb(ft.locator('[data-slot="gantt-grid-header-cell"]')).toHaveCount(5);
  const headerLabels = (await ft.evaluate(
    `Array.from(document.querySelectorAll('[data-slot="gantt-grid-header-cell"]')).map(function (el) { return el.textContent || ''; }).join(' ')`,
  )) as string;
  for (const label of ['Task Name', 'Start', 'End', 'Days', 'Dependencies']) {
    if (!headerLabels.includes(label)) {
      throw new Error(`gantt-demo: grid header lacks '${label}' in '${headerLabels}'`);
    }
  }

  await expectNoPageErrors(ft, 'gantt-demo:grid-header');

  // Case 7: grid rows render with correct data attributes
  await openGantt(ft);
  const rows = ft.locator('[data-slot="gantt-grid-row"]');
  await ft.expectWeb(rows.first()).toBeVisible({ timeoutMs: 10_000 });
  const rowCount = await rows.count();
  if (!(rowCount >= 6)) throw new Error(`gantt-demo: row count ${rowCount} < 6`);
  const firstRow = rows.first();
  for (const attr of ['data-task-id', 'data-depth', 'aria-level', 'aria-setsize', 'aria-posinset']) {
    await ft.expectWeb(firstRow).toHaveAttribute(attr);
  }
  await ft.expectWeb(firstRow).toHaveAttribute('role', 'row');

  await expectNoPageErrors(ft, 'gantt-demo:grid-rows');

  // Case 8: task names visible in grid rows (before any inline edit mutations)
  await openGantt(ft);
  const texts8 = await rowTexts(ft);
  const all8 = texts8.join(' ');
  for (const name of ['Project Alpha', 'Requirements', 'Design', 'Project Beta', 'Research']) {
    if (!all8.includes(name)) throw new Error(`gantt-demo: grid rows lack '${name}'`);
  }

  await expectNoPageErrors(ft, 'gantt-demo:task-names');

  // Case 9: expand-collapse toggle buttons visible on parent rows
  await openGantt(ft);
  const toggleCount = await ft.locator('[aria-expanded]').count();
  if (!(toggleCount >= 2)) throw new Error(`gantt-demo: toggle buttons ${toggleCount} < 2`);

  await expectNoPageErrors(ft, 'gantt-demo:toggle-buttons');

  // Case 10: collapsing a project hides its children then expanding shows them
  await openGantt(ft);
  const initialCount = await ft.locator('[data-slot="gantt-grid-row"]').count();
  if (!(initialCount > 4)) throw new Error(`gantt-demo: initial row count ${initialCount} <= 4`);
  const initialExpanded = await ft.locator('[aria-expanded="true"]').count();
  if (!(initialExpanded >= 1)) throw new Error('gantt-demo: no expanded parent rows');
  const firstTaskId = (await ft.evaluate(
    `(function(){
      var btn = document.querySelector('[aria-expanded="true"]');
      if (!btn) return '';
      var row = btn.closest('[data-slot="gantt-grid-row"]');
      return row ? row.getAttribute('data-task-id') || '' : '';
    })()`,
  )) as string;
  if (!firstTaskId) throw new Error('gantt-demo: expanded row has no data-task-id');

  await ft.evaluate(
    `(function(){
      var btn = document.querySelector('[aria-expanded="true"]');
      if (btn) (btn).click();
      return true;
    })()`,
  );
  let collapsedCount = initialCount;
  for (let i = 0; i < 25; i++) {
    collapsedCount = await ft.locator('[data-slot="gantt-grid-row"]').count();
    if (collapsedCount < initialCount) break;
    await sleep(200);
  }
  if (!(collapsedCount < initialCount)) {
    throw new Error(`gantt-demo: collapse did not reduce rows (${initialCount} -> ${collapsedCount})`);
  }
  const toggledRow = ft.locator(`[data-slot="gantt-grid-row"][data-task-id="${firstTaskId}"]`);
  await ft.expectWeb(toggledRow.locator('button')).toHaveAttribute('aria-expanded', 'false', { timeoutMs: 3_000 });
  await toggledRow.locator('button').click();
  let restoredCount = collapsedCount;
  for (let i = 0; i < 25; i++) {
    restoredCount = await ft.locator('[data-slot="gantt-grid-row"]').count();
    if (restoredCount === initialCount) break;
    await sleep(200);
  }
  if (restoredCount !== initialCount) {
    throw new Error(`gantt-demo: expand did not restore rows (${collapsedCount} -> ${restoredCount}, want ${initialCount})`);
  }

  await expectNoPageErrors(ft, 'gantt-demo:collapse-expand');

  // Case 11: row selection highlights the row
  await openGantt(ft);
  const row0 = ft.locator('[data-slot="gantt-grid-row"]').nth(0);
  await row0.click();
  let selected = false;
  for (let i = 0; i < 25; i++) {
    selected = (await row0.attr('aria-selected')) === 'true';
    if (selected) break;
    await sleep(200);
  }
  if (!selected) throw new Error('gantt-demo: row click did not select the row');

  await expectNoPageErrors(ft, 'gantt-demo:row-selection');

  // Case 12: double-clicking text cell enters inline edit mode
  await openGantt(ft);
  await dblclickRowIntoEdit(ft);
  const input12 = ft.locator('[data-slot="gantt-grid"] input');
  await input12.press('Escape');
  await ft.expectWeb(input12).not.toBeVisible({ timeoutMs: 3_000 });

  await expectNoPageErrors(ft, 'gantt-demo:dblclick-edit');

  // Case 13: inline edit commit via Enter updates task text
  await openGantt(ft);
  await dblclickRowIntoEdit(ft);
  const input13 = ft.locator('[data-slot="gantt-grid"] input');
  await input13.fill('Updated Task');
  await input13.press('Enter');
  await ft.expectWeb(input13).not.toBeVisible({ timeoutMs: 3_000 });
  let hasUpdated = false;
  for (let i = 0; i < 25; i++) {
    hasUpdated = (await rowTexts(ft)).some((t) => t.includes('Updated Task'));
    if (hasUpdated) break;
    await sleep(200);
  }
  if (!hasUpdated) throw new Error('gantt-demo: Enter commit did not update task text');

  await expectNoPageErrors(ft, 'gantt-demo:enter-commit');

  // Case 14: inline edit cancel via Escape restores original
  await openGantt(ft);
  await dblclickRowIntoEdit(ft);
  const input14 = ft.locator('[data-slot="gantt-grid"] input');
  await input14.fill('Modified');
  await input14.press('Escape');
  await ft.expectWeb(input14).not.toBeVisible({ timeoutMs: 3_000 });
  const texts14 = await rowTexts(ft);
  if (texts14.some((t) => t.includes('Modified'))) {
    throw new Error('gantt-demo: Escape cancel did not restore original text');
  }

  await expectNoPageErrors(ft, 'gantt-demo:escape-cancel');

  // Case 15: today marker visible with red line
  await openGantt(ft);
  await ft.expectWeb(ft.locator('[data-slot="gantt-today"]')).toBeVisible({ timeoutMs: 10_000 });
  const todayStyle = ((await ft.locator('[data-slot="gantt-today"]').attr('style')) || '');
  if (!todayStyle.includes('left:') || !todayStyle.includes('px')) {
    throw new Error(`gantt-demo: today marker style lacks left px: '${todayStyle}'`);
  }

  await expectNoPageErrors(ft, 'gantt-demo:today-marker');

  // Case 16: panel splitter renders with ARIA attributes + keyboard resize
  await openGantt(ft);
  const splitter = ft.locator('[role="separator"]');
  await ft.expectWeb(splitter).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(splitter).toHaveAttribute('aria-valuemin');
  await ft.expectWeb(splitter).toHaveAttribute('aria-valuemax');
  await ft.expectWeb(splitter).toHaveAttribute('aria-valuenow');
  await ft.expectWeb(splitter).toHaveAttribute('aria-orientation', 'vertical');

  const readNow = (): Promise<number> =>
    ft.evaluate(
      `(function(){var el=document.querySelector('[role="separator"]');return parseFloat(el ? el.getAttribute('aria-valuenow') || '0' : '0');})()`,
    ) as unknown as Promise<number>;
  const beforeWidth = await readNow();
  await ft.evaluate(
    `(function(){var el=document.querySelector('[role="separator"]');if(el&&el.focus)el.focus();return true;})()`,
  );
  await ft.keyboard.press('ArrowRight');
  let afterWidth = beforeWidth;
  for (let i = 0; i < 25; i++) {
    afterWidth = await readNow();
    if (afterWidth > beforeWidth) break;
    await sleep(200);
  }
  if (!(afterWidth > beforeWidth)) {
    throw new Error(`gantt-demo: splitter ArrowRight did not grow value (${beforeWidth} -> ${afterWidth})`);
  }

  await expectNoPageErrors(ft, 'gantt-demo:splitter');

  // Case 17: scroll containers + scroll sync + weekend columns
  await openGantt(ft);
  const scrollInfo = (await ft.evaluate(
    `(function(){
      var grid = document.querySelector('[data-slot="gantt-grid"]');
      var scale = document.querySelector('[data-slot="gantt-scale"]');
      if (!grid || !scale) return { error: 'not found' };
      return {
        gridOverflowY: getComputedStyle(grid).overflowY,
        timelineOverflowY: getComputedStyle(scale.parentElement).overflowY,
        gridScrollHeight: grid.scrollHeight,
        timelineScrollHeight: scale.parentElement.scrollHeight
      };
    })()`,
  )) as {
    error?: string;
    gridOverflowY: string;
    timelineOverflowY: string;
    gridScrollHeight: number;
    timelineScrollHeight: number;
  };
  if (scrollInfo.error) throw new Error(`gantt-demo: scroll containers ${scrollInfo.error}`);
  if (scrollInfo.gridOverflowY !== 'auto' || scrollInfo.timelineOverflowY !== 'auto') {
    throw new Error(`gantt-demo: scroll containers overflowY ${scrollInfo.gridOverflowY}/${scrollInfo.timelineOverflowY} != auto`);
  }
  if (!(scrollInfo.gridScrollHeight > 0) || !(scrollInfo.timelineScrollHeight > 0)) {
    throw new Error(`gantt-demo: scroll heights not positive ${JSON.stringify(scrollInfo)}`);
  }

  // scroll sync: only when the grid group is actually scrollable
  const canScroll = (await ft.evaluate(
    `(function(){
      var grid = document.querySelector('[data-slot="gantt-grid"]');
      if (!grid) return false;
      var gs = grid.parentElement;
      return gs ? gs.scrollHeight > gs.clientHeight : false;
    })()`,
  )) as boolean;
  if (canScroll) {
    await ft.evaluate(
      `(function(){
        var grid = document.querySelector('[data-slot="gantt-grid"]');
        var gs = grid.parentElement;
        gs.scrollTop = 100;
        gs.dispatchEvent(new Event('scroll', { bubbles: true }));
        return true;
      })()`,
    );
    let synced = false;
    for (let i = 0; i < 15; i++) {
      const ts = (await ft.evaluate(
        `(function(){
          var scale = document.querySelector('[data-slot="gantt-scale"]');
          if (!scale) return -1;
          var ts = scale.parentElement;
          return ts ? ts.scrollTop : -1;
        })()`,
      )) as number;
      if (ts > 0) {
        synced = true;
        break;
      }
      await sleep(200);
    }
    if (!synced) throw new Error('gantt-demo: timeline did not sync scroll with grid');
  }

  // weekend columns (deterministic zoom: back to week first)
  await resetZoomToWeek(ft);
  const zoomOutBtn = ft.locator('[data-slot="gantt"] button[aria-label="缩小"]').first();
  if (await zoomOutBtn.isVisible()) {
    await zoomOutBtn.click();
    let weekendAfterZoom = 0;
    for (let i = 0; i < 25; i++) {
      weekendAfterZoom = await ft.locator('[data-weekend="true"]').count();
      if (weekendAfterZoom >= 2) break;
      await sleep(200);
    }
  }
  const weekendCount = await ft.locator('[data-weekend="true"]').count();
  if (!(weekendCount >= 2)) throw new Error(`gantt-demo: weekend columns ${weekendCount} < 2`);

  await expectNoPageErrors(ft, 'gantt-demo:scroll-weekend');

  return { cases: 17 };
}
