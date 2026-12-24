import { describe, expect, it, vi } from 'vitest';
import type { ScopeRef } from '@nop-chaos/flux-core';
import { createScopeRef } from '../../scope.js';
import { createKernelScopeStore } from '../kernel-scope-store.js';
import type { ScopeKernelView } from '../scope-kernel-extensions.js';

function createKernelScope(initialData: Record<string, unknown>, id = 'root'): ScopeRef {
  const store = createKernelScopeStore(initialData);
  return createScopeRef({ id, path: '$', store });
}

/**
 * WI7 Phase 2 (plan 2026-12-24-0300-1): the ScopeView computed/watch internal
 * attach must work across the store forms that carry a kernel — plain kernel
 * scopes, projected scopes with a kernel-backed base, isolated item scopes —
 * and return `undefined` (caller fallback) for composite (non-isolated child)
 * and local-store projected scopes. Zero public exports: the members are
 * reached structurally on the scope object.
 */
describe('WI7 ScopeView computed/watch attach', () => {
  it('plain kernel scope: computed lazily evaluates, prunes by equals, notifies on real change', () => {
    const scope = createKernelScope({ item: { v: 1 }, noise: 0 });
    const view = scope as ScopeKernelView;
    expect(typeof view.computed).toBe('function');

    let evaluations = 0;
    const cell = view.computed!(
      () => {
        evaluations += 1;
        return (scope.readOwn().item as { v: number }).v * 2;
      },
      (a, b) => a === b,
    );
    expect(cell).toBeDefined();

    let notifications = 0;
    cell!.subscribe(() => {
      notifications += 1;
    });

    // Lazy caching holds once subscribed (kernel entry active).
    expect(cell!.get()).toBe(2);
    expect(evaluations).toBe(1);
    expect(cell!.get()).toBe(2);
    expect(evaluations).toBe(1); // cached

    // Content-equal rewrite → equals prunes → no notification.
    scope.update('item', { v: 1 });
    expect(cell!.get()).toBe(2);
    expect(notifications).toBe(0);
    expect(evaluations).toBe(2); // recomputed, but pruned

    // Real change → invalidates and notifies.
    scope.update('item', { v: 3 });
    expect(cell!.get()).toBe(6);
    expect(notifications).toBe(1);
  });

  it('plain kernel scope: watch collects reads, prunes equal reruns, unsubscribes', () => {
    const scope = createKernelScope({ v: 1, noise: 0 });
    const view = scope as ScopeKernelView;
    const listener = vi.fn();
    const stop = view.watch!(() => (scope.readOwn().v as number) + 1, listener);
    if (!stop) {
      throw new Error('watch should resolve on a kernel-backed scope');
    }

    // Unread-field write: rerun happens, equals prunes the notification.
    scope.update('noise', 1);
    expect(listener).not.toHaveBeenCalled();

    scope.update('v', 2);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(3, 2);

    stop();
    scope.update('v', 9);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('non-isolated child scope (composite store): attach returns undefined for caller fallback', () => {
    const parent = createKernelScope({ a: 1 }, 'parent');
    const child = createScopeRef({
      id: 'child',
      path: '$.child',
      parent,
      initialData: { b: 2 },
    });
    const view = child as ScopeKernelView;
    // Members are attached, but the composite store carries no kernel.
    expect(typeof view.computed).toBe('function');
    expect(view.computed!(() => 1)).toBeUndefined();
    expect(view.watch!(() => 1, () => {})).toBeUndefined();
  });

  it('projected scope over a kernel-backed base: attach resolves the base kernel', () => {
    const base = createKernelScope({ item: { v: 1 } }, 'base');
    const projected = (base as ScopeKernelView & {
      project?: (options: Record<string, unknown>) => ScopeKernelView;
    }).project!({
      projection: () => ({ ...base.readOwn(), extra: 'x' }),
    });
    expect(typeof projected.computed).toBe('function');

    const cell = projected.computed!(() => (projected.readOwn().item as { v: number }).v);
    expect(cell).toBeDefined();
    expect(cell!.get()).toBe(1);

    let notifications = 0;
    cell!.subscribe(() => {
      notifications += 1;
    });
    base.update('item', { v: 5 });
    expect(cell!.get()).toBe(5);
    expect(notifications).toBe(1);
  });

  it('local-store projected scope: no kernel → computed/watch undefined', () => {
    const base = createKernelScope({ a: 1 }, 'base');
    const projected = (base as ScopeKernelView & {
      project?: (options: Record<string, unknown>) => ScopeKernelView;
    }).project!({
      localStore: true,
      projection: () => ({ local: true }),
      update: () => {},
    });
    expect(projected.computed!(() => 1)).toBeUndefined();
    expect(projected.watch!(() => 1, () => {})).toBeUndefined();
  });

  it('isolated item scope: computed resolves against the item store', () => {
    const owner = createKernelScope({ items: [] }, 'owner');
    const itemScope = (owner as ScopeKernelView & {
      __createItemScope__?: (options: Record<string, unknown>) => ScopeKernelView;
    }).__createItemScope__!({
      collectionPath: 'items',
      itemKey: 'r1',
      index: 0,
      record: { a: 1 },
      isolated: true,
    });
    expect(typeof itemScope.computed).toBe('function');

    let notifications = 0;
    const cell = itemScope.computed!(() => (itemScope.readOwn().a as number) * 10);
    expect(cell!.get()).toBe(10);
    cell!.subscribe(() => {
      notifications += 1;
    });
    itemScope.merge({ a: 2 });
    expect(cell!.get()).toBe(20);
    expect(notifications).toBe(1);
  });
});
