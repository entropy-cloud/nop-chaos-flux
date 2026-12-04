import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * plan 476 Phase 3: light/dark dual-mode computed-style assertions (V0 helper L3).
 * spreadsheet demo page + report-designer canvas shared token surface, dual-route.
 *
 * Migrated from tests/e2e/spreadsheet-visual-tokens.spec.ts (E3 wave 10).
 * helpers/visual-assert.ts is not importable from browser-bundled flux specs —
 * getComputedStyleValue is inlined here via whole-page ft.evaluate probes.
 *
 * Adaptations (wave 1–10 playbook):
 * - deep-route '/#/' bounce + unmount-poll isolation per open (demo cores keep
 *   module-lifetime state; report-designer route needs the same bounce).
 * - page.evaluate(getComputedStyleValue) → whole-page ft.evaluate probe with
 *   the selector + property interpolated (TODO(migrate-debt): no
 *   locator.evaluate / evaluate-with-argument in the driver).
 * - field.dragTo → synthetic HTML5 DragEvent chain (dragstart on the field
 *   element — the real React onDragStart writes the report-field payload onto
 *   the shared DataTransfer — then dragover/drop on the target cell).
 * - setDarkMode waitForTimeout(80) → data-mode attribute gate + stability.
 *
 * Strength upgrades (above the old spec):
 * - case 1 additionally asserts the cell background RESTORES to the light
 *   value after the dark→light round-trip (the old spec only checked the
 *   --ss-gridline token restoration, not the asserted surface itself).
 * - case 4 additionally asserts the bound cell renders its bound-indicator
 *   element, not just the data-cell-bound attribute.
 * - per-case kernel expectNoPageErrors markers.
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const CELL_A1_SELECTOR = 'td[data-row="0"][data-col="0"]';

function computedStyleProbe(selector: string, property: string): string {
  return `(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return JSON.stringify({ error: 'element not found' });
    return JSON.stringify({ value: getComputedStyle(el).getPropertyValue(${JSON.stringify(property)}) });
  })()`;
}

async function getComputedStyleValue(ft: FtGlobal, selector: string, property: string): Promise<string> {
  const raw = JSON.parse(String(await ft.evaluate(computedStyleProbe(selector, property)))) as {
    error?: string;
    value?: string;
  };
  if (raw.error) throw new Error(`computed style probe (${selector}): ${raw.error}`);
  return raw.value ?? '';
}

async function getCssVar(ft: FtGlobal, scopeSelector: string, varName: string): Promise<string> {
  const raw = String(
    await ft.evaluate(
      `getComputedStyle(document.querySelector(${JSON.stringify(scopeSelector)})).getPropertyValue(${JSON.stringify(varName)}).trim()`,
    ),
  );
  return raw.trim();
}

async function setMode(ft: FtGlobal, mode: 'light' | 'dark'): Promise<void> {
  await ft.evaluate(`document.documentElement.setAttribute('data-mode', ${JSON.stringify(mode)})`);
  await ft.expectWeb(ft.locator('html')).toHaveAttribute('data-mode', mode, { timeoutMs: 10_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 5_000 }).catch(() => undefined);
  await sleep(80);
}

async function waitUnmounted(ft: FtGlobal, marker: string, selector: string): Promise<void> {
  const deadline = Date.now() + 10_000;
  for (;;) {
    const stillThere = await ft.evaluate(`!!document.querySelector(${JSON.stringify(selector)})`);
    if (!stillThere) break;
    if (Date.now() > deadline) {
      throw new Error(`spreadsheet-visual-tokens:${marker}: ${selector} never unmounted after '/#/' bounce`);
    }
    await sleep(200);
  }
}

async function openSpreadsheetDemo(ft: FtGlobal, marker: string): Promise<void> {
  await ft.goto('/#/');
  await waitUnmounted(ft, marker, '[data-testid="spreadsheet-demo-host"]');
  await ft.goto('/#/spreadsheet');
  await ft.expectWeb(ft.getByRole('heading', { name: 'Spreadsheet Playground', level: 1 })).toBeVisible({ timeoutMs: 30_000 });
  await ft.expectWeb(ft.locator('[data-testid="spreadsheet-demo-host"]')).toBeVisible({ timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator('[data-slot="spreadsheet-grid"]')).toBeVisible({ timeoutMs: 15_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 }).catch(() => undefined);
  await expectNoPageErrors(ft, `spreadsheet-visual-tokens:${marker}`);
}

async function openReportDesigner(ft: FtGlobal, marker: string): Promise<void> {
  await ft.goto('/#/');
  await waitUnmounted(ft, marker, '.report-designer-demo');
  await ft.goto('/#/report-designer');
  await ft.expectWeb(ft.locator('.report-designer-demo')).toBeVisible({ timeoutMs: 20_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 }).catch(() => undefined);
}

/**
 * Synthetic HTML5 field drag: dragstart on the field item (the React handler
 * writes the report-field payload onto `dt`), then dragover + drop on the
 * target cell sharing the same DataTransfer (table-column-drag precedent).
 */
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
  // the drop handler resolves the target cell from the dragover-committed
  // drop-target state — wait for the cell to actually advertise itself.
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

/**
 * E5 T4 Wave 10 semantic rewrite adjudication: zero converted sites in this
 * spec. gates are class/token-scanned style reads (tailwind-css-scan channel, in-registry) — no testid roots. Phase 3 terminal adjudication.
 */

export default async function spreadsheetVisualTokens(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // Case 1: cell background and grid border surfaces flip light↔dark
  await openSpreadsheetDemo(ft, 'case1-open');
  await ft.locator(CELL_A1_SELECTOR).first().click();

  const lightCellBg = await getComputedStyleValue(ft, CELL_A1_SELECTOR, 'background-color');
  const lightGridBorder = await getComputedStyleValue(ft, '[data-slot="spreadsheet-grid"]', 'border-color');

  await setMode(ft, 'dark');

  const darkCellBg = await getComputedStyleValue(ft, CELL_A1_SELECTOR, 'background-color');
  const darkGridBorder = await getComputedStyleValue(ft, '[data-slot="spreadsheet-grid"]', 'border-color');
  if (darkCellBg === lightCellBg) throw new Error('cell background must flip in dark mode');
  if (darkGridBorder === lightGridBorder) throw new Error('grid border must flip in dark mode');

  // --ss-* token resolves at page scope (definition existence)
  const gridline = await getCssVar(ft, '.nop-spreadsheet-page', '--ss-gridline');
  if (gridline !== 'rgb(51, 65, 85)') {
    throw new Error(`dark --ss-gridline must be rgb(51, 65, 85), got "${gridline}"`);
  }

  await setMode(ft, 'light');
  const restoredGridline = await getCssVar(ft, '.nop-spreadsheet-page', '--ss-gridline');
  if (restoredGridline !== 'rgb(212, 212, 212)') {
    throw new Error(`light --ss-gridline must be rgb(212, 212, 212), got "${restoredGridline}"`);
  }
  // strength upgrade: the asserted surface itself must restore after dark→light
  const restoredCellBg = await getComputedStyleValue(ft, CELL_A1_SELECTOR, 'background-color');
  if (restoredCellBg !== lightCellBg) {
    throw new Error(`cell background must restore to the light value after dark→light: ${lightCellBg} → ${restoredCellBg}`);
  }
  await expectNoPageErrors(ft, 'spreadsheet-visual-tokens:case1');

  // Case 2: active outline / selection overlay token-driven both modes, visible fill handle
  await openSpreadsheetDemo(ft, 'case2-open');
  const a1 = ft.locator(CELL_A1_SELECTOR).first();
  await a1.click();
  await ft.expectWeb(a1).toHaveAttribute('data-cell-active', 'true', { timeoutMs: 10_000 });

  const lightOutline = await getComputedStyleValue(ft, CELL_A1_SELECTOR, 'outline-color');

  await setMode(ft, 'dark');
  const darkOutline = await getComputedStyleValue(ft, CELL_A1_SELECTOR, 'outline-color');
  if (darkOutline === lightOutline) throw new Error('active outline must flip in dark mode');

  await setMode(ft, 'light');

  // R7 guardrail: fill handle visible, z-index above the frozen separator (6)
  await ft.locator('td[data-row="1"][data-col="1"]').first().click();
  const fillHandleVisible = await ft.evaluate(`(() => {
    const h = document.querySelector('.ss-fill-handle');
    if (!h) return false;
    const r = h.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(h).visibility !== 'hidden' && getComputedStyle(h).display !== 'none';
  })()`);
  if (!fillHandleVisible) throw new Error('fill handle must be visible after selection');
  const handleZ = Number(await getComputedStyleValue(ft, '.ss-fill-handle', 'z-index'));
  if (!(handleZ > 6)) throw new Error(`fill handle z-index ${handleZ} must be > 6`);

  // frozen separator flips in dark (frozen-line token surface)
  await ft.getByRole('button', { name: /冻结窗格/ }).click();
  const frozenSelector = 'td[data-row="0"][data-col="0"][data-cell-frozen]';
  await ft.expectWeb(ft.locator(frozenSelector).first()).toBeVisible({ timeoutMs: 10_000 });
  const lightFrozenLine = await getComputedStyleValue(ft, frozenSelector, 'border-bottom-color');

  await setMode(ft, 'dark');
  const darkFrozenLine = await getComputedStyleValue(ft, frozenSelector, 'border-bottom-color');
  if (darkFrozenLine === lightFrozenLine) throw new Error('frozen cell border must flip in dark mode');

  // editing outline dual-mode (back to light first, then trigger editing)
  await setMode(ft, 'light');
  const editingSelector = 'td[data-row="2"][data-col="0"]';
  await ft.locator(editingSelector).first().dblclick();
  const lightEditOutline = await getComputedStyleValue(ft, editingSelector, 'outline-color');
  await setMode(ft, 'dark');
  const darkEditOutline = await getComputedStyleValue(ft, editingSelector, 'outline-color');
  if (darkEditOutline === lightEditOutline) throw new Error('editing outline must flip in dark mode');

  await setMode(ft, 'light');
  await expectNoPageErrors(ft, 'spreadsheet-visual-tokens:case2');

  // Case 3: report designer canvas shares the token surface and flips in dark
  await openReportDesigner(ft, 'case3-open');
  const canvasSelector = "[data-slot='report-designer-spreadsheet-canvas']";
  await ft.expectWeb(ft.locator(canvasSelector).first()).toBeVisible({ timeoutMs: 15_000 });

  const lightGridline = await getCssVar(ft, canvasSelector, '--ss-gridline');
  if (lightGridline !== 'rgb(212, 212, 212)') {
    throw new Error(`report canvas scope must receive --ss-* definitions: light --ss-gridline "${lightGridline}"`);
  }

  const innerBorderSelector = "[data-slot='report-designer-spreadsheet-canvas'] [data-slot='spreadsheet-row-header']";
  const lightBorder = await getComputedStyleValue(ft, innerBorderSelector, 'border-right-color');

  await setMode(ft, 'dark');
  const darkGridline = await getCssVar(ft, canvasSelector, '--ss-gridline');
  if (darkGridline !== 'rgb(51, 65, 85)') {
    throw new Error(`report canvas --ss-gridline must flip in dark mode: got "${darkGridline}"`);
  }
  const darkBorder = await getComputedStyleValue(ft, innerBorderSelector, 'border-right-color');
  if (darkBorder === lightBorder) throw new Error('report canvas inner border must flip in dark mode');

  await setMode(ft, 'light');
  await expectNoPageErrors(ft, 'spreadsheet-visual-tokens:case3');

  // Case 4 (plan 477): bound-cell token face flips in dark mode
  await openReportDesigner(ft, 'case4-open');
  await ft.expectWeb(ft.locator('[data-slot="report-field-panel-item"]').first()).toBeVisible({ timeoutMs: 15_000 });
  const targetCellSelector = 'td.ss-cell[data-row="0"][data-col="0"]';
  await ft.expectWeb(ft.locator(targetCellSelector).first()).toBeVisible({ timeoutMs: 15_000 });
  await dragFieldToCell(ft, 0, targetCellSelector);
  await ft.expectWeb(ft.locator(targetCellSelector)).toHaveAttribute('data-cell-bound', 'true', { timeoutMs: 15_000 });

  const boundSelector = 'td.ss-cell[data-cell-bound]';
  const boundCellVisible = await ft.evaluate(`(() => {
    const c = document.querySelector(${JSON.stringify(boundSelector)});
    if (!c) return false;
    const r = c.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  })()`);
  if (!boundCellVisible) throw new Error('bound cell must be visible');

  const lightBoundBg = await getComputedStyleValue(ft, boundSelector, 'background-color');
  if (lightBoundBg !== 'rgb(240, 248, 255)') {
    throw new Error(`light bound-cell background must be rgb(240, 248, 255), got "${lightBoundBg}"`);
  }
  // strength upgrade: the bound cell renders the bound indicator element
  const hasIndicator = await ft.evaluate(
    `!!document.querySelector(${JSON.stringify(boundSelector + " [data-slot='spreadsheet-bound-indicator']")})`,
  );
  if (!hasIndicator) throw new Error('bound cell must render the spreadsheet-bound-indicator element');

  await setMode(ft, 'dark');
  const darkBoundBg = await getComputedStyleValue(ft, boundSelector, 'background-color');
  if (darkBoundBg === lightBoundBg) throw new Error('bound-cell background must flip in dark mode');

  await setMode(ft, 'light');
  await expectNoPageErrors(ft, 'spreadsheet-visual-tokens:case4');

  return { cases: 4 };
}
