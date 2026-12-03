import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createEmptyDocument, createSpreadsheetCore } from '@nop-chaos/spreadsheet-core';
import { createSpreadsheetBridge, type SpreadsheetBridge } from '../bridge.js';
import { useContextMenuActions } from './use-context-menu-actions.js';

describe('useContextMenuActions non-contiguous delete transaction rollback (arm5 P1-MA2.2-004)', () => {
  it('rolls back open transaction when non-contiguous deleteRow rejects mid-loop', async () => {
    const doc = createEmptyDocument('ctx-delete-rows-reject');
    const sheetId = doc.workbook.sheets[0].id;
    doc.workbook.sheets[0].cells = {
      A1: { address: 'A1', row: 0, col: 0, value: 'r0' },
      A2: { address: 'A2', row: 1, col: 0, value: 'r1' },
      A3: { address: 'A3', row: 2, col: 0, value: 'r2' },
    };
    const core = createSpreadsheetCore({ document: doc });
    const baseBridge = createSpreadsheetBridge(core);
    let deleteCalls = 0;
    const dispatchedTypes: string[] = [];
    const bridge: SpreadsheetBridge = {
      ...baseBridge,
      dispatch: vi.fn(async (command) => {
        dispatchedTypes.push(command.type);
        if (command.type === 'spreadsheet:deleteRow') {
          deleteCalls += 1;
          if (deleteCalls === 2) {
            throw new Error('simulated deleteRow failure');
          }
        }
        return baseBridge.dispatch(command);
      }),
    };

    const { result } = renderHook(() =>
      useContextMenuActions({
        bridge,
        selectedRange: null,
        selectionAnchorCell: null,
        selectedRowInfo: null,
        selectedColumnInfo: null,
        selectedRowIndexes: [0, 2],
        sortRange: null,
        activeSheetId: sheetId,
        cells: doc.workbook.sheets[0].cells,
      }),
    );

    await expect(result.current.handleContextDeleteRow()).rejects.toThrow(
      'simulated deleteRow failure',
    );
    expect(dispatchedTypes).toContain('spreadsheet:beginTransaction');
    expect(dispatchedTypes).toContain('spreadsheet:rollbackTransaction');
    expect(dispatchedTypes).not.toContain('spreadsheet:commitTransaction');

    // Document was restored and transaction is closed (next mutation creates a normal undo entry)
    expect(core.getSnapshot().document.workbook.sheets[0].cells?.['A3']?.value).toBe('r2');
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'B1', row: 0, col: 1 },
      value: 'after-rollback',
    });
    expect(core.getSnapshot().history.undoDepth).toBe(1);
  });

  it('rolls back open transaction when non-contiguous deleteColumn returns ok:false mid-loop', async () => {
    const doc = createEmptyDocument('ctx-delete-cols-fail');
    const sheetId = doc.workbook.sheets[0].id;
    doc.workbook.sheets[0].cells = {
      A1: { address: 'A1', row: 0, col: 0, value: 'c0' },
      B1: { address: 'B1', row: 0, col: 1, value: 'c1' },
      C1: { address: 'C1', row: 0, col: 2, value: 'c2' },
    };
    const core = createSpreadsheetCore({ document: doc });
    const baseBridge = createSpreadsheetBridge(core);
    let deleteCalls = 0;
    const dispatchedTypes: string[] = [];
    const bridge: SpreadsheetBridge = {
      ...baseBridge,
      dispatch: vi.fn(async (command) => {
        dispatchedTypes.push(command.type);
        if (command.type === 'spreadsheet:deleteColumn') {
          deleteCalls += 1;
          if (deleteCalls === 2) {
            return { ok: false, changed: false, error: 'protected column' };
          }
        }
        return baseBridge.dispatch(command);
      }),
    };

    const { result } = renderHook(() =>
      useContextMenuActions({
        bridge,
        selectedRange: null,
        selectionAnchorCell: null,
        selectedRowInfo: null,
        selectedColumnInfo: null,
        selectedColumnIndexes: [0, 2],
        sortRange: null,
        activeSheetId: sheetId,
        cells: doc.workbook.sheets[0].cells,
      }),
    );

    await result.current.handleContextDeleteColumn();
    expect(dispatchedTypes).toContain('spreadsheet:beginTransaction');
    expect(dispatchedTypes).toContain('spreadsheet:rollbackTransaction');
    expect(dispatchedTypes).not.toContain('spreadsheet:commitTransaction');

    // Document was restored and transaction is closed
    expect(core.getSnapshot().document.workbook.sheets[0].cells?.['C1']?.value).toBe('c2');
    await core.dispatch({
      type: 'spreadsheet:setCellValue',
      cell: { sheetId, address: 'D1', row: 0, col: 3 },
      value: 'after-rollback',
    });
    expect(core.getSnapshot().history.undoDepth).toBe(1);
  });
});
