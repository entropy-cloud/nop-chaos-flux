import { createStore } from 'zustand/vanilla';
import type { ScopeChange, ScopeStore, StoreWriteObserver } from '@nop-chaos/flux-core';
import { sanitizeSnapshot } from './scope-sanitize.js';
import { createKernelScopeStore } from './state-kernel/kernel-scope-store.js';

// Host-global registry: host pages can load multiple copies of this module
// (different bundler module records); the observer registry must stay shared.
interface RegisteredStoreWriteObserver {
  observer: StoreWriteObserver;
  runtimeId?: string;
}

interface StoreWriteObserverRegistry {
  observers: Set<RegisteredStoreWriteObserver>;
  commitSeq: number;
}
const STORE_WRITE_REGISTRY_KEY = '__NOP_FLUX_STORE_WRITE_REGISTRY__';

function getStoreWriteRegistry(): StoreWriteObserverRegistry {
  const host = globalThis as { [STORE_WRITE_REGISTRY_KEY]?: StoreWriteObserverRegistry };
  host[STORE_WRITE_REGISTRY_KEY] ??= {
    observers: new Set<RegisteredStoreWriteObserver>(),
    commitSeq: 0,
  };
  if (typeof host[STORE_WRITE_REGISTRY_KEY]!.commitSeq !== 'number') {
    host[STORE_WRITE_REGISTRY_KEY]!.commitSeq = 0;
  }
  return host[STORE_WRITE_REGISTRY_KEY]!;
}

export function registerStoreWriteObserver(
  observer: StoreWriteObserver,
  options?: { runtimeId?: string },
): () => void {
  const { observers } = getStoreWriteRegistry();
  const entry: RegisteredStoreWriteObserver = {
    observer,
    runtimeId: options?.runtimeId,
  };
  observers.add(entry);
  return () => {
    observers.delete(entry);
  };
}

export function notifyStoreWriteObservers(
  scopeId: string | undefined,
  revision: number,
  snapshot: Record<string, any>,
  change: ScopeChange,
  runtimeId?: string,
): void {
  const registry = getStoreWriteRegistry();
  if (registry.observers.size === 0) {
    return;
  }
  const effectiveRuntimeId = runtimeId ?? change.runtimeId;
  const commitId = change.commitId ?? `c-${++registry.commitSeq}`;
  const enrichedChange: ScopeChange =
    change.commitId && change.runtimeId === effectiveRuntimeId
      ? change
      : {
          ...change,
          commitId,
          ...(effectiveRuntimeId !== undefined ? { runtimeId: effectiveRuntimeId } : {}),
        };
  for (const entry of registry.observers) {
    if (entry.runtimeId !== undefined && entry.runtimeId !== effectiveRuntimeId) {
      continue;
    }
    try {
      entry.observer.onWrite({
        runtimeId: effectiveRuntimeId,
        commitId,
        scopeId,
        revision,
        snapshot,
        change: enrichedChange,
      });
    } catch (error) {
      console.error('[flux-runtime] store write observer failed', error);
    }
  }
}

export function createDefaultChange(scopeId?: string): ScopeChange {
  return {
    paths: ['*'],
    sourceScopeId: scopeId,
    kind: 'replace',
    revision: 0,
  };
}

export function normalizeScopeChange(change: ScopeChange | undefined, scopeId?: string): ScopeChange {
  return {
    ...(change ?? {}),
    paths: change?.paths?.length ? change.paths : ['*'],
    sourceScopeId: change?.sourceScopeId ?? scopeId,
    kind: change?.kind ?? 'replace',
  };
}

export function createLegacyZustandScopeStore(
  initialData: Record<string, any>,
  options?: { runtimeId?: string },
): ScopeStore<Record<string, any>> {
  let scopeId: string | undefined;
  let runtimeId: string | undefined = options?.runtimeId;
  let revision = 0;
  const store = createStore<{
    snapshot: Record<string, any>;
    lastChange: ScopeChange;
  }>(() => ({
    snapshot: sanitizeSnapshot(initialData),
    lastChange: createDefaultChange(),
  }));

  const scopeStore: ScopeStore<Record<string, any>> & { __scopeId__?: string; __runtimeId__?: string } = {
    getSnapshot() {
      return store.getState().snapshot;
    },
    getLastChange() {
      return store.getState().lastChange;
    },
    setSnapshot(next, change) {
      revision += 1;
      const normalizedChange: ScopeChange = {
        ...normalizeScopeChange(change, scopeId),
        revision,
        ...(runtimeId !== undefined ? { runtimeId } : {}),
      };
      store.setState({
        snapshot: next,
        lastChange: normalizedChange,
      });
      notifyStoreWriteObservers(scopeId, revision, next, normalizedChange, runtimeId);
    },
    subscribe(listener) {
      return store.subscribe((state, previousState) => {
        if (
          state.snapshot === previousState.snapshot &&
          state.lastChange === previousState.lastChange
        ) {
          return;
        }

        listener(state.lastChange);
      });
    },
  };

  Object.defineProperty(scopeStore, '__scopeId__', {
    get() {
      return scopeId;
    },
    set(value: string | undefined) {
      scopeId = value;
      const current = store.getState();
      if (!current.lastChange.sourceScopeId) {
        store.setState({
          snapshot: current.snapshot,
          lastChange: normalizeScopeChange(current.lastChange, scopeId),
        });
      }
    },
    enumerable: false,
    configurable: true,
  });

  Object.defineProperty(scopeStore, '__runtimeId__', {
    get() {
      return runtimeId;
    },
    set(value: string | undefined) {
      runtimeId = value;
    },
    enumerable: false,
    configurable: true,
  });

  return scopeStore;
}

// WI2: ScopeStore now runs on the state kernel (kernel-scope-store adapter);
// the 4-method signature and the ScopeChange diagnostic surface are unchanged.
// The legacy zustand body above is retained as the differential (old-side)
// reference until WI9 retires it.
export function createScopeStore(
  initialData: Record<string, any>,
  options?: { runtimeId?: string },
): ScopeStore<Record<string, any>> {
  return createKernelScopeStore(initialData, options);
}
