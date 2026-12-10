import type { ActionContext, ActionResult, ActionSchema, CompiledActionNode } from '@nop-chaos/flux-core';
import { withRetry, withTimeout } from '../operation-control.js';
import {
  classifyActionResult,
  createActionKey,
  createCancelledResult,
  createInteractionId,
  createTimedOutResult,
  getNumericControl,
  getRetryControl,
  isFailureClass,
  shouldRunActionWhen,
  isAbortError,
} from '../action-core.js';
import { cancelPendingDebounce, scheduleDebounce } from '@nop-chaos/flux-core';
import type { ActionDispatcherContext } from './types.js';
import { isRequestBackedAction, normalizeCompiledActionProgram } from './program-utils.js';
import { runBuiltInAction } from './built-in-actions.js';
import { runComponentAction, runNamespacedAction, runNamedAction } from './action-runners.js';
import { caughtFailureResults, reportActionError } from './action-diagnostics.js';
import { createParallelFailureError, getFailureMetadata } from './action-failure-utils.js';
import {
  allocateExecutionId,
  emitAfterAction,
  emitCancelledStep,
  emitQueuedOrSupersededDebounce,
  emitStepOutcome,
  emitStepStart,
  preserveSourceOrigin,
} from './action-provenance.js';

// plan 841 错⑤: single source of truth for the synthetic branch event types
// (previously hardcoded inline in the branch logic).


export function preserveCaughtFailureMarker(source: ActionResult | undefined, target: ActionResult): ActionResult {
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
    action.parallel.map((entry, branchIndex) => {
      const branchExecutionId = allocateExecutionId(ctx);
      return runActionWithDebounce(
        ctx,
        entry,
        {
          ...actionCtx,
          interactionId: actionCtx.interactionId ?? createInteractionId(),
          signal: actionCtx.signal,
          prevResult: actionCtx.prevResult,
        },
        `parallel:${branchIndex}`,
        branchExecutionId,
      ).catch((error: unknown): ActionResult =>
        isAbortError(error) ? createCancelledResult(error) : { ok: false, error },
      );
    }),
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

async function executeSingleAction(
  ctx: ActionDispatcherContext,
  action: CompiledActionNode,
  actionCtx: ActionContext,
  signal?: AbortSignal,
): Promise<ActionResult> {
  const effectiveSignal = signal ?? actionCtx.signal;
  // P1-MA2.1-003: abort may land while a debounced step is waiting out its
  // window — the guard below keeps aborted non-request actions (setValue etc.)
  // from ever reaching their side effects.
  if (effectiveSignal?.aborted) {
    return createCancelledResult(effectiveSignal.reason);
  }
  const activeCtx =
    effectiveSignal && actionCtx.signal !== effectiveSignal
      ? { ...actionCtx, signal: effectiveSignal }
      : actionCtx;

  try {
    const beforeActionPlugins = (ctx.plugins ?? []).filter(
      (plugin) => typeof plugin.beforeAction === 'function',
    );
    let processedAction = action;
    if (beforeActionPlugins.length > 0) {
      let rewrittenBy: string | undefined;
      const rewrittenSchema = await beforeActionPlugins.reduce<Promise<ActionSchema>>(
        async (currentPromise, plugin) => {
          const current = await currentPromise;
          const next = await plugin.beforeAction!(current, activeCtx);
          if (next !== current) {
            rewrittenBy = plugin.name;
          }
          return next;
        },
        Promise.resolve(action.source),
      );
      if (rewrittenSchema !== action.source) {
        const recompiled = normalizeCompiledActionProgram(rewrittenSchema, ctx).nodes[0]!;
        processedAction = preserveSourceOrigin(action, recompiled, rewrittenBy);
      }
    }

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

export function runActionWithDebounce(
  ctx: ActionDispatcherContext,
  action: CompiledActionNode,
  actionCtx: ActionContext,
  debounceKeySuffix?: string,
  stepExecutionId?: string,
): Promise<ActionResult> {
  const executionId = stepExecutionId ?? allocateExecutionId(ctx);
  const parentExecutionId = actionCtx.execution?.executionId;
  const stepCtx: ActionContext = {
    ...actionCtx,
    execution: {
      executionId,
      parentExecutionId,
      attempt: 0,
      interactionId: actionCtx.interactionId,
    },
  };
  const debounceMs = getNumericControl(action.control?.debounce);

  if (!debounceMs || debounceMs <= 0) {
    return runSingleActionWithRetry(ctx, action, stepCtx);
  }

  const key = debounceKeySuffix
    ? `${createActionKey(action, stepCtx)}#${debounceKeySuffix}`
    : createActionKey(action, stepCtx);

  // P1-MA2.1-003: an interaction aborted before the debounce window opens must
  // not queue at all (and must not supersede a coalesced sibling entry).
  if (stepCtx.signal?.aborted) {
    return Promise.resolve(createCancelledResult(stepCtx.signal.reason));
  }

  emitQueuedOrSupersededDebounce(ctx, key, {
    executionId,
    parentExecutionId,
    interactionId: stepCtx.interactionId,
    actionType: action.action,
    source: action.sourceOrigin,
  });
  cancelPendingDebounce(ctx.pendingDebounces, key, createCancelledResult());

  // P1-MA2.1-003: the abort signal is observed for the whole debounce window —
  // an abort cancels the timer, detaches the dispatch listener, and rejects;
  // rejection is normalized back into the ActionResult contract here.
  return scheduleDebounce<string, ActionResult>(
    ctx.pendingDebounces,
    key,
    debounceMs,
    () => {
      ctx.pendingDebounceMeta.delete(key);
      return runSingleActionWithRetry(ctx, action, stepCtx);
    },
    stepCtx.signal,
  ).catch((error: unknown): ActionResult => {
    if (isAbortError(error)) {
      return createCancelledResult(error);
    }
    throw error;
  });
}

async function runSingleActionWithRetry(
  ctx: ActionDispatcherContext,
  action: CompiledActionNode,
  actionCtx: ActionContext,
): Promise<ActionResult> {
  const executionId = actionCtx.execution?.executionId ?? allocateExecutionId(ctx);
  const parentExecutionId = actionCtx.execution?.parentExecutionId;
  const interactionId = actionCtx.interactionId;
  const stepStartedAt = Date.now();

  if (isRequestBackedAction(action)) {
    const attemptCtx: ActionContext = {
      ...actionCtx,
      execution: { executionId, parentExecutionId, attempt: 1, interactionId },
    };
    const attemptStartedAt = Date.now();
    emitStepStart(ctx, action, attemptCtx, 1);
    const result = await runSingleActionWithTimeout(ctx, action, attemptCtx);
    const resultWithRetry = result as { attempts?: unknown; failureCount?: unknown };
    const errorWithRetry = result.error as
      | { attempts?: unknown; failureCount?: unknown }
      | undefined;
    const transportAttempts =
      typeof resultWithRetry.attempts === 'number'
        ? resultWithRetry.attempts
        : typeof errorWithRetry?.attempts === 'number'
          ? errorWithRetry.attempts
          : result.attempts;

    if (!result.skipped) {
      emitStepOutcome(ctx, action, attemptCtx, result, {
        phase: 'attempt-end',
        attempt: 1,
        startedAt: attemptStartedAt,
        transportAttempts,
      });
    }
    emitStepOutcome(ctx, action, attemptCtx, result, {
      phase: 'settled',
      attempt: result.skipped ? 0 : 1,
      startedAt: stepStartedAt,
      transportAttempts,
    });

    return preserveCaughtFailureMarker(result, {
      ...result,
      attempts: transportAttempts,
      failureCount:
        typeof resultWithRetry.failureCount === 'number'
          ? resultWithRetry.failureCount
          : typeof errorWithRetry?.failureCount === 'number'
            ? errorWithRetry.failureCount
            : result.failureCount,
    });
  }

  const retry = getRetryControl(action.control?.retry);
  let attemptCounter = 0;
  try {
    const {
      result: lastResult,
      attempts,
      failureCount,
      lastFailureReason,
    } = await withRetry(
      async () => {
        attemptCounter += 1;
        const currentAttempt = attemptCounter;
        const attemptCtx: ActionContext = {
          ...actionCtx,
          execution: { executionId, parentExecutionId, attempt: currentAttempt, interactionId },
        };
        const attemptStartedAt = Date.now();
        emitStepStart(ctx, action, attemptCtx, currentAttempt);
        const attemptResult = await runSingleActionWithTimeout(ctx, action, attemptCtx);
        if (!attemptResult.skipped) {
          emitStepOutcome(ctx, action, attemptCtx, attemptResult, {
            phase: 'attempt-end',
            attempt: currentAttempt,
            startedAt: attemptStartedAt,
          });
        }
        return attemptResult;
      },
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

    const finalFailed = !lastResult || isFailureClass(lastResult);
    const unwrappedLastFailureError =
      lastFailureReason &&
      typeof lastFailureReason === 'object' &&
      'error' in lastFailureReason
        ? (lastFailureReason as ActionResult).error
        : lastFailureReason;

    if (finalFailed && failureCount > 0) {
      reportActionError(
        ctx,
        lastResult?.error ?? unwrappedLastFailureError ?? new Error('Action retries failed'),
        actionCtx,
      );
    }

    const finalResult = !finalFailed
      ? preserveCaughtFailureMarker(lastResult, {
          ...lastResult,
          attempts: preservedAttempts,
          failureCount: preservedFailureCount,
        })
      : preserveCaughtFailureMarker(lastResult, {
          ...(lastResult ?? { ok: false, error: new Error('Action failed without result') }),
          attempts: preservedAttempts,
          failureCount: preservedFailureCount,
          error: lastResult?.error ?? unwrappedLastFailureError,
        });
    emitStepOutcome(ctx, action, { ...actionCtx, execution: { executionId, parentExecutionId, attempt: attemptCounter, interactionId } }, finalResult, {
      phase: 'settled',
      attempt: finalResult.skipped ? 0 : attemptCounter,
      startedAt: stepStartedAt,
    });
    return finalResult;
  } catch (error) {
    if (isAbortError(error)) {
      const errorWithRetry = error as { attempts?: unknown; failureCount?: unknown };
      emitCancelledStep(
        ctx,
        { executionId, parentExecutionId, interactionId, actionType: action.action, source: action.sourceOrigin },
        'abort-signal',
        attemptCounter,
        stepStartedAt,
      );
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

  let timedOut = false;
  return withTimeout(
    (signal) =>
      runSingleAction(ctx, action, actionCtx, signal).then((lateResult) => {
        if (timedOut && actionCtx.execution) {
          emitStepOutcome(ctx, action, actionCtx, lateResult, {
            phase: 'attempt-end',
            attempt: actionCtx.execution.attempt,
            lateResult: true,
          });
        }
        return lateResult;
      }),
    timeoutMs,
    () => {
      timedOut = true;
      return createTimedOutResult(new Error(`Action timed out after ${timeoutMs}ms`));
    },
    actionCtx.signal,
  );
}

