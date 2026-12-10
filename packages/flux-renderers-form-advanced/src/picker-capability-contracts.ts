import type { CapabilityContract } from '@nop-chaos/flux-core';

/**
 * Arm10 R4 (P1-MA1.3-001): single source of truth for the `picker`
 * ComponentHandle family. The `componentCapabilityContracts` declaration
 * face (picker-renderer-definition.ts) and the dispatch table passed to
 * `useInputComponentHandle` (picker-renderer.tsx) both derive from this
 * module; alignment is pinned by `__tests__/picker-handle-drift.test.ts`.
 */
export const PICKER_CAPABILITY_CONTRACTS = [
  {
    id: 'open',
    displayName: 'Open',
    description: 'Open the picker popup (registered via useInputComponentHandle).',
  },
  {
    id: 'clear',
    displayName: 'Clear',
    description: 'Clear the committed picker value (registered via useInputComponentHandle).',
  },
] as const satisfies readonly CapabilityContract[];

export const PICKER_HANDLE_METHODS = PICKER_CAPABILITY_CONTRACTS.map((contract) => contract.id);
