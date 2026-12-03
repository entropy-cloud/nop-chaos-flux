import type { SpreadsheetCellRef, SpreadsheetDocument, WorksheetDocument, CellDocument, CellStyle } from '../types.js';
import { cellAddress } from '../types.js';

export function ensureSheetCells(
  doc: SpreadsheetDocument,
  sheetId: string,
): { doc: SpreadsheetDocument; sheet: WorksheetDocument; sheetIdx: number } {
  const workbook = { ...doc.workbook, sheets: [...doc.workbook.sheets] };
  const idx = workbook.sheets.findIndex((sheet) => sheet.id === sheetId);
  if (idx === -1) {
    throw new Error(`Sheet not found: ${sheetId}`);
  }

  let sheet = workbook.sheets[idx];
  if (!sheet.cells) {
    sheet = { ...sheet, cells: {} };
    workbook.sheets[idx] = sheet;
  }
  if (!sheet.rows) {
    sheet = { ...sheet, rows: {} };
    workbook.sheets[idx] = sheet;
  }
  if (!sheet.columns) {
    sheet = { ...sheet, columns: {} };
    workbook.sheets[idx] = sheet;
  }

  return { doc: { ...doc, workbook }, sheet, sheetIdx: idx };
}


// In-package helper (WA-spreadsheet-core-001 knip cleanup: the `export` was
// removed, not the function — setCell below reads the existing cell through
// it; the knip entry was an unused-export registration, not dead code).
function getCell(
  sheet: WorksheetDocument,
  row: number,
  col: number,
): CellDocument | undefined {
  return sheet.cells?.[cellAddress(row, col)];
}

export function setCell(
  sheet: WorksheetDocument,
  row: number,
  col: number,
  cell: CellDocument,
): WorksheetDocument {
  const cells = { ...sheet.cells, [cellAddress(row, col)]: cell };
  return { ...sheet, cells };
}

export function setCells(
  sheet: WorksheetDocument,
  entries: ReadonlyArray<{ row: number; col: number; cell: CellDocument }>,
): WorksheetDocument {
  const cells = { ...sheet.cells };
  for (const entry of entries) {
    cells[cellAddress(entry.row, entry.col)] = entry.cell;
  }
  return { ...sheet, cells };
}

export function updateCells(
  sheet: WorksheetDocument,
  entries: ReadonlyArray<{
    row: number;
    col: number;
    update: (existing: CellDocument | undefined) => CellDocument;
  }>,
): WorksheetDocument {
  const cells = { ...sheet.cells };
  for (const entry of entries) {
    const key = cellAddress(entry.row, entry.col);
    cells[key] = entry.update(cells[key]);
  }
  return { ...sheet, cells };
}

export function updateCellStyle(
  sheet: WorksheetDocument,
  row: number,
  col: number,
  stylePatch: Partial<CellStyle>,
): WorksheetDocument {
  const existing = getCell(sheet, row, col) ?? { address: cellAddress(row, col), row, col };
  const mergedStyle = { ...(existing.style ?? {}), ...stylePatch };
  return setCell(sheet, row, col, { ...existing, style: mergedStyle });
}

/**
 * Immutable single-sheet patch combinator (cq-3 Phase 2): returns `doc` with
 * `nextSheet` substituted for `sheetId`; all other sheet entries pass through
 * by reference. The former per-operation inline rebuilds collapsed onto this.
 */
export function replaceSheet(
  doc: SpreadsheetDocument,
  sheetId: string,
  nextSheet: WorksheetDocument,
): SpreadsheetDocument {
  return {
    ...doc,
    workbook: {
      ...doc.workbook,
      sheets: doc.workbook.sheets.map((sheetDoc) => (sheetDoc.id === sheetId ? nextSheet : sheetDoc)),
    },
  };
}

export function resolveExistingCell(
  doc: SpreadsheetDocument,
  cell: SpreadsheetCellRef,
): { updated: SpreadsheetDocument; sheet: WorksheetDocument; key: string; existing?: CellDocument } {
  const { doc: updated, sheet } = ensureSheetCells(doc, cell.sheetId);
  const key = cellAddress(cell.row, cell.col);
  return { updated, sheet, key, existing: sheet.cells?.[key] };
}
