import { describe, expect, it } from 'vitest';
import { collectCapabilityContractDrift } from '@nop-chaos/flux-core';
import {
  CRON_EDITOR_CAPABILITY_CONTRACTS,
  CRON_EDITOR_HANDLE_METHODS,
} from '../cron-editor-capability-contracts.js';
import { cronEditorRendererDefinition } from '../cron-editor-renderer-definitions.js';

/**
 * Arm10 R4 (P1-MA1.3-001) drift pin: the `cron-editor` renderer's
 * `componentCapabilityContracts` declaration face must stay aligned with
 * `CRON_EDITOR_HANDLE_METHODS` — the dispatch table consumed by
 * `useStandardFieldHandle` in cron-editor-renderer.tsx. The ids are the
 * authoring/validation surface; a silent drift reintroduces
 * `unvalidated-component-target` strict diagnostics or unvalidated
 * component targets (same failure family as arm9 P1-MA9.2-001).
 */
describe('arm10 R4 — cron-editor capability contract ↔ CRON_EDITOR_HANDLE_METHODS alignment', () => {
  const contracts = cronEditorRendererDefinition.componentCapabilityContracts ?? [];

  it('declaration face is exactly the dispatch table (no drift)', () => {
    expect(collectCapabilityContractDrift(contracts, CRON_EDITOR_HANDLE_METHODS)).toEqual([]);
  });

  it('the definition references the shared constant, not a re-declared literal', () => {
    expect(contracts).toBe(CRON_EDITOR_CAPABILITY_CONTRACTS);
  });

  // P3-MA1.2-004 (arm11 R6): both faces derive from the shared constant, so
  // mutating the constant itself stays green under the alignment pins. This
  // X1-style literal snapshot locks the capability-face membership itself.
  it('capability face membership is locked (X1-style literal snapshot)', () => {
    expect(CRON_EDITOR_HANDLE_METHODS).toEqual(['clear', 'reset', 'focus']);
    expect(CRON_EDITOR_CAPABILITY_CONTRACTS.map((contract) => contract.id)).toEqual(
      CRON_EDITOR_HANDLE_METHODS,
    );
  });
});
