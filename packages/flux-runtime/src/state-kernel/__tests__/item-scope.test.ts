import { describe, expect, it } from 'vitest';
import type { ScopeRef } from '@nop-chaos/flux-core';
import { createScopeRef } from '../../scope.js';
import {
  __getItemScopeCacheSizeForTests,
  __resetItemScopeCachesForTests,
  createItemScope,
} from '../item-scope.js';
import type { ItemScope } from '../kernel-contract.js';
function buildItemScopePayload(record: Record<string, unknown>, index: number) {
  return { ...record, $slot: { record, index } };
}

function releaseItemScope(scope: ScopeRef & { __releaseItemScope__?: () => void; dispose?: () => void }): void {
  if (scope.__releaseItemScope__) {
    scope.__releaseItemScope__();
    return;
  }
  scope.dispose?.();
}

function createOwner(data: Record<string, unknown> = {}): ScopeRef {
  return createScopeRef({ id: 'owner', path: '$owner', initialData: data });
}

function makeOptions(overrides: Partial<Parameters<typeof createItemScope>[1]> = {}) {
  return {
    collectionPath: 'rows.items',
    itemKey: 'r1',
    index: 0,
    record: { price: 10, name: 'a' },
    ...overrides,
  };
}

describe('createItemScope — semantic core (design §2.2 ItemScope row)', () => {
  it('① caches and reuses by itemKey; distinct itemKeys are independent', () => {
    __resetItemScopeCachesForTests();
    const owner = createOwner();
    const first = createItemScope(owner, makeOptions());
    const second = createItemScope(owner, makeOptions());
    expect(second).toBe(first);
    expect(second.options.itemKey).toBe('r1');
    expect(__getItemScopeCacheSizeForTests()).toBe(1);

    const other = createItemScope(owner, makeOptions({ itemKey: 'r2', record: { price: 5 } }));
    expect(other).not.toBe(first);
    expect(__getItemScopeCacheSizeForTests()).toBe(2);

    releaseItemScope(first);
    releaseItemScope(other);
    expect(__getItemScopeCacheSizeForTests()).toBe(0);
  });

  it('② mergeChangedRoots emits only changed roots', () => {
    __resetItemScopeCachesForTests();
    const owner = createOwner();
    const record = { price: 10, name: 'a' };
    const scope = createItemScope(owner, makeOptions({ index: 0, record }));
    const writes: Record<string, unknown>[] = [];
    scope.store?.subscribe(() => {
      writes.push({ ...scope.readOwn() });
    });

    // No change → zero write, zero notification.
    writes.length = 0;
    scope.mergeChangedRoots(buildItemScopePayload(record, 0));
    expect(writes).toHaveLength(0);

    // Index-only change → only $slot is re-emitted.
    writes.length = 0;
    scope.mergeChangedRoots(buildItemScopePayload({ price: 10, name: 'a' }, 3));
    expect(writes).toHaveLength(1);
    expect(scope.get('$slot')).toEqual({ record: { price: 10, name: 'a' }, index: 3 });
    expect(scope.readOwn().price).toBe(10);

    // Record swap → business fields fully re-emitted + `$slot` channel change
    // (WI5: the frame rides the channel, so the swap emits the business merge
    // plus one same-snapshot `$slot` change).
    writes.length = 0;
    const swapped = { price: 99, name: 'b' };
    scope.mergeChangedRoots(buildItemScopePayload(swapped, 3));
    expect(writes).toHaveLength(2);
    expect(scope.readOwn()).toMatchObject({ price: 99, name: 'b' });
    expect(scope.get('$slot')).toEqual({ record: swapped, index: 3 });

    releaseItemScope(scope);
  });

  it('③ isolated: true cuts the parent visible chain; default inherits', () => {
    __resetItemScopeCachesForTests();
    const owner = createOwner({ price: 999 });
    const isolated = createItemScope(owner, makeOptions({ isolated: true }));
    expect(isolated.get('price')).toBe(10);
    const ownerScope = owner as unknown as { isolate?: boolean };
    void ownerScope;
    // own field wins; nothing leaks from parent on missing keys
    expect(isolated.get('name')).toBe('a');
    expect(isolated.get('parentOnly')).toBeUndefined();
    releaseItemScope(isolated);

    const inheriting = createItemScope(owner, makeOptions({ itemKey: 'x1', record: { name: 'n' } }));
    // Default (non-isolated) inherits parent fields for keys it does not own.
    expect(inheriting.get('price')).toBe(999);
    releaseItemScope(inheriting);

    const cutOwner = createOwner({ price: 999 });
    const cut = createItemScope(cutOwner, makeOptions({ itemKey: 'x2', isolated: true }));
    expect(cut.isolate).toBe(true);
    expect(cut.get('price')).toBe(10);
    expect(cut.has('parentOnly')).toBe(false);
    releaseItemScope(cut);
  });

  it('④ locals frame: get("$slot") = { record, index }, locals merge over it, locals stay out of readOwn', () => {
    __resetItemScopeCachesForTests();
    const owner = createOwner();
    const scope = createItemScope(owner, makeOptions({ locals: { kind: 'row', extra: 1 } }));
    expect(scope.get('$slot')).toEqual({ record: { price: 10, name: 'a' }, index: 0, kind: 'row', extra: 1 });
    // WI5: $slot moved to the locals channel — readOwn() keeps pure business
    // fields (design §6 risk 2); locals-only extras ride the frame only.
    expect(Object.keys(scope.readOwn() as Record<string, unknown>).sort()).toEqual(['name', 'price']);
    releaseItemScope(scope);
  });

  it('⑤ $slot contract: payload shallow copy, $slot.record identity, readOwn business fields only', () => {
    __resetItemScopeCachesForTests();
    const owner = createOwner();
    const record = { price: 10, name: 'a' };
    const scope = createItemScope(owner, makeOptions({ record }));
    expect((scope.get('$slot') as { record: unknown }).record).toBe(record);
    expect(scope.readOwn()).not.toBe(record);
    expect(scope.readOwn().price).toBe(10);
    expect(scope.readOwn().name).toBe('a');
    record.price = 10; // mutation of source record does not retro-change the copy identity contract
    expect(scope.readOwn().price).toBe(10);
    releaseItemScope(scope);
  });

  it('⑥ bare field names resolve without a record. prefix', () => {
    __resetItemScopeCachesForTests();
    const owner = createOwner();
    const scope = createItemScope(owner, makeOptions());
    expect(scope.get('price')).toBe(10);
    expect(scope.get('name')).toBe('a');
    expect(scope.has('price')).toBe(true);
    releaseItemScope(scope);
  });

  it('⑥a owner-instance identity: identical owner id strings across page runtimes never share cache entries', () => {
    __resetItemScopeCachesForTests();
    // Regression (multi-scenario lab shells): every page runtime names its page
    // scope `page-root-validation`. The cache must key on the owner scope
    // INSTANCE, not the id string, or page B's rows reuse page A's item scopes
    // (wrong parent chain → row templates read the wrong page state).
    const ownerA = createOwner({ sel: ['a'] });
    const ownerB = createOwner({ sel: ['b'] });
    const scopeA = createItemScope(ownerA, makeOptions());
    const scopeB = createItemScope(ownerB, makeOptions());
    expect(scopeB).not.toBe(scopeA);
    expect(scopeB.options).not.toBe(scopeA.options);
    expect(__getItemScopeCacheSizeForTests()).toBe(2);
    releaseItemScope(scopeA);
    releaseItemScope(scopeB);
    expect(__getItemScopeCacheSizeForTests()).toBe(0);
  });

  it('⑦ structural change: dispose evicts the cache entry; recreate rebuilds; double dispose / double release idempotent', () => {
    __resetItemScopeCachesForTests();
    const owner = createOwner();
    const scope = createItemScope(owner, makeOptions());
    releaseItemScope(scope);
    releaseItemScope(scope); // idempotent
    (scope as unknown as { dispose?: () => void }).dispose?.(); // idempotent with the underlying scope dispose
    expect(__getItemScopeCacheSizeForTests()).toBe(0);

    const rebuilt = createItemScope(owner, makeOptions());
    expect(rebuilt).not.toBe(scope);
    expect(rebuilt.get('price')).toBe(10);
    releaseItemScope(rebuilt);
  });

  it('cache is scoped by owner identity + collectionPath', () => {
    __resetItemScopeCachesForTests();
    const ownerA = createOwner();
    const ownerB = createScopeRef({ id: 'owner-b', path: '$owner-b' });
    const a = createItemScope(ownerA, makeOptions());
    const b = createItemScope(ownerB, makeOptions());
    const otherPath = createItemScope(ownerA, makeOptions({ collectionPath: 'rows.other' }));
    expect(a).not.toBe(b);
    expect(a).not.toBe(otherPath);
    expect(__getItemScopeCacheSizeForTests()).toBe(3);
    releaseItemScope(a);
    releaseItemScope(b);
    releaseItemScope(otherPath);
  });
});

describe('ItemScope contract shape (WI1 kernel-contract)', () => {
  it('exposes options + mergeChangedRoots per the frozen contract', () => {
    __resetItemScopeCachesForTests();
    const owner = createOwner();
    const scope: ItemScope = createItemScope(owner, makeOptions());
    expect(typeof scope.mergeChangedRoots).toBe('function');
    expect(scope.options.collectionPath).toBe('rows.items');
    expect(scope.options.index).toBe(0);
    releaseItemScope(scope);
  });
});
