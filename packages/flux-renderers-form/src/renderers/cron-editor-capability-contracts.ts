import type { CapabilityContract } from '@nop-chaos/flux-core';

/**
 * Arm10 R4 (P1-MA1.3-001): single source of truth for the `cron-editor`
 * ComponentHandle family. The `componentCapabilityContracts` declaration
 * face (cron-editor-renderer-definitions.ts) and the dispatch table passed
 * to `useStandardFieldHandle` (cron-editor-renderer.tsx) both derive from
 * this module; alignment is pinned by
 * `renderers/__tests__/cron-editor-handle-drift.test.ts`.
 */
export const CRON_EDITOR_CAPABILITY_CONTRACTS = [
  {
    id: 'clear',
    displayName: 'Clear',
    description: 'Clear the schedule value (commit undefined).',
  },
  {
    id: 'reset',
    displayName: 'Reset',
    description: 'Restore the field value to its current bound value.',
  },
  {
    id: 'focus',
    displayName: 'Focus',
    description: 'Focus the primary input of the current mode.',
  },
] as const satisfies readonly CapabilityContract[];

export const CRON_EDITOR_HANDLE_METHODS = CRON_EDITOR_CAPABILITY_CONTRACTS.map(
  (contract) => contract.id,
);
