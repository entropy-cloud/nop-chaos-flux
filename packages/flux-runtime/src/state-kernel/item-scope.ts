/**
 * Unified per-item scope implementation (WI4, design §2.2 ItemScope row).
 *
 * One factory keyed-caches and reuses real child scopes per
 * (owner identity, collectionPath, itemKey); the payload is `{ ...record }`
 * and the `$slot` locals frame `{ record, index, ...locals }` lives in the
 * WI5 locals channel (design §2.3, §6 risk 2 — `readOwn()` contains pure
 * business fields); updates go through `mergeChangedRoots` (changed-roots
 * merge, table-row standard); structural changes (dispose / prune) rebuild
 * the cache. INTERNAL to `@nop-chaos/flux-runtime`: must not be exported
 * from the package barrel; cross-package callers reach it through the
 * internal extension attached to runtime scopes (same attachment mechanism
 * as `project()`).
 */
import type { ScopeRef } from '@nop-chaos/flux-core';
import { attachLocalsChannel, getLocalsChannel, type LocalsEntry } from './locals.js';
import { setIn, SLOT_LOCALS_KEY } from '@nop-chaos/flux-core';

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

/** WI5: payload is pure business fields; `$slot` rides the locals channel. */
type ItemScopePayload = Record<string, unknown>;

/**
 * Cache entries are keyed per OWNER SCOPE INSTANCE (WeakMap), then by the
 * segment/collection/item triple. Keying globally by `ownerScope.id` alone
 * collides across page runtimes: every page scope is created with the fixed
 * id `page-root-validation`, so two simultaneous pages (multi-scenario lab
 * shells, dialog/drawer hosts) sharing record keys reused each other's item
 * scopes — the reused scope kept the *other* page's parent chain, silently
 * detaching row templates from their own page state.
 */
let itemScopeCaches = new WeakMap<ScopeRef, Map<string, ItemScope>>();
let itemScopeCacheSize = 0;
const itemScopeReleaseInfo = new WeakMap<
  ItemScope,
  { ownerCache: Map<string, ItemScope>; cacheKey: string; dispose?: (scopeId: string) => void }
  >();

export function __getItemScopeCacheSizeForTests(): number {
  return itemScopeCacheSize;
}

export function __resetItemScopeCachesForTests(): void {
  itemScopeCaches = new WeakMap<ScopeRef, Map<string, ItemScope>>();
  itemScopeCacheSize = 0;
}

function ownerCacheOf(ownerScope: ScopeRef): Map<string, ItemScope> {
  let ownerCache = itemScopeCaches.get(ownerScope);
  if (!ownerCache) {
    ownerCache = new Map<string, ItemScope>();
    itemScopeCaches.set(ownerScope, ownerCache);
  }
  return ownerCache;
}

/** Unified payload construction: shallow `{ ...record }` business copy. */
function buildItemScopePayload(record: Record<string, unknown>): ItemScopePayload {
  return { ...record };
}

/**
 * Register the `$slot` locals entry (§2.3 rules 1/4): `get('$slot')` resolves
 * the `{ record, index, ...locals }` frame through the channel; frame identity
 * is cached per channel version (stable while no merge touched the scope);
 * inner-wins shadowing stays per-scope (§6 invariant 7).
 */
/**
 * Per-scope `$slot` frame state. `override` holds schema-field writes drilled
 * into the frame (`name: '$slot.record.x'` cell bindings write there — legacy
 * payload writes also shadowed only the frame copy, never the business
 * record); a changed-roots record swap clears it.
 */
interface SlotFrameState {
  override?: Record<string, unknown>;
}

function registerSlotLocalsEntry(
  scope: ScopeRef,
  getRecord: () => Record<string, unknown>,
  getIndex: () => number,
  locals: Record<string, unknown> | undefined,
  state: SlotFrameState,
): void {
  const channel = attachLocalsChannel(scope);
  let frameCache: Record<string, unknown> | undefined;
  let cachedVersion = -1;
  const entry: LocalsEntry = {
    get() {
      const version = channel.version;
      if (frameCache && cachedVersion === version) {
        return frameCache;
      }
      frameCache = {
        record: state.override ?? getRecord(),
        index: getIndex(),
        ...(locals ?? {}),
      };
      cachedVersion = version;
      return frameCache;
    },
    subscribe(_listener: () => void) {
      return () => undefined;
    },
    write(rest: string, value: unknown) {
      if (rest === 'record') {
        state.override =
          value !== null && typeof value === 'object'
            ? ({ ...(value as Record<string, unknown>) } as Record<string, unknown>)
            : undefined;
        return;
      }
      if (rest.startsWith('record.')) {
        state.override = setIn(state.override ?? getRecord(), rest.slice('record.'.length), value) as Record<string, unknown>;
        return;
      }
      throw new Error(
        `Cannot write readonly locals "$slot.${rest}" (design §2.3 rule 1 / §6 risk 4).`,
      );
    },
  };
  channel.register(SLOT_LOCALS_KEY, entry);
}

/**
 * WI5 channel notify: emit a same-snapshot store change so path
 * subscriptions on `$slot`-style paths keep firing with the legacy shape.
 */
function notifySlotWrite(scope: ScopeRef, paths: string[]): void {
  const store = scope.store;
  store?.setSnapshot(store.getSnapshot(), {
    paths,
    sourceScopeId: scope.id,
    kind: 'merge',
    origin: 'native-edit',
  });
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
  const ownerCache = ownerCacheOf(ownerScope);
  const cached = ownerCache.get(cacheKey);
  if (cached) {
    return { scope: cached, created: false };
  }

  const payload = buildItemScopePayload(options.record);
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
  let frameRecord = options.record;
  let frameIndex = options.index;
  const slotState: SlotFrameState = { override: undefined };
  registerSlotLocalsEntry(
    itemScope,
    () => frameRecord,
    () => frameIndex,
    options.locals,
    slotState,
  );
  itemScope.mergeChangedRoots = (roots: Record<string, unknown>) => {
    // Diff against the PREVIOUS frame, then commit the incoming frame state.
    mergeChangedRootsInto(itemScope, roots);
    const slot = roots[SLOT_LOCALS_KEY] as
      | { record?: Record<string, unknown>; index?: number }
      | undefined;
    if (slot?.record !== undefined) {
      frameRecord = slot.record;
      // A container-published record swap supersedes frame-local overrides.
      slotState.override = undefined;
    }
    if (typeof slot?.index === 'number') {
      frameIndex = slot.index;
    }
    getLocalsChannel(itemScope)?.touch();
  };

  const rawDispose = base.dispose?.bind(base);
  // Any external dispose path (helpers.disposeScope → owned-scope disposer →
  // scope.dispose) must also drop the cache entry.
  if (rawDispose) {
    base.dispose = () => {
      if (ownerCache.delete(cacheKey)) {
        itemScopeCacheSize -= 1;
      }
      rawDispose();
    };
  }

  ownerCache.set(cacheKey, itemScope);
  itemScopeCacheSize += 1;
  itemScopeReleaseInfo.set(itemScope, {
    ownerCache,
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
  if (info.ownerCache.delete(info.cacheKey)) {
    itemScopeCacheSize -= 1;
  }
  if (info.dispose) {
    info.dispose(scope.id);
  } else {
    holder.dispose?.();
  }
}

/**
 * Changed-roots merge (table-row standard), WI5 channel form: the incoming
 * roots may carry the legacy `$slot` marker (`{ record, index }`) — it moves
 * the channel frame instead of the snapshot. Record swap → business fields
 * fully re-emitted + `$slot` change; index-only change → only a `$slot`
 * change (same-snapshot store change keeps path subscriptions alive);
 * no change → zero write.
 */
function mergeChangedRootsInto(
  scope: ItemScope,
  roots: Record<string, unknown>,
): boolean {
  const slot = roots[SLOT_LOCALS_KEY] as
    | { record: Record<string, unknown>; index: number; [key: string]: unknown }
    | undefined;
  const businessRoots: Record<string, unknown> = {};
  for (const key of Object.keys(roots)) {
    if (key !== SLOT_LOCALS_KEY) {
      businessRoots[key] = roots[key];
    }
  }

  const channel = getLocalsChannel(scope);
  const resolved = channel?.resolve(SLOT_LOCALS_KEY);
  const frame = resolved?.hit
    ? (resolved.value as { record?: unknown; index?: number } | undefined)
    : undefined;
  const frameRecord = (frame?.record as Record<string, unknown> | undefined) ?? undefined;
  const frameIndex = typeof frame?.index === 'number' ? frame.index : undefined;

  if (!slot) {
    // Pure business merge (no frame change).
    scope.merge(businessRoots);
    return Object.keys(businessRoots).length > 0;
  }

  const recordChanged = !frame || slot.record !== frameRecord;
  const indexChanged = !frame || slot.index !== frameIndex;

  if (!recordChanged && !indexChanged) {
    return false;
  }

  // Legacy change shape preserved: record swap → business roots re-emitted
  // through the scope merge + a `$slot` channel change; index-only → `$slot`
  // channel change only.
  if (recordChanged) {
    scope.merge(businessRoots);
  }
  notifySlotWrite(scope, [SLOT_LOCALS_KEY]);

  channel?.touch();
  return true;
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
