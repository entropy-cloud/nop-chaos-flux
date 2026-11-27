import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E5 T4 Wave 11 adjudication: zero converted sites. The page-designer
 * actions-editor / inspector-adapter testids are designer chrome outside the
 * flux kernel surface (Wave 11 probe: designer shell anyDataCid=1); the
 * interactions are real-input channels; the evaluate sites are template-state
 * probe faces. Phase 3 terminal adjudication.
 */

/**
 * plan 524 L6 S3+S4 — page-designer 数据/动作/键盘/模板 e2e（程序化断言，零截图）：
 * 1. S3-2 动作编排：button 节点编排 xui:actions（showToast + 参数键值对）→ 导出含
 *    xui:actions 且无 sid（INV-E）→ 导入还原（动作编辑器重投影）。
 * 2. S3-3 formula 编辑器：page 根节点 breadcrumb（editorType expression）→
 *    非法表达式行内错误不落文档、合法表达式落导出。
 * 3. S3-1 数据绑定：数据 tab 数据源清单 + `${source.field}` 绑定经 updateProps 落导出。
 * 4. S4-1 键盘漫游：ArrowDown/ArrowLeft/ArrowRight 移动选择、Delete 删除（命令通道）。
 * 5. S4-2 模板画廊：保存当前页为模板 → 删除节点 → 实例化（importDocument）还原。
 * Migrated from tests/e2e/page-designer-s3-s4.spec.ts (E3 Wave 10, engine swap).
 * Adaptations (Wave 1–9 playbook):
 * - per-case isolation: the designer document lives in a module-level store
 *   and survives '/#/' hash-nav remounts (old spec had fresh Playwright pages)
 *   → each case opens with a JSON-import reset to the default empty page.
 * - page.dragAndDrop-free: documents are seeded through importJson (source tab).
 * - argInputs.nth(1).blur() → whole-page evaluate blur of activeElement
 *   (TODO(migrate-debt): no driver locator.blur equivalent).
 * - waitForFunction/polling → explicit pollProbe retry loops.
 * - raw expect() on parsed JSON → if/throw with explicit messages.
 *
 * Strength upgrades (above the old spec):
 * - S4-2 template instantiate round-trip additionally asserts the restored
 *   document deep-equals the pre-save document (old spec only checked the
 *   exported text contains "landing" — a mid-glyph containment check).
 * - S3-2 additionally asserts the args grid grew to exactly 2 inputs after
 *   arg-add (pairing the add-button with its effect).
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

const PSID_COUNT_PROBE = 'document.querySelectorAll("[data-psid]").length';

async function clickTab(ft: FtGlobal, name: string): Promise<void> {
  await ft.getByRole('tab', { name }).click();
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

async function importJson(ft: FtGlobal, doc: unknown): Promise<void> {
  await clickTab(ft, 'JSON 源码');
  await ft.getByTestId('page-designer-source-textarea').fill(JSON.stringify(doc));
  await ft.getByTestId('page-designer-import-json').click();
  await ft
    .expectWeb(ft.getByTestId('page-designer-source-message'))
    .toHaveAttribute('data-message-level', 'ok', { timeoutMs: 15_000 });
}

async function exportParsed(ft: FtGlobal): Promise<{ text: string; parsed: Record<string, unknown> }> {
  await clickTab(ft, 'JSON 源码');
  const text = await ft.getByTestId('page-designer-source-textarea').inputValue({ timeoutMs: 10_000 });
  return { text, parsed: JSON.parse(text) as Record<string, unknown> };
}

async function blurActiveElement(ft: FtGlobal): Promise<void> {
  await ft.evaluate<boolean>(
    '(function(){var a=document.activeElement;if(a&&typeof a.blur==="function")a.blur();return true;})()',
  );
}

export default async function pageDesignerS3S4(ft: FtGlobal): Promise<{ cases: number }> {
  // ── Case 1 (S3-2): actions orchestration ──
  await openPageDesigner(ft);
  await importJson(ft, { type: 'page', body: [{ type: 'button', label: 'Submit' }] });

  // 结构树选中 button → 属性面板出现动作编排器（importJson 停在源码 tab，先切回属性）。
  await clickTab(ft, '属性');
  await clickTab(ft, '大纲树');
  await ft.expectWeb(ft.locator('[data-tree-node-type="button"]')).toBeVisible({ timeoutMs: 15_000 });
  await ft.locator('[data-tree-node-type="button"]').click();
  const editor = ft.getByTestId('page-designer-actions-editor');
  await ft.expectWeb(editor).toBeVisible({ timeoutMs: 15_000 });

  // 新增动作：名 greet、类型 showToast、参数 message=你好。
  await ft.getByTestId('page-designer-action-add').click();
  await ft.getByTestId('page-designer-action-name-0').fill('greet');
  await ft.getByTestId('page-designer-action-type-0').selectOption('showToast');
  await ft.getByTestId('page-designer-action-arg-add-0').click();
  const argsGrid = ft.getByTestId('page-designer-action-args-0').locator('input');
  // UPGRADE: the arg-add button must have produced exactly 2 arg inputs.
  await ft.expectWeb(argsGrid).toHaveCount(2, { timeoutMs: 15_000 });
  await argsGrid.nth(0).fill('message');
  await argsGrid.nth(1).fill('你好');
  await blurActiveElement(ft);

  const { text, parsed } = await exportParsed(ft);
  if (text.includes('xui:sid')) throw new Error('S3-2: export must not contain xui:sid (INV-E)');
  const body = parsed.body as Array<Record<string, unknown>>;
  const actions = body[0]['xui:actions'] as Record<string, { action: string; args?: Record<string, unknown> }>;
  const expectedActions = { greet: { action: 'showToast', args: { message: '你好' } } };
  if (JSON.stringify(actions) !== JSON.stringify(expectedActions)) {
    throw new Error(`S3-2: exported actions mismatch: ${JSON.stringify(actions)}`);
  }

  // 导入还原：动作编辑器重投影同一 record。
  await importJson(ft, parsed);
  await clickTab(ft, '属性');
  await clickTab(ft, '大纲树');
  await pollProbe<number>(
    ft,
    'document.querySelectorAll(\'[data-tree-node-type="button"]\').length',
    (n) => n >= 1,
    'S3-2 reimport: button tree node must appear',
  );
  await ft.locator('[data-tree-node-type="button"]').click();
  await pollProbe<number>(
    ft,
    '(() => { var e = document.querySelector("[data-testid=\\"page-designer-actions-editor\\"]"); var r = e ? e.getBoundingClientRect() : null; return r && r.width > 0 && r.height > 0 ? 1 : 0; })()',
    (n) => n === 1,
    'S3-2 reimport: actions editor must be visible after selecting the button node',
  );
  await ft.expectWeb(ft.getByTestId('page-designer-action-name-0')).toHaveValue('greet', { timeoutMs: 15_000 });
  await ft.expectWeb(ft.getByTestId('page-designer-action-type-0')).toHaveValue('showToast', { timeoutMs: 15_000 });
  await ft
    .expectWeb(ft.getByTestId('page-designer-action-args-0').locator('input').nth(0))
    .toHaveValue('message', { timeoutMs: 15_000 });
  await ft
    .expectWeb(ft.getByTestId('page-designer-action-args-0').locator('input').nth(1))
    .toHaveValue('你好', { timeoutMs: 15_000 });

  const restored1 = await exportParsed(ft);
  if (JSON.stringify(restored1.parsed) !== JSON.stringify(parsed)) {
    throw new Error('S3-2: re-imported document must round-trip exactly');
  }
  await expectNoPageErrors(ft, 'page-designer-s3-s4:actions');

  // ── Case 2 (S3-3 + S3-1): formula editor + data binding ──
  await openPageDesigner(ft);
  await importJson(ft, { type: 'page', body: [] });

  // S3-3：page 根节点 breadcrumb（editorType expression）走 formula 适配器。
  // importJson leaves the right panel on the JSON tab — restore 属性 first.
  await clickTab(ft, '属性');
  await clickTab(ft, '大纲树');
  await ft.locator('[data-tree-node-type="page"]').first().click();
  const cell = ft.locator('[data-inspector-field="breadcrumb"][data-inspector-adapter="expression"]');
  await ft.expectWeb(cell).toBeVisible({ timeoutMs: 15_000 });
  const cellTextarea = cell.locator('textarea');

  // 非法表达式：行内错误 + 不落文档（expr-invalid 失败路径）。
  await cellTextarea.fill('${nav.title +}');
  await ft.expectWeb(ft.getByTestId('page-designer-formula-error')).toBeVisible({ timeoutMs: 15_000 });
  const invalid = await exportParsed(ft);
  if (JSON.stringify(invalid.parsed).includes('nav.title')) {
    throw new Error('S3-3: invalid expression must not land in the document');
  }

  // 合法表达式：切回属性 tab（inspector 重挂）后写入，落导出投影。
  await clickTab(ft, '属性');
  const validCell = ft.locator('[data-inspector-field="breadcrumb"][data-inspector-adapter="expression"] textarea');
  await ft.expectWeb(validCell).toBeVisible({ timeoutMs: 15_000 });
  await validCell.fill('${nav.title}');
  const valid = await exportParsed(ft);
  if (!valid.text.includes('"breadcrumb": "${nav.title}"')) {
    throw new Error(`S3-3: valid expression must land in export, got ${valid.text}`);
  }

  // S3-1：数据 tab（宿主 demo 未注入清单 → 空态）+ 选中 text 节点写绑定。
  await importJson(ft, {
    type: 'page',
    body: [{ type: 'text', name: 'label1', text: 'x' }],
    breadcrumb: '${nav.title}',
  });
  await clickTab(ft, '数据');
  await ft.expectWeb(ft.getByTestId('page-designer-data-sources')).toBeVisible({ timeoutMs: 15_000 });

  await clickTab(ft, '大纲树');
  await ft.locator('[data-tree-node-type="text"]').click();
  await clickTab(ft, '数据');
  // 左栏数据面板位（aside.first()）：数据 tab 内的绑定编辑器实例。
  const leftPanel = ft.locator('aside').first();
  const source = leftPanel.locator('#page-designer-binding-source');
  const field = leftPanel.locator('#page-designer-binding-field');
  await ft.expectWeb(source).toBeVisible({ timeoutMs: 15_000 });
  await source.fill('users');
  await field.fill('name');
  await ft
    .expectWeb(leftPanel.locator('[data-testid="page-designer-binding-preview"]'))
    .toHaveText('${users.name}', { timeoutMs: 15_000 });

  const bound = await exportParsed(ft);
  const boundBody = bound.parsed.body as Array<Record<string, unknown>>;
  if (boundBody[0].value !== '${users.name}') {
    throw new Error(`S3-1: binding must land as body[0].value, got ${JSON.stringify(boundBody[0])}`);
  }
  await expectNoPageErrors(ft, 'page-designer-s3-s4:formula-binding');

  // ── Case 3 (S4-1): keyboard navigation ──
  await openPageDesigner(ft);
  await importJson(ft, {
    type: 'page',
    body: [{ type: 'container', body: [{ type: 'text', text: 'a' }, { type: 'text', text: 'b' }] }],
  });
  await clickTab(ft, '属性');
  await clickTab(ft, '大纲树');
  const tree = ft.getByTestId('page-designer-structure-tree');
  await ft.expectWeb(tree.locator('[data-tree-node-type]')).toHaveCount(4, { timeoutMs: 15_000 });

  // 选中根节点 → ArrowDown 到 container → ArrowRight 进入第一个 text（inspector 出现 text 契约字段）。
  await tree.locator('[data-tree-node-type="page"]').click();
  await ft.keyboard.press('ArrowDown');
  await ft.keyboard.press('ArrowRight');
  await ft.expectWeb(ft.locator('[data-inspector-field="tag"]')).toBeVisible({ timeoutMs: 15_000 });

  // ArrowLeft 回 container → Delete 删除（removeNode 命令，结构树回到 1 行）。
  await ft.keyboard.press('ArrowLeft');
  await ft.keyboard.press('Delete');
  await ft.expectWeb(tree.locator('[data-tree-node-type]')).toHaveCount(1, { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator('[data-psid]')).toHaveCount(1, { timeoutMs: 15_000 });
  await expectNoPageErrors(ft, 'page-designer-s3-s4:keyboard');

  // ── Case 4 (S4-2): template gallery save → clear → instantiate ──
  await openPageDesigner(ft);
  const landingDoc = { type: 'page', body: [{ type: 'text', text: 'landing' }] };
  await importJson(ft, landingDoc);
  await ft.expectWeb(ft.locator('.nop-text')).toHaveCount(1, { timeoutMs: 15_000 });

  // 打开画廊 → 命名保存当前页。
  await ft.getByTestId('page-designer-templates').click();
  const gallery = ft.getByTestId('page-designer-template-gallery');
  await ft.expectWeb(gallery).toBeVisible({ timeoutMs: 15_000 });
  await ft.locator('#page-designer-template-name').fill('Landing 模板');
  await ft.getByTestId('page-designer-template-save').click();
  await ft.expectWeb(ft.getByTestId('page-designer-template-item')).toHaveCount(1, { timeoutMs: 15_000 });

  // 关闭画廊 → 删除画布节点（文档清空）。
  await ft.getByTestId('page-designer-template-close').click();
  await ft.expectWeb(gallery).not.toBeVisible({ timeoutMs: 15_000 });
  await clickTab(ft, '大纲树');
  await ft.locator('[data-tree-node-type="text"]').click();
  await ft.locator('[data-tree-node-type="text"]').press('Delete');
  await ft.expectWeb(tree.locator('[data-tree-node-type]')).toHaveCount(1, { timeoutMs: 15_000 });

  // 重新打开画廊 → 实例化 → 节点还原（importDocument 命令）且导出无 sid（INV-E）。
  await ft.getByTestId('page-designer-templates').click();
  await ft.expectWeb(gallery).toBeVisible({ timeoutMs: 15_000 });
  await ft.getByTestId('page-designer-template-instantiate').click();
  await ft.expectWeb(ft.locator('.nop-text')).toHaveCount(1, { timeoutMs: 15_000 });

  const { text: text4 } = await exportParsed(ft);
  if (!text4.includes('"text": "landing"')) throw new Error('S4-2: instantiated doc must contain the landing text');
  if (text4.includes('xui:sid')) throw new Error('S4-2: export must not contain xui:sid (INV-E)');
  if (text4.includes('psid-')) throw new Error('S4-2: export must not contain psid- anchors (INV-E)');
  // UPGRADE: instantiation must deep-equals restore the saved document, not
  // merely contain the landing text fragment.
  const instantiated = JSON.parse(text4) as Record<string, unknown>;
  if (JSON.stringify(instantiated) !== JSON.stringify(landingDoc)) {
    throw new Error(`S4-2: instantiated doc must deep-equal the saved template doc, got ${text4}`);
  }
  await expectNoPageErrors(ft, 'page-designer-s3-s4:templates');

  return { cases: 4 };
}
