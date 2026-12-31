// plan 2026-09-28-7: under the React Compiler the bump→useSyncExternalStore→
// snapshot-invalidation chain in this hook silently stops invalidating (live
// bisect: excluding ONLY this file from the babel preset fixes the zero-row
// virtual body; every other exclusion arm stays red). The hook owns module-
// level mutable caches, which the transform cannot model. `use no memo` opts
// just this file out.
// WI4: payload construction, keyed scope caching/reuse, and the changed-roots
// merge moved into the unified `createItemScope` core (flux-runtime state-
// kernel), reached through the internal `__createItemScope__` extension on
// the owner scope. R.3 (plan 2026-12-29-r3-row-scope-single-pass-plan) moved
// scope collection from post-render layout effects to render time (single
// pass); the module-level mutable cache the compiler cannot model stays.
'use no memo';

import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { RendererComponentProps, ScopeRef } from '@nop-chaos/flux-core';
import type { TableSchema } from '../schemas.js';
import type { TableRowEntry } from './types.js';
import { createRowScopeId, createRowScopePath } from './table-data.js';
import type { ItemScopeRef } from '../item-scope.js';

interface RowScopeCacheState {
  /** Container-lifecycle segment isolating the unified cache per hook mount. */
  segment: string;
  scopes: Map<string, ItemScopeRef>;
  /**
   * Evictions deferred out of the render pass: the actual scope release only
   * happens post-commit, so a discarded concurrent render cannot kill scopes
   * the committed tree still resolves; a resurrection in a later render pass
   * pulls entries back before the flush ever runs.
   */
  pendingRelease: Map<string, ItemScopeRef>;
  /**
   * Render-time collection bookkeeping (key-drift marker, duplicate row
   * keys, structure epoch gating snapshot identity — perf P3). Lives on the
   * module-level cache state — not a React ref — so the render-time
   * collection pass can read and advance it without touching refs during
   * render (react-hooks/refs); accessed only through the local `meta`
   * channel so the mutation is on module-level cache state, not on the
   * useState value.
   */
  meta: {
    getProcessedCacheKey: () => string;
    markProcessed: (cacheKey: string) => void;
    getDuplicateRowKeys: () => Set<string>;
    replaceDuplicateRowKeys: (keys: Set<string>) => void;
    clearDuplicateRowKeys: () => void;
    getStructureEpoch: () => number;
    advanceStructureEpoch: () => void;
  };
}

let rowScopeSegmentSeq = 0;

export interface ItemScopeCreateOptions {
  segmentKey?: string;
  collectionPath: string;
  itemKey: string;
  index: number;
  record: Record<string, unknown>;
  isolated?: boolean;
  scopeKey?: string;
  pathSuffix?: string;
  source?: ScopeRef['source'];
  createScope?: (
    payload: Record<string, unknown>,
    options: {
      scopeKey?: string;
      pathSuffix?: string;
      isolate?: boolean;
      source?: ScopeRef['source'];
    },
  ) => ScopeRef;
  disposeScope?: (scopeId: string) => void;
}

/** Internal extension contract carried by runtime scopes (WI4 attachment). */
export interface ItemScopeHost extends ScopeRef {
  __createItemScope__?: (options: ItemScopeCreateOptions) => ItemScopeRef;
}

const tableRowScopeCaches = new Map<string, RowScopeCacheState>();

export function __getTableRowScopeCacheSizeForTests() {
  return tableRowScopeCaches.size;
}

export function __hasTableRowScopeCacheForTests(cacheKey: string) {
  return tableRowScopeCaches.has(cacheKey);
}

export function __resetTableRowScopeCachesForTests() {
  tableRowScopeCaches.clear();
}

function createRowScopeCacheState(): RowScopeCacheState {
  rowScopeSegmentSeq += 1;
  // Render-time collection bookkeeping kept behind accessor methods: the
  // cache state object itself comes from useState, so the React Compiler
  // lint rules forbid direct property writes on it — method calls on the
  // nested meta object are the sanctioned mutation channel (same class as
  // the scopes/pendingRelease Maps). The epoch gates snapshot identity
  // (perf P3); the whole meta surface lives on the module-level cache state
  // so the render-time collection pass never touches React refs
  // (react-hooks/refs).
  let processedCacheKey = '';
  let duplicateRowKeys = new Set<string>();
  let structureEpoch = 0;
  return {
    segment: `table-row-scope-segment-${rowScopeSegmentSeq}`,
    scopes: new Map<string, ItemScopeRef>(),
    pendingRelease: new Map<string, ItemScopeRef>(),
    meta: {
      getProcessedCacheKey: () => processedCacheKey,
      markProcessed: (key) => {
        processedCacheKey = key;
      },
      getDuplicateRowKeys: () => duplicateRowKeys,
      replaceDuplicateRowKeys: (keys) => {
        duplicateRowKeys = keys;
      },
      clearDuplicateRowKeys: () => {
        duplicateRowKeys.clear();
      },
      getStructureEpoch: () => structureEpoch,
      advanceStructureEpoch: () => {
        structureEpoch += 1;
      },
    },
  };
}

function releaseRowScope(scope: ItemScopeRef | undefined) {
  if (!scope) {
    return;
  }

  // Unified eviction: drops the unified-cache entry and disposes through the
  // delegate recorded at acquisition (`helpers.disposeScope` channel).
  if (scope.__releaseItemScope__) {
    scope.__releaseItemScope__();
    return;
  }
  scope.dispose?.();
}

function releaseCacheStateScopes(cacheState: RowScopeCacheState) {
  for (const scope of cacheState.scopes.values()) {
    releaseRowScope(scope);
  }
  for (const scope of cacheState.pendingRelease.values()) {
    releaseRowScope(scope);
  }
  cacheState.scopes.clear();
  cacheState.pendingRelease.clear();
  cacheState.meta.clearDuplicateRowKeys();
}

export function useTableRowScopeCache(
  processedData: TableRowEntry[],
  ownerKey: string,
  helpers: RendererComponentProps<TableSchema>['helpers'],
  path: RendererComponentProps<TableSchema>['path'],
  ownerScope: ScopeRef,
) {
  const cacheKey = `${ownerKey}::${path}`;

  const [cacheState] = useState(() => {
    const existing = tableRowScopeCaches.get(cacheKey);
    if (existing) return existing;
    const created = createRowScopeCacheState();
    tableRowScopeCaches.set(cacheKey, created);
    return created;
  });

  const rowScopeCache = cacheState.scopes;
  const activeCacheOwnerRef = useRef<
    { cacheKey: string; cacheState: RowScopeCacheState } | undefined
  >(undefined);

  // R.3 single-pass: scope create / merge / evict runs at RENDER time (it
  // used to run in a post-render layout effect, bump a version counter, and
  // force a synchronous nested uSES re-render just to deliver the new scope
  // set). The first render that sees new processedData already holds the new
  // scope set, so the flip's necessary body render is self-consistent and no
  // trailing nested-update pass exists.
  const createItemScope = (ownerScope as ItemScopeHost).__createItemScope__;

  let structureChanged = false;
  const meta = cacheState.meta;
  {
    const visibleKeys = new Set<string>();
    const duplicateRowKeys = new Set<string>();
    const seenRowKeys = new Set<string>();

    if (meta.getProcessedCacheKey() !== cacheKey) {
      for (const scope of rowScopeCache.values()) {
        releaseRowScope(scope);
      }
      rowScopeCache.clear();
      cacheState.pendingRelease.clear();
      meta.clearDuplicateRowKeys();
      meta.markProcessed(cacheKey);
      structureChanged = true;
    }

    for (const entry of processedData) {
      const cacheEntryKey = entry.cacheKey ?? entry.rowKey;
      visibleKeys.add(cacheEntryKey);

      if (seenRowKeys.has(entry.rowKey)) {
        duplicateRowKeys.add(entry.rowKey);
      } else {
        seenRowKeys.add(entry.rowKey);
      }

      const resurrectedScope = cacheState.pendingRelease.get(cacheEntryKey);
      if (resurrectedScope) {
        // A previous render pass evicted this scope but was discarded before
        // its post-commit flush: pull it back instead of rebuilding.
        cacheState.pendingRelease.delete(cacheEntryKey);
        rowScopeCache.set(cacheEntryKey, resurrectedScope);
        structureChanged = true;
      }

      const existingScope = rowScopeCache.get(cacheEntryKey);

      if (!existingScope) {
        // Unified core acquisition: keyed create-or-reuse + unified payload.
        const createdScope = createItemScope?.call(ownerScope, {
          segmentKey: cacheState.segment,
          collectionPath: path,
          itemKey: cacheEntryKey,
          index: entry.sourceIndex,
          record: entry.record,
          isolated: true,
          scopeKey: createRowScopeId(ownerKey, cacheEntryKey),
          pathSuffix: createRowScopePath(path, cacheEntryKey),
          source: 'row',
          createScope: helpers.createScope,
          disposeScope: helpers.disposeScope,
        });
        if (!createdScope) {
          throw new Error(
            '[useTableRowScopeCache] owner scope lacks the internal __createItemScope__ extension (WI4)',
          );
        }
        rowScopeCache.set(cacheEntryKey, createdScope);
        structureChanged = true;
        continue;
      }
      // Surviving-scope payload merges are NOT done here: mergeChangedRoots
      // notifies scope subscribers synchronously, and doing that during
      // render trips "cannot update a component while rendering a different
      // component" (playground stress guard). Merge keeps its pre-R.3
      // post-commit timing in the flush effect below; the R.3 single-pass
      // target (page flips) is disjoint row sets — new scopes carry their
      // payload at render-time creation, so flips stay single-pass.
    }

    for (const key of Array.from(rowScopeCache.keys())) {
      if (visibleKeys.has(key)) {
        continue;
      }

      // Defer the actual release to the post-commit flush below: eviction is
      // a render-pass decision, but the release must not run for a render
      // that React ends up discarding.
      const evicted = rowScopeCache.get(key);
      if (evicted) {
        cacheState.pendingRelease.set(key, evicted);
      }
      rowScopeCache.delete(key);
      structureChanged = true;
    }

    const duplicatesChanged =
      duplicateRowKeys.size !== meta.getDuplicateRowKeys().size ||
      Array.from(duplicateRowKeys).some((key) => !meta.getDuplicateRowKeys().has(key));

    if (duplicatesChanged) {
      meta.replaceDuplicateRowKeys(duplicateRowKeys);
      structureChanged = true;
    }

    if (structureChanged) {
      meta.advanceStructureEpoch();
    }
  }

  // The commit landed: no committed row can still resolve deferred-eviction
  // scopes, so flush them. (Layout effects only run for committed renders —
  // a discarded render pass never reaches this flush and its evictions stay
  // resurrectable.)
  const structureEpoch = meta.getStructureEpoch();
  useLayoutEffect(() => {
    activeCacheOwnerRef.current = { cacheKey, cacheState };
    tableRowScopeCaches.set(cacheKey, cacheState);

    // Post-commit payload merge for surviving scopes (HEAD semantics): the
    // commit landed, so synchronous subscriber wakes here deliver in the
    // kernel's own notification pass instead of tripping render-phase
    // updates.
    for (const entry of processedData) {
      const scope = rowScopeCache.get(entry.cacheKey ?? entry.rowKey);
      if (!scope) {
        continue;
      }
      scope.mergeChangedRoots({
        ...entry.record,
        $slot: { record: entry.record, index: entry.sourceIndex },
      });
    }

    for (const scope of cacheState.pendingRelease.values()) {
      releaseRowScope(scope);
    }
    cacheState.pendingRelease.clear();

    return () => {
      activeCacheOwnerRef.current = undefined;

      if (tableRowScopeCaches.get(cacheKey) === cacheState) {
        tableRowScopeCaches.delete(cacheKey);
      }

      queueMicrotask(() => {
        const activeOwner = activeCacheOwnerRef.current;
        if (activeOwner?.cacheState === cacheState) {
          return;
        }

        releaseCacheStateScopes(cacheState);
      });
    };
  }, [cacheKey, cacheState, rowScopeCache, structureEpoch, processedData, ownerScope]);

  // Snapshot identity is gated on the structure epoch: it advances exactly
  // when the scope Map's membership changes (scope created / resurrected /
  // evicted / bulk-cleared), so the memo holds while membership is unchanged.
  // Rebuilding unconditionally used to hand consumers a fresh Map identity
  // every render and defeated their flattened-items memos (perf P3).
  const snapshot = useMemo(
    () => ({ cacheKey, version: structureEpoch, map: new Map(rowScopeCache) }),
    [rowScopeCache, cacheKey, structureEpoch],
  );
  return snapshot.map;
}
