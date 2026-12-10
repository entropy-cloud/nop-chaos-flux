import { describe, it, expect, beforeEach } from 'vitest';
import { createSpreadsheetCore, createEmptyDocument, type SpreadsheetCore } from '../index.js';

describe('undo/redo', () => {
  let core: SpreadsheetCore;
  let sheetId: string;

  beforeEach(() => {
    const doc = createEmptyDocument();
    sheetId = doc.workbook.sheets[0].id;
    core = createSpreadsheetCore({ document: doc });
  });

  it('should undo setCellValue', async () => {
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
      value: 'Test',
    });

    expect(core.getSnapshot().history.canUndo).toBe(true);
    const result = await core.dispatch({ type: 'spreadsheet:undo' });
    expect(result.ok).toBe(true);

    const snap = core.getSnapshot();
    expect(snap.document.workbook.sheets[0].cells?.['A1']).toBeUndefined();
    expect(snap.history.canRedo).toBe(true);
  });

  it('should redo after undo', async () => {
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
      value: 'Test',
    });

    await core.dispatch({ type: 'spreadsheet:undo' });
    const result = await core.dispatch({ type: 'spreadsheet:redo' });
    expect(result.ok).toBe(true);

    const snap = core.getSnapshot();
    expect(snap.document.workbook.sheets[0].cells?.['A1']?.value).toBe('Test');
    expect(snap.history.canUndo).toBe(true);
    expect(snap.history.canRedo).toBe(false);
  });

  it('should fail undo when nothing to undo', async () => {
    const result = await core.dispatch({ type: 'spreadsheet:undo' });
    expect(result.ok).toBe(false);
    expect(result.error).toBe('Nothing to undo');
  });

  it('should fail redo when nothing to redo', async () => {
    const result = await core.dispatch({ type: 'spreadsheet:redo' });
    expect(result.ok).toBe(false);
    expect(result.error).toBe('Nothing to redo');
  });

  it('should clear redo stack on new mutation', async () => {
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
      value: 'First',
    });
    await core.dispatch({ type: 'spreadsheet:undo' });
    expect(core.getSnapshot().history.canRedo).toBe(true);

    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'B1', row: 0, col: 1 },
      value: 'New',
    });
    expect(core.getSnapshot().history.canRedo).toBe(false);
  });

  it('should track undo depth', async () => {
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
      value: 'One',
    });
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
      value: 'Two',
    });

    expect(core.getSnapshot().history.undoDepth).toBe(2);
    await core.dispatch({ type: 'spreadsheet:undo' });
    expect(core.getSnapshot().history.undoDepth).toBe(1);
    expect(core.getSnapshot().history.redoDepth).toBe(1);
  });
});

describe('transactions', () => {
  let core: SpreadsheetCore;
  let sheetId: string;

  beforeEach(() => {
    const doc = createEmptyDocument();
    sheetId = doc.workbook.sheets[0].id;
    core = createSpreadsheetCore({ document: doc });
  });

  it('should rollback transaction', async () => {
    await core.dispatch({ type: 'spreadsheet:beginTransaction' });
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
      value: 'In Transaction',
    });
    await core.dispatch({ type: 'spreadsheet:rollbackTransaction' });

    const snap = core.getSnapshot();
    expect(snap.document.workbook.sheets[0].cells?.['A1']).toBeUndefined();
    expect(snap.history.canUndo).toBe(false);
  });

  it('should commit transaction', async () => {
    await core.dispatch({ type: 'spreadsheet:beginTransaction' });
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
      value: 'Committed',
    });
    await core.dispatch({ type: 'spreadsheet:commitTransaction' });

    const snap = core.getSnapshot();
    expect(snap.document.workbook.sheets[0].cells?.['A1']?.value).toBe('Committed');
    expect(snap.history.undoDepth).toBe(1);
  });

  it('should treat multiple transaction edits as one undo step', async () => {
    await core.dispatch({ type: 'spreadsheet:beginTransaction' });
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
      value: 'First',
    });
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'B1', row: 0, col: 1 },
      value: 'Second',
    });
    await core.dispatch({ type: 'spreadsheet:commitTransaction' });

    expect(core.getSnapshot().history.undoDepth).toBe(1);

    await core.dispatch({ type: 'spreadsheet:undo' });
    const snap = core.getSnapshot();

    expect(snap.document.workbook.sheets[0].cells?.['A1']).toBeUndefined();
    expect(snap.document.workbook.sheets[0].cells?.['B1']).toBeUndefined();
  });

  it('should clear stale editing state during undo', async () => {
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
      value: 'Test',
    });

    (core.getSnapshot() as any).editing = {
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
      editorId: 'editor',
      initialValue: 'Test',
      draftValue: 'Draft',
    };

    await core.dispatch({ type: 'spreadsheet:undo' });

    expect(core.getSnapshot().editing).toBeUndefined();
  });

  it('does not push no-op undo entry or wipe redo on empty transaction commit (arm5 P1-MA1.5-010)', async () => {
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
      value: 'v1',
    });
    await core.dispatch({ type: 'spreadsheet:undo' });
    expect(core.getSnapshot().history).toEqual({
      canUndo: false,
      canRedo: true,
      undoDepth: 0,
      redoDepth: 1,
    });

    await core.dispatch({ type: 'spreadsheet:beginTransaction' });
    await core.dispatch({ type: 'spreadsheet:commitTransaction' });

    expect(core.getSnapshot().history).toEqual({
      canUndo: false,
      canRedo: true,
      undoDepth: 0,
      redoDepth: 1,
    });
  });

  it('preserves redo, restores clean dirty flag, and reports changed:false on empty rollback (arm5 P1-MA1.5-010)', async () => {
    const noopRollback = await core.dispatch({ type: 'spreadsheet:rollbackTransaction' });
    expect(noopRollback).toEqual({ ok: true, changed: false });

    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
      value: 'v1',
    });
    await core.dispatch({ type: 'spreadsheet:undo' });
    core.acceptCurrentDocumentAsSaved();
    expect(core.getSnapshot().dirty).toBe(false);
    expect(core.getSnapshot().history.redoDepth).toBe(1);

    await core.dispatch({ type: 'spreadsheet:beginTransaction' });
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'B1', row: 0, col: 1 },
      value: 'aborted',
    });
    const rollback = await core.dispatch({ type: 'spreadsheet:rollbackTransaction' });
    expect(rollback).toEqual({ ok: true, changed: true });
    expect(core.getSnapshot().dirty).toBe(false);
    expect(core.getSnapshot().history.redoDepth).toBe(1);
    expect(core.getSnapshot().document.workbook.sheets[0].cells?.['B1']).toBeUndefined();
  });

  it('clamps activeSheetId on undo, redo, and rollbackTransaction when active sheet disappears (arm5 P1-MA1.5-010)', async () => {
    await core.dispatch({ type: 'spreadsheet:addSheet', name: 'Sheet2' });
    const sheet2Id = core.getSnapshot().document.workbook.sheets[1].id;
    await core.dispatch({ type: 'spreadsheet:setActiveSheet', sheetId: sheet2Id });
    expect(core.getSnapshot().activeSheetId).toBe(sheet2Id);

    // Undo removing Sheet2 must clamp activeSheetId back to Sheet1
    await core.dispatch({ type: 'spreadsheet:undo' });
    expect(core.getSnapshot().activeSheetId).toBe(sheetId);

    // Redo brings Sheet2 back, then remove Sheet2 and undo/redo check
    await core.dispatch({ type: 'spreadsheet:redo' });
    const restoredSheet2Id = core.getSnapshot().document.workbook.sheets[1].id;
    await core.dispatch({ type: 'spreadsheet:setActiveSheet', sheetId: restoredSheet2Id });
    await core.dispatch({ type: 'spreadsheet:removeSheet', sheetId: restoredSheet2Id });
    await core.dispatch({ type: 'spreadsheet:undo' });
    await core.dispatch({ type: 'spreadsheet:setActiveSheet', sheetId: restoredSheet2Id });
    await core.dispatch({ type: 'spreadsheet:redo' });
    expect(core.getSnapshot().activeSheetId).toBe(sheetId);

    // Rollback of addSheet inside transaction must also clamp activeSheetId
    await core.dispatch({ type: 'spreadsheet:beginTransaction' });
    await core.dispatch({ type: 'spreadsheet:addSheet', name: 'TempSheet' });
    const tempSheetId = core.getSnapshot().document.workbook.sheets[1].id;
    await core.dispatch({ type: 'spreadsheet:setActiveSheet', sheetId: tempSheetId });
    await core.dispatch({ type: 'spreadsheet:rollbackTransaction' });
    expect(core.getSnapshot().activeSheetId).toBe(sheetId);
  });

  it('closes superseded open transaction on mid-tx undo so commitTransaction does not invert stack (arm5 P1-MA1.5-010 / MA2.2-003)', async () => {
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
      value: 'committed',
    });
    await core.dispatch({ type: 'spreadsheet:beginTransaction' });
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A2', row: 1, col: 0 },
      value: 'drifted',
    });
    await core.dispatch({ type: 'spreadsheet:undo' });
    expect(core.getSnapshot().history).toEqual({
      canUndo: false,
      canRedo: true,
      undoDepth: 0,
      redoDepth: 1,
    });

    // Subsequent commitTransaction must NOT push an inverted undo entry or wipe redo
    await core.dispatch({ type: 'spreadsheet:commitTransaction' });
    expect(core.getSnapshot().history).toEqual({
      canUndo: false,
      canRedo: true,
      undoDepth: 0,
      redoDepth: 1,
    });

    await core.dispatch({ type: 'spreadsheet:redo' });
    expect(core.getSnapshot().document.workbook.sheets[0].cells?.['A1']?.value).toBe('committed');
    expect(core.getSnapshot().document.workbook.sheets[0].cells?.['A2']?.value).toBe('drifted');
  });
});

describe('readonly mode', () => {
  let core: SpreadsheetCore;
  let sheetId: string;

  beforeEach(() => {
    const doc = createEmptyDocument();
    sheetId = doc.workbook.sheets[0].id;
    core = createSpreadsheetCore({ document: doc, readonly: true });
  });

  it('should reject setCellValue in readonly mode', async () => {
    const result = await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
      value: 'Test',
    });
    expect(result.ok).toBe(false);
    expect(result.error).toBe('Document is readonly');
  });

  it('should allow setSelection in readonly mode', async () => {
    const result = await core.dispatch({
      type: 'spreadsheet:setSelection',
      selection: { kind: 'cell', sheetId, anchor: { sheetId, address: 'A1', row: 0, col: 0 } },
    });
    expect(result.ok).toBe(true);
  });

  it('should report readonly in snapshot', () => {
    expect(core.getSnapshot().readonly).toBe(true);
  });

  it('should reject undo in readonly mode', async () => {
    const result = await core.dispatch({ type: 'spreadsheet:undo' });
    expect(result.ok).toBe(false);
    expect(result.error).toBe('Document is readonly');
  });

  it('should reject redo in readonly mode', async () => {
    const result = await core.dispatch({ type: 'spreadsheet:redo' });
    expect(result.ok).toBe(false);
    expect(result.error).toBe('Document is readonly');
  });
});

describe('replaceDocument/exportDocument', () => {
  it('should replace document', () => {
    const doc1 = createEmptyDocument('doc1');
    const doc2 = createEmptyDocument('doc2');
    const core = createSpreadsheetCore({ document: doc1 });

    core.replaceDocument(doc2);
    expect(core.getSnapshot().document.id).toBe('doc2');
    expect(core.getSnapshot().dirty).toBe(false);
    expect(core.getSnapshot().history.canUndo).toBe(false);
  });

  it('should export document', async () => {
    const doc = createEmptyDocument();
    const core = createSpreadsheetCore({ document: doc });
    const sheetId = doc.workbook.sheets[0].id;

    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
      value: 'Export me',
    });

    const exported = core.exportDocument();
    expect(exported.workbook.sheets[0].cells?.['A1']?.value).toBe('Export me');
  });

  it('should clone replaced and exported documents to avoid aliasing', () => {
    const doc1 = createEmptyDocument('doc1');
    const doc2 = createEmptyDocument('doc2');
    doc2.name = 'Doc2';
    const core = createSpreadsheetCore({ document: doc1 });

    core.replaceDocument(doc2);
    doc2.name = 'mutated-outside';

    expect(core.getSnapshot().document.name).toBe('Doc2');

    const exported = core.exportDocument();
    exported.name = 'mutated-export';

    expect(core.getSnapshot().document.name).toBe('Doc2');
  });

  it('accepts the current document as the saved baseline without resetting view state', async () => {
    const doc = createEmptyDocument('doc-accept-saved');
    const sheetId = doc.workbook.sheets[0].id;
    const core = createSpreadsheetCore({ document: doc });

    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
      value: 'saved',
    });
    await core.dispatch({
      type: 'spreadsheet:setSelection',
      selection: {
        kind: 'cell',
        sheetId,
        anchor: { sheetId, address: 'A1', row: 0, col: 0 },
      },
    });

    expect(core.getSnapshot().dirty).toBe(true);
    expect(core.getSnapshot().selection.kind).toBe('cell');

    core.acceptCurrentDocumentAsSaved();

    expect(core.getSnapshot().dirty).toBe(false);
    expect(core.getSnapshot().document.workbook.sheets[0].cells?.['A1']?.value).toBe('saved');
    expect(core.getSnapshot().selection.kind).toBe('cell');
    expect(core.getSnapshot().history.canUndo).toBe(true);
  });

  it('recalculates formulas and clears stale editDraft on replaceDocument (arm5 P1-MA1.5-010)', () => {
    const doc1 = createEmptyDocument('doc1');
    const sheet1Id = doc1.workbook.sheets[0].id;
    const core = createSpreadsheetCore({ document: doc1 });
    core.startEditing({ sheetId: sheet1Id, address: 'A1', row: 0, col: 0 }, 'stale-draft');
    core.updateEditValue('edited-draft');
    expect(core.getEditValue()).toBe('edited-draft');

    const doc2 = createEmptyDocument('doc2');
    doc2.workbook.sheets[0].cells = {
      A1: { address: 'A1', row: 0, col: 0, value: 12 },
      A2: { address: 'A2', row: 1, col: 0, value: 30 },
      B1: { address: 'B1', row: 0, col: 1, value: 0, formula: '=SUM(A1:A2)' },
    };
    core.replaceDocument(doc2);

    expect(core.getEditValue()).toBe('');
    expect(core.getSnapshot().editing).toBeUndefined();
    expect(core.getSnapshot().document.workbook.sheets[0].cells?.['B1']?.value).toBe(42);
  });
});

describe('subscribe', () => {
  it('should notify listeners on state change', async () => {
    const doc = createEmptyDocument();
    const sheetId = doc.workbook.sheets[0].id;
    const core = createSpreadsheetCore({ document: doc });

    let notified = false;
    core.subscribe(() => {
      notified = true;
    });

    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
      value: 'Change',
    });

    expect(notified).toBe(true);
  });

  it('should unsubscribe', async () => {
    const doc = createEmptyDocument();
    const sheetId = doc.workbook.sheets[0].id;
    const core = createSpreadsheetCore({ document: doc });

    let count = 0;
    const unsub = core.subscribe(() => {
      count++;
    });
    unsub();

    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
      value: 'No notify',
    });

    expect(count).toBe(0);
  });
});

describe('command source', () => {
  it('should accept command source', async () => {
    const doc = createEmptyDocument();
    const sheetId = doc.workbook.sheets[0].id;
    const core = createSpreadsheetCore({ document: doc });

    const result = await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'A1', row: 0, col: 0 },
      value: 'toolbar action',
      source: 'toolbar',
    });

    expect(result.ok).toBe(true);
  });
});
