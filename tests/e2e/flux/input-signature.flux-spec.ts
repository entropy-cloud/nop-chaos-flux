import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * org select — input-signature (missing-components L2.3): draw/undo/clear value
 * semantics (零笔画 ⇔ undefined), DPR geometry ink landing, readonly pad.
 *
 * Migrated from tests/e2e/input-signature.spec.ts (E3 batch 5, engine swap +
 * strengthening: getByText(/Value: data:image\/png/) regex checks became exact
 * prefix reads of the probe text, expect.poll echo-pixel became an explicit
 * retry loop, and kernel expectNoPageErrors replaces assertTrackedPageErrors).
 * Strokes use real ft.mouse input (the signature canvas listens to native
 * pointer events).
 * Per-case isolation: each old Playwright test ran on a fresh page; here
 * openSignatureLab() bounces through '/#/' with a stability gate so the route
 * remounts (ft.reload() is unusable mid-spec).
 *
 * E5 T4 Wave 4 semantic rewrite: adjudicated zero-rewrite. Every
 * element-arrival gate targets a testid whose DOM sits inside the
 * multi-scenario-lab page wrapper (lab root + scenario-stage-* roots) —
 * registered kernel gap ③: these wrapper roots are not kernel-resolvable,
 * so a semantic visible-gate conversion cannot anchor on them. Residuals
 * (Phase 3 terminal adjudication): the real-input signature drawing chains
 * (mouse stroke sequences on the canvas bounding box) stay locator-based;
 * the data-slot internals (signature-canvas/undo/clear), the disabled-state
 * check, the canvas pixel-echo / ink-count / DPR geometry in-page string-eval
 * probes, and the Value-probe retry loop have no kernel semantic equivalent
 * (migrate-debt-registered).
 */

// TODO(migrate-debt): evaluate fallback (getByText(...).evaluate(innerText) and
// canvas pixel/ink probes have no driver equivalent — whole-page ft.evaluate)

async function openSignatureLab(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/lab/input-signature');
  await ft.expectWeb(ft.getByTestId('multi-scenario-lab')).toBeVisible({ timeoutMs: 30_000 });
}

type FtLocatorLike = ReturnType<FtGlobal['locator']>;

async function drawStroke(ft: FtGlobal, canvas: FtLocatorLike, points: Array<[number, number]>): Promise<void> {
  const box = await canvas.boundingBox();
  if (!box) throw new Error('input-signature: canvas must have a layout box');
  await ft.mouse.move(box.x + points[0]![0], box.y + points[0]![1]);
  await ft.mouse.down();
  for (const [dx, dy] of points.slice(1)) {
    await ft.mouse.move(box.x + dx, box.y + dy);
  }
  await ft.mouse.up();
}

const STAGE_SELECTOR = '[data-testid="scenario-stage-draw-undo-and-clear"]';

// Reads the "Value: …" probe text inside the stage (innerText, trimmed).
function valueProbeExpression(stageSelector: string): string {
  return `(() => {
    const stage = document.querySelector(${JSON.stringify(stageSelector)});
    if (!stage) return null;
    const walker = document.createTreeWalker(stage, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = (walker.currentNode.textContent ?? '').trim();
      if (text.startsWith('Value:')) return text;
    }
    return null;
  })()`;
}

// Upgrade point: replaces the auto-retrying Playwright regex expectation with
// an explicit retry loop on an exact prefix comparison of the probe text.
async function waitForValueProbe(
  ft: FtGlobal,
  stageSelector: string,
  check: (text: string) => boolean,
  description: string,
  timeoutMs = 5_000,
): Promise<string> {
  const expression = valueProbeExpression(stageSelector);
  const deadline = Date.now() + timeoutMs;
  let last: string | null = null;
  while (Date.now() < deadline) {
    last = (await ft.evaluate(expression)) as string | null;
    if (last !== null && check(last)) return last;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`input-signature: Value probe never satisfied "${description}", last: ${last}`);
}

const THIRD_CANVAS_ECHO_PROBE = `(() => {
  const canvas = document.querySelectorAll('[data-slot="signature-canvas"]')[2];
  if (!canvas) return null;
  const data = canvas.getContext('2d').getImageData(0, 0, 1, 1).data;
  return JSON.stringify({ r: data[0], a: data[3] });
})()`;

const THIRD_CANVAS_INK_COUNT_PROBE = `(() => {
  const canvas = document.querySelectorAll('[data-slot="signature-canvas"]')[2];
  if (!canvas) return -1;
  const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  let count = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] > 0) count++;
  }
  return count;
})()`;

export default async function inputSignature(ft: FtGlobal): Promise<{ cases: number }> {
  // Case 1: drawing commits a PNG dataURL, undo empties, clear resets (零笔画 ⇔ undefined)
  await openSignatureLab(ft);

  const stage = ft.getByTestId('scenario-stage-draw-undo-and-clear');
  await ft.expectWeb(stage).toBeVisible({ timeoutMs: 15_000 });
  const canvas = stage.locator('[data-slot="signature-canvas"]');
  await ft.expectWeb(canvas).toBeVisible();
  // old spec asserted the "Value:" probe line is rendered
  await waitForValueProbe(ft, STAGE_SELECTOR, (text) => text === 'Value:', 'initial empty "Value:"');

  // Two strokes → the live value readout carries the PNG dataURL prefix.
  await drawStroke(ft, canvas, [
    [20, 30],
    [60, 40],
    [100, 30],
  ]);
  await drawStroke(ft, canvas, [
    [20, 60],
    [60, 70],
  ]);
  await waitForValueProbe(ft, STAGE_SELECTOR, (text) => text.startsWith('Value: data:image/png'), 'PNG dataURL committed');

  // Undo once → one stroke left → value re-committed as a (smaller) dataURL.
  await stage.locator('[data-slot="signature-undo"]').click();
  await waitForValueProbe(ft, STAGE_SELECTOR, (text) => text.startsWith('Value: data:image/png'), 'one stroke left still a dataURL');

  // Undo again → zero strokes → value must be EMPTY (值语义不变式).
  await stage.locator('[data-slot="signature-undo"]').click();
  await waitForValueProbe(ft, STAGE_SELECTOR, (text) => text === 'Value:', 'zero strokes → empty value');

  // Clear stays at empty.
  await stage.locator('[data-slot="signature-clear"]').click();
  const clearedText = await waitForValueProbe(
    ft,
    STAGE_SELECTOR,
    (text) => text === 'Value:',
    'clear keeps empty value',
  );
  if (clearedText !== 'Value:') throw new Error(`input-signature: cleared probe should be exactly "Value:", got "${clearedText}"`);

  await expectNoPageErrors(ft, 'input-signature:draw-undo-clear');

  // Case 2: small-viewport drawing lands the ink at the pointer (DPR geometry)
  await ft.setViewportSize(500, 800);
  await openSignatureLab(ft);

  const stage2 = ft.getByTestId('scenario-stage-draw-undo-and-clear');
  const canvas2 = stage2.locator('[data-slot="signature-canvas"]');
  await ft.expectWeb(canvas2).toBeVisible({ timeoutMs: 15_000 });
  const box2 = await canvas2.boundingBox();
  if (!box2) throw new Error('input-signature: canvas bounding box missing');
  await ft.mouse.click(box2.x + 40, box2.y + 30);

  // Sample the bitmap around the CSS point (scaled by DPR): the stroke must
  // have ink there — a DPR mismatch would put it elsewhere.
  const hasInk = (await ft.evaluate(`(() => {
    const canvas = document.querySelector('[data-slot="signature-canvas"]');
    if (!canvas) return false;
    const dpr = window.devicePixelRatio || 1;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    const px = Math.round(40 * dpr);
    const py = Math.round(30 * dpr);
    for (let dx = -8; dx <= 8; dx++) {
      for (let dy = -8; dy <= 8; dy++) {
        const data = ctx.getImageData(px + dx, py + dy, 1, 1).data;
        const r = data[0], a = data[3];
        if (a > 0 && r < 250) return true;
      }
    }
    return false;
  })()`)) === true;
  if (!hasInk) throw new Error('input-signature: ink must land at the clicked CSS point (DPR geometry)');

  await expectNoPageErrors(ft, 'input-signature:dpr-geometry');

  // Case 3: readonly pad ignores drawing and the initial dataURL echoes onto the canvas
  await ft.setViewportSize(1280, 720);
  await openSignatureLab(ft);

  const stage3 = ft.getByTestId('scenario-stage-styled-and-readonly');
  await ft.expectWeb(stage3).toBeVisible({ timeoutMs: 15_000 });
  const locked = stage3.locator('[data-slot="signature-canvas"]').nth(1);
  await ft.expectWeb(locked).toBeVisible();

  // The initial dataURL (1×1 red pixel) echoes onto the canvas:
  // pixel (0,0) must be opaque-ish red (a=127). Image decode is async — retry.
  const echoDeadline = Date.now() + 5_000;
  let echo: { r: number; a: number } | null = null;
  while (Date.now() < echoDeadline) {
    const raw = (await ft.evaluate(THIRD_CANVAS_ECHO_PROBE)) as string | null;
    if (raw) echo = JSON.parse(raw) as { r: number; a: number };
    if (echo && echo.a === 127) break;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  if (!echo) throw new Error('input-signature: third signature canvas not found for the echo probe');
  if (echo.a !== 127) {
    throw new Error(`input-signature: echoed pixel should have alpha 127 (initial dataURL decode), got ${JSON.stringify(echo)}`);
  }

  // Readonly overlay blocks drawing: the bitmap must NOT gain new ink from a
  // draw attempt (ink pixel count unchanged).
  const inkBefore = (await ft.evaluate(THIRD_CANVAS_INK_COUNT_PROBE)) as number;
  await drawStroke(ft, locked, [
    [20, 20],
    [50, 30],
  ]);
  const inkAfter = (await ft.evaluate(THIRD_CANVAS_INK_COUNT_PROBE)) as number;
  if (inkAfter !== inkBefore) {
    throw new Error(`input-signature: readonly pad must not gain ink (${inkBefore} → ${inkAfter})`);
  }

  const styled = stage3.locator('[data-slot="signature-canvas"]').first();
  await ft.expectWeb(styled).toBeVisible();

  // Toolbar buttons are disabled in readonly.
  await ft.expectWeb(stage3.locator('[data-slot="signature-undo"]').nth(1)).toBeDisabled({ timeoutMs: 5_000 });

  await expectNoPageErrors(ft, 'input-signature:readonly');

  return { cases: 3 };
}
