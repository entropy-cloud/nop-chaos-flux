import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E5 T4 Wave 10 adjudication: zero converted sites. The data-slot
 * gantt-grid-row / gantt-bar / gantt-cell-grid family has no cid anchor and
 * no kernel semantic equivalent (Wave 6 gantt-family adjudication); the
 * h1/h2/h3 arrival gates are heading-role a11y semantic faces; the weekend /
 * expand-state / geometry reads are evaluate probe faces. Phase 3 terminal
 * adjudication.
 */

/**
 * Gantt — time scale, zoom labels, today marker & aria-live.
 *
 * Migrated from tests/e2e/gantt-scale-today.spec.ts (E3 Wave 8, engine swap).
 *
 * Run with an extended runner budget: `--timeout 600000` (11 remounting cases;
 * the flux runner defaults to 30s per spec).
 *
 * Migration notes (Wave 1-7 playbook):
 * - reload disabled: '/#/' bounce + unmount-poll isolation per case.
 * - expect.poll → inline poll helpers; RegExp toContainText/toHaveText →
 *   text reads + if/throw (raw non-locator assertions stay page-read based).
 * - locator.evaluate → whole-page ft.evaluate + TODO(migrate-debt).
 */

// gantt-demo dates are generated relative to "today" since ux-r8; assertions
// must stay runtime-derived — never hard-code calendar dates.
function demoIso(offsetDays: number): string {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}
const currentMonthLabel = (() => {
  const now = new Date();
  return `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}`;
})();

async function openGantt(ft: FtGlobal): Promise<void> {
  // goto to the same hash url is a no-op — bounce through '/#/' gated on the
  // gantt bars disappearing so the route remounts per case
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('[data-slot="gantt-bar"]').first()).not.toBeVisible({ timeoutMs: 15_000 });
  await ft.goto('/#/gantt');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 20_000 });
  await ft.expectWeb(ft.locator('h1, h2, h3').first()).toContainText('Gantt Chart Demo', { timeoutMs: 60_000 });
  await ft.expectWeb(ft.locator('[data-slot="gantt-bar"]').first()).toBeVisible({ timeoutMs: 30_000 });
}

async function clickToolbarButton(ft: FtGlobal, index: number): Promise<void> {
  // locator.nth composition gap → structural CSS nth-of-type selector on the
  // toolbar container (child button at 1-based position)
  await ft.evaluate(`(function () {
    var buttons = document.querySelectorAll('[data-slot="gantt-toolbar"] button');
    var el = buttons[${index}];
    if (!el) throw new Error('toolbar button ${index} not found (total ' + buttons.length + ')');
    el.click();
  })()`);
}

async function scaleLabelsJoined(ft: FtGlobal): Promise<string> {
  return (await ft.evaluate(`
    Array.prototype.map
      .call(document.querySelectorAll('[data-slot="gantt-scale-cell"]'), function (el) { return el.textContent ?? ''; })
      .filter(Boolean)
      .join(' ')
  `)) as string;
}

async function pollUntil(read: () => Promise<boolean>, label: string, timeoutMs = 5_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (await read()) return;
    if (Date.now() >= deadline) throw new Error(`${label}: condition not met within ${timeoutMs}ms`);
    await new Promise((r) => setTimeout(r, 50));
  }
}

export default async function ganttScaleToday(ft: FtGlobal): Promise<{ cases: number }> {
  // Case 1: time scale is sticky positioned
  await openGantt(ft);
  const scale = ft.locator('[data-slot="gantt-scale"]');
  await ft.expectWeb(scale).toBeVisible({ timeoutMs: 15_000 });
  const position = (await ft.evaluate(
    `getComputedStyle(document.querySelector('[data-slot="gantt-scale"]')).position`,
  )) as string;
  if (position !== 'sticky') {
    throw new Error(`scale-today: gantt-scale must be position:sticky, got ${position}`);
  }
  await expectNoPageErrors(ft, 'gantt-scale-today:sticky');

  // Case 2: zoom to Day scale renders day-of-month numbers and a month row
  await openGantt(ft);
  // In this demo's zoom table (day->week->month by index), the - button moves
  // toward the finest (day) granularity.
  await clickToolbarButton(ft, 0);
  await pollUntil(async () => (await scaleLabelsJoined(ft)).includes(currentMonthLabel), 'day scale month label');
  const dayJoined = await scaleLabelsJoined(ft);
  if (!/\b(0[1-9]|[12][0-9]|3[01])\b/.test(dayJoined)) {
    throw new Error(`scale-today: day scale must render day-of-month numbers, got: ${dayJoined}`);
  }
  await expectNoPageErrors(ft, 'gantt-scale-today:day-zoom');

  // Case 3: zoom to Month scale renders few year-labelled cells
  await openGantt(ft);
  // The + button moves toward the coarsest (month) granularity.
  await clickToolbarButton(ft, 1);
  await pollUntil(async () => (await scaleLabelsJoined(ft)).includes(currentMonthLabel), 'month scale month label');
  const monthJoined = await scaleLabelsJoined(ft);
  if (!monthJoined.includes('2026')) {
    throw new Error(`scale-today: month scale must include a 2026 year label, got: ${monthJoined}`);
  }
  let monthCells = 999;
  await pollUntil(async () => {
    monthCells = await ft.locator('[data-slot="gantt-scale-cell"]').count();
    return monthCells <= 20;
  }, 'month scale cell count <= 20');
  await expectNoPageErrors(ft, 'gantt-scale-today:month-zoom');

  // Case 4: week scale shows W%V week numbers
  await openGantt(ft);
  // Old spec asserted a hard-coded W(25..45) window that went stale as the
  // calendar moved on; per this spec's own contract (runtime-derived dates
  // only) compute the current ISO week number and assert its label appears —
  // strictly stronger than the old frozen range.
  const now = new Date();
  const thursday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 3 - ((now.getDay() + 6) % 7));
  const isoWeek = Math.ceil(
    ((thursday.getTime() - new Date(thursday.getFullYear(), 0, 1).getTime()) / 86_400_000 + 1) / 7,
  );
  const weekTag = `W${String(isoWeek).padStart(2, '0')}`;
  let weekLabels = '';
  const weekDeadline = Date.now() + 15_000;
  for (;;) {
    weekLabels = await scaleLabelsJoined(ft);
    if (weekLabels.includes(weekTag)) break;
    if (Date.now() >= weekDeadline) {
      throw new Error(`scale-today: week scale must show current week ${weekTag}, got labels: ${weekLabels}`);
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  await expectNoPageErrors(ft, 'gantt-scale-today:week-scale');

  // Case 5: Today button scrolls the timeline to the today marker
  // Contract: after clicking Today the marker must be inside the visible
  // scroll window (narrow viewport, scrolled far right first).
  await ft.setViewportSize(720, 800);
  await openGantt(ft);
  // locator.evaluate is not in the driver API — read style.left page-level.
  const todayLeft = (await ft.evaluate(
    `parseFloat(document.querySelector('[data-slot="gantt-today"]').style.left)`,
  )) as number;
  if (Number.isNaN(todayLeft)) throw new Error('scale-today: today marker style.left is NaN');
  // TODO(migrate-debt): whole-page fallback for locator.evaluate — walk up
  // from the scale to the real horizontal scroller (gantt-gt3-scroll
  // precedent: overflowX != visible AND content overflow), and pin
  // scroll-behavior:auto so the synchronous scrollLeft readback is not
  // smoothed to 0.
  await ft.evaluate(`(function () {
    var el = document.querySelector('[data-slot="gantt-scale"]');
    var scroller = null;
    while (el) {
      var overflowX = getComputedStyle(el).overflowX;
      if (overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1) { scroller = el; break; }
      el = el.parentElement;
    }
    if (!scroller) throw new Error('scale-today: no horizontal scroller above gantt-scale');
    scroller.style.scrollBehavior = 'auto';
    scroller.scrollLeft = scroller.scrollWidth;
  })()`);
  const before = (await ft.evaluate(
    `(function () {
      var el = document.querySelector('[data-slot="gantt-scale"]');
      while (el) {
        var overflowX = getComputedStyle(el).overflowX;
        if (overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1) return el.scrollLeft;
        el = el.parentElement;
      }
      return 0;
    })()`,
  )) as number;
  if (!(before > 0)) throw new Error(`scale-today: timeline must scroll right first, scrollLeft=${before}`);
  await clickToolbarButton(ft, 3);
  await pollUntil(async () => {
    const state = (await ft.evaluate(`(function () {
      var el = document.querySelector('[data-slot="gantt-scale"]');
      while (el) {
        var overflowX = getComputedStyle(el).overflowX;
        if (overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1) break;
        el = el.parentElement;
      }
      if (!el) return 'off';
      var todayLeft = ${todayLeft};
      return el.scrollLeft <= todayLeft && todayLeft <= el.scrollLeft + el.clientWidth ? 'visible' : 'off';
    })()`)) as string;
    return state === 'visible';
  }, 'today marker visible after Today click');
  await expectNoPageErrors(ft, 'gantt-scale-today:today-scroll');
  await ft.setViewportSize(1280, 800);

  // Case 6: today marker shows label text and a valid in-range position
  await openGantt(ft);
  const today = ft.locator('[data-slot="gantt-today"]');
  await ft.expectWeb(today).toBeVisible({ timeoutMs: 15_000 });
  const todayText = await today.text();
  if (!/today|今日/i.test(todayText)) {
    throw new Error(`scale-today: today marker must contain today/今日 label, got: ${todayText}`);
  }
  const info = (await ft.evaluate(`(function () {
    var el = document.querySelector('[data-slot="gantt-today"]');
    var left = parseFloat(el.style.left);
    var container = el.closest('.overflow-auto');
    return { left: left, scrollWidth: container ? container.scrollWidth : 0 };
  })()`)) as { left: number; scrollWidth: number };
  if (Number.isNaN(info.left)) throw new Error('scale-today: today left is NaN');
  if (!(info.left > 0)) throw new Error(`scale-today: today left must be > 0, got ${info.left}`);
  if (info.left > info.scrollWidth) {
    throw new Error(`scale-today: today left ${info.left} must be <= scrollWidth ${info.scrollWidth}`);
  }
  await expectNoPageErrors(ft, 'gantt-scale-today:today-marker');

  // Case 7: cell grid renders weekend columns with data-weekend
  await openGantt(ft);
  await clickToolbarButton(ft, 0);
  await pollUntil(
    async () => (await ft.locator('[data-slot="gantt-cell-grid"] [data-weekend="true"]').count()) >= 2,
    'weekend cell count >= 2',
  );
  await ft.expectWeb(ft.locator('[data-slot="gantt-cell-grid"]')).toBeVisible({ timeoutMs: 15_000 });
  await expectNoPageErrors(ft, 'gantt-scale-today:weekend');

  // Case 8: aria-live region count tracks visible tasks after collapse
  await openGantt(ft);
  const live = ft.locator('[data-slot="gantt-visible-count-announcement"]');
  const beforeText = await live.text();
  if (!/14/.test(beforeText)) {
    throw new Error(`scale-today: aria-live must mention 14 visible tasks, got: ${beforeText}`);
  }
  await ft.evaluate(`document.querySelector('[data-slot="gantt-grid-row"][data-task-id="1"] button[aria-expanded]').click()`);
  let afterText = '';
  await pollUntil(async () => {
    afterText = await live.text();
    return afterText !== beforeText;
  }, 'aria-live text changed after collapse');
  if (!/6/.test(afterText)) {
    throw new Error(`scale-today: aria-live must mention 6 visible tasks after collapse, got: ${afterText}`);
  }
  await expectNoPageErrors(ft, 'gantt-scale-today:aria-live');

  // Case 9: regular task bars carry data-bar-type="task"
  await openGantt(ft);
  const taskBars = ft.locator('[data-slot="gantt-bar"][data-bar-type="task"]');
  await ft.expectWeb(taskBars.first()).toBeVisible({ timeoutMs: 15_000 });
  const taskBarCount = await taskBars.count();
  if (taskBarCount < 8) {
    throw new Error(`scale-today: expected >= 8 task bars, got ${taskBarCount}`);
  }
  await expectNoPageErrors(ft, 'gantt-scale-today:task-bars');

  // Case 10: grid cell values show start/end/duration/predecessor
  await openGantt(ft);
  const row = ft.locator('[data-slot="gantt-grid-row"][data-task-id="2"]');
  await ft.expectWeb(row).toBeVisible({ timeoutMs: 15_000 });
  const cells = row.locator('[data-slot="gantt-grid-cell"]');
  await ft.expectWeb(cells).toHaveCount(5, { timeoutMs: 10_000 });
  // nth + text reads: structural nth-child composition on the row
  const cellText = (n: number) =>
    ft.evaluate(
      `(document.querySelectorAll('[data-slot="gantt-grid-row"][data-task-id="2"] [data-slot="gantt-grid-cell"]')[${n}] ?? {textContent:''}).textContent ?? ''`,
    ) as Promise<string>;
  if (!(await cellText(0)).includes('Requirements')) {
    throw new Error(`scale-today: row 2 cell 0 must contain 'Requirements'`);
  }
  if (!(await cellText(1)).includes(demoIso(0))) {
    throw new Error(`scale-today: row 2 cell 1 must contain today start ${demoIso(0)}`);
  }
  if (!(await cellText(2)).includes(demoIso(9))) {
    throw new Error(`scale-today: row 2 cell 2 must contain end ${demoIso(9)}`);
  }
  // old RegExp /^\s*9\s*$/ → trimmed exact match (strength upgrade: exact, not partial)
  const duration = ((await cellText(3)) || '').trim();
  if (duration !== '9') {
    throw new Error(`scale-today: row 2 duration cell must be exactly '9', got '${duration}'`);
  }
  const pred = ((await ft.evaluate(
    `(document.querySelectorAll('[data-slot="gantt-grid-row"][data-task-id="3"] [data-slot="gantt-grid-cell"]')[4] ?? {textContent:''}).textContent ?? ''`,
  )) as string).trim();
  if (pred !== '2') {
    throw new Error(`scale-today: row 3 predecessor cell must be exactly '2', got '${pred}'`);
  }
  await expectNoPageErrors(ft, 'gantt-scale-today:cell-values');

  // Case 11: collapsing every parent leaves only root rows; expanding restores all
  await openGantt(ft);
  const rowCount = () => ft.locator('[data-slot="gantt-grid-row"]').count();
  await ft.expectWeb(ft.locator('[data-slot="gantt-grid-row"]')).toHaveCount(14, { timeoutMs: 15_000 });

  // Collapse every visible parent (collapsing a root also hides nested
  // parents, so loop until no expanded toggle remains).
  for (let guard = 0; guard < 10; guard++) {
    const expandedCount = await ft.locator('[data-slot="gantt-grid-row"] button[aria-expanded="true"]').count();
    if (expandedCount === 0) break;
    await ft.evaluate(`(function () {
      var el = document.querySelector('[data-slot="gantt-grid-row"] button[aria-expanded="true"]');
      el.click();
    })()`);
    let after = expandedCount;
    await pollUntil(async () => {
      after = await ft.locator('[data-slot="gantt-grid-row"] button[aria-expanded="true"]').count();
      return after < expandedCount;
    }, 'expanded count decreased after collapse click');
  }
  await pollUntil(async () => (await rowCount()) === 2, 'collapsed to 2 root rows');

  // Expand back: expand visible collapsed roots until the full tree returns.
  for (let guard = 0; guard < 10; guard++) {
    if ((await rowCount()) === 14) break;
    await ft.evaluate(`(function () {
      var el = document.querySelector('[data-slot="gantt-grid-row"] button[aria-expanded="false"]');
      if (!el) throw new Error('no collapsed toggle left but row count < 14');
      el.click();
    })()`);
    await pollUntil(async () => (await rowCount()) > 2, 'row count grew after expand click');
  }
  await pollUntil(async () => (await rowCount()) === 14, 'restored 14 rows');
  await expectNoPageErrors(ft, 'gantt-scale-today:fold-all');

  return { cases: 11 };
}
