import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * m7 wheel pickers — verification (mobile-native interaction): wheel family
 * phone-frame smoke, picker-view row snap via touch drag, wheel-picker sheet
 * open/confirm close with body scroll-lock lifecycle, responsive downscale.
 *
 * Migrated from tests/e2e/mobile-wheel-pickers.spec.ts (E3 Wave 6 batch 6,
 * group D). Per-case isolation: each old Playwright test ran on a fresh page;
 * here openWheelPickers() bounces through '/#/' with a kernel stability gate so
 * the route remounts (ft.reload() is unusable mid-spec).
 *
 * TODO(migrate-debt): the driver has no CDP touch bridge (Input.dispatchTouchEvent
 * is not relayed; the old spec used test.use({ hasTouch: true }) + trusted CDP
 * touch drags). Replaced by a synthetic TouchEvent sequence dispatched at the
 * same client coordinates via ft.evaluate — same handler code path,
 * isTrusted=true fidelity lost.
 * Strength upgrades: the three expect.poll(() => body.classList.contains(
 * 'nop-scroll-lock')) probes are explicit bounded retry loops with a final
 * hard assert; each case ends with a kernel expectNoPageErrors check.
 *
 * E5 T4 Wave 8 semantic rewrite: the m7-picker-view (cid 6) arrival/visible
 * gates travel the kernel semantic face (`ft.expect.cid(...).visible()` retry
 * — live probe 2026-11-27, selfCid non-null). Adjudicated residuals with no
 * kernel semantic equivalent (Phase 3 terminal adjudication): the
 * m7-phone-frame wrapper (probe: no data-cid ancestor), the trigger buttons
 * (probe: ancestor data-cid only — ancestor-mounted semantics cannot
 * distinguish element presence, conversion would be a strength downgrade),
 * the data-active/data-index child attribute reads, boundingBox geometry,
 * the data-slot popup handles, and the real click/touch input stay locator-
 * or probe-based.
 */

async function waitSemanticallyVisible(ft: FtGlobal, cid: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const check = await ft.expect.cid(cid).visible();
    if (check.passed) return;
    if (Date.now() > deadline) throw new Error(`semantic visible gate failed for ${cid}: ${check.because}`);
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
}

interface Pt {
  x: number;
  y: number;
}

const HEADING = 'M7 滚轮家族 — picker-view / wheel-picker / date / time / cascader';

async function openWheelPickers(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/m7-wheel-pickers');
  // 30s: the route may be compiled on demand by the dev server on first hit.
  await ft.expectWeb(ft.getByRole('heading', { name: HEADING, level: 1 })).toBeVisible({
    timeoutMs: 30_000,
  });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
}

/** Synthetic touch drag at fixed client coordinates (see TODO(migrate-debt)). */
async function touchDrag(ft: FtGlobal, from: Pt, to: Pt, steps = 8): Promise<void> {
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
    const startX = ${from.x}, startY = ${from.y};
    const endX = ${to.x}, endY = ${to.y};
    const startEl = document.elementFromPoint(startX, startY);
    if (!startEl) throw new Error('m7: touchstart point hits nothing');
    fire(startEl, 'touchstart', startX, startY);
    await sleep(30);
    for (let i = 1; i <= ${steps}; i++) {
      const x = startX + ((endX - startX) * i) / ${steps};
      const y = startY + ((endY - startY) * i) / ${steps};
      fire(document.elementFromPoint(x, y) || startEl, 'touchmove', x, y);
      await sleep(16);
    }
    fire(startEl, 'touchend', endX, endY);
    await sleep(30);
    return 'dragged';
  })()`;
  const result = await ft.evaluate(expression);
  if (result !== 'dragged') throw new Error(`m7: touch drag did not complete: ${String(result)}`);
}

/** Explicit bounded retry replacing the old expect.poll on body.classList. */
async function pollScrollLock(ft: FtGlobal, expected: boolean, label: string): Promise<void> {
  for (let i = 0; i < 30; i++) {
    const actual = (await ft.evaluate(`document.body.classList.contains('nop-scroll-lock')`)) === true;
    if (actual === expected) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`m7: body scroll-lock never became ${expected} (${label})`);
}

export default async function mobileWheelPickers(ft: FtGlobal): Promise<{ cases: number }> {
  // Framed-showcase precedent: the phone frame IS the mobile surface, desktop
  // viewport (old spec: 1280x900 + hasTouch).
  await ft.setViewportSize(1280, 900);

  // Case 1: smoke — wheel family renders in the phone frame
  await openWheelPickers(ft);
  await ft.expectWeb(ft.getByTestId('m7-phone-frame')).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('m7-wheel-picker-trigger')).toBeVisible();
  await ft.expectWeb(ft.getByTestId('m7-wheel-date-trigger')).toBeVisible();
  await ft.expectWeb(ft.getByTestId('m7-wheel-time-trigger')).toBeVisible();
  await ft.expectWeb(ft.getByTestId('m7-wheel-cascader-trigger')).toBeVisible();
  await waitSemanticallyVisible(ft, 'm7-picker-view', 10_000);
  // controlled value [2] (周二) sits at row position 1 (0-based)
  await ft.expectWeb(ft.getByTestId('m7-picker-view').locator('[data-active="true"]')).toHaveAttribute(
    'data-index',
    '1',
  );

  await expectNoPageErrors(ft, 'mobile-wheel-pickers:smoke');

  // Case 2: picker-view drag snaps a row and moves the data-index marker
  await openWheelPickers(ft);
  const wheel = ft.getByTestId('m7-picker-view');
  await waitSemanticallyVisible(ft, 'm7-picker-view', 10_000);
  const box = await wheel.boundingBox();
  if (!box) throw new Error('m7: picker-view bounding box missing');

  const activeRow = wheel.locator('[data-active="true"]');
  await ft.expectWeb(activeRow).toHaveAttribute('data-index', '1');

  // finger-up drag by one row height → position advances 1 → 2 (周三)
  await touchDrag(
    ft,
    { x: box.x + box.width / 2, y: box.y + box.height / 2 },
    { x: box.x + box.width / 2, y: box.y + box.height / 2 - 44 },
  );
  await ft.expectWeb(activeRow).toHaveAttribute('data-index', '2', { timeoutMs: 5_000 });

  await expectNoPageErrors(ft, 'mobile-wheel-pickers:picker-view-snap');

  // Case 3: wheel-picker opens the sheet, locks scroll, and confirm closes it
  await openWheelPickers(ft);
  await pollScrollLock(ft, false, 'resting state');

  await ft.getByTestId('m7-wheel-picker-trigger').click();
  const popup = ft.locator('[data-slot="wheel-picker-popup"]');
  await ft.expectWeb(popup).toBeVisible({ timeoutMs: 5_000 });
  await pollScrollLock(ft, true, 'popup open');

  await ft.locator('[data-slot="wheel-picker-confirm"]').click();
  await ft.expectWeb(popup).toBeHidden({ timeoutMs: 5_000 });
  await pollScrollLock(ft, false, 'popup closed');

  await expectNoPageErrors(ft, 'mobile-wheel-pickers:wheel-picker-sheet');

  // Case 4: responsive check — the same route renders after downscaling
  await openWheelPickers(ft);
  await ft.setViewportSize(390, 844);
  await ft.expectWeb(ft.getByTestId('m7-phone-frame')).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('m7-wheel-picker-trigger')).toBeVisible({ timeoutMs: 10_000 });

  await expectNoPageErrors(ft, 'mobile-wheel-pickers:responsive');

  await ft.setViewportSize(1280, 900);

  return { cases: 4 };
}
