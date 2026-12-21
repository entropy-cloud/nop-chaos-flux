import { describe, expect, it } from 'vitest';
import { createRendererRegistry, resolveExplicitFieldRules } from '@nop-chaos/flux-core';
import type { RendererDefinition } from '@nop-chaos/flux-core';
import { createSchemaCompiler } from '@nop-chaos/flux-compiler';
import { dataRendererDefinitions } from '../index.js';

const rulesOf = (definition: RendererDefinition | undefined) =>
  definition ? resolveExplicitFieldRules(definition) : [];

function makeCompiler() {
  return createSchemaCompiler({ registry: createRendererRegistry(dataRendererDefinitions) });
}

function unknownProperty(
  diagnostics: readonly { code?: string; path?: string }[],
) {
  return diagnostics.filter((d) => d.code === 'unknown-property');
}

describe('data-source lifecycle action contracts (flux-contract-alignment E5)', () => {
  it('definition declares onSuccess/onError so closed-policy strict validation accepts them', () => {
    const ds = dataRendererDefinitions.find((d) => d.type === 'data-source');
    const fields = rulesOf(ds);
    expect(fields.find((f) => f.key === 'onSuccess')).toMatchObject({ kind: 'prop' });
    expect(fields.find((f) => f.key === 'onError')).toMatchObject({ kind: 'prop' });
  });

  it('strict validateSchema emits no unknown-property for onSuccess/onError', () => {
    const compiler = makeCompiler();
    const diagnostics =
      compiler.validate?.(
        {
          type: 'data-source',
          action: { actionType: 'url', url: 'test://users' },
          onSuccess: { actionType: 'url', url: '/notify/success' },
          onError: { actionType: 'url', url: '/notify/error' },
        },
        { validation: { strictMode: true } },
      ) ?? [];
    expect(unknownProperty(diagnostics)).toEqual([]);
  });

  it('strict validateSchema still flags genuinely unknown data-source props', () => {
    const compiler = makeCompiler();
    const diagnostics =
      compiler.validate?.(
        { type: 'data-source', typoProp: 1 },
        { validation: { strictMode: true } },
      ) ?? [];
    expect(unknownProperty(diagnostics)).toEqual([
      expect.objectContaining({ path: '/typoProp' }),
    ]);
  });

  it('$crud injected-local shape declares the rows channel', () => {
    const crud = dataRendererDefinitions.find((d) => d.type === 'crud');
    const shape = crud?.injectedLocals?.$crud?.shape;
    expect(shape?.kind).toBe('object');
    if (shape?.kind === 'object') {
      expect(shape.fields.rows).toMatchObject({ kind: 'array' });
      expect(shape.optional).toContain('rows');
    }
  });
});
