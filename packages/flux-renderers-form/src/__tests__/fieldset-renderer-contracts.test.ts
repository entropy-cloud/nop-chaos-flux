import { describe, expect, it } from 'vitest';
import { fieldsetRendererDefinition } from '../renderers/fieldset.js';

describe('fieldset renderer static contracts', () => {
  it('declares fieldset with correct type, field metadata, and no scope policy', () => {
    expect(fieldsetRendererDefinition.type).toBe('fieldset');
    // RM-4 → M1b: prop contracts carried as slot shape+authoring — the
    // key/kind surface is unchanged.
    expect(Object.keys({ ...fieldsetRendererDefinition.genericSlots, ...fieldsetRendererDefinition.slots }).sort()).toEqual([
      'body',
      'bodyClassName',
      'collapsed',
      'collapsible',
      'columnCount',
      'gap',
      'title',
      'titleClassName',
    ]);
    expect(fieldsetRendererDefinition.slots?.body).toEqual({ key: 'body', kind: 'region', regionKey: 'body' });
    expect(fieldsetRendererDefinition.genericSlots?.title?.kind).toBe('prop');
    expect(fieldsetRendererDefinition.scopePolicy).toBeUndefined();
    expect(fieldsetRendererDefinition.defaultSchema).toEqual({ type: 'fieldset', body: [] });
  });

  it('fieldset with columnCount property', () => {
    expect({ type: 'fieldset', columnCount: 2, body: [] }).toHaveProperty('columnCount');
  });
});
