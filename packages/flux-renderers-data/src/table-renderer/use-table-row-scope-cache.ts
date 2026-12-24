// plan 2026-09-28-7: under the React Compiler the bump→useSyncExternalStore→
// snapshot-invalidation chain in this hook silently stops invalidating (live
// bisect: excluding ONLY this file from the babel preset fixes the zero-row
// virtual body; every other exclusion arm stays red). The hook owns module-
// level mutable caches + a version counter + post-render population, which the
// transform cannot model. `use no memo` opts just this file out.
//
// WI4: payload construction, keyed scope caching/reuse, and the changed-roots
// merge moved into the unified `createItemScope` core (flux-runtime state-
// kernel), reached through the internal `__createItemScope__` extension on the
// owner scope. What stays here is exactly what the React Compiler cannot
// model: version counting, `useSyncExternalStore`, and post-render population.
'use no memo';

import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { RendererComponentProps, ScopeRef } from '@nop-chaos/flux-core';
import type { TableSchema } from '../schemas.js';
import type { TableRowEntry } from './types.js';
import { createRowScopeId, createRowScopePath } from './table-data.js';
import type { ItemScopeRef } from '../item-scope.js';

interface RowScopeCacheState {
  /** Container-lifecycle segment isolating the unified cache per hook mount. */
  segment: string;
  scopes: Map<string, ItemScopeRef>;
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
const tableRowScopeVersions = new Map<string, number>();
const tableRowScopeListeners = new Map<string, Set<() => void>>();

export function __getTableRowScopeCacheSizeForTests() {
  return tableRowScopeCaches.size;
}

export function __hasTableRowScopeCacheForTests(cacheKey: string) {
  return tableRowScopeCaches.has(cacheKey);
}

export function __resetTableRowScopeCachesForTests() {
  tableRowScopeCaches.clear();
  tableRowScopeVersions.clear();
  tableRowScopeListeners.clear();
}

function createRowScopeCacheState(): RowScopeCacheState {
  rowScopeSegmentSeq += 1;
  return {
    segment: `table-row-scope-segment-${rowScopeSegmentSeq}`,
    scopes: new Map<string, ItemScopeRef>(),
  };
}

function notifyListeners(cacheKey: string) {
  for (const listener of tableRowScopeListeners.get(cacheKey) ?? []) {
    listener();
  }
}

function subscribeToCache(cacheKey: string, listener: () => void) {
  let listeners = tableRowScopeListeners.get(cacheKey);
  if (!listeners) {
    listeners = new Set();
    tableRowScopeListeners.set(cacheKey, listeners);
  }

  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      tableRowScopeListeners.delete(cacheKey);
    }
  };
}

function getCacheVersion(cacheKey: string) {
  return tableRowScopeVersions.get(cacheKey) ?? 0;
}

function bumpCacheVersion(cacheKey: string) {
  tableRowScopeVersions.set(cacheKey, getCacheVersion(cacheKey) + 1);
  notifyListeners(cacheKey);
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
  const duplicateRowKeysRef = useRef<Set<string>>(new Set());
  const createScopeRef = useRef(helpers.createScope);
  const disposeScopeRef = useRef(helpers.disposeScope);
  const activeCacheOwnerRef = useRef<
    { cacheKey: string; cacheState: RowScopeCacheState } | undefined
  >(undefined);
  const processedCacheKeyRef = useRef(cacheKey);

  // Version drives the snapshot identity below: subscribing here means a bump
  // (membership change) re-renders this component and reissues the snapshot.
  const structureVersion = useSyncExternalStore(
    (listener) => subscribeToCache(cacheKey, listener),
    () => getCacheVersion(cacheKey),
  );

  useLayoutEffect(() => {
    createScopeRef.current = helpers.createScope;
    disposeScopeRef.current = helpers.disposeScope;
  }, [helpers.createScope, helpers.disposeScope]);

  useLayoutEffect(() => {
    activeCacheOwnerRef.current = { cacheKey, cacheState };
    tableRowScopeCaches.set(cacheKey, cacheState);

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

        for (const scope of rowScopeCache.values()) {
          releaseRowScope(scope);
        }
        rowScopeCache.clear();
        duplicateRowKeysRef.current.clear();
        tableRowScopeVersions.delete(cacheKey);
      });
    };
  }, [cacheKey, cacheState, rowScopeCache]);

  useLayoutEffect(() => {
    let structureChanged = false;
    const visibleKeys = new Set<string>();
    const duplicateRowKeys = new Set<string>();
    const seenRowKeys = new Set<string>();
    const createItemScope = (ownerScope as ItemScopeHost).__createItemScope__;

    if (processedCacheKeyRef.current !== cacheKey) {
      for (const scope of rowScopeCache.values()) {
        releaseRowScope(scope);
      }
      rowScopeCache.clear();
      duplicateRowKeysRef.current.clear();
      processedCacheKeyRef.current = cacheKey;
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
          createScope: createScopeRef.current,
          disposeScope: disposeScopeRef.current,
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

      existingScope.mergeChangedRoots({
        ...entry.record,
        $slot: { record: entry.record, index: entry.sourceIndex },
      });
    }

    for (const key of Array.from(rowScopeCache.keys())) {
      if (visibleKeys.has(key)) {
        continue;
      }

      releaseRowScope(rowScopeCache.get(key));
      rowScopeCache.delete(key);
      structureChanged = true;
    }

    const duplicatesChanged =
      duplicateRowKeys.size !== duplicateRowKeysRef.current.size ||
      Array.from(duplicateRowKeys).some((key) => !duplicateRowKeysRef.current.has(key));

    if (duplicatesChanged) {
      duplicateRowKeysRef.current = duplicateRowKeys;
      structureChanged = true;
    }

    if (structureChanged) {
      const activeOwner = activeCacheOwnerRef.current;
      if (activeOwner?.cacheKey === cacheKey && activeOwner.cacheState === cacheState) {
        bumpCacheVersion(cacheKey);
      }
    }
  }, [cacheKey, cacheState, ownerKey, ownerScope, path, processedData, rowScopeCache]);

  // Snapshot identity is gated on the structure version: the version counter is
  // bumped exactly when the scope Map's membership changes (scope created /
  // disposed / bulk-cleared), so the memo holds while membership is unchanged.
  // Rebuilding unconditionally used to hand consumers a fresh Map identity every
  // render and defeated their flattened-items memos (perf P3).
  const snapshot = useMemo(
    () => ({ cacheKey, version: structureVersion, map: new Map(rowScopeCache) }),
    [rowScopeCache, cacheKey, structureVersion],
  );
  return snapshot.map;
}
