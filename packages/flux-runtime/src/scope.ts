import { createStore } from 'zustand/vanilla';
import type { ScopeChange, ScopeRef, ScopeStore, StoreWriteObserver } from '@nop-chaos/flux-core';
import { getIn, isPlainObject, parsePath, setIn } from '@nop-chaos/flux-core';

// Host-global registry: host pages can load multiple copies of this module
// (different bundler module records); the observer registry must stay shared.
interface StoreWriteObserverRegistry {
  observers: Set<StoreWriteObserver>;
}
const STORE_WRITE_REGISTRY_KEY = '__NOP_FLUX_STORE_WRITE_REGISTRY__';

function getStoreWriteRegistry(): StoreWriteObserverRegistry {
  const host = globalThis as { [STORE_WRITE_REGISTRY_KEY]?: StoreWriteObserverRegistry };
  host[STORE_WRITE_REGISTRY_KEY] ??= { observers: new Set<StoreWriteObserver>() };
  return host[STORE_WRITE_REGISTRY_KEY]!;
}

export function registerStoreWriteObserver(observer: StoreWriteObserver): () => void {
  const { observers } = getStoreWriteRegistry();
  observers.add(observer);
  return () => {
    observers.delete(observer);
  };
}

function notifyStoreWriteObservers(scopeId: string | undefined, revision: number, snapshot: Record<string, any>, change: ScopeChange): void {
  const { observers } = getStoreWriteRegistry();
  if (observers.size === 0) {
    return;
  }
  for (const observer of observers) {
    try {
      observer.onWrite({ scopeId, revision, snapshot, change });
    } catch (error) {
      console.error('[flux-runtime] store write observer failed', error);
    }
  }
}

function createDefaultChange(scopeId?: string): ScopeChange {
  return {
    paths: ['*'],
    sourceScopeId: scopeId,
    kind: 'replace',
    revision: 0,
  };
}

function normalizeScopeChange(change: ScopeChange | undefined, scopeId?: string): ScopeChange {
  return {
    paths: change?.paths?.length ? change.paths : ['*'],
    sourceScopeId: change?.sourceScopeId ?? scopeId,
    kind: change?.kind ?? 'replace',
  };
}

export function createScopeStore(
  initialData: Record<string, any>,
): ScopeStore<Record<string, any>> {
  let scopeId: string | undefined;
  let revision = 0;
  const store = createStore<{
    snapshot: Record<string, any>;
    lastChange: ScopeChange;
  }>(() => ({
    snapshot: sanitizeSnapshot(initialData),
    lastChange: createDefaultChange(),
  }));

  const scopeStore: ScopeStore<Record<string, any>> & { __scopeId__?: string } = {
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
      };
      store.setState({
        snapshot: next,
        lastChange: normalizedChange,
      });
      notifyStoreWriteObservers(scopeId, revision, next, normalizedChange);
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

  return scopeStore;
}

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function sanitizeSnapshot(data: Record<string, any>): Record<string, any> {
  const keys = Object.keys(data);
  let hasDangerous = false;
  for (let i = 0; i < keys.length; i += 1) {
    if (DANGEROUS_KEYS.has(keys[i])) {
      hasDangerous = true;
      break;
    }
  }
  if (!hasDangerous) {
    return data;
  }
  const result: Record<string, any> = {};
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i];
    if (!DANGEROUS_KEYS.has(key)) {
      result[key] = sanitizeValue(data[key]);
    }
  }
  return result;
}

function sanitizeValue(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value !== 'object') {
    if (Number.isNaN(value)) return null;
    if (value === Infinity || value === -Infinity) return null;
    return value;
  }
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Map) {
    const obj: Record<string, unknown> = {};
    for (const [k, v] of value) {
      obj[String(k)] = sanitizeValue(v);
    }
    return obj;
  }
  if (value instanceof Set) {
    return Array.from(value).map(sanitizeValue);
  }
  if (Array.isArray(value)) return value.map(sanitizeValue);
  const obj = value as Record<string, any>;
  const keys = Object.keys(obj);
  let hasDangerous = false;
  let hasNestedObject = false;
  for (let i = 0; i < keys.length; i += 1) {
    if (DANGEROUS_KEYS.has(keys[i])) {
      hasDangerous = true;
    }
    const val = obj[keys[i]];
    if (val !== null && val !== undefined && typeof val === 'object') {
      hasNestedObject = true;
    }
  }
  if (!hasDangerous && !hasNestedObject) return value;
  const result: Record<string, any> = {};
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i];
    if (!DANGEROUS_KEYS.has(key)) {
      result[key] = sanitizeValue(obj[key]);
    }
  }
  return result;
}

function isDangerousPathHead(path: string): boolean {
  const dotIndex = path.indexOf('.');
  const head = dotIndex === -1 ? path : path.slice(0, dotIndex);
  return DANGEROUS_KEYS.has(head);
}

function safeCreate(parent: Record<string, any>): Record<string, any> {
  return Object.create(parent) as Record<string, any>;
}

function createVisibleViewHelpers(
  parent: ScopeRef | undefined,
  store: ScopeStore<Record<string, any>>,
  isolate?: boolean,
) {
  let lastOwnSnapshotForView: Record<string, any> | undefined;
  let lastParentSnapshotForView: Record<string, any> | undefined;
  let lastVisibleView: Record<string, any> | undefined;

  let lastOwnSnapshotForMat: Record<string, any> | undefined;
  let lastParentSnapshotForMat: Record<string, any> | undefined;
  let lastMaterialized: Record<string, any> | undefined;

  function readVisible(): Record<string, any> {
    const ownSnapshot = store.getSnapshot();

    if (!parent || isolate) {
      return ownSnapshot;
    }

    const parentVisible = parent.readVisible();

    if (
      lastVisibleView &&
      lastOwnSnapshotForView === ownSnapshot &&
      lastParentSnapshotForView === parentVisible
    ) {
      return lastVisibleView;
    }

    lastOwnSnapshotForView = ownSnapshot;
    lastParentSnapshotForView = parentVisible;
    lastVisibleView = sanitizeSnapshot(Object.assign(safeCreate(parentVisible), ownSnapshot));

    return lastVisibleView;
  }

  function materializeVisible(): Record<string, any> {
    const ownSnapshot = store.getSnapshot();

    if (!parent || isolate) {
      return ownSnapshot;
    }

    const parentMat = parent.materializeVisible();

    if (
      lastMaterialized &&
      lastOwnSnapshotForMat === ownSnapshot &&
      lastParentSnapshotForMat === parentMat
    ) {
      return lastMaterialized;
    }

    lastOwnSnapshotForMat = ownSnapshot;
    lastParentSnapshotForMat = parentMat;

    const result: Record<string, any> = {};
    for (const key of Object.keys(parentMat)) {
      if (!DANGEROUS_KEYS.has(key)) {
        result[key] = parentMat[key];
      }
    }
    for (const key of Object.keys(ownSnapshot)) {
      if (!DANGEROUS_KEYS.has(key)) {
        result[key] = ownSnapshot[key];
      }
    }
    lastMaterialized = result;

    return lastMaterialized;
  }

  return { readVisible, materializeVisible };
}

function createCompositeScopeStore(
  ownStore: ScopeStore<Record<string, any>>,
  parent: ScopeRef,
  readVisible: () => Record<string, any>,
  scopeId: string,
): ScopeStore<Record<string, any>> {
  let lastChange = createDefaultChange(scopeId);
  let disposed = false;
  const activeUnsubscribers = new Set<() => void>();

  function cleanupSubscription(unsubscribe: () => void) {
    if (!activeUnsubscribers.delete(unsubscribe)) {
      return;
    }

    unsubscribe();
  }

  // Plan 552 (IS-lab-hidden-001/002): lastChange must track the own store
  // EAGERLY — from store creation, not from the first subscriber. Mount-time
  // writes (field default-value pushes, hiddenFieldPolicy clears) fire before
  // later sibling nodes subscribe; with listener-scoped tracking the missed
  // change was never replayed, getLastChange() kept returning the initial
  // wildcard change, and the useSyncExternalStore subscribe-time consistency
  // check saw "no change" — the node latched its first evaluation forever.
  const trackLastChange = ownStore.subscribe((change) => {
    lastChange = change;
  });
  activeUnsubscribers.add(trackLastChange);

  const store: ScopeStore<Record<string, any>> & { dispose?: () => void } = {
    getSnapshot: readVisible,
    getLastChange() {
      return lastChange;
    },
    setSnapshot(next: Record<string, any>, change?: ScopeChange) {
      ownStore.setSnapshot(next, change);
    },
    subscribe(listener) {
      if (disposed) {
        return () => {};
      }

      let lastVisibleForParent: Record<string, any> | undefined;

      // P12 (plan 2026-09-28-6): a parent change whose paths are ALL shadowed
      // by the child's own root keys cannot alter the composed visible view —
      // the prototype-chain lookup hits the own snapshot first for those
      // subtrees. Skip the readVisible() rebuild and the listener fan-out.
      // Changes without path information keep the safe (always-notify) path.
      const parentChangeFullyShadowed = (change: ScopeChange): boolean => {
        const paths = change?.paths;
        if (!paths || paths.length === 0) {
          return false;
        }
        const ownSnapshot = ownStore.getSnapshot();
        for (const path of paths) {
          const dot = path.indexOf('.');
          const bracket = path.indexOf('[');
          const cut = dot === -1 ? bracket : bracket === -1 ? dot : Math.min(dot, bracket);
          const root = cut === -1 ? path : path.slice(0, cut);
          if (!root || !Object.prototype.hasOwnProperty.call(ownSnapshot, root)) {
            return false;
          }
        }
        return true;
      };

      const unsubOwn = ownStore.subscribe((change) => {
        lastChange = change;
        lastVisibleForParent = readVisible();
        listener(change);
      });
      const unsubParent =
        parent.store?.subscribe((change) => {
          if (parentChangeFullyShadowed(change)) {
            return;
          }
          const nextVisible = readVisible();
          if (nextVisible === lastVisibleForParent) {
            return;
          }
          lastVisibleForParent = nextVisible;
          lastChange = change;
          listener(change);
        }) ?? (() => {});

      const unsubscribe = () => {
        unsubOwn();
        unsubParent();
      };

      activeUnsubscribers.add(unsubscribe);

      return () => {
        cleanupSubscription(unsubscribe);
      };
    },
    dispose() {
      if (disposed) {
        return;
      }

      disposed = true;

      for (const unsubscribe of Array.from(activeUnsubscribers)) {
        cleanupSubscription(unsubscribe);
      }
    },
  };

  return store;
}

function hasOwnPathValue(input: Record<string, any>, path: string): boolean {
  const segments = parsePath(path);

  if (segments.length === 0) {
    return false;
  }

  let current: unknown = input;

  for (const segment of segments) {
    if (current == null || typeof current !== 'object') {
      return false;
    }

    if (!Object.prototype.hasOwnProperty.call(current, segment)) {
      return false;
    }

    current = (current as Record<string, unknown>)[segment];
  }

  return true;
}

function resolveScopePath(scope: ScopeRef | undefined, path: string): unknown {
  if (!scope) {
    return undefined;
  }

  const segments = parsePath(path);

  if (segments.length === 0) {
    return undefined;
  }

  const [head, ...rest] = segments;
  const own = scope.readOwn();

  if (Object.prototype.hasOwnProperty.call(own, head)) {
    if (rest.length === 0) {
      return own[head];
    }

    return getIn(own[head], rest.join('.'));
  }

  return resolveScopePath(scope.isolate ? undefined : scope.parent, path);
}

function hasScopePath(scope: ScopeRef | undefined, path: string): boolean {
  if (!scope) {
    return false;
  }

  const segments = parsePath(path);

  if (segments.length === 0) {
    return false;
  }

  const [head, ...rest] = segments;
  const own = scope.readOwn();

  if (Object.prototype.hasOwnProperty.call(own, head)) {
    if (rest.length === 0) {
      return true;
    }

    return hasOwnPathValue(own, path);
  }

  return hasScopePath(scope.isolate ? undefined : scope.parent, path);
}

export function toRecord(value: unknown): Record<string, any> {
  return isPlainObject(value) ? value : {};
}

export function createScopeRef(input: {
  id: string;
  path: string;
  initialData?: Record<string, any>;
  parent?: ScopeRef;
  store?: ScopeStore<Record<string, any>>;
  isolate?: boolean;
  source?: ScopeRef['source'];
  update?: (path: string, value: unknown, scope: ScopeRef) => void;
  onDispose?: () => void;
}): ScopeRef {
  const ownStore = input.store ?? createScopeStore(input.initialData ?? {});
  (ownStore as ScopeStore<Record<string, any>> & { __scopeId__?: string }).__scopeId__ = input.id;
  let disposed = false;
  const { readVisible, materializeVisible } = createVisibleViewHelpers(
    input.parent,
    ownStore,
    input.isolate,
  );

  const exposedStore =
    input.parent && !input.isolate
      ? createCompositeScopeStore(ownStore, input.parent, readVisible, input.id)
      : ownStore;

  const disposeScopeStore = () => {
    if (disposed) {
      return;
    }

    disposed = true;
    (exposedStore as ScopeStore<Record<string, any>> & { dispose?: () => void }).dispose?.();
  };

  const scope: ScopeRef = {
    id: input.id,
    path: input.path,
    parent: input.parent,
    isolate: input.isolate,
    source: input.source,
    store: exposedStore,
    get value() {
      if (disposed) {
        return {};
      }

      return readVisible();
    },
    get(path) {
      if (disposed) {
        return undefined;
      }

      return resolveScopePath(this, path);
    },
    has(path) {
      if (disposed) {
        return false;
      }

      return hasScopePath(this, path);
    },
    readOwn() {
      if (disposed) {
        return {};
      }

      return ownStore.getSnapshot();
    },
    readVisible() {
      if (disposed) {
        return {};
      }

      return readVisible();
    },
    materializeVisible() {
      if (disposed) {
        return {};
      }

      return materializeVisible();
    },
    update(path, value) {
      if (disposed) {
        return;
      }

      if (path && isDangerousPathHead(path)) {
        return;
      }

      if (input.update) {
        input.update(path, value, scope);
        return;
      }

      const snapshot = ownStore.getSnapshot();
      const oldValue = path ? getIn(snapshot, path) : snapshot;
      if (Object.is(oldValue, value)) {
        return;
      }
      ownStore.setSnapshot(setIn(snapshot, path, value), {
        paths: [path || '*'],
        sourceScopeId: input.id,
        kind: 'update',
      });
    },
    merge(data) {
      if (disposed) {
        return;
      }

      const sanitized = sanitizeSnapshot(data);
      const current = ownStore.getSnapshot();
      const keys = Object.keys(sanitized);

      if (keys.length === 0) {
        return;
      }

      let changed = false;

      for (let i = 0; i < keys.length; i += 1) {
        if (!Object.is(current[keys[i]], sanitized[keys[i]])) {
          changed = true;
          break;
        }
      }

      if (!changed) {
        return;
      }

      ownStore.setSnapshot(
        { ...current, ...sanitized },
        {
          paths: keys,
          sourceScopeId: input.id,
          kind: 'merge',
        },
      );
    },
    replace(data) {
      if (disposed) {
        return;
      }

      const next = toRecord(sanitizeSnapshot(toRecord(data)));
      const current = ownStore.getSnapshot();

      if (current === next) {
        return;
      }

      const changedPaths = new Set<string>();

      for (const key of Object.keys(current)) {
        if (
          !Object.prototype.hasOwnProperty.call(next, key) ||
          !Object.is(current[key], next[key])
        ) {
          changedPaths.add(key);
        }
      }

      for (const key of Object.keys(next)) {
        if (
          !Object.prototype.hasOwnProperty.call(current, key) ||
          !Object.is(current[key], next[key])
        ) {
          changedPaths.add(key);
        }
      }

      if (changedPaths.size === 0) {
        return;
      }

      ownStore.setSnapshot(next, {
        paths: Array.from(changedPaths).sort(),
        sourceScopeId: input.id,
        kind: 'replace',
      });
    },
  };

  if (input.onDispose) {
    (scope as ScopeRef & { dispose?: () => void }).dispose = () => {
      disposeScopeStore();
      input.onDispose?.();
    };
  } else {
    (scope as ScopeRef & { dispose?: () => void }).dispose = disposeScopeStore;
  }

  return scope;
}
