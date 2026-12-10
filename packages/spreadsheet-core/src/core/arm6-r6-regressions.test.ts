import { describe, expect, it } from 'vitest';
import { createEmptyDocument } from '../index.js';
import { applyFillSeries, applySetCellFormula, applySetCellValue } from './cell-operations.js';
import { applyDeleteColumn, applyDeleteRow } from './structure-operations.js';
import { recalcDocument } from '../formula/recalc-document.js';
import { evaluateFormulaBody } from '../formula/formula-engine.js';

describe('arm6 R6 spreadsheet-core regressions (P1-MA1.5-006 / P1-MA1.5-013)', () => {
  it('applyFillSeries clears stale formula on target cells so recalcDocument does not revert values', () => {
    let doc = createEmptyDocument('Fill');
    const sheetId = doc.workbook.sheets[0]!.id;
    doc = applySetCellValue(doc, { sheetId, address: 'A1', row: 0, col: 0 }, 10);
    doc = applySetCellFormula(doc, { sheetId, address: 'A2', row: 1, col: 0 }, '=999');
    doc = recalcDocument(doc);
    expect(doc.workbook.sheets[0]!.cells?.A2?.value).toBe(999);

    doc = applyFillSeries(
      doc,
      { sheetId, startRow: 0, startCol: 0, endRow: 1, endCol: 0 },
      'down',
    );
    expect(doc.workbook.sheets[0]!.cells?.A2?.formula).toBeUndefined();
    doc = recalcDocument(doc);
    expect(doc.workbook.sheets[0]!.cells?.A2?.value).toBe(11);
  });

  it('ABS and ROUND propagate upstream formula errors without clobbering to #VALUE!', () => {
    const ctx = { resolveCell: () => '#DIV/0!', resolveRange: () => [] };
    expect(evaluateFormulaBody('ABS(A1)', ctx)).toBe('#DIV/0!');
    expect(evaluateFormulaBody('ROUND(A1, 2)', ctx)).toBe('#DIV/0!');
    expect(evaluateFormulaBody('ROUND(1.234, A1)', ctx)).toBe('#DIV/0!');
  });

  it('recalcDocument evaluates whitespace-prefixed formulas cleanly', () => {
    let doc = createEmptyDocument('WS');
    const sheetId = doc.workbook.sheets[0]!.id;
    doc = applySetCellValue(doc, { sheetId, address: 'A1', row: 0, col: 0 }, '  =2+3');
    doc = recalcDocument(doc);
    expect(doc.workbook.sheets[0]!.cells?.A1?.value).toBe(5);
  });

  it('applyDeleteRow and applyDeleteColumn shrink multi-row/col merges when anchor row/col is deleted', () => {
    let doc = createEmptyDocument('Merge');
    const sheetId = doc.workbook.sheets[0]!.id;
    doc = {
      ...doc,
      workbook: {
        ...doc.workbook,
        sheets: [
          {
            ...doc.workbook.sheets[0]!,
            merges: [
              { startRow: 1, startCol: 0, endRow: 3, endCol: 0 },
              { startRow: 0, startCol: 1, endRow: 0, endCol: 3 },
            ],
          },
        ],
      },
    };
    const afterRowDel = applyDeleteRow(doc, sheetId, 1, 1);
    expect(afterRowDel.workbook.sheets[0]!.merges).toContainEqual({
      startRow: 1,
      startCol: 0,
      endRow: 2,
      endCol: 0,
    });

    const afterColDel = applyDeleteColumn(doc, sheetId, 1, 1);
    expect(afterColDel.workbook.sheets[0]!.merges).toContainEqual({
      startRow: 0,
      startCol: 1,
      endRow: 0,
      endCol: 2,
    });
  });
});
