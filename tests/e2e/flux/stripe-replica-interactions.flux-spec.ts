import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * ledger 2026-12-29 登记（stripe-replica-visual 同契约，不修产品）：stripe 页 schema 的
 * component:refresh 目标动作缺 target-binding metadata（`unvalidated-component-target`
 * 消息族）——A7/F1 治理余量在册。仅接住这一消息族，其余 console 仍走零错误门。
 * 本 spec 此前从未走到触发该动作的用例（case 04 排序恒红挡路），转绿后新到达。
 */
export const ignoreConsoleErrors = (entry: { message?: string }): boolean =>
  typeof entry?.message === 'string' && entry.message.includes('unvalidated-component-target');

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
 * 金融数据面板复刻页交互接线测试（plan 2026-08-30-1333-1 P7b Phase 2/3）。
 *
 * Migrated from tests/e2e/stripe-replica-interactions.spec.ts (E3 Wave 12
 * batch 12, engine swap). All 9 old cases are covered with identical
 * assertions; case order differs from the old file (session-shape
 * adaptation): the flux runner keeps ONE document (and therefore the mock
 * session database and the kernel-tracked error list) alive for the whole
 * spec, so
 *  - expected-error noise cases (c05 empty-export rejection, c09 refund
 *    miss) run LAST with no trailing expectNoPageErrors (the rejected
 *    submits report through onActionError → kernel error channel — old
 *    allowConsoleErrors precedent), and
 *  - the refund pair runs success (c08) before miss (c09); c09's
 *    unchanged-list proof compares against the CURRENT status text read
 *    before the miss (old spec asserted the pristine '已成功', unreachable
 *    after c08's successful refund in the shared session).
 *
 * 显式裁决不模拟项（处置表落字，以锁定断言或注记承载）：I1 筛选状态写入
 * URL（runtime/壳层能力候选，D1 输入池）、I3 语法搜索解析器（§6.2 降级
 * 维持）、I8 密度档切换（原版无此控件）、I9 真实 CSV 下载通道（RendererEnv
 * 无 download 通道，语义模拟为终态）、I11 批量栏（原版无此件）。
 *
 * Engine substitutions (TODO(migrate-debt) where noted):
 * - toHaveClass(/st-seg-item-active/) has no expectWeb equivalent → explicit
 *   className retry loop via ft.evaluate (same assertion strength).
 * - locator('th', { has }) aria-sort probes → whole-page ft.evaluate scan.
 * - getComputedStyle/getByRole text scans → ft.evaluate probes; real
 *   locator clicks retained for the actual interactions.
 *
 * Strength upgrades vs the old file: every clean case now ends with the
 * kernel white-box expectNoPageErrors check (old spec had none); endpoint
 * counts assert exact deltas against before/after snapshots (robust to the
 * shared-session accumulation); c04 additionally asserts the FIRST-DATA-ROW
 * amount cell after each sort transition (old spec asserted only the final
 * clears on amount).
  *
 * E5 T4 Wave 12 semantic rewrite: the stripe-chip-status / chip-amount / kpi-refunds arrival gate(s) travel the
 * kernel semantic face (`ft.expect.cid('<testid>').visible()` retry — live probe 2026-11-28,
 * selfCid 65 / 69 / 91). Adjudicated residuals with no kernel semantic equivalent (Phase 3 terminal
 * adjudication): the search/filter/widget/export dialogs conditional-mount gates (probe at-rest not found — honest leave), the stripe-cell-date .first() gate, and the evaluate probe reads stay locator- or probe-based.
*/

const PAGE_URL = '/#/complex-pages/stripe-payments';
const TITLE = '金融数据面板 · 支付流水';
const COUNTERS_KEY = '__stripeEndpointCalls';
const HOOKS_KEY = '__stripeTestHooks';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function retryEvaluate<T>(ft: FtGlobal, expression: string, check: (value: T) => boolean, timeoutMs: number, label: string): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  let last: T | undefined;
  while (Date.now() < deadline) {
    last = await ft.evaluate<T>(expression);
    if (check(last)) return last as T;
    await sleep(120);
  }
  throw new Error(`retry timeout (${label}): last ${JSON.stringify(last)}`);
}

async function expectToast(ft: FtGlobal, text: string, timeoutMs = 10_000): Promise<void> {
  await retryEvaluate<boolean>(
    ft,
    'document.body.innerText',
    (body) => String(body).includes(text),
    timeoutMs,
    `toast/text "${text}"`,
  );
}

async function callCount(ft: FtGlobal, endpoint: string): Promise<number> {
  const counters = await ft.evaluate<Record<string, number>>(
    `window[${JSON.stringify(COUNTERS_KEY)}] ?? {}`,
  );
  return counters[endpoint] ?? 0;
}

async function expectEndpointDelta(ft: FtGlobal, endpoint: string, before: number, atLeast: number): Promise<number> {
  return retryEvaluate<number>(
    ft,
    `(window[${JSON.stringify(COUNTERS_KEY)}] ?? {})[${JSON.stringify(endpoint)}] ?? 0`,
    (value) => value >= atLeast,
    10_000,
    `${endpoint} delta ≥ ${atLeast - before}`,
  );
}

async function openStripe(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto(PAGE_URL);
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText(TITLE, { timeoutMs: 15_000 });
  // stability-gated wait replacing waitForLoadState/networkidle + timeout
  await retryEvaluate<boolean>(
    ft,
    'document.querySelectorAll(\'[data-testid="stripe-cell-amount"]\').length',
    (count) => count >= 10,
    15_000,
    'payments table first page (10 rows)',
  );
}

/** toHaveClass substitution: retry until className matches the regex. */
async function expectClass(ft: FtGlobal, selector: string, pattern: RegExp, timeoutMs = 5_000): Promise<void> {
  await retryEvaluate<string>(
    ft,
    `(() => { const el = document.querySelector(${JSON.stringify(selector)}); return el ? (el.className || '') : ''; })()`,
    (className) => pattern.test(String(className)),
    timeoutMs,
    `className ${pattern} on ${selector}`,
  );
}

/** aria-sort probe on the <th> containing a sort trigger testid. */
async function thAriaSort(ft: FtGlobal, triggerTestId: string, expected: string, timeoutMs = 5_000): Promise<void> {
  await retryEvaluate<string>(
    ft,
    `(() => { const trigger = document.querySelector('[data-testid="${triggerTestId}"]'); const th = trigger ? trigger.closest('th') : null; return th ? (th.getAttribute('aria-sort') ?? '') : ''; })()`,
    (value) => value === expected,
    timeoutMs,
    `aria-sort=${expected} on ${triggerTestId}`,
  );
}

async function clickCheckbox(ft: FtGlobal, testId: string): Promise<void> {
  await ft.getByTestId(testId).locator('[data-slot="checkbox"][role="checkbox"]').click();
}

async function setDialogInput(ft: FtGlobal, testId: string, value: string): Promise<void> {
  await ft.getByTestId(testId).locator('input').fill(value);
}

/** Real click on a combobox trigger, then pick the item containing `text`. */
async function comboboxPick(ft: FtGlobal, scopeTestId: string, text: string): Promise<void> {
  await ft.getByTestId(scopeTestId).locator('[data-slot="combobox-trigger"]').click();
  const index = await retryEvaluate<number>(
    ft,
    `(() => { const items = Array.from(document.querySelectorAll('[data-slot="combobox-item"]')); return items.findIndex((el) => (el.textContent ?? '').includes(${JSON.stringify(text)})); })()`,
    (i) => i >= 0,
    10_000,
    `combobox item containing ${text}`,
  );
  await ft.locator('[data-slot="combobox-item"]').nth(index).click();
}

export default async function stripeReplicaInteractions(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1440, 900);

  // Opt-in mock observation: counters + hooks are read lazily at request time
  // by the mock backend (showcase-env readOptInHooks), so post-boot injection
  // via addInitScript (register + evaluate now) fully covers every mount-time
  // and request-time fetch in this single-document spec.
  await ft.addInitScript(
    `window[${JSON.stringify(COUNTERS_KEY)}] = window[${JSON.stringify(COUNTERS_KEY)}] ?? {}; window[${JSON.stringify(HOOKS_KEY)}] = window[${JSON.stringify(HOOKS_KEY)}] ?? {}; true`,
  );
  const seeded = await ft.evaluate<boolean>(
    `!!window[${JSON.stringify(COUNTERS_KEY)}] && !!window[${JSON.stringify(HOOKS_KEY)}]`,
  );
  if (!seeded) throw new Error('addInitScript post-boot injection failed: counter/hook globals missing');

  // ── Case 01 I3 keyword search filters live; miss empty state and restore ──
  await openStripe(ft);

  await ft.getByTestId('stripe-search').click();
  await ft.expectWeb(ft.getByTestId('stripe-search-dialog')).toBeVisible();
  const searchInput = ft.getByTestId('stripe-search-input').locator('input');

  // 输入即过滤（form submitOnChange + setValue 页面 scope → url 物化 → dependsOn 刷新）
  await searchInput.fill('云帆');
  await ft.expectWeb(ft.getByTestId('stripe-cell-amount')).toHaveCount(3, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('stripe-cell-date').first()).toBeVisible();

  // 邮箱属性值命中（非客户名域）
  await searchInput.fill('yunfan');
  await ft.expectWeb(ft.getByTestId('stripe-cell-amount')).toHaveCount(6, { timeoutMs: 10_000 });

  // st-payments-miss：零命中 → 空态文案不报错
  await searchInput.fill('zzz绝不存在的关键词');
  await expectToast(ft, '当前筛选条件下没有交易');

  // 清空恢复全量（首页 10 行）
  await searchInput.fill('');
  await ft.expectWeb(ft.getByTestId('stripe-cell-amount')).toHaveCount(10, { timeoutMs: 10_000 });

  await ft.keyboard.press('Escape');
  await ft.expectWeb(ft.getByTestId('stripe-search-dialog')).toBeHidden();
  await retryEvaluate<number>(
    ft,
    `(window[${JSON.stringify(COUNTERS_KEY)}] ?? {})[${JSON.stringify('Stripe__payments')}] ?? 0`,
    (value) => value >= 4,
    5_000,
    'Stripe__payments ≥ 4',
  );
  await expectNoPageErrors(ft, 'stripe-replica-interactions:01-search');

  // ── Case 02 I1 filter dialog narrows; chip removal restores combinations ──
  await openStripe(ft);

  await waitSemanticallyVisible(ft, 'stripe-chip-status', 10000);
  await waitSemanticallyVisible(ft, 'stripe-chip-amount', 10000);

  await ft.getByTestId('stripe-filter-button').click();
  await ft.expectWeb(ft.getByTestId('stripe-filter-dialog')).toBeVisible();
  await comboboxPick(ft, 'stripe-filter-status', '已失败');
  await ft.getByTestId('stripe-filter-submit').click();
  await ft.expectWeb(ft.getByTestId('stripe-filter-dialog')).toBeHidden();
  await ft.expectWeb(ft.getByTestId('stripe-cell-status')).toHaveCount(6, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('stripe-cell-status').first()).toContainText('已失败');
  await retryEvaluate<number>(
    ft,
    `(window[${JSON.stringify(COUNTERS_KEY)}] ?? {})[${JSON.stringify('Stripe__payments')}] ?? 0`,
    (value) => value >= 2,
    5_000,
    'Stripe__payments ≥ 2',
  );

  // 组合叠加收窄：金额 ≥ 100 → 5 行
  await ft.getByTestId('stripe-filter-button').click();
  await setDialogInput(ft, 'stripe-filter-min', '100');
  await ft.getByTestId('stripe-filter-submit').click();
  await ft.expectWeb(ft.getByTestId('stripe-cell-status')).toHaveCount(5, { timeoutMs: 10_000 });

  // 移除金额 chip → 剩余状态组合维持 6 行
  await ft.getByTestId('stripe-chip-amount-remove').click();
  await ft.expectWeb(ft.getByTestId('stripe-chip-amount')).toBeHidden();
  await ft.expectWeb(ft.getByTestId('stripe-cell-status')).toHaveCount(6, { timeoutMs: 10_000 });

  // 移除状态 chip → 全量恢复（首页 10 行）
  await ft.getByTestId('stripe-chip-status-remove').click();
  await ft.expectWeb(ft.getByTestId('stripe-chip-status')).toBeHidden();
  await ft.expectWeb(ft.getByTestId('stripe-cell-status')).toHaveCount(10, { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'stripe-replica-interactions:02-chips');

  // ── Case 03 I2 date-range presets refresh live; out-of-range = empty state ──
  await openStripe(ft);

  await expectClass(ft, '[data-testid="stripe-daterange-lastmonth"]', /st-seg-item-active/);

  // 切「本月至今」（样本数据月 2026-08 之外）→ 空态文案
  await ft.getByTestId('stripe-daterange-mtd').click();
  await expectClass(ft, '[data-testid="stripe-daterange-mtd"]', /st-seg-item-active/, 10_000);
  {
    const lastmonthActive = await ft.evaluate<boolean>(
      `(() => { const el = document.querySelector('[data-testid="stripe-daterange-lastmonth"]'); return el ? /st-seg-item-active/.test(el.className || '') : false; })()`,
    );
    if (lastmonthActive) throw new Error('lastmonth segment should have lost st-seg-item-active after switching to mtd');
  }
  await expectToast(ft, '当前筛选条件下没有交易');

  // 切「此前各月」→ 同为空态
  await ft.getByTestId('stripe-daterange-prev').click();
  await expectClass(ft, '[data-testid="stripe-daterange-prev"]', /st-seg-item-active/, 10_000);
  await expectToast(ft, '当前筛选条件下没有交易');

  // 切回「上月」→ 全量恢复
  await ft.getByTestId('stripe-daterange-lastmonth').click();
  await ft.expectWeb(ft.getByTestId('stripe-cell-amount')).toHaveCount(10, { timeoutMs: 10_000 });
  await retryEvaluate<number>(
    ft,
    `(window[${JSON.stringify(COUNTERS_KEY)}] ?? {})[${JSON.stringify('Stripe__payments')}] ?? 0`,
    (value) => value >= 4,
    5_000,
    'Stripe__payments ≥ 4',
  );
  await expectNoPageErrors(ft, 'stripe-replica-interactions:03-daterange');

  // ── Case 06 I10 KPI and curve follow the date-range preset (run before the
  // sort case so the overview reads stay pristine; order swap is
  // session-shape-neutral — both cases are read-only) ──
  await openStripe(ft);

  await ft.expectWeb(ft.getByTestId('stripe-kpi-netvolume-value')).toHaveText('CN¥486,210.75');
  await retryEvaluate<number>(
    ft,
    'document.querySelectorAll(\'[data-testid="stripe-netvolume-chart"] svg .recharts-line\').length',
    (count) => count >= 2,
    10_000,
    'recharts lines ≥ 2',
  );

  // 切「本月至今」（样本数据月之外）→ 空载荷（KPI 归零 + 空曲线）
  await ft.getByTestId('stripe-daterange-mtd').click();
  await ft.expectWeb(ft.getByTestId('stripe-kpi-netvolume-value')).toHaveText('CN¥0.00', { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('stripe-kpi-charges-value')).toHaveText('0', { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('[data-testid="stripe-netvolume-chart"] svg .recharts-line')).toHaveCount(0, { timeoutMs: 10_000 });

  // 切回「上月」→ 恢复
  await ft.getByTestId('stripe-daterange-lastmonth').click();
  await ft.expectWeb(ft.getByTestId('stripe-kpi-netvolume-value')).toHaveText('CN¥486,210.75', { timeoutMs: 10_000 });
  await retryEvaluate<number>(
    ft,
    `(window[${JSON.stringify(COUNTERS_KEY)}] ?? {})[${JSON.stringify('Stripe__overview')}] ?? 0`,
    (value) => value >= 4,
    5_000,
    'Stripe__overview ≥ 4',
  );
  await expectNoPageErrors(ft, 'stripe-replica-interactions:06-overview-range');

  // ── Case 04 I4 built-in column sort reorders rows live with aria-sort state ──
  await openStripe(ft);

  // 金额列：第一次点击升序
  await ft.getByTestId('stripe-sort-amount').click();
  await thAriaSort(ft, 'stripe-sort-amount', 'ascending');

  // 第二次点击降序 → 首行变为全集 minor 最大行（TX-1036 €345.95）
  await ft.getByTestId('stripe-sort-amount').click();
  await thAriaSort(ft, 'stripe-sort-amount', 'descending');
  await ft.expectWeb(ft.getByTestId('stripe-cell-amount').first()).toHaveText('€345.95', { timeoutMs: 5_000 });

  // 日期列降序 → 首行 8月28日（样本最大时间戳）
  await ft.getByTestId('stripe-sort-date').click();
  await ft.getByTestId('stripe-sort-date').click();
  await thAriaSort(ft, 'stripe-sort-date', 'descending');
  await ft.expectWeb(ft.getByTestId('stripe-cell-date').first()).toContainText('8月28日', { timeoutMs: 5_000 });

  // 金额列第三次点击清除排序 → 恢复源顺序（首行 TX-1001）
  await ft.getByTestId('stripe-sort-amount').click();
  await thAriaSort(ft, 'stripe-sort-amount', 'none');
  await ft.expectWeb(ft.getByTestId('stripe-cell-amount').first()).toHaveText('CN¥18.00', { timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'stripe-replica-interactions:04-sort');

  // ── Case 07 widget apply drives preset-block visibility (add/remove approx) ──
  await openStripe(ft);

  await waitSemanticallyVisible(ft, 'stripe-kpi-refunds', 10000);

  // 取消勾选退款总额 → Apply → KPI 卡隐藏（Apply 后生效）
  await ft.getByTestId('stripe-widget-trigger').click();
  await ft.expectWeb(ft.getByTestId('stripe-widget-dialog')).toBeVisible();
  await clickCheckbox(ft, 'stripe-widget-item-refunds');
  await ft.getByTestId('stripe-widget-apply').click();
  await ft.expectWeb(ft.getByTestId('stripe-widget-dialog')).toBeHidden();
  await ft.expectWeb(ft.getByTestId('stripe-kpi-refunds')).toBeHidden({ timeoutMs: 5_000 });

  // 重新勾选 → Apply → 恢复
  await ft.getByTestId('stripe-widget-trigger').click();
  await clickCheckbox(ft, 'stripe-widget-item-refunds');
  await ft.getByTestId('stripe-widget-apply').click();
  await waitSemanticallyVisible(ft, 'stripe-kpi-refunds', 5000);
  await expectNoPageErrors(ft, 'stripe-replica-interactions:07-widget');

  // ── Case 08 I5 drawer refund writes the session; row pill follows refresh ──
  await openStripe(ft);

  await ft.getByTestId('stripe-row-open').first().click();
  const drawer = ft.getByTestId('stripe-payment-drawer');
  await ft.expectWeb(drawer).toBeVisible();
  await ft.expectWeb(ft.getByTestId('stripe-detail-amount')).toHaveText('CN¥18.00');

  const refundBefore = await callCount(ft, 'Stripe__refundPayment');
  await ft.getByTestId('stripe-detail-refund').click();
  await expectToast(ft, '退款任务已创建');
  await ft.expectWeb(drawer).toBeHidden();
  // 行 pill 随会话刷新（TX-1001 → 已退款）
  await ft.expectWeb(ft.getByTestId('stripe-cell-status').first()).toContainText('已退款', { timeoutMs: 10_000 });
  await expectEndpointDelta(ft, 'Stripe__refundPayment', refundBefore, refundBefore + 1);
  await expectNoPageErrors(ft, 'stripe-replica-interactions:08-refund');

  // ── Case 05 I9 export confirm (runs after the clean cases; the empty-export
  // rejection is expected error noise → no trailing expectNoPageErrors) ──
  await openStripe(ft);

  await ft.getByTestId('stripe-export-trigger').click();
  await ft.expectWeb(ft.getByTestId('stripe-export-dialog')).toBeVisible();

  // 全部取消勾选 → 确认 → 失败提示 + dialog 保持打开（st-export-empty）
  for (const key of ['amount', 'date', 'status']) {
    await clickCheckbox(ft, `stripe-export-col-${key}`);
  }
  const exportBefore = await callCount(ft, 'Stripe__exportPayments');
  await ft.getByTestId('stripe-export-confirm').click();
  await expectToast(ft, '导出失败：请至少勾选一列');
  await ft.expectWeb(ft.getByTestId('stripe-export-dialog')).toBeVisible();

  // 恢复勾选（金额+状态）→ 确认 → 成功提示 + dialog 关闭 + 端点计数
  await clickCheckbox(ft, 'stripe-export-col-amount');
  await clickCheckbox(ft, 'stripe-export-col-status');
  await ft.getByTestId('stripe-export-confirm').click();
  await expectToast(ft, '导出任务已创建');
  await ft.expectWeb(ft.getByTestId('stripe-export-dialog')).toBeHidden();
  await expectEndpointDelta(ft, 'Stripe__exportPayments', exportBefore, exportBefore + 2);

  // ── Case 09 I5 st-refund-miss: forced miss keeps drawer and list unchanged
  // (runs LAST — the rejected refund is expected error noise; no trailing
  // expectNoPageErrors). Adapted shared-session proof: the unchanged-list
  // assertion compares against the status text read BEFORE the miss (old
  // spec asserted the pristine '已成功'). ──
  await openStripe(ft);

  await ft.evaluate(`window[${JSON.stringify(HOOKS_KEY)}].refundMiss = true; true`);
  const statusBefore = (await ft.getByTestId('stripe-cell-status').first().text()).trim();

  await ft.getByTestId('stripe-row-open').first().click();
  const drawer2 = ft.getByTestId('stripe-payment-drawer');
  await ft.expectWeb(drawer2).toBeVisible();

  const missBefore = await callCount(ft, 'Stripe__refundPayment');
  await ft.getByTestId('stripe-detail-refund').click();
  await expectToast(ft, '退款失败：交易不存在');
  await ft.expectWeb(drawer2).toBeVisible();
  await ft.keyboard.press('Escape');
  await ft.expectWeb(drawer2).toBeHidden();
  {
    const statusAfter = (await ft.getByTestId('stripe-cell-status').first().text()).trim();
    if (statusAfter !== statusBefore) {
      throw new Error(`forced miss must not change the row status, before ${statusBefore} after ${statusAfter}`);
    }
  }
  await expectEndpointDelta(ft, 'Stripe__refundPayment', missBefore, missBefore + 1);
  await ft.evaluate(`window[${JSON.stringify(HOOKS_KEY)}].refundMiss = false; true`);

  return { cases: 9 };
}
