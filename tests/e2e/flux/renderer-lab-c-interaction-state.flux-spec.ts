import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * IS-8c successor guards (plan 556) Phase 1: gantt-in-dialog scenario.
 * IS-lab-gantt-001's two conviction halves were WITHDRAWN as probe artifacts by
 * live bisect (see old spec header): (1) bars never paint outside the timeline
 * clip viewport even though their rects extend into scroll-content space;
 * (2) presses on a bar's visible region never dismiss the host dialog. These
 * cases pin the verified behavior with programmatic readings only
 * (getBoundingClientRect + elementFromPoint + date-text accounting).
 *
 * Migrated from tests/e2e/renderer-lab-c-interaction-state.spec.ts
 * (E3 batch 5).
 * Strength upgrades: the old waitForTimeout(2000/400/600) settle sleeps are
 * replaced by kernel stability gates, the "dialog still visible after drag"
 * assertion is an exact visibility check with explicit retry budget, and each
 * case ends with a kernel expectNoPageErrors check.
 */

interface Rect {
  x: number;
  y: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

interface GanttGeometry {
  popup: Rect | null;
  timelineViewport: Rect | null;
  bar: (Rect & { taskId: string }) | null;
  dayCellWidth: number | null;
}

const GEOMETRY_EXPRESSION = `(() => {
  const rectOf = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  };
  const popup = document.querySelector('[data-slot="dialog-surface"]');
  // The timeline scroll viewport is the overflow-auto ancestor of the bars
  // layer; the grid (its sibling column) owns the date cells.
  const barsLayer = document.querySelector('[data-slot="gantt-bars"]');
  const timelineViewport = barsLayer?.closest('.overflow-auto');
  const vp = rectOf(timelineViewport);
  // Pick the earliest bar that actually intersects the clip viewport with a
  // usable visible width — after initial-centering the design task (g1) may
  // sit left of the scroll window.
  const bars = [...document.querySelectorAll('[data-slot="gantt-bars"] [data-task-id]')];
  let picked = null;
  for (const bar of bars) {
    const rect = rectOf(bar);
    if (!rect || !vp) continue;
    const visibleLeft = Math.max(rect.x, vp.x);
    const visibleRight = Math.min(rect.right, vp.right);
    if (visibleRight - visibleLeft >= 20) {
      picked = { rect, taskId: bar.getAttribute('data-task-id') ?? '' };
      break;
    }
  }
  // Day cell = narrowest mounted scale cell (the scale mounts month + day
  // rows; horizontal windowing may clip some cells).
  const widths = [...document.querySelectorAll('[data-slot="gantt-scale-cell"]')].map(
    (c) => c.getBoundingClientRect().width,
  );
  const dayCellWidth = widths.length > 0 ? Math.min(...widths) : null;
  return { popup: rectOf(popup), timelineViewport: vp, bar: picked ? { ...picked.rect, taskId: picked.taskId } : null, dayCellWidth };
})()`;

async function readGanttGeometry(ft: FtGlobal): Promise<GanttGeometry> {
  const geo = (await ft.evaluate(GEOMETRY_EXPRESSION)) as GanttGeometry;
  if (!geo.bar) throw new Error('renderer-lab-c: no visible gantt bar inside the timeline viewport');
  if (!geo.bar.taskId) throw new Error('renderer-lab-c: picked bar has no data-task-id');
  return geo;
}

/** Row index among grid task rows == bar index among visible bars. */
async function readRowStartDate(ft: FtGlobal, rowIndex: number): Promise<string | null> {
  return (await ft.evaluate(`(() => {
    const body = document.querySelector('.nop-gantt tbody');
    if (!body) return null;
    const rows = [...body.querySelectorAll('tr')];
    const row = rows[${rowIndex}];
    const match = /(\\d{4}-\\d{2}-\\d{2})/.exec(row?.textContent ?? '');
    return match ? match[1] : null;
  })()`)) as string | null;
}

async function openGanttDialog(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/lab/gantt');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 });
  // e2e23-p5: cases 1/2 intentionally leave the dialog open; the hash-bounce
  // remount may keep the surface alive (sundial dialog-survival family), and
  // the c9-gantt-open button center then lands inside the leftover dialog's
  // gantt bars. Clear any leftover surface BEFORE the open click — gated on
  // presence, and the escape path itself asserts count 0 (no blind retry).
  const leftoverDialogs = await ft.locator('[data-slot="dialog-surface"]').count();
  if (leftoverDialogs > 0) {
    await ft.keyboard.press('Escape');
    await ft.expectWeb(ft.locator('[data-slot="dialog-surface"]')).toHaveCount(0, { timeoutMs: 5_000 });
  }
  await ft.getByTestId('c9-gantt-open').click();
  const dialog = ft.locator('[data-slot="dialog-surface"]');
  await ft.expectWeb(dialog).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('c9-gantt-in-dialog')).toBeVisible({ timeoutMs: 10_000 });
  // The initial-center effect (useGanttInitialCenter) scrolls the timeline to
  // today exactly once after ready; reset the horizontal scroll so the earliest
  // task bar is inside the clip viewport.
  await ft.evaluate(`(() => {
    const barsLayer = document.querySelector('[data-slot="gantt-bars"]');
    const timeline = barsLayer?.closest('.overflow-auto');
    if (timeline) timeline.scrollLeft = 0;
  })()`);
  // stability gate replaces the old waitForTimeout(400) layout settle
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
}

/** Stepped left-button drag via the driver mouse bridge ({steps: n} → sub-moves). */
async function drag(ft: FtGlobal, fromX: number, fromY: number, dx: number, steps = 8): Promise<void> {
  await ft.mouse.move(fromX, fromY);
  await ft.mouse.down();
  for (let i = 1; i <= steps; i++) {
    await ft.mouse.move(fromX + (dx * i) / steps, fromY);
  }
  await ft.mouse.up();
}


/**
 * E5 T4 Wave 7 semantic rewrite adjudication: zero converted sites in this
 * spec. the `c9-gantt-in-dialog` arrival root is NOT cid-resolvable — live probe 2026-11-27 shows zero data-cid coverage on renderer-lab-c. Phase 3 terminal adjudication.
 */
export default async function rendererLabCInteractionState(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 720);

  // Case 1: bars are clipped by the timeline viewport and pressing the visible
  // bar region never dismisses the dialog
  await openGanttDialog(ft);
  const geo = await readGanttGeometry(ft);
  if (!geo.popup) throw new Error('renderer-lab-c: dialog-surface rect missing');
  if (!geo.timelineViewport) throw new Error('renderer-lab-c: timeline viewport rect missing');

  // Clip invariant: beyond the timeline viewport's right edge the topmost
  // element is never a gantt bar, even though bar rects extend past it
  // (scroll-content coordinates) — the reading the original review miscounted
  // as a painted escape.
  const probeX = geo.timelineViewport.right + 20;
  const probeY = geo.bar.y + geo.bar.height / 2;
  const beyondClip = (await ft.evaluate(`(() => {
    const el = document.elementFromPoint(${probeX}, ${probeY});
    return {
      hitBar: el?.closest('[data-task-id]') != null,
      hitPopup: el?.closest('[data-slot="dialog-surface"]') != null,
    };
  })()`)) as { hitBar: boolean; hitPopup: boolean };
  if (beyondClip.hitBar !== false) {
    throw new Error(`renderer-lab-c: bar hit-testable beyond the clip viewport: ${JSON.stringify(beyondClip)}`);
  }

  // Bar-surface press + drag: the press point is clamped inside the bar ∩
  // timeline viewport intersection, i.e. a region the user actually sees.
  const pressX1 = Math.min(geo.bar.x + 30, geo.timelineViewport.right - 10);
  const pressY1 = geo.bar.y + geo.bar.height / 2;
  const pressTarget = (await ft.evaluate(`(() => {
    const el = document.elementFromPoint(${pressX1}, ${pressY1});
    return { bar: el?.closest('[data-task-id]')?.getAttribute('data-task-id') ?? null, popup: el?.closest('[data-slot="dialog-surface"]') != null };
  })()`)) as { bar: string | null; popup: boolean };
  // old: ONE continuous press — move(+24, steps 4) then move(+12, steps 4),
  // net +12 wobble; splitting it into two press/release cycles would fire a
  // click between them, so keep the single down/move/move/up sequence.
  await ft.mouse.move(pressX1, pressY1);
  await ft.mouse.down();
  for (let i = 1; i <= 4; i++) await ft.mouse.move(pressX1 + (24 * i) / 4, pressY1);
  for (let i = 1; i <= 4; i++) await ft.mouse.move(pressX1 + 24 - (12 * i) / 4, pressY1);
  await ft.mouse.up();
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  const dialogCount = await ft.locator('[data-slot="dialog-surface"]').count();
  if (dialogCount === 0) {
    throw new Error(
      `renderer-lab-c: dialog dismissed by bar-surface drag; pressTarget=${JSON.stringify(pressTarget)} press=(${pressX1},${pressY1}) geo=${JSON.stringify(geo)}`,
    );
  }
  await ft.expectWeb(ft.locator('[data-slot="dialog-surface"]')).toBeVisible({ timeoutMs: 5_000 });

  await expectNoPageErrors(ft, 'renderer-lab-c:bar-press-no-dismiss');

  // Case 2: full-cell drag on the visible bar region commits (row dates shift)
  // and keeps the dialog open
  await openGanttDialog(ft);
  const geo2 = await readGanttGeometry(ft);

  const barIndex = Number(
    await ft.evaluate(`(() => {
      const bars = [...document.querySelectorAll('[data-slot="gantt-bars"] [data-task-id]')];
      return String(bars.findIndex((b) => b.getAttribute('data-task-id') === '${geo2.bar.taskId}'));
    })()`),
  );
  if (barIndex < 0) throw new Error(`renderer-lab-c: picked bar ${geo2.bar.taskId} not found among bars`);

  const beforeDate = await readRowStartDate(ft, barIndex);
  if (!beforeDate) throw new Error(`renderer-lab-c: no start date text on row ${barIndex} before drag`);

  const dayCellWidth = geo2.dayCellWidth && geo2.dayCellWidth > 0 ? geo2.dayCellWidth : 40;
  // 1.6 day cells rounds to a non-zero dayDelta; keep the pointer inside the
  // viewport so the drag path is deterministic.
  const maxDx = 1279 - (geo2.bar.x + 30) - 10;
  const dx = Math.max(Math.round(dayCellWidth * 0.6), Math.min(Math.round(dayCellWidth * 1.6), maxDx));
  const pressX2 = Math.min(geo2.bar.x + 30, geo2.timelineViewport.right - 10);
  const pressY2 = geo2.bar.y + geo2.bar.height / 2;
  await drag(ft, pressX2, pressY2, dx, 8);
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });

  const afterDate = await readRowStartDate(ft, barIndex);
  if (!afterDate) throw new Error(`renderer-lab-c: no start date text on row ${barIndex} after drag`);
  if (!(afterDate > beforeDate)) {
    throw new Error(`renderer-lab-c: row ${barIndex} start date did not shift: ${beforeDate} → ${afterDate}`);
  }
  await ft.expectWeb(ft.locator('[data-slot="dialog-surface"]')).toBeVisible({ timeoutMs: 5_000 });

  await expectNoPageErrors(ft, 'renderer-lab-c:full-cell-drag-commits');

  // Case 3: pressing the backdrop outside the popup still dismisses the dialog
  // (outside-press semantics intact)
  await openGanttDialog(ft);
  const geo3 = await readGanttGeometry(ft);
  if (!geo3.popup) throw new Error('renderer-lab-c: dialog-surface rect missing (backdrop case)');

  // A point inside the viewport but left of the popup is backdrop surface.
  const backdropX = Math.max(20, geo3.popup.x - 80);
  await ft.mouse.click(backdropX, 400);
  await ft.expectWeb(ft.locator('[data-slot="dialog-surface"]')).toBeHidden({ timeoutMs: 5_000 });

  await expectNoPageErrors(ft, 'renderer-lab-c:backdrop-dismiss');

  return { cases: 3 };
}
