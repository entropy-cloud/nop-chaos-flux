import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * flow-designer keyboard undo/redo + designer-clipboard copy/paste (default
 * dingding demo: 6 nodes / 6 edges baseline).
 *
 * Migrated from tests/e2e/flow-designer-undo-clipboard.spec.ts (E3 Wave 9).
 *
 * Adaptations (Wave 1–8 playbook):
 * - fresh page per test → '/#/' bounce + stability gate, then the
 *   '/#/flow-designer' route (reload is disabled in the flux runner).
 * - locator.focus() has no driver equivalent — the xyflow surface is focused
 *   programmatically via ft.evaluate (TODO(migrate-debt): no locator.focus()).
 * - keyboard shortcuts go through real CDP ft.keyboard.press chords
 *   (ControlOrMeta+c/v for the clipboard family).
 * - TODO(migrate-debt): the driver has no clipboard-read API — the old
 *   Playwright suite only asserted DOM/store effects here too, so nothing is
 *   lost, but any future clipboard-content conviction must register a driver
 *   gap first.
 * - locator.evaluateAll(transform read) → whole-page ft.evaluate string probe.
 * - raw expect() → if/throw guards with the same thresholds.
 *
 * Strength upgrades (above the old spec):
 * - copy/paste case: the pasted duplicate is identified structurally — the
 *   post-paste node id set must contain an id absent from the pre-copy set
 *   (the old spec only counted nodes and asserted distinct transforms).
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openFlowDesigner(ft: FtGlobal, marker: string): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/flow-designer');
  await ft.expectWeb(ft.locator('.react-flow')).toBeVisible({ timeoutMs: 45_000 });
  await ft.expectWeb(ft.locator('.react-flow__node')).toHaveCount(6, { timeoutMs: 45_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, marker);
}

/** Clicks the node then programmatically focuses the xyflow keyboard surface. */
async function focusNode(ft: FtGlobal, testId: string): Promise<void> {
  const node = ft.locator(`[data-testid="${testId}"]`).first();
  await ft.expectWeb(node).toBeVisible({ timeoutMs: 10_000 });
  await node.click();
  await ft.evaluate(
    `(function () {
      var surface = document.querySelector('.fd-xyflow-surface');
      if (!surface) throw new Error('fd-xyflow-surface not in DOM');
      surface.focus();
      return document.activeElement === surface;
    })()`,
  );
  await sleep(150);
}

interface NodeSnapshot {
  ids: string[];
  transforms: string[];
}

function nodeSnapshotProbe(): string {
  return `(function () {
    var nodes = Array.prototype.slice.call(document.querySelectorAll('.react-flow__node'));
    return {
      ids: nodes.map(function (n) { return n.getAttribute('data-id'); }),
      transforms: nodes.map(function (n) { return n.style.transform || ''; }),
    };
  })()`;
}

/**
 * E5 T4 Wave 9 semantic rewrite adjudication: zero converted sites in this
 * spec. gates are react-flow internals (no cid anchor; react-flow family gap) plus keyboard real input. Phase 3 terminal adjudication.
 */

export default async function flowDesignerUndoClipboard(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  const nodeCount = () => ft.locator('.react-flow__node');
  const edgeCount = () => ft.locator('.react-flow__edge');

  // ── Case 1: keyboard Delete removes the active node and Ctrl+Z / Ctrl+Y
  // restore then re-delete it ──
  await openFlowDesigner(ft, 'flow-designer-undo-clipboard:delete-open');
  await ft.expectWeb(nodeCount()).toHaveCount(6, { timeoutMs: 10_000 });
  await ft.expectWeb(edgeCount()).toHaveCount(6, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('body')).toContainText('6 个节点', { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('body')).toContainText('6 条连线', { timeoutMs: 10_000 });

  await focusNode(ft, 'rf__node-task-1');
  await ft.keyboard.press('Delete');

  await ft.expectWeb(nodeCount()).toHaveCount(5, { timeoutMs: 10_000 });
  await ft.expectWeb(edgeCount()).toHaveCount(4, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('body')).toContainText('5 个节点', { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('body')).toContainText('4 条连线', { timeoutMs: 10_000 });

  await ft.keyboard.press('Control+z');
  await ft.expectWeb(nodeCount()).toHaveCount(6, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('body')).toContainText('6 个节点', { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('body')).toContainText('6 条连线', { timeoutMs: 10_000 });

  await ft.keyboard.press('Control+y');
  await ft.expectWeb(nodeCount()).toHaveCount(5, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('body')).toContainText('5 个节点', { timeoutMs: 10_000 });

  await expectNoPageErrors(ft, 'flow-designer-undo-clipboard:delete-undo-redo');

  // Per-case isolation: the old suite ran each test on a fresh page, but the
  // designer document persists across a '/#/' remount — undo the re-delete so
  // the downstream cases see the 6-node baseline again (Playwright-fresh-page
  // semantics without a reload).
  await ft.keyboard.press('Control+z');
  await ft.expectWeb(nodeCount()).toHaveCount(6, { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'flow-designer-undo-clipboard:baseline-restored');

  // ── Case 2: paste without a prior copy leaves the document unchanged ──
  await openFlowDesigner(ft, 'flow-designer-undo-clipboard:blind-paste-open');
  await ft.expectWeb(nodeCount()).toHaveCount(6, { timeoutMs: 10_000 });

  await focusNode(ft, 'rf__node-task-1');
  await ft.keyboard.press('ControlOrMeta+v');

  await ft.expectWeb(nodeCount()).toHaveCount(6, { timeoutMs: 5_000 });
  await sleep(500);
  await ft.expectWeb(nodeCount()).toHaveCount(6, { timeoutMs: 5_000 });
  await ft.expectWeb(ft.locator('body')).toContainText('6 个节点', { timeoutMs: 5_000 });

  await expectNoPageErrors(ft, 'flow-designer-undo-clipboard:blind-paste');

  // ── Case 3 (runs last — it leaves the doc at 7 nodes): Ctrl+C / Ctrl+V
  // copy-paste duplicates the active node through the designer clipboard ──
  await openFlowDesigner(ft, 'flow-designer-undo-clipboard:copy-paste-open');
  await ft.expectWeb(nodeCount()).toHaveCount(6, { timeoutMs: 10_000 });

  await focusNode(ft, 'rf__node-task-1');
  const before = (await ft.evaluate<NodeSnapshot>(nodeSnapshotProbe())) as NodeSnapshot;
  await ft.keyboard.press('ControlOrMeta+c');
  await ft.keyboard.press('ControlOrMeta+v');

  await ft.expectWeb(nodeCount()).toHaveCount(7, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('body')).toContainText('7 个节点', { timeoutMs: 10_000 });

  const after = (await ft.evaluate<NodeSnapshot>(nodeSnapshotProbe())) as NodeSnapshot;
  // strength upgrade: the pasted duplicate must be a NEW node id, absent from
  // the pre-copy snapshot (structural duplicate, not just a count bump)
  const pastedId = after.ids.find((id) => !before.ids.includes(id));
  if (!pastedId) {
    throw new Error(`copy-paste: pasted node must carry a new data-id, ids ${JSON.stringify(after.ids)}`);
  }
  const unique = new Set(after.transforms.filter(Boolean));
  if (unique.size < 6) {
    throw new Error(`copy-paste: nodes must occupy distinct transforms, got ${unique.size} unique of ${after.transforms.length}`);
  }

  await expectNoPageErrors(ft, 'flow-designer-undo-clipboard:copy-paste');

  return { cases: 3 };
}
