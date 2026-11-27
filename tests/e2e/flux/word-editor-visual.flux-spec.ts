import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * Plan 478 (visual-quality V8b) word editor visual assertions.
 *
 * Migrated from tests/e2e/word-editor-visual.spec.ts (E3 Wave 11, engine swap).
 * - Pass/fail is fully programmatic (input values, aria state, computed
 *   styles); no screenshots anywhere (AGENTS.md 2026-08-28 policy).
 * - Canvas typing goes through the real per-character key channel (value
 *   tracker swallows synthetic type); caret placement uses the probe-character
 *   round-trip from the word-editor migration (center click can land off a
 *   text line and input is silently ignored).
 * - Computed styles are read via page-level evaluate with a scoped query
 *   (driver has no locator.evaluate); the canonicalization probe of the old
 *   expectComputedStyle channel is kept for the transparent-background ban.
 * - RELOAD SUBSTITUTION: each test session starts from a remount bounce
 *   (ft.reload() banned mid-spec; unmount poll before re-goto).
 *
 * Strength upgrades vs the Playwright spec: kernel expectNoPageErrors per
 * session; the dark/light toolbar flip is additionally asserted to restore
 * the original light value (round-trip proof, was toHaveCSS one-way).
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function computedStyleJs(selector: string, prop: string): string {
  return `(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    return el.ownerDocument.defaultView.getComputedStyle(el).getPropertyValue(${JSON.stringify(prop)}).trim();
  })()`;
}

async function computedStyle(ft: FtGlobal, selector: string, prop: string): Promise<string> {
  const value = await ft.evaluate(computedStyleJs(selector, prop));
  if (value === null || value === undefined) throw new Error(`word-editor-visual: element missing for ${selector}`);
  return String(value);
}

async function clearEditorStorage(ft: FtGlobal): Promise<void> {
  await ft.evaluate(
    `(() => { localStorage.removeItem('nop-word-editor-document'); localStorage.removeItem('nop-word-editor-datasets'); })()`,
  );
}

async function openEditor(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  for (let i = 0; i < 40; i++) {
    const gone = await ft.evaluate(`(() => document.querySelector('.nop-word-editor-page') === null)()`);
    if (gone) break;
    await sleep(250);
  }
  await ft.goto('/#/word-editor');
  await ft.expectWeb(ft.locator('.nop-word-editor-page')).toBeVisible({ timeoutMs: 90_000 });
  await ft.expectWeb(ft.getByRole('button', { name: '保存' })).toBeVisible({ timeoutMs: 90_000 });
  await ft.expectWeb(ft.getByTestId('word-ribbon-toolbar')).toBeVisible({ timeoutMs: 30_000 });
}

async function typeReal(ft: FtGlobal, text: string): Promise<void> {
  for (const char of text) {
    await ft.keyboard.press(char === ' ' ? 'Space' : char);
  }
}

// ---- Test 1: font/size combobox echoes out-of-preset values ----
async function testOutOfPresetEcho(ft: FtGlobal): Promise<void> {
  await clearEditorStorage(ft);
  await openEditor(ft);
  await ft.setViewportSize(1440, 900);

  const canvasElement = ft.locator('canvas').first();
  await ft.expectWeb(canvasElement).toBeVisible({ timeoutMs: 20_000 });
  {
    const canvasBox = await canvasElement.boundingBox();
    if (!canvasBox) throw new Error('word-editor-visual: editor canvas bounding box missing');
    // Caret probe (see header note): click offsets until a probe char inserts.
    let caretPlaced = false;
    for (const offsetY of [90, 120, 150, 180, 210]) {
      await ft.mouse.click(canvasBox.x + 150, canvasBox.y + offsetY);
      await sleep(300);
      await ft.keyboard.press('X');
      await sleep(500);
      const count = String(await ft.evaluate(`(() => { const el = document.querySelector('[class*="tabular-nums"]'); const m = ((el && el.textContent) || '').match(/(\\d+)/); return m ? m[1] : '0'; })()`));
      if (Number.parseInt(count, 10) > 0) {
        caretPlaced = true;
        await ft.keyboard.press('Backspace');
        break;
      }
    }
    if (!caretPlaced) throw new Error('word-editor-visual: canvas caret placement failed');
  }
  await typeReal(ft, 'visual echo probe');
  await ft.keyboard.down('Control');
  await ft.keyboard.press('a');
  await ft.keyboard.up('Control');
  await sleep(300);

  // Free-typed size outside the 16 preset tiers; the clamped value must come
  // back through the rangeStyleChange echo channel.
  const sizeInput = ft.getByTestId('toolbar-size-input');
  await sizeInput.click();
  await sizeInput.fill('15');
  await sizeInput.press('Enter');
  {
    const deadline = Date.now() + 15_000;
    let value = '';
    for (;;) {
      value = await sizeInput.inputValue();
      if (value === '15') break;
      if (Date.now() > deadline) throw new Error(`word-editor-visual: size echo never reached '15' (last=${value})`);
      await sleep(300);
    }
  }

  // Free-typed font family outside the 6 presets must echo back as-is.
  const fontInput = ft.getByTestId('toolbar-font-input');
  await fontInput.click();
  await fontInput.fill('楷体');
  await fontInput.press('Enter');
  {
    const deadline = Date.now() + 15_000;
    let value = '';
    for (;;) {
      value = await fontInput.inputValue();
      if (value === '楷体') break;
      if (Date.now() > deadline) throw new Error(`word-editor-visual: font echo never reached '楷体' (last=${value})`);
      await sleep(300);
    }
  }
  await expectNoPageErrors(ft, 'word-editor-visual:echo');
}

// ---- Test 2: zone switcher flips activation and keeps the editor alive ----
async function testZoneSwitcher(ft: FtGlobal): Promise<void> {
  await openEditor(ft);

  const headerToggle = ft.getByTestId('zone-toggle-header');
  const mainToggle = ft.getByTestId('zone-toggle-main');
  const footerToggle = ft.getByTestId('zone-toggle-footer');

  await ft.expectWeb(headerToggle).toBeVisible({ timeoutMs: 15_000 });
  await ft.expectWeb(mainToggle).toBeVisible({ timeoutMs: 15_000 });
  await ft.expectWeb(footerToggle).toBeVisible({ timeoutMs: 15_000 });

  // The switcher stays disabled until the canvas bridge reports ready.
  await ft.expectWeb(headerToggle).toBeEnabled({ timeoutMs: 30_000 });
  await ft.expectWeb(footerToggle).toBeEnabled({ timeoutMs: 15_000 });
  if ((await mainToggle.attr('aria-pressed')) !== 'true') throw new Error('word-editor-visual: main zone not pressed initially');
  if ((await headerToggle.attr('aria-pressed')) !== 'false') throw new Error('word-editor-visual: header zone pressed initially');
  if ((await footerToggle.attr('aria-pressed')) !== 'false') throw new Error('word-editor-visual: footer zone pressed initially');

  await footerToggle.click();
  {
    const deadline = Date.now() + 15_000;
    let pressed = '';
    for (;;) {
      pressed = (await footerToggle.attr('aria-pressed')) ?? '';
      if (pressed === 'true') break;
      if (Date.now() > deadline) throw new Error(`word-editor-visual: footer toggle never activated (last=${pressed})`);
      await sleep(300);
    }
  }
  if ((await mainToggle.attr('aria-pressed')) !== 'false') throw new Error('word-editor-visual: main zone stayed pressed after footer click');

  await headerToggle.click();
  {
    const deadline = Date.now() + 15_000;
    let pressed = '';
    for (;;) {
      pressed = (await headerToggle.attr('aria-pressed')) ?? '';
      if (pressed === 'true') break;
      if (Date.now() > deadline) throw new Error(`word-editor-visual: header toggle never activated (last=${pressed})`);
      await sleep(300);
    }
  }
  if ((await footerToggle.attr('aria-pressed')) !== 'false') throw new Error('word-editor-visual: footer zone stayed pressed after header click');

  // The canvas surface must survive zone switches without page errors.
  await ft.expectWeb(ft.locator('canvas').first()).toBeVisible({ timeoutMs: 15_000 });
  await expectNoPageErrors(ft, 'word-editor-visual:zones');
}

// ---- Test 3: toolbar surface flips computed styles across light/dark ----
async function testToolbarDarkFlip(ft: FtGlobal): Promise<void> {
  await openEditor(ft);

  const toolbarBgLight = await computedStyle(ft, '[data-testid="word-ribbon-toolbar"]', 'background-color');
  const zoneColorLight = await computedStyle(ft, '[data-slot="word-editor-zone-switcher"]', 'color');
  if (toolbarBgLight === 'rgba(0, 0, 0, 0)') throw new Error('word-editor-visual: toolbar background transparent in light mode');

  await ft.evaluate(`(() => document.documentElement.setAttribute('data-mode', 'dark'))()`);
  await sleep(200);

  const toolbarBgDark = await computedStyle(ft, '[data-testid="word-ribbon-toolbar"]', 'background-color');
  const zoneColorDark = await computedStyle(ft, '[data-slot="word-editor-zone-switcher"]', 'color');
  if (toolbarBgDark === toolbarBgLight) throw new Error('word-editor-visual: toolbar background did not flip to dark');
  if (toolbarBgDark === 'rgba(0, 0, 0, 0)') throw new Error('word-editor-visual: toolbar background transparent in dark mode');
  if (zoneColorDark === zoneColorLight) throw new Error('word-editor-visual: zone switcher color did not flip');

  await ft.evaluate(`(() => document.documentElement.setAttribute('data-mode', 'light'))()`);
  {
    const deadline = Date.now() + 15_000;
    let restored = '';
    for (;;) {
      restored = await computedStyle(ft, '[data-testid="word-ribbon-toolbar"]', 'background-color');
      if (restored === toolbarBgLight) break;
      if (Date.now() > deadline) throw new Error(`word-editor-visual: toolbar background did not restore light value (last=${restored})`);
      await sleep(300);
    }
  }
  await expectNoPageErrors(ft, 'word-editor-visual:dark-flip');
}


/**
 * E5 T4 Wave 7 semantic rewrite adjudication: zero converted sites in this
 * spec. arrival gates are `.nop-word-editor-page` app-chrome + role button + the `word-ribbon-toolbar` root consumed by visual screenshot channel (whitelist class).
 */
export default async function wordEditorVisual(ft: FtGlobal): Promise<{ cases: number }> {
  await testOutOfPresetEcho(ft);
  await testZoneSwitcher(ft);
  await testToolbarDarkFlip(ft);
  await expectNoPageErrors(ft, 'word-editor-visual');
  return { cases: 3 };
}
