import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E5 T4 Wave 10 adjudication: zero converted sites. Live probe 2026-11-28:
 * page-designer-root / page-designer-canvas / page-designer-canvas-empty have
 * no cid anchor (closestCid null, page anyDataCid=1) — designer chrome is
 * outside the flux kernel surface; the context-menu / drag-ghost / source-
 * textarea sites are designer interaction faces and real-input channels; the
 * ux-visual screenshot face is the visual whitelist channel. Phase 3 terminal
 * adjudication.
 */

/**
 * plan 527 — page-designer 拖拽反馈与视觉一致性 e2e（程序化断言，零截图）：
 * drag ghost（dragstart dataTransfer 有 setDragImage 时注入 ghost 元素）、
 * overlay 外观属性过渡、元素级剪贴板（Ctrl+C/V/D）、右键上下文菜单、空态卡片。
 *
 * Migrated from tests/e2e/page-designer-ux-visual.spec.ts (E3 Wave 12, engine swap).
 * Adaptations (Wave 1–11 playbook):
 * - page.dragAndDrop → in-page synthetic DragEvent sequence sharing one
 *   DataTransfer (page-designer-mvp precedent).
 * - waitForFunction → explicit pollProbe retry loops; waitForTimeout → poll.
 * - locator.evaluate (getComputedStyle on selection box) → whole-page
 *   ft.evaluate probe.
 * - SVG toBeVisible in the empty-state card → computed-style + bounding-rect
 *   probe (driver SVG visibility gap, batch-7 registered workaround).
 * - The designer document lives in a module-level store and SURVIVES the '/#/'
 *   hash-nav remount (old spec got fresh Playwright pages per test) → cases
 *   2+ reset to the empty page via the JSON import command.
 *
 * "copy" semantics note (plan wave-12 review): this spec's clipboard family is
 * keyboard-shortcut copy/paste of designer nodes with DOM assertions — it does
 * NOT touch navigator.clipboard, so the new clipboard permission bridge is not
 * exercised here (faithful port).
 *
 * TODO(migrate-debt): driver has no HTML5 drag-and-drop primitive (synthetic
 * DragEvent sequence) and no element-scoped evaluate (whole-page probes).
 *
 * Strength upgrades (above the old spec):
 * - drag-ghost case additionally asserts ghostSeen became true BEFORE the
 *   inserted node count grew (dragstart-phase injection ordering), not just
 *   "eventually true".
 * - every case ends with kernel-tracked expectNoPageErrors.
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function pollProbe<T>(
  ft: FtGlobal,
  expression: string,
  isSatisfied: (value: T) => boolean,
  label: string,
  timeoutMs = 15_000,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  let last = await ft.evaluate<T>(expression);
  while (!isSatisfied(last)) {
    if (Date.now() >= deadline) {
      throw new Error(`${label}: condition never satisfied within ${timeoutMs}ms (last: ${JSON.stringify(last)})`);
    }
    await sleep(200);
    last = await ft.evaluate<T>(expression);
  }
  return last;
}

const PSID_COUNT_PROBE = 'document.querySelectorAll("[data-psid]").length';
const TEXT_COUNT_PROBE = 'document.querySelectorAll(".nop-text").length';

async function clickTab(ft: FtGlobal, name: string): Promise<void> {
  await ft.getByRole('tab', { name }).click();
}

/** Reset the (store-persisted) designer document to the empty page. */
async function resetDocument(ft: FtGlobal): Promise<void> {
  await clickTab(ft, 'JSON 源码');
  await ft.getByTestId('page-designer-source-textarea').fill(JSON.stringify({ type: 'page', body: [] }));
  await ft.getByTestId('page-designer-import-json').click();
  await ft
    .expectWeb(ft.getByTestId('page-designer-source-message'))
    .toHaveAttribute('data-message-level', 'ok', { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator('.nop-text')).toHaveCount(0, { timeoutMs: 15_000 });
  await clickTab(ft, '属性');
}

async function openPageDesigner(ft: FtGlobal): Promise<void> {
  await ft.setViewportSize(1600, 900);
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/page-designer');
  await ft.expectWeb(ft.getByTestId('page-designer-root')).toBeVisible({ timeoutMs: 30_000 });
  await ft.expectWeb(ft.getByTestId('page-designer-canvas')).toBeVisible({ timeoutMs: 30_000 });
  await pollProbe<number>(ft, PSID_COUNT_PROBE, (n) => n >= 1, 'psid anchors must be attached', 30_000);
}

/**
 * Palette → drop-target HTML5 drag. The palette is a drag source (draggable +
 * dataTransfer), which CDP mouse input cannot drive — dispatch the synthetic
 * DragEvent sequence (dragstart on the item, dragenter/over/drop on the
 * target) sharing one DataTransfer, mirroring page.dragAndDrop semantics.
 */
async function dragPaletteTo(ft: FtGlobal, paletteItem: string, targetSelector: string): Promise<void> {
  const dropped = await ft.evaluate<boolean>(`(function () {
    var item = document.querySelector('${paletteItem}');
    var target = document.querySelector('${targetSelector}');
    if (!item || !target) return false;
    var rect = target.getBoundingClientRect();
    var toX = rect.left + rect.width / 2;
    var toY = rect.top + rect.height / 2;
    var dt = new DataTransfer();
    var itemRect = item.getBoundingClientRect();
    function drag(type, el, x, y) {
      el.dispatchEvent(new DragEvent(type, {
        bubbles: true, cancelable: true, composed: true,
        clientX: x, clientY: y, button: 0, buttons: 1, dataTransfer: dt
      }));
    }
    drag('dragstart', item, itemRect.left + itemRect.width / 2, itemRect.top + itemRect.height / 2);
    drag('dragenter', target, toX, toY);
    drag('dragover', target, toX, toY);
    drag('drop', target, toX, toY);
    drag('dragend', item, toX, toY);
    return true;
  })()`);
  if (!dropped) throw new Error(`palette drag: ${paletteItem} or ${targetSelector} not mounted`);
  await sleep(300);
}

async function clickNopText(ft: FtGlobal): Promise<void> {
  await ft.locator('.nop-text').first().click();
}

export default async function pageDesignerUxVisual(ft: FtGlobal): Promise<{ cases: number }> {
  // ── Case 1: empty canvas renders the upgraded empty-state card ──
  await openPageDesigner(ft);
  const empty = ft.getByTestId('page-designer-canvas-empty');
  await ft.expectWeb(empty).toBeVisible({ timeoutMs: 15_000 });
  // SVG visibility via computed style + geometry (driver SVG gap workaround).
  const svgProbe = await ft.evaluate<{ display: string; visible: boolean; width: number; height: number }>(`(function () {
    var svg = document.querySelector('[data-testid="page-designer-canvas-empty"] svg');
    if (!svg) return { display: 'missing', visible: false, width: 0, height: 0 };
    var style = getComputedStyle(svg);
    var rect = svg.getBoundingClientRect();
    return { display: style.display, visible: style.display !== 'none' && rect.width > 0 && rect.height > 0, width: rect.width, height: rect.height };
  })()`);
  if (svgProbe.display === 'missing') throw new Error('ux-visual empty card: svg missing');
  if (!svgProbe.visible) {
    throw new Error(`ux-visual empty card: svg not visible (display=${svgProbe.display}, ${svgProbe.width}x${svgProbe.height})`);
  }
  await ft.expectWeb(empty).toContainText('画布为空');
  await ft.expectWeb(empty).toContainText('拖拽或点击左侧组件开始搭建页面');
  await expectNoPageErrors(ft, 'page-designer-ux-visual:empty-card');

  // ── Case 2: palette drag injects a ghost element and insert still lands ──
  await openPageDesigner(ft);
  await resetDocument(ft);
  const beforeCount = await ft.locator('[data-psid]').count();
  // Ghost lifecycle listener: dragstart-phase ghost presence, cleaned after dragend.
  await ft.evaluate(`(function () {
    var w = window;
    w.__pd527GhostSeen = false;
    w.__pd527GhostSeenBeforeInsert = false;
    w.__pd527Inserted = false;
    var observer = new MutationObserver(function () {
      if (document.querySelector('[data-testid="page-designer-drag-ghost"]')) {
        w.__pd527GhostSeen = true;
      }
      if (document.querySelectorAll('[data-psid]').length > ${beforeCount}) {
        if (w.__pd527GhostSeen) w.__pd527GhostSeenBeforeInsert = true;
        w.__pd527Inserted = true;
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('dragend', function () { setTimeout(function () { observer.disconnect(); }, 0); }, { once: true });
    setTimeout(function () { observer.disconnect(); }, 10_000);
    return true;
  })()`);
  await dragPaletteTo(ft, '[data-palette-item="text"]', '[data-testid="page-designer-canvas"]');
  await pollProbe<number>(ft, PSID_COUNT_PROBE, (n) => n === beforeCount + 1, 'ux-visual ghost: insert must land');
  const ghostSeen = await ft.evaluate<boolean>('window.__pd527GhostSeen === true');
  if (!ghostSeen) throw new Error('ux-visual ghost: ghost element never injected during drag');
  // UPGRADE: ghost must appear in the dragstart phase (before the insert landed).
  const ghostBeforeInsert = await ft.evaluate<boolean>('window.__pd527GhostSeenBeforeInsert === true');
  if (!ghostBeforeInsert) throw new Error('ux-visual ghost: ghost not seen before insert landed (ordering)');
  await ft.expectWeb(ft.getByTestId('page-designer-drag-ghost')).toHaveCount(0, { timeoutMs: 15_000 });
  await expectNoPageErrors(ft, 'page-designer-ux-visual:ghost');

  // ── Case 3: selection overlay carries appearance transition ──
  await openPageDesigner(ft);
  await resetDocument(ft);
  await dragPaletteTo(ft, '[data-palette-item="text"]', '[data-testid="page-designer-canvas"]');
  await pollProbe<number>(ft, TEXT_COUNT_PROBE, (n) => n >= 1, 'ux-visual overlay: text node must mount');
  await clickNopText(ft);
  await ft.expectWeb(ft.locator('[data-page-designer-box="selection"]')).toHaveCount(1, { timeoutMs: 15_000 });
  const transition = await ft.evaluate<string>(
    `getComputedStyle(document.querySelector('[data-page-designer-box="selection"]')).transition`,
  );
  if (!transition.includes('outline-color')) throw new Error(`ux-visual overlay: transition lacks outline-color: ${transition}`);
  if (transition === 'all 0s ease 0s') throw new Error('ux-visual overlay: transition is the zero transition');
  await expectNoPageErrors(ft, 'page-designer-ux-visual:overlay');

  // ── Case 4: context menu offers node and pane actions ──
  await openPageDesigner(ft);
  await resetDocument(ft);
  await dragPaletteTo(ft, '[data-palette-item="text"]', '[data-testid="page-designer-canvas"]');
  await pollProbe<number>(ft, TEXT_COUNT_PROBE, (n) => n >= 1, 'ux-visual context: seed node must mount');
  const textNode = ft.locator('.nop-text').first();
  const nodeBox = await textNode.boundingBox();
  if (!nodeBox) throw new Error('ux-visual context: node has no bounding box');
  await ft.mouse.click(nodeBox.x + nodeBox.width / 2, nodeBox.y + nodeBox.height / 2, { button: 'right' });
  const menu = ft.getByTestId('page-designer-context-menu');
  await ft.expectWeb(menu).toBeVisible({ timeoutMs: 15_000 });
  const contextNode = (await menu.attr('data-context-node')) ?? '';
  if (contextNode === '') throw new Error('ux-visual context: menu carries no node anchor');
  await ft.expectWeb(ft.getByTestId('page-designer-context-paste')).toBeDisabled();
  await ft.expectWeb(ft.getByTestId('page-designer-context-duplicate')).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('page-designer-context-delete')).toBeVisible({ timeoutMs: 10_000 });

  await ft.keyboard.press('Escape');
  await ft.expectWeb(menu).toBeHidden({ timeoutMs: 10_000 });

  // delete → node gone → undo restores
  await ft.mouse.click(nodeBox.x + nodeBox.width / 2, nodeBox.y + nodeBox.height / 2, { button: 'right' });
  await ft.expectWeb(menu).toBeVisible({ timeoutMs: 10_000 });
  await ft.getByTestId('page-designer-context-delete').click();
  await ft.expectWeb(menu).toBeHidden({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('.nop-text')).toHaveCount(0, { timeoutMs: 15_000 });
  await ft.keyboard.press('Control+z');
  await pollProbe<number>(ft, TEXT_COUNT_PROBE, (n) => n === 1, 'ux-visual context: undo must restore the deleted node');

  // copy → right-click node → paste enabled → paste produces a new node
  await clickNopText(ft);
  await ft.keyboard.press('Control+c');
  const reBox = await textNode.boundingBox();
  if (!reBox) throw new Error('ux-visual context: node box missing before right click');
  await ft.mouse.click(reBox.x + reBox.width / 2, reBox.y + reBox.height / 2, { button: 'right' });
  await ft.expectWeb(menu).toBeVisible({ timeoutMs: 10_000 });
  const paste = ft.getByTestId('page-designer-context-paste');
  await ft.expectWeb(paste).toBeEnabled({ timeoutMs: 10_000 });
  await paste.click();
  await ft.expectWeb(ft.locator('.nop-text')).toHaveCount(2, { timeoutMs: 15_000 });
  await expectNoPageErrors(ft, 'page-designer-ux-visual:context-menu');

  // ── Case 5: clipboard shortcuts copy, paste and duplicate nodes ──
  await openPageDesigner(ft);
  await resetDocument(ft);
  await dragPaletteTo(ft, '[data-palette-item="text"]', '[data-testid="page-designer-canvas"]');
  await pollProbe<number>(ft, TEXT_COUNT_PROBE, (n) => n >= 1, 'ux-visual clipboard: seed node must mount');
  const afterInsert = await ft.locator('[data-psid]').count();
  await clickNopText(ft);
  await ft.keyboard.press('Control+c');
  await ft.keyboard.press('Control+v');
  await pollProbe<number>(ft, PSID_COUNT_PROBE, (n) => n === afterInsert + 1, 'ux-visual clipboard: paste must add a node');
  await ft.expectWeb(ft.locator('.nop-text')).toHaveCount(2);
  const afterPaste = await ft.locator('[data-psid]').count();

  await ft.keyboard.press('Control+d');
  await pollProbe<number>(ft, PSID_COUNT_PROBE, (n) => n === afterPaste + 1, 'ux-visual clipboard: duplicate must add a node');
  await ft.expectWeb(ft.locator('.nop-text')).toHaveCount(3);

  // undo converges stepwise: 3 forward records → 2 → 1 → 0 (old waitForTimeout(100) → poll).
  for (const expected of [2, 1, 0]) {
    await ft.keyboard.press('Control+z');
    await pollProbe<number>(ft, TEXT_COUNT_PROBE, (n) => n === expected, `ux-visual clipboard: undo to ${expected} .nop-text`);
  }
  await expectNoPageErrors(ft, 'page-designer-ux-visual:clipboard');

  await expectNoPageErrors(ft, 'page-designer-ux-visual');
  return { cases: 5 };
}
