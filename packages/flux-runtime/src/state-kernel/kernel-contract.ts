/**
 * State-kernel contract types (WI1 contract freeze).
 *
 * Types only — zero runtime code. Normative semantics live in
 * `docs/architecture/state-management-kernel.md` §2.1–§2.6; every interface
 * below carries the section reference it encodes. This module is an
 * **internal contract of `@nop-chaos/flux-runtime`** for the WI2 kernel
 * adapter implementation (and the Phase-B signal implementation): it is NOT
 * exported from the package barrel and must not be promoted into
 * `flux-core` public exports without an explicit ask-first decision.
 */
import type { ScopeChange, ScopeDependencySet } from '@nop-chaos/flux-core';
import type { ScopeRef } from '@nop-chaos/flux-core';

/**
 * Equality predicate used for value-change pruning (design §2.1 semantics 4).
 *
 * When `equals(next, prev)` returns `true` for a `watch` re-evaluation or a
 * `computed` re-computation, the new value is NOT propagated downstream
 * (listeners are not invoked, subscribers are not notified). The kernel-level
 * default is `Object.is`; callers that need structural stability (e.g. props /
 * meta objects that must stay referentially stable across re-renders) pass an
 * explicit equals such as `shallowEqual`. Both the zustand (Phase A) and the
 * signal (Phase B) implementations must produce identical pruning decisions
 * for the same `equals`.
 */
export type Equal<T> = (a: T, b: T) => boolean;

/**
 * Kernel key space (design §2.1 — 键空间 row).
 *
 * The kernel is addressed by path keys that match the existing scope path
 * addressing (root-normalized or exact paths; the concrete granularity is an
 * implementation decision of the kernel, invisible to callers). The default
 * type parameter is `string`; implementations may narrow `K` to a union of
 * literal path keys without changing the contract shape.
 */
export type KernelKey<K extends string = string> = K;

/**
 * WI12 internal registration channel (plan 2026-12-24-0500-1, Decision D-5).
 *
 * Exposed by the kernel implementation as a NON-ENUMERABLE
 * `__subscribeChange__` member. INTERNAL to `@nop-chaos/flux-runtime`
 * `state-kernel/`: never part of the public {@link StateKernel} surface, never
 * exported from a package barrel. The frozen
 * `StateKernel.subscribeDeps(deps, listener)` signature is untouched — it is a
 * thin wrapper over the same internal entry factory.
 *
 * Entry semantics (D-5 as superseded by FW-1, plan
 * docs/plans/2026-12-28-fw1-store-channel-deps-index-plan.md — explicit
 * supersession of the WI12 clause "entries register as wildcard candidates;
 * business-path hit testing stays in the subscriber module"):
 * - `deps: undefined` entries (wildcard by design: source-registry
 *   diagnostics-before-hit ordering, node-resolution fallback OR gate,
 *   dynamic-deps consumers) still register as wildcard candidates in the
 *   conservative alwaysBucket — red line 4 (fallback not weakened) is
 *   unchanged;
 * - entries carrying a static, non-wildcard `deps` set are root-bucket
 *   indexed and the dependency hit test runs inside the kernel flush loop
 *   against the flush change. Per-store-class hit-test change ruling (FW-1
 *   Phase 2): for the kernel scope store class the business change paths are
 *   registered into the flush change (`__writeRecord__` annotated write in
 *   kernel-scope-store.ts), so the flush change and `getLastChange()`
 *   predicates coincide and the flush-change predicate is the entry
 *   predicate. The kernel-internal subscriber module (`scope-subscribe-deps.ts`)
 *   keeps delivery-only duties (business-change object + ignoreRoots-filtered
 *   copy) for indexed entries and the full filter/hit-test path for wildcard
 *   entries;
 * - per-entry `ignoreRoots` is applied inside the flush loop AFTER candidate
 *   collection and BEFORE the entry hit test (pre-notify candidate filtering);
 *   it does not participate in bucket indexing and never mutates the shared
 *   change object;
 * - notification timing/order/synchrony are exactly the wildcard
 *   subscription semantics the legacy `store.subscribe` consumers relied on.
 */
export interface KernelInternalChangeChannel {
  /**
   * Register a change-delivering subscriber entry. Returns an unsubscribe
   * function that cuts only this entry.
   */
  (spec: {
    /**
     * FW-1: static dependency set for the entry. `undefined` (or a
     * wildcard/empty set) keeps the conservative alwaysBucket registration.
     */
    deps?: ScopeDependencySet;
    /** Roots filtered out of the change for this entry before notification. */
    ignoreRoots?: readonly string[] | Set<string>;
    /** Called synchronously inside the flush loop with the (filtered) change. */
    onFlush: (change: ScopeChange) => void;
  }): () => void;
}

/**
 * Minimal state kernel contract (design §2.1).
 *
 * Five concepts only: get/set (+update), batch, subscribeDeps, watch,
 * computed, plus writable local cells. zustand (Phase A) and signals
 * (Phase B) are two interchangeable implementations; consumers program
 * against this interface only. Phase-A implementation note: it must NOT
 * build a dependency graph / topological order / pruning machinery —
 * only "record deps + hit filtering + equality comparison" (§2.1).
 */
export interface StateKernel<K extends string = string> {
  /**
   * Non-reactive read for command/event paths (§2.1). Reactive reads must go
   * through `watch`/`computed` or `subscribeDeps` — never a bare `get`
   * inside a reactive context expecting invalidation.
   */
  get<T>(key: KernelKey<K>): T;
  /** Existence check, synchronous (§2.1). */
  has(key: KernelKey<K>): boolean;
  /**
   * Synchronous single-point write (§2.1 semantics 1). Listeners are
   * notified synchronously unless inside `batch`; inside a `batch` the
   * notification is deferred to the end of the batch and each affected
   * listener fires exactly once.
   */
  set<T>(key: KernelKey<K>, value: T): void;
  /**
   * Shallow patch write into the record stored at `key` (§2.1). Equivalent
   * to `set(key, { ...current, ...patch })` at contract level.
   */
  update(key: KernelKey<K>, patch: Record<string, unknown>): void;
  /**
   * Batches writes: no notification during `fn`; on normal return, every
   * affected listener is notified exactly once, in subscription-registration
   * order (§2.1 semantics 1 and 6). Nested batches collapse into the
   * outermost batch boundary.
   */
  batch(fn: () => void): void;
  /**
   * Dependency-exact subscription (§2.1 semantics 2). Tri-state `deps`:
   * - `undefined` → unknown dependencies → conservative wildcard
   *   subscription (matches legacy `scopeChangeHitsDependencies(change,
   *   undefined) === true`);
   * - `[]` → matches no write (effectively no notifications);
   * - `['*']` → explicit wildcard subscription.
   * Returns an unsubscribe function; disposal must not affect other
   * subscribers.
   */
  subscribeDeps(deps: readonly KernelKey<K>[] | undefined, listener: () => void): () => void;
  /**
   * Auto dependency collection (§2.1 semantics 3). First evaluation of `fn`
   * records every kernel `get()` it performs; on a change to any recorded
   * dependency, `fn` re-runs and `listener(next, prev)` fires only when
   * `equals(next, prev)` is `false` (default `Object.is`). The dependency
   * set is dynamic: conditional branches re-collect on each re-run.
   */
  watch<T>(
    fn: () => T,
    listener: (next: T, prev: T) => void,
    equals?: Equal<T>,
  ): () => void;
  /**
   * Derived value with equality pruning (§2.1 semantics 4, §2.4). Lazy:
   * evaluated on first `get()`/`subscribe`. Upstream writes mark it dirty;
   * the next read re-evaluates. Equal values do not propagate downstream.
   * Self-reentry during evaluation fails fast (cycle detection).
   */
  computed<T>(fn: () => T, equals?: Equal<T>): Computed<T>;
  /**
   * Writable local state cell (§2.1, §2.3 rule 2). Does not participate in
   * the business snapshot (`readOwn()`), `merge`, or `replace` diffs.
   */
  local<T>(initial: T): LocalCell<T>;
}

/**
 * Writable local state unit (design §2.1 `LocalCell`, §2.3 rule 2).
 *
 * Lives outside the business snapshot: `scope.local(...)` cells back
 * schema-visible local state (`$_crud.*`, `$_picker.*`) without polluting
 * `readOwn()` or participating in merge/replace diffing.
 */
export interface LocalCell<T> {
  /** Current value (non-reactive read). */
  get(): T;
  /** Synchronous write; notifies `subscribe` listeners per §2.1 semantics 1. */
  set(value: T): void;
  /** Change subscription; returns an unsubscribe function. */
  subscribe(listener: () => void): () => void;
}

/**
 * Derived value handle (design §2.1 `Computed`, §2.4 DerivedCell).
 *
 * Lazy + dirty-flagged + equality-pruned. `get()` is cheap when clean and
 * re-evaluates `fn` when dirty. `dependencies` is diagnostics/test surface
 * only (path keys read during the last evaluation).
 */
export interface Computed<T> {
  /** Current derived value; lazily re-evaluated when dirty. */
  get(): T;
  /** Invalidation subscription; returns an unsubscribe function. */
  subscribe(listener: () => void): () => void;
  /** Path keys read during the last evaluation (diagnostics / tests). */
  readonly dependencies: readonly string[];
}

/**
 * Surface options (design §2.6).
 *
 * Unifies the imperative (`openDialog`/`openDrawer`) and declarative surface
 * creation into one `scope.surface(kind, options)` call: `data` seeds the
 * initial scope patch, `params` becomes the read-only `$surface.params`
 * locals entry, and `isolate` keeps the legacy cut-the-parent-chain behavior
 * (default `false`; only `args.isolate: true` sets it).
 */
export interface SurfaceOptions {
  /** Initial data patch applied to the new surface scope (legacy `data`). */
  data?: Record<string, unknown>;
  /** Read-only params exposed as `$surface.params` locals (legacy `params`). */
  params?: Record<string, unknown>;
  /** Cut the parent visible chain (legacy `args.isolate`); default `false`. */
  isolate?: boolean;
}

/**
 * Internal extension of {@link ScopeRef} with kernel-backed primitives.
 *
 * **INTERNAL EXTENSION CONTRACT — NOT a new public `ScopeRef` API** (design
 * §2.2 attribution paragraph). The `local`/`computed`/`surface`/`watch`
 * members are attached to scope objects by the `state-kernel/` module in
 * `flux-runtime`; they must never be added to the public `ScopeRef`
 * interface in `flux-core` nor exported from any package barrel. Callers
 * (renderers/hooks) access them through this internal type only. Promoting
 * any member into the public `ScopeRef` is an ask-first public-export
 * change.
 *
 * The public-method half mirrors `ScopeRef` (get/has/readOwn/readVisible/
 * materializeVisible/update/merge/replace) so the kernel adapter can
 * implement the full scope surface in one place; the existing `ScopeRef`
 * contract in `flux-core` is NOT modified by this freeze (WI1).
 */
export interface ScopeView extends ScopeRef {
  /** Writable local cell (§2.3 rule 2); see {@link LocalCell}. */
  local<T>(initial: T): LocalCell<T>;
  /** Derived value on this scope (§2.4); see {@link Computed}. */
  computed<T>(fn: () => T, equals?: Equal<T>): Computed<T>;
  /** Surface child scope (§2.6); see {@link SurfaceOptions}. */
  surface(kind: 'dialog' | 'drawer' | 'sheet', options?: SurfaceOptions): ScopeRef;
  /** Auto-dependency watch (§2.1 semantics 3); see {@link StateKernel.watch}. */
  watch<T>(
    fn: () => T,
    listener: (next: T, prev: T) => void,
    equals?: Equal<T>,
  ): () => void;
}

/**
 * Minimal projection contract (design §2.2 ProjectedScope row).
 *
 * A `ProjectedScope` projects one path region/value of its `parent` into a
 * `ScopeRef` view: `readOwn()` returns the projection; `update(path, v)` is
 * forwarded to `parent.update(mappedPath, v)`; `get(path)` resolves through
 * the projection callbacks. Replaces the five current wrappers
 * (projected-scope-store / projected-owner-scope / projected-inline-form /
 * readonly-scope-binding / draft-scope-store) with one parameterized
 * implementation plus a readonly variant.
 */
export interface ProjectedScope extends ScopeRef {
  /** Compute the projected own-data view (backs `readOwn()`). */
  projection(): Record<string, unknown>;
  /**
   * When `true`, writes are rejected (readonly binding variant); when
   * `false`, writes map through to the parent scope.
   */
  readonly readOnly: boolean;
  /** Map a projection-local path to the parent-scope path it writes to. */
  mapWritePath(path: string): string;
}

/** Options for {@link ItemScope} creation (design §2.2 ItemScope row). */
export interface CreateItemScopeOptions {
  /** Parent collection path the item belongs to (e.g. `values.items`). */
  collectionPath: string;
  /** Stable identity key used for scope caching/reuse across re-renders. */
  itemKey: string;
  /** Item index within the collection (exposed via `$slot.index`). */
  index: number;
  /** Item record; the scope payload is a shallow copy `{ ...record }`. */
  record: Record<string, unknown>;
  /** Cut the parent visible chain (table-row isolate semantics). */
  isolated?: boolean;
  /** Additional locals merged over the default `{ index, record }` frame. */
  locals?: Record<string, unknown>;
}

/**
 * Unified per-item scope (design §2.2 ItemScope row, §4 scene matrix).
 *
 * One constructor API + one `$slot` locals contract for table rows, list /
 * cards items, and fragment bindings: keyed cache/reuse by `itemKey`,
 * payload `{ ...record }`, `locals` frame `{ index, record }` (inner scope
 * wins on `$slot` shadowing, §6 invariant 7). Whether a container gets a
 * real store or stays projected is an implementation matrix decision (§2.2
 * "适用范围"); the construction API and locals contract are unified either
 * way. Updated via changed-roots merge; structural changes recompute the
 * cache.
 */
export interface ItemScope extends ScopeView {
  /** Options this scope was created from (identity + payload source). */
  readonly options: CreateItemScopeOptions;
  /** Merge a changed-roots patch into the item scope. */
  mergeChangedRoots(roots: Record<string, unknown>): void;
}

/**
 * The unified locals model (design §2.3).
 *
 * Replaces the five legacy temp-variable families (`$slot` payload,
 * `$form/$crud/$page` readonly bindings, `$_crud`/`$_picker` data paths,
 * loop fragment bindings, region params `$slot`). Locals are read-only
 * computed views: they are reachable via `scope.get('$slot')` etc. but are
 * never part of `readOwn()` business fields. `$_picker.selection` /
 * `$_crud.<id>.*` schema-visible path names are a compatibility red line
 * (§6 invariant 3) — only the backing storage changes (kernel `local`).
 */
export interface ScopeLocals {
  /** Row/item local bindings, read-only (§2.3 rules 1/4/5). */
  readonly $slot: { record: unknown; index: number; [key: string]: unknown };
  /** Form status summary, read-only computed view. */
  readonly $form?: import('@nop-chaos/flux-core').FormStatusSummary;
  /**
   * CRUD status locals. No shared summary type exists yet (unlike
   * `$form`); the shape is owned by the WI5 Locals work item and stays
   * structural until then.
   */
  readonly $crud?: Record<string, unknown>;
  /** Page status summary, read-only computed view. */
  readonly $page?: import('@nop-chaos/flux-core').PageStatusSummary;
  /**
   * Picker state locals (read-only view over writable `scope.local`
   * cells; the `$_picker.*` schema path names are unchanged). Shape owned
   * by the WI5 Locals work item.
   */
  readonly $picker?: Record<string, unknown>;
  /**
   * Surface entry locals (§2.6): params plus surface lifecycle ids.
   * Read-only.
   */
  readonly $surface?: { params: Record<string, unknown>; dialogId?: string; drawerId?: string };
}
