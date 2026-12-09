import type { CapabilityContract } from '@nop-chaos/flux-core';

/**
 * Arm10 R4 (P1-MA1.3-001): single source of truth for the `barcode-input`
 * ComponentHandle family. The `componentCapabilityContracts` declaration
 * face (scheduling-renderer-definitions-aux.ts) and the dispatch table
 * passed to `useInputComponentHandle` (barcode-input.tsx) both derive from
 * this module; alignment is pinned by
 * `barcode-input-handle-drift.test.ts`.
 */
export const BARCODE_INPUT_CAPABILITY_CONTRACTS = [
  {
    id: 'clear',
    displayName: 'Clear',
    description: 'Clear the current barcode value.',
  },
  {
    id: 'reset',
    displayName: 'Reset',
    description: 'Reset the scanner to its initial state.',
  },
  {
    id: 'focus',
    displayName: 'Focus',
    description: 'Focus the barcode input.',
  },
  {
    id: 'scanNow',
    displayName: 'Scan Now',
    description: 'Trigger an immediate barcode scan.',
  },
  {
    id: 'stopScan',
    displayName: 'Stop Scan',
    description: 'Stop the active barcode scan.',
  },
  {
    id: 'resetWasmPromise',
    displayName: 'Reset WASM',
    description: 'Reset the WASM barcode detector promise.',
  },
] as const satisfies readonly CapabilityContract[];

export const BARCODE_INPUT_HANDLE_METHODS = BARCODE_INPUT_CAPABILITY_CONTRACTS.map(
  (contract) => contract.id,
);
