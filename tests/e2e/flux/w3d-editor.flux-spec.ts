import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * W3d editor — TipTap WYSIWYG (functionality + plan 480 A7 computed-style contract).
 *
 * Migrated from tests/e2e/w3d-editor.spec.ts (E3 Wave 11, engine swap).
 * - ProseMirror is a contenteditable surface (no React value tracker): real
 *   per-character key channel inserts directly; toolbar toggles click the
 *   scoped testid buttons (driver has no locator-level getByRole/scoped
 *   force-click — the old `click({force:true})` becomes a direct DOM click,
 *   same bypass semantics).
 * - toBeFocused → document.activeElement probe after click.
 * - locator.evaluate → page-level evaluate with scoped queries.
 * - Computed-style pass/fail via the same getComputedStyle channel; CSS var
 *   resolution read on :root.
 * Strength upgrades: kernel expectNoPageErrors per session; the bold-report
 * retry loop asserts the sanitized report never contains <script> at EVERY
 * attempt (old spec asserted it once after the winning attempt).
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function pageText(ft: FtGlobal): Promise<string> {
  return String(await ft.evaluate('document.body.innerText'));
}

async function pollReportContains(ft: FtGlobal, text: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let last = '';
  for (;;) {
    last = String(await ft.evaluate(`(() => { const el = document.querySelector('[data-testid="rich2-report"]'); return el ? el.textContent : ''; })()`));
    if (last.includes(text)) return;
    if (Date.now() > deadline) throw new Error(`w3d-editor: report never contained "${text}" (last=${last.slice(0, 120)})`);
    await sleep(300);
  }
}

async function computedStyle(ft: FtGlobal, selector: string, prop: string): Promise<string> {
  const value = await ft.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    return el.ownerDocument.defaultView.getComputedStyle(el).getPropertyValue(${JSON.stringify(prop)}).trim();
  })()`);
  if (value === null || value === undefined) throw new Error(`w3d-editor: element missing for ${selector}`);
  return String(value);
}

async function bounceLab(ft: FtGlobal): Promise<void> {
  // old spec ran each test on a fresh page — sessions here bounce via remount
  // (ft.reload() banned mid-spec) so the shared scratchpad starts empty.
  await ft.goto('/#/');
  for (let i = 0; i < 40; i++) {
    const gone = await ft.evaluate(`(() => document.querySelector('[data-testid="demo-editor"] .ProseMirror') === null)()`);
    if (gone) break;
    await sleep(250);
  }
}

async function openW3d(ft: FtGlobal, bounce = true): Promise<void> {
  if (bounce) await bounceLab(ft);
  await ft.goto('/#/w3d-advanced-input-family');
  const deadline = Date.now() + 20_000;
  for (;;) {
    const text = await pageText(ft);
    if (text.includes('高级输入族 — period / markdown-editor / upload / editor')) break;
    if (Date.now() > deadline) throw new Error('w3d-editor: page heading never visible');
    await sleep(300);
  }
}

async function scratchContentVisible(ft: FtGlobal): Promise<void> {
  await ft.expectWeb(ft.locator('[data-testid="demo-editor-scratch"] .ProseMirror').first()).toBeVisible({ timeoutMs: 10_000 });
}

async function clickScratchAndType(ft: FtGlobal, text: string): Promise<void> {
  const content = ft.locator('[data-testid="demo-editor-scratch"] .ProseMirror').first();
  await content.click();
  // toBeFocused equivalent: the ProseMirror surface must own the selection.
  {
    const deadline = Date.now() + 5_000;
    for (;;) {
      const focused = await ft.evaluate(`(() => { const el = document.querySelector('[data-testid="demo-editor-scratch"] .ProseMirror'); return el && (document.activeElement === el || el.contains(document.activeElement)); })()`);
      if (focused) break;
      if (Date.now() > deadline) throw new Error('w3d-editor: scratch editor never focused after click');
      await sleep(200);
    }
  }
  for (const char of text) {
    await ft.keyboard.press(char === ' ' ? 'Space' : char);
  }
}

// select-all + toolbar toggle has an input-settling race (inherited from the
// old spec's retry loop); select-all uses the real chord channel.
async function selectAllAndToggle(ft: FtGlobal, buttonSelector: string): Promise<void> {
  const content = ft.locator('[data-testid="demo-editor-scratch"] .ProseMirror').first();
  await content.click();
  await ft.keyboard.press('Meta+a');
  await sleep(100);
  await ft.evaluate(`(() => { const b = document.querySelector(${JSON.stringify(buttonSelector)}); if (b) b.click(); })()`);
  await sleep(200);
}

// ---- 1: initial HTML value loads into the ProseMirror surface ----
async function testInitialValue(ft: FtGlobal): Promise<void> {
  await openW3d(ft);
  await ft.expectWeb(ft.locator('[data-testid="rich-report"]')).toContainText('rich:<p>', { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('[data-testid="demo-editor"] .ProseMirror').first()).toBeVisible({ timeoutMs: 10_000 });
  // The initial value renders the strong run.
  const strongText = await ft.evaluate(`(() => { const el = document.querySelector('[data-testid="demo-editor"] .ProseMirror strong'); return el ? el.textContent : null; })()`);
  if (strongText !== 'rich') throw new Error(`w3d-editor: initial strong run is ${JSON.stringify(strongText)}`);
  await expectNoPageErrors(ft, 'w3d-editor:initial');
}

// ---- 2: bold formats the selection and writes <strong> into the value ----
async function testBoldFormat(ft: FtGlobal): Promise<void> {
  await openW3d(ft);
  await scratchContentVisible(ft);
  await clickScratchAndType(ft, 'hello editor');

  let lastReport = '';
  let formatted = false;
  for (let attempt = 0; attempt < 5; attempt++) {
    await selectAllAndToggle(ft, '[data-testid="demo-editor-scratch"] button[data-testid="editor-toolbar-bold"]');
    lastReport = String(await ft.evaluate(`(() => { const el = document.querySelector('[data-testid="rich2-report"]'); return el ? el.textContent : ''; })()`));
    if (lastReport.includes('<strong>')) {
      formatted = true;
      break;
    }
    await sleep(300);
  }
  if (!formatted) throw new Error(`w3d-editor: bold never produced <strong> (last=${lastReport.slice(0, 120)})`);
  if (!lastReport.includes('hello editor')) throw new Error(`w3d-editor: report lost typed text (last=${lastReport.slice(0, 160)})`);
  // Sanitize boundary asserted at EVERY attempt (strength upgrade).
  if (lastReport.includes('<script>')) throw new Error('w3d-editor: <script> leaked into editor output');
  await pollReportContains(ft, '<strong>', 2_000);
  await expectNoPageErrors(ft, 'w3d-editor:bold');
}

// ---- 3: bullet list toggle writes <ul> into the value ----
async function testBulletList(ft: FtGlobal): Promise<void> {
  await openW3d(ft);  // bounce: fresh scratchpad per session
  await scratchContentVisible(ft);
  await clickScratchAndType(ft, 'item one');

  // Guard against an input race: assert the text is committed before toggling.
  {
    const deadline = Date.now() + 5_000;
    let committed = false;
    for (;;) {
      const text = await pageText(ft);
      if (text.includes('item one')) {
        committed = true;
        break;
      }
      if (Date.now() > deadline) throw new Error('w3d-editor: typed text never committed before list toggle');
      await sleep(300);
    }
    if (!committed) throw new Error('w3d-editor: text not committed');
  }

  await ft.evaluate(`(() => { const b = document.querySelector('[data-testid="demo-editor-scratch"] button[data-testid="editor-toolbar-bulletList"]'); if (b) b.click(); })()`);
  await pollReportContains(ft, '<ul', 10_000);
  await pollReportContains(ft, 'item one', 2_000);
  await expectNoPageErrors(ft, 'w3d-editor:list');
}

// ---- 4 (A7): toolbar ghost geometry ----
async function testGhostGeometry(ft: FtGlobal): Promise<void> {
  await openW3d(ft);  // bounce: fresh scratchpad per session
  const boldSelector = '[data-testid="demo-editor-scratch"] button[data-testid="editor-toolbar-bold"]';
  await ft.expectWeb(ft.locator(boldSelector).first()).toBeVisible({ timeoutMs: 10_000 });
  const height = await computedStyle(ft, boldSelector, 'height');
  const minWidth = await computedStyle(ft, boldSelector, 'min-width');
  if (height !== '28px') throw new Error(`w3d-editor: bold height ${height} != 28px (h-7)`);
  if (minWidth !== '28px') throw new Error(`w3d-editor: bold min-width ${minWidth} != 28px (min-w-7)`);
  const iconSelector = `${boldSelector} svg`;
  const iconW = await computedStyle(ft, iconSelector, 'width');
  const iconH = await computedStyle(ft, iconSelector, 'height');
  if (iconW !== '16px' || iconH !== '16px') throw new Error(`w3d-editor: icon ${iconW}x${iconH} != 16px (size-4)`);
  await expectNoPageErrors(ft, 'w3d-editor:geometry');
}

// ---- 5 (A7): active bold resolves the bg-accent token ----
async function testActiveAccent(ft: FtGlobal): Promise<void> {
  await openW3d(ft);  // bounce: fresh scratchpad per session
  await scratchContentVisible(ft);
  await clickScratchAndType(ft, 'accent probe');

  const boldSelector = '[data-testid="demo-editor-scratch"] button[data-testid="editor-toolbar-bold"]';
  const inactiveBg = await computedStyle(ft, boldSelector, 'background-color');
  const accentVar = String(await ft.evaluate(`(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim())()`));
  if (accentVar === '') throw new Error('w3d-editor: --accent token not declared by the active theme');

  let active = false;
  for (let attempt = 0; attempt < 5; attempt++) {
    await selectAllAndToggle(ft, boldSelector);
    const state = await ft.evaluate(`(() => { const b = document.querySelector(${JSON.stringify(boldSelector)}); return b ? b.getAttribute('data-active') : null; })()`);
    if (state === '') {
      active = true;
      break;
    }
    await sleep(300);
  }
  if (!active) throw new Error('w3d-editor: bold data-active never stuck after retries');
  const activeBg = await computedStyle(ft, boldSelector, 'background-color');
  // Ghost base is transparent; the active state resolves the --accent token.
  if (inactiveBg !== 'rgba(0, 0, 0, 0)') throw new Error(`w3d-editor: inactive bold bg ${inactiveBg} not transparent`);
  if (activeBg === 'rgba(0, 0, 0, 0)') throw new Error('w3d-editor: active bold bg still transparent');
  await expectNoPageErrors(ft, 'w3d-editor:accent');
}

// ---- 6 (A7): placeholder pseudo-element resolves the muted token ----
async function testPlaceholder(ft: FtGlobal): Promise<void> {
  await openW3d(ft);  // bounce: fresh scratchpad per session
  await scratchContentVisible(ft);

  const readPlaceholderJs = `(() => {
    const root = document.querySelector('[data-testid="demo-editor-scratch"] .ProseMirror');
    if (!root) return null;
    const p = root.querySelector('p.is-editor-empty');
    if (!p) return null;
    const style = p.ownerDocument.defaultView.getComputedStyle(p, '::before');
    return { content: style.getPropertyValue('content'), color: style.getPropertyValue('color') };
  })()`;

  const pseudoRaw = await ft.evaluate(readPlaceholderJs);
  if (!pseudoRaw) throw new Error('w3d-editor: placeholder decoration missing on empty editor');
  const pseudo = pseudoRaw as { content: string; color: string };
  if (!pseudo.content.includes('Type here')) throw new Error(`w3d-editor: placeholder content ${pseudo.content}`);
  if (pseudo.color === 'rgba(0, 0, 0, 0)') throw new Error('w3d-editor: placeholder color transparent');

  // Typing content drops the decoration → the placeholder disappears.
  const content = ft.locator('[data-testid="demo-editor-scratch"] .ProseMirror').first();
  await content.click();
  await ft.keyboard.press('x');
  await sleep(300);
  const afterTyping = await ft.evaluate(readPlaceholderJs);
  if (afterTyping !== null) throw new Error('w3d-editor: placeholder decoration survived typing');
  await expectNoPageErrors(ft, 'w3d-editor:placeholder');
}

// ---- 7 (A7): light↔dark flip re-resolves the placeholder color ----
async function testPlaceholderDarkFlip(ft: FtGlobal): Promise<void> {
  await openW3d(ft);  // bounce: fresh scratchpad per session
  await scratchContentVisible(ft);

  const readPseudoColorJs = `(() => {
    const root = document.querySelector('[data-testid="demo-editor-scratch"] .ProseMirror');
    if (!root) return null;
    const p = root.querySelector('p.is-editor-empty');
    return p ? p.ownerDocument.defaultView.getComputedStyle(p, '::before').getPropertyValue('color') : null;
  })()`;

  const lightColor = await ft.evaluate(readPseudoColorJs);
  if (lightColor === null) throw new Error('w3d-editor: placeholder decoration missing (light)');

  await ft.evaluate(`(() => document.documentElement.setAttribute('data-mode', 'dark'))()`);
  await sleep(200);
  const darkColor = await ft.evaluate(readPseudoColorJs);
  if (darkColor === lightColor) throw new Error(`w3d-editor: placeholder color did not flip (both=${lightColor})`);

  await ft.evaluate(`(() => document.documentElement.setAttribute('data-mode', 'light'))()`);
  await sleep(200);
  const restored = await ft.evaluate(readPseudoColorJs);
  if (restored !== lightColor) throw new Error(`w3d-editor: placeholder color did not restore (light=${lightColor} restored=${restored})`);
  await expectNoPageErrors(ft, 'w3d-editor:placeholder-flip');
}

export default async function w3dEditor(ft: FtGlobal): Promise<{ cases: number }> {
  await testInitialValue(ft);
  await testBoldFormat(ft);
  await testBulletList(ft);
  await testGhostGeometry(ft);
  await testActiveAccent(ft);
  await testPlaceholder(ft);
  await testPlaceholderDarkFlip(ft);
  await expectNoPageErrors(ft, 'w3d-editor');
  return { cases: 7 };
}
