import { reportRuntimeHostIssue } from '@nop-chaos/flux-core';
import type {
  ActionResult,
  ApiSchema,
  CompiledRuntimeValue,
  DynamicRuntimeValue,
  ScopeRef,
} from '@nop-chaos/flux-core';
import { resolveCacheKey } from './api-cache.js';
import { applyResultMapping, collectRuntimeDependencies } from './data-source-runtime-utils.js';
import {
  toActiveRequestState,
  toErrorDataSourceState,
  toIdleFetchState,
  toSuccessDataSourceState,
} from './api-data-source-controller-helpers.js';
import {
  evaluateControllerStopCondition,
  hasActiveControllerRequest,
  publishControllerData,
  settleControllerRunIfNeeded,
  updateControllerState,
} from './api-data-source-controller-state.js';
import { isAbortError } from '@nop-chaos/flux-core';
import { prepareApiRequestForExecution } from './request-runtime.js';
import type {
  ApiDataSourceControllerMutableState,
  CreateApiDataSourceControllerInput,
} from './api-data-source-controller-types.js';

function dispatchLifecycleAction(
  input: CreateApiDataSourceControllerInput,
  program: CreateApiDataSourceControllerInput['onSuccess'],
  bindings: Record<string, unknown>,
): void {
  if (!program) {
    return;
  }

  // Errors routed through state machine — lifecycle dispatch errors caught by host runtime
  void input
    .dispatch(program, {
      runtime: input.runtime,
      scope: input.scope,
      evaluationBindings: bindings,
    })
    .catch((error: unknown) => {
      reportRuntimeHostIssue({
        env: input.runtime.env,
        level: 'error',
        message: 'Data source lifecycle action dispatch failed',
        error,
        phase: 'api',
      });
    });
}

export function evaluateSendOnGate(
  input: CreateApiDataSourceControllerInput,
): boolean {
  if (!input.sendOn) {
    return true;
  }

  try {
    const value = input.sendOn.isStatic
      ? input.sendOn.value
      : input.runtime.evaluateCompiled<boolean>(input.sendOn, input.scope);
    return Boolean(value);
  } catch (error) {
    reportRuntimeHostIssue({
      env: input.runtime.env,
      level: 'error',
      message: 'Data source sendOn gate evaluation failed; treating as falsy',
      error,
      phase: 'api',
    });
    return false;
  }
}

function toDispatchError(result: ActionResult): unknown {
  if (result.error) {
    return result.error;
  }

  if (result.cancelled || result.timedOut) {
    return Object.assign(new Error('Data source action was cancelled', { cause: result }), {
      name: 'AbortError',
    });
  }

  return new Error('Data source action failed', { cause: result });
}

function isCompiledApiArgs(value: unknown): value is CompiledRuntimeValue<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && 'isStatic' in value;
}

async function executeDataSourceAction(
  input: CreateApiDataSourceControllerInput,
  scope: ScopeRef,
  signal: AbortSignal,
): Promise<ActionResult> {
  const result = await input.dispatch(input.action, {
    runtime: input.runtime,
    scope,
    signal,
  });

  if (!result.ok || result.cancelled || result.timedOut) {
    throw toDispatchError(result);
  }

  return result;
}

function evaluateSingleAjaxAction(input: CreateApiDataSourceControllerInput, scope: ScopeRef) {
  const action = input.action;
  if (!action || Array.isArray(action) || !('nodes' in action) || !Array.isArray(action.nodes)) {
    return undefined;
  }

  const nodes = action.nodes;
  const node = nodes[0];
  if (
    nodes.length !== 1 ||
    !node ||
    typeof node !== 'object' ||
    !('action' in node) ||
    !('payload' in node) ||
    node.action !== 'ajax'
  ) {
    return undefined;
  }

  const payload = node.payload;
  if (!payload || typeof payload !== 'object' || !('args' in payload)) {
    return undefined;
  }

  const args = payload.args;
  if (!isCompiledApiArgs(args)) {
    return undefined;
  }

  if (args.isStatic) {
    return {
      api: args.value as ApiSchema,
      dependencies: undefined,
    };
  }

  const state = (args as DynamicRuntimeValue<Record<string, unknown>>).createState();
  const result = input.runtime.expressionCompiler.evaluateWithState(
    args as DynamicRuntimeValue<Record<string, unknown>>,
    scope,
    input.runtime.env,
    state,
  );

  return {
    api: result.value as ApiSchema,
    dependencies: collectRuntimeDependencies(state),
  };
}

/**
 * Observable outcome of one `runRequest()` cycle, consumed by
 * `DataSourceController.refresh()` to build a `DataSourceRefreshResult`.
 *
 * - `succeeded`: the request (or cache hit) completed and published.
 * - `failed`: the request ran and failed — `refresh()` reports `ok: false`.
 * - `cancelled`: the cycle was aborted or the controller stopped mid-flight.
 * - `deferred`: no attributable cycle ran for this call (dedup `ignore-new`,
 *   `cancel-previous` pending relaunch, stale-dropped, or stop-condition) —
 *   `refresh()` reports `skipped: true`.
 */
export type DataSourceRequestRunOutcome =
  | { status: 'succeeded' }
  | { status: 'failed'; error: unknown }
  | { status: 'cancelled'; error?: unknown }
  | { status: 'deferred' };

const DEFERRED_RUN: DataSourceRequestRunOutcome = { status: 'deferred' };

export function createApiDataSourceRequestRunner(
  input: CreateApiDataSourceControllerInput,
  mutable: ApiDataSourceControllerMutableState,
  options: { stop: () => void },
) {
  function relaunchPendingRefresh() {
    // Errors routed through state machine — lifecycle dispatch errors caught by host runtime
    void runRequest().catch((error: unknown) => {
      if (!input.silent) {
        reportRuntimeHostIssue({
          env: input.runtime.env,
          error,
          phase: 'api',
        });
      }
    });
  }

  async function runRequest(): Promise<DataSourceRequestRunOutcome> {
    if (mutable.stopped) {
      return DEFERRED_RUN;
    }

    if (evaluateControllerStopCondition(input, mutable)) {
      options.stop();
      return DEFERRED_RUN;
    }

    if (hasActiveControllerRequest(mutable)) {
      if (mutable.refreshDedup === 'ignore-new') {
        return DEFERRED_RUN;
      }

      if (mutable.refreshDedup === 'parallel') {
        mutable.pendingRefresh = false;
      } else {
        mutable.pendingRefresh = true;
        mutable.abortController?.abort();
        return DEFERRED_RUN;
      }
    }

    mutable.pendingRefresh = false;
    let run:
      | ReturnType<NonNullable<CreateApiDataSourceControllerInput['asyncGovernance']>['beginRun']>
      | undefined;
    let runSettled = false;
    let controller: AbortController | undefined;
    let requestSequence = 0;
    let requestScope: ScopeRef | undefined;

    try {
      run =
        mutable.asyncOwnerId && input.asyncGovernance
          ? input.asyncGovernance.beginRun({
              ownerKind: 'data-source',
              ownerId: mutable.asyncOwnerId,
              scopeId: input.scope.id,
              cause: mutable.started ? 'refresh' : 'start',
            })
          : undefined;

      updateControllerState(input, mutable, (current) => ({
        ...current,
        inFlightCount: current.inFlightCount + 1,
        fetchStatus: 'fetching',
        status: typeof current.data === 'undefined' ? 'pending' : current.status,
        stale: typeof current.data !== 'undefined',
        error: undefined,
      }));

      if (mutable.refreshDedup === 'cancel-previous') {
        mutable.abortController?.abort();
      }
      controller = new AbortController();
      mutable.abortController = controller;
      requestSequence = ++mutable.nextRequestSequence;
      mutable.activeControllers.add(controller);
      mutable.activeRequestCount += 1;
      const activeController = controller;

      requestScope = input.runtime.createChildScope(
        input.scope,
        {},
        {
          source: 'custom',
          pathSuffix: 'data-source-request',
        },
      );
      mutable.childScopeIds.add(requestScope.id);
      const ajaxAction = evaluateSingleAjaxAction(input, requestScope);
      input.onDependenciesChange?.(ajaxAction?.dependencies);
      const preparedRequest = ajaxAction
        ? prepareApiRequestForExecution(
            ajaxAction.api,
            requestScope,
            input.runtime.env,
            input.runtime.expressionCompiler,
          )
        : undefined;
      const cacheKey = preparedRequest
        ? resolveCacheKey(preparedRequest.request, input.control)
        : null;

      if (cacheKey) {
        const cached = input.apiCache.get<unknown>(cacheKey);

        if (cached) {
          await Promise.resolve();

          if (mutable.stopped || activeController.signal.aborted) {
            if (run && input.asyncGovernance) {
              input.asyncGovernance.settleRun(run, {
                outcome: 'cancelled',
                cancelled: true,
              });
              runSettled = true;
            }
            if (!mutable.stopped && mutable.pendingRefresh) {
              updateControllerState(input, mutable, (current) => toIdleFetchState(current));
            }
            updateControllerState(input, mutable, (current) => current);
            return { status: 'cancelled' };
          }

          if (
            run &&
            input.asyncGovernance &&
            !input.asyncGovernance.isCurrentRun(run)
          ) {
            input.asyncGovernance.settleRun(run, { outcome: 'succeeded' });
            runSettled = true;
            updateControllerState(input, mutable, (current) => current);
            return DEFERRED_RUN;
          }

          const mappedValue = applyResultMapping({
            runtime: input.runtime,
            scope: input.scope,
            compiledResultMapping: input.compiledResultMapping,
            payload: cached.data,
          });

          publishControllerData(input, mutable, mappedValue);
          mutable.latestSettledRequestSequence = Math.max(
            mutable.latestSettledRequestSequence,
            requestSequence,
          );
          updateControllerState(input, mutable, (current) =>
            toSuccessDataSourceState(current, mappedValue),
          );

          dispatchLifecycleAction(input, input.onSuccess, {
            data: mappedValue,
            dataUpdatedAt: mutable.state.dataUpdatedAt,
          });

          const settledRun = settleControllerRunIfNeeded(input, mutable, run, requestSequence, {
            outcome: 'succeeded',
          });
          runSettled = settledRun !== undefined;

          if (evaluateControllerStopCondition(input, mutable)) {
            options.stop();
          }

          updateControllerState(input, mutable, (current) => current);
          return { status: 'succeeded' };
        }
      }

      const response = await executeDataSourceAction(input, requestScope, activeController.signal);

      if (mutable.stopped || activeController.signal.aborted) {
        if (run && input.asyncGovernance) {
          input.asyncGovernance.settleRun(run, {
            outcome: 'cancelled',
            cancelled: true,
          });
        }
        if (!mutable.stopped && mutable.pendingRefresh) {
          updateControllerState(input, mutable, (current) => toIdleFetchState(current));
        }
        updateControllerState(input, mutable, (current) => current);
        return { status: 'cancelled' };
      }

      if (run && input.asyncGovernance && !input.asyncGovernance.isCurrentRun(run)) {
        input.asyncGovernance.settleRun(run, { outcome: 'succeeded' });
        runSettled = true;
        updateControllerState(input, mutable, (current) => current);
        return DEFERRED_RUN;
      }

      mutable.latestSettledRequestSequence = Math.max(
        mutable.latestSettledRequestSequence,
        requestSequence,
      );

      if (cacheKey && input.control?.cacheTTL && input.control.cacheTTL > 0) {
        input.apiCache.set(cacheKey, response.data, input.control.cacheTTL);
      }

      const mappedValue = applyResultMapping({
        runtime: input.runtime,
        scope: input.scope,
        compiledResultMapping: input.compiledResultMapping,
        payload: response.data,
      });

      publishControllerData(input, mutable, mappedValue);
      updateControllerState(input, mutable, (current) =>
        toSuccessDataSourceState(current, mappedValue),
      );

      dispatchLifecycleAction(input, input.onSuccess, {
        data: mappedValue,
        dataUpdatedAt: mutable.state.dataUpdatedAt,
      });

      const settledRun = settleControllerRunIfNeeded(input, mutable, run, requestSequence, {
        outcome: 'succeeded',
      });
      runSettled = settledRun !== undefined;

      if (evaluateControllerStopCondition(input, mutable)) {
        options.stop();
      }

      updateControllerState(input, mutable, (current) => current);
      return { status: 'succeeded' };
    } catch (caughtError) {
      if (mutable.stopped || isAbortError(caughtError)) {
        if (run && input.asyncGovernance) {
          input.asyncGovernance.settleRun(run, {
            outcome: 'cancelled',
            cancelled: true,
            error: caughtError,
          });
          runSettled = true;
        }
        if (!mutable.stopped && mutable.pendingRefresh) {
          updateControllerState(input, mutable, (current) => toIdleFetchState(current));
        }
        updateControllerState(input, mutable, (current) => current);
        return { status: 'cancelled', error: caughtError };
      }

      const settledRun = settleControllerRunIfNeeded(input, mutable, run, requestSequence, {
        outcome: 'failed',
        error: caughtError,
      });
      runSettled = settledRun !== undefined;

      if (settledRun?.outcome === 'stale-dropped') {
        updateControllerState(input, mutable, (current) => current);
        return DEFERRED_RUN;
      }

      if (
        run &&
        input.asyncGovernance &&
        !input.asyncGovernance.isCurrentRun(run) &&
        !settledRun &&
        requestSequence < mutable.latestSettledRequestSequence
      ) {
        updateControllerState(input, mutable, (current) => current);
        return DEFERRED_RUN;
      }

      updateControllerState(input, mutable, (current) =>
        toErrorDataSourceState(current, caughtError),
      );

      dispatchLifecycleAction(input, input.onError, {
        error: caughtError,
        failureCount: mutable.state.failureCount,
      });

      reportRuntimeHostIssue({
        env: input.runtime.env,
        error: caughtError,
        phase: 'api',
        level: input.silent ? 'info' : 'error',
      });

      updateControllerState(input, mutable, (current) => current);
      return { status: 'failed', error: caughtError };
    } finally {
      if (controller) {
        mutable.activeControllers.delete(controller);
        mutable.activeRequestCount = Math.max(0, mutable.activeRequestCount - 1);
      }

      if (
        run &&
        input.asyncGovernance &&
        !runSettled &&
        !input.asyncGovernance.isCurrentRun(run) &&
        requestSequence < mutable.latestSettledRequestSequence
      ) {
        input.asyncGovernance.settleRun(run, { outcome: 'succeeded' });
        updateControllerState(input, mutable, (current) => current);
      }

      if (controller && mutable.abortController === controller) {
        mutable.abortController = undefined;
      }

      // 1-10: 每个 run/poll 周期创建的 requestScope 于请求 settle（含
      // AbortError/失败路径）后配对 dispose，避免 ownedScopeDisposers 无界增长。
      if (requestScope) {
        mutable.childScopeIds.delete(requestScope.id);
        input.runtime.disposeScope(requestScope.id);
        requestScope = undefined;
      }

      if (
        !mutable.stopped &&
        mutable.activeRequestCount > 0 &&
        (mutable.state.inFlightCount !== mutable.activeRequestCount ||
          mutable.state.fetchStatus !== 'fetching')
      ) {
        updateControllerState(input, mutable, (current) =>
          toActiveRequestState(current, mutable.activeRequestCount),
        );
      }

      if (!mutable.stopped && mutable.pendingRefresh) {
        relaunchPendingRefresh();
      }
    }
  }

  return {
    runRequest,
  };
}
