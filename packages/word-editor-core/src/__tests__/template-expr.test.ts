import { describe, it, expect } from 'vitest';
import {
  isTemplateUrl,
  parseExprFromUrl,
  exprToUrl,
  parseElExpression,
  buildElExpression,
  parseTagAttributes,
  buildTagOpenString,
  buildTagSelfcloseString,
  buildFieldExpression,
  parseFieldReference,
  validateFieldReference,
  parseTemplate,
  extractFieldReferences,
  hasFieldReferences,
} from '../template-expr.js';
import type { TemplateExpr } from '../template-expr.js';

describe('isTemplateUrl', () => {
  it('should return true for expr: prefix', () => {
    expect(isTemplateUrl('expr:something')).toBe(true);
  });

  it('should return true for xpl: prefix', () => {
    expect(isTemplateUrl('xpl:<c:if test="x">')).toBe(true);
  });

  it('should return false for https: prefix', () => {
    expect(isTemplateUrl('https://example.com')).toBe(false);
  });

  it('should return false for empty string', () => {
    expect(isTemplateUrl('')).toBe(false);
  });

  it('should return false for plain text', () => {
    expect(isTemplateUrl('hello world')).toBe(false);
  });

  it('should return false for http: prefix', () => {
    expect(isTemplateUrl('http://example.com')).toBe(false);
  });
});

describe('parseElExpression', () => {
  it('should parse ${data.name}', () => {
    expect(parseElExpression('${data.name}')).toBe('data.name');
  });

  it('should parse ${users.0.email}', () => {
    expect(parseElExpression('${users.0.email}')).toBe('users.0.email');
  });

  it('should parse ${simple}', () => {
    expect(parseElExpression('${simple}')).toBe('simple');
  });

  it('should return null for non-el text', () => {
    expect(parseElExpression('data.name')).toBeNull();
  });

  it('should return null for incomplete expression', () => {
    expect(parseElExpression('${data.name')).toBeNull();
  });

  it('should return null for empty string', () => {
    expect(parseElExpression('')).toBeNull();
  });

  it('should parse expression with spaces', () => {
    expect(parseElExpression('${ data.name }')).toBe(' data.name ');
  });

  it('should parse expression with complex path', () => {
    expect(parseElExpression('${order.items[0].price}')).toBe('order.items[0].price');
  });
});

describe('buildElExpression', () => {
  it('should wrap expression in ${}', () => {
    expect(buildElExpression('data.name')).toBe('${data.name}');
  });

  it('should handle empty string', () => {
    expect(buildElExpression('')).toBe('${}');
  });
});

describe('parseTagAttributes', () => {
  it('should parse tag with single attribute', () => {
    const result = parseTagAttributes('c:if test="data.active"');
    expect(result).toEqual({ tagName: 'c:if', attrs: { test: 'data.active' } });
  });

  it('should parse tag with multiple attributes', () => {
    const result = parseTagAttributes('c:for items="data.list" var="item"');
    expect(result).toEqual({ tagName: 'c:for', attrs: { items: 'data.list', var: 'item' } });
  });

  it('should parse tag with no attributes', () => {
    const result = parseTagAttributes('c:choose');
    expect(result).toEqual({ tagName: 'c:choose', attrs: {} });
  });

  it('should return null for empty string', () => {
    expect(parseTagAttributes('')).toBeNull();
  });

  it('should parse tag with single-quoted attribute', () => {
    const result = parseTagAttributes("c:if test='data.active'");
    expect(result).toEqual({ tagName: 'c:if', attrs: { test: 'data.active' } });
  });
});

describe('buildTagOpenString', () => {
  it('should build tag with no attributes', () => {
    expect(buildTagOpenString('c:if', {})).toBe('<c:if>');
  });

  it('should build tag with single attribute', () => {
    expect(buildTagOpenString('c:if', { test: 'data.active' })).toBe('<c:if test="data.active">');
  });

  it('should build tag with multiple attributes', () => {
    expect(buildTagOpenString('c:for', { items: 'data.list', var: 'item' })).toBe(
      '<c:for items="data.list" var="item">',
    );
  });
});

describe('buildTagSelfcloseString', () => {
  it('should build self-closing tag with no attributes', () => {
    expect(buildTagSelfcloseString('c:out', {})).toBe('<c:out />');
  });

  it('should build self-closing tag with attributes', () => {
    expect(buildTagSelfcloseString('c:out', { value: 'data.name' })).toBe(
      '<c:out value="data.name" />',
    );
  });
});

describe('buildFieldExpression', () => {
  it('should build ${dataset.field} expression', () => {
    expect(buildFieldExpression('users', 'email')).toBe('${users.email}');
  });

  it('should handle underscore names', () => {
    expect(buildFieldExpression('order_items', 'item_price')).toBe('${order_items.item_price}');
  });
});

describe('parseExprFromUrl', () => {
  it('should parse el expression from expr: URL', () => {
    const result = parseExprFromUrl('expr:${data.name}');
    expect(result).not.toBeNull();
    expect(result!.kind).toBe('el');
    expect(result!.expr).toBe('data.name');
  });

  it('should parse image expression from expr: URL', () => {
    const result = parseExprFromUrl('expr:logo.png');
    expect(result).not.toBeNull();
    expect(result!.kind).toBe('image');
    expect(result!.expr).toBe('logo.png');
  });

  it('should parse tag-open expression from xpl: URL', () => {
    const result = parseExprFromUrl('xpl:<c:if test="data.active">');
    expect(result).not.toBeNull();
    expect(result!.kind).toBe('tag-open');
    expect(result!.tagName).toBe('c:if');
    expect(result!.attrs).toEqual({ test: 'data.active' });
  });

  it('should parse tag-close expression from xpl: URL', () => {
    const result = parseExprFromUrl('xpl:</c:if>');
    expect(result).not.toBeNull();
    expect(result!.kind).toBe('tag-close');
    expect(result!.tagName).toBe('c:if');
  });

  it('should parse tag-selfclose expression from xpl: URL', () => {
    const result = parseExprFromUrl('xpl:<c:out value="data.name" />');
    expect(result).not.toBeNull();
    expect(result!.kind).toBe('tag-selfclose');
    expect(result!.tagName).toBe('c:out');
    expect(result!.attrs).toEqual({ value: 'data.name' });
  });

  it('should return null for non-template URLs', () => {
    expect(parseExprFromUrl('https://example.com')).toBeNull();
  });

  it('should return null for empty string', () => {
    expect(parseExprFromUrl('')).toBeNull();
  });
});

describe('roundtrip: exprToUrl → parseExprFromUrl', () => {
  it('should roundtrip el expression', () => {
    const expr: TemplateExpr = { kind: 'el', expr: 'data.name' };
    const url = exprToUrl(expr);
    const parsed = parseExprFromUrl(url);
    expect(parsed).toEqual(expr);
  });

  it('should roundtrip image expression', () => {
    const expr: TemplateExpr = { kind: 'image', expr: 'logo.png' };
    const url = exprToUrl(expr);
    const parsed = parseExprFromUrl(url);
    expect(parsed).toEqual(expr);
  });

  it('should roundtrip tag-open expression', () => {
    const expr: TemplateExpr = {
      kind: 'tag-open',
      expr: '<c:if test="data.active">',
      tagName: 'c:if',
      attrs: { test: 'data.active' },
    };
    const url = exprToUrl(expr);
    const parsed = parseExprFromUrl(url);
    expect(parsed).toEqual(expr);
  });

  it('should roundtrip tag-close expression', () => {
    const expr: TemplateExpr = {
      kind: 'tag-close',
      expr: '</c:if>',
      tagName: 'c:if',
    };
    const url = exprToUrl(expr);
    const parsed = parseExprFromUrl(url);
    expect(parsed).toEqual(expr);
  });

  it('should roundtrip tag-selfclose expression', () => {
    const expr: TemplateExpr = {
      kind: 'tag-selfclose',
      expr: '<c:out value="data.name" />',
      tagName: 'c:out',
      attrs: { value: 'data.name' },
    };
    const url = exprToUrl(expr);
    const parsed = parseExprFromUrl(url);
    expect(parsed).toEqual(expr);
  });

  it('should roundtrip complex el expression', () => {
    const expr: TemplateExpr = { kind: 'el', expr: 'order.items[0].price' };
    const url = exprToUrl(expr);
    const parsed = parseExprFromUrl(url);
    expect(parsed).toEqual(expr);
  });

  it('should roundtrip tag-open with multiple attributes', () => {
    const expr: TemplateExpr = {
      kind: 'tag-open',
      expr: '<c:for items="data.list" var="item">',
      tagName: 'c:for',
      attrs: { items: 'data.list', var: 'item' },
    };
    const url = exprToUrl(expr);
    const parsed = parseExprFromUrl(url);
    expect(parsed).toEqual(expr);
  });

  it('escapes and unescapes quotes and XML special chars in tag-open and tag-selfclose attrs (P1-MA1.5-017)', () => {
    const openExpr: TemplateExpr = {
      kind: 'tag-open',
      expr: '',
      tagName: 'c:if',
      attrs: { test: 'status == "paid" && total > 0 && a < b' },
    };
    const openUrl = exprToUrl(openExpr);
    expect(openUrl).toContain('&quot;paid&quot;');
    expect(openUrl).toContain('&amp;&amp;');
    expect(openUrl).toContain('&gt;');
    expect(openUrl).toContain('&lt;');
    const parsedOpen = parseExprFromUrl(openUrl);
    expect(parsedOpen?.kind).toBe('tag-open');
    expect(parsedOpen?.tagName).toBe('c:if');
    expect(parsedOpen?.attrs).toEqual({ test: 'status == "paid" && total > 0 && a < b' });

    const selfCloseExpr: TemplateExpr = {
      kind: 'tag-selfclose',
      expr: '',
      tagName: 'nop:chart',
      attrs: {
        id: 'chart-1',
        name: 'Sales "Q4" & <Net>',
        type: 'bar',
        dataset: 'ds1',
      },
    };
    const selfCloseUrl = exprToUrl(selfCloseExpr);
    const parsedSelfClose = parseExprFromUrl(selfCloseUrl);
    expect(parsedSelfClose?.kind).toBe('tag-selfclose');
    expect(parsedSelfClose?.tagName).toBe('nop:chart');
    expect(parsedSelfClose?.attrs).toEqual(selfCloseExpr.attrs);
  });
});

describe('parseFieldReference', () => {
  it('parses a valid ${dataset.field} reference', () => {
    expect(parseFieldReference('${orders.amount}')).toEqual({
      dataset: 'orders',
      field: 'amount',
      fullReference: '${orders.amount}',
    });
  });

  it('returns null for references without ${} wrapping', () => {
    expect(parseFieldReference('orders.amount')).toBeNull();
  });

  it('returns null for nested paths or invalid identifiers', () => {
    expect(parseFieldReference('${orders.items.amount}')).toBeNull();
    expect(parseFieldReference('${2orders.amount}')).toBeNull();
  });

  it('returns null for empty input', () => {
    expect(parseFieldReference('')).toBeNull();
  });
});

describe('validateFieldReference', () => {
  it('accepts a valid reference', () => {
    expect(validateFieldReference('${orders.amount}')).toEqual({ valid: true });
  });

  it('rejects references without exactly two parts', () => {
    expect(validateFieldReference('${orders}').valid).toBe(false);
    expect(validateFieldReference('${orders.items.amount}').valid).toBe(false);
  });

  it('rejects invalid dataset or field names', () => {
    expect(validateFieldReference('${2orders.amount}').valid).toBe(false);
    expect(validateFieldReference('${orders.2amount}').valid).toBe(false);
  });
});

describe('parseTemplate', () => {
  it('splits text and field references into segments', () => {
    const result = parseTemplate('Hello ${orders.amount} total');
    expect(result.hasExpressions).toBe(true);
    expect(result.segments).toEqual([
      { type: 'text', value: 'Hello ' },
      { type: 'field-reference', value: '${orders.amount}' },
      { type: 'text', value: ' total' },
    ]);
  });

  it('returns a single text segment when there are no expressions', () => {
    const result = parseTemplate('plain text');
    expect(result.hasExpressions).toBe(false);
    expect(result.segments).toEqual([{ type: 'text', value: 'plain text' }]);
  });

  it('handles trailing text after the last reference', () => {
    const result = parseTemplate('${a.b} and ${c.d} done');
    expect(result.segments.map((s) => s.value)).toEqual(['${a.b}', ' and ', '${c.d}', ' done']);
  });
});

describe('extractFieldReferences', () => {
  it('extracts all references from a template', () => {
    const refs = extractFieldReferences('${orders.amount} + ${orders.tax}');
    expect(refs).toEqual([
      { dataset: 'orders', field: 'amount', fullReference: '${orders.amount}' },
      { dataset: 'orders', field: 'tax', fullReference: '${orders.tax}' },
    ]);
  });

  it('returns an empty list when there are no references', () => {
    expect(extractFieldReferences('no fields')).toEqual([]);
  });
});

describe('hasFieldReferences', () => {
  it('returns true when a reference exists', () => {
    expect(hasFieldReferences('value ${orders.amount}')).toBe(true);
  });

  it('returns false for plain text or malformed references', () => {
    expect(hasFieldReferences('value ${orders}')).toBe(false);
    expect(hasFieldReferences('plain')).toBe(false);
  });
});
