import { describe, expect, expectTypeOf, it } from 'vitest';
import type {
  RendererDefinition,
  ValidationContributor,
  ValueContract,
  ValueShape,
} from './index.js';

const sample: ValueContract = {
  valueKind: 'range',
  emptyValue: [{ value: { kind: 'undefined' } }],
  cardinality: 'range',
  boundaryShape: 'delimited-string',
  normalize: { kind: 'range-swap', uses: ['valueFormat', 'utc'] },
  valueAdaptation: { transformInAction: false, transformOutAction: false },
};

describe('ValueContract public metadata contract', () => {
  it('is exported from the package root and attached to RendererDefinition', () => {
    expectTypeOf<RendererDefinition['valueContract']>().toEqualTypeOf<ValueContract | undefined>();
    expectTypeOf<ValueContract>().toBeObject();
    expectTypeOf<ValueContract['emptyValue']>().toEqualTypeOf<
      readonly import('./index.js').ValueEmptyRule[]
    >();
  });

  it('is JSON-safe data only and has no parse or serialize vocabulary', () => {
    expect(JSON.parse(JSON.stringify(sample))).toEqual(sample);
    expect(sample).not.toHaveProperty('parse');
    expect(sample).not.toHaveProperty('serialize');
    expectTypeOf<keyof ValueContract>().toEqualTypeOf<
      | 'valueKind'
      | 'emptyValue'
      | 'cardinality'
      | 'modeFields'
      | 'boundaryShape'
      | 'normalize'
      | 'valueAdaptation'
    >();
    expectTypeOf<keyof NonNullable<ValueContract['valueAdaptation']>>().toEqualTypeOf<
      'transformInAction' | 'transformOutAction'
    >();
    expectTypeOf<keyof NonNullable<ValueContract['normalize']>>().toEqualTypeOf<'kind' | 'uses'>();
    expectTypeOf<keyof NonNullable<ValueContract['emptyValue'][number]>>().toEqualTypeOf<
      'when' | 'value'
    >();
  });

  it('keeps validation classification and structural ValueShape untouched', () => {
    expectTypeOf<ValidationContributor['valueKind']>().toEqualTypeOf<
      'scalar' | 'array' | 'object' | undefined
    >();
    expectTypeOf<Extract<ValueShape, { kind: 'range' }>>().toEqualTypeOf<never>();
    expectTypeOf<Extract<ValueShape, { kind: 'file' }>>().toEqualTypeOf<never>();
  });
});
