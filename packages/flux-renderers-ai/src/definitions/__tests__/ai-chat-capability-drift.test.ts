import { describe, expect, it } from 'vitest';
import { AI_COMPONENT_METHODS } from '../../adapters/ai-component-handle.js';
import { p0RendererBindings } from '../p0-renderer-bindings.js';

/**
 * P1-MA9.2-001 regression pin (arm9 R1): the `ai-chat` renderer definition
 * must declare a `componentCapabilityContracts` entry for every logical
 * method in `AI_COMPONENT_METHODS` — no more, no less. The handle dispatches
 * through the invoke model, but the declared contract ids are the
 * authoring/validation surface (`resolveComponentCapabilityContract` in
 * action-adapter.ts + compile-time action-selector-validation.ts); a drift
 * between the two sets silently reintroduces the
 * `unvalidated-component-target` strict diagnostic / missing contract
 * validation for the drifted methods.
 *
 * Also covers the P2-MA2.2-005 first-block mechanism investment for the ai
 * package: the hardcoded `AI_COMPONENT_METHODS` family is pinned against the
 * declaration surface (family-wide drift gate stays Deferred).
 */
describe('P1-MA9.2-001 — ai-chat capability contract ↔ AI_COMPONENT_METHODS alignment', () => {
  const aiChatDefinition = p0RendererBindings.find((binding) => {
    return (binding.definition as { type?: string }).type === 'ai-chat';
  })?.definition as
    | {
        componentCapabilityContracts?: readonly { id: string; displayName: string }[];
      }
    | undefined;

  it('ai-chat declares componentCapabilityContracts', () => {
    expect(aiChatDefinition).toBeDefined();
    expect(aiChatDefinition?.componentCapabilityContracts).toBeDefined();
    expect(aiChatDefinition?.componentCapabilityContracts?.length).toBeGreaterThan(0);
  });

  it('declared contract ids are exactly AI_COMPONENT_METHODS (set equality)', () => {
    const declared = (aiChatDefinition?.componentCapabilityContracts ?? []).map((c) => c.id);
    expect([...declared].sort()).toEqual([...AI_COMPONENT_METHODS].sort());
  });

  it('every declared contract carries displayName and matches declaration order of AI_COMPONENT_METHODS', () => {
    const contracts = aiChatDefinition?.componentCapabilityContracts ?? [];
    expect(contracts.map((c) => c.id)).toEqual([...AI_COMPONENT_METHODS]);
    for (const contract of contracts) {
      expect(contract.displayName).toBeTruthy();
    }
  });
});
