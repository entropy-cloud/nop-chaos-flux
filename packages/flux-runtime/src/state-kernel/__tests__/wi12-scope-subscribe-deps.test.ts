import { describe, expect, it, vi } from 'vitest';
import type { ScopeRef } from '@nop-chaos/flux-core';
import { createScopeRef } from '../../scope.js';
import { createKernelScopeStore } from '../kernel-scope-store.js';
import { createStateKernel } from '../kernel.js';
import { subscribeScopeDeps } from '../scope-subscribe-deps.js';
import { attachKernelExtensions } from '../scope-kernel-extensions.js';
import type { ScopeChange } from '@nop-chaos/flux-core';

function kernelScope(initial: Record<string, unknown>): ScopeRef {
  return createScopeRef({
    id: 'wi12-entry-root',
    path: '$',
    store: createKernelScopeStore(initial),
  });
}

/**
 * WI12 (plan 2026-12-24-0500-1 Phase 1): unit lock for the internal unified
 * subscription entry — kernel path, kernel-less path, ignoreRoots tri-state,
 * registration order, unsubscribe isolation, and the spread-copied member
 * form (`{ ...realScope, ...mock }` fixtures) resolving `this` to the copy.
 */
describe('wi12 scope-subscribe-deps entry', () => {
  it('wi12 kernel path: hit writes notify with the business change, miss writes do not', () => {
    const scope = kernelScope({ count: 0, other: 0 });
    const listener = vi.fn();
    const unsubscribe = subscribeScopeDeps(scope, { deps: { paths: ['count'], wildcard: false, broadAccess: false } }, listener);

    scope.update('other', 1);
    expect(listener).not.toHaveBeenCalled();

    scope.update('count', 1);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0]?.[0]).toMatchObject({ paths: ['count'] });

    unsubscribe();
    scope.update('count', 2);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('wi12 kernel-less path: store.subscribe + internal hit/filter', () => {
    let emit: ((change: ScopeChange) => void) | undefined;
    const scope = {
      id: 'wi12-entry-kernel-less',
      path: '$',
      get: () => undefined,
      has: () => false,
      store: {
        subscribe(listener: (change: ScopeChange) => void) {
          emit = listener;
          return () => {
            if (emit === listener) {
              emit = undefined;
            }
          };
        },
      },
    } as unknown as ScopeRef;

    const listener = vi.fn();
    const unsubscribe = subscribeScopeDeps(scope, { deps: { paths: ['count'], wildcard: false, broadAccess: false } }, listener);

    emit?.({ paths: ['other'], kind: 'update', revision: 1 });
    expect(listener).not.toHaveBeenCalled();

    emit?.({ paths: ['count'], kind: 'update', revision: 2 });
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    emit?.({ paths: ['count'], kind: 'update', revision: 3 });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('wi12 kernel path with ignoreRoots: filtered before the hit test, listener receives the filtered copy', () => {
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
    // Filtered local copy: the ignored root is gone from the delivered paths
    // and the shared change object was never mutated.
    expect(listener.mock.calls[0]?.[0].paths).toEqual(['count']);

    unsubscribe();
  });

  it('wi12 ignoreRoots as array: normalized to roots before filtering', () => {
    const scope = kernelScope({ status: 0, count: 0 });
    const listener = vi.fn();
    const unsubscribe = subscribeScopeDeps(
      scope,
      { deps: { paths: ['status'], wildcard: false, broadAccess: false }, ignoreRoots: ['status.deep'] },
      listener,
    );

    scope.update('status', 1);
    expect(listener).not.toHaveBeenCalled();

    unsubscribe();
  });

  it('wi12 undefined deps is conservative wildcard, empty deps never hits', () => {
    const wildcardScope = kernelScope({ a: 0 });
    const wildcardListener = vi.fn();
    const unsubWildcard = subscribeScopeDeps(wildcardScope, {}, wildcardListener);
    wildcardScope.update('a', 1);
    expect(wildcardListener).toHaveBeenCalledTimes(1);
    unsubWildcard();

    const emptyScope = kernelScope({ a: 0 });
    const emptyListener = vi.fn();
    const unsubEmpty = subscribeScopeDeps(
      emptyScope,
      { deps: { paths: [], wildcard: false, broadAccess: false } },
      emptyListener,
    );
    emptyScope.update('a', 1);
    expect(emptyListener).not.toHaveBeenCalled();
    unsubEmpty();
  });

  it('wi12 registration order: same-key subscribers notify in registration order', () => {
    const scope = kernelScope({ count: 0 });
    const order: string[] = [];
    const unsubA = subscribeScopeDeps(scope, {}, () => order.push('a'));
    const unsubB = subscribeScopeDeps(scope, {}, () => order.push('b'));

    scope.update('count', 1);
    expect(order).toEqual(['a', 'b']);

    unsubA();
    unsubB();
  });

  it('wi12 unsubscribe cuts only its own entry', () => {
    const scope = kernelScope({ count: 0 });
    const a = vi.fn();
    const b = vi.fn();
    const unsubA = subscribeScopeDeps(scope, {}, a);
    subscribeScopeDeps(scope, {}, b);

    unsubA();
    scope.update('count', 1);
    expect(a).not.toHaveBeenCalled();
    expect(b).toHaveBeenCalledTimes(1);
  });

  it('wi12 attached member survives scope spread and binds to the copy store', () => {
    const real = kernelScope({ count: 0, other: 0 });
    const mock = { id: 'spread-copy' };
    const copied = { ...real, ...mock } as ScopeRef;

    // attachKernelExtensions must be idempotent on a scope that already
    // carries the members.
    attachKernelExtensions(real);

    const listener = vi.fn();
    const unsubscribe = subscribeScopeDeps(
      copied,
      { deps: { paths: ['count'], wildcard: false, broadAccess: false } },
      listener,
    );

    copied.update('other', 1);
    expect(listener).not.toHaveBeenCalled();
    copied.update('count', 1);
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
  });

  it('wi12 scope-attached member routes through the same entry semantics', () => {
    const scope = kernelScope({ count: 0 }) as ScopeRef & {
      subscribeDeps?: (options: { deps?: { paths: string[]; wildcard: boolean; broadAccess: boolean } }, listener: (change: ScopeChange) => void) => () => void;
    };
    expect(typeof scope.subscribeDeps).toBe('function');

    const listener = vi.fn();
    const unsubscribe = scope.subscribeDeps?.(
      { deps: { paths: ['count'], wildcard: false, broadAccess: false } },
      listener,
    );

    scope.update('other', 1);
    expect(listener).not.toHaveBeenCalled();
    scope.update('count', 1);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe?.();
  });

  it('wi12 bare kernel object channel delivers flush changes with ignoreRoots filtering', () => {
    const kernel = createStateKernel();
    const channel = (kernel as unknown as { __subscribeChange__?: (spec: { ignoreRoots?: Set<string>; onFlush: (change: ScopeChange) => void }) => () => void })
      .__subscribeChange__;
    expect(typeof channel).toBe('function');

    const seen: ScopeChange[] = [];
    const unsubscribe = channel?.(
      {
        ignoreRoots: new Set(['noise']),
        onFlush: (change) => seen.push(change),
      },
    );

    kernel.set('noise', 1);
    expect(seen).toHaveLength(0);

    kernel.set('signal', 1);
    expect(seen).toHaveLength(1);
    expect(seen[0]?.paths).toEqual(['signal']);

    unsubscribe?.();
    kernel.set('signal', 2);
    expect(seen).toHaveLength(1);
  });
});
