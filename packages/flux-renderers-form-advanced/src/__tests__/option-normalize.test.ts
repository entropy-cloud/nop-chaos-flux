import { describe, expect, it } from 'vitest';
import { normalizeOption, normalizeOptions } from '../option-normalize.js';

describe('normalizeOption', () => {
  it('uses explicit valueKey/labelKey with precedence over canonical fields', () => {
    const candidate = { code: 'a', title: 'Alpha', value: 'fallback', label: 'Fallback' };
    expect(normalizeOption(candidate, 'code', 'title')).toEqual({
      label: 'Alpha',
      value: 'a',
      disabled: undefined,
      raw: candidate,
    });
  });

  it('falls back to value/id and label/name when explicit keys are missing', () => {
    expect(normalizeOption({ id: 'id-1', name: 'Name' }, 'code', 'title')).toEqual({
      label: 'Name',
      value: 'id-1',
      disabled: undefined,
      raw: { id: 'id-1', name: 'Name' },
    });
    expect(normalizeOption({ value: 'v', name: 'Name' }, undefined, undefined)).toEqual({
      label: 'Name',
      value: 'v',
      disabled: undefined,
      raw: { value: 'v', name: 'Name' },
    });
    expect(
      normalizeOption({ value: 'v', label: 'Label', name: 'Name' }, undefined, undefined)?.label,
    ).toBe('Label');
  });

  it('does not fall back when an explicit key is present but undefined', () => {
    expect(
      normalizeOption(
        { code: undefined, value: 'fallback', id: 'id-fallback', label: 'L' },
        'code',
        'title',
      ),
    ).toBeUndefined();
    expect(
      normalizeOption({ value: undefined, id: 'id-fallback', label: 'L' }, undefined, undefined),
    ).toBeUndefined();
    expect(
      normalizeOption({ value: 'v', name: 'Name', title: undefined }, undefined, 'title')?.label,
    ).toBe('v');
  });

  it('falls back to String(value) for missing/null labels and coerces label values', () => {
    expect(normalizeOption({ value: 3 }, undefined, undefined)?.label).toBe('3');
    expect(normalizeOption({ value: 'v', label: null }, undefined, undefined)?.label).toBe('v');
    expect(normalizeOption({ value: 'v', label: 0 }, undefined, undefined)?.label).toBe('0');
    expect(normalizeOption({ value: 'v', label: false }, undefined, undefined)?.label).toBe(
      'false',
    );
  });

  it('projects primitives and coerces non-primitive candidates/values to strings', () => {
    expect(normalizeOption('x', undefined, undefined)).toEqual({
      label: 'x',
      value: 'x',
      disabled: undefined,
      raw: 'x',
    });
    expect(normalizeOption(2, undefined, undefined)).toEqual({
      label: '2',
      value: 2,
      disabled: undefined,
      raw: 2,
    });
    expect(normalizeOption(['a', 'b'], undefined, undefined)).toEqual({
      label: 'a,b',
      value: 'a,b',
      disabled: undefined,
      raw: ['a', 'b'],
    });
    expect(normalizeOption({ label: 'L', value: ['a'] }, undefined, undefined)?.value).toBe('a');
    expect(normalizeOption({ label: 'L', value: { x: 1 } }, undefined, undefined)?.value).toBe(
      '[object Object]',
    );
    expect(normalizeOption(null, undefined, undefined)).toBeUndefined();
    expect(normalizeOption(undefined, undefined, undefined)).toBeUndefined();
  });

  it('normalizes disabled to true or undefined', () => {
    expect(normalizeOption({ value: 'v', disabled: true }, undefined, undefined)?.disabled).toBe(
      true,
    );
    for (const disabled of [false, 1, 'true', undefined]) {
      expect(
        normalizeOption({ value: 'v', disabled }, undefined, undefined)?.disabled,
      ).toBeUndefined();
    }
  });

  it('drops candidates without a usable value', () => {
    expect(normalizeOption({ label: 'L' }, undefined, undefined)).toBeUndefined();
    expect(normalizeOption({ label: 'L', value: null }, undefined, undefined)).toBeUndefined();
  });
});

describe('normalizeOptions', () => {
  it('returns [] for non-array input', () => {
    expect(normalizeOptions(undefined, undefined, undefined)).toEqual([]);
    expect(normalizeOptions({}, undefined, undefined)).toEqual([]);
  });

  it('maps valid candidates and skips invalid ones', () => {
    expect(
      normalizeOptions([{ code: 'a', title: 'A' }, null, { code: 'b' }, 2], 'code', 'title'),
    ).toEqual([
      { label: 'A', value: 'a', disabled: undefined, raw: { code: 'a', title: 'A' } },
      { label: 'b', value: 'b', disabled: undefined, raw: { code: 'b' } },
      { label: '2', value: 2, disabled: undefined, raw: 2 },
    ]);
  });
});
