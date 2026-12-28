/**
 * Internal kernel data structures (file-size gate extraction from
 * `kernel.ts`): the subscriber entry shape, the watch/computed tracker state,
 * and the PF-03 dependency content key. INTERNAL to the state-kernel module —
 * never exported from a barrel.
 */
import type { ScopeChange, ScopeDependencySet } from '@nop-chaos/flux-core';
import type { Equal } from './kernel-contract.js';
import { createScopeDependencyCollector } from '@nop-chaos/flux-formula';

export interface SubscriberEntry {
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
export interface Tracker {
  collector: ReturnType<typeof createScopeDependencyCollector>;
  computedDeps: Set<ComputedState<unknown>>;
}

export interface ComputedState<T> {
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

export { depsContentKey };
