import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * I2 ITAM 折旧仪表盘页 (plan 805 — D2 §5 I2 断言清单 ①-④ 忠实转写 + 补充断言
 *〔KPI 数值 / pie / line 渲染〕 + 预警行操作 dialog 焦点往返 + focus ①②).
 *
 * Migrated from tests/e2e/replication-itam-depreciation-dashboard.spec.ts
 * (E3 Wave 12 download family). Engine adaptations (single-document run):
 * - reload disabled → bounce pattern; counters/hooks ACCUMULATE (the runtime
 *   serves remount fetches from its persisted source cache — per-case resets
 *   would never be re-populated); per-case deltas use before snapshots;
 * - seedReplicationCounters (addInitScript) → post-boot ft.evaluate ensure
 *   (counters consulted lazily at fetch time — wave-12 adjudicated semantics);
 * - ft.evaluate returns a LIVE view of page objects → snapshot/hook reads are
 *   JSON-copied (a live 'before' object mutated under a later floor
 *   computation in the C3 spec run — hard-won lesson);
 * - expect.poll / waitForTimeout → explicit retryEvaluate loops;
 * - toBeFocused / toBeAttached → activeElement / presence evaluate probes;
 * - frame-free pivot probes stay on the exposed __flux_pivot instance.
 *
 * Case order: the expected-rejection case (交互④b) surfaces console/kernel
 * noise (old allowConsoleErrors(1) precedent) and runs LAST.
 *
 * Upgrade points: kernel white-box expectNoPageErrors per clean case; 交互④
 * now ALSO arms the real CDP download bridge (browser download event proof);
 * stability waits replace blind waits.
 *
 * E5 T4 Wave 10 semantic rewrite: the itam-depreciation-dashboard-root
 * arrival gate travels the kernel semantic face (`ft.expect.cid('itam-depreciation-dashboard-root').visible()`
 * retry — live probe 2026-11-28, selfCid=7 non-null). Adjudicated residuals
 * with no kernel semantic equivalent (Phase 3 terminal adjudication): the
 * complex-page-title h1 has no cid anchor (probe closestCid null) and its
 * toContainText content face would be a strength downgrade bare-cid'd; the
 * pie/line recharts internal counts, the pivot instance probes, the focus
 * activeElement walks, the KPI numeric reads, and the real clicks stay
 * locator- or probe-based.
 */

async function waitSemanticallyVisible(ft: FtGlobal, cid: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const check = await ft.expect.cid(cid).visible();
    if (check.passed) return;
    if (Date.now() > deadline) throw new Error(`semantic visible gate failed for ${cid}: ${check.because}`);
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
}

const COUNTERS_KEY = '__replItamCalls';
const HOOKS_KEY = '__replItamTestHooks';
const PIVOT_INSTANCE_KEY = '__flux_pivot_itam-depreciation-dashboard-pivot';

/** D2 §5 ①: the 一键刷新 cascade re-fetches exactly these five I2 sources. */
const I2_ENDPOINTS = [
  'ReplItam__depreciationKpi',
  'ReplItam__depreciationTrend',
  'ReplItam__categoryDistribution',
  'ReplItam__depreciationPivot',
  'ReplItam__depreciationAlerts',
] as const;

const FILTER_DEFAULTS: Array<[string, string]> = [
  ['itam-depreciation-dashboard-filter-period', '全部期间'],
  ['itam-depreciation-dashboard-filter-year', '2026'],
];

interface PivotProbe {
  cell: number | null;
  grand: Record<string, number>;
  found: boolean;
}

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

async function readCalls(ft: FtGlobal): Promise<Record<string, number>> {
  // ft.evaluate returns a LIVE view of page objects — deep-copy snapshots.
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
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await ft.getByTestId(triggerTestid).locator('[data-slot="combobox-trigger"]').click();
    // Visible items only: closed comboboxes keep their item lists mounted but
    // hidden, and a loose includes() match can hit a hidden foreign option
    // (e.g. period '2026-09' when looking for year '2026'). Exact label wins.
    const index = await retryEvaluate<number>(
      ft,
      `(() => {
        const items = Array.from(document.querySelectorAll('[data-slot="combobox-item"]')).filter((el) => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length));
        const trim = (el) => (el.textContent ?? '').trim();
        return items.findIndex((el) => trim(el) === ${JSON.stringify(label)}) >= 0
          ? Array.from(document.querySelectorAll('[data-slot="combobox-item"]')).indexOf(items.find((el) => trim(el) === ${JSON.stringify(label)}))
          : Array.from(document.querySelectorAll('[data-slot="combobox-item"]')).indexOf(items.find((el) => (el.textContent ?? '').includes(${JSON.stringify(label)})) ?? null);
      })()`,
      (i) => i >= 0,
      10_000,
      `visible combobox item ${label}`,
    );
    try {
      await ft.locator('[data-slot="combobox-item"]').nth(index).click({ timeoutMs: 5_000 });
      // Trigger text updates asynchronously after selection — poll, don't
      // one-shot (stability can return before the re-render).
      await retryEvaluate<boolean>(
        ft,
        `(() => { const el = document.querySelector('[data-testid="${triggerTestid}"] [data-slot="combobox-trigger"]'); return !!el && (el.textContent ?? '').includes(${JSON.stringify(label)}); })()`,
        (v) => v === true,
        4_000,
        `trigger ${triggerTestid} shows ${label}`,
      );
      return;
    } catch {
      // popup may have closed between probe and click — re-open and retry
    }
  }
  throw new Error(`selectComboboxOption failed: ${triggerTestid} → ${label}`);
}

/** stat-tile numeric slot (prefix renders in a sibling slot). */
function kpiValue(ft: FtGlobal, testid: string) {
  return ft.getByTestId(testid).locator('[data-slot="stat-tile-value"]');
}

/** Locate a pivot data cell by header paths and read its numeric value (W3
 * probePivot precedent, one row dimension at col 0, data columns from col 1).
 * Also returns the grand-total row's per-indicator values. */
async function probePivot(ft: FtGlobal, want: { category: string; quarter: string; indicator: string }): Promise<PivotProbe> {
  const raw = await ft.evaluate<string>(`(() => {
    const instance = (window[${JSON.stringify(PIVOT_INSTANCE_KEY)}] || {}).instance;
    if (!instance) throw new Error('pivot instance not exposed');
    let cell = null;
    const grand = {};
    let found = false;
    for (let row = 2; row < instance.rowCount; row += 1) {
      if (instance.getCellValue(0, row) === '总计') {
        for (let col = 1; col < instance.colCount; col += 1) {
          const paths = instance.getCellHeaderPaths(col, row);
          if ((paths.colHeaderPaths || [])[0]?.value !== ${JSON.stringify(want.quarter)}) continue;
          const indicator = (paths.colHeaderPaths || [])[1]?.indicatorKey;
          if (indicator) {
            const value = instance.getCellValue(col, row);
            if (value !== null) grand[indicator] = Number(value);
          }
        }
        continue;
      }
      if (found) continue;
      const rowPaths = instance.getCellHeaderPaths(0, row);
      if ((rowPaths.rowHeaderPaths || [])[0]?.value !== ${JSON.stringify(want.category)}) continue;
      for (let col = 1; col < instance.colCount; col += 1) {
        const paths = instance.getCellHeaderPaths(col, row);
        if ((paths.colHeaderPaths || [])[0]?.value === ${JSON.stringify(want.quarter)} && (paths.colHeaderPaths || [])[1]?.indicatorKey === ${JSON.stringify(want.indicator)}) {
          const value = instance.getCellValue(col, row);
          cell = value === null ? null : Number(value);
          found = true;
          break;
        }
      }
    }
    return JSON.stringify({ cell, grand, found });
  })()`);
  return JSON.parse(String(raw)) as PivotProbe;
}

async function openI2(ft: FtGlobal): Promise<void> {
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
  // Counters/hooks accumulate for the whole document (persisted source cache
  // serves remounts) — per-case deltas use explicit before snapshots.
  await ft.evaluate(
    `window[${JSON.stringify(COUNTERS_KEY)}] = window[${JSON.stringify(COUNTERS_KEY)}] ?? {}; window[${JSON.stringify(HOOKS_KEY)}] = window[${JSON.stringify(HOOKS_KEY)}] ?? {}; true`,
  );
  await ft.goto('/#/complex-pages/itam-depreciation-dashboard');
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('ITAM 折旧仪表盘页', { timeoutMs: 30_000 });
  await waitSemanticallyVisible(ft, 'itam-depreciation-dashboard-root', 30_000);
  // Pivot instance mounted (canvas attached + observation anchor ready) — the
  // cell probes (交互②/②b) depend on the handle.
  await retryEvaluate<boolean>(
    ft,
    `(() => { const host = document.querySelector('[data-testid="itam-depreciation-dashboard-pivot"] [data-slot="pivot-canvas"]'); return !!(host && host.querySelector('canvas')); })()`,
    (v) => v === true,
    30_000,
    'pivot canvas attached',
  );
  await retryEvaluate<boolean>(
    ft,
    `Boolean((window[${JSON.stringify(PIVOT_INSTANCE_KEY)}] || {}).instance)`,
    (v) => v === true,
    15_000,
    'pivot instance exposed',
  );
  // Session-shape normalization: the runtime persists the filter form across
  // hash-route remounts — restore the 全部期间 + 2026 baseline face.
  let changed = false;
  for (const [triggerTestid, defaultValue] of FILTER_DEFAULTS) {
    const triggerText = String(
      await ft.evaluate(
        `(() => { const el = document.querySelector('[data-testid="${triggerTestid}"] [data-slot="combobox-trigger"]'); return el ? (el.textContent ?? '') : ''; })()`,
      ),
    );
    if (!triggerText.includes(defaultValue)) {
      await selectComboboxOption(ft, triggerTestid, defaultValue);
      changed = true;
    }
  }
  if (changed) {
    await ft.getByTestId('itam-depreciation-dashboard-refresh').click();
    await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 });
  }
}

export default async function itamDepreciationDashboard(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1440, 900);

  // ── Case 前置: 五源取数 + KPI 五 tile 初始值（全部期间基线面）+ pie/line 渲染
  // + 预警 3 行 + 下载不预取 ──
  await openI2(ft);

  const kpiExpectations: Array<[string, string]> = [
    ['itam-depreciation-dashboard-kpi-original', '2,860,000'],
    ['itam-depreciation-dashboard-kpi-accumulated', '1,144,000'],
    ['itam-depreciation-dashboard-kpi-net', '1,716,000'],
    ['itam-depreciation-dashboard-kpi-period', '35,750'],
    ['itam-depreciation-dashboard-kpi-cip', '420,000'],
  ];
  for (const [testid, text] of kpiExpectations) {
    await ft.expectWeb(kpiValue(ft, testid)).toHaveText(text, { timeoutMs: 15_000 });
  }
  await expectEndpointCall(ft, 'ReplItam__depreciationKpi', 1);

  // 补充断言（出处 §2.8 树）：类别分布 pie 渲染——4 切片（=4 类别），fill 非空
  // 为程序化"渲染"证明（C3 漏斗 bar 同款纪律）。
  await ft.expectWeb(ft.getByTestId('itam-depreciation-dashboard-pie').locator('.recharts-pie-sector')).toHaveCount(4, { timeoutMs: 15_000 });
  await retryEvaluate<string[]>(
    ft,
    `(() => { const p = document.querySelector('[data-testid="itam-depreciation-dashboard-pie"] .recharts-pie-sector path'); const style = p ? window.getComputedStyle(p) : null; const rect = p ? p.getBoundingClientRect() : null; return JSON.stringify({ fill: p ? (p.getAttribute('fill') ?? '') : '', visible: !!p && style?.display !== 'none' && style?.visibility !== 'hidden' && !!rect && rect.width > 0 && rect.height > 0 }); })()`,
    (state) => {
      const parsed = JSON.parse(state) as { fill: string; visible: boolean };
      return parsed.fill.length > 0 && parsed.visible;
    },
    15_000,
    'first pie sector rendered with non-empty fill',
  );
  await expectEndpointCall(ft, 'ReplItam__categoryDistribution', 1);

  // 补充断言（出处 §2.8 树）：近 12 月趋势 line 渲染——两条 series 曲线。
  await ft.expectWeb(ft.getByTestId('itam-depreciation-dashboard-line').locator('.recharts-line')).toHaveCount(2, { timeoutMs: 15_000 });
  await ft.expectWeb(ft.getByTestId('itam-depreciation-dashboard-line').locator('.recharts-line-curve')).toHaveCount(2);
  await retryEvaluate<string[]>(
    ft,
    `JSON.stringify(Array.from(document.querySelectorAll('[data-testid="itam-depreciation-dashboard-line"] .recharts-line-curve')).map((c) => c.getAttribute('stroke') ?? ''))`,
    (strokes) => {
      const list = JSON.parse(strokes) as string[];
      return list.length === 2 && list.every((stroke) => stroke.length > 0);
    },
    15_000,
    'two line curves with non-empty stroke',
  );
  await expectEndpointCall(ft, 'ReplItam__depreciationTrend', 1);

  // §5 ③ 初始面：预警行数 = 3（i%4===1 ∩ IN_SERVICE → 0001/0013/0025），首行
  // status=IN_SERVICE（在用徽章，success 语义色）。
  const alerts = ft.getByTestId('itam-depreciation-dashboard-alerts');
  await ft.expectWeb(alerts.locator('tbody tr')).toHaveCount(3, { timeoutMs: 15_000 });
  await ft.expectWeb(alerts.locator('tbody tr').first()).toContainText('IT-2026-0001');
  await ft.expectWeb(alerts.locator('tbody tr').first().locator('[data-slot="status-badge"]')).toHaveAttribute('data-level', 'success');
  await expectEndpointCall(ft, 'ReplItam__depreciationAlerts', 1);

  // 下载为动作驱动（非 mount 取数）。
  if ((await callCount(ft, 'ReplItam__depreciationReport')) !== 0) {
    throw new Error('depreciationReport must not be prefetched (action-driven download)');
  }
  await expectNoPageErrors(ft, 'replication-itam-depreciation-dashboard:preflight');

  // ── Case 交互①: 期间变更 + 一键刷新 → 5 端点计数各 +1 + KPI 文本更新
  //（2026-09 面）──
  await openI2(ft);

  const before = await readCalls(ft);

  await selectComboboxOption(ft, 'itam-depreciation-dashboard-filter-period', '2026-09');
  await ft.getByTestId('itam-depreciation-dashboard-refresh').click();

  // D2 §5 ①: 五源计数各 +1（refreshSource 顶层 targetId then 链 ×5）。
  for (const endpoint of I2_ENDPOINTS) {
    await expectEndpointCall(ft, endpoint, (before[endpoint] ?? 0) + 1);
  }

  // KPI 文本更新：2026-09 面。
  const kpiAfter: Array<[string, string]> = [
    ['itam-depreciation-dashboard-kpi-original', '2,640,000'],
    ['itam-depreciation-dashboard-kpi-accumulated', '1,056,000'],
    ['itam-depreciation-dashboard-kpi-net', '1,584,000'],
    ['itam-depreciation-dashboard-kpi-period', '33,000'],
    ['itam-depreciation-dashboard-kpi-cip', '380,000'],
  ];
  for (const [testid, text] of kpiAfter) {
    await ft.expectWeb(kpiValue(ft, testid)).toHaveText(text, { timeoutMs: 15_000 });
  }
  await expectNoPageErrors(ft, 'replication-itam-depreciation-dashboard:interaction-1');

  // ── Case 交互②: 透视首单元格 = mock 聚合值（2026 基线：IT设备×Q1×原值
  // 200000）+ 总计行 Σ 命中 ──
  await openI2(ft);

  const probe = await probePivot(ft, { category: 'IT设备', quarter: 'Q1', indicator: 'originalValue' });
  if (!probe.found) throw new Error('IT设备×Q1×originalValue cell must exist');
  if (probe.cell !== 200000) throw new Error(`first pivot cell should be 200000, got ${probe.cell}`);

  // 总计行按列聚合（grand totals, showGrandTotals）：Q1 列三指标 = 各类别
  // Q1 之和（950000 = Σ_c (200000+25000c)；36800 = Σ_c (8000+800c)；
  // 576000 = Σ_c (120000+16000c)）。
  const grand = probe.grand;
  if (grand.originalValue !== 950000 || grand.periodDepreciation !== 36800 || grand.netBookValue !== 576000) {
    throw new Error(`grand totals should be {950000, 36800, 576000}, got ${JSON.stringify(grand)}`);
  }
  await expectEndpointCall(ft, 'ReplItam__depreciationPivot', 1);
  const hooks2 = await hooksData(ft);
  if (hooks2.lastDepreciationPivotYear !== '2026') {
    throw new Error(`lastDepreciationPivotYear should be 2026, got ${JSON.stringify(hooks2.lastDepreciationPivotYear)}`);
  }
  await expectNoPageErrors(ft, 'replication-itam-depreciation-dashboard:interaction-2');

  // ── Case 交互②b: 年度过滤变更 → depreciationPivot 重取 +1 + 透视首单元格
  // 数据变化（2026→2025）──
  await openI2(ft);

  const pivotBefore = await callCount(ft, 'ReplItam__depreciationPivot');

  await selectComboboxOption(ft, 'itam-depreciation-dashboard-filter-year', '2025');
  await ft.getByTestId('itam-depreciation-dashboard-refresh').click();

  await expectEndpointCall(ft, 'ReplItam__depreciationPivot', pivotBefore + 1);
  const hooks2b = await hooksData(ft);
  if (hooks2b.lastDepreciationPivotYear !== '2025') {
    throw new Error(`lastDepreciationPivotYear should be 2025, got ${JSON.stringify(hooks2b.lastDepreciationPivotYear)}`);
  }

  {
    const deadline = Date.now() + 15_000;
    let cell: number | null = null;
    for (;;) {
      const p = await probePivot(ft, { category: 'IT设备', quarter: 'Q1', indicator: 'originalValue' });
      cell = p.cell;
      if (cell === 100000) break;
      if (Date.now() > deadline) throw new Error(`pivot cell should become 100000 (2025 face), got ${cell}`);
      await sleep(200);
    }
  }
  await expectNoPageErrors(ft, 'replication-itam-depreciation-dashboard:interaction-2b');

  // ── Case 交互③: 预警 crud 首行 status=IN_SERVICE + 行操作 dialog 命中行
  // 字段（§5 ③）──
  await openI2(ft);

  {
    const alertRows = ft.getByTestId('itam-depreciation-dashboard-alerts').locator('tbody tr');
    await ft.expectWeb(alertRows).toHaveCount(3, { timeoutMs: 15_000 });
    await ft.expectWeb(alertRows.first()).toContainText('IT-2026-0001');
    await ft.expectWeb(alertRows.first().locator('[data-slot="status-badge"]')).toHaveAttribute('data-level', 'success');

    // 行操作 dialog（plan 805 M3 预登记补绘）：处置 → dialog 标题/正文命中行记录。
    await alertRows.first().locator('[data-testid="itam-depreciation-dashboard-alert-deal"]').click();
    const dialog = ft.getByTestId('itam-depreciation-dashboard-alert-dialog');
    await ft.expectWeb(dialog).toBeVisible({ timeoutMs: 10_000 });
    await ft.expectWeb(dialog).toContainText('IT-2026-0001');
    await ft.expectWeb(ft.getByTestId('itam-depreciation-dashboard-alert-dialog-summary')).toContainText(
      '自 2026-02 起未生成折旧计提记录',
    );

    await ft.keyboard.press('Escape');
    await ft.expectWeb(dialog).toHaveCount(0);
    await expectNoPageErrors(ft, 'replication-itam-depreciation-dashboard:interaction-3');
  }

  // ── Case 交互④: 导出折旧报表 → download 动作 + depreciationReport +1
  // + {url,filename} live 形状（G6）+ 真实浏览器下载事件（升级点）──
  await openI2(ft);

  {
    const download = await ft.waitForDownload(async () => {
      await ft.getByTestId('itam-depreciation-dashboard-export').click();
    });
    if (!download.suggestedFilename) {
      throw new Error('browser download event must fire with a suggestedFilename');
    }

    await waitForBodyText(ft, '折旧报表已生成并开始下载');
    await expectEndpointCall(ft, 'ReplItam__depreciationReport', 1);
    const report = (await hooksData(ft)).lastDepreciationReportData as
      | { url?: unknown; filename?: unknown; rowCount?: unknown }
      | undefined;
    if (!/^data:text\/csv/.test(String(report?.url ?? ''))) {
      throw new Error(`report url should be a data:text/csv URL, got ${JSON.stringify(report?.url)}`);
    }
    if (report?.filename !== 'depreciation-report-2026-xlsx.csv') {
      throw new Error(`report filename should be depreciation-report-2026-xlsx.csv, got ${JSON.stringify(report?.filename)}`);
    }
    if (report?.rowCount !== 16) throw new Error(`report rowCount should be 16, got ${JSON.stringify(report?.rowCount)}`);
    await expectNoPageErrors(ft, 'replication-itam-depreciation-dashboard:interaction-4');
  }

  // ── Case focus ①: 期间 select 可达（Tab 首站落入期间下拉）──
  await openI2(ft);

  {
    const activeInside = () =>
      ft.evaluate<string | null>(
        `(() => { const active = document.activeElement; const root = document.querySelector('[data-testid="itam-depreciation-dashboard-root"]'); if (!active || !root || !root.contains(active)) return null; if (active.closest('[data-slot="combobox-trigger"]')) return 'period-filter'; return active.getAttribute('data-testid') ?? active.tagName; })()`,
      );

    let landed: string | null = null;
    for (let i = 0; i < 120 && landed === null; i += 1) {
      await ft.keyboard.press('Tab');
      landed = await activeInside();
    }
    if (landed !== 'period-filter') throw new Error(`tab walk should land in the period filter, got ${JSON.stringify(landed)}`);
    await expectNoPageErrors(ft, 'replication-itam-depreciation-dashboard:focus-1');
  }

  // ── Case focus ②: 一键刷新后 activeElement 不逃逸（驻留刷新按钮、留在页根
  // 内）──
  await openI2(ft);

  {
    const refresh = ft.getByTestId('itam-depreciation-dashboard-refresh');
    await refresh.click();
    await retryEvaluate<boolean>(
      ft,
      `(() => { const active = document.activeElement; const el = document.querySelector('[data-testid="itam-depreciation-dashboard-refresh"]'); return !!active && !!el && (active === el || el.contains(active)); })()`,
      (v) => v === true,
      5_000,
      'focus stays on the refresh button after click',
    );

    // 刷新级联（五源 then 链）完成后焦点仍不逃逸：activeElement 驻留页根内。
    // Migrate-debt note: the old spec gated the cascade on the
    // depreciationAlerts counter +1 (fresh page = cold cache). In the flux
    // backend every source×param combo is already in the persisted source
    // cache by this late case, so refreshSource is served without a network
    // fetch and the counter cannot move — the cascade gate degrades to a
    // kernel stability wait (the KPI baseline re-assert below proves the
    // refreshed face).
    await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 });
    await ft.expectWeb(kpiValue(ft, 'itam-depreciation-dashboard-kpi-original')).toHaveText('2,860,000', { timeoutMs: 10_000 });
    const focusInsideRoot = await ft.evaluate<boolean>(
      `(() => { const active = document.activeElement; const root = document.querySelector('[data-testid="itam-depreciation-dashboard-root"]'); return !!active && !!root && root.contains(active); })()`,
    );
    if (!focusInsideRoot) throw new Error('focus must stay inside the page root after the refresh cascade');
    await expectNoPageErrors(ft, 'replication-itam-depreciation-dashboard:focus-2');
  }

  // ── Case focus ③: 预警行操作 dialog 焦点入 + Esc 返回触发按钮（§5 focus③，
  // 行按钮为可焦 trigger）──
  await openI2(ft);

  {
    const alertRows = ft.getByTestId('itam-depreciation-dashboard-alerts').locator('tbody tr');
    await ft.expectWeb(alertRows.first()).toBeVisible({ timeoutMs: 15_000 });
    const deal = alertRows.first().locator('[data-testid="itam-depreciation-dashboard-alert-deal"]');
    await deal.click();

    const surface = ft.locator('[data-slot="dialog-surface"]').last();
    await ft.expectWeb(surface).toBeVisible({ timeoutMs: 5_000 });
    await retryEvaluate<boolean>(
      ft,
      `(() => { const surfaces = document.querySelectorAll('[data-slot="dialog-surface"]'); const top = surfaces[surfaces.length - 1]; const active = document.activeElement; return !!top && !!active && (active === top || top.contains(active)); })()`,
      (v) => v === true,
      5_000,
      'focus lands inside the alert dialog surface',
    );

    await ft.keyboard.press('Escape');
    await ft.expectWeb(surface).toHaveCount(0);
    await retryEvaluate<boolean>(
      ft,
      `(() => { const active = document.activeElement; const trigger = document.querySelector('[data-testid="itam-depreciation-dashboard-alert-deal"]'); return !!active && !!trigger && (active === trigger || trigger.contains(active)); })()`,
      (v) => v === true,
      10_000,
      'focus returns to the alert-deal trigger',
    );
    await expectNoPageErrors(ft, 'replication-itam-depreciation-dashboard:focus-3');
  }

  // ── Case 交互④b (runs LAST — expected rejection noise): 非法格式演练 →
  // mock `unsupported format` 分支 → 拒绝 toast ──
  // The rejected download reports through onActionError (console.error +
  // kernel error channel) — expected noise, so no trailing expectNoPageErrors
  // (old allowConsoleErrors(1) precedent).
  await openI2(ft);

  {
    // Hooks accumulate across the document — clear case ④'s successful
    // payload mirror so the "rejected report publishes nothing" assertion is
    // scoped to THIS click (fresh-page equivalent).
    await ft.evaluate(`delete (window[${JSON.stringify(HOOKS_KEY)}] ?? {}).lastDepreciationReportData; true`);
    await ft.getByTestId('itam-depreciation-dashboard-export-invalid').click();
    await waitForBodyText(ft, '折旧报表导出失败（不支持的格式）');
    await expectEndpointCall(ft, 'ReplItam__depreciationReport', 1);
    // The hook mirror only records SUCCESSFUL reports — the rejected format
    // never publishes a download payload.
    const report = (await hooksData(ft)).lastDepreciationReportData;
    if (report !== undefined) {
      throw new Error(`rejected format must not publish a download payload, got ${JSON.stringify(report)}`);
    }
  }

  return { cases: 10 };
}
