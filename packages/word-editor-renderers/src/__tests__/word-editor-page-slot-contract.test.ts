import { describe, expect, it } from 'vitest';
import { wordEditorRendererBindings } from '../renderers.js';

// Discriminator (flux-contract-alignment E7): word-editor-page consumes
// props.props.readOnly (use-word-editor-state.ts) and types.ts declares it,
// but the registry previously omitted the slot while unknownPropPolicy is
// 'closed' — the prop was silently rejected at the contract boundary.
describe('word-editor-page slot contract', () => {
  it('declares the readOnly prop slot consumed by use-word-editor-state', () => {
    const binding = wordEditorRendererBindings.find(
      (b) => b.definition.type === 'word-editor-page',
    );
    expect(binding).toBeDefined();

    const slot = binding?.definition.slots?.readOnly;
    expect(slot).toBeDefined();
    expect(slot?.key).toBe('readOnly');
    if (slot?.kind !== 'prop') {
      throw new Error(`readOnly slot kind is ${String(slot?.kind)}, expected 'prop'`);
    }
    expect(slot.shape).toMatchObject({ kind: 'boolean' });
    expect(slot.authoring?.displayName).toBe('Read Only');
    expect(slot.authoring?.description).toBeTruthy();
  });
});
