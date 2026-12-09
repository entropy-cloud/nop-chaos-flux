import type { CapabilityContract } from '@nop-chaos/flux-core';

/**
 * Arm10 R4 (P1-MA1.3-001): single source of truth for the surface family
 * (dialog / drawer / command-palette) ComponentHandle. The
 * `componentCapabilityContracts` declaration face
 * (surface-renderer-definitions.ts) and the dispatch table passed to
 * `useSurfaceComponentHandle` (use-surface-renderer.ts) both derive from
 * this module; alignment is pinned by
 * `__tests__/surface-handle-drift.test.ts`.
 */
export const SURFACE_CAPABILITY_CONTRACTS = [
  {
    id: 'open',
    displayName: 'Open',
    description:
      'Open the declarative surface. No-op when already open or when the surface is externally controlled via the `open` prop; returns { ok: true, skipped: true } in those cases.',
  },
  {
    id: 'close',
    displayName: 'Close',
    description:
      'Close the declarative surface. No-op when already closed or when the surface is externally controlled via the `open` prop; returns { ok: true, skipped: true } in those cases.',
  },
  {
    id: 'toggle',
    displayName: 'Toggle',
    description:
      'Toggle the declarative surface open/close state. No-op when the surface is externally controlled via the `open` prop; returns { ok: true, skipped: true } in that case.',
  },
] as const satisfies readonly CapabilityContract[];

export const SURFACE_HANDLE_METHODS = SURFACE_CAPABILITY_CONTRACTS.map((contract) => contract.id);
