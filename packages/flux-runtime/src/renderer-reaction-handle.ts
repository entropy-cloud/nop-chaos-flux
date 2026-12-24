import {
  type AbortSignalLike,
  composeManagedAbortSignal,
} from './abort-signal-helpers.js';
import {
  type ActionContext,
  type ActionResult,
  type ActionSchema,
  type CompiledActionProgram,
  type CompiledReaction,
  type CompiledReactionPlan,
  type CompiledRuntimeValue,
  type ForceableReactionRegistration,
  type ReactionHandle,
  type ReactionHandleConfigureOptions,
  type ReactionHandleDebugState,
  type RendererRuntime,
  type ScopeRef,
} from '@nop-chaos/flux-core';
import { normalizeRootPaths } from '@nop-chaos/flux-core';
import { createRootDependencySet } from './scope-change.js';
import { subscribeScopeDeps } from './state-kernel/scope-subscribe-deps.js';

/**
 * Synthetic static watch value used to register renderer-owned reactions.
 *
 * The runtime's own scope subscription (inside `registerReaction`) never
 * produces a real fire for this watch: the synthesized value is always `true`,
 * so after the first evaluation `changed` is always false (unless forced).
 * All firing goes through `ForceableReactionRegistration.force(paths)` driven
 * by the wrapper's own scope subscription below.
 */
const SYNTHETIC_WATCH = {
  kind: 'static' as const,
  isStatic: true as const,
  node: { kind: 'static-node' as const, value: true },
  value: true,
};

/**
 * Convert a `CompiledReactionPlan` (from a `kind: 'reaction'` field) into the
 * `CompiledReaction` shape expected by `registerReaction`. The conversion:
 *  - synthesises a static watch (`SYNTHETIC_WATCH`),
 *  - forces `immediate: false` (renderer owns initial-fire via `ready()`),
 *  - drops `when` / `debounce` / `once` / `control` (v1 unsupported on this path),
 *  - carries `dependsOn` through so the underlying registration knows its roots.
 */
export function planToCompiledReaction(plan: CompiledReactionPlan): CompiledReaction {
  return {
    id: '',
    watch: SYNTHETIC_WATCH as CompiledRuntimeValue<unknown>,
    action: plan.action,
    ...(plan.dependsOn.length > 0 ? { dependsOn: plan.dependsOn } : {}),
  };
}

type ReactionHandlePhase = ReactionHandleDebugState['phase'];

/**
 * Create a renderer-owned `ReactionHandle` for a `kind: 'reaction'` field.
 *
 * The handle wraps `runtime.registerReaction` with a synthesised static watch
 * and self-subscribes to scope changes on `dependsOn` roots. It owns:
 *  - the ready/pause state machine (`initial-paused` → `ready` → `explicit-paused` → `disposed`),
 *  - `ignoreWritesTo` filtering of self-writes,
 *  - per-fire `AbortController` chain (new dispatch aborts previous in-flight),
 *  - pending-change accumulation during pause + single flush on final resume.
 *
 * @see docs/plans/2026-07-07-loadAction-reaction-kind-plan.md
 */
export function createRendererReactionHandle(input: {
  id: string;
  compiledReactionPlan: CompiledReactionPlan;
  scope: ScopeRef;
  dispatch: (
    action: ActionSchema | ActionSchema[] | CompiledActionProgram,
    ctx?: Partial<ActionContext>,
  ) => Promise<ActionResult>;
  runtime: RendererRuntime;
  initialReadyState?: 'paused' | 'ready';
}): ReactionHandle {
  const plan = input.compiledReactionPlan;
  const ignoreWritesTo = plan.ignoreWritesTo;
  const dependsOnRoots = plan.dependsOn;
  const dependencySet = createRootDependencySet(dependsOnRoots);
  // docs/testing/2026/10-10.md #41: an empty dependsOn must fail CLOSED. The
  // compiler already emits invalid-reaction-deps for a missing/empty set, so a
  // reaction reaching runtime without one has no declared trigger surface —
  // treating that as "fire on every visible scope change" turned any unrelated
  // ancestor publication (e.g. a valuesPath form writing wizardData.*) into a
  // reactive trigger, feeding fetch → state-write → fetch loops (observed as a
  // 30s+ main-thread jam when a picker's popup CRUD mounted inside a wizard
  // step form). Imperative dispatch, ready()/force() flushes, and renderer
  // state-driven refetch (CRUD's own load effect) are unaffected.
  const hasDeclaredDependencies = dependencySet !== undefined;
  const ignoredRootsSet =
    ignoreWritesTo && ignoreWritesTo.length > 0 ? new Set(ignoreWritesTo) : undefined;

  let phase: ReactionHandlePhase =
    input.initialReadyState === 'ready' ? 'ready' : 'initial-paused';
  let pauseCount = 0;
  let fireCount = 0;
  let pendingChange = false;
  let pendingChangedPaths: string[] = [];

  /**
   * Optional evaluation-bindings provider, set by the renderer (e.g. CRUD)
   * after the handle is created. When the reactive/force path fires, the
   * provider is called to inject the renderer's current internal state
   * (pagination, query, sort, etc.) into the action's evaluationBindings.
   * This ensures that reactive triggers (external binding changes) and
   * manual refresh (force/reload) produce actions with the same context
   * as imperative dispatch.
   */
  let bindingsProvider: (() => Record<string, unknown>) | undefined;
  /**
   * Renderer-declared additional ignored write roots (merged with the
   * plan-level `ignoreWritesTo`). The renderer (e.g. CRUD) declares the scope
   * paths it owns itself — writes to those paths (internal state bookkeeping,
   * status publication, etc.) must not re-trigger the reaction, otherwise a
   * captured load result would feed a fetch → state write → fetch loop.
   */
  let rendererIgnoreRoots: readonly string[] | undefined;
  /**
   * Optional dispatch-scope override set by the renderer (e.g. CRUD). When set,
   * every dispatch (imperative, force, and reactive triggers) runs against this
   * scope instead of the registration scope, so the action's request layer
   * (includeScope extraction, expression resolution) sees the renderer's own
   * virtual scope projection.
   */
  let scopeOverride: ScopeRef | undefined;
  /**
   * Optional load lifecycle callbacks set by the renderer (e.g. CRUD). `onStart`
   * fires before each dispatch; `onSettle` receives every dispatch result —
   * including reactive `force()` triggers whose results the underlying reaction
   * registry would otherwise drop. This is what makes renderer-owned reactions
   * able to capture fetched data regardless of which path fired the dispatch.
   */
  let loadCallbacks:
    | {
        onStart?: () => void;
        onSettle?: (result: ActionResult) => void;
      }
    | undefined;

  // Lifecycle abort controller — fires once on dispose, aborts every in-flight dispatch.
  const lifecycleController = new AbortController();
  // Per-fire abort controller — only the most recent dispatch's controller is active.
  let inFlightController: AbortController | undefined;

  function flushPending(): void {
    if (!pendingChange) {
      return;
    }
    pendingChange = false;
    const paths = pendingChangedPaths;
    pendingChangedPaths = [];
    fireCount += 1;
    registration.force(paths.length > 0 ? paths : dependsOnRoots);
  }

  // WI12: the plan-level + renderer-level ignore-roots filtering and the
  // dependency hit test moved into the subscription entry below (single-layer
  // entry-level ignoreRoots = union of the two layers; sequential two-layer
  // filtering is order-equivalent to the union filter). The handle receives
  // the filtered change with the filtered paths — the fail-closed gate,
  // ready/pending branching, and filtered-paths passthrough are unchanged.
  function handleScopeChange(filtered: { paths: readonly string[] }): void {
    if (phase === 'disposed') {
      return;
    }

    // No declared dependsOn → no reactive triggers at all (fail-closed).
    if (!hasDeclaredDependencies) {
      return;
    }

    if (phase === 'ready') {
      fireCount += 1;
      registration.force(filtered.paths);
      return;
    }

    // initial-paused or explicit-paused: accumulate pending.
    pendingChange = true;
    for (const p of filtered.paths) {
      pendingChangedPaths.push(p);
    }
  }

  // Wrap dispatch to inject per-fire AbortController + abort chain.
  const dispatchWithAbortChain = async (
    action: ActionSchema | ActionSchema[] | CompiledActionProgram,
    ctx?: Partial<ActionContext>,
  ): Promise<ActionResult> => {
    if (phase === 'disposed' || lifecycleController.signal.aborted) {
      return {
        ok: false,
        cancelled: true,
        error: new Error(`ReactionHandle disposed (id: ${input.id})`),
      };
    }

    // Abort previous in-flight; start a new per-fire controller.
    inFlightController?.abort();
    const perFire = new AbortController();
    inFlightController = perFire;

    const signals: AbortSignalLike[] = [lifecycleController.signal, perFire.signal];
    const externalSignal = ctx?.signal;
    if (externalSignal) {
      signals.push(externalSignal);
    }
    const combinedSignal = composeManagedAbortSignal(signals);

    // Merge callback bindings (from renderer, e.g. CRUD state) with explicit
    // ctx bindings. Explicit bindings (from handle.dispatch) take priority over
    // callback bindings; callback bindings fill in the gaps for reactive/force
    // triggers that don't have renderer context.
    const callbackBindings = bindingsProvider?.() ?? {};

    loadCallbacks?.onStart?.();
    try {
      const result = await input.dispatch(action, {
        ...ctx,
        signal: combinedSignal,
        scope: scopeOverride ?? ctx?.scope ?? input.scope,
        evaluationBindings: { ...callbackBindings, ...ctx?.evaluationBindings },
      });
      // P1-MA2.1-016: only the newest in-flight dispatch may settle the
      // renderer's load lifecycle — a superseded run (replaced by a newer
      // dispatch) or a disposed handle must never overwrite fresh data.
      // (`phase` is read fresh after the await; TS's pre-await narrowing is
      // deliberately bypassed because dispose() may run during the dispatch.)
      const settledPhase = phase as ReactionHandlePhase;
      if (inFlightController === perFire && settledPhase !== 'disposed') {
        loadCallbacks?.onSettle?.(result);
      }
      return result;
    } catch (error) {
      // Surface synchronous/transport failures to the renderer's load lifecycle
      // so loading/error state can be settled uniformly; re-throw so callers
      // (and the reaction registry's own error handling) see the failure too.
      const isAbortFailure =
        error instanceof Error && (error.name === 'AbortError' || /abort/i.test(error.message));
      const catchPhase = phase as ReactionHandlePhase;
      if (inFlightController === perFire && catchPhase !== 'disposed') {
        loadCallbacks?.onSettle?.({
          ok: false,
          // P1-MA2.1-016: an AbortError from a superseded/per-fire abort is a
          // cancellation, not a hard failure — preserve `cancelled: true` so
          // consumers (e.g. CRUD) filter it instead of raising error state.
          ...(isAbortFailure ? { cancelled: true } : {}),
          error: error instanceof Error ? error : new Error(String(error)),
        });
      }
      throw error;
    }
  };

  // Register the underlying reaction with synthesised static watch.
  // The implementation returns a ForceableReactionRegistration (force is hidden
  // behind the ReactionRegistration base type for non-renderer callers).
  const registration: ForceableReactionRegistration = input.runtime.registerReaction({
    id: input.id,
    compiledReaction: planToCompiledReaction(plan),
    scope: input.scope,
    dispatch: dispatchWithAbortChain,
  }) as ForceableReactionRegistration;

  // Self-subscribe to scope changes (the underlying reaction's own subscription
  // never fires for the synthesised static watch). WI12: subscription goes
  // through the state-kernel internal entry with the merged ignore-roots.
  // D-4: `configure({ ignoreWritesTo })` can arrive after creation, so the
  // entry re-registers when the renderer-level roots change.
  let unsubscribe: (() => void) | undefined;
  const subscribeScopeEntry = (): void => {
    unsubscribe?.();
    const mergedIgnoreRoots = (() => {
      if (!ignoredRootsSet && !(rendererIgnoreRoots && rendererIgnoreRoots.length > 0)) {
        return undefined;
      }
      const merged = new Set<string>(ignoredRootsSet);
      if (rendererIgnoreRoots && rendererIgnoreRoots.length > 0) {
        for (const root of normalizeRootPaths(rendererIgnoreRoots)) {
          merged.add(root);
        }
      }
      return merged;
    })();
    unsubscribe = hasDeclaredDependencies
      ? subscribeScopeDeps(
          input.scope,
          { deps: dependencySet, ...(mergedIgnoreRoots ? { ignoreRoots: mergedIgnoreRoots } : {}) },
          handleScopeChange,
        )
      : input.scope.store?.subscribe(handleScopeChange);
  };
  subscribeScopeEntry();

  const handle: ReactionHandle = {
    dispatch(ctx) {
      if (phase === 'disposed') {
        return Promise.resolve({
          ok: false,
          cancelled: true,
          error: new Error(`ReactionHandle disposed (id: ${input.id})`),
        });
      }
      return dispatchWithAbortChain(plan.action, {
        signal: ctx?.signal,
        evaluationBindings: ctx?.evaluationBindings,
        scope: ctx?.scope ?? input.scope,
      });
    },
    force(paths) {
      if (phase === 'disposed') {
        return;
      }
      if (phase !== 'ready') {
        // Accumulate as pending; will flush on ready/resume.
        pendingChange = true;
        if (paths) {
          for (const p of paths) {
            pendingChangedPaths.push(p);
          }
        }
        return;
      }
      fireCount += 1;
      registration.force(paths);
    },
    ready() {
      if (phase !== 'initial-paused') {
        return;
      }
      phase = 'ready';
      flushPending();
    },
    pause() {
      if (phase === 'disposed') {
        return;
      }
      pauseCount += 1;
      if (phase === 'ready') {
        phase = 'explicit-paused';
      }
    },
    resume() {
      if (phase === 'disposed') {
        return;
      }
      if (pauseCount > 0) {
        pauseCount -= 1;
      }
      if (pauseCount === 0 && phase === 'explicit-paused') {
        phase = 'ready';
        flushPending();
      }
    },
    dispose() {
      if (phase === 'disposed') {
        return;
      }
      phase = 'disposed';
      // Adjudication 06-10: the double abort here is intentional and idempotent —
      // lifecycleController tears down the handle's own lifecycle span, while
      // inFlightController cancels whatever request generation is in flight.
      // Aborting an already-aborted controller is a no-op, so disposing twice
      // (or disposing with no in-flight generation) stays safe.
      lifecycleController.abort();
      inFlightController?.abort();
      inFlightController = undefined;
      unsubscribe?.();
      registration.dispose();
      pendingChange = false;
      pendingChangedPaths = [];
    },
    configure(options: ReactionHandleConfigureOptions): void {
      if ('bindingsProvider' in options) {
        bindingsProvider = options.bindingsProvider;
      }
      if ('scopeOverride' in options) {
        scopeOverride = options.scopeOverride;
      }
      if ('ignoreWritesTo' in options) {
        rendererIgnoreRoots = options.ignoreWritesTo;
        if (hasDeclaredDependencies) {
          subscribeScopeEntry();
        }
      }
      if ('loadCallbacks' in options) {
        loadCallbacks = options.loadCallbacks;
      }
    },
    getDebugState(): ReactionHandleDebugState {
      return {
        phase,
        fireCount,
        pauseCount,
        pendingChange,
        pendingChangedPaths,
        disposed: phase === 'disposed',
      };
    },
  };

  return handle;
}
