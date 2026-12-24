import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ScopeRef } from '@nop-chaos/flux-core';
import {
  __resetTableRowScopeCachesForTests,
  useTableRowScopeCache,
} from '../table-renderer/use-table-row-scope-cache.js';
import { withItemScopeExtension } from './item-scope-fixture.js';
import { createRowScopeId, createRowScopePath } from '../table-renderer/table-data.js';
import type { ItemScopeRef } from '../item-scope.js';

type Entry = { rowKey: string; cacheKey?: string; sourceIndex: number; record: Record<string, unknown> };

// ---------------------------------------------------------------------------
// Legacy reference (characterization of the pre-WI4 useTableRowScopeCache
// algorithm, frozen here verbatim from git history 2026-12-23 baseline).
// ---------------------------------------------------------------------------

interface FakeScope extends ScopeRef {
  merge: (patch: Record<string, unknown>) => void;
  own: Record<string, unknown>;
  disposed: boolean;
  dispose?(): void;
}

function createFakeFactory() {
  const events: { kind: 'create' | 'dispose'; key: string }[] = [];
  const factory = (payload: Record<string, unknown>, options?: { scopeKey?: string }) => {
    const key = String(options?.scopeKey ?? `scope-${events.length}`);
    events.push({ kind: 'create', key });
    // WI5: strip a legacy `$slot` marker from merge patches — the frame lives
    // in the locals channel, never in the own snapshot.
    const stripSlot = (patch: Record<string, unknown>) => {
      const { $slot: _omit, ...rest } = patch;
      return rest;
    };
    const scope: FakeScope = {
      id: key,
      path: `$rows.${key}`,
      own: payload,
      disposed: false,
      value: payload,
      get(path: string) {
        const head = path.split('.')[0]!;
        // WI5 channel interception (mirrors runtime resolveScopePath): a
        // registered locals head answers first, no parent fallthrough.
        const channel = (scope as { __localsChannel__?: { hasKey(k: string): boolean; resolve(p: string): { hit: boolean; value: unknown } } | undefined }).__localsChannel__;
        if (channel?.hasKey(head)) {
          return channel.resolve(path).value;
        }
        const rest = path.slice(head.length + 1);
        let current: unknown = (scope.own as Record<string, unknown>)[head];
        for (const segment of rest.split('.')) {
          if (current == null || typeof current !== 'object') return undefined;
          current = (current as Record<string, unknown>)[segment];
        }
        return current;
      },
      has(path: string) {
        const channel = (scope as { __localsChannel__?: { hasKey(k: string): boolean; exists(p: string): boolean } | undefined }).__localsChannel__;
        if (channel?.hasKey(path.split('.')[0]!)) {
          return channel.exists(path);
        }
        return path in scope.own;
      },
      readOwn: () => scope.own,
      readVisible: () => scope.own,
      materializeVisible: () => scope.own,
      update() {},
      merge: vi.fn((patch: Record<string, unknown>) => {
        const channelAttached = !!(scope as { __localsChannel__?: unknown }).__localsChannel__;
        const clean = channelAttached ? stripSlot(patch) : patch;
        scope.own = { ...scope.own, ...clean };
      }),
      replace() {},
      store: undefined,
      parent: undefined,
      isolate: true,
      source: 'row',
      dispose() {
        scope.disposed = true;
        events.push({ kind: 'dispose', key });
      },
    } as unknown as FakeScope;
    return scope;
  };
  return { factory, events };
}

interface TraceStep {
  merges: { key: string; roots: string[]; values: Record<string, unknown> }[];
  created: string[];
  evicted: string[];
  structuralBumps: number;
  readBack: { key: string; slot: unknown; own: Record<string, unknown> }[];
}

/**
 * WI5: read the `$slot` frame through the locals channel when one is
 * attached (unified chain), else through the legacy payload-embedded field
 * (legacy reference).
 */
function readSlotOf(scope: FakeScope): unknown {
  const channel = (
    scope as unknown as {
      __localsChannel__?: { resolve(path: string): { hit: boolean; value: unknown } };
    }
  ).__localsChannel__;
  if (channel) {
    return channel.resolve('$slot').value;
  }
  return (scope.own as Record<string, unknown>).$slot;
}

/** WI5: business merge roots only — `$slot` rides the channel, not merges. */
function stripSlotRoots(merge: { key: string; roots: string[]; values: Record<string, unknown> }) {
  return {
    key: merge.key,
    roots: merge.roots.filter((root) => root !== '$slot'),
    values: Object.fromEntries(
      Object.entries(merge.values).filter(([root]) => root !== '$slot'),
    ),
  };
}

function runLegacyReference(passes: Entry[][], ownerKey: string, path: string): TraceStep[] {
  const { factory } = createFakeFactory();
  const scopes = new Map<string, FakeScope>();
  const snapshots = new Map<string, Record<string, unknown>>();
  const duplicateRowKeysRef = new Set<string>();
  let processedCacheKeyRef: string | undefined;
  const steps: TraceStep[] = [];

  const buildPayload = (record: Record<string, unknown>, index: number) => ({
    ...record,
    $slot: { record, index },
  });

  const publish = (scope: FakeScope, payload: Record<string, unknown>, previous: Record<string, unknown> | undefined) => {
    const changedRoots: Record<string, unknown> = {};
    const prevSlot = previous?.$slot as { record: unknown; index: number } | undefined;
    const nextSlot = payload.$slot as { record: unknown; index: number };
    if (!previous || prevSlot?.record !== nextSlot.record) {
      for (const key of Object.keys(payload)) {
        if (key !== '$slot') changedRoots[key] = payload[key];
      }
      changedRoots.$slot = payload.$slot;
    }
    if (!previous || prevSlot?.index !== nextSlot.index) {
      if (!changedRoots.$slot) {
        changedRoots.$slot = { ...nextSlot, record: prevSlot?.record ?? nextSlot.record };
      }
    }
    if (Object.keys(changedRoots).length === 0) return;
    scope.merge(changedRoots);
  };

  for (const pass of passes) {
    const step: TraceStep = { merges: [], created: [], evicted: [], structuralBumps: 0, readBack: [] };
    const mergeBefore = new Map<string, number>();
    const cacheKey = `${ownerKey}::${path}`;
    let structureChanged = false;
    const visibleKeys = new Set<string>();
    const duplicateRowKeys = new Set<string>();
    const seenRowKeys = new Set<string>();

    if (processedCacheKeyRef !== cacheKey) {
      for (const scope of scopes.values()) {
        scope.dispose?.();
      }
      scopes.clear();
      snapshots.clear();
      duplicateRowKeysRef.clear();
      processedCacheKeyRef = cacheKey;
      structureChanged = true;
    }

    for (const entry of pass) {
      const payload = buildPayload(entry.record, entry.sourceIndex);
      const cacheEntryKey = entry.cacheKey ?? entry.rowKey;
      visibleKeys.add(cacheEntryKey);
      if (seenRowKeys.has(entry.rowKey)) duplicateRowKeys.add(entry.rowKey);
      else seenRowKeys.add(entry.rowKey);

      const existing = scopes.get(cacheEntryKey);
      if (!existing) {
        const createdScope = factory(payload, {
          scopeKey: createRowScopeId(ownerKey, cacheEntryKey),
        }) as FakeScope;
        mergeBefore.set(createdScope.id, 0);
        scopes.set(cacheEntryKey, createdScope);
        snapshots.set(cacheEntryKey, payload);
        step.created.push(cacheEntryKey);
        structureChanged = true;
        continue;
      }
      mergeBefore.set(existing.id, (existing.merge as unknown as ReturnType<typeof vi.fn>).mock.calls.length);
      publish(existing, payload, snapshots.get(cacheEntryKey));
      snapshots.set(cacheEntryKey, payload);
    }

    for (const key of Array.from(scopes.keys())) {
      if (visibleKeys.has(key)) continue;
      scopes.get(key)?.dispose?.();
      scopes.delete(key);
      snapshots.delete(key);
      step.evicted.push(key);
      structureChanged = true;
    }

    const duplicatesChanged =
      duplicateRowKeys.size !== duplicateRowKeysRef.size ||
      Array.from(duplicateRowKeys).some((key) => !duplicateRowKeysRef.has(key));
    if (duplicatesChanged) {
      duplicateRowKeysRef.clear();
      for (const key of duplicateRowKeys) duplicateRowKeysRef.add(key);
      structureChanged = true;
    }

    if (structureChanged) step.structuralBumps = 1;

    for (const [key, scope] of scopes) {
      const calls = (scope.merge as unknown as ReturnType<typeof vi.fn>).mock.calls;
      const emitted = calls.slice(mergeBefore.get(scope.id) ?? 0);
      mergeBefore.set(scope.id, calls.length);
      step.merges.push(
        ...emitted.map((call) => ({
          key,
          roots: Object.keys(call[0] as Record<string, unknown>).sort(),
          values: call[0] as Record<string, unknown>,
        })),
      );
      step.readBack.push({
        key,
        slot: readSlotOf(scope),
        own: { ...scope.own },
      });
    }
    steps.push(step);
  }
  return steps;
}

// ---------------------------------------------------------------------------
// Current chain: the real hook, driven through the same operation sequence.
// ---------------------------------------------------------------------------

function HookHarness(props: {
  processedData: Entry[];
  ownerKey: string;
  path: string;
  ownerScope: ScopeRef;
  createScope: (patch: Record<string, unknown>, options?: Record<string, unknown>) => ScopeRef;
  disposeScope: (scopeId: string) => void;
  onPass: (cache: Map<string, ScopeRef>) => void;
}) {
  const cache = useTableRowScopeCache(
    props.processedData,
    props.ownerKey,
    { createScope: props.createScope, disposeScope: props.disposeScope } as never,
    props.path,
    props.ownerScope,
  );
  React.useEffect(() => {
    props.onPass(cache);
  }, [cache, props]);
  return null;
}

async function runCurrentChain(
  passes: { data: Entry[]; ownerKey?: string; path?: string }[],
  ownerKey: string,
  path: string,
): Promise<TraceStep[]> {
  const { factory, events } = createFakeFactory();
  const createScope = vi.fn(factory) as unknown as (
    patch: Record<string, unknown>,
    options?: Record<string, unknown>,
  ) => ScopeRef;
  const disposeScope = vi.fn((scopeId: string) => {
    events.push({ kind: 'dispose', key: scopeId });
  });
  const ownerScope = withItemScopeExtension({
    id: 'diff-owner',
    path,
    readOwn: () => ({}),
    readVisible: () => ({}),
    materializeVisible: () => ({}),
    get: () => undefined,
    has: () => false,
    isolate: false,
    merge: () => undefined,
    update: () => undefined,
    replace: () => undefined,
    value: {},
  });

  const steps: TraceStep[] = [];
  const scopesByKey = new Map<string, ItemScopeRef>();
  const mergeCountBefore = new Map<string, number>();
  let bumpedThisPass = false;
  let seenFirstSnapshot = false;
  let pendingSnapshot: Map<string, ScopeRef> | undefined;

  const onPass = (cache: Map<string, ScopeRef>) => {
    if (!seenFirstSnapshot || cache !== pendingSnapshot) {
      // At most one structural bump is counted per differential pass, matching
      // the legacy reference's per-pass `structureChanged` boolean.
      bumpedThisPass = true;
    }
    seenFirstSnapshot = true;
    pendingSnapshot = cache;
    // mirror the hook's live row set
    for (const key of Array.from(scopesByKey.keys())) {
      if (!cache.has(key)) scopesByKey.delete(key);
    }
    for (const [key, scope] of cache) {
      if (!scopesByKey.has(key)) {
        scopesByKey.set(key, scope as ItemScopeRef);
        mergeCountBefore.set(key, 0);
      }
    }
  };

  const passesRef = { current: passes[0]?.data ?? [] };
  const ownerKeyRef = { current: ownerKey };
  const pathRef = { current: path };

  const { rerender } = render(
    <HookHarness
      processedData={passesRef.current}
      ownerKey={ownerKey}
      path={path}
      ownerScope={ownerScope}
      createScope={createScope}
      disposeScope={disposeScope}
      onPass={onPass}
    />,
  );

  const scopeKeyToEntryKey = (scopeKey: string) =>
    scopeKey.replace(`table:${ownerKeyRef.current}:row:`, '');

  const captureStep = (_passIndex: number) => {
    const step: TraceStep = {
      merges: [],
      created: [],
      evicted: [],
      structuralBumps: 0,
      readBack: [],
    };
    step.structuralBumps = bumpedThisPass ? 1 : 0;
    bumpedThisPass = false;
    for (const [key, scope] of scopesByKey) {
      const calls = (scope.merge as unknown as ReturnType<typeof vi.fn>).mock.calls;
      const before = mergeCountBefore.get(key) ?? 0;
      const emitted = calls.slice(before);
      mergeCountBefore.set(key, calls.length);
      step.merges.push(
        ...emitted.map((call) => ({
          key,
          roots: Object.keys(call[0] as Record<string, unknown>).sort(),
          values: call[0] as Record<string, unknown>,
        })),
      );
      const own = { ...scope.readOwn() };
      step.readBack.push({ key, slot: readSlotOf(scope as unknown as FakeScope), own });
    }
    for (const event of events) {
      if (event.kind === 'create') {
        step.created.push(scopeKeyToEntryKey(event.key));
      } else {
        step.evicted.push(scopeKeyToEntryKey(event.key));
      }
    }
    events.length = 0;
    steps.push(step);
  };

  for (let i = 0; i < passes.length; i += 1) {
    passesRef.current = passes[i]!.data;
    ownerKeyRef.current = passes[i]!.ownerKey ?? ownerKey;
    pathRef.current = passes[i]!.path ?? path;
    if (i > 0) {
      rerender(
        <HookHarness
          processedData={passesRef.current}
          ownerKey={ownerKeyRef.current}
          path={pathRef.current}
          ownerScope={ownerScope}
          createScope={createScope}
          disposeScope={disposeScope}
          onPass={onPass}
        />,
      );
    }
    captureStep(i);
  }

  return steps;
}

function normalizeSteps(steps: TraceStep[]) {
  return steps.map((step) => ({
    // WI5: `$slot` no longer rides merge payloads — compare business roots
    // and channel frames separately (the frame read-back below). A stripped
    // `$slot`-only merge leaves an empty business shell; drop it (the channel
    // change is asserted via the frame read-back instead).
    merges: step.merges
      .map(stripSlotRoots)
      .filter((merge) => merge.roots.length > 0),
    created: step.created.sort(),
    evicted: [...step.evicted].sort(),
    structuralBumps: step.structuralBumps,
    readBack: step.readBack.map((read) => ({
      key: read.key,
      slot: read.slot,
      own: Object.fromEntries(
        Object.entries(read.own).filter(([root]) => root !== '$slot'),
      ),
    })),
  }));
}

const A = { name: 'Alice' };
const B = { name: 'Bob' };

const SEQUENCE: { data: Entry[]; ownerKey?: string; path?: string }[] = [
  // init N rows
  { data: [{ rowKey: 'r1', sourceIndex: 0, record: A }, { rowKey: 'r2', sourceIndex: 1, record: B }] },
  // record swap on r1 (index unchanged)
  { data: [{ rowKey: 'r1', sourceIndex: 0, record: { name: 'Alice2' } }, { rowKey: 'r2', sourceIndex: 1, record: B }] },
  // index-only move (same record reference for r2)
  { data: [{ rowKey: 'r2', sourceIndex: 0, record: B }, { rowKey: 'r1', sourceIndex: 1, record: { name: 'Alice2' } }] },
  // no-op pass (identical references)
  { data: [{ rowKey: 'r2', sourceIndex: 0, record: B }, { rowKey: 'r1', sourceIndex: 1, record: { name: 'Alice2' } }] },
  // duplicate rowKey appears (cacheKey disambiguation)
  {
    data: [
      { rowKey: 'dup', cacheKey: 'dup', sourceIndex: 0, record: A },
      { rowKey: 'dup', cacheKey: 'dup::1', sourceIndex: 1, record: B },
      { rowKey: 'r2', sourceIndex: 2, record: B },
    ],
  },
  // duplicate disappears, row removed (eviction)
  {
    data: [
      { rowKey: 'dup', cacheKey: 'dup', sourceIndex: 0, record: A },
      { rowKey: 'r2', sourceIndex: 1, record: B },
    ],
  },
  // cacheKey switch (path change)
  { path: '$page.table2', data: [{ rowKey: 'r9', sourceIndex: 0, record: { name: 'Zoe' } }] },
];

describe('table row scope differential — legacy reference vs unified createItemScope chain', () => {
  afterEach(() => {
    cleanup();
    __resetTableRowScopeCachesForTests();
  });

  it('every step: changed-roots, create/reuse/evict decisions, version bumps, and read-back match', async () => {
    const legacy = normalizeSteps(runLegacyReference(SEQUENCE.map((p) => p.data), 'table-diff', '$page.table'));
    // The reference itself drives cacheKey switches with a fixed ownerKey/path —
    // run the current chain over the same sequence (path switch included).
    const current = normalizeSteps(
      await runCurrentChain(SEQUENCE, 'table-diff', '$page.table'),
    );

    expect(current).toHaveLength(legacy.length);
    for (let i = 0; i < legacy.length; i += 1) {
      expect(current[i], `step ${i} merges`).toEqual(legacy[i]);
    }
  }, 30000);

  it('routes every row-scope creation through the unified __createItemScope__ extension', async () => {
    const { factory } = createFakeFactory();
    const createScope = vi.fn(factory) as never;
    const ownerScope = withItemScopeExtension({
      id: 'delegation-owner',
      path: '$page.table',
      readOwn: () => ({}),
      readVisible: () => ({}),
      materializeVisible: () => ({}),
      get: () => undefined,
      has: () => false,
      isolate: false,
      merge: () => undefined,
      update: () => undefined,
      replace: () => undefined,
      value: {},
    });
    const host = ownerScope as ScopeRef & {
      __createItemScope__: (options: Record<string, unknown>) => ItemScopeRef;
    };
    const rawFactory = host.__createItemScope__;
    const extensionSpy = vi.fn((options: Record<string, unknown>) => rawFactory(options));
    host.__createItemScope__ = extensionSpy;

    render(
      <HookHarness
        processedData={[{ rowKey: 'r1', sourceIndex: 0, record: A }]}
        ownerKey="table-del"
        path="$page.table"
        ownerScope={ownerScope}
        createScope={createScope}
        disposeScope={() => undefined}
        onPass={() => undefined}
      />,
    );

    expect(extensionSpy).toHaveBeenCalledTimes(1);
    expect(extensionSpy.mock.calls[0]?.[0]).toMatchObject({
      collectionPath: '$page.table',
      itemKey: 'r1',
      isolated: true,
      source: 'row',
      scopeKey: createRowScopeId('table-del', 'r1'),
      pathSuffix: createRowScopePath('$page.table', 'r1'),
    });
  }, 30000);

  it('ownerScope identity stability: reusing the same owner scope object keeps the unified cache hot across remounts', async () => {
    const { factory } = createFakeFactory();
    const createScope = vi.fn(factory) as unknown as (
      patch: Record<string, unknown>,
      options?: Record<string, unknown>,
    ) => ScopeRef;
    const ownerScope = withItemScopeExtension({
      id: 'stable-owner',
      path: '$page.table',
      readOwn: () => ({}),
      readVisible: () => ({}),
      materializeVisible: () => ({}),
      get: () => undefined,
      has: () => false,
      isolate: false,
      merge: () => undefined,
      update: () => undefined,
      replace: () => undefined,
      value: {},
    });

    const first = render(
      <HookHarness
        processedData={[{ rowKey: 'r1', sourceIndex: 0, record: A }]}
        ownerKey="table-stable"
        path="$page.table"
        ownerScope={ownerScope}
        createScope={createScope}
        disposeScope={() => undefined}
        onPass={() => undefined}
      />,
    );
    const createdAfterFirstMount = (createScope as unknown as ReturnType<typeof vi.fn>).mock.calls.length;
    expect(createdAfterFirstMount).toBe(1);

    // Owner scope object identity held across re-renders: no scope rebuild.
    first.rerender(
      <HookHarness
        processedData={[{ rowKey: 'r1', sourceIndex: 0, record: A }]}
        ownerKey="table-stable"
        path="$page.table"
        ownerScope={ownerScope}
        createScope={createScope}
        disposeScope={() => undefined}
        onPass={() => undefined}
      />,
    );
    expect((createScope as unknown as ReturnType<typeof vi.fn>).mock.calls.length).toBe(1);

    first.unmount();
    await new Promise<void>((resolve) => queueMicrotask(resolve));
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    const disposedTotal = (createScope as unknown as ReturnType<typeof vi.fn>).mock.calls.length;

    // After the unified eviction lands, a fresh mount rebuilds — the cache key
    // never drifted with render passes (ownerScope identity is the segment).
    const second = render(
      <HookHarness
        processedData={[{ rowKey: 'r1', sourceIndex: 0, record: A }]}
        ownerKey="table-stable"
        path="$page.table"
        ownerScope={ownerScope}
        createScope={createScope}
        disposeScope={() => undefined}
        onPass={() => undefined}
      />,
    );
    void second;
    expect((createScope as unknown as ReturnType<typeof vi.fn>).mock.calls.length).toBe(disposedTotal + 1);
  }, 30000);

  it('WI5 contract: readOwn() excludes $slot while get("$slot")/get("$slot.record")/expressions keep frame parity', async () => {
    const wi5Sequence = [
      { data: [{ rowKey: 'r1', sourceIndex: 2, record: A }] },
      { data: [{ rowKey: 'r1', sourceIndex: 5, record: { name: 'Alice2', age: 9 } }] },
    ];
    const legacy = runLegacyReference(
      wi5Sequence.map((p) => p.data),
      'table-wi5',
      '$page.table',
    );
    const current = await runCurrentChain(wi5Sequence, 'table-wi5', '$page.table');
    for (let i = 0; i < legacy.length; i += 1) {
      const legacyScope = legacy[i].readBack[0]!;
      const currentScope = current[i].readBack[0]!;
      // Frame parity through the channel.
      expect(currentScope.slot).toEqual(legacyScope.slot);
      // Business bare fields identical (legacy own still embeds $slot; strip
      // it on the legacy side — the new contract keeps it out).
      const legacyBusiness = Object.fromEntries(
        Object.entries(legacyScope.own).filter(([root]) => root !== '$slot'),
      );
      expect(currentScope.own).toEqual(legacyBusiness);
      // New contract: readOwn() never carries $slot.
      expect(Object.keys(currentScope.own)).not.toContain('$slot');
    }
    // Frame contents after the swap (index move + record swap in one pass).
    expect(current[1]!.readBack[0]!.slot).toEqual({
      record: { name: 'Alice2', age: 9 },
      index: 5,
    });
  }, 30000);

  it('checkableWhen temp-scope payload parity (use-table-selection.ts:169) — pinned to the unified locals frame', async () => {
    const { factory } = createFakeFactory();
    const ownerScope = withItemScopeExtension({
      id: 'parity-owner',
      path: '$page.table',
      readOwn: () => ({}),
      readVisible: () => ({}),
      materializeVisible: () => ({}),
      get: () => undefined,
      has: () => false,
      isolate: false,
      merge: () => undefined,
      update: () => undefined,
      replace: () => undefined,
      value: {},
    });
    render(
      <HookHarness
        processedData={[{ rowKey: 'r1', sourceIndex: 3, record: A }]}
        ownerKey="table-parity"
        path="$page.table"
        ownerScope={ownerScope}
        createScope={factory as never}
        disposeScope={() => undefined}
        onPass={(cache) => {
          const rowScope = cache.get('r1') as unknown as ItemScopeRef | undefined;
          if (!rowScope) return; // first commit snapshot precedes scope population
          // The hand-written temp payload at use-table-selection.ts:169 (now
          // the unified locals frame — WI5 channel registration):
          const tempPayload = { ...A, $slot: { record: A, index: 3 } };
          // Parity: business fields identical; $slot frames identical; the
          // own snapshot carries pure business fields (new WI5 contract).
          const ownKeys = Object.keys(rowScope.readOwn() as Record<string, unknown>);
          expect(ownKeys).not.toContain('$slot');
          expect(rowScope.readOwn()).toEqual(((): Record<string, unknown> => {
            const { $slot: _omit, ...rest } = tempPayload;
            return rest;
          })());
          expect(rowScope.get('$slot')).toEqual(tempPayload.$slot);
        }}
      />,
    );
  }, 30000);
});
