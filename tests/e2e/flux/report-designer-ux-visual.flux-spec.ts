import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E5 T4 Wave 10 adjudication: zero converted sites. Live probe 2026-11-28:
 * the report-designer shell page has zero data-cid coverage (anyDataCid=0,
 * report-field-empty unresolvable) — kernel cid not parseable on this shell.
 * The cursor-col-resize / react-grid-item / report-field-panel-shell handles
 * are class/slot compound selectors (bare-cid conversion would drop the
 * scoping constraint); the ux-visual screenshot face is the visual whitelist
 * channel. Phase 3 terminal adjudication.
 */

/**
 * plan 528 — report-designer shell UX e2e (programmatic, zero screenshots):
 * three-panel resizable widths (demo route, ≥1024px viewport), field panel
 * search + empty state, field drag ghost, inspector shell.
 * 4 cases.
 *
 * Migrated from tests/e2e/report-designer-ux-visual.spec.ts (E3 wave 10).
 *
 * Adaptations (wave 1–10 playbook):
 * - deep-route '/#/' bounce + unmount-poll isolation per open.
 * - page.mouse move/down/move-steps/up on the pointer-capture resizer → CDP
 *   drag first, then the synthetic PointerEvent sequence ON the handle with
 *   buttons semantics when the panel snaps back (flow-designer-resizable /
 *   data-viz-interaction-state precedent: CDP-injected moves bypass pointer
 *   capture retargeting).
 * - field.dragTo → synthetic HTML5 DragEvent chain (dragstart on the field
 *   writes the real payload onto the shared DataTransfer; drop gated on the
 *   dragover-committed data-cell-drop-target state).
 * - locator.evaluate width reads → whole-page ft.evaluate probes
 *   (TODO(migrate-debt): no driver locator.evaluate).
 * - raw expect() → if/throw guards with the same thresholds.
 *
 * Strength upgrades (above the old spec):
 * - case 1 additionally asserts the RIGHT panel resizes through its own
 *   handle (the old spec only covered the left panel).
 * - case 3 additionally asserts the drop actually binds the field
 *   (data-cell-bound='true') — the old spec's "drop still binds" title had no
 *   binding assertion at all.
 * - per-case kernel expectNoPageErrors markers.
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitUnmounted(ft: FtGlobal, marker: string, selector: string): Promise<void> {
  const deadline = Date.now() + 10_000;
  for (;;) {
    const stillThere = await ft.evaluate(`!!document.querySelector(${JSON.stringify(selector)})`);
    if (!stillThere) break;
    if (Date.now() > deadline) {
      throw new Error(`report-designer-ux-visual:${marker}: ${selector} never unmounted after '/#/' bounce`);
    }
    await sleep(200);
  }
}

async function openReportDesigner(ft: FtGlobal, marker: string): Promise<void> {
  await ft.goto('/#/');
  await waitUnmounted(ft, marker, '.report-designer-demo');
  await ft.goto('/#/report-designer');
  await ft.expectWeb(ft.locator('.nop-report-designer, .report-designer-demo').first()).toBeVisible({ timeoutMs: 30_000 });
  await ft.expectWeb(
    ft.locator('.react-grid-item, [data-slot="report-field-panel-shell"]').first(),
  ).toBeVisible({ timeoutMs: 30_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 }).catch(() => undefined);
}

const readPanelWidth = (slot: string): string =>
  `(() => {
    const el = document.querySelector(${JSON.stringify(`[data-slot="${slot}"]`)});
    return el ? el.getBoundingClientRect().width : -1;
  })()`;

/**
 * Drags a resize handle horizontally by dx. Tries the real CDP mouse first;
 * the WorkbenchShell resizer relies on pointer capture, so when the panel
 * snaps back the synthetic PointerEvent fallback (dispatched ON the handle,
 * buttons semantics: down=1 / move=1 / up=0) drives the gesture.
 */
async function dragHandleByIndex(ft: FtGlobal, index: number, dx: number): Promise<void> {
  const box = await ft.locator('[class*="cursor-col-resize"]').nth(index).boundingBox();
  if (!box) throw new Error(`resize handle #${index} has no bounding box`);
  const startX = box.x + box.width / 2;
  const startY = box.y + Math.min(200, box.height / 2);
  await ft.mouse.move(startX, startY);
  await ft.mouse.down();
  for (let i = 1; i <= 8; i += 1) {
    await ft.mouse.move(startX + (dx * i) / 8, startY);
  }
  await ft.mouse.up();
  await sleep(400);
}

const syntheticHandleDragByIndex = (index: number, startX: number, startY: number, dx: number): string =>
  `(function () {
    const handles = document.querySelectorAll('[class*="cursor-col-resize"]');
    const h = handles[${index}];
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
    for (let i = 1; i <= 8; i += 1) { fire('pointermove', ${startX} + (${dx} * i) / 8); }
    fire('pointerup', ${startX} + ${dx});
    return true;
  })()`;

async function dragFieldToCell(ft: FtGlobal, fieldIndex: number, cellSelector: string): Promise<void> {
  await ft.evaluate(`(() => {
    const field = document.querySelectorAll('[data-slot="report-field-panel-item"]')[${fieldIndex}];
    const target = document.querySelector(${JSON.stringify(cellSelector)});
    if (!field || !target) throw new Error('drag participants missing');
    const dt = new DataTransfer();
    window.__fluxFieldDragDt = dt;
    field.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }));
    target.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
  })()`);
  const deadline = Date.now() + 10_000;
  for (;;) {
    const isTarget = await ft.evaluate(
      `!!document.querySelector(${JSON.stringify(cellSelector + '[data-cell-drop-target="true"]')})`,
    );
    if (isTarget) break;
    if (Date.now() > deadline) {
      throw new Error(`dragFieldToCell: ${cellSelector} never became data-cell-drop-target after synthetic dragover`);
    }
    await sleep(200);
  }
  await ft.evaluate(`(() => {
    const target = document.querySelector(${JSON.stringify(cellSelector)});
    if (!target) throw new Error('drop target missing');
    const dt = window.__fluxFieldDragDt;
    if (!dt) throw new Error('drag DataTransfer lost across evaluates');
    target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    delete window.__fluxFieldDragDt;
  })()`);
}

export default async function reportDesignerUxVisual(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1440, 900);

  // Case 1 (Phase 1): demo-route side panels resize via drag handles
  await openReportDesigner(ft, 'case1-open');
  const handles = ft.locator('[class*="cursor-col-resize"]');
  const handleCount = await handles.count();
  if (handleCount < 2) throw new Error(`case1: expected >= 2 resize handles, got ${handleCount}`);

  await ft.expectWeb(ft.locator('[data-slot="report-field-panel-shell"]').first()).toBeVisible({ timeoutMs: 10_000 });
  const leftWidthBefore = Number(await ft.evaluate(readPanelWidth('report-field-panel-shell')));
  if (!(leftWidthBefore > 0)) throw new Error(`case1: left panel has no measurable width (${leftWidthBefore})`);

  // drag the left handle (at the left panel's right edge) +60px
  const handleBox = await handles.first().boundingBox();
  if (!handleBox) throw new Error('case1: left handle has no bounding box');
  const dragX = handleBox.x + handleBox.width / 2;
  const dragY = handleBox.y + Math.min(200, handleBox.height / 2);
  await dragHandleByIndex(ft, 0, 60);
  let leftWidthAfter = Number(await ft.evaluate(readPanelWidth('report-field-panel-shell')));
  if (!(leftWidthAfter > leftWidthBefore + 40)) {
    // pointer-capture fallback: synthetic PointerEvent sequence on the handle
    await ft.evaluate(syntheticHandleDragByIndex(0, dragX, dragY, 60));
    await sleep(400);
    leftWidthAfter = Number(await ft.evaluate(readPanelWidth('report-field-panel-shell')));
  }
  if (!(leftWidthAfter > leftWidthBefore + 40)) {
    throw new Error(`case1: left panel must grow > 40px after +60px drag: ${leftWidthBefore} → ${leftWidthAfter}`);
  }

  // strength upgrade: the right panel resizes through its own handle too.
  // The right handle sits at the right panel's LEFT edge; dragDirection for
  // the right side inverts, so dragging LEFT widens the panel.
  const rightWidthBefore = Number(await ft.evaluate(readPanelWidth('workbench-right-panel')));
  const rightHandleBox = await handles.nth(handleCount - 1).boundingBox();
  if (!rightHandleBox) throw new Error('case1: right handle has no bounding box');
  const rightDragX = rightHandleBox.x + rightHandleBox.width / 2;
  const rightDragY = rightHandleBox.y + Math.min(200, rightHandleBox.height / 2);
  await dragHandleByIndex(ft, handleCount - 1, -60);
  let rightWidthAfter = Number(await ft.evaluate(readPanelWidth('workbench-right-panel')));
  if (!(rightWidthAfter > rightWidthBefore + 40)) {
    await ft.evaluate(syntheticHandleDragByIndex(handleCount - 1, rightDragX, rightDragY, -60));
    await sleep(400);
    rightWidthAfter = Number(await ft.evaluate(readPanelWidth('workbench-right-panel')));
  }
  if (!(rightWidthAfter > rightWidthBefore + 40)) {
    throw new Error(`case1: right panel must grow > 40px after its handle drag: ${rightWidthBefore} → ${rightWidthAfter}`);
  }
  await expectNoPageErrors(ft, 'report-designer-ux-visual:case1');

  // Case 2 (Phase 2): field panel search filters and shows empty state
  await openReportDesigner(ft, 'case2-open');
  const items = ft.locator('[data-slot="report-field-panel-item"]');
  const total = await items.count();
  if (!(total > 0)) throw new Error('case2: field panel must render items');

  const search = ft.getByTestId('report-field-search');
  await search.fill('不存在的字段zzz');
  await ft.expectWeb(items).toHaveCount(0, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('report-field-empty')).toBeVisible({ timeoutMs: 10_000 });

  await ft.getByRole('button', { name: '清除搜索' }).click();
  await ft.expectWeb(search).toHaveValue('', { timeoutMs: 10_000 });
  await ft.expectWeb(items).toHaveCount(total, { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'report-designer-ux-visual:case2');

  // Case 3 (Phase 2): field drag injects a ghost and the drop still binds
  await openReportDesigner(ft, 'case3-open');
  await ft.evaluate(`(() => {
    window.__pd528GhostSeen = false;
    const observer = new MutationObserver(() => {
      if (document.querySelector('[data-testid="report-field-drag-ghost"]')) {
        window.__pd528GhostSeen = true;
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    setTimeout(() => observer.disconnect(), 10_000);
  })()`);

  const targetCellSelector = 'td.ss-cell[data-row="0"][data-col="0"]';
  await ft.expectWeb(ft.locator('[data-slot="report-field-panel-item"]').first()).toBeVisible({ timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(targetCellSelector).first()).toBeVisible({ timeoutMs: 15_000 });
  await dragFieldToCell(ft, 0, targetCellSelector);

  const ghostSeen = await ft.evaluate(`window.__pd528GhostSeen === true`);
  if (!ghostSeen) throw new Error('case3: drag ghost never injected during the synthetic dragstart');
  await ft.expectWeb(ft.locator('[data-testid="report-field-drag-ghost"]')).toHaveCount(0, { timeoutMs: 10_000 });
  // strength upgrade: the drop actually binds (old spec asserted nothing here)
  await ft.expectWeb(ft.locator(targetCellSelector)).toHaveAttribute('data-cell-bound', 'true', { timeoutMs: 15_000 });
  await expectNoPageErrors(ft, 'report-designer-ux-visual:case3');

  // Case 4 (Phase 3): inspector shell renders (empty-state card asserted by unit tests)
  await openReportDesigner(ft, 'case4-open');
  const shell = ft.locator('[data-slot="report-designer-inspector-shell"]');
  await ft.expectWeb(shell).toBeVisible({ timeoutMs: 15_000 });
  const empty = ft.getByTestId('report-inspector-empty');
  if ((await empty.count()) > 0) {
    const emptyHtml = await empty.first().innerHTML();
    if (!/<svg|svg/i.test(emptyHtml)) throw new Error('case4: inspector empty state must contain an svg icon');
    const emptyText = await empty.first().text();
    if (!emptyText.includes('选择一个目标进行检查')) {
      throw new Error(`case4: inspector empty text missing 选择一个目标进行检查, got "${emptyText}"`);
    }
  }
  await expectNoPageErrors(ft, 'report-designer-ux-visual:case4');

  return { cases: 4 };
}
