import type { RendererEnv, ScopeChange, ScopeDependencySet } from '@nop-chaos/flux-core';
import {
  isPlainObject,
  normalizeRootPaths,
  reportRuntimeHostIssue,
  toDependencySetWildcardTail,
} from '@nop-chaos/flux-core';
import { createScopeDependencyCollector } from '@nop-chaos/flux-formula';
import { filterScopeChangeByIgnoredRoots, scopeChangeHitsDependencies } from '../scope-change.js';
import { createSignalRecordStorage } from './kernel-signal-backend.js';
import type { KernelRecordStorage } from './kernel-signal-backend.js';
import type { Computed, Equal, LocalCell, StateKernel } from './kernel-contract.js';
import {
  createKernelDiagnosticsFacility,
  isKernelFormulaEvalCountersEnabled,
  setKernelFormulaEvalCountersEnabled,
} from './kernel-diagnostics.js';

// FW-13 ③ explicit module-level gate (re-exported for test/diagnostic consumers).
export { setKernelFormulaEvalCountersEnabled, isKernelFormulaEvalCountersEnabled };

/**
 * WI11 backend seam (test-level only — NOT part of the frozen
 * `kernel-contract.ts` surface, never exported from a barrel). `'stage-a'`
 * is the Phase-A record storage, registered ONLY by the test-local replica
 * (`__tests__/stage-a-kernel-replica.ts`, Decision D1) — production `src/`
 * carries zero stage-A implementation; `'signal'` is the Phase-B
 * alien-signals `ScopeSignalRegistry` storage. Production default is
 * governed by `DEFAULT_BACKEND`.
 */
type KernelBackendId = 'signal' | 'stage-a';

type RecordStorageFactory = () => KernelRecordStorage;

const backendFactories = new Map<KernelBackendId, RecordStorageFactory>([
  ['signal', createSignalRecordStorage],
]);

/**
 * INTERNAL test-local backend registration (WI11 D1 differential carrier).
 * Not exported from any barrel; consumed only by
 * `__tests__/stage-a-kernel-replica.ts` once the stage-A storage leaves
 * `src/` (Phase 5 zustand removal). Production code never calls this.
 */
export function registerKernelRecordBackendForTests(
  id: Exclude<KernelBackendId, 'signal'>,
  factory: () => KernelRecordStorage,
): void {
  backendFactories.set(id, factory);
}

// WI11 Phase 3: production default is the signal backend (alien-signals
// ScopeSignalRegistry storage); 'stage-a' remains a test-level option.
const DEFAULT_BACKEND: KernelBackendId = 'signal';

interface SubscriberEntry {
  deps: ScopeDependencySet | undefined;
  /**
   * PF-03 (plan 2026-12-26-code-health-wave-2): normalized content key of
   * `deps`. `watch`/`computed` reruns finalize a fresh deps object every run,
   * so the `entry.deps === deps` identity fast path never fires; content-equal
   * reruns update `entry.deps` but skip the unindex/reindex roundtrip (the
   * index output is a pure function of this key).
   */
  depsKey?: string;
  /**
   * WI12 internal channel (D-5): per-entry ignore-roots, applied inside the
   * flush loop AFTER candidate collection and BEFORE the entry hit test.
   * PF-02: the Set holds registration-normalized root segments, so the flush
   * filter consumes it directly (no per-call array/Set roundtrip). Filtering
   * never mutates the shared change and never participates in the Z1/Z3
   * bucket indexing.
   */
  ignoreRoots?: Set<string>;
  active: boolean;
  onFlush: (change: ScopeChange) => void;
  seq: number;
  indexMode: 'none' | 'always' | 'roots';
  roots: readonly string[];
  /**
   * WI6 signal-graph track: when the backend provides `subscribeRoots`,
   * kernel-managed `watch`/`computed` entries carry an armed alien-signals
   * dependency edge. The edge only DECIDES invalidation (dirty flag);
   * notification order, cascade BFS and equals pruning stay on the kernel's
   * ordered subscription table (§2.1 semantics 6). Entries without an edge
   * (stage-A backend, wildcard/empty deps, `subscribeDeps` entries) keep the
   * pure collector-track behavior.
   */
  graph?: { dirty: boolean; roots: readonly string[]; dispose: () => void };
}

// WI13 (Z1/Z3) flush diagnostics for equivalence tests and micro-benchmarks.
export const kernelFlushStats = { recheckCalls: 0, lastChangeRevision: 0 };

/**
 * PF-03: content identity for dependency sets. Flags go first at a fixed
 * position so the encoding is unambiguous; `\u0000` never appears in real
 * scope paths. `undefined` deps get a dedicated key (wildcard-conservative
 * entries are indexed as 'always', distinct from any defined set).
 */
function depsContentKey(deps: ScopeDependencySet | undefined): string {
  if (!deps) {
    return 'u';
  }
  return `${deps.wildcard ? 1 : 0}\u0000${deps.broadAccess ? 1 : 0}\u0000${deps.paths.join('\u0000')}`;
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

export function createStateKernel(options?: { env?: RendererEnv; backend?: KernelBackendId }): StateKernel {
  const storage = (backendFactories.get(options?.backend ?? DEFAULT_BACKEND) ?? (() => {
    throw new Error(
      `[state-kernel] unknown backend "${String(options?.backend)}"; test-local backends must be registered via registerKernelRecordBackendForTests (see __tests__/stage-a-kernel-replica.ts)`,
    );
  }))();
  const subscribers: SubscriberEntry[] = [];
  const rootBuckets = new Map<string, Set<SubscriberEntry>>();
  const alwaysBucket = new Set<SubscriberEntry>();
  const pendingKeys = new Set<string>();
  const trackers: Tracker[] = [];
  let batchDepth = 0;
  let flushing = false;
  let changeSeq = 0;
  let computedSeq = 0;
  let entrySeq = 0;
  let edgeFirings = 0;
  // FW-13 diagnostics facility (see kernel-diagnostics.ts): read-only /
  // pure-counting bypasses for ① real read edges, ② per-path fanout,
  // ③ per-node formula-eval counts. Never changes candidate/notification
  // sets (red line 3 self-check).
  const diagnostics = createKernelDiagnosticsFacility({ subscribers, storage, edgeFirings: () => edgeFirings });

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
    const depsKey = depsContentKey(deps);
    if (entry.depsKey !== undefined && entry.depsKey === depsKey) {
      entry.deps = deps;
      return;
    }
    unindexEntry(entry);
    entry.deps = deps;
    entry.depsKey = depsKey;
    indexEntry(entry);
    armGraphEdge(entry, deps);
  }

  function armGraphEdge(entry: SubscriberEntry, deps: ScopeDependencySet | undefined): void {
    entry.graph?.dispose();
    entry.graph = undefined;
    const subscribeRoots = storage.subscribeRoots;
    if (!subscribeRoots || !deps || deps.wildcard || deps.paths.length === 0) {
      return;
    }
    const roots = [...deps.paths];
    const graph: SubscriberEntry['graph'] = { dirty: false, roots, dispose: () => {} };
    graph.dispose = subscribeRoots(roots, () => {
      graph.dirty = true;
      edgeFirings += 1;
    });
    entry.graph = graph;
  }

  function buildDependencySet(deps: readonly string[] | undefined): ScopeDependencySet | undefined {
    if (!deps) {
      return undefined;
    }
    if (deps.length === 0) {
      return { paths: [], wildcard: false, broadAccess: false };
    }
    const wildcard = deps.includes('*');
    return toDependencySetWildcardTail([...deps], wildcard);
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

  function writeRecord(key: string, value: unknown): void {
    if (trackers.length > 0) {
      reportIssue(
        new Error('state write inside a watch/computed evaluation was ignored (design §2.1 semantics 5)'),
      );
      return;
    }
    if (storage.write(key, value)) {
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
        let changeRechecks = 0;
        let changeHits = 0;
        for (const entry of candidates) {
          if (!entry.active) {
            continue;
          }
          // WI6 signal-graph track: for entries with an armed dependency
          // edge, the edge decides invalidation. The kernel recheck below
          // stays as the locked verification face (identical predicate for
          // collector-produced root deps), so hit sets and notification
          // order are byte-identical to the collector track.
          if (entry.graph) {
            if (!entry.graph.dirty) {
              continue;
            }
            entry.graph.dirty = false;
          }
          kernelFlushStats.recheckCalls += 1;
          changeRechecks += 1;
          // D-5: per-entry pre-notify candidate filtering. Applied after
          // candidate collection, before the hit test; the shared change is
          // never mutated (the filter produces a local copy when it trims).
          // PF-02: ignoreRoots are normalized + Set-ized once at registration
          // (see __subscribeChange__), so the flush passes the entry's Set
          // directly — the per entry × change Set→array→Set roundtrip is gone.
          const entryChange: ScopeChange | undefined = entry.ignoreRoots
            ? filterScopeChangeByIgnoredRoots(change, entry.ignoreRoots)
            : change;
          if (!entryChange) {
            continue;
          }
          if (!scopeChangeHitsDependencies(entryChange, entry.deps)) {
            continue;
          }
          const notifiedChange = entryChange;
          changeHits += 1;
          runGuarded(() => entry.onFlush(notifiedChange));
        }
        diagnostics.recordFlush(change, candidates.length, changeRechecks, changeHits);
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
    entry.graph?.dispose();
    entry.graph = undefined;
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
    armGraphEdge(entry, state.deps);
    subscribers.push(entry);
  }

  function recomputeComputed<T>(state: ComputedState<T>): void {
    if (state.evaluating) {
      throw new Error(
        `[state-kernel] computed cycle detected: re-entrant evaluation of computed #${state.id}`,
      );
    }
    state.evaluating = true;
    // FW-13 ③ pure-counting bypass (gated inside the facility: production
    // default cost is one boolean check, zero counters when off).
    diagnostics.recordFormulaEval(state.id);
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
    syncOwnedComputeds(tracker, state as ComputedState<unknown>, () => invalidateComputed(state));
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

  /**
   * SD-05 (plan 2026-12-26-code-health-wave-2): single owned-computeds sync
   * for `computed` recompute and `watch` rerun — prune dropped deps, attach
   * new deps (with their kernel entries), then replace the owner's set. The
   * owner only needs the `ownedComputeds` slot (the `watch` closure keeps it
   * in a holder; `ComputedState` already carries it).
   */
  function syncOwnedComputeds(
    tracker: Tracker,
    owner: { ownedComputeds: Set<ComputedState<unknown>> },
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
    ignoreRoots?: Set<string>;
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
      return storage.read(key) as T;
    },
    has(key: string): boolean {
      return storage.has(key);
    },
    set<T>(key: string, value: T): void {
      writeRecord(key, value);
    },
    update(key: string, patch: Record<string, unknown>): void {
      const current = storage.read(key);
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
      const owner = { ownedComputeds: new Set<ComputedState<unknown>>() };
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
        syncOwnedComputeds(tracker, owner, rerun);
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
        for (const dep of owner.ownedComputeds) {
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
      ignoreRoots?: readonly string[] | Set<string>;
      onFlush: (change: ScopeChange) => void;
    }): (() => void) =>
      registerEntry({
        deps: undefined,
        // PF-02: normalize + Set-ize once here (both array and Set inputs) so
        // the flush-level filter receives a root-segment Set directly — the
        // per entry × change `[...set]` → `new Set(normalizeRootPaths(...))`
        // roundtrip is gone and matching stays byte-identical.
        ignoreRoots:
          spec.ignoreRoots instanceof Set
            ? spec.ignoreRoots.size > 0
              ? new Set(normalizeRootPaths([...spec.ignoreRoots]))
              : undefined
            : spec.ignoreRoots && spec.ignoreRoots.length > 0
              ? new Set(normalizeRootPaths(spec.ignoreRoots))
              : undefined,
        onFlush: (change) => spec.onFlush(change),
      }),
    enumerable: false,
  });

  // FW-13 ①②③ + WI6 non-enumerable diagnostic faces.
  diagnostics.attach(kernel);

  return kernel;
}
