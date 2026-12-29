import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * Registered adjudication (docs/testing/e2e-baseline-ledger.md 2026-12-29,
 * F1 target-binding follow-up of P1-MA9.2-001): the stripe payments table's
 * row-level `component:refresh` action carries compile-time target typing
 * metadata loss for nested args-body sub-compiles (`unvalidated-component-target`
 * warning surfaced as schema-error console.error). Adjudicated as ledger debt —
 * do NOT fix here; only this exact message family is ignored, everything else
 * still fails the zero-console gate.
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
 * 金融数据面板复刻页初屏结构测试（plan 2026-08-30-0953-2 P7a）。
 *
 * Migrated from tests/e2e/stripe-replica-visual.spec.ts (E3 Wave 12
 * visual/replica family). All 5 old test() blocks ported 1:1 (assertion
 * strength kept). 覆盖 stripe-payments 单页：分组导航 shell + 筛选 chip 条 +
 * 高密度交易表格 + 交易明细抽屉 + 导出模态 + 图表卡区 + overlay walkthrough。
 * pass/fail 全部程序化断言；截图仅人审佐证——kernel ft.screenshot（诊断
 * 产物）替代文件截图。
 *
 * Engine adaptations: locator.evaluate / evaluateAll → whole-page
 * ft.evaluate probes (TODO(migrate-debt): no locator.evaluate — computed
 * style / token reads run as document-scoped evaluate strings); the 10-pill
 * distinct-bg set is collected via one evaluate probe returning an array;
 * networkidle + waitForTimeout(800) → stability wait + settle.
 *
 * Upgrade points: kernel white-box expectNoPageErrors per case; pill ladder
 * proof keeps the two-pairs-different-color semantics (set size >= 4) plus
 * the non-transparent first pill.
  *
 * E5 T4 Wave 12 semantic rewrite: the stripe-daterange-lastmonth / export-trigger / chip-status-remove / chip-amount-remove / sort-amount / sort-date / density-compact / density-default / density-relaxed / kpi-row / chip-status arrival gate(s) travel the
 * kernel semantic face (`ft.expect.cid('<testid>').visible()` retry — live probe 2026-11-28,
 * selfCid 56-120 (probes 2026-11-28)). Adjudicated residuals with no kernel semantic equivalent (Phase 3 terminal
 * adjudication): the search/export/widget dialogs and payment-drawer conditional-mount gates (probe at-rest not found — honest leave), the cell .first() chains, and the ux-visual screenshot face stay locator- or probe-based.
*/

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openPage(ft: FtGlobal, pageId: string, label: string): Promise<void> {
  await ft.setViewportSize(1440, 900);
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto(`/#/complex-pages/${pageId}`);
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText(label, { timeoutMs: 15_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 }).catch(() => undefined);
  await sleep(800);
}

async function styleOfSelector(ft: FtGlobal, selector: string, prop: string): Promise<string> {
  return ft.evaluate<string>(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return '__missing__';
    return getComputedStyle(el).${prop};
  })()`);
}

/** Diagnostic evidence only (never an assertion). */
async function shoot(ft: FtGlobal, label: string): Promise<void> {
  await ft.screenshot({ tag: `stripe-replica-visual:${label}` }).catch(() => undefined);
}

export default async function stripeReplicaVisual(ft: FtGlobal): Promise<{ cases: number }> {
  // ══ Case 01: nav shell + filter bar + high-density table from mock +
  // pill ladder + tokens + density ══
  await openPage(ft, 'stripe-payments', '金融数据面板 · 支付流水');
  {
    const nav = ft.getByTestId('stripe-nav');
    await ft.expectWeb(nav).toBeVisible();
    await ft.expectWeb(ft.getByTestId('stripe-nav-group-overview')).toContainText('总览');
    await ft.expectWeb(ft.getByTestId('stripe-nav-group-shortcuts')).toContainText('快捷入口');
    await ft.expectWeb(ft.getByTestId('stripe-nav-group-recent')).toContainText('最近');
    await ft.expectWeb(ft.getByTestId('stripe-nav-group-products')).toContainText('产品');
    await ft.expectWeb(ft.getByTestId('stripe-nav-transactions')).toContainText('交易');
    await ft.expectWeb(ft.getByTestId('stripe-nav-more')).toContainText('更多');
    {
      // blurple 选中态样本（「交易」项）
      const color = await styleOfSelector(ft, '[data-testid="stripe-nav-transactions"]', 'color');
      if (color !== 'rgb(99, 91, 255)') throw new Error(`active nav item color should be rgb(99, 91, 255), got ${color}`);
    }
    await ft.expectWeb(ft.getByTestId('stripe-nav-note')).toContainText('零动作');

    await ft.expectWeb(ft.getByTestId('stripe-page-title')).toContainText('交易');
    await waitSemanticallyVisible(ft, 'stripe-daterange-lastmonth', 10000);
    await ft.expectWeb(ft.getByTestId('stripe-daterange-lastmonth')).toContainText('上月');
    await ft.expectWeb(ft.getByTestId('stripe-daterange-custom')).toContainText('自定义');
    await ft.expectWeb(ft.getByTestId('stripe-search')).toContainText('搜索');
    await waitSemanticallyVisible(ft, 'stripe-export-trigger', 10000);

    await ft.expectWeb(ft.getByTestId('stripe-chip-status')).toContainText('已成功');
    await ft.expectWeb(ft.getByTestId('stripe-chip-amount')).toContainText('金额');
    await waitSemanticallyVisible(ft, 'stripe-chip-status-remove', 10000);
    await waitSemanticallyVisible(ft, 'stripe-chip-amount-remove', 10000);
    await ft.expectWeb(ft.getByTestId('stripe-filter-button')).toContainText('筛选');

    for (const head of ['金额', '日期', '状态', '客户', '支付方式', '风险']) {
      await ft.expectWeb(ft.getByTestId('stripe-table')).toContainText(head);
    }
    await waitSemanticallyVisible(ft, 'stripe-sort-amount', 10000);
    await waitSemanticallyVisible(ft, 'stripe-sort-date', 10000);
    await ft.expectWeb(ft.getByTestId('stripe-sort-note')).toContainText('I4');

    const amounts = ft.getByTestId('stripe-cell-amount');
    await ft.expectWeb(amounts.first()).toBeVisible();
    await ft.expectWeb(amounts.first()).toHaveText('CN¥18.00');
    {
      const amountCount = await amounts.count();
      if (amountCount !== 10) throw new Error(`first page should render 10 amount cells, got ${amountCount}`);
    }
    await ft.expectWeb(ft.getByTestId('stripe-cell-date').first()).toContainText('8月');
    await ft.expectWeb(ft.getByTestId('stripe-cell-method').first()).toContainText('••••');

    // 状态 pill 四语义色阶对：首页 10 行四语义齐现，bg 色两两不同（色阶对可辨识）
    {
      const bgs = await ft.evaluate<string[]>(`(() => {
        const els = Array.from(document.querySelectorAll('[data-testid="stripe-cell-status"]')).slice(0, 10);
        return els.map(function (el) { return getComputedStyle(el).backgroundColor; });
      })()`);
      if (bgs.length !== 10) throw new Error(`10 status pills expected, got ${bgs.length}`);
      const distinct = new Set(bgs);
      if (distinct.size < 4) throw new Error(`pill ladder needs >= 4 distinct bg colors, got ${distinct.size}`);
      if (bgs[0] === 'rgba(0, 0, 0, 0)') throw new Error('first pill bg must not be transparent');
    }

    {
      const variant = await styleOfSelector(ft, '[data-testid="stripe-cell-amount"]', 'fontVariantNumeric');
      if (!variant.includes('tabular-nums')) throw new Error(`amount column should render tabular-nums, got ${variant}`);
      const align = await styleOfSelector(ft, '[data-testid="stripe-cell-amount"]', 'textAlign');
      if (align !== 'right') throw new Error(`amount column must be right-aligned, got ${align}`);
      const rowHeight = await styleOfSelector(ft, '[data-testid="stripe-table"] tbody [data-slot="table-row"]', 'height');
      const px = parseInt(rowHeight, 10);
      if (px < 38 || px > 42) throw new Error(`default row density should be ~40px (38-42), got ${rowHeight}`);
    }

    {
      const blue = await ft.evaluate<string>(`getComputedStyle(document.querySelector('[data-testid="stripe-payments-page"]')).getPropertyValue('--st-blue').trim()`);
      if (blue !== '#635bff') throw new Error(`--st-blue should resolve to #635bff, got ${blue}`);
      const rowDefault = await ft.evaluate<string>(`getComputedStyle(document.querySelector('[data-testid="stripe-payments-page"]')).getPropertyValue('--st-row-default').trim()`);
      if (rowDefault !== '40px') throw new Error(`--st-row-default should resolve to 40px, got ${rowDefault}`);
    }

    await ft.expectWeb(ft.getByTestId('stripe-no-batch-note')).toContainText('无批量');
    await waitSemanticallyVisible(ft, 'stripe-density-compact', 10000);
    await waitSemanticallyVisible(ft, 'stripe-density-default', 10000);
    await waitSemanticallyVisible(ft, 'stripe-density-relaxed', 10000);

    {
      const replicaText = await ft.getByTestId('stripe-payments-page').text();
      if (replicaText.includes('Stripe')) throw new Error('replica subtree must not contain the "Stripe" brand name');
    }
    await shoot(ft, '01-payments-list');
    await expectNoPageErrors(ft, 'stripe-visual:01-payments-list');
  }

  // ══ Case 02: detail drawer — summary/timeline/metadata sections from
  // record endpoint ══
  await openPage(ft, 'stripe-payments', '金融数据面板 · 支付流水');
  {
    await ft.getByTestId('stripe-row-open').first().click();
    const drawer = ft.getByTestId('stripe-payment-drawer');
    await ft.expectWeb(drawer).toBeVisible();

    await ft.expectWeb(ft.getByTestId('stripe-detail-amount')).toHaveText('CN¥18.00');
    await ft.expectWeb(ft.getByTestId('stripe-detail-status')).toContainText('已成功');
    {
      const pillBg = await styleOfSelector(ft, '[data-testid="stripe-detail-status"]', 'backgroundColor');
      if (pillBg === 'rgba(0, 0, 0, 0)') throw new Error('detail status pill bg must not be transparent');
    }
    await ft.expectWeb(ft.getByTestId('stripe-detail-description')).toContainText('年度会员订阅');

    await ft.expectWeb(ft.getByTestId('stripe-detail-row-method')).toContainText('••••');
    await ft.expectWeb(ft.getByTestId('stripe-detail-risk-chip')).toContainText('正常');
    await ft.expectWeb(ft.getByTestId('stripe-detail-refund')).toContainText('退款');
    await ft.expectWeb(ft.getByTestId('stripe-detail-recapture')).toContainText('再次收款');
    await ft.expectWeb(ft.getByTestId('stripe-detail-actions-note')).toContainText('零生效');

    await ft.expectWeb(ft.getByTestId('stripe-detail-expr-value')).toHaveText('CN¥18.00');

    const timeline = ft.getByTestId('stripe-detail-timeline');
    await ft.expectWeb(timeline.first()).toBeVisible();
    {
      const timelineCount = await timeline.count();
      if (timelineCount !== 3) throw new Error(`成功 timeline should carry 3 events, got ${timelineCount}`);
    }
    await ft.expectWeb(ft.getByTestId('stripe-detail-timeline-label').first()).toContainText('交易创建');
    {
      const metaCount = await ft.getByTestId('stripe-detail-metadata').count();
      if (metaCount !== 4) throw new Error(`metadata loop should render 4 rows, got ${metaCount}`);
    }

    await ft.keyboard.press('Escape');
    await ft.expectWeb(drawer).toBeHidden();
    await shoot(ft, '02-payment-drawer');
    await expectNoPageErrors(ft, 'stripe-visual:02-payment-drawer');
  }

  // ══ Case 03: export dialog — timezone/range/column checks static shape ══
  await openPage(ft, 'stripe-payments', '金融数据面板 · 支付流水');
  {
    await ft.getByTestId('stripe-export-trigger').click();
    const dialog = ft.getByTestId('stripe-export-dialog');
    await ft.expectWeb(dialog).toBeVisible();
    await ft.expectWeb(ft.getByTestId('stripe-export-timezone')).toContainText('账户时区');
    await ft.expectWeb(ft.getByTestId('stripe-export-range')).toContainText('上月');
    {
      const checks = await ft.getByTestId('stripe-export-columns').locator('.st-check').count();
      if (checks !== 5) throw new Error(`export dialog should list 5 column checks, got ${checks}`);
    }
    await ft.expectWeb(ft.getByTestId('stripe-export-col-amount')).toContainText('金额');
    await ft.expectWeb(ft.getByTestId('stripe-export-confirm')).toContainText('导出');
    await ft.expectWeb(ft.getByTestId('stripe-export-note')).toContainText('P7b');

    await ft.keyboard.press('Escape');
    await ft.expectWeb(dialog).toBeHidden();
    await shoot(ft, '03-export-dialog');
    await expectNoPageErrors(ft, 'stripe-visual:03-export-dialog');
  }

  // ══ Case 04: chart area — KPI from mock + net-volume curve + widget dialog
  // + density ladder measured ══
  await openPage(ft, 'stripe-payments', '金融数据面板 · 支付流水');
  {
    await waitSemanticallyVisible(ft, 'stripe-kpi-row', 10000);
    await ft.expectWeb(ft.getByTestId('stripe-kpi-netvolume-value')).toHaveText('CN¥486,210.75');
    await ft.expectWeb(ft.getByTestId('stripe-kpi-netvolume-delta')).toContainText('+12.4%');
    await ft.expectWeb(ft.getByTestId('stripe-kpi-charges-value')).toHaveText('1,286');
    await ft.expectWeb(ft.getByTestId('stripe-kpi-charges-delta')).toContainText('+8.2%');
    await ft.expectWeb(ft.getByTestId('stripe-kpi-avg-value')).toHaveText('CN¥378.15');
    await ft.expectWeb(ft.getByTestId('stripe-kpi-refunds-value')).toHaveText('CN¥12,930.00');

    const chart = ft.getByTestId('stripe-netvolume-chart');
    await ft.expectWeb(chart).toBeVisible();
    {
      const svgCount = await chart.locator('svg').count();
      if (svgCount < 1) throw new Error('net-volume curve should render an svg');
      const lines = await chart.locator('svg .recharts-line').count();
      if (lines < 2) throw new Error(`net-volume curve should render 2 series lines, got ${lines}`);
    }
    await ft.expectWeb(chart).toContainText('本期');
    await ft.expectWeb(chart).toContainText('上期');

    await ft.getByTestId('stripe-widget-trigger').click();
    const widgetDialog = ft.getByTestId('stripe-widget-dialog');
    await ft.expectWeb(widgetDialog).toBeVisible();
    {
      const checks = await ft.getByTestId('stripe-widget-list').locator('.st-check').count();
      if (checks !== 6) throw new Error(`widget dialog should list 6 checks, got ${checks}`);
    }
    await ft.expectWeb(ft.getByTestId('stripe-widget-item-netvolume')).toContainText('净额走势');
    await ft.expectWeb(ft.getByTestId('stripe-widget-item-payouts')).toContainText('入账记录');
    await ft.expectWeb(ft.getByTestId('stripe-widget-apply')).toContainText('Apply');
    await ft.expectWeb(ft.getByTestId('stripe-widget-edit')).toContainText('Edit');
    await ft.expectWeb(ft.getByTestId('stripe-widget-note')).toContainText('P7b');
    await ft.keyboard.press('Escape');
    await ft.expectWeb(widgetDialog).toBeHidden();

    const tierPx: Record<string, number> = { compact: 32, default: 40, relaxed: 48 };
    for (const [tier, px] of Object.entries(tierPx)) {
      const sample = ft.getByTestId(`stripe-density-${tier}`);
      await ft.expectWeb(sample).toBeVisible();
      const height = await styleOfSelector(ft, `[data-testid="stripe-density-${tier}"]`, 'height');
      if (Math.abs(parseInt(height, 10) - px) > 2) {
        throw new Error(`density ${tier} sample should be ${px}±2px, got ${height}`);
      }
    }
    await ft.expectWeb(ft.getByTestId('stripe-density-note')).toContainText('G-E');
    await shoot(ft, '04-chart-area');
    await expectNoPageErrors(ft, 'stripe-visual:04-chart-area');
  }

  // ══ Case 05: overlay walkthrough — chips → date range → search → export →
  // widget → drawer, list zero regression ══
  await openPage(ft, 'stripe-payments', '金融数据面板 · 支付流水');
  {
    await waitSemanticallyVisible(ft, 'stripe-chip-status', 10000);
    await ft.getByTestId('stripe-chip-status-remove').click();
    await ft.getByTestId('stripe-daterange-lastmonth').click();
    await ft.getByTestId('stripe-search').click();
    await ft.expectWeb(ft.getByTestId('stripe-search-dialog')).toBeVisible();
    await ft.keyboard.press('Escape');
    await ft.expectWeb(ft.getByTestId('stripe-search-dialog')).toBeHidden();

    await ft.getByTestId('stripe-export-trigger').click();
    await ft.expectWeb(ft.getByTestId('stripe-export-dialog')).toBeVisible();
    await ft.keyboard.press('Escape');
    await ft.expectWeb(ft.getByTestId('stripe-export-dialog')).toBeHidden();

    await ft.getByTestId('stripe-widget-trigger').click();
    await ft.expectWeb(ft.getByTestId('stripe-widget-dialog')).toBeVisible();
    await ft.keyboard.press('Escape');
    await ft.expectWeb(ft.getByTestId('stripe-widget-dialog')).toBeHidden();

    await ft.getByTestId('stripe-row-open').first().click();
    await ft.expectWeb(ft.getByTestId('stripe-payment-drawer')).toBeVisible();
    await ft.expectWeb(ft.getByTestId('stripe-detail-amount')).toHaveText('CN¥18.00');
    await ft.keyboard.press('Escape');
    await ft.expectWeb(ft.getByTestId('stripe-payment-drawer')).toBeHidden();

    await ft.expectWeb(ft.getByTestId('stripe-cell-amount').first()).toHaveText('CN¥18.00');
    {
      const amountCount = await ft.getByTestId('stripe-cell-amount').count();
      if (amountCount !== 10) throw new Error(`post-walkthrough list must keep 10 rows, got ${amountCount}`);
      const statusCount = await ft.getByTestId('stripe-cell-status').count();
      if (statusCount !== 10) throw new Error(`post-walkthrough list must keep 10 status pills, got ${statusCount}`);
    }
    await expectNoPageErrors(ft, 'stripe-visual:05-walkthrough');
  }

  return { cases: 5 };
}
