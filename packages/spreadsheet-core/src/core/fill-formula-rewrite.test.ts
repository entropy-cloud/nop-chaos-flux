import { describe, expect, it } from 'vitest';
import { createEmptyDocument } from '../index.js';
import {
  applyFillDown,
  applyFillRight,
  applyFillSeries,
  applySetCellFormula,
  applySetCellValue,
} from './cell-operations.js';

function documentWithFormula(address: string, formula: string, row: number, col: number) {
  const doc = createEmptyDocument('fill-formula');
  const sheetId = doc.workbook.sheets[0]!.id;
  return {
    sheetId,
    doc: applySetCellFormula(doc, { sheetId, address, row, col }, formula),
  };
}

describe('fill commands rewrite relative formula references', () => {
  it('applyFillDown shifts row references', () => {
    const { sheetId, doc } = documentWithFormula('A1', '=B1', 0, 0);
    const next = applyFillDown(doc, { sheetId, startRow: 0, startCol: 0, endRow: 2, endCol: 0 });
    const cells = next.workbook.sheets[0]!.cells;
    expect(cells?.A2?.formula).toBe('=B2');
    expect(cells?.A3?.formula).toBe('=B3');
  });

  it('applyFillRight shifts column references', () => {
    const { sheetId, doc } = documentWithFormula('A1', '=A2', 0, 0);
    const next = applyFillRight(doc, { sheetId, startRow: 0, startCol: 0, endRow: 0, endCol: 2 });
    const cells = next.workbook.sheets[0]!.cells;
    expect(cells?.B1?.formula).toBe('=B2');
    expect(cells?.C1?.formula).toBe('=C2');
  });

  it('applyFillSeries copies and shifts the last source formula', () => {
    const source = documentWithFormula('A1', '=B1', 0, 0);
    const { sheetId } = source;
    const doc = applySetCellFormula(source.doc, { sheetId, address: 'A2', row: 1, col: 0 }, '=B2');
    const next = applyFillSeries(
      doc,
      { sheetId, startRow: 0, startCol: 0, endRow: 3, endCol: 0 },
      'down',
      { sheetId, startRow: 0, startCol: 0, endRow: 1, endCol: 0 },
    );
    const cells = next.workbook.sheets[0]!.cells;
    expect(cells?.A3?.formula).toBe('=B3');
    expect(cells?.A4?.formula).toBe('=B4');
  });

  it('applyFillSeries clears a stale target formula when the source has none', () => {
    const doc = createEmptyDocument('fill-stale');
    const sheetId = doc.workbook.sheets[0]!.id;
    let next = applySetCellValue(doc, { sheetId, address: 'A1', row: 0, col: 0 }, 10);
    next = applySetCellFormula(next, { sheetId, address: 'A2', row: 1, col: 0 }, '=999');
    next = applyFillSeries(
      next,
      { sheetId, startRow: 0, startCol: 0, endRow: 2, endCol: 0 },
      'down',
      { sheetId, startRow: 0, startCol: 0, endRow: 0, endCol: 0 },
    );
    expect(next.workbook.sheets[0]!.cells?.A2?.formula).toBeUndefined();
  });
});
