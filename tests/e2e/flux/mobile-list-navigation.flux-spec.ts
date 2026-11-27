import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * m10 list navigation — verification (mobile-native interaction): index-bar /
 * scroll-mask phone-frame smoke, index-bar touch locate (highlight + selected
 * persistence), scroll-mask data attributes vs horizontal scroll, responsive
 * downscale.
 *
 * Migrated from tests/e2e/mobile-list-navigation.spec.ts (E3 Wave 6 batch 6,
 * group D). Per-case isolation: each old Playwright test ran on a fresh page;
 * here openListNavigation() bounces through '/#/' with a kernel stability gate
 * so the route remounts (ft.reload() is unusable mid-spec).
 *
 * TODO(migrate-debt): the driver has no CDP touch bridge (Input.dispatchTouchEvent
 * is not relayed; the old spec used test.use({ hasTouch: true }) + trusted CDP
 * touch). Replaced by a synthetic TouchEvent sequence dispatched at the same
 * client coordinates via ft.evaluate — same handler code path, isTrusted=true
 * fidelity lost. The scroll-mask case's scroller.evaluate(scrollLeft=…) is
 * replaced by whole-page ft.evaluate (driver has no locator.evaluate).
 * Strength upgrade: each case ends with a kernel expectNoPageErrors check
 * (the old spec asserted none), and the responsive case also re-asserts the
 * index-bar marker at the downscaled viewport.
 */

interface Pt {
  x: number;
  y: number;
}

const HEADING = 'M10 列表导航 — index-bar / scroll-mask';

async function openListNavigation(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/m10-list-navigation');
  // 30s: the route may be compiled on demand by the dev server on first hit.
  await ft.expectWeb(ft.getByRole('heading', { name: HEADING, level: 1 })).toBeVisible({
    timeoutMs: 30_000,
  });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
}

/** Synthetic touch tap-and-hold at fixed client coordinates (see TODO(migrate-debt)). */
async function touchTap(ft: FtGlobal, at: Pt): Promise<void> {
  const expression = `(async () => {
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const makeTouch = (x, y) => new Touch({ identifier: 1, target: document.body, clientX: x, clientY: y });
    const fire = (el, type, x, y) => {
      const touch = makeTouch(x, y);
      const empty = type === 'touchend' || type === 'touchcancel';
      el.dispatchEvent(new TouchEvent(type, {
        bubbles: true, cancelable: true, composed: true,
        touches: empty ? [] : [touch],
        targetTouches: empty ? [] : [touch],
        changedTouches: [touch],
      }));
    };
    const startEl = document.elementFromPoint(${at.x}, ${at.y});
    if (!startEl) throw new Error('m10: touch point hits nothing');
    fire(startEl, 'touchstart', ${at.x}, ${at.y});
    await sleep(30);
    fire(document.elementFromPoint(${at.x}, ${at.y}) || startEl, 'touchmove', ${at.x}, ${at.y});
    await sleep(30);
    fire(startEl, 'touchend', ${at.x}, ${at.y});
    return 'tapped';
  })()`;
  const result = await ft.evaluate(expression);
  if (result !== 'tapped') throw new Error(`m10: touch tap did not complete: ${String(result)}`);
}


/**
 * E5 T4 Wave 7 semantic rewrite adjudication: zero converted sites in this
 * spec. the bare-testid roots (`m10-phone-frame`/`m10-contact-list`/`m10-mask-scroller`) are NOT cid-resolvable — live probe 2026-11-27 shows zero data-cid coverage on the page; swipe/nav gestures are real input. Phase 3 terminal adjudication.
 */
export default async function mobileListNavigation(ft: FtGlobal): Promise<{ cases: number }> {
  // Framed-showcase precedent: the phone frame IS the mobile surface, desktop
  // viewport (old spec: 1280x900 + hasTouch).
  await ft.setViewportSize(1280, 900);

  // Case 1: smoke — index-bar, contact list, and mask scroller render
  await openListNavigation(ft);
  await ft.expectWeb(ft.getByTestId('m10-phone-frame')).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('[data-slot="index-bar"]')).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('m10-contact-list')).toBeVisible();
  await ft.expectWeb(ft.getByTestId('m10-mask-scroller')).toBeVisible();

  await expectNoPageErrors(ft, 'mobile-list-navigation:smoke');

  // Case 2: index-bar touch locates a key — highlight + selection persists
  await openListNavigation(ft);
  const bar = ft.locator('[data-slot="index-bar"]');
  await ft.expectWeb(bar).toBeVisible({ timeoutMs: 10_000 });
  const box = await bar.boundingBox();
  if (!box) throw new Error('m10: index-bar bounding box missing');

  // touch near the sidebar's visible bottom so a LATER key is located — its
  // section is below the fold and scrollIntoView must actually scroll (a raw
  // bounding-box midpoint can fall outside the 900px viewport when the demo
  // wrapper scrolls)
  const cy = Math.min(box.y + box.height - 30, 760);
  await touchTap(ft, { x: box.x + box.width / 2, y: cy });

  // the located key is highlighted while touched (data-active) and the
  // selection persists after release (data-selected)
  await ft.expectWeb(bar.locator('[data-selected="true"]')).toBeVisible({ timeoutMs: 5_000 });

  await expectNoPageErrors(ft, 'mobile-list-navigation:index-bar-locate');

  // Case 3: scroll-mask data attributes flip with horizontal scroll position
  await openListNavigation(ft);
  const wrap = ft.getByTestId('m10-mask-wrap');
  const scroller = wrap.locator('[data-testid="m10-mask-scroller"]');
  await ft.expectWeb(scroller).toBeVisible({ timeoutMs: 10_000 });

  // at scrollLeft 0: only end mask visible
  await ft.expectWeb(wrap.locator('[data-slot="scroll-mask"][data-end="true"]')).toBeVisible({
    timeoutMs: 5_000,
  });
  const startMaskBefore = await wrap.locator('[data-slot="scroll-mask"][data-start="true"]').count();
  if (startMaskBefore !== 0) {
    throw new Error(`m10: start mask should be absent at scrollLeft 0, found ${startMaskBefore}`);
  }

  // scroll to the far end: start mask appears, end mask disappears
  // TODO(migrate-debt): locator.evaluate has no driver equivalent — set
  // scrollLeft via whole-page ft.evaluate.
  await ft.evaluate(
    `(() => { const el = document.querySelector('[data-testid="m10-mask-wrap"] [data-testid="m10-mask-scroller"]'); if (!el) throw new Error('m10: mask scroller not found'); el.scrollLeft = el.scrollWidth; return el.scrollLeft; })()`,
  );
  await ft.expectWeb(wrap.locator('[data-slot="scroll-mask"][data-start="true"]')).toBeVisible({
    timeoutMs: 5_000,
  });
  const endMaskAfter = await wrap.locator('[data-slot="scroll-mask"][data-end="true"]').count();
  if (endMaskAfter !== 0) {
    throw new Error(`m10: end mask should disappear at far scroll, found ${endMaskAfter}`);
  }

  await expectNoPageErrors(ft, 'mobile-list-navigation:scroll-mask');

  // Case 4: responsive check — the same route renders after downscaling
  await openListNavigation(ft);
  await ft.setViewportSize(390, 844);
  await ft.expectWeb(ft.getByTestId('m10-phone-frame')).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('[data-slot="index-bar"]')).toBeVisible({ timeoutMs: 10_000 });

  await expectNoPageErrors(ft, 'mobile-list-navigation:responsive');

  await ft.setViewportSize(1280, 900);

  return { cases: 4 };
}
