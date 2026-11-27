import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * m6 gesture lab — verification (mobile-native interaction): phone-frame smoke,
 * swipe-cell threshold open + cross swipe close, useLockScroll body lock class
 * lifecycle, responsive downscale re-render.
 *
 * Migrated from tests/e2e/mobile-gesture-lab.spec.ts (E3 batch 5).
 * Per-case isolation: each old Playwright test ran on a fresh page; here
 * openGestureLab() bounces through '/#/' with a kernel stability gate so the
 * route remounts (ft.reload() is unusable mid-spec).
 *
 * TODO(migrate-debt): the driver has no CDP touch bridge (Input.dispatchTouchEvent
 * is not relayed). The old spec's trusted touchDrag is replaced by a synthetic
 * TouchEvent sequence dispatched at the same client coordinates via ft.evaluate
 * (touchstart → stepped touchmove → touchend with real Touch objects and
 * timestamps from the event loop). The swipe-cell gesture handlers only read
 * touches[i].clientX/Y, so the synthetic events drive the same code path; the
 * trusted-input property (isTrusted=true) is the lost fidelity.
 * Strength upgrades: the old waitForTimeout/settle sleeps around gestures are
 * replaced by stability-gated waits plus toHaveAttribute retries, and each
 * case ends with a kernel expectNoPageErrors check.
 */

interface Pt {
  x: number;
  y: number;
}

const HEADING = 'M6 手势基建 — velocity / rubberband / useLockScroll';

async function openGestureLab(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/m6-gesture-lab');
  // 30s: the route may be compiled on demand by the dev server on first hit.
  await ft.expectWeb(ft.getByRole('heading', { name: HEADING, level: 1 })).toBeVisible({
    timeoutMs: 30_000,
  });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
}

/**
 * Synthetic touch drag at fixed client coordinates (see TODO(migrate-debt) in
 * the header: trusted CDP touch is not exposed by the driver).
 */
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
    if (!startEl) throw new Error('gesture-lab: touchstart point hits nothing');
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
  if (result !== 'dragged') throw new Error(`gesture-lab: touch drag did not complete: ${String(result)}`);
}

async function bodyHasScrollLock(ft: FtGlobal): Promise<boolean> {
  return (await ft.evaluate(`document.body.classList.contains('nop-scroll-lock')`)) === true;
}

async function pollScrollLock(ft: FtGlobal, expected: boolean, label: string): Promise<void> {
  for (let i = 0; i < 30; i++) {
    if ((await bodyHasScrollLock(ft)) === expected) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`m6-gesture-lab: body scroll-lock never became ${expected} (${label})`);
}


/**
 * E5 T4 Wave 7 semantic rewrite adjudication: zero converted sites in this
 * spec. the bare-testid roots (`m6-phone-frame`/`m6-pull-refresh-body`/`m6-lock-open`) are NOT cid-resolvable — live probe 2026-11-27 shows zero data-cid coverage on the mobile-gesture-lab page; the gesture itself is real-input by contract. Phase 3 terminal adjudication.
 */
export default async function mobileGestureLab(ft: FtGlobal): Promise<{ cases: number }> {
  // Framed-showcase precedent (m5-mobile-showcase): the phone frame IS the
  // mobile surface, so the page runs at desktop viewport.
  await ft.setViewportSize(1280, 900);

  // Case 1: smoke — gesture lab sections render in the phone frame
  await openGestureLab(ft);
  await ft.expectWeb(ft.getByTestId('m6-phone-frame')).toBeVisible({ timeoutMs: 10_000 });
  const swipeCell = ft.getByTestId('m6-swipe-cell');
  await ft.expectWeb(swipeCell).toBeVisible();
  await ft.expectWeb(swipeCell).toHaveAttribute('data-state', 'closed');
  const pullRefresh = ft.getByTestId('m6-pull-refresh');
  await ft.expectWeb(pullRefresh).toBeVisible();
  await ft.expectWeb(pullRefresh).toHaveAttribute('data-status', 'normal');
  await ft.expectWeb(ft.getByTestId('m6-pull-refresh-body')).toContainText('rubberband');
  await ft.expectWeb(ft.getByTestId('m6-lock-open')).toBeVisible();

  await expectNoPageErrors(ft, 'mobile-gesture-lab:smoke');

  // Case 2: swipe-cell opens past the static threshold and the cross closing
  // gesture closes it
  await openGestureLab(ft);
  await ft.expectWeb(swipeCell).toBeVisible({ timeoutMs: 10_000 });
  const box = await swipeCell.boundingBox();
  if (!box) throw new Error('m6-gesture-lab: swipe cell bounding box missing');

  const y = box.y + box.height / 2;

  // Rightward drag past the 30px threshold but BELOW the overswipe bound
  // (1.15x the ~53px action region ≈ 61px) opens the left region — a longer
  // drag would legitimately trigger the overswipe first-action instead.
  await touchDrag(ft, { x: box.x + 20, y }, { x: box.x + 65, y });
  await ft.expectWeb(swipeCell).toHaveAttribute('data-state', 'open-left', { timeoutMs: 5_000 });

  // A cross closing swipe past the threshold closes the cell instead of
  // flipping to the opposite side.
  await touchDrag(ft, { x: box.x + 110, y }, { x: box.x + 65, y });
  await ft.expectWeb(swipeCell).toHaveAttribute('data-state', 'closed', { timeoutMs: 5_000 });

  await expectNoPageErrors(ft, 'mobile-gesture-lab:swipe-cell');

  // Case 3: useLockScroll adds and removes the body lock class with the overlay
  await openGestureLab(ft);
  await pollScrollLock(ft, false, 'resting state');

  await ft.getByTestId('m6-lock-open').click();
  const overlay = ft.getByTestId('m6-lock-overlay');
  await ft.expectWeb(overlay).toBeVisible({ timeoutMs: 5_000 });
  await pollScrollLock(ft, true, 'overlay open');

  await ft.getByTestId('m6-lock-close').click();
  await ft.expectWeb(overlay).toBeHidden({ timeoutMs: 5_000 });
  await pollScrollLock(ft, false, 'overlay closed');

  await expectNoPageErrors(ft, 'mobile-gesture-lab:lock-scroll');

  // Case 4: responsive check — the same route renders after downscaling
  await openGestureLab(ft);
  await ft.setViewportSize(390, 844);
  // Viewport flips via CDP emulation mid-session; bounce the route so the
  // layout remounts at the new breakpoint (old spec resized a fresh page).
  await openGestureLab(ft);
  // toBeVisible checks rendering, not viewport intersection — the frame
  // overflows horizontally at this width (framed layout), which is fine.
  await ft.expectWeb(ft.getByTestId('m6-phone-frame')).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(swipeCell).toHaveAttribute('data-state', 'closed', { timeoutMs: 5_000 });
  await ft.expectWeb(ft.getByTestId('m6-lock-open')).toBeVisible();

  await expectNoPageErrors(ft, 'mobile-gesture-lab:responsive');

  await ft.setViewportSize(1280, 900);

  return { cases: 4 };
}
