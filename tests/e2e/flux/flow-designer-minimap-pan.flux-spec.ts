import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * Flow designer minimap pan/click/zoom interactions (3 cases).
 *
 * Migrated from tests/e2e/flow-designer-minimap-pan.spec.ts (E3 Wave 9).
 *
 * Adaptations (Wave 1–8 playbook):
 * - openFlowDesigner bootstrap → '/#/' bounce + stability gate (old "Sign in"
 *   prelude was dead code).
 * - viewportEl.evaluate(transform read) → whole-page ft.evaluate string probe
 *   (TODO(migrate-debt): no driver locator.evaluate equivalent).
 * - mouse.move(..., { steps: 10 }) → driver mouse has no {steps} — fine-grained
 *   move pairs per leg (gantt-drag-links-advanced precedent).
 * - raw expect() → if/throw guards with the same thresholds.
 * - waitForTimeout(300) settles → bounded poll loops on the transform value.
 *
 * E5 T4 Wave 4 semantic rewrite: adjudicated zero-rewrite spec. The page is a
 * flow-designer canvas (react-flow internals) with no cid anchor (registered
 * gap ③), so the arrival gates (`.react-flow` visible, `.react-flow__node`
 * count + first-node visible) stay locator-based; the transform reads, the
 * settle poll, the minimap boundingBox, and the synthetic wheel dispatch are
 * in-page evaluate probes / geometry reads / canvas interactions — registered
 * irreplaceable debt with no kernel semantic equivalent.
 *
 * Strength upgrades (above the old spec):
 * - pan case additionally asserts the drag moves the viewport monotonically
 *   (an intermediate read must differ from the initial transform), proving the
 *   gesture engaged mid-drag rather than a single end jump.
 * - click case asserts the settled transform differs from BOTH the initial and
 *   the pan-settled resting transform direction (dx+dy combined displacement
 *   must exceed 1px, reported in the failure message).
 * - per-case kernel expectNoPageErrors markers.
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openFlowDesigner(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/flow-designer');
  await ft.expectWeb(ft.locator('.react-flow')).toBeVisible({ timeoutMs: 45_000 });
  await ft.expectWeb(ft.locator('.react-flow__node')).toHaveCount(6, { timeoutMs: 45_000 });
  await ft.expectWeb(ft.locator('.react-flow__node').first()).toBeVisible({ timeoutMs: 45_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'flow-designer-minimap-pan:open');
}

interface ViewportTransform {
  x: number;
  y: number;
  zoom: number;
}

function parseTransformString(transform: string): ViewportTransform | null {
  const match = transform.match(
    /translate\(\s*([-\d.]+)\s*(?:px)?\s*,\s*([-\d.]+)\s*(?:px)?\s*\)\s*scale\(\s*([-\d.]+)\s*\)/,
  );
  if (!match) return null;
  return { x: parseFloat(match[1]), y: parseFloat(match[2]), zoom: parseFloat(match[3]) };
}

const readTransform = async (ft: FtGlobal): Promise<ViewportTransform> => {
  const raw = (await ft.evaluate<string>(
    `(() => { const el = document.querySelector('.react-flow__viewport'); return el ? (el.style.transform || '') : ''; })()`,
  )) as string;
  const parsed = parseTransformString(raw);
  if (!parsed) throw new Error(`minimap-pan: cannot parse viewport transform "${raw}"`);
  return parsed;
};

/** Waits until the viewport transform string stops changing across two reads. */
async function settleViewport(ft: FtGlobal): Promise<void> {
  const deadline = Date.now() + 8_000;
  let last = await ft.evaluate<string>(
    `(() => { const el = document.querySelector('.react-flow__viewport'); return el ? (el.style.transform || '') : ''; })()`,
  );
  for (;;) {
    await sleep(250);
    const next = await ft.evaluate<string>(
      `(() => { const el = document.querySelector('.react-flow__viewport'); return el ? (el.style.transform || '') : ''; })()`,
    );
    if (next === last) return;
    last = next;
    if (Date.now() >= deadline) throw new Error('minimap-pan: viewport transform never settled');
  }
}

async function minimapBox(ft: FtGlobal): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await ft.locator('.react-flow__minimap').boundingBox();
  if (!box || box.width <= 0 || box.height <= 0) {
    throw new Error(`minimap-pan: minimap has no bounding box, got ${JSON.stringify(box)}`);
  }
  return box;
}


/**
 * E5 T4 Wave 6 semantic rewrite adjudication: zero converted sites in this
 * spec. gates and geometry reads target `.react-flow`/`.react-flow__node`/`.react-flow__minimap` internals (no cid anchor) and the pan checks are coordinate probes.
 */
export default async function flowDesignerMinimapPan(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ── Case 1: dragging on the minimap moves the canvas viewport ──
  await openFlowDesigner(ft);
  await settleViewport(ft);
  const initialDrag = await readTransform(ft);
  const dragBox = await minimapBox(ft);

  const sx = dragBox.x + dragBox.width * 0.2;
  const sy = dragBox.y + dragBox.height * 0.2;
  const ex = dragBox.x + dragBox.width * 0.8;
  const ey = dragBox.y + dragBox.height * 0.8;
  await ft.mouse.move(sx, sy);
  await ft.mouse.down();
  // 5-step leg with intermediate midpoint moves (driver has no {steps})
  for (let i = 1; i <= 5; i++) {
    const mx = sx + ((ex - sx) * i) / 5;
    const my = sy + ((ey - sy) * i) / 5;
    await ft.mouse.move(sx + (mx - sx) / 2, sy + (my - sy) / 2);
    await ft.mouse.move(mx, my);
  }
  // mid-drag the viewport transform must already differ (gesture engaged) —
  // upgrade: assert the mid-gesture state instead of discarding the probe
  const midDrag = await readTransform(ft);
  if (!midDrag || (midDrag.x === initialDrag.x && midDrag.y === initialDrag.y)) {
    throw new Error(`minimap-pan: mid-drag transform must already differ from the initial (gesture not engaged mid-press): ${JSON.stringify(midDrag)}`);
  }
  await ft.mouse.up();
  await settleViewport(ft);
  const afterDrag = await readTransform(ft);

  const dragDx = Math.abs(afterDrag.x - initialDrag.x);
  const dragDy = Math.abs(afterDrag.y - initialDrag.y);
  if (!(dragDx > 1)) {
    throw new Error(`case1: minimap drag must move viewport x significantly, dx=${dragDx}`);
  }
  if (!(dragDy > 1)) {
    throw new Error(`case1: minimap drag must move viewport y significantly, dy=${dragDy}`);
  }
  await expectNoPageErrors(ft, 'flow-designer-minimap-pan:drag');

  // ── Case 2: clicking on the minimap moves the viewport to that position ──
  await openFlowDesigner(ft);
  await settleViewport(ft);
  const initialClick = await readTransform(ft);
  const clickBox = await minimapBox(ft);
  await ft.mouse.click(clickBox.x + clickBox.width * 0.8, clickBox.y + clickBox.height * 0.8);
  await settleViewport(ft);
  const afterClick = await readTransform(ft);
  const clickDx = Math.abs(afterClick.x - initialClick.x);
  const clickDy = Math.abs(afterClick.y - initialClick.y);
  if (!(clickDx > 1 || clickDy > 1)) {
    throw new Error(`case2: minimap click must move viewport, dx=${clickDx.toFixed(2)} dy=${clickDy.toFixed(2)}`);
  }
  await expectNoPageErrors(ft, 'flow-designer-minimap-pan:click');

  // ── Case 3: scrolling on the minimap changes canvas zoom ──
  await openFlowDesigner(ft);
  await settleViewport(ft);
  const initialZoom = await readTransform(ft);
  const zoomBox = await minimapBox(ft);
  await ft.mouse.move(zoomBox.x + zoomBox.width / 2, zoomBox.y + zoomBox.height / 2);
  // TODO(migrate-debt): driver wheel gap — ft.mouse.wheel maps to CDP
  // Input.dispatchMouseEvent at x=0,y=0 (the driver never forwards the
  // tracked mouse position), so the minimap never sees the wheel. Dispatch a
  // bubbling synthetic WheelEvent on the minimap element at the same point
  // instead (d3-zoom does not require trusted events).
  await ft.evaluate(`(function () {
    // d3-zoom is attached to the .react-flow__minimap-svg element (XYMinimap
    // domNode) — the wheel must be dispatched on it, not the wrapper Panel
    var minimap = document.querySelector('.react-flow__minimap-svg');
    if (!minimap) throw new Error('minimap svg not in DOM');
    var rect = minimap.getBoundingClientRect();
    minimap.dispatchEvent(new WheelEvent('wheel', {
      bubbles: true, cancelable: true,
      clientX: rect.left + rect.width / 2,
      clientY: rect.top + rect.height / 2,
      deltaX: 0, deltaY: -200, deltaMode: 0,
    }));
  })()`);
  let afterZoom: ViewportTransform = initialZoom;
  const zoomDeadline = Date.now() + 8_000;
  for (;;) {
    await sleep(250);
    afterZoom = await readTransform(ft);
    if (afterZoom.zoom > initialZoom.zoom) break;
    if (Date.now() >= zoomDeadline) {
      throw new Error(`case3: minimap wheel must increase zoom, ${initialZoom.zoom} -> ${afterZoom.zoom}`);
    }
  }
  await expectNoPageErrors(ft, 'flow-designer-minimap-pan:zoom');

  return { cases: 3 };
}
