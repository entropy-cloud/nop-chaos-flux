import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E5 T4 Wave 11 adjudication: zero converted sites. The report-designer
 * shell has zero data-cid coverage (Wave 10 probe: anyDataCid=0); the ss-*
 * spreadsheet internals and report-field-panel-item slot handles have no cid
 * anchors; the evaluate sites are layout probe faces. Phase 3 terminal
 * adjudication.
 */

/**
 * Report Designer Playground demo route (route-heavy, one cold-started host,
 * serial). 9 cases.
 *
 * Migrated from tests/e2e/report-designer-demo.spec.ts (E3 wave 10).
 *
 * Adaptations (wave 1–10 playbook):
 * - deep-route '/#/' bounce + unmount-poll isolation per open (designer cores
 *   keep module-lifetime state across hash-nav remounts).
 * - locator.evaluate → whole-page ft.evaluate probes with interpolated
 *   selectors (TODO(migrate-debt): driver has no locator.evaluate /
 *   evaluate-with-argument; the first-match probes mirror Playwright .first()).
 * - toContainText(/regex/) (multi-alternative inspector texts) → explicit
 *   pollTextMatches retry loops carrying the last actual text into the error.
 * - field.dragTo → synthetic HTML5 DragEvent chain with the dragstart-written
 *   DataTransfer carried across evaluates via a window slot, gated on the
 *   dragover-committed data-cell-drop-target state (spreadsheet-visual-tokens
 *   case-4 precedent).
 * - raw expect() → if/throw guards with the same thresholds.
 *
 * Strength upgrades (above the old spec):
 * - case 3 additionally asserts the first three column headers read A/B/C in
 *   order (the old spec only checked the first header 'A').
 * - case 8 additionally asserts the bound cell renders its
 *   spreadsheet-bound-indicator element (fx), not just the data-cell-bound
 *   attribute and token background.
 * - per-case kernel expectNoPageErrors markers.
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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

async function pollTextMatches(ft: FtGlobal, selector: string, source: string, flags: string, timeoutMs = 10_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let actual = '';
  for (;;) {
    actual = String(await ft.evaluate(`document.querySelector(${JSON.stringify(selector)})?.textContent ?? ''`));
    if (new RegExp(source, flags).test(actual)) return;
    if (Date.now() > deadline) {
      throw new Error(`"${selector}" text never matched /${source}/${flags}; last actual: "${actual}"`);
    }
    await sleep(250);
  }
}

async function waitUnmounted(ft: FtGlobal, marker: string, selector: string): Promise<void> {
  const deadline = Date.now() + 10_000;
  for (;;) {
    const stillThere = await ft.evaluate(`!!document.querySelector(${JSON.stringify(selector)})`);
    if (!stillThere) break;
    if (Date.now() > deadline) {
      throw new Error(`report-designer-demo:${marker}: ${selector} never unmounted after '/#/' bounce`);
    }
    await sleep(200);
  }
}

async function openReportDesignerDemo(ft: FtGlobal, marker: string): Promise<void> {
  await ft.goto('/#/');
  await waitUnmounted(ft, marker, '.report-designer-demo');
  await ft.goto('/#/report-designer');
  await ft.expectWeb(ft.getByRole('heading', { name: 'Report Designer Playground', level: 1 })).toBeVisible({ timeoutMs: 30_000 });
  await ft.expectWeb(ft.locator('.report-designer-demo')).toBeVisible({ timeoutMs: 15_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 }).catch(() => undefined);
}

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

export default async function reportDesignerDemo(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // Case 1: renders the core report designer surfaces
  await openReportDesignerDemo(ft, 'case1-open');
  const surfaceSelectors = [
    '.report-designer-demo',
    '[data-slot="report-demo-header"]',
    '[data-testid="workbench-body"]',
    '[data-slot="workbench-left-panel"]',
    '[data-slot="workbench-canvas"]',
    '[data-slot="workbench-right-panel"]',
    '[data-slot="spreadsheet-toolbar"]',
    '[data-slot="spreadsheet-grid"]',
    '.ss-sheet-tab[data-active]',
  ];
  for (const selector of surfaceSelectors) {
    await ft.expectWeb(ft.locator(selector).first()).toBeVisible({ timeoutMs: 10_000 });
  }
  await ft.expectWeb(ft.locator('[data-slot="report-field-panel-source"]').first()).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('[data-slot="spreadsheet-row-header"]').first()).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('[data-slot="spreadsheet-column-header"]').first()).toBeVisible({ timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'report-designer-demo:case1');

  // Case 2: field items and inspector elements
  await openReportDesignerDemo(ft, 'case2-open');
  await ft.expectWeb(ft.locator('[data-slot="report-field-panel-item"]')).toHaveCount(4, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('[data-slot="report-field-panel-item-type"]')).toHaveCount(4, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('[data-slot="report-field-panel-item-label"]')).toHaveCount(4, { timeoutMs: 10_000 });

  await ft.expectWeb(ft.locator('[data-slot="report-field-panel-source-label"]')).toContainText('Orders Dataset', { timeoutMs: 10_000 });

  const fieldItems = ft.locator('[data-slot="report-field-panel-item"]');
  await ft.expectWeb(fieldItems.first()).toContainText('Order ID', { timeoutMs: 10_000 });
  await ft.expectWeb(fieldItems.nth(1)).toContainText('Customer', { timeoutMs: 10_000 });
  await ft.expectWeb(fieldItems.nth(2)).toContainText('Amount', { timeoutMs: 10_000 });
  await ft.expectWeb(fieldItems.nth(3)).toContainText('Order Date', { timeoutMs: 10_000 });

  const itemStyle = JSON.parse(
    String(
      await ft.evaluate(`(() => {
        const el = document.querySelector('[data-slot="report-field-panel-item"]');
        if (!el) return JSON.stringify({ error: 'not found' });
        const style = getComputedStyle(el);
        return JSON.stringify({ display: style.display, cursor: style.cursor, border: style.borderTopWidth, borderRadius: style.borderRadius });
      })()`),
    ),
  ) as { error?: string; display: string; cursor: string; border: string; borderRadius: string };
  if (itemStyle.error) throw new Error(`case2 field item probe: ${itemStyle.error}`);
  if (itemStyle.display !== 'flex') throw new Error(`case2: field item display must be flex, got "${itemStyle.display}"`);
  if (itemStyle.cursor !== 'grab' && itemStyle.cursor !== 'auto') {
    throw new Error(`case2: field item cursor must be grab/auto, got "${itemStyle.cursor}"`);
  }
  if (itemStyle.border !== '1px') throw new Error(`case2: field item border-top-width must be 1px, got "${itemStyle.border}"`);
  if (!(Number.parseFloat(itemStyle.borderRadius) >= 6)) {
    throw new Error(`case2: field item border-radius must be >= 6, got "${itemStyle.borderRadius}"`);
  }

  await pollTextMatches(ft, '[data-slot="workbench-right-panel"]', '检查器|Inspector', '');
  await pollTextMatches(ft, '[data-slot="workbench-right-panel"]', '工作表|sheet', 'i');
  await pollTextMatches(
    ft,
    '[data-slot="workbench-right-panel"]',
    '已选中工作表|Sheet selected|正在加载检查器面板|loading',
    'i',
  );
  await expectNoPageErrors(ft, 'report-designer-demo:case2');

  // Case 3: grid exposes row and column headers (strength: A/B/C order)
  await openReportDesignerDemo(ft, 'case3-open');
  const rowHeaders = ft.locator('[data-slot="spreadsheet-row-header"]');
  const columnHeaders = ft.locator('[data-slot="spreadsheet-column-header"]');
  if (!((await rowHeaders.count()) > 0)) throw new Error('case3: no row headers rendered');
  if (!((await columnHeaders.count()) > 0)) throw new Error('case3: no column headers rendered');
  await ft.expectWeb(rowHeaders.first()).toContainText('1', { timeoutMs: 10_000 });
  await ft.expectWeb(columnHeaders.first()).toContainText('A', { timeoutMs: 10_000 });
  const headerLetters = (await ft.evaluate(
    `Array.prototype.slice.call(document.querySelectorAll('[data-slot="spreadsheet-column-header"]'), 0, 3).map((el) => (el.textContent ?? '').trim())`,
  )) as string[];
  if (JSON.stringify(headerLetters) !== JSON.stringify(['A', 'B', 'C'])) {
    throw new Error(`case3: first three column headers must be A/B/C, got ${JSON.stringify(headerLetters)}`);
  }
  await ft.expectWeb(ft.locator('[data-slot="spreadsheet-grid"]')).toBeVisible({ timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'report-designer-demo:case3');

  // Case 4: headers stay sticky while the grid scrolls
  await openReportDesignerDemo(ft, 'case4-open');
  const stickyProbe = `(() => {
    const gridEl = document.querySelector('[data-slot="spreadsheet-grid"]');
    const columnHeaderEl = document.querySelector('[data-slot="spreadsheet-column-header"]');
    const rowHeaderEl = document.querySelector('[data-slot="spreadsheet-row-header"]');
    if (!gridEl || !columnHeaderEl || !rowHeaderEl) return null;
    const gridRect = gridEl.getBoundingClientRect();
    const columnRect = columnHeaderEl.getBoundingClientRect();
    const rowRect = rowHeaderEl.getBoundingClientRect();
    return {
      columnDeltaTop: Math.round(columnRect.top - gridRect.top),
      rowDeltaLeft: Math.round(rowRect.left - gridRect.left),
      columnPosition: getComputedStyle(columnHeaderEl).position,
      rowPosition: getComputedStyle(rowHeaderEl).position,
    };
  })()`;

  const beforeRaw = await ft.evaluate(stickyProbe);
  if (!beforeRaw) throw new Error('case4: sticky probe returned null');
  const before = beforeRaw as { columnDeltaTop: number; rowDeltaLeft: number; columnPosition: string; rowPosition: string };
  if (before.columnPosition !== 'sticky') throw new Error(`case4: column header position "${before.columnPosition}" must be sticky`);
  if (before.rowPosition !== 'sticky') throw new Error(`case4: row header position "${before.rowPosition}" must be sticky`);

  await ft.evaluate(`(() => {
    const node = document.querySelector('[data-slot="spreadsheet-grid"]');
    if (!node) return;
    node.scrollTop = 240;
    node.scrollLeft = 160;
    node.dispatchEvent(new Event('scroll', { bubbles: true }));
  })()`);
  await sleep(200);

  const afterRaw = await ft.evaluate(stickyProbe);
  if (!afterRaw) throw new Error('case4: sticky probe returned null after scroll');
  const after = afterRaw as typeof before;
  if (after.columnPosition !== 'sticky') throw new Error('case4: column header must stay sticky after scroll');
  if (after.rowPosition !== 'sticky') throw new Error('case4: row header must stay sticky after scroll');
  if (Math.abs(after.columnDeltaTop - before.columnDeltaTop) > 1) {
    throw new Error(`case4: column header deltaTop drifted: ${before.columnDeltaTop} → ${after.columnDeltaTop}`);
  }
  if (Math.abs(after.rowDeltaLeft - before.rowDeltaLeft) > 1) {
    throw new Error(`case4: row header deltaLeft drifted: ${before.rowDeltaLeft} → ${after.rowDeltaLeft}`);
  }
  await expectNoPageErrors(ft, 'report-designer-demo:case4');

  // Case 5: clicking a cell keeps the inspector surface active
  await openReportDesignerDemo(ft, 'case5-open');
  const cells = ft.locator('.ss-cell');
  await ft.expectWeb(cells.first()).toBeVisible({ timeoutMs: 10_000 });
  await pollTextMatches(ft, '[data-slot="workbench-right-panel"]', '工作表|sheet|正在加载检查器面板|loading', 'i');

  await cells.nth(5).click();

  await pollTextMatches(ft, '[data-slot="workbench-right-panel"]', '检查器|Inspector', '');
  await pollTextMatches(
    ft,
    '[data-slot="workbench-right-panel"]',
    '工作表|单元格|sheet|cell|正在加载检查器面板|loading',
    'i',
  );
  await expectNoPageErrors(ft, 'report-designer-demo:case5');

  // Case 6: toolbar exposes localized spreadsheet controls on the live surface
  await openReportDesignerDemo(ft, 'case6-open');
  const toolbarLayout = JSON.parse(
    String(
      await ft.evaluate(`(() => {
        const el = document.querySelector('[data-slot="spreadsheet-toolbar"]');
        if (!el) return JSON.stringify({ error: 'not found' });
        const style = getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        const buttonRects = Array.from(el.querySelectorAll('button')).slice(0, 20).map((button) => {
          const buttonRect = button.getBoundingClientRect();
          return Math.round(buttonRect.top - rect.top);
        });
        return JSON.stringify({
          flexWrap: style.flexWrap,
          display: style.display,
          backgroundColor: style.backgroundColor,
          borderBottomWidth: style.borderBottomWidth,
          height: rect.height,
          rowCount: [...new Set(buttonRects)].length,
        });
      })()`),
    ),
  ) as { error?: string; flexWrap: string; display: string; backgroundColor: string; borderBottomWidth: string; height: number; rowCount: number };
  if (toolbarLayout.error) throw new Error(`case6 toolbar probe: ${toolbarLayout.error}`);
  if (toolbarLayout.flexWrap !== 'nowrap') throw new Error(`case6: toolbar flex-wrap must be nowrap, got "${toolbarLayout.flexWrap}"`);
  if (toolbarLayout.display !== 'flex') throw new Error(`case6: toolbar display must be flex, got "${toolbarLayout.display}"`);
  if (toolbarLayout.backgroundColor === 'rgba(0, 0, 0, 0)') throw new Error('case6: toolbar must have a background color');
  if (toolbarLayout.borderBottomWidth !== '1px') throw new Error(`case6: toolbar border-bottom must be 1px, got "${toolbarLayout.borderBottomWidth}"`);
  if (toolbarLayout.rowCount !== 1) throw new Error(`case6: toolbar buttons must sit on a single row, got ${toolbarLayout.rowCount} rows`);
  if (!(toolbarLayout.height < 80)) throw new Error(`case6: toolbar height ${toolbarLayout.height} must be < 80`);

  const toolbarButtons = ft.locator('[data-slot="spreadsheet-toolbar"] button');
  const buttonCount = await toolbarButtons.count();
  if (!(buttonCount > 10)) throw new Error(`case6: toolbar button count ${buttonCount} must be > 10`);
  await ft.expectWeb(toolbarButtons.first()).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(toolbarButtons.last()).toBeVisible({ timeoutMs: 10_000 });

  await ft.expectWeb(ft.getByRole('button', { name: '撤销 Ctrl+Z' })).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByRole('button', { name: '重做 Ctrl+Y' })).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByRole('button', { name: '查找替换 Ctrl+F' })).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByRole('button', { name: '取消冻结' })).toBeVisible({ timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'report-designer-demo:case6');

  // Case 7: selecting a cell does not render the removed toolbar cell editor
  await openReportDesignerDemo(ft, 'case7-open');
  await ft.locator('.ss-cell').nth(5).click();
  await ft.expectWeb(ft.locator('[data-slot="spreadsheet-cell-editor"]')).toHaveCount(0, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('[data-slot="spreadsheet-cell-value-input"]')).toHaveCount(0, { timeoutMs: 10_000 });
  // getByPlaceholder → input[placeholder] attribute selector
  await ft.expectWeb(ft.locator('input[placeholder="输入单元格值"]')).toHaveCount(0, { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'report-designer-demo:case7');

  // Case 8: dragging a field onto a cell writes the value and binds metadata
  await openReportDesignerDemo(ft, 'case8-open');
  const targetCellSelector = 'td.ss-cell[data-row="0"][data-col="0"]';
  await ft.expectWeb(ft.locator('[data-slot="report-field-panel-item"]').first()).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator(targetCellSelector).first()).toBeVisible({ timeoutMs: 10_000 });

  await dragFieldToCell(ft, 0, targetCellSelector);

  await ft.expectWeb(ft.locator(targetCellSelector)).toContainText('${orderId}', { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(targetCellSelector)).toHaveAttribute('data-cell-bound', 'true', { timeoutMs: 15_000 });
  // plan 477 Phase 3: bound-cell token visual (--ss-bound-bg light value)
  const boundBg = await getComputedStyleValue(ft, targetCellSelector, 'background-color');
  if (boundBg !== 'rgb(240, 248, 255)') {
    throw new Error(`case8: bound cell background must be rgb(240, 248, 255), got "${boundBg}"`);
  }
  // strength upgrade: the bound cell renders the fx indicator element
  const hasIndicator = await ft.evaluate(
    `!!document.querySelector(${JSON.stringify(targetCellSelector + " [data-slot='spreadsheet-bound-indicator']")})`,
  );
  if (!hasIndicator) throw new Error('case8: bound cell must render the spreadsheet-bound-indicator element');
  await expectNoPageErrors(ft, 'report-designer-demo:case8');

  // Case 9 (plan 477): grid dimensions derive from template content (100 rows)
  await openReportDesignerDemo(ft, 'case9-open');
  const maxRenderedRow = await ft.evaluate(`(() => {
    const cell = document.querySelector('td.ss-cell');
    const grid = cell && cell.closest('[data-slot="spreadsheet-grid"]');
    if (!grid) return Promise.resolve(-1);
    grid.scrollTop = grid.scrollHeight;
    return new Promise((resolve) => {
      setTimeout(() => {
        const nums = Array.from(document.querySelectorAll('[data-slot="spreadsheet-row-header"]'))
          .map((el) => parseInt(el.textContent ?? '', 10))
          .filter((n) => Number.isFinite(n));
        resolve(nums.length ? Math.max(...nums) : -1);
      }, 300);
    });
  })()`);
  const maxRow = Number(maxRenderedRow);
  if (maxRow !== 100) {
    throw new Error(`case9: derived baseline must be the 100-row default (not legacy 30), got ${maxRow}`);
  }
  await expectNoPageErrors(ft, 'report-designer-demo:case9');

  // Case 10: sheet tab bar exposes the active sheet and add-sheet action
  await openReportDesignerDemo(ft, 'case10-open');
  const activeTab = ft.locator('.ss-sheet-tab[data-active]').first();
  const allTabs = ft.locator('.ss-sheet-tab');
  const beforeCount = await allTabs.count();
  await ft.expectWeb(activeTab).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('.ss-sheet-add')).toBeVisible({ timeoutMs: 10_000 });

  await ft.locator('.ss-sheet-add').click();
  await ft.expectWeb(allTabs).toHaveCount(beforeCount + 1, { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'report-designer-demo:case10');

  return { cases: 10 };
}
