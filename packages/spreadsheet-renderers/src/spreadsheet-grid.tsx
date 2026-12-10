import { useEffect, useMemo, useRef, useState } from 'react';
import type { SpreadsheetFrozenPane } from '@nop-chaos/spreadsheet-core';
import { t } from '@nop-chaos/flux-i18n';
import { ContextMenu, ContextMenuTrigger } from '@nop-chaos/ui';
import {
  DEFAULT_COL_WIDTH,
  DEFAULT_ROW_HEIGHT,
  getAnchorCellFromSelection,
  getSelectedAxisInfo,
  rangesEqual,
  expandSortRangeToUsedColumns,
} from './spreadsheet-grid/constants.js';
import type { SpreadsheetGridProps } from './spreadsheet-grid/types.js';
import { buildSpreadsheetGridOffsets, buildSpreadsheetGridViewport } from './spreadsheet-grid/viewport.js';
import { useContextMenuActions } from './spreadsheet-grid/use-context-menu-actions.js';
import { SpreadsheetEditStatus } from './spreadsheet-grid/inline-controls.js';
import { SpreadsheetGridOverlayControls } from './spreadsheet-grid/overlay-controls.js';
import {
  SpreadsheetGridTableShell,
  type PendingKeyboardContextMenuRequest,
} from './spreadsheet-grid/table-shell.js';

export function SpreadsheetGrid({
  snapshot,
  bridge,
  rows,
  cols,
  columnWidths,
  rowHeights,
  selectedCell,
  selection,
  editingCell,
  editValue,
  editSaveState,
  fillHandleState,
  isInRange,
  isFillPreview,
  getSelectedRange,
  getMergeInfo,
  onCellClick,
  onCellDoubleClick,
  onCellMouseDown,
  onCellMouseEnter,
  onCellKeyExtend,
  onSelectRow,
  onSelectColumn,
  onSelectAll,
  onColumnResizeStart,
  onRowResizeStart,
  onFillHandleMouseDown,
  onFillHandleDoubleClick,
  onEditValueChange,
  onEditSave,
  onEditCancel,
  dropTargetCell,
  draggingField,
  getCellMetadata,
  onFieldDragOver,
  onFieldDragLeave,
  readonly,
}: SpreadsheetGridProps) {
  const clampCell = (row: number, col: number) => ({
      row: Math.max(0, Math.min(rows - 1, row)),
      col: Math.max(0, Math.min(cols - 1, col)),
    });
  const frozen: SpreadsheetFrozenPane | undefined = snapshot.activeSheet?.frozen;
  const activeSheetId = snapshot.activeSheet?.id ?? '';
  const selectedRange = getSelectedRange();
  const selectionAnchorCell = getAnchorCellFromSelection(selection);
  const selectedRowInfo = getSelectedAxisInfo(selection, 'row');
  const selectedColumnInfo = getSelectedAxisInfo(selection, 'column');
  const canUseRowStructureActions =
    selection.kind === 'cell' || selection.kind === 'range' || selection.kind === 'row';
  const canUseColumnStructureActions =
    selection.kind === 'cell' || selection.kind === 'range' || selection.kind === 'column';
  const canResizeRow = selection.kind === 'row' && selectedRowInfo?.count === 1;
  const canResizeColumn = selection.kind === 'column' && selectedColumnInfo?.count === 1;
  const canSort = !!selectedRange && canUseColumnStructureActions;
  const canFilter = !!selectionAnchorCell && !!activeSheetId && selection.kind === 'cell';
  const sortRange = selectedRange
        ? expandSortRangeToUsedColumns(selectedRange, snapshot.activeSheet?.cells)
        : null;
  const canMerge =
    !!selectedRange &&
    (selectedRange.startRow !== selectedRange.endRow ||
      selectedRange.startCol !== selectedRange.endCol);
  const canUnmerge =
    !!selectedRange &&
    (snapshot.activeSheet?.merges ?? []).some((merge) => rangesEqual(selectedRange, merge));
  const canFreeze = !!selectionAnchorCell && !!activeSheetId && selection.kind !== 'sheet';
  const hasActiveRowFilters = (snapshot.activeSheet?.filters?.columns?.length ?? 0) > 0;
  const filteredColumnSet = new Set((snapshot.activeSheet?.filters?.columns ?? []).map((entry) => entry.col));

  const contextActions = useContextMenuActions({
    bridge,
    selectedRange,
    selectionAnchorCell,
    selectedRowInfo,
    selectedColumnInfo,
    selectedRowIndexes: selection.kind === 'row' ? selection.rows : undefined,
    selectedColumnIndexes: selection.kind === 'column' ? selection.columns : undefined,
    sortRange,
    activeSheetId,
    cells: snapshot.activeSheet?.cells,
  });

  const scrollRef = useRef<HTMLDivElement>(null);
  const pendingKeyboardContextMenuRef = useRef<PendingKeyboardContextMenuRequest | null>(null);
  const [resizeDialog, setResizeDialog] = useState<
    | { axis: 'row'; index: number; size: string }
    | { axis: 'column'; index: number; size: string }
    | null
  >(null);
  const [viewportHeight, setViewportHeight] = useState(600);
  const [viewportWidth, setViewportWidth] = useState(800);
  // Scroll events fire above frame rate; a per-event store round-trip re-rendered
  // the whole page per tick. Local scroll state drives the virtual window at
  // rAF cadence; the store copy is persisted per frame for restart fidelity.
  const [localScroll, setLocalScroll] = useState<{ x: number; y: number } | null>(null);
  const scrollRafRef = useRef<number | null>(null);
  const keyboardCellRef = useRef<{ row: number; col: number }>(selectedCell ?? { row: 0, col: 0 });

  // P1-MA5.3-001 (plan 742): after cell edit commits (editingCell -> null),
  // refocus the grid scroll container so keyboard interactions (arrows,
  // Ctrl+Z, typing) continue working. Without this, focus falls to <body>
  // and the entire grid keyboard face goes dark.
  const prevEditingRef = useRef(false);
  useEffect(() => {
    const isEditing = editingCell != null;
    if (prevEditingRef.current && !isEditing) {
      requestAnimationFrame(() => {
        scrollRef.current?.focus();
      });
    }
    prevEditingRef.current = isEditing;
  }, [editingCell]);

  useEffect(() => {
    keyboardCellRef.current = selectedCell ?? { row: 0, col: 0 };
  }, [selectedCell]);

  useEffect(() => {
    const pending = pendingKeyboardContextMenuRef.current;
    if (!pending) {
      return;
    }

    const ready =
      pending.axis === 'row'
        ? selection.kind === 'row' && selectedRowInfo?.count === 1 && selectedRowInfo.start === pending.index
        : selection.kind === 'column' && selectedColumnInfo?.count === 1 && selectedColumnInfo.start === pending.index;

    if (!ready) {
      return;
    }

    pendingKeyboardContextMenuRef.current = null;
    pending.element.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
  }, [selectedColumnInfo, selectedRowInfo, selection.kind]);

  const openResizeDialog = (axis: 'row' | 'column', index: number) => {
      const currentSize =
        axis === 'row' ? String(rowHeights[index] ?? DEFAULT_ROW_HEIGHT) : String(columnWidths[index] ?? DEFAULT_COL_WIDTH);
      setResizeDialog({ axis, index, size: currentSize });
    };

  const submitResizeDialog = async () => {
    if (!resizeDialog) {
      return;
    }

    const nextSize = Number(resizeDialog.size);
    if (!Number.isFinite(nextSize) || nextSize <= 0) {
      return;
    }

    if (resizeDialog.axis === 'row') {
      await contextActions.handleContextResizeRow(nextSize);
    } else {
      await contextActions.handleContextResizeColumn(nextSize);
    }

    setResizeDialog(null);
  };

  const moveSelection = (nextRow: number, nextCol: number) => {
      const next = clampCell(nextRow, nextCol);
      keyboardCellRef.current = next;
      onCellClick(next.row, next.col);
      requestAnimationFrame(() => {
        const cell = scrollRef.current?.querySelector(
          `td[data-row="${next.row}"][data-col="${next.col}"]`,
        ) as HTMLElement | null;
        cell?.focus();
      });
    };

  const extendSelection = (nextRow: number, nextCol: number) => {
      const next = clampCell(nextRow, nextCol);
      keyboardCellRef.current = next;
      onCellKeyExtend?.(next.row, next.col);
    };

  const focusGridRoot = () => {
      scrollRef.current?.focus();
    };

  const handleGridCellClick = (row: number, col: number) => {
      keyboardCellRef.current = clampCell(row, col);
      onCellClick(row, col);
      focusGridRoot();
    };

  const handleGridCellMouseDown = (row: number, col: number, event: React.MouseEvent) => {
      keyboardCellRef.current = clampCell(row, col);
      onCellMouseDown(row, col, event);
    };

  const handleGridCellDoubleClick = (row: number, col: number) => {
      keyboardCellRef.current = clampCell(row, col);
      onCellDoubleClick(row, col);
    };

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    if (el.clientHeight !== viewportHeight) setViewportHeight(el.clientHeight);
    if (el.clientWidth !== viewportWidth) setViewportWidth(el.clientWidth);
    if (scrollRafRef.current !== null) {
      cancelAnimationFrame(scrollRafRef.current);
    }
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null;
      setLocalScroll({ x: el.scrollLeft, y: el.scrollTop });
      void bridge.dispatch({
        type: 'spreadsheet:setViewport',
        viewport: {
          scrollX: el.scrollLeft,
          scrollY: el.scrollTop,
          zoom: snapshot.runtime.zoom,
        },
      });
    });
  };

  useEffect(
    () => () => {
      if (scrollRafRef.current !== null) {
        cancelAnimationFrame(scrollRafRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) {
      return;
    }
    // A user scroll in flight (rAF pending, store not yet caught up) must not
    // be snapped back to the stale store viewport by this sync pass.
    if (scrollRafRef.current === null && el.scrollTop !== snapshot.runtime.viewport.scrollY) {
      el.scrollTop = snapshot.runtime.viewport.scrollY;
    }
    if (scrollRafRef.current === null && el.scrollLeft !== snapshot.runtime.viewport.scrollX) {
      el.scrollLeft = snapshot.runtime.viewport.scrollX;
    }
    if (el.clientHeight !== viewportHeight) {
      setViewportHeight(el.clientHeight);
    }
    if (el.clientWidth !== viewportWidth) {
      setViewportWidth(el.clientWidth);
    }
  }, [snapshot.runtime.viewport.scrollX, snapshot.runtime.viewport.scrollY, viewportHeight, viewportWidth]);

  const offsets = useMemo(
    () =>
      buildSpreadsheetGridOffsets({
        rows,
        cols,
        columnWidths,
        rowHeights,
      }),
    [rows, cols, columnWidths, rowHeights],
  );

  const scrollX = localScroll?.x ?? snapshot.runtime.viewport.scrollX;
  const scrollY = localScroll?.y ?? snapshot.runtime.viewport.scrollY;
  const viewport = useMemo(
    () =>
      buildSpreadsheetGridViewport({
        rows,
        cols,
        columnWidths,
        rowHeights,
        selection,
        snapshot,
        selectedCell,
        frozen,
        scrollTop: scrollY,
        scrollLeft: scrollX,
        viewportHeight,
        viewportWidth,
      }, offsets),
    [
      rows,
      cols,
      columnWidths,
      rowHeights,
      selection,
      snapshot,
      selectedCell,
      frozen,
      scrollY,
      scrollX,
      viewportHeight,
      viewportWidth,
      offsets,
    ],
  );

  const isDraggingRef = useRef(false);
  const lastDragCellRef = useRef<{ row: number; col: number } | null>(null);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDraggingRef.current || e.buttons !== 1) {
        isDraggingRef.current = false;
        return;
      }
      const target = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
      if (!target) return;
      const td = target.closest('td[data-row][data-col]') as HTMLElement | null;
      if (!td) return;
      const r = Number(td.dataset.row);
      const c = Number(td.dataset.col);
      if (isNaN(r) || isNaN(c)) return;
      const last = lastDragCellRef.current;
      if (last && last.row === r && last.col === c) return;
      lastDragCellRef.current = { row: r, col: c };
      onCellMouseEnter(r, c);
    };

    const handleMouseUp = () => {
      isDraggingRef.current = false;
      lastDragCellRef.current = null;
    };

    window.addEventListener('mousemove', handleMouseMove, true);
    window.addEventListener('mouseup', handleMouseUp, true);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove, true);
      window.removeEventListener('mouseup', handleMouseUp, true);
    };
  }, [onCellMouseEnter]);

  return (
    <ContextMenu>
      <ContextMenuTrigger
        ref={scrollRef}
        data-slot="spreadsheet-grid"
        data-fill-dragging={fillHandleState.isFilling || undefined}
        style={{ overflow: 'auto', position: 'relative' }}
        tabIndex={0}
        role="grid"
        aria-label={t('flux.spreadsheet.gridAriaLabel')}
        aria-activedescendant={viewport.mountedSelectedCellId}
        onScroll={handleScroll}
        onKeyDown={(event) => {
          if (editingCell) {
            return;
          }

          const active = keyboardCellRef.current;

          if (event.key === 'ArrowUp') {
            event.preventDefault();
            if (event.shiftKey) extendSelection(active.row - 1, active.col);
            else moveSelection(active.row - 1, active.col);
            return;
          }
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            if (event.shiftKey) extendSelection(active.row + 1, active.col);
            else moveSelection(active.row + 1, active.col);
            return;
          }
          if (event.key === 'ArrowLeft') {
            event.preventDefault();
            if (event.shiftKey) extendSelection(active.row, active.col - 1);
            else moveSelection(active.row, active.col - 1);
            return;
          }
          if (event.key === 'ArrowRight') {
            event.preventDefault();
            if (event.shiftKey) extendSelection(active.row, active.col + 1);
            else moveSelection(active.row, active.col + 1);
            return;
          }
          if (event.key === 'Enter') {
            if (readonly) {
              return;
            }
            event.preventDefault();
            onCellDoubleClick(active.row, active.col);
            return;
          }
          if (event.key === 'F2') {
            if (readonly) {
              return;
            }
            event.preventDefault();
            onCellDoubleClick(active.row, active.col);
            return;
          }
          if (
            event.key.length === 1 &&
            !event.ctrlKey &&
            !event.metaKey &&
            !event.altKey
          ) {
            if (readonly) {
              return;
            }
            event.preventDefault();
            onCellClick(active.row, active.col);
            onCellDoubleClick(active.row, active.col);
            onEditValueChange(event.key);
          }
        }}
        onMouseDown={(e) => {
          if (e.button === 0 && (e.target as HTMLElement).closest('td[data-row][data-col]')) {
            isDraggingRef.current = true;
            lastDragCellRef.current = null;
          }
        }}
      >
        <SpreadsheetGridTableShell
          snapshot={snapshot}
          viewport={viewport}
          activeSheetId={activeSheetId}
          selectedCell={selectedCell}
          selection={selection}
          selectedRange={selectedRange}
          editingCell={editingCell}
          editValue={editValue}
          columnWidths={columnWidths}
          rowHeights={rowHeights}
          filteredColumnSet={filteredColumnSet}
          dropTargetCell={dropTargetCell}
          draggingField={draggingField}
          readonly={readonly}
          getMergeInfo={getMergeInfo}
          getCellMetadata={getCellMetadata}
          isInRange={isInRange}
          isFillPreview={isFillPreview}
           onCellClick={handleGridCellClick}
           onCellDoubleClick={handleGridCellDoubleClick}
           onCellMouseDown={handleGridCellMouseDown}
          onCellMouseEnter={onCellMouseEnter}
          onSelectRow={onSelectRow}
          onSelectColumn={onSelectColumn}
          onSelectAll={onSelectAll}
          onColumnResizeStart={onColumnResizeStart}
          onRowResizeStart={onRowResizeStart}
          onFillHandleMouseDown={onFillHandleMouseDown}
          onFillHandleDoubleClick={onFillHandleDoubleClick}
          onEditValueChange={onEditValueChange}
          onEditSave={onEditSave}
          onEditCancel={onEditCancel}
          onFieldDragOver={onFieldDragOver}
          onFieldDragLeave={onFieldDragLeave}
          onKeyboardContextMenuRequest={(request) => {
            pendingKeyboardContextMenuRef.current = request;
          }}
        />
      </ContextMenuTrigger>
      {editingCell ? <SpreadsheetEditStatus state={editSaveState} /> : null}
      <SpreadsheetGridOverlayControls
        contextActions={contextActions}
        selectedRange={selectedRange}
        selectionAnchorCell={selectionAnchorCell}
        activeSheetId={activeSheetId}
        canSort={canSort}
        canFilter={canFilter}
        canMerge={canMerge}
        canUnmerge={canUnmerge}
        canFreeze={canFreeze}
        canUseRowStructureActions={canUseRowStructureActions}
        canUseColumnStructureActions={canUseColumnStructureActions}
        canResizeRow={canResizeRow}
        canResizeColumn={canResizeColumn}
        hasActiveRowFilters={hasActiveRowFilters}
        readOnly={readonly}
        selectedRowInfo={selectedRowInfo}
        selectedColumnInfo={selectedColumnInfo}
        resizeDialog={resizeDialog}
        setResizeDialog={setResizeDialog}
        openResizeDialog={openResizeDialog}
        submitResizeDialog={submitResizeDialog}
      />
      </ContextMenu>
    );
}
