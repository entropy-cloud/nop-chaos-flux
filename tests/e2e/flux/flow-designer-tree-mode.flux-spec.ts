import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * Migrated from tests/e2e/flow-designer-tree-mode.spec.ts (E3 Wave 9).
 *
 * Adaptations (Wave 1–8 playbook):
 * - The old "Sign in" prelude was dead code (the playground has no auth gate)
 *   and is dropped — same as the interaction-state-flow-designer sibling.
 * - page.goto('/') + "Visual Workflow" button click → '/#/' bounce +
 *   '/#/flow-designer' direct route (reload is disabled in the flux runner;
 *   the button navigation lands on the same route).
 * - waitForTimeout(1500) settles → kernel stability gates.
 * - locator.evaluate/evaluateAll → whole-page ft.evaluate string probes
 *   (TODO(migrate-debt): no driver locator.evaluate equivalent — the node-body
 *   computed-style read and the pairwise node-overlap scan run as single
 *   string evals).
 * - toHaveAttribute('d', /M/) regex → whole-page reads asserting every edge
 *   path carries a "M"-anchored path data string (Playwright toHaveAttribute
 *   in the driver takes exact strings only).
 * - raw expect() → if/throw guards with the same thresholds.
 *
 * E5 T4 Wave 4 semantic rewrite: adjudicated zero-rewrite. No bare-testid
 * element-arrival gate exists in this spec to convert to the semantic
 * visible-gate helper. Residuals (Phase 3 terminal adjudication): the
 * arrival gates target react-flow canvas internals (`.react-flow`,
 * `.react-flow__node` first/count) — flow-designer canvas pages have no cid
 * anchor (registered kernel gap ③); the designer-node-body arrival gate is a
 * data-slot internal; the node-rect / computed-style / edge-integrity /
 * box-geometry reads are in-page string-eval probes with no kernel semantic
 * equivalent (migrate-debt-registered).
 *
 * Strength upgrades (above the old spec):
 * - Cases 1 and 4: the "M"-anchored `d` check covers ALL edge paths, not just
 *   the first one; case 1 also asserts every edge path sits inside an edge
 *   group (pathCount === groupCount is now element-paired, not just counted).
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openTreeDesigner(ft: FtGlobal, example: string): Promise<void> {
  // '/#/' bounce so the designer page remounts (never '/' — a non-hash goto
  // navigates the document and destroys the runner's CDP evaluation context)
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/flow-designer');
  await ft.expectWeb(ft.locator('.react-flow')).toBeVisible({ timeoutMs: 45_000 });
  await ft.expectWeb(ft.locator('.react-flow__node').first()).toBeVisible({ timeoutMs: 45_000 });

  const exampleTab = ft.getByRole('tab', { name: example });
  if (await exampleTab.isVisible({ timeoutMs: 3_000 }).catch(() => false)) {
    await exampleTab.click();
    await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 });
  }
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  // the tree canvas refits ~300ms after init (ux-r12 tft6); stability gate
  // replaces the old waitForTimeout(1500) settle
  await sleep(400);
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
}

interface EdgeReading {
  groupCount: number;
  pathCount: number;
  badPaths: string[];
}

function edgeIntegrityProbe(): string {
  return `(function () {
    var groups = document.querySelectorAll('.react-flow__edge');
    var paths = document.querySelectorAll('.react-flow__edge path.react-flow__edge-path');
    var badPaths = [];
    for (var i = 0; i < paths.length; i++) {
      var d = paths[i].getAttribute('d') || '';
      if (d.charAt(0) !== 'M' || d.length < 2) badPaths.push(d);
    }
    return { groupCount: groups.length, pathCount: paths.length, badPaths: badPaths };
  })()`;
}


/**
 * E5 T4 Wave 6 semantic rewrite adjudication: zero converted sites in this
 * spec. gates target `.react-flow` internals and `[data-slot="designer-node-body"]` handles (no bare-testid root); node counts are count reads.
 */
export default async function flowDesignerTreeMode(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ── Case 1: dingtalk tree mode mounts with projected nodes and zero page
  // errors ──
  await openTreeDesigner(ft, '钉钉审批流');
  const nodeCount = await ft.locator('.react-flow__node').count();
  if (!(nodeCount > 5)) {
    throw new Error(`tree-mode: dingtalk tree must project more than 5 nodes, got ${nodeCount}`);
  }
  const edges = (await ft.evaluate<EdgeReading>(edgeIntegrityProbe())) as EdgeReading;
  if (edges.groupCount !== 11) {
    throw new Error(`tree-mode: expected 11 edge groups, got ${edges.groupCount}`);
  }
  if (edges.pathCount !== 11) {
    throw new Error(`tree-mode: expected 11 edge paths, got ${edges.pathCount}`);
  }
  // strength upgrade: every edge path (not just the first) must carry
  // "M"-anchored path data
  if (edges.badPaths.length !== 0) {
    throw new Error(`tree-mode: all edge paths must be M-anchored, bad: ${JSON.stringify(edges.badPaths)}`);
  }
  await expectNoPageErrors(ft, 'flow-designer-tree-mode:dingtalk-mount');

  // ── Case 2: dingtalk tree nodes use fixed geometry footprints with clipped
  // inner bodies ──
  await openTreeDesigner(ft, '钉钉审批流');
  await ft.expectWeb(ft.locator('[data-slot="designer-node-body"]').first()).toBeVisible({ timeoutMs: 10_000 });
  // TODO(migrate-debt): locator.evaluate gap — the computed-style read runs as
  // a whole-page eval on the first designer-node-body
  const box = await ft.evaluate<{ boxSizing: string; overflow: string; width: number; height: number } | null>(
    `(function () {
      var el = document.querySelector('[data-slot="designer-node-body"]');
      if (!el) return null;
      var style = getComputedStyle(el);
      var rect = el.getBoundingClientRect();
      return { boxSizing: style.boxSizing, overflow: style.overflow, width: rect.width, height: rect.height };
    })()`,
  );
  if (box === null) throw new Error('tree-mode: designer-node-body must be present in the DOM');
  if (box.boxSizing !== 'border-box') {
    throw new Error(`tree-mode: node body must be border-box, got ${box.boxSizing}`);
  }
  if (box.overflow !== 'hidden') {
    throw new Error(`tree-mode: node body must clip inner content (overflow hidden), got ${box.overflow}`);
  }
  if (!(box.width > 0) || !(box.height > 0)) {
    throw new Error(`tree-mode: node body must have a non-zero footprint, got ${JSON.stringify(box)}`);
  }
  await expectNoPageErrors(ft, 'flow-designer-tree-mode:node-footprint');

  // ── Case 3: dingtalk tree split/merge edges avoid node collisions (DOM
  // bounds) ──
  await openTreeDesigner(ft, '钉钉审批流');
  // TODO(migrate-debt): locator.evaluateAll gap — the pairwise overlap scan
  // runs as a single whole-page eval (same rect semantics as the old
  // evaluateAll: viewport-space bounding boxes)
  const nodeRects = await ft.evaluate<Array<{ left: number; top: number; right: number; bottom: number }>>(
    `(function () {
      return Array.prototype.slice.call(document.querySelectorAll('.react-flow__node')).map(function (node) {
        var rect = node.getBoundingClientRect();
        return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
      });
    })()`,
  );
  if (!(nodeRects.length > 5)) {
    throw new Error(`tree-mode: overlap scan needs the projected tree, got ${nodeRects.length} nodes`);
  }
  for (let i = 0; i < nodeRects.length; i += 1) {
    for (let j = i + 1; j < nodeRects.length; j += 1) {
      const a = nodeRects[i];
      const b = nodeRects[j];
      const overlapX = a.left < b.right && b.left < a.right;
      const overlapY = a.top < b.bottom && b.top < a.bottom;
      if (overlapX && overlapY) {
        throw new Error(`tree-mode: node ${i} overlaps node ${j}`);
      }
    }
  }
  await expectNoPageErrors(ft, 'flow-designer-tree-mode:node-collisions');

  // ── Case 4: action-flow tree mounts and renders without errors ──
  await openTreeDesigner(ft, 'Action 编排');
  const actionNodeCount = await ft.locator('.react-flow__node').count();
  if (!(actionNodeCount > 3)) {
    throw new Error(`tree-mode: action-flow tree must project more than 3 nodes, got ${actionNodeCount}`);
  }
  const actionEdges = (await ft.evaluate<EdgeReading>(edgeIntegrityProbe())) as EdgeReading;
  if (!(actionEdges.pathCount > 0)) {
    throw new Error('tree-mode: action-flow tree must render at least one edge path');
  }
  // strength upgrade: every edge path (not just the first) must carry
  // "M"-anchored path data
  if (actionEdges.badPaths.length !== 0) {
    throw new Error(`tree-mode: action-flow edge paths must be M-anchored, bad: ${JSON.stringify(actionEdges.badPaths)}`);
  }
  await expectNoPageErrors(ft, 'flow-designer-tree-mode:action-flow-mount');

  return { cases: 4 };
}
