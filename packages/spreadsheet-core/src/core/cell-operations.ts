import type {
  SpreadsheetDocument,
  SpreadsheetCellRef,
  SpreadsheetRange,
  CellDocument,
  CellStyle,
  WorksheetDocument,
} from '../types.js';
import { cellAddress, normalizeRange } from '../types.js';
import { shiftFormulaReferences } from '../formula/shift-references.js';
import { ensureSheetCells, replaceSheet, setCells, updateCellStyle, updateCells } from './document-access.js';

export type CellTarget = SpreadsheetCellRef | SpreadsheetRange;

export function applySetCellValue(
  doc: SpreadsheetDocument,
  cell: SpreadsheetCellRef,
  value: unknown,
): SpreadsheetDocument {
  const { doc: updated, sheet } = ensureSheetCells(doc, cell.sheetId);
  const key = cellAddress(cell.row, cell.col);
  const existing = sheet.cells?.[key];
  // arm5 P0-MA1.5-001: overwriting a formula cell with a plain value must
  // clear stale `formula`, otherwise `recalcDocument` immediately reverts it.
  const newCell: CellDocument = {
    ...(existing ?? { address: key, row: cell.row, col: cell.col }),
    value,
    address: key,
    row: cell.row,
    col: cell.col,
  };
  delete newCell.formula;
  const cells = { ...sheet.cells, [key]: newCell };
  return replaceSheet(updated, cell.sheetId, { ...sheet, cells });
}

export function applySetCellFormula(
  doc: SpreadsheetDocument,
  cell: SpreadsheetCellRef,
  formula: string | undefined,
): SpreadsheetDocument {
  const { doc: updated, sheet } = ensureSheetCells(doc, cell.sheetId);
  const key = cellAddress(cell.row, cell.col);
  const existing = sheet.cells?.[key];
  let newCell: CellDocument;
  if (formula === undefined) {
    if (!existing) {
      return doc;
    }
    const rest: CellDocument = {
      ...existing,
      address: key,
      row: cell.row,
      col: cell.col,
    };
    delete rest.formula;
    newCell = rest;
  } else {
    newCell = {
      ...(existing ?? { address: key, row: cell.row, col: cell.col }),
      formula,
      address: key,
      row: cell.row,
      col: cell.col,
    };
  }
  const cells = { ...sheet.cells, [key]: newCell };
  return replaceSheet(updated, cell.sheetId, { ...sheet, cells });
}

export function applySetCellStyle(
  doc: SpreadsheetDocument,
  target: SpreadsheetCellRef | SpreadsheetRange,
  styleId: string,
): SpreadsheetDocument {  if ('startRow' in target) {
    const range = normalizeRange(target as SpreadsheetRange);
    const { doc: updated, sheet } = ensureSheetCells(doc, range.sheetId);
    const entries: Array<{ row: number; col: number; cell: CellDocument }> = [];
    for (let row = range.startRow; row <= range.endRow; row++) {
      for (let col = range.startCol; col <= range.endCol; col++) {
        const key = cellAddress(row, col);
        const existing = sheet.cells?.[key];
        entries.push({
          row,
          col,
          cell: {
          ...(existing ?? { address: key, row, col }),
          styleId,
          address: key,
          row,
          col,
          },
        });
      }
    }
    return replaceSheet(updated, range.sheetId, setCells(sheet, entries));
  }

  const cell = target as SpreadsheetCellRef;
  const { doc: updated, sheet } = ensureSheetCells(doc, cell.sheetId);
  const key = cellAddress(cell.row, cell.col);
  const existing = sheet.cells?.[key];
  const newCell: CellDocument = {
    ...(existing ?? { address: key, row: cell.row, col: cell.col }),
    styleId,
    address: key,
    row: cell.row,
    col: cell.col,
  };
  const cells = { ...sheet.cells, [key]: newCell };
  return replaceSheet(updated, cell.sheetId, { ...sheet, cells });
}

export function applySetCellNumberFormat(
  doc: SpreadsheetDocument,
  target: SpreadsheetCellRef | SpreadsheetRange,
  format: string,
): SpreadsheetDocument {
  const entries: Array<{ row: number; col: number; cell: CellDocument }> = [];

  if ('startRow' in target) {
    const range = normalizeRange(target as SpreadsheetRange);
    const { doc: updated, sheet } = ensureSheetCells(doc, range.sheetId);
    for (let row = range.startRow; row <= range.endRow; row++) {
      for (let col = range.startCol; col <= range.endCol; col++) {
        const key = cellAddress(row, col);
        const existing = sheet.cells?.[key];
        entries.push({
          row,
          col,
          cell: {
            ...(existing ?? { address: key, row, col }),
            numberFormat: format,
            address: key,
            row,
            col,
          },
        });
      }
    }
    return replaceSheet(updated, range.sheetId, setCells(sheet, entries));
  }

  const cell = target as SpreadsheetCellRef;
  const { doc: updated, sheet } = ensureSheetCells(doc, cell.sheetId);
  const key = cellAddress(cell.row, cell.col);
  const existing = sheet.cells?.[key];
  const newCell: CellDocument = {
    ...(existing ?? { address: key, row: cell.row, col: cell.col }),
    numberFormat: format,
    address: key,
    row: cell.row,
    col: cell.col,
  };
  const cells = { ...sheet.cells, [key]: newCell };
  return replaceSheet(updated, cell.sheetId, { ...sheet, cells });
}

export function applyCellStyleChange(
  doc: SpreadsheetDocument,
  target: SpreadsheetCellRef | SpreadsheetRange,
  stylePatch: Partial<CellStyle>,
): SpreadsheetDocument {
  if ('startRow' in target) {
    const range = normalizeRange(target as SpreadsheetRange);
    const { doc: updated, sheet } = ensureSheetCells(doc, range.sheetId);
    const entries: Array<{
      row: number;
      col: number;
      update: (existing: CellDocument | undefined) => CellDocument;
    }> = [];
    for (let row = range.startRow; row <= range.endRow; row++) {
      for (let col = range.startCol; col <= range.endCol; col++) {
        entries.push({
          row,
          col,
          update(existing) {
            const key = cellAddress(row, col);
            return {
              ...(existing ?? { address: key, row, col }),
              style: { ...(existing?.style ?? {}), ...stylePatch },
            };
          },
        });
      }
    }
    return replaceSheet(updated, range.sheetId, updateCells(sheet, entries));
  }

  const cell = target as SpreadsheetCellRef;
  const { doc: updated, sheet } = ensureSheetCells(doc, cell.sheetId);
  return replaceSheet(updated, cell.sheetId, updateCellStyle(sheet, cell.row, cell.col, stylePatch));
}

export function applyMergeRange(
  doc: SpreadsheetDocument,
  range: SpreadsheetRange,
): SpreadsheetDocument {
  const normalized = normalizeRange(range);
  const { doc: updated, sheet } = ensureSheetCells(doc, normalized.sheetId);
  const merges = [...(sheet.merges ?? [])];
  const exists = merges.some(
    (merge) =>
      merge.startRow === normalized.startRow &&
      merge.startCol === normalized.startCol &&
      merge.endRow === normalized.endRow &&
      merge.endCol === normalized.endCol,
  );
  if (!exists) {
    merges.push(normalized);
  }
  return replaceSheet(updated, normalized.sheetId, { ...sheet, merges });
}

export function applyUnmergeRange(
  doc: SpreadsheetDocument,
  range: SpreadsheetRange,
): SpreadsheetDocument {
  const normalized = normalizeRange(range);
  const { doc: updated, sheet } = ensureSheetCells(doc, normalized.sheetId);
  const merges = (sheet.merges ?? []).filter(
    (merge) =>
      !(
        merge.startRow === normalized.startRow &&
        merge.startCol === normalized.startCol &&
        merge.endRow === normalized.endRow &&
        merge.endCol === normalized.endCol
      ),
  );
  return replaceSheet(updated, normalized.sheetId, { ...sheet, merges });
}

export function applyMergeCellsCenter(
  doc: SpreadsheetDocument,
  range: SpreadsheetRange,
): SpreadsheetDocument {
  let result = applyMergeRange(doc, range);
  result = applyCellStyleChange(result, range, { textAlign: 'center', verticalAlign: 'middle' });
  return result;
}

function incrementSeriesValue(value: unknown, step: number): unknown {
  if (typeof value === 'number') {
    return value + step;
  }
  const stringValue = String(value ?? '');
  if (stringValue === '') {
    return value;
  }
  const numericValue = Number(stringValue);
  if (!Number.isNaN(numericValue) && stringValue.trim() !== '') {
    return numericValue + step;
  }
  const match = stringValue.match(/^(.*?)(\d+)$/);
  if (match) {
    const prefix = match[1];
    const digits = match[2];
    const incremented = parseInt(digits, 10) + step;
    return prefix + incremented.toString().padStart(digits.length, '0');
  }
  return value;
}

function inferSeriesStep(values: unknown[]): number {
  const numbers = values
    .filter((value): value is number => typeof value === 'number' && Number.isFinite(value));
  if (numbers.length < 2) {
    return 1;
  }
  const diffs: number[] = [];
  for (let i = 1; i < numbers.length; i++) {
    diffs.push(numbers[i]! - numbers[i - 1]!);
  }
  const consistent = diffs.every((diff) => Math.abs(diff - diffs[0]!) < 1e-9);
  // 非等差数值源按既定 Decision 回退为 +1（旧行为），不做回归外推。
  return consistent ? diffs[0]! : 1;
}

function buildFilledEntry(
  sheet: WorksheetDocument,
  row: number,
  col: number,
  sourceCell: CellDocument,
  sourceRow: number,
  sourceCol: number,
  stepOffset: number,
  step: number,
): { row: number; col: number; cell: CellDocument } {
  const key = cellAddress(row, col);
  const existing = sheet.cells?.[key];
  const { formula: _staleFormula, ...baseCell } = existing ?? { address: key, row, col };
  const next: CellDocument = {
    ...baseCell,
    value: incrementSeriesValue(sourceCell.value, step * stepOffset),
    style: sourceCell.style,
    address: key,
    row,
    col,
  };
  if (sourceCell.formula) {
    next.formula = shiftFormulaReferences(sourceCell.formula, row - sourceRow, col - sourceCol);
  }
  return { row, col, cell: next };
}

export function applyFillSeries(
  doc: SpreadsheetDocument,
  range: SpreadsheetRange,
  direction: 'down' | 'right' | 'up' | 'left',
  sourceRange?: SpreadsheetRange,
): SpreadsheetDocument {
  const normalized = normalizeRange(range);
  const { doc: updated, sheet } = ensureSheetCells(doc, normalized.sheetId);
  const entries: Array<{ row: number; col: number; cell: CellDocument }> = [];

  if (sourceRange) {
    const source = normalizeRange(sourceRange);

    if (direction === 'down' || direction === 'up') {
      for (let col = source.startCol; col <= source.endCol; col++) {
        const sourceCells: Array<{ row: number; cell: CellDocument }> = [];
        for (let row = source.startRow; row <= source.endRow; row++) {
          const cell = sheet.cells?.[cellAddress(row, col)];
          if (cell) sourceCells.push({ row, cell });
        }
        if (!sourceCells.length) continue;
        const step = inferSeriesStep(sourceCells.map((entry) => entry.cell.value));

        if (direction === 'down') {
          const last = sourceCells[sourceCells.length - 1]!;
          for (let row = Math.max(normalized.startRow, source.endRow + 1); row <= normalized.endRow; row++) {
            entries.push(
              buildFilledEntry(sheet, row, col, last.cell, last.row, col, row - last.row, step),
            );
          }
        } else {
          const first = sourceCells[0]!;
          for (let row = Math.min(normalized.endRow, source.startRow - 1); row >= normalized.startRow; row--) {
            entries.push(
              buildFilledEntry(sheet, row, col, first.cell, first.row, col, row - first.row, step),
            );
          }
        }
      }
      return replaceSheet(updated, normalized.sheetId, setCells(sheet, entries));
    }

    for (let row = source.startRow; row <= source.endRow; row++) {
      const sourceCells: Array<{ col: number; cell: CellDocument }> = [];
      for (let col = source.startCol; col <= source.endCol; col++) {
        const cell = sheet.cells?.[cellAddress(row, col)];
        if (cell) sourceCells.push({ col, cell });
      }
      if (!sourceCells.length) continue;
      const step = inferSeriesStep(sourceCells.map((entry) => entry.cell.value));

      if (direction === 'right') {
        const last = sourceCells[sourceCells.length - 1]!;
        for (let col = Math.max(normalized.startCol, source.endCol + 1); col <= normalized.endCol; col++) {
          entries.push(buildFilledEntry(sheet, row, col, last.cell, row, last.col, col - last.col, step));
        }
      } else {
        const first = sourceCells[0]!;
        for (let col = Math.min(normalized.endCol, source.startCol - 1); col >= normalized.startCol; col--) {
          entries.push(buildFilledEntry(sheet, row, col, first.cell, row, first.col, col - first.col, step));
        }
      }
    }
    return replaceSheet(updated, normalized.sheetId, setCells(sheet, entries));
  }

  if (direction === 'down') {
    for (let col = normalized.startCol; col <= normalized.endCol; col++) {
      const sourceCell = sheet.cells?.[cellAddress(normalized.startRow, col)];
      if (!sourceCell) {
        continue;
      }
      for (let row = normalized.startRow + 1; row <= normalized.endRow; row++) {
        const step = row - normalized.startRow;
        const newValue = incrementSeriesValue(sourceCell.value, step);
        const key = cellAddress(row, col);
        const existing = sheet.cells?.[key];
        const { formula: _staleFormula, ...baseCell } = existing ?? { address: key, row, col };
        entries.push({
          row,
          col,
          cell: {
            ...baseCell,
            value: newValue,
            style: sourceCell.style,
            address: key,
            row,
            col,
          },
        });
      }
    }
  } else if (direction === 'right') {
    for (let row = normalized.startRow; row <= normalized.endRow; row++) {
      const sourceCell = sheet.cells?.[cellAddress(row, normalized.startCol)];
      if (!sourceCell) {
        continue;
      }
      for (let col = normalized.startCol + 1; col <= normalized.endCol; col++) {
        const step = col - normalized.startCol;
        const newValue = incrementSeriesValue(sourceCell.value, step);
        const key = cellAddress(row, col);
        const existing = sheet.cells?.[key];
        const { formula: _staleFormula, ...baseCell } = existing ?? { address: key, row, col };
        entries.push({
          row,
          col,
          cell: {
            ...baseCell,
            value: newValue,
            style: sourceCell.style,
            address: key,
            row,
            col,
          },
        });
      }
    }
  }

  return replaceSheet(updated, normalized.sheetId, setCells(sheet, entries));
}

export function applyFillDown(
  doc: SpreadsheetDocument,
  range: SpreadsheetRange,
): SpreadsheetDocument {
  const normalized = normalizeRange(range);
  const { doc: updated, sheet } = ensureSheetCells(doc, normalized.sheetId);
  const entries: Array<{ row: number; col: number; cell: CellDocument }> = [];
  for (let col = normalized.startCol; col <= normalized.endCol; col++) {
    const sourceCell = sheet.cells?.[cellAddress(normalized.startRow, col)];
    if (!sourceCell) {
      continue;
    }
    for (let row = normalized.startRow + 1; row <= normalized.endRow; row++) {
      entries.push({
        row,
        col,
        cell: {
          ...sourceCell,
          ...(sourceCell.formula
            ? { formula: shiftFormulaReferences(sourceCell.formula, row - normalized.startRow, 0) }
            : {}),
          address: cellAddress(row, col),
          row,
          col,
        },
      });
    }
  }
  return replaceSheet(updated, normalized.sheetId, setCells(sheet, entries));
}

export function applyFillRight(
  doc: SpreadsheetDocument,
  range: SpreadsheetRange,
): SpreadsheetDocument {
  const normalized = normalizeRange(range);
  const { doc: updated, sheet } = ensureSheetCells(doc, normalized.sheetId);
  const entries: Array<{ row: number; col: number; cell: CellDocument }> = [];
  for (let row = normalized.startRow; row <= normalized.endRow; row++) {
    const sourceCell = sheet.cells?.[cellAddress(row, normalized.startCol)];
    if (!sourceCell) {
      continue;
    }
    for (let col = normalized.startCol + 1; col <= normalized.endCol; col++) {
      entries.push({
        row,
        col,
        cell: {
          ...sourceCell,
          ...(sourceCell.formula
            ? { formula: shiftFormulaReferences(sourceCell.formula, 0, col - normalized.startCol) }
            : {}),
          address: cellAddress(row, col),
          row,
          col,
        },
      });
    }
  }
  return replaceSheet(updated, normalized.sheetId, setCells(sheet, entries));
}

export function applyAddComment(
  doc: SpreadsheetDocument,
  cell: SpreadsheetCellRef,
  text: string,
  author?: string,
): SpreadsheetDocument {
  const { doc: updated, sheet } = ensureSheetCells(doc, cell.sheetId);
  const key = cellAddress(cell.row, cell.col);
  const existing = sheet.cells?.[key];
  const newCell: CellDocument = {
    ...(existing ?? { address: key, row: cell.row, col: cell.col }),
    comment: { text, author, createdAt: new Date().toISOString() },
    address: key,
    row: cell.row,
    col: cell.col,
  };
  const cells = { ...sheet.cells, [key]: newCell };
  return replaceSheet(updated, cell.sheetId, { ...sheet, cells });
}

export function applyEditComment(
  doc: SpreadsheetDocument,
  cell: SpreadsheetCellRef,
  text: string,
): SpreadsheetDocument {
  const { doc: updated, sheet } = ensureSheetCells(doc, cell.sheetId);
  const key = cellAddress(cell.row, cell.col);
  const existing = sheet.cells?.[key];
  if (!existing?.comment) {
    return doc;
  }
  const existingComment =
    typeof existing.comment === 'string' ? { text: existing.comment } : existing.comment;
  const newCell: CellDocument = {
    ...existing,
    comment: { ...existingComment, text },
  };
  const cells = { ...sheet.cells, [key]: newCell };
  return replaceSheet(updated, cell.sheetId, { ...sheet, cells });
}

export function applyDeleteComment(
  doc: SpreadsheetDocument,
  cell: SpreadsheetCellRef,
): SpreadsheetDocument {
  const { doc: updated, sheet } = ensureSheetCells(doc, cell.sheetId);
  const key = cellAddress(cell.row, cell.col);
  const existing = sheet.cells?.[key];
  if (!existing) {
    return doc;
  }
  const newCell: CellDocument = { ...existing };
  delete newCell.comment;
  const cells = { ...sheet.cells, [key]: newCell };
  return replaceSheet(updated, cell.sheetId, { ...sheet, cells });
}
