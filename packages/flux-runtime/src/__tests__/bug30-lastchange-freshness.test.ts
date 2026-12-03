import { describe, expect, it } from 'vitest';
import type { ScopeChange, ScopeRef } from '@nop-chaos/flux-core';
import { createRendererRegistry } from '@nop-chaos/flux-core';
import { createManagedFormRuntime } from '../form-runtime.js';
import { createManagedPageRuntime } from '../page-runtime.js';
import { createRendererRuntime } from '../runtime-factory.js';

function createStubScope(): ScopeRef {
  return {
    id: 'bug30-root',
    path: '',
    parent: undefined as unknown as ScopeRef,
    store: {
      getSnapshot: () => ({}),
      getLastChange: () => ({ paths: ['*'], sourceScopeId: 'bug30-root', kind: 'replace' as const }),
      setSnapshot: () => {},
      subscribe: () => () => {},
    },
    value: {},
    update: () => {},
    get: () => undefined,
    has: () => false,
    readOwn: () => ({}),
    readVisible: () => ({}),
    materializeVisible: () => ({}),
    merge: () => {},
  };
}

function createFreshnessForm(id: string) {
  return createManagedFormRuntime({
    id,
    initialValues: { name: '' },
    parentScope: createStubScope(),
    executeValidationRule: async () => undefined,
    validateRule: () => undefined,
  });
}

function lastChangeOf(scope: ScopeRef): ScopeChange {
  const change = scope.store?.getLastChange();
  if (!change) {
    throw new Error('scope store or lastChange missing');
  }
  return change;
}

// P1-MA4.1-006 / bug 30 regression guard: lastChange is the snapshot key of
// NodeRenderer's useSyncExternalStoreWithSelector
// (node-renderer-resolved.tsx getSnapshot -> scope.store.getLastChange()).
// The discriminating assertion lost to test reorg is REFERENCE IDENTITY
// change across consecutive writes — "setLastChange was called" or
// "paths content" assertions stay green when freshness regresses.
describe('bug 30 regression guard: lastChange freshness across repeated writes', () => {
  it('setValue twice for the same path yields different lastChange references with incrementing revision', () => {
    const form = createFreshnessForm('bug30-setvalue-freshness');

    const first = lastChangeOf(form.scope);
    form.setValue('name', 'a');
    const second = lastChangeOf(form.scope);

    expect(second).not.toBe(first);
    expect(second.paths).toEqual(['name']);
    expect(second.kind).toBe('update');
    expect(second.sourceScopeId).toBe('bug30-setvalue-freshness');
    expect(second.revision ?? 0).toBeGreaterThan(first.revision ?? 0);

    form.setValue('name', 'b');
    const third = lastChangeOf(form.scope);

    expect(third).not.toBe(second);
    expect(third.revision ?? 0).toBeGreaterThan(second.revision ?? 0);
  });

  it('setValues twice also yields different lastChange references (bug 30 names both paths)', async () => {
    const form = createFreshnessForm('bug30-setvalues-freshness');

    const first = lastChangeOf(form.scope);
    await form.setValues({ name: 'a' });
    const second = lastChangeOf(form.scope);

    expect(second).not.toBe(first);
    expect(second.paths).toEqual(['name']);

    await form.setValues({ name: 'b' });
    const third = lastChangeOf(form.scope);

    expect(third).not.toBe(second);
  });

  it('composite child scope advances lastChange on parent writes even with zero child subscribers (P1-MA2.1-012)', () => {
    const runtime = createRendererRuntime({
      registry: createRendererRegistry([]),
      env: {} as never,
    });
    const parent = runtime.createPageRuntime({ title: 'v1' }).scope;
    const child = runtime.createChildScope(parent, { local: 'x' }, {
      pathSuffix: 'child',
      scopeKey: 'bug30-composite-child',
    });

    const before = lastChangeOf(child);
    expect(child.readVisible().title).toBe('v1');

    // No subscriber is attached to `child.store` yet.
    parent.update('title', 'v2');

    const after = lastChangeOf(child);
    expect(child.readVisible().title).toBe('v2');
    expect(after).not.toBe(before);
    expect(after.paths).toEqual(['title']);

    // Stable reference when no further change occurs.
    expect(lastChangeOf(child)).toBe(after);
  });

  it('direct page.store writes emit and expose a fresh lastChange rather than stale previous change (P1-MA2.1-012)', () => {
    const page = createManagedPageRuntime({ data: { a: 1, b: 2 } });
    const emitted: ScopeChange[] = [];
    page.scope.store?.subscribe((change) => emitted.push(change));

    page.scope.update('a', 10);
    const lc1 = lastChangeOf(page.scope);
    expect(lc1.paths).toEqual(['a']);
    expect(emitted).toHaveLength(1);
    expect(emitted[0]).toBe(lc1);

    // Direct write to page.store bypassing page.scope.update
    page.store.updateData('b', 99);
    const lc2 = lastChangeOf(page.scope);
    expect(emitted).toHaveLength(2);
    expect(emitted[1]).not.toBe(lc1);
    expect(emitted[1]).toBe(lc2);
    expect(lc2.paths).toEqual(['*']);
    expect(lc2.revision ?? 0).toBeGreaterThan(lc1.revision ?? 0);
    expect(page.scope.readVisible().b).toBe(99);
  });
});
