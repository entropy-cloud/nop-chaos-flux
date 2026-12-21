import { describe, expect, it } from 'vitest';
import type { ValueContract } from '@nop-chaos/flux-core';
import { dateRendererDefinitions } from '../renderers/date-renderer-definitions.js';
import { inputRendererDefinitions } from '../renderers/input.js';

const dateRangeValueContract: ValueContract = {
  valueKind: 'range',
  emptyValue: [{ value: { kind: 'undefined' } }],
  cardinality: 'range',
  boundaryShape: 'delimited-string',
  normalize: { kind: 'range-swap', uses: ['valueFormat', 'utc'] },
};

const selectValueContract: ValueContract = {
  valueKind: ['scalar', 'array'],
  emptyValue: [
    { when: { multiple: true }, value: { kind: 'empty-array' } },
    { value: { kind: 'undefined' } },
  ],
  cardinality: 'single-or-multiple',
  modeFields: ['multiple'],
  boundaryShape: ['scalar', 'array'],
};

describe('form ValueContract metadata', () => {
  it('date-range declares its delimited range value contract exactly', () => {
    const definition = dateRendererDefinitions.find((entry) => entry.type === 'date-range');
    expect(definition?.valueContract).toEqual(dateRangeValueContract);
    expect(JSON.parse(JSON.stringify(definition?.valueContract))).toEqual(dateRangeValueContract);
  });

  it('select declares its single-or-multiple value contract exactly', () => {
    const definition = inputRendererDefinitions.find((entry) => entry.type === 'select');
    expect(definition?.valueContract).toEqual(selectValueContract);
    expect(JSON.parse(JSON.stringify(definition?.valueContract))).toEqual(selectValueContract);
  });
});
