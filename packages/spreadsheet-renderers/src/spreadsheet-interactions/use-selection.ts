import { useCallback, useMemo, useRef, useState } from 'react';
import {
  cellAddress,
  type SpreadsheetRange,
  type SpreadsheetSelection,
} from '@nop-chaos/spreadsheet-core';
import { t } from '@nop-chaos/flux-i18n';
import type { SpreadsheetBridge, SpreadsheetHostSnapshot } from '../bridge.js';
import { formatFailureMessage, isAbortLike } from './error-format.js';
import { DEFAULT_GRID_COLS, DEFAULT_GRID_ROWS } from './grid-dimensions.js';

export interface DragState {
  isDragging: boolean;
  startRow: number;
  startCol: number;
  endRow: number;
  endCol: number;
}

export interface SelectionDimensions {
  rows: number;
  cols: number;
}

function createRange(
  sheetId: string,
  startRow: number,
  startCol: number,
  endRow: number,
  endCol: number,
): SpreadsheetRange {
  return {
    sheetId,
    startRow: Math.min(startRow, endRow),
    startCol: Math.min(startCol, endCol),
    endRow: Math.max(startRow, endRow),
    endCol: Math.max(startCol, endCol),
  };
}

function isSameRange(left: SpreadsheetRange | null, right: SpreadsheetRange | null): boolean {
  if (left === right) {
    return true;
  }
  if (!left || !right) {
    return false;
  }
  return (
    left.sheetId === right.sheetId &&
    left.startRow === right.startRow &&
    left.startCol === right.startCol &&
    left.endRow === right.endRow &&
    left.endCol === right.endCol
  );
}

export function useSelection(
  snapshot: SpreadsheetHostSnapshot,
  bridge: SpreadsheetBridge,
  sheetId: string,
  addLog: (msg: string) => void,
  addFailureLog: (msg: string) => void,
  dimensions?: SelectionDimensions,
) {
  const totalRows = dimensions?.rows ?? DEFAULT_GRID_ROWS;
  const totalCols = dimensions?.cols ?? DEFAULT_GRID_COLS;

  const selectedCell = useMemo(
    () =>
      snapshot.activeCell ? { row: snapshot.activeCell.row, col: snapshot.activeCell.col } : null,
    [snapshot.activeCell],
  );
  const [previewRange, setPreviewRange] = useState<SpreadsheetRange | null>(null);
  const dragStateRef = useRef<DragState>({
    isDragging: false,
    startRow: -1,
    startCol: -1,
    endRow: -1,
    endCol: -1,
  });
  const hasDraggedRef = useRef(false);
  // Range anchor for Shift+click / Shift+Arrow extension.
  const selectionAnchorRef = useRef<{ row: number; col: number } | null>(null);
  // A modifier click must not be overridden by the trailing onClick handler.
  const modifierClickRef = useRef(false);

  const settleSelectionDispatch = useCallback(
    async (work: () => Promise<unknown>, successLog?: string) => {
      try {
        await work();
        if (successLog) {
          addLog(successLog);
        }
      } catch (error) {
        if (!isAbortLike(error)) {
          addFailureLog(formatFailureMessage(t('flux.spreadsheet.selectionFailed'), error));
        }
      }
    },
    [addFailureLog, addLog],
  );

  const commitEditingCell = useCallback(async () => {
    const core = bridge.getCore();
    const editingState = core.getSnapshot().editing;
    if (!editingState) {
      return;
    }

    const { cell } = editingState;
    if (cell.row < 0 || cell.col < 0 || cell.row >= totalRows || cell.col >= totalCols) {
      core.clearEditing();
      return;
    }

    const addr = cellAddress(cell.row, cell.col);
    const value = core.commitEditValue();
    core.clearEditing();

    const targetSheetId = cell.sheetId || sheetId;
    const isFormula = typeof value === 'string' && value.trim().startsWith('=');
    try {
      await bridge.dispatch(
        isFormula
          ? {
              type: 'spreadsheet:setCellFormula',
              cell: { sheetId: targetSheetId, address: addr, row: cell.row, col: cell.col },
              formula: value.trim(),
            }
          : {
              type: 'spreadsheet:setCellValue',
              cell: { sheetId: targetSheetId, address: addr, row: cell.row, col: cell.col },
              value,
            },
      );
    } catch (error) {
      if (!isAbortLike(error)) {
        addFailureLog(formatFailureMessage(t('flux.spreadsheet.cellSaveFailed'), error));
      }
    }
  }, [addFailureLog, bridge, sheetId, totalCols, totalRows]);

  const syncSelectionToCore = useCallback(
    async (selection: SpreadsheetSelection) => {
      await bridge.dispatch({ type: 'spreadsheet:setSelection', selection });
    },
    [bridge],
  );

  const requestSelectedCell = useCallback(
    async (cell: { row: number; col: number } | null) => {
      if (cell) {
        await syncSelectionToCore({
          kind: 'cell',
          sheetId,
          anchor: {
            sheetId,
            address: cellAddress(cell.row, cell.col),
            row: cell.row,
            col: cell.col,
          },
        });
      } else {
        await syncSelectionToCore({ kind: 'none' });
      }
    },
    [sheetId, syncSelectionToCore],
  );

  const setSelectedCell = useCallback(
    (cell: { row: number; col: number } | null) => {
      void settleSelectionDispatch(() => requestSelectedCell(cell));
    },
    [requestSelectedCell, settleSelectionDispatch],
  );

  const syncRangeSelectionToCore = useCallback(
    async (range: SpreadsheetRange) => {
      await syncSelectionToCore({
        kind: 'range',
        sheetId,
        range,
        anchor: {
          sheetId,
          address: cellAddress(range.startRow, range.startCol),
          row: range.startRow,
          col: range.startCol,
        },
      });
    },
    [sheetId, syncSelectionToCore],
  );

  const dispatchSelection = useCallback(
    async (selection: SpreadsheetSelection, successLog?: string) => {
      await settleSelectionDispatch(() => syncSelectionToCore(selection), successLog);
    },
    [settleSelectionDispatch, syncSelectionToCore],
  );

  const getSelectedRange = useCallback((): SpreadsheetRange | null => {
    if (previewRange) {
      return previewRange;
    }
    if (snapshot.activeRange) {
      return snapshot.activeRange;
    }
    if (snapshot.selection.kind === 'row' && snapshot.selection.rows?.length) {
      const rows = [...snapshot.selection.rows].sort((a, b) => a - b);
      return createRange(sheetId, rows[0]!, 0, rows[rows.length - 1]!, totalCols - 1);
    }
    if (snapshot.selection.kind === 'column' && snapshot.selection.columns?.length) {
      const columns = [...snapshot.selection.columns].sort((a, b) => a - b);
      return createRange(sheetId, 0, columns[0]!, totalRows - 1, columns[columns.length - 1]!);
    }
    if (snapshot.selection.kind === 'sheet') {
      return createRange(sheetId, 0, 0, totalRows - 1, totalCols - 1);
    }
    const state = dragStateRef.current;
    if (state.startRow >= 0 && state.endRow >= 0) {
      return createRange(sheetId, state.startRow, state.startCol, state.endRow, state.endCol);
    }
    if (selectedCell) {
      return createRange(
        sheetId,
        selectedCell.row,
        selectedCell.col,
        selectedCell.row,
        selectedCell.col,
      );
    }
    return null;
  }, [
    previewRange,
    selectedCell,
    sheetId,
    snapshot.activeRange,
    snapshot.selection,
    totalCols,
    totalRows,
  ]);

  const isInRange = useCallback(
    (row: number, col: number): boolean => {
      const multi = snapshot.selection.kind === 'range' ? snapshot.selection.ranges : undefined;
      if (multi && multi.length > 0) {
        return multi.some(
          (r) => row >= r.startRow && row <= r.endRow && col >= r.startCol && col <= r.endCol,
        );
      }
      const range = getSelectedRange();
      if (!range) return false;
      return (
        row >= range.startRow && row <= range.endRow && col >= range.startCol && col <= range.endCol
      );
    },
    [getSelectedRange, snapshot.selection],
  );

  const handleCellClick = useCallback(
    (row: number, col: number) => {
      if (modifierClickRef.current) {
        modifierClickRef.current = false;
        hasDraggedRef.current = false;
        return;
      }
      if (!hasDraggedRef.current) {
        selectionAnchorRef.current = { row, col };
        dragStateRef.current = {
          isDragging: false,
          startRow: row,
          startCol: col,
          endRow: row,
          endCol: col,
        };
        setPreviewRange(null);
        void (async () => {
          await commitEditingCell();
          await settleSelectionDispatch(
            () => requestSelectedCell({ row, col }),
            `Selected ${cellAddress(row, col)}`,
          );
        })();
      }
      hasDraggedRef.current = false;
    },
    [commitEditingCell, requestSelectedCell, settleSelectionDispatch],
  );

  const handleCellMouseDown = useCallback(
    (row: number, col: number, e: React.MouseEvent) => {
      if (e.button !== 0) return;
      e.preventDefault();
      hasDraggedRef.current = false;
      const anchor = selectionAnchorRef.current ?? selectedCell;

      if (e.shiftKey && anchor) {
        // Excel: Shift+click extends the range from the anchor.
        modifierClickRef.current = true;
        dragStateRef.current = {
          isDragging: true,
          startRow: anchor.row,
          startCol: anchor.col,
          endRow: row,
          endCol: col,
        };
        const range = createRange(sheetId, anchor.row, anchor.col, row, col);
        setPreviewRange(range);
        void dispatchSelection(
          {
            kind: 'range',
            sheetId,
            range,
            anchor: {
              sheetId,
              address: cellAddress(anchor.row, anchor.col),
              row: anchor.row,
              col: anchor.col,
            },
          },
          `Selected range ${cellAddress(range.startRow, range.startCol)}:${cellAddress(range.endRow, range.endCol)}`,
        );
        return;
      }

      if (e.metaKey || e.ctrlKey) {
        // Excel: Ctrl/Cmd+click toggles a non-contiguous cell in the selection.
        modifierClickRef.current = true;
        const clicked: SpreadsheetRange = createRange(sheetId, row, col, row, col);
        const existing =
          snapshot.selection.kind === 'range'
            ? [...(snapshot.selection.ranges ?? (snapshot.selection.range ? [snapshot.selection.range] : []))]
            : getSelectedRange()
              ? [getSelectedRange()!]
              : [];
        const withoutClicked = existing.filter(
          (r) =>
            !(
              r.startRow === clicked.startRow &&
              r.endRow === clicked.endRow &&
              r.startCol === clicked.startCol &&
              r.endCol === clicked.endCol
            ),
        );
        const toggledOff = withoutClicked.length !== existing.length;
        const ranges = toggledOff ? withoutClicked : [...existing, clicked];
        if (ranges.length === 0) {
          void dispatchSelection({ kind: 'none' });
        } else {
          void dispatchSelection({
            kind: 'range',
            sheetId,
            range: ranges[ranges.length - 1],
            ranges,
            anchor: {
              sheetId,
              address: cellAddress(row, col),
              row,
              col,
            },
          });
        }
        return;
      }

      selectionAnchorRef.current = { row, col };
      dragStateRef.current = {
        isDragging: true,
        startRow: row,
        startCol: col,
        endRow: row,
        endCol: col,
      };
      setPreviewRange(createRange(sheetId, row, col, row, col));
      void settleSelectionDispatch(() => requestSelectedCell({ row, col }));
    },
    [dispatchSelection, getSelectedRange, requestSelectedCell, selectedCell, settleSelectionDispatch, sheetId, snapshot.selection],
  );

  // Shift+Arrow keyboard extension (Excel semantics). The anchor is the last
  // unmodified cell; the extended end becomes the new active cell.
  const handleCellKeyExtend = useCallback(
    (row: number, col: number) => {
      const anchor = selectionAnchorRef.current ?? selectedCell ?? { row, col };
      const range = createRange(sheetId, anchor.row, anchor.col, row, col);
      setPreviewRange(range);
      void dispatchSelection(
        {
          kind: 'range',
          sheetId,
          range,
          anchor: {
            sheetId,
            address: cellAddress(anchor.row, anchor.col),
            row: anchor.row,
            col: anchor.col,
          },
        },
        `Selected range ${cellAddress(range.startRow, range.startCol)}:${cellAddress(range.endRow, range.endCol)}`,
      );
    },
    [dispatchSelection, selectedCell, sheetId],
  );

  const handleCellMouseEnter = useCallback(
    (row: number, col: number) => {
      if (dragStateRef.current.isDragging) {
        hasDraggedRef.current = true;
        dragStateRef.current = { ...dragStateRef.current, endRow: row, endCol: col };
        const nextRange = createRange(
          sheetId,
          dragStateRef.current.startRow,
          dragStateRef.current.startCol,
          row,
          col,
        );
        setPreviewRange((current) => (isSameRange(current, nextRange) ? current : nextRange));
      }
    },
    [sheetId],
  );

  const handleMouseUp = useCallback(
    (
      isResizing: boolean,
      onResizeEnd: () => void,
      getSelectedRangeFn: () => SpreadsheetRange | null,
    ) => {
      if (dragStateRef.current.isDragging) {
        dragStateRef.current = { ...dragStateRef.current, isDragging: false };
        const range = getSelectedRangeFn();
        if (range && hasDraggedRef.current) {
          setPreviewRange(null);
          void settleSelectionDispatch(
            () => syncRangeSelectionToCore(range),
            `Selected range ${cellAddress(range.startRow, range.startCol)}:${cellAddress(range.endRow, range.endCol)}`,
          );
        } else {
          setPreviewRange(null);
        }
      }
      if (isResizing) {
        onResizeEnd();
      }
    },
    [settleSelectionDispatch, syncRangeSelectionToCore],
  );

  const handleSelectRow = useCallback(
    (row: number, extend = false) => {
      dragStateRef.current = {
        isDragging: false,
        startRow: row,
        startCol: 0,
        endRow: row,
        endCol: 0,
      };
      setPreviewRange(null);
      void settleSelectionDispatch(
        () => bridge.dispatch({ type: 'spreadsheet:selectRow', sheetId, row, extend }),
        `Selected row ${row + 1}`,
      );
    },
    [bridge, settleSelectionDispatch, sheetId],
  );

  const handleSelectColumn = useCallback(
    (col: number, extend = false) => {
      dragStateRef.current = {
        isDragging: false,
        startRow: 0,
        startCol: col,
        endRow: 0,
        endCol: col,
      };
      setPreviewRange(null);
      void settleSelectionDispatch(
        () => bridge.dispatch({ type: 'spreadsheet:selectColumn', sheetId, col, extend }),
        `Selected column ${cellAddress(0, col).replace(/[0-9]/g, '')}`,
      );
    },
    [bridge, settleSelectionDispatch, sheetId],
  );

  const handleSelectAll = useCallback(() => {
    dragStateRef.current = { isDragging: false, startRow: 0, startCol: 0, endRow: 0, endCol: 0 };
    setPreviewRange(null);
    void settleSelectionDispatch(
      () => bridge.dispatch({ type: 'spreadsheet:selectAll', sheetId }),
      'Selected entire sheet',
    );
  }, [bridge, settleSelectionDispatch, sheetId]);

  return {
    selectedCell,
    setSelectedCell,
    dragStateRef,
    hasDraggedRef,
    getSelectedRange,
    isInRange,
    handleCellClick,
    handleCellMouseDown,
    handleCellMouseEnter,
    handleCellKeyExtend,
    handleMouseUp,
    handleSelectRow,
    handleSelectColumn,
    handleSelectAll,
  };
}
