import type {
  ActionContext,
  ActionResult,
  ActionSchema,
  CompiledActionProgram,
} from '@nop-chaos/flux-core';
import {
  classifyActionResult,
  createCancelledResult,
  createInteractionId,
  createBranchEvaluationBindings,
  isFailureClass,
  mergeEvaluationBindings,
  resolveActionControl,
} from '../action-core.js';
import { composeAbortSignals } from '@nop-chaos/flux-core';
import type { ActionDispatcherConfig, ActionDispatcherContext } from './types.js';
import { normalizeCompiledActionProgram, applyActionControl } from './program-utils.js';
import { buildBranchEvent } from './action-branch-events.js';
import { hasOwnDefined } from './action-failure-utils.js';
import {
  describeActionFailure,
  reportActionError,
  reportUnhandledFailureClass,
} from './action-diagnostics.js';
import {
  allocateExecutionId,
  emitCancelledStep,
  emitComposedRecovery,
} from './action-provenance.js';
import { preserveCaughtFailureMarker, runActionWithDebounce } from './action-execution-pipeline.js';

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
    // FW-6: open the framework write-batching window for the whole dispatch
    // loop (survives await segments); writes flush per macrotask drain or at
    // window end in `finally` — executed writes are never lost on error paths.
    ctx.writeBatch?.begin();
    for (const current of actions) {
      const stepExecutionId = allocateExecutionId(ctx);
      if (baseActionCtx.signal?.aborted) {
        emitCancelledStep(
          ctx,
          {
            executionId: stepExecutionId,
            parentExecutionId: baseActionCtx.execution?.executionId,
            interactionId: baseActionCtx.interactionId,
            actionType: current.action,
            source: current.sourceOrigin,
          },
          'abort-signal',
        );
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
      const result = await runActionWithDebounce(
        ctx,
        normalizedAction,
        currentActionCtx,
        undefined,
        stepExecutionId,
      );
      const resultClass = classifyActionResult(result);

      previous = result;

      const branchBindings = mergeEvaluationBindings(
        actionCtx.evaluationBindings,
        createBranchEvaluationBindings(result, currentActionCtx.prevResult),
      );
      const childParentExecution = {
        executionId: stepExecutionId,
        parentExecutionId: baseActionCtx.execution?.executionId,
        attempt: 1,
        interactionId: currentActionCtx.interactionId,
      };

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
            execution: childParentExecution,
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
              execution: childParentExecution,
              prevResult: result,
              event: buildBranchEvent(baseActionCtx, {
                type: eventType,
                result,
                error: result.error,
                prevResult: currentActionCtx.prevResult,
              }),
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
        emitComposedRecovery(
          ctx,
          normalizedAction,
          stepExecutionId,
          baseActionCtx.execution?.executionId,
          currentActionCtx.interactionId,
          isFailureClass(previous) || hasOwnDefined(previous, 'onErrorError'),
        );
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
              execution: childParentExecution,
              prevResult: result,
              event: buildBranchEvent(baseActionCtx, {
                type: settledEventType,
                result,
                error: isFailureClass(result) ? result.error : undefined,
                prevResult: currentActionCtx.prevResult,
                settled: true,
              }),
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
        if (hasOwnDefined(previous, 'onErrorError')) {
          return previous;
        }
        if (hasOwnDefined(previous, 'settledError')) {
          return preserveCaughtFailureMarker(result, {
            ...result,
            settledError: previous.settledError,
          });
        }
        return result;
      }
    }

    return previous;
  } finally {
    ctx.writeBatch?.end();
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
    writeBatch: config.writeBatch,
    compiledProgramCache: new WeakMap(),
    pendingDebounces: new Map(),
    pendingDebounceMeta: new Map(),
    executionSeq: 0,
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
      // P1-MA2.1-003: settle pending debounces BEFORE aborting the root signal —
      // debounced entries now observe the signal, and aborting first would fire
      // their abort listeners synchronously (rejecting with AbortError and
      // emptying the pool) before the runtime-disposed provenance could be
      // emitted.
      const cancelledResult = createCancelledResult();
      for (const [key, pending] of ctx.pendingDebounces) {
        if (pending.timer != null) clearTimeout(pending.timer);
        const meta = ctx.pendingDebounceMeta.get(key);
        if (meta) {
          emitCancelledStep(ctx, meta, 'runtime-disposed');
        }
        pending.cleanup?.();
        pending.resolve(cancelledResult);
      }
      ctx.pendingDebounces.clear();
      ctx.pendingDebounceMeta.clear();

      if (!ctx.rootAbortController.signal.aborted) {
        ctx.rootAbortController.abort();
      }
    },
  };
}
