import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E5 T4 Wave 11 adjudication: zero converted sites. Live probe 2026-11-28:
 * page-designer-root has no cid anchor (closestCid null, page anyDataCid=1)
 * — designer chrome is outside the flux kernel surface; the inspector-field
 * / pd-empty / placeholder handles are designer interaction faces and real
 * input channels. Phase 3 terminal adjudication.
 */

/**
 * plan 523 L6 S2 — page-designer MVP e2e（五件套叙事，程序化断言）：
 * 打开 #/page-designer 入口 → palette 拖 text 到画布（HTML5 DnD）→ 点击选中文本节点
 * → inspector 改属性（tag: h1）→ 导出 JSON 断言含变更且无 xui:sid（INV-E）；
 * 另覆盖 undo / 结构树投影 / 预览态锚点剥离 / 空容器占位与落点。
 *
 * 全部程序化判据（2026-08-28 快照政策），零截图。
 *
 * Migrated from tests/e2e/page-designer-mvp.spec.ts (E3 Wave 10, engine swap).
 * Adaptations (Wave 1–9 playbook):
 * - per-case isolation via '/#/' bounce (reload disabled in the flux engine).
 * - page.dragAndDrop (HTML5 DnD) → in-page synthetic DragEvent sequence
 *   sharing one DataTransfer (editor-demos-ux-r10 precedent).
 *   TODO(migrate-debt): driver has no drag-and-drop primitive.
 * - page.waitForFunction → pollProbe (whole-page ft.evaluate retry loop).
 * - toHaveAttribute('style', /none/) RegExp → evaluate style read + includes.
 * - getAttribute → locator.attr; inputValue → locator.inputValue.
 *
 * Strength upgrades (above the old spec):
 * - case 1 additionally asserts the tag change lands in the RENDERED canvas
 *   (the text node renders as an h1 element with its data-psid anchor), not
 *   just in the exported JSON — the old spec never checked the render face.
 * - case 3 (preview round-trip) additionally asserts the dropped button node
 *   stays visible in preview mode (edit anchors stripped, content preserved).
 * - every case ends with kernel-tracked expectNoPageErrors.
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Poll a whole-page evaluate probe until satisfied (waitForFunction equivalent). */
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

async function openPageDesigner(ft: FtGlobal): Promise<void> {
  await ft.setViewportSize(1600, 900);
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/page-designer');
  await ft.expectWeb(ft.getByTestId('page-designer-root')).toBeVisible({ timeoutMs: 30_000 });
  await ft.expectWeb(ft.getByTestId('page-designer-canvas')).toBeVisible({ timeoutMs: 30_000 });
  // 编辑装配投影：画布节点带 data-psid 锚点（至少页面根节点一个）。
  // toBeAttached has no driver equivalent → count poll (Playbook workaround).
  await pollProbe<number>(ft, PSID_COUNT_PROBE, (n) => n >= 1, 'psid anchors must be attached', 30_000);
}

const PSID_COUNT_PROBE = 'document.querySelectorAll("[data-psid]").length';

/**
 * Palette → drop-target HTML5 drag. The palette is a drag source (draggable +
 * dataTransfer), which CDP mouse input cannot drive — dispatch the synthetic
 * DragEvent sequence (dragstart on the item, dragenter/over/drop on the
 * target) sharing one DataTransfer, mirroring page.dragAndDrop semantics.
 * TODO(migrate-debt): driver has no drag-and-drop primitive.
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

async function clickTab(ft: FtGlobal, name: string): Promise<void> {
  await ft.getByRole('tab', { name }).click();
}

/**
 * The designer document lives in a module-level store and SURVIVES the '/#/'
 * hash-nav remount (the old Playwright spec got fresh pages per test). Reset
 * to the default empty page through the import command so each case starts
 * from the documented baseline.
 */
async function resetDocument(ft: FtGlobal): Promise<void> {
  await clickTab(ft, 'JSON 源码');
  await ft.getByTestId('page-designer-source-textarea').fill(JSON.stringify({ type: 'page', body: [] }));
  await ft.getByTestId('page-designer-import-json').click();
  await ft
    .expectWeb(ft.getByTestId('page-designer-source-message'))
    .toHaveAttribute('data-message-level', 'ok', { timeoutMs: 15_000 });
  // Design-value note (Phase 3 solo probe 2026-12-30): the designer chrome
  // (import/export/undo toolbar) itself renders nop-button controls since the
  // ui Button skin migration, so the empty-canvas count must scope to the
  // canvas container — the document-rooted selector counted shell chrome.
  await ft
    .expectWeb(ft.locator('[data-testid="page-designer-canvas"] .nop-text, [data-testid="page-designer-canvas"] .nop-button'))
    .toHaveCount(0, { timeoutMs: 15_000 });
  // restore the default inspector tab (属性) so inspector fields are measurable
  await clickTab(ft, '属性');
}

async function readExportedJson(ft: FtGlobal): Promise<string> {
  await clickTab(ft, 'JSON 源码');
  return ft.getByTestId('page-designer-source-textarea').inputValue({ timeoutMs: 10_000 });
}

export default async function pageDesignerMvp(ft: FtGlobal): Promise<{ cases: number }> {
  // ── Case 1: palette drag → canvas insert → inspector edit → export round-trip ──
  await openPageDesigner(ft);
  await resetDocument(ft);

  const beforeCount = await ft.locator('[data-psid]').count();
  if (beforeCount < 1) throw new Error('page-designer must mount with at least one data-psid anchor');

  await dragPaletteTo(ft, '[data-palette-item="text"]', '[data-testid="page-designer-canvas"]');
  await pollProbe<number>(
    ft,
    PSID_COUNT_PROBE,
    (n) => n === beforeCount + 1,
    'text drop must add one psid anchor',
  );

  // 画布出现 text 渲染产物（nop-text，带锚点属性）。
  await ft.expectWeb(ft.locator('.nop-text')).toHaveCount(1, { timeoutMs: 15_000 });
  const textAnchorId = await ft.locator('.nop-text').attr('data-psid');
  if (!textAnchorId || !/^psid-/.test(textAnchorId)) {
    throw new Error(`text node anchor must match /^psid-/, got ${textAnchorId}`);
  }

  // 点击选中：pointerdown 命中文本锚点 → 属性面板出现 tag 选择器。
  await ft.locator('.nop-text').click();
  const tagSelect = ft.locator('[data-inspector-field="tag"] select');
  await pollProbe<number>(
    ft,
    '(function(){var s=document.querySelector("[data-inspector-field=\\"tag\\"] select");return s?1:0;})()',
    (n) => n === 1,
    'case1: tag select must appear after clicking the text node',
  );
  try {
    await tagSelect.selectOption('h1');
  } catch (e) {
    throw new Error(`case1: selectOption failed (${String(e)})`);
  }
  // UPGRADE: the select itself must reflect the new value before export.
  await ft.expectWeb(tagSelect).toHaveValue('h1', { timeoutMs: 10_000 });
  // UPGRADE: the change must land in the RENDERED canvas — the text node now
  // renders as an h1 element carrying its psid anchor (old spec only checked
  // the exported JSON).
  await pollProbe<number>(
    ft,
    'document.querySelectorAll(".nop-text h1[data-psid], h1.nop-text[data-psid], [data-psid] h1").length',
    (n) => n >= 1,
    'text node must render as h1 with psid anchor after tag edit',
  );

  const exported = await readExportedJson(ft);
  const parsed = JSON.parse(exported) as { type: string; body: { type: string; tag?: string }[] };
  if (parsed.type !== 'page') throw new Error(`exported doc must be a page, got ${parsed.type}`);
  if (!Array.isArray(parsed.body) || parsed.body.length !== 1) {
    throw new Error(`exported body must have 1 node, got ${JSON.stringify(parsed.body)}`);
  }
  if (parsed.body[0].type !== 'text') throw new Error(`body[0] must be text, got ${parsed.body[0].type}`);
  if (parsed.body[0].tag !== 'h1') throw new Error(`body[0].tag must be h1, got ${parsed.body[0].tag}`);
  if (exported.includes('xui:sid')) throw new Error('export must not contain xui:sid (INV-E)');
  if (exported.includes('psid-')) throw new Error('export must not contain psid- anchors (INV-E)');
  await expectNoPageErrors(ft, 'page-designer-mvp:round-trip');

  // ── Case 2: undo removes the dropped node; structure tree reflects the document ──
  await openPageDesigner(ft);
  await resetDocument(ft);

  await dragPaletteTo(ft, '[data-palette-item="text"]', '[data-testid="page-designer-canvas"]');
  await ft.expectWeb(ft.locator('.nop-text')).toHaveCount(1, { timeoutMs: 15_000 });

  // 大纲树投影：page + text 两行，text 行可选中。
  await clickTab(ft, '大纲树');
  const tree = ft.getByTestId('page-designer-structure-tree');
  await ft.expectWeb(tree).toBeVisible({ timeoutMs: 15_000 });
  await ft.expectWeb(tree.locator('[data-tree-node-type]')).toHaveCount(2, { timeoutMs: 15_000 });
  await tree.locator('[data-tree-node-type="text"]').click();
  await ft.expectWeb(ft.locator('[data-inspector-field="tag"] select')).toBeVisible({ timeoutMs: 15_000 });

  // undo 撤销 insertNode：画布 text 消失，大纲树回到 1 行。
  await ft.getByTestId('page-designer-undo').click();
  await ft.expectWeb(ft.locator('.nop-text')).toHaveCount(0, { timeoutMs: 15_000 });
  await ft.expectWeb(tree.locator('[data-tree-node-type]')).toHaveCount(1, { timeoutMs: 15_000 });
  await expectNoPageErrors(ft, 'page-designer-mvp:undo');

  // ── Case 3: preview mode strips edit anchors (INV-E runtime zero-awareness) ──
  await openPageDesigner(ft);
  await resetDocument(ft);
  const beforePreview = await ft.locator('[data-psid]').count();

  await dragPaletteTo(ft, '[data-palette-item="button"]', '[data-testid="page-designer-canvas"]');
  await pollProbe<number>(
    ft,
    PSID_COUNT_PROBE,
    (n) => n === beforePreview + 1,
    'button drop must add one psid anchor',
  );

  // 预览态：装配剥离 → 锚点清零、覆盖层隐藏。
  await ft.getByTestId('page-designer-mode-toggle').click();
  await ft.expectWeb(ft.locator('[data-psid]')).toHaveCount(0, { timeoutMs: 15_000 });
  const overlayStyle = await pollProbe<string>(
    ft,
    '(() => { var o = document.querySelector("[data-page-designer-overlay]"); return o ? o.getAttribute("style") || "" : ""; })()',
    (s) => s.includes('none'),
    'overlay must be hidden (style contains none) in preview mode',
  );
  if (!overlayStyle.includes('none')) throw new Error('unreachable');
  // UPGRADE: content must survive the anchor strip — the dropped button stays
  // visible in preview (user perspective), not just the overlay/anchor state.
  await ft.expectWeb(ft.locator('.nop-button')).toBeVisible({ timeoutMs: 15_000 });

  // 回到编辑态：锚点恢复。
  await ft.getByTestId('page-designer-mode-toggle').click();
  await pollProbe<number>(ft, PSID_COUNT_PROBE, (n) => n >= 1, 'psid anchors must be restored in edit mode');
  await expectNoPageErrors(ft, 'page-designer-mvp:preview-anchors');

  // ── Case 4: empty container placeholder is visible, droppable; preview hides panels ──
  await openPageDesigner(ft);
  await resetDocument(ft);

  // 拖入容器：空容器获得可辨识占位（锚点投影 + overlay 占位框 + 最小高度）。
  await dragPaletteTo(ft, '[data-palette-item="container"]', '[data-testid="page-designer-canvas"]');
  await ft.expectWeb(ft.locator('[data-pd-empty="true"]')).toHaveCount(1, { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator('[data-page-designer-box="placeholder"]')).toHaveCount(1, { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator('[data-page-designer-box="placeholder"]')).toContainText('container', { timeoutMs: 10_000 });

  // 向容器视觉区域拖入 text：落点=容器子级（落点与视觉一致，不再根回退）。
  await dragPaletteTo(ft, '[data-palette-item="text"]', '[data-pd-empty="true"]');
  await pollProbe<number>(
    ft,
    PSID_COUNT_PROBE,
    (n) => n === 3,
    'text dropped into container must bring psid count to 3',
  );
  await ft.expectWeb(ft.locator('[data-pd-empty="true"]')).toHaveCount(0, { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator('[data-page-designer-box="placeholder"]')).toHaveCount(0, { timeoutMs: 15_000 });

  // 导出 JSON：text 位于 container 子级。
  const exported4 = await readExportedJson(ft);
  const parsed4 = JSON.parse(exported4) as {
    body: Array<{ type: string; body?: Array<{ type: string }> }>;
  };
  const containerNode = parsed4.body.find((node) => node.type === 'container');
  if (!containerNode) throw new Error('export must contain a container node');
  if (!(containerNode.body ?? []).some((child) => child.type === 'text')) {
    throw new Error('text must be nested under the container, got ' + JSON.stringify(containerNode));
  }

  // 预览态：左右编辑面板隐藏，画布保留（用户视角）。
  await ft.getByTestId('page-designer-mode-toggle').click();
  await ft.expectWeb(ft.getByTestId('page-designer-left-panel')).toHaveCount(0, { timeoutMs: 15_000 });
  await ft.expectWeb(ft.getByTestId('page-designer-right-panel')).toHaveCount(0, { timeoutMs: 15_000 });
  await ft.expectWeb(ft.getByTestId('page-designer-canvas')).toBeVisible({ timeoutMs: 15_000 });

  // 返回编辑态：面板恢复。
  await ft.getByTestId('page-designer-mode-toggle').click();
  await ft.expectWeb(ft.getByTestId('page-designer-left-panel')).toBeVisible({ timeoutMs: 15_000 });
  await expectNoPageErrors(ft, 'page-designer-mvp:empty-container');

  return { cases: 4 };
}
