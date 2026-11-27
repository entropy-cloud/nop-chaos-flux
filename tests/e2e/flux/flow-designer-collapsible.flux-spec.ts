import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E5 T4 Wave 10 adjudication: zero converted sites. All 28 locator handles
 * are .react-flow__node internal parts with no cid anchor (Wave 4/5/6
 * flow-designer family adjudication); the two evaluate sites are edge/
 * viewport probe faces. Phase 3 terminal adjudication.
 */

/**
 * Flow-designer panel collapse/expand contract (palette + inspector) and the
 * canvas-width redistribution invariant.
 *
 * Migrated from tests/e2e/flow-designer-collapsible.spec.ts (E3 Wave 9, engine
 * swap). Adaptations (Wave 1–8 playbook):
 * - fresh-page isolation per case → '/#/' bounce + stability gate, then
 *   '/#/flow-designer' (a non-hash goto navigates the document and destroys
 *   the runner's CDP evaluation context).
 * - canvas.evaluate(offsetWidth) → whole-page ft.evaluate string probe
 *   (TODO(migrate-debt): no driver locator.evaluate equivalent).
 * - networkidle settle → kernel stability gate.
 *
 * Strength upgrades (above the old spec):
 * - each case ends with a kernel-tracked error check (expectNoPageErrors with
 *   per-case markers); the old spec had no per-case error scoping.
 * - the width case additionally asserts the canvas stays > 300px wide in every
 *   state (a degenerate 0-width canvas would trivially satisfy the
 *   monotonicity comparisons).
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openFlowDesigner(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/flow-designer');
  await ft.expectWeb(ft.locator('.react-flow__node')).toHaveCount(6, { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator('.react-flow__node').first()).toBeVisible({ timeoutMs: 15_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
}

/**
 * The collapse/expand state lives in a store that survives the '/#/' bounce
 * (the old Playwright spec got a fresh page per case; the flux runner session
 * persists), so every case normalizes both panels to expanded first.
 */
async function resetPanelsExpanded(ft: FtGlobal): Promise<void> {
  if (await ft.locator('[data-testid="left-panel-collapsed"]').isVisible({ timeoutMs: 1_000 }).catch(() => false)) {
    await ft.locator('[data-testid="expand-left-panel"]').click();
    await ft.expectWeb(ft.locator('[data-testid="left-panel-expanded"]')).toBeVisible({ timeoutMs: 5_000 });
  }
  if (await ft.locator('[data-testid="right-panel-collapsed"]').isVisible({ timeoutMs: 1_000 }).catch(() => false)) {
    await ft.locator('[data-testid="expand-right-panel"]').click();
    await ft.expectWeb(ft.locator('[data-testid="right-panel-expanded"]')).toBeVisible({ timeoutMs: 5_000 });
  }
}

const CANVAS_WIDTH_PROBE = `(function () {
  var el = document.querySelector('[data-testid="canvas"]');
  return el ? (el).offsetWidth : null;
})()`;

async function readCanvasWidth(ft: FtGlobal): Promise<number> {
  const width = await ft.evaluate<number | null>(CANVAS_WIDTH_PROBE);
  if (typeof width !== 'number') throw new Error('canvas [data-testid="canvas"] must be readable');
  return width;
}

export default async function flowDesignerCollapsible(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ── Case 1: collapses palette panel via collapse button ──
  await openFlowDesigner(ft);
  await resetPanelsExpanded(ft);
  const paletteExpanded = ft.locator('[data-testid="left-panel-expanded"]');
  const paletteCollapsed = ft.locator('[data-testid="left-panel-collapsed"]');
  await ft.expectWeb(paletteExpanded).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(paletteCollapsed).toHaveCount(0, { timeoutMs: 5_000 });
  await ft.locator('[data-testid="collapse-palette"]').click();
  await ft.expectWeb(paletteExpanded).toHaveCount(0, { timeoutMs: 5_000 });
  await ft.expectWeb(paletteCollapsed).toBeVisible({ timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'flow-designer-collapsible:collapse-palette');

  // ── Case 2: expands palette panel via expand button ──
  await openFlowDesigner(ft);
  await resetPanelsExpanded(ft);
  await ft.expectWeb(paletteExpanded).toBeVisible({ timeoutMs: 10_000 });
  await ft.locator('[data-testid="collapse-palette"]').click();
  await ft.expectWeb(paletteExpanded).toHaveCount(0, { timeoutMs: 5_000 });
  await ft.expectWeb(paletteCollapsed).toBeVisible({ timeoutMs: 5_000 });
  await ft.locator('[data-testid="expand-left-panel"]').click();
  await ft.expectWeb(paletteCollapsed).toHaveCount(0, { timeoutMs: 5_000 });
  await ft.expectWeb(paletteExpanded).toBeVisible({ timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'flow-designer-collapsible:expand-palette');

  // ── Case 3: collapses inspector panel via collapse button ──
  await openFlowDesigner(ft);
  await resetPanelsExpanded(ft);
  const inspectorExpanded = ft.locator('[data-testid="right-panel-expanded"]');
  const inspectorCollapsed = ft.locator('[data-testid="right-panel-collapsed"]');
  await ft.expectWeb(inspectorExpanded).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(inspectorCollapsed).toHaveCount(0, { timeoutMs: 5_000 });
  await ft.locator('[data-testid="collapse-inspector"]').click();
  await ft.expectWeb(inspectorExpanded).toHaveCount(0, { timeoutMs: 5_000 });
  await ft.expectWeb(inspectorCollapsed).toBeVisible({ timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'flow-designer-collapsible:collapse-inspector');

  // ── Case 4: expands inspector panel via expand button ──
  await openFlowDesigner(ft);
  await resetPanelsExpanded(ft);
  await ft.expectWeb(inspectorExpanded).toBeVisible({ timeoutMs: 10_000 });
  await ft.locator('[data-testid="collapse-inspector"]').click();
  await ft.expectWeb(inspectorExpanded).toHaveCount(0, { timeoutMs: 5_000 });
  await ft.expectWeb(inspectorCollapsed).toBeVisible({ timeoutMs: 5_000 });
  await ft.locator('[data-testid="expand-right-panel"]').click();
  await ft.expectWeb(inspectorCollapsed).toHaveCount(0, { timeoutMs: 5_000 });
  await ft.expectWeb(inspectorExpanded).toBeVisible({ timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'flow-designer-collapsible:expand-inspector');

  // ── Case 5: collapses both panels simultaneously ──
  await openFlowDesigner(ft);
  await resetPanelsExpanded(ft);
  await ft.expectWeb(paletteExpanded).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(inspectorExpanded).toBeVisible({ timeoutMs: 10_000 });
  await ft.locator('[data-testid="collapse-palette"]').click();
  await ft.locator('[data-testid="collapse-inspector"]').click();
  await ft.expectWeb(paletteExpanded).toHaveCount(0, { timeoutMs: 5_000 });
  await ft.expectWeb(paletteCollapsed).toBeVisible({ timeoutMs: 5_000 });
  await ft.expectWeb(inspectorExpanded).toHaveCount(0, { timeoutMs: 5_000 });
  await ft.expectWeb(inspectorCollapsed).toBeVisible({ timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'flow-designer-collapsible:collapse-both');

  // ── Case 6: expands both panels back ──
  await openFlowDesigner(ft);
  await resetPanelsExpanded(ft);
  await ft.locator('[data-testid="collapse-palette"]').click();
  await ft.locator('[data-testid="collapse-inspector"]').click();
  await ft.expectWeb(paletteExpanded).toHaveCount(0, { timeoutMs: 5_000 });
  await ft.expectWeb(inspectorExpanded).toHaveCount(0, { timeoutMs: 5_000 });
  await ft.locator('[data-testid="expand-left-panel"]').click();
  await ft.locator('[data-testid="expand-right-panel"]').click();
  await ft.expectWeb(paletteCollapsed).toHaveCount(0, { timeoutMs: 5_000 });
  await ft.expectWeb(paletteExpanded).toBeVisible({ timeoutMs: 5_000 });
  await ft.expectWeb(inspectorCollapsed).toHaveCount(0, { timeoutMs: 5_000 });
  await ft.expectWeb(inspectorExpanded).toBeVisible({ timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'flow-designer-collapsible:expand-both');

  // ── Case 7: canvas width changes after collapse and expand ──
  await openFlowDesigner(ft);
  await resetPanelsExpanded(ft);
  await sleep(300);
  const initialWidth = await readCanvasWidth(ft);
  if (!(initialWidth > 300)) throw new Error(`canvas must be wide open initially, got ${initialWidth}px`);

  await ft.locator('[data-testid="collapse-palette"]').click();
  await sleep(400);
  const afterPaletteCollapse = await readCanvasWidth(ft);
  if (!(afterPaletteCollapse > 300)) throw new Error(`canvas degenerate after palette collapse: ${afterPaletteCollapse}px`);
  if (!(afterPaletteCollapse > initialWidth)) {
    throw new Error(`canvas must grow when the palette collapses, ${initialWidth} -> ${afterPaletteCollapse}`);
  }

  await ft.locator('[data-testid="collapse-inspector"]').click();
  await sleep(400);
  const afterBothCollapse = await readCanvasWidth(ft);
  if (!(afterBothCollapse > 300)) throw new Error(`canvas degenerate after both collapse: ${afterBothCollapse}px`);
  if (!(afterBothCollapse > afterPaletteCollapse)) {
    throw new Error(`canvas must grow further when the inspector collapses, ${afterPaletteCollapse} -> ${afterBothCollapse}`);
  }

  await ft.locator('[data-testid="expand-left-panel"]').click();
  await sleep(400);
  const afterPaletteExpand = await readCanvasWidth(ft);
  if (!(afterPaletteExpand < afterBothCollapse)) {
    throw new Error(`canvas must shrink when the palette expands, ${afterBothCollapse} -> ${afterPaletteExpand}`);
  }

  await ft.locator('[data-testid="expand-right-panel"]').click();
  await sleep(400);
  const finalWidth = await readCanvasWidth(ft);
  if (!(finalWidth < afterPaletteExpand)) {
    throw new Error(`canvas must shrink when the inspector expands, ${afterPaletteExpand} -> ${finalWidth}`);
  }
  if (finalWidth !== initialWidth) {
    throw new Error(`canvas width must return to the initial value, initial ${initialWidth} final ${finalWidth}`);
  }
  await expectNoPageErrors(ft, 'flow-designer-collapsible:canvas-width-cycle');

  return { cases: 7 };
}
