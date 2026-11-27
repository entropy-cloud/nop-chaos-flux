import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

async function waitSemanticallyVisible(ft: FtGlobal, cid: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const check = await ft.expect.cid(cid).visible();
    if (check.passed) return;
    if (Date.now() > deadline) throw new Error(`semantic visible gate failed for ${cid}: ${check.because}`);
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
}


/**
 * W2 WMS 拣货路径看板与波次管理页 (plan 799 — D2 §5 W2 断言清单 ①-⑤ + focus
 * ①-③).
 *
 * Migrated from tests/e2e/replication-wms-wave-picking.spec.ts (E3 Wave 6
 * batch 6 group C, engine swap; assertTrackedPageErrors → kernel white-box
 * expectNoPageErrors).
 *
 * Session-shape adaptation (single-document run): the mock wave board session
 * is MUTABLE and lives for the whole document — case order puts pristine
 * board assertions first; the release case (交互②) runs LAST so its expected
 * "PLANNED emptied / RELEASED 14" arithmetic holds after 交互① moved one card
 * (6 PLANNED + 8 RELEASED → release → 0 / 14, same expected totals), and its
 * rejected second release surfaces console/kernel error noise (old
 * allowConsoleErrors(1) precedent) with the trailing page-error check
 * intentionally omitted.
 *
 * TODO(migrate-debt): pointer drag substitution — the board's card drag runs
 * on native HTML5 drag via @atlaskit/pragmatic-drag-and-drop; the driver's
 * CDP mouse bridge cannot start a native HTML5 drag (kanban-demo.flux-spec.ts
 * header precedent), so 交互① drives the board's own keyboard drag contract
 * (Space pick + ArrowRight + Escape drop) instead — same onCardMove chain.
 * NOTE (2026-11-19 fix): the keyboard contract was dead on THIS board —
 * source-fed kanbans (`data: "${waveBoard}"`) render the skeleton/empty
 * branches (no boardRef div) while the source resolves, and the board-scoped
 * keydown effects in use-kanban-board-effects.ts never re-attached once the
 * real board mounted. Fixed at the root in kanban-board.tsx (boardLive dep);
 * inline-data boards (kanban-demo, lab) were unaffected.
 * TODO(migrate-debt): hasText filters / evaluateAll / locator.evaluate →
 * whole-page ft.evaluate probes; expect.poll → explicit retry loops.
 *
 * Session-shape addition (2026-11-19 fix): the runtime ALSO persists the
 * selected tab across hash-route remounts, so openW2 normalizes the tab back
 * to `board` after cases ③/④ visited lines/path — a hidden panel renders a
 * 0-height virtualized card list whose cards never become visible (probed:
 * tabsState lines:true, boardH 0, colBody list height 528 with 0 items).
  *
 * E5 T4 Wave 11 semantic rewrite: the wms-wave-picking-root arrival gate travels the kernel
 * semantic face (live probe 2026-11-28, selfCid=6 non-null). Adjudicated residuals with no
 * kernel semantic equivalent (Phase 3 terminal adjudication): the release-dialog real
 * input, the gantt/echarts-canvas data-slot internals, the amount/lines numeric reads, and
 * the evaluate probe reads stay locator- or probe-based; the complex-page-title h1 has no
 * cid anchor.
*/

const COUNTERS_KEY = '__replWmsCalls';
const HOOKS_KEY = '__replWmsTestHooks';
const BOARD = '[data-testid="wms-wave-picking-board"]';
const COLUMN = (stage: string) =>
  `${BOARD} [data-slot="kanban-column"][data-column-id="${stage}"]`;
const CARD = (waveId: string) => `${BOARD} [data-card-id="${waveId}"]`;
/** Total wave fixtures: 26 rows. */
const TOTAL_WAVES = 26;
/** wave-0001 line math (mock-backend-repl-wms createWaveLines(1)): pickedQty
 * starts at Σ 8+12+12+4 = 36. */
const WAVE1_PICKED_QTY_SUM = 36;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function retryEvaluate<T>(ft: FtGlobal, expression: string, check: (value: T) => boolean, timeoutMs: number, label: string): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  let last: T | undefined;
  while (Date.now() < deadline) {
    last = await ft.evaluate<T>(expression);
    if (check(last)) return last as T;
    await sleep(100);
  }
  throw new Error(`retry timeout (${label}): last ${JSON.stringify(last)}`);
}

async function callCount(ft: FtGlobal, endpoint: string): Promise<number> {
  const counters = await ft.evaluate<Record<string, number>>(
    `window[${JSON.stringify(COUNTERS_KEY)}] ?? {}`,
  );
  return counters[endpoint] ?? 0;
}

async function expectEndpointCall(ft: FtGlobal, endpoint: string, atLeast: number): Promise<void> {
  await retryEvaluate<number>(
    ft,
    `(window[${JSON.stringify(COUNTERS_KEY)}] ?? {})[${JSON.stringify(endpoint)}] ?? 0`,
    (value) => value >= atLeast,
    10_000,
    `${endpoint} >= ${atLeast}`,
  );
}

async function openW2(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  // Counters/hooks ACCUMULATE for the whole document: tab sources are fetched
  // once and served from the runtime's persisted source cache on later mounts,
  // so a per-case reset would make the 交互④ pickingTasks expectation
  // unsatisfiable (the fetch happened in an earlier epoch). Per-case deltas
  // use explicit before/after snapshots (waveMove / waveLines) instead.
  await ft.evaluate(
    `window[${JSON.stringify(COUNTERS_KEY)}] = window[${JSON.stringify(COUNTERS_KEY)}] ?? {}; window[${JSON.stringify(HOOKS_KEY)}] = window[${JSON.stringify(HOOKS_KEY)}] ?? {}; true`,
  );
  await ft.goto('/#/complex-pages/wms-wave-picking');
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('WMS 拣货路径看板与波次管理页', { timeoutMs: 30_000 });
  await waitSemanticallyVisible(ft, 'wms-wave-picking-root', 30_000);
  // Runtime scope (selected tab) survives the remount — a previous case may
  // have left path/lines selected; normalize to the board tab before waiting
  // for board cards (the hidden panel renders a 0-height virtualized list).
  const selectedTab = await ft.evaluate(
    `(() => { const t = Array.from(document.querySelectorAll('[data-slot="tabs-trigger"]')).find((el) => el.getAttribute('aria-selected') === 'true'); return t ? t.getAttribute('data-tab-value') : null; })()`,
  );
  if (selectedTab !== null && selectedTab !== 'board') {
    await openTab(ft, 'board');
  }
  // The zone filter also persists (交互⑤ leaves Z-A selected) — normalize to
  // 全部 so every case sees the full 26-card board.
  const zoneText = String(
    await ft.evaluate(
      `(() => { const el = document.querySelector('[data-testid="wms-wave-picking-zone-select"]'); return el ? (el.textContent || '') : ''; })()`,
    ),
  );
  if (!zoneText.includes('全部')) {
    await ft.getByTestId('wms-wave-picking-zone-select').locator('[data-slot="combobox-trigger"]').click();
    const allIndex = await retryEvaluate<number>(
      ft,
      `(() => { const items = Array.from(document.querySelectorAll('[data-slot="combobox-item"]')); return items.findIndex((el) => (el.textContent ?? '').includes('全部')); })()`,
      (index) => index >= 0,
      10_000,
      'combobox item containing 全部',
    );
    await ft.locator('[data-slot="combobox-item"]').nth(allIndex).click();
  }
  await ft.expectWeb(ft.locator(`${BOARD} [data-slot="kanban-card"]`).first()).toBeVisible({ timeoutMs: 30_000 });
}

async function openTab(ft: FtGlobal, tabValue: string): Promise<void> {
  await ft.locator(`[data-slot="tabs-trigger"][data-tab-value="${tabValue}"]`).click();
}

async function resetFocus(ft: FtGlobal): Promise<void> {
  await ft.evaluate(
    `(() => { const anchor = document.querySelector('[data-testid="complex-pages-back"]') ?? document.querySelector('a[href], button'); if (anchor instanceof HTMLElement) anchor.focus(); return true; })()`,
  );
}

/** Keyboard drag substitution (kanban-demo precedent, see header): pick the
 * card up with Space, move one column, drop with Escape. Returns the column
 * id the card ended in. */
async function keyboardDragCardToAdjacentColumn(ft: FtGlobal, cardId: string, direction: 'ArrowRight' | 'ArrowLeft'): Promise<string | null> {
  return ft.evaluate(`(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const fire = (el, key) => el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    const q = (id) => document.querySelector('[data-card-id="' + id + '"]');
    let el = q('${cardId}');
    if (!el) return null;
    el.focus();
    fire(el, ' ');
    await sleep(200);
    el = q('${cardId}');
    el.focus();
    fire(el, '${direction}');
    await sleep(300);
    el = q('${cardId}');
    el.focus();
    fire(el, 'Escape');
    await sleep(300);
    el = q('${cardId}');
    return el && el.closest('[data-column-id]') ? el.closest('[data-column-id]').getAttribute('data-column-id') : null;
  })()`);
}

export default async function wmsWavePicking(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1440, 900);

  // ── Case 前置 (pristine board): 4 个波次阶段列、26 张波次卡、列头件数合计 ──
  await openW2(ft);

  const columns = ft.locator(`${BOARD} [data-slot="kanban-column"]`);
  await ft.expectWeb(columns).toHaveCount(4);
  const columnIds = await ft.evaluate<string[]>(
    `Array.from(document.querySelectorAll(${JSON.stringify(`${BOARD} [data-slot="kanban-column"]`)})).map((el) => el.getAttribute('data-column-id'))`,
  );
  if (JSON.stringify(columnIds) !== JSON.stringify(['PLANNED', 'RELEASED', 'PICKING', 'DONE'])) {
    throw new Error(`kanban columns should be the four wave stages in lifecycle order, got ${JSON.stringify(columnIds)}`);
  }

  // All 26 wave fixtures render as cards across the board (≥4 per column).
  await ft.expectWeb(ft.locator(`${BOARD} [data-slot="kanban-card"]`)).toHaveCount(TOTAL_WAVES);
  await ft.expectWeb(ft.locator(`${COLUMN('PLANNED')} [data-slot="kanban-card"]`)).toHaveCount(7);
  await ft.expectWeb(ft.locator(`${COLUMN('RELEASED')} [data-slot="kanban-card"]`)).toHaveCount(7);
  await ft.expectWeb(ft.locator(`${COLUMN('PICKING')} [data-slot="kanban-card"]`)).toHaveCount(6);
  await ft.expectWeb(ft.locator(`${COLUMN('DONE')} [data-slot="kanban-card"]`)).toHaveCount(6);

  // columnAggregate (sum totalQty): PLANNED waves {1,5,9,13,17,21,25} →
  // totalQty 50+90+40+80+120+70+110 = 560.
  const plannedHeader = ft.locator(`${COLUMN('PLANNED')} [data-slot="kanban-column-aggregate"]`);
  await ft.expectWeb(plannedHeader).toContainText('件数');
  await ft.expectWeb(plannedHeader).toContainText('560');

  // The board is fed by the waveBoard endpoint; the summary table by waveFindPage.
  await expectEndpointCall(ft, 'ReplWms__waveBoard', 1);
  await expectEndpointCall(ft, 'ReplWms__waveFindPage', 1);
  await expectNoPageErrors(ft, 'replication-wms-wave-picking:board-preflight');

  // ── Case 交互① (pointer drag → keyboard drag substitution, see header):
  // 拖卡至 RELEASED → waveMove +1、列迁移、lastWaveMoveBody 逐字段命中（G2） ──
  await openW2(ft);

  const moveBefore = await callCount(ft, 'ReplWms__waveMove');

  // First PLANNED card → RELEASED (adjacent column to the right).
  const movedColumn = await keyboardDragCardToAdjacentColumn(ft, 'wave-0001', 'ArrowRight');
  if (movedColumn !== 'RELEASED') {
    throw new Error(`keyboard drag should move wave-0001 into RELEASED, landed in ${JSON.stringify(movedColumn)}`);
  }

  await expectEndpointCall(ft, 'ReplWms__waveMove', moveBefore + 1);

  // G2 (D2 §3.3 ③) — the request body is asserted FIELD BY FIELD (exact key
  // set + values): waveId = dragged card id; fromStatus = source column id;
  // toStatus = target column id.
  const moveBody = await ft.evaluate<Record<string, unknown>>(
    `(window[${JSON.stringify(HOOKS_KEY)}] ?? {}).lastWaveMoveBody ?? {}`,
  );
  const moveKeys = Object.keys(moveBody).sort().join(',');
  if (moveKeys !== 'fromStatus,toStatus,waveId') {
    throw new Error(`waveMove body keys should be exactly waveId,fromStatus,toStatus, got ${moveKeys}`);
  }
  if (moveBody.waveId !== 'wave-0001' || moveBody.fromStatus !== 'PLANNED' || moveBody.toStatus !== 'RELEASED') {
    throw new Error(`waveMove body should be {wave-0001, PLANNED→RELEASED}, got ${JSON.stringify(moveBody)}`);
  }

  // The ajax `then` refreshes the waveBoard source; the mock mutated session
  // state, so the card re-renders inside the RELEASED column (列迁移).
  await ft.expectWeb(ft.locator(CARD('wave-0001'))).toHaveAttribute('data-column-id', 'RELEASED', { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(`${COLUMN('PLANNED')} [data-slot="kanban-card"]`)).toHaveCount(6, { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(`${COLUMN('RELEASED')} [data-slot="kanban-card"]`)).toHaveCount(8, { timeoutMs: 15_000 });
  await expectNoPageErrors(ft, 'replication-wms-wave-picking:card-move');

  // ── Case 交互③: input-table 改实拣数量 → tfoot 合计按差值更新 + onRowChange
  // 刷新明细源 ──
  await openW2(ft);
  await openTab(ft, 'lines');
  const linesTable = ft.getByTestId('wms-wave-picking-lines');
  await ft.expectWeb(linesTable).toBeVisible({ timeoutMs: 15_000 });

  // wave-0001 has 4 deterministic pick lines.
  const rows = linesTable.locator('tbody tr');
  await ft.expectWeb(rows).toHaveCount(4);

  const tfootCells = linesTable.locator('[data-slot="input-table-summary-cell"]');
  const pickedCell = tfootCells.nth(4); // column order: lineNo/sku/location/qty/picked/amount
  await ft.expectWeb(pickedCell).toHaveText(String(WAVE1_PICKED_QTY_SUM));

  const linesBefore = await callCount(ft, 'ReplWms__waveLines');

  // Edit row 1 pickedQty 8 → 11 (Δ +3): the tfoot aggregate updates by the
  // same delta and summaryBinding keeps the form total in sync.
  const firstPicked = ft.locator(`[data-testid="wms-wave-picking-picked-qty"] input`).first();
  await firstPicked.fill('11');
  await ft.expectWeb(pickedCell).toHaveText(String(WAVE1_PICKED_QTY_SUM + 3), { timeoutMs: 10_000 });

  // summaryBinding wrote the amount sum into the form field — the summary
  // line reads the written-back field (单对象回写).
  const amountCell = tfootCells.nth(5);
  const amountSum = (await amountCell.text()).trim();
  await ft.expectWeb(ft.getByTestId('wms-wave-picking-amount-summary')).toContainText(amountSum);

  // onRowChange → component:refresh on the waveLines source → +1 fetch.
  await expectEndpointCall(ft, 'ReplWms__waveLines', linesBefore + 1);
  await expectNoPageErrors(ft, 'replication-wms-wave-picking:lines-edit');

  // ── Case 交互④: 拣货路径 gantt 渲染（15 行任务链 + bars）且 zoomLevels 缩放
  // 触发 onZoomChange ──
  await openW2(ft);
  await openTab(ft, 'path');
  const gantt = ft.getByTestId('wms-wave-picking-gantt');
  await ft.expectWeb(gantt).toBeVisible({ timeoutMs: 15_000 });

  // 3 zones × 5 chained picking tasks = 15 rows + 15 bars.
  await ft.expectWeb(gantt.locator('[data-slot="gantt-grid-row"]')).toHaveCount(15);
  await ft.expectWeb(gantt.locator('[data-slot="gantt-bars"] [data-task-id]')).toHaveCount(15);
  await expectEndpointCall(ft, 'ReplWms__pickingTasks', 1);

  // zoomLevels day/week/month; defaultZoom day → the default toolbar zoom-in
  // (second toolbar button) moves day → week and fires onZoomChange.
  const zoomLabel = ft.getByTestId('wms-wave-picking-zoom-label');
  await ft.expectWeb(zoomLabel).toContainText('当前缩放：day');
  await gantt.locator('[data-slot="gantt-toolbar"] button').nth(1).click();
  await ft.expectWeb(zoomLabel).toContainText('当前缩放：week', { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'replication-wms-wave-picking:gantt-zoom');

  // ── Case 交互⑤: zone 过滤 → waveBoard 重取且看板只留该分区卡片 ──
  await openW2(ft);

  const boardBefore = await callCount(ft, 'ReplWms__waveBoard');
  await ft.expectWeb(ft.locator(`${BOARD} [data-slot="kanban-card"]`)).toHaveCount(TOTAL_WAVES);

  await ft.getByTestId('wms-wave-picking-zone-select').locator('[data-slot="combobox-trigger"]').click();
  // hasText filter replacement: probe the rendered combobox items for Z-A.
  const zoneItemIndex = await retryEvaluate<number>(
    ft,
    `(() => { const items = Array.from(document.querySelectorAll('[data-slot="combobox-item"]')); return items.findIndex((el) => (el.textContent ?? '').includes('Z-A')); })()`,
    (index) => index >= 0,
    10_000,
    'combobox item containing Z-A',
  );
  await ft.locator('[data-slot="combobox-item"]').nth(zoneItemIndex).click();

  // dependsOn zoneFilter → the board source refetches with zone=Z-A.
  await expectEndpointCall(ft, 'ReplWms__waveBoard', boardBefore + 1);

  // Zone Z-A owns 9 of the 26 fixtures; every card description carries Z-A.
  await ft.expectWeb(ft.locator(`${BOARD} [data-slot="kanban-card"]`)).toHaveCount(9, { timeoutMs: 15_000 });
  const descriptions = await ft.evaluate<string[]>(
    `Array.from(document.querySelectorAll(${JSON.stringify(`${BOARD} [data-slot="kanban-card"]`)})).map((el) => el.textContent ?? '')`,
  );
  if (descriptions.length !== 9) throw new Error(`Z-A board should hold 9 cards, got ${descriptions.length}`);
  for (const text of descriptions) {
    if (!text.includes('Z-A')) throw new Error(`every Z-A board card description must carry Z-A, got ${JSON.stringify(text)}`);
  }
  await expectNoPageErrors(ft, 'replication-wms-wave-picking:zone-filter');

  // ── Case focus ①: 板 tab 首站可达（tab 链路落入波次分组看板 tab） ──
  await openW2(ft);
  await resetFocus(ft);

  const activeInside = () =>
    ft.evaluate<string | null>(
      `(() => { const active = document.activeElement; const root = document.querySelector('[data-testid="wms-wave-picking-root"]'); if (!active || !root || !root.contains(active)) return null; const trigger = active.closest('[data-slot="tabs-trigger"]'); return trigger?.getAttribute('data-tab-value') ?? (active.getAttribute('data-testid') ?? active.tagName); })()`,
    );

  let landed: string | null = null;
  for (let i = 0; i < 120 && landed === null; i += 1) {
    await ft.keyboard.press('Tab');
    landed = await activeInside();
  }
  if (!landed) throw new Error('tab must reach the page content');

  // Walk on until a tabs trigger takes focus — the board tab is the first
  // stop inside the tab strip (D2 §5 focus①: kanban 板 tab 首站).
  for (let i = 0; i < 60 && landed !== 'board'; i += 1) {
    await ft.keyboard.press('Tab');
    landed = await activeInside();
  }
  if (landed !== 'board') throw new Error(`tab walk should land on the board tab, got ${JSON.stringify(landed)}`);
  await expectNoPageErrors(ft, 'replication-wms-wave-picking:focus-board-tab');

  // ── Case focus ②: 释放确认 dialog 焦点入面板、Esc 返回触发按钮 ──
  await openW2(ft);

  const releaseTrigger = ft.getByTestId('wms-wave-picking-release-open');
  await releaseTrigger.click();
  const surface = ft.locator('[data-slot="dialog-surface"]').last();
  await ft.expectWeb(surface).toBeVisible({ timeoutMs: 5_000 });
  await retryEvaluate<boolean>(
    ft,
    `(() => { const surfaces = document.querySelectorAll('[data-slot="dialog-surface"]'); const top = surfaces[surfaces.length - 1]; const active = document.activeElement; return !!top && !!active && (active === top || top.contains(active)); })()`,
    (value) => value === true,
    5_000,
    'focus lands inside release dialog surface',
  );
  await ft.keyboard.press('Escape');
  await ft.expectWeb(surface).toHaveCount(0);
  await retryEvaluate<boolean>(
    ft,
    `(() => { const active = document.activeElement; return !!active && !!active.closest('[data-testid="wms-wave-picking-release-open"]'); })()`,
    (value) => value === true,
    10_000,
    'focus returns to the release-open trigger',
  );
  await expectNoPageErrors(ft, 'replication-wms-wave-picking:focus-release-dialog');

  // ── Case focus ③: input-table 实拣编辑器获焦且编辑后焦点驻留 ──
  await openW2(ft);
  await openTab(ft, 'lines');
  {
    const pickedInput = ft.locator(`[data-testid="wms-wave-picking-picked-qty"] input`).first();
    await ft.expectWeb(pickedInput).toBeVisible({ timeoutMs: 15_000 });
    await pickedInput.click();
    const focusedExpr = `(() => { const el = document.querySelector('[data-testid="wms-wave-picking-picked-qty"] input'); return document.activeElement === el; })()`;
    await retryEvaluate<boolean>(ft, focusedExpr, (v) => v === true, 5_000, 'picked editor focused after click');

    await pickedInput.fill('12');
    await retryEvaluate<boolean>(ft, focusedExpr, (v) => v === true, 5_000, 'picked editor keeps focus after fill');
    await ft.expectWeb(pickedInput).toHaveValue('12');

    // Tab from the editor stays inside the input-table (next cell editor).
    await ft.keyboard.press('Tab');
    const stillInsideTable = await ft.evaluate<boolean>(
      `(() => { const active = document.activeElement; const table = document.querySelector('[data-testid="wms-wave-picking-lines"]'); return !!active && !!table && table.contains(active); })()`,
    );
    if (!stillInsideTable) throw new Error('Tab from the picked editor must stay inside the input-table');
    await expectNoPageErrors(ft, 'replication-wms-wave-picking:focus-lines-editor');
  }

  // ── Case 交互② (runs LAST — expected rejection error noise): 波次释放 →
  // waveRelease +1 + toast + PLANNED 清空；二次释放命中拒绝分支 ──
  // The second (rejected) release reports its ActionResult through
  // onActionError (console.error + kernel error channel) — expected noise, so
  // no trailing expectNoPageErrors (old allowConsoleErrors(1) precedent).
  // After 交互① the board holds 6 PLANNED + 8 RELEASED; releasing moves all 6
  // into RELEASED → the old-case expected totals (0 / 14) still hold exactly.
  await openW2(ft);

  // First release: all PLANNED waves flip to RELEASED.
  await ft.getByTestId('wms-wave-picking-release-open').click();
  const releaseDialog = ft.getByTestId('wms-wave-picking-release-dialog');
  await ft.expectWeb(releaseDialog).toBeVisible({ timeoutMs: 5_000 });
  await ft.locator('[data-testid="wms-wave-picking-release-dialog"] [data-testid="wms-wave-picking-release-confirm"]').click();

  const releasedToast = await (async () => {
    const deadline = Date.now() + 10_000;
    while (Date.now() < deadline) {
      const text = await ft.evaluate<string>('document.body.innerText');
      if (text.includes('波次释放成功')) return true;
      await sleep(100);
    }
    return false;
  })();
  if (!releasedToast) throw new Error('release success toast not visible within 10s');
  await expectEndpointCall(ft, 'ReplWms__waveRelease', 1);
  await ft.expectWeb(releaseDialog).toHaveCount(0);

  // onSubmitSuccess refreshed the board — PLANNED is now empty.
  await ft.expectWeb(ft.locator(`${COLUMN('PLANNED')} [data-slot="kanban-card"]`)).toHaveCount(0, { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(`${COLUMN('RELEASED')} [data-slot="kanban-card"]`)).toHaveCount(14, { timeoutMs: 15_000 });

  // Second release: the mock guard returns `wave not in PLANNED` → the error
  // toast fires and the dialog stays open (close binds to success).
  await ft.getByTestId('wms-wave-picking-release-open').click();
  const releaseDialog2 = ft.getByTestId('wms-wave-picking-release-dialog');
  await ft.expectWeb(releaseDialog2).toBeVisible({ timeoutMs: 5_000 });
  await ft.locator('[data-testid="wms-wave-picking-release-dialog"] [data-testid="wms-wave-picking-release-confirm"]').click();

  const rejectedToast = await (async () => {
    const deadline = Date.now() + 10_000;
    while (Date.now() < deadline) {
      const text = await ft.evaluate<string>('document.body.innerText');
      if (text.includes('释放被拒绝：当前没有 PLANNED 状态的波次')) return true;
      await sleep(100);
    }
    return false;
  })();
  if (!rejectedToast) throw new Error('release rejection toast not visible within 10s');
  await ft.expectWeb(releaseDialog2).toBeVisible();
  await ft.keyboard.press('Escape');
  await ft.expectWeb(releaseDialog2).toHaveCount(0);
  await expectEndpointCall(ft, 'ReplWms__waveRelease', 2);

  return { cases: 9 };
}
