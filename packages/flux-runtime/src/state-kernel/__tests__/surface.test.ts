/**
 * WI6 Phase 1 — `scope.surface(kind, options)` semantics (design §2.6),
 * failing-first: these tests are written before the `surface` attach exists.
 *
 * Locks: `params` → readonly `$surface.params` locals (outside `readOwn()`,
 * write throw); `data` → one-shot initial patch (non-rebinding); `isolate`
 * default false (parent `readVisible()` reach — the `${id}` inheritance
 * red-line) vs `isolate: true` cut; kind `dialog|drawer|sheet`; lifecycle ids
 * in `$surface` locals with the negative assertion that BOTH the `dialogId`
 * and `drawerId` business fields disappear post-migration (the drawer
 * historically wrote both — characterization pins this); single child scope
 * (no opening layer).
 */
import { describe, expect, it } from 'vitest';
import type { ScopeRef } from '@nop-chaos/flux-core';
import { createScopeRef } from '../../scope.js';

type SurfaceKind = 'dialog' | 'drawer' | 'sheet';

interface SurfaceTestOptions {
  data?: Record<string, unknown>;
  params?: Record<string, unknown>;
  isolate?: boolean;
  /** Internal runtime knobs (package-internal; the WI1 contract stays frozen). */
  scopeKey?: string;
  surfaceId?: string;
}

interface SurfaceScopeView extends ScopeRef {
  surface(kind: SurfaceKind, options?: SurfaceTestOptions): ScopeRef;
  __setSurfaceLifecycleId__(ids: { dialogId?: string; drawerId?: string }): void;
}

function makeOwner(initialData: Record<string, unknown> = {}): ScopeRef {
  return createScopeRef({ id: 'owner', path: '$root', initialData });
}

function openSurface(
  kind: SurfaceKind,
  options?: SurfaceTestOptions,
  ownerInitial?: Record<string, unknown>,
): { owner: ScopeRef; scope: SurfaceScopeView } {
  const owner = makeOwner(ownerInitial);
  const holder = owner as SurfaceScopeView;
  const scope = holder.surface(kind, options) as SurfaceScopeView;
  return { owner, scope };
}

describe('WI6 scope.surface — params → readonly $surface.params locals', () => {
  it('① get("$surface.params.<key>") hits and get("$surface") returns the params view', () => {
    const { scope } = openSurface('dialog', { params: { voucherId: 'V-1', mode: 'edit' } });
    expect(scope.get('$surface.params')).toEqual({ voucherId: 'V-1', mode: 'edit' });
    expect(scope.get('$surface.params.voucherId')).toBe('V-1');
    expect(scope.get('$surface')).toMatchObject({ params: { voucherId: 'V-1', mode: 'edit' } });
    // Multi-segment `get`/`has` go through head-segment interception.
    expect(scope.has('$surface.params.voucherId')).toBe(true);
    expect(scope.has('$surface.params.missing')).toBe(false);
    expect(scope.has('$surface.params')).toBe(true);
  });

  it('② $surface/params are NOT business fields: readOwn() excludes them', () => {
    const { scope } = openSurface('dialog', { params: { a: 1 }, data: { biz: 'x' } });
    expect(Object.keys(scope.readOwn()).sort()).toEqual(['biz']);
    // readVisible() merges the locals entry as the nested `$surface` key.
    expect(scope.readVisible().biz).toBe('x');
    expect(scope.readVisible().$surface).toMatchObject({ params: { a: 1 } });
  });

  it('③ writes to $surface.params throw (WI5 readonly locals semantics)', () => {
    const { scope } = openSurface('dialog', { params: { a: 1 } });
    expect(() => scope.update('$surface.params.a', 2)).toThrow();
    expect(() => scope.update('$surface', { params: {} })).toThrow();
    expect(() => scope.merge({ $surface: { params: { a: 9 } } })).toThrow();
    expect(scope.get('$surface.params.a')).toBe(1);
    expect(Object.keys(scope.readOwn())).toEqual([]);
  });

  it('④ $surface is reachable from descendant scopes (helpers chain reach)', () => {
    const { scope } = openSurface('dialog', { params: {}, surfaceId: 'dlg-9' });
    const child = createScopeRef({
      id: 'inner',
      path: '$root.dialog.inner',
      parent: scope,
      initialData: {},
    });
    expect(child.get('$surface.dialogId')).toBe('dlg-9');
    expect(child.readVisible().$surface).toMatchObject({ dialogId: 'dlg-9' });
  });
});

describe('WI6 scope.surface — data → one-shot initial patch', () => {
  it('⑤ data keys land in the surface scope own snapshot', () => {
    const { scope } = openSurface('dialog', { data: { recordId: 42, mode: 'edit' } });
    expect(scope.readOwn()).toEqual({ recordId: 42, mode: 'edit' });
    expect(scope.get('recordId')).toBe(42);
  });

  it('⑥ data is a snapshot seed, not a live binding: parent changes do not overwrite', () => {
    const { owner, scope } = openSurface('dialog', { data: { key: 'v1' } }, { key: 'v0' });
    owner.update('key', 'v2');
    // Own snapshot keeps the opening-time seed; only lexical fallback changes
    // when the own key is absent.
    expect(scope.get('key')).toBe('v1');
    expect(scope.readOwn().key).toBe('v1');
  });
});

describe('WI6 scope.surface — isolate default false (861 × ${id} red-line)', () => {
  it('⑦ default (no isolate): surface scope readVisible()/get reach the parent scope', () => {
    const { scope } = openSurface('dialog', {}, { rowId: 'ROW-7' });
    expect(scope.get('rowId')).toBe('ROW-7');
    expect(scope.readVisible().rowId).toBe('ROW-7');
    expect(scope.isolate).toBeFalsy();
  });

  it('⑧ isolate: true cuts the parent chain (WI4 semantics alignment)', () => {
    const { scope } = openSurface('dialog', { isolate: true, data: { localKey: 'local' } }, {
      parentKey: 'parent-value',
    });
    expect(scope.get('localKey')).toBe('local');
    expect(scope.get('parentKey')).toBeUndefined();
    expect(scope.isolate).toBe(true);
  });
});

describe('WI6 scope.surface — kind union and naming', () => {
  it('⑨ all three kinds are accepted and return a child ScopeRef', () => {
    for (const kind of ['dialog', 'drawer', 'sheet'] as const) {
      const { scope } = openSurface(kind, { data: { k: kind } });
      expect(typeof scope.get).toBe('function');
      expect(scope.get('k')).toBe(kind);
    }
  });

  it('⑩ default naming matches the legacy `<ownerId>:<kind>-scope` family, single layer', () => {
    const { owner, scope } = openSurface('dialog');
    expect(scope.id.startsWith(`${owner.id}:dialog-scope`)).toBe(true);
    expect(scope.path).toBe(`${owner.path}.dialog`);
    expect(scope.source).toBe('dialog');
    const drawer = openSurface('drawer').scope;
    expect(drawer.source).toBe('drawer');
    // No opening layer: the child scope hangs directly off the owner.
    expect(scope.parent).toBe(owner);
    expect(scope.path).not.toContain('.opening');
  });

  it('⑪ explicit scopeKey is honored (declarative openRevision keying)', () => {
    const { scope } = openSurface('drawer', { scopeKey: 'myDrawer:drawer-scope:2' });
    expect(scope.id.startsWith('myDrawer:drawer-scope:2')).toBe(true);
  });
});

describe('WI6 scope.surface — lifecycle ids live in $surface, not business fields', () => {
  it('⑫ surfaceId → $surface.dialogId readable; BOTH dialogId and drawerId business fields are gone', () => {
    const { scope } = openSurface('dialog', { surfaceId: 'dlg-1' });
    expect(scope.get('$surface.dialogId')).toBe('dlg-1');
    // Negative characterization: the legacy business fields must NOT exist.
    expect(scope.get('dialogId')).toBeUndefined();
    expect(scope.get('drawerId')).toBeUndefined();
    expect('dialogId' in scope.readOwn()).toBe(false);
    expect('drawerId' in scope.readOwn()).toBe(false);
    expect(scope.readVisible().dialogId).toBeUndefined();
    expect(scope.readVisible().drawerId).toBeUndefined();
  });

  it('⑬ drawer sets both $surface.dialogId and $surface.drawerId (legacy double-id quirk preserved)', () => {
    const { scope } = openSurface('drawer', { surfaceId: 'drw-1' });
    expect(scope.get('$surface.dialogId')).toBe('drw-1');
    expect(scope.get('$surface.drawerId')).toBe('drw-1');
    expect(scope.get('dialogId')).toBeUndefined();
    expect(scope.get('drawerId')).toBeUndefined();
  });

  it('⑭ imperative post-open id write via the internal lifecycle channel', () => {
    const { scope } = openSurface('dialog');
    expect(scope.get('$surface.dialogId')).toBeUndefined();
    (scope as SurfaceScopeView).__setSurfaceLifecycleId__({ dialogId: 'rt-dialog-1' });
    expect(scope.get('$surface.dialogId')).toBe('rt-dialog-1');
    expect(scope.readVisible().$surface).toMatchObject({ dialogId: 'rt-dialog-1' });
    expect('dialogId' in scope.readOwn()).toBe(false);
  });
});

describe('WI6 scope.surface — single child scope + dispose', () => {
  it('⑮ one surface() call creates exactly one child scope (no *.opening layer, parent snapshot untouched)', () => {
    const { owner, scope } = openSurface('dialog', { data: { a: 1 } });
    expect(scope.parent).toBe(owner);
    // The legacy opening scope carried no data; its removal must not leak
    // anything into the owner snapshot.
    expect(Object.keys(owner.readOwn())).toEqual([]);
    const visibleKeys = Object.keys(scope.readVisible());
    expect(visibleKeys).toEqual(['a', '$surface']);
  });

  it('⑯ dispose releases the single child scope (no dangling opening scope to compensate)', () => {
    const { scope } = openSurface('dialog', { surfaceId: 'dlg-x' });
    (scope as ScopeRef & { dispose?: () => void }).dispose?.();
    expect(scope.get('$surface.dialogId')).toBeUndefined();
    expect(scope.readOwn()).toEqual({});
  });
});
