/**
 * Unified locals channel (WI5, design §2.3 Locals 模型).
 *
 * One per-scope registry that backs the five legacy temp-variable families as
 * locals entries: `$slot` frames (ItemScope), `$form`/`$crud`/`$page` readonly
 * computed views, and `$_crud.*`/`$_picker.*` writable LocalCell storage.
 * Entries are reachable through `scope.get(path)` / `scope.has(path)` via
 * head-segment interception in `resolveScopePath`/`hasScopePath` (a hit
 * resolves inside the entry and does NOT fall through to `readOwn()` or the
 * parent), and they are merged into `readVisible()` / `materializeVisible()`
 * / the exposed store snapshot (channel-aware aggregation) — but they are
 * never part of `readOwn()` business fields.
 *
 * Writes to readonly locals keys are rejected (§6 risk 4); writes whose head
 * is a writable LocalCell root are routed into the cell (kept out of the
 * business snapshot and out of merge/replace diffs).
 *
 * INTERNAL to `@nop-chaos/flux-runtime`: must not be exported from the
 * package barrel; cross-package callers reach it through the internal
 * extensions attached to runtime scopes (same attachment mechanism as
 * `project()` / `__createItemScope__`).
 */
import type { ScopeRef } from '@nop-chaos/flux-core';
import { getIn, parsePath, setIn } from '@nop-chaos/flux-core';
import type { ScopeLocals } from './kernel-contract.js';

/** Single locals entry backing one top-level key (§2.3). */
export interface LocalsEntry {
  /** Current entry value (frame object, status summary, cell subtree...). */
  get(): unknown;
  /** Invalidation subscription; returns an unsubscribe function. */
  subscribe(listener: () => void): () => void;
  /**
    * Optional freshness token: when it changes, visible/materialized overlays
    * rebuild even if the base snapshot identity did not (out-of-kernel
    * sources such as React-held form status summaries).
    */
  version?(): unknown;
  /**
   * Writable-cell write sink (§2.3 rule 2). When present, `update`/`merge`
   * writes under this key are routed here instead of the business snapshot.
   * `rest` is the path below the entry key (empty string = whole value).
   */
  write?(rest: string, value: unknown): void;
}

interface OverlayCacheSlot {
  base: Record<string, unknown>;
  version: number;
  entryVersions: unknown[];
  value: Record<string, unknown>;
}

interface LocalsChannel {
  /** Bumped on every register/unregister/entry-touch — overlay cache key. */
  readonly version: number;
  register(key: string, entry: LocalsEntry): void;
  unregister(key: string): void;
  hasKey(key: string): boolean;
  /**
   * Head-segment resolution: hit → entry value (single) / entry drill (multi).
   * `cellRoot` marks writable LocalCell roots — the caller may read through to
   * the snapshot/parent chain when the drill misses inside the cell (published
   * values may live on an owning ancestor scope).
   */
  resolve(path: string): { hit: boolean; value: unknown; cellRoot?: boolean };
  /** Head-segment existence: hit keys never fall through to parent. */
  exists(path: string): boolean;
  /** Prototype-chained overlay (readVisible / exposed-store snapshot view). */
  overlay(base: Record<string, unknown>): Record<string, unknown>;
  /** Plain-object merge (materializeVisible view). */
  materialize(base: Record<string, unknown>): Record<string, unknown>;
  /** All registered top-level keys (current snapshot of the key set). */
  keys(): readonly string[];
  /** Whether `root` already carries a writable cell (idempotent registration). */
  hasCellRoot(root: string): boolean;
  markCellRoot(root: string): void;
  /** Route a write under `key` into its cell; false when readonly/unregistered. */
  routeWrite(key: string, rest: string, value: unknown, notify: (paths: string[]) => void): boolean;
  touch(): void;
}

interface ChannelState {
  entries: Map<string, LocalsEntry>;
  /** Roots already registered as writable cells (registration is idempotent). */
  cellRoots: Set<string>;
  version: number;
  overlayCache: OverlayCacheSlot | undefined;
  materializeCache: OverlayCacheSlot | undefined;
}

export const CHANNEL_KEY = '__localsChannel__';

type LocalsHost = ScopeRef & {
  [CHANNEL_KEY]?: LocalsChannel;
  __registerLocals__?: (locals: Partial<ScopeLocals> | Record<string, unknown>) => void;
  /** §2.3 rule 2: register a writable LocalCell-backed locals root. */
  __registerLocalsCell__?: (root: string, initial?: Record<string, unknown>) => void;
};

function hasInDrill(base: unknown, rest: readonly string[]): boolean {
  let current: unknown = base;
  for (const segment of rest) {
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

function buildChannel(): LocalsChannel {
  const state: ChannelState = {
    entries: new Map(),
    cellRoots: new Set(),
    version: 0,
    overlayCache: undefined,
    materializeCache: undefined,
  };

  const entryVersionTokens = (): unknown[] => {
    const tokens: unknown[] = [];
    for (const entry of state.entries.values()) {
      tokens.push(entry.version ? entry.version() : undefined);
    }
    return tokens;
  };

  const channel: LocalsChannel = {
    get version() {
      return state.version;
    },
    register(key: string, entry: LocalsEntry): void {
      state.entries.set(key, entry);
      state.version += 1;
      entry.subscribe(() => {
        state.version += 1;
      });
    },
    unregister(key: string): void {
      if (state.entries.delete(key)) {
        state.version += 1;
      }
    },
    hasKey(key: string): boolean {
      return state.entries.has(key);
    },
    resolve(path: string): { hit: boolean; value: unknown; cellRoot?: boolean } {
      const segments = parsePath(path);
      if (segments.length === 0) {
        return { hit: false, value: undefined };
      }
      const [head, ...rest] = segments;
      const entry = state.entries.get(head);
      if (!entry) {
        return { hit: false, value: undefined };
      }
      const base = entry.get();
      if (rest.length === 0) {
        return { hit: true, value: base, cellRoot: state.cellRoots.has(head) };
      }
      return {
        hit: true,
        value: getIn(base, rest.join('.')),
        cellRoot: state.cellRoots.has(head),
      };
    },
    exists(path: string): boolean {
      const segments = parsePath(path);
      if (segments.length === 0) {
        return false;
      }
      const [head, ...rest] = segments;
      const entry = state.entries.get(head);
      if (!entry) {
        return false;
      }
      if (rest.length === 0) {
        return true;
      }
      return hasInDrill(entry.get(), rest);
    },
    keys(): readonly string[] {
      return Array.from(state.entries.keys());
    },
    hasCellRoot(root: string): boolean {
      return state.cellRoots.has(root);
    },
    markCellRoot(root: string): void {
      state.cellRoots.add(root);
    },
    overlay(base: Record<string, unknown>): Record<string, unknown> {
      if (state.entries.size === 0) {
        return base;
      }
      const cached = state.overlayCache;
      const entryVersions = entryVersionTokens();
      if (
        cached &&
        cached.base === base &&
        cached.version === state.version &&
        sameTokens(cached.entryVersions, entryVersions)
      ) {
        return cached.value;
      }
      // Overlay shape follows the base view: a prototype-chained composite
      // visible view keeps its chain (inherited-key semantics preserved — the
      // WI3 binding overlay precedent) while re-listing the base's own keys,
      // so Object.keys/JSON consumers see the legacy flat shape; a plain own
      // snapshot gets a flat shallow copy (payload-embedded legacy shape).
      const overlay = { ...base };
      if (Object.getPrototypeOf(base) !== Object.prototype) {
        Object.setPrototypeOf(overlay, base);
      }
      for (const [key, entry] of state.entries) {
        const value = entry.get();
        // Writable cell roots stay off the own-key set while they hold no
        // state: an empty cell must not shadow an ancestor-published value.
        if (state.cellRoots.has(key) && isEmptyCell(value)) {
          continue;
        }
        overlay[key] = value;
      }
      state.overlayCache = { base, version: state.version, entryVersions, value: overlay };
      return overlay;
    },
    materialize(base: Record<string, unknown>): Record<string, unknown> {
      const cached = state.materializeCache;
      const entryVersions = entryVersionTokens();
      if (
        cached &&
        cached.base === base &&
        cached.version === state.version &&
        sameTokens(cached.entryVersions, entryVersions)
      ) {
        return cached.value;
      }
      const result: Record<string, unknown> = { ...base };
      for (const [key, entry] of state.entries) {
        const value = entry.get();
        if (state.cellRoots.has(key) && isEmptyCell(value)) {
          continue;
        }
        result[key] = value;
      }
      state.materializeCache = { base, version: state.version, entryVersions, value: result };
      return result;
    },
    routeWrite(
      key: string,
      rest: string,
      value: unknown,
      notify: (paths: string[]) => void,
    ): boolean {
      const entry = state.entries.get(key);
      if (!entry?.write) {
        return false;
      }
      entry.write(rest, value);
      state.version += 1;
      notify(rest ? [`${key}.${rest}`, key] : [key]);
      return true;
    },
    touch(): void {
      state.version += 1;
    },
  };

  return channel;
}

function isEmptyCell(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    (typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 0)
  );
}

function sameTokens(left: unknown[], right: unknown[]): boolean {
  if (left.length !== right.length) {
    return false;
  }
  for (let i = 0; i < left.length; i += 1) {
    if (!Object.is(left[i], right[i])) {
      return false;
    }
  }
  return true;
}

/** Returns the scope's locals channel, if one is attached. */
export function getLocalsChannel(scope: ScopeRef | undefined): LocalsChannel | undefined {
  if (!scope) {
    return undefined;
  }
  return (scope as LocalsHost)[CHANNEL_KEY];
}

/**
 * Attach (or return the existing) locals channel on a scope. Plain
 * enumerable assignment mirrors the `project()` attachment so the channel
 * survives `{ ...realScope, ...mock }` composition in test fixtures.
 */
export function attachLocalsChannel(scope: ScopeRef): LocalsChannel {
  const host = scope as LocalsHost;
  if (host[CHANNEL_KEY]) {
    return host[CHANNEL_KEY]!;
  }
  const channel = buildChannel();
  Object.defineProperty(host, CHANNEL_KEY, {
    value: channel,
    enumerable: false,
    configurable: true,
    writable: true,
  });
  // One-off scope constructors (e.g. the checkableWhen row copy) register
  // their locals frames through this internal extension — the same unified
  // channel contract as ItemScope, without a public export.
  host.__registerLocals__ = (locals: Partial<ScopeLocals> | Record<string, unknown>) => {
    registerScopeLocals(scope, locals as Parameters<typeof registerScopeLocals>[1]);
  };
  host.__registerLocalsCell__ = (root: string, initial?: Record<string, unknown>) => {
    registerLocalsCell(scope, root, initial);
  };
  return channel;
}

interface RegisterScopeLocalsOptions {
  /**
   * Change emission for subscription parity: legacy consumers subscribed to
   * the store with `$slot`-style paths; the channel emits a same-snapshot
   * store change so path subscriptions keep firing (observable equivalence).
   */
  notify?: (paths: string[]) => void;
}

/**
 * Register readonly locals entries from a `ScopeLocals`-shaped record (WI1
 * frozen contract, design §2.3). Values may be plain values or getter
 * functions (lazy computed views — the `$form`/`$crud`/`$page` publish points
 * pass their status-summary getters).
 */
export function registerScopeLocals(
  scope: ScopeRef,
  locals: Partial<{ [K in keyof ScopeLocals]: ScopeLocals[K] | (() => unknown) }>,
  options?: RegisterScopeLocalsOptions,
): void {
  const channel = attachLocalsChannel(scope);
  for (const [key, source] of Object.entries(locals)) {
    const getValue = typeof source === 'function' ? (source as () => unknown) : () => source;
    // Reference stability: when the upstream source re-emits a content-equal
    // object (the WI3 stable-summary-version semantics), the entry keeps the
    // previous reference — equals pruning at the channel level (§2.3 rule 1).
    let lastValue: unknown;
    let lastStable: { keys: string[]; values: unknown[] } | undefined;
    const entry: LocalsEntry = {
      get() {
        const next = getValue();
        if (
          next !== lastValue &&
          next && typeof next === 'object' &&
          lastStable &&
          stableShapeEqual(lastStable, next as Record<string, unknown>)
        ) {
          return lastValue;
        }
        lastValue = next;
        lastStable =
          next && typeof next === 'object'
            ? stableShapeOf(next as Record<string, unknown>)
            : undefined;
        return lastValue;
      },
      subscribe(_listener: () => void) {
        // Readonly views have no write path; invalidation flows through the
        // channel version (overlay rebuild on the next read).
        return () => undefined;
      },
      version() {
        // Freshness token = the last stable shape object: content-equal
        // upstream re-emissions keep the token (and overlay caches) stable.
        return lastStable ?? lastValue;
      },
    };
    channel.register(key, entry);
  }
  if (options?.notify) {
    options.notify(Object.keys(locals));
  }
}

function stableShapeOf(value: Record<string, unknown>): { keys: string[]; values: unknown[] } {
  const keys = Object.keys(value).sort();
  return { keys, values: keys.map((key) => value[key]) };
}

function stableShapeEqual(
  shape: { keys: string[]; values: unknown[] },
  next: Record<string, unknown>,
): boolean {
  const nextShape = stableShapeOf(next);
  if (shape.keys.length !== nextShape.keys.length) {
    return false;
  }
  for (let i = 0; i < shape.keys.length; i += 1) {
    if (shape.keys[i] !== nextShape.keys[i] || !Object.is(shape.values[i], nextShape.values[i])) {
      return false;
    }
  }
  return true;
}

/**
 * Register a writable LocalCell-backed locals root (§2.3 rule 2): reads and
 * writes under `<root>.<path>` resolve into the cell; the value stays out of
 * the business snapshot and out of merge/replace diffs. Re-registration with
 * `initial` keys the live cell does not hold yet (sibling instance under a
 * shared root, e.g. a second crud under one scope) merges those keys in;
 * keys the live cell already holds are never reset — the cell state IS the
 * storage.
 */
interface WritableCellState {
  value: Record<string, unknown>;
  listeners: Set<() => void>;
}

const writableCellStates = new WeakMap<object, Map<string, WritableCellState>>();

export function registerLocalsCell(
  scope: ScopeRef,
  root: string,
  initial: Record<string, unknown> = {},
): void {
  const channel = attachLocalsChannel(scope);
  let states = writableCellStates.get(channel);
  if (!states) {
    states = new Map();
    writableCellStates.set(channel, states);
  }
  const existing = states.get(root);
  if (existing) {
    const missing: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(initial)) {
      if (!(key in existing.value)) {
        missing[key] = value;
      }
    }
    if (Object.keys(missing).length > 0) {
      existing.value = { ...existing.value, ...missing };
      for (const listener of [...existing.listeners]) {
        listener();
      }
      channel.touch();
    }
    return;
  }
  channel.markCellRoot(root);
  const state: WritableCellState = { value: initial, listeners: new Set() };
  states.set(root, state);
  const entry: LocalsEntry = {
    get: () => state.value,
    subscribe(listener: () => void) {
      state.listeners.add(listener);
      return () => {
        state.listeners.delete(listener);
      };
    },
    write(rest: string, next: unknown) {
      if (rest) {
        state.value = setIn(state.value, rest, next) as Record<string, unknown>;
      } else if (
        isPlainObjectValue(state.value) &&
        isPlainObjectValue(next)
      ) {
        // Whole-root write through `merge` keeps the shallow-patch semantics
        // (§2.1 update); `replace` passes non-object roots through verbatim.
        state.value = { ...state.value, ...next };
      } else {
        state.value = next as Record<string, unknown>;
      }
      for (const listener of [...state.listeners]) {
        listener();
      }
    },
  };
  channel.register(root, entry);
}

function isPlainObjectValue(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Register declared `injectedLocals` names (RendererDefinition declaration
 * channel, §2.3 rule 3): the declaration now drives the runtime channel so
 * every declared name resolves in the subtree locals view. `resolve` returns
 * the runtime value for a declared name (or `undefined` when this scope does
 * not publish it — e.g. `$surface`, which stays a contract slot for WI6).
 */
export function registerDeclaredLocals(
  scope: ScopeRef,
  names: readonly string[],
  resolve: (name: string) => unknown,
  options?: RegisterScopeLocalsOptions,
): void {
  const resolved: Record<string, unknown> = {};
  for (const name of names) {
    const value = resolve(name);
    if (value !== undefined) {
      resolved[name] = value;
    }
  }
  if (Object.keys(resolved).length === 0) {
    return;
  }
  registerScopeLocals(scope, resolved, options);
}
