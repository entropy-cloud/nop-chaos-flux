import { describe, expect, it, vi } from 'vitest';
import type { ScopeRef } from '@nop-chaos/flux-core';
import { createRendererRuntime } from '@nop-chaos/flux-runtime';
import { createRootDependencySet } from '@nop-chaos/flux-runtime';
import { createScopeSubscribe } from '../hook-subscriptions.js';
import { createNodeResolutionFallbackSubscribe } from '../node-resolution-fallback-subscribe.js';

function createPage(initial: Record<string, unknown>): { runtime: ReturnType<typeof createRendererRuntime>; scope: ScopeRef } {
  const registry = {
    register: () => undefined,
  } as never;
  void registry;
  const runtime = createRendererRuntime({
    // Minimal registry: characterization only exercises scope writes.
    registry: { register: () => undefined, get: () => undefined } as never,
    env: {
      fetcher: async <T>() => ({ status: 0, data: null as T }),
    } as never,
    expressionCompiler: {
      compileValue: (value: unknown) => ({ isStatic: true, value }),
      evaluateValue: (value: { value?: unknown }) => value.value,
    } as never,
  });
  const page = runtime.createPageRuntime(initial);
  return { runtime, scope: page.scope as unknown as ScopeRef };
}

/**
 * WI12 characterization (plan 2026-12-24-0500-1 Phase 1): lock the
 * hook-subscriptions `createScopeSubscribe` trigger semantics across its
 * three paths (no paths → bare subscription; paths → dependency-hit filter;
 * empty paths → normalized to undefined → bare subscription) and the
 * node-resolution fallback `metaHit || propsHit` OR semantics. Runs
 * UNMODIFIED against the migrated subscription entry (Phase 2 parity gate).
 */
describe('wi12 hook-subscriptions/fallback characterization', () => {
  it('wi12 createScopeSubscribe with paths filters by dependency hit', () => {
    const { scope } = createPage({ count: 0, other: 0 });
    const listener = vi.fn();
    const unsubscribe = createScopeSubscribe(scope, ['count'])(listener);

    scope.update('other', 1);
    expect(listener).not.toHaveBeenCalled();

    scope.update('count', 1);
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    scope.update('count', 2);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('wi12 createScopeSubscribe with a descendant path filters by root-prefix hit', () => {
    const { scope } = createPage({ values: { deep: { flag: 0 } }, other: 0 });
    const listener = vi.fn();
    const unsubscribe = createScopeSubscribe(scope, ['values.deep'])(listener);

    scope.update('other', 1);
    expect(listener).not.toHaveBeenCalled();

    scope.update('values.deep.flag', 1);
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
  });

  it('wi12 createScopeSubscribe without paths subscribes bare (every write notifies)', () => {
    const { scope } = createPage({ count: 0 });
    const listener = vi.fn();
    const unsubscribe = createScopeSubscribe(scope)(listener);

    scope.update('count', 1);
    scope.update('anything', 1);
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    scope.update('count', 2);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('wi12 createScopeSubscribe with empty paths normalizes to undefined (bare subscription)', () => {
    const { scope } = createPage({ count: 0 });
    const listener = vi.fn();
    const unsubscribe = createScopeSubscribe(scope, [])(listener);

    scope.update('count', 1);
    scope.update('anything', 1);
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
  });

  it('wi12 createScopeSubscribe with a wildcard path notifies on every write', () => {
    const { scope } = createPage({ count: 0 });
    const listener = vi.fn();
    const unsubscribe = createScopeSubscribe(scope, ['*'])(listener);

    scope.update('count', 1);
    scope.update('unrelated', 1);
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
  });

  it('wi12 fallback notifies on meta-only dependency writes', () => {
    const { scope } = createPage({ meta: { x: 0 }, props: { y: 0 }, other: 0 });
    const nodeState = {
      metaDependencies: createRootDependencySet(['meta.x']),
      propsDependencies: createRootDependencySet(['props.y']),
    } as unknown as Parameters<typeof createNodeResolutionFallbackSubscribe>[1];

    const listener = vi.fn();
    const unsubscribe = createNodeResolutionFallbackSubscribe(scope, nodeState)(listener);

    scope.update('meta.x', 1);
    expect(listener).toHaveBeenCalledTimes(1);

    scope.update('other', 1);
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    scope.update('meta.x', 2);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('wi12 fallback notifies on props-only dependency writes', () => {
    const { scope } = createPage({ meta: { x: 0 }, props: { y: 0 } });
    const nodeState = {
      metaDependencies: createRootDependencySet(['meta.x']),
      propsDependencies: createRootDependencySet(['props.y']),
    } as unknown as Parameters<typeof createNodeResolutionFallbackSubscribe>[1];

    const listener = vi.fn();
    const unsubscribe = createNodeResolutionFallbackSubscribe(scope, nodeState)(listener);

    scope.update('props.y', 1);
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
  });

  it('wi12 fallback OR semantics: one change hitting both sets notifies exactly once', () => {
    const { scope } = createPage({ meta: { x: 0 }, props: { y: 0 } });
    const nodeState = {
      metaDependencies: createRootDependencySet(['meta.x']),
      propsDependencies: createRootDependencySet(['props.y']),
    } as unknown as Parameters<typeof createNodeResolutionFallbackSubscribe>[1];

    const listener = vi.fn();
    const unsubscribe = createNodeResolutionFallbackSubscribe(scope, nodeState)(listener);

    scope.merge({ meta: { x: 1 }, props: { y: 2 } });
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
  });

  it('wi12 fallback with an undefined dependency set side stays conservative (always hit)', () => {
    const { scope } = createPage({ meta: { x: 0 }, props: { y: 0 } });
    const nodeState = {
      metaDependencies: undefined,
      propsDependencies: createRootDependencySet(['props.y']),
    } as unknown as Parameters<typeof createNodeResolutionFallbackSubscribe>[1];

    const listener = vi.fn();
    const unsubscribe = createNodeResolutionFallbackSubscribe(scope, nodeState)(listener);

    // undefined metaDependencies → metaHit === true for any change → OR true.
    scope.update('anything', 1);
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
  });
});
