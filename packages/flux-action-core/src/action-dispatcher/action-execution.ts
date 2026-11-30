import type {
  ActionContext,
  ActionResult,
  ActionSchema,
  ActionOutcome,
  CompiledActionNode,
  CompiledActionProgram,
} from '@nop-chaos/flux-core';
import { withRetry, withTimeout } from '../operation-control.js';
import {
  classifyActionResult,
  createActionKey,
  createCancelledResult,
  createInteractionId,
  createTimedOutResult,
  createBranchEvaluationBindings,
  getNumericControl,
  getRetryControl,
  isFailureClass,
  mergeEvaluationBindings,
  resolveActionControl,
  shouldRunActionWhen,
  isAbortError,
} from '../action-core.js';
import {
  cancelPendingDebounce,
  composeAbortSignals,
  scheduleDebounce,
} from '@nop-chaos/flux-core';
import type { ActionDispatcherConfig, ActionDispatcherContext } from './types.js';
import {
  isRequestBackedAction,
  normalizeCompiledActionProgram,
  applyActionControl,
} from './program-utils.js';
import { runBuiltInAction } from './built-in-actions.js';
import { runComponentAction, runNamespacedAction, runNamedAction } from './action-runners.js';
import {
  caughtFailureResults,
  describeActionFailure,
  reportActionError,
  reportUnhandledFailureClass,
} from './action-diagnostics.js';

// [Plan 444 / 02-N2] Extraction evaluation: this file (~688 lines) implements the action
// dispatch pipeline as a clear call chain: dispatch → runActionWithDebounce →
// runSingleActionWithRetry → runSingleActionWithTimeout → runSingleAction → built-in/
// component/named/namespaced runners. Utility functions (mergeAbortSignals, reportActionError〔action-diagnostics.ts〕,
// reportUnhandledFailureClass, etc.) are small and well-scoped. The dispatch function handles
// then/onError/onSettled branching which is the core of action sequencing and shares the
// ActionDispatcherContext throughout. Splitting would break the natural pipeline readability.
// Decision: current cohesion is acceptable, no extraction needed.


function createFailureError(message: string, cause?: unknown): Error {
  const error = new Error(message);

  if (cause !== undefined) {
    (error as Error & { cause?: unknown }).cause = cause;
  }

  return error;
}

function createParallelFailureError(result: ActionResult): Error {
  if (result.error instanceof Error) {
    return result.error;
  }

  const message =
    typeof result.error === 'string' && result.error.length > 0
      ? result.error
      : result.cancelled
        ? 'Parallel action was cancelled'
        : result.timedOut
          ? 'Parallel action timed out'
          : 'Parallel action failed';

  return createFailureError(message, result);
}

function hasOwnDefined<T extends object, K extends keyof T>(value: T, key: K): boolean {
  return Object.prototype.hasOwnProperty.call(value, key) && value[key] !== undefined;
}

function getFailureMetadata(
  error: unknown,
): Partial<Pick<ActionResult, 'componentId' | 'componentName' | 'componentType' | 'namespace' | 'sourceScopeId' | 'providerKind'>> {
  const errorMetadata =
    error && typeof error === 'object' ? (error as Partial<ActionResult>) : undefined;

  return {
    componentId: errorMetadata?.componentId,
    componentName: errorMetadata?.componentName,
    componentType: errorMetadata?.componentType,
    namespace: errorMetadata?.namespace,
    sourceScopeId: errorMetadata?.sourceScopeId,
    providerKind: errorMetadata?.providerKind,
  };
}

function mergeAbortSignals(rootSignal: AbortSignal, actionSignal?: AbortSignal): {
  signal: AbortSignal;
  cleanup: () => void;
} {
  const noop = { signal: rootSignal, cleanup() {} };

  if (!actionSignal || actionSignal === rootSignal) {
    return noop;
  }

  if (rootSignal.aborted) {
    return noop;
  }

  if (actionSignal.aborted) {
    return { signal: actionSignal, cleanup() {} };
  }

  // Dual-live: delegate to the shared flux-core primitive. `detachable: true`
  // forces the manual listener composite so the cleanup below (invoked from
  // dispatch's finally) is the only teardown mechanism — the root signal is
  // page-lifetime, so a noop cleanup would leak listeners per dispatch and
  // re-expose late root aborts (plan 583 张力点③).
  return composeAbortSignals([rootSignal, actionSignal], { detachable: true });
}

// plan 841 错⑤: single source of truth for the synthetic branch event types
// (previously hardcoded inline in the branch logic).


function preserveCaughtFailureMarker(source: ActionResult | undefined, target: ActionResult): ActionResult {
  if (source && caughtFailureResults.has(source)) {
    caughtFailureResults.add(target);
  }

  return target;
}

async function runParallelActions(
  ctx: ActionDispatcherContext,
  action: CompiledActionNode,
  actionCtx: ActionContext,
): Promise<ActionResult | undefined> {
  if (!action.parallel || action.parallel.length === 0) {
    return undefined;
  }

  // Formal spec §parallel: one result per child, siblings never cancelled by a
  // failing child. A child can still reject (a timed request-backed child
  // rejects with AbortError when the batch is aborted), so each branch is
  // normalized here instead of letting Promise.all drop the whole aggregate.
  // P1-MA2.1-001: each parallel branch gets a branch-scoped debounce key suffix.
  // The global `owner:action:target` key pool would make same-key siblings cancel
  // each other's pending debounce (later branch wins, earlier branch silently
  // resolves `cancelled:true` without running its body), violating the formal
  // spec §parallel contract: one result per child, siblings never cancelled.
  // Sequential dispatch keeps the unsuffixed key, so cross-dispatch debounce
  // coalescing semantics are unchanged.
  const results = await Promise.all(
    action.parallel.map((entry, branchIndex) =>
      runActionWithDebounce(ctx, entry, {
        ...actionCtx,
        interactionId: actionCtx.interactionId ?? createInteractionId(),
        signal: actionCtx.signal,
        prevResult: actionCtx.prevResult,
      }, `parallel:${branchIndex}`).catch((error: unknown): ActionResult =>
        isAbortError(error) ? createCancelledResult(error) : { ok: false, error },
      ),
    ),
  );

  const representativeFailure = results.find(
    (result) => isFailureClass(result),
  );
  const representativeError =
    representativeFailure ? createParallelFailureError(representativeFailure) : undefined;

  const aggregate: ActionResult = {
    ok: results.every((result) => !isFailureClass(result)),
    data: results,
    results,
    error: representativeError,
  };

  // FM-012: preserve cancellation identity across the aggregate boundary. When
  // no child failed outright, the batch terminated through cancel/timeout paths
  // and the aggregate must carry those flags — otherwise an all-cancelled batch
  // is indistinguishable from a real failure downstream (H35 keeps it
  // failure-class either way, so cleanup hooks are unaffected). A batch with a
  // genuine failure keeps pure failure classification.
  if (!results.some((result) => classifyActionResult(result) === 'failure')) {
    if (results.some((result) => result.cancelled)) {
      aggregate.cancelled = true;
    }
    if (results.some((result) => result.timedOut)) {
      aggregate.timedOut = true;
    }
  }

  return aggregate;
}

async function runSingleAction(
  ctx: ActionDispatcherContext,
  action: CompiledActionNode,
  actionCtx: ActionContext,
  signal?: AbortSignal,
): Promise<ActionResult> {
  const startedAt = Date.now();
  const result = await executeSingleAction(ctx, action, actionCtx, signal);
  emitAfterAction(ctx, action, actionCtx, result, startedAt);
  return result;
}

function normalizeOutcomeEvent(event: ActionContext['event']): { event?: { type: string; payload: Record<string, unknown> } } {
  if (!event || typeof event.type !== 'string') return {};
  const payload: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(event)) {
    if (['type', 'nativeEvent', 'currentTarget', 'target', 'preventDefault', 'stopPropagation'].includes(key)) continue;
    if (value === null || ['string', 'number', 'boolean'].includes(typeof value)) {
      payload[key] = value;
    }
  }
  return { event: { type: event.type, payload } };
}

function emitAfterAction(
  ctx: ActionDispatcherContext,
  action: CompiledActionNode,
  actionCtx: ActionContext,
  result: ActionResult,
  startedAt: number,
): void {
  const plugins = ctx.plugins;
  if (!plugins || plugins.length === 0) {
    return;
  }
  const outcome: ActionOutcome = {
    action: action.source,
    status: result.ok ? 'success' : 'failed',
    durationMs: Math.max(0, Date.now() - startedAt),
    ...(result.ok ? {} : { error: { message: result.error instanceof Error ? result.error.message : String(result.error) } }),
    ...(actionCtx.interactionId ? { interactionId: actionCtx.interactionId } : {}),
    ...normalizeOutcomeEvent(actionCtx.event),
  };
  for (const plugin of plugins) {
    plugin.afterAction?.(outcome);
  }
}

async function executeSingleAction(
  ctx: ActionDispatcherContext,
  action: CompiledActionNode,
  actionCtx: ActionContext,
  signal?: AbortSignal,
): Promise<ActionResult> {
  const effectiveSignal = signal ?? actionCtx.signal;
  const activeCtx =
    effectiveSignal && actionCtx.signal !== effectiveSignal
      ? { ...actionCtx, signal: effectiveSignal }
      : actionCtx;

  try {
    const processedAction =
      (ctx.plugins?.length ?? 0) > 0
        ? normalizeCompiledActionProgram(
            await (ctx.plugins ?? []).reduce<Promise<ActionSchema>>(
              async (currentPromise, plugin) => {
                const current = await currentPromise;
                return plugin.beforeAction ? plugin.beforeAction(current, activeCtx) : current;
              },
              Promise.resolve(action.source),
            ),
            ctx,
          ).nodes[0]!
        : action;

    if (!shouldRunActionWhen(processedAction, activeCtx, ctx.evaluator)) {
      return {
        ok: true,
        skipped: true,
      };
    }

    if (processedAction.parallel && processedAction.parallel.length > 0) {
      const parallelResult = await runParallelActions(ctx, processedAction, activeCtx);
      if (parallelResult) {
        return parallelResult;
      }
    }

    const builtInResult = await runBuiltInAction(
      processedAction,
      activeCtx,
      effectiveSignal,
      ctx,
    );
    if (builtInResult) {
      return builtInResult;
    }

    const componentResult = await runComponentAction(processedAction, activeCtx, ctx);
    if (componentResult) {
      return componentResult;
    }

    const namedResult = await runNamedAction(processedAction, activeCtx, ctx);
    if (namedResult) {
      return namedResult;
    }

    const namespacedResult = await runNamespacedAction(processedAction, activeCtx, ctx);
    if (namespacedResult) {
      return namespacedResult;
    }

    return {
      ok: false,
      error: new Error(`Unsupported action: ${processedAction.action}`),
    };
    // Errors routed through action execution state machine — internal state transitions
  } catch (error) {
    if (isAbortError(error)) {
      const result = createCancelledResult(error);
      return result;
    }

    reportActionError(ctx, error, activeCtx);

    const metadata = getFailureMetadata(error);

    const result = {
      ok: false,
      error,
      ...metadata,
    };
    caughtFailureResults.add(result);
    return result;
  }
}

function runActionWithDebounce(
  ctx: ActionDispatcherContext,
  action: CompiledActionNode,
  actionCtx: ActionContext,
  debounceKeySuffix?: string,
): Promise<ActionResult> {
  const debounceMs = getNumericControl(action.control?.debounce);

  if (!debounceMs || debounceMs <= 0) {
    return runSingleActionWithRetry(ctx, action, actionCtx);
  }

  const key = debounceKeySuffix
    ? `${createActionKey(action, actionCtx)}#${debounceKeySuffix}`
    : createActionKey(action, actionCtx);

  cancelPendingDebounce(ctx.pendingDebounces, key, createCancelledResult());

  return scheduleDebounce<string, ActionResult>(ctx.pendingDebounces, key, debounceMs, () =>
    runSingleActionWithRetry(ctx, action, actionCtx),
  );
}

async function runSingleActionWithRetry(
  ctx: ActionDispatcherContext,
  action: CompiledActionNode,
  actionCtx: ActionContext,
): Promise<ActionResult> {
  if (isRequestBackedAction(action)) {
    const result = await runSingleActionWithTimeout(ctx, action, actionCtx);
    const resultWithRetry = result as { attempts?: unknown; failureCount?: unknown };
    const errorWithRetry = result.error as
      | { attempts?: unknown; failureCount?: unknown }
      | undefined;

    return preserveCaughtFailureMarker(result, {
      ...result,
      attempts:
        typeof resultWithRetry.attempts === 'number'
          ? resultWithRetry.attempts
          : typeof errorWithRetry?.attempts === 'number'
            ? errorWithRetry.attempts
            : result.attempts,
      failureCount:
        typeof resultWithRetry.failureCount === 'number'
          ? resultWithRetry.failureCount
          : typeof errorWithRetry?.failureCount === 'number'
          ? errorWithRetry.failureCount
          : result.failureCount,
    });
  }

  const retry = getRetryControl(action.control?.retry);
  try {
    const {
      result: lastResult,
      attempts,
      failureCount,
      lastFailureReason,
    } = await withRetry(
      () => runSingleActionWithTimeout(ctx, action, actionCtx),
      {
        times: retry?.times ?? 0,
        delay: retry?.delay ?? 0,
        strategy: retry?.strategy ?? 'fixed',
        maxDelay: retry?.maxDelay,
        signal: actionCtx.signal,
      },
      (result) => Boolean(result.ok || result.skipped || result.cancelled || result.timedOut),
    );
    const lastResultWithRetry = lastResult as { attempts?: unknown; failureCount?: unknown } | undefined;
    const preservedAttempts =
      attempts > 1 || failureCount > 0
        ? attempts
        : typeof lastResultWithRetry?.attempts === 'number'
          ? lastResultWithRetry.attempts
          : attempts;
    const preservedFailureCount =
      attempts > 1 || failureCount > 0
        ? failureCount
        : typeof lastResultWithRetry?.failureCount === 'number'
          ? lastResultWithRetry.failureCount
          : failureCount;

    if (failureCount > 0) {
      reportActionError(ctx, lastFailureReason ?? lastResult?.error ?? new Error('Action retries failed'), actionCtx);
    }

    return preserveCaughtFailureMarker(lastResult, {
      ...(lastResult ?? { ok: false, error: new Error('Action failed without result') }),
      attempts: preservedAttempts,
      failureCount: preservedFailureCount,
      error: lastResult?.error ?? lastFailureReason,
    });
  } catch (error) {
    if (isAbortError(error)) {
      const errorWithRetry = error as { attempts?: unknown; failureCount?: unknown };
      return {
        ...createCancelledResult(error),
        attempts: typeof errorWithRetry.attempts === 'number' ? errorWithRetry.attempts : undefined,
        failureCount:
          typeof errorWithRetry.failureCount === 'number'
            ? errorWithRetry.failureCount
            : undefined,
      };
    }

    throw error;
  }
}

function runSingleActionWithTimeout(
  ctx: ActionDispatcherContext,
  action: CompiledActionNode,
  actionCtx: ActionContext,
): Promise<ActionResult> {
  const timeoutMs = getNumericControl(action.control?.timeout);

  if (!timeoutMs || timeoutMs <= 0) {
    return runSingleAction(ctx, action, actionCtx);
  }

  return withTimeout(
    (signal) => runSingleAction(ctx, action, actionCtx, signal),
    timeoutMs,
    () => createTimedOutResult(new Error(`Action timed out after ${timeoutMs}ms`)),
    actionCtx.signal,
  );
}

async function dispatch(
  ctx: ActionDispatcherContext,
  action: ActionSchema | ActionSchema[] | CompiledActionProgram,
  actionCtx: ActionContext,
): Promise<ActionResult> {
  const { signal: mergedSignal, cleanup: mergedSignalCleanup } = mergeAbortSignals(
    ctx.rootAbortController.signal,
    actionCtx.signal,
  );
  const baseActionCtx =
    mergedSignal === actionCtx.signal ? actionCtx : { ...actionCtx, signal: mergedSignal };
  const actions = normalizeCompiledActionProgram(action, ctx).nodes;
  let previous: ActionResult = { ok: true };

  try {
    for (const current of actions) {
      if (baseActionCtx.signal?.aborted) {
        previous = createCancelledResult(baseActionCtx.signal.reason);
        break;
      }

      const currentActionCtx = {
        ...baseActionCtx,
        interactionId: baseActionCtx.interactionId ?? createInteractionId(),
        prevResult: previous,
        evaluationBindings: baseActionCtx.evaluationBindings,
      };
      const normalizedAction = applyActionControl(current, resolveActionControl(current));
      const result = await runActionWithDebounce(ctx, normalizedAction, currentActionCtx);
      const resultClass = classifyActionResult(result);

      previous = result;

      const branchBindings = mergeEvaluationBindings(
        actionCtx.evaluationBindings,
        createBranchEvaluationBindings(result, currentActionCtx.prevResult),
      );

      if (resultClass === 'success' && normalizedAction.then) {
        previous = await dispatch(
          ctx,
          {
            nodes: normalizedAction.then,
            isFullyStatic: false,
          },
          {
            ...baseActionCtx,
            interactionId: currentActionCtx.interactionId,
            prevResult: result,
            evaluationBindings: branchBindings,
          },
        );
      } else if (isFailureClass(result) && normalizedAction.onError) {
        const eventType =
          typeof (actionCtx.event as { type?: unknown } | undefined)?.type === 'string'
            ? (actionCtx.event as { type: string }).type
            : 'actionError';
        try {
          previous = await dispatch(
            ctx,
            {
              nodes: normalizedAction.onError,
              isFullyStatic: false,
            },
            {
              ...baseActionCtx,
              interactionId: currentActionCtx.interactionId,
              prevResult: result,
              event: {
                ...(baseActionCtx.event && typeof baseActionCtx.event === 'object'
                  ? (baseActionCtx.event as Record<string, unknown>)
                  : {}),
                type: eventType,
                result,
                error: result.error,
                prevResult: currentActionCtx.prevResult,
              },
              evaluationBindings: branchBindings,
            },
          );

          if (classifyActionResult(previous) === 'failure') {
            previous = preserveCaughtFailureMarker(result, {
              ...result,
              onErrorError: hasOwnDefined(previous, 'error') ? previous.error : previous,
            });
          }
          // Errors routed through action execution state machine — internal state transitions
        } catch (error) {
          reportActionError(ctx, error, currentActionCtx);

          previous = preserveCaughtFailureMarker(result, {
            ...result,
            onErrorError: error,
          });
        }
      }

      reportUnhandledFailureClass(ctx, currentActionCtx, result, Boolean(normalizedAction.onError));

      if ((resultClass === 'success' || isFailureClass(result)) && normalizedAction.onSettled) {
        const settledEventType = isFailureClass(result) ? 'actionSettledError' : 'actionSettled';

        try {
          const settledResult = await dispatch(
            ctx,
            {
              nodes: normalizedAction.onSettled,
              isFullyStatic: false,
            },
            {
              ...baseActionCtx,
              interactionId: currentActionCtx.interactionId,
              prevResult: result,
              event: {
                ...(baseActionCtx.event && typeof baseActionCtx.event === 'object'
                  ? (baseActionCtx.event as Record<string, unknown>)
                  : {}),
                type: settledEventType,
                result,
                error: isFailureClass(result) ? result.error : undefined,
                prevResult: currentActionCtx.prevResult,
                settled: true,
              },
              evaluationBindings: branchBindings,
            },
          );

          if (classifyActionResult(settledResult) === 'failure') {
            previous = {
              ...previous,
              settledError: settledResult.error,
            };
          }
        } catch (error) {
          reportActionError(ctx, error, currentActionCtx);

          const message = describeActionFailure(error);
          ctx.getEnv().notify('error', message);

          previous = {
            ...previous,
            settledError: error,
          };
        }
      }

      if (isFailureClass(result) && !normalizedAction.control?.continueOnError) {
        return hasOwnDefined(previous, 'onErrorError') ? previous : result;
      }
    }

    return previous;
  } finally {
    mergedSignalCleanup();
  }
}

export function createActionDispatcher(config: ActionDispatcherConfig) {
  const ctx: ActionDispatcherContext = {
    getEnv: config.getEnv,
    plugins: config.plugins,
    onActionError: config.onActionError,
    monitor: config.monitor,
    evaluator: config.evaluator,
    adapter: config.adapter,
    expressionCompiler: config.expressionCompiler,
    actionProgramCompiler: config.actionProgramCompiler,
    compiledProgramCache: new WeakMap(),
    pendingDebounces: new Map(),
    rootAbortController: new AbortController(),
  };

  return {
    dispatch: (
      action: ActionSchema | ActionSchema[] | CompiledActionProgram,
      actionCtx: ActionContext,
    ) => dispatch(ctx, action, actionCtx),
    getAbortSignal() {
      return ctx.rootAbortController.signal;
    },
    dispose() {
      if (!ctx.rootAbortController.signal.aborted) {
        ctx.rootAbortController.abort();
      }
      const cancelledResult = createCancelledResult();
      for (const [, pending] of ctx.pendingDebounces) {
        if (pending.timer != null) clearTimeout(pending.timer);
        pending.resolve(cancelledResult);
      }
      ctx.pendingDebounces.clear();
    },
  };
}
