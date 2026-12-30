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
 * S1 商城商品 SKU 选择页 focused e2e (plan 812 — D4 §5 S1 断言清单 + focus ①-③).
 * Migrated from tests/e2e/replication-mall-sku-picker.spec.ts (E3 Wave 14,
 * touch capability batch). All 12 old cases ported 1:1 (assertion strength
 * kept).
 *
 * Capability mapping (Wave 14):
 * - `test.use({ hasTouch: true })` + CDP `Input.dispatchTouchEvent` helpers
 *   (dragTouchReplication) → `ft.touchscreen.drag/tap` (real TouchEvents, same
 *   Input.dispatchTouchEvent channel). The floating-panel owns touch gestures,
 *   so the touch channel is the faithful translation.
 * - `seedReplicationCounters` (addInitScript) → post-boot `ft.evaluate` ensure
 *   (both mocks read the hooks global lazily per request — verified in
 *   mock-backend-repl-mall.ts, so no factory-time seeding bounce is needed).
 * - `page.reload()` (交互③) → '/#/' bounce + re-goto: the re-mount refetches
 *   goodsDetail through the re-created fetcher branch, reading the advanced
 *   sessionStorage clock offset (same D6 MIN-3 propagation path). sessionStorage
 *   survives the bounce; window globals (counters/hooks) survive too.
 *
 * Session-shape adaptation (single-document run): every case starts with a
 * '/#/' bounce, which unmounts the showcase env and RESETS the mock session
 * (mall closure baseline / counters seed) while window globals survive —
 * matching the old fresh-context-per-test semantics. Counters therefore
 * accumulate across cases: all endpoint assertions use before-snapshot deltas
 * (交互③'s old counter-reset-via-reload note becomes a delta gate, which is
 * strictly stronger). Sonner toasts outlive remounts — each case waits for
 * leftover toasts to dismiss. The persisted flash-sale clock advance is
 * cleared on every open except 交互③'s re-entry (old spec had fresh
 * sessionStorage per test).
 *
 * Upgrade points: (1) openS1 adds a kernel stability gate after mount (old
 * spec relied on fixed waits); (2) all endpoint counters use before-snapshot
 * delta gates (old atLeast:1 could be satisfied by earlier segments after
 * reload); (3) every case ends with the kernel white-box expectNoPageErrors
 * gate against the kernel-tracked error feed.
 *
 * TODO(migrate-debt) count: 7 — (a) locator.evaluate → whole-page ft.evaluate
 * probes (computed styles ×3: price font-size, line-through, countdown-free);
 * (b) getByText → body innerText probes (toast/text assertions ×3 families);
 * (c) click({force:true}) → raw coordinate mouse click (focus① panel entry —
 * driver has no force option; the bounded Tab fallback carries the assertion).
  *
 * E5 T4 Wave 12 semantic rewrite: the mall-sku-picker-countdown / seckill-progress / session-switch arrival gate(s) travel the
 * kernel semantic face (`ft.expect.cid('<testid>').visible()` retry — live probe 2026-11-28,
 * selfCid 15 / 16 / 17). Adjudicated residuals with no kernel semantic equivalent (Phase 3 terminal
 * adjudication): the feed-title .first() gate (repeated testid — bare-cid conversion is a strength downgrade), the sku-card internals, and the evaluate probe reads stay locator- or probe-based.
*/

const COUNTERS_KEY = '__replMallCalls';
const HOOKS_KEY = '__replMallTestHooks';
const CLOCK_OFFSET_KEY = '__replMallClockAdvance';

const PANEL = '[data-testid="mall-sku-picker-panel"]';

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
  const live = await ft.evaluate<Record<string, number>>(`window[${JSON.stringify(COUNTERS_KEY)}] ?? {}`);
  return JSON.parse(JSON.stringify(live)) as Record<string, number>;
}

async function callCount(ft: FtGlobal, endpoint: string): Promise<number> {
  return (await readCalls(ft))[endpoint] ?? 0;
}

/** Delta gate: counter must reach `atLeast` (usually a before-snapshot + n). */
async function expectEndpointCall(ft: FtGlobal, endpoint: string, atLeast: number): Promise<void> {
  await retryEvaluate<number>(
    ft,
    `(window[${JSON.stringify(COUNTERS_KEY)}] ?? {})[${JSON.stringify(endpoint)}] ?? 0`,
    (value) => value >= atLeast,
    10_000,
    `${endpoint} >= ${atLeast}`,
  );
}

async function waitForBodyText(ft: FtGlobal, needle: string, timeoutMs = 10_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const text = await ft.evaluate<string>('document.body.innerText');
    if (text.includes(needle)) return;
    await sleep(100);
  }
  throw new Error(`body text "${needle}" not visible within ${timeoutMs}ms`);
}

/** Playwright toContainText normalizes whitespace; the driver matcher does
 * not — money strings render as "¥\\n3799\\n.00" across styled spans, so
 * compare against whitespace-stripped textContent. TODO(migrate-debt). */
async function expectTextNormalized(ft: FtGlobal, selector: string, needle: string, timeoutMs = 10_000): Promise<void> {
  await retryEvaluate<string>(
    ft,
    `(document.querySelector(${JSON.stringify(selector)})?.textContent ?? '').replace(/\\s+/g, '')`,
    (text) => text.includes(needle.replace(/\s+/g, '')),
    timeoutMs,
    `${selector} contains ${needle}`,
  );
}

async function countOf(ft: FtGlobal, selector: string): Promise<number> {
  return ft.evaluate<number>(`document.querySelectorAll(${JSON.stringify(selector)}).length`);
}

async function waitForCount(ft: FtGlobal, selector: string, expected: number, timeoutMs = 10_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let last = -1;
  while (Date.now() < deadline) {
    last = await countOf(ft, selector);
    if (last === expected) return;
    await sleep(100);
  }
  throw new Error(`count mismatch for ${selector}: expected ${expected}, last ${last}`);
}

/** hasText-filter click replacement: click the smallest visible element whose
 * text carries the needle inside the container (real mouse events bubble to
 * the handler owner). */
async function clickByText(ft: FtGlobal, containerSelector: string, needle: string, timeoutMs = 10_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (true) {
    const rect = await ft.evaluate<{ x: number; y: number } | null>(`(() => {
      let best = null;
      const pools = document.querySelectorAll(${JSON.stringify(containerSelector)});
      for (const pool of pools) {
        const walker = document.createTreeWalker(pool, NodeFilter.SHOW_ELEMENT);
        let node = pool;
        while (node) {
          if ((node.textContent ?? '').includes(${JSON.stringify(needle)})) {
            const r = node.getBoundingClientRect();
            if (r.width > 0 && r.height > 0 && (!best || r.width * r.height < best.area)) {
              best = { x: r.x + r.width / 2, y: r.y + r.height / 2, area: r.width * r.height };
            }
          }
          node = walker.nextNode();
        }
      }
      return best ? { x: best.x, y: best.y } : null;
    })()`);
    if (rect) {
      await ft.mouse.click(rect.x, rect.y);
      return;
    }
    if (Date.now() >= deadline) throw new Error(`clickByText: no visible element matching "${needle}" inside ${containerSelector}`);
    await sleep(100);
  }
}

/** Sonner toasts are document-global — drain leftovers so per-case toast
 * assertions stay scoped to their own case. */
async function waitToastsDrained(ft: FtGlobal): Promise<void> {
  await retryEvaluate<number>(
    ft,
    `document.querySelectorAll('[data-sonner-toast]').length`,
    (count) => count === 0,
    9_000,
    'leftover toasts dismissed',
  ).catch(() => {});
}

/** Fresh-session case opener: '/#/' bounce resets the mock session (closure
 * state) while window globals (counters/hooks) survive; the persisted
 * flash-sale clock advance is cleared unless `keepClockAdvance`. */
async function openS1(ft: FtGlobal, options?: { keepClockAdvance?: boolean }): Promise<void> {
  await ft.setViewportSize(1280, 1080);
  await ft.goto('/#/');
  // unmount-poll isolation (rulebook): the bounce must actually unmount the
  // page before the next mount, or the mock session leaks across cases.
  await retryEvaluate<number>(
    ft,
    `document.querySelectorAll('[data-testid="mall-sku-picker-root"]').length`,
    (count) => count === 0,
    10_000,
    'mall page unmounted during bounce',
  );
  await ft.evaluate(`(() => {
    window[${JSON.stringify(COUNTERS_KEY)}] = window[${JSON.stringify(COUNTERS_KEY)}] ?? {};
    window[${JSON.stringify(HOOKS_KEY)}] = window[${JSON.stringify(HOOKS_KEY)}] ?? {};
    if (!${options?.keepClockAdvance ? 'true' : 'false'}) window.sessionStorage.removeItem(${JSON.stringify(CLOCK_OFFSET_KEY)});
    return true;
  })()`);
  await ft.goto('/#/complex-pages/mall-sku-picker');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 });
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('商城商品 SKU 选择页', { timeoutMs: 30_000 });
  // goodsDetail + flashSaleSession + first feed window settled.
  await ft.expectWeb(ft.locator('[data-testid="mall-sku-picker-feed-image"]').first()).toBeVisible({ timeoutMs: 30_000 });
  await waitToastsDrained(ft);
}

/** buildMallSkuMatrix wire facts (price 3999+n*100, stock 20-n; sku-006 白512G sold out). */
const SKU_FACTS: Record<string, { price: number; stock: number }> = {
  'sku-001': { price: 4099, stock: 19 },
  'sku-002': { price: 4199, stock: 18 },
  'sku-003': { price: 4299, stock: 17 },
  'sku-004': { price: 4399, stock: 16 },
  'sku-005': { price: 4499, stock: 15 },
  'sku-006': { price: 4599, stock: 0 },
  'sku-007': { price: 4699, stock: 13 },
  'sku-008': { price: 4799, stock: 12 },
  'sku-009': { price: 4899, stock: 11 },
};

/** U9 后 polish（plan 855 交互裁决，语义不弱化）：规格选择器为
 * button-group-select 芯片。点击芯片直至其被选中（确定性）。 */
async function clickSpecChip(ft: FtGlobal, groupTid: string, label: string): Promise<void> {
  await clickByText(ft, `[data-testid="${groupTid}"]`, label);
  await retryEvaluate<boolean>(
    ft,
    `(() => {
      const chips = document.querySelectorAll('[data-testid="${groupTid}"] [data-slot="button-group-select-item"]');
      return Array.from(chips).some((c) => (c.textContent ?? '').includes(${JSON.stringify(label)}) && c.getAttribute('aria-pressed') === 'true');
    })()`,
    (v) => v,
    5_000,
    `chip ${label} pressed in ${groupTid}`,
  );
  await sleep(400);
}

/** Drag the SKU panel to its top anchor (480): below the top anchor the
 * floating-panel owns ALL vertical gestures (touchmove arbitration) and the
 * picker faces never receive the spin — at the top anchor the panel hands
 * content moves back. ft.touchscreen drag = real TouchEvents (Wave 14). */
async function dragPanelToTopAnchor(ft: FtGlobal): Promise<void> {
  const hb = await ft.locator('[data-slot="floating-panel-handle"]').boundingBox();
  if (!hb) throw new Error('floating-panel-handle has no bounding box');
  const cx = hb.x + hb.width / 2;
  const cy = hb.y + hb.height / 2;
  await ft.touchscreen.drag({ x: cx, y: cy }, { x: cx, y: cy - 280 }, { steps: 12 });
  await sleep(400);
  await ft.expectWeb(ft.locator(PANEL)).toHaveAttribute('data-anchor', '1', { timeoutMs: 10_000 });
}

/** The gallery viewer row lives in the feed's first card; the lifted SKU
 * panel (repl-mall-panel-lift, bottom:64px) covers it at anchor-0, so kernel
 * coordinate clicks land on the panel chips instead (registered-red root
 * cause, 2026-12-20). Scroll repl-mall-scroll until the viewer-open button is
 * hit-testable (elementFromPoint resolves inside the button), like a real
 * user scrolling the feed clear of the panel. */
async function scrollViewerRowClear(ft: FtGlobal): Promise<void> {
  await ft.evaluate(`(() => {
    const scroller = document.querySelector('.repl-mall-scroll');
    // e2e23-p4 gallery 布局让位后：viewer 行已上移到轮播上方（feed 首卡顶部，
    // 面板覆盖带之外），旧的 scrollTop=260 反而会把该行滚出可视区——复位到顶部。
    if (scroller) scroller.scrollTop = 0;
    return true;
  })()`);
  await sleep(400);
  await retryEvaluate<boolean>(
    ft,
    `(() => {
      const btn = document.querySelector('[data-testid="mall-sku-picker-viewer-open"]');
      if (!btn) return false;
      const b = btn.getBoundingClientRect();
      if (b.height <= 0) return false;
      const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
      return !!hit && (btn === hit || btn.contains(hit) || hit.contains(btn));
    })()`,
    (v) => v,
    10_000,
    'viewer-open row scrolled clear of the floating panel',
  );
}

async function readResolvedSku(ft: FtGlobal): Promise<{ skuId: string; price: number; stock: number }> {
  const skuText = await retryEvaluate<string>(
    ft,
    `(document.querySelector('[data-testid="mall-sku-picker-sku"]')?.textContent ?? '')`,
    (text) => /sku-\d{3}/.test(text),
    10_000,
    'resolved sku id rendered',
  );
  const skuId = skuText.match(/sku-\d{3}/)?.[0] ?? '';
  return { skuId, ...SKU_FACTS[skuId] };
}

/** Open the SKU panel and select both spec chips so selectedColor/selectedSize land. */
async function selectFullSpec(ft: FtGlobal): Promise<{ skuId: string; price: number; stock: number }> {
  await ft.expectWeb(ft.locator(PANEL)).toHaveAttribute('data-anchor', '0', { timeoutMs: 10_000 });
  await dragPanelToTopAnchor(ft);
  await clickSpecChip(ft, 'mall-sku-picker-spec-color', '曜石黑');
  // sold-out 组合是 冰川白+512G（sku-006）——曜石黑下任一容量均有货。
  await clickSpecChip(ft, 'mall-sku-picker-spec-size', '128G');
  const resolved = await readResolvedSku(ft);
  if (!(resolved.stock > 0)) throw new Error(`selected SKU ${resolved.skuId} must be in stock (stock=${resolved.stock})`);
  return resolved;
}

export default async function replicationMallSkuPicker(ft: FtGlobal): Promise<{ cases: number }> {
  // Boot-time seed of the opt-in globals (window globals survive bounces;
  // both mocks read hooks lazily per request).
  await ft.evaluate(`(() => {
    window[${JSON.stringify(COUNTERS_KEY)}] = {};
    window[${JSON.stringify(HOOKS_KEY)}] = {};
    return true;
  })()`);

  // ── 前置：mobile canvas + 画廊 4 图 + 促销横幅（repl-price/countdown/progress/场次）+ 商品卡首屏 + 三端点计数 ──
  await openS1(ft);
  {
    const screenBox = await ft.getByTestId('mall-sku-picker-screen').boundingBox();
    if (screenBox?.width !== 375) throw new Error(`screen width should be 375, got ${screenBox?.width}`);
    // plan 856 画布裁决：375×667 → 375×780（固定手机框完整呈现）。
    if (screenBox?.height !== 780) throw new Error(`screen height should be 780, got ${screenBox?.height}`);

    // 画廊：CarouselItemSchema 形状的 images → 4 个 img（硬断言，防静默空帧）。
    await waitForCount(ft, '[data-slot="carousel-item"] img', 4, 15_000);

    // 促销横幅：repl-price 大小字 + 划线价 + 场次徽标。
    const price = ft.getByTestId('mall-sku-picker-price');
    await expectTextNormalized(ft, '[data-testid="mall-sku-picker-price"]', '¥3799');
    // TODO(migrate-debt): locator.evaluate → whole-page probe (computed style).
    const fontSize = await ft.evaluate<string>(`getComputedStyle(document.querySelector('[data-testid="mall-sku-picker-price"]')).fontSize`);
    if (fontSize === '0px') throw new Error(`price font-size should not collapse, got ${fontSize}`);
    const priceClass = (await price.attr('class')) ?? '';
    if (!priceClass.includes('repl-price')) throw new Error(`price class should carry repl-price, got ${priceClass}`);
    await expectTextNormalized(ft, '[data-testid="mall-sku-picker-price-original"]', '¥4999');
    // TODO(migrate-debt): locator.evaluate → whole-page probe (computed style).
    const decoration = await ft.evaluate<string>(`getComputedStyle(document.querySelector('[data-testid="mall-sku-picker-price-original"]')).textDecorationLine`);
    if (!decoration.includes('line-through')) throw new Error(`original price should be struck through, got ${decoration}`);
    await ft.expectWeb(ft.getByTestId('mall-sku-picker-session-badge')).toContainText('正在进行');

    // countdown + progress + 场次三态控件。
    await waitSemanticallyVisible(ft, 'mall-sku-picker-countdown', 10000);
    await waitSemanticallyVisible(ft, 'mall-sku-picker-seckill-progress', 10000);
    await waitSemanticallyVisible(ft, 'mall-sku-picker-session-switch', 10000);

    // 商品卡首屏（9/页窗口）。
    await ft.expectWeb(ft.getByTestId('mall-sku-picker-feed-title').first()).toBeVisible();

    await expectEndpointCall(ft, 'ReplMall__goodsDetail', 1);
    await expectEndpointCall(ft, 'ReplMall__flashSaleSession', 1);
    await expectEndpointCall(ft, 'ReplMall__goodsFeed', 1);
    await expectNoPageErrors(ft, 'repl-mall-sku-picker:preflight');
  }

  // ── 交互① 求交：双芯片选规格 → sku/价格/库存/缺货闸全脸一致 + skuLocate=0（前端求交证据）──
  await openS1(ft);
  {
    await ft.expectWeb(ft.locator(PANEL)).toHaveAttribute('data-anchor', '0', { timeoutMs: 10_000 });

    // 未选全初态：求交空集 → 缺货闸拦截（按钮 disabled）。
    await ft.expectWeb(ft.getByTestId('mall-sku-picker-stock-badge')).toContainText('缺货');
    await ft.expectWeb(ft.getByTestId('mall-sku-picker-add-cart')).toBeDisabled();

    await dragPanelToTopAnchor(ft);
    await clickSpecChip(ft, 'mall-sku-picker-spec-color', '曜石黑');
    await clickSpecChip(ft, 'mall-sku-picker-spec-size', '128G');

    const resolved = await readResolvedSku(ft);

    // 求交全脸一致：sku/价格/库存同源 + 闸随库存切换。
    await ft.expectWeb(ft.getByTestId('mall-sku-picker-sku-price')).toContainText(String(resolved.price), { timeoutMs: 10_000 });
    await ft.expectWeb(ft.getByTestId('mall-sku-picker-stock')).toContainText(String(resolved.stock), { timeoutMs: 10_000 });
    if (resolved.stock > 0) {
      await ft.expectWeb(ft.getByTestId('mall-sku-picker-stock-badge')).toContainText('有货', { timeoutMs: 10_000 });
      await ft.expectWeb(ft.getByTestId('mall-sku-picker-add-cart')).toBeEnabled({ timeoutMs: 10_000 });
    } else {
      await ft.expectWeb(ft.getByTestId('mall-sku-picker-stock-badge')).toContainText('缺货');
      await ft.expectWeb(ft.getByTestId('mall-sku-picker-add-cart')).toBeDisabled();
    }

    // G16 前端求交证据：skuLocate 备胎计数为 0。
    if ((await callCount(ft, 'ReplMall__skuLocate')) !== 0) throw new Error('skuLocate must stay at 0 (front-end intersection)');
    await expectNoPageErrors(ft, 'repl-mall-sku-picker:interaction-1');
  }

  // ── 交互② 步进超 purchaseLimit 拦截：输入 5 → 失焦钳制到 max=2 ──
  await openS1(ft);
  {
    const quantity = ft.getByTestId('mall-sku-picker-quantity').locator('input');
    await quantity.fill('5');
    // driver has no locator.blur() — blur the active element in-page.
    await ft.evaluate(`(() => { document.activeElement?.blur?.(); return true; })()`);
    await ft.expectWeb(quantity).toHaveValue('2', { timeoutMs: 10_000 });
    await ft.expectWeb(ft.getByTestId('mall-sku-picker-limit-hint')).toContainText('限购 2 件');
    await expectNoPageErrors(ft, 'repl-mall-sku-picker:interaction-2');
  }

  // ── 交互③ 倒计时切态：advanceFlashSaleClock + bounce 重挂载 → goodsDetail 重取
  // → targetTime 过去 → countdown finished + flashSaleSession 供数 ──
  await openS1(ft);
  {
    // 推进模拟时钟（sessionStorage 累积偏移跨重挂载存续；基线被拉近而越线——
    // D6 MIN-3 传播路径：改闭包值不自动重解析 scope 绑定，须重取）。
    // advanceFlashSaleClock 由 branch 在首个 ReplMall 请求时挂到 hooks 全局。
    await retryEvaluate<boolean>(
      ft,
      `typeof window[${JSON.stringify(HOOKS_KEY)}]?.advanceFlashSaleClock === 'function'`,
      (v) => v,
      10_000,
      'advanceFlashSaleClock hook attached by branch',
    );
    await ft.evaluate(`window[${JSON.stringify(HOOKS_KEY)}].advanceFlashSaleClock(7200000); true`);

    // 同文档 hash 跳转不触发重取——'/#/' bounce 重挂载重建 fetcher branch，
    // goodsDetail 重取读到推进后的基线。计数器跨段累积 → 用 before 快照 delta
    // 断言（升级点：旧 reload 归零后 atLeast:1 允许重载前调用充数）。
    const sessionBefore = await callCount(ft, 'ReplMall__flashSaleSession');
    const detailBefore = await callCount(ft, 'ReplMall__goodsDetail');
    await openS1(ft, { keepClockAdvance: true });

    // targetTime 已过 → countdown finished（once 守卫）；onFinish 链 ajax
    // flashSaleSession + refreshSource goodsDetail。
    await ft.expectWeb(ft.getByTestId('mall-sku-picker-countdown')).toHaveAttribute('data-finished', 'true', { timeoutMs: 15_000 });
    await expectEndpointCall(ft, 'ReplMall__flashSaleSession', sessionBefore + 1);
    await expectEndpointCall(ft, 'ReplMall__goodsDetail', detailBefore + 1);
    await expectNoPageErrors(ft, 'repl-mall-sku-picker:interaction-3');
  }

  // ── 交互④ 加购：addToCart 计数+1 + toast + 镜像逐字段（skuId/quantity/channel，容忍多余表单键）──
  await openS1(ft);
  {
    const resolved = await selectFullSpec(ft);

    const cartBefore = await callCount(ft, 'ReplMall__addToCart');
    await ft.getByTestId('mall-sku-picker-add-cart').click();

    await waitForBodyText(ft, '已加入购物车');
    await expectEndpointCall(ft, 'ReplMall__addToCart', cartBefore + 1);

    const body = await ft.evaluate<Record<string, unknown>>(`JSON.parse(JSON.stringify(window[${JSON.stringify(HOOKS_KEY)}] ?? {}))`);
    if (body.lastAddToCartBody?.skuId !== resolved.skuId) throw new Error(`addToCart skuId should be ${resolved.skuId}, got ${JSON.stringify(body.lastAddToCartBody)}`);
    if (body.lastAddToCartBody?.quantity !== 1) throw new Error(`addToCart quantity should be 1`);
    if (body.lastAddToCartBody?.channel !== 'seckill') throw new Error(`addToCart channel should be seckill`);
    if (body.lastAddToCartBody?.couponAllowed !== false) throw new Error(`addToCart couponAllowed should be false`);
    // includeScope 载荷携带全部表单值（多余键容忍）：activeSession 即其一。
    if (body.lastAddToCartBody?.activeSession !== 'active') throw new Error(`addToCart activeSession should be 'active'`);
    await expectNoPageErrors(ft, 'repl-mall-sku-picker:interaction-4');
  }

  // ── 交互⑤ 直购：buy-now → placeOrder 计数+1 + 镜像逐字段；钩子强制 SOLD_OUT → 错误 toast ──
  await openS1(ft);
  {
    const resolved = await selectFullSpec(ft);

    const orderBefore = await callCount(ft, 'ReplMall__placeOrder');
    await ft.getByTestId('mall-sku-picker-buy-now').click();
    await waitForBodyText(ft, '抢购成功');
    await expectEndpointCall(ft, 'ReplMall__placeOrder', orderBefore + 1);
    const body = await ft.evaluate<Record<string, unknown>>(`JSON.parse(JSON.stringify(window[${JSON.stringify(HOOKS_KEY)}] ?? {}))`);
    if (body.lastPlaceOrderBody?.skuId !== resolved.skuId) throw new Error(`placeOrder skuId should be ${resolved.skuId}`);
    if (body.lastPlaceOrderBody?.quantity !== 1) throw new Error('placeOrder quantity should be 1');

    // 钩子强制错误分支（consume-once）→ 错误 toast 文案即钩子消息。
    await ft.evaluate(`(() => { const hooks = window[${JSON.stringify(HOOKS_KEY)}]; if (hooks) hooks.forcePlaceOrderError = 'REPL_MALL_SOLD_OUT'; return true; })()`);
    await ft.getByTestId('mall-sku-picker-buy-now').click();
    await waitForBodyText(ft, '抢购失败：REPL_MALL_SOLD_OUT');
    void body;
    await expectNoPageErrors(ft, 'repl-mall-sku-picker:interaction-5');
  }

  // ── 交互⑥ 无限滚动：商品卡增长 ≥2 页（9→18）+ finished 前计数增长 ──
  await openS1(ft);
  {
    await waitForCount(ft, '[data-testid="mall-sku-picker-feed-title"]', 9, 15_000);
    const feedBefore = await callCount(ft, 'ReplMall__goodsFeed');

    await ft.evaluate(`(() => {
      const scroller = document.querySelector('[data-testid="mall-sku-picker-pull-refresh"]');
      if (scroller) scroller.scrollTop = scroller.scrollHeight;
      return true;
    })()`);
    await waitForCount(ft, '[data-testid="mall-sku-picker-feed-title"]', 18, 15_000);
    await expectEndpointCall(ft, 'ReplMall__goodsFeed', feedBefore + 1);
    await expectNoPageErrors(ft, 'repl-mall-sku-picker:interaction-6');
  }

  // ── 交互⑦ carousel onChange + 查看大图 viewer 受控点火 + mask 聚焦 Esc 关闭 ──
  await openS1(ft);
  {
    // gallery/viewer 行属于 infinite-scroll 商品流首卡（feed y≈929），而浮动
    // SKU 面板（repl-mall-panel-lift，bottom:64px）在 anchor-0 恰好盖住该行
    // ——真实用户也需先滚 feed 露出该行再点。把 repl-mall-scroll 滚到
    // viewer 行进入面板上缘以上的可见区，kernel 坐标点击才会命中 feed 实例
    // （DOM 序上 feed 实例在面板之前，遮挡时命中面板芯片 —— registered-red
    // 根因，2026-12-20 诊断）。
    await scrollViewerRowClear(ft);
    // carousel 下一帧控件 → onChange 写 viewerIndex（打开 viewer 时定位该帧）。
    // 旧 locator.getByRole('button').nth(1) 的扁平 CSS 等价（carousel 渲染
    // prev/next 两个具名 slot 按钮）。
    await ft.locator('[data-testid="mall-sku-picker-gallery"] [data-slot="carousel-next"]').click();
    await ft.getByTestId('mall-sku-picker-viewer-open').click();

    const viewer = ft.locator('[data-slot="image-viewer"]');
    await ft.expectWeb(viewer).toBeVisible({ timeoutMs: 10_000 });
    // 画廊帧图（fixture G41-G44 种子）任一可见即定位面成立。
    await ft.expectWeb(viewer.locator('img[src*="G4"]').first()).toBeVisible({ timeoutMs: 10_000 });
    // TODO(migrate-debt): toContainText 不收 RegExp → whole-page probe。
    await retryEvaluate<string>(
      ft,
      `(document.querySelector('[data-testid="mall-sku-picker-viewer-index"]')?.textContent ?? '')`,
      (text) => /查看位置：\d/.test(text),
      10_000,
      'viewer index display face',
    );

    // viewer Esc 处理在自有 keydown——mask 聚焦后 Esc 关闭（M3 勘误 4 口径）。
    await ft.evaluate(`(() => { document.querySelector('[data-slot="image-viewer"] [data-slot="image-viewer-mask"]')?.focus(); return true; })()`);
    await ft.keyboard.press('Escape');
    await waitForCount(ft, '[data-slot="image-viewer"]', 0, 10_000);
    await expectNoPageErrors(ft, 'repl-mall-sku-picker:interaction-7');
  }

  // ── 交互⑧ 场次三态切换：button-group-select → 场次徽标文案跟随 ──
  await openS1(ft);
  {
    await ft.expectWeb(ft.getByTestId('mall-sku-picker-session-badge')).toContainText('正在进行');
    await clickByText(ft, '[data-testid="mall-sku-picker-session-switch"]', '即将开始');
    await ft.expectWeb(ft.getByTestId('mall-sku-picker-session-badge')).toContainText('即将开始', { timeoutMs: 10_000 });
    await clickByText(ft, '[data-testid="mall-sku-picker-session-switch"]', '已结束');
    await ft.expectWeb(ft.getByTestId('mall-sku-picker-session-badge')).toContainText('已结束', { timeoutMs: 10_000 });
    await expectNoPageErrors(ft, 'repl-mall-sku-picker:interaction-8');
  }

  // ── focus ① SKU 面板展开焦点入面板（D2 勘误 7 口径：非首项，Tab 兜底）──
  await openS1(ft);
  {
    // 旧 click({force:true}) → 坐标 mouse click（driver 无 force；点击交付即
    // 可，断言由有界 Tab 循环承载）。TODO(migrate-debt)。
    const chipBox = await ft.getByTestId('mall-sku-picker-spec-color').boundingBox();
    if (!chipBox) throw new Error('spec-color group has no bounding box');
    await ft.mouse.click(chipBox.x + chipBox.width / 2, chipBox.y + chipBox.height / 2);
    const focusInsidePanel = () =>
      ft.evaluate<boolean>(`(() => {
        const active = document.activeElement;
        const panel = document.querySelector('[data-testid="mall-sku-picker-panel"]');
        return !!active && !!panel && panel.contains(active);
      })()`);
    let landed = await focusInsidePanel();
    for (let i = 0; i < 250 && !landed; i += 1) {
      await ft.keyboard.press('Tab');
      landed = await focusInsidePanel();
    }
    if (!landed) throw new Error('tab loop must land focus inside the SKU panel');
    await expectNoPageErrors(ft, 'repl-mall-sku-picker:focus-1');
  }

  // ── focus ② buy-now tab 可达（选满规格解除闸后，吸底双按钮键盘序）──
  await openS1(ft);
  {
    // 未选满规格时缺货闸 disabled 按钮不出 Tab 序（OA-08 同族）——先选满。
    await selectFullSpec(ft);

    let reached = false;
    for (let i = 0; i < 250 && !reached; i += 1) {
      await ft.keyboard.press('Tab');
      reached = await ft.evaluate<boolean>(`document.activeElement?.getAttribute('data-testid') === 'mall-sku-picker-buy-now'`);
    }
    if (!reached) throw new Error('tab loop must reach the buy-now button');
    await expectNoPageErrors(ft, 'repl-mall-sku-picker:focus-2');
  }

  // ── focus ③ image-viewer Esc 关闭返回页面 ──
  await openS1(ft);
  {
    await scrollViewerRowClear(ft);
    await ft.getByTestId('mall-sku-picker-viewer-open').click();
    const viewer = ft.locator('[data-slot="image-viewer"]');
    await ft.expectWeb(viewer).toBeVisible({ timeoutMs: 10_000 });

    await ft.evaluate(`(() => { document.querySelector('[data-slot="image-viewer"] [data-slot="image-viewer-mask"]')?.focus(); return true; })()`);
    await ft.keyboard.press('Escape');
    await waitForCount(ft, '[data-slot="image-viewer"]', 0, 10_000);
    const focusBack = await ft.evaluate<boolean>(`(() => {
      const active = document.activeElement;
      return !active || !active.closest('[data-slot="image-viewer"]');
    })()`);
    if (!focusBack) throw new Error('focus must leave the image-viewer after Esc');
    await expectNoPageErrors(ft, 'repl-mall-sku-picker:focus-3');
  }

  return { cases: 12 };
}
