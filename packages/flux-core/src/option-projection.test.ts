import { describe, expect, it } from 'vitest';
import {
  projectChoiceGroups,
  projectChoiceOptions,
  projectOption,
  projectOptions,
  readOptionField,
} from './option-projection.js';

describe('readOptionField', () => {
  it('reads a literal property by default, including dotted keys', () => {
    const record = { 'a.b': 'literal', a: { b: 'nested' } };
    expect(readOptionField(record, 'a.b')).toBe('literal');
    expect(readOptionField(record, 'a')).toEqual({ b: 'nested' });
  });

  it('retains present-but-undefined properties as undefined', () => {
    const record = { label: undefined };
    expect('label' in record).toBe(true);
    expect(readOptionField(record, 'label')).toBeUndefined();
    expect(readOptionField(record, 'missing')).toBeUndefined();
  });

  it('reads dotted paths via getIn when lookup is path', () => {
    const record = { 'a.b': 'literal', a: { b: 'nested', deep: { value: 0 } } };
    expect(readOptionField(record, 'a.b', { lookup: 'path' })).toBe('nested');
    expect(readOptionField(record, 'a.deep.value', { lookup: 'path' })).toBe(0);
    expect(readOptionField(record, 'a.missing', { lookup: 'path' })).toBeUndefined();
  });

  it('returns undefined for non-object inputs', () => {
    expect(readOptionField(null, 'a')).toBeUndefined();
    expect(readOptionField(undefined, 'a')).toBeUndefined();
    expect(readOptionField('text', 'length')).toBeUndefined();
    expect(readOptionField('text', 'length', { lookup: 'path' })).toBeUndefined();
  });
});

describe('projectOption', () => {
  it('uses explicit valueKey/labelKey when declared', () => {
    expect(
      projectOption(
        { code: 'a', title: 'Alpha', name: 'ignored' },
        { valueKey: 'code', labelKey: 'title', includeRaw: true },
      ),
    ).toEqual({
      label: 'Alpha',
      value: 'a',
      disabled: undefined,
      raw: { code: 'a', title: 'Alpha', name: 'ignored' },
    });
  });

  it('does not fall back when an explicit key is present but undefined', () => {
    expect(
      projectOption(
        { valueKey: undefined, value: 'fallback', id: 'id-fallback', label: 'L' },
        { valueKey: 'valueKey', labelKey: 'missingKey' },
      ),
    ).toBeUndefined();
    expect(
      projectOption(
        { valueKey: undefined, value: 'fallback', id: 'id-fallback', label: 'L' },
        { valueKey: 'valueKey', labelKey: 'titleKey' },
      ),
    ).toBeUndefined();
  });

  it('falls back to value/id and label/name by key presence when explicit keys are absent', () => {
    expect(
      projectOption({ id: 'id-1', name: 'Name' }, { valueKey: 'code', labelKey: 'title' }),
    ).toEqual({
      label: 'Name',
      value: 'id-1',
      disabled: undefined,
    });
    expect(projectOption({ value: 'v', name: 'Name', label: undefined })).toEqual({
      label: 'v',
      value: 'v',
      disabled: undefined,
    });
    expect(projectOption({ value: 'v', name: 'Name' })).toEqual({
      label: 'Name',
      value: 'v',
      disabled: undefined,
    });
    // `value` present but undefined blocks the `id` fallback (key-presence, not nullish).
    expect(projectOption({ value: undefined, id: 'id-2', label: 'L' })).toBeUndefined();
  });

  it('falls back to String(value) when labelKey is present but undefined, without name fallback', () => {
    expect(
      projectOption({ value: 'v', name: 'Name', title: undefined }, { labelKey: 'title' }),
    ).toEqual({
      label: 'v',
      value: 'v',
      disabled: undefined,
    });
    expect(
      projectOption({ value: 3, name: 'Name', title: undefined }, { labelKey: 'title' })?.label,
    ).toBe('3');
  });

  it('coerces non-null label values to String', () => {
    expect(projectOption({ label: 0, value: 'v' })?.label).toBe('0');
    expect(projectOption({ label: false, value: 'v' })?.label).toBe('false');
    expect(projectOption({ label: '', value: 'v' })?.label).toBe('');
    expect(projectOption({ label: null, value: 'v' })?.label).toBe('v');
  });

  it('projects primitive candidates like option-normalize', () => {
    expect(projectOption('a', { includeRaw: true })).toEqual({
      label: 'a',
      value: 'a',
      disabled: undefined,
      raw: 'a',
    });
    expect(projectOption(0)).toEqual({ label: '0', value: 0, disabled: undefined });
    expect(projectOption(false)).toEqual({ label: 'false', value: false, disabled: undefined });
  });

  it('coerces non-primitive candidates and values by default, and drops them when coercion is off', () => {
    expect(projectOption(['a', 'b'])).toEqual({ label: 'a,b', value: 'a,b', disabled: undefined });
    expect(projectOption({ label: 'L', value: ['a'] })).toEqual({
      label: 'L',
      value: 'a',
      disabled: undefined,
    });
    expect(projectOption({ label: 'L', value: { x: 1 } })?.value).toBe('[object Object]');
    expect(projectOption(['a'], { coerceNonPrimitiveValues: false })).toBeUndefined();
    expect(
      projectOption({ label: 'L', value: ['a'] }, { coerceNonPrimitiveValues: false }),
    ).toBeUndefined();
    expect(projectOption('a', { coerceNonPrimitiveValues: false })).toEqual({
      label: 'a',
      value: 'a',
      disabled: undefined,
    });
  });

  it('stringLabelOnly drops non-string and missing labels', () => {
    expect(projectOption({ label: 1, value: 'v' }, { stringLabelOnly: true })).toBeUndefined();
    expect(projectOption({ value: 'v' }, { stringLabelOnly: true })).toBeUndefined();
    expect(
      projectOption({ label: undefined, value: 'v' }, { stringLabelOnly: true }),
    ).toBeUndefined();
    expect(projectOption({ label: 'ok', value: 'v' }, { stringLabelOnly: true })).toEqual({
      label: 'ok',
      value: 'v',
      disabled: undefined,
    });
  });

  it('preserveExtra keeps code/description and other metadata', () => {
    const projected = projectOption(
      { label: 'A', value: 'a', code: 'A_CODE', description: 'desc', extra: 1 },
      { preserveExtra: true },
    );
    expect(projected).toEqual({
      label: 'A',
      value: 'a',
      code: 'A_CODE',
      description: 'desc',
      extra: 1,
      disabled: undefined,
    });
  });

  it('includeRaw attaches the original candidate; omit by default', () => {
    const candidate = { label: 'A', value: 'a' };
    expect(projectOption(candidate, { includeRaw: true })?.raw).toBe(candidate);
    expect('raw' in (projectOption(candidate) ?? {})).toBe(false);
  });

  it('normalizes disabled and disabledTip strictly', () => {
    expect(projectOption({ label: 'A', value: 'a', disabled: true })?.disabled).toBe(true);
    for (const disabled of [false, 1, 'true', null, undefined]) {
      expect(projectOption({ label: 'A', value: 'a', disabled })?.disabled).toBeUndefined();
    }
    expect(
      projectOption(
        { label: 'A', value: 'a', disabled: true, disabledTip: 'locked' },
        { includeDisabledTip: true },
      ),
    ).toMatchObject({ disabled: true, disabledTip: 'locked' });
    expect(
      projectOption({ label: 'A', value: 'a', disabledTip: 7 }, { includeDisabledTip: true })
        ?.disabledTip,
    ).toBeUndefined();
    expect('disabledTip' in (projectOption({ label: 'A', value: 'a' }) ?? {})).toBe(false);
  });

  it('drops candidates without a usable value', () => {
    expect(projectOption({ label: 'A' })).toBeUndefined();
    expect(projectOption({ label: 'A', value: null })).toBeUndefined();
    expect(projectOption(null)).toBeUndefined();
    expect(projectOption(undefined)).toBeUndefined();
  });

  it('recordsOnly rejects primitives and arrays even when they are coercible', () => {
    expect(projectOption('a', { recordsOnly: true })).toBeUndefined();
    expect(projectOption(['a'], { recordsOnly: true })).toBeUndefined();
    expect(projectOption({ label: 'A', value: 'a' }, { recordsOnly: true })).toEqual({
      label: 'A',
      value: 'a',
      disabled: undefined,
    });
  });

  it('supports disabled non-fallback keys for the strict choice projection', () => {
    expect(
      projectOption(
        { id: 'id-only', name: 'N' },
        {
          valueKey: 'value',
          labelKey: 'label',
          fallbackValueKeys: ['value'],
          fallbackLabelKeys: ['label'],
          stringLabelOnly: true,
        },
      ),
    ).toBeUndefined();
    expect(
      projectOption(
        { name: 'N', value: 'v' },
        {
          valueKey: 'value',
          labelKey: 'label',
          fallbackValueKeys: ['value'],
          fallbackLabelKeys: ['label'],
          stringLabelOnly: true,
        },
      ),
    ).toBeUndefined();
  });
});

describe('projectOptions', () => {
  it('returns [] for non-array input and filters invalid candidates', () => {
    expect(projectOptions(undefined)).toEqual([]);
    expect(projectOptions({})).toEqual([]);
    expect(projectOptions([{ label: 'A', value: 'a' }, null, { label: 'B' }, 2])).toEqual([
      { label: 'A', value: 'a', disabled: undefined },
      { label: '2', value: 2, disabled: undefined },
    ]);
  });

  it('applies the config to every candidate', () => {
    expect(
      projectOptions(
        [
          { code: 'a', title: 'A' },
          { code: 'b', title: 'B' },
        ],
        {
          valueKey: 'code',
          labelKey: 'title',
          includeRaw: true,
        },
      ),
    ).toEqual([
      { label: 'A', value: 'a', disabled: undefined, raw: { code: 'a', title: 'A' } },
      { label: 'B', value: 'b', disabled: undefined, raw: { code: 'b', title: 'B' } },
    ]);
  });
});

describe('projectChoiceOptions', () => {
  it('returns [] for non-array input', () => {
    expect(projectChoiceOptions(undefined)).toEqual([]);
    expect(projectChoiceOptions({})).toEqual([]);
  });

  it('drops primitives, non-records, missing/non-string labels and missing/non-primitive values', () => {
    expect(
      projectChoiceOptions([
        { label: 'ok', value: 1 },
        { label: 42, value: 'bad-label' },
        { label: 'missing-value' },
        { label: 'id-fallback-not-allowed', id: 'id' },
        { name: 'name-fallback-not-allowed', value: 'v' },
        { label: 'object-value', value: { x: 1 } },
        null,
        'string-entry',
        ['array-entry'],
      ]),
    ).toEqual([{ label: 'ok', value: 1, disabled: undefined, disabledTip: undefined }]);
  });

  it('normalizes disabled/disabledTip and preserves extra fields', () => {
    const [option] = projectChoiceOptions([
      {
        label: 'a',
        value: 'a',
        disabled: true,
        disabledTip: 'locked',
        code: 'a-code',
        description: 'A desc',
        extra: 'kept',
      },
    ]);
    expect(option).toEqual({
      label: 'a',
      value: 'a',
      disabled: true,
      disabledTip: 'locked',
      code: 'a-code',
      description: 'A desc',
      extra: 'kept',
    });
    const [optionB] = projectChoiceOptions([
      { label: 'b', value: 'b', disabled: false, disabledTip: 7 },
    ]);
    expect(optionB).toMatchObject({ disabled: undefined, disabledTip: undefined });
    expect(Object.keys(optionB ?? {})).toEqual(
      expect.arrayContaining(['label', 'value', 'disabled', 'disabledTip']),
    );
  });

  it('supports boolean option values and does not attach raw', () => {
    expect(projectChoiceOptions([{ label: 'yes', value: true }])).toEqual([
      { label: 'yes', value: true, disabled: undefined, disabledTip: undefined },
    ]);
    expect('raw' in (projectChoiceOptions([{ label: 'a', value: 'a' }])[0] ?? {})).toBe(false);
  });
});

describe('projectChoiceGroups', () => {
  it('returns [] for non-array input', () => {
    expect(projectChoiceGroups(undefined)).toEqual([]);
  });

  it('drops invalid and empty groups and only keeps label/options', () => {
    expect(
      projectChoiceGroups([
        { label: 'group-a', options: [{ label: 'a', value: 'a' }], extra: 'dropped' },
        { label: 'empty', options: [] },
        { label: 'bad', options: [{ label: 1, value: 'x' }] },
        { label: 42, options: [] },
        null,
      ]),
    ).toEqual([
      {
        label: 'group-a',
        options: [{ label: 'a', value: 'a', disabled: undefined, disabledTip: undefined }],
      },
    ]);
  });
});
