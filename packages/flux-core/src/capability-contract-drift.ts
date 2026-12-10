import type { CapabilityContract } from './types/renderer-definition-types.js';

export interface CapabilityContractDriftIssue {
  kind: 'missing-contract' | 'extra-contract' | 'order-mismatch' | 'missing-displayName';
  method: string;
  detail: string;
}

/**
 * Arm10 R4 (P1-MA1.3-001): shared reconciliation helper for the
 * ComponentHandle family. Compares the `componentCapabilityContracts`
 * declaration face of a renderer definition against the hardcoded
 * `methods` table consumed by the component-handle hooks. The two sets
 * must agree exactly — id order included — because the declared contract
 * ids are the authoring/validation surface (`resolveComponentCapabilityContract`
 * + compile-time action-selector validation) while the methods table is
 * the dispatch face; a silent drift between them produces either
 * `unvalidated-component-target` strict diagnostics or unvalidated
 * component targets.
 *
 * Returns the list of drift issues; an empty array means aligned.
 */
export function collectCapabilityContractDrift(
  contracts: readonly CapabilityContract[] | undefined,
  methods: readonly string[],
): CapabilityContractDriftIssue[] {
  const issues: CapabilityContractDriftIssue[] = [];
  const declaredIds = (contracts ?? []).map((c) => c.id);
  const declaredSet = new Set(declaredIds);
  const methodSet = new Set(methods);

  for (const method of methods) {
    if (!declaredSet.has(method)) {
      issues.push({
        kind: 'missing-contract',
        method,
        detail: `method "${method}" is dispatched by the handle but has no componentCapabilityContracts entry`,
      });
    }
  }
  for (const id of declaredIds) {
    if (!methodSet.has(id)) {
      issues.push({
        kind: 'extra-contract',
        method: id,
        detail: `contract "${id}" is declared but not dispatched by the handle methods table`,
      });
    }
    const contract = (contracts ?? []).find((c) => c.id === id);
    if (contract && !contract.displayName) {
      issues.push({
        kind: 'missing-displayName',
        method: id,
        detail: `contract "${id}" is missing its tooling displayName`,
      });
    }
  }
  if (issues.length === 0) {
    for (let i = 0; i < declaredIds.length; i += 1) {
      if (declaredIds[i] !== methods[i]) {
        issues.push({
          kind: 'order-mismatch',
          method: declaredIds[i] ?? '',
          detail: `contract id sequence diverges from methods table at index ${i} (contract "${declaredIds[i]}" vs method "${methods[i]}")`,
        });
      }
    }
  }
  return issues;
}
