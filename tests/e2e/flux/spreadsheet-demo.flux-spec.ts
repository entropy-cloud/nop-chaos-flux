import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E5 T4 Wave 12 adjudication: zero converted sites. Live probe 2026-11-28:
 * the spreadsheet page has zero data-cid coverage (anyDataCid=0) and the
 * spreadsheet-context-delete-row menu is a conditional-mount surface — kernel
 * cid not parseable on this page. The ss-* cell/sheet internals have no cid
 * anchors; the evaluate sites are layout probe faces. Phase 3 terminal
 * adjudication.
 */

/**
 * Standalone spreadsheet host spec (D3.2). Route-backed shared host, serial.
 *
 * Migrated from tests/e2e/spreadsheet-demo.spec.ts (E3 wave 10, engine swap).
 *
 * Adaptations (wave 1–10 playbook):
 * - deep-route '/#/' bounce: every openSpreadsheetDemo goes '/#/' first then
 *   the deep route (direct route→route hashchange renders the index fallback).
 * - selectCell signature drops the Page param (ft-only).
 * - page.getByRole regex-name buttons kept (driver getByRole accepts RegExp).
 * - locator.focus (grid/find input) → in-page `.focus()` ft.evaluate.
 * - locator.evaluate → whole-page ft.evaluate probes (TODO(migrate-debt)).
 * - page.keyboard.press chords kept (driver keyboard.press chord form).
 * - raw expect() → if/throw guards with the same thresholds.
 * - page.waitForTimeout(300) settle → fixed sleep inside the case (geometry
 *   assertions are guarded by explicit sticky-delta re-checks below).
 *
 * Strength upgrades (above the old spec):
 * - ss-3 additionally asserts the bolded cell's computed font-weight flips to
 *   700 (the old spec only checked the ss-bold class attribute).
 * - ss-7 asserts the post-delete grid content strictly: zero 'North' cells,
 *   zero 'South' cells, exactly one 'Region' header cell (old spec only
 *   checked getByText counts page-wide).
 * - per-case kernel expectNoPageErrors markers.
 *
 * TODO(migrate-debt): evaluate fallback — document-export probes
 * (__SPREADSHEET_DEMO__), sticky-geometry rects, grid focus and content
 * counts all go through whole-page ft.evaluate string probes (driver has no
 * locator.evaluate / evaluate-with-argument).
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openSpreadsheetDemo(ft: FtGlobal, marker: string): Promise<void> {
  await ft.goto('/#/');
  // unmount-poll isolation (scada-ux-visual precedent): the demo host keeps a
  // module-lifetime core/selection — wait for the previous host to actually
  // detach before re-entering the route, so every case starts from a fresh
  // seedDocument().
  const deadlineOpen = Date.now() + 10_000;
  for (;;) {
    const stillThere = await ft.evaluate(`!!document.querySelector('[data-testid="spreadsheet-demo-host"]')`);
    if (!stillThere) break;
    if (Date.now() > deadlineOpen) {
      throw new Error(`spreadsheet-demo:${marker}: previous demo host never unmounted after '/#/' bounce`);
    }
    await sleep(200);
  }
  await ft.goto('/#/spreadsheet');
  await ft.expectWeb(ft.getByRole('heading', { name: 'Spreadsheet Playground', level: 1 })).toBeVisible({ timeoutMs: 30_000 });
  await ft.expectWeb(ft.locator('[data-testid="spreadsheet-demo-host"]')).toBeVisible({ timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator('[data-slot="spreadsheet-grid"]')).toBeVisible({ timeoutMs: 15_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 }).catch(() => undefined);
  await expectNoPageErrors(ft, `spreadsheet-demo:${marker}`);
}

async function selectCell(ft: FtGlobal, row: number, col: number) {
  const cell = ft.locator(`td[data-row="${row}"][data-col="${col}"]`).first();
  await ft.expectWeb(cell).toBeVisible({ timeoutMs: 10_000 });
  await cell.click();
  return cell;
}

async function focusGrid(ft: FtGlobal): Promise<void> {
  await ft.evaluate(`document.querySelector('[data-slot="spreadsheet-grid"]')?.focus()`);
}

async function clickButtonByText(ft: FtGlobal, scopeSelector: string, labelSource: string): Promise<void> {
  const clicked = await ft.evaluate(`(() => {
    const scope = document.querySelector(${JSON.stringify(scopeSelector)});
    if (!scope) return 'no-scope';
    const re = new RegExp(${JSON.stringify(labelSource)});
    const btn = Array.from(scope.querySelectorAll('button')).find((b) => re.test((b.textContent ?? '').trim()));
    if (!btn) return 'no-button';
    btn.click();
    return 'ok';
  })()`);
  if (clicked !== 'ok') throw new Error(`clickButtonByText(${scopeSelector}, /${labelSource}/): ${clicked}`);
}

async function pollCellText(ft: FtGlobal, selector: string, expected: string, timeoutMs = 10_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const text = String(
      await ft.evaluate(`document.querySelector(${JSON.stringify(selector)})?.textContent ?? ''`),
    );
    if (text.includes(expected)) return;
    if (Date.now() > deadline) {
      throw new Error(`cell ${selector} never contained "${expected}"; last actual: "${text}"`);
    }
    await sleep(250);
  }
}

export default async function spreadsheetDemo(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // Case ss-1: table rendering — seeded cells render inside a virtualized window
  await openSpreadsheetDemo(ft, 'ss-1-open');
  await pollCellText(ft, 'td[data-row="0"][data-col="0"]', 'Region');
  await pollCellText(ft, 'td[data-row="1"][data-col="0"]', 'North');
  await pollCellText(ft, 'td[data-row="0"][data-col="1"]', 'Q1');
  // Seed formula computed value visible on load (ux-r4): E2=SUM(B2:D2)=405
  await pollCellText(ft, 'td[data-row="1"][data-col="4"]', '405');

  const renderedRows = ft.locator('tbody tr[role="row"]');
  const rowCount = await renderedRows.count();
  if (!(rowCount > 5)) throw new Error(`ss-1: rendered row count ${rowCount} must be > 5`);
  if (!(rowCount < 200)) throw new Error(`ss-1: rendered row count ${rowCount} must be < 200`);

  await ft.expectWeb(ft.locator('[data-slot="spreadsheet-row-header"]').first()).toContainText('1');
  await ft.expectWeb(ft.locator('[data-slot="spreadsheet-column-header"]').first()).toContainText('A');
  // moved here from ss-4 (wave-10 adaptation): the empty-address assertion is
  // only meaningful on a fresh boot — the selection store survives the '/#/'
  // hash-bounce remount (ss-3 selects B5), so ss-4 can no longer expect ''.
  await ft.expectWeb(ft.locator('[data-slot="spreadsheet-toolbar-cell-address"]')).toHaveText('', { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'spreadsheet-demo:ss-1');

  // Case ss-2: cell editing — inline editor commits on Enter, cancels on Escape
  await openSpreadsheetDemo(ft, 'ss-2-open');
  const cell = await selectCell(ft, 3, 0);
  await cell.dblclick();
  const editor = ft.locator('[data-slot="spreadsheet-cell-editor-input"]');
  await ft.expectWeb(editor).toBeVisible({ timeoutMs: 10_000 });
  await editor.fill('Edited');
  await editor.press('Enter');

  await ft.expectWeb(ft.locator('td[data-row="3"][data-col="0"]')).toContainText('Edited', { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('[data-slot="spreadsheet-cell-editor-input"]')).toHaveCount(0, { timeoutMs: 10_000 });

  await ft.locator('td[data-row="3"][data-col="0"]').first().dblclick();
  await ft.expectWeb(ft.locator('[data-slot="spreadsheet-cell-editor-input"]')).toBeVisible({ timeoutMs: 10_000 });
  const editor2 = ft.locator('[data-slot="spreadsheet-cell-editor-input"]');
  await editor2.fill('Discarded');
  // global keyboard channel is not focused-element-targeted here — send Escape
  // through the editor element itself (locator.press).
  await editor2.press('Escape');

  await ft.expectWeb(ft.locator('[data-slot="spreadsheet-cell-editor-input"]')).toHaveCount(0, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('td[data-row="3"][data-col="0"]')).toContainText('Edited');
  await expectNoPageErrors(ft, 'spreadsheet-demo:ss-2');

  // Case ss-3: toolbar bold writes a style class AND the computed weight flips
  await openSpreadsheetDemo(ft, 'ss-3-open');
  await selectCell(ft, 4, 1);
  await ft.getByRole('button', { name: /加粗/ }).click();

  const boldSelector = 'td[data-row="4"][data-col="1"]';
  const deadline3 = Date.now() + 10_000;
  let className = '';
  for (;;) {
    className = String(await ft.evaluate(`document.querySelector(${JSON.stringify(boldSelector)})?.className ?? ''`));
    if (/ss-bold/.test(className)) break;
    if (Date.now() > deadline3) {
      throw new Error(`ss-3: bold class never applied; last actual class: "${className}"`);
    }
    await sleep(250);
  }
  const fontWeight = String(
    await ft.evaluate(`getComputedStyle(document.querySelector(${JSON.stringify(boldSelector)})).fontWeight`),
  );
  if (fontWeight !== '700' && fontWeight !== 'bold') {
    throw new Error(`ss-3: bolded cell computed font-weight must be 700/bold, got "${fontWeight}"`);
  }
  await ft.expectWeb(ft.getByRole('button', { name: /撤销/ })).toBeVisible({ timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'spreadsheet-demo:ss-3');

  // Case ss-4: status bar — cell address and frozen badge reflect selection/freeze
  await openSpreadsheetDemo(ft, 'ss-4-open');
  const address = ft.locator('[data-slot="spreadsheet-toolbar-cell-address"]');

  await selectCell(ft, 1, 1);
  await ft.expectWeb(address).toHaveText('B2', { timeoutMs: 10_000 });

  await ft.expectWeb(ft.locator('[data-slot="spreadsheet-toolbar-frozen-badge"]')).toHaveCount(0);
  await ft.getByRole('button', { name: /冻结窗格/ }).click();
  await ft.expectWeb(ft.locator('[data-slot="spreadsheet-toolbar-frozen-badge"]')).toBeVisible({ timeoutMs: 10_000 });
  await ft.getByRole('button', { name: /取消冻结/ }).click();
  await ft.expectWeb(ft.locator('[data-slot="spreadsheet-toolbar-frozen-badge"]')).toHaveCount(0, { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'spreadsheet-demo:ss-4');

  // Case ss-5: setFormula writes the formula into the document
  await openSpreadsheetDemo(ft, 'ss-5-open');
  await selectCell(ft, 0, 0);
  await ft.getByRole('button', { name: /Set Formula/ }).click();

  await ft.expectWeb(ft.locator('[data-testid="spreadsheet-demo-formula"]')).toContainText('=SUM(B1:B2)', { timeoutMs: 10_000 });

  const exportedFormula = String(
    await ft.evaluate(
      `window.__SPREADSHEET_DEMO__?.exportDocument().workbook.sheets[0].cells?.['A1']?.formula ?? null`,
    ),
  );
  if (exportedFormula !== '=SUM(B1:B2)') {
    throw new Error(`ss-5: exported A1 formula must be '=SUM(B1:B2)', got "${exportedFormula}"`);
  }
  await expectNoPageErrors(ft, 'spreadsheet-demo:ss-5');

  // Case ss-6: frozen cells stay pinned while the grid scrolls
  await openSpreadsheetDemo(ft, 'ss-6-open');
  await selectCell(ft, 1, 1);
  await ft.getByRole('button', { name: /冻结窗格/ }).click();

  const frozenCell = ft.locator('td[data-row="0"][data-col="0"][data-cell-frozen]').first();
  await ft.expectWeb(frozenCell).toBeVisible({ timeoutMs: 10_000 });

  const readFreezeGeometry = `(() => {
    const gridEl = document.querySelector('[data-slot="spreadsheet-grid"]');
    const cellEl = document.querySelector('td[data-row="0"][data-col="0"]');
    if (!gridEl || !cellEl) return null;
    const gridRect = gridEl.getBoundingClientRect();
    const cellRect = cellEl.getBoundingClientRect();
    return {
      deltaTop: Math.round(cellRect.top - gridRect.top),
      deltaLeft: Math.round(cellRect.left - gridRect.left),
      inside: cellRect.top >= gridRect.top && cellRect.left >= gridRect.left,
      rowPosition: getComputedStyle(cellEl.closest('tr')).position,
    };
  })()`;

  const beforeRaw = await ft.evaluate(readFreezeGeometry);
  if (!beforeRaw) throw new Error('ss-6: freeze geometry probe returned null (grid/cell missing)');
  const before = beforeRaw as { deltaTop: number; deltaLeft: number; inside: boolean; rowPosition: string };
  if (before.rowPosition !== 'sticky') {
    throw new Error(`ss-6: frozen row position must be sticky, got "${before.rowPosition}"`);
  }

  await ft.evaluate(`(() => {
    const gridEl = document.querySelector('[data-slot="spreadsheet-grid"]');
    if (!gridEl) return;
    gridEl.scrollTop = 200;
    gridEl.scrollLeft = 150;
    gridEl.dispatchEvent(new Event('scroll', { bubbles: true }));
  })()`);

  await sleep(300);

  const afterRaw = await ft.evaluate(readFreezeGeometry);
  if (!afterRaw) throw new Error('ss-6: freeze geometry probe returned null after scroll');
  const after = afterRaw as { deltaTop: number; deltaLeft: number; inside: boolean; rowPosition: string };
  if (!after.inside) throw new Error('ss-6: frozen cell must stay inside the grid viewport after scroll');
  if (Math.abs(after.deltaTop - before.deltaTop) > 2) {
    throw new Error(`ss-6: frozen cell deltaTop drifted after scroll: ${before.deltaTop} → ${after.deltaTop}`);
  }
  if (Math.abs(after.deltaLeft - before.deltaLeft) > 2) {
    throw new Error(`ss-6: frozen cell deltaLeft drifted after scroll: ${before.deltaLeft} → ${after.deltaLeft}`);
  }

  await ft.getByRole('button', { name: /取消冻结/ }).click();
  await expectNoPageErrors(ft, 'spreadsheet-demo:ss-6');

  // Case ss-7: multi-row delete removes only the actually selected rows
  await openSpreadsheetDemo(ft, 'ss-7-open');
  await ft.expectWeb(ft.locator('td[data-row="2"][data-col="0"]')).toContainText('South', { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('td[data-row="1"][data-col="0"]')).toContainText('North', { timeoutMs: 10_000 });

  const rowHeader2 = ft.locator('[data-slot="spreadsheet-row-header"] button').nth(1);
  const rowHeader4 = ft.locator('[data-slot="spreadsheet-row-header"] button').nth(3);
  await ft.expectWeb(rowHeader2).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(rowHeader4).toBeVisible({ timeoutMs: 10_000 });

  await rowHeader2.click();
  // shift-range select: onSelectRow reads native event.shiftKey — the driver
  // keyboard channel cannot arm that flag on a subsequent CDP click, so the
  // range click is dispatched in-page with shiftKey:true (synthetic-modifier
  // click precedent).
  await ft.evaluate(`(() => {
    const hs = document.querySelectorAll('[data-slot="spreadsheet-row-header"] button');
    hs[3].dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, shiftKey: true }));
  })()`);

  // real right-click via the CDP mouse channel (playbook: ft.mouse.click button:'right')
  const headerBox = await ft.locator('[data-slot="spreadsheet-row-header"]').nth(1).boundingBox();
  if (!headerBox) throw new Error('ss-7: row header 2 has no bounding box');
  await ft.mouse.click(headerBox.x + headerBox.width / 2, headerBox.y + headerBox.height / 2, { button: 'right' });
  await ft.expectWeb(ft.getByTestId('spreadsheet-context-delete-row')).toBeVisible({ timeoutMs: 10_000 });
  await ft.getByTestId('spreadsheet-context-delete-row').click();

  const deletedSelector = `(() => {
    const grid = document.querySelector('[data-slot="spreadsheet-grid"]');
    if (!grid) return null;
    const cells = Array.from(grid.querySelectorAll('td'));
    const countText = (needle) => cells.filter((c) => (c.textContent ?? '').trim() === needle).length;
    return { north: countText('North'), south: countText('South'), region: countText('Region'), west2: (cells.find((c) => c.dataset.row === '1' && c.dataset.col === '0')?.textContent ?? '').trim() };
  })()`;
  const deadline7 = Date.now() + 10_000;
  let deleted: { north: number; south: number; region: number; west2: string } | null = null;
  for (;;) {
    deleted = (await ft.evaluate(deletedSelector)) as { north: number; south: number; region: number; west2: string } | null;
    if (deleted && deleted.north === 0 && deleted.south === 0 && deleted.region === 1 && deleted.west2 === 'West') break;
    if (Date.now() > deadline7) {
      throw new Error(`ss-7: post-delete grid content never settled; last actual: ${JSON.stringify(deleted)}`);
    }
    await sleep(250);
  }
  await expectNoPageErrors(ft, 'spreadsheet-demo:ss-7');

  // Case ss-8: keyboard — arrows move selection, typing opens editor, undo/redo
  await openSpreadsheetDemo(ft, 'ss-8-open');
  await selectCell(ft, 0, 0);
  await focusGrid(ft);
  await ft.keyboard.press('ArrowDown');

  const a2 = ft.locator('td[data-row="1"][data-col="0"][data-cell-active]').first();
  await ft.expectWeb(a2).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('[data-slot="spreadsheet-toolbar-cell-address"]')).toHaveText('A2', { timeoutMs: 10_000 });

  await focusGrid(ft);
  await ft.keyboard.press('x');

  const editor8 = ft.locator('[data-slot="spreadsheet-cell-editor-input"]');
  await ft.expectWeb(editor8).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(editor8).toHaveValue('x', { timeoutMs: 10_000 });
  await editor8.press('Enter');

  await pollCellText(ft, 'td[data-row="1"][data-col="0"]', 'x');

  await focusGrid(ft);
  await ft.keyboard.press('Control+z');
  await pollCellText(ft, 'td[data-row="1"][data-col="0"]', 'North');

  await focusGrid(ft);
  await ft.keyboard.press('Control+y');
  await pollCellText(ft, 'td[data-row="1"][data-col="0"]', 'x');
  await expectNoPageErrors(ft, 'spreadsheet-demo:ss-8');

  // Case ss-9: search — find locates a value, replace-all rewrites it
  await openSpreadsheetDemo(ft, 'ss-9-open');
  await focusGrid(ft);
  await ft.keyboard.press('Control+f');

  const panel = ft.locator('[data-slot="spreadsheet-find-replace-panel"]');
  await ft.expectWeb(panel).toBeVisible({ timeoutMs: 10_000 });

  const findInput = ft.locator('[data-slot="spreadsheet-find-input"]');
  await findInput.fill('South');
  await clickButtonByText(ft, '[data-slot="spreadsheet-find-replace-panel"]', '查找下一个');

  const results = ft.locator('[data-slot="spreadsheet-find-results"]');
  await ft.expectWeb(results).toContainText('A3', { timeoutMs: 10_000 });

  const replaceInput = ft.locator('[data-slot="spreadsheet-replace-input"]');
  await replaceInput.fill('Zulu');
  await clickButtonByText(ft, '[data-slot="spreadsheet-find-replace-panel"]', '全部替换');

  await pollCellText(ft, 'td[data-row="2"][data-col="0"]', 'Zulu');

  await ft.evaluate(`document.querySelector('[data-slot="spreadsheet-find-input"]')?.focus()`);
  await ft.keyboard.press('Escape');
  await ft.expectWeb(panel).toHaveCount(0, { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'spreadsheet-demo:ss-9');

  // Case ss-10: toolbar undo/redo round-trips a cell edit
  await openSpreadsheetDemo(ft, 'ss-10-open');
  const cell10 = await selectCell(ft, 5, 0);
  await cell10.dblclick();
  const editor10 = ft.locator('[data-slot="spreadsheet-cell-editor-input"]');
  await ft.expectWeb(editor10).toBeVisible({ timeoutMs: 10_000 });
  await editor10.fill('RoundTrip');
  await editor10.press('Enter');
  await pollCellText(ft, 'td[data-row="5"][data-col="0"]', 'RoundTrip');

  await ft.getByRole('button', { name: /撤销/ }).click();
  const deadline10 = Date.now() + 10_000;
  for (;;) {
    const text = String(await ft.evaluate(`document.querySelector('td[data-row="5"][data-col="0"]')?.textContent ?? ''`));
    if (!text.includes('RoundTrip')) break;
    if (Date.now() > deadline10) throw new Error(`ss-10: undo did not remove RoundTrip; cell still "${text}"`);
    await sleep(250);
  }

  await ft.getByRole('button', { name: /重做/ }).click();
  await pollCellText(ft, 'td[data-row="5"][data-col="0"]', 'RoundTrip');
  await expectNoPageErrors(ft, 'spreadsheet-demo:ss-10');

  // Case ss-11: typing =SUM commits and renders the computed value
  await openSpreadsheetDemo(ft, 'ss-11-open');
  const cell11 = await selectCell(ft, 7, 5);
  await cell11.dblclick();
  const editor11 = ft.locator('[data-slot="spreadsheet-cell-editor-input"]');
  await ft.expectWeb(editor11).toBeVisible({ timeoutMs: 10_000 });
  await editor11.fill('=SUM(B2:D2)');
  await editor11.press('Enter');

  await pollCellText(ft, 'td[data-row="7"][data-col="5"]', '405');

  const exportedF8 = (await ft.evaluate(
    `(() => { const c = window.__SPREADSHEET_DEMO__?.exportDocument().workbook.sheets[0].cells?.['F8']; return c ? { formula: c.formula, value: c.value } : null; })()`,
  )) as { formula: string; value: number } | null;
  const wantF8 = JSON.stringify({ formula: '=SUM(B2:D2)', value: 405 });
  if (!exportedF8 || exportedF8.formula !== '=SUM(B2:D2)' || exportedF8.value !== 405) {
    throw new Error(`ss-11: exported F8 must be ${wantF8}, got ${JSON.stringify(exportedF8)}`);
  }
  await expectNoPageErrors(ft, 'spreadsheet-demo:ss-11');

  // Case ss-12: editing a dependency recalculates dependents
  await openSpreadsheetDemo(ft, 'ss-12-open');
  const b2 = await selectCell(ft, 1, 1);
  await b2.dblclick();
  const editor12 = ft.locator('[data-slot="spreadsheet-cell-editor-input"]');
  await ft.expectWeb(editor12).toBeVisible({ timeoutMs: 10_000 });
  await editor12.fill('200');
  await editor12.press('Enter');

  await pollCellText(ft, 'td[data-row="1"][data-col="4"]', '485');
  await pollCellText(ft, 'td[data-row="5"][data-col="1"]', '530');
  await expectNoPageErrors(ft, 'spreadsheet-demo:ss-12');

  // Case ss-13: circular reference renders #CIRC! into both cells
  await openSpreadsheetDemo(ft, 'ss-13-open');
  const a1c = await selectCell(ft, 0, 0);
  await a1c.dblclick();
  const editor13 = ft.locator('[data-slot="spreadsheet-cell-editor-input"]');
  await ft.expectWeb(editor13).toBeVisible({ timeoutMs: 10_000 });
  await editor13.fill('=SUM(B1:B1)');
  await editor13.press('Enter');

  // A1 becomes a formula referencing B1, then B1 references A1 → cycle
  const b1c = await selectCell(ft, 0, 1);
  await b1c.dblclick();
  await ft.expectWeb(editor13).toBeVisible({ timeoutMs: 10_000 });
  await editor13.fill('=A1');
  await editor13.press('Enter');

  await pollCellText(ft, 'td[data-row="0"][data-col="1"]', '#CIRC!');
  await pollCellText(ft, 'td[data-row="0"][data-col="0"]', '#CIRC!');
  await expectNoPageErrors(ft, 'spreadsheet-demo:ss-13');

  return { cases: 13 };
}
