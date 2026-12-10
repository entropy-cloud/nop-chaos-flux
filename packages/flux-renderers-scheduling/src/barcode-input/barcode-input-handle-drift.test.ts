import { describe, expect, it } from 'vitest';
import { collectCapabilityContractDrift } from '@nop-chaos/flux-core';
import {
  BARCODE_INPUT_CAPABILITY_CONTRACTS,
  BARCODE_INPUT_HANDLE_METHODS,
} from './barcode-input-capability-contracts.js';
import { schedulingAuxRendererBindings } from '../scheduling-renderer-definitions-aux.js';

/**
 * Arm10 R4 (P1-MA1.3-001) drift pin: the `barcode-input` renderer declares
 * capability contracts in scheduling-renderer-definitions-aux.ts while the
 * dispatch table (6 methods — the longest in the family) is consumed by
 * `useInputComponentHandle` in barcode-input.tsx. Both faces must stay
 * aligned with the shared `BARCODE_INPUT_HANDLE_METHODS` constant.
 */
describe('arm10 R4 — barcode-input capability contract ↔ BARCODE_INPUT_HANDLE_METHODS alignment', () => {
  const definition = schedulingAuxRendererBindings
    .map((binding) => binding.definition as { type?: string; componentCapabilityContracts?: unknown[] })
    .find((def) => def.type === 'barcode-input');

  it('barcode-input declares componentCapabilityContracts', () => {
    expect(definition).toBeDefined();
    expect(definition?.componentCapabilityContracts).toBeDefined();
  });

  it('declaration face is exactly the dispatch table (no drift)', () => {
    expect(
      collectCapabilityContractDrift(
        definition?.componentCapabilityContracts as never,
        BARCODE_INPUT_HANDLE_METHODS,
      ),
    ).toEqual([]);
  });

  it('the definition references the shared constant, not a re-declared literal', () => {
    expect(definition?.componentCapabilityContracts).toBe(BARCODE_INPUT_CAPABILITY_CONTRACTS);
  });
});
