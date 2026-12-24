import type { NodeRuntimeState, ScopeChange, ScopeDependencySet, ScopeRef } from '@nop-chaos/flux-core';

/**
 * WI12 fallback subscription for NodeRendererResolved on stores that carry no
 * kernel (the form/page adapter scopes — the dominant production surface
 * until WI9/WI11 unify form stores onto the kernel). The legacy per-change
 * dependency-hit filter moved into the WI12 unified subscription entry
 * (plan 2026-12-24-0500-1, Decision D-3): a single subscription entry rides
 * the scope-attached `subscribeDeps` member (kernel channel on kernel-backed
 * stores, kernel-internal hit/filter on kernel-less stores). The node's meta
 * and props dependency sets are RE-COLLECTED on every resolution
 * (`node-runtime` writes them back per evaluation), so the entry subscribes
 * wildcard and the OR hit test (`metaHit || propsHit`) runs per change through
 * the scope-attached kernel-internal `hitsDependencies` channel — fresh sets,
 * exactly one notification per hitting change, zero recompute on unrelated
 * writes (schema-renderer-runtime-scope regression).
 */
interface ScopeSubscribeDepsView extends ScopeRef {
  subscribeDeps?: (
    options: { deps?: ScopeDependencySet },
    listener: (change: ScopeChange) => void,
  ) => (() => void) | undefined;
  hitsDependencies?: (
    change: ScopeChange | undefined,
    deps: ScopeDependencySet | undefined,
  ) => boolean;
}

export function createNodeResolutionFallbackSubscribe(
  scope: ScopeRef,
  nodeState: NodeRuntimeState,
): (listener: () => void) => () => void {
  return (listener: () => void) => {
    const view = scope as ScopeSubscribeDepsView;
    const hitsDependencies = view.hitsDependencies;
    const onScopeChange = (change: ScopeChange): void => {
      if (typeof hitsDependencies !== 'function') {
        listener();
        return;
      }
      const metaHit = hitsDependencies.call(scope, change, nodeState.metaDependencies);
      const propsHit = hitsDependencies.call(scope, change, nodeState.propsDependencies);
      if (metaHit || propsHit) {
        listener();
      }
    };
    const subscribeDeps = view.subscribeDeps;
    if (typeof subscribeDeps === 'function') {
      // Wildcard entry: the OR hit gate stays in the callback because the
      // dependency sets are dynamic (re-collected per resolution).
      return subscribeDeps.call(scope, {}, onScopeChange) ?? (() => undefined);
    }
    // Raw scope fixtures without the attached extension (kernel-less mocks):
    // bare store subscription.
    return scope.store?.subscribe(onScopeChange) ?? (() => undefined);
  };
}
