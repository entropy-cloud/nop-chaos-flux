import { describe, expect, it } from 'vitest';
import type { ValueContract } from '@nop-chaos/flux-core';
import { inputFileRendererDefinition } from '../input-file-renderer.js';
import { inputImageRendererDefinition } from '../input-image-renderer.js';

const uploadValueContract: ValueContract = {
  valueKind: 'file',
  emptyValue: [
    { when: { multiple: true }, value: { kind: 'empty-array' } },
    { when: { valueMode: 'array' }, value: { kind: 'empty-array' } },
    { value: { kind: 'undefined' } },
  ],
  cardinality: 'single-or-multiple',
  modeFields: ['multiple', 'valueMode'],
  boundaryShape: ['scalar', 'object', 'array'],
  normalize: { kind: 'upload-value-mode', uses: ['multiple', 'valueMode'] },
};

describe('advanced upload ValueContract metadata', () => {
  it('input-file declares the upload value contract exactly', () => {
    expect(inputFileRendererDefinition.valueContract).toEqual(uploadValueContract);
    expect(JSON.parse(JSON.stringify(inputFileRendererDefinition.valueContract))).toEqual(
      uploadValueContract,
    );
  });

  it('input-image declares the upload value contract exactly', () => {
    expect(inputImageRendererDefinition.valueContract).toEqual(uploadValueContract);
    expect(JSON.parse(JSON.stringify(inputImageRendererDefinition.valueContract))).toEqual(
      uploadValueContract,
    );
  });

  it('valueMode array forces empty-array even when multiple is explicitly false', () => {
    const context = { multiple: false, valueMode: 'array' };
    const firstMatch = uploadValueContract.emptyValue.find(
      (rule) =>
        (!rule.when?.multiple || context.multiple === rule.when.multiple) &&
        (!rule.when?.valueMode || context.valueMode === rule.when.valueMode),
    );
    expect(firstMatch?.value).toEqual({ kind: 'empty-array' });
    expect(uploadValueContract.emptyValue[1]?.when).toEqual({ valueMode: 'array' });
  });
});
