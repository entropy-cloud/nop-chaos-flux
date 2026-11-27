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
 * M1 MES 车间大屏页 (plan 809 — D3 §5.4 M1 断言清单 + focus ①-③).
 *
 * Migrated from tests/e2e/replication-mes-shopfloor-board.spec.ts (E3 Wave 6
 * batch 6 group C, engine swap; assertTrackedPageErrors → kernel white-box
 * expectNoPageErrors).
 *
 * Session-shape adaptation (single-document run): the mock fetcher branch
 * keeps its phase counter + call counters in module/page state, so the spec
 * seeds `__replMesCalls`/`__replMesTestHooks` once at '/#/' (globals survive
 * hash navigation) and case order puts the phase-1-exact KPI frame first.
 * Later mounts advance the mock phase — 交互① derives the exact phase-2
 * expectations from its phase-1 baseline read (exact-value strength kept;
 * fixture math completed+36 / scrapped+6 / rate recompute / trend +4 per
 * point is asserted verbatim). 交互④ (KPI_UNAVAILABLE error face) runs LAST:
 * the failed refresh surfaces a runtime Api-response error rejection on the
 * kernel error channel (old spec: allowPageErrors(1) + allowConsoleErrors(1)),
 * so its trailing page-error check is intentionally omitted (old-spec
 * allowance precedent) and it must not precede any expectNoPageErrors case.
 * TODO(migrate-debt): row/hasText filters replaced by whole-page ft.evaluate
 * index probes + nth(); expect.poll replaced by explicit retry loops.
  *
 * E5 T4 Wave 11 semantic rewrite: the mes-shopfloor-board-root arrival gate travels the
 * kernel semantic face (`ft.expect.cid('mes-shopfloor-board-root').visible()` retry — live
 * probe 2026-11-28, selfCid=1 non-null). Adjudicated residuals with no kernel semantic
 * equivalent (Phase 3 terminal adjudication): the complex-page-title h1 has no cid anchor
 * and its content face would be a strength downgrade; the scada-canvas / echarts-canvas
 * data-slot internals, the KPI numeric reads, the drill-dialog table content faces, and
 * the mes-shopfloor-board-notice conditional visible gate (probe unverified conditional
 * mount) stay locator- or probe-based.
*/

const COUNTERS_KEY = '__replMesCalls';
const HOOKS_KEY = '__replMesTestHooks';
const GRID = '[data-testid="mes-shopfloor-board-grid"]';
const TREND_INSTANCE_KEY = '__flux_echarts_mes-shopfloor-board-trend';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function kpiValue(ft: FtGlobal, testid: string) {
  return ft.getByTestId(testid).locator('[data-slot="stat-tile-value"]');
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

async function seedCounters(ft: FtGlobal): Promise<void> {
  await ft.evaluate(
    `window[${JSON.stringify(COUNTERS_KEY)}] = {}; window[${JSON.stringify(HOOKS_KEY)}] = {}; true`,
  );
}

async function callCount(ft: FtGlobal, endpoint: string): Promise<number> {
  const counters = await ft.evaluate<Record<string, number>>(
    `window[${JSON.stringify(COUNTERS_KEY)}] ?? {}`,
  );
  return counters[endpoint] ?? 0;
}

/** expectEndpointCall equivalent: counter must reach `atLeast` (retry loop). */
async function expectEndpointCall(ft: FtGlobal, endpoint: string, atLeast: number): Promise<void> {
  await retryEvaluate<number>(
    ft,
    `(window[${JSON.stringify(COUNTERS_KEY)}] ?? {})[${JSON.stringify(endpoint)}] ?? 0`,
    (value) => value >= atLeast,
    10_000,
    `${endpoint} >= ${atLeast}`,
  );
}

async function openM1(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await seedCounters(ft);
  await ft.goto('/#/complex-pages/mes-shopfloor-board');
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('MES 车间大屏页', { timeoutMs: 30_000 });
  await waitSemanticallyVisible(ft, 'mes-shopfloor-board-root', 30_000);
  await ft.expectWeb(ft.locator(GRID)).toHaveAttribute('data-panel-count', '9', { timeoutMs: 30_000 });
  // echarts 趋势实例挂载（canvas 渲染 = 非 empty 态）+ 观察锚点就绪。
  await ft.expectWeb(
    ft.locator('[data-testid="mes-shopfloor-board-trend"] [data-slot="echarts-canvas"]'),
  ).toBeVisible({ timeoutMs: 30_000 });
  await retryEvaluate<boolean>(
    ft,
    `Boolean(window[${JSON.stringify(TREND_INSTANCE_KEY)}])`,
    (value) => value === true,
    30_000,
    'trend instance handle ready',
  );
}

/** scada 画布就绪（lazy chunk + 引擎构建）→ 测试句柄 key（canvas 节点本体即
 * panel props.testid 节点）。 */
async function openScadaHandle(ft: FtGlobal): Promise<string> {
  const canvas = ft.locator('[data-panel-id="scada"] [data-slot="scada-canvas"]');
  await ft.expectWeb(canvas).toBeVisible({ timeoutMs: 30_000 });
  await ft.expectWeb(canvas).toHaveAttribute('data-status', 'ready', { timeoutMs: 30_000 });
  const cid = await canvas.attr('data-cid');
  if (!cid) throw new Error('scada-canvas should expose data-cid for the test handle');
  return `__flux_scada_${cid}`;
}

/** Read the trend series data snapshot (phase evidence at the data face).
 * Polls: the echarts instance may exist before its first setOption lands
 * (getOption().series is undefined in that window — observed under the full
 * dir run where server transforms are cold), and an empty array keeps the
 * caller's exact-length assertion as the retry gate. */
async function readTrendSeries(ft: FtGlobal): Promise<number[]> {
  const deadline = Date.now() + 15_000;
  for (;;) {
    const series = await ft.evaluate<number[]>(
      `(() => { const chart = window[${JSON.stringify(TREND_INSTANCE_KEY)}]?.chart; const data = (chart?.getOption() ?? {}).series?.[0]?.data; return Array.isArray(data) ? [...data] : []; })()`,
    );
    if (series.length > 0) return series;
    if (Date.now() > deadline) return series;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

/** Row index probe (hasText filter replacement): index of the first row in
 * `rowSelector` whose textContent contains `text`, polled until present. */
async function rowIndexWithText(ft: FtGlobal, rowSelector: string, text: string, timeoutMs = 15_000): Promise<number> {
  return retryEvaluate<number>(
    ft,
    `(() => { const rows = Array.from(document.querySelectorAll(${JSON.stringify(rowSelector)})); return rows.findIndex((row) => (row.textContent ?? '').includes(${JSON.stringify(text)})); })()`,
    (index) => index >= 0,
    timeoutMs,
    `row containing ${text}`,
  );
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

/** Reset the sequential-focus starting point: in a single-document run the
 * previous case's focused element persists as the tab-navigation anchor across
 * the remount (fresh-page runs always started at document start), so the walk
 * anchors on the shell back-link instead. */
async function resetFocus(ft: FtGlobal): Promise<void> {
  await ft.evaluate(
    `(() => { const anchor = document.querySelector('[data-testid="complex-pages-back"]') ?? document.querySelector('a[href], button'); if (anchor instanceof HTMLElement) anchor.focus(); return document.activeElement?.getAttribute('data-testid') ?? null; })()`,
  );
}

function thousands(value: number): string {
  return value.toLocaleString('en-US');
}

/** TODO(migrate-debt): driver gap — Locator.isVisible/getComputedStyle path
 * returns false for on-screen SVGs (checkVisibility() disagrees with the
 * Playwright visibility contract for the sparkline <svg>), so the sparkline
 * visibility face falls back to a style+geometry probe. */
async function assertShown(ft: FtGlobal, selector: string, timeoutMs = 10_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  const expression = `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0; })()`;
  while (Date.now() < deadline) {
    if (await ft.evaluate<boolean>(expression)) return;
    await sleep(100);
  }
  throw new Error(`element not shown within ${timeoutMs}ms: ${selector}`);
}

export default async function mesShopfloorBoard(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1440, 900);

  // ── Case 前置 (runs FIRST = phase-1 mount): 八面板渲染 + KPI 四 tile 首帧值
  // （千分位/decimals）+ notice-bar 播报 + 停机面 + dashboardKpi ≥1 ──
  await openM1(ft);

  // KPI 阵列 ← dashboardKpi 相位 1（1,200 / 1,020 / 30 / 85.0）。
  await ft.expectWeb(kpiValue(ft, 'mes-shopfloor-board-kpi-planned')).toHaveText('1,200', { timeoutMs: 15_000 });
  await ft.expectWeb(kpiValue(ft, 'mes-shopfloor-board-kpi-completed')).toHaveText('1,020');
  await ft.expectWeb(kpiValue(ft, 'mes-shopfloor-board-kpi-scrapped')).toHaveText('30');
  await ft.expectWeb(kpiValue(ft, 'mes-shopfloor-board-kpi-rate')).toHaveText('85.0');
  await expectEndpointCall(ft, 'ReplMes__dashboardKpi', 1);

  // G10 临时口径（§6.2）：数值/delta 方向色 + sparkline 存在。
  await ft.expectWeb(
    ft.getByTestId('mes-shopfloor-board-kpi-completed').locator('[data-slot="stat-tile-delta"]'),
  ).toHaveAttribute('data-direction', 'up');
  await ft.expectWeb(
    ft.getByTestId('mes-shopfloor-board-kpi-scrapped').locator('[data-slot="stat-tile-delta"]'),
  ).toHaveAttribute('data-direction', 'down');
  await assertShown(ft, '[data-testid="mes-shopfloor-board-kpi-planned"] [data-slot="stat-tile-sparkline"]');

  // 播报：notice-bar 文本含未关闭异常条数（条数摘要在每条轮播文本上重复）。
  await ft.expectWeb(ft.getByTestId('mes-shopfloor-board-notice')).toContainText('未关闭异常 4 条（严重 2 条）', { timeoutMs: 15_000 });

  // 停机状态：stat-tile 聚合 + 明细表首行设备/时长（§5.4）。
  await ft.expectWeb(kpiValue(ft, 'mes-shopfloor-board-downtime-tile')).toHaveText('63');
  const downtimeRows = ft.getByTestId('mes-shopfloor-board-downtime-table').locator('tbody tr');
  await ft.expectWeb(downtimeRows).toHaveCount(3, { timeoutMs: 15_000 });
  await ft.expectWeb(downtimeRows.first()).toContainText('注塑机 IM-02');
  await ft.expectWeb(downtimeRows.first()).toContainText('45');

  // 趋势数据面：echarts series 已灌入相位 1 序列（48 点）。
  const series = await readTrendSeries(ft);
  if (series.length !== 48) throw new Error(`trend series should have 48 points, got ${series.length}`);

  await expectNoPageErrors(ft, 'replication-mes-shopfloor-board:preflight');

  // ── Case 工单四阶段进度（R2 要素③）：5 工单 + progressBand 四档 status
  // labelMap/levelMap 配色 ──
  await openM1(ft);

  const table = ft.getByTestId('mes-shopfloor-board-workorder-table');
  await ft.expectWeb(table.locator('tbody tr')).toHaveCount(5, { timeoutMs: 15_000 });
  // Fixture math (mock MES_WORK_ORDERS): 400/400=100 full · 210/300=70 half ·
  // 120/500=24 low · 0/260=0 zero · 96/180=53 half.
  const expected: Array<[string, string, string, string]> = [
    ['WO-2026-1101', '100', '已完成', 'success'],
    ['WO-2026-1102', '70', '过半', 'info'],
    ['WO-2026-1103', '24', '偏低', 'warning'],
    ['WO-2026-1104', '0', '未开工', 'default'],
    ['WO-2026-1105', '53', '过半', 'info'],
  ];
  for (const [woNo, progress, label, level] of expected) {
    // NOTE: child locators composed off an nth() row lose the row scope
    // (composition restarts the element set), so the row is addressed by a
    // nth-child selector instead.
    const index = await rowIndexWithText(ft, `${GRID} [data-testid="mes-shopfloor-board-workorder-table"] tbody tr`, woNo);
    const rowSel = `${GRID} [data-testid="mes-shopfloor-board-workorder-table"] tbody tr:nth-child(${index + 1})`;
    await ft.expectWeb(ft.locator(rowSel)).toContainText(progress);
    await ft.expectWeb(ft.locator(rowSel)).toContainText(label);
    await ft.expectWeb(ft.locator(`${rowSel} [data-slot="status-badge"]`)).toHaveAttribute('data-level', level);
  }
  await expectNoPageErrors(ft, 'replication-mes-shopfloor-board:workorder-progress');

  // ── Case 交互① 轮询第二态：手动刷新 → dashboardKpi 计数 +1 → mock 相位推进
  // → KPI 文本 + echarts series 数据面变化 ──
  await openM1(ft);

  const before = await callCount(ft, 'ReplMes__dashboardKpi');
  const seriesBefore = await readTrendSeries(ft);
  if (seriesBefore.length !== 48) throw new Error(`baseline trend series should have 48 points, got ${seriesBefore.length}`);

  // refreshSource → 下一次调用 → mock 相位推进（调用计数相位推进）。
  await ft.getByTestId('mes-shopfloor-board-refresh').click();
  await expectEndpointCall(ft, 'ReplMes__dashboardKpi', before + 1);

  // 直接断数据面（W3 勘误轮询口径）：KPI 逐字段精确预测 completed+36 /
  // scrapped+6 / rate 重算（fixture 公式 buildDashboardKpi 的确定性行）。
  const completedBefore = await kpiValue(ft, 'mes-shopfloor-board-kpi-completed').text();
  const scrappedBefore = await kpiValue(ft, 'mes-shopfloor-board-kpi-scrapped').text();
  const completedAfter = Number(completedBefore.replace(/,/g, '')) + 36;
  const scrappedAfter = Number(scrappedBefore.replace(/,/g, '')) + 6;
  const rateAfter = (Math.round((completedAfter / 1200) * 1000) / 10).toFixed(1);
  await ft.expectWeb(kpiValue(ft, 'mes-shopfloor-board-kpi-completed')).toHaveText(thousands(completedAfter), { timeoutMs: 15_000 });
  await ft.expectWeb(kpiValue(ft, 'mes-shopfloor-board-kpi-scrapped')).toHaveText(thousands(scrappedAfter), { timeoutMs: 15_000 });
  await ft.expectWeb(kpiValue(ft, 'mes-shopfloor-board-kpi-rate')).toHaveText(rateAfter, { timeoutMs: 15_000 });
  await ft.expectWeb(kpiValue(ft, 'mes-shopfloor-board-kpi-planned')).toHaveText('1,200');

  // echarts series 整体相位右移（每点 +4）——逐点精确断言（数据面证据）。
  const seriesAfter = await retryEvaluate<number[]>(
    ft,
    `(() => { const chart = window[${JSON.stringify(TREND_INSTANCE_KEY)}]?.chart; return chart ? [...chart.getOption().series[0].data] : null; })()`,
    (data) => Array.isArray(data) && data.length === 48 && data.every((v, i) => v === seriesBefore[i] + 4),
    15_000,
    'trend series phase shift +4 per point',
  );
  if (seriesAfter[0] !== seriesBefore[0] + 4) throw new Error('trend first point should advance by exactly +4');
  await expectNoPageErrors(ft, 'replication-mes-shopfloor-board:poll-second-face');

  // ── Case 交互② echarts 点击 08:00 序列点 → 预警明细 dialog：drillHour 参数
  // 命中 + 行数匹配该时段异常数（2） ──
  await openM1(ft);

  // 实例级 seam 驱动点击（pixel hit-test on line series does not reach the
  // instance click handler — echarts 6.1 line polyline carries only
  // seriesIndex; `chart.trigger('click', params)` is the exact seam the
  // echarts→flux events bridge consumes).
  const clicked = await ft.evaluate<string | null>(
    `(() => { const chart = window[${JSON.stringify(TREND_INSTANCE_KEY)}]?.chart; if (!chart) return null; const option = chart.getOption(); const hour = option.xAxis[0].data.find((label) => label === '08:00'); if (!hour) return null; chart.trigger('click', { type: 'click', componentType: 'series', componentSubType: 'line', seriesType: 'line', seriesIndex: 0, name: hour, value: option.series[0].data[option.xAxis[0].data.indexOf(hour)] }); return hour; })()`,
  );
  if (clicked !== '08:00') throw new Error(`trend instance must expose the 08:00 category point, got ${JSON.stringify(clicked)}`);

  const dialog = ft.getByTestId('mes-shopfloor-board-drill-dialog');
  await ft.expectWeb(dialog).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(dialog).toContainText('08:00 时段预警明细');
  const drillRows = ft.getByTestId('mes-shopfloor-board-drill-table').locator('tbody tr');
  await ft.expectWeb(drillRows).toHaveCount(2, { timeoutMs: 10_000 });
  await ft.expectWeb(drillRows.first()).toContainText('SMT-01 贴片线');
  await ft.expectWeb(drillRows.nth(1)).toContainText('AOI-02 检测站');

  await ft.keyboard.press('Escape');
  await ft.expectWeb(dialog).toHaveCount(0);
  await expectNoPageErrors(ft, 'replication-mes-shopfloor-board:echarts-drill');

  // ── Case 交互③ scada 工位组态渲染：engine.getSymbols() 工位子树 +
  // setPointValues 注入 getPointValue 生效 ──
  await openM1(ft);
  const handleKey = await openScadaHandle(ft);

  // 工位组态叶子图元（scada-group 子树 9 图元 + 顶层标题 = 10 leaves），类型集
  // 覆盖 D3 §2.4 符号清单四族（rect/text/motor/indicator）。
  const scene = await ft.evaluate<{ count: number; types: string[]; ids: string[] } | null>(
    `(() => { const handle = window[${JSON.stringify(handleKey)}]; if (!handle) return null; const leaves = handle.engine.getSymbols(); return { count: leaves.length, types: [...new Set(leaves.map((leaf) => leaf.definition?.type).filter(Boolean))], ids: leaves.map((leaf) => leaf.id) }; })()`,
  );
  if (!scene) throw new Error('scada test handle must expose the scene tree');
  if (scene.count < 10) throw new Error(`scada scene leaves should be >= 10, got ${scene.count}`);
  for (const expectedType of ['scada-rect', 'scada-text', 'scada-device-motor', 'scada-sensor-control-indicator']) {
    if (!scene.types.includes(expectedType)) throw new Error(`scene tree should contain ${expectedType}: ${JSON.stringify(scene.types)}`);
  }
  // 叶子 id = 组态节点 id（scada-group 作为容器图元同入 getSymbols）。
  for (const leafId of ['shopfloor-line-a', 'zone-a-bg', 'station-a-motor', 'station-b-motor', 'board-title']) {
    if (!scene.ids.includes(leafId)) throw new Error(`scene leaves should contain ${leafId}: ${JSON.stringify(scene.ids)}`);
  }

  // §5.4：setPointValues 注入后 getPointValue 生效（dev/test 批量注入通道）。
  const pointValue = await ft.evaluate<number | null>(
    `(() => { const handle = window[${JSON.stringify(handleKey)}]; if (!handle?.setPointValues) return null; handle.setPointValues({ stationAlarm: 1 }); return handle.getPointValue('stationAlarm'); })()`,
  );
  if (pointValue !== 1) throw new Error(`setPointValues injection must be readable, got ${pointValue}`);
  await expectNoPageErrors(ft, 'replication-mes-shopfloor-board:scada-scene');

  // ── Case focus ① Tab 首站落入页内首交互元素（手动刷新；live 缺口如实登记：
  // stat-tile 无 tabindex 不可聚焦） ──
  await openM1(ft);

  await resetFocus(ft);

  const activeInsideBoard = () =>
    ft.evaluate<string | null>(
      `(() => { const active = document.activeElement; const root = document.querySelector('[data-testid="mes-shopfloor-board-root"]'); if (!active || !root || !root.contains(active)) return null; if (active.closest('[data-testid="mes-shopfloor-board-refresh"]')) return 'refresh-button'; return active.getAttribute('data-testid') ?? active.tagName; })()`,
    );

  let landed: string | null = null;
  for (let i = 0; i < 120 && landed === null; i += 1) {
    await ft.keyboard.press('Tab');
    landed = await activeInsideBoard();
  }
  if (landed !== 'refresh-button') throw new Error(`tab chain should land on the refresh button, got ${JSON.stringify(landed)}`);
  await expectNoPageErrors(ft, 'replication-mes-shopfloor-board:focus-first-tab');

  // ── Case focus ② 下钻 dialog 焦点入面板、Esc 关闭、焦点回文档 ──
  await openM1(ft);

  // 与交互② 同一实例级 seam 驱动下钻。
  await ft.evaluate(
    `(() => { const chart = window[${JSON.stringify(TREND_INSTANCE_KEY)}]?.chart; if (!chart) return; const option = chart.getOption(); const index = option.xAxis[0].data.indexOf('08:00'); chart.trigger('click', { type: 'click', componentType: 'series', componentSubType: 'line', seriesType: 'line', seriesIndex: 0, name: option.xAxis[0].data[index], value: option.series[0].data[index] }); })()`,
  );

  const drillDialog = ft.getByTestId('mes-shopfloor-board-drill-dialog');
  await ft.expectWeb(drillDialog).toBeVisible({ timeoutMs: 10_000 });

  // 焦点入面（Base UI 聚焦 popup 或首个可焦元素）；钻取触发非可焦 trigger，
  // Esc 回腿退守「焦点回文档内」。
  await retryEvaluate<boolean>(
    ft,
    `(() => { const surfaces = document.querySelectorAll('[data-slot="dialog-surface"]'); const top = surfaces[surfaces.length - 1]; const active = document.activeElement; return !!top && !!active && (active === top || top.contains(active)); })()`,
    (value) => value === true,
    10_000,
    'focus lands inside dialog surface',
  );

  await ft.keyboard.press('Escape');
  await ft.expectWeb(drillDialog).toHaveCount(0);
  const focusSettledInDocument = await ft.evaluate<boolean>(
    `(() => { const active = document.activeElement; return !!active && (active === document.body || document.contains(active)); })()`,
  );
  if (!focusSettledInDocument) throw new Error('focus must settle back inside the document after Esc');
  await expectNoPageErrors(ft, 'replication-mes-shopfloor-board:focus-dialog-roundtrip');

  // ── Case focus ③ notice-bar closable 关闭钮 Tab 可达 ──
  await openM1(ft);

  await ft.expectWeb(ft.getByTestId('mes-shopfloor-board-notice')).toBeVisible();
  // 关闭钮本体存在性先行（closable 路由证据），再走 Tab 链。
  await ft.expectWeb(
    ft.getByTestId('mes-shopfloor-board-notice').locator('[data-slot="notice-bar-close"]'),
  ).toBeVisible();

  await resetFocus(ft);

  let reachedClose = false;
  for (let i = 0; i < 200 && !reachedClose; i += 1) {
    await ft.keyboard.press('Tab');
    reachedClose = await ft.evaluate<boolean>(
      `(() => { const active = document.activeElement; return active?.closest('[data-slot="notice-bar-close"]') != null; })()`,
    );
  }
  if (!reachedClose) throw new Error('tab chain must reach the notice-bar close button');
  await expectNoPageErrors(ft, 'replication-mes-shopfloor-board:focus-notice-close');

  // ── Case 交互④ 错误分支 (runs LAST — expected runtime-error noise):
  // failNextMutation → KPI_UNAVAILABLE 拒绝 toast + 刷新计数 +1 + 数据面保持 ──
  // The failed refresh surfaces a runtime Api-response error rejection
  // (createApiResponseError) on the kernel error channel in addition to the
  // handled onError toast — expected noise for the failure-face exercise (old
  // spec allowPageErrors(1)+allowConsoleErrors(1) precedent), so no trailing
  // expectNoPageErrors here.
  await openM1(ft);

  // 先让首帧正常落地，再 mid-session 翻钩子（readOptInHooks 在请求时读取，
  // 运行中改写即生效）。
  await ft.expectWeb(kpiValue(ft, 'mes-shopfloor-board-kpi-completed')).toBeVisible({ timeoutMs: 15_000 });
  const phaseFrame = await kpiValue(ft, 'mes-shopfloor-board-kpi-completed').text();
  await ft.evaluate(
    `(() => { const hooks = window[${JSON.stringify(HOOKS_KEY)}]; if (hooks) hooks.failNextMutation = true; return true; })()`,
  );
  const beforeFailure = await callCount(ft, 'ReplMes__dashboardKpi');

  await ft.getByTestId('mes-shopfloor-board-refresh').click();
  await waitForBodyText(ft, 'KPI 数据暂不可用（KPI_UNAVAILABLE）', 10_000);
  await expectEndpointCall(ft, 'ReplMes__dashboardKpi', beforeFailure + 1);

  // 静默轮询语义：失败帧不覆盖数据面（首帧相位数据保持）。
  await ft.expectWeb(kpiValue(ft, 'mes-shopfloor-board-kpi-completed')).toHaveText(phaseFrame, { timeoutMs: 5_000 });

  return { cases: 9 };
}
