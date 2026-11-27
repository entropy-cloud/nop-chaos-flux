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
 * Ant Design Pro 复刻页初屏结构测试（plan 2026-08-29-1240-1 P2a）。
 *
 * Migrated from tests/e2e/antdpro-replica-visual.spec.ts (E3 Wave 12
 * visual/replica family). All 10 old test() blocks ported 1:1 (assertion
 * strength kept). 覆盖 9 个 antdpro-* 复刻页的初屏结构断言：页头/查询区/
 * 表格/分页/表单布局/详情分组/图表/结果页。pass/fail 全部程序化断言
 * （testid 可见性、关键文案、mock 端点数据、getComputedStyle 令牌解析）；
 * 截图仅人审佐证——kernel ft.screenshot（诊断产物）替代文件截图。
 *
 * Engine adaptations: locator.evaluate → whole-page ft.evaluate probes
 * (TODO(migrate-debt): no locator.evaluate — computed style / token reads run
 * as document-scoped evaluate strings); toMatch(RegExp) on style reads kept
 * via RegExp tests in the node side; networkidle + waitForTimeout(800) →
 * stability wait + settle. Each case re-opens its page via the bounce pattern
 * (goto '/#/' → target) — the fresh-page isolation the old per-test navigations
 * provided; case 10's keyword search runs LAST (its filter persists in the
 * session scope).
 *
 * Upgrade points: kernel white-box expectNoPageErrors per case; token /
 * computed-style reads keep exact-value assertions (#1677ff / 8px /
 * tabular-nums semantics via rgb channel match).
  *
 * E5 T4 Wave 12 semantic rewrite: the antdpro-list-new / query-keyword / basic-title-input / basic-reset / basic-submit / grouped-submit / detail-approve-group / approve-approve / approve-reject / result-icon-wrap / result-primary / result-secondary / detail-basic-back / detail-basic-print arrival gate(s) travel the
 * kernel semantic face (`ft.expect.cid('<testid>').visible()` retry — live probe 2026-11-28,
 * selfCid 12-30 per page (probes 2026-11-28)). Adjudicated residuals with no kernel semantic equivalent (Phase 3 terminal
 * adjudication): the op-view/op-delete and query-status/query-channel .first() gates (repeated testids — downgrade), the antdpro-list-crud compound chain, the form-dialog / dialog-* conditional-mount gates (probe at-rest not found — honest leave), and the ux-visual screenshot face stay locator- or probe-based.
*/

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openPage(ft: FtGlobal, pageId: string, label: string): Promise<void> {
  await ft.setViewportSize(1440, 900);
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto(`/#/complex-pages/${pageId}`);
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText(label, { timeoutMs: 30_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 }).catch(() => undefined);
  await sleep(800);
}

/** Whole-page computed-style probe on a selector (locator.evaluate stand-in). */
async function styleOfSelector(ft: FtGlobal, selector: string, prop: string): Promise<string> {
  return ft.evaluate<string>(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return '__missing__';
    return getComputedStyle(el).${prop};
  })()`);
}

/** Diagnostic evidence only (never an assertion). */
async function shoot(ft: FtGlobal, label: string): Promise<void> {
  await ft.screenshot({ tag: `antdpro-replica-visual:${label}` }).catch(() => undefined);
}

export default async function antdproReplicaVisual(ft: FtGlobal): Promise<{ cases: number }> {
  // ══ Case 01: list — page header + query area + table rows from mock +
  // pagination + adp tokens ══
  await openPage(ft, 'antdpro-list', 'AntD Pro 订单列表');
  {
    await ft.expectWeb(ft.getByTestId('antdpro-breadcrumb')).toContainText('订单管理');
    await ft.expectWeb(ft.getByTestId('antdpro-page-title')).toContainText('订单列表');
    await waitSemanticallyVisible(ft, 'antdpro-list-new', 10000);
    // plan 551 (3b5445ea2) removed the dead batch-export button (no onClick —
    // dead-control precedent 550); only 新建 + 刷新 remain in the extra group.
    {
      const exportBtns = await ft.getByTestId('antdpro-list-export').count();
      if (exportBtns !== 0) throw new Error(`dead batch-export button must stay removed, got ${exportBtns}`);
    }

    await waitSemanticallyVisible(ft, 'antdpro-query-keyword', 10000);
    await ft.expectWeb(ft.getByTestId('antdpro-query-status').first()).toBeVisible();
    await ft.expectWeb(ft.getByTestId('antdpro-query-channel').first()).toBeVisible();
    await ft.expectWeb(ft.getByTestId('antdpro-list-crud').locator('[data-slot="crud-query-collapse"]')).toBeVisible();

    const crud = ft.getByTestId('antdpro-list-crud');
    await ft.expectWeb(crud).toBeVisible();
    await ft.expectWeb(crud.locator('table tbody tr')).toHaveCount(10);
    await ft.expectWeb(crud).toContainText('SO2026080100');
    await ft.expectWeb(crud).toContainText('杭州云澈服饰有限公司');

    const tag = crud.locator('.adp-tag').first();
    await ft.expectWeb(tag).toBeVisible();
    {
      const tagBg = await styleOfSelector(ft, '[data-testid="antdpro-list-crud"] .adp-tag', 'backgroundColor');
      if (tagBg === 'rgba(0, 0, 0, 0)') throw new Error('status tag bg must not be transparent');
      // 令牌解析证明（Phase 1 @import 生效：--adp-* 在复刻页子树可解析）
      const primary = await ft.evaluate<string>(`getComputedStyle(document.querySelector('[data-testid="antdpro-list-crud"]')).getPropertyValue('--adp-primary').trim()`);
      if (primary !== '#1677ff') throw new Error(`--adp-primary should resolve to #1677ff, got ${primary}`);
      const radius = await ft.evaluate<string>(`getComputedStyle(document.querySelector('[data-testid="antdpro-list-page"]')).getPropertyValue('--adp-radius').trim()`);
      if (radius !== '8px') throw new Error(`--adp-radius should resolve to 8px, got ${radius}`);
    }

    const pagination = crud.locator('[data-slot="table-pagination"]');
    await ft.expectWeb(pagination).toBeVisible();
    await ft.expectWeb(pagination).toContainText('4');

    await ft.expectWeb(ft.getByTestId('antdpro-op-view').first()).toBeVisible();
    await ft.expectWeb(ft.getByTestId('antdpro-op-delete').first()).toBeVisible();

    await shoot(ft, '01-list');
    await expectNoPageErrors(ft, 'antdpro-visual:01-list');
  }

  // ══ Case 02: form-basic — single-column form + bottom action bar ══
  await openPage(ft, 'antdpro-form-basic', 'AntD Pro 基础表单');
  {
    await ft.expectWeb(ft.getByTestId('antdpro-form-basic-title')).toContainText('新建任务');
    await waitSemanticallyVisible(ft, 'antdpro-basic-title-input', 10000);
    const form = ft.getByTestId('antdpro-basic-form');
    await ft.expectWeb(form).toBeVisible();
    await ft.expectWeb(form).toContainText('任务名称');
    await ft.expectWeb(form).toContainText('执行时间段');
    await ft.expectWeb(form).toContainText('目标描述');

    await waitSemanticallyVisible(ft, 'antdpro-basic-reset', 10000);
    await waitSemanticallyVisible(ft, 'antdpro-basic-submit', 10000);
    {
      const bg = await styleOfSelector(ft, '[data-testid="antdpro-basic-submit"]', 'backgroundColor');
      if (!/22, 119, 255/.test(bg)) throw new Error(`submit button should render the adp primary rgb channel, got ${bg}`);
    }

    await shoot(ft, '02-form-basic');
    await expectNoPageErrors(ft, 'antdpro-visual:02-form-basic');
  }

  // ══ Case 03: form-grouped — fieldset groups + card groups ══
  await openPage(ft, 'antdpro-form-grouped', 'AntD Pro 分组表单');
  {
    await ft.expectWeb(ft.getByTestId('antdpro-form-grouped-title')).toContainText('入库登记');

    // plan 551 (3b5445ea2) merged the three sibling card forms into a single
    // `antdpro-grouped-form` (required-field validation channel + preserved
    // 10 fields); the former `antdpro-grouped-inline-form` testid is gone and
    // the fieldset titles live inside the merged form now.
    const mergedForm = ft.getByTestId('antdpro-grouped-form');
    await ft.expectWeb(mergedForm).toContainText('入库基信');
    await ft.expectWeb(mergedForm).toContainText('人员信息');

    await ft.expectWeb(ft.getByTestId('antdpro-grouped-card-desc-title')).toContainText('任务描述');
    await ft.expectWeb(ft.getByTestId('antdpro-grouped-card-owner-title')).toContainText('责任信息');
    await waitSemanticallyVisible(ft, 'antdpro-grouped-submit', 10000);

    await shoot(ft, '03-form-grouped');
    await expectNoPageErrors(ft, 'antdpro-visual:03-form-grouped');
  }

  // ══ Case 04: form-dialog — trigger opens modal with embedded form ══
  await openPage(ft, 'antdpro-form-dialog', 'AntD Pro 弹窗表单');
  {
    await ft.expectWeb(ft.getByTestId('antdpro-form-dialog-title')).toContainText('新建订单');
    await ft.expectWeb(ft.getByTestId('antdpro-dialog-open')).toBeVisible();

    await ft.getByTestId('antdpro-dialog-open').click();
    const dialog = ft.locator('[role="dialog"]');
    await ft.expectWeb(dialog).toBeVisible({ timeoutMs: 5_000 });
    await ft.expectWeb(ft.getByTestId('antdpro-form-dialog-surface')).toBeVisible();
    await ft.expectWeb(ft.getByTestId('antdpro-dialog-customer')).toBeVisible();
    await ft.expectWeb(ft.getByTestId('antdpro-dialog-form')).toContainText('订单金额');
    await ft.expectWeb(ft.getByTestId('antdpro-dialog-cancel')).toBeVisible();
    await ft.expectWeb(ft.getByTestId('antdpro-dialog-confirm')).toBeVisible();

    await shoot(ft, '04-form-dialog');
    await expectNoPageErrors(ft, 'antdpro-visual:04-form-dialog');
  }

  // ══ Case 05: form-step — wizard with 3 steps visible ══
  await openPage(ft, 'antdpro-form-step', 'AntD Pro 分步表单');
  {
    await ft.expectWeb(ft.getByTestId('antdpro-form-step-title')).toContainText('分步录入');
    const wizard = ft.getByTestId('antdpro-step-wizard');
    await ft.expectWeb(wizard).toBeVisible();
    await ft.expectWeb(wizard).toContainText('填写付款信息');
    await ft.expectWeb(wizard).toContainText('确认付款信息');
    await ft.expectWeb(wizard).toContainText('完成');
    await ft.expectWeb(wizard.locator('[data-slot="wizard-step-nav-item"]')).toHaveCount(3);
    await ft.expectWeb(ft.getByTestId('antdpro-step1-payee')).toBeVisible();
    await ft.expectWeb(ft.getByTestId('antdpro-step1-form')).toContainText('付款金额');

    await shoot(ft, '05-form-step');
    await expectNoPageErrors(ft, 'antdpro-visual:05-form-step');
  }

  // ══ Case 06: detail-basic — descriptions card with grouped fields from mock ══
  await openPage(ft, 'antdpro-detail-basic', 'AntD Pro 基础详情');
  {
    await ft.expectWeb(ft.getByTestId('antdpro-detail-basic-title')).toContainText('订单详情');
    await waitSemanticallyVisible(ft, 'antdpro-detail-basic-back', 10000);
    await waitSemanticallyVisible(ft, 'antdpro-detail-basic-print', 10000);

    await ft.expectWeb(ft.getByTestId('antdpro-detail-basic-group-basic')).toContainText('基本信息');
    await ft.expectWeb(ft.getByTestId('antdpro-detail-basic-group-customer')).toContainText('客户信息');
    await ft.expectWeb(ft.getByTestId('antdpro-detail-basic-group-payment')).toContainText('结算信息');

    await ft.expectWeb(ft.getByTestId('antdpro-detail-basic-order-no')).toContainText('SO2026080100');
    await ft.expectWeb(ft.getByTestId('antdpro-detail-basic-customer')).toContainText('杭州云澈服饰有限公司');
    await ft.expectWeb(ft.getByTestId('antdpro-detail-basic-amount')).toContainText('¥');
    {
      const variant = await styleOfSelector(ft, '[data-testid="antdpro-detail-basic-amount"]', 'fontVariantNumeric');
      if (!variant.includes('tabular-nums')) throw new Error(`amount should render tabular-nums, got ${variant}`);
    }

    await shoot(ft, '06-detail-basic');
    await expectNoPageErrors(ft, 'antdpro-visual:06-detail-basic');
  }

  // ══ Case 07: detail-advanced — steps progress + tabs + approval actions ══
  await openPage(ft, 'antdpro-detail-advanced', 'AntD Pro 高级详情');
  {
    await ft.expectWeb(ft.getByTestId('antdpro-detail-advanced-title')).toContainText('订单详情');

    const steps = ft.getByTestId('antdpro-detail-steps');
    await ft.expectWeb(steps).toBeVisible();
    await ft.expectWeb(steps.locator('[data-slot="steps-item"]')).toHaveCount(4);
    await ft.expectWeb(steps).toHaveAttribute('data-current-index', '3');

    const tabs = ft.getByTestId('antdpro-detail-tabs');
    await ft.expectWeb(tabs.locator('[role="tab"]')).toHaveCount(3);
    await ft.expectWeb(tabs).toContainText('订单信息');

    await ft.expectWeb(ft.getByTestId('antdpro-detail-advanced-order-no')).toContainText('SO2026080100');
    await ft.expectWeb(ft.getByTestId('antdpro-detail-advanced-approver')).toContainText('周砚秋');

    await waitSemanticallyVisible(ft, 'antdpro-detail-approve-group', 10000);
    await waitSemanticallyVisible(ft, 'antdpro-approve-approve', 10000);
    await waitSemanticallyVisible(ft, 'antdpro-approve-reject', 10000);

    await shoot(ft, '07-detail-advanced');
    await expectNoPageErrors(ft, 'antdpro-visual:07-detail-advanced');
  }

  // ══ Case 08: dashboard — 4 KPI values + line/pie charts + Top10 table ══
  await openPage(ft, 'antdpro-dashboard', 'AntD Pro 数据看板');
  {
    await ft.expectWeb(ft.getByTestId('antdpro-dashboard-title')).toContainText('分析页');

    await ft.expectWeb(ft.getByTestId('antdpro-kpi-today-sales-value')).toContainText('11,800');
    await ft.expectWeb(ft.getByTestId('antdpro-kpi-month-sales-value')).toContainText('126,200');
    await ft.expectWeb(ft.getByTestId('antdpro-kpi-total-orders-value')).toContainText('36');
    await ft.expectWeb(ft.getByTestId('antdpro-kpi-pending-orders-value')).not.toContainText('undefined');

    await ft.expectWeb(ft.locator('[data-testid="antdpro-dashboard-trend-chart"] [data-slot="chart-canvas"]')).toBeVisible({ timeoutMs: 5_000 });
    await ft.expectWeb(ft.locator('[data-testid="antdpro-dashboard-channel-chart"] [data-slot="chart-canvas"]')).toBeVisible();

    const topTable = ft.getByTestId('antdpro-dashboard-top-table');
    await ft.expectWeb(topTable.locator('table tbody tr')).toHaveCount(10);
    await ft.expectWeb(topTable).toContainText('云雾绿茶礼盒');
    const rankPill = topTable.locator('.adp-top-rank-1');
    await ft.expectWeb(rankPill).toBeVisible();
    {
      const bg = await styleOfSelector(ft, '[data-testid="antdpro-dashboard-top-table"] .adp-top-rank-1', 'backgroundColor');
      if (!/22, 119, 255/.test(bg)) throw new Error(`rank-1 pill should render the adp primary rgb channel, got ${bg}`);
    }

    await shoot(ft, '08-dashboard');
    await expectNoPageErrors(ft, 'antdpro-visual:08-dashboard');
  }

  // ══ Case 09: result — success graphic + description + action group ══
  await openPage(ft, 'antdpro-result', 'AntD Pro 提交结果页');
  {
    await waitSemanticallyVisible(ft, 'antdpro-result-icon-wrap', 10000);
    await ft.expectWeb(ft.getByTestId('antdpro-result-success-title')).toContainText('订单提交成功');
    await ft.expectWeb(ft.getByTestId('antdpro-result-description')).toContainText('SO2026080136');

    await waitSemanticallyVisible(ft, 'antdpro-result-primary', 10000);
    await waitSemanticallyVisible(ft, 'antdpro-result-secondary', 10000);
    {
      const bg = await styleOfSelector(ft, '[data-testid="antdpro-result-primary"]', 'backgroundColor');
      if (!/22, 119, 255/.test(bg)) throw new Error(`result primary should render the adp primary rgb channel, got ${bg}`);
    }

    await shoot(ft, '09-result');
    await expectNoPageErrors(ft, 'antdpro-visual:09-result');
  }

  // ══ Case 10 (LAST — keyword filter persists in the session scope): list —
  // keyword no-match shows empty state; bulk delete disabled without selection ══
  await openPage(ft, 'antdpro-list', 'AntD Pro 订单列表');
  {
    // batch-bar（D1 原语，plan 516）空集渲染 null：未选择时整条批量栏（含批量删除）不渲染
    await ft.expectWeb(ft.getByTestId('antdpro-list-selection-count')).toBeHidden();
    await ft.expectWeb(ft.getByTestId('antdpro-list-bulk-delete')).toBeHidden();

    // adp-list-empty：关键字无匹配 → 空态（不报错；空态渲染为单行占位 tr）
    await ft.getByTestId('antdpro-query-keyword').locator('input').fill('绝对不存在的关键词');
    await ft.getByRole('button', { name: '搜索' }).click();
    const crud = ft.getByTestId('antdpro-list-crud');
    await ft.expectWeb(crud.locator('table tbody tr')).toHaveCount(1, { timeoutMs: 5_000 });
    await ft.expectWeb(crud).toContainText('暂无数据');
    await shoot(ft, '10-list-empty');
    // Case 10 surfaces the empty-submit noise family precedent only if the
    // host rejects the search — none expected here; keep the kernel gate.
    await expectNoPageErrors(ft, 'antdpro-visual:10-list-empty');
  }

  return { cases: 10 };
}
