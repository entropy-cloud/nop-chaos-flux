/**
 * Stage-A kernel replica — WI11 Decision D1 differential carrier (test-local
 * artifact, NOT production code).
 *
 * Derivation pin: byte-derived from
 * `packages/flux-runtime/src/state-kernel/kernel.ts` @ commit 06f3f751c (the
 * version-pinned WI9 stage-A acceptance evidence; `git diff 06f3f751c HEAD --
 * kernel.ts` is empty, so this is also the current stage-A algorithm).
 *
 * Disclosed deviation from the derivation: the original imported
 * `createStore` from 'zustand/vanilla' for the record map; WI11 Phase 5
 * removes the zustand dependency from flux-runtime, so this replica
 * substitutes an equivalent immutable-swap plain-records store. Observable
 * storage semantics are identical: `records[key]` read, own-property `has`,
 * `Object.is` write-skip, records-object swap per write. All notification
 * machinery (ordered subscription table, Z1/Z3 buckets, collector-based
 * watch/computed, equals pruning) is byte-identical to the derivation.
 *
 * Deviation from the derivation (disclosed): the derivation's module-top
 * `kernelFlushStats` diagnostics const moves inside the factory here (nothing
 * imports it from the replica; module-top mutable state in test files is
 * scanner-flagged). The shared production kernel keeps its own module-top
 * stats for the characterization suites.
 *
 * Replica validity proof: the S-01..S-15 suite runs green against the
 * 'stage-a' backend this module registers (same machinery + same storage
 * semantics), and the cross-backend differential suite compares it against
 * the signal backend on identical operation sequences.
 */
import type { RendererEnv, ScopeChange, ScopeDependencySet } from '@nop-chaos/flux-core';
import { isPlainObject, normalizeRootPaths, reportRuntimeHostIssue } from '@nop-chaos/flux-core';
import { createScopeDependencyCollector } from '@nop-chaos/flux-formula';
import { filterScopeChangeByIgnoredRoots, scopeChangeHitsDependencies } from '../../scope-change.js';
import type { Computed, Equal, LocalCell, StateKernel } from '../kernel-contract.js';
import { registerKernelRecordBackendForTests } from '../kernel.js';

/**
 * Storage shim (see derivation note above): zustand vanilla store replacement
 * with the same `{ records }` snapshot-swap shape the derivation consumed.
 */
function createRecordsStore(): {
  getState(): { records: Record<string, unknown> };
  setState(patch: { records: Record<string, unknown> }): void;
} {
  let state = { records: {} as Record<string, unknown> };
  return {
    getState: () => state,
    setState(patch) {
      state = { ...state, ...patch };
    },
  };
}

/**
 * KernelRecordStorage view over the replica store; registered as the
 * test-level 'stage-a' backend so the shared WI11 kernel machinery runs the
 * pinned stage-A storage in the dual-backend harness.
 */
function createStageARecordStorage(): import('../kernel-signal-backend.js').KernelRecordStorage {
  const store = createRecordsStore();
  return {
    read(key: string): unknown {
      return store.getState().records[key];
    },
    has(key: string): boolean {
      return Object.prototype.hasOwnProperty.call(store.getState().records, key);
    },
    write(key: string, value: unknown): boolean {
      const records = store.getState().records;
      if (Object.is(records[key], value)) {
        return false;
      }
      store.setState({ records: { ...records, [key]: value } });
      return true;
    },
  };
}

// Test-level 'stage-a' backend registration (kernel-internal seam; production
// code never calls this — production default is the signal backend).
registerKernelRecordBackendForTests('stage-a', createStageARecordStorage);

interface SubscriberEntry {
  deps: ScopeDependencySet | undefined;
  /**
   * WI12 internal channel (D-5): per-entry ignore-roots, applied inside the
   * flush loop AFTER candidate collection and BEFORE the entry hit test.
   * Filtering never mutates the shared change and never participates in the
   * Z1/Z3 bucket indexing.
   */
  ignoreRoots?: ReadonlySet<string>;
  active: boolean;
  onFlush: (change: ScopeChange) => void;
  seq: number;
  indexMode: 'none' | 'always' | 'roots';
  roots: readonly string[];
}

interface Tracker {
  collector: ReturnType<typeof createScopeDependencyCollector>;
  computedDeps: Set<ComputedState<unknown>>;
}

interface ComputedState<T> {
  id: number;
  fn: () => T;
  equals: Equal<T>;
  hasValue: boolean;
  value: T;
  dirty: boolean;
  deps: ScopeDependencySet | undefined;
  entry: SubscriberEntry | undefined;
  evaluating: boolean;
  subscribers: Set<() => void>;
  dependents: Set<() => void>;
  ownedComputeds: Set<ComputedState<unknown>>;
}

export function createStageAStateKernel(options?: { env?: RendererEnv }): StateKernel {
  const store = createRecordsStore();
  const subscribers: SubscriberEntry[] = [];
  const rootBuckets = new Map<string, Set<SubscriberEntry>>();
  const alwaysBucket = new Set<SubscriberEntry>();
  const pendingKeys = new Set<string>();
  const trackers: Tracker[] = [];
  // WI13 (Z1/Z3) flush diagnostics (derivation: module-top const; moved
  // inside the factory in the replica because nothing imports it here and
  // module-top mutable state in test files is scanner-flagged).
  const kernelFlushStats = { recheckCalls: 0, lastChangeRevision: 0 };
  let batchDepth = 0;
  let flushing = false;
  let changeSeq = 0;
  let computedSeq = 0;
  let entrySeq = 0;

  function reportIssue(error: unknown): void {
    if (options?.env) {
      reportRuntimeHostIssue({ env: options.env, level: 'error', error });
      return;
    }
    console.error('[state-kernel]', error);
  }

  function runGuarded(listener: () => void): void {
    try {
      listener();
    } catch (error) {
      reportIssue(error);
    }
  }

  function createTracker(): Tracker {
    return { collector: createScopeDependencyCollector(), computedDeps: new Set() };
  }

  function indexEntry(entry: SubscriberEntry): void {
    const deps = entry.deps;
    if (!deps || deps.wildcard) {
      entry.indexMode = 'always';
      entry.roots = [];
      alwaysBucket.add(entry);
      return;
    }
    if (deps.paths.length === 0) {
      entry.indexMode = 'none';
      entry.roots = [];
      return;
    }
    const roots = normalizeRootPaths(deps.paths);
    entry.indexMode = 'roots';
    entry.roots = roots;
    for (const root of roots) {
      const bucket = rootBuckets.get(root);
      if (bucket) {
        bucket.add(entry);
      } else {
        rootBuckets.set(root, new Set([entry]));
      }
    }
  }

  function unindexEntry(entry: SubscriberEntry): void {
    if (entry.indexMode === 'always') {
      alwaysBucket.delete(entry);
    } else if (entry.indexMode === 'roots') {
      for (const root of entry.roots) {
        const bucket = rootBuckets.get(root);
        if (bucket) {
          bucket.delete(entry);
          if (bucket.size === 0) {
            rootBuckets.delete(root);
          }
        }
      }
    }
    entry.indexMode = 'none';
    entry.roots = [];
  }

  function setEntryDeps(entry: SubscriberEntry, deps: ScopeDependencySet | undefined): void {
    if (entry.deps === deps) {
      return;
    }
    unindexEntry(entry);
    entry.deps = deps;
    indexEntry(entry);
  }

  function buildDependencySet(deps: readonly string[] | undefined): ScopeDependencySet | undefined {
    if (!deps) {
      return undefined;
    }
    if (deps.length === 0) {
      return { paths: [], wildcard: false, broadAccess: false };
    }
    const wildcard = deps.includes('*');
    return {
      paths: wildcard ? ['*'] : [...deps],
      wildcard,
      broadAccess: wildcard,
    };
  }

  function recordRead(key: string): void {
    const tracker = trackers[trackers.length - 1];
    if (!tracker) {
      return;
    }
    if (key === '*') {
      tracker.collector.collector.recordWildcard();
    } else {
      tracker.collector.collector.recordPath(key);
    }
  }

  function writeRecord(key: string, value: unknown, changePaths?: readonly string[]): void {
    if (trackers.length > 0) {
      reportIssue(
        new Error('state write inside a watch/computed evaluation was ignored (design §2.1 semantics 5)'),
      );
      return;
    }
    const records = store.getState().records;
    if (Object.is(records[key], value)) {
      return;
    }
    store.setState({ records: { ...records, [key]: value } });
    if (changePaths && changePaths.length > 0) {
      for (const path of changePaths) {
        pendingKeys.add(path);
      }
    } else {
      pendingKeys.add(key);
    }
    if (batchDepth === 0 && !flushing) {
      flush();
    }
  }

  function flush(): void {
    flushing = true;
    try {
      while (pendingKeys.size > 0) {
        const keys = Array.from(pendingKeys);
        pendingKeys.clear();
        const change: ScopeChange = { paths: keys, kind: 'update', revision: ++changeSeq };
        kernelFlushStats.lastChangeRevision = change.revision ?? 0;
        // Z3: per-change candidate/recheck materialization; cascade writes re-materialize as new changes.
        const candidates = collectCandidates(change);
        for (const entry of candidates) {
          if (!entry.active) {
            continue;
          }
          kernelFlushStats.recheckCalls += 1;
          // D-5: per-entry pre-notify candidate filtering. Applied after
          // candidate collection, before the hit test; the shared change is
          // never mutated (the filter produces a local copy when it trims).
          const entryChange: ScopeChange | undefined = entry.ignoreRoots
            ? filterScopeChangeByIgnoredRoots(change, [...entry.ignoreRoots])
            : change;
          if (!entryChange) {
            continue;
          }
          if (!scopeChangeHitsDependencies(entryChange, entry.deps)) {
            continue;
          }
          const notifiedChange = entryChange;
          runGuarded(() => entry.onFlush(notifiedChange));
        }
      }
    } finally {
      flushing = false;
    }
  }

  function collectCandidates(change: ScopeChange): SubscriberEntry[] {
    const changeRoots = normalizeRootPaths(change.paths);
    if (changeRoots.length === 0 || changeRoots.includes('*')) {
      return [...subscribers];
    }
    const candidates = new Set<SubscriberEntry>(alwaysBucket);
    for (const root of changeRoots) {
      const bucket = rootBuckets.get(root);
      if (bucket) {
        for (const entry of bucket) {
          candidates.add(entry);
        }
      }
    }
    const ordered = Array.from(candidates);
    ordered.sort((a, b) => a.seq - b.seq);
    return ordered;
  }

  function removeEntry(entry: SubscriberEntry): void {
    if (!entry.active) {
      return;
    }
    entry.active = false;
    const index = subscribers.indexOf(entry);
    if (index >= 0) {
      subscribers.splice(index, 1);
    }
    unindexEntry(entry);
  }

  function ensureComputedEntry(state: ComputedState<unknown>): void {
    if (state.entry) {
      return;
    }
    if (!state.hasValue || !state.deps) {
      recomputeComputed(state);
    }
    const entry: SubscriberEntry = {
      deps: state.deps,
      active: true,
      onFlush: () => invalidateComputed(state),
      seq: ++entrySeq,
      indexMode: 'none',
      roots: [],
    };
    state.entry = entry;
    indexEntry(entry);
    subscribers.push(entry);
  }

  function recomputeComputed<T>(state: ComputedState<T>): void {
    if (state.evaluating) {
      throw new Error(
        `[state-kernel] computed cycle detected: re-entrant evaluation of computed #${state.id}`,
      );
    }
    state.evaluating = true;
    const tracker = createTracker();
    trackers.push(tracker);
    let next: T;
    try {
      next = state.fn();
    } finally {
      trackers.pop();
      state.evaluating = false;
    }
    const deps = tracker.collector.finalize();
    syncTrackerComputeds(tracker, state as ComputedState<unknown>, () => invalidateComputed(state));
    state.deps = deps;
    if (state.entry) {
      setEntryDeps(state.entry, deps);
    }
    state.dirty = false;
    if (state.hasValue && state.equals(next, state.value)) {
      return;
    }
    state.value = next;
    state.hasValue = true;
  }

  function syncTrackerComputeds(
    tracker: Tracker,
    owner: ComputedState<unknown>,
    invalidate: () => void,
  ): void {
    const previous = owner.ownedComputeds;
    for (const dep of previous) {
      if (!tracker.computedDeps.has(dep)) {
        dep.dependents.delete(invalidate);
      }
    }
    for (const dep of tracker.computedDeps) {
      ensureComputedEntry(dep);
      dep.dependents.add(invalidate);
    }
    owner.ownedComputeds = new Set(tracker.computedDeps);
  }

  function invalidateComputed<T>(state: ComputedState<T>): void {
    const before = state.value;
    const hadValue = state.hasValue;
    state.dirty = true;
    recomputeComputed(state);
    if (hadValue !== state.hasValue || !Object.is(before, state.value)) {
      notifyComputed(state);
    }
  }

  function notifyComputed<T>(state: ComputedState<T>): void {
    for (const listener of [...state.subscribers]) {
      runGuarded(listener);
    }
    for (const dependent of [...state.dependents]) {
      runGuarded(dependent);
    }
  }

  function createComputed<T>(fn: () => T, equals: Equal<T>): Computed<T> {
    const id = ++computedSeq;
    const state: ComputedState<T> = {
      id,
      fn,
      equals,
      hasValue: false,
      value: undefined as T,
      dirty: true,
      deps: undefined,
      entry: undefined,
      evaluating: false,
      subscribers: new Set(),
      dependents: new Set(),
      ownedComputeds: new Set<ComputedState<unknown>>(),
    };

    function get(): T {
      const tracker = trackers[trackers.length - 1];
      if (tracker) {
        tracker.computedDeps.add(state as ComputedState<unknown>);
      }
      const needsEvaluation =
        !state.hasValue || state.dirty || state.entry === undefined || pendingKeys.size > 0;
      if (needsEvaluation) {
        recomputeComputed(state);
      }
      return state.value;
    }

    return {
      get,
      subscribe(listener: () => void) {
        ensureComputedEntry(state as ComputedState<unknown>);
        state.subscribers.add(listener);
        return () => {
          state.subscribers.delete(listener);
          if (
            state.subscribers.size === 0 &&
            state.dependents.size === 0 &&
            state.entry
          ) {
            removeEntry(state.entry);
            state.entry = undefined;
            state.dirty = true;
          }
        };
      },
      get dependencies(): readonly string[] {
        return state.deps ? state.deps.paths : [];
      },
    };
  }

  // WI12 (D-5) internal registration channel. `StateKernel.subscribeDeps` is
  // the frozen public signature; it is now a thin wrapper over this internal
  // entry factory. The change-delivering variant (`subscribeChange`) backs the
  // scope-attached subscription entry (`scope-subscribe-deps.ts`) for
  // subscription consumers that need the change object and entry-level
  // ignore-roots; its entries are wildcard candidates (deps undefined) because
  // scope-store-mediated changes are snapshot/lastChange-keyed at kernel
  // level, so business-path hit testing stays in the state-kernel-internal
  // subscriber module.
  function registerEntry(spec: {
    deps: ScopeDependencySet | undefined;
    ignoreRoots?: ReadonlySet<string>;
    onFlush: (change: ScopeChange) => void;
  }): () => void {
    const entry: SubscriberEntry = {
      deps: spec.deps,
      ...(spec.ignoreRoots ? { ignoreRoots: spec.ignoreRoots } : {}),
      active: true,
      onFlush: spec.onFlush,
      seq: ++entrySeq,
      indexMode: 'none',
      roots: [],
    };
    indexEntry(entry);
    subscribers.push(entry);
    return () => {
      removeEntry(entry);
    };
  }

  const kernel: StateKernel = {
    get<T>(key: string): T {
      recordRead(key);
      return store.getState().records[key] as T;
    },
    has(key: string): boolean {
      return Object.prototype.hasOwnProperty.call(store.getState().records, key);
    },
    set<T>(key: string, value: T): void {
      writeRecord(key, value);
    },
    update(key: string, patch: Record<string, unknown>): void {
      const current = store.getState().records[key];
      const base = isPlainObject(current) ? (current as Record<string, unknown>) : {};
      writeRecord(key, { ...base, ...patch });
    },
    batch(fn: () => void): void {
      batchDepth += 1;
      try {
        fn();
      } finally {
        batchDepth -= 1;
        if (batchDepth === 0 && !flushing) {
          flush();
        }
      }
    },
    subscribeDeps(deps: readonly string[] | undefined, listener: () => void): () => void {
      // Frozen WI1 signature; thin wrapper over the internal entry channel
      // (D-5). `onFlush: () => listener()` wiring is preserved verbatim.
      return registerEntry({
        deps: buildDependencySet(deps),
        onFlush: () => listener(),
      });
    },
    watch<T>(fn: () => T, listener: (next: T, prev: T) => void, equals: Equal<T> = Object.is): () => void {
      let hasPrev = false;
      let prev: T;
      let ownedComputeds = new Set<ComputedState<unknown>>();
      const entry: SubscriberEntry = {
        deps: undefined,
        active: true,
        onFlush: () => rerun(),
        seq: ++entrySeq,
        indexMode: 'none',
        roots: [],
      };

      function evaluate(): { value: T; deps: ScopeDependencySet } {
        const tracker = createTracker();
        trackers.push(tracker);
        let value: T;
        try {
          value = fn();
        } finally {
          trackers.pop();
        }
        const deps = tracker.collector.finalize();
        for (const dep of ownedComputeds) {
          if (!tracker.computedDeps.has(dep)) {
            dep.dependents.delete(rerun);
          }
        }
        for (const dep of tracker.computedDeps) {
          ensureComputedEntry(dep);
          dep.dependents.add(rerun);
        }
        ownedComputeds = new Set(tracker.computedDeps);
        return { value, deps };
      }

      function rerun(): void {
        const { value, deps } = evaluate();
        setEntryDeps(entry, deps);
        if (hasPrev && equals(value, prev)) {
          return;
        }
        const old = prev;
        prev = value;
        hasPrev = true;
        runGuarded(() => listener(value, old));
      }

      const first = evaluate();
      prev = first.value;
      hasPrev = true;
      setEntryDeps(entry, first.deps);
      subscribers.push(entry);
      return () => {
        for (const dep of ownedComputeds) {
          dep.dependents.delete(rerun);
        }
        removeEntry(entry);
      };
    },
    computed<T>(fn: () => T, equals: Equal<T> = Object.is): Computed<T> {
      return createComputed(fn, equals);
    },
    local<T>(initial: T): LocalCell<T> {
      let value = initial;
      const listeners = new Set<() => void>();
      return {
        get: () => value,
        set(next: T): void {
          if (Object.is(next, value)) {
            return;
          }
          value = next;
          for (const listener of [...listeners]) {
            runGuarded(listener);
          }
        },
        subscribe(listener: () => void): () => void {
          listeners.add(listener);
          return () => {
            listeners.delete(listener);
          };
        },
      };
    },
  };

  // WI12 internal change-delivering channel (kernel-contract
  // KernelInternalChangeChannel). Non-enumerable: never part of the public
  // StateKernel surface, reached only by the state-kernel-internal subscriber
  // module via `store.__kernel__`.
  Object.defineProperty(kernel, '__subscribeChange__', {
    value: (spec: {
      // FW-1: static deps → root-bucket indexed (same semantics as the signal
      // kernel; the differential test locks equivalence).
      deps?: ScopeDependencySet;
      ignoreRoots?: readonly string[] | Set<string>;
      onFlush: (change: ScopeChange) => void;
    }): (() => void) =>
      registerEntry({
        deps: spec.deps,
        ignoreRoots:
          spec.ignoreRoots instanceof Set
            ? spec.ignoreRoots
            : spec.ignoreRoots && spec.ignoreRoots.length > 0
              ? new Set(normalizeRootPaths(spec.ignoreRoots))
              : undefined,
        onFlush: (change) => spec.onFlush(change),
      }),
    enumerable: false,
  });

  // FW-1 annotated-record write face — mirrors the signal kernel so the
  // differential test keeps both backends behaviorally identical.
  Object.defineProperty(kernel, '__writeRecord__', {
    value: (key: string, value: unknown, changePaths: readonly string[]): void => {
      writeRecord(key, value, changePaths);
    },
    enumerable: false,
  });

  return kernel;
}
