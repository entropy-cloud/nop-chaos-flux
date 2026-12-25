/**
 * Unified surface child-scope construction (WI6, design §2.6).
 *
 * One `scope.surface(kind, { params, data, isolate })` entry for both the
 * imperative (`openDialog`/`openDrawer`) and the declarative
 * (`use-surface-renderer`) paths: `data` is the one-shot initial patch,
 * `params` plus the lifecycle ids publish the readonly `$surface` locals
 * entry (WI5 channel — never business fields), `isolate` defaults to `false`
 * (lexical parent-chain inheritance — the `${id}` red-line). One call creates
 * exactly ONE child scope (the legacy opening+real double `createChildScope`
 * is gone). INTERNAL to `@nop-chaos/flux-runtime`: must not be exported from
 * the package barrel; callers reach it through the internal extension
 * attached to runtime scopes (same attachment mechanism as `project()` /
 * `__createItemScope__`).
 */
import type { ScopeRef } from '@nop-chaos/flux-core';
import { attachLocalsChannel, getLocalsChannel, type LocalsEntry } from './locals.js';
import type { SurfaceOptions } from './kernel-contract.js';

type SurfaceKind = 'dialog' | 'drawer' | 'sheet';

/**
 * Runtime-only creation knobs (package-internal; the WI1 `SurfaceOptions`
 * contract stays frozen — this shape only widens it at internal call sites).
 */
interface SurfaceRuntimeOptions extends SurfaceOptions {
  /** Exact scope identity source (legacy `<ownerId>:<kind>-scope` family). */
  scopeKey?: string;
  /** Surface lifecycle id (`$surface.dialogId`/`$surface.drawerId`). */
  surfaceId?: string;
  /** Scope provenance (legacy `dialog`/`drawer`; `sheet` maps to `dialog`). */
  source?: ScopeRef['source'];
}

interface SurfaceChildRequest {
  parent: ScopeRef;
  kind: SurfaceKind;
  patch: Record<string, unknown>;
  scopeKey: string;
  pathSuffix: string;
  isolate: boolean;
  source: ScopeRef['source'];
}

type SurfaceChildFactory = (request: SurfaceChildRequest) => ScopeRef;

const DEFAULT_FACTORY_KEY = '#default';
const surfaceFactories = new Map<string, SurfaceChildFactory>();

/**
 * Register the child-scope factory for one runtime id (runtime-factory passes
 * its `runtime.createChildScope` so owned-scope dispose bookkeeping and the
 * debug scope-store registry stay intact). `#default` registers the bare
 * `createScopeRef` fallback used by kernel-level tests.
 */
export function __registerSurfaceChildScopeFactory(
  runtimeId: string | undefined,
  factory: SurfaceChildFactory | undefined,
): void {
  const key = runtimeId ?? DEFAULT_FACTORY_KEY;
  if (factory) {
    surfaceFactories.set(key, factory);
  } else {
    surfaceFactories.delete(key);
  }
}

/** Registered by `scope.ts` at module evaluation (runtime-only edge). */
export function __registerDefaultSurfaceChildScopeFactory(factory: SurfaceChildFactory): void {
  surfaceFactories.set(DEFAULT_FACTORY_KEY, factory);
}

/** Test-only registry size probe (WI10 dispose-unregister regression pin; not barrel-exported). */
export function __getSurfaceChildScopeFactoryRegistrySizeForTests(): number {
  return surfaceFactories.size;
}

function resolveChildFactory(parent: ScopeRef): SurfaceChildFactory {
  const runtimeId = (parent.store as { __runtimeId__?: string } | undefined)?.__runtimeId__;
  return (
    (runtimeId !== undefined ? surfaceFactories.get(runtimeId) : undefined) ??
    surfaceFactories.get(DEFAULT_FACTORY_KEY) ??
    undefined
  ) as SurfaceChildFactory;
}

interface SurfaceLocalsState {
  params: Record<string, unknown>;
  dialogId?: string;
  drawerId?: string;
}

/**
 * Register the readonly `$surface` locals entry (§2.3/§2.6): `{ params,
 * dialogId?, drawerId? }` resolved through the WI5 channel — head-segment
 * interception keeps it out of `readOwn()`, writes throw. The lifecycle ids
 * are filled in by the caller (declarative: at construction; imperative:
 * after `surfaceRuntime.open` returns) through
 * `__setSurfaceLifecycleId__`.
 */
function attachSurfaceLocals(scope: ScopeRef, state: SurfaceLocalsState): void {
  const channel = attachLocalsChannel(scope);
  let cached: Record<string, unknown> | undefined;
  let cachedVersion = -1;
  const entry: LocalsEntry = {
    get() {
      const version = channel.version;
      if (cached && cachedVersion === version) {
        return cached;
      }
      const view: Record<string, unknown> = { params: state.params };
      if (state.dialogId !== undefined) {
        view.dialogId = state.dialogId;
      }
      if (state.drawerId !== undefined) {
        view.drawerId = state.drawerId;
      }
      cached = view;
      cachedVersion = version;
      return view;
    },
    subscribe(_listener: () => void) {
      // Readonly views have no write path; invalidation flows through the
      // channel version.
      return () => undefined;
    },
    version() {
      return cached;
    },
  };
  channel.register('$surface', entry);
  const host = scope as ScopeRef & {
    __setSurfaceLifecycleId__?: (ids: { dialogId?: string; drawerId?: string }) => void;
  };
  host.__setSurfaceLifecycleId__ = (ids) => {
    if (ids.dialogId !== undefined) {
      state.dialogId = ids.dialogId;
    }
    if (ids.drawerId !== undefined) {
      state.drawerId = ids.drawerId;
    }
    cached = undefined;
    getLocalsChannel(scope)?.touch();
  };
}

type SurfaceHost = ScopeRef & {
  surface?: (kind: SurfaceKind, options?: SurfaceRuntimeOptions) => ScopeRef;
};

/**
 * Attach the internal `surface(kind, options)` extension used by the
 * imperative (action-adapter) and declarative (use-surface-renderer) paths —
 * same attachment mechanism as `project()`/`__createItemScope__`. Plain
 * enumerable assignment survives `{ ...realScope, ...mock }` fixture
 * composition.
 */
export function attachSurfaceExtension(scope: ScopeRef): void {
  const holder = scope as SurfaceHost;
  if (typeof holder.surface === 'function') {
    return;
  }
  holder.surface = function surface(
    this: ScopeRef,
    kind: SurfaceKind,
    options: SurfaceRuntimeOptions = {},
  ): ScopeRef {
    const scopeKey = options.scopeKey ?? `${this.id}:${kind}-scope`;
    const child = resolveChildFactory(this)({
      parent: this,
      kind,
      patch: options.data ?? {},
      scopeKey,
      pathSuffix: kind,
      isolate: options.isolate === true,
      source: options.source ?? (kind === 'drawer' ? 'drawer' : 'dialog'),
    });
    attachSurfaceLocals(child, {
      params: options.params ?? {},
      dialogId: options.surfaceId,
      drawerId: kind === 'drawer' ? options.surfaceId : undefined,
    });
    return child;
  };
}
