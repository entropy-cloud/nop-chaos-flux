import type { ScopeRef, ScopeStore, ScopeWriteMeta } from '@nop-chaos/flux-core';
import { getIn, isPlainObject, parsePath, setIn } from '@nop-chaos/flux-core';
import { isDangerousPathHead, sanitizeSnapshot } from './scope-sanitize.js';
import { createScopeStore } from './scope-store.js';
import { createCompositeScopeStore, createVisibleViewHelpers } from './scope-composite.js';
import { attachProjectExtension } from './state-kernel/projected-scope.js';
import { attachItemScopeExtension, __registerItemScopeScopeRefFactory } from './state-kernel/item-scope.js';

export { registerStoreWriteObserver, notifyStoreWriteObservers } from './scope-store.js';
export { createScopeStore } from './scope-store.js';

export { sanitizeSnapshot } from './scope-sanitize.js';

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

// Runtime-only edge: the unified item-scope module stays import-cycle-free
// (its scope creation is injected here).
__registerItemScopeScopeRefFactory(createScopeRef);

export function toRecord(value: unknown): Record<string, any> {
  return isPlainObject(value) ? value : {};
}

export function createScopeRef(input: {
  id: string;
  path: string;
  runtimeId?: string;
  initialData?: Record<string, any>;
  parent?: ScopeRef;
  store?: ScopeStore<Record<string, any>>;
  isolate?: boolean;
  source?: ScopeRef['source'];
  update?: (path: string, value: unknown, scope: ScopeRef, meta?: ScopeWriteMeta) => void;
  onDispose?: () => void;
}): ScopeRef {
  const ownStore =
    input.store ?? createScopeStore(input.initialData ?? {}, { runtimeId: input.runtimeId });
  (ownStore as ScopeStore<Record<string, any>> & { __scopeId__?: string }).__scopeId__ = input.id;
  if (input.runtimeId !== undefined) {
    (ownStore as ScopeStore<Record<string, any>> & { __runtimeId__?: string }).__runtimeId__ =
      input.runtimeId;
  }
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
    update(path, value, meta) {
      if (disposed) {
        return;
      }

      if (path && isDangerousPathHead(path)) {
        return;
      }

      if (input.update) {
        input.update(path, value, scope, meta);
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
        origin: meta?.origin ?? 'native-edit',
        ...(meta?.execution ? { execution: meta.execution } : {}),
        ...(meta?.pathAttributions ? { pathAttributions: meta.pathAttributions } : {}),
        ...(meta?.lateWrite ? { lateWrite: true } : {}),
      });
    },
    merge(data, meta) {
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
          origin: meta?.origin ?? 'native-edit',
          ...(meta?.execution ? { execution: meta.execution } : {}),
          ...(meta?.pathAttributions ? { pathAttributions: meta.pathAttributions } : {}),
          ...(meta?.lateWrite ? { lateWrite: true } : {}),
        },
      );
    },
    replace(data, meta) {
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
        origin: meta?.origin ?? 'native-edit',
        ...(meta?.execution ? { execution: meta.execution } : {}),
        ...(meta?.pathAttributions ? { pathAttributions: meta.pathAttributions } : {}),
        ...(meta?.lateWrite ? { lateWrite: true } : {}),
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

  // WI3 (design §2.2): the parameterized ProjectedScope is reached through this
  // internal extension, not through a public export. Same attachment mechanism
  // as the other ScopeView extensions (local/computed/surface/watch).
  attachProjectExtension(scope);

  // WI4 (design §2.2): the unified ItemScope factory is reached through this
  // internal extension as well, never through a public export.
  attachItemScopeExtension(scope);

  return scope;
}
