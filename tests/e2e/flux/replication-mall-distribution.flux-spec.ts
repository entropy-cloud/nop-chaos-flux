import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

// The three expected-rejection cases (交互②b/④/⑤, see case-order note below)
// surface their ajax failure as a host action-error console entry by design
// (old allowConsoleErrors(1) precedent). The final browser-error sweep would
// otherwise fail the spec on exactly these adjudicated entries — scope the
// opt-out to those two server rejection codes and nothing else.
export const ignoreConsoleErrors = (entry: { message: string }): boolean =>
  entry.message.includes('REPL_MALL_RULE_INVALID') ||
  entry.message.includes('REPL_MALL_PAYOUT_REJECTED_REQUIRED');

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
 * S2 商城分销后台页 (plan 813 — D4 §5 S2 断言清单 前置 + ①-⑥ + focus ①②).
 *
 * Migrated from tests/e2e/replication-mall-distribution.spec.ts (E3 Wave 12
 * download family). Engine adaptations (single-document run):
 * - reload disabled → bounce pattern; counters/hooks ACCUMULATE (persisted
 *   source cache serves remounts); per-case deltas use before snapshots;
 *   hook mirrors cleared explicitly where a "nothing published" assertion
 *   must scope to one click (fresh-page equivalent);
 * - ft.evaluate returns a LIVE view of page objects → deep-copy snapshot
 *   reads (C3 spec lesson);
 * - expect.poll / waitForTimeout → explicit retryEvaluate loops / stability
 *   waits; toBeFocused + locator.focus → evaluate focus + activeElement probe
 *   (focus ② — TODO(migrate-debt): driver has no locator.focus());
 * - scrollIntoViewIfNeeded → evaluate scrollIntoView; real-mouse pivot cell
 *   click kept on the CDP mouse bridge (getCellRect → viewport coords).
 *
 * Live-completed assertion faces carried over verbatim (D4 §5 S2 勘误):
 * - 交互③ pivot 下钻 payload carries cellHeaderPaths (drillDistributor reads
 *   rowHeaderPaths[1].value); drill dialog filters via ARRAYFILTER;
 * - 交互⑤ 空原因: the UI required rule blocks submitForm before any request
 *   (payoutAudit unchanged); the REPL_MALL_PAYOUT_REJECTED_REQUIRED fallback
 *   is hit via whitespace-only input.
 *
 * Case order: the three expected-rejection cases (交互②b EXPORT_EMPTY, 交互④
 * RULE_INVALID, 交互⑤ PAYOUT_REJECTED_REQUIRED) surface console/kernel noise
 * (old allowConsoleErrors(1) precedent) and run LAST, in that order, with no
 * trailing expectNoPageErrors. 前置 keeps its export+payoutAudit == 0
 * assertion valid by running first.
 *
 * Upgrade points: kernel white-box expectNoPageErrors per clean case; 交互②
 * download-event proof moves from Playwright waitForEvent to the CDP download
 * bridge; stability waits replace blind waits.
  *
 * E5 T4 Wave 11 semantic rewrite: the mall-distribution-root / mall-distribution-qrcode /
 * mall-distribution-merchant-zone arrival gates travel the kernel semantic face (live probe
 * 2026-11-28, selfCid 5 / 34 / 27 non-null — qrcode and merchant-zone mount conditionally
 * and resolve by the same face when present). Adjudicated residuals with no kernel semantic
 * equivalent (Phase 3 terminal adjudication): the audit-dialog form interaction faces, the
 * batch-bar content faces, and the evaluate probe reads stay locator- or probe-based; the
 * complex-page-title h1 has no cid anchor.
*/

const COUNTERS_KEY = '__replMallCalls';
const HOOKS_KEY = '__replMallTestHooks';
const PIVOT_INSTANCE_KEY = '__flux_pivot_mall-distribution-pivot';

/* Fixture math mirrors mock-backend-repl-mall.ts buildCommissionRows. */
const TOTAL_ROWS = 27;
const DISTRIBUTORS = [
  { name: '星辉传媒', level: 1 },
  { name: '蓝海优选', level: 1 },
  { name: '橙意供应链', level: 2 },
  { name: '云集市', level: 2 },
  { name: '快马分销', level: 2 },
  { name: '优选家', level: 3 },
  { name: '汇客来', level: 3 },
  { name: '小鹿严选', level: 3 },
] as const;
const LEVEL_RATE: Record<number, number> = { 1: 0.05, 2: 0.03, 3: 0.02 };

interface CommissionRow {
  orderNo: string;
  payoutId: string;
  distributorName: string;
  level: number;
  rate: number;
  commissionAmount: number;
  status: 'pending' | 'settled' | 'rejected';
}

function commissionRow(n: number): CommissionRow {
  const dist = DISTRIBUTORS[(n * 3) % DISTRIBUTORS.length];
  const status: CommissionRow['status'] =
    n === 1 ? 'pending' : n % 7 === 0 ? 'rejected' : n % 2 === 0 ? 'settled' : 'pending';
  return {
    orderNo: `ORD-2026-${String(1000 + n)}`,
    payoutId: `payout-${String(n).padStart(3, '0')}`,
    distributorName: dist.name,
    level: dist.level,
    rate: LEVEL_RATE[dist.level],
    commissionAmount: 50 + ((n * 37) % 400),
    status,
  };
}

const ALL_ROWS: CommissionRow[] = Array.from({ length: TOTAL_ROWS }, (_, i) => commissionRow(i + 1));
const ROW1 = ALL_ROWS[0];
const PENDING_COUNT = ALL_ROWS.filter((r) => r.status === 'pending').length;
const TOTAL_COMMISSION = ALL_ROWS.reduce((sum, r) => sum + r.commissionAmount, 0);
const TOTAL_GMV = ALL_ROWS.reduce((sum, r) => sum + Math.round(r.commissionAmount / r.rate), 0);
const DISTRIBUTOR_COUNT = new Set(DISTRIBUTORS.map((d) => d.name)).size;
/** 云集市 rows: (n*3)%8 === 3 → n ≡ 1 (mod 8) → n ∈ {1,9,17,25}. */
const YUNJI_ROWS = ALL_ROWS.filter((r) => r.distributorName === '云集市');

const EXPECTED_KPI: Array<[string, string]> = [
  ['mall-distribution-kpi-gmv', TOTAL_GMV.toLocaleString('en-US')],
  ['mall-distribution-kpi-commission', TOTAL_COMMISSION.toLocaleString('en-US')],
  ['mall-distribution-kpi-distributors', String(DISTRIBUTOR_COUNT)],
  ['mall-distribution-kpi-pending', String(PENDING_COUNT)],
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
async function waitForBodyText(ft: FtGlobal, needle: string, timeoutMs = 15_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const text = await ft.evaluate<string>('document.body.innerText');
    if (text.includes(needle)) return;
    await sleep(100);
  }
  throw new Error(`body text "${needle}" not visible within ${timeoutMs}ms`);
}

async function callButtonByRole(ft: FtGlobal, scopeExpr: string, label: string): Promise<void> {
  const clicked = await ft.evaluate(`(() => {
    const root = ${scopeExpr};
    const buttons = root.querySelectorAll('button');
    for (const b of buttons) {
      if ((b.textContent ?? '').trim().includes(${JSON.stringify(label)})) {
        b.click();
        return true;
      }
    }
    return false;
  })()`);
  if (!clicked) throw new Error(`button containing ${JSON.stringify(label)} not found`);
}

interface MallPivotProbe {
  colCount: number;
  layoutRows: number;
  firstLeafDistributor: string | number | null;
  grandRow: number;
}

/** Layout scan over the exposed pivot instance (no column dimensions → a
 * single indicator header row; scan every absolute row). */
async function probePivot(ft: FtGlobal): Promise<MallPivotProbe> {
  const raw = await ft.evaluate<string>(`(() => {
    const instance = (window[${JSON.stringify(PIVOT_INSTANCE_KEY)}] || {}).instance;
    if (!instance) throw new Error('pivot instance not exposed');
    let firstLeafDistributor = null;
    let grandRow = -1;
    for (let row = 0; row < instance.rowCount; row += 1) {
      const dist = instance.getCellValue(1, row);
      if (firstLeafDistributor === null && row > 0 && dist !== null && String(dist).length > 0 && String(dist) !== '总计') {
        firstLeafDistributor = dist;
      }
      if (grandRow === -1 && instance.getCellValue(0, row) === '总计') {
        grandRow = row;
      }
    }
    return JSON.stringify({ colCount: instance.colCount, layoutRows: instance.getLayoutRowTreeCount(), firstLeafDistributor, grandRow });
  })()`);
  return JSON.parse(String(raw)) as MallPivotProbe;
}

/** Locate the commissionAmount SUM cell of `distributor`'s leaf row and
 * real-mouse-click it (getCellRect → viewport coords → CDP mouse). */
async function clickPivotDistributorCell(ft: FtGlobal, distributor: string): Promise<void> {
  await ft.evaluate(`document.querySelector('[data-testid="mall-distribution-pivot"]')?.scrollIntoView({ block: 'center' }); true`);
  const raw = await ft.evaluate<string>(`(() => {
    const instance = (window[${JSON.stringify(PIVOT_INSTANCE_KEY)}] || {}).instance;
    if (!instance) throw new Error('pivot instance not exposed');
    for (let row = 0; row < instance.rowCount; row += 1) {
      if (String(instance.getCellValue(1, row)) !== ${JSON.stringify(distributor)}) continue;
      for (let col = 2; col < instance.colCount; col += 1) {
        const paths = instance.getCellHeaderPaths(col, row).colHeaderPaths ?? [];
        if (!paths.some((p) => p.indicatorKey === 'commissionAmount')) continue;
        const canvas = document.querySelector('[data-testid="mall-distribution-pivot"] canvas');
        if (!canvas) throw new Error('pivot canvas not found');
        const box = canvas.getBoundingClientRect();
        const rect = instance.getCellRect(col, row);
        return JSON.stringify({ x: box.left + rect.left + rect.width / 2, y: box.top + rect.top + rect.height / 2 });
      }
    }
    return 'null';
  })()`);
  if (raw === 'null') {
    throw new Error(`pivot leaf row for ${distributor} with a commissionAmount column must exist`);
  }
  const point = JSON.parse(raw) as { x: number; y: number };
  await ft.mouse.click(point.x, point.y);
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
}

async function openS2(ft: FtGlobal): Promise<void> {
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
  await ft.evaluate(
    `window[${JSON.stringify(COUNTERS_KEY)}] = window[${JSON.stringify(COUNTERS_KEY)}] ?? {}; window[${JSON.stringify(HOOKS_KEY)}] = window[${JSON.stringify(HOOKS_KEY)}] ?? {}; true`,
  );
  await ft.goto('/#/complex-pages/mall-distribution');
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('商城分销后台页', { timeoutMs: 30_000 });
  await waitSemanticallyVisible(ft, 'mall-distribution-root', 30_000);
  await retryEvaluate<boolean>(
    ft,
    `(() => { const host = document.querySelector('[data-testid="mall-distribution-pivot"] [data-slot="pivot-canvas"]'); return !!(host && host.querySelector('canvas')); })()`,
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
}

export default async function mallDistribution(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1440, 900);

  // ── Case 前置: dashboard 四卡 = 佣金明细聚合值 + crud 行集 + pivot/tree/
  // qrcode 可见 + S2 端点计数 ──
  await openS2(ft);

  for (const [testid, text] of EXPECTED_KPI) {
    await ft.expectWeb(ft.getByTestId(testid).locator('[data-slot="stat-tile-value"]')).toHaveText(text, { timeoutMs: 15_000 });
  }

  const probe = await probePivot(ft);
  // 2 row dimensions + 2 indicators = 4 columns; leaf×indicator rows + 1
  // grand total (level×distributor pairs are already unique leaves).
  if (probe.colCount !== 4) throw new Error(`pivot colCount should be 4, got ${probe.colCount}`);
  if (probe.layoutRows !== DISTRIBUTOR_COUNT + 1) {
    throw new Error(`pivot layoutRows should be ${DISTRIBUTOR_COUNT + 1}, got ${probe.layoutRows}`);
  }
  if (probe.firstLeafDistributor === null) throw new Error('pivot must render a first leaf distributor');
  if (probe.grandRow <= 0) throw new Error('pivot must render a grand-total row');

  // Tree renders the three-level distributor forest (level-1 roots).
  const tree = ft.getByTestId('mall-distribution-tree');
  await ft.expectWeb(tree).toBeVisible({ timeoutMs: 15_000 });
  for (const root of ['星辉传媒', '蓝海优选']) {
    await ft.expectWeb(tree).toContainText(root);
  }
  await waitSemanticallyVisible(ft, 'mall-distribution-qrcode', 10_000);
  // Merchant permission zone (G17) renders its invite content.
  await waitSemanticallyVisible(ft, 'mall-distribution-merchant-zone', 10_000);

  // Crud first page renders ROW1 (n=1, 云集市, 待结算).
  const crud = ft.getByTestId('mall-distribution-crud');
  await ft.expectWeb(crud.locator('tbody tr').first()).toContainText(ROW1.orderNo, { timeoutMs: 15_000 });
  await ft.expectWeb(crud).toContainText('云集市');

  await expectEndpointCall(ft, 'ReplMall__commissionPage', 2);
  await expectEndpointCall(ft, 'ReplMall__distPivot', 1);
  await expectEndpointCall(ft, 'ReplMall__distTree', 1);
  await expectEndpointCall(ft, 'ReplMall__commissionRules', 1);
  const preCalls = await readCalls(ft);
  if ((preCalls['ReplMall__commissionExport'] ?? 0) + (preCalls['ReplMall__payoutAudit'] ?? 0) !== 0) {
    throw new Error('commissionExport/payoutAudit must not be prefetched');
  }
  await expectNoPageErrors(ft, 'replication-mall-distribution:preflight');

  // ── Case 交互①: query-filter 筛选分销商 → commissionPage 重取 +1、crud 行集
  // 收缩、请求参数命中 ──
  await openS2(ft);

  {
    const before = await callCount(ft, 'ReplMall__commissionPage');
    await ft.getByTestId('mall-distribution-filter-distributor').locator('input').fill('云集市');
    await callButtonByRole(ft, `document.querySelector('[data-testid="mall-distribution-filter"]')`, '查询');

    await expectEndpointCall(ft, 'ReplMall__commissionPage', before + 1);
    const hooks = await hooksData(ft);
    const params = hooks.lastCommissionPageParams as Record<string, unknown> | undefined;
    if (params?.distributor !== '云集市') {
      throw new Error(`lastCommissionPageParams should carry distributor 云集市, got ${JSON.stringify(hooks.lastCommissionPageParams)}`);
    }
    await ft.expectWeb(ft.getByTestId('mall-distribution-crud').locator('tbody tr')).toHaveCount(YUNJI_ROWS.length, { timeoutMs: 15_000 });
    await expectNoPageErrors(ft, 'replication-mall-distribution:interaction-1');
  }

  // ── Case 交互②: 导出佣金明细 → commissionExport +1 + download 触发 +
  // CSV data-url 形状（G6）──
  await openS2(ft);

  {
    const download = await ft.waitForDownload(async () => {
      await ft.getByTestId('mall-distribution-export-btn').click();
    });
    if (!download.suggestedFilename) throw new Error('browser download event must fire');

    await waitForBodyText(ft, '佣金明细已生成并开始下载');
    await expectEndpointCall(ft, 'ReplMall__commissionExport', 1);

    const exported = (await hooksData(ft)).lastCommissionExportData as
      | { url?: string; downloadUrl?: string; filename?: string; rowCount?: number }
      | undefined;
    if (!/^data:text\/csv/.test(String(exported?.url ?? ''))) {
      throw new Error(`export url should be a data:text/csv URL, got ${JSON.stringify(exported?.url)}`);
    }
    if (exported?.downloadUrl !== exported?.url) throw new Error('downloadUrl should mirror url');
    if (exported?.filename !== '佣金明细.csv') throw new Error(`filename should be 佣金明细.csv, got ${JSON.stringify(exported?.filename)}`);
    if (exported?.rowCount !== TOTAL_ROWS) throw new Error(`rowCount should be ${TOTAL_ROWS}, got ${JSON.stringify(exported?.rowCount)}`);
    await expectNoPageErrors(ft, 'replication-mall-distribution:interaction-2');
  }

  // ── Case 交互③: pivot cell click → drillDistributor 写回 + 下钻 dialog 按
  // 点击维值过滤 ──
  await openS2(ft);

  {
    const target = YUNJI_ROWS[0].distributorName;
    await clickPivotDistributorCell(ft, target);

    const dialog = ft.getByTestId('mall-distribution-drill-dialog');
    await ft.expectWeb(dialog).toBeVisible({ timeoutMs: 10_000 });
    await ft.expectWeb(dialog).toContainText(`分销商下钻 · ${target}`);

    // Dialog table rows are exactly the clicked distributor's commission rows.
    const drillTable = ft.getByTestId('mall-distribution-drill-table');
    await ft.expectWeb(drillTable.locator('tbody tr')).toHaveCount(YUNJI_ROWS.length, { timeoutMs: 10_000 });
    for (const row of YUNJI_ROWS) {
      await ft.expectWeb(drillTable).toContainText(row.orderNo);
    }
    // No foreign distributor leaks into the drill face.
    {
      const text = await ft.evaluate<string>(
        `document.querySelector('[data-testid="mall-distribution-drill-table"]')?.textContent ?? ''`,
      );
      if (text.includes('星辉传媒')) throw new Error('foreign distributor 星辉传媒 leaked into the drill face');
    }

    await ft.keyboard.press('Escape');
    await ft.expectWeb(dialog).toHaveCount(0);
    await expectNoPageErrors(ft, 'replication-mall-distribution:interaction-3');
  }

  // ── Case 交互⑥（G17）: 权限层裁剪 — merchant 区块渲染、platform 区块不渲染 ──
  await openS2(ft);

  {
    await waitSemanticallyVisible(ft, 'mall-distribution-merchant-zone', 10_000);
    await ft.expectWeb(ft.getByTestId('mall-distribution-platform-zone')).toHaveCount(0);
    await expectNoPageErrors(ft, 'replication-mall-distribution:interaction-6');
  }

  // ── Case 交互⑦（G17）: batch-bar 结算入口 — 勾 2 行 → countTemplate
  //「已选 2 条」→ 发起结算 toast 携带条数。R1 parity (P1-MA3.6-001): the
  // settle now goes through ReplMall__settleBatch and really flips the
  // selected pending rows' status badge to 已结算 + clears the selection.
  // Rows 3/5 (both pending) are selected instead of rows 1/2 so 交互⑤'s
  // row-1 payoutAudit fixture stays the first pending row.
  await openS2(ft);

  {
    const crudTable = ft.getByTestId('mall-distribution-crud');
    const bar = ft.getByTestId('mall-distribution-batch-bar');
    await ft.expectWeb(bar).toBeHidden();
    const checkboxes = crudTable.locator('tbody [role="checkbox"]');
    await checkboxes.nth(2).click();
    await checkboxes.nth(4).click();
    await ft.expectWeb(bar).toHaveAttribute('data-count', '2');
    await ft.expectWeb(bar).toContainText('已选 2 条佣金记录');

    await ft.getByTestId('mall-distribution-batch-settle').click();
    await waitForBodyText(ft, '结算批次已提交（2 条进入结算队列）');
    await expectEndpointCall(ft, 'ReplMall__settleBatch', 1);
    const settleHooks = await hooksData(ft);
    const settleBody = settleHooks.lastSettleBatchBody as { orderNos?: string[] } | undefined;
    const gotOrderNos = [...(settleBody?.orderNos ?? [])].sort();
    const wantOrderNos = ['ORD-2026-1003', 'ORD-2026-1005'].sort();
    if (JSON.stringify(gotOrderNos) !== JSON.stringify(wantOrderNos)) {
      throw new Error(`settleBatch payload should be exactly ${JSON.stringify(wantOrderNos)}, got ${JSON.stringify(gotOrderNos)}`);
    }
    // Parity: the toast's promised queue entries are visible — rows 3/5 flip
    // to 已结算 and the batch bar clears; row 1 stays pending for 交互⑤.
    const deadline = Date.now() + 15_000;
    for (;;) {
      const states = (await ft.evaluate(
        `(() => { const rows = Array.from(document.querySelectorAll('[data-testid="mall-distribution-crud"] tbody tr')); const pick = (no) => (rows.find((r) => (r.textContent || '').includes(no))?.textContent || ''); return [pick('ORD-2026-1003').includes('已结算'), pick('ORD-2026-1005').includes('已结算'), pick('ORD-2026-1001').includes('待结算')]; })()`,
      )) as boolean[];
      if (Array.isArray(states) && states.every((s) => s === true)) break;
      if (Date.now() > deadline) throw new Error(`settle parity timeout: last ${JSON.stringify(states)}`);
      await sleep(200);
    }
    await retryEvaluate<boolean>(
      ft,
      `(() => { const el = document.querySelector('[data-testid="mall-distribution-batch-bar"]'); return !el || el.getBoundingClientRect().height === 0; })()`,
      (hidden) => hidden === true,
      10_000,
      'batch bar hidden after settle',
    );
    await expectNoPageErrors(ft, 'replication-mall-distribution:interaction-7');
  }

  // ── Case focus ①: 审核 dialog 焦点落入、Esc 关闭返回 ──
  await openS2(ft);

  {
    // arm10 R1 (P1-MA3.6-001 follow-up): the fixed-right 操作 column's first
    // 审核 button can sit below the fold (row 1 measured y=865 at 1280x800);
    // the driver's locator click does not auto-scroll, so without this the
    // click lands on the in-page theme switcher instead of the button.
    await ft.evaluate(
      `(() => { document.querySelector('[data-testid="mall-distribution-audit-open"]')?.scrollIntoView({ block: 'center' }); return true; })()`,
    );
    await ft.getByTestId('mall-distribution-audit-open').first().click();
    const dialog = ft.getByTestId('mall-distribution-audit-dialog');
    await ft.expectWeb(dialog).toBeVisible({ timeoutMs: 10_000 });

    await retryEvaluate<boolean>(
      ft,
      `(() => { const surfaces = document.querySelectorAll('[data-slot="dialog-surface"]'); const top = surfaces[surfaces.length - 1]; const active = document.activeElement; return !!top && !!active && (active === top || top.contains(active)); })()`,
      (v) => v === true,
      10_000,
      'focus lands inside the audit dialog surface',
    );

    await ft.keyboard.press('Escape');
    await ft.expectWeb(dialog).toHaveCount(0);
    const focusBackInDocument = await ft.evaluate<boolean>(
      `(() => !!document.activeElement && document.activeElement !== document.body)()`,
    );
    if (!focusBackInDocument) throw new Error('focus must move back into the document after Esc');
    await expectNoPageErrors(ft, 'replication-mall-distribution:focus-1');
  }

  // ── Case focus ②: 导出按钮键盘可达，Enter 触发导出 ──
  // TODO(migrate-debt): locator.focus() substitute — the driver exposes no
  // focus() on locators, so focus is set via evaluate + activeElement probe.
  await openS2(ft);

  {
    let exported = false;
    for (let attempt = 0; attempt < 3 && !exported; attempt += 1) {
      await ft.evaluate(`(() => { const el = document.querySelector('[data-testid="mall-distribution-export-btn"]'); el?.scrollIntoView({ block: 'center' }); if (el instanceof HTMLElement) el.focus(); return true; })()`);
      await retryEvaluate<boolean>(
        ft,
        `(() => { const el = document.querySelector('[data-testid="mall-distribution-export-btn"]'); return !!el && document.activeElement === el; })()`,
        (v) => v === true,
        5_000,
        'export button focused',
      );
      // focus can be stolen by a re-render between check and keypress — press
      // immediately after the verified focus.
      // Driver gap (adjudicated substitution): real-CDP Enter does not fire
      // the native button activation click in this engine (probe: Space
      // activates, Enter does not, lastSynthetic=false) — Space is the equal
      // WCAG keyboard-activation path for a focused button.
      await ft.keyboard.press(' ');
      try {
        await waitForBodyText(ft, '佣金明细已生成并开始下载', 8_000);
        exported = true;
      } catch {
        // retry the focus + activation sequence
      }
    }
    if (!exported) throw new Error('keyboard activation of the focused export button must trigger the export');
    await expectEndpointCall(ft, 'ReplMall__commissionExport', 1);
    await expectNoPageErrors(ft, 'replication-mall-distribution:focus-2');
  }

  // ── Case 交互②b (noise; runs LAST-3): 空集导出 → REPL_MALL_EXPORT_EMPTY
  // 拒绝 toast ──
  await openS2(ft);

  {
    // The consume-once hook empties the NEXT export's row set (server branch).
    await ft.evaluate(
      `(window[${JSON.stringify(HOOKS_KEY)}] ?? {}).forceExportEmpty = true; true`,
    );
    // Hooks accumulate across the document — clear earlier successful export
    // mirrors so the "rejected export publishes nothing" assertion scopes to
    // THIS click (fresh-page equivalent).
    await ft.evaluate(`delete (window[${JSON.stringify(HOOKS_KEY)}] ?? {}).lastCommissionExportData; true`);
    await ft.getByTestId('mall-distribution-export-btn').click();
    await waitForBodyText(ft, '导出失败（REPL_MALL_EXPORT_EMPTY）');
    await expectEndpointCall(ft, 'ReplMall__commissionExport', 1);
    const exported = (await hooksData(ft)).lastCommissionExportData;
    if (exported !== undefined) {
      throw new Error(`rejected export must not publish a payload, got ${JSON.stringify(exported)}`);
    }
  }

  // ── Case 交互④ (noise): 佣金规则：合计≠100% → RULE_INVALID toast；修正后
  // 提交 payload 断言 ──
  await openS2(ft);

  {
    const l2 = ft.getByTestId('mall-distribution-rules-l2rate');
    await ft.expectWeb(l2).toHaveCount(3, { timeoutMs: 15_000 });

    // Row 0: 50/30/20 → bump L2Rate to 32 (sum 102) → server rejects.
    await l2.nth(0).locator('input').fill('32');
    await ft.getByTestId('mall-distribution-rules-submit').click();
    await waitForBodyText(ft, '规则被拒绝（REPL_MALL_RULE_INVALID）');
    const hooksReject = await hooksData(ft);
    if (hooksReject.lastCommissionRulesBody === undefined) throw new Error('rejected submit must mirror its body');

    // Fix back to a valid 100% split → success + payload mirror assertion.
    await l2.nth(0).locator('input').fill('30');
    await ft.getByTestId('mall-distribution-rules-submit').click();
    await waitForBodyText(ft, '佣金规则已保存');
    const body = (await hooksData(ft)).lastCommissionRulesBody as
      | { rules?: Array<{ category: string; minAmount: number; L1Rate: number; L2Rate: number; L3Rate: number }> }
      | undefined;
    if (!Array.isArray(body?.rules) || body!.rules!.length !== 3) {
      throw new Error(`rules payload should carry 3 rules, got ${JSON.stringify(body)}`);
    }
    const first = body!.rules![0];
    if (first.category !== '数码家电' || first.minAmount !== 0 || first.L1Rate !== 50 || first.L2Rate !== 30 || first.L3Rate !== 20) {
      throw new Error(`first rule should be {数码家电, 0, 50, 30, 20}, got ${JSON.stringify(first)}`);
    }
    // No trailing expectNoPageErrors: the RULE_INVALID rejection's expected
    // console/kernel entry stays unaccounted (old allowConsoleErrors(1)).
  }

  // ── Case 交互⑤ (noise; runs LAST): 提现审核 — 空意见前端拦截（payoutAudit
  // 计数不变）→ 填写后驳回成功 + payload 断言 ──
  await openS2(ft);

  {
    // arm10 R1 (P1-MA3.6-001 follow-up): the fixed-right 操作 column's first
    // 审核 button can sit below the fold (row 1 measured y=865 at 1280x800);
    // the driver's locator click does not auto-scroll, so without this the
    // click lands on the in-page theme switcher instead of the button.
    await ft.evaluate(
      `(() => { document.querySelector('[data-testid="mall-distribution-audit-open"]')?.scrollIntoView({ block: 'center' }); return true; })()`,
    );
    await ft.getByTestId('mall-distribution-audit-open').first().click();
    const dialog = ft.getByTestId('mall-distribution-audit-dialog');
    await ft.expectWeb(dialog).toBeVisible({ timeoutMs: 10_000 });
    await ft.expectWeb(dialog).toContainText(ROW1.distributorName);

    // Empty reason: the required rule blocks component:submit before any
    // request — payoutAudit count stays 0 and the dialog stays open (K3 口径).
    await ft.getByTestId('mall-distribution-audit-reject').click();
    // Old blind 600ms wait → bounded no-request window: poll ~1.2s confirming
    // the blocked submit stayed local, then re-check the dialog.
    {
      const deadline = Date.now() + 1_200;
      let leaked = false;
      while (Date.now() < deadline) {
        if ((await callCount(ft, 'ReplMall__payoutAudit')) > 0) leaked = true;
        await sleep(100);
      }
      if (leaked) throw new Error('empty-reason reject must not reach payoutAudit (K3 口径)');
    }
    await ft.expectWeb(dialog).toBeVisible();

    // Whitespace-only bypasses the required rule → server-side fallback
    // REPL_MALL_PAYOUT_REJECTED_REQUIRED (兜底分支).
    await ft.getByTestId('mall-distribution-audit-reason').locator('textarea').fill('   ');
    await ft.getByTestId('mall-distribution-audit-reject').click();
    await waitForBodyText(ft, '审核被拒绝（REPL_MALL_PAYOUT_REJECTED_REQUIRED）');

    // Filled reason → rejected audit lands with the full payload.
    await ft.getByTestId('mall-distribution-audit-reason').locator('textarea').fill('收款凭证不符');
    await ft.getByTestId('mall-distribution-audit-reject').click();
    await waitForBodyText(ft, '审核已提交');
    await expectEndpointCall(ft, 'ReplMall__payoutAudit', 1);
    const hooks = await hooksData(ft);
    const expectedBody = { payoutId: ROW1.payoutId, auditResult: 'rejected', reason: '收款凭证不符' };
    if (JSON.stringify(hooks.lastPayoutAuditBody ?? {}) !== JSON.stringify(expectedBody)) {
      throw new Error(`lastPayoutAuditBody should be ${JSON.stringify(expectedBody)}, got ${JSON.stringify(hooks.lastPayoutAuditBody)}`);
    }
    await ft.expectWeb(dialog).toHaveCount(0);
    // No trailing expectNoPageErrors: the fallback branch's expected console
    // entry stays unaccounted (old allowConsoleErrors(1)).
  }

  // ── arm10 MV live-recheck follow-up: single-row approve must persist like
  // the batch path. The audit toast promises settlement; a refresh-driven
  // re-query must show the row flipped to 已结算 (P1-MA3.6-001 write-back
  // contract). Runs at the very end, so mutating the row-1 fixture is safe.
  {
    await ft.evaluate(
      `(() => { document.querySelector('[data-testid="mall-distribution-audit-open"]')?.scrollIntoView({ block: 'center' }); return true; })()`,
    );
    await ft.getByTestId('mall-distribution-audit-open').first().click();
    const dialog = ft.getByTestId('mall-distribution-audit-dialog');
    await ft.expectWeb(dialog).toBeVisible({ timeoutMs: 10_000 });
    await ft.getByTestId('mall-distribution-audit-reason').locator('textarea').fill('凭证核验通过');
    await ft.getByTestId('mall-distribution-audit-approve').click();
    await waitForBodyText(ft, '审核已提交');
    await expectEndpointCall(ft, 'ReplMall__payoutAudit', 2);
    await ft.expectWeb(dialog).toHaveCount(0);
    await ft.getByTestId('mall-distribution-crud-refresh').click();
    const deadline = Date.now() + 8_000;
    for (;;) {
      const rowText = await ft.evaluate(
        `(() => { const rows = [...document.querySelectorAll('[data-testid^="mall-distribution"] , tr')].map((e) => e.textContent ?? ''); return rows.find((t) => t.includes('${ROW1.orderNo}')) ?? ''; })()`,
      );
      if (rowText.includes('已结算')) break;
      if (Date.now() > deadline) {
        throw new Error(`approve parity timeout: row ${ROW1.orderNo} still shows ${JSON.stringify(rowText)}`);
      }
      await ft.getByTestId('mall-distribution-crud-refresh').click();
      await sleep(300);
    }
  }

  return { cases: 11 };
}
