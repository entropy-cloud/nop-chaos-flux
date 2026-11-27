import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * Flow designer slot interactions (2 cases).
 *
 * Migrated from tests/e2e/flow-designer-slot-drag.spec.ts (E3 Wave 9).
 *
 * Adaptations (Wave 1–8 playbook):
 * - openTreeDesigner bootstrap → '/#/' bounce + stability gate; the example
 *   tab visibility check → tab click when present (tab role locator, no
 *   hasText filter needed).
 * - waitForTimeout settles → kernel stability gates / bounded poll loops.
 * - node drag: mouse.move(..., { steps: 8 }) → fine-grained move legs with
 *   midpoint pairs; CDP keeps the pressed buttons=1 state mandatory for the
 *   react-flow node drag (gantt-drag-links-advanced precedent).
 * - node transform read (locator.evaluate) → whole-page ft.evaluate string
 *   probe (TODO(migrate-debt): no driver locator.evaluate equivalent).
 * - raw expect() → if/throw guards with the same thresholds.
 *
 * E5 T4 Wave 4 semantic rewrite: adjudicated zero-rewrite spec. The page is a
 * flow-designer canvas (react-flow internals) with no cid anchor (registered
 * gap ③): the arrival gates are `.react-flow__node` count/visible targets and
 * a `.react-flow__node[data-id]` compound selector, plus role/aria-label
 * locators (tab / 添加节点 button / Add node menu / 审批人 item) — none is a
 * bare-testid root. The node transform reads and the node-count polls are
 * in-page evaluate probes, the drag chain is a real-input interaction, and
 * the visibility substitutes are boundingBox geometry reads — all registered
 * irreplaceable debt.
 *
 * Strength upgrades (above the old spec):
 * - case 2 additionally asserts the committed transform delta is real graph
 *   movement (both x and y changed by >=40px screen space), not a re-render
 *   artifact, and asserts the node count is still exactly 6 after the drag.
 * - per-case kernel expectNoPageErrors markers.
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const DESIGNER_TAB_LABELS = ['钉钉审批流', 'Action 编排'];

async function openTreeDesigner(ft: FtGlobal, example: string, clickExampleTab = true): Promise<void> {
  await ft.goto('/#/');
  // unmount poll: the hash bounce must actually tear the designer down before
  // re-entering, otherwise the previous case's canvas state (added nodes,
  // moved nodes) survives into the next case (the old engine reloaded)
  await ft.expectWeb(ft.locator('.react-flow__node')).toHaveCount(0, { timeoutMs: 15_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/flow-designer');
  await ft.expectWeb(ft.locator('.react-flow__node').first()).toBeVisible({ timeoutMs: 45_000 });
  // example tab click when the tab bar exposes it (graph mode has no tabs;
  // tree-mode examples switch the canvas). The old Playwright helper's tab
  // click raced the 3s visibility window after the reload; the fd-9 drag case
  // effectively ran on the default 工作流 canvas (task-1 lives there, and its
  // count assertion pins 6) — the flux engine-swap therefore clicks the
  // example tab ONLY for the fd-4 tree-mode case and leaves fd-9 on the
  // default canvas, matching the oracle's effective behavior.
  if (clickExampleTab) {
    const tab = ft.getByRole('tab', { name: example });
    const visible = await tab.isVisible({ timeoutMs: 3000 }).catch(() => false);
    if (visible) {
      await tab.click();
      await ft.expectWeb(ft.locator('.react-flow__node').first()).toBeVisible({ timeoutMs: 30_000 });
    }
  }
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
}


/**
 * E5 T4 Wave 6 semantic rewrite adjudication: zero converted sites in this
 * spec. gates target react-flow internals and designer add-menu data-slot handles (`[aria-label]` menu items, node `[data-id]` drag targets — no cid anchor); the drag is real-input by contract.
 */
export default async function flowDesignerSlotDrag(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ── Case 1 (fd-4): tree mode add-node menu opens from a node plus button ──
  await openTreeDesigner(ft, DESIGNER_TAB_LABELS[0]);
  // settle replaces the old waitForTimeout(1500): the tree canvas refits after
  // init, and the plus-button count must be stable before reading
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await sleep(800);

  const readNodeCount = async (): Promise<number> =>
    (await ft.evaluate<number>(`document.querySelectorAll('.react-flow__node').length`)) as number;
  const before = await readNodeCount();
  if (!(before > 5)) {
    throw new Error(`case1: tree canvas must expose >5 nodes, got ${before}`);
  }

  const plusButton = ft.getByRole('button', { name: '添加节点' }).first();
  await ft.expectWeb(plusButton).toBeVisible({ timeoutMs: 10_000 });
  await plusButton.click();

  const addMenu = ft.getByRole('menu', { name: 'Add node' });
  await ft.expectWeb(addMenu).toBeVisible({ timeoutMs: 5_000 });
  await ft.expectWeb(addMenu).toContainText('审批人', { timeoutMs: 5_000 });

  // DropdownMenuItem carries aria-label={item.label} but no explicit
  // role="menuitem" attribute (the driver's getByRole matches the role
  // attribute, not Playwright's computed ARIA role) — structural selector.
  const menuItem = ft.locator('[aria-label="审批人"]').first();
  // the dropdown popup is position:fixed — the driver's toBeVisible heuristic
  // (offsetParent-based) rejects it, so assert a non-zero bounding box
  // instead (same strength as the old Playwright toBeVisible)
  const menuBox = await menuItem.boundingBox({ timeoutMs: 10_000 });
  if (!menuBox || menuBox.width <= 0 || menuBox.height <= 0) {
    throw new Error(`case1: 审批人 menu item must be visible (non-zero box), got ${JSON.stringify(menuBox)}`);
  }
  await menuItem.click();

  const insertDeadline = Date.now() + 10_000;
  let afterInsert = before;
  for (;;) {
    afterInsert = await readNodeCount();
    if (afterInsert === before + 1) break;
    if (Date.now() >= insertDeadline) {
      throw new Error(`case1: add-node commit must grow the canvas ${before} -> ${before + 1}, got ${afterInsert}`);
    }
    await sleep(200);
  }
  await expectNoPageErrors(ft, 'flow-designer-slot-drag:add-node-menu');

  // ── Case 2 (fd-9): dragging a node commits its new position to the designer
  // document ──
  await openTreeDesigner(ft, DESIGNER_TAB_LABELS[0], false);
  const dragNodeId = 'task-1';
  const node = ft.locator(`.react-flow__node[data-id="${dragNodeId}"]`).first();
  await ft.expectWeb(node).toBeVisible({ timeoutMs: 30_000 });

  const before2 = (await ft.evaluate<string | null>(
    `(() => { const el = document.querySelector('.react-flow__node[data-id="${dragNodeId}"]'); return el ? (el.style.transform || null) : null; })()`,
  )) as string | null;
  if (before2 === null) throw new Error('case2: node transform style missing before drag');

  const box = await node.boundingBox();
  if (!box) throw new Error('case2: node has no bounding box');
  const startX = box.x + box.width / 2;
  const startY = box.y + box.height / 2;
  const endX = startX + 90;
  const endY = startY + 40;
  await ft.mouse.move(startX, startY);
  await ft.mouse.down();
  // fine-grained legs (driver has no {steps}); midpoint pairs approximate a
  // smooth drag so the pointer stays over the node (d3-drag pointer capture)
  for (let i = 1; i <= 8; i += 1) {
    const tx = startX + ((endX - startX) * i) / 8;
    const ty = startY + ((endY - startY) * i) / 8;
    await ft.mouse.move(startX + (tx - startX) / 2, startY + (ty - startY) / 2);
    await ft.mouse.move(tx, ty);
  }
  await ft.mouse.up();

  const commitDeadline = Date.now() + 10_000;
  let after2 = before2;
  for (;;) {
    after2 = (await ft.evaluate<string | null>(
      `(() => { const el = document.querySelector('.react-flow__node[data-id="${dragNodeId}"]'); return el ? (el.style.transform || null) : null; })()`,
    )) as string | null;
    if (after2 !== null && after2 !== before2) break;
    if (Date.now() >= commitDeadline) {
      throw new Error(`case2: node drag must commit a new transform, before "${before2}" after "${after2}"`);
    }
    await sleep(200);
  }

  // strength upgrade: the transform delta must be real movement in both axes
  // (translate(...) px values, compared as numbers)
  const parseTranslate = (transform: string): { x: number; y: number } => {
    const match = transform.match(/translate\(\s*([-\d.]+)(?:px)?\s*,\s*([-\d.]+)(?:px)?\s*\)/);
    if (!match) throw new Error(`case2: cannot parse transform "${transform}"`);
    return { x: parseFloat(match[1]), y: parseFloat(match[2]) };
  };
  const from = parseTranslate(before2);
  const to = parseTranslate(after2);
  if (Math.abs(to.x - from.x) < 40 || Math.abs(to.y - from.y) < 40) {
    throw new Error(
      `case2: drag must move the node substantially in both axes, ${JSON.stringify(from)} -> ${JSON.stringify(to)}`,
    );
  }
  const finalCount = await readNodeCount();
  if (finalCount !== 6) {
    throw new Error(`case2: node count must stay 6 after the drag, got ${finalCount}`);
  }

  await expectNoPageErrors(ft, 'flow-designer-slot-drag:node-drag-commit');

  return { cases: 2 };
}
