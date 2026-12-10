import { describe, expect, it } from 'vitest';
import { shiftFormulaReferences } from './shift-references.js';

describe('shiftFormulaReferences (Excel relative-reference rewrite)', () => {
  it('shifts relative rows and columns', () => {
    expect(shiftFormulaReferences('=A1+B2', 1, 0)).toBe('=A2+B3');
    expect(shiftFormulaReferences('=A1+B2', 0, 1)).toBe('=B1+C2');
    expect(shiftFormulaReferences('=A1', 2, 3)).toBe('=D3');
  });

  it('keeps absolute markers fixed', () => {
    expect(shiftFormulaReferences('=$A1+A$1+$A$1', 1, 1)).toBe('=$A2+B$1+$A$1');
  });

  it('shifts ranges and multiple references', () => {
    expect(shiftFormulaReferences('=SUM(A1:A2)+B1', 2, 0)).toBe('=SUM(A3:A4)+B3');
  });

  it('leaves quoted strings verbatim', () => {
    expect(shiftFormulaReferences('=CONCAT("A1",A1)', 1, 0)).toBe('=CONCAT("A1",A2)');
  });

  it('does not mistake digit-suffixed function names for cell refs', () => {
    expect(shiftFormulaReferences('=LOG10(A1)', 1, 0)).toBe('=LOG10(A2)');
  });

  it('is a no-op for empty formulas and zero deltas', () => {
    expect(shiftFormulaReferences('', 1, 1)).toBe('');
    expect(shiftFormulaReferences('=A1', 0, 0)).toBe('=A1');
  });
});
