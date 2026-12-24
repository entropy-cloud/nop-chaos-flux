import { describe, expect, it, vi } from 'vitest';
import type { ScopeChange, ScopeRef } from '@nop-chaos/flux-core';
import { createScopeRef } from '../../scope.js';
import { createProjectedScope } from '../projected-scope.js';

function createParent(data: Record<string, unknown> = {}): ScopeRef {
  return createScopeRef({ id: 'parent', path: '$parent', initialData: data });
}

describe('createProjectedScope — projection semantics (design §2.2a)', () => {
  it('readOwn() returns the projection result', () => {
    const base = createParent({ a: 1 });
    const projected = createProjectedScope({
      base,
      id: 'p',
      path: '$p',
      projection: () => ({ value: base.get('a') }),
    });
    expect(projected.readOwn()).toEqual({ value: 1 });
    expect(projected.projection()).toEqual({ value: 1 });
    expect(projected.readOnly).toBe(false);
  });

  it('get/has resolve through the projection callbacks', () => {
    const base = createParent({ a: 1 });
    const projected = createProjectedScope({
      base,
      id: 'p',
      path: '$p',
      projection: () => ({ value: base.get('a') }),
      get(path) {
        if (path === 'value') {
          return base.get('a');
        }
        if (path === 'value.nested') {
          return 'nested';
        }
        return undefined;
      },
      has(path) {
        return path === 'value' || path === 'value.nested';
      },
    });
    expect(projected.get('value')).toBe(1);
    expect(projected.get('value.nested')).toBe('nested');
    expect(projected.has('value.nested')).toBe(true);
    expect(projected.has('missing')).toBe(false);
  });

  it('get/has fall back to the base scope when no callbacks are given', () => {
    const base = createParent({ a: 1 });
    const projected = createProjectedScope({
      base,
      id: 'p',
      path: '$p',
      projection: () => ({}),
    });
    expect(projected.get('a')).toBe(1);
    expect(projected.has('a')).toBe(true);
    expect(projected.has('missing')).toBe(false);
  });

  it('readVisible/materializeVisible default to the projection', () => {
    const base = createParent();
    const projected = createProjectedScope({
      base,
      id: 'p',
      path: '$p',
      projection: () => ({ value: 1 }),
    });
    expect(projected.readVisible()).toEqual({ value: 1 });
    expect(projected.materializeVisible()).toEqual({ value: 1 });
    expect(projected.value).toEqual({ value: 1 });
  });

  it('readVisible/materializeVisible can be overridden per callback', () => {
    const base = createParent({ a: 1 });
    const projected = createProjectedScope({
      base,
      id: 'p',
      path: '$p',
      projection: () => ({}),
      readVisible: () => ({ a: base.get('a'), overlay: true }),
      materializeVisible: () => ({ a: base.get('a'), mat: true }),
    });
    expect(projected.readVisible()).toEqual({ a: 1, overlay: true });
    expect(projected.materializeVisible()).toEqual({ a: 1, mat: true });
  });

  it('spreadParent keeps identity fields and inherited members from the base scope', () => {
    const base = createParent({ a: 1 });
    const projected = createProjectedScope({
      base,
      spreadParent: true,
      projection: () => ({ a: 99 }),
    });
    expect(projected.id).toBe('parent');
    expect(projected.path).toBe('$parent');
    expect(projected.source).toBe(base.source);
    expect(projected.merge).toBe(base.merge);
    expect(projected.get('a')).toBe(1);
    expect(projected.readOwn()).toEqual({ a: 99 });
  });

  it('mapWritePath defaults to identity and exposes the mapped path', () => {
    const base = createParent();
    const projected = createProjectedScope({
      base,
      id: 'p',
      path: '$p',
      projection: () => ({}),
    });
    expect(projected.mapWritePath('value.x')).toBe('value.x');
    const mapped = createProjectedScope({
      base,
      id: 'p',
      path: '$p',
      projection: () => ({}),
      mapWritePath: (path) => `owner.${path}`,
    });
    expect(mapped.mapWritePath('value.x')).toBe('owner.value.x');
  });
});

describe('createProjectedScope — write mapping (design §2.2b)', () => {
  it('update(path, v) forwards to base.update(mapWritePath(path), v)', () => {
    const base = createParent({ a: 1 });
    const updateSpy = vi.spyOn(base, 'update');
    const projected = createProjectedScope({
      base,
      id: 'p',
      path: '$p',
      projection: () => ({}),
      mapWritePath: (path) => `owner.${path}`,
    });
    projected.update('x', 5);
    expect(updateSpy).toHaveBeenCalledWith('owner.x', 5, undefined);
    expect(base.get('owner.x')).toBe(5);
  });

  it('update forwards the write meta untouched', () => {
    const base = createParent();
    const updateSpy = vi.spyOn(base, 'update');
    const projected = createProjectedScope({
      base,
      id: 'p',
      path: '$p',
      projection: () => ({}),
    });
    const meta = { origin: 'action' as const };
    projected.update('x', 1, meta);
    expect(updateSpy).toHaveBeenCalledWith('x', 1, meta);
  });

  it('a custom update sink replaces the parent write mapping', () => {
    const base = createParent();
    const updateSpy = vi.spyOn(base, 'update');
    const sink = vi.fn();
    const projected = createProjectedScope({
      base,
      id: 'p',
      path: '$p',
      projection: () => ({}),
      update: sink,
    });
    projected.update('x', 1);
    expect(sink).toHaveBeenCalledWith('x', 1);
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('merge/replace forward to the base scope by default', () => {
    const base = createParent({ a: 1 });
    const mergeSpy = vi.spyOn(base, 'merge');
    const replaceSpy = vi.spyOn(base, 'replace');
    const projected = createProjectedScope({
      base,
      id: 'p',
      path: '$p',
      projection: () => ({}),
    });
    projected.merge({ b: 2 });
    projected.replace?.({ c: 3 });
    expect(mergeSpy).toHaveBeenCalledWith({ b: 2 }, undefined);
    expect(replaceSpy).toHaveBeenCalledWith({ c: 3 }, undefined);
  });

  it('custom merge/replace sinks take precedence', () => {
    const base = createParent();
    const mergeSpy = vi.spyOn(base, 'merge');
    const replaceSpy = vi.spyOn(base, 'replace');
    const mergeSink = vi.fn();
    const replaceSink = vi.fn();
    const projected = createProjectedScope({
      base,
      id: 'p',
      path: '$p',
      projection: () => ({}),
      merge: mergeSink,
      replace: replaceSink,
    });
    projected.merge({ b: 2 });
    projected.replace?.({ c: 3 });
    expect(mergeSink).toHaveBeenCalledWith({ b: 2 });
    expect(replaceSink).toHaveBeenCalledWith({ c: 3 });
    expect(mergeSpy).not.toHaveBeenCalled();
    expect(replaceSpy).not.toHaveBeenCalled();
  });
});

describe('createProjectedScope — readonly variant (design §2.2c)', () => {
  it('readOnly=true rejects update/merge/replace', () => {
    const base = createParent({ a: 1 });
    const projected = createProjectedScope({
      base,
      id: 'p',
      path: '$p',
      readOnly: true,
      projection: () => ({}),
    });
    expect(projected.readOnly).toBe(true);
    expect(() => projected.update('x', 1)).toThrow(
      'Cannot update readOnly projected scope at path "x".',
    );
    expect(() => projected.merge({ x: 1 })).toThrow('Cannot update readOnly projected scope.');
    expect(() => projected.replace?.({ x: 1 })).toThrow('Cannot update readOnly projected scope.');
    expect(base.get('x')).toBeUndefined();
  });

  it('the rejection message keeps the owner-scope label when parameterized', () => {
    const base = createParent();
    const projected = createProjectedScope({
      base,
      id: 'p',
      path: '$p',
      readOnly: true,
      readOnlyLabel: 'projected owner scope',
      projection: () => ({}),
    });
    expect(() => projected.update('value.x', 1)).toThrow(
      'Cannot update readOnly projected owner scope at path "value.x".',
    );
    expect(() => projected.merge({})).toThrow(
      'Cannot update readOnly projected owner scope.',
    );
  });

  it('readOnly=false allows writes through the mapping', () => {
    const base = createParent();
    const projected = createProjectedScope({
      base,
      id: 'p',
      path: '$p',
      readOnly: false,
      projection: () => ({}),
      mapWritePath: (path) => `owner.${path}`,
    });
    projected.update('x', 7);
    expect(base.get('owner.x')).toBe(7);
  });
});

describe('createProjectedScope — version/equals pruning (projected-scope-store semantics)', () => {
  it('does not re-project while the base snapshot is unchanged', () => {
    const base = createParent({ x: 1 });
    const project = vi.fn(() => ({ projected: true }));
    const projected = createProjectedScope({ base, id: 'p', path: '$p', projection: project });
    projected.readOwn();
    projected.readOwn();
    expect(project).toHaveBeenCalledTimes(1);
  });

  it('re-projects when the base snapshot changes', () => {
    const base = createParent({ x: 1 });
    let callCount = 0;
    const projected = createProjectedScope({
      base,
      id: 'p',
      path: '$p',
      projection: () => ({ v: ++callCount }),
    });
    projected.readOwn();
    base.update('x', 2);
    expect(projected.readOwn()).toEqual({ v: 2 });
  });

  it('does not re-project while the version callback returns a stable version identity', () => {
    const base = createParent({ x: 1 });
    const project = vi.fn(() => ({ projected: true }));
    const version = { rev: 1 };
    const projected = createProjectedScope({
      base,
      id: 'p',
      path: '$p',
      projection: project,
      version: () => version,
    });
    projected.readOwn();
    projected.readOwn();
    expect(project).toHaveBeenCalledTimes(1);
  });

  it('re-projects when the version callback returns a new version', () => {
    const base = createParent({ x: 1 });
    const project = vi.fn(() => ({ projected: true }));
    let rev = 0;
    const projected = createProjectedScope({
      base,
      id: 'p',
      path: '$p',
      projection: project,
      version: () => ++rev,
    });
    projected.readOwn();
    projected.readOwn();
    expect(project).toHaveBeenCalledTimes(2);
  });

  it('cache=false recomputes the projection on every read', () => {
    const base = createParent({ x: 1 });
    const project = vi.fn(() => ({ projected: true }));
    const projected = createProjectedScope({
      base,
      id: 'p',
      path: '$p',
      projection: project,
      cache: false,
    });
    projected.readOwn();
    projected.readOwn();
    expect(project).toHaveBeenCalledTimes(2);
  });
});

describe('createProjectedScope — store view', () => {
  it('store.getSnapshot delegates to the cached projection and getLastChange to the base store', () => {
    const base = createParent({ count: 1 });
    const project = vi.fn(() => ({ doubled: Number(base.get('count')) * 2 }));
    const projected = createProjectedScope({ base, id: 'p', path: '$p', projection: project });
    const first = projected.readOwn();
    const second = projected.store?.getSnapshot();
    expect(second).toBe(first);
    expect(project).toHaveBeenCalledTimes(1);
    base.update('count', 2);
    expect(projected.store?.getLastChange()?.paths).toEqual(['count']);
  });

  it('store.subscribe delegates to the base store', () => {
    const base = createParent({ x: 1 });
    const listener = vi.fn();
    const projected = createProjectedScope({
      base,
      id: 'p',
      path: '$p',
      projection: () => ({}),
    });
    const unsubscribe = projected.store?.subscribe(listener);
    base.update('x', 2);
    expect(listener).toHaveBeenCalled();
    unsubscribe?.();
  });

  it('store.setSnapshot is rejected', () => {
    const base = createParent();
    const projected = createProjectedScope({
      base,
      id: 'p',
      path: '$p',
      projection: () => ({}),
    });
    expect(() => projected.store?.setSnapshot({})).toThrow(
      'Cannot set snapshot on projected scope store',
    );
  });

  it('exposes no store when the base scope has none and localStore is off', () => {
    const base = createParent({ x: 1 });
    const storeless = { ...base, store: undefined } as ScopeRef;
    const projected = createProjectedScope({
      base: storeless,
      id: 'p',
      path: '$p',
      projection: () => ({ p: 1 }),
    });
    expect(projected.store).toBeUndefined();
    expect(projected.readOwn()).toEqual({ p: 1 });
  });

  it('localStore mode notifies local subscribers via notifyChange and tracks lastChange', () => {
    const base = createParent({ x: 1 });
    const listener = vi.fn();
    const projected = createProjectedScope({
      base,
      id: 'p',
      path: '$p',
      projection: () => ({ x: 1 }),
      cache: false,
      localStore: true,
    });
    expect(typeof projected.notifyChange).toBe('function');
    const unsubscribe = projected.store?.subscribe(listener);
    const baseListener = vi.fn();
    base.store?.subscribe(baseListener);
    projected.notifyChange?.({ paths: ['x', '$slot.record'], kind: 'update' } as ScopeChange);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(baseListener).not.toHaveBeenCalled();
    expect(projected.store?.getLastChange()).toMatchObject({ paths: ['x', '$slot.record'] });
    unsubscribe?.();
    projected.notifyChange?.({ paths: ['y'], kind: 'update' } as ScopeChange);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('localStore mode starts with a replace wildcard lastChange', () => {
    const base = createParent();
    const projected = createProjectedScope({
      base,
      id: 'p',
      path: '$p',
      projection: () => ({}),
      localStore: true,
    });
    expect(projected.store?.getLastChange()).toEqual({
      paths: ['*'],
      kind: 'replace',
      revision: 0,
    });
  });
});

describe('createProjectedScope — readonly binding flavor ($form/$crud variant)', () => {
  it('overlays the binding summary over the base scope', () => {
    const base = createParent({ x: 1 });
    const projected = createProjectedScope({
      base,
      spreadParent: true,
      binding: { key: '$form', getSummary: () => ({ valid: true }) },
    });
    expect(projected.get('$form')).toEqual({ valid: true });
    expect(projected.get('$form.valid')).toBe(true);
    expect(projected.get('x')).toBe(1);
    expect(projected.has('$form.summary.missing')).toBe(false);
    expect(projected.readOwn()).toMatchObject({ x: 1, $form: { valid: true } });
    expect(projected.readVisible()).toMatchObject({ x: 1, $form: { valid: true } });
    expect(projected.materializeVisible()).toEqual({ x: 1, $form: { valid: true } });
  });

  it('exposes extra bindings through get/has and the overlays', () => {
    const base = createParent({ x: 1 });
    const projected = createProjectedScope({
      base,
      spreadParent: true,
      binding: {
        key: '$crud',
        getSummary: () => ({ selection: ['1'] }),
        getExtraBindings: () => ({ ids: ['1', '2'] }),
      },
    });
    expect(projected.get('ids')).toEqual(['1', '2']);
    expect(projected.has('ids')).toBe(true);
    expect(projected.has('missing')).toBe(false);
    expect(projected.readOwn()).toMatchObject({ x: 1, ids: ['1', '2'], $crud: { selection: ['1'] } });
  });

  it('prunes overlay recomputation via summary versioning', () => {
    const base = createParent();
    let current = { valid: true, errorCount: 0 };
    const projected = createProjectedScope({
      base,
      spreadParent: true,
      binding: { key: 'status', getSummary: () => current },
    });
    const first = projected.readVisible();
    current = { valid: true, errorCount: 0 };
    expect(projected.readVisible()).toBe(first);
    current = { valid: true, errorCount: 1 };
    expect(projected.readVisible()).not.toBe(first);
  });

  it('keeps writes forwarded to the base scope (structural readonly, no rejection)', () => {
    const base = createParent({ x: 1 });
    const projected = createProjectedScope({
      base,
      spreadParent: true,
      binding: { key: '$form', getSummary: () => ({}) },
    });
    projected.update('x', 2);
    expect(base.get('x')).toBe(2);
  });
});
