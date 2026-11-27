import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * IS-1 (plan 544) interaction-sequence specs for #/flow-designer.
 * Convictions cite programmatic readings (graph coordinates via the viewport
 * DOMMatrix), never screenshots — docs/skills/interaction-state-audit-prompt.md.
 *
 * Migrated from tests/e2e/interaction-state-flow-designer.spec.ts (E3 Wave 8,
 * engine swap + assertTrackedPageErrors upgraded to kernel white-box
 * expectNoPageErrors with per-case markers). Run with an extended runner
 * budget: `--timeout 300000` (5 cases, each remounting the flow-designer
 * canvas; the flux runner defaults to 30s per spec).
 *
 * Adaptations (Wave 1–8 playbook):
 * - helpers/flow-canvas-sequence.ts bootstrap → inline openFlowDesigner /
 *   openDesignerTab (same as the interaction-state-flow-designer-v5 sibling;
 *   the old "Sign in" prelude was dead code — the playground has no auth gate).
 * - page.evaluate(fn, arg) probes → whole-page ft.evaluate string probes with
 *   the band interpolated (TODO(migrate-debt): no driver locator.evaluate /
 *   evaluate-argument equivalent).
 * - waitForTimeout settles → kernel stability gates / sleep helper.
 * - click({ button: 'right' }) has no driver equivalent (left-button-only
 *   mouse bridge) → bubbling synthetic `contextmenu` MouseEvent (button: 2,
 *   real node center coordinates) via ft.evaluate — same replacement the v5
 *   sibling proved opens the designer context menu.
 * - raw expect() assertions → if/throw guards with the same thresholds.
 * - waitForFunction-style re-reads → explicit poll loops.
 *
 * Strength upgrades (above the old spec):
 * - V4 midpoint cases: chain/leaf accounting is asserted to cover ALL add-node
 *   buttons on the canvas (chainPairCount + leafButtonCount === buttonCount),
 *   closing the vacuous-pass window where an unpaired button would be counted
 *   as neither.
 * - V2: after the delete leg the context menu is asserted fully closed
 *   (no [role="menu"] residue) alongside the transform/nodeCount equality.
 */

type TabName = '钉钉审批流' | 'Action 编排';

// Demo-schema constants (dingtalk-workflow-tree-schema.json layerSpacing: 100;
// action-flow-tree-schema.json layerSpacing: 80) — the legal chain-gap band is
// [MIN_CHAIN_GAP=60, layerSpacing]. Merge-zone continuations sit at
// MIN_MERGE_GAP=120 and are excluded, so the strict midpoint assertion only
// ever sees true chain pairs.
const CHAIN_GAP_BAND_BY_TAB: Record<TabName, { min: number; max: number }> = {
  钉钉审批流: { min: 60, max: 100 },
  'Action 编排': { min: 60, max: 80 },
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openFlowDesigner(ft: FtGlobal): Promise<void> {
  // '/#/' (never '/' — a non-hash goto navigates the document and destroys the
  // runner's CDP evaluation context); bounce so the designer page remounts
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/flow-designer');
  await ft.expectWeb(ft.locator('.react-flow')).toBeVisible({ timeoutMs: 45_000 });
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

interface PlusButtonGeometryReading {
  buttonCount: number;
  chainPairCount: number;
  leafButtonCount: number;
  chainOffsets: number[];
  clippedLeafButtons: number;
}

/**
 * V4 readings for tree-mode canvases (ported helpers/flow-canvas-sequence.ts
 * readPlusButtonGeometry to a whole-page string eval): every chain "add-node"
 * button paired with its structurally-identified child (centered below, gap
 * inside the demo's chain-gap band) must center on the parent-child gap
 * midpoint; leaf buttons get the weak not-clipped assertion.
 */
function plusButtonGeometryProbe(band: { min: number; max: number }): string {
  return `(function () {
    var viewport = document.querySelector('.react-flow__viewport');
    var matrix = new DOMMatrixReadOnly(getComputedStyle(viewport).transform);
    var toGraphY = function (screenY) { return (screenY - matrix.f) / matrix.a; };
    var toGraphX = function (screenX) { return (screenX - matrix.e) / matrix.a; };
    var nodes = Array.prototype.slice.call(document.querySelectorAll('.react-flow__node')).map(function (el) {
      var r = el.getBoundingClientRect();
      return { el: el, left: toGraphX(r.left), right: toGraphX(r.right), top: toGraphY(r.top), bottom: toGraphY(r.bottom) };
    });
    var canvasRect = document.querySelector('.react-flow').getBoundingClientRect();
    var labels = ['添加节点', 'Add node'];
    var buttons = Array.prototype.slice.call(document.querySelectorAll('button')).filter(function (b) {
      return labels.indexOf(b.getAttribute('aria-label')) >= 0;
    });
    var chainPairCount = 0, leafButtonCount = 0, clippedLeafButtons = 0;
    var chainOffsets = [];
    for (var i = 0; i < buttons.length; i++) {
      var btn = buttons[i];
      var nodeEl = btn.closest('.react-flow__node');
      if (!nodeEl) continue;
      var rect = btn.getBoundingClientRect();
      var parent = null;
      for (var j = 0; j < nodes.length; j++) if (nodes[j].el === nodeEl) { parent = nodes[j]; break; }
      if (!parent) continue;
      var btnCenterX = toGraphX(rect.left + rect.width / 2);
      var btnCenterY = toGraphY(rect.top + rect.height / 2);
      var child = null, best = Infinity;
      for (var k = 0; k < nodes.length; k++) {
        var n = nodes[k];
        if (n.el === nodeEl) continue;
        if (n.top < parent.bottom - 2) continue;
        var gap = n.top - parent.bottom;
        if (gap < ${band.min} || gap > ${band.max}) continue;
        if (btnCenterX < n.left - 2 || btnCenterX > n.right + 2) continue;
        if (gap < best) { best = gap; child = n; }
      }
      if (child) {
        chainPairCount += 1;
        chainOffsets.push(Math.round((btnCenterY - (parent.bottom + child.top) / 2) * 10) / 10);
      } else {
        leafButtonCount += 1;
        var clipped = rect.left < canvasRect.left - 1 || rect.right > canvasRect.right + 1 ||
          rect.top < canvasRect.top - 1 || rect.bottom > canvasRect.bottom + 1;
        if (clipped) clippedLeafButtons += 1;
      }
    }
    return { buttonCount: buttons.length, chainPairCount: chainPairCount, leafButtonCount: leafButtonCount, chainOffsets: chainOffsets, clippedLeafButtons: clippedLeafButtons };
  })()`;
}


/**
 * E5 T4 Wave 8 semantic rewrite adjudication: zero converted sites in this
 * spec. gates are .react-flow/.react-flow__node internals, [role=menuitem], and designer context-panel testids (no cid anchor; Wave 4/6 react-flow family gap + designer app-chrome). Phase 3 terminal adjudication.
 */

export default async function interactionStateFlowDesigner(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ── Cases 1-2 (V4): chain plus-buttons center on the parent-child gap
  // midpoint, for both tree tabs ──
  for (const tab of ['钉钉审批流', 'Action 编排'] as TabName[]) {
    await openFlowDesigner(ft);
    await openDesignerTab(ft, tab);
    const reading = (await ft.evaluate<PlusButtonGeometryReading>(
      plusButtonGeometryProbe(CHAIN_GAP_BAND_BY_TAB[tab]),
    )) as PlusButtonGeometryReading;
    // sanity: the demo trees must expose chain pairs and leaf buttons,
    // otherwise the assertions below would pass vacuously.
    if (!(reading.chainPairCount > 0)) {
      throw new Error(`V4 ${tab}: chain pairs must be present, got ${JSON.stringify(reading)}`);
    }
    if (!(reading.leafButtonCount > 0)) {
      throw new Error(`V4 ${tab}: leaf buttons must be present, got ${JSON.stringify(reading)}`);
    }
    // strength upgrade: the chain/leaf pairing must account for every
    // add-node button on the canvas (no unclassified buttons)
    if (reading.chainPairCount + reading.leafButtonCount !== reading.buttonCount) {
      throw new Error(
        `V4 ${tab}: chain (${reading.chainPairCount}) + leaf (${reading.leafButtonCount}) must cover all ${reading.buttonCount} add-node buttons`,
      );
    }
    const badOffsets = reading.chainOffsets.filter((offset) => Math.abs(offset) > 2);
    if (badOffsets.length > 0) {
      throw new Error(`V4 ${tab}: chain button centers must sit within ±2px of the gap midpoint, got ${JSON.stringify(reading.chainOffsets)}`);
    }
    if (reading.clippedLeafButtons !== 0) {
      throw new Error(`V4 ${tab}: leaf buttons must not be clipped by the canvas, got ${reading.clippedLeafButtons} clipped`);
    }
    await expectNoPageErrors(ft, `interaction-state-flow-designer:v4-midpoint-${tab}`);
  }

  // ── Case 3 (V2): viewport transform persists across insert/delete.
  // Red evidence (pre-fix, stashed fix): insert snapped the controlled
  // viewport from translate(399.01px, 48px) scale(0.456) to identity.
  await openFlowDesigner(ft);
  await openDesignerTab(ft, '钉钉审批流');

  const readViewport = async (): Promise<{ transform: string | null; nodeCount: number; menuCount: number }> =>
    ft.evaluate(`(() => ({
      transform: document.querySelector('.react-flow__viewport')?.getAttribute('style') ?? null,
      nodeCount: document.querySelectorAll('.react-flow__node').length,
      menuCount: document.querySelectorAll('[role="menu"]').length,
    }))()`);
  // The initial fitView animates for a few hundred ms after the canvas
  // mounts; wait until the viewport transform string is stable across two
  // consecutive reads (replaces the old spec's implicit 1200ms settle).
  const stabilizeViewport = async (): Promise<void> => {
    const deadline = Date.now() + 10_000;
    let last = await readViewport();
    for (;;) {
      await sleep(400);
      const next = await readViewport();
      if (next.transform === last.transform) return;
      last = next;
      if (Date.now() >= deadline) throw new Error('V2: viewport transform never settled after tab open');
    }
  };
  await stabilizeViewport();
  const identity = 'transform: translate(0px, 0px) scale(1);';
  const before = await readViewport();
  if (before.transform === identity) {
    throw new Error('V2: onInit fitView must settle to a non-identity transform');
  }
  if (before.transform === null) throw new Error('V2: viewport transform style missing');

  const idsBefore = await ft.evaluate<string[]>(
    `Array.from(document.querySelectorAll('.react-flow__node')).map(function (n) { return n.getAttribute('data-id'); })`,
  );

  // insert leg
  await ft.locator('button[aria-label="添加节点"], button[aria-label="Add node"]').first().click();
  await ft.expectWeb(ft.locator('[role="menuitem"]').first()).toBeVisible({ timeoutMs: 5_000 });
  await ft.locator('[role="menuitem"]').first().click();
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await sleep(600);
  const afterInsert = await readViewport();
  if (afterInsert.nodeCount !== before.nodeCount + 1) {
    throw new Error(`V2: insert must add exactly one node, before ${before.nodeCount} after ${afterInsert.nodeCount}`);
  }
  if (afterInsert.transform !== before.transform) {
    throw new Error(`V2: insert must keep the viewport transform, before "${before.transform}" after "${afterInsert.transform}"`);
  }

  // delete leg: right-click the newly inserted node and delete it.
  // TODO(migrate-debt): driver mouse bridge is left-button only — trusted
  // right-click replaced by a synthetic contextmenu event (v5 sibling pattern)
  const newId = await ft.evaluate<string | null>(
    `(function (beforeIds) {
      var before = ${JSON.stringify(idsBefore)};
      var found = null;
      document.querySelectorAll('.react-flow__node').forEach(function (el) {
        var id = el.getAttribute('data-id');
        if (id && before.indexOf(id) < 0 && !found) found = id;
      });
      return found;
    })()`,
  );
  if (newId === null) throw new Error('V2: inserted node must be discoverable');
  await ft.evaluate(`(function () {
    var node = document.querySelector('.react-flow__node[data-id="${newId}"]');
    if (!node) throw new Error('inserted node not in DOM');
    var rect = node.getBoundingClientRect();
    node.dispatchEvent(new MouseEvent('contextmenu', {
      bubbles: true, cancelable: true,
      button: 2, buttons: 2,
      clientX: rect.left + rect.width / 2,
      clientY: rect.top + rect.height / 2,
    }));
  })()`);
  const deleteItem = ft.locator('[data-testid="designer-context-delete-node"]');
  await ft.expectWeb(deleteItem).toBeVisible({ timeoutMs: 5_000 });
  await deleteItem.click();
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await sleep(600);
  const afterDelete = await readViewport();
  if (afterDelete.nodeCount !== before.nodeCount) {
    throw new Error(`V2: delete must restore the node count, before ${before.nodeCount} after ${afterDelete.nodeCount}`);
  }
  if (afterDelete.transform !== before.transform) {
    throw new Error(`V2: delete must keep the viewport transform, before "${before.transform}" after "${afterDelete.transform}"`);
  }
  // strength upgrade: the context menu must be fully closed after the delete
  if (afterDelete.menuCount !== 0) {
    throw new Error(`V2: context menu must be closed after delete, got ${afterDelete.menuCount} open menu(s)`);
  }
  // The Undo leg lives at core level (tree-session.test.ts "undo/redo keeps
  // the viewport" regression guard): tree-mode tabs render no undo toolbar and
  // no keyboard undo shortcut, so there is no UI path to drive here.
  await expectNoPageErrors(ft, 'interaction-state-flow-designer:v2-viewport-persists');

  // ── Case 4 (V4-collision): chain plus-button does not intersect the branch
  // overlay hit area. On split-owner (condition) nodes the in-node chain
  // plus-button used to sit under the addCondition overlay (viewport-portal
  // z-order). Branch-group owners no longer render the in-node button.
  await openFlowDesigner(ft);
  await openDesignerTab(ft, '钉钉审批流');
  const collision = await ft.evaluate<{
    branchCount: number;
    chainCount: number;
    intersections: Array<{ overlap: number }>;
  }>(`(function () {
    var branch = Array.prototype.slice.call(document.querySelectorAll('button')).find(function (b) {
      return /添加分支|Add branch/i.test(b.getAttribute('aria-label') ?? '');
    });
    if (!branch) return { branchCount: 0, chainCount: 0, intersections: [] };
    var br = branch.getBoundingClientRect();
    var chain = Array.prototype.slice.call(document.querySelectorAll('button')).filter(function (b) {
      return /添加节点|Add node/i.test(b.getAttribute('aria-label') ?? '');
    });
    var intersections = [];
    for (var i = 0; i < chain.length; i++) {
      var r = chain[i].getBoundingClientRect();
      var overlapX = Math.min(br.right, r.right) - Math.max(br.left, r.left);
      var overlapY = Math.min(br.bottom, r.bottom) - Math.max(br.top, r.top);
      if (overlapX > 0 && overlapY > 0) intersections.push({ overlap: Math.round(overlapX * overlapY) });
    }
    return { branchCount: 1, chainCount: chain.length, intersections: intersections };
  })()`);
  if (collision.branchCount !== 1) throw new Error(`V4-collision: branch overlay must be present, got ${collision.branchCount}`);
  if (!(collision.chainCount > 0)) throw new Error('V4-collision: chain buttons must remain on non-owner nodes');
  if (collision.intersections.length !== 0) {
    throw new Error(`V4-collision: chain button must not intersect the branch overlay hit area, got ${JSON.stringify(collision.intersections)}`);
  }
  await expectNoPageErrors(ft, 'interaction-state-flow-designer:v4-collision');

  // ── Case 5 (V6): summary card boundaries perceivable and missing
  // placeholders visible ──
  await openFlowDesigner(ft);
  await ft.getByRole('tab', { name: '节点/边摘要' }).click();
  const panel = ft.locator('[data-testid="right-panel-expanded"]');
  await ft.expectWeb(panel).toBeVisible({ timeoutMs: 30_000 });
  await ft.expectWeb(panel.locator('.nop-designer-node-card').first()).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(panel.locator('.nop-designer-edge-row').first()).toBeVisible({ timeoutMs: 10_000 });

  const readings = await ft.evaluate<{
    nodeCard: { width: string; style: string; color: string; alpha: number } | null;
    edgeRow: { width: string; style: string; color: string; alpha: number } | null;
    emptyNodeHeight: number | null;
    emptyEdgeHeight: number | null;
    emptyEdgeText: string | null;
  }>(`(function () {
    var parseBorder = function (el) {
      var style = getComputedStyle(el);
      var match = style.borderColor.match(/rgba?\\(([^)]+)\\)/);
      var alpha = match ? Number(match[1].split(',')[3] ?? 1) : 1;
      return { width: style.borderWidth, style: style.borderStyle, color: style.borderColor, alpha: alpha };
    };
    var nodeCard = document.querySelector('.nop-designer-node-card:not([data-empty])');
    var edgeRow = document.querySelector('.nop-designer-edge-row:not([data-empty])');
    var emptyNode = document.querySelector('.nop-designer-node-card[data-empty="true"]');
    var emptyEdge = document.querySelector('.nop-designer-edge-row[data-empty="true"]');
    return {
      nodeCard: nodeCard ? parseBorder(nodeCard) : null,
      edgeRow: edgeRow ? parseBorder(edgeRow) : null,
      emptyNodeHeight: emptyNode ? emptyNode.getBoundingClientRect().height : null,
      emptyEdgeHeight: emptyEdge ? emptyEdge.getBoundingClientRect().height : null,
      emptyEdgeText: emptyEdge ? (emptyEdge.textContent ?? '').trim() : null
    };
  })()`);
  if (readings.nodeCard === null) throw new Error('V6: node card must be present in the summary panel');
  if (readings.edgeRow === null) throw new Error('V6: edge row must be present in the summary panel');
  if (readings.nodeCard.alpha !== 1) {
    throw new Error(`V6: node card resting border must be opaque, got ${JSON.stringify(readings.nodeCard)}`);
  }
  if (readings.edgeRow.alpha !== 1) {
    throw new Error(`V6: edge row resting border must be opaque, got ${JSON.stringify(readings.edgeRow)}`);
  }
  if (readings.emptyNodeHeight === null || !(readings.emptyNodeHeight > 0)) {
    throw new Error(`V6: missing node placeholder must have height, got ${readings.emptyNodeHeight}`);
  }
  if (readings.emptyEdgeHeight === null || !(readings.emptyEdgeHeight > 0)) {
    throw new Error(`V6: missing edge placeholder must have height, got ${readings.emptyEdgeHeight}`);
  }
  if (!readings.emptyEdgeText || readings.emptyEdgeText.length === 0) {
    throw new Error('V6: missing edge placeholder must carry perceivable text');
  }

  // state distinguishability: clicking selects the card (data-selected +
  // onMouseEnter focus) and the selected boundary reading must differ from
  // resting (computedStyle-level, not class-list-level).
  const card = panel.locator('.nop-designer-node-card:not([data-empty])').first();
  const restingColor = readings.nodeCard.color;
  await card.hover();
  await sleep(200);
  await ft.expectWeb(card).toHaveAttribute('data-selected', 'true', { timeoutMs: 5_000 });
  // TODO(migrate-debt): locator.evaluate gap — the selected-border read runs
  // as a whole-page eval on the first non-empty card
  const selectedColor = await ft.evaluate<string>(
    `(function () {
      var card = document.querySelector('.nop-designer-node-card:not([data-empty])');
      return card ? getComputedStyle(card).borderColor : null;
    })()`,
  );
  if (selectedColor === restingColor) {
    throw new Error(`V6: selected boundary must differ from resting, both "${restingColor}"`);
  }
  await expectNoPageErrors(ft, 'interaction-state-flow-designer:v6-summary-boundaries');

  return { cases: 5 };
}
