import type {
  SpreadsheetDocument,
  SpreadsheetRange,
  SpreadsheetCellRef,
  ClipboardData,
  ClipboardCell,
  CellDocument,
} from '../types.js';
import { cellAddress, normalizeRange } from '../types.js';
import { shiftFormulaReferences } from '../formula/shift-references.js';
import { ensureSheetCells, resolveExistingCell, setCell, setCells, replaceSheet } from './document-access.js';

function deleteCells(sheet: import('../types.js').WorksheetDocument, keys: ReadonlyArray<string>) {
  if (!sheet.cells || keys.length === 0) {
    return sheet;
  }

  const cells = { ...sheet.cells };
  let changed = false;

  for (const key of keys) {
    if (!(key in cells)) {
      continue;
    }

    delete cells[key];
    changed = true;
  }

  return changed ? { ...sheet, cells } : sheet;
}

export function copyRangeToClipboard(
  doc: SpreadsheetDocument,
  sheetId: string,
  range: SpreadsheetRange,
  type: 'copy' | 'cut',
): ClipboardData {
  const sheet = doc.workbook.sheets.find((sheetDoc) => sheetDoc.id === sheetId);
  if (!sheet) {
    throw new Error(`Sheet not found: ${sheetId}`);
  }
  const normalized = normalizeRange(range);
  const rowCount = normalized.endRow - normalized.startRow + 1;
  const colCount = normalized.endCol - normalized.startCol + 1;
  const cells: ClipboardCell[][] = [];
  for (let rowOffset = 0; rowOffset < rowCount; rowOffset++) {
    const row: ClipboardCell[] = [];
    for (let colOffset = 0; colOffset < colCount; colOffset++) {
      const sourceCell =
        sheet.cells?.[
          cellAddress(normalized.startRow + rowOffset, normalized.startCol + colOffset)
        ];
      row.push({
        value: sourceCell?.value,
        formula: sourceCell?.formula,
        style: sourceCell?.style,
        comment: sourceCell?.comment,
        linkUrl: sourceCell?.linkUrl,
        numberFormat: sourceCell?.numberFormat,
      });
    }
    cells.push(row);
  }
  return { type, sourceSheetId: sheetId, range: normalized, cells, timestamp: Date.now() };
}

export function applyPasteCells(
  doc: SpreadsheetDocument,
  clipboard: ClipboardData,
  target: SpreadsheetCellRef,
): SpreadsheetDocument {
  const { doc: updated, sheet } = ensureSheetCells(doc, target.sheetId);
  const pasteEntries: Array<{ row: number; col: number; cell: CellDocument }> = [];
  for (let rowOffset = 0; rowOffset < clipboard.cells.length; rowOffset++) {
    for (let colOffset = 0; colOffset < clipboard.cells[rowOffset].length; colOffset++) {
      const targetRow = target.row + rowOffset;
      const targetCol = target.col + colOffset;
      const sourceCell = clipboard.cells[rowOffset][colOffset];
      const key = cellAddress(targetRow, targetCol);
      const existing = sheet.cells?.[key];
      // Copy adjusts relative references (Excel semantics); cut keeps them verbatim.
      const shiftedFormula =
        clipboard.type === 'copy' && sourceCell.formula
          ? shiftFormulaReferences(
              sourceCell.formula,
              targetRow - (clipboard.range.startRow + rowOffset),
              targetCol - (clipboard.range.startCol + colOffset),
            )
          : sourceCell.formula;
      pasteEntries.push({
        row: targetRow,
        col: targetCol,
        cell: {
          ...(existing ?? { address: key, row: targetRow, col: targetCol }),
          value: sourceCell.value,
          formula: shiftedFormula,
          style: sourceCell.style,
          comment: sourceCell.comment,
          linkUrl: sourceCell.linkUrl,
          numberFormat: sourceCell.numberFormat,
          address: key,
          row: targetRow,
          col: targetCol,
        },
      });
    }
  }

  let newSheet = setCells(sheet, pasteEntries);

  if (clipboard.type === 'cut') {
    const sourceSheetId = clipboard.sourceSheetId;
    const isSameSheet = sourceSheetId === target.sheetId;
    if (isSameSheet) {
      const keysToDelete: string[] = [];
      for (let row = clipboard.range.startRow; row <= clipboard.range.endRow; row++) {
        for (let col = clipboard.range.startCol; col <= clipboard.range.endCol; col++) {
          const key = cellAddress(row, col);
          const pasteEndRow = target.row + clipboard.cells.length - 1;
          const pasteEndCol = target.col + (clipboard.cells[0]?.length ?? 1) - 1;
          if (row < target.row || row > pasteEndRow || col < target.col || col > pasteEndCol) {
            keysToDelete.push(key);
          }
        }
      }
      newSheet = deleteCells(newSheet, keysToDelete);
    } else {
      const sourceSheet = updated.workbook.sheets.find((sheetDoc) => sheetDoc.id === sourceSheetId);
      if (sourceSheet) {
        const keysToDelete: string[] = [];
        for (let row = clipboard.range.startRow; row <= clipboard.range.endRow; row++) {
          for (let col = clipboard.range.startCol; col <= clipboard.range.endCol; col++) {
            keysToDelete.push(cellAddress(row, col));
          }
        }
        const clearedSheet = deleteCells(sourceSheet, keysToDelete);
        const workbook = replaceSheet(
          replaceSheet(updated, target.sheetId, newSheet),
          sourceSheetId,
          clearedSheet,
        ).workbook;
        return { ...updated, workbook };
      }
    }
  }

  return replaceSheet(updated, target.sheetId, newSheet);
}

function clearCellFields(
  existing: CellDocument,
  key: string,
  row: number,
  col: number,
  clearValues: boolean,
  clearFormats: boolean,
  clearComments: boolean,
): CellDocument {
  const cleared: CellDocument = {
    ...existing,
    address: key,
    row,
    col,
  };
  if (clearValues) {
    delete cleared.value;
    delete cleared.formula;
    delete cleared.type;
  }
  if (clearFormats) {
    delete cleared.style;
    delete cleared.styleId;
    delete cleared.numberFormat;
  }
  if (clearComments) {
    delete cleared.comment;
  }
  return cleared;
}

export function applyClearCells(
  doc: SpreadsheetDocument,
  target: SpreadsheetCellRef | SpreadsheetRange,
  clearValues: boolean,
  clearFormats: boolean,
  clearComments: boolean,
): SpreadsheetDocument {
  if ('startRow' in target) {
    const range = normalizeRange(target as SpreadsheetRange);
    const { doc: updated, sheet } = ensureSheetCells(doc, range.sheetId);
    let newSheet = sheet;
    for (let row = range.startRow; row <= range.endRow; row++) {
      for (let col = range.startCol; col <= range.endCol; col++) {
        const key = cellAddress(row, col);
        const existing = newSheet.cells?.[key];
        if (!existing) {
          continue;
        }
        const cleared = clearCellFields(
          existing,
          key,
          row,
          col,
          clearValues,
          clearFormats,
          clearComments,
        );
        newSheet = setCell(newSheet, row, col, cleared);
      }
    }
    return replaceSheet(updated, range.sheetId, newSheet);
  }

  const cell = target as SpreadsheetCellRef;
  const { updated, sheet, key, existing } = resolveExistingCell(doc, cell);
  if (!existing) {
    return doc;
  }
  const cleared = clearCellFields(
    existing,
    key,
    cell.row,
    cell.col,
    clearValues,
    clearFormats,
    clearComments,
  );
  return replaceSheet(updated, cell.sheetId, setCell(sheet, cell.row, cell.col, cleared));
}
