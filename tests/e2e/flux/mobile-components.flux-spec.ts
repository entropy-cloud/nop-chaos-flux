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
 * M5 mobile-native components (mobile-components-demo) — touch-viewport
 * verification (8 old cases, 1:1). Migrated from
 * tests/e2e/mobile-components.spec.ts (E3 Wave 14 touch capability batch).
 *
 * Capability mapping (Wave 14):
 * - `test.use({ viewport: 390×844, hasTouch: true })` + Playwright mouse
 *   down/move/up touch synthesis → `ft.setViewportSize(390, 844)` +
 *   `ft.touchscreen.tap/drag` (real TouchEvents via Input.dispatchTouchEvent;
 *   the driver lazily enables the touch context). The old MA-20 honest-skip
 *   ("touch-drag synthesis did not engage") is UPGRADED to a hard assertion:
 *   with real TouchEvents the pull gesture must engage, and the status
 *   whitelist stays exactly pulling|loosing|loading (MA-20: 'normal' remains
 *   excluded so the assertion cannot false-pass).
 * - `page.waitForTimeout(1500)` countdown advance → explicit retry loop until
 *   the displayed value changes (no fixed sleep).
 * - Per-case `expectNoPageErrors` kernel gates added at every case tail
 *   (old spec had no console guard) — upgrade point.
 *
 * Session-shape adaptation (single-document run): each case starts with a
 * '/#/' bounce that unmounts the demo page (countdown/notices remount fresh);
 * no mock session state exists on this route — EXCEPT the schema-scope
 * variables the demo's own actions write (noticeClosed / finished /
 * refreshedAt), which live in the document-persistent scope store keyed by
 * schemaUrl and survive the bounce. The notice-bar close case therefore runs
 * LAST so the hidden bar cannot leak into the content/all-mounted cases.
  *
 * E5 T4 Wave 8 semantic rewrite: the demo-pull-refresh (cid 2) /
 * demo-swipe-cell (cid 4) / demo-countdown (cid 8) arrival gates travel the
 * kernel semantic face (`ft.expect.cid(...).visible()` retry — live probe
 * 2026-11-27, selfCid non-null). Adjudicated residuals with no kernel
 * semantic equivalent (Phase 3 terminal adjudication): the data-slot child
 * handles (sentinel/status/content/left/right), the pull-refresh-body-text /
 * infinite-scroll / notice-bar roots (probe: not cid-resolvable or content
 * reads), the countdown value-change retry reads, and the real touch input
 * stay locator- or probe-based.
*/

const HEADING = '移动端原生组件 — pull-refresh / infinite-scroll / swipe-cell / countdown / notice-bar';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function retryAttr(ft: FtGlobal, selector: string, attr: string, check: (value: string | null) => boolean, timeoutMs: number, label: string): Promise<string | null> {
  const deadline = Date.now() + timeoutMs;
  let last: string | null = null;
  while (Date.now() < deadline) {
    last = await ft.evaluate<string | null>(
      `document.querySelector(${JSON.stringify(selector)})?.getAttribute(${JSON.stringify(attr)}) ?? null`,
    );
    if (check(last)) return last;
    await sleep(50);
  }
  throw new Error(`retry timeout (${label}): last attr ${JSON.stringify(last)}`);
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

/** Fresh-case opener: '/#/' bounce unmounts the previous demo mount, then the
 * route remounts at the touch viewport (old spec got a fresh page per test). */
async function openMobileComponents(ft: FtGlobal): Promise<void> {
  await ft.setViewportSize(390, 844);
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/mobile-components');
  await ft.expectWeb(ft.getByRole('heading', { name: HEADING, level: 1 })).toBeVisible({ timeoutMs: 30_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
}

/**
 * Run `action` while an IN-PAGE 20ms interval recorder watches `selector`'s
 * `attr` value; returns every distinct value observed (during the gesture + a
 * 600ms post-release window). Node-side polling is too coarse across the CDP
 * round trip, so the recorder lives in the page. Used by the pull-refresh case
 * so the transient pulling/loosing states — which only exist while the touch
 * is down — are actually captured.
 */
async function sampleAttrDuring(ft: FtGlobal, selector: string, attr: string, action: () => Promise<void>): Promise<string[]> {
  const probeKey = '__mcAttrSamples';
  await ft.evaluate(`(() => {
    window[${JSON.stringify(probeKey)}] = [];
    window.__mcAttrSampler = setInterval(() => {
      const value = document.querySelector(${JSON.stringify(selector)})?.getAttribute(${JSON.stringify(attr)});
      const log = window[${JSON.stringify(probeKey)}];
      if (value != null && log[log.length - 1] !== value) log.push(value);
    }, 20);
    return true;
  })()`);
  try {
    await action();
    await sleep(600);
  } finally {
    await ft.evaluate(`(() => { clearInterval(window.__mcAttrSampler); return true; })()`);
  }
  return await ft.evaluate<string[]>(`(() => {
    return JSON.parse(JSON.stringify(window[${JSON.stringify(probeKey)}] ?? []));
  })()`);
}

export default async function mobileComponents(ft: FtGlobal): Promise<{ cases: number }> {
  // ── Case 1: pull-refresh renders with body content and indicator ──
  await openMobileComponents(ft);
  {
    const pullRefresh = ft.getByTestId('demo-pull-refresh');
    await waitSemanticallyVisible(ft, 'demo-pull-refresh', 10_000);
    const status = await pullRefresh.attr('data-status');
    if (status !== 'normal') throw new Error(`pull-refresh initial data-status should be 'normal', got ${status}`);
    await ft.expectWeb(ft.getByTestId('pull-refresh-body-text')).toBeVisible();
    await expectNoPageErrors(ft, 'mobile-components:pull-refresh-render');
  }

  // ── Case 2: pull-refresh transitions through pulling state on touch drag.
  // Upgrade vs the old MA-20 honest-skip: ft.touchscreen.drag fires REAL
  // TouchEvents, so engagement is asserted, not skipped. The sampler watches
  // data-status while the touch is down (the active states are transient);
  // the whitelist keeps MA-20's shape — 'normal' excluded. ──
  await openMobileComponents(ft);
  {
    const selector = '[data-testid="demo-pull-refresh"]';
    const box = await ft.locator(selector).boundingBox();
    if (!box) throw new Error('mobile-components: pull-refresh bounding box missing');
    // The touchstart point MUST land inside the pull-refresh element (touch
    // events keep the touchstart target for the whole gesture). The demo root
    // is short (indicator-only height), so clamp the start offset inside it —
    // the old spec's box.y + 40 start fell outside on this layout.
    const startX = box.x + box.width / 2;
    const startY = box.y + Math.min(40, box.height / 2);
    const hitTest = await ft.evaluate<string>(
      `(() => { const p = document.elementFromPoint(${startX}, ${startY}); return p && p.closest(${JSON.stringify(selector)}) ? 'inside' : (p ? (p.getAttribute('data-testid') ?? p.tagName) : 'none'); })()`,
    );
    if (hitTest !== 'inside') {
      throw new Error(`mobile-components: drag start point not inside pull-refresh (hit ${hitTest})`);
    }

    const seen = await sampleAttrDuring(ft, selector, 'data-status', async () => {
      await ft.touchscreen.drag({ x: startX, y: startY }, { x: startX, y: startY + 120 }, { steps: 8 });
    });
    if (!seen.some((status) => /^(pulling|loosing|loading)$/.test(status))) {
      throw new Error(`pull-refresh touch drag never engaged an active-pull state; observed ${JSON.stringify(seen)}`);
    }
    // Release settles back to rest (refresh is a sync setValue action).
    await retryAttr(ft, selector, 'data-status', (value) => value === 'normal', 10_000, 'pull-refresh settles back to normal');
    await expectNoPageErrors(ft, 'mobile-components:pull-refresh-drag');
  }

  // ── Case 3: infinite-scroll renders body and sentinel + status slot ──
  await openMobileComponents(ft);
  {
    const infiniteScroll = ft.getByTestId('demo-infinite-scroll');
    await ft.expectWeb(infiniteScroll).toBeVisible();
    await ft.expectWeb(infiniteScroll.locator('[data-slot="infinite-scroll-sentinel"]')).toBeVisible();
    await ft.expectWeb(infiniteScroll.locator('[data-slot="infinite-scroll-status"]')).toBeVisible();
    const status = await infiniteScroll.attr('data-status');
    if (!status || !/^(normal|loading|finished|error)$/.test(status)) {
      throw new Error(`infinite-scroll data-status out of whitelist: ${status}`);
    }
    await expectNoPageErrors(ft, 'mobile-components:infinite-scroll');
  }

  // ── Case 4: swipe-cell renders body/left/right regions ──
  await openMobileComponents(ft);
  {
    const swipeCell = ft.getByTestId('demo-swipe-cell');
    await waitSemanticallyVisible(ft, 'demo-swipe-cell', 10_000);
    await ft.expectWeb(swipeCell.locator('[data-slot="swipe-cell-content"]')).toBeVisible();
    await ft.expectWeb(swipeCell.locator('[data-slot="swipe-cell-left"]')).toBeVisible();
    await ft.expectWeb(swipeCell.locator('[data-slot="swipe-cell-right"]')).toBeVisible();
    const state = await swipeCell.attr('data-state');
    if (state !== 'closed') throw new Error(`swipe-cell initial data-state should be 'closed', got ${state}`);
    await expectNoPageErrors(ft, 'mobile-components:swipe-cell-render');
  }

  // ── Case 5: countdown ticks down from 30s towards zero.
  // Upgrade: old waitForTimeout(1500) fixed sleep → retry until the displayed
  // value actually advances (assertion strength kept, flake removed). ──
  await openMobileComponents(ft);
  {
    const valueSelector = '[data-testid="demo-countdown"] [data-slot="countdown-value"]';
    await waitSemanticallyVisible(ft, 'demo-countdown', 10_000);
    const initialValue = await ft.locator(valueSelector).text();
    if (!/^\d{2}:\d{2}$/.test(initialValue)) {
      throw new Error(`countdown initial value not mm:ss: ${initialValue}`);
    }
    const deadline = Date.now() + 10_000;
    let laterValue = initialValue;
    while (Date.now() < deadline) {
      laterValue = await ft.locator(valueSelector).text();
      if (/^\d{2}:\d{2}$/.test(laterValue) && laterValue !== initialValue) break;
      await sleep(200);
    }
    if (!/^\d{2}:\d{2}$/.test(laterValue) || laterValue === initialValue) {
      throw new Error(`countdown never advanced from ${initialValue}, last ${laterValue}`);
    }
    await expectNoPageErrors(ft, 'mobile-components:countdown');
  }

  // ── Case 6: notice-bar renders text content and info variant ──
  // (single-document order note: the close case runs LAST — the onClose
  // 'setValue' writes noticeClosed into the document-persistent schema scope,
  // which survives the '/#/' bounce and keeps the bar hidden on every later
  // mount. Old Playwright fresh-context order was close → content → all.)
  await openMobileComponents(ft);
  {
    const noticeBar = ft.getByTestId('demo-notice-bar');
    await ft.expectWeb(noticeBar).toBeVisible();
    const variant = await noticeBar.attr('data-variant');
    if (variant !== 'info') throw new Error(`notice-bar data-variant should be 'info', got ${variant}`);
    const text = await noticeBar.locator('[data-slot="notice-bar-text"]').text();
    if (!text.includes('M5')) throw new Error(`notice-bar text should contain M5, got ${text}`);
    await expectNoPageErrors(ft, 'mobile-components:notice-bar-content');
  }

  // ── Case 7: all five mobile renderers mounted in single page ──
  await openMobileComponents(ft);
  {
    for (const testid of ['demo-pull-refresh', 'demo-infinite-scroll', 'demo-swipe-cell', 'demo-countdown', 'demo-notice-bar']) {
      await ft.expectWeb(ft.getByTestId(testid)).toBeVisible();
    }
    await expectNoPageErrors(ft, 'mobile-components:all-mounted');
  }

  // ── Case 8 (last): notice-bar close button hides the bar ──
  await openMobileComponents(ft);
  {
    const noticeBar = ft.getByTestId('demo-notice-bar');
    await ft.expectWeb(noticeBar).toBeVisible();
    const closeBtn = noticeBar.locator('[data-slot="notice-bar-close"]');
    await ft.expectWeb(closeBtn).toBeVisible();
    await closeBtn.click();
    await waitForCount(ft, '[data-testid="demo-notice-bar"]', 0);
    await expectNoPageErrors(ft, 'mobile-components:notice-bar-close');
  }

  return { cases: 8 };
}
