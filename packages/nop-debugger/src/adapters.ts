import {
  decorateRendererEnv,
  type ActionContext,
  type ApiFetcher,
  type ApiRequestContext,
  type ApiResponse,
  type ExecutableApiRequest,
  type RendererEnv,
  type RendererPlugin,
  type SchemaInput,
  type CompiledSchema,
  type TemplateNode,
} from '@nop-chaos/flux-core';
import {
  buildNetworkSummary,
  createRequestKey,
  formatErrorDetail,
  normalizeErrorForExport,
  normalizeCompiledRoot,
  summarizeApi,
  summarizeValueShape,
} from './controller-helpers.js';
import { redactData, type NormalizedRedactionOptions } from './redaction.js';
import type { NopDebuggerStore } from './store.js';

function isAbortLikeError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }

  const candidate = error as { name?: string; code?: string };
  return candidate.name === 'AbortError' || candidate.code === 'ABORT_ERR';
}

export function createDebuggerPlugin(
  store: NopDebuggerStore,
  enabled = true,
  onProvenanceEvent?: (
    event: import('@nop-chaos/flux-core').ActionExecutionProvenance,
    kernelEventId?: number,
  ) => void,
): RendererPlugin {
  return {
    name: 'nop-debugger',
    beforeCompile(schema: SchemaInput) {
      if (!enabled) {
        return schema;
      }
      const rootType = Array.isArray(schema) ? schema[0]?.type : schema.type;
      store.append({
        kind: 'compile:start',
        group: 'compile',
        level: 'info',
        source: 'plugin.beforeCompile',
        summary: `compile start${rootType ? ` (${rootType})` : ''}`,
      });
      return schema;
    },
    afterCompile(schema: CompiledSchema) {
      if (!enabled) {
        return schema;
      }
      const node = schema.node;
      const roots: readonly TemplateNode[] =
        node === null
          ? []
          : node.kind === 'render'
            ? [node]
            : node.kind === 'nodes'
              ? node.children.filter((child): child is TemplateNode => child.kind === 'render')
              : [];
      const normalized = normalizeCompiledRoot(roots);
      store.append({
        kind: 'compile:end',
        group: 'compile',
        level: 'success',
        source: 'plugin.afterCompile',
        summary: `compile ready (${normalized.rootCount} root${normalized.rootCount === 1 ? '' : 's'})`,
        detail: `type=${normalized.firstType ?? 'n/a'} | path=${normalized.firstPath ?? 'n/a'}`,
        rendererType: normalized.firstType,
        path: normalized.firstPath,
        ...(schema.schemaRevision !== undefined ? { schemaRevision: schema.schemaRevision } : {}),
      });
      return schema;
    },
    beforeAction(action, ctx) {
      if (!enabled) {
        return action;
      }
      store.append({
        kind: 'action:start',
        group: 'action',
        level: 'info',
        source: 'plugin.beforeAction',
        summary: `${action.action} prepared`,
        detail: `nodeId=${ctx.nodeInstance?.templateNode.id ?? 'n/a'} | path=${ctx.nodeInstance?.templateNode.templatePath ?? 'n/a'}`,
        actionType: action.action,
        instancePath: ctx.instancePath,
        nodeId: ctx.nodeInstance?.templateNode.id,
        path: ctx.nodeInstance?.templateNode.templatePath,
        interactionId: ctx.interactionId,
        ...(ctx.execution ? { executionId: ctx.execution.executionId, parentExecutionId: ctx.execution.parentExecutionId, attempt: ctx.execution.attempt } : {}),
      });
      return action;
    },
    ...(enabled
      ? {
          onActionExecution(event: import('@nop-chaos/flux-core').ActionExecutionProvenance) {
            let kernelEventId: number | undefined;
            if (event.phase === 'settled' || event.lateResult) {
              const level =
                event.status === 'failed'
                  ? 'error'
                  : event.status === 'cancelled' || event.status === 'timed-out'
                    ? 'warning'
                    : event.status === 'skipped'
                      ? 'info'
                      : 'success';
              store.append({
                kind: 'action:end',
                group: 'action',
                level,
                source: 'plugin.onActionExecution',
                summary: `${event.actionType} ${event.status}${event.scope === 'composed' ? ' (composed)' : ''}`,
                actionType: event.actionType,
                interactionId: event.interactionId,
                durationMs: event.durationMs,
                executionId: event.executionId,
                parentExecutionId: event.parentExecutionId,
                attempt: event.attempt,
                settlementScope: event.scope,
                executionStatus: event.status,
                executionReason: event.reason,
                sourceOrigin: event.source,
                transportAttempts: event.transportAttempts,
                lateResult: event.lateResult,
              });
              kernelEventId = store.getSnapshot().events[0]?.id;
            }
            onProvenanceEvent?.(event, kernelEventId);
          },
        }
      : {}),
    onError(error, payload) {
      if (!enabled) {
        return;
      }
      store.append({
        kind: 'error',
        group: 'error',
        level: 'error',
        source: 'plugin.onError',
        summary: `${payload.phase} error`,
        detail: formatErrorDetail(error),
        nodeId: payload.nodeId,
        path: payload.path,
      });
    },
  };
}

export function decorateDebuggerEnv(input: {
  enabled: boolean;
  capturePerformance: boolean;
  env: RendererEnv;
  store: NopDebuggerStore;
  redaction: NormalizedRedactionOptions;
  getStabilityTracker?: () => import('@nop-chaos/flux-core').StabilityTracker | undefined;
  onApiFrame?: (frame: {
    requestKey: string;
    api: unknown;
    response: unknown;
    status: number;
  }) => void;
  requestState: Map<
    string,
    {
      startedAt: number;
      requestInstanceId: string;
      interactionId?: string;
      nodeId?: string;
      path?: string;
    }
  >;
  nextRequestInstanceId: () => string;
}): RendererEnv {
  if (!input.enabled) {
    return input.env;
  }

  const decoratedFetcher = async <T>(
    next: ApiFetcher,
    api: ExecutableApiRequest,
    ctx: ApiRequestContext,
  ): Promise<ApiResponse<T>> => {
    const requestKey = createRequestKey(api);
    const startedAt = Date.now();
    const releaseFetch = input.getStabilityTracker?.()?.acquire('fetch');
    const requestInstanceId = ctx.requestInstanceId ?? input.nextRequestInstanceId();
    const existingRequest = input.requestState.get(requestInstanceId);
    input.requestState.set(requestInstanceId, {
      startedAt,
      requestInstanceId,
      interactionId: ctx.interactionId ?? existingRequest?.interactionId,
      nodeId: existingRequest?.nodeId,
      path: existingRequest?.path,
    });

    input.store.append({
      kind: 'api:start',
      group: 'api',
      level: 'info',
      source: 'fetcher',
      summary: summarizeApi(api),
      detail: 'request started via fetcher wrapper',
      requestKey,
      requestInstanceId,
      interactionId: ctx.interactionId,
      ...(ctx.execution ? { executionId: ctx.execution.executionId, parentExecutionId: ctx.execution.parentExecutionId, attempt: ctx.execution.attempt } : {}),
      exportedData: redactData(api.data, input.redaction),
      network: buildNetworkSummary({ api }),
    });

    try {
      const response = await next<T>(api, ctx);
      const responseShape = summarizeValueShape(response.data);
      input.store.append({
        kind: 'api:end',
        group: 'api',
        level: response.status === 0 ? 'success' : 'error',
        source: 'fetcher',
        summary: `${summarizeApi(api)} -> ${response.status}`,
        detail:
          response.data == null
            ? 'no response data'
            : `response ${responseShape.responseType}${responseShape.keys.length ? ` | keys=${responseShape.keys.join(',')}` : ''}`,
        requestKey,
        requestInstanceId,
        interactionId: ctx.interactionId ?? existingRequest?.interactionId,
        ...(ctx.execution ? { executionId: ctx.execution.executionId, parentExecutionId: ctx.execution.parentExecutionId, attempt: ctx.execution.attempt } : {}),
        durationMs: Math.max(0, Date.now() - startedAt),
        exportedData: redactData(response.data, input.redaction),
        network: buildNetworkSummary({
          api,
          response: response as ApiResponse<unknown>,
        }),
      });
      input.requestState.delete(requestInstanceId);
      input.onApiFrame?.({
        requestKey,
        api,
        response: response.data,
        status: response.status === 0 ? 0 : response.status,
      });
      releaseFetch?.();
      return response;
    } catch (error) {
      const aborted = isAbortLikeError(error);
      input.store.append({
        kind: aborted ? 'api:abort' : 'error',
        group: aborted ? 'api' : 'error',
        level: aborted ? 'warning' : 'error',
        source: 'fetcher',
        summary: aborted ? `${summarizeApi(api)} aborted` : `${summarizeApi(api)} failed`,
        detail: formatErrorDetail(error),
        requestKey,
        requestInstanceId,
        interactionId: ctx.interactionId ?? existingRequest?.interactionId,
        ...(ctx.execution ? { executionId: ctx.execution.executionId, parentExecutionId: ctx.execution.parentExecutionId, attempt: ctx.execution.attempt } : {}),
        durationMs: Math.max(0, Date.now() - startedAt),
        network: buildNetworkSummary({
          api,
          aborted,
        }),
      });
      input.requestState.delete(requestInstanceId);
      releaseFetch?.();
      throw error;
    }
  };

  return decorateRendererEnv(input.env, {
    fetcher: decoratedFetcher,
    notify(next, level, message) {
      input.store.append({
        kind: 'notify',
        group: 'notify',
        level,
        source: 'env.notify',
        summary: `${level}: ${message}`,
      });
      next(level, message);
    },
  });
}

export function appendActionErrorEvent(
  store: NopDebuggerStore,
  error: unknown,
  ctx: ActionContext,
  enabled = true,
) {
  if (!enabled) {
    return;
  }

  store.append({
    kind: 'error',
    group: 'error',
    level: 'error',
    source: 'root.onActionError',
    summary: 'action error',
    detail: formatErrorDetail(error),
    instancePath: ctx.instancePath,
    nodeId: ctx.nodeInstance?.templateNode.id,
    path: ctx.nodeInstance?.templateNode.templatePath,
    exportedData: {
      error: normalizeErrorForExport(error),
    },
  });
}
