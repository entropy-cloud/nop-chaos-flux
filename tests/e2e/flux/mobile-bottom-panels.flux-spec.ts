import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * m8 bottom panels — verification (mobile-native interaction): phone-frame
 * smoke, floating-panel anchor snap, floating-bubble edge magnet, action-sheet
 * select-to-close, ui Sheet gestureClose fling, responsive downscale.
 *
 * Migrated from tests/e2e/mobile-bottom-panels.spec.ts (E3 Wave 6 batch 6,
 * group D). Per-case isolation: each old Playwright test ran on a fresh page;
 * here openBottomPanels() bounces through '/#/' with a kernel stability gate so
 * the route remounts (ft.reload() is unusable mid-spec).
 *
 * TODO(migrate-debt): the driver has no CDP touch bridge (Input.dispatchTouchEvent
 * is not relayed; the old spec used test.use({ hasTouch: true }) + trusted CDP
 * touch drags). Replaced by a synthetic TouchEvent sequence dispatched at the
 * same client coordinates via ft.evaluate (touchstart → stepped touchmove →
 * touchend with real Touch objects); the gesture handlers only read
 * touches[i].clientX/Y so the same code path runs — isTrusted=true fidelity is
 * the loss.
 * Strength upgrades: the old case-3 expect.poll on el.style.transform is an
 * explicit bounded retry loop with a final hard assert; each case ends with a
 * kernel expectNoPageErrors check (old spec had no page-error assertion here).
 */

interface Pt {
  x: number;
  y: number;
}

const HEADING = 'M8 底部面板组 — floating-panel / bubble / action-sheet / Sheet 手势关闭';

async function openBottomPanels(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/m8-bottom-panels');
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
    if (!startEl) throw new Error('m8: touchstart point hits nothing');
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
  if (result !== 'dragged') throw new Error(`m8: touch drag did not complete: ${String(result)}`);
}

export default async function mobileBottomPanels(ft: FtGlobal): Promise<{ cases: number }> {
  // Framed-showcase precedent (m5-mobile-showcase / m6-gesture-lab): the phone
  // frame IS the mobile surface, so the page runs at desktop viewport
  // (old spec: 1280x900 + hasTouch).
  await ft.setViewportSize(1280, 900);

  // Case 1: smoke — bottom panel family renders in the phone frame
  await openBottomPanels(ft);
  await ft.expectWeb(ft.getByTestId('m8-phone-frame')).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('m8-action-sheet-trigger')).toBeVisible();
  await ft.expectWeb(ft.getByTestId('m8-floating-bubble')).toBeVisible();
  const panel = ft.getByTestId('m8-floating-panel');
  await ft.expectWeb(panel).toBeVisible();
  await ft.expectWeb(panel).toHaveAttribute('data-anchor', '0');

  await expectNoPageErrors(ft, 'mobile-bottom-panels:smoke');

  // Case 2: floating-panel drag snaps to the upper anchor (data-anchor channel)
  await openBottomPanels(ft);
  const panel2 = ft.getByTestId('m8-floating-panel');
  await ft.expectWeb(panel2).toBeVisible({ timeoutMs: 10_000 });
  const box = await panel2.boundingBox();
  if (!box) throw new Error('m8: floating-panel bounding box missing');

  // finger-up drag 150px: height 100 → 250 → nearest anchor 320 (top)
  await touchDrag(ft, { x: box.x + box.width / 2, y: box.y + 40 }, { x: box.x + box.width / 2, y: box.y + 40 - 150 });
  await ft.expectWeb(panel2).toHaveAttribute('data-anchor', '1', { timeoutMs: 5_000 });

  await expectNoPageErrors(ft, 'mobile-bottom-panels:panel-anchor-snap');

  // Case 3: floating-bubble drag magnetizes to an edge (position assertion)
  await openBottomPanels(ft);
  const bubble = ft.getByTestId('m8-floating-bubble');
  await ft.expectWeb(bubble).toBeVisible({ timeoutMs: 10_000 });
  const bubbleBox = await bubble.boundingBox();
  if (!bubbleBox) throw new Error('m8: floating-bubble bounding box missing');

  // drag left by 120px and release: magnet snaps to the LEFT edge (x=0)
  await touchDrag(
    ft,
    { x: bubbleBox.x + bubbleBox.width / 2, y: bubbleBox.y + bubbleBox.height / 2 },
    { x: bubbleBox.x + bubbleBox.width / 2 - 120, y: bubbleBox.y + bubbleBox.height / 2 },
  );
  // TODO(migrate-debt): locator.evaluate has no driver equivalent — read the
  // transform via whole-page ft.evaluate; old spec used expect.poll, replaced
  // by an explicit bounded retry with a final hard assert.
  let snappedX: number | null = null;
  for (let i = 0; i < 30; i++) {
    snappedX = await ft.evaluate(
      `(() => { const el = document.querySelector('[data-testid="m8-floating-bubble"]'); if (!el) return null; const m = el.style.transform.match(/translate\\((-?\\d+(?:\\.\\d+)?)px/); return m ? parseFloat(m[1]) : 999; })()`,
    );
    if (snappedX !== null && snappedX < 30) break;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  if (snappedX === null || snappedX >= 30) {
    throw new Error(`m8: bubble never magnetized to the left edge (x=${snappedX})`);
  }

  await expectNoPageErrors(ft, 'mobile-bottom-panels:bubble-magnet');

  // Case 4: action-sheet opens, item select closes with toast path intact
  await openBottomPanels(ft);
  await ft.getByTestId('m8-action-sheet-trigger').click();
  const popup = ft.locator('[data-slot="action-sheet-popup"]');
  await ft.expectWeb(popup).toBeVisible({ timeoutMs: 5_000 });
  await ft.expectWeb(popup.locator('[data-slot="action-sheet-item"][data-disabled="true"]')).toHaveCount(1);
  await popup.locator('[data-slot="action-sheet-item"][data-index="0"]').click();
  await ft.expectWeb(popup).toBeHidden({ timeoutMs: 5_000 });

  await expectNoPageErrors(ft, 'mobile-bottom-panels:action-sheet');

  // Case 5: ui Sheet gestureClose — fast fling closes the sheet
  await openBottomPanels(ft);
  await ft.getByTestId('m8-sheet-open').click();
  const sheet = ft.locator('[data-slot="sheet-content"]');
  await ft.expectWeb(sheet).toBeVisible({ timeoutMs: 5_000 });

  const sheetBox = await sheet.boundingBox();
  if (!sheetBox) throw new Error('m8: sheet bounding box missing');
  // fast pull down 120px (d>20 with sub-300ms gesture) → close decision
  await touchDrag(
    ft,
    { x: sheetBox.x + sheetBox.width / 2, y: sheetBox.y + 60 },
    { x: sheetBox.x + sheetBox.width / 2, y: sheetBox.y + 180 },
    3,
  );
  await ft.expectWeb(sheet).toBeHidden({ timeoutMs: 5_000 });

  await expectNoPageErrors(ft, 'mobile-bottom-panels:sheet-gesture-close');

  // Case 6: responsive check — the same route renders after downscaling
  await openBottomPanels(ft);
  await ft.setViewportSize(390, 844);
  await ft.expectWeb(ft.getByTestId('m8-phone-frame')).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('m8-floating-panel')).toBeVisible({ timeoutMs: 10_000 });

  await expectNoPageErrors(ft, 'mobile-bottom-panels:responsive');

  await ft.setViewportSize(1280, 900);

  return { cases: 6 };
}
