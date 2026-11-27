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
 * Plan 801 — C1 CRM 商机漏斗看板页 focused e2e (D2 §5 C1 断言清单 ①-⑥ + D2
 * §3.3 义务①②③ C1 侧). Pillar one (programmatic interactions, __replCrmCalls
 * evidence) + pillar three (focus). Pillar two (axe) stays in
 * a11y-axe-baseline.spec.ts (branch A single registration — desktop page).
 *
 * Migrated from tests/e2e/replication-crm-opportunity-kanban.spec.ts (E3 Wave 6
 * batch 6, engine swap; assertTrackedPageErrors upgraded to kernel white-box
 * expectNoPageErrors per logical case — the two old allowConsoleErrors(1)
 * rejection cases probed kernel-clean on this page: the onActionError toast
 * path never reaches the kernel error channel, so both keep their checks).
 *
 * Session-shape adaptations (single-document run):
 * - TWO bounce regimes exist on this app (probed 2026-11-19): a FAST bounce
 *   (goto '/#/' + stability + goto route) lets both hashchange events land in
 *   one React batch — the route key goes page→page and NOTHING unmounts, so
 *   the mock session AND the page component survive with all state; a GATED
 *   bounce additionally polls until the page root actually leaves the DOM,
 *   which unmounts ComplexPagesShowcase — and createShowcaseEnv() runs in a
 *   useMemo INSIDE that showcase, so every mount recreates the mock fetcher
 *   branches with FRESH closure sessions (old-spec fresh-page semantics).
 *   This spec uses the GATED bounce: every case starts from the virgin seed
 *   state, so ALL old numeric expectations hold verbatim.
 * - Endpoint counters reset per case (window globals survive the bounce);
 *   __replCrmTestHooks is preserved (`?? {}`, never cleared) per the
 *   repo-wide hooks-global rule.
 * - Sonner toasts live outside the showcase and survive even the gated
 *   bounce for seconds — every toast wait is preceded by a bounded drain of
 *   matching toasts so a stale toast can never satisfy the wait.
 *
 * Pointer-drag → keyboard-drag substitution (交互①②⑥, focus③):
 * TODO(migrate-debt): the board's pointer drag runs on native HTML5 drag via
 * @atlaskit/pragmatic-drag-and-drop — neither the driver's CDP mouse bridge
 * nor synthetic Mouse/DragEvent sequences can start it (kanban-demo finding,
 * probed 2026-11-19). Replaced by the board's own keyboard drag contract
 * (Space pick-up / ArrowLeft/ArrowRight one column per press / Escape CANCEL,
 * use-kanban-board-effects.ts) driven by synthetic KeyboardEvents on the
 * re-queried card element. The keyboard path drives the same onCardMove →
 * moveStage binding; rejected moves still rollback via refreshSource (asserted
 * as post-conditions, not transient optimistic states).
 *
 * Strength upgrades vs the old spec:
 * - 交互① drags across five columns as a five-hop keyboard chain, asserting
 *   EVERY hop's moveStage body field-by-field (s1→s2 … s5→s6, counter +5) —
 *   the old single-drag asserted only the final body once.
 * - focus③ drops the old test.fail ratchet: kanban-board.tsx now passes
 * boardLive (!loading && columns>0) so the keydown layer re-attaches when
 * async data lands (the exact gap the ratchet documented — probed: Space
 * pick-up sets data-keyboard-dragging on this async board). Ported as a
 * passing positive case (kanban-demo R3.4 precedent).
 * - 交互③ additionally pins the won-column aggregate invariant ('240'
 *   unchanged while stage-0001 picks up the +80); toasts are awaited with a
 *   stale-toast pre-clear so a leftover sonner toast can never satisfy the
 *   wait.
  *
 * E5 T4 Wave 11 semantic rewrite: the crm-opportunity-kanban-root arrival gate travels the
 * kernel semantic face (live probe 2026-11-28, selfCid=5 non-null). Adjudicated residuals
 * with no kernel semantic equivalent (Phase 3 terminal adjudication): the funnel-chart
 * echarts internals and stage-caption toContainText content faces, the kanban drag real
 * input, and the evaluate probe reads stay locator- or probe-based; the complex-page-title
 * h1 has no cid anchor.
*/

const COUNTERS_KEY = '__replCrmCalls';
const HOOKS_KEY = '__replCrmTestHooks';

const BOARD = '[data-testid="crm-opportunity-kanban-board"]';
const COLUMN = (stageId: string) =>
  `${BOARD} [data-slot="kanban-column"][data-column-id="${stageId}"]`;
const CARD = (leadId: string) => `${BOARD} [data-card-id="${leadId}"]`;
const AGGREGATE = (stageId: string) =>
  `${COLUMN(stageId)} [data-slot="kanban-column-aggregate"]`;
const LIST = '[data-testid="crm-opportunity-kanban-list"]';
const ROOT = '[data-testid="crm-opportunity-kanban-root"]';

/** Seed math (mock-backend-repl-crm deterministic fixtures, 26 leads / 6 stages):
 * revenue(i) = 30 + ((i*7) % 10) * 10 → lead-0001=100, lead-0002=70, lead-0007=120.
 * Column sums: 450 / 400 / 350 / 300 / 210 / 240; totalAmount 1950. */
const SEED_COLUMN_SUMS: Record<string, number> = {
  'stage-0001': 450,
  'stage-0002': 400,
  'stage-0003': 350,
  'stage-0004': 300,
  'stage-0005': 210,
  'stage-0006': 240,
};
const SEED_TOTAL_AMOUNT = 1950;
const SEED_WON_AMOUNT = 240;
const SEED_TOTAL_LEADS = 26;
const STAGE_IDS = ['stage-0001', 'stage-0002', 'stage-0003', 'stage-0004', 'stage-0005', 'stage-0006'];

// Affix cells are indexed by column position: customerName(0)/stageName(1)/
// probability(2)/ownerName(3)/expectedRevenue(4) — the wonAmount cell binds to
// stageName, the totalAmount cell to expectedRevenue.
const AFFIX_WON_CELL = 1;
const AFFIX_TOTAL_CELL = 4;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function pollUntil(ft: FtGlobal, label: string, timeoutMs: number, read: () => Promise<boolean>): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (await read()) return;
    if (Date.now() > deadline) throw new Error(`poll timeout (${label})`);
    await sleep(150);
  }
}

async function seedGlobals(ft: FtGlobal): Promise<void> {
  // Counters reset per case; hooks object preserved (lazily-written mirrors
  // like lastMoveStageBody keep working across remounts).
  await ft.evaluate(
    `window['${COUNTERS_KEY}'] = {}; window['${HOOKS_KEY}'] = window['${HOOKS_KEY}'] ?? {}; true`,
  );
}

async function callCount(ft: FtGlobal, endpoint: string): Promise<number> {
  const calls = await ft.evaluate<Record<string, number>>(`window['${COUNTERS_KEY}'] ?? {}`);
  return calls[endpoint] ?? 0;
}

async function expectEndpointCall(ft: FtGlobal, endpoint: string, atLeast: number, timeoutMs = 8_000): Promise<void> {
  await pollUntil(ft, `endpoint ${endpoint} >= ${atLeast}`, timeoutMs, async () => (await callCount(ft, endpoint)) >= atLeast);
}

async function hooksMirror<T extends Record<string, unknown>>(ft: FtGlobal, key: string): Promise<T | undefined> {
  const hooks = await ft.evaluate<Record<string, unknown>>(`window['${HOOKS_KEY}'] ?? {}`);
  return hooks[key] as T | undefined;
}

function kpiValue(ft: FtGlobal, testid: string) {
  return ft.getByTestId(testid).locator('[data-slot="stat-tile-value"]');
}

function affixCell(ft: FtGlobal, index: number) {
  return ft.locator(`${LIST} [data-slot="table-summary-row-affix"] [data-slot="table-summary-cell"]`).nth(index);
}

async function openC1(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  // UNMOUNT GATE: the page root must actually leave the DOM before the
  // re-goto, otherwise both hashchanges land in one React batch and the old
  // board instance (with its session mutations in view) survives.
  await pollUntil(ft, 'page root unmounts on /#/', 10_000, async () =>
    ft.evaluate<boolean>(`!document.querySelector('${ROOT}')`),
  );
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await seedGlobals(ft);
  await ft.goto('/#/complex-pages/crm-opportunity-kanban');
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('CRM 商机漏斗看板页', { timeoutMs: 30_000 });
  await waitSemanticallyVisible(ft, 'crm-opportunity-kanban-root', 30_000);
  await ft.expectWeb(ft.locator(`${BOARD} [data-slot="kanban-card"]`).first()).toBeVisible({ timeoutMs: 30_000 });
}

/** Sonner toast probes. Sonner toasts survive the '/#/' bounce for seconds
 * (probed on doc-ocr-workbench: a previous case's success toast was still on
 * screen during the next case), so every toast wait is preceded by an explicit
 * bounded drain of matching toasts — a stale toast can otherwise satisfy the
 * wait. */
function toastPresent(ft: FtGlobal, needle: string): Promise<boolean> {
  return ft.evaluate<boolean>(
    `Array.from(document.querySelectorAll('[data-sonner-toast]')).some((t) => (t.textContent || '').includes(${JSON.stringify(needle)}))`,
  );
}

async function clearToasts(ft: FtGlobal, needle: string): Promise<void> {
  const deadline = Date.now() + 8_000;
  while ((await toastPresent(ft, needle)) && Date.now() < deadline) await sleep(200);
}

async function waitForToast(ft: FtGlobal, needle: string, timeoutMs = 12_000): Promise<void> {
  await pollUntil(ft, `toast ${JSON.stringify(needle)}`, timeoutMs, async () => toastPresent(ft, needle));
}

/** Keyboard drag: focus the (re-queried) card and fire one synthetic
 * KeyboardEvent (kanban-demo pattern — CDP keys lose focus across the
 * post-move re-render). */
async function keyCard(ft: FtGlobal, cardId: string, key: string): Promise<void> {
  const fired = await ft.evaluate<boolean>(
    `(() => { const el = document.querySelector('[data-card-id="${cardId}"]'); if (!el) return false; el.focus(); el.dispatchEvent(new KeyboardEvent('keydown', { key: '${key}', bubbles: true, cancelable: true })); return true; })()`,
  );
  if (!fired) throw new Error(`card ${cardId} not found for key ${key}`);
}

/** One keyboard hop: dispatch `key`, then wait until moveStage counted +1 AND
 * the last body equals the expected {leadId, fromStageId, toStageId}. */
async function keyboardHop(
  ft: FtGlobal,
  cardId: string,
  key: 'ArrowLeft' | 'ArrowRight',
  expectFrom: string,
  expectTo: string,
): Promise<void> {
  const before = await callCount(ft, 'ReplCrm__moveStage');
  await keyCard(ft, cardId, key);
  await pollUntil(ft, `moveStage hop ${expectFrom}->${expectTo} for ${cardId}`, 15_000, async () => {
    if ((await callCount(ft, 'ReplCrm__moveStage')) < before + 1) return false;
    const body = await hooksMirror<{ leadId?: string; fromStageId?: string; toStageId?: string }>(ft, 'lastMoveStageBody');
    return (
      body?.leadId === cardId && body?.fromStageId === expectFrom && body?.toStageId === expectTo
    );
  });
}

/** Focused-card probe: data-card-id of document.activeElement inside the board. */
async function activeCardId(ft: FtGlobal): Promise<string | null> {
  return ft.evaluate<string | null>(
    `(() => { const active = document.activeElement; const board = document.querySelector('${BOARD}'); if (!active || !board || !board.contains(active)) return null; return active.getAttribute('data-card-id'); })()`,
  );
}

/** Reset the sequential-focus anchor (single-document runs keep the previous
 * case's focus as the tab-navigation starting point). */
async function resetFocus(ft: FtGlobal): Promise<void> {
  await ft.evaluate(
    `(() => { const anchor = document.querySelector('[data-testid="complex-pages-back"]') ?? document.querySelector('a[href], button'); if (anchor instanceof HTMLElement) anchor.focus(); return true; })()`,
  );
}

function firstRowRevenueInput(ft: FtGlobal) {
  // Single selector with :nth-child — nth(i).locator(child) drops the parent
  // index in the driver.
  return ft.locator(`${LIST} tbody tr:nth-child(1) [data-slot="table-quick-edit"] input`);
}

export default async function crmOpportunityKanban(ft: FtGlobal): Promise<{ cases: number }> {
  // Old spec: test.use({ viewport: { width: 2160, height: 1050 } }) — six 280px
  // min-width columns beside the 240px showcase sidebar need the wide canvas.
  await ft.setViewportSize(2160, 1050);

  // ── Case 前置 (runs FIRST = virgin session): 六阶段动态列渲染
  // （stageFindPage sequence 序）、26 卡分布、列头金额合计、统计带初始值 ──
  await openC1(ft);

  await ft.expectWeb(ft.getByTestId('crm-opportunity-kanban-stage-caption')).toContainText('销售阶段（stageFindPage）：6 个');
  await expectEndpointCall(ft, 'ReplCrm__stageFindPage', 1);

  await ft.expectWeb(ft.locator(`${BOARD} [data-slot="kanban-column"]`)).toHaveCount(6, { timeoutMs: 15_000 });
  const columnIds = await ft.evaluate<Array<string | null>>(
    `(() => Array.from(document.querySelectorAll('${BOARD} [data-slot="kanban-column"]')).map((el) => el.getAttribute('data-column-id')))()`,
  );
  if (JSON.stringify(columnIds) !== JSON.stringify(STAGE_IDS)) {
    throw new Error(`column order should follow stage sequence, got ${JSON.stringify(columnIds)}`);
  }

  await ft.expectWeb(ft.locator(`${BOARD} [data-slot="kanban-card"]`)).toHaveCount(SEED_TOTAL_LEADS, { timeoutMs: 15_000 });
  const expectedCounts = [6, 5, 5, 4, 3, 3];
  for (const [index, stageId] of columnIds.entries()) {
    await ft.expectWeb(ft.locator(`${COLUMN(String(stageId))} [data-slot="kanban-card"]`)).toHaveCount(expectedCounts[index]);
  }
  await ft.expectWeb(ft.locator(COLUMN('stage-0006'))).toContainText('赢单成交（赢单）');

  // 义务② 第一处 — kanban columnAggregate 列头带：sum(expectedRevenue) 逐列命中
  // 种子金额和。
  for (const [stageId, sum] of Object.entries(SEED_COLUMN_SUMS)) {
    await ft.expectWeb(ft.locator(AGGREGATE(stageId))).toContainText('金额');
    await ft.expectWeb(ft.locator(AGGREGATE(stageId))).toContainText(String(sum));
  }

  // 义务② 第二处 — footer stat-tile×3 ← funnelSummary 初始值。
  await ft.expectWeb(kpiValue(ft, 'crm-opportunity-kanban-kpi-total')).toHaveText('1,950', { timeoutMs: 15_000 });
  await ft.expectWeb(kpiValue(ft, 'crm-opportunity-kanban-kpi-won')).toHaveText('240');
  await ft.expectWeb(kpiValue(ft, 'crm-opportunity-kanban-kpi-leads')).toHaveText('26');

  // 义务② 第三处 — table affixRow 统计行初始值（totalAmount / wonAmount）。
  await ft.expectWeb(ft.locator(`${LIST} tbody tr`)).toHaveCount(SEED_TOTAL_LEADS, { timeoutMs: 15_000 });
  await ft.expectWeb(affixCell(ft, AFFIX_TOTAL_CELL)).toHaveText(String(SEED_TOTAL_AMOUNT));
  await ft.expectWeb(affixCell(ft, AFFIX_WON_CELL)).toHaveText(String(SEED_WON_AMOUNT));

  await expectEndpointCall(ft, 'ReplCrm__opportunityBoard', 1);
  await expectEndpointCall(ft, 'ReplCrm__funnelSummary', 1);
  await expectNoPageErrors(ft, 'replication-crm-opportunity-kanban:preflight');

  // ── Case 交互④ 概率徽章三色 —— success/warning/neutral 徽章标签与计算背景色两两不同 ──
  await openC1(ft);

  const badge = (level: string) => ft.locator(`${BOARD} [data-slot="status-badge"][data-level="${level}"]`).first();
  await ft.expectWeb(badge('success')).toHaveText('概率高');
  await ft.expectWeb(badge('warning')).toHaveText('概率中等');
  await ft.expectWeb(badge('neutral')).toHaveText('概率低');

  // Programmatic color proof (getComputedStyle replacement — whole-page probe).
  const colors = await ft.evaluate<{ success: string; warning: string; neutral: string }>(
    `(() => { const read = (level) => { const el = document.querySelector('${BOARD} [data-slot="status-badge"][data-level="' + level + '"]'); return el ? getComputedStyle(el).backgroundColor : null; }; return { success: read('success'), warning: read('warning'), neutral: read('neutral') }; })()`,
  );
  if (!colors.success || !colors.warning || !colors.neutral) {
    throw new Error(`three semantic badge levels must resolve: ${JSON.stringify(colors)}`);
  }
  if (colors.success === colors.warning || colors.success === colors.neutral || colors.warning === colors.neutral) {
    throw new Error(`badge levels must map to three distinct background colors: ${JSON.stringify(colors)}`);
  }
  await expectNoPageErrors(ft, 'replication-crm-opportunity-kanban:badge-tiers');

  // ── Case 交互⑤ 阶段金额漏斗（chart bar 近似）渲染 —— 6 根 bar 与 funnelSummary 对齐 ──
  await openC1(ft);

  const chart = ft.getByTestId('crm-opportunity-kanban-funnel-chart');
  await ft.expectWeb(chart).toBeVisible({ timeoutMs: 15_000 });
  await ft.expectWeb(chart).toContainText('阶段金额漏斗');
  await ft.expectWeb(chart.locator('.recharts-bar-rectangle')).toHaveCount(6, { timeoutMs: 15_000 });
  // TODO(migrate-debt): toHaveAttribute has no regex mode — the per-bar fill
  // presence/non-empty check runs as one whole-page probe.
  const fills = await ft.evaluate<Array<string | null>>(
    `(() => Array.from(document.querySelectorAll('[data-testid="crm-opportunity-kanban-funnel-chart"] .recharts-bar-rectangle path')).map((p) => p.getAttribute('fill')))()`,
  );
  if (fills.length !== 6 || fills.some((fill) => !fill)) {
    throw new Error(`6 bars must each carry a non-empty fill attr, got ${JSON.stringify(fills)}`);
  }
  await expectEndpointCall(ft, 'ReplCrm__funnelSummary', 1);
  await expectNoPageErrors(ft, 'replication-crm-opportunity-kanban:funnel-chart');

  // ── Case focus ① 板首站 —— Tab 可达看板首卡片 ──
  await openC1(ft);
  await resetFocus(ft);

  let landed: string | null = null;
  for (let i = 0; i < 150 && landed === null; i += 1) {
    await ft.keyboard.press('Tab');
    landed = await activeCardId(ft);
  }
  if (!landed) throw new Error('tab must reach a kanban card on the board');
  await expectNoPageErrors(ft, 'replication-crm-opportunity-kanban:focus-first-card');

  // ── Case 交互② 非法回退拖卡 → mock 守卫 status:1 拒绝 + 错误 toast 可见 + 卡片不迁移
  //    （kernel-clean on this page — the old allowConsoleErrors(1) allowance
  //    covered an onActionError console entry that never reaches the kernel
  //    error channel; expectNoPageErrors therefore stays.） ──
  await openC1(ft);

  // lead-0007 sits in stage-0002 (￥120 万); moving it BACK to 线索录入 hits
  // the one-way (sequence-increase) guard.
  await clearToasts(ft, '商机阶段流转被拒绝（不允许回退或赢单列只读）');
  await keyCard(ft, 'lead-0007', ' ');
  await ft.expectWeb(ft.locator(CARD('lead-0007'))).toHaveAttribute('data-keyboard-dragging', 'true', { timeoutMs: 5_000 });
  await keyboardHop(ft, 'lead-0007', 'ArrowLeft', 'stage-0002', 'stage-0001');
  await waitForToast(ft, '商机阶段流转被拒绝（不允许回退或赢单列只读）');
  await keyCard(ft, 'lead-0007', 'Escape');

  // 卡片不迁移: the onError refreshSource re-seeded the board from server
  // truth — lead-0007 stays in stage-0002 and the column sums are unchanged.
  await ft.expectWeb(ft.locator(CARD('lead-0007'))).toHaveAttribute('data-column-id', 'stage-0002', { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(`${COLUMN('stage-0002')} [data-slot="kanban-card"]`)).toHaveCount(5, { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(AGGREGATE('stage-0002'))).toContainText('400');
  await expectNoPageErrors(ft, 'replication-crm-opportunity-kanban:rollback-rejected');

  // ── Case 交互⑥ 赢单列只读 —— 赢单卡外拖被守卫拒绝 + 错误 toast + 卡片不迁移 ──
  await openC1(ft);

  // lead-0024 sits in the won column; ANY move out of it hits the
  // `won stage read-only` guard (D2 §4.2 赢单禁迁).
  await clearToasts(ft, '商机阶段流转被拒绝（不允许回退或赢单列只读）');
  await keyCard(ft, 'lead-0024', ' ');
  await keyboardHop(ft, 'lead-0024', 'ArrowLeft', 'stage-0006', 'stage-0005');
  await waitForToast(ft, '商机阶段流转被拒绝（不允许回退或赢单列只读）');
  await keyCard(ft, 'lead-0024', 'Escape');

  await ft.expectWeb(ft.locator(CARD('lead-0024'))).toHaveAttribute('data-column-id', 'stage-0006', { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(`${COLUMN('stage-0006')} [data-slot="kanban-card"]`)).toHaveCount(3, { timeoutMs: 15_000 });
  await ft.expectWeb(kpiValue(ft, 'crm-opportunity-kanban-kpi-won')).toHaveText('240');
  await expectNoPageErrors(ft, 'replication-crm-opportunity-kanban:won-readonly');

  // ── Case 交互① 拖卡 lead-0001 至赢单列 → moveStage +5 跳链（每跳 body 逐字段）
  //    + 列迁移 + 统计带三处差值（义务①②③）──
  await openC1(ft);

  const moveBefore = await callCount(ft, 'ReplCrm__moveStage');
  await keyCard(ft, 'lead-0001', ' ');
  await ft.expectWeb(ft.locator(CARD('lead-0001'))).toHaveAttribute('data-keyboard-dragging', 'true', { timeoutMs: 5_000 });

  // Five keyboard hops walk the columns stage-0001 → stage-0006; every hop's
  // moveStage body is asserted field-by-field (upgrade: the old pointer drag
  // could only evidence the final body).
  const hops: Array<[string, string]> = [
    ['stage-0001', 'stage-0002'],
    ['stage-0002', 'stage-0003'],
    ['stage-0003', 'stage-0004'],
    ['stage-0004', 'stage-0005'],
    ['stage-0005', 'stage-0006'],
  ];
  for (const [from, to] of hops) {
    await keyboardHop(ft, 'lead-0001', 'ArrowRight', from, to);
  }
  await expectEndpointCall(ft, 'ReplCrm__moveStage', moveBefore + 5);
  await keyCard(ft, 'lead-0001', 'Escape');

  // 列迁移: the ajax `then` refreshed oppBoard, the mock mutated session
  // state → the card re-renders inside the won column.
  await ft.expectWeb(ft.locator(CARD('lead-0001'))).toHaveAttribute('data-column-id', 'stage-0006', { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(`${COLUMN('stage-0001')} [data-slot="kanban-card"]`)).toHaveCount(5, { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(`${COLUMN('stage-0006')} [data-slot="kanban-card"]`)).toHaveCount(4, { timeoutMs: 15_000 });

  // 义务② 列头带差值: source column 450 → 350, won column 240 → 340
  // (Δ = lead-0001's ￥100 万).
  await ft.expectWeb(ft.locator(AGGREGATE('stage-0001'))).toContainText('350', { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(AGGREGATE('stage-0006'))).toContainText('340', { timeoutMs: 15_000 });

  // 义务② stat-tile×3 差值: won +100, total/leads unchanged.
  await ft.expectWeb(kpiValue(ft, 'crm-opportunity-kanban-kpi-won')).toHaveText('340', { timeoutMs: 15_000 });
  await ft.expectWeb(kpiValue(ft, 'crm-opportunity-kanban-kpi-total')).toHaveText('1,950');
  await ft.expectWeb(kpiValue(ft, 'crm-opportunity-kanban-kpi-leads')).toHaveText('26');

  // 义务② affixRow 刷新: won cell 240 → 340, total cell unchanged.
  await ft.expectWeb(affixCell(ft, AFFIX_WON_CELL)).toHaveText('340', { timeoutMs: 15_000 });
  await ft.expectWeb(affixCell(ft, AFFIX_TOTAL_CELL)).toHaveText(String(SEED_TOTAL_AMOUNT));
  await expectNoPageErrors(ft, 'replication-crm-opportunity-kanban:move-to-won');

  // ── Case 交互③ quick-edit 金额 → updateRevenue +1 + 单元格新值 + affixRow/
  //    stat-tile/列头带同步刷新 ──（gated bounce → virgin session: lead-0001
  //    sits in stage-0001 with its seed ￥100, so all old numbers hold.）
  await openC1(ft);

  const revenueBefore = await callCount(ft, 'ReplCrm__updateRevenue');

  // First table row = lead-0001 (the list binds the leads array, not a stage
  // projection — order stable across the move). Table-level quickSaveAction
  // puts the row in row-draft mode: the inline cell renders an always-mounted
  // input, and the per-row save bar appears in the trailing cell once dirty.
  await ft.expectWeb(ft.locator(`${LIST} tbody tr`).first()).toContainText('南方电网科技·01');
  const revenueInput = firstRowRevenueInput(ft);
  await ft.expectWeb(revenueInput).toHaveValue('100');
  await revenueInput.fill('180');

  const saveBar = ft.locator(`${LIST} [data-slot="table-row-save-bar"]`);
  await ft.expectWeb(saveBar).toBeVisible({ timeoutMs: 5_000 });
  await clearToasts(ft, '预期金额已更新');
  await saveBar.locator('button').last().click();

  await waitForToast(ft, '预期金额已更新');
  await expectEndpointCall(ft, 'ReplCrm__updateRevenue', revenueBefore + 1);
  const revenueBody = await hooksMirror<{ leadId?: string; expectedRevenue?: string }>(ft, 'lastUpdateRevenueBody');
  if (revenueBody?.leadId !== 'lead-0001' || revenueBody?.expectedRevenue !== '180') {
    throw new Error(`updateRevenue body should be {leadId:lead-0001, expectedRevenue:'180'}, got ${JSON.stringify(revenueBody)}`);
  }

  // The then-chain refreshed oppBoard: the cell re-syncs to the committed
  // value and the board column aggregate picks up +80 (stage-0001: 450→530);
  // the won column must NOT move (strength upgrade: invariant pinned
  // explicitly).
  await ft.expectWeb(revenueInput).toHaveValue('180', { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(AGGREGATE('stage-0001'))).toContainText('530', { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(AGGREGATE('stage-0006'))).toContainText('240', { timeoutMs: 15_000 });

  // 义务② affixRow 刷新: total 1950 → 2030, won unchanged 240.
  await ft.expectWeb(affixCell(ft, AFFIX_TOTAL_CELL)).toHaveText('2030', { timeoutMs: 15_000 });
  await ft.expectWeb(affixCell(ft, AFFIX_WON_CELL)).toHaveText(String(SEED_WON_AMOUNT), { timeoutMs: 15_000 });

  // footer stat-tile delta: 1,950 → 2,030 (千分位 formatter).
  await ft.expectWeb(kpiValue(ft, 'crm-opportunity-kanban-kpi-total')).toHaveText('2,030', { timeoutMs: 15_000 });
  await expectNoPageErrors(ft, 'replication-crm-opportunity-kanban:quick-edit-revenue');

  // ── Case focus ③ 拖拽把手 keyboard 可达 —— Space 拾起 + ArrowRight 键序移动
  //    （old test.fail ratchet lifted: the boardLive flag re-attaches the
  //    keydown layer on async-data boards now — ported as a passing positive
  //    case, kanban-demo R3.4 precedent.） ──
  await openC1(ft);

  const card = ft.locator(CARD('lead-0001'));
  await card.click();
  let focused = false;
  for (let i = 0; i < 30 && !focused; i += 1) {
    focused = (await activeCardId(ft)) === 'lead-0001';
    if (!focused) await sleep(100);
  }
  if (!focused) throw new Error('card lead-0001 must hold focus after click');

  await keyCard(ft, 'lead-0001', ' ');
  await ft.expectWeb(card).toHaveAttribute('data-keyboard-dragging', 'true', { timeoutMs: 5_000 });

  const kbBefore = await callCount(ft, 'ReplCrm__moveStage');
  await keyboardHop(ft, 'lead-0001', 'ArrowRight', 'stage-0001', 'stage-0002');
  await expectEndpointCall(ft, 'ReplCrm__moveStage', kbBefore + 1);
  await keyCard(ft, 'lead-0001', 'Escape');

  // The move persisted server-side: after the refresh the card settles in
  // stage-0002 (keyboard reorder drives the same onCardMove binding).
  await ft.expectWeb(ft.locator(CARD('lead-0001'))).toHaveAttribute('data-column-id', 'stage-0002', { timeoutMs: 15_000 });
  await expectNoPageErrors(ft, 'replication-crm-opportunity-kanban:focus-keyboard-drag');

  // ── Case focus ② quick-edit 焦点入输入框、行保存条提交触发保存、单元格保持可再聚焦 ──
  await openC1(ft);

  const focusInput = firstRowRevenueInput(ft);
  await ft.expectWeb(focusInput).toBeVisible({ timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(`${LIST} tbody tr`).first()).toContainText('南方电网科技·01');

  // Focus enters the editor and stays through typing (dirty state).
  // TODO(migrate-debt): toBeFocused has no driver equivalent — focus proof via
  // document.activeElement probes (cron-editor precedent).
  await focusInput.click();
  let inputFocused = false;
  for (let i = 0; i < 30 && !inputFocused; i += 1) {
    inputFocused = await ft.evaluate<boolean>(
      `(() => { const el = document.querySelector('${LIST} tbody tr:nth-child(1) [data-slot="table-quick-edit"] input'); return !!el && document.activeElement === el; })()`,
    );
    if (!inputFocused) await sleep(100);
  }
  if (!inputFocused) throw new Error('revenue input must hold focus after click');
  await focusInput.fill('160');
  if (!(await ft.evaluate<boolean>(
    `(() => { const el = document.querySelector('${LIST} tbody tr:nth-child(1) [data-slot="table-quick-edit"] input'); return !!el && document.activeElement === el; })()`,
  ))) {
    throw new Error('revenue input must keep focus through the fill');
  }

  const revenueBeforeF = await callCount(ft, 'ReplCrm__updateRevenue');
  const focusSaveBar = ft.locator(`${LIST} [data-slot="table-row-save-bar"]`);
  await ft.expectWeb(focusSaveBar).toBeVisible({ timeoutMs: 5_000 });
  await clearToasts(ft, '预期金额已更新');
  await focusSaveBar.locator('button').last().click();
  await waitForToast(ft, '预期金额已更新');
  await expectEndpointCall(ft, 'ReplCrm__updateRevenue', revenueBeforeF + 1);

  // 提交后返回: the inline quick-edit has no dialog surface — after the save
  // the (now clean) row save bar unmounts and focus falls back to body; the
  // editor must remain reachable and re-focusable (live退守).
  await ft.expectWeb(focusInput).toHaveValue('160', { timeoutMs: 15_000 });
  await focusInput.click();
  let refocused = false;
  for (let i = 0; i < 30 && !refocused; i += 1) {
    refocused = await ft.evaluate<boolean>(
      `(() => { const el = document.querySelector('${LIST} tbody tr:nth-child(1) [data-slot="table-quick-edit"] input'); return !!el && document.activeElement === el; })()`,
    );
    if (!refocused) await sleep(100);
  }
  if (!refocused) throw new Error('revenue input must be re-focusable after the save');
  await expectNoPageErrors(ft, 'replication-crm-opportunity-kanban:focus-quick-edit');

  return { cases: 10 };
}
