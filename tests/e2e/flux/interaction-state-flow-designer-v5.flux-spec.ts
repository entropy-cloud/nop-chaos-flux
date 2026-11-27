import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * IS-1 (plan 544 Phase 4) V5 sequence — Esc/cancel paths leave zero trace on
 * the flow-designer canvas: add-node menu Esc cancel and workflow context
 * menu Esc cancel must both restore viewport/selection/node readings.
 * Second consumer of the canvas-sequence template (helpers/flow-canvas-
 * sequence.ts); evidence from the Phase 4 four-tab review
 * (docs/audits/interaction-state/is1-flow-designer/) codified as regression.
 *
 * Migrated from tests/e2e/interaction-state-flow-designer-v5.spec.ts
 * (E3 batch 5).
 * TODO(migrate-debt): evaluate fallback — the driver mouse bridge is left-button
 * only (no button option on down/click), so the old trusted right-click is
 * replaced by a bubbling synthetic `contextmenu` MouseEvent (button: 2, real
 * element center coordinates) dispatched via ft.evaluate; React's delegated
 * onContextMenu handler opens the same designer-context-menu.
 * Strength upgrades: the old post-Escape waitForTimeout(400)/1200 sleeps are
 * replaced by kernel stability gates before re-reading, the before/after
 * transform/selection readings are compared as EXACT string/number equality,
 * and each case ends with a kernel expectNoPageErrors check.
 *
 * E5 T4 Wave 5 semantic rewrite adjudication: zero converted sites in this
 * spec. Every arrival gate targets flow-designer canvas internals (the
 * .react-flow viewport/node family — react-flow pages are assumed to have no
 * kernel cid anchor, registered gap ③ / never-convert class), the
 * add-node menu gate is a role selector, and the context-menu arrival gate
 * targets the designer chrome menu which lives outside the renderer cid
 * registry (designer app-chrome family). The transform/selection/node reads
 * are in-page evaluate probes over the canvas DOM (registered irreplaceable
 * debt, no kernel semantic equivalent). Phase 3 terminal adjudication.
 */

interface ViewportReadings {
  transform: string | null;
  nodeCount: number;
  selectedCount: number;
  menuCount: number;
}

const READINGS_EXPRESSION = `(() => ({
  transform: document.querySelector('.react-flow__viewport')?.getAttribute('style') ?? null,
  nodeCount: document.querySelectorAll('.react-flow__node').length,
  selectedCount: document.querySelectorAll('.react-flow__node.selected').length,
  menuCount: document.querySelectorAll('[role="menu"]').length,
}))()`;

async function readViewportReadings(ft: FtGlobal): Promise<ViewportReadings> {
  return (await ft.evaluate(READINGS_EXPRESSION)) as ViewportReadings;
}

async function openFlowDesigner(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/flow-designer');
  await ft.expectWeb(ft.locator('.react-flow')).toBeVisible({ timeoutMs: 45_000 });
  // Default workflow tab only needs a mounted canvas — its node count is
  // schema-owned (currently 10); the 6-node contract belongs to the 钉钉 tree
  // tab and is gated by the readings below.
  await ft.expectWeb(ft.locator('.react-flow__node').first()).toBeVisible({ timeoutMs: 45_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
}

/** Switches to a designer tab and waits for the remounted canvas to settle. */
async function openDesignerTab(ft: FtGlobal, tabName: string): Promise<void> {
  await ft.getByRole('tab', { name: tabName }).click();
  await ft.expectWeb(ft.locator('.react-flow__node').first()).toBeVisible({ timeoutMs: 30_000 });
  // the tree canvas refits ~300ms after init (ux-r12 tft6); stability gate
  // replaces the old waitForTimeout(1200) settle
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
}

function fail(label: string, before: ViewportReadings, after: ViewportReadings): Error {
  return new Error(
    `${label}: before=${JSON.stringify(before)} after=${JSON.stringify(after)}`,
  );
}

export default async function interactionStateFlowDesignerV5(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // Case 1: add-node menu Esc cancel leaves viewport/selection unchanged
  await openFlowDesigner(ft);
  await openDesignerTab(ft, '钉钉审批流');

  const before = await readViewportReadings(ft);
  await ft.locator('button[aria-label="添加节点"], button[aria-label="Add node"]').first().click();
  await ft.expectWeb(ft.locator('[role="menuitem"]').first()).toBeVisible({ timeoutMs: 5_000 });
  await ft.keyboard.press('Escape');
  // stability gate replaces the old waitForTimeout(400)
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  const after = await readViewportReadings(ft);

  if (after.menuCount !== 0) throw fail('menu not closed by Escape', before, after);
  if (after.transform !== before.transform) throw fail('viewport transform changed (V5)', before, after);
  if (after.selectedCount !== before.selectedCount) throw fail('selection changed (V5)', before, after);
  if (after.nodeCount !== before.nodeCount) throw fail('node count changed (V5)', before, after);

  await expectNoPageErrors(ft, 'interaction-state-flow-designer-v5:add-node-menu-esc');

  // Case 2: workflow context menu Esc cancel leaves readings unchanged
  await openFlowDesigner(ft);
  await ft.expectWeb(ft.locator('.react-flow__node').nth(1)).toBeVisible({ timeoutMs: 30_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });

  const beforeCtx = await readViewportReadings(ft);

  // Right-click replacement: no trusted right-button in the driver bridge
  // (see TODO(migrate-debt) in the header).
  const ctxMenuOpened = await ft.evaluate(`(() => {
    const node = document.querySelectorAll('.react-flow__node')[1];
    if (!node) return 'missing-node';
    const rect = node.getBoundingClientRect();
    node.dispatchEvent(new MouseEvent('contextmenu', {
      bubbles: true, cancelable: true,
      button: 2, buttons: 2,
      clientX: rect.left + rect.width / 2,
      clientY: rect.top + rect.height / 2,
    }));
    return 'dispatched';
  })()`);
  if (ctxMenuOpened !== 'dispatched') {
    throw new Error(`interaction-state-flow-designer-v5: could not dispatch contextmenu: ${String(ctxMenuOpened)}`);
  }
  await ft.expectWeb(ft.locator('[data-testid="designer-context-menu"]')).toBeVisible({ timeoutMs: 5_000 });
  await ft.keyboard.press('Escape');
  // stability gate replaces the old waitForTimeout(400)
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  const afterCtx = await readViewportReadings(ft);

  if (afterCtx.menuCount !== 0) throw fail('context menu not closed by Escape', beforeCtx, afterCtx);
  if (afterCtx.transform !== beforeCtx.transform) throw fail('viewport transform changed (V5)', beforeCtx, afterCtx);
  if (afterCtx.selectedCount !== beforeCtx.selectedCount) throw fail('selection changed (V5)', beforeCtx, afterCtx);

  await expectNoPageErrors(ft, 'interaction-state-flow-designer-v5:context-menu-esc');

  return { cases: 2 };
}
