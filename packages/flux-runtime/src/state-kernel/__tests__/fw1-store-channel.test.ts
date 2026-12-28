import { describe, expect, it, vi } from 'vitest';
import type { ScopeChange, ScopeRef } from '@nop-chaos/flux-core';
import { createScopeRef } from '../../scope.js';
import { createKernelScopeStore } from '../kernel-scope-store.js';
import { subscribeScopeDeps } from '../scope-subscribe-deps.js';

/**
 * FW-1 (plan docs/plans/2026-12-28-fw1-store-channel-deps-index-plan.md)
 * structural-unification criterion tests.
 *
 * Locks, per the plan Test Strategy (Tier: Must automate):
 * 1. a static-deps store-channel subscription must NOT land in the kernel
 *    alwaysBucket — it must be root-bucket indexed so unrelated writes never
 *    materialize it as a flush candidate (observed through the FW-13②
 *    `__fanoutStats__` candidates counters);
 * 2. the wake set is exactly preserved (no coarsening, red line 3): hit
 *    writes notify, miss writes do not, delivered change = filtered business
 *    change, ignoreRoots semantics unchanged;
 * 3. the wildcard fallback (deps undefined) is unchanged — conservative
 *    alwaysBucket, every write notifies (red line 4).
 */

function kernelScope(initial: Record<string, unknown>): ScopeRef {
  return createScopeRef({
    id: 'fw1-store-channel-root',
    path: '$',
    store: createKernelScopeStore(initial),
  });
}

type KernelView = {
  __fanoutStats__?: () => { totalFlushes: number; paths: readonly { path: string; flushes: number; candidates: number; rechecks: number; hits: number }[] };
};

function fanoutOf(scope: ScopeRef): { totalFlushes: number; paths: readonly { path: string; candidates: number; rechecks: number; hits: number }[] } {
  const kernel = (scope.store as unknown as { __kernel__?: KernelView }).__kernel__;
  const stats = kernel?.__fanoutStats__?.();
  if (!stats) {
    throw new Error('FW-13② __fanoutStats__ face unavailable on the scope kernel');
  }
  return stats;
}

/** candidates summed across all flushes since the stats were last cleared by rescope. */
function totalCandidates(scope: ScopeRef): number {
  return fanoutOf(scope).paths.reduce((sum, p) => sum + p.candidates, 0);
}

describe('fw1 store-channel deps index (structural unification)', () => {
  it('fw1 static-deps subscription is root-bucket indexed: unrelated writes produce zero candidates (not alwaysBucket)', () => {
    const scope = kernelScope({ count: 0, other: 0 });
    const listener = vi.fn();
    const unsubscribe = subscribeScopeDeps(
      scope,
      { deps: { paths: ['count'], wildcard: false, broadAccess: false } },
      listener,
    );

    // The ONLY subscriber on this kernel is the static-deps entry. A write to
    // an unrelated root must not materialize it as a flush candidate at all
    // (index-direct miss). Pre-unification it sat in alwaysBucket → candidates=1.
    scope.update('other', 1);
    expect(totalCandidates(scope)).toBe(0);
    expect(listener).not.toHaveBeenCalled();

    unsubscribe();
  });

  it('fw1 wake set exactly preserved: hit write notifies once with the business change, miss write stays silent', () => {
    const scope = kernelScope({ count: 0, other: 0, noise: 0 });
    const listener = vi.fn();
    const unsubscribe = subscribeScopeDeps(
      scope,
      { deps: { paths: ['count'], wildcard: false, broadAccess: false } },
      listener,
    );

    scope.update('noise', 1);
    scope.update('other', 1);
    expect(listener).not.toHaveBeenCalled();

    scope.update('count', 1);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0]?.[0]).toMatchObject({ paths: ['count'] });

    // wake-set preservation after the indexed entry has fired once
    scope.update('other', 2);
    expect(listener).toHaveBeenCalledTimes(1);
    scope.update('count', 2);
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    scope.update('count', 3);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('fw1 descendant path deps keep prefix hit semantics under the index', () => {
    const scope = kernelScope({ values: { deep: { flag: 0 } }, other: 0 });
    const listener = vi.fn();
    const unsubscribe = subscribeScopeDeps(
      scope,
      { deps: { paths: ['values.deep'], wildcard: false, broadAccess: false } },
      listener,
    );

    scope.update('other', 1);
    expect(listener).not.toHaveBeenCalled();

    scope.update('values.deep.flag', 1);
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
  });

  it('fw1 ignoreRoots semantics unchanged for indexed entries: filtered before the hit test, filtered copy delivered', () => {
    const scope = kernelScope({ count: 0, self: 0 });
    const listener = vi.fn();
    const unsubscribe = subscribeScopeDeps(
      scope,
      { deps: { paths: ['count', 'self'], wildcard: false, broadAccess: false }, ignoreRoots: new Set(['self']) },
      listener,
    );

    scope.update('self', 1);
    expect(listener).not.toHaveBeenCalled();

    scope.merge({ count: 1, self: 2 });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0]?.[0].paths).toEqual(['count']);

    unsubscribe();
  });

  it('fw1 wildcard fallback unchanged: deps-undefined entry stays conservative alwaysBucket, every write notifies', () => {
    const scope = kernelScope({ count: 0, other: 0 });
    const listener = vi.fn();
    const unsubscribe = subscribeScopeDeps(scope, {}, listener);

    scope.update('count', 1);
    scope.update('other', 1);
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
  });

  it('fw1 registration-order notification preserved across indexed and wildcard entries', () => {
    const scope = kernelScope({ count: 0 });
    const order: string[] = [];
    const unsubWildcard = subscribeScopeDeps(scope, {}, () => order.push('wildcard'));
    const unsubIndexed = subscribeScopeDeps(
      scope,
      { deps: { paths: ['count'], wildcard: false, broadAccess: false } },
      () => order.push('indexed'),
    );

    scope.update('count', 1);
    expect(order).toEqual(['wildcard', 'indexed']);

    unsubWildcard();
    unsubIndexed();
  });

  it('fw1 wildcard change (paths ["*"]) wakes the indexed entry exactly as before', () => {
    const scope = kernelScope({ count: 0 });
    const listener = vi.fn();
    const unsubscribe = subscribeScopeDeps(
      scope,
      { deps: { paths: ['count'], wildcard: false, broadAccess: false } },
      listener,
    );

    // Same-snapshot re-commit with an explicit wildcard change (WI5 locals
    // contract) must keep waking the deps entry — wildcard changes hit all.
    const store = scope.store as unknown as {
      getSnapshot: () => Record<string, unknown>;
      setSnapshot: (next: Record<string, unknown>, change: ScopeChange) => void;
    };
    store.setSnapshot(store.getSnapshot(), { paths: ['*'], kind: 'replace', revision: 0 });
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
  });
});
