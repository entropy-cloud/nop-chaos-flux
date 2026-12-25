/**
 * WI5 Phase 1 — locals channel semantics (design §2.3, §6 risks 2/3/4).
 *
 * Locks: `$slot` frame reachable via `get()` but absent from
 * `readOwn()`/business readVisible fields; head-segment path interception
 * (`$slot.record`, `$slot.record.<field>`, `has()` without parent
 * fallthrough); readonly write rejection; `$form`-style readonly computed
 * views; `$_*` LocalCell storage outside the snapshot/merge diff; loop-frame
 * conflict-skip fixture semantics.
 */
import { describe, expect, it } from 'vitest';
import { createScopeRef } from '../../scope.js';
import { createItemScope } from '../item-scope.js';
import {
  attachLocalsChannel,
  registerLocalsCell,
  registerScopeLocals,
} from '../locals.js';
import type { ScopeRef } from '@nop-chaos/flux-core';
import { getIn } from '@nop-chaos/flux-core';

function evalResolve(scope: ScopeRef, path: string): unknown {
  // Mirrors the createEvalContext/flux-formula chain: expression resolution
  // goes through scope.get/scope.has — the same interception surface.
  return scope.get(path);
}

describe('WI5 locals channel — $slot frame semantics', () => {
  const record = { price: 10, name: 'a' };

  function makeItemScope(locals?: Record<string, unknown>) {
    const owner = createScopeRef({ id: 'owner', path: '$', initialData: {} });
    return createItemScope(owner, {
      collectionPath: 'rows',
      itemKey: 'r1',
      index: 3,
      record,
      isolated: true,
      locals,
    });
  }

  it('① get("$slot") returns { record, index } while readOwn() keeps pure business fields', () => {
    const scope = makeItemScope();
    expect(scope.get('$slot')).toEqual({ record: { price: 10, name: 'a' }, index: 3 });
    expect((scope.get('$slot') as { record: unknown }).record).toBe(record);
    expect(Object.keys(scope.readOwn()).sort()).toEqual(['name', 'price']);
    // readVisible(): business fields carry the record fields; `$slot` is a
    // channel overlay key, not a business field of the snapshot.
    expect(scope.readVisible().price).toBe(10);
    expect(scope.readVisible().$slot).toEqual({ record, index: 3 });
  });

  it('② writes to locals keys are rejected (readonly throw)', () => {
    const owner = createScopeRef({ id: 'ro-owner', path: '$', initialData: {} });
    const scope = createItemScope(owner, {
      collectionPath: 'rows',
      itemKey: 'ro-r1',
      index: 3,
      record,
      isolated: true,
    });
    expect(() => scope.update('$slot', { record: {} })).toThrow();
    expect(() => scope.update('$slot.index', 9)).toThrow();
    expect(() => scope.merge({ $slot: { record: {}, index: 0 } })).toThrow();
    // State unchanged after the rejected writes.
    expect(scope.get('$slot')).toEqual({ record, index: 3 });
    expect(Object.keys(scope.readOwn()).sort()).toEqual(['name', 'price']);
  });

  it('②e frame-level writes: `$slot.record.<field>` updates the frame, never the business snapshot', () => {
    const owner = createScopeRef({ id: 'fw-owner', path: '$', initialData: {} });
    const scope = createItemScope(owner, {
      collectionPath: 'rows',
      itemKey: 'fw-r1',
      index: 3,
      record,
      isolated: true,
    });
    // Legacy schema cells bind `name: '$slot.record.x'` and write there.
    scope.update('$slot.record.name', 'changed');
    expect(scope.get('$slot.record.name')).toBe('changed');
    expect((scope.get('$slot') as { record: { name: string } }).record.name).toBe('changed');
    // The business record stays untouched (legacy payload-write semantics).
    expect(scope.readOwn()).toEqual({ price: 10, name: 'a' });
    expect(record.name).toBe('a');
  });

  it('②b head-segment multi drills: get("$slot.record") and get("$slot.record.<field>")', () => {
    const owner = createScopeRef({ id: 'drill-owner', path: '$', initialData: {} });
    const scope = createItemScope(owner, {
      collectionPath: 'rows',
      itemKey: 'drill-r1',
      index: 3,
      record,
      isolated: true,
    });
    expect(scope.get('$slot.record')).toEqual(record);
    expect(scope.get('$slot.record.price')).toBe(10);
    expect(scope.get('$slot.record.name')).toBe('a');
    expect(scope.get('$slot.index')).toBe(3);
  });

  it('②c has("$slot.record") / has("$slot.record.<field>") hit the channel without parent fallthrough', () => {
    const parentData = { price: 999 };
    const parent = createScopeRef({ id: 'p', path: '$', initialData: parentData });
    const owner = createScopeRef({ id: 'owner2', path: '$.rows', parent, initialData: {} });
    const scope = createItemScope(owner, {
      collectionPath: 'rows',
      itemKey: 'r2',
      index: 0,
      record: { name: 'b' },
      isolated: true,
    });
    expect(scope.has('$slot')).toBe(true);
    expect(scope.has('$slot.record')).toBe(true);
    expect(scope.has('$slot.record.name')).toBe(true);
    // No parent fallthrough for a channel-hit head: the isolated row scope's
    // channel answers, and the miss inside the frame does not leak upward.
    expect(scope.has('$slot.record.missing')).toBe(false);
  });

  it('②d expression evaluation (${$slot.record.x}) resolves through the scope chain', () => {
    const scope = makeItemScope();
    expect(evalResolve(scope, '$slot.record.price')).toBe(10);
    expect(scope.has('$slot.record.price')).toBe(true);
    // materializeVisible keeps the channel value reachable (debugger surface).
    expect(getIn(scope.materializeVisible(), '$slot.record.price')).toBe(10);
  });

  it('⑤ loop frame fixture: itemData flattening with conflict-skip order stays verbatim', () => {
    // The channel layer accepts arbitrary locals keys — the loop family maps
    // `$slot.{item,index,key}` onto this frame shape (ERP contract).
    const owner = createScopeRef({ id: 'loop-owner', path: '$', initialData: {} });
    const scope = createItemScope(owner, {
      collectionPath: 'rows',
      itemKey: 'loop-r1',
      index: 3,
      record,
      isolated: true,
      locals: { item: record, index: 3, key: 'r1', extra: 1 },
    });
    const slot = scope.get('$slot') as Record<string, unknown>;
    expect(slot.item).toBe(record);
    expect(slot.index).toBe(3);
    expect(slot.key).toBe('r1');
    expect(slot.extra).toBe(1);
    // locals override the base frame keys (spread order `{record, index, ...locals}`).
    expect(slot.record).toBe(record);
  });
});

describe('WI5 locals channel — readonly computed views ($form/$crud/$page)', () => {
  it('③ summary changes drive the view; content-equal sources keep reference stability', () => {
    const scope = createScopeRef({ id: 'form', path: '$', initialData: {} });
    let summary: Record<string, unknown> = { dirty: false, valid: true };
    registerScopeLocals(scope, { $form: () => summary });
    const first = scope.get('$form') as Record<string, unknown>;
    expect(first).toEqual({ dirty: false, valid: true });
    expect(scope.has('$form.valid')).toBe(true);
    expect(scope.get('$form.valid')).toBe(true);

    // Upstream change → new value.
    summary = { dirty: true, valid: false };
    const second = scope.get('$form') as Record<string, unknown>;
    expect(second).toEqual({ dirty: true, valid: false });
    // Content-equal re-emission keeps the reference (equals pruning).
    summary = { valid: false, dirty: true };
    expect(scope.get('$form')).toBe(second);
    expect(first).not.toBe(second);

    // Write rejection (§6 risk 4).
    expect(() => scope.update('$form.dirty', true)).toThrow();
    expect(() => scope.merge({ $form: { dirty: true } })).toThrow();
    // Own data untouched.
    expect(Object.keys(scope.readOwn())).toEqual([]);
  });
});

describe('WI5 locals channel — $_* LocalCell storage', () => {
  it('④ cell reads/writes stay out of readOwn() and out of merge/replace diffs', () => {
    const scope = createScopeRef({ id: 'crud', path: '$', initialData: { rows: [1, 2] } });
    registerLocalsCell(scope, '$_crud', { query: { keyword: '' } });

    expect(scope.get('$_crud.query.keyword')).toBe('');
    scope.update('$_crud.query.keyword', 'abc');
    expect(scope.get('$_crud.query.keyword')).toBe('abc');
    expect(scope.has('$_crud.query.keyword')).toBe(true);
    // Not in the business snapshot.
    expect(Object.keys(scope.readOwn()).sort()).toEqual(['rows']);
    // Merge/replace payloads targeting the cell root are routed, not merged.
    scope.merge({ $_crud: { selection: ['a'] } });
    expect(scope.get('$_crud.selection')).toEqual(['a']);
    expect(Object.keys(scope.readOwn()).sort()).toEqual(['rows']);
    // Visible aggregation keeps the path reachable (action-input surface).
    expect(getIn(scope.materializeVisible(), '$_crud.query.keyword')).toBe('abc');
  });

  it('④b $_picker.selection byte-path reads/writes through the LocalCell storage (§6.5 ERP red-line 5)', () => {
    const scope = createScopeRef({ id: 'picker', path: '$', initialData: {} });
    registerLocalsCell(scope, '$_picker', { selection: [] });

    expect(scope.get('$_picker.selection')).toEqual([]);
    scope.update('$_picker.selection', ['row-7']);
    expect(scope.get('$_picker.selection')).toEqual(['row-7']);
    expect(scope.has('$_picker.selection')).toBe(true);
    // Byte-path: the schema-visible `$_picker.selection` path never leaks into
    // the business snapshot (readOwn/readVisible key-set exclusion).
    expect(Object.keys(scope.readOwn()).sort()).toEqual([]);
    expect('$_picker' in scope.readOwn()).toBe(false);
    scope.merge({ $_picker: { selection: [] } });
    expect(scope.get('$_picker.selection')).toEqual([]);
    expect(Object.keys(scope.readOwn()).sort()).toEqual([]);
  });
});

describe('WI5 locals channel — attach + key-set reverse assertions', () => {
  it('attachLocalsChannel registers arbitrary entries; readOwn/readVisible key sets exclude locals', () => {
    const scope = createScopeRef({ id: 'x', path: '$', initialData: { a: 1 } });
    const channel = attachLocalsChannel(scope);
    let value: Record<string, unknown> = { k: 1 };
    channel.register('$picker', {
      get: () => value,
      subscribe: () => () => undefined,
    });
    expect(scope.get('$picker.k')).toBe(1);
    expect(scope.has('$picker')).toBe(true);
    value = { k: 2 };
    channel.touch();
    expect(scope.get('$picker.k')).toBe(2);
    expect(Object.keys(scope.readOwn())).toEqual(['a']);
    // Visible aggregation: own keys = business + channel (legacy flat shape);
    // composite chained bases keep their inherited-key prototype semantics.
    expect(Object.keys(scope.readVisible()).sort()).toEqual(['$picker', 'a']);
    expect(scope.readVisible().a).toBe(1);
    expect(() => scope.update('$picker.k', 9)).toThrow();
  });
});
