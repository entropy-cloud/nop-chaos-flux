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
 * M2 MES 工序报工页 (plan 810 — D3 §5.5 M2 断言清单 + focus ①-③).
 *
 * Migrated from tests/e2e/replication-mes-work-reporting.spec.ts (E3 Wave 6
 * batch 6 group C, engine swap; assertTrackedPageErrors → kernel white-box
 * expectNoPageErrors).
 *
 * Session-shape adaptation (single-document run): the mock reporting session
 * (26 job cards) is MUTABLE and lives for the whole document, and the
 * fetcher-branch error cases surface console/kernel error noise — so case
 * order is: pristine-state assertions first, one mutation per DISTINCT card
 * (each case asserts only its own card), clean cases before error cases.
 * 交互③ must precede 交互④ (card 0004 dialog initial values); the three
 * rejected/failed cases (交互② ⑤ ⑥, old allowConsoleErrors(1) precedent) run
 * LAST with their trailing page-error check intentionally omitted.
 * TODO(migrate-debt): hasText row filters → ft.evaluate index probes +
 * nth-child row selectors; locator.evaluate → whole-page ft.evaluate;
 * expect.poll/waitForTimeout → explicit retry loops / fixed settle sleeps.
  *
 * E5 T4 Wave 12 semantic rewrite: the mes-work-reporting-root arrival gate(s) travel the
 * kernel semantic face (`ft.expect.cid('<testid>').visible()` retry — live probe 2026-11-28,
 * selfCid=1). Adjudicated residuals with no kernel semantic equivalent (Phase 3 terminal
 * adjudication): the kpi/table content faces, the reporting form real input, and the evaluate probe reads stay locator- or probe-based.
*/

const COUNTERS_KEY = '__replMesCalls';
const HOOKS_KEY = '__replMesTestHooks';
const CARDS = '[data-testid="mes-work-reporting-cards"]';
/** Total job-card fixtures (mock-backend-repl-mes-reporting.ts ladder). */
const TOTAL_CARDS = 26;
const DIALOG_SEL = '[data-testid="mes-work-reporting-report-dialog"]';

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

async function readHook(ft: FtGlobal, key: string): Promise<Record<string, unknown>> {
  return ft.evaluate<Record<string, unknown>>(
    `((window[${JSON.stringify(HOOKS_KEY)}] ?? {})[${JSON.stringify(key)}] ?? {})`,
  );
}

/** Row index probe (hasText filter replacement): index of the first row whose
 * textContent contains `text`, polled until present. */
async function rowIndexWithText(ft: FtGlobal, rowSelector: string, text: string, timeoutMs = 15_000): Promise<number> {
  return retryEvaluate<number>(
    ft,
    `(() => { const rows = Array.from(document.querySelectorAll(${JSON.stringify(rowSelector)})); return rows.findIndex((row) => (row.textContent ?? '').includes(${JSON.stringify(text)})); })()`,
    (index) => index >= 0,
    timeoutMs,
    `row containing ${text}`,
  );
}

/** Row addressed by nth-child (child locators composed off an nth() row lose
 * the row scope — composition restarts the element set). */
async function rowSelector(ft: FtGlobal, cardNo: string, timeoutMs = 20_000): Promise<string> {
  const index = await rowIndexWithText(ft, `${CARDS} tbody tr`, cardNo, timeoutMs);
  return `${CARDS} tbody tr:nth-child(${index + 1})`;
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

async function assertBodyTextAbsent(ft: FtGlobal, needle: string): Promise<void> {
  const text = await ft.evaluate<string>('document.body.innerText');
  if (text.includes(needle)) throw new Error(`body text "${needle}" should be absent`);
}

async function openM2(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  // Single-document run: sonner toasts live in a module-level store that
  // outlives page remounts (fresh Playwright pages never saw prior-case
  // toasts). Wait for leftovers to auto-dismiss so per-case toast assertions
  // stay scoped to this case.
  await retryEvaluate<number>(
    ft,
    `document.querySelectorAll('[data-sonner-toast]').length`,
    (count) => count === 0,
    9_000,
    'leftover toasts from the previous case dismissed',
  );
  await ft.evaluate(
    `window[${JSON.stringify(COUNTERS_KEY)}] = {}; window[${JSON.stringify(HOOKS_KEY)}] = {}; true`,
  );
  await ft.goto('/#/complex-pages/mes-work-reporting');
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('MES 工序报工页', { timeoutMs: 30_000 });
  await waitSemanticallyVisible(ft, 'mes-work-reporting-root', 30_000);
  await ft.expectWeb(ft.locator(`${CARDS} tbody tr`).first()).toBeVisible({ timeoutMs: 30_000 });
  // 26 张作业卡跨 8 态；crud 每页条数走 scope 态（默认 10）——经真实工具栏
  // rows-per-page 控件切到 50 一页放下全部行。
  await ft.locator(`${CARDS} select`).first().selectOption('50');
  await retryEvaluate<number>(
    ft,
    `document.querySelectorAll(${JSON.stringify(`${CARDS} tbody tr`)}).length`,
    (count) => count === TOTAL_CARDS,
    15_000,
    `cards table shows ${TOTAL_CARDS} rows`,
  );
}

const LINE_FIELD_TESTIDS = {
  completed: 'mes-work-reporting-completed-qty',
  scrapped: 'mes-work-reporting-scrapped-qty',
  rework: 'mes-work-reporting-rework-qty',
  setup: 'mes-work-reporting-setup-mins',
  run: 'mes-work-reporting-run-mins',
} as const;

type LineField = keyof typeof LINE_FIELD_TESTIDS;

/** Row-scoped editor fill: nth().locator() composition loses the row index
 * (composition restarts the element set), so the indexed input is driven via
 * whole-page ft.evaluate with the same native-setter + input/change event
 * semantics as locator.fill. */
async function fillLine(ft: FtGlobal, rowIndex: number, field: LineField, value: string): Promise<void> {
  const testid = LINE_FIELD_TESTIDS[field];
  const ok = await ft.evaluate<boolean>(
    `(() => { const inputs = document.querySelectorAll(${JSON.stringify(`${DIALOG_SEL} [data-testid="${testid}"] input`)}); const el = inputs[${rowIndex}]; if (!(el instanceof HTMLInputElement)) return false; const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set; setter?.call(el, ${JSON.stringify(value)}); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`,
  );
  if (!ok) throw new Error(`line editor ${testid}[${rowIndex}] not found/fillable`);
  await sleep(120);
}

function lineRatio(ft: FtGlobal, rowIndex: number) {
  return ft.locator(`${DIALOG_SEL} [data-testid="mes-work-reporting-lines"] [data-testid="mes-work-reporting-hour-ratio"]`).nth(rowIndex);
}

function computedCell(ft: FtGlobal, index: number) {
  return ft.locator(`${DIALOG_SEL} [data-testid="mes-work-reporting-lines"] [data-slot="input-table-computed-cell"]`).nth(index);
}

function summaryCell(ft: FtGlobal, index: number) {
  return ft.locator(`${DIALOG_SEL} [data-slot="input-table-summary-cell"]`).nth(index);
}

/** Open the report dialog for a card and wait for the loadAction-filled form. */
async function openReportDialog(ft: FtGlobal, cardNo: string): Promise<void> {
  const sel = await rowSelector(ft, cardNo);
  const trigger = ft.locator(`${sel} [data-testid="mes-work-reporting-report"]`);
  await trigger.click();
  const dialog = ft.locator(DIALOG_SEL);
  try {
    await ft.expectWeb(dialog).toBeVisible({ timeoutMs: 10_000 });
  } catch {
    // Single-document run: a dialog toggle can be swallowed right after a
    // remount cycle — one explicit retry keeps the per-case isolation intact.
    const dialogCount = await dialog.count();
    if (dialogCount === 0) {
      await trigger.click();
    }
    await ft.expectWeb(dialog).toBeVisible({ timeoutMs: 10_000 });
  }
  const probe = await ft.evaluate<string>(
    `(() => ({ dialogCount: document.querySelectorAll(${JSON.stringify(DIALOG_SEL)}).length, triggerCount: document.querySelectorAll(${JSON.stringify(`${sel} [data-testid="mes-work-reporting-report"]`)}).length, triggerText: document.querySelector(${JSON.stringify(`${sel} [data-testid="mes-work-reporting-report"]`)})?.textContent ?? null, rowText: document.querySelector(${JSON.stringify(sel)})?.textContent?.slice(0, 120) ?? null, body: document.body.innerText.slice(0, 200) }))()`,
  );
  if (!(await dialog.isVisible({ timeoutMs: 1_000 }))) {
    throw new Error(`openReportDialog(${cardNo}) failed after retry: ${JSON.stringify(probe)}`);
  }
  await ft.expectWeb(ft.locator(`${DIALOG_SEL} [data-testid="mes-work-reporting-lines"]`)).toBeVisible({ timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(`${DIALOG_SEL} [data-testid="mes-work-reporting-report-caption"]`)).toContainText(cardNo, { timeoutMs: 15_000 });
}

export default async function mesWorkReporting(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1440, 900);

  // ── Case 前置 (pristine session): 26 行 / 8 态分布 / 状态映射配色 / 工时比>1
  // 标红 / jobCardFindPage ≥1 ──
  await openM2(ft);

  await ft.expectWeb(ft.locator(`${CARDS} tbody tr`)).toHaveCount(TOTAL_CARDS);
  const row0001 = await rowSelector(ft, 'JC-2026-0001');
  const row0002 = await rowSelector(ft, 'JC-2026-0002');
  const row0013 = await rowSelector(ft, 'JC-2026-0013');
  const row0014 = await rowSelector(ft, 'JC-2026-0014');
  const row0019 = await rowSelector(ft, 'JC-2026-0019');
  const row0023 = await rowSelector(ft, 'JC-2026-0023');
  await ft.expectWeb(ft.locator(row0001)).toContainText('已下发');
  await ft.expectWeb(ft.locator(row0002)).toContainText('加工中');
  await ft.expectWeb(ft.locator(row0013)).toContainText('已报工待完');
  await ft.expectWeb(ft.locator(row0014)).toContainText('已暂停');
  await ft.expectWeb(ft.locator(row0019)).toContainText('已完工');
  await ft.expectWeb(ft.locator(row0023)).toContainText('已关闭');

  // 状态映射配色（R2 ①): the RUNNING badge carries its mapping face.
  const runningStatusClass = await ft.locator(`${row0002} [data-testid="mes-work-reporting-card-status"]`).attr('class');
  if (!runningStatusClass?.includes('text-emerald-700')) {
    throw new Error(`running status badge should carry text-emerald-700, got "${runningStatusClass}"`);
  }

  // 工时比>1 标红（列表面样本: card 3 → 40/30 ≈ 1.33）。
  const hotRatio = ft.locator(`${(await rowSelector(ft, 'JC-2026-0003'))} [data-testid="mes-work-reporting-card-hour-ratio"]`);
  await ft.expectWeb(hotRatio).toHaveText('1.33');
  const hotClass = await hotRatio.attr('class');
  if (!hotClass?.includes('text-rose-600')) throw new Error(`hot ratio should carry text-rose-600, got "${hotClass}"`);
  const hotColor = await ft.evaluate<string>(
    `(() => { const el = document.querySelectorAll(${JSON.stringify(`${CARDS} [data-testid="mes-work-reporting-card-hour-ratio"]`)}); for (const el2 of Array.from(el)) { if ((el2.textContent ?? '').trim() === '1.33') return getComputedStyle(el2).color; } return null; })()`,
  );
  if (!hotColor || hotColor === 'rgb(0, 0, 0)') throw new Error(`hot ratio computed color should not be black, got ${hotColor}`);

  // 冷样本（card 1 无工时 → 0 不标红）。
  const coldRatio = ft.locator(`${row0001} [data-testid="mes-work-reporting-card-hour-ratio"]`);
  await ft.expectWeb(coldRatio).toHaveText('0');
  const coldClass = (await coldRatio.attr('class')) ?? '';
  if (coldClass.includes('text-rose-600')) throw new Error('cold ratio must NOT carry text-rose-600');

  await expectEndpointCall(ft, 'ReplMes__jobCardFindPage', 1);
  await expectNoPageErrors(ft, 'replication-mes-work-reporting:preflight');

  // ── Case 显隐 (pristine): RELEASED 只见开工 / RUNNING 见暂停+报工提交 /
  // SUBMITTED 只见完成 / ON_HOLD 只见恢复 ──
  await openM2(ft);

  const releasedSel = await rowSelector(ft, 'JC-2026-0001');
  const runningSel = await rowSelector(ft, 'JC-2026-0002');
  const submittedSel = await rowSelector(ft, 'JC-2026-0013');
  const onHoldSel = await rowSelector(ft, 'JC-2026-0014');
  const rowBtn = (sel: string, btn: string) => ft.locator(`${sel} [data-testid="${btn}"]`);
  await ft.expectWeb(rowBtn(releasedSel, 'mes-work-reporting-start')).toBeVisible();
  await ft.expectWeb(rowBtn(releasedSel, 'mes-work-reporting-hold')).toHaveCount(0);
  await ft.expectWeb(rowBtn(releasedSel, 'mes-work-reporting-resume')).toHaveCount(0);
  await ft.expectWeb(rowBtn(releasedSel, 'mes-work-reporting-submit')).toHaveCount(0);
  await ft.expectWeb(rowBtn(releasedSel, 'mes-work-reporting-complete')).toHaveCount(0);

  await ft.expectWeb(rowBtn(runningSel, 'mes-work-reporting-hold')).toBeVisible();
  await ft.expectWeb(rowBtn(runningSel, 'mes-work-reporting-submit')).toBeVisible();
  await ft.expectWeb(rowBtn(runningSel, 'mes-work-reporting-start')).toHaveCount(0);
  await ft.expectWeb(rowBtn(runningSel, 'mes-work-reporting-resume')).toHaveCount(0);
  await ft.expectWeb(rowBtn(runningSel, 'mes-work-reporting-complete')).toHaveCount(0);

  await ft.expectWeb(rowBtn(submittedSel, 'mes-work-reporting-complete')).toBeVisible();
  await ft.expectWeb(rowBtn(submittedSel, 'mes-work-reporting-start')).toHaveCount(0);
  await ft.expectWeb(rowBtn(submittedSel, 'mes-work-reporting-hold')).toHaveCount(0);
  await ft.expectWeb(rowBtn(submittedSel, 'mes-work-reporting-submit')).toHaveCount(0);

  await ft.expectWeb(rowBtn(onHoldSel, 'mes-work-reporting-resume')).toBeVisible();
  await ft.expectWeb(rowBtn(onHoldSel, 'mes-work-reporting-start')).toHaveCount(0);
  await ft.expectWeb(rowBtn(onHoldSel, 'mes-work-reporting-hold')).toHaveCount(0);

  // 报工入口各态常驻（行操作）。
  await ft.expectWeb(rowBtn(releasedSel, 'mes-work-reporting-report')).toBeVisible();
  await ft.expectWeb(rowBtn(onHoldSel, 'mes-work-reporting-report')).toBeVisible();
  await expectNoPageErrors(ft, 'replication-mes-work-reporting:button-visibility');

  // ── Case 交互③ (needs pristine card 0004): 报工 dialog 行内编辑 → computed
  // 即时派生 + hourRatio>1 标红 + 合计行 aggregate + summaryBinding 回写 ──
  await openM2(ft);
  await openReportDialog(ft, 'JC-2026-0004');

  // 卡片 fixture: card 4 planned 100 → lines 50/50, std 15/15；初始行值为 0。
  await ft.expectWeb(ft.locator(`${DIALOG_SEL} [data-testid="mes-work-reporting-total-completed"]`)).toContainText('合计回写（totalCompletedQty）：0');

  // 行内编辑 → computed 派生即时更新：line1 setup8+run8 → 工时 16、工时比
  // 16/15 ≈ 1.07（>1 标红）；line2 setup5+run5 → 工时 10、比 0.67。
  await fillLine(ft, 0, 'setup', '8');
  await fillLine(ft, 0, 'run', '8');
  await ft.expectWeb(computedCell(ft, 0)).toHaveText('16', { timeoutMs: 10_000 });
  await ft.expectWeb(lineRatio(ft, 0)).toHaveText('1.07');

  // hourRatio>1 标红 class + computed style 断言。
  const hotRatioClass = await lineRatio(ft, 0).attr('class');
  if (!hotRatioClass?.includes('text-rose-600')) throw new Error(`line 1 ratio should carry text-rose-600, got "${hotRatioClass}"`);
  const hotRatioColor = await ft.evaluate<string>(
    `(() => { const el = document.querySelectorAll(${JSON.stringify(`${DIALOG_SEL} [data-testid="mes-work-reporting-hour-ratio"]`)})[0]; return el ? getComputedStyle(el).color : null; })()`,
  );
  if (!hotRatioColor || hotRatioColor === 'rgb(0, 0, 0)') throw new Error(`line 1 ratio computed color should not be black, got ${hotRatioColor}`);

  await fillLine(ft, 1, 'setup', '5');
  await fillLine(ft, 1, 'run', '5');
  await ft.expectWeb(lineRatio(ft, 1)).toHaveText('0.67');
  const coolRatioClass = (await lineRatio(ft, 1).attr('class')) ?? '';
  if (coolRatioClass.includes('text-rose-600')) throw new Error('line 2 ratio must NOT carry text-rose-600');

  // 数量编辑 → 合格率 computed 派生（30/(30+5) ≈ 0.86）。
  await fillLine(ft, 0, 'completed', '30');
  await fillLine(ft, 0, 'scrapped', '5');
  await ft.expectWeb(computedCell(ft, 1)).toHaveText('0.86', { timeoutMs: 10_000 });

  await fillLine(ft, 1, 'completed', '20');

  // 合计行 aggregate 三列 = sum（合格数/报废数/工时）：50 / 5 / 26。
  await ft.expectWeb(summaryCell(ft, 0)).toHaveText('50', { timeoutMs: 10_000 });
  await ft.expectWeb(summaryCell(ft, 1)).toHaveText('5');
  // Column 2 is reworkQty (plan 819 P1 F2-1); totalMins sits at index 5.
  await ft.expectWeb(summaryCell(ft, 2)).toHaveText('0');
  await ft.expectWeb(summaryCell(ft, 5)).toHaveText('26');

  // summaryBinding 单对象回写主单 totalCompletedQty（plan-785 验收核心）。
  await ft.expectWeb(ft.locator(`${DIALOG_SEL} [data-testid="mes-work-reporting-total-completed"]`)).toContainText('合计回写（totalCompletedQty）：50', { timeoutMs: 10_000 });

  // onRowChange → 编辑联动提示记录最后编辑字段名。
  await ft.expectWeb(ft.locator(`${DIALOG_SEL} [data-testid="mes-work-reporting-row-change-hint"]`)).toContainText('completedQty', { timeoutMs: 10_000 });

  await ft.keyboard.press('Escape');
  await ft.expectWeb(ft.locator(DIALOG_SEL)).toHaveCount(0);
  await expectNoPageErrors(ft, 'replication-mes-work-reporting:dialog-computed-aggregate');

  // ── Case 交互④ (card 0004, before any persisted mutation): 报工提交成功 →
  // reportWork +1 + lastReportWorkBody 命中 + 成功回写 + refreshNearest 联动 ──
  await openM2(ft);
  await openReportDialog(ft, 'JC-2026-0004');

  await fillLine(ft, 0, 'completed', '30');
  await fillLine(ft, 0, 'scrapped', '5');
  await fillLine(ft, 0, 'rework', '2');
  await fillLine(ft, 0, 'setup', '8');
  await fillLine(ft, 0, 'run', '8');
  await fillLine(ft, 1, 'completed', '20');
  await fillLine(ft, 1, 'setup', '5');
  await fillLine(ft, 1, 'run', '5');
  await ft.expectWeb(summaryCell(ft, 0)).toHaveText('50', { timeoutMs: 10_000 });

  await ft.locator(`${DIALOG_SEL} [data-testid="mes-work-reporting-report-submit"]`).click();

  await waitForBodyText(ft, '报工提交成功', 10_000);
  await expectEndpointCall(ft, 'ReplMes__reportWork', 1);

  // 请求体逐字段命中：cardId + 两行明细 + 主单回写合计。
  const body = await readHook(ft, 'lastReportWorkBody');
  if (body.cardId !== 'job-card-0004') throw new Error(`reportWork body.cardId should be job-card-0004, got ${JSON.stringify(body.cardId)}`);
  if (body.totalCompletedQty !== 50) throw new Error(`reportWork body.totalCompletedQty should be 50, got ${JSON.stringify(body.totalCompletedQty)}`);
  const lines = body.lines as Array<Record<string, unknown>> | undefined;
  if (!Array.isArray(lines) || lines.length !== 2) throw new Error(`reportWork body.lines should have 2 entries, got ${JSON.stringify(lines)}`);
  const line0 = { lineNo: 1, completedQty: 30, scrappedQty: 5, reworkQty: 2, setupMins: 8, runMins: 8 };
  for (const [key, value] of Object.entries(line0)) {
    if (lines[0]?.[key] !== value) throw new Error(`lines[0].${key} should be ${value}, got ${JSON.stringify(lines[0]?.[key])}`);
  }
  const line1: Record<string, unknown> = { lineNo: 2, completedQty: 20, setupMins: 5, runMins: 5 };
  for (const [key, value] of Object.entries(line1)) {
    if (lines[1]?.[key] !== value) throw new Error(`lines[1].${key} should be ${value}, got ${JSON.stringify(lines[1]?.[key])}`);
  }

  // closeOnSubmit 绑定成功 → dialog 关闭；onSubmitSuccess refreshNearest 回种
  // 列表 —— mock 已把 Σ 报工量写回作业卡（completedQty 30 → 50）。
  await ft.expectWeb(ft.locator(DIALOG_SEL)).toHaveCount(0, { timeoutMs: 15_000 });
  const doneSel = await rowSelector(ft, 'JC-2026-0004');
  await retryEvaluate<string>(
    ft,
    `document.querySelector(${JSON.stringify(`${doneSel} td`)}) ? Array.from(document.querySelectorAll(${JSON.stringify(`${doneSel} td`)}))[4]?.textContent?.trim() ?? null : null`,
    (value) => value === '50',
    15_000,
    'card 0004 completed cell written back to 50',
  );
  await expectNoPageErrors(ft, 'replication-mes-work-reporting:report-submit-success');

  // ── Case 交互⑦ (card 0002, no persisted mutation): 守恒拦截前端半边 → 警示
  // 文案可见 + 提交钮禁用 + 提交计数 0 ──
  await openM2(ft);
  await openReportDialog(ft, 'JC-2026-0002');
  const warning = ft.locator(`${DIALOG_SEL} [data-testid="mes-work-reporting-conservation-warning"]`);
  const submitBtn = ft.locator(`${DIALOG_SEL} [data-testid="mes-work-reporting-report-submit"]`);

  // 初态：数量未超计划 → 无警示、提交可用。
  if ((await warning.count()) !== 0) throw new Error('conservation warning must be absent initially');
  await ft.expectWeb(submitBtn).toBeEnabled();

  // card 2 lines planned 60/60：line1 50+20=70 > 60 → 行级守恒表达式守卫生效
  // （前端半边；live 以 disabled/visible 表达式承担，提交计数 0 语义保留）。
  await fillLine(ft, 0, 'completed', '50');
  await fillLine(ft, 0, 'scrapped', '20');

  await ft.expectWeb(warning).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(warning).toContainText('数量守恒校验未通过（GUARD_CONSERVATION）');
  await ft.expectWeb(submitBtn).toBeDisabled({ timeoutMs: 10_000 });

  // 提交钮禁用 = 提交动作不可达：reportWork 计数保持 0（不回写、无 toast）。
  const reportBefore = await callCount(ft, 'ReplMes__reportWork');
  await sleep(1_000);
  if ((await callCount(ft, 'ReplMes__reportWork')) !== reportBefore) {
    throw new Error('reportWork must not be dispatched while the submit button is disabled');
  }
  await assertBodyTextAbsent(ft, '报工提交成功');
  await assertBodyTextAbsent(ft, '报工被拒绝：GUARD_CONSERVATION');

  // 修正数量后守卫释放：警示隐藏、提交钮恢复可用。
  await fillLine(ft, 0, 'scrapped', '5');
  await ft.expectWeb(warning).toBeHidden({ timeoutMs: 10_000 });
  await ft.expectWeb(submitBtn).toBeEnabled({ timeoutMs: 10_000 });

  await ft.keyboard.press('Escape');
  await ft.expectWeb(ft.locator(DIALOG_SEL)).toHaveCount(0);
  await expectNoPageErrors(ft, 'replication-mes-work-reporting:conservation-guard-frontend');

  // ── Case 交互① (card 0008): holdJob 正向迁移 → jobCardMutation +1 +
  // lastJobCardMutationBody 逐字段 + 行转已暂停 ──
  await openM2(ft);

  const mutationBefore = await callCount(ft, 'ReplMes__jobCardMutation');
  const holdSel = await rowSelector(ft, 'JC-2026-0008');
  await ft.locator(`${holdSel} [data-testid="mes-work-reporting-hold"]`).click();

  await waitForBodyText(ft, '作业卡已暂停', 10_000);
  await expectEndpointCall(ft, 'ReplMes__jobCardMutation', mutationBefore + 1);

  // G2 同族：请求体逐字段命中（行作用域 id + 平铺按钮固定 mutation 名）。
  const holdBody = await readHook(ft, 'lastJobCardMutationBody');
  const holdKeys = Object.keys(holdBody).sort().join(',');
  if (holdKeys !== 'id,mutation') throw new Error(`holdJob body keys should be exactly id,mutation, got ${holdKeys}`);
  if (holdBody.id !== 'job-card-0008' || holdBody.mutation !== 'holdJob') {
    throw new Error(`holdJob body should be {id: job-card-0008, mutation: holdJob}, got ${JSON.stringify(holdBody)}`);
  }

  // then → component:refresh 以服务端真值回种：行状态迁移为已暂停，按钮组随
  // visible 表达式切换为 恢复。
  await ft.expectWeb(ft.locator(`${holdSel} [data-testid="mes-work-reporting-card-status"]`)).toContainText('已暂停', { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(`${holdSel} [data-testid="mes-work-reporting-resume"]`)).toBeVisible({ timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(`${holdSel} [data-testid="mes-work-reporting-hold"]`)).toHaveCount(0);
  await expectNoPageErrors(ft, 'replication-mes-work-reporting:hold-migration');

  // ── Case focus ① (card 0001): 报工 dialog 焦点入面板、Esc 返回触发按钮 ──
  await openM2(ft);
  {
    const triggerSel = `${await rowSelector(ft, 'JC-2026-0001')} [data-testid="mes-work-reporting-report"]`;
    await ft.locator(triggerSel).click();
    const surface = ft.locator(`${DIALOG_SEL}`);
    await ft.expectWeb(surface).toBeVisible({ timeoutMs: 5_000 });
    await retryEvaluate<boolean>(
      ft,
      `(() => { const active = document.activeElement; return !!active && !!active.closest(${JSON.stringify(DIALOG_SEL)}); })()`,
      (value) => value === true,
      5_000,
      'focus lands inside report dialog',
    );
    await ft.keyboard.press('Escape');
    await ft.expectWeb(surface).toHaveCount(0);
    const backOnTrigger = await retryEvaluate<boolean>(
      ft,
      `(() => { const active = document.activeElement; return !!active && !!active.closest(${JSON.stringify(triggerSel)}); })()`,
      (value) => value === true,
      10_000,
      'focus returns to the report trigger',
    );
    if (!backOnTrigger) throw new Error('focus must return to the trigger button after Esc');
    await expectNoPageErrors(ft, 'replication-mes-work-reporting:focus-dialog-roundtrip');
  }

  // ── Case focus ② (card 0010): input-table 行内编辑器获焦且编辑后 Tab 序驻留
  // 表内 ──
  await openM2(ft);
  await openReportDialog(ft, 'JC-2026-0010');
  {
    const editorSel = `${DIALOG_SEL} [data-testid="mes-work-reporting-completed-qty"]`;
    const firstCompleted = ft.locator(`${editorSel} input`).nth(0);
    await firstCompleted.click();
    const focusedExpr = `(() => { const el = document.querySelectorAll(${JSON.stringify(`${editorSel} input`)})[0]; return document.activeElement === el; })()`;
    await retryEvaluate<boolean>(ft, focusedExpr, (v) => v === true, 5_000, 'first completed editor focused after click');
    await firstCompleted.fill('12');
    await retryEvaluate<boolean>(ft, focusedExpr, (v) => v === true, 5_000, 'first completed editor keeps focus after fill');
    await ft.expectWeb(firstCompleted).toHaveValue('12');

    // Tab 落点驻留在 input-table 内（下一行编辑器）。
    await ft.keyboard.press('Tab');
    const stillInsideTable = await ft.evaluate<boolean>(
      `(() => { const active = document.activeElement; const table = document.querySelector('[data-testid="mes-work-reporting-lines"]'); return !!active && !!table && table.contains(active); })()`,
    );
    if (!stillInsideTable) throw new Error('Tab from a line editor must stay inside the input-table');
    await expectNoPageErrors(ft, 'replication-mes-work-reporting:focus-tab-stays-in-table');
  }

  // ── Case focus ③ (card 0006): 提交成功后 dialog 关闭、焦点落回触发行报工按钮
  await openM2(ft);
  await openReportDialog(ft, 'JC-2026-0006');
  {
    const triggerSel = `${await rowSelector(ft, 'JC-2026-0006')} [data-testid="mes-work-reporting-report"]`;
    await fillLine(ft, 0, 'completed', '10');
    await ft.locator(`${DIALOG_SEL} [data-testid="mes-work-reporting-report-submit"]`).click();
    await waitForBodyText(ft, '报工提交成功', 10_000);
    await ft.expectWeb(ft.locator(DIALOG_SEL)).toHaveCount(0, { timeoutMs: 15_000 });
    await retryEvaluate<boolean>(
      ft,
      `(() => { const active = document.activeElement; return !!active && !!active.closest(${JSON.stringify(triggerSel)}); })()`,
      (value) => value === true,
      10_000,
      'focus returns to the card 0006 report trigger',
    );
    await expectNoPageErrors(ft, 'replication-mes-work-reporting:focus-submit-return');
  }

  // ── Error-face cases run LAST (expected console/kernel error noise, old
  // allowConsoleErrors(1) precedent — no trailing expectNoPageErrors): ──

  // ── Case 交互② (card 0009): ILLEGAL_TRANSITION 同拍双击暂停 ──
  await openM2(ft);

  const illegalBefore = await callCount(ft, 'ReplMes__jobCardMutation');
  const illegalSel = await rowSelector(ft, 'JC-2026-0009');
  const holdButtonExpr = `document.querySelector(${JSON.stringify(`${illegalSel} [data-testid="mes-work-reporting-hold"]`)})`;
  if (!(await ft.evaluate<boolean>(`!!(${holdButtonExpr})`))) throw new Error('hold button for card 0009 must exist');

  // Same-tick double dispatch through the REAL UI pipeline: both clicks run
  // before any response resolves; the mock branch is synchronous, so dispatch
  // order = processing order. First holdJob RUNNING→ON_HOLD (合法), second
  // holdJob from ON_HOLD → ILLEGAL_TRANSITION.
  await ft.evaluate(`(() => { const el = ${holdButtonExpr}; el.click(); el.click(); return true; })()`);

  await expectEndpointCall(ft, 'ReplMes__jobCardMutation', illegalBefore + 2);

  // 守卫 toast（schema onError 静态文案）。
  await waitForBodyText(ft, '状态迁移被拒绝（ILLEGAL_TRANSITION）：当前状态不允许该操作', 10_000);

  // 行状态不变：第二拍未推进状态 —— 行停留在第一次合法迁移的 ON_HOLD，onError
  // refresh 以服务端真值回种。
  await ft.expectWeb(ft.locator(`${illegalSel} [data-testid="mes-work-reporting-card-status"]`)).toContainText('已暂停', { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(`${illegalSel} [data-testid="mes-work-reporting-resume"]`)).toBeVisible({ timeoutMs: 15_000 });
  const illegalResult = await ft.evaluate<string>(
    `window[${JSON.stringify(HOOKS_KEY)}]?.lastMutationResult ?? null`,
  );
  if (illegalResult !== 'ILLEGAL_TRANSITION') throw new Error(`lastMutationResult should be ILLEGAL_TRANSITION, got ${JSON.stringify(illegalResult)}`);

  // ── Case 交互⑤ (card 0005): GUARD_HOUR_RATIO 端点守卫 ──
  await openM2(ft);
  await openReportDialog(ft, 'JC-2026-0005');

  // card 5 lines planned 60/60、std 15/15：line1 数量守恒（40 ≤ 60）但
  // (20+20)/15 ≈ 2.67 > 1.2 → GUARD_HOUR_RATIO（D3 §4.4 错误分支 2）。
  await fillLine(ft, 0, 'completed', '30');
  await fillLine(ft, 0, 'scrapped', '10');
  await fillLine(ft, 0, 'setup', '20');
  await fillLine(ft, 0, 'run', '20');
  await ft.expectWeb(lineRatio(ft, 0)).toHaveText('2.67');

  await ft.locator(`${DIALOG_SEL} [data-testid="mes-work-reporting-report-submit"]`).click();
  await waitForBodyText(ft, '报工被拒绝：GUARD_HOUR_RATIO', 10_000);
  await expectEndpointCall(ft, 'ReplMes__reportWork', 1);

  // 错误面：close 绑定成功 → dialog 保持打开（W2 释放 dialog 同口径）。
  await ft.expectWeb(ft.locator(DIALOG_SEL)).toBeVisible();
  await ft.keyboard.press('Escape');
  await ft.expectWeb(ft.locator(DIALOG_SEL)).toHaveCount(0);

  // ── Case 交互⑥ (card 0007): forceConservationError 复用同端点错误分支 ──
  await openM2(ft);
  await openReportDialog(ft, 'JC-2026-0007');

  // 合法明细（守恒 + 工时比均通过），mid-session 翻钩子强制端点错误分支。
  await fillLine(ft, 0, 'completed', '30');
  await fillLine(ft, 0, 'scrapped', '10');
  await ft.evaluate(
    `(() => { const hooks = window[${JSON.stringify(HOOKS_KEY)}]; if (hooks) hooks.forceConservationError = true; return true; })()`,
  );

  await ft.locator(`${DIALOG_SEL} [data-testid="mes-work-reporting-report-submit"]`).click();
  await waitForBodyText(ft, '报工被拒绝：GUARD_CONSERVATION', 10_000);
  await expectEndpointCall(ft, 'ReplMes__reportWork', 1);
  const conservationResult = await ft.evaluate<string>(
    `window[${JSON.stringify(HOOKS_KEY)}]?.lastMutationResult ?? null`,
  );
  if (conservationResult !== 'GUARD_CONSERVATION') {
    throw new Error(`lastMutationResult should be GUARD_CONSERVATION, got ${JSON.stringify(conservationResult)}`);
  }

  // 拒绝面不落账：dialog 保持打开，列表完成数不被回写。
  await ft.expectWeb(ft.locator(DIALOG_SEL)).toBeVisible();
  await ft.keyboard.press('Escape');
  await ft.expectWeb(ft.locator(DIALOG_SEL)).toHaveCount(0);
  const unchangedSel = await rowSelector(ft, 'JC-2026-0007');
  const completedCell = await ft.evaluate<string>(
    `Array.from(document.querySelectorAll(${JSON.stringify(`${unchangedSel} td`)}))[4]?.textContent?.trim() ?? null`,
  );
  if (completedCell === '40') throw new Error('rejected report must not write back the completed qty (still 40 expected to be absent)');

  return { cases: 12 };
}
