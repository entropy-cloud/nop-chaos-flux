import { describe, expect, it } from 'vitest';
import { collectCapabilityContractDrift } from '@nop-chaos/flux-core';
import { codeEditorCapabilityContracts, codeEditorRendererDefinition } from '../code-editor-renderer.js';
import { SUPPORTED_METHODS } from '../code-editor-renderer/use-code-editor-handle.js';

/**
 * Arm10 R4 (P1-MA1.3-001) sweep pin: `code-editor` dispatches through a
 * low-level `ComponentHandle` (`SUPPORTED_METHODS` in use-code-editor-handle.ts)
 * while the declaration face lives in code-editor-renderer.tsx. Both faces
 * must stay aligned.
 */
describe('arm10 R4 — code-editor capability contract ↔ SUPPORTED_METHODS alignment', () => {
  it('declaration face is exactly the dispatch table (no drift)', () => {
    expect(collectCapabilityContractDrift(codeEditorCapabilityContracts, SUPPORTED_METHODS)).toEqual([]);
  });

  it('the definition references the shared constant, not a re-declared literal', () => {
    expect(codeEditorRendererDefinition.componentCapabilityContracts).toBe(
      codeEditorCapabilityContracts,
    );
  });
});
