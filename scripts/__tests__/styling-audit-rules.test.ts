import { describe, expect, it } from 'vitest';
import { stylingAuditRules } from '../audit/rules.mjs';

const rule = stylingAuditRules.find((candidate) => candidate.id === 'bare-data-slot-selector');

function scan(content: string) {
  return rule.scanWithContent({
    rule,
    relativePath: 'packages/demo/src/demo.css',
    content,
  });
}

describe('bare-data-slot-selector', () => {
  it('flags a top-level bare [data-slot] selector', () => {
    expect(scan("[data-slot='panel'] {\n  color: red;\n}")).toHaveLength(1);
  });

  it('accepts a scoped descendant selector and a [data-slot] compound with a class', () => {
    expect(scan(".nop-calendar [data-slot='cell'] {\n  color: red;\n}")).toEqual([]);
    expect(scan("[data-slot='cell'].is-active {\n  color: red;\n}")).toEqual([]);
  });

  it('does not treat multi-line functional pseudo-class arguments as bare selectors', () => {
    const content = [
      ":root:not([data-mode='light'])",
      '  :is(',
      "    [data-slot='ai-feedback-like'],",
      "    [data-slot='ai-feedback-dislike']",
      "  )[data-state~='selected'] {",
      '  color: red;',
      '}',
    ].join('\n');
    expect(scan(content)).toEqual([]);
  });

  it('does not treat continuation lines of a multiline selector list as bare selectors', () => {
    const content = [
      '.nop-spreadsheet-page',
      "  [data-slot='spreadsheet-grid']",
      "  [data-slot='column-header']:hover,",
      '.nop-spreadsheet-page',
      "  [data-slot='spreadsheet-grid']",
      "  [data-slot='row-header']:hover {",
      '  background: red;',
      '}',
    ].join('\n');
    expect(scan(content)).toEqual([]);
  });

  it('still flags a bare alternative that starts after a comma', () => {
    const content = ['.scoped,', "  [data-slot='bare'] {", '  color: red;', '}'].join('\n');
    expect(scan(content)).toHaveLength(1);
  });

  it('resumes flagging after the argument list closes', () => {
    const content = [
      ':is(',
      "  [data-slot='inside'],",
      "  [data-slot='also-inside']",
      ') {',
      '  color: red;',
      '}',
      "[data-slot='outside'] {",
      '  color: blue;',
      '}',
    ].join('\n');
    expect(scan(content)).toHaveLength(1);
  });
});
