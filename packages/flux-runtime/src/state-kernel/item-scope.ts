/**
 * Unified per-item scope implementation (WI4, design §2.2 ItemScope row).
 *
 * One factory keyed-caches and reuses real child scopes per
 * (owner identity, collectionPath, itemKey); the payload is `{ ...record }`
 * plus the `$slot` locals frame `{ record, index, ...locals }`; updates go
 * through `mergeChangedRoots` (changed-roots merge, table-row standard);
 * structural changes (dispose / prune) rebuild the cache. INTERNAL to
 * `@nop-chaos/flux-runtime`: must not be exported from the package barrel;
 * cross-package callers reach it through the internal extension attached to
 * runtime scopes (same attachment mechanism as `project()`).
 */
import type { ScopeRef } from '@nop-chaos/flux-core';

type DisposableScope = ScopeRef & { dispose?: () => void };

// Type-only back-reference to `../scope.js` (erased at runtime — keeps the
// dependency graph one-directional: scope.ts → state-kernel/item-scope.ts).
type ScopeRefFactory = (input: {
  id: string;
  path: string;
  runtimeId?: string;
  parent?: ScopeRef;
  isolate?: boolean;
  source?: ScopeRef['source'];
  initialData?: Record<string, unknown>;
}) => ScopeRef;

let scopeRefFactory: ScopeRefFactory | undefined;

/** Registered by `scope.ts` at module evaluation (runtime-only edge). */
export function __registerItemScopeScopeRefFactory(factory: ScopeRefFactory): void {
  scopeRefFactory = factory;
}

type ItemScopeHandle = ItemScope & { __releaseItemScope__?: () => void };
import type { CreateItemScopeOptions, ItemScope, ScopeView } from './kernel-contract.js';

/** Runtime-only creation knobs (package-internal; the WI1 contract stays frozen). */
interface CreateItemScopeRuntimeOptions extends CreateItemScopeOptions {
  /** Container-lifecycle segment: isolates cache segments per container mount (table hook instances). */
  segmentKey?: string;
  /** Exact scope identity source (table keeps `createRowScopeId` semantics). */
  scopeKey?: string;
  /** Exact scope path source (table keeps `createRowScopePath` semantics). */
  pathSuffix?: string;
  /** Scope provenance (table rows use `'row'`). */
  source?: ScopeRef['source'];
  /** Runtime delegate scope creation (renderer `helpers.createScope` channel). */
  createScope?: (
    payload: Record<string, unknown>,
    options: { scopeKey?: string; pathSuffix?: string; isolate?: boolean; source?: ScopeRef['source'] },
  ) => ScopeRef;
  /** Runtime delegate scope disposal (renderer `helpers.disposeScope` channel). */
  disposeScope?: (scopeId: string) => void;
}

interface ItemScopePayload {
  $slot: { record: Record<string, unknown>; index: number; [key: string]: unknown };
  [field: string]: unknown;
}

const itemScopeCaches = new Map<string, ItemScope>();
const itemScopeReleaseInfo = new WeakMap<
  ItemScope,
  { cacheKey: string; dispose?: (scopeId: string) => void }
 >();

export function __getItemScopeCacheSizeForTests(): number {
  return itemScopeCaches.size;
}

export function __resetItemScopeCachesForTests(): void {
  itemScopeCaches.clear();
}

/** Unified payload construction: shallow `{ ...record }` copy + `$slot` locals frame. */
function buildItemScopePayload(
  record: Record<string, unknown>,
  index: number,
  locals?: Record<string, unknown>,
): ItemScopePayload {
  return { ...record, $slot: { record, index, ...(locals ?? {}) } };
}

function cacheKeyOf(ownerScope: ScopeRef, options: CreateItemScopeRuntimeOptions): string {
  return `${ownerScope.id}::${options.segmentKey ?? ''}::${options.collectionPath}::${options.itemKey}`;
}

/**
 * Acquire (create or reuse) the cached ItemScope for the identity triple.
 * `created` distinguishes first creation from cache reuse (structural-change
 * bookkeeping for container-level version counters).
 */
function acquireItemScope(
  ownerScope: ScopeRef,
  options: CreateItemScopeRuntimeOptions,
): { scope: ItemScope; created: boolean } {
  const cacheKey = cacheKeyOf(ownerScope, options);
  const cached = itemScopeCaches.get(cacheKey);
  if (cached) {
    return { scope: cached, created: false };
  }

  const payload = buildItemScopePayload(options.record, options.index, options.locals);
  const scopeKey = options.scopeKey ?? `${ownerScope.id}:${options.collectionPath}:${options.itemKey}`;
  const runtimeId = (
    ownerScope.store as (ScopeRef['store'] & { __runtimeId__?: string }) | undefined
  )?.__runtimeId__;

  const base: DisposableScope = options.createScope
    ? options.createScope(payload, {
        scopeKey,
        pathSuffix: options.pathSuffix,
        isolate: options.isolated,
        source: options.source,
      })
    : scopeRefFactory?.call(undefined, {
        id: scopeKey,
        path: options.pathSuffix
          ? `${ownerScope.path}.${options.pathSuffix}`
          : `${ownerScope.path}.${options.collectionPath}.${options.itemKey}`,
        runtimeId,
        parent: ownerScope,
        isolate: options.isolated,
        source: options.source,
        initialData: payload,
      }) as DisposableScope;

  const itemScope = base as ItemScope;
  Object.defineProperty(itemScope, 'options', {
    value: Object.freeze({ ...options }),
    enumerable: true,
    configurable: true,
  });
  itemScope.mergeChangedRoots = (roots: Record<string, unknown>) => {
    mergeChangedRootsInto(itemScope, roots);
  };

  const rawDispose = base.dispose?.bind(base);
  // Any external dispose path (helpers.disposeScope → owned-scope disposer →
  // scope.dispose) must also drop the cache entry.
  if (rawDispose) {
    base.dispose = () => {
      itemScopeCaches.delete(cacheKey);
      rawDispose();
    };
  }

  itemScopeCaches.set(cacheKey, itemScope);
  itemScopeReleaseInfo.set(itemScope, {
    cacheKey,
    dispose: options.disposeScope ?? rawDispose,
  });
  // Unified eviction channel for containers: delegate-preserving dispose +
  // cache-entry drop (idempotent).
  (itemScope as ItemScopeHandle).__releaseItemScope__ = () => {
    releaseItemScope(itemScope);
  };
  return { scope: itemScope, created: true };
}

/** Contract entry point: `createItemScope(ownerScope, options)` (design §2.2). */
export function createItemScope(
  ownerScope: ScopeRef,
  options: CreateItemScopeRuntimeOptions,
): ItemScope {
  return acquireItemScope(ownerScope, options).scope;
}

/** Unified eviction: dispose + drop the cache entry (idempotent). */
function releaseItemScope(scope: ItemScope): void {
  const holder = scope as DisposableScope;
  const info = itemScopeReleaseInfo.get(scope);
  if (!info) {
    holder.dispose?.();
    return;
  }
  itemScopeCaches.delete(info.cacheKey);
  if (info.dispose) {
    info.dispose(scope.id);
  } else {
    holder.dispose?.();
  }
}

/**
 * Changed-roots merge (table-row standard): diff the incoming full payload
 * against the previous own snapshot and merge only the changed roots.
 * Record swap → business fields fully re-emitted + `$slot` re-emitted;
 * index-only change → only `$slot` re-emitted; no change → zero write.
 */
function mergeChangedRootsInto(scope: ItemScope, roots: Record<string, unknown>): void {
  const payload = roots as ItemScopePayload;
  const previous = scope.readOwn() as ItemScopePayload | undefined;
  const changedRoots: Record<string, unknown> = {};

  if (!previous || previous.$slot?.record !== payload.$slot.record) {
    for (const key of Object.keys(payload)) {
      if (key !== '$slot') {
        changedRoots[key] = payload[key];
      }
    }
    changedRoots.$slot = payload.$slot;
  }

  if (!previous || previous.$slot?.index !== payload.$slot.index) {
    if (!changedRoots.$slot) {
      changedRoots.$slot = {
        ...payload.$slot,
        record: previous?.$slot?.record ?? payload.$slot.record,
      };
    }
  }

  if (Object.keys(changedRoots).length === 0) {
    return;
  }

  scope.merge(changedRoots);
}

type ItemScopeHost = ScopeView & {
  __createItemScope__?: (options: CreateItemScopeRuntimeOptions) => ItemScope;
};

/**
 * Attach the internal extension used by cross-package containers (renderers)
 * to reach this factory from any runtime scope — same attachment mechanism as
 * `project()` (design §2.2). Non-enumerable, never re-exported from a barrel.
 */
export function attachItemScopeExtension(scope: ScopeRef): void {
  const holder = scope as ItemScopeHost;
  if (holder.__createItemScope__) {
    return;
  }
  // Plain assignment (enumerable) mirrors the `project()` attachment so the
  // extension survives `{ ...realScope, ...mock }` composition in test fixtures.
  holder.__createItemScope__ = (options: CreateItemScopeRuntimeOptions) =>
    createItemScope(holder, options);
}
