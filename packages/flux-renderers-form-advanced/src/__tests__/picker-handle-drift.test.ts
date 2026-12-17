import { describe, expect, it } from 'vitest';
import { collectCapabilityContractDrift } from '@nop-chaos/flux-core';
import {
  PICKER_CAPABILITY_CONTRACTS,
  PICKER_HANDLE_METHODS,
} from '../picker-capability-contracts.js';
import { pickerRendererDefinition } from '../picker-renderer-definition.js';

/**
 * Arm10 R4 (P1-MA1.3-001) drift pin: the `picker` renderer's
 * `componentCapabilityContracts` declaration face must stay aligned with
 * `PICKER_HANDLE_METHODS` — the dispatch table consumed by
 * `useInputComponentHandle` in picker-renderer.tsx.
 */
describe('arm10 R4 — picker capability contract ↔ PICKER_HANDLE_METHODS alignment', () => {
  const contracts = pickerRendererDefinition.componentCapabilityContracts ?? [];

  it('declaration face is exactly the dispatch table (no drift)', () => {
    expect(collectCapabilityContractDrift(contracts, PICKER_HANDLE_METHODS)).toEqual([]);
  });

  it('the definition references the shared constant, not a re-declared literal', () => {
    expect(contracts).toBe(PICKER_CAPABILITY_CONTRACTS);
  });

  // P3-MA1.2-004 (arm11 R6): both faces derive from the shared constant, so
  // mutating the constant itself stays green under the alignment pins. This
  // X1-style literal snapshot locks the capability-face membership itself.
  it('capability face membership is locked (X1-style literal snapshot)', () => {
    expect(PICKER_HANDLE_METHODS).toEqual(['open', 'clear']);
    expect(PICKER_CAPABILITY_CONTRACTS.map((contract) => contract.id)).toEqual(
      PICKER_HANDLE_METHODS,
    );
  });
});
