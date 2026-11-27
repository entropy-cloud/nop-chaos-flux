import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E5 T4 Wave 10 adjudication: zero converted sites. All three-mode sites are
 * registered probe faces with no kernel semantic equivalent (Phase 3 terminal
 * adjudication): the .nop-field hasText-filter replacements (whole-page field
 * probes), the computed-style token reads (colorize / theme / chrome), the
 * activeElement focus probes, the clipboard readText poll, and the
 * closeBrackets execCommand insertion debt. The arrival gates are getByRole
 * heading/button a11y semantic faces (expectWeb), not bare testid handles.
 */

/**
 * Code Editor playground e2e (Monaco→CodeMirror family page).
 *
 * Migrated from tests/e2e/code-editor.spec.ts (E3 Wave 12, engine swap).
 * Adaptations (Wave 1–11 playbook):
 * - the old Playwright spec ran serial tests on fresh pages; the flux backend
 *   runs one document, so every case bounces through '/#/' to remount the
 *   code-editor page with fresh editors.
 * - `.locator('.nop-field').filter({ hasText })` → whole-page ft.evaluate
 *   field probes (driver locators have no hasText filter).
 *   TODO(migrate-debt): element-scoped evaluate / hasText filter → whole-page
 *   ft.evaluate probes.
 * - page.keyboard.type into the CodeMirror contenteditable → real CDP key
 *   presses char by char (driver keyboard.type only fills input/textarea).
 * - toBeFocused → document.activeElement probe.
 * - context.grantPermissions + navigator.clipboard.readText → ft.grantPermissions
 *   (wave-12 clipboard bridge) + ft.evaluate readText; expect.poll → retry loop.
 * - the old spec's `captures code editor page screenshot` case was
 *   test.skip (plan 623: screenshot-asset helper, not a gate) and is not ported.
 *
 * Strength upgrades (above the old spec):
 * - the variable-panel copy case pre-seeds the clipboard with a sentinel, so
 *   the assertion proves the copy button WROTE 'userId' (a stale clipboard
 *   can no longer satisfy the check).
 * - the format case additionally asserts the formatted content still round-trips
 *   the full column list (id,name) — guarding against a truncating formatter.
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
    await sleep(250);
    last = await ft.evaluate<T>(expression);
  }
  return last;
}

const ENHANCED_SQL_LABEL = 'SQL Editor (Format + Snippets + Variables + Execution)';

interface FieldProbe {
  count: number;
  firstVisible: boolean;
  innerCount: number;
  firstInnerVisible: boolean;
  text: string;
}

/**
 * Probe `.nop-field` containers whose textContent contains `label` (the old
 * `.locator('.nop-field').filter({ hasText: label })` equivalent), optionally
 * counting an inner selector inside the first match.
 */
/**
 * Field label matching goes through the `[data-slot="field-label"]` slot
 * (falling back to textContent) — the page's release-notes blocks also
 * CONTAIN label words like "Plain Text" in body text, so whole-field text
 * matching would pick the wrong field.
 */
function fieldLabelExpr(label: string): string {
  return `(function (f) {
    var labelEl = f.querySelector('[data-slot="field-label"]');
    var text = labelEl ? (labelEl.textContent || '') : (f.textContent || '');
    return text.indexOf(${JSON.stringify(label)}) >= 0;
  })`;
}

function probeFieldSource(label: string, innerSelector = ''): string {
  const inner = JSON.stringify(innerSelector);
  return `(function () {
    var fields = Array.prototype.filter.call(
      document.querySelectorAll('.nop-field'),
      ${fieldLabelExpr(label)}
    );
    var first = fields[0] || null;
    var innerEls = first && ${inner} ? first.querySelectorAll(${inner}) : [];
    var innerFirst = innerEls[0] || null;
    function visible(el) {
      if (!el) return false;
      var style = getComputedStyle(el);
      var rect = el.getBoundingClientRect();
      return style.display !== 'none' && rect.width > 0 && rect.height > 0;
    }
    return {
      count: fields.length,
      firstVisible: visible(first),
      innerCount: innerEls.length,
      firstInnerVisible: visible(innerFirst),
      text: first ? (first.textContent || '') : '',
    };
  })()`;
}

async function probeField(ft: FtGlobal, label: string, innerSelector = ''): Promise<FieldProbe> {
  return ft.evaluate<FieldProbe>(probeFieldSource(label, innerSelector));
}

async function expectFieldVisible(ft: FtGlobal, label: string): Promise<FieldProbe> {
  return pollProbe<FieldProbe>(
    ft,
    probeFieldSource(label),
    (value) => value.count >= 1 && value.firstVisible,
    `code-editor: field "${label}" visible`,
    45_000,
  );
}

/** Click the first element matching `selector` inside the first field with `label`. */
async function clickInField(ft: FtGlobal, label: string, selector: string): Promise<void> {
  const clicked = await ft.evaluate<boolean>(`(function () {
    var fields = Array.prototype.filter.call(
      document.querySelectorAll('.nop-field'),
      function (f) { var _lb = f.querySelector('[data-slot="field-label"]'); var _t = _lb ? (_lb.textContent || '') : (f.textContent || ''); return _t.indexOf(${JSON.stringify(label)}) >= 0; }
    );
    var el = fields[0] && fields[0].querySelector(${JSON.stringify(selector)});
    if (!el) return false;
    el.click();
    return true;
  })()`);
  if (!clicked) throw new Error(`code-editor: ${selector} not found in field "${label}"`);
}

async function clickFieldContent(ft: FtGlobal, label: string): Promise<void> {
  const box = await ft.evaluate<{ x: number; y: number; width: number; height: number } | null>(`(function () {
    var fields = Array.prototype.filter.call(document.querySelectorAll('.nop-field'), function (f) { var _lb = f.querySelector('[data-slot="field-label"]'); var _t = _lb ? (_lb.textContent || '') : (f.textContent || ''); return _t.indexOf(${JSON.stringify(label)}) >= 0; });
    var content = fields[0] && fields[0].querySelector('.cm-content');
    if (!content) return null;
    var rect = content.getBoundingClientRect();
    return { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
  })()`);
  if (!box) throw new Error(`code-editor: .cm-content box missing in field "${label}"`);
  await ft.mouse.click(box.x + Math.min(box.width / 2, 120), box.y + Math.min(box.height / 2, 12));
}

/**
 * The SQL editor's variable-panel collapsed flag lives in kept-alive component
 * state that SURVIVES the '/#/' hash-nav remount — a previous case's collapse
 * would hide the var item buttons. Ensure the panel is expanded before cases
 * that need the var items.
 */
async function ensureVarPanelExpanded(ft: FtGlobal): Promise<void> {
  const collapsed = await ft.evaluate<boolean>(`(function () {
    var fields = Array.prototype.filter.call(document.querySelectorAll('.nop-field'), function (f) { var _lb = f.querySelector('[data-slot="field-label"]'); var _t = _lb ? (_lb.textContent || '') : (f.textContent || ''); return _t.indexOf(${JSON.stringify(ENHANCED_SQL_LABEL)}) >= 0; });
    var panel = fields[0] && fields[0].querySelector('[data-slot="code-editor-var-panel"]');
    return Boolean(panel && panel.hasAttribute('data-collapsed'));
  })()`);
  if (!collapsed) return;
  await clickInField(ft, ENHANCED_SQL_LABEL, '[data-slot="code-editor-var-panel-toggle"]');
  await pollProbe<boolean>(
    ft,
    `(function () {
      var fields = Array.prototype.filter.call(document.querySelectorAll('.nop-field'), function (f) { var _lb = f.querySelector('[data-slot="field-label"]'); var _t = _lb ? (_lb.textContent || '') : (f.textContent || ''); return _t.indexOf(${JSON.stringify(ENHANCED_SQL_LABEL)}) >= 0; });
      var panel = fields[0] && fields[0].querySelector('[data-slot="code-editor-var-panel"]');
      return Boolean(panel && !panel.hasAttribute('data-collapsed'));
    })()`,
    (v) => v,
    'code-editor: var panel must re-expand',
  );
}

/** Type text into the focused CodeMirror editor via real CDP key presses. */
async function typeIntoFocused(ft: FtGlobal, text: string): Promise<void> {
  for (const ch of text) {
    await ft.keyboard.press(ch);
  }
}

async function openCodeEditor(ft: FtGlobal): Promise<void> {
  await ft.setViewportSize(1280, 800);
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/code-editor');
  await ft.expectWeb(ft.getByRole('heading', { name: 'Code Editor Playground', level: 1 })).toBeVisible({ timeoutMs: 45_000 });
  await ft.expectWeb(ft.getByRole('button', { name: 'Back to Home' })).toBeVisible({ timeoutMs: 45_000 });
  await expectFieldVisible(ft, 'Plain Text');
  await pollProbe<number>(
    ft,
    'document.querySelectorAll(".cm-editor").length',
    (n) => n >= 5,
    'code-editor: CodeMirror editors mounted',
    45_000,
  );
}

export default async function codeEditor(ft: FtGlobal): Promise<{ cases: number }> {
  // ── Case 1: navigates to code editor page and renders all editor types ──
  {
    await openCodeEditor(ft);
    for (const label of [
      'Expression Editor (with completion)',
      'Template Mode',
      'SQL Editor (Format + Snippets + Variables + Execution)',
      'JSON Editor (Fullscreen)',
      'JavaScript Editor',
      'Read-Only Viewer',
      'CSS Editor',
      'Plain Text',
      'Colorized JS (read-only highlight)',
      'Colorized SQL (read-only highlight)',
      'Colorized JSON (dark, read-only highlight)',
    ]) {
      const probe = await expectFieldVisible(ft, label);
      void probe;
    }
    const sqlCount = (await probeField(ft, 'SQL Editor')).count;
    if (sqlCount !== 2) throw new Error(`code-editor: SQL Editor field count ${sqlCount}, expected 2`);
    await expectNoPageErrors(ft, 'code-editor:renders-all');
  }

  // ── Case 2: colorize renders static highlight without EditorView (JS) ──
  {
    await openCodeEditor(ft);
    const label = 'Colorized JS (read-only highlight)';
    await expectFieldVisible(ft, label);
    const probe = await ft.evaluate<{ containerVisible: boolean; preVisible: boolean; cmCount: number; spanCount: number; codeText: string }>(`(function () {
      var fields = Array.prototype.filter.call(document.querySelectorAll('.nop-field'), function (f) { var _lb = f.querySelector('[data-slot="field-label"]'); var _t = _lb ? (_lb.textContent || '') : (f.textContent || ''); return _t.indexOf(${JSON.stringify(label)}) >= 0; });
      var field = fields[0];
      if (!field) return { containerVisible: false, preVisible: false, cmCount: -1, spanCount: 0, codeText: '' };
      var container = field.querySelector('[data-colorize-container]');
      var pre = field.querySelector('[data-colorize]');
      var code = pre ? pre.querySelector('code') : null;
      var spans = pre ? pre.querySelectorAll('span[class]').length : 0;
      function visible(el) {
        if (!el) return false;
        var style = getComputedStyle(el);
        var rect = el.getBoundingClientRect();
        return style.display !== 'none' && rect.width > 0 && rect.height > 0;
      }
      return {
        containerVisible: visible(container),
        preVisible: visible(pre),
        cmCount: field.querySelectorAll('.cm-editor').length,
        spanCount: spans,
        codeText: code ? (code.textContent || '') : '',
      };
    })()`);
    if (!probe.containerVisible || !probe.preVisible) throw new Error(`code-editor colorize JS: container/pre not visible (${JSON.stringify(probe)})`);
    if (probe.cmCount !== 0) throw new Error(`code-editor colorize JS: ${probe.cmCount} .cm-editor found, expected 0`);
    if (probe.spanCount <= 0) throw new Error('code-editor colorize JS: no highlighted spans');
    if (!probe.codeText.includes('function greet')) throw new Error(`code-editor colorize JS: code text lacks "function greet": ${probe.codeText.slice(0, 80)}`);
    if (!probe.codeText.includes('Hello')) throw new Error('code-editor colorize JS: code text lacks "Hello"');
    await expectNoPageErrors(ft, 'code-editor:colorize-js');
  }

  // ── Case 3: colorize SQL renders highlighted tokens ──
  {
    await openCodeEditor(ft);
    const label = 'Colorized SQL (read-only highlight)';
    await expectFieldVisible(ft, label);
    const probe = await ft.evaluate<{ preVisible: boolean; cmCount: number; spanCount: number; codeText: string }>(`(function () {
      var fields = Array.prototype.filter.call(document.querySelectorAll('.nop-field'), function (f) { var _lb = f.querySelector('[data-slot="field-label"]'); var _t = _lb ? (_lb.textContent || '') : (f.textContent || ''); return _t.indexOf(${JSON.stringify(label)}) >= 0; });
      var field = fields[0];
      if (!field) return { preVisible: false, cmCount: -1, spanCount: 0, codeText: '' };
      var pre = field.querySelector('[data-colorize]');
      return {
        preVisible: Boolean(pre),
        cmCount: field.querySelectorAll('.cm-editor').length,
        spanCount: pre ? pre.querySelectorAll('span[class]').length : 0,
        codeText: pre ? ((pre.querySelector('code') || {}).textContent || '') : '',
      };
    })()`);
    if (!probe.preVisible) throw new Error('code-editor colorize SQL: [data-colorize] missing');
    if (probe.cmCount !== 0) throw new Error(`code-editor colorize SQL: ${probe.cmCount} .cm-editor found, expected 0`);
    if (probe.spanCount <= 0) throw new Error('code-editor colorize SQL: no highlighted spans');
    const upper = probe.codeText.toUpperCase();
    if (!upper.includes('SELECT') || !upper.includes('FROM')) {
      throw new Error(`code-editor colorize SQL: code text lacks SELECT/FROM: ${probe.codeText.slice(0, 80)}`);
    }
    await expectNoPageErrors(ft, 'code-editor:colorize-sql');
  }

  // ── Case 4: colorize JSON dark theme aligns via data-colorize-theme ──
  {
    await openCodeEditor(ft);
    const label = 'Colorized JSON (dark, read-only highlight)';
    await expectFieldVisible(ft, label);
    const probe = await ft.evaluate<{ theme: string | null; cmCount: number; spanCount: number }>(`(function () {
      var fields = Array.prototype.filter.call(document.querySelectorAll('.nop-field'), function (f) { var _lb = f.querySelector('[data-slot="field-label"]'); var _t = _lb ? (_lb.textContent || '') : (f.textContent || ''); return _t.indexOf(${JSON.stringify(label)}) >= 0; });
      var field = fields[0];
      if (!field) return { theme: null, cmCount: -1, spanCount: 0 };
      var pre = field.querySelector('[data-colorize]');
      return {
        theme: pre ? pre.getAttribute('data-colorize-theme') : null,
        cmCount: field.querySelectorAll('.cm-editor').length,
        spanCount: pre ? pre.querySelectorAll('span[class]').length : 0,
      };
    })()`);
    if (probe.theme !== 'dark') throw new Error(`code-editor colorize JSON: theme ${probe.theme}, expected dark`);
    if (probe.cmCount !== 0) throw new Error(`code-editor colorize JSON: ${probe.cmCount} .cm-editor found, expected 0`);
    if (probe.spanCount <= 0) throw new Error('code-editor colorize JSON: no highlighted spans');
    await expectNoPageErrors(ft, 'code-editor:colorize-json');
  }

  // ── Case 5: SQL enhanced editor has all toolbar buttons ──
  {
    await openCodeEditor(ft);
    await expectFieldVisible(ft, ENHANCED_SQL_LABEL);
    for (const slot of [
      '[data-slot="code-editor-toolbar-format"]',
      '[data-slot="code-editor-snippet-panel"]',
      '[data-slot="code-editor-toolbar-var-toggle"]',
      '[data-slot="code-editor-toolbar-execute"]',
    ]) {
      const probe = await probeField(ft, ENHANCED_SQL_LABEL, `[data-slot="code-editor-toolbar"] ${slot}`);
      if (probe.innerCount < 1) throw new Error(`code-editor toolbar: ${slot} missing`);
    }
    await expectNoPageErrors(ft, 'code-editor:toolbar-slots');
  }

  // ── Case 6: SQL format button formats the editor content ──
  {
    await openCodeEditor(ft);
    await expectFieldVisible(ft, ENHANCED_SQL_LABEL);
    await clickFieldContent(ft, ENHANCED_SQL_LABEL);
    const useCtrl = await ft.evaluate<boolean>(`!/Mac|iP(hone|[oa]d)/.test(navigator.platform)`);
    await ft.keyboard.press(useCtrl ? 'Control+a' : 'Meta+a');
    await typeIntoFocused(ft, 'select id,name from users where id=1');
    const before = await ft.evaluate<{ content: string; lines: number }>(`(function () {
      var fields = Array.prototype.filter.call(document.querySelectorAll('.nop-field'), function (f) { var _lb = f.querySelector('[data-slot="field-label"]'); var _t = _lb ? (_lb.textContent || '') : (f.textContent || ''); return _t.indexOf(${JSON.stringify(ENHANCED_SQL_LABEL)}) >= 0; });
      var field = fields[0];
      var content = field ? field.querySelector('.cm-content') : null;
      var editorEl = field ? field.querySelector('.cm-editor') : null;
      return { content: content ? (content.textContent || '') : '', lines: editorEl ? editorEl.querySelectorAll('.cm-line').length : 0 };
    })()`);
    await clickInField(ft, ENHANCED_SQL_LABEL, '[data-slot="code-editor-toolbar-format"]');
    const after = await pollProbe<{ content: string; lines: number }>(
      ft,
      `(function () {
        var fields = Array.prototype.filter.call(document.querySelectorAll('.nop-field'), function (f) { var _lb = f.querySelector('[data-slot="field-label"]'); var _t = _lb ? (_lb.textContent || '') : (f.textContent || ''); return _t.indexOf(${JSON.stringify(ENHANCED_SQL_LABEL)}) >= 0; });
        var field = fields[0];
        var content = field ? field.querySelector('.cm-content') : null;
        var editorEl = field ? field.querySelector('.cm-editor') : null;
        return { content: content ? (content.textContent || '') : '', lines: editorEl ? editorEl.querySelectorAll('.cm-line').length : 0 };
      })()`,
      (value) => value.content !== before.content,
      'code-editor format: content must change after format click',
    );
    if (after.lines < before.lines) throw new Error(`code-editor format: lines shrank ${before.lines} → ${after.lines}`);
    if (after.lines <= 0) throw new Error('code-editor format: no lines after format');
    const upper = after.content.toUpperCase();
    if (!upper.includes('SELECT') || !upper.includes('FROM')) throw new Error('code-editor format: content lost SELECT/FROM');
    // UPGRADE: the formatter must keep both projected columns.
    if (!upper.includes('ID') || !upper.includes('NAME')) throw new Error('code-editor format: formatted content lost columns id/name (truncation)');
    await expectNoPageErrors(ft, 'code-editor:format');
  }

  // ── Case 7: snippet panel dropdown shows configured snippets ──
  {
    await openCodeEditor(ft);
    await expectFieldVisible(ft, ENHANCED_SQL_LABEL);
    await clickInField(ft, ENHANCED_SQL_LABEL, '[data-slot="code-editor-snippet-toggle"]');
    const dropdown = await pollProbe<{ present: boolean; items: number; texts: string }>(
      ft,
      `(function () {
      var dropdowns = Array.prototype.filter.call(
        document.querySelectorAll('[data-slot="code-editor-snippet-dropdown"]'),
        function (d) { return d.querySelector('[data-slot="code-editor-snippet-item"]'); }
      );
      var d = dropdowns[0];
      return {
        present: Boolean(d),
        items: d ? d.querySelectorAll('[data-slot="code-editor-snippet-item"]').length : 0,
        texts: d ? (d.textContent || '') : '',
      };
    })()`, (v) => v.present && v.items === 3, 'code-editor snippets: dropdown with 3 items');
    if (dropdown.items !== 3) throw new Error(`code-editor snippets: ${dropdown.items} items, expected 3`);
    for (const snippet of ['IF 条件', 'FOREACH 循环', 'WHERE 1=1']) {
      if (!dropdown.texts.includes(snippet)) throw new Error(`code-editor snippets: dropdown lacks "${snippet}"`);
    }
    await expectNoPageErrors(ft, 'code-editor:snippet-dropdown');
  }

  // ── Case 8: snippet insertion inserts text into editor ──
  {
    await openCodeEditor(ft);
    await expectFieldVisible(ft, ENHANCED_SQL_LABEL);
    await clickInField(ft, ENHANCED_SQL_LABEL, '[data-slot="code-editor-snippet-toggle"]');
    await pollProbe<{ present: boolean }>(
      ft,
      `(function () {
      var dropdowns = Array.prototype.filter.call(
        document.querySelectorAll('[data-slot="code-editor-snippet-dropdown"]'),
        function (d) { return d.querySelector('[data-slot="code-editor-snippet-item"]'); }
      );
      return { present: Boolean(dropdowns[0]) };
    })()`, (v) => v.present, 'code-editor snippet insert: dropdown visible');
    const before = await ft.evaluate<string>(`(function () {
      var fields = Array.prototype.filter.call(document.querySelectorAll('.nop-field'), function (f) { var _lb = f.querySelector('[data-slot="field-label"]'); var _t = _lb ? (_lb.textContent || '') : (f.textContent || ''); return _t.indexOf(${JSON.stringify(ENHANCED_SQL_LABEL)}) >= 0; });
      var content = fields[0] && fields[0].querySelector('.cm-content');
      return content ? (content.textContent || '') : '';
    })()`);
    const inserted = await ft.evaluate<boolean>(`(function () {
      var dropdowns = Array.prototype.filter.call(
        document.querySelectorAll('[data-slot="code-editor-snippet-dropdown"]'),
        function (d) { return d.querySelector('[data-slot="code-editor-snippet-item"]'); }
      );
      var items = dropdowns[0] ? Array.prototype.filter.call(dropdowns[0].querySelectorAll('[data-slot="code-editor-snippet-item"]'), function (i) { return (i.textContent || '').indexOf('WHERE 1=1') >= 0; }) : [];
      if (!items[0]) return false;
      items[0].click();
      return true;
    })()`);
    if (!inserted) throw new Error('code-editor snippet insert: WHERE 1=1 item not found');
    const after = await pollProbe<string>(
      ft,
      `(function () {
        var fields = Array.prototype.filter.call(document.querySelectorAll('.nop-field'), function (f) { var _lb = f.querySelector('[data-slot="field-label"]'); var _t = _lb ? (_lb.textContent || '') : (f.textContent || ''); return _t.indexOf(${JSON.stringify(ENHANCED_SQL_LABEL)}) >= 0; });
        var content = fields[0] && fields[0].querySelector('.cm-content');
        return content ? (content.textContent || '') : '';
      })()`,
      (value) => value.length > before.length && value.includes('WHERE 1=1'),
      'code-editor snippet insert: content must grow and contain WHERE 1=1',
    );
    void after;
    await expectNoPageErrors(ft, 'code-editor:snippet-insert');
  }

  // ── Case 9: variable panel toggle shows/hides panel ──
  {
    await openCodeEditor(ft);
    await expectFieldVisible(ft, ENHANCED_SQL_LABEL);
    await ensureVarPanelExpanded(ft);
    const varPanel = await probeField(ft, ENHANCED_SQL_LABEL, '[data-slot="code-editor-var-panel"]');
    if (varPanel.innerCount < 1 || !varPanel.firstInnerVisible) throw new Error('code-editor var panel: panel not visible');
    for (const item of ['用户ID', '用户名', '商户号', '订单信息']) {
      const probe = await probeField(ft, ENHANCED_SQL_LABEL, '[data-slot="code-editor-var-panel"]');
      if (!probe.text.includes(item)) throw new Error(`code-editor var panel: lacks "${item}"`);
    }
    const itemCount = await ft.evaluate<number>(`(function () {
      var fields = Array.prototype.filter.call(document.querySelectorAll('.nop-field'), function (f) { var _lb = f.querySelector('[data-slot="field-label"]'); var _t = _lb ? (_lb.textContent || '') : (f.textContent || ''); return _t.indexOf(${JSON.stringify(ENHANCED_SQL_LABEL)}) >= 0; });
      var panel = fields[0] && fields[0].querySelector('[data-slot="code-editor-var-panel"]');
      return panel ? panel.querySelectorAll('[data-slot="code-editor-var-item-label"]').length : -1;
    })()`);
    if (itemCount !== 6) throw new Error(`code-editor var panel: ${itemCount} item labels, expected 6`);
    await clickInField(ft, ENHANCED_SQL_LABEL, '[data-slot="code-editor-toolbar-var-toggle"]');
    await pollProbe<number>(
      ft,
      `(function () {
        var fields = Array.prototype.filter.call(document.querySelectorAll('.nop-field'), function (f) { var _lb = f.querySelector('[data-slot="field-label"]'); var _t = _lb ? (_lb.textContent || '') : (f.textContent || ''); return _t.indexOf(${JSON.stringify(ENHANCED_SQL_LABEL)}) >= 0; });
        var panel = fields[0] && fields[0].querySelector('[data-slot="code-editor-var-panel"][data-collapsed]');
        return panel ? 1 : 0;
      })()`,
      (n) => n === 1,
      'code-editor var panel: collapsed panel must appear after toggle',
    );
    await expectNoPageErrors(ft, 'code-editor:var-toggle');
  }

  // ── Case 10: variable panel insert inserts templated text ──
  {
    await openCodeEditor(ft);
    await expectFieldVisible(ft, ENHANCED_SQL_LABEL);
    await ensureVarPanelExpanded(ft);
    const readContent = `(function () {
      var fields = Array.prototype.filter.call(document.querySelectorAll('.nop-field'), function (f) { var _lb = f.querySelector('[data-slot="field-label"]'); var _t = _lb ? (_lb.textContent || '') : (f.textContent || ''); return _t.indexOf(${JSON.stringify(ENHANCED_SQL_LABEL)}) >= 0; });
      var content = fields[0] && fields[0].querySelector('.cm-content');
      return content ? (content.textContent || '') : '';
    })()`;
    const before = await ft.evaluate<string>(readContent);
    const insertBtn = await probeField(ft, ENHANCED_SQL_LABEL, '[data-slot="code-editor-var-item-insert"]');
    if (insertBtn.innerCount < 1) throw new Error('code-editor var insert: insert button missing');
    await clickInField(ft, ENHANCED_SQL_LABEL, '[data-slot="code-editor-var-item-insert"]');
    const after = await pollProbe<string>(
      ft,
      readContent,
      (value) => value.length > before.length && value.includes('<if test=') && value.includes('</if>'),
      'code-editor var insert: content must grow with <if test=…></if>',
    );
    void after;
    await expectNoPageErrors(ft, 'code-editor:var-insert');
  }

  // ── Case 11: variable panel copy copies value to clipboard (clipboard bridge) ──
  {
    await ft.grantPermissions(['clipboard-read', 'clipboard-write']);
    await openCodeEditor(ft);
    await expectFieldVisible(ft, ENHANCED_SQL_LABEL);
    await ensureVarPanelExpanded(ft);
    const copyBtn = await probeField(ft, ENHANCED_SQL_LABEL, '[data-slot="code-editor-var-item-copy"]');
    if (copyBtn.innerCount < 1) throw new Error('code-editor var copy: copy button missing');
    // UPGRADE: pre-seed a sentinel so a stale clipboard cannot satisfy the check.
    await ft.evaluate(`navigator.clipboard.writeText('__sentinel__')`);
    await clickInField(ft, ENHANCED_SQL_LABEL, '[data-slot="code-editor-var-item-copy"]');
    const clipboardText = await pollProbe<string>(
      ft,
      'navigator.clipboard.readText()',
      (value) => value === 'userId',
      'code-editor var copy: clipboard must equal userId',
    );
    if (clipboardText.includes('__sentinel__')) {
      throw new Error(`code-editor var copy: clipboard still holds sentinel (${clipboardText})`);
    }
    await expectNoPageErrors(ft, 'code-editor:var-copy');
  }

  // ── Case 12: variable panel collapse hides panel content ──
  {
    await openCodeEditor(ft);
    await expectFieldVisible(ft, ENHANCED_SQL_LABEL);
    await clickInField(ft, ENHANCED_SQL_LABEL, '[data-slot="code-editor-var-panel-toggle"]');
    await pollProbe<number>(
      ft,
      `(function () {
        var fields = Array.prototype.filter.call(document.querySelectorAll('.nop-field'), function (f) { var _lb = f.querySelector('[data-slot="field-label"]'); var _t = _lb ? (_lb.textContent || '') : (f.textContent || ''); return _t.indexOf(${JSON.stringify(ENHANCED_SQL_LABEL)}) >= 0; });
        var panel = fields[0] && fields[0].querySelector('[data-slot="code-editor-var-panel"][data-collapsed]');
        return panel ? 1 : 0;
      })()`,
      (n) => n === 1,
      'code-editor var collapse: collapsed panel must appear',
    );
    await expectNoPageErrors(ft, 'code-editor:var-collapse');
  }

  // ── Case 13: execute button is visible in enhanced SQL editor ──
  {
    await openCodeEditor(ft);
    await expectFieldVisible(ft, ENHANCED_SQL_LABEL);
    const probe = await probeField(ft, ENHANCED_SQL_LABEL, '[data-slot="code-editor-toolbar-execute"]');
    if (probe.innerCount < 1 || !probe.firstInnerVisible) throw new Error('code-editor execute: button not visible');
    const info = await ft.evaluate<{ disabled: boolean; text: string }>(`(function () {
      var fields = Array.prototype.filter.call(document.querySelectorAll('.nop-field'), function (f) { var _lb = f.querySelector('[data-slot="field-label"]'); var _t = _lb ? (_lb.textContent || '') : (f.textContent || ''); return _t.indexOf(${JSON.stringify(ENHANCED_SQL_LABEL)}) >= 0; });
      var btn = fields[0] && fields[0].querySelector('[data-slot="code-editor-toolbar-execute"]');
      if (!btn) return { disabled: true, text: '' };
      var el = btn;
      while (el && el !== document.body) {
        if (el.hasAttribute && el.hasAttribute('disabled')) return { disabled: true, text: btn.textContent || '' };
        el = el.parentElement;
      }
      return { disabled: false, text: btn.textContent || '' };
    })()`);
    if (info.disabled) throw new Error('code-editor execute: button disabled');
    if (!/运行|执行|Run/.test(info.text)) throw new Error(`code-editor execute: button text "${info.text}" lacks 运行/执行/Run`);
    await expectNoPageErrors(ft, 'code-editor:execute-visible');
  }

  // ── Case 14: SQL result panel shows loading and error states on execute ──
  {
    await openCodeEditor(ft);
    await expectFieldVisible(ft, ENHANCED_SQL_LABEL);
    await clickInField(ft, ENHANCED_SQL_LABEL, '[data-slot="code-editor-toolbar-execute"]');
    const state = await pollProbe<{ loading: boolean; error: boolean }>(
      ft,
      `(function () {
        var fields = Array.prototype.filter.call(document.querySelectorAll('.nop-field'), function (f) { var _lb = f.querySelector('[data-slot="field-label"]'); var _t = _lb ? (_lb.textContent || '') : (f.textContent || ''); return _t.indexOf(${JSON.stringify(ENHANCED_SQL_LABEL)}) >= 0; });
        var container = fields[0] && fields[0].querySelector('[data-slot="code-editor-result-container"]');
        var text = container ? (container.textContent || '') : '';
        return { loading: text.indexOf('执行中...') >= 0, error: text.indexOf('错误') >= 0 };
      })()`,
      (value) => value.loading || value.error,
      'code-editor result: loading(执行中...) or error(错误) state',
      15_000,
    );
    if (!state.loading && !state.error) throw new Error('code-editor result: neither loading nor error shown');
    await expectNoPageErrors(ft, 'code-editor:result-states');
  }

  // ── Case 15: SQL result panel shows close button and can be dismissed ──
  {
    await openCodeEditor(ft);
    await expectFieldVisible(ft, ENHANCED_SQL_LABEL);
    await clickInField(ft, ENHANCED_SQL_LABEL, '[data-slot="code-editor-toolbar-execute"]');
    await pollProbe<number>(
      ft,
      `(function () {
        var fields = Array.prototype.filter.call(document.querySelectorAll('.nop-field'), function (f) { var _lb = f.querySelector('[data-slot="field-label"]'); var _t = _lb ? (_lb.textContent || '') : (f.textContent || ''); return _t.indexOf(${JSON.stringify(ENHANCED_SQL_LABEL)}) >= 0; });
        var container = fields[0] && fields[0].querySelector('[data-slot="code-editor-result-container"]');
        var close = container && container.querySelector('[data-slot="code-editor-result-close"]');
        return close ? 1 : 0;
      })()`,
      (n) => n === 1,
      'code-editor result close: close button must appear',
      15_000,
    );
    await clickInField(ft, ENHANCED_SQL_LABEL, '[data-slot="code-editor-result-close"]');
    await pollProbe<number>(
      ft,
      `(function () {
        var fields = Array.prototype.filter.call(document.querySelectorAll('.nop-field'), function (f) { var _lb = f.querySelector('[data-slot="field-label"]'); var _t = _lb ? (_lb.textContent || '') : (f.textContent || ''); return _t.indexOf(${JSON.stringify(ENHANCED_SQL_LABEL)}) >= 0; });
        var container = fields[0] && fields[0].querySelector('[data-slot="code-editor-result-container"]');
        if (!container) return 1;
        var style = getComputedStyle(container);
        var rect = container.getBoundingClientRect();
        return style.display === 'none' || rect.width === 0 || rect.height === 0 ? 1 : 0;
      })()`,
      (n) => n === 1,
      'code-editor result close: container must be dismissed',
      10_000,
    );
    await expectNoPageErrors(ft, 'code-editor:result-close');
  }

  // ── Case 16: expression editor renders with completion config ──
  {
    await openCodeEditor(ft);
    const label = 'Expression Editor (with completion)';
    await expectFieldVisible(ft, label);
    const probe = await probeField(ft, label, '.cm-editor .cm-content');
    if (probe.innerCount < 1 || !probe.firstInnerVisible) throw new Error('code-editor expression: .cm-content not visible');
    await expectNoPageErrors(ft, 'code-editor:expression');
  }

  // ── Case 17: JSON editor renders with fullscreen button ──
  {
    await openCodeEditor(ft);
    const label = 'JSON Editor (Fullscreen)';
    await expectFieldVisible(ft, label);
    const editor = await probeField(ft, label, '.cm-editor');
    if (editor.innerCount < 1) throw new Error('code-editor JSON fullscreen: .cm-editor missing');
    const toolbar = await probeField(ft, label, '[data-slot="code-editor-toolbar"]');
    if (toolbar.innerCount < 1) throw new Error('code-editor JSON fullscreen: toolbar missing');
    const fullscreen = await probeField(ft, label, '[data-slot="code-editor-toolbar-fullscreen"]');
    if (fullscreen.innerCount < 1) throw new Error('code-editor JSON fullscreen: fullscreen button missing');
    await expectNoPageErrors(ft, 'code-editor:json-fullscreen');
  }

  // ── Case 18: read-only viewer renders with dark theme and no editing ──
  {
    await openCodeEditor(ft);
    const label = 'Read-Only Viewer';
    await expectFieldVisible(ft, label);
    const probe = await ft.evaluate<{ cmCount: number; contentVisible: boolean; theme: string | null; darkTitleFg: string; ariaReadonly: string | null }>(`(function () {
      var fields = Array.prototype.filter.call(document.querySelectorAll('.nop-field'), function (f) { var _lb = f.querySelector('[data-slot="field-label"]'); var _t = _lb ? (_lb.textContent || '') : (f.textContent || ''); return _t.indexOf(${JSON.stringify(label)}) >= 0; });
      var field = fields[0];
      if (!field) return { cmCount: -1, contentVisible: false, theme: null, darkTitleFg: '', ariaReadonly: null };
      var container = field.querySelector('.nop-code-editor');
      var content = field.querySelector('.cm-content');
      function visible(el) {
        if (!el) return false;
        var style = getComputedStyle(el);
        var rect = el.getBoundingClientRect();
        return style.display !== 'none' && rect.width > 0 && rect.height > 0;
      }
      return {
        cmCount: field.querySelectorAll('.cm-editor').length,
        contentVisible: visible(content),
        theme: container ? container.getAttribute('data-theme') : null,
        darkTitleFg: container ? getComputedStyle(container).getPropertyValue('--nop-code-editor-header-title-fg').trim() : '',
        ariaReadonly: content ? content.getAttribute('aria-readonly') : null,
      };
    })()`);
    if (probe.cmCount < 1) throw new Error('code-editor read-only: no .cm-editor');
    if (!probe.contentVisible) throw new Error('code-editor read-only: content not visible');
    if (probe.theme !== 'dark') throw new Error(`code-editor read-only: data-theme ${probe.theme}`);
    if (probe.darkTitleFg !== '#ccc') throw new Error(`code-editor read-only: dark title token ${probe.darkTitleFg}, expected #ccc`);
    if (probe.ariaReadonly !== 'true') throw new Error(`code-editor read-only: aria-readonly ${probe.ariaReadonly}`);
    await expectNoPageErrors(ft, 'code-editor:read-only');
  }

  // ── Case 19: dark editorTheme resolves dark chrome tokens, light stays host-driven ──
  {
    await openCodeEditor(ft);
    const tokenProbe = await ft.evaluate<{ darkToolbarBg: string; lightToolbarBg: string }>(`(function () {
      function containerFor(label) {
        var fields = Array.prototype.filter.call(document.querySelectorAll('.nop-field'), function (f) { var _lb = f.querySelector('[data-slot="field-label"]'); var _t = _lb ? (_lb.textContent || '') : (f.textContent || ''); return _t.indexOf(label) >= 0; });
        return fields[0] && fields[0].querySelector('.nop-code-editor');
      }
      var dark = containerFor('Read-Only Viewer');
      var light = containerFor('Plain Text');
      return {
        darkToolbarBg: dark ? getComputedStyle(dark).getPropertyValue('--nop-code-editor-toolbar-bg').trim() : '',
        lightToolbarBg: light ? getComputedStyle(light).getPropertyValue('--nop-code-editor-toolbar-bg').trim() : '',
      };
    })()`);
    if (tokenProbe.darkToolbarBg !== 'rgba(255, 255, 255, 0.04)') {
      throw new Error(`code-editor chrome: dark toolbar token ${tokenProbe.darkToolbarBg}`);
    }
    if (tokenProbe.lightToolbarBg === tokenProbe.darkToolbarBg) throw new Error('code-editor chrome: light toolbar equals dark toolbar token');
    if (!tokenProbe.lightToolbarBg.includes('color-mix')) throw new Error(`code-editor chrome: light toolbar ${tokenProbe.lightToolbarBg} lacks color-mix`);
    await expectNoPageErrors(ft, 'code-editor:chrome-tokens');
  }

  // ── Case 20: closeBrackets auto-pairs and active line highlight renders ──
  // TODO(migrate-debt): the real-input key bridge drops non-alphanumeric
  // printable keys (empty CDP `code`, e.g. '('), so '(' is inserted through
  // execCommand('insertText') — CM6 routes beforeinput insertText through its
  // typing input pipeline, so closeBrackets still applies.
  {
    await openCodeEditor(ft);
    await clickFieldContent(ft, 'Plain Text');
    await ft.evaluate(`document.execCommand('insertText', false, '(')`);
    await sleep(150);
    await ft.evaluate(`document.execCommand('insertText', false, 'a')`);
    const text = await pollProbe<string>(
      ft,
      `(function () {
        var fields = Array.prototype.filter.call(document.querySelectorAll('.nop-field'), function (f) { var _lb = f.querySelector('[data-slot="field-label"]'); var _t = _lb ? (_lb.textContent || '') : (f.textContent || ''); return _t.indexOf('Plain Text') >= 0; });
        var content = fields[0] && fields[0].querySelector('.cm-content');
        return content ? (content.textContent || '').replace(/\\u00a0/g, ' ') : '';
      })()`,
      (value) => value.includes('(a)'),
      'code-editor closeBrackets: content must contain (a',
    );
    if (!text.includes('(a)')) throw new Error(`code-editor closeBrackets: auto-pair missing, text "${text.slice(0, 60)}"`);
    const jsLabel = 'JavaScript Editor';
    const active = await ft.evaluate<{ activeVisible: boolean; activeBg: string; gutterCount: number }>(`(function () {
      var fields = Array.prototype.filter.call(document.querySelectorAll('.nop-field'), function (f) { var _lb = f.querySelector('[data-slot="field-label"]'); var _t = _lb ? (_lb.textContent || '') : (f.textContent || ''); return _t.indexOf(${JSON.stringify(jsLabel)}) >= 0; });
      var field = fields[0];
      if (!field) return { activeVisible: false, activeBg: '', gutterCount: 0 };
      var activeLine = field.querySelector('.cm-activeLine');
      var gutter = field.querySelector('.cm-activeLineGutter');
      return {
        activeVisible: Boolean(activeLine),
        activeBg: activeLine ? getComputedStyle(activeLine).backgroundColor : '',
        gutterCount: gutter ? 1 : 0,
      };
    })()`);
    if (!active.activeVisible) throw new Error('code-editor activeLine: .cm-activeLine missing');
    if (active.activeBg === '' || active.activeBg === 'rgba(0, 0, 0, 0)') throw new Error(`code-editor activeLine: background ${active.activeBg}`);
    if (active.gutterCount !== 1) throw new Error('code-editor activeLine: .cm-activeLineGutter missing');
    await expectNoPageErrors(ft, 'code-editor:closebrackets');
  }

  // ── Case 21: search panel opens via Mod-f, localizes, and closes on Escape ──
  {
    await openCodeEditor(ft);
    const label = 'Plain Text';
    await clickFieldContent(ft, label);
    await pollProbe<boolean>(
      ft,
      `(function () {
        var fields = Array.prototype.filter.call(document.querySelectorAll('.nop-field'), function (f) { var _lb = f.querySelector('[data-slot="field-label"]'); var _t = _lb ? (_lb.textContent || '') : (f.textContent || ''); return _t.indexOf(${JSON.stringify(label)}) >= 0; });
        var content = fields[0] && fields[0].querySelector('.cm-content');
        return document.activeElement === content;
      })()`,
      (v) => v,
      'code-editor search: .cm-content must be focused after click',
    );
    const useCtrl = await ft.evaluate<boolean>(`!/Mac|iP(hone|[oa]d)/.test(navigator.platform)`);
    let appeared = false;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await clickFieldContent(ft, label);
      await pollProbe<boolean>(
        ft,
        `(function () {
          var fields = Array.prototype.filter.call(document.querySelectorAll('.nop-field'), function (f) { var _lb = f.querySelector('[data-slot="field-label"]'); var _t = _lb ? (_lb.textContent || '') : (f.textContent || ''); return _t.indexOf(${JSON.stringify(label)}) >= 0; });
          var content = fields[0] && fields[0].querySelector('.cm-content');
          return document.activeElement === content;
        })()`,
        (v) => v,
        `code-editor search: focus attempt ${attempt + 1}`,
        5_000,
      );
      await ft.keyboard.press(useCtrl ? 'Control+f' : 'Meta+f');
      await sleep(400);
      appeared = await ft.evaluate<boolean>(`(function () {
        var fields = Array.prototype.filter.call(document.querySelectorAll('.nop-field'), function (f) { var _lb = f.querySelector('[data-slot="field-label"]'); var _t = _lb ? (_lb.textContent || '') : (f.textContent || ''); return _t.indexOf(${JSON.stringify(label)}) >= 0; });
        var panel = fields[0] && fields[0].querySelector('.cm-panel.cm-search');
        if (!panel) return false;
        var style = getComputedStyle(panel);
        var rect = panel.getBoundingClientRect();
        return style.display !== 'none' && rect.width > 0;
      })()`);
      if (appeared) break;
    }
    if (!appeared) throw new Error('code-editor search: .cm-panel.cm-search never appeared after Mod-f');
    const placeholder = await ft.evaluate<string>(`(function () {
      var fields = Array.prototype.filter.call(document.querySelectorAll('.nop-field'), function (f) { var _lb = f.querySelector('[data-slot="field-label"]'); var _t = _lb ? (_lb.textContent || '') : (f.textContent || ''); return _t.indexOf(${JSON.stringify(label)}) >= 0; });
      var panel = fields[0] && fields[0].querySelector('.cm-panel.cm-search');
      var input = panel && (panel.querySelector('input[main-field="true"]') || panel.querySelector('input[main-field]'));
      return input ? (input.getAttribute('placeholder') || '') : '';
    })()`);
    if (!/查找|Find/.test(placeholder)) throw new Error(`code-editor search: placeholder "${placeholder}" lacks 查找/Find`);
    await ft.keyboard.press('Escape');
    await pollProbe<number>(
      ft,
      `(function () {
        var fields = Array.prototype.filter.call(document.querySelectorAll('.nop-field'), function (f) { var _lb = f.querySelector('[data-slot="field-label"]'); var _t = _lb ? (_lb.textContent || '') : (f.textContent || ''); return _t.indexOf(${JSON.stringify(label)}) >= 0; });
        return fields[0] ? fields[0].querySelectorAll('.cm-panel.cm-search').length : -1;
      })()`,
      (n) => n === 0,
      'code-editor search: panel must close on Escape',
    );
    await expectNoPageErrors(ft, 'code-editor:search-panel');
  }

  await expectNoPageErrors(ft, 'code-editor');
  return { cases: 21 };
}
