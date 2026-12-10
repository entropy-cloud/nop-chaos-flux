import { describe, it, expect, beforeEach } from 'vitest';
import { createSpreadsheetCore, createEmptyDocument, type SpreadsheetCore } from './index.js';

describe('P1/P2 sheet operations', () => {
  let core: SpreadsheetCore;
  let sheetId: string;

  beforeEach(() => {
    const doc = createEmptyDocument();
    sheetId = doc.workbook.sheets[0].id;
    core = createSpreadsheetCore({ document: doc });
  });

  it('should copy sheet', async () => {
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
      value: 'Original',
    });
    const result = await core.dispatch({ type: 'spreadsheet:copySheet', sheetId, name: 'Copy' });
    expect(result.ok).toBe(true);

    const snap = core.getSnapshot();
    expect(snap.document.workbook.sheets.length).toBe(2);
    expect(snap.document.workbook.sheets[1].name).toBe('Copy');
    expect(snap.document.workbook.sheets[1].cells?.['A1']?.value).toBe('Original');
  });

  it('should set sheet tab color', async () => {
    await core.dispatch({ type: 'spreadsheet:setSheetTabColor', sheetId, color: '#ff0000' });
    const snap = core.getSnapshot();
    expect(snap.document.workbook.sheets[0].tabColor).toBe('#ff0000');
  });

  it('should hide sheet', async () => {
    await core.dispatch({ type: 'spreadsheet:addSheet', name: 'Hidden' });
    const hiddenId = core.getSnapshot().document.workbook.sheets[1].id;
    await core.dispatch({ type: 'spreadsheet:hideSheet', sheetId: hiddenId, hidden: true });

    const snap = core.getSnapshot();
    expect(snap.document.workbook.sheets[1].hidden).toBe(true);
  });

  it('should protect sheet', async () => {
    await core.dispatch({
      type: 'spreadsheet:protectSheet',
      sheetId,
      options: { selectLockedCells: false },
    });
    const snap = core.getSnapshot();
    expect(snap.document.workbook.sheets[0].protected).toBe(true);
    expect(snap.document.workbook.sheets[0].protectionOptions?.selectLockedCells).toBe(false);
  });

  it('should freeze panes', async () => {
    await core.dispatch({ type: 'spreadsheet:freezePanes', sheetId, row: 1, col: 1 });
    const snap = core.getSnapshot();
    expect(snap.document.workbook.sheets[0].frozen).toEqual({ row: 1, col: 1 });
  });

  it('should unfreeze panes', async () => {
    await core.dispatch({ type: 'spreadsheet:freezePanes', sheetId, row: 1 });
    await core.dispatch({ type: 'spreadsheet:unfreezePanes', sheetId });
    const snap = core.getSnapshot();
    expect(snap.document.workbook.sheets[0].frozen).toBeUndefined();
  });

  it('should merge cells center', async () => {
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
      value: 'Center',
    });
    await core.dispatch({
      type: 'spreadsheet:mergeCellsCenter',
      range: { sheetId, startRow: 0, startCol: 0, endRow: 0, endCol: 1 },
    });
    const snap = core.getSnapshot();
    expect(snap.document.workbook.sheets[0].merges?.length).toBe(1);
    expect(snap.document.workbook.sheets[0].cells?.['A1']?.style?.textAlign).toBe('center');
  });
});

describe('fill series', () => {
  let core: SpreadsheetCore;
  let sheetId: string;

  beforeEach(async () => {
    const doc = createEmptyDocument();
    sheetId = doc.workbook.sheets[0].id;
    core = createSpreadsheetCore({ document: doc });
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
      value: 1,
    });
  });

  it('should fill series down (linear)', async () => {
    await core.dispatch({
      type: 'spreadsheet:fillSeries',
      range: { sheetId, startRow: 0, startCol: 0, endRow: 4, endCol: 0 },
      direction: 'down',
      seriesType: 'linear',
    });
    const cells = core.getSnapshot().document.workbook.sheets[0].cells;
    expect(cells?.['A1']?.value).toBe(1);
    expect(cells?.['A2']?.value).toBe(2);
    expect(cells?.['A3']?.value).toBe(3);
    expect(cells?.['A4']?.value).toBe(4);
    expect(cells?.['A5']?.value).toBe(5);
  });

  it('should fill series right (linear)', async () => {
    await core.dispatch({
      type: 'spreadsheet:fillSeries',
      range: { sheetId, startRow: 0, startCol: 0, endRow: 0, endCol: 3 },
      direction: 'right',
      seriesType: 'linear',
    });
    const cells = core.getSnapshot().document.workbook.sheets[0].cells;
    expect(cells?.['A1']?.value).toBe(1);
    expect(cells?.['B1']?.value).toBe(2);
    expect(cells?.['C1']?.value).toBe(3);
    expect(cells?.['D1']?.value).toBe(4);
  });

  it('should copy non-number values', async () => {
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
      value: 'Header',
    });
    await core.dispatch({
      type: 'spreadsheet:fillSeries',
      range: { sheetId, startRow: 0, startCol: 0, endRow: 2, endCol: 0 },
      direction: 'down',
    });
    const cells = core.getSnapshot().document.workbook.sheets[0].cells;
    expect(cells?.['A1']?.value).toBe('Header');
    expect(cells?.['A2']?.value).toBe('Header');
    expect(cells?.['A3']?.value).toBe('Header');
  });

  it('should fill series from a multi-cell source range without overwriting it', async () => {
    // Source: A1=1, A2=2 → explicit sourceRange is the pattern owner.
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
      value: 1,
    });
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A2', row: 1, col: 0 },
      value: 2,
    });

    // Fill from A1:A2 to A5
    await core.dispatch({
      type: 'spreadsheet:fillSeries',
      range: { sheetId, startRow: 0, startCol: 0, endRow: 4, endCol: 0 },
      sourceRange: { sheetId, startRow: 0, startCol: 0, endRow: 1, endCol: 0 },
      direction: 'down',
    });

    const cells = core.getSnapshot().document.workbook.sheets[0].cells;
    expect(cells?.['A1']?.value).toBe(1);
    expect(cells?.['A2']?.value).toBe(2);
    expect(cells?.['A3']?.value).toBe(3);
    expect(cells?.['A4']?.value).toBe(4);
    expect(cells?.['A5']?.value).toBe(5);
  });

  it('should infer the step from a multi-cell source range (1, 3 → 5, 7)', async () => {
    // 契约更新（原 known-limitation 测试）：sourceRange 存在时按 source 的等差
    // 步长外推，而非固定 +1。原标题 "custom step (2, 4, 6...)" 与 source(1,2) 不符，
    // 已同步订正。
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
      value: 1,
    });
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A2', row: 1, col: 0 },
      value: 3,
    });

    await core.dispatch({
      type: 'spreadsheet:fillSeries',
      range: { sheetId, startRow: 0, startCol: 0, endRow: 3, endCol: 0 },
      sourceRange: { sheetId, startRow: 0, startCol: 0, endRow: 1, endCol: 0 },
      direction: 'down',
    });

    const cells = core.getSnapshot().document.workbook.sheets[0].cells;
    expect(cells?.['A1']?.value).toBe(1);
    expect(cells?.['A2']?.value).toBe(3);
    expect(cells?.['A3']?.value).toBe(5);
    expect(cells?.['A4']?.value).toBe(7);
  });

  it('should fall back to +1 for a non-linear numeric source', async () => {
    // Decision: 非等差数值源回退 +1（不做回归外推）。
    for (const [row, value] of [[0, 1], [1, 2], [2, 4]] as const) {
      await core.dispatch({
        type: 'spreadsheet:setCellValue',
        cell: { sheetId, address: `A${row + 1}`, row, col: 0 },
        value,
      });
    }
    await core.dispatch({
      type: 'spreadsheet:fillSeries',
      range: { sheetId, startRow: 0, startCol: 0, endRow: 4, endCol: 0 },
      sourceRange: { sheetId, startRow: 0, startCol: 0, endRow: 2, endCol: 0 },
      direction: 'down',
    });
    const cells = core.getSnapshot().document.workbook.sheets[0].cells;
    expect(cells?.['A4']?.value).toBe(5);
    expect(cells?.['A5']?.value).toBe(6);
  });

  it('should fill upward from the first source row', async () => {
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A3', row: 2, col: 0 },
      value: 30,
    });
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A4', row: 3, col: 0 },
      value: 40,
    });
    await core.dispatch({
      type: 'spreadsheet:fillSeries',
      range: { sheetId, startRow: 0, startCol: 0, endRow: 3, endCol: 0 },
      sourceRange: { sheetId, startRow: 2, startCol: 0, endRow: 3, endCol: 0 },
      direction: 'up',
    });
    const cells = core.getSnapshot().document.workbook.sheets[0].cells;
    expect(cells?.['A1']?.value).toBe(10);
    expect(cells?.['A2']?.value).toBe(20);
    expect(cells?.['A3']?.value).toBe(30);
    expect(cells?.['A4']?.value).toBe(40);
  });

  it('should fill leftward from the first source column', async () => {
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'B1', row: 0, col: 1 },
      value: 20,
    });
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'C1', row: 0, col: 2 },
      value: 30,
    });
    await core.dispatch({
      type: 'spreadsheet:fillSeries',
      range: { sheetId, startRow: 0, startCol: 0, endRow: 0, endCol: 2 },
      sourceRange: { sheetId, startRow: 0, startCol: 1, endRow: 0, endCol: 2 },
      direction: 'left',
    });
    const cells = core.getSnapshot().document.workbook.sheets[0].cells;
    expect(cells?.['A1']?.value).toBe(10);
    expect(cells?.['B1']?.value).toBe(20);
    expect(cells?.['C1']?.value).toBe(30);
  });

  it('should fill series with trailing-digit string down (abc12 → abc13, abc14...)', async () => {
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
      value: 'abc12',
    });
    await core.dispatch({
      type: 'spreadsheet:fillSeries',
      range: { sheetId, startRow: 0, startCol: 0, endRow: 3, endCol: 0 },
      direction: 'down',
    });
    const cells = core.getSnapshot().document.workbook.sheets[0].cells;
    expect(cells?.['A1']?.value).toBe('abc12');
    expect(cells?.['A2']?.value).toBe('abc13');
    expect(cells?.['A3']?.value).toBe('abc14');
    expect(cells?.['A4']?.value).toBe('abc15');
  });

  it('should fill series with trailing-digit string right (item01 → item02, item03...)', async () => {
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
      value: 'item01',
    });
    await core.dispatch({
      type: 'spreadsheet:fillSeries',
      range: { sheetId, startRow: 0, startCol: 0, endRow: 0, endCol: 3 },
      direction: 'right',
    });
    const cells = core.getSnapshot().document.workbook.sheets[0].cells;
    expect(cells?.['A1']?.value).toBe('item01');
    expect(cells?.['B1']?.value).toBe('item02');
    expect(cells?.['C1']?.value).toBe('item03');
    expect(cells?.['D1']?.value).toBe('item04');
  });

  it('should preserve zero-padding in trailing-digit series (code001 → code002...)', async () => {
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
      value: 'code001',
    });
    await core.dispatch({
      type: 'spreadsheet:fillSeries',
      range: { sheetId, startRow: 0, startCol: 0, endRow: 4, endCol: 0 },
      direction: 'down',
    });
    const cells = core.getSnapshot().document.workbook.sheets[0].cells;
    expect(cells?.['A1']?.value).toBe('code001');
    expect(cells?.['A2']?.value).toBe('code002');
    expect(cells?.['A3']?.value).toBe('code003');
    expect(cells?.['A4']?.value).toBe('code004');
    expect(cells?.['A5']?.value).toBe('code005');
  });

  it('should fill series with pure number string down ("33" → 34, 35...)', async () => {
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
      value: '33',
    });
    await core.dispatch({
      type: 'spreadsheet:fillSeries',
      range: { sheetId, startRow: 0, startCol: 0, endRow: 3, endCol: 0 },
      direction: 'down',
    });
    const cells = core.getSnapshot().document.workbook.sheets[0].cells;
    expect(cells?.['A1']?.value).toBe('33');
    expect(cells?.['A2']?.value).toBe(34);
    expect(cells?.['A3']?.value).toBe(35);
    expect(cells?.['A4']?.value).toBe(36);
  });

  it('should fill series with trailing-digit no-alpha prefix ("12abc99" → 12abc100...)', async () => {
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
      value: '12abc99',
    });
    await core.dispatch({
      type: 'spreadsheet:fillSeries',
      range: { sheetId, startRow: 0, startCol: 0, endRow: 2, endCol: 0 },
      direction: 'down',
    });
    const cells = core.getSnapshot().document.workbook.sheets[0].cells;
    expect(cells?.['A1']?.value).toBe('12abc99');
    expect(cells?.['A2']?.value).toBe('12abc100');
    expect(cells?.['A3']?.value).toBe('12abc101');
  });

  it('should copy non-incrementable strings as-is', async () => {
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
      value: 'noDigitsHere',
    });
    await core.dispatch({
      type: 'spreadsheet:fillSeries',
      range: { sheetId, startRow: 0, startCol: 0, endRow: 2, endCol: 0 },
      direction: 'down',
    });
    const cells = core.getSnapshot().document.workbook.sheets[0].cells;
    expect(cells?.['A1']?.value).toBe('noDigitsHere');
    expect(cells?.['A2']?.value).toBe('noDigitsHere');
    expect(cells?.['A3']?.value).toBe('noDigitsHere');
  });
});

describe('find/replace', () => {
  let core: SpreadsheetCore;
  let sheetId: string;

  beforeEach(async () => {
    const doc = createEmptyDocument();
    sheetId = doc.workbook.sheets[0].id;
    core = createSpreadsheetCore({ document: doc });
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
      value: 'Hello World',
    });
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A2', row: 1, col: 0 },
      value: 'hello world',
    });
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'B1', row: 0, col: 1 },
      value: 'Test',
    });
  });

  it('should find text (case insensitive)', async () => {
    const result = await core.dispatch({
      type: 'spreadsheet:find',
      options: { query: 'hello', matchCase: false },
    });
    expect(result.ok).toBe(true);
    expect(result.data).toMatchObject({ address: 'A1', row: 0, col: 0 });
  });

  it('should find text (case sensitive)', async () => {
    const result = await core.dispatch({
      type: 'spreadsheet:find',
      options: { query: 'Hello', matchCase: true },
    });
    expect(result.ok).toBe(true);
    expect(result.data).toMatchObject({ address: 'A1' });
  });

  it('should not find when case mismatch', async () => {
    const result = await core.dispatch({
      type: 'spreadsheet:find',
      options: { query: 'HELLO', matchCase: true },
    });
    expect(result.ok).toBe(false);
  });

  it('should find whole cell match', async () => {
    const result = await core.dispatch({
      type: 'spreadsheet:find',
      options: { query: 'Test', matchWholeCell: true },
    });
    expect(result.ok).toBe(true);
    expect(result.data).toMatchObject({ address: 'B1' });
  });

  it('should not find empty query or unsafe regex query', async () => {
    const empty = await core.dispatch({
      type: 'spreadsheet:find',
      options: { query: '' },
    });
    expect(empty.ok).toBe(false);

    const unsafeRegex = await core.dispatch({
      type: 'spreadsheet:find',
      options: { query: '(a+)+$', useRegex: true },
    });
    expect(unsafeRegex.ok).toBe(false);
  });

  it('should replace text', async () => {
    await core.dispatch({
      type: 'spreadsheet:replace',
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
      options: { query: 'World' },
      replacement: 'Universe',
    });
    expect(core.getSnapshot().document.workbook.sheets[0].cells?.['A1']?.value).toBe(
      'Hello Universe',
    );
  });

  it('should replace all', async () => {
    const result = await core.dispatch({
      type: 'spreadsheet:replaceAll',
      options: { query: 'world', matchCase: false },
      replacement: 'universe',
    });
    expect(result.ok).toBe(true);
    expect(result.data).toEqual({ count: 2 });

    const cells = core.getSnapshot().document.workbook.sheets[0].cells;
    expect(cells?.['A1']?.value).toBe('Hello universe');
    expect(cells?.['A2']?.value).toBe('hello universe');
  });

  it('should ignore empty replace-all query', async () => {
    const before = core.getSnapshot().document;
    const result = await core.dispatch({
      type: 'spreadsheet:replaceAll',
      options: { query: '' },
      replacement: 'noop',
    });

    expect(result.ok).toBe(true);
    expect(result.data).toEqual({ count: 0 });
    expect(core.getSnapshot().document).toEqual(before);
  });
});

describe('undo/redo for P1/P2 features', () => {
  let core: SpreadsheetCore;
  let sheetId: string;

  beforeEach(() => {
    const doc = createEmptyDocument();
    sheetId = doc.workbook.sheets[0].id;
    core = createSpreadsheetCore({ document: doc });
  });

  it('should undo copy sheet', async () => {
    await core.dispatch({ type: 'spreadsheet:copySheet', sheetId });
    expect(core.getSnapshot().document.workbook.sheets.length).toBe(2);

    await core.dispatch({ type: 'spreadsheet:undo' });
    expect(core.getSnapshot().document.workbook.sheets.length).toBe(1);
  });

  it('should undo freeze panes', async () => {
    await core.dispatch({ type: 'spreadsheet:freezePanes', sheetId, row: 1 });
    expect(core.getSnapshot().document.workbook.sheets[0].frozen).toEqual({ row: 1, col: 0 });

    await core.dispatch({ type: 'spreadsheet:undo' });
    expect(core.getSnapshot().document.workbook.sheets[0].frozen).toBeUndefined();
  });

  it('should undo fill series', async () => {
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
      value: 10,
    });
    await core.dispatch({
      type: 'spreadsheet:fillSeries',
      range: { sheetId, startRow: 0, startCol: 0, endRow: 2, endCol: 0 },
      direction: 'down',
    });
    expect(core.getSnapshot().document.workbook.sheets[0].cells?.['A3']?.value).toBe(12);

    await core.dispatch({ type: 'spreadsheet:undo' });
    expect(core.getSnapshot().document.workbook.sheets[0].cells?.['A3']).toBeUndefined();
  });
});
