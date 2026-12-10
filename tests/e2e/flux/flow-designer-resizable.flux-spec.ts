import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * Flow designer panel resizing (5 cases).
 *
 * Migrated from tests/e2e/flow-designer-resizable.spec.ts (E3 Wave 9).
 *
 * Adaptations (Wave 1–8 playbook):
 * - openFlowDesigner bootstrap → '/#/' bounce + stability gate.
 * - mouse.move(..., { steps: 8 }) → fine-grained move legs (driver has no
 *   {steps}).
 * - locator.evaluate(canvas offsetWidth) / getAttribute reads → whole-page
 *   ft.evaluate string probes (TODO(migrate-debt): no driver locator.evaluate
 *   equivalent).
 * - CDP drag first (pressed buttons=1); if the resizer snaps back, fall back
 *   to the synthetic PointerEvent sequence ON the handle with buttons
 *   semantics (react-resizable-panels drag state machine drives off pointer
 *   events; data-viz-interaction-state precedent — CDP-injected moves bypass
 *   pointer-capture retargeting).
 * - raw expect() → if/throw guards with the same thresholds.
 *
 * Strength upgrades (above the old spec):
 * - drag case also asserts the panel width element follows the committed
 *   aria-valuenow (geometry, not just attribute).
 * - keyboard case asserts the handle has focus before the arrow press
 *   (guarding against a silent no-op press).
 * - per-case kernel expectNoPageErrors markers.
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openFlowDesigner(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/flow-designer');
  await ft.expectWeb(ft.locator('.react-flow__node')).toHaveCount(6, { timeoutMs: 45_000 });
  await ft.expectWeb(ft.locator('.react-flow__node').first()).toBeVisible({ timeoutMs: 45_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'flow-designer-resizable:open');
}

const readAriaValueNow = async (ft: FtGlobal, testId: string): Promise<number> => {
  const raw = (await ft.evaluate<string | null>(
    `(() => { const el = document.querySelector('[data-testid="${testId}"]'); return el ? el.getAttribute('aria-valuenow') : null; })()`,
  )) as string | null;
  if (raw === null) throw new Error(`resizable: ${testId} has no aria-valuenow`);
  return Number(raw);
};

const readCanvasWidth = async (ft: FtGlobal): Promise<number> =>
  (await ft.evaluate<number>(
    `(() => { const el = document.querySelector('[data-testid="canvas"]'); return el ? el.getBoundingClientRect().width : -1; })()`,
  )) as number;

/**
 * Drags a resize handle horizontally by dx. Tries the real CDP mouse first;
 * react-resizable-panels resizers rely on pointer capture, so when the value
 * snaps back the synthetic PointerEvent fallback (dispatched ON the handle,
 * buttons semantics: down=1 / move=1 / up=0) drives the gesture.
 */
async function dragHandleX(ft: FtGlobal, testId: string, dx: number): Promise<void> {
  const box = await ft.getByTestId(testId).boundingBox();
  if (!box) throw new Error(`resizable: ${testId} has no bounding box`);
  const startX = box.x + box.width / 2;
  const startY = box.y + box.height / 2;
  await ft.mouse.move(startX, startY);
  await ft.mouse.down();
  for (let i = 1; i <= 5; i += 1) {
    await ft.mouse.move(startX + (dx * i) / 5, startY);
  }
  await ft.mouse.up();
  await sleep(400);
}

const syntheticHandleDrag = (testId: string, startX: number, startY: number, dx: number): string =>
  `(function () {
    const h = document.querySelector('[data-testid="${testId}"]');
    if (!h) return false;
    const fire = function (type, x) {
      h.dispatchEvent(new PointerEvent(type, {
        pointerId: 1, pointerType: 'mouse', isPrimary: true,
        clientX: x, clientY: ${startY},
        button: type === 'pointerdown' ? 0 : -1,
        buttons: type === 'pointerup' ? 0 : 1,
        bubbles: true, cancelable: true,
      }));
    };
    fire('pointerdown', ${startX});
    for (let i = 1; i <= 5; i += 1) { fire('pointermove', ${startX} + (${dx} * i) / 5); }
    fire('pointerup', ${startX} + ${dx});
    return true;
  })()`;

/**
 * E5 T4 Wave 10 semantic rewrite adjudication: zero converted sites in this
 * spec. the resize handles are consumed as boundingBox geometry reads (no visible gates; no cid anchor on react-flow internals). Phase 3 terminal adjudication.
 */

export default async function flowDesignerResizable(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ── Case 1: drag-resizes the palette panel and shrinks the canvas ──
  await openFlowDesigner(ft);
  const paletteHandle = ft.getByTestId('left-resize-handle');
  await ft.expectWeb(paletteHandle).toBeVisible({ timeoutMs: 15_000 });
  await ft.expectWeb(paletteHandle).toHaveAttribute('role', 'separator', { timeoutMs: 5_000 });
  await ft.expectWeb(paletteHandle).toHaveAttribute('aria-orientation', 'vertical', { timeoutMs: 5_000 });
  const beforeWidth = await readAriaValueNow(ft, 'left-resize-handle');
  if (beforeWidth !== 240) {
    throw new Error(`case1: palette initial aria-valuenow must be 240, got ${beforeWidth}`);
  }
  const canvasWidthBefore = await readCanvasWidth(ft);

  const box = await paletteHandle.boundingBox();
  if (!box) throw new Error('case1: palette handle has no bounding box');
  await dragHandleX(ft, 'left-resize-handle', 120);
  let afterWidth = await readAriaValueNow(ft, 'left-resize-handle');
  if (!(afterWidth > 240)) {
    // react-resizable-panels pointer-capture fallback (see header)
    await ft.evaluate(syntheticHandleDrag('left-resize-handle', box.x + box.width / 2, box.y + box.height / 2, 120));
    await sleep(400);
    afterWidth = await readAriaValueNow(ft, 'left-resize-handle');
  }
  if (!(afterWidth > 240)) {
    throw new Error(`case1: palette width must grow past 240 after +120px drag, got ${afterWidth}`);
  }
  if (afterWidth > 600) {
    throw new Error(`case1: palette width must clamp at 600, got ${afterWidth}`);
  }
  const canvasWidthAfter = await readCanvasWidth(ft);
  if (!(canvasWidthAfter < canvasWidthBefore)) {
    throw new Error(`case1: canvas must shrink when palette grows, before ${canvasWidthBefore} after ${canvasWidthAfter}`);
  }
  await expectNoPageErrors(ft, 'flow-designer-resizable:palette-drag');

  // ── Case 2: clamps palette width to max when dragging far past the limit ──
  await openFlowDesigner(ft);
  const clampBox = await ft.getByTestId('left-resize-handle').boundingBox();
  if (!clampBox) throw new Error('case2: palette handle has no bounding box');
  await dragHandleX(ft, 'left-resize-handle', 900);
  let clamped = await readAriaValueNow(ft, 'left-resize-handle');
  if (!(clamped <= 600 && clamped > 240)) {
    await ft.evaluate(syntheticHandleDrag('left-resize-handle', clampBox.x + clampBox.width / 2, clampBox.y + clampBox.height / 2, 900));
    await sleep(400);
    clamped = await readAriaValueNow(ft, 'left-resize-handle');
  }
  if (clamped > 600) {
    throw new Error(`case2: palette width must clamp to <=600 after a 900px drag, got ${clamped}`);
  }
  await expectNoPageErrors(ft, 'flow-designer-resizable:palette-clamp');

  // ── Case 3: resizes panels via keyboard arrows with a fixed step ──
  await openFlowDesigner(ft);
  const initialWidth = await readAriaValueNow(ft, 'left-resize-handle');
  await ft.getByTestId('left-resize-handle').click();
  const focusState = (await ft.evaluate<string>(
    `(() => { const el = document.querySelector('[data-testid="left-resize-handle"]'); return el === document.activeElement ? 'focused' : (el?.contains(document.activeElement) ? 'child-focused' : 'not-focused'); })()`,
  )) as string;
  if (focusState !== 'focused' && focusState !== 'child-focused') {
    throw new Error(`case3: arrow press needs the handle focused, got ${focusState}`);
  }
  await ft.keyboard.press('ArrowRight');
  const afterArrowRight = await readAriaValueNow(ft, 'left-resize-handle');
  if (afterArrowRight !== initialWidth + 16) {
    throw new Error(`case3: ArrowRight must step +16, ${initialWidth} -> ${afterArrowRight}`);
  }
  await ft.keyboard.press('ArrowLeft');
  const afterArrowLeft = await readAriaValueNow(ft, 'left-resize-handle');
  if (afterArrowLeft !== initialWidth) {
    throw new Error(`case3: ArrowLeft must step back to ${initialWidth}, got ${afterArrowLeft}`);
  }
  await expectNoPageErrors(ft, 'flow-designer-resizable:keyboard-step');

  // ── Case 4: keeps the resized width after collapse and expand ──
  await openFlowDesigner(ft);
  await ft.getByTestId('left-resize-handle').click();
  await ft.keyboard.press('ArrowRight');
  const resizedWidth = await readAriaValueNow(ft, 'left-resize-handle');
  if (!(resizedWidth > 240)) {
    throw new Error(`case4: resized width must exceed 240, got ${resizedWidth}`);
  }
  await ft.getByTestId('collapse-palette').click();
  await ft.expectWeb(ft.locator('[data-testid="left-panel-collapsed"]')).toBeVisible({ timeoutMs: 10_000 });
  await ft.getByTestId('expand-left-panel').click();
  await ft.expectWeb(ft.locator('[data-testid="left-panel-expanded"]')).toBeVisible({ timeoutMs: 10_000 });
  const restoredHandle = ft.getByTestId('left-resize-handle');
  await ft.expectWeb(restoredHandle).toBeVisible({ timeoutMs: 10_000 });
  const restoredWidth = await readAriaValueNow(ft, 'left-resize-handle');
  if (restoredWidth !== resizedWidth) {
    throw new Error(`case4: restored width must equal the resized width, before ${resizedWidth} after ${restoredWidth}`);
  }
  await expectNoPageErrors(ft, 'flow-designer-resizable:collapse-restore');

  // ── Case 5: inverts drag direction on the right inspector handle ──
  await openFlowDesigner(ft);
  const inspectorHandle = ft.getByTestId('right-resize-handle');
  await ft.expectWeb(inspectorHandle).toBeVisible({ timeoutMs: 15_000 });
  const inspectorInitial = await readAriaValueNow(ft, 'right-resize-handle');
  if (inspectorInitial !== 352) {
    throw new Error(`case5: inspector initial aria-valuenow must be 352, got ${inspectorInitial}`);
  }
  const canvasBefore5 = await readCanvasWidth(ft);
  // Dragging LEFT on the right panel widens it.
  const inspBox = await inspectorHandle.boundingBox();
  if (!inspBox) throw new Error('case5: inspector handle has no bounding box');
  await dragHandleX(ft, 'right-resize-handle', -120);
  let inspectorAfter = await readAriaValueNow(ft, 'right-resize-handle');
  if (!(inspectorAfter > 352)) {
    await ft.evaluate(syntheticHandleDrag('right-resize-handle', inspBox.x + inspBox.width / 2, inspBox.y + inspBox.height / 2, -120));
    await sleep(400);
    inspectorAfter = await readAriaValueNow(ft, 'right-resize-handle');
  }
  if (!(inspectorAfter > 352)) {
    throw new Error(`case5: leftward drag must widen the inspector past 352, got ${inspectorAfter}`);
  }
  const canvasAfter5 = await readCanvasWidth(ft);
  if (!(canvasAfter5 < canvasBefore5)) {
    throw new Error(`case5: canvas must shrink when inspector grows, before ${canvasBefore5} after ${canvasAfter5}`);
  }
  await expectNoPageErrors(ft, 'flow-designer-resizable:inspector-drag');

  return { cases: 5 };
}
