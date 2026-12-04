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
 * m9 image & signature — verification (mobile-native interaction): smoke render,
 * image-viewer double-tap zoom / swipe-down close, signature stroke bitmap
 * growth + undo, responsive downscale re-render.
 *
 * Migrated from tests/e2e/mobile-image-signature.spec.ts (E3 batch 5, engine
 * swap + strengthening: blind poll/sleep replaced by explicit retry loops on
 * the actual bitmap-length predicate, attribute checks are exact string
 * equality, kernel expectNoPageErrors guards each case).
 * TODO(migrate-debt): evaluate fallback (the driver has no touch input surface —
 * the old spec used CDP Input.dispatchTouchEvent; the image viewer only handles
 * React touch events, so the double-tap/swipe gestures are reproduced by
 * dispatching synthetic bubbling TouchEvents via ft.evaluate; the signature
 * canvas is native-pointer based and uses real ft.mouse input per the mapping
 * rules).
 * Per-case isolation: each old Playwright test ran on a fresh page; here
 * openDemoPage() bounces through '/#/' with a stability gate so the route
 * remounts (ft.reload() is unusable mid-spec).
 */

const HEADING = 'M9 图像与手写 — image-viewer / input-signature 增强';

async function openDemoPage(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/m9-image-signature');
  await ft.expectWeb(ft.getByRole('heading', { name: HEADING, level: 1 })).toBeVisible({ timeoutMs: 30_000 });
}

// Synthetic touch dispatch: React 19 attaches touch listeners at the root and
// reads e.changedTouches, so a bubbling native TouchEvent with Touch points
// drives the same handler path as CDP touch input. All events of one gesture
// are dispatched inside a single ft.evaluate — the double-tap window is 300ms
// and per-event CDP round trips would blow it.
async function dispatchTouchGesture(
  ft: FtGlobal,
  selector: string,
  events: Array<{ type: 'touchstart' | 'touchmove' | 'touchend'; x: number; y: number }>,
): Promise<void> {
  const seq = events
    .map((e) => {
      const empty = e.type === 'touchend';
      return `{
      type: ${JSON.stringify(e.type)},
      x: ${e.x},
      y: ${e.y},
      empty: ${empty}
    }`;
    })
    .join(',\n');
  const expression = `(async () => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return false;
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const events = [${seq}];
    for (const e of events) {
      // changedTouches stays populated on touchend — the viewer's tap/paging
      // logic reads e.changedTouches[0] on release (mirrors gesture-lab helper)
      const touch = new Touch({ identifier: 1, target: el, clientX: e.x, clientY: e.y });
      const empty = e.empty;
      el.dispatchEvent(new TouchEvent(e.type, {
        bubbles: true, cancelable: true, composed: true,
        touches: empty ? [] : [touch], targetTouches: empty ? [] : [touch], changedTouches: [touch],
      }));
      // yield between events so React flushes state (pullY/transform commits)
      // before the next handler runs — the old CDP spec got this for free from
      // per-command round trips
      await sleep(40);
    }
    return true;
  })()`;
  if ((await ft.evaluate(expression)) !== true) throw new Error(`m9: touch target missing for ${selector}`);
}

// Upgrade point: replaces expect.poll on locator.evaluate with an explicit
// retry loop on the canvas PNG dataURL length read via whole-page ft.evaluate.
async function waitForBitmapLength(
  ft: FtGlobal,
  selector: string,
  check: (length: number) => boolean,
  description: string,
  timeoutMs = 5_000,
): Promise<number> {
  const probe = `(() => { const el = document.querySelector(${JSON.stringify(selector)}); return el instanceof HTMLCanvasElement ? el.toDataURL('image/png').length : null; })()`;
  const deadline = Date.now() + timeoutMs;
  let last: number | null = null;
  while (Date.now() < deadline) {
    last = (await ft.evaluate(probe)) as number | null;
    if (last !== null && check(last)) return last;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`m9: bitmap length never satisfied "${description}", last ${last}`);
}

/**
 * E5 T4 Wave 10 semantic rewrite: the m9-signature (cid 2) arrival gates
 * travel the kernel semantic face (`ft.expect.cid(...).visible()` retry —
 * live probe 2026-11-27, selfCid non-null). Adjudicated residuals with no
 * kernel semantic equivalent (Phase 3 terminal adjudication): the
 * m9-phone-frame wrapper and m9-viewer-open button (probe: no data-cid
 * ancestry), the canvas/pad geometry reads, and the real input stay locator-
 * or probe-based.
 */

export default async function mobileImageSignature(ft: FtGlobal): Promise<{ cases: number }> {
  // old test.use viewport 1280x900 + hasTouch
  await ft.setViewportSize(1280, 900);

  // Case 1: smoke — viewer trigger, canvas, and toolbar render
  await openDemoPage(ft);
  await ft.expectWeb(ft.getByTestId('m9-phone-frame')).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('m9-viewer-open')).toBeVisible();
  await waitSemanticallyVisible(ft, 'm9-signature', 10_000);
  await ft.expectWeb(ft.locator('[data-slot="signature-canvas"]').first()).toBeVisible();
  await ft.expectWeb(ft.locator('[data-slot="signature-undo"]').first()).toBeVisible();

  await expectNoPageErrors(ft, 'm9-image-signature:smoke');

  // Case 2: image-viewer opens, double-tap zooms to scale 2, swipe-down closes
  await openDemoPage(ft);
  await ft.getByTestId('m9-viewer-open').click();
  const viewerSelector = '[data-slot="image-viewer"]';
  await ft.expectWeb(ft.locator(viewerSelector)).toBeVisible({ timeoutMs: 5_000 });
  await ft.expectWeb(ft.locator(viewerSelector)).toHaveAttribute('data-scale', '1', { timeoutMs: 5_000 });

  const box = await ft.locator(viewerSelector).boundingBox();
  if (!box) throw new Error('m9: viewer bounding box missing');
  const cx = Math.round(box.x + box.width / 2);
  const cy = Math.round(box.y + box.height / 2);

  // double-tap → scale 2
  await dispatchTouchGesture(ft, viewerSelector, [
    { type: 'touchstart', x: cx, y: cy },
    { type: 'touchend', x: cx, y: cy },
    { type: 'touchstart', x: cx, y: cy },
    { type: 'touchend', x: cx, y: cy },
  ]);
  await ft.expectWeb(ft.locator(viewerSelector)).toHaveAttribute('data-scale', '2', { timeoutMs: 5_000 });

  // double-tap again → back to scale 1 (zoomed state freezes paging/close;
  // resolveGesture routes the pull to pan while scale > 1)
  await dispatchTouchGesture(ft, viewerSelector, [
    { type: 'touchstart', x: cx, y: cy },
    { type: 'touchend', x: cx, y: cy },
    { type: 'touchstart', x: cx, y: cy },
    { type: 'touchend', x: cx, y: cy },
  ]);
  await ft.expectWeb(ft.locator(viewerSelector)).toHaveAttribute('data-scale', '1', { timeoutMs: 5_000 });

  // swipe down 150px → close (threshold 120px)
  await dispatchTouchGesture(
    ft,
    viewerSelector,
    [
      { type: 'touchstart' as const, x: cx, y: cy },
      ...[1, 2, 3, 4, 5, 6].map((i) => ({ type: 'touchmove' as const, x: cx, y: cy + i * 25 })),
      { type: 'touchend' as const, x: cx, y: cy },
    ],
  );
  await ft.expectWeb(ft.locator(viewerSelector)).toBeHidden({ timeoutMs: 5_000 });

  await expectNoPageErrors(ft, 'm9-image-signature:viewer-gestures');

  // Case 3: input-signature: stroke enables undo and grows the PNG bitmap; undo empties it
  await openDemoPage(ft);
  const canvasSelector = '[data-slot="signature-canvas"]';
  const canvas = ft.locator(canvasSelector).first();
  await ft.expectWeb(canvas).toBeVisible({ timeoutMs: 10_000 });
  const canvasBox = await canvas.boundingBox();
  if (!canvasBox) throw new Error('m9: signature canvas bounding box missing');

  // zero strokes: the bitmap is the blank background fill
  const lengthProbe = `(() => { const el = document.querySelector(${JSON.stringify(canvasSelector)}); return el instanceof HTMLCanvasElement ? el.toDataURL('image/png').length : null; })()`;
  const blankLength = (await ft.evaluate(lengthProbe)) as number;

  // draw a stroke with real mouse input (canvas listens to native pointer events)
  await ft.mouse.move(canvasBox.x + 20, canvasBox.y + 30);
  await ft.mouse.down();
  for (let i = 1; i <= 6; i += 1) {
    await ft.mouse.move(canvasBox.x + 20 + i * 15, canvasBox.y + 30 + i * 10);
  }
  await ft.mouse.up();

  // stroke commits to the bitmap: PNG grows beyond the blank baseline
  const strokedLength = await waitForBitmapLength(
    ft,
    canvasSelector,
    (length) => length > blankLength,
    `grow beyond blank baseline ${blankLength}`,
  );

  // undo pops the stroke: zero-stroke invariant returns the bitmap to the
  // blank baseline (plan 507 值语义不变式). The renderer swallows stray clicks
  // for 400ms after a stroke ends — the retry loop below re-clicks undo until
  // the bitmap collapses (replaces the old blind waitForTimeout(450)).
  const undo = ft.locator('[data-slot="signature-undo"]').first();
  const undoDeadline = Date.now() + 10_000;
  let undoLength = -1;
  while (Date.now() < undoDeadline) {
    await undo.click();
    await new Promise((resolve) => setTimeout(resolve, 200));
    undoLength = (await ft.evaluate(lengthProbe)) as number;
    if (undoLength < blankLength + 50) break;
  }
  if (!(undoLength < blankLength + 50)) {
    throw new Error(`m9: undo should collapse the bitmap below ${blankLength + 50}, got ${undoLength}`);
  }
  if (undoLength > strokedLength) {
    throw new Error(`m9: post-undo bitmap ${undoLength} should not exceed stroked bitmap ${strokedLength}`);
  }

  await expectNoPageErrors(ft, 'm9-image-signature:stroke-undo');

  // Case 4: responsive check — the same route renders after downscaling the viewport
  await openDemoPage(ft);
  await ft.setViewportSize(390, 844);
  await openDemoPage(ft);
  await ft.expectWeb(ft.getByTestId('m9-phone-frame')).toBeVisible({ timeoutMs: 10_000 });
  await waitSemanticallyVisible(ft, 'm9-signature', 10_000);

  await expectNoPageErrors(ft, 'm9-image-signature:responsive');

  await ft.setViewportSize(1280, 900);

  return { cases: 4 };
}
