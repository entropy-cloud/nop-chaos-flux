import type { NodeRuntimeState, ScopeChange, ScopeRef } from '@nop-chaos/flux-core';
import { scopeChangeHitsDependencies } from '@nop-chaos/flux-runtime';

/**
 * WI7 fallback subscription for NodeRendererResolved on stores that carry no
 * kernel (the form/page adapter scopes — the dominant production surface
 * until WI9/WI11 unify form stores onto the kernel). This is the legacy
 * dependency-hit filter, extracted VERBATIM from node-renderer-resolved.tsx
 * by the WI7 migration (plan 2026-12-24-0300-1): the hot-path file itself is
 * filter-free (kernel-backed scopes take the `scope.computed` channel), while
 * the adapter-scope fallback keeps the exact zero-recompute-on-unrelated-write
 * contract (schema-renderer-runtime-scope regression) without weakening it.
 * Deleting this remaining use of the filter belongs to WI12's subscription
 * consumer unification (Decision D-4), not to a silent behavior regression.
 */
export function createNodeResolutionFallbackSubscribe(
  scope: ScopeRef,
  nodeState: NodeRuntimeState,
): (listener: () => void) => () => void {
  return (listener: () => void) =>
    scope.store?.subscribe((change: ScopeChange) => {
      const metaHit = scopeChangeHitsDependencies(change, nodeState.metaDependencies);
      const propsHit = scopeChangeHitsDependencies(change, nodeState.propsDependencies);

      if (metaHit || propsHit) {
        listener();
      }
    }) ?? (() => undefined);
}
