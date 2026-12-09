import { describe, expect, it } from 'vitest';
import { collectCapabilityContractDrift } from '@nop-chaos/flux-core';
import {
  SURFACE_CAPABILITY_CONTRACTS,
  SURFACE_HANDLE_METHODS,
} from '../surface-handle-capability-contracts.js';
import {
  commandPaletteRendererDefinition,
  dialogRendererDefinition,
  drawerRendererDefinition,
} from '../surface-renderer-definitions.js';

/**
 * Arm10 R4 (P1-MA1.3-001) drift pin: the surface family (dialog / drawer /
 * command-palette) declares `surfaceHandleCapabilityContracts` in
 * surface-renderer-definitions.ts while the actual handle dispatch table
 * lives in use-surface-renderer.ts (`useSurfaceComponentHandle` methods).
 * Both faces must stay aligned with the shared
 * `SURFACE_HANDLE_METHODS` constant.
 */
describe('arm10 R4 — surface family capability contract ↔ SURFACE_HANDLE_METHODS alignment', () => {
  const surfaceDefinitions = [
    { type: 'dialog', definition: dialogRendererDefinition },
    { type: 'drawer', definition: drawerRendererDefinition },
    { type: 'command-palette', definition: commandPaletteRendererDefinition },
  ];

  it('every surface definition is exactly the dispatch table (no drift)', () => {
    for (const { type, definition } of surfaceDefinitions) {
      const contracts = definition.componentCapabilityContracts ?? [];
      expect(collectCapabilityContractDrift(contracts, SURFACE_HANDLE_METHODS), type).toEqual([]);
    }
  });

  it('every surface definition references the shared constant, not a re-declared literal', () => {
    for (const { type, definition } of surfaceDefinitions) {
      expect(definition.componentCapabilityContracts, type).toBe(SURFACE_CAPABILITY_CONTRACTS);
    }
  });
});
