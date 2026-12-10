/**
 * Excel-style relative reference adjustment for copy / fill / paste.
 *
 * - `$A1` keeps the column, `A$1` keeps the row, `$A$1` is untouched.
 * - Quoted strings inside the formula are left verbatim.
 * - Function names that end in digits (e.g. `LOG10(`) are not mistaken for cells.
 */
const REF_PATTERN = /(^|[^A-Za-z0-9_$])(\$?)([A-Za-z]{1,3})(\$?)(\d+)(?![\w(])/g;

function columnLettersToIndex(letters: string): number {
  let col = 0;
  for (const ch of letters.toUpperCase()) {
    col = col * 26 + (ch.charCodeAt(0) - 64);
  }
  return col - 1;
}

function indexToColumnLetters(index: number): string {
  let n = index + 1;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function mapOutsideStrings(input: string, fn: (segment: string) => string): string {
  // Excel doubles embedded quotes (""); the split keeps quoted segments at odd indexes.
  const parts = input.split(/("(?:[^"]|"")*")/g);
  return parts.map((part, index) => (index % 2 === 1 ? part : fn(part))).join('');
}

export function shiftFormulaReferences(
  formula: string,
  rowDelta: number,
  colDelta: number,
): string {
  if (!formula || (rowDelta === 0 && colDelta === 0)) {
    return formula;
  }
  return mapOutsideStrings(formula, (segment) =>
    segment.replace(REF_PATTERN, (match, prefix, colAbs, colLetters, rowAbs, rowDigits) => {
      const col = columnLettersToIndex(colLetters);
      const row = parseInt(rowDigits, 10) - 1;
      const nextCol = colAbs ? col : Math.max(0, col + colDelta);
      const nextRow = rowAbs ? row : Math.max(0, row + rowDelta);
      return `${prefix}${colAbs}${indexToColumnLetters(nextCol)}${rowAbs}${nextRow + 1}`;
    }),
  );
}
