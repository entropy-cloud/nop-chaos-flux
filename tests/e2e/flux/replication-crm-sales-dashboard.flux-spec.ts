import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E5 T4 Wave 10 adjudication: zero converted sites. Live probe 2026-11-28:
 * crm-sales-dashboard-root has selfCid=7 but the spec has no arrival
 * toBeVisible gate on it — the visible faces are toContainText content
 * assertions (bare-cid conversion would be a strength downgrade) and the
 * focus/state checks are evaluate probe faces; the echarts canvas descendant
 * chains are compound selectors. Phase 3 terminal adjudication.
 */

/**
 * C3 CRM 销售驾驶舱页 (plan 803 — D2 §5 C3 断言清单 ①-④ + focus ①-③).
 *
 * Migrated from tests/e2e/replication-crm-sales-dashboard.spec.ts (E3 Wave 12
 * download family). Engine adaptations (single-document run):
 * - reload disabled → bounce pattern; counters/hooks reset per case in openC3
 *   (mes-work-reporting exemplar precedent);
 * - seedReplicationCounters (addInitScript) → post-boot ft.evaluate reset —
 *   the counters are consulted lazily at fetch time, which satisfies the
 *   adjudicated wave-12 initScript semantics;
 * - expect.poll / waitForTimeout → explicit retryEvaluate loops;
 * - toBeFocused → activeElement evaluate probes;
 * - getByRole(option).click → combobox item text probe + nth click.
 *
 * Live gap carried over verbatim (W1 勘误 5 discipline): the D2 §5 ② pixel
 * hit-test path (convertToPixel → real mouse click) does not reach the
 * instance click handler on echarts 6.1 line series (see old spec header for
 * the investigation record) — the SAME action chain is driven through the
 * instance-level seam (`chart.trigger('click', params)`), which is exactly
 * what the echarts→flux events bridge consumes.
 *
 * Case order: the expected-rejection case (交互④b) surfaces console/kernel
 * noise (old allowConsoleErrors(1) precedent) and runs LAST so its tracked
 * error cannot pollute other cases' expectNoPageErrors.
 *
 * Upgrade points: kernel white-box expectNoPageErrors per clean case; 交互④
 * now ALSO arms the real CDP download bridge and asserts the browser
 * download began (the old spec only asserted toast + hook shape); stability
 * waits replace blind waits.
 */

const COUNTERS_KEY = '__replCrmCalls';
const HOOKS_KEY = '__replCrmTestHooks';
const GRID = '[data-testid="crm-sales-dashboard-grid"]';
const TREND_INSTANCE_KEY = '__flux_echarts_crm-sales-dashboard-trend';

const FILTER_DEFAULTS: Array<[string, string]> = [
  ['crm-sales-dashboard-filter-period', '全部期间'],
  ['crm-sales-dashboard-filter-territory', '全部大区'],
  ['crm-sales-dashboard-filter-team', '全部团队'],
];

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

// NOTE: ft.evaluate returns a LIVE view of the page object — snapshot reads
// must be deep-copied or the 'before' baseline mutates under our feet.
async function readCalls(ft: FtGlobal): Promise<Record<string, number>> {
  const live = await ft.evaluate<Record<string, number>>(`window[${JSON.stringify(COUNTERS_KEY)}] ?? {}`);
  return JSON.parse(JSON.stringify(live)) as Record<string, number>;
}

async function callCount(ft: FtGlobal, endpoint: string): Promise<number> {
  return (await readCalls(ft))[endpoint] ?? 0;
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

function hooksData(ft: FtGlobal): Promise<Record<string, unknown>> {
  return ft.evaluate<Record<string, unknown>>(`JSON.parse(JSON.stringify(window[${JSON.stringify(HOOKS_KEY)}] ?? {}))`);
}

/** getByText replacement: poll document.body.innerText for a needle. */
async function waitForBodyText(ft: FtGlobal, needle: string, timeoutMs = 10_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const text = await ft.evaluate<string>('document.body.innerText');
    if (text.includes(needle)) return;
    await sleep(100);
  }
  throw new Error(`body text "${needle}" not visible within ${timeoutMs}ms`);
}

/** Select a combobox option by visible label (getByRole('option') replacement). */
async function selectComboboxOption(ft: FtGlobal, triggerTestid: string, label: string): Promise<void> {
  await ft.getByTestId(triggerTestid).locator('[data-slot="combobox-trigger"]').click();
  const index = await retryEvaluate<number>(
    ft,
    `(() => { const items = Array.from(document.querySelectorAll('[data-slot="combobox-item"]')); return items.findIndex((el) => (el.textContent ?? '').trim() === ${JSON.stringify(label)} || (el.textContent ?? '').includes(${JSON.stringify(label)})); })()`,
    (i) => i >= 0,
    10_000,
    `combobox item ${label}`,
  );
  await ft.locator('[data-slot="combobox-item"]').nth(index).click();
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
}

/** kpi stat-tile numeric slot (prefix/suffix render in sibling slots). */
function kpiValue(ft: FtGlobal, testid: string) {
  return ft.getByTestId(testid).locator('[data-slot="stat-tile-value"]');
}

async function openC3(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  // Single-document run: sonner toasts outlive page remounts — wait for
  // leftovers to dismiss so per-case toast assertions stay scoped.
  await retryEvaluate<number>(
    ft,
    `document.querySelectorAll('[data-sonner-toast]').length`,
    (count) => count === 0,
    9_000,
    'leftover toasts dismissed',
  );
  // Counters/hooks ACCUMULATE for the whole document (mes-work-reporting
  // exemplar): the runtime serves remount fetches from its persisted source
  // cache, so a per-case reset would never be re-populated and per-case
  // before/after snapshots are the fresh-page equivalent.
  await ft.evaluate(
    `window[${JSON.stringify(COUNTERS_KEY)}] = window[${JSON.stringify(COUNTERS_KEY)}] ?? {}; window[${JSON.stringify(HOOKS_KEY)}] = window[${JSON.stringify(HOOKS_KEY)}] ?? {}; true`,
  );
  await ft.goto('/#/complex-pages/crm-sales-dashboard');
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('CRM 销售驾驶舱页', { timeoutMs: 30_000 });
  await ft.expectWeb(ft.locator(GRID)).toHaveAttribute('data-panel-count', '7', { timeoutMs: 30_000 });
  // echarts 趋势实例挂载（canvas 渲染 = 非 empty 态）+ 观察锚点就绪——钻取
  // seam（交互②/focus③）依赖该实例句柄。
  await ft.expectWeb(
    ft.locator('[data-testid="crm-sales-dashboard-trend"] [data-slot="echarts-canvas"]'),
  ).toBeVisible({ timeoutMs: 30_000 });
  await retryEvaluate<boolean>(
    ft,
    `Boolean(window[${JSON.stringify(TREND_INSTANCE_KEY)}])`,
    (v) => v === true,
    15_000,
    'trend instance exposed',
  );
  // Session-shape normalization: the runtime persists the filter form across
  // hash-route remounts — restore the 全部-period baseline face (old spec
  // relied on fresh pages) so per-case endpoint/KPI expectations hold.
  let changed = false;
  for (const [triggerTestid, defaultLabel] of FILTER_DEFAULTS) {
    const triggerText = String(
      await ft.evaluate(
        `(() => { const el = document.querySelector('[data-testid="${triggerTestid}"] [data-slot="combobox-trigger"]'); return el ? (el.textContent ?? '') : ''; })()`,
      ),
    );
    if (!triggerText.includes(defaultLabel)) {
      await selectComboboxOption(ft, triggerTestid, defaultLabel);
      changed = true;
    }
  }
  if (changed) {
    await ft.getByTestId('crm-sales-dashboard-filter-submit').click();
    await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 });
  }

  // Kernel stability can return BEFORE the runtime's lazy first-mount fetch
  // cascade (probe evidence: counters still empty at stability, fetches land
  // ~1s later) — gate the FIRST open on the cascade landing so the pristine
  // 前置 case sees a fully fetched page. Later opens may be fully cache-served
  // (persisted source cache → zero new fetches), so the gate is first-open
  // only.
  const kpiCount = await ft.evaluate<number>(
    `(window[${JSON.stringify(COUNTERS_KEY)}] ?? {})[${JSON.stringify('ReplCrm__dashboardKpi')}] ?? 0`,
  );
  if (kpiCount === 0) {
    await retryEvaluate<number>(
      ft,
      `(window[${JSON.stringify(COUNTERS_KEY)}] ?? {})[${JSON.stringify('ReplCrm__dashboardKpi')}] ?? 0`,
      (value) => value >= 1,
      20_000,
      'first-mount fetch cascade landed (dashboardKpi >= 1)',
    );
  }
}

/** Drive the trend chart's click seam for the 3rd category point (2026-07). */
async function triggerTrendPointClick(ft: FtGlobal, requireResult: boolean): Promise<{ month: unknown; value: unknown } | null> {
  return ft.evaluate(`(() => {
    const holder = window[${JSON.stringify(TREND_INSTANCE_KEY)}];
    const chart = holder && holder.chart;
    if (!chart) return null;
    const option = chart.getOption();
    const month = option.xAxis[0].data[2];
    const value = option.series[0].data[2];
    chart.trigger('click', {
      type: 'click',
      componentType: 'series',
      componentSubType: 'line',
      seriesType: 'line',
      seriesIndex: 0,
      name: month,
      value,
    });
    return { month, value };
  })()`).then((result) => {
    if (requireResult && (!result || result.month !== '2026-07')) {
      throw new Error(`trend instance must expose the third category point (2026-07), got ${JSON.stringify(result)}`);
    }
    return result as { month: unknown; value: unknown } | null;
  });
}

export default async function crmSalesDashboard(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1440, 900);

  // ── Case 前置: dashboard 七面板渲染 + KPI 四 tile 初始值 + forecast caption
  // + 报表六行 + drillRows 不预取 ──
  await openC3(ft);

  // KPI 阵列 ← dashboardKpi flat map（'' 期间基线 1950 / 32 / 86 / 92）。
  await ft.expectWeb(kpiValue(ft, 'crm-sales-dashboard-kpi-funnel')).toHaveText('1,950', { timeoutMs: 15_000 });
  await ft.expectWeb(kpiValue(ft, 'crm-sales-dashboard-kpi-conversion')).toHaveText('32');
  await ft.expectWeb(kpiValue(ft, 'crm-sales-dashboard-kpi-forecast')).toHaveText('86');
  await ft.expectWeb(kpiValue(ft, 'crm-sales-dashboard-kpi-quota')).toHaveText('92');
  await expectEndpointCall(ft, 'ReplCrm__dashboardKpi', 1);

  // forecast 口径 caption（forecastAccuracy 消费面）。
  await ft.expectWeb(ft.getByTestId('crm-sales-dashboard-forecast-caption')).toContainText(
    '预测 2400 万 · 实际 2064 万 · 准确率 86%',
  );
  await expectEndpointCall(ft, 'ReplCrm__forecastAccuracy', 1);

  // echarts 趋势渲染面已由 openC3 等待（canvas + 观察锚点）。
  await expectEndpointCall(ft, 'ReplCrm__dashboardTrend', 1);

  // 报表区块 panel table ← funnelSummary.stages（sequence DESC：赢单成交首行）。
  const reportTable = ft.getByTestId('crm-sales-dashboard-report-table');
  await ft.expectWeb(reportTable.locator('tbody tr')).toHaveCount(6, { timeoutMs: 15_000 });
  await ft.expectWeb(reportTable.locator('tbody tr').first()).toContainText('赢单成交');
  await expectEndpointCall(ft, 'ReplCrm__funnelSummary', 1);

  // 钻取源 initFetch: false —— 不点击不取数（W3 batchTrace 先例）。
  if ((await callCount(ft, 'ReplCrm__drillRows')) !== 0) {
    throw new Error('drill source must not be prefetched (initFetch: false)');
  }
  await expectNoPageErrors(ft, 'replication-crm-sales-dashboard:preflight');

  // ── Case 交互①: 切 periodId + 查询 → 四 data-source 计数各 +1 + KPI 文本更新
  //（dashboardKpi 2026-09 面）──
  await openC3(ft);

  const before = await readCalls(ft);

  await selectComboboxOption(ft, 'crm-sales-dashboard-filter-period', '2026-09');
  await ft.getByTestId('crm-sales-dashboard-filter-submit').click();

  // D2 §5 ①: 级联四源各 +1（refreshSource 顶层 targetId then 链）。
  for (const endpoint of ['ReplCrm__dashboardKpi', 'ReplCrm__dashboardTrend', 'ReplCrm__funnelSummary', 'ReplCrm__forecastAccuracy']) {
    await expectEndpointCall(ft, endpoint, (before[endpoint] ?? 0) + 1);
  }

  // KPI 文本更新：2026-09 面 720 / 35 / 89 / 96。
  await ft.expectWeb(kpiValue(ft, 'crm-sales-dashboard-kpi-funnel')).toHaveText('720', { timeoutMs: 15_000 });
  await ft.expectWeb(kpiValue(ft, 'crm-sales-dashboard-kpi-conversion')).toHaveText('35');
  await ft.expectWeb(kpiValue(ft, 'crm-sales-dashboard-kpi-forecast')).toHaveText('89');
  await ft.expectWeb(kpiValue(ft, 'crm-sales-dashboard-kpi-quota')).toHaveText('96');

  // caption 期间面联动。
  await ft.expectWeb(ft.getByTestId('crm-sales-dashboard-forecast-caption')).toContainText('当前期间：2026-09');
  await expectNoPageErrors(ft, 'replication-crm-sales-dashboard:interaction-1');

  // ── Case 交互①b: 大区 + 团队筛选 → dashboardKpi 请求携带 territoryId/teamId
  // + 漏斗总额按范围切片（720×0.5×0.6=216）──
  await openC3(ft);

  await selectComboboxOption(ft, 'crm-sales-dashboard-filter-period', '2026-09');
  await selectComboboxOption(ft, 'crm-sales-dashboard-filter-territory', '华东');
  await selectComboboxOption(ft, 'crm-sales-dashboard-filter-team', '大客户组');
  await ft.getByTestId('crm-sales-dashboard-filter-submit').click();

  // Plan 819 P1 C3-1: the 大区/团队 selects now reach the data layer — the
  // request carries both dimensions and the money-valued KPI is sliced.
  await ft.expectWeb(kpiValue(ft, 'crm-sales-dashboard-kpi-funnel')).toHaveText('216', { timeoutMs: 15_000 });
  await ft.expectWeb(kpiValue(ft, 'crm-sales-dashboard-kpi-conversion')).toHaveText('35');
  const query = await ft.evaluate<Record<string, unknown> | undefined>(
    `(window[${JSON.stringify(HOOKS_KEY)}] ?? {}).lastDashboardKpiQuery`,
  );
  if (JSON.stringify(query) !== JSON.stringify({ periodId: '2026-09', territoryId: 'east', teamId: 'key-account' })) {
    throw new Error(`lastDashboardKpiQuery should be the 3-dimension slice, got ${JSON.stringify(query)}`);
  }
  await expectNoPageErrors(ft, 'replication-crm-sales-dashboard:interaction-1b');

  // ── Case 交互②: echarts 点击序列点 → 钻取参数链
  // setValue→refreshSource→openDialog：drillRows 参数命中 + dialog 三行（G8）──
  await openC3(ft);

  // D2 §5 ②「实例求命中点」：经暴露实例取第 3 个序列点的真实 option 参数
  //（2026-07, 380），在实例级 seam（Eventful.trigger — echarts→flux events
  // bridge 的消费面）驱动点击；像素级真实点击不可达为 chart owner live gap
  //（见文件头注）。renderer 桥接（events raw schema → dispatch
  // evaluationBindings `${event.name}`）由此全链验证。
  const clicked = await triggerTrendPointClick(ft, true);

  // 参数链 step 2 证据：drillRows 取数 +1 且参数命中 2026-07。
  await expectEndpointCall(ft, 'ReplCrm__drillRows', 1);
  const hooks = await hooksData(ft);
  if (hooks.lastDrillRowsMonth !== '2026-07') {
    throw new Error(`drillRows should carry month 2026-07, got ${JSON.stringify(hooks.lastDrillRowsMonth)} (clicked ${JSON.stringify(clicked)})`);
  }

  // 参数链 step 3：dialog 标题读页作用域 drillMonth（W3 参数链先例），表格渲染
  // 月度派生行（month index 2 → 3 行）。
  const dialog = ft.getByTestId('crm-sales-dashboard-drill-dialog');
  await ft.expectWeb(dialog).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(dialog).toContainText('2026-07 成交明细');
  const drillTable = ft.getByTestId('crm-sales-dashboard-drill-table');
  await ft.expectWeb(drillTable.locator('tbody tr')).toHaveCount(3, { timeoutMs: 10_000 });
  await ft.expectWeb(drillTable.locator('tbody tr').first()).toContainText('DL-2026-07-1');

  await ft.keyboard.press('Escape');
  await ft.expectWeb(dialog).toHaveCount(0);
  await expectNoPageErrors(ft, 'replication-crm-sales-dashboard:interaction-2');

  // ── Case 交互③: 漏斗 bar panel 渲染断言 —— 6 根 bar 与
  // dashboardTrend.funnelStages 对齐（G1）──
  await openC3(ft);

  const chart = ft.getByTestId('crm-sales-dashboard-funnel-chart');
  await ft.expectWeb(chart).toBeVisible({ timeoutMs: 15_000 });
  // 面板标题渲染在 panel chrome（dashboard-panel-title），在 chart 节点外层
  // —— 断言落在 panel wrapper 上。
  await ft.expectWeb(ft.locator('[data-panel-id="funnel-bar"]')).toContainText('漏斗分布');

  // recharts bar surfaces: one rectangle per stage amount（6 阶段，sequence
  // DESC 漏斗序），fill 非空为程序化"bar 渲染"证明（C1 交互⑤ 同款）。
  await ft.expectWeb(chart.locator('.recharts-bar-rectangle')).toHaveCount(6);
  await retryEvaluate<string[]>(
    ft,
    `Array.from(document.querySelectorAll('[data-testid="crm-sales-dashboard-funnel-chart"] .recharts-bar-rectangle path')).map((p) => p.getAttribute('fill') ?? '')`,
    (fills) => fills.length === 6 && fills.every((fill) => fill.length > 0),
    15_000,
    '6 bar paths with non-empty fill',
  );
  await expectEndpointCall(ft, 'ReplCrm__dashboardTrend', 1);
  await expectNoPageErrors(ft, 'replication-crm-sales-dashboard:interaction-3');

  // ── Case 交互④: 下载阶段报表 → download 动作 + reportDownload +1
  // + {url,filename} live 形状（G6）+ 真实浏览器下载事件（升级点）──
  await openC3(ft);

  const download = await ft.waitForDownload(async () => {
    await ft.getByTestId('crm-sales-dashboard-export').click();
  });
  if (!download.suggestedFilename) {
    throw new Error('browser download event must fire with a suggestedFilename');
  }

  await waitForBodyText(ft, '阶段报表已生成并开始下载');
  await expectEndpointCall(ft, 'ReplCrm__reportDownload', 1);
  const hooks4 = await hooksData(ft);
  if (JSON.stringify(hooks4.lastReportDownloadQuery ?? {}) !== JSON.stringify({ report: 'stageFunnel', format: 'xlsx' })) {
    throw new Error(`lastReportDownloadQuery should be {report: stageFunnel, format: xlsx}, got ${JSON.stringify(hooks4.lastReportDownloadQuery)}`);
  }
  await expectNoPageErrors(ft, 'replication-crm-sales-dashboard:interaction-4');

  // ── Case focus ①: 过滤区首控件可达（Tab 首站落入期间下拉）──
  await openC3(ft);

  const activeInside = () =>
    ft.evaluate<string | null>(
      `(() => { const active = document.activeElement; const root = document.querySelector('[data-testid="crm-sales-dashboard-root"]'); if (!active || !root || !root.contains(active)) return null; if (active.closest('[data-slot="combobox-trigger"]')) return 'period-filter'; return active.getAttribute('data-testid') ?? active.tagName; })()`,
    );

  let landed: string | null = null;
  for (let i = 0; i < 120 && landed === null; i += 1) {
    await ft.keyboard.press('Tab');
    landed = await activeInside();
  }
  if (landed !== 'period-filter') throw new Error(`tab walk should land in the period filter, got ${JSON.stringify(landed)}`);
  await expectNoPageErrors(ft, 'replication-crm-sales-dashboard:focus-1');

  // ── Case focus ②: Tab 链保持页面内可达交互元素（live 缺口如实登记：
  // stat-tile 无 tabindex 不可聚焦）──
  // D2 §5 focus ②「KPI tab 抽 1 可达」：live stat-tile 渲染为纯 div 组合
  //（stat-tile-renderer.tsx 无 tabindex/role=button），KPI tile 本体不可 Tab
  // 聚焦——按 W1 勘误 7 同族纪律退守为「Tab 链在页面根内命中下一个交互元素
  //（查询按钮）」，缺口登记组件 owner a11y 观察项。
  await openC3(ft);

  await ft.getByTestId('crm-sales-dashboard-filter-period').locator('[data-slot="combobox-trigger"]').click();
  await ft.keyboard.press('Escape');
  await retryEvaluate<boolean>(
    ft,
    `(() => { const active = document.activeElement; const trigger = document.querySelector('[data-testid="crm-sales-dashboard-filter-period"] [data-slot="combobox-trigger"]'); return !!active && !!trigger && (active === trigger || trigger.contains(active)); })()`,
    (v) => v === true,
    5_000,
    'focus returns to the period combobox trigger after Escape',
  );

  let reachedSubmit = false;
  for (let i = 0; i < 20 && !reachedSubmit; i += 1) {
    await ft.keyboard.press('Tab');
    reachedSubmit = await ft.evaluate<boolean>(
      `(() => { const active = document.activeElement; return !!active && !!active.closest('[data-testid="crm-sales-dashboard-filter-submit"]'); })()`,
    );
  }
  if (!reachedSubmit) throw new Error('tab chain must reach the 查询 button inside the page');
  await expectNoPageErrors(ft, 'replication-crm-sales-dashboard:focus-2');

  // ── Case focus ③: 钻取 dialog 焦点入面板、Esc 关闭、焦点回文档（钻取触发
  // 非可焦 trigger 退守口径）──
  await openC3(ft);

  // 与交互② 同一实例级 seam 驱动钻取（live gap 见文件头注）。
  await triggerTrendPointClick(ft, false);

  const drillDialog = ft.getByTestId('crm-sales-dashboard-drill-dialog');
  await ft.expectWeb(drillDialog).toBeVisible({ timeoutMs: 10_000 });

  // 焦点入面（Base UI 聚焦 popup 或首个可焦元素）；画布点击的钻取触发非可焦
  // trigger，Esc 回腿退守「焦点回文档内」（W3 focus② 同族退守）。
  await retryEvaluate<boolean>(
    ft,
    `(() => { const surfaces = document.querySelectorAll('[data-slot="dialog-surface"]'); const top = surfaces[surfaces.length - 1]; const active = document.activeElement; return !!top && !!active && (active === top || top.contains(active)); })()`,
    (v) => v === true,
    10_000,
    'focus lands inside the drill dialog surface',
  );

  await ft.keyboard.press('Escape');
  await ft.expectWeb(drillDialog).toHaveCount(0);
  // 回腿 live 口径：钻取触发来自实例级 seam（无可焦 trigger 可归还），Esc 后
  // 焦点回落 body——按 W1 勘误 7/W3 focus② 家族退守纪律如实断言「焦点仍在
  // 文档内」，焦点归还 trigger 的口径随 dialog-family 助手另测。
  const focusSettledInDocument = await ft.evaluate<boolean>(
    `(() => { const active = document.activeElement; return !!active && (active === document.body || document.contains(active)); })()`,
  );
  if (!focusSettledInDocument) throw new Error('focus must settle inside the document after Esc');
  await expectNoPageErrors(ft, 'replication-crm-sales-dashboard:focus-3');

  // ── Case 交互④b (runs LAST — expected rejection noise): 未知报表演练 →
  // mock `unknown report` 分支 → 拒绝 toast ──
  // The rejected download reports through onActionError (console.error +
  // kernel error channel) — expected noise, so no trailing expectNoPageErrors
  // (old allowConsoleErrors(1) precedent).
  await openC3(ft);

  await ft.getByTestId('crm-sales-dashboard-export-invalid').click();
  await waitForBodyText(ft, '阶段报表导出失败（未知报表）');
  await expectEndpointCall(ft, 'ReplCrm__reportDownload', 1);
  const hooks4b = await hooksData(ft);
  if (JSON.stringify(hooks4b.lastReportDownloadQuery ?? {}) !== JSON.stringify({ report: 'badReport', format: 'xlsx' })) {
    throw new Error(`lastReportDownloadQuery should be {report: badReport, format: xlsx}, got ${JSON.stringify(hooks4b.lastReportDownloadQuery)}`);
  }

  return { cases: 10 };
}
