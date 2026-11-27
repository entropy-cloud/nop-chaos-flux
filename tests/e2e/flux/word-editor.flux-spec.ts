import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E5 T4 Wave 11 adjudication: zero converted sites. The toolbar-bold /
 * insert-* testids are real-input click handles (handles stay locator-based
 * per the Wave 8 gate-vs-handle rule and no arrival toBeVisible gates exist
 * on them); the placeholder locators are real typing channels; the
 * .nop-word-editor-page wrapper has no cid anchor; the evaluate sites are
 * document-model probe faces. Phase 3 terminal adjudication.
 */

/**
 * Word Editor Page surface coverage: toolbar/panels/dialogs/typing/save.
 *
 * Migrated from tests/e2e/word-editor.spec.ts (E3 Wave 7, engine swap).
 * - page.keyboard.type() over the canvas-editor is swallowed by the React
 *   value tracker (synthetic channel) — typing goes through ft.keyboard.press
 *   per character (real CDP Input.dispatchKeyEvent with text), matching the
 *   word-editor-persistence migration. keyPress is single-insert since the
 *   batch-5 key channel fix (no double-insert compensation).
 * - getByPlaceholder became [placeholder="..."] attribute selectors.
 * - getByText / hasText filters became whole-page or scoped innerText probes
 *   (TODO(migrate-debt): the driver has no text-matching locator primitive).
 * - RELOAD SUBSTITUTION: dialog cases leave surfaces open in the old spec's
 *   per-test fresh page; here each dialog case runs after a remount bounce
 *   (ft.reload() banned mid-spec). The bounce polls until the previous page
 *   ACTUALLY unmounted — the stability gate alone can return before React
 *   processes the hashchange, collapsing the bounce into a same-route render
 *   with stale state (found and worked around in table-interaction-maturity).
 * Strength upgrades: kernel expectNoPageErrors per session group; caret
 * placement is verified by a probe-character round-trip instead of a blind
 * center click.
 */

async function pageText(ft: FtGlobal): Promise<string> {
  return String(await ft.evaluate('document.body.innerText'));
}

async function pollTextVisible(ft: FtGlobal, text: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let last = '';
  for (;;) {
    last = await pageText(ft);
    if (last.includes(text)) return;
    if (Date.now() > deadline) throw new Error(`word-editor: text never visible: "${text}"`);
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
}

async function pollTextGone(ft: FtGlobal, text: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let last = '';
  for (;;) {
    last = await pageText(ft);
    if (!last.includes(text)) return;
    if (Date.now() > deadline) throw new Error(`word-editor: text still present: "${text}"`);
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
}

function readWordCountJs(): string {
  return `(() => { const el = document.querySelector('[class*="tabular-nums"]'); const text = (el && el.textContent) || ''; const m = text.match(/(\\d+)/); return m ? m[1] : '0'; })()`;
}

// canvas-editor consumes real key events on its hidden textarea; type() would
// only mutate .value, which the canvas bridge ignores. Printable presses
// insert exactly once (text carried on the single keyDown).
async function typeReal(ft: FtGlobal, text: string): Promise<void> {
  for (const char of text) {
    await ft.keyboard.press(char === ' ' ? 'Space' : char);
  }
}

async function clearEditorStorage(ft: FtGlobal): Promise<void> {
  await ft.evaluate(
    `(() => { localStorage.removeItem('nop-word-editor-document'); localStorage.removeItem('nop-word-editor-datasets'); })()`,
  );
}

async function openEditor(ft: FtGlobal): Promise<void> {
  // Remount bounce with an explicit unmount poll (see header note).
  await ft.goto('/#/');
  for (let i = 0; i < 40; i++) {
    const gone = await ft.evaluate(`(() => document.querySelector('.nop-word-editor-page') === null)()`);
    if (gone) break;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  await ft.goto('/#/word-editor');
  await ft.expectWeb(ft.locator('.nop-word-editor-page')).toBeVisible({ timeoutMs: 90_000 });
  await ft.expectWeb(ft.getByRole('button', { name: '保存' })).toBeVisible({ timeoutMs: 90_000 });
}

export default async function wordEditor(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ---- Session A: opens / toolbar / panels / typing / formatting / save ----
  await clearEditorStorage(ft);
  await openEditor(ft);

  // Case 1: opens word editor page
  await ft.expectWeb(ft.getByRole('heading', { name: /Word Editor|Word 编辑器/ })).toBeVisible({ timeoutMs: 15_000 });
  await ft.expectWeb(ft.getByRole('button', { name: '保存' })).toBeVisible({ timeoutMs: 15_000 });

  // Case 2: displays toolbar with all control groups
  for (const testid of [
    'toolbar-undo', 'toolbar-redo',
    'toolbar-bold', 'toolbar-italic', 'toolbar-underline',
    'paragraph-align-left', 'paragraph-align-center',
    'insert-table', 'insert-hyperlink', 'insert-chart', 'insert-code',
    'insert-expression', 'insert-if-block', 'insert-for-loop', 'insert-output',
    'search-replace',
  ]) {
    await ft.expectWeb(ft.getByTestId(testid)).toBeVisible({ timeoutMs: 15_000 });
  }
  await ft.expectWeb(ft.getByRole('button', { name: /放大|Zoom In/ })).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByRole('button', { name: /缩小|Zoom Out/ })).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByRole('button', { name: /打印|Print/ })).toBeVisible({ timeoutMs: 10_000 });

  // Case 3: displays left panel with Datasets and Fields tabs
  const datasetsTab = ft.getByRole('tab', { name: '数据集' }).first();
  await ft.expectWeb(datasetsTab).toBeVisible({ timeoutMs: 15_000 });
  const fieldsTab = ft.getByRole('tab', { name: '字段' }).first();
  await ft.expectWeb(fieldsTab).toBeVisible({ timeoutMs: 10_000 });
  await fieldsTab.click();
  await pollTextVisible(ft, '未选择数据集', 10_000);

  // Case 4: displays right panel with Outline
  await pollTextVisible(ft, '大纲', 15_000);

  // Case 5: can type text in editor (real key channel + caret probe)
  const canvasElement = ft.locator('canvas').first();
  await ft.expectWeb(canvasElement).toBeVisible({ timeoutMs: 15_000 });
  const marker = `Hello from E2E test ${Date.now()}`;
  {
    const canvasBox = await canvasElement.boundingBox();
    if (!canvasBox) throw new Error('word-editor: editor canvas bounding box missing');
    const initialWordCount = Number.parseInt(String(await ft.evaluate(readWordCountJs())), 10);
    // Caret placement is position-sensitive (canvas center can land off a text
    // line and key input is silently ignored): click successive offsets until a
    // probe character actually inserts (word count rises).
    let caretPlaced = false;
    let wordCount = initialWordCount;
    for (const offsetY of [90, 120, 150, 180, 210]) {
      await ft.mouse.click(canvasBox.x + 150, canvasBox.y + offsetY);
      await new Promise((resolve) => setTimeout(resolve, 300));
      await ft.keyboard.press('X');
      await new Promise((resolve) => setTimeout(resolve, 500));
      wordCount = Number.parseInt(String(await ft.evaluate(readWordCountJs())), 10);
      if (wordCount > initialWordCount) {
        caretPlaced = true;
        await ft.keyboard.press('Backspace'); // remove the probe char (single-insert)
        break;
      }
    }
    if (!caretPlaced) throw new Error(`word-editor: canvas caret placement failed, word count stuck at ${wordCount}`);
    await typeReal(ft, marker);
  }
  await ft.expectWeb(ft.getByTestId('word-editor-saved-preview')).toContainText(marker, { timeoutMs: 10_000 });

  // Case 6: formatting toolbar buttons respond without breaking the editor surface
  await ft.getByTestId('toolbar-bold').click();
  await ft.getByTestId('toolbar-italic').click();
  await ft.getByTestId('toolbar-underline').click();
  await ft.expectWeb(ft.getByTestId('toolbar-bold')).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByRole('heading', { name: /Word Editor|Word 编辑器/ })).toBeVisible({ timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'word-editor:formatting');

  // Case 10 (in-session): save action writes a persisted document snapshot
  await ft.getByRole('button', { name: '保存' }).click();
  await ft.expectWeb(ft.getByTestId('word-editor-save-status')).toContainText('已保存', { timeoutMs: 10_000 });
  {
    const previewText = await ft.getByTestId('word-editor-saved-preview').text();
    if (previewText.includes('无文档数据')) throw new Error('word-editor: saved preview shows 无文档数据 after save');
  }
  // plan 633 UR-5: schema onSave toast surfaces user-visible save feedback.
  {
    let lastToast = 'none';
    let toastSeen = false;
    for (let i = 0; i < 40; i++) {
      lastToast = String(
        await ft.evaluate(`(() => {
          const toasts = Array.from(document.querySelectorAll('[data-sonner-toast]'));
          const hit = toasts.find((el) => (el.textContent || '').includes('文档已保存'));
          if (!hit) return 'no-hit:' + toasts.length;
          const style = hit.ownerDocument.defaultView.getComputedStyle(hit);
          return (style.display === 'none' || style.visibility === 'hidden') ? 'hidden' : 'visible';
        })()`),
      );
      if (lastToast === 'visible') {
        toastSeen = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    if (!toastSeen) throw new Error(`word-editor: 文档已保存 toast never visible (last=${lastToast})`);
  }
  await expectNoPageErrors(ft, 'word-editor:save');

  // ---- Session B: search panel ----
  await clearEditorStorage(ft);
  await openEditor(ft);
  // Case 11: search toolbar action opens the search panel
  await ft.getByTestId('search-replace').click();
  await ft.expectWeb(ft.locator('[placeholder="搜索..."]')).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('[placeholder="替换..."]')).toBeVisible({ timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'word-editor:search');

  // ---- Session C: hyperlink dialog (cancelled — surface closes) ----
  await openEditor(ft);
  // Case 7
  await ft.getByTestId('insert-hyperlink').click();
  await pollTextVisible(ft, '插入超链接', 10_000);
  await ft.expectWeb(ft.locator('[placeholder="显示文本"]')).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('[placeholder="URL (https://...)"]')).toBeVisible({ timeoutMs: 10_000 });
  await ft.getByRole('button', { name: '取消' }).first().click();
  await pollTextGone(ft, '插入超链接', 10_000);
  await expectNoPageErrors(ft, 'word-editor:hyperlink');

  // ---- Session D: expression dialog ----
  await openEditor(ft);
  // Case 8
  await ft.getByTestId('insert-expression').click();
  await pollTextVisible(ft, '插入模板表达式', 10_000);
  await ft.expectWeb(ft.getByRole('tab', { name: 'EL 表达式' })).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('[placeholder="${entity.fieldName}"]')).toBeVisible({ timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'word-editor:expression');

  // ---- Session E: dataset creation dialog ----
  await openEditor(ft);
  // Case 9
  await ft.getByRole('button', { name: '添加数据集' }).first().click();
  await ft.expectWeb(ft.getByRole('heading', { name: '创建数据集' })).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('[placeholder="输入数据集名称"]')).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('[placeholder="输入数据集描述"]')).toBeVisible({ timeoutMs: 10_000 });
  // old: locator('select').filter({ hasText: /SQL|API|Mongo|静态/ }) — replaced by
  // a scoped option-text probe (driver has no text-filter locator).
  {
    let last = '';
    let found = false;
    for (let i = 0; i < 25; i++) {
      last = String(
        await ft.evaluate(`(() => {
          const selects = Array.from(document.querySelectorAll('select'));
          const hit = selects.find((sel) => Array.from(sel.options).some((opt) => /SQL|API|Mongo|静态/.test(opt.textContent || '')));
          if (!hit) return 'no-hit:' + selects.length;
          const style = hit.ownerDocument.defaultView.getComputedStyle(hit);
          return (style.display === 'none' || style.visibility === 'hidden') ? 'hidden' : 'visible';
        })()`),
      );
      if (last === 'visible') {
        found = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    if (!found) throw new Error(`word-editor: dataset type select (SQL|API|Mongo|静态) never visible (last=${last})`);
  }
  await expectNoPageErrors(ft, 'word-editor:dataset');

  // ---- Session F: chart dialog ----
  await openEditor(ft);
  // Case 12
  await ft.getByTestId('insert-chart').click();
  await pollTextVisible(ft, '创建图表', 10_000);
  await ft.expectWeb(ft.locator('[placeholder="输入图表名称"]')).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('[placeholder="选择数据集（如 dataset1）"]')).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('[placeholder="分类字段名（如 category）"]')).toBeVisible({ timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'word-editor:chart');

  // ---- Session G: barcode dialog ----
  await openEditor(ft);
  // Case 13
  await ft.getByTestId('insert-code').click();
  await pollTextVisible(ft, '创建编码', 10_000);
  await ft.expectWeb(ft.locator('[placeholder="输入编码名称"]')).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('[placeholder="输入数据集 ID"]')).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('[placeholder="输入值字段"]')).toBeVisible({ timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'word-editor:barcode');

  await expectNoPageErrors(ft, 'word-editor');

  return { cases: 13 };
}
