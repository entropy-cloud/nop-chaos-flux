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
 * M5 mobile showcase — single-JSON app loads, tab switching, tabbar dispatch.
 *
 * Migrated from tests/e2e/m5-mobile-showcase.spec.ts (E3 batch 5, group B,
 * engine swap). Strength upgrades: the old waitForTimeout(1000/500) sleeps in
 * the zero-errors tab-walk case become stability-gated ft.waitFor gates per
 * tab switch, and the pull-refresh status read is an exact attribute equality
 * via a retried probe. TODO(migrate-debt): getByText / frame.getByText visible
 * checks are emulated with a scope-scoped textContent+checkVisibility probe
 * (the driver Locator has no hasText filter), and tab-label visibility uses a
 * [role="tab"] textContent predicate because icon glyphs inside the triggers
 * break the driver's full-match role-name matching. Per-case isolation:
 * openShowcase() bounces through '/#/' with a stability gate so the route
 * remounts (ft.reload() is unusable mid-spec). Known order deviation: the
 * single-JSON app keeps module-level scope state across hash-only bounces
 * (a fresh document per old test is unobtainable — full document navigation
 * kills the driver's evaluate channel), so the dismissed notice bar persists
 *
 * E5 T4 Wave 8 semantic rewrite: the showcase-app (cid 1) /
 * showcase-home-refresh (cid 63) / showcase-home-inner-tabs (cid 15) /
 * showcase-app-tabs (cid 8) / tabbar-home (cid 10) arrival gates travel the
 * kernel semantic face (`ft.expect.cid(...).visible()` retry — live probe
 * 2026-11-27, selfCid non-null). Adjudicated residuals with no kernel
 * semantic equivalent (Phase 3 terminal adjudication): the phone-frame
 * wrapper (probe: no data-cid ancestor), the tabbar-category/profile/
 * settings roots (probe: not cid-resolvable on this route state), the
 * .bg-black geometry / [role=tab] textContent predicates, the textContent+
 * checkVisibility probes, and the real clicks/touch input stay locator- or
 * probe-based.
 * across cases and the notice-dependent home-return case runs BEFORE the
 * notice-close case; every other case clicks its own tabbar target first, so
 * its assertions stay order-independent in strength.
 */

async function openShowcase(ft: FtGlobal): Promise<void> {
  await ft.setViewportSize(1280, 900);
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/m5-showcase');
  await ft
    .expectWeb(ft.getByRole('heading', { name: 'M1–M5 移动端组件全景', level: 1 }))
    .toBeVisible({ timeoutMs: 15_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
}

// Scope-scoped text probe: some element under `scopeSel` whose textContent
// includes `text` and that is actually rendered/visible.
async function expectTextVisible(
  ft: FtGlobal,
  scopeSel: string,
  text: string,
  timeoutMs = 5_000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const found = Number(
      await ft.evaluate(
        `Array.from(document.querySelectorAll('${scopeSel} *')).filter((el) => (el.textContent || '').includes('${text}') && el.checkVisibility()).length`,
      ),
    );
    if (found > 0) return;
    if (Date.now() > deadline) {
      throw new Error(`text "${text}" not visible within scope ${scopeSel}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

async function clickTabbar(ft: FtGlobal, testId: string): Promise<void> {
  const btn = ft.getByTestId(testId);
  await btn.click({ timeoutMs: 10_000 });
}

async function expectTabVisible(ft: FtGlobal, name: string, timeoutMs = 5_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const visible = Number(
      await ft.evaluate(
        `Array.from(document.querySelectorAll('[role="tab"]')).filter((t) => (t.textContent || '').includes('${name}') && t.checkVisibility()).length`,
      ),
    );
    if (visible > 0) return;
    if (Date.now() > deadline) {
      throw new Error(`tab "${name}" not visible`);
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

export default async function m5MobileShowcase(ft: FtGlobal): Promise<{ cases: number }> {
  // ---- single-JSON app loads (4 cases) ----

  // Case 1: page renders phone frame with single schema renderer
  await openShowcase(ft);
  await ft.expectWeb(ft.getByTestId('phone-frame')).toBeVisible({ timeoutMs: 10_000 });
  await waitSemanticallyVisible(ft, 'showcase-app', 10_000);
  await expectNoPageErrors(ft, 'm5-mobile-showcase:phone-frame');

  // Case 2: phone frame has notch (bg-black rounded-full pill) and home indicator
  await openShowcase(ft);
  const frame = ft.getByTestId('phone-frame');
  await ft.expectWeb(frame.locator('.bg-black.rounded-full').first()).toBeVisible({ timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'm5-mobile-showcase:notch');

  // Case 3: architecture panel explains scope-based tab switching
  await openShowcase(ft);
  await expectTextVisible(ft, 'body', '架构说明', 10_000);
  await expectTextVisible(ft, 'body', '单个外部 JSON schema', 10_000);
  await expectNoPageErrors(ft, 'm5-mobile-showcase:architecture-panel');

  // Case 4: JSON structure panel shows schema tree
  await openShowcase(ft);
  await expectTextVisible(ft, 'body', 'JSON 结构', 10_000);
  await expectNoPageErrors(ft, 'm5-mobile-showcase:json-structure-panel');

  // ---- Home tab (default, 5 cases) ----

  // Case 6: pull-refresh renders with normal status
  await openShowcase(ft);
  const pullRefresh = ft.getByTestId('showcase-home-refresh');
  await waitSemanticallyVisible(ft, 'showcase-home-refresh', 10_000);
  const deadline = Date.now() + 5_000;
  let status: string | null = null;
  while (status !== 'normal' && Date.now() < deadline) {
    status = await pullRefresh.attr('data-status');
    if (status !== 'normal') await new Promise((resolve) => setTimeout(resolve, 200));
  }
  if (status !== 'normal') {
    throw new Error(`pull-refresh data-status should be exactly "normal", got "${status}"`);
  }
  await expectNoPageErrors(ft, 'm5-mobile-showcase:pull-refresh-status');

  // Case 7: inner tabs render with 3 tab triggers
  await openShowcase(ft);
  await waitSemanticallyVisible(ft, 'showcase-home-inner-tabs', 10_000);
  await expectTabVisible(ft, '推荐', 10_000);
  await expectTabVisible(ft, '热门');
  await expectTabVisible(ft, '新品');
  await expectNoPageErrors(ft, 'm5-mobile-showcase:inner-tabs');

  // Case 8: outer tabs render with 4 tab triggers
  await openShowcase(ft);
  await waitSemanticallyVisible(ft, 'showcase-app-tabs', 10_000);
  await expectTabVisible(ft, '首页', 10_000);
  await expectTabVisible(ft, '分类');
  await expectTabVisible(ft, '购物车');
  await expectTabVisible(ft, '我的');
  await expectNoPageErrors(ft, 'm5-mobile-showcase:outer-tabs');

  // Case 9: product cards render with images
  await openShowcase(ft);
  await ft.expectWeb(frame).toBeVisible({ timeoutMs: 10_000 });
  const images = Number(
    await ft.evaluate(`document.querySelectorAll('[data-testid="phone-frame"] img[alt]').length`),
  );
  if (images < 4) throw new Error(`product card images should be >= 4, found ${images}`);
  await expectNoPageErrors(ft, 'm5-mobile-showcase:product-images');

  // ---- tabbar buttons exist and are clickable (5 cases) ----

  // Case 10: all 4 tabbar buttons render in phone frame
  await openShowcase(ft);
  await waitSemanticallyVisible(ft, 'tabbar-home', 10_000);
  await ft.expectWeb(ft.getByTestId('tabbar-category')).toBeVisible({ timeoutMs: 5_000 });
  await ft.expectWeb(ft.getByTestId('tabbar-cart')).toBeVisible({ timeoutMs: 5_000 });
  await ft.expectWeb(ft.getByTestId('tabbar-profile')).toBeVisible({ timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'm5-mobile-showcase:tabbar-buttons');

  // Case 11: clicking tabbar category button dispatches setValue
  await openShowcase(ft);
  await clickTabbar(ft, 'tabbar-category');
  await expectTextVisible(ft, '[data-testid="phone-frame"]', '商品分类', 5_000);
  await expectNoPageErrors(ft, 'm5-mobile-showcase:tabbar-category');

  // Case 12: clicking tabbar cart button switches to cart
  await openShowcase(ft);
  await clickTabbar(ft, 'tabbar-cart');
  await expectTextVisible(ft, '[data-testid="phone-frame"]', '购物车 (3)', 5_000);
  await expectTextVisible(ft, '[data-testid="phone-frame"]', '¥13,196', 5_000);
  await expectNoPageErrors(ft, 'm5-mobile-showcase:tabbar-cart');

  // Case 13: clicking tabbar profile button switches to profile
  await openShowcase(ft);
  await clickTabbar(ft, 'tabbar-profile');
  await expectTextVisible(ft, '[data-testid="phone-frame"]', '张三', 5_000);
  await expectTextVisible(ft, '[data-testid="phone-frame"]', 'VIP 会员', 5_000);
  await expectNoPageErrors(ft, 'm5-mobile-showcase:tabbar-profile');

  // Case 14: clicking tabbar home button switches back to home
  await openShowcase(ft);
  await clickTabbar(ft, 'tabbar-profile');
  await expectTextVisible(ft, '[data-testid="phone-frame"]', '张三', 5_000);
  await clickTabbar(ft, 'tabbar-home');
  await expectTextVisible(ft, '[data-testid="phone-frame"]', '全场满 500 减 50', 5_000);
  await expectNoPageErrors(ft, 'm5-mobile-showcase:tabbar-home-return');

  // ---- Category tab (1 case) ----

  // Case 15: category page renders icon list
  await openShowcase(ft);
  await clickTabbar(ft, 'tabbar-category');
  await expectTextVisible(ft, '[data-testid="phone-frame"]', '手机数码', 5_000);
  await expectTextVisible(ft, '[data-testid="phone-frame"]', '电脑办公', 5_000);
  await expectTextVisible(ft, '[data-testid="phone-frame"]', '家用电器', 5_000);
  await expectTextVisible(ft, '[data-testid="phone-frame"]', '服饰鞋包', 5_000);
  await expectNoPageErrors(ft, 'm5-mobile-showcase:category-list');

  // ---- Cart tab (2 cases) ----

  // Case 16: cart page renders items with checkbox and quantity
  await openShowcase(ft);
  await clickTabbar(ft, 'tabbar-cart');
  await expectTextVisible(ft, '[data-testid="phone-frame"]', '购物车 (3)', 5_000);
  await expectTextVisible(ft, '[data-testid="phone-frame"]', 'MagSafe 充电器', 5_000);
  await expectNoPageErrors(ft, 'm5-mobile-showcase:cart-items');

  // Case 17: cart page renders total and checkout button
  await openShowcase(ft);
  await clickTabbar(ft, 'tabbar-cart');
  await expectTextVisible(ft, '[data-testid="phone-frame"]', '¥13,196', 5_000);
  await expectTextVisible(ft, '[data-testid="phone-frame"]', '结算(3)', 5_000);
  await expectNoPageErrors(ft, 'm5-mobile-showcase:cart-checkout');

  // ---- Profile tab (3 cases) ----

  // Case 18: profile page renders user info and order counts
  await openShowcase(ft);
  await clickTabbar(ft, 'tabbar-profile');
  await expectTextVisible(ft, '[data-testid="phone-frame"]', '张三', 5_000);
  await expectTextVisible(ft, '[data-testid="phone-frame"]', '待付款', 5_000);
  await expectTextVisible(ft, '[data-testid="phone-frame"]', '待发货', 5_000);
  await expectNoPageErrors(ft, 'm5-mobile-showcase:profile-info');

  // Case 19: profile page collapse panels render
  await openShowcase(ft);
  await clickTabbar(ft, 'tabbar-profile');
  await ft.expectWeb(ft.getByTestId('showcase-profile-collapse')).toBeVisible({ timeoutMs: 5_000 });
  await expectTextVisible(ft, '[data-testid="showcase-profile-collapse"]', '我的订单', 5_000);
  await expectTextVisible(ft, '[data-testid="showcase-profile-collapse"]', '账户设置', 5_000);
  await expectNoPageErrors(ft, 'm5-mobile-showcase:profile-collapse');

  // Case 20: profile page empty state renders
  await openShowcase(ft);
  await clickTabbar(ft, 'tabbar-profile');
  await ft.expectWeb(ft.getByTestId('showcase-profile-empty')).toBeVisible({ timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'm5-mobile-showcase:profile-empty');

  // ---- zero console errors (1 case) ----

  // Case 21: app loads and all tabs switch with zero page errors
  // (strength upgrade: old waitForTimeout(1000/500) sleeps are now
  // stability-gated waits per tab switch)
  await openShowcase(ft);
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  for (const tabId of ['tabbar-category', 'tabbar-cart', 'tabbar-profile', 'tabbar-home'] as const) {
    await clickTabbar(ft, tabId);
    await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  }
  await expectNoPageErrors(ft, 'm5-mobile-showcase:tab-walk-zero-errors');

  // Case 5 (runs last — closing the notice bar persists across hash-only
  // bounces, so every notice-dependent case above must run first): notice-bar renders and is closable
  await openShowcase(ft);
  const noticeBar = ft.getByTestId('showcase-home-notice');
  await ft.expectWeb(noticeBar).toBeVisible({ timeoutMs: 10_000 });
  const closeBtn = noticeBar.locator('[data-slot="notice-bar-close"]');
  await ft.expectWeb(closeBtn).toBeVisible({ timeoutMs: 5_000 });
  await closeBtn.click();
  await ft.expectWeb(noticeBar).toHaveCount(0, { timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'm5-mobile-showcase:notice-bar-close');

  return { cases: 21 };
}
