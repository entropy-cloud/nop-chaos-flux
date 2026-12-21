import { describe, expect, it } from 'vitest';
import { extractDisplayValue, mapSelectionRows } from '../picker-helpers.js';

describe('mapSelectionRows', () => {
  it('reads explicit valueKey/labelKey from each row', () => {
    const rows = [
      { id: 'a', name: 'Alpha', extra: 1 },
      { id: 'b', name: 'Beta', extra: 2 },
    ];
    const map = mapSelectionRows({ rows, valueKey: 'id', labelKey: 'name' });
    expect([...map.keys()]).toEqual(['a', 'b']);
    expect(map.get('a')?.label).toBe('Alpha');
    expect(map.get('a')?.row).toBe(rows[0]);
    expect(map.get('b')?.label).toBe('Beta');
  });

  it('falls back to row.value and uses the value as label when both keys are undefined', () => {
    const rows = [
      { value: 'a', label: 'Row label is ignored for the label fallback' },
      { value: 2, label: 'Two' },
      { value: true, label: 'True' },
    ];
    const map = mapSelectionRows({ rows, valueKey: undefined, labelKey: undefined });
    expect([...map.keys()]).toEqual(['a', 2, true]);
    expect(map.get('a')?.label).toBe('a');
    expect(map.get(2)?.label).toBe('2');
    expect(map.get(true)?.label).toBe('true');
  });

  it('supports a missing valueKey with an explicit labelKey', () => {
    const rows = [{ value: 'a', title: 'Alpha' }];
    const map = mapSelectionRows({ rows, valueKey: undefined, labelKey: 'title' });
    expect(map.get('a')?.label).toBe('Alpha');
  });

  it('reads dotted keys as literal property names, not getIn paths', () => {
    const rows = [
      { 'user.id': 'literal', 'user.name': 'Literal Name', user: { id: 'nested' } },
      { user: { id: 'nested-only' } },
    ];
    const map = mapSelectionRows({ rows, valueKey: 'user.id', labelKey: 'user.name' });
    expect([...map.keys()]).toEqual(['literal']);
    expect(map.get('literal')?.label).toBe('Literal Name');
    expect(map.has('nested')).toBe(false);
  });

  it('skips rows whose resolved value is not a primitive', () => {
    const rows = [
      { value: undefined },
      { value: null },
      { value: { id: 'object' } },
      { value: ['array'] },
      { value: 'ok' },
    ];
    const map = mapSelectionRows({ rows, valueKey: undefined, labelKey: undefined });
    expect([...map.keys()]).toEqual(['ok']);
  });

  it('normalizes a null/missing label to an empty string and handles duplicates', () => {
    const rows = [
      { value: 'a', label: 'First' },
      { value: 'a', label: null },
      { value: 'b', label: 42 },
    ];
    const map = mapSelectionRows({ rows, valueKey: 'value', labelKey: 'label' });
    expect(map.get('a')?.label).toBe('');
    expect(map.get('b')?.label).toBe('42');
  });
});

describe('extractDisplayValue', () => {
  it('uses the fallback when key is undefined and stringifies non-null values', () => {
    expect(extractDisplayValue({ a: 3 }, 'a', 'fallback')).toBe('3');
    expect(extractDisplayValue({ a: null }, 'a', 'fallback')).toBe('');
    expect(extractDisplayValue({}, undefined, 'fallback')).toBe('fallback');
    expect(extractDisplayValue({ 'a.b': 'literal', a: { b: 'nested' } }, 'a.b', 'fallback')).toBe(
      'literal',
    );
  });
});
