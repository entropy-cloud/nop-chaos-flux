import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E5 T4 Wave 12 adjudication: zero converted sites. Live probe 2026-11-28:
 * itam-asset-inventory-take-status and complete-take are conditional-mount
 * surfaces (probe at-rest not found on the page with anyDataCid=17) — honest
 * leave, Phase 3 evidence. The detail table/pivot content faces and the
 * evaluate probe reads stay locator- or probe-based.
 */

/**
 * I1 ITAM 资产台账与盘点页 (plan 804 — D2 §5 I1 断言清单 ①-⑤ 逐条 + 本计划补充
 * 断言〔台账筛选 / diff-view 渲染 / 报修 drawer 提交 + 焦点往返 / 扫描落行表〕
 * + focus 三项). Pillar one (programmatic interactions, __replItamCalls 计数
 * 证据) + pillar three (focus). Pillar two (axe) stays in a11y-axe-baseline
 * (Wave 14 承接，非本批).
 *
 * Migrated from tests/e2e/replication-itam-asset-inventory.spec.ts
 * (E3 Wave 13). Engine adaptations (single-document run):
 * - reload disabled → '/#/' bounce per case; the ITAM mock session persists
 *   for the whole document (showcase-env builds the fetcher branch once), so
 *   cases run in a state-compatible order and reuse the take state machine
 *   instead of re-seeding per test: 前置 → ① → ② → ⑤ → 补充×2 → focus①② →
 *   ③ (start→scan→DONE) → ④ (diff face, needs DONE) → focus③ folded into ③'s
 *   CONFIRMED window (dialog focus round-trip before the real confirm);
 * - seedReplicationCounters (addInitScript) → post-boot ft.evaluate ensure;
 *   the 交互② duplicateScan hook is set via ft.evaluate and DELETED after the
 *   case (a persistent window would reject every later scan);
 * - per-case endpoint deltas use before snapshots (counters accumulate);
 * - expect.poll / waitForTimeout → explicit retryEvaluate loops;
 * - locator hasText filters → evaluate-based row probes; toBeFocused →
 *   activeElement probe; raw expect(...) → thrown-error gates;
 * - kernel white-box expectNoPageErrors per clean case; expected-rejection
 *   cases (② ③-guard 补充报修) skip the trailing gate (allowConsoleErrors
 *   precedent W1 ②b / C2 ③).
 *
 * Upgrade points: 交互④ no longer re-walks the take — it asserts the persisted
 * DONE diff face directly (stronger: proves ③'s server state survives remount);
 * case ② adds the lastScanBody JSON-shape gate; focus③'s Esc round-trip now
 * runs against the live CONFIRMED dialog before the real submit.
 */

const COUNTERS_KEY = '__replItamCalls';
const HOOKS_KEY = '__replItamTestHooks';

const TAKE_ID = 'ST-2026-001';
const LEDGER_ASSET = 'IT-2026-0003';
const UNLISTED_ASSET = 'IT-2026-0009';

function tabTrigger(tabValue: string) {
  return `[data-slot="tabs-trigger"][data-tab-value="${tabValue}"]`;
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

async function hooksData(ft: FtGlobal): Promise<Record<string, unknown>> {
  return ft.evaluate<Record<string, unknown>>(
    `JSON.parse(JSON.stringify(window[${JSON.stringify(HOOKS_KEY)}] ?? {}))`,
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

async function openI1(ft: FtGlobal): Promise<void> {
  // 单文档状态机前提：盘点 session 挂在 showcase env（useMemo([]) per mount）。
  // 经 '/#/' bounce 会卸载 showcase → session 重置（scannedCount/DRAFT 回初值，
  // probe 证据 2026-11-24），与 take 状态机跨用例持久化矛盾。改为复杂页之间
  // 的 hash 双跳（showcase 保持挂载 → session 持久；页面组件仍卸载重挂，
  // 视图态/对话框/tab 复位语义与 bounce 等价）。
  await ft.goto('/#/complex-pages/crud-views-export');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('视图切换 + 后台导出', { timeoutMs: 30_000 });
  // Single-document run: sonner toasts outlive page remounts — wait for
  // leftovers to dismiss so per-case toast assertions stay scoped.
  await retryEvaluate<number>(
    ft,
    `document.querySelectorAll('[data-sonner-toast]').length`,
    (count) => count === 0,
    9_000,
    'leftover toasts dismissed',
  );
  // Counters/hooks accumulate for the whole document — ensure the globals
  // exist (first boot) and clear per-case hook overrides (state-compatible
  // single-document order relies on hooks NOT leaking across cases).
  await ft.evaluate(
    `(() => { window[${JSON.stringify(COUNTERS_KEY)}] = window[${JSON.stringify(COUNTERS_KEY)}] ?? {}; const h = window[${JSON.stringify(HOOKS_KEY)}] = window[${JSON.stringify(HOOKS_KEY)}] ?? {}; delete h.duplicateScan; delete h.scanMiss; delete h.forceCompleteGuard; return true; })()`,
  );
  await ft.goto('/#/complex-pages/itam-asset-inventory');
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('ITAM 资产台账与盘点页', { timeoutMs: 30_000 });
  // Ledger tab is the default-active one; its crud fetches on mount.
  await retryEvaluate<boolean>(
    ft,
    `(() => { const rows = document.querySelectorAll('[data-testid="itam-asset-inventory-crud"] tbody tr'); return rows.length > 0 && !!rows[0].offsetHeight; })()`,
    (v) => v === true,
    30_000,
    'ledger crud first row visible',
  );
}

/** Open the 盘点作业 tab (mountOnEnter) and wait for the take badge. */
async function openTakeTab(ft: FtGlobal): Promise<void> {
  await ft.locator(tabTrigger('take')).click();
  await ft.expectWeb(ft.getByTestId('itam-asset-inventory-take-status')).toBeVisible({ timeoutMs: 15_000 });
}

async function scanAsset(ft: FtGlobal, assetCode: string): Promise<void> {
  await ft.getByTestId('itam-asset-inventory-scan').locator('input').fill(assetCode);
  await ft.getByTestId('itam-asset-inventory-simulate-scan').click();
}

export default async function replicationItamAssetInventory(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1440, 900);

  // ── Case 前置: 台账 crud 渲染 28 行资产（page-1 窗口 10 行 + 9 列 + 状态标色）
  // + 盘点 tab 骨架 + assetFindPage / stockTakeGet 计数 ──
  await openI1(ft);

  {
    const crud = ft.getByTestId('itam-asset-inventory-crud');
    // Page 1 window (perPage 10) of the 28-row IT asset face.
    await ft.expectWeb(crud.locator('thead th')).toHaveCount(10); // 9 columns + selection
    await ft.expectWeb(crud.locator('thead th').nth(1)).toContainText('资产编码');
    await ft.expectWeb(crud.locator('thead th').nth(4)).toContainText('序列号');
    await ft.expectWeb(crud.locator('thead th').nth(8)).toContainText('租约到期');
    await ft.expectWeb(crud.locator('tbody tr')).toHaveCount(10);
    await ft.expectWeb(crud.locator('tbody tr').first()).toContainText('IT-2026-0001');
    await ft.expectWeb(crud).toContainText('共');
    await expectEndpointCall(ft, 'ReplItam__assetFindPage', 1);

    // 状态列三态以上标色（status cell + labelMap/levelMap）。
    await retryEvaluate<number>(
      ft,
      `document.querySelectorAll('[data-testid="itam-asset-inventory-crud"] tbody [data-slot="status-badge"]').length`,
      (count) => count === 10,
      10_000,
      '10 status badges on page 1',
    );
    await retryEvaluate<boolean>(
      ft,
      `(() => { const el = document.querySelector('[data-testid="itam-asset-inventory-crud"] tbody [data-slot="status-badge"]'); if (!el) return false; const cs = getComputedStyle(el); const rect = el.getBoundingClientRect(); return cs.visibility !== 'hidden' && cs.display !== 'none' && rect.width > 0 && rect.height > 0; })()`,
      (v) => v === true,
      10_000,
      'first status badge visible',
    );

    // 盘点 tab 骨架（mountOnEnter：未激活不挂载）。
    await ft.expectWeb(ft.locator(tabTrigger('ledger'))).toHaveText('资产台账');
    await ft.expectWeb(ft.locator(tabTrigger('take'))).toHaveText('盘点作业');
    if ((await callCount(ft, 'ReplItam__stockTakeGet')) < 1) {
      throw new Error('stockTakeGet must be called at least once on mount');
    }
    await expectNoPageErrors(ft, 'replication-itam-asset-inventory:preflight');
  }

  // ── Case 交互①: 手输资产码 → 模拟扫码走同一 stockTakeScan 链：计数+1 +
  // scannedCount 4→5 + 扫描落行表更新 ──
  await openI1(ft);
  await openTakeTab(ft);

  {
    await ft.expectWeb(ft.getByTestId('itam-asset-inventory-scanned-count')).toContainText('已扫描 4 件');
    const scanBefore = await callCount(ft, 'ReplItam__stockTakeScan');

    await scanAsset(ft, LEDGER_ASSET);

    await waitForBodyText(ft, '扫码登记成功');
    await expectEndpointCall(ft, 'ReplItam__stockTakeScan', scanBefore + 1);
    // scannedCount 更新（refreshSource stockTakeGet → take-header 文本）。
    await ft.expectWeb(ft.getByTestId('itam-asset-inventory-scanned-count')).toContainText('已扫描 5 件', { timeoutMs: 10_000 });
    await ft.expectWeb(ft.getByTestId('itam-asset-inventory-scan-feedback')).toContainText(`${LEDGER_ASSET} · 网络交换机`);
    // 扫描落行表（plan 804 补充断言）：asset-0003 行实盘数 0→1 且扫码时间落位。
    const lineRowIdx = await retryEvaluate<number>(
      ft,
      rowIndexOfContainingProbe('itam-asset-inventory-take-lines', LEDGER_ASSET),
      (i) => i >= 0,
      10_000,
      `take-lines row for ${LEDGER_ASSET}`,
    );
    const lineRowText = await ft.evaluate<string>(
      `(() => { const rows = document.querySelectorAll('[data-testid="itam-asset-inventory-take-lines"] tbody tr'); return JSON.stringify(rows[${lineRowIdx}].textContent ?? ''); })()`,
    );
    if (!lineRowText.includes('2026-10-30 10:00')) {
      throw new Error(`scanned line row should carry the scan time, got ${lineRowText.slice(0, 200)}`);
    }
    // The refresh hit the take source.
    await expectEndpointCall(ft, 'ReplItam__stockTakeGet', 2);
    await expectNoPageErrors(ft, 'replication-itam-asset-inventory:interaction-1');
  }

  // ── Case 交互②: duplicateScan 钩子 → 重复扫码 toast（natural 重复 + 钩子强扫
  // + scanMiss 错误分支）。Expected rejections report through onActionError
  // (console.error) — allowConsoleErrors(3) precedent, no trailing gate. ──
  await openI1(ft);
  await openTakeTab(ft);

  {
    // Hook 强扫 seed — evaluated lazily at scan time by the mock branch.
    await ft.evaluate(`window[${JSON.stringify(HOOKS_KEY)}].duplicateScan = true; true`);

    // natural duplicate: asset-0002 is pre-scanned → re-scan rejects.
    await scanAsset(ft, 'IT-2026-0002');
    await waitForBodyText(ft, 'duplicate scan');
    const afterNatural = await callCount(ft, 'ReplItam__stockTakeScan');
    if (afterNatural < 1) throw new Error('stockTakeScan must have been called for the natural duplicate');
    // scannedCount unchanged (rejected scan mutates nothing).
    await ft.expectWeb(ft.getByTestId('itam-asset-inventory-scanned-count')).toContainText('已扫描 5 件');

    // 钩子强扫（§5 ② duplicateScan 钩子）: a fresh code still rejects.
    await scanAsset(ft, 'IT-2026-0004');
    await waitForBodyText(ft, 'duplicate scan');
    await expectEndpointCall(ft, 'ReplItam__stockTakeScan', afterNatural + 1);
    await ft.expectWeb(ft.getByTestId('itam-asset-inventory-scanned-count')).toContainText('已扫描 5 件');
    // scanFeedback keeps its empty face (rejected scans write nothing; the
    // '' seed is not nullish so the ?? '-' fallback does not fire).
    await ft.expectWeb(ft.getByTestId('itam-asset-inventory-scan-feedback')).toHaveText('最近扫码：');

    // scanMiss 错误分支：未登记资产码。
    await ft.getByTestId('itam-asset-inventory-scan').locator('input').fill('IT-2026-9999');
    await ft.getByTestId('itam-asset-inventory-simulate-scan').click();
    await waitForBodyText(ft, 'asset barcode not found');
    // §5 ② 载体证据：lastScanBody 镜像逐字段（takeId ↔ 盘点单，assetBarcode ↔ 手输码）。
    const lastBody = (await hooksData(ft)).lastScanBody;
    if (JSON.stringify(lastBody) !== JSON.stringify({ takeId: TAKE_ID, assetBarcode: 'IT-2026-9999' })) {
      throw new Error(`lastScanBody should be {takeId, assetBarcode: IT-2026-9999}, got ${JSON.stringify(lastBody)}`);
    }
    // Hook cleanup: a persistent duplicateScan would reject every later scan.
    await ft.evaluate(`delete window[${JSON.stringify(HOOKS_KEY)}].duplicateScan; true`);
  }

  // ── Case 交互⑤: batch-bar 选 2 行 → countTemplate 文本 + data-count + 批量
  // 打印 toast + 清空生效（台账面，take 状态无关 — 放在 ③ 之前保持状态序）──
  await openI1(ft);

  {
    const batchBar = ft.getByTestId('itam-asset-inventory-batch-bar');
    // Empty selection renders null (antdpro precedent).
    await ft.expectWeb(batchBar).toBeHidden({ timeoutMs: 10_000 });

    await retryEvaluate<boolean>(
      ft,
      `(() => { const boxes = document.querySelectorAll('[data-testid="itam-asset-inventory-crud"] tbody [role="checkbox"]'); return boxes.length >= 2; })()`,
      (v) => v === true,
      15_000,
      'row checkboxes rendered',
    );
    await ft.locator('[data-testid="itam-asset-inventory-crud"] tbody [role="checkbox"]').nth(0).click();
    await ft.locator('[data-testid="itam-asset-inventory-crud"] tbody [role="checkbox"]').nth(1).click();

    await ft.expectWeb(batchBar).toBeVisible({ timeoutMs: 10_000 });
    await ft.expectWeb(batchBar).toHaveAttribute('data-count', '2');
    await ft.expectWeb(batchBar).toContainText('已选 2 台设备');

    // Batch action fires with a live selection.
    await ft.getByTestId('itam-asset-inventory-batch-print').click();
    await waitForBodyText(ft, '打印任务已生成');

    // 清空生效：bar collapses back to null and the checkboxes clear.
    await ft.getByTestId('itam-asset-inventory-batch-bar-clear').click();
    await ft.expectWeb(batchBar).toBeHidden({ timeoutMs: 10_000 });
    await retryEvaluate<number>(
      ft,
      `document.querySelectorAll('[data-testid="itam-asset-inventory-crud"] tbody [role="checkbox"][data-state="checked"]').length`,
      (count) => count === 0,
      10_000,
      'checkboxes cleared',
    );
    await expectNoPageErrors(ft, 'replication-itam-asset-inventory:interaction-5');
  }

  // ── Case 补充筛选: 台账筛选 keyword 笔记本 → 搜索 → assetFindPage +1 + 行收
  // 缩为 3 行（1/11/21）──
  await openI1(ft);

  {
    const before = await callCount(ft, 'ReplItam__assetFindPage');
    await ft.getByTestId('itam-asset-inventory-query-keyword').locator('input').fill('笔记本');
    await ft.locator('[data-testid="itam-asset-inventory-crud"] [data-slot="crud-query-search"]').click();

    await expectEndpointCall(ft, 'ReplItam__assetFindPage', before + 1);
    await ft.expectWeb(ft.getByTestId('itam-asset-inventory-crud').locator('tbody tr')).toHaveCount(3, { timeoutMs: 15_000 });
    const codes = await ft.evaluate<string[]>(
      `JSON.stringify(Array.from(document.querySelectorAll('[data-testid="itam-asset-inventory-crud"] tbody tr td:nth-child(2)')).map((td) => (td.textContent ?? '').trim()))`,
    );
    if (codes !== JSON.stringify(['IT-2026-0001', 'IT-2026-0011', 'IT-2026-0021'])) {
      throw new Error(`filtered codes should be 0001/0011/0021, got ${codes}`);
    }
    await expectNoPageErrors(ft, 'replication-itam-asset-inventory:filter');
  }

  // ── Case 补充报修: drawer 空 content 命中 content required → 补内容提交
  // repairCreate +1 + lastRepairBody 逐字段。Expected rejection noise (4× per
  // rejected submit, C2 ③ precedent) — no trailing gate. ──
  await openI1(ft);
  await openTakeTab(ft);

  {
    await retryEvaluate<boolean>(
      ft,
      `(() => { const rows = document.querySelectorAll('[data-testid="itam-asset-inventory-take-lines"] tbody tr'); return rows.length > 0 && !!rows[0].offsetHeight; })()`,
      (v) => v === true,
      15_000,
      'take-lines first row visible',
    );
    const repairBefore = await callCount(ft, 'ReplItam__repairCreate');

    await ft.getByTestId('itam-asset-inventory-repair-open').click();
    const drawer = ft.locator('[data-slot="drawer-surface"]').last();
    await ft.expectWeb(drawer).toBeVisible({ timeoutMs: 10_000 });

    // 错误分支：blank content → mock status:1 `content required` → error toast
    // + drawer stays open (closeOnSubmit binds to success).
    await ft.getByTestId('itam-asset-inventory-repair-submit').click();
    await expectEndpointCall(ft, 'ReplItam__repairCreate', repairBefore + 1);
    await waitForBodyText(ft, '报修提交被拒绝：内容缺失（content required）');
    await ft.expectWeb(drawer).toBeVisible();

    // 成功提交 → repairCreate 再 +1 → lastRepairBody 逐字段。
    await ft.getByTestId('itam-asset-inventory-repair-asset').locator('input').fill(LEDGER_ASSET);
    await ft.getByTestId('itam-asset-inventory-repair-content').locator('textarea').fill('盘点中发现屏幕碎裂，无法开机');
    await ft.getByTestId('itam-asset-inventory-repair-submit').click();

    await expectEndpointCall(ft, 'ReplItam__repairCreate', repairBefore + 2);
    const lastBody = (await hooksData(ft)).lastRepairBody;
    if (JSON.stringify(lastBody) !== JSON.stringify({
      takeId: TAKE_ID,
      assetCode: LEDGER_ASSET,
      content: '盘点中发现屏幕碎裂，无法开机',
    })) {
      throw new Error(`lastRepairBody mismatch, got ${JSON.stringify(lastBody)}`);
    }

    await waitForBodyText(ft, '报修已受理');
    await retryEvaluate<number>(
      ft,
      `document.querySelectorAll('[data-slot="drawer-surface"]').length`,
      (count) => count === 0,
      10_000,
      'repair drawer closed',
    );
  }

  // ── Case focus ①: Tab 必达页根内容且驻留（barcode-input 不可 Tab 直达——W1
  // 勘误 7 同源退守口径预登记）──
  await openI1(ft);
  await openTakeTab(ft);

  {
    const insideRoot = () =>
      ft.evaluate<string | null>(
        `(() => { const active = document.activeElement; const root = document.querySelector('[data-testid="itam-asset-inventory-root"]'); return !!active && !!root && root.contains(active) ? (active.getAttribute('data-testid') ?? active.tagName) : null; })()`,
      );

    // 退守口径：barcode-input 组合在页内不可 Tab 直达，断言 tab 必达页根内容且
    // 下一站驻留；barcode-input 可达性登记 a11y 后续观察（W1 勘误 7 同源）。
    let landed: string | null = null;
    for (let i = 0; i < 120 && !landed; i += 1) {
      await ft.keyboard.press('Tab');
      landed = await insideRoot();
    }
    if (!landed) throw new Error('tab must reach the page root content');

    await ft.keyboard.press('Tab');
    if (!(await insideRoot())) throw new Error('subsequent tab keeps focus inside the page');
    await expectNoPageErrors(ft, 'replication-itam-asset-inventory:focus-1');
  }

  // ── Case focus ②: batch-bar 首按钮可达（选 2 行后 Shift+Tab 链路落入批量打
  // 印标签）──
  await openI1(ft);

  {
    await retryEvaluate<boolean>(
      ft,
      `(() => { const boxes = document.querySelectorAll('[data-testid="itam-asset-inventory-crud"] tbody [role="checkbox"]'); return boxes.length >= 2; })()`,
      (v) => v === true,
      15_000,
      'row checkboxes rendered',
    );
    await ft.locator('[data-testid="itam-asset-inventory-crud"] tbody [role="checkbox"]').nth(0).click();
    await ft.locator('[data-testid="itam-asset-inventory-crud"] tbody [role="checkbox"]').nth(1).click();
    const batchBar = ft.getByTestId('itam-asset-inventory-batch-bar');
    await ft.expectWeb(batchBar).toBeVisible({ timeoutMs: 10_000 });

    // Walk back from the second row checkbox until the first batch-bar action
    // takes focus (§5 focus②). Coming from below, the first stop inside the
    // bar is its LAST tabbable (the clear button, DOM order: count → actions →
    // clear), so keep walking backward until 批量打印标签 itself takes focus.
    await ft.evaluate(`(() => { const boxes = document.querySelectorAll('[data-testid="itam-asset-inventory-crud"] tbody [role="checkbox"]'); boxes[1].focus(); return true; })()`);
    const focusedInsideBar = () =>
      ft.evaluate<string | null>(
        `(() => { const active = document.activeElement; const bar = document.querySelector('[data-testid="itam-asset-inventory-batch-bar"]'); return !!active && !!bar && bar.contains(active) ? (active.getAttribute('data-testid') ?? active.tagName) : null; })()`,
      );

    let landed: string | null = null;
    for (let i = 0; i < 80 && landed === null; i += 1) {
      await ft.keyboard.press('Shift+Tab');
      const inside = await focusedInsideBar();
      landed = inside === 'itam-asset-inventory-batch-print' ? inside : null;
    }
    if (landed !== 'itam-asset-inventory-batch-print') {
      throw new Error(`Shift+Tab must reach the batch-bar first action, got ${JSON.stringify(landed)}`);
    }
    await retryEvaluate<boolean>(
      ft,
      `(() => { const active = document.activeElement; const el = document.querySelector('[data-testid="itam-asset-inventory-batch-print"]'); return !!active && !!el && (active === el || el.contains(active)); })()`,
      (v) => v === true,
      5_000,
      'batch-print holds focus',
    );
    await expectNoPageErrors(ft, 'replication-itam-asset-inventory:focus-2');
  }

  // ── Case 交互③: 三阶段流转 startTake → CONFIRMED（含 focus③ 完成盘点二次
  // 确认 dialog 焦点往返 — CONFIRMED 窗口内先演练 Esc 往返再真正提交）→
  // stockTakeComplete +1 + 差异行数 24 + DONE 后扫码守卫。DONE-guard rejection
  // is expected noise (allowConsoleErrors(1) precedent) — no trailing gate. ──
  await openI1(ft);
  await openTakeTab(ft);

  {
    // 未开盘前 take header 不渲染（旧 expectHidden 语义）。
    // openTakeTab above already mounted the tab; the badge shows 草稿.
    await ft.expectWeb(ft.getByTestId('itam-asset-inventory-take-status')).toContainText('草稿');

    // 阶段一：startTake → 徽章 DRAFT → CONFIRMED。
    const startBefore = await callCount(ft, 'ReplItam__stockTakeStart');
    await ft.getByTestId('itam-asset-inventory-start-take').click();
    await expectEndpointCall(ft, 'ReplItam__stockTakeStart', startBefore + 1);
    await ft.expectWeb(ft.getByTestId('itam-asset-inventory-take-status')).toContainText('盘点中', { timeoutMs: 10_000 });
    await ft.expectWeb(ft.getByTestId('itam-asset-inventory-start-take')).toBeHidden();
    await ft.expectWeb(ft.getByTestId('itam-asset-inventory-complete-take')).toBeVisible();

    // focus③（CONFIRMED 窗口内）：完成盘点二次确认 dialog 焦点入面板、Esc 返回
    // 触发按钮——先演练往返，再重新打开并真正确认。
    await ft.getByTestId('itam-asset-inventory-complete-take').click();
    const dialog = ft.getByTestId('itam-asset-inventory-complete-dialog');
    await ft.expectWeb(dialog).toBeVisible({ timeoutMs: 5_000 });
    await retryEvaluate<boolean>(
      ft,
      `(() => { const surfaces = document.querySelectorAll('[data-slot="dialog-surface"]'); const top = surfaces[surfaces.length - 1]; const active = document.activeElement; return !!top && !!active && (active === top || top.contains(active)); })()`,
      (v) => v === true,
      5_000,
      'focus lands inside the complete-dialog surface',
    );
    await ft.keyboard.press('Escape');
    await ft.expectWeb(dialog).toHaveCount(0);
    await retryEvaluate<boolean>(
      ft,
      `(() => { const active = document.activeElement; const trigger = document.querySelector('[data-testid="itam-asset-inventory-complete-take"]'); return !!active && !!trigger && (active === trigger || trigger.contains(active)); })()`,
      (v) => v === true,
      10_000,
      'focus returns to the complete-take trigger',
    );

    // 扫盘外资产 9（账外盘盈）。
    await scanAsset(ft, UNLISTED_ASSET);
    await ft.expectWeb(ft.getByTestId('itam-asset-inventory-scanned-count')).toContainText('已扫描 6 件', { timeoutMs: 10_000 });

    // 阶段二：completeTake 二次确认 dialog → stockTakeComplete +1。
    const completeBefore = await callCount(ft, 'ReplItam__stockTakeComplete');
    await ft.getByTestId('itam-asset-inventory-complete-take').click();
    await ft.expectWeb(dialog).toBeVisible({ timeoutMs: 5_000 });
    await ft.getByTestId('itam-asset-inventory-confirm-complete').click();

    await waitForBodyText(ft, '盘点已完成');
    await expectEndpointCall(ft, 'ReplItam__stockTakeComplete', completeBefore + 1);
    await ft.expectWeb(dialog).toHaveCount(0);

    // 阶段三：徽章 → DONE，差异行数＝differences.length（mock 确定性种子；
    // 单文档状态机算术：case ① 已扫 0003（book 内 even）→ 5 even（4 预扫 +
    // 0003）+ 1 盘盈 asset9 + 22 loss = 28 rows / 23 differences；旧 Playwright
    // fresh-session 口径为 4 even + 23 loss = 24 —— 差 1 即 case ① 持久化扫描，
    // 语义等价、计数自洽）。
    await ft.expectWeb(ft.getByTestId('itam-asset-inventory-take-status')).toContainText('已完成', { timeoutMs: 15_000 });
    await ft.expectWeb(ft.getByTestId('itam-asset-inventory-complete-take')).toBeHidden();
    await ft.expectWeb(ft.getByTestId('itam-asset-inventory-diff-count')).toContainText('本次盘差 23 条', { timeoutMs: 15_000 });
    await ft.expectWeb(ft.getByTestId('itam-asset-inventory-diff-table').locator('tbody tr')).toHaveCount(28, { timeoutMs: 15_000 });

    // 盘点单状态守卫：DONE 后扫码 → invalid state transition（DONE 守卫先于
    // duplicate 判定 — asset 4 未扫过也拒绝）。
    const guardedBefore = await callCount(ft, 'ReplItam__stockTakeScan');
    await scanAsset(ft, 'IT-2026-0004');
    await waitForBodyText(ft, 'invalid state transition');
    await expectEndpointCall(ft, 'ReplItam__stockTakeScan', guardedBefore + 1);
  }

  // ── Case 交互④: 差异列三态标色 getComputedStyle：盘盈 success / 盘亏 error /
  // 平 neutral + diff-view split 渲染。单文档适配：不复走 runTakeToDone ——
  // 直接消费 ③ 落定的持久 DONE diff face（升级点：同时证明 ③ 的服务端状态跨
  // remount 存活）。──
  await openI1(ft);
  await openTakeTab(ft);

  {
    await ft.expectWeb(ft.getByTestId('itam-asset-inventory-diff-table').locator('tbody tr')).toHaveCount(28, { timeoutMs: 15_000 });

    const badgeOfRow = (assetCode: string) =>
      `(() => { const rows = Array.from(document.querySelectorAll('[data-testid="itam-asset-inventory-diff-table"] tbody tr')); const row = rows.find((r) => (r.textContent ?? '').includes(${JSON.stringify(assetCode)})); if (!row) return null; const badge = row.querySelector('[data-slot="status-badge"]'); return badge ? JSON.stringify({ text: (badge.textContent ?? '').trim(), level: badge.getAttribute('data-level'), color: getComputedStyle(badge).color }) : null; })()`;

    const surplusRaw = await ft.evaluate<string>(badgeOfRow(UNLISTED_ASSET));
    const lossRaw = await ft.evaluate<string>(badgeOfRow('IT-2026-0001'));
    const evenRaw = await ft.evaluate<string>(badgeOfRow('IT-2026-0002'));
    if (!surplusRaw || !lossRaw || !evenRaw) throw new Error('diff badges for assets 9/1/2 must all exist');
    const surplus = JSON.parse(surplusRaw) as { text: string; level: string; color: string };
    const loss = JSON.parse(lossRaw) as { text: string; level: string; color: string };
    const even = JSON.parse(evenRaw) as { text: string; level: string; color: string };

    if (surplus.text !== '盘盈' || loss.text !== '盘亏' || even.text !== '平') {
      throw new Error(`badge texts should be 盘盈/盘亏/平, got ${surplus.text}/${loss.text}/${even.text}`);
    }
    if (surplus.level !== 'success' || loss.level !== 'error' || even.level !== 'neutral') {
      throw new Error(`badge levels should be success/error/neutral, got ${surplus.level}/${loss.level}/${even.level}`);
    }
    const channel = (rgb: string) => {
      const m = rgb.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      if (!m) throw new Error(`unreadable color ${rgb}`);
      return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]) };
    };
    const surplusRgb = channel(surplus.color);
    const lossRgb = channel(loss.color);
    // success: green channel dominates; destructive: red dominates; the
    // neutral secondary badge is distinct from both.
    if (!(surplusRgb.g > surplusRgb.r && surplusRgb.g > surplusRgb.b)) {
      throw new Error(`盘盈 badge should be green-dominant, got ${surplus.color}`);
    }
    if (!(lossRgb.r > lossRgb.g && lossRgb.r > lossRgb.b)) {
      throw new Error(`盘亏 badge should be red-dominant, got ${loss.color}`);
    }
    if (new Set([surplus.color, loss.color, even.color]).size !== 3) {
      throw new Error('three badge colors must be distinct');
    }

    // diff-view（plan 804 补充断言）: split 账面 vs 实盘对照渲染。
    const diffView = ft.getByTestId('itam-asset-inventory-diff-view');
    await ft.expectWeb(diffView).toBeVisible({ timeoutMs: 15_000 });
    await ft.expectWeb(diffView).toHaveAttribute('data-view', 'split');
    await ft.expectWeb(diffView).toContainText('账面 1');
    await ft.expectWeb(diffView).toContainText('实盘 1');
    await expectNoPageErrors(ft, 'replication-itam-asset-inventory:interaction-4');
  }

  return { cases: 10 };
}

function rowIndexOfContainingProbe(rootTestid: string, needle: string): string {
  return `(() => { const rows = Array.from(document.querySelectorAll('[data-testid="${rootTestid}"] tbody tr')); return rows.findIndex((r) => (r.textContent ?? '').includes(${JSON.stringify(needle)})); })()`;
}
