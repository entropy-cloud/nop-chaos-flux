import type { ScopeChange, StoreWriteObserver } from '@nop-chaos/flux-core';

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
