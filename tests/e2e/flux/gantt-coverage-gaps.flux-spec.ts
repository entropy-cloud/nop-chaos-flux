import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * Gantt — coverage gaps: root ARIA, fit zoom, blur commit, keyboard folding,
 * delete-to-empty, default zoom formats (8 cases).
 *
 * Migrated from tests/e2e/gantt-coverage-gaps.spec.ts (E3 Wave 8).
 *
 * Engine notes:
 * - Route remount via the '/#/' bounce + stability gate (same-route goto is a
 *   router no-op; the old spec relied on Playwright's fresh page per test).
 * - CASE ORDER DIFFERENCE vs the old spec: the gantt store persists across
 *   bounces (page-level), so the destructive cases (Backspace delete,
 *   delete-to-empty) are moved to the END of the run; the old spec's fresh
 *   page per test reset the store between cases.
 * - expect.poll → bounded inline retry loops; raw expect → if/throw;
 *   toHaveText RegExp → evaluate reads with JS regex validation.
 * - Strength upgrades: stability gating on row counts, kernel
 *   expectNoPageErrors per case.
 */

const HEADING = /Gantt Chart Demo/i;
const STATES_HEADING = /Gantt States/i;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openGantt(ft: FtGlobal, settleSelector = '[data-slot="gantt-bar"]'): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/gantt');
  await ft.expectWeb(ft.getByRole('heading', { name: HEADING })).toBeVisible({ timeoutMs: 25_000 });
  await ft.expectWeb(ft.locator(settleSelector).first()).toBeVisible({ timeoutMs: 15_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  let prev = -1;
  for (let i = 0; i < 20; i++) {
    const left = (await ft.evaluate(
      `(function(){var el=document.querySelector(${JSON.stringify(settleSelector)});if(!el)return -1;return el.getBoundingClientRect().left;})()`,
    )) as number;
    if (left === prev && left > 0) break;
    prev = left;
    await sleep(150);
  }
}

async function openGanttStates(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/gantt-states');
  await ft.expectWeb(ft.getByRole('heading', { name: STATES_HEADING })).toBeVisible({ timeoutMs: 25_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
}

async function rowCount(ft: FtGlobal): Promise<number> {
  return ft.evaluate(`document.querySelectorAll('[data-slot="gantt-grid-row"]').length`) as unknown as Promise<number>;
}

async function waitForRowCount(ft: FtGlobal, expected: number, timeoutMs = 10_000): Promise<void> {
  let last = -1;
  const t0 = Date.now();
  for (;;) {
    last = await rowCount(ft);
    if (last === expected) return;
    if (Date.now() - t0 > timeoutMs) {
      throw new Error(`gantt-gaps: row count ${last} never reached ${expected}`);
    }
    await sleep(200);
  }
}

/**
 * The gantt store persists across route bounces AND across spec runs (the
 * runner reuses the page), so the zoom level carries over. Deterministically
 * walk the zoom ladder back to the week level before zoom-dependent cases:
 * demo gantt ladder is day ↔ week ↔ month ↔ year (zoom-out button nth(0),
 * zoom-in nth(1)); week = 2 scale rows with ^W\d+$ top labels.
 */
async function resetDemoZoomToWeek(ft: FtGlobal): Promise<void> {
  const atWeek = async (): Promise<boolean> => {
    const st = (await ft.evaluate(
      `(function(){
        var rows = document.querySelectorAll('[data-slot="gantt-scale"] > div');
        var first = rows[0] ? rows[0].querySelector('[data-slot="gantt-scale-cell"]') : null;
        return { n: rows.length, label: first ? (first.textContent || '').trim() : '' };
      })()`,
    )) as { n: number; label: string };
    return st.n === 2 && /^W\d+$/.test(st.label);
  };
  const zoomOut = ft.locator('[data-slot="gantt-toolbar"] button').nth(0);
  const zoomIn = ft.locator('[data-slot="gantt-toolbar"] button').nth(1);
  for (let i = 0; i < 5 && !(await atWeek()); i++) {
    // Ladder probed 2026-11-20: month ↔ week ↔ day; day top labels are
    // day-of-month numbers (2 rows), month top labels are YYYY/MM.
    const st = (await ft.evaluate(
      `(function(){
        var rows = document.querySelectorAll('[data-slot="gantt-scale"] > div');
        var first = rows[0] ? rows[0].querySelector('[data-slot="gantt-scale-cell"]') : null;
        return { n: rows.length, label: first ? (first.textContent || '').trim() : '' };
      })()`,
    )) as { n: number; label: string };
    if (/^\d{1,2}$/.test(st.label)) {
      await zoomIn.click();
    } else {
      await zoomOut.click();
    }
    await sleep(400);
  }
  if (!(await atWeek())) throw new Error('gantt-gaps: could not reset demo zoom to week level');
}

/**
 * Same reset for the /#/gantt-states default-zoom gantt (ladder day ↔ week ↔
 * month; week = 2 rows, top YYYY, bottom day-of-month).
 */
async function resetStatesZoomToWeek(
  ft: FtGlobal,
  scaleRowCount: () => Promise<number>,
  scaleCellTexts: (rowIndex: number) => Promise<string[]>,
): Promise<void> {
  const atWeek = async (): Promise<boolean> => {
    if ((await scaleRowCount()) !== 2) return false;
    const top = await scaleCellTexts(0);
    const bottom = await scaleCellTexts(1);
    return top.length > 0 && top.every((l) => /^20\d{2}$/.test(l)) && bottom.length >= 5 && bottom.every((l) => /^\d{1,2}$/.test(l));
  };
  const zoomOut = ft.getByTestId('gantt-default-zoom').locator('[data-slot="gantt-toolbar"] button').nth(0);
  const zoomIn = ft.getByTestId('gantt-default-zoom').locator('[data-slot="gantt-toolbar"] button').nth(1);
  for (let i = 0; i < 5 && !(await atWeek()); i++) {
    const n = await scaleRowCount();
    if (n === 1) {
      await zoomIn.click();
    } else {
      await zoomOut.click();
    }
    await sleep(400);
  }
  if (!(await atWeek())) throw new Error('gantt-gaps: could not reset states zoom to week level');
}

async function selectRowByClick(ft: FtGlobal, taskId: string): Promise<void> {  const row = ft.locator(`[data-slot="gantt-grid-row"][data-task-id="${taskId}"]`);
  await row.locator('[data-slot="gantt-grid-cell"]').nth(1).click();
  let selected = false;
  for (let i = 0; i < 25; i++) {
    selected = (await row.attr('aria-selected')) === 'true';
    if (selected) return;
    await sleep(200);
  }
  throw new Error(`gantt-gaps: task ${taskId} row not selected after cell click`);
}

/**
 * E5 T4 Wave 10 semantic rewrite adjudication: zero converted sites in this
 * spec. gates are data-slot gantt handles and coverage checks are count/geometry reads (data-slot gantt family precedent). Phase 3 terminal adjudication.
 */

export default async function ganttCoverageGaps(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // Case 1: root container exposes role=grid and tabindex=0
  await openGantt(ft);
  const root = ft.locator('[data-slot="gantt"]').first();
  await ft.expectWeb(root).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(root).toHaveAttribute('role', 'grid');
  await ft.expectWeb(root).toHaveAttribute('tabindex', '0');
  await ft.expectWeb(root).toHaveAttribute('aria-label');

  await expectNoPageErrors(ft, 'gantt-gaps:root-aria');

  // Case 2: Zoom to Fit picks the largest zoom whose task span fits the viewport
  await openGantt(ft);
  await resetDemoZoomToWeek(ft);
  const scaleRows = ft.locator('[data-slot="gantt-scale"] > div');
  await ft.expectWeb(scaleRows).toHaveCount(2, { timeoutMs: 10_000 });
  const firstWeekCell = ft
    .locator('[data-slot="gantt-scale"] > div')
    .first()
    .locator('[data-slot="gantt-scale-cell"]')
    .first();
  await ft.expectWeb(firstWeekCell).toBeVisible({ timeoutMs: 10_000 });
  const weekText = (await firstWeekCell.text()) || '';
  if (!/^W\d+$/.test(weekText.trim())) {
    throw new Error(`gantt-gaps: expected week label W\\d+, got '${weekText}'`);
  }

  const toolbarButtons = ft.locator('[data-slot="gantt-toolbar"] button');
  const scaleLabels = async (): Promise<string[]> =>
    ft.evaluate(
      `(function(){
        var rows = document.querySelectorAll('[data-slot="gantt-scale"] > div');
        return Array.from(rows).map(function (row) {
          var cell = row.querySelector('[data-slot="gantt-scale-cell"]');
          return cell ? (cell.textContent || '').trim() : '';
        });
      })()`,
    ) as unknown as Promise<string[]>;
  // TODO(migrate-debt): driver locator nth() mis-resolves through the
  // '[data-slot] > div' child combinator (nth(1) returned row 0 in probing),
  // so scale label reads go through whole-page evaluate instead.
  await toolbarButtons.nth(1).click();
  let dayText = '';
  for (let i = 0; i < 25; i++) {
    dayText = (await scaleLabels())[0] || '';
    if (!/^W\d+$/.test(dayText)) break;
    await sleep(200);
  }
  if (/^W\d+$/.test(dayText)) throw new Error('gantt-gaps: zoom-in did not leave week labels');

  await toolbarButtons.nth(2).click();
  let fitTop = '';
  let fitBottom = '';
  for (let i = 0; i < 25; i++) {
    const labels = await scaleLabels();
    fitTop = labels[0] || '';
    fitBottom = labels[1] || '';
    if (/^\d{4}\/\d{2}$/.test(fitTop) && /^\d{4}$/.test(fitBottom)) break;
    await sleep(200);
  }
  if (!/^\d{4}\/\d{2}$/.test(fitTop) || !/^\d{4}$/.test(fitBottom)) {
    throw new Error(`gantt-gaps: fit zoom labels '${fitTop}' / '${fitBottom}' not month/year`);
  }

  await expectNoPageErrors(ft, 'gantt-gaps:zoom-fit');

  // Case 3: inline edit commit via blur updates task text
  await openGantt(ft);
  await ft.locator('[data-slot="gantt-grid-row"]').nth(1).dblclick();
  const input = ft.locator('[data-slot="gantt-grid"] input');
  await ft.expectWeb(input).toBeVisible({ timeoutMs: 3_000 });
  await input.fill('Blurred Commit');
  await ft.evaluate(`(function(){var a=document.activeElement;if(a&&a.blur)a.blur();return true;})()`);
  await ft.expectWeb(input).not.toBeVisible({ timeoutMs: 3_000 });
  const rowTexts = (await ft.evaluate(
    `Array.from(document.querySelectorAll('[data-slot="gantt-grid-row"]')).map(function (el) { return el.textContent || ''; })`,
  )) as string[];
  if (!rowTexts.some((t) => t.includes('Blurred Commit'))) {
    throw new Error('gantt-gaps: blur commit did not update task text');
  }

  await expectNoPageErrors(ft, 'gantt-gaps:blur-commit');

  // Case 4: task bars expose a readable aria-label
  await openGantt(ft);
  const barLabel = ((await ft
    .locator('[data-slot="gantt-bar"][data-task-id="2"]')
    .attr('aria-label')) || '');
  if (!/^(Task|任务)[:：]/.test(barLabel)) {
    throw new Error(`gantt-gaps: bar aria-label '${barLabel}' not Task/任务 prefixed`);
  }

  await expectNoPageErrors(ft, 'gantt-gaps:bar-label');

  // Case 5: ArrowLeft on every parent collapses all rows; ArrowRight restores
  await openGantt(ft);
  await waitForRowCount(ft, 14);

  await selectRowByClick(ft, '1');
  await ft.keyboard.press('ArrowLeft');
  await waitForRowCount(ft, 6);

  await selectRowByClick(ft, '10');
  await ft.keyboard.press('ArrowLeft');
  await waitForRowCount(ft, 2);

  await selectRowByClick(ft, '1');
  await ft.keyboard.press('ArrowRight');
  await waitForRowCount(ft, 10);

  await selectRowByClick(ft, '10');
  await ft.keyboard.press('ArrowRight');
  await waitForRowCount(ft, 14);

  await expectNoPageErrors(ft, 'gantt-gaps:folding');

  // Case 6: Backspace removes the selected task (Delete sibling path) —
  // destructive, runs after the structural cases because the store persists
  // across bounces
  await openGantt(ft);
  // Selection via row click (the old spec keyboard-walked to task 5, but the
  // click selection feeds the same selectedTaskId consumed by the Backspace
  // keydown handler and is robust to focus state left by the preceding
  // folding case). Verify the selection landed via aria-selected.
  await selectRowByClick(ft, '5');
  const selected = (await ft
    .locator('[data-slot="gantt-grid-row"][data-task-id="5"]')
    .attr('aria-selected')) as string | null;
  if (selected !== 'true') throw new Error('gantt-gaps: task 5 not selected before Backspace');

  await ft.keyboard.press('Backspace');
  await waitForRowCount(ft, 13);

  await expectNoPageErrors(ft, 'gantt-gaps:backspace-delete');

  // Case 7: deleting every task transitions the chart into the empty state —
  // destructive, last structural case
  await openGantt(ft);
  await ft.evaluate(
    `(function(){var g=document.querySelector('[role="grid"]');if(g&&g.focus)g.focus();return true;})()`,
  );
  for (let guard = 0; guard < 40; guard++) {
    const before = await rowCount(ft);
    if (before === 0) break;
    await ft.keyboard.press('ArrowDown');
    await ft.keyboard.press('Delete');
    let done = false;
    const t0 = Date.now();
    for (;;) {
      const now = await rowCount(ft);
      if (now < before) {
        done = true;
        break;
      }
      if (Date.now() - t0 > 5_000) break;
      await sleep(200);
    }
    if (!done) throw new Error(`gantt-gaps: Delete did not reduce row count below ${before}`);
  }
  await ft.expectWeb(ft.locator('[data-slot="gantt-grid-row"]')).toHaveCount(0, { timeoutMs: 5_000 });
  await ft.expectWeb(ft.locator('[data-slot="gantt-bar"]')).toHaveCount(0, { timeoutMs: 5_000 });
  await ft.expectWeb(ft.locator('[data-slot="gantt"]').first()).toBeVisible({ timeoutMs: 5_000 });

  await expectNoPageErrors(ft, 'gantt-gaps:delete-to-empty');

  // Case 8: default zoom level formats on /#/gantt-states (no zoomLevels
  // config): week default → day zoom-out → month zoom-in
  await openGanttStates(ft);
  const gantt = ft.getByTestId('gantt-default-zoom');
  await ft.expectWeb(gantt).toBeVisible({ timeoutMs: 15_000 });
  await ft.expectWeb(gantt.locator('[data-slot="gantt-bar"]').first()).toBeVisible({ timeoutMs: 15_000 });

  const scaleCellTexts = async (rowIndex: number): Promise<string[]> =>
    ft.evaluate(
      `(function(){
        var rows = document.querySelectorAll('[data-testid="gantt-default-zoom"] [data-slot="gantt-scale"] > div');
        var row = rows[${rowIndex}];
        if (!row) return [];
        return Array.from(row.querySelectorAll('[data-slot="gantt-scale-cell"]')).map(function (el) { return (el.textContent || '').trim(); });
      })()`,
    ) as unknown as Promise<string[]>;
  const scaleRowCount = async (): Promise<number> =>
    ft.evaluate(
      `document.querySelectorAll('[data-testid="gantt-default-zoom"] [data-slot="gantt-scale"] > div').length`,
    ) as unknown as Promise<number>;

  let rows = -1;
  for (let i = 0; i < 25; i++) {
    rows = await scaleRowCount();
    if (rows === 2) break;
    await sleep(200);
  }
  if (rows !== 2) throw new Error(`gantt-gaps: default zoom should render 2 scale rows, got ${rows}`);

  const weekTop = await scaleCellTexts(0);
  if (!(weekTop.length >= 1) || !weekTop.every((l) => /^20\d{2}$/.test(l))) {
    throw new Error(`gantt-gaps: week top labels not YYYY: ${JSON.stringify(weekTop)}`);
  }
  const weekBottom = await scaleCellTexts(1);
  if (!(weekBottom.length >= 5) || !weekBottom.every((l) => /^\d{1,2}$/.test(l))) {
    throw new Error(`gantt-gaps: week bottom labels not day-of-month: ${JSON.stringify(weekBottom)}`);
  }

  const zoomOut = gantt.locator('[data-slot="gantt-toolbar"] button').nth(0);
  const zoomIn = gantt.locator('[data-slot="gantt-toolbar"] button').nth(1);
  await resetStatesZoomToWeek(ft, scaleRowCount, scaleCellTexts);
  await zoomOut.click();
  for (let i = 0; i < 25; i++) {
    if ((await scaleRowCount()) === 1) break;
    await sleep(200);
  }
  if ((await scaleRowCount()) !== 1) throw new Error('gantt-gaps: zoom-out did not collapse to one scale row');
  const dayLabels = await scaleCellTexts(0);
  if (!(dayLabels.length >= 5) || !dayLabels.every((l) => /^\d{2}\/\d{2}$/.test(l))) {
    throw new Error(`gantt-gaps: day labels not MM/DD: ${JSON.stringify(dayLabels)}`);
  }

  await zoomIn.click();
  for (let i = 0; i < 25; i++) {
    if ((await scaleRowCount()) === 2) break;
    await sleep(200);
  }
  if ((await scaleRowCount()) !== 2) throw new Error('gantt-gaps: zoom-in did not restore two scale rows');
  await zoomIn.click();
  let monthTop: string[] = [];
  for (let i = 0; i < 25; i++) {
    monthTop = await scaleCellTexts(0);
    if (monthTop.length > 0 && monthTop.length <= 5) break;
    await sleep(200);
  }
  if (!(monthTop.length > 0 && monthTop.length <= 5)) {
    throw new Error(`gantt-gaps: month zoom top row should shrink to <=5 cells, got ${monthTop.length}`);
  }
  if (!monthTop.every((l) => /^20\d{2}$/.test(l))) {
    throw new Error(`gantt-gaps: month top labels not YYYY: ${JSON.stringify(monthTop)}`);
  }

  await expectNoPageErrors(ft, 'gantt-gaps:default-zoom-formats');

  return { cases: 8 };
}
