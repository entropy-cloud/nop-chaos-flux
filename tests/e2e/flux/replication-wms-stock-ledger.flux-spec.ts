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
 * W3 WMS 库存台账页 (plan 800 — D2 §5 W3 断言清单 ①-④ + G7 对账不一致态切换
 * + focus ①-③).
 *
 * Migrated from tests/e2e/replication-wms-stock-ledger.spec.ts (E3 Wave 12
 * download family). Engine adaptations (single-document run):
 * - reload disabled → bounce pattern; counters/hooks ACCUMULATE (persisted
 *   source cache serves remounts); per-case deltas use before snapshots; hook
 *   mirrors cleared explicitly where "nothing published" must scope to one
 *   click;
 * - ft.evaluate returns a LIVE view of page objects → deep-copy snapshot
 *   reads (C3 spec lesson);
 * - expect.poll / waitForTimeout → explicit retryEvaluate loops / stability
 *   waits; toBeFocused + locator.focus → evaluate focus + activeElement probe
 *   (focus ③ — TODO(migrate-debt): driver has no locator.focus()).
 *
 * G7 (D2 §2.3 对账提示): the recon banner reads the reconCheck source; the
 * forceReconDrift hook is read at FETCH time, so flipping it mid-session and
 * clicking 重新对账 (refreshSource) must switch the banner success→error.
 *
 * Cell-click param chain (D2 §2.3 fragment): pivot:cell-click payload →
 * setValue traceBatchNo (cellHeaderPaths.rowHeaderPaths[3].value) →
 * refreshSource batchTrace → openDialog 批次追溯; asserted end-to-end via the
 * real-mouse pivot cell click (getCellRect → CDP mouse).
 *
 * Case order: the expected-rejection case (交互③b, unsupported format) runs
 * LAST — it surfaces console/kernel noise (old allowConsoleErrors(1)
 * precedent) with no trailing expectNoPageErrors.
 *
 * Upgrade points: kernel white-box expectNoPageErrors per clean case; 交互③
 * now ALSO arms the real CDP download bridge (browser download event proof);
 * the old blind waits (waitForTimeout 300/600) become stability/no-request
 * windows.
  *
 * E5 T4 Wave 11 semantic rewrite: the wms-stock-ledger-root arrival gate travels the kernel
 * semantic face (live probe 2026-11-28, selfCid=6 non-null). Adjudicated residuals with no
 * kernel semantic equivalent (Phase 3 terminal adjudication): the export real input, the
 * detail-table content faces, and the evaluate probe reads stay locator- or probe-based;
 * the complex-page-title h1 has no cid anchor.
*/

const COUNTERS_KEY = '__replWmsCalls';
const HOOKS_KEY = '__replWmsTestHooks';
const PIVOT_INSTANCE_KEY = '__flux_pivot_wms-stock-ledger-pivot';

/** Fixture math mirrors mock-backend-repl-wms-stock.ts createStockLedgerRows. */
const TOTAL_ROWS = 30;
const MONTHS = ['2026-08', '2026-09', '2026-10'];
const MATERIALS = [
  '蓝牙网关',
  '温湿度传感器',
  '条码扫描枪',
  '工业平板',
  'RFID 标签包',
  '货架标签卷',
  '托盘感应器',
  '门磁报警器',
  '盘点终端',
  '充电底座',
];

function ledgerRow(i: number) {
  const qtyIn = 20 + (i % 7) * 5;
  const qtyOut = 4 + (i % 5) * 3;
  return {
    warehouse: i % 2 === 1 ? 'WH-A' : 'WH-B',
    materialName: MATERIALS[(i * 7) % MATERIALS.length],
    batchNo: `B2026-${String(i).padStart(3, '0')}`,
    month: MONTHS[i % 3],
    qtyIn,
    qtyOut,
    qtyBalance: qtyIn - qtyOut,
  };
}

/** Σ qtyIn = 1035, split per month column: 2026-09 → 330, 2026-10 → 345,
 * 2026-08 → 360 (grand-total row aggregates per COLUMN). */
const GRAND_QTY_IN_BY_MONTH = [330, 345, 360];
const ROW1 = ledgerRow(1); // first WH-A record → first pivot leaf (B2026-001)
/** Filter batch: row 15 → WH-A/A-02-01/货架标签卷/B2026-015/2026-08, qtyIn 25. */
const FILTER_ROW = ledgerRow(15);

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

interface WmsPivotProbe {
  colCount: number;
  layoutRows: number;
  grandRow: number;
  firstLeafRow: number;
  firstLeafBatch: string | number | null;
  grandQtyIn: number[];
}

/** Layout scan over the exposed VTable instance (pivot-table-demo precedent:
 * body starts at row 2, col 0..3 are the row-dimension headers, data columns
 * start at col 4; leaf cells carry the batchNo at col 3). */
async function probePivot(ft: FtGlobal): Promise<WmsPivotProbe> {
  const raw = await ft.evaluate<string>(`(() => {
    const instance = (window[${JSON.stringify(PIVOT_INSTANCE_KEY)}] || {}).instance;
    if (!instance) throw new Error('pivot instance not exposed');
    const rows = instance.getLayoutRowTreeCount();
    let firstLeafRow = -1;
    let grandRow = -1;
    for (let row = 2; row < instance.rowCount; row += 1) {
      const batch = instance.getCellValue(3, row);
      if (firstLeafRow === -1 && batch !== null && String(batch).startsWith('B2026-')) {
        firstLeafRow = row;
      }
      const dim0 = instance.getCellValue(0, row);
      if (grandRow === -1 && dim0 === '总计') {
        grandRow = row;
      }
    }
    const grandQtyIn = [];
    if (grandRow >= 0) {
      for (let col = 4; col < instance.colCount; col += 1) {
        const paths = instance.getCellHeaderPaths(col, grandRow);
        if ((paths.colHeaderPaths || [])[1]?.indicatorKey === 'qtyIn') {
          const value = instance.getCellValue(col, grandRow);
          if (value !== null) grandQtyIn.push(Number(value));
        }
      }
    }
    return JSON.stringify({
      colCount: instance.colCount,
      layoutRows: rows,
      grandRow,
      firstLeafRow,
      firstLeafBatch: firstLeafRow >= 0 ? instance.getCellValue(3, firstLeafRow) : null,
      grandQtyIn,
    });
  })()`);
  return JSON.parse(String(raw)) as WmsPivotProbe;
}

/** First-leaf anchor detail: batchNo + month×qtyIn header paths + cell value. */
async function probeFirstLeaf(ft: FtGlobal): Promise<{ batch: unknown; month: unknown; indicator: unknown; rowPathLen: number; value: number | null }> {
  const raw = await ft.evaluate<string>(`(() => {
    const instance = (window[${JSON.stringify(PIVOT_INSTANCE_KEY)}] || {}).instance;
    if (!instance) throw new Error('pivot instance not exposed');
    const row = 2;
    const paths = instance.getCellHeaderPaths(4, row);
    const value = instance.getCellValue(4, row);
    return JSON.stringify({
      batch: instance.getCellValue(3, row),
      month: (paths.colHeaderPaths || [])[0]?.value,
      indicator: (paths.colHeaderPaths || [])[1]?.indicatorKey,
      rowPathLen: (paths.rowHeaderPaths || []).length,
      value: value === null ? null : Number(value),
    });
  })()`);
  return JSON.parse(String(raw));
}

/** Locate the qtyIn data cell of `batchNo`'s leaf row and real-mouse-click it
 * (getCellRect → viewport coords → CDP mouse). */
async function clickPivotBatchCell(ft: FtGlobal, batchNo: string): Promise<void> {
  await ft.evaluate(`document.querySelector('[data-testid="wms-stock-ledger-pivot"]')?.scrollIntoView({ block: 'center' }); true`);
  const raw = await ft.evaluate<string>(`(() => {
    const instance = (window[${JSON.stringify(PIVOT_INSTANCE_KEY)}] || {}).instance;
    if (!instance) throw new Error('pivot instance not exposed');
    const rows = instance.getLayoutRowTreeCount();
    for (let row = 2; row < rows; row += 1) {
      if (instance.getCellValue(3, row) !== ${JSON.stringify(batchNo)}) continue;
      for (let col = 4; col < instance.colCount; col += 1) {
        if (instance.getCellHeaderPaths(col, row).colHeaderPaths?.[1]?.indicatorKey !== 'qtyIn') continue;
        const canvas = document.querySelector('[data-testid="wms-stock-ledger-pivot"] canvas');
        if (!canvas) throw new Error('pivot canvas not found');
        const box = canvas.getBoundingClientRect();
        const rect = instance.getCellRect(col, row);
        return JSON.stringify({ x: box.left + rect.left + rect.width / 2, y: box.top + rect.top + rect.height / 2 });
      }
    }
    return 'null';
  })()`);
  if (raw === 'null') {
    // The normalization refilter can still be settling — retry the scan.
    const deadline = Date.now() + 10_000;
    for (;;) {
      await sleep(300);
      const retry = await ft.evaluate<string>(`(() => {
        const instance = (window[${JSON.stringify(PIVOT_INSTANCE_KEY)}] || {}).instance;
        if (!instance) return 'null';
        const rows = instance.getLayoutRowTreeCount();
        for (let row = 2; row < rows; row += 1) {
          if (instance.getCellValue(3, row) !== ${JSON.stringify(batchNo)}) continue;
          for (let col = 4; col < instance.colCount; col += 1) {
            if (instance.getCellHeaderPaths(col, row).colHeaderPaths?.[1]?.indicatorKey !== 'qtyIn') continue;
            const canvas = document.querySelector('[data-testid="wms-stock-ledger-pivot"] canvas');
            if (!canvas) return 'null';
            const box = canvas.getBoundingClientRect();
            const rect = instance.getCellRect(col, row);
            return JSON.stringify({ x: box.left + rect.left + rect.width / 2, y: box.top + rect.top + rect.height / 2 });
          }
        }
        return 'null';
      })()`);
      if (retry !== 'null') {
        const point = JSON.parse(retry) as { x: number; y: number };
        await ft.mouse.click(point.x, point.y);
        await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
        return;
      }
      if (Date.now() > deadline) {
        throw new Error(`pivot leaf row for ${batchNo} with a qtyIn column must exist`);
      }
    }
  }
  const point = JSON.parse(raw) as { x: number; y: number };
  await ft.mouse.click(point.x, point.y);
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
}

async function openW3(ft: FtGlobal): Promise<void> {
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
  await ft.goto('/#/complex-pages/wms-stock-ledger');
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('WMS 库存台账页', { timeoutMs: 30_000 });
  await waitSemanticallyVisible(ft, 'wms-stock-ledger-root', 30_000);
  await retryEvaluate<boolean>(
    ft,
    `(() => { const host = document.querySelector('[data-testid="wms-stock-ledger-pivot"] [data-slot="pivot-canvas"]'); return !!(host && host.querySelector('canvas')); })()`,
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
  // Session-shape normalization: the batch filter persists across hash-route
  // remounts (交互① leaves B2026-015) — restore the unfiltered face so
  // per-case pivot/table expectations hold.
  const batchValue = String(
    await ft.evaluate(`document.querySelector('[data-testid="wms-stock-ledger-filter-batch"] input')?.value ?? ''`),
  );
  if (batchValue) {
    await ft.getByTestId('wms-stock-ledger-filter-batch').locator('input').fill('');
    // dependsOn ledgerFilter refetches on change — wait for the cascade.
    await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 });
  }
}

export default async function wmsStockLedger(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1440, 900);

  // ── Case 前置: pivot 四维透视渲染 + 行列维/聚合值抽验 + KPI 四 tile =
  // stockKpi 值 + 明细 30 行 ──
  await openW3(ft);

  {
    const probe = await probePivot(ft);
    // 4 row dimensions + 3 months × 3 indicators = 13 columns; 30 leaves +
    // 2 WH subtotals + 1 grand total = 33 body rows.
    if (probe.colCount !== 13) throw new Error(`pivot colCount should be 13, got ${probe.colCount}`);
    if (probe.layoutRows !== 33) throw new Error(`pivot layoutRows should be 33, got ${probe.layoutRows}`);

    // Aggregation spot-checks: first leaf = row 1 (B2026-001) with its own
    // qtyIn on the month×qtyIn column.
    const leaf = await probeFirstLeaf(ft);
    if (leaf.batch !== ROW1.batchNo) throw new Error(`first leaf batch should be ${ROW1.batchNo}, got ${JSON.stringify(leaf.batch)}`);
    if (leaf.month !== ROW1.month) throw new Error(`first leaf month should be ${ROW1.month}, got ${JSON.stringify(leaf.month)}`);
    if (leaf.indicator !== 'qtyIn') throw new Error(`first leaf indicator should be qtyIn, got ${JSON.stringify(leaf.indicator)}`);
    if (leaf.rowPathLen !== 4) throw new Error(`first leaf rowHeaderPaths length should be 4, got ${leaf.rowPathLen}`);
    if (leaf.value !== ROW1.qtyIn) throw new Error(`first leaf qtyIn should be ${ROW1.qtyIn}, got ${leaf.value}`);

    if (probe.firstLeafBatch !== ROW1.batchNo) throw new Error(`probe firstLeafBatch should be ${ROW1.batchNo}, got ${JSON.stringify(probe.firstLeafBatch)}`);
    if (probe.grandRow <= 0) throw new Error('pivot must render a grand-total row');
    if (JSON.stringify(probe.grandQtyIn) !== JSON.stringify(GRAND_QTY_IN_BY_MONTH)) {
      throw new Error(`grandQtyIn should be ${JSON.stringify(GRAND_QTY_IN_BY_MONTH)}, got ${JSON.stringify(probe.grandQtyIn)}`);
    }

    // KPI tiles read the stockKpi aggregate map (1,035 / 300 / 735 / 30).
    const kpiExpectations: Array<[string, string]> = [
      ['wms-stock-ledger-kpi-in', '1,035'],
      ['wms-stock-ledger-kpi-out', '300'],
      ['wms-stock-ledger-kpi-balance', '735'],
      ['wms-stock-ledger-kpi-batches', '30'],
    ];
    for (const [testid, text] of kpiExpectations) {
      await ft.expectWeb(ft.getByTestId(testid).locator('[data-slot="stat-tile-value"]')).toHaveText(text, { timeoutMs: 15_000 });
    }

    // Detail table mirrors the raw ledger rows; batchTrace is NOT fetched
    // before a cell click (initFetch: false — the drill fetch belongs to the
    // click chain only).
    await ft.expectWeb(ft.getByTestId('wms-stock-ledger-detail-table').locator('tbody tr')).toHaveCount(TOTAL_ROWS, { timeoutMs: 15_000 });
    await expectEndpointCall(ft, 'ReplWms__stockLedgerRows', 1);
    await expectEndpointCall(ft, 'ReplWms__stockKpi', 1);
    await expectEndpointCall(ft, 'ReplWms__reconCheck', 1);
    if ((await callCount(ft, 'ReplWms__batchTrace')) !== 0) {
      throw new Error('batchTrace must not be prefetched (initFetch: false)');
    }
    await expectNoPageErrors(ft, 'replication-wms-stock-ledger:preflight');
  }

  // ── Case 交互①: 批次过滤 → stockLedgerRows 重取 +1，透视首行值变化、明细表
  // 收缩、总计按过滤集重算 ──
  await openW3(ft);

  {
    const rowsBefore = await callCount(ft, 'ReplWms__stockLedgerRows');
    await ft.getByTestId('wms-stock-ledger-filter-batch').locator('input').fill(FILTER_ROW.batchNo);

    // dependsOn ledgerFilter → the source refetches with batchNo=B2026-015.
    await expectEndpointCall(ft, 'ReplWms__stockLedgerRows', rowsBefore + 1);

    // Detail table collapses to the single matching row.
    await ft.expectWeb(ft.getByTestId('wms-stock-ledger-detail-table').locator('tbody tr')).toHaveCount(1, { timeoutMs: 15_000 });

    // D2 §5 ①: the pivot FIRST leaf row changes (B2026-001 → B2026-015) and
    // the grand total recomputes over the filtered set (25).
    {
      const deadline = Date.now() + 15_000;
      for (;;) {
        const probe = await probePivot(ft);
        if (probe.firstLeafBatch === FILTER_ROW.batchNo && JSON.stringify(probe.grandQtyIn) === JSON.stringify([FILTER_ROW.qtyIn])) break;
        if (Date.now() > deadline) {
          throw new Error(`pivot should refilter to ${FILTER_ROW.batchNo}/[${FILTER_ROW.qtyIn}], got ${JSON.stringify(probe)}`);
        }
        await sleep(200);
      }
    }
    await expectNoPageErrors(ft, 'replication-wms-stock-ledger:interaction-1');
  }

  // ── Case 交互②: pivot:cell-click → 参数链 setValue→refreshSource→openDialog：
  // 请求参数、dialog 标题、追溯行全链命中 ──
  await openW3(ft);

  {
    await clickPivotBatchCell(ft, ROW1.batchNo);

    // Chain step 2 evidence: the batchTrace fetch carried the clicked batchNo.
    await expectEndpointCall(ft, 'ReplWms__batchTrace', 1);
    const hooks = await hooksData(ft);
    if (hooks.lastBatchTraceBatchNo !== ROW1.batchNo) {
      throw new Error(`batchTrace should carry ${ROW1.batchNo}, got ${JSON.stringify(hooks.lastBatchTraceBatchNo)}`);
    }

    // Chain step 3: the drill dialog title evaluated the page-scope variable.
    const dialog = ft.getByTestId('wms-stock-ledger-trace-dialog');
    await ft.expectWeb(dialog).toBeVisible({ timeoutMs: 10_000 });
    await ft.expectWeb(dialog).toContainText(`批次追溯 ${ROW1.batchNo}`);

    // Dialog table renders the batch-derived move records (IN + OUT).
    const traceTable = ft.getByTestId('wms-stock-ledger-trace-table');
    await ft.expectWeb(traceTable.locator('tbody tr')).toHaveCount(2, { timeoutMs: 10_000 });
    await ft.expectWeb(traceTable).toContainText(`MOV-${ROW1.batchNo}-IN`);
    await ft.expectWeb(traceTable).toContainText(String(ROW1.qtyIn));
    await ft.expectWeb(traceTable).toContainText(`MOV-${ROW1.batchNo}-OUT`);
    await ft.expectWeb(traceTable).toContainText(String(ROW1.qtyOut));

    await ft.keyboard.press('Escape');
    await ft.expectWeb(dialog).toHaveCount(0);
    await expectNoPageErrors(ft, 'replication-wms-stock-ledger:interaction-2');
  }

  // ── Case 交互③: 导出台账报表 → download 动作 + ledgerReport +1，
  // downloadUrl 形状命中（G6）+ 真实浏览器下载事件（升级点）──
  await openW3(ft);

  {
    const download = await ft.waitForDownload(async () => {
      await ft.getByTestId('wms-stock-ledger-export').click();
    });
    if (!download.suggestedFilename) throw new Error('browser download event must fire with a suggestedFilename');

    await waitForBodyText(ft, '台账报表已生成并开始下载');
    await expectEndpointCall(ft, 'ReplWms__ledgerReport', 1);

    // G6 shape: the server-built CSV arrives as a data: URL the download
    // action saves directly (built-in-actions download form-3 path).
    const report = (await hooksData(ft)).lastLedgerReportData as
      | { url?: unknown; filename?: unknown; rowCount?: unknown }
      | undefined;
    if (!/^data:text\/csv/.test(String(report?.url ?? ''))) {
      throw new Error(`report url should be a data:text/csv URL, got ${JSON.stringify(report?.url)}`);
    }
    if (report?.filename !== 'stock-ledger-xlsx.csv') {
      throw new Error(`report filename should be stock-ledger-xlsx.csv, got ${JSON.stringify(report?.filename)}`);
    }
    if (report?.rowCount !== TOTAL_ROWS) throw new Error(`report rowCount should be ${TOTAL_ROWS}, got ${JSON.stringify(report?.rowCount)}`);
    await expectNoPageErrors(ft, 'replication-wms-stock-ledger:interaction-3');
  }

  // ── Case 交互④（G7）: 对账提示渲染 + forceReconDrift 钩子切换不一致态 ──
  await openW3(ft);

  {
    // Initial face: reconCheck consistent → success badge + 一致 message.
    const badge = ft.getByTestId('wms-stock-ledger-recon-status').locator('[data-slot="status-badge"]');
    await ft.expectWeb(badge).toHaveAttribute('data-level', 'success', { timeoutMs: 15_000 });
    await ft.expectWeb(ft.getByTestId('wms-stock-ledger-recon-status')).toContainText('账实一致');
    await ft.expectWeb(ft.getByTestId('wms-stock-ledger-recon-message')).toContainText('完全一致');

    const before = await callCount(ft, 'ReplWms__reconCheck');

    // The hook is read at fetch time: flip it, then refresh the source.
    await ft.evaluate(
      `(window[${JSON.stringify(HOOKS_KEY)}] ?? {}).forceReconDrift = true; true`,
    );
    await ft.getByTestId('wms-stock-ledger-recon-refresh').click();

    await expectEndpointCall(ft, 'ReplWms__reconCheck', before + 1);
    await ft.expectWeb(badge).toHaveAttribute('data-level', 'error', { timeoutMs: 15_000 });
    await ft.expectWeb(ft.getByTestId('wms-stock-ledger-recon-status')).toContainText('账实不平');
    await ft.expectWeb(ft.getByTestId('wms-stock-ledger-recon-message')).toContainText('3 条批次差异');

    // The badge face flips success → destructive semantics. M2 style-system
    // refactor: ui Badge ships variant marker classes, so the assertion keys
    // on nop-ui-badge-variant-destructive instead of the raw utility class.
    await retryEvaluate<boolean>(
      ft,
      `(() => { const b = document.querySelector('[data-testid="wms-stock-ledger-recon-status"] [data-slot="status-badge"]'); return !!b && /nop-ui-badge-variant-destructive/.test(b.className); })()`,
      (v) => v === true,
      10_000,
      'badge carries nop-ui-badge-variant-destructive',
    );
    await expectNoPageErrors(ft, 'replication-wms-stock-ledger:interaction-4');
  }

  // ── Case focus ①: 过滤区首控件可达（Tab 首站落入仓库下拉）──
  await openW3(ft);

  {
    // Persistent-document focus hygiene: Tab walks start from wherever the
    // previous case left focus — reset to the document head first (old spec
    // had a fresh page per test).
    await ft.evaluate(
      `(() => { const anchor = document.querySelector('[data-testid="complex-pages-back"]') ?? document.querySelector('a[href], button'); if (anchor instanceof HTMLElement) anchor.focus(); else document.body.focus(); return true; })()`,
    );
    const activeInside = () =>
      ft.evaluate<string | null>(
        `(() => { const active = document.activeElement; const root = document.querySelector('[data-testid="wms-stock-ledger-root"]'); if (!active || !root || !root.contains(active)) return null; if (active.closest('[data-slot="combobox-trigger"]')) return 'warehouse-filter'; return active.getAttribute('data-testid') ?? active.tagName; })()`,
      );

    let landed: string | null = null;
    for (let i = 0; i < 120 && landed === null; i += 1) {
      await ft.keyboard.press('Tab');
      landed = await activeInside();
    }
    if (landed !== 'warehouse-filter') throw new Error(`tab walk should land in the warehouse filter, got ${JSON.stringify(landed)}`);
    await expectNoPageErrors(ft, 'replication-wms-stock-ledger:focus-1');
  }

  // ── Case focus ②: 追溯 dialog 焦点入面板、Esc 关闭 ──
  await openW3(ft);

  {
    await clickPivotBatchCell(ft, ROW1.batchNo);
    const dialog = ft.getByTestId('wms-stock-ledger-trace-dialog');
    await ft.expectWeb(dialog).toBeVisible({ timeoutMs: 10_000 });

    // Focus lands inside the opened dialog surface (Base UI focuses the popup
    // or its first focusable); the canvas cell click is not a focusable
    // trigger, so the return-leg asserts focus moved back into the document.
    await retryEvaluate<boolean>(
      ft,
      `(() => { const surfaces = document.querySelectorAll('[data-slot="dialog-surface"]'); const top = surfaces[surfaces.length - 1]; const active = document.activeElement; return !!top && !!active && (active === top || top.contains(active)); })()`,
      (v) => v === true,
      10_000,
      'focus lands inside the trace dialog surface',
    );

    await ft.keyboard.press('Escape');
    await ft.expectWeb(dialog).toHaveCount(0);
    const focusBackInDocument = await ft.evaluate<boolean>(
      `(() => !!document.activeElement && document.activeElement !== document.body)()`,
    );
    if (!focusBackInDocument) throw new Error('focus must move back into the document after Esc');
    await expectNoPageErrors(ft, 'replication-wms-stock-ledger:focus-2');
  }

  // ── Case focus ③: 导出按钮键盘可达，键盘激活触发导出 ──
  // TODO(migrate-debt): locator.focus() substitute — the driver exposes no
  // focus() on locators, so focus is set via evaluate + activeElement probe.
  // Driver gap (adjudicated substitution): real-CDP Enter does not fire the
  // native button activation click in this engine (probe: Space activates,
  // Enter does not, lastSynthetic=false) — Space is the equal WCAG
  // keyboard-activation path for a focused button.
  await openW3(ft);

  {
    let exported = false;
    for (let attempt = 0; attempt < 3 && !exported; attempt += 1) {
      await ft.evaluate(`(() => { const el = document.querySelector('[data-testid="wms-stock-ledger-export"]'); el?.scrollIntoView({ block: 'center' }); if (el instanceof HTMLElement) el.focus(); return true; })()`);
      await retryEvaluate<boolean>(
        ft,
        `(() => { const el = document.querySelector('[data-testid="wms-stock-ledger-export"]'); return !!el && document.activeElement === el; })()`,
        (v) => v === true,
        5_000,
        'export button focused',
      );
      await ft.keyboard.press(' ');
      try {
        await waitForBodyText(ft, '台账报表已生成并开始下载', 8_000);
        exported = true;
      } catch {
        // retry the focus + activation sequence
      }
    }
    if (!exported) throw new Error('keyboard activation of the focused export button must trigger the export');
    await expectEndpointCall(ft, 'ReplWms__ledgerReport', 1);
    await expectNoPageErrors(ft, 'replication-wms-stock-ledger:focus-3');
  }

  // ── Case 交互③b (runs LAST — expected rejection noise): 导出非法格式 →
  // mock unsupported format 分支 → 拒绝 toast ──
  await openW3(ft);

  {
    // Hooks accumulate across the document — clear 交互③'s successful report
    // mirror so "rejected format publishes nothing" scopes to THIS click
    // (fresh-page equivalent).
    await ft.evaluate(`delete (window[${JSON.stringify(HOOKS_KEY)}] ?? {}).lastLedgerReportData; true`);
    await ft.getByTestId('wms-stock-ledger-export-invalid').click();
    await waitForBodyText(ft, '台账报表导出失败（不支持的格式）');
    await expectEndpointCall(ft, 'ReplWms__ledgerReport', 1);
    const report = (await hooksData(ft)).lastLedgerReportData;
    if (report !== undefined) {
      throw new Error(`rejected format must not publish a download payload, got ${JSON.stringify(report).slice(0, 200)}`);
    }
    // No trailing expectNoPageErrors: the expected rejection's console entry
    // stays unaccounted (old allowConsoleErrors(1) precedent).
  }

  return { cases: 9 };
}
