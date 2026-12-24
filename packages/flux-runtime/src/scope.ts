import type { ScopeRef, ScopeStore, ScopeWriteMeta } from '@nop-chaos/flux-core';
import { getIn, isPlainObject, parsePath, setIn } from '@nop-chaos/flux-core';
import { isDangerousPathHead, sanitizeSnapshot } from './scope-sanitize.js';
import { createScopeStore } from './scope-store.js';
import { createCompositeScopeStore, createVisibleViewHelpers } from './scope-composite.js';
import { attachProjectExtension } from './state-kernel/projected-scope.js';
import { attachItemScopeExtension, __registerItemScopeScopeRefFactory } from './state-kernel/item-scope.js';
import { attachKernelExtensions } from './state-kernel/scope-kernel-extensions.js';
import {
  attachSurfaceExtension,
  __registerDefaultSurfaceChildScopeFactory,
} from './state-kernel/surface.js';
import {
  attachLocalsChannel,
  getLocalsChannel,
  registerScopeLocals,
} from './state-kernel/locals.js';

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

  // WI5 locals channel: head-segment interception happens BEFORE the own
  // snapshot check — a channel hit resolves inside the entry (single segment
  // → entry value / multi segment → entry drill) and never falls through to
  // `readOwn()` or the parent (design §2.3 rule 1).
  const channel = getLocalsChannel(scope);
  if (channel?.hasKey(head)) {
    const resolved = channel.resolve(path);
    // Writable cell roots read through when the drill misses inside the cell:
    // published values may live on an owning ancestor scope (legacy snapshot
    // semantics for schema-pointed state paths).
    if (!(resolved.cellRoot && resolved.value === undefined)) {
      return resolved.value;
    }
  }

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

  // WI5: channel keys answer existence without parent fallthrough.
  const channel = getLocalsChannel(scope);
  if (channel?.hasKey(head)) {
    return channel.exists(path);
  }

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

// WI6 (design §2.6): the default surface child-scope factory is the bare
// `createScopeRef` (kernel-level tests); runtimes register their
// `createChildScope` delegate per runtime id (owned-scope dispose
// bookkeeping) through `__registerSurfaceChildScopeFactory`.
__registerDefaultSurfaceChildScopeFactory((request) =>
  createScopeRef({
    id: request.scopeKey,
    path: `${request.parent.path}.${request.pathSuffix}`,
    parent: request.parent,
    isolate: request.isolate,
    source: request.source,
    initialData: request.patch,
  }),
);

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

  // WI5 locals channel: the exposed store's snapshot view is channel-aware
  // (locals entries stay reachable through `store.getSnapshot()` consumers,
  // e.g. useScopeSelector), while `readOwn()` keeps pure business fields.
  const scopeChannel = () => getLocalsChannel(scope);
  const channelAwareGetSnapshot = () => {
    const snapshot = exposedStore.getSnapshot();
    const channel = scopeChannel();
    return channel ? channel.overlay(snapshot) : snapshot;
  };
  // WI7: the spread wrapper drops the non-enumerable `__kernel__` marker —
  // carry it over so the computed/watch attach resolves the same kernel as the
  // underlying store (no behavior change for non-kernel stores).
  const exposedKernel = (exposedStore as { __kernel__?: unknown }).__kernel__;
  const channelExposedStore: ScopeStore<Record<string, any>> = {
    ...exposedStore,
    getSnapshot: channelAwareGetSnapshot,
    ...(exposedKernel ? { __kernel__: exposedKernel } : {}),
  };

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
    store: channelExposedStore,
    get value() {
      if (disposed) {
        return {};
      }

      const channel = scopeChannel();
      return channel ? channel.overlay(readVisible()) : readVisible();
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

      const channel = scopeChannel();
      return channel ? channel.overlay(readVisible()) : readVisible();
    },
    materializeVisible() {
      if (disposed) {
        return {};
      }

      const channel = scopeChannel();
      return channel ? channel.materialize(materializeVisible()) : materializeVisible();
    },
    update(path, value, meta) {
      if (disposed) {
        return;
      }

      if (path && isDangerousPathHead(path)) {
        return;
      }

      // WI5: readonly locals keys reject writes (§6 risk 4); writable
      // LocalCell roots route their writes through the channel (kept out of
      // the business snapshot and out of merge/replace diffs).
      if (routeLocalsWrite(scope, path, value)) {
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

      const sanitized = sanitizeSnapshot(routeSnapshotWrite(scope, data));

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

      const next = toRecord(sanitizeSnapshot(routeSnapshotWrite(scope, toRecord(data))));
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

  // WI7 (design §2.2/§2.4): the kernel-backed computed/watch extensions are
  // reached through this internal attachment, never through a public export.
  attachKernelExtensions(scope);

  // WI6 (design §2.6): the unified `surface(kind, options)` extension is
  // reached through this internal attachment, never through a public export.
  attachSurfaceExtension(scope);

  // WI5 (design §2.3): the unified locals channel is attached last so the
  // interception/overlay surfaces above are live on every runtime scope.
  attachLocalsChannel(scope);
  (scope as { __registerLocals__?: (locals: Record<string, unknown>) => void }).__registerLocals__ =
    (locals: Record<string, unknown>) => {
      registerScopeLocals(scope, locals);
    };
  Object.defineProperty(scope, '__notifyLocalsWrite__', {
    value: (paths: string[]) => {
      ownStore.setSnapshot(ownStore.getSnapshot(), {
        paths,
        sourceScopeId: input.id,
        kind: 'merge',
        origin: 'native-edit',
      });
    },
    enumerable: false,
    configurable: true,
    writable: true,
  });

  return scope;
}

/**
 * WI5 write routing: walk this scope and its visible ancestors; a readonly
 * locals head rejects the write (throw), a writable cell head routes it.
 * Returns true when the write was fully handled by the channel.
 */
function routeLocalsWrite(scope: ScopeRef, path: string, value: unknown): boolean {
  const head = path ? (path.includes('.') ? path.slice(0, path.indexOf('.')) : path) : '';
  if (!head) {
    return false;
  }
  for (let current: ScopeRef | undefined = scope; current; current = current.isolate ? undefined : current.parent) {
    const channel = getLocalsChannel(current);
    if (!channel?.hasKey(head)) {
      continue;
    }
    const notify = (paths: string[]) => {
      (
        current as ScopeRef & { __notifyLocalsWrite__?: (paths: string[]) => void }
      ).__notifyLocalsWrite__?.(paths);
    };
    if (channel.routeWrite(head, path === head ? '' : path.slice(head.length + 1), value, notify)) {
      return true;
    }
    throw new Error(
      `Cannot write readonly locals "${path}" (design §2.3 rule 1 / §6 risk 4).`,
    );
  }
  return false;
}

/**
 * WI5 whole-snapshot write routing (`merge`/`replace`): writable locals cell
 * roots are routed into their cells (kept out of the business snapshot and
 * out of the diff); readonly locals heads reject the write (§6 risk 4).
 */
function routeSnapshotWrite(scope: ScopeRef, data: Record<string, any>): Record<string, any> {
  let result: Record<string, any> | undefined;
  for (let current: ScopeRef | undefined = scope; current; current = current.isolate ? undefined : current.parent) {
    const channel = getLocalsChannel(current);
    if (!channel) {
      continue;
    }
    for (const key of channel.keys()) {
      if (!Object.prototype.hasOwnProperty.call(data, key)) {
        continue;
      }
      const notify = (paths: string[]) => {
        (
          current as ScopeRef & { __notifyLocalsWrite__?: (paths: string[]) => void }
        ).__notifyLocalsWrite__?.(paths);
      };
      if (channel.routeWrite(key, '', data[key], notify)) {
        result ??= { ...data };
        delete result[key];
        continue;
      }
      throw new Error(
        `Cannot write readonly locals "${key}" (design §2.3 rule 1 / §6 risk 4).`,
      );
    }
  }
  return result ?? data;
}
