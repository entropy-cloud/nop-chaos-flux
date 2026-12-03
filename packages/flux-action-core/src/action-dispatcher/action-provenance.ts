import type {
  ActionContext,
  ActionExecutionProvenance,
  ActionExecutionReason,
  ActionExecutionStatus,
  ActionResult,
  ActionSourceOrigin,
  CompiledActionNode,
} from '@nop-chaos/flux-core';
import type { ActionDispatcherContext, PendingDebounceMeta } from './types.js';
import { reportActionError } from './action-diagnostics.js';

function hasProvenanceListeners(ctx: ActionDispatcherContext): boolean {
  const plugins = ctx.plugins;
  if (!plugins || plugins.length === 0) {
    return false;
  }
  for (let i = 0; i < plugins.length; i += 1) {
    if (typeof plugins[i]?.onActionExecution === 'function') {
      return true;
    }
  }
  return false;
}

function emitProvenance(
  ctx: ActionDispatcherContext,
  event: ActionExecutionProvenance,
): void {
  const plugins = ctx.plugins;
  if (!plugins || plugins.length === 0) {
    return;
  }
  for (let i = 0; i < plugins.length; i += 1) {
    const hook = plugins[i]?.onActionExecution;
    if (typeof hook === 'function') {
      try {
        hook(event);
      } catch (error) {
        console.warn('[action-execution] plugin onActionExecution threw:', error);
      }
    }
  }
}

export function allocateExecutionId(ctx: ActionDispatcherContext): string {
  ctx.executionSeq += 1;
  return `exec-${ctx.executionSeq}`;
}

function classifyResultForProvenance(result: ActionResult): {
  status: ActionExecutionStatus;
  reason?: ActionExecutionReason;
} {
  if (result.skipped) {
    return { status: 'skipped', reason: 'guard-skipped' };
  }
  if (result.timedOut) {
    return { status: 'timed-out', reason: 'timeout' };
  }
  if (result.cancelled) {
    return { status: 'cancelled', reason: 'abort-signal' };
  }
  if (result.ok) {
    return { status: 'success' };
  }
  return { status: 'failed', reason: 'error' };
}

export function preserveSourceOrigin(
  original: CompiledActionNode,
  recompiled: CompiledActionNode,
  pluginName?: string,
): CompiledActionNode {
  if (!original.sourceOrigin || recompiled === original) {
    return recompiled;
  }
  const mergedOrigin: ActionSourceOrigin = {
    ...original.sourceOrigin,
    ...(pluginName ? { recompiledByPlugin: pluginName } : {}),
  };
  return {
    ...recompiled,
    sourcePath: recompiled.sourcePath ?? original.sourcePath,
    sourceOrigin: mergedOrigin,
  };
}

function normalizeOutcomeEvent(
  event: ActionContext['event'],
): { event?: { type: string; payload: Record<string, unknown> } } {
  if (!event || typeof event.type !== 'string') return {};
  const payload: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(event)) {
    if (
      ['type', 'nativeEvent', 'currentTarget', 'target', 'preventDefault', 'stopPropagation'].includes(
        key,
      )
    ) {
      continue;
    }
    if (value === null || ['string', 'number', 'boolean'].includes(typeof value)) {
      payload[key] = value;
    }
  }
  return { event: { type: event.type, payload } };
}

export function emitAfterAction(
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
  const classified = classifyResultForProvenance(result);
  const outcome: import('@nop-chaos/flux-core').ActionOutcome = {
    action: action.source,
    status: result.ok ? 'success' : 'failed',
    durationMs: Math.max(0, Date.now() - startedAt),
    ...(result.ok
      ? {}
      : { error: { message: result.error instanceof Error ? result.error.message : String(result.error) } }),
    ...(actionCtx.interactionId ? { interactionId: actionCtx.interactionId } : {}),
    ...(actionCtx.execution
      ? {
          executionId: actionCtx.execution.executionId,
          parentExecutionId: actionCtx.execution.parentExecutionId,
          attempt: actionCtx.execution.attempt,
        }
      : {}),
    settlementScope: 'step',
    finalStatus: classified.status,
    ...(classified.reason ? { reason: classified.reason } : {}),
    ...(action.sourceOrigin ? { sourceOrigin: action.sourceOrigin } : {}),
    ...normalizeOutcomeEvent(actionCtx.event),
  };
  for (const plugin of plugins) {
    try {
      plugin.afterAction?.(outcome);
    } catch (error) {
      // arm4 P1-MA2.1-002: 插件观察者隔离——afterAction 抛错不得逃逸 dispatch
      // （与 beforeAction 的受保护路径对称）。复用 reportActionError 的受保护
      // 诊断通道（onActionError 抛错 → monitor 兜底 → plugin.onError 隔离）。
      reportActionError(ctx, error, actionCtx);
    }
  }
}

export function emitQueuedOrSupersededDebounce(
  ctx: ActionDispatcherContext,
  key: string,
  meta: PendingDebounceMeta,
): void {
  const superseded = ctx.pendingDebounceMeta.get(key);
  if (superseded) {
    ctx.pendingDebounceMeta.delete(key);
    if (hasProvenanceListeners(ctx)) {
      emitProvenance(ctx, {
        ...superseded,
        attempt: 0,
        phase: 'settled',
        scope: 'step',
        status: 'cancelled',
        reason: 'debounce-superseded',
      });
    }
  }
  ctx.pendingDebounceMeta.set(key, meta);
  if (hasProvenanceListeners(ctx)) {
    emitProvenance(ctx, {
      ...meta,
      attempt: 0,
      phase: 'queued',
      scope: 'step',
      status: 'queued',
    });
  }
}

export function emitStepStart(
  ctx: ActionDispatcherContext,
  action: CompiledActionNode,
  actionCtx: ActionContext,
  attempt: number,
): void {
  if (!hasProvenanceListeners(ctx) || !actionCtx.execution) return;
  emitProvenance(ctx, {
    executionId: actionCtx.execution.executionId,
    parentExecutionId: actionCtx.execution.parentExecutionId,
    interactionId: actionCtx.interactionId,
    attempt,
    actionType: action.action,
    phase: 'start',
    scope: 'step',
    status: 'running',
    source: action.sourceOrigin,
  });
}

export function emitStepOutcome(
  ctx: ActionDispatcherContext,
  action: CompiledActionNode,
  actionCtx: ActionContext,
  result: ActionResult,
  options: {
    phase: 'attempt-end' | 'settled';
    attempt: number;
    startedAt?: number;
    transportAttempts?: number;
    lateResult?: boolean;
  },
): void {
  if (!hasProvenanceListeners(ctx) || !actionCtx.execution) return;
  const classified = classifyResultForProvenance(result);
  emitProvenance(ctx, {
    executionId: actionCtx.execution.executionId,
    parentExecutionId: actionCtx.execution.parentExecutionId,
    interactionId: actionCtx.interactionId,
    attempt: options.attempt,
    actionType: action.action,
    phase: options.phase,
    scope: 'step',
    status: classified.status,
    ...(classified.reason ? { reason: classified.reason } : {}),
    ...(options.startedAt !== undefined
      ? { durationMs: Math.max(0, Date.now() - options.startedAt) }
      : {}),
    source: action.sourceOrigin,
    ...(typeof options.transportAttempts === 'number'
      ? { transportAttempts: options.transportAttempts }
      : {}),
    ...(options.lateResult ? { lateResult: true } : {}),
  });
}

export function emitComposedRecovery(
  ctx: ActionDispatcherContext,
  action: CompiledActionNode,
  executionId: string,
  parentExecutionId: string | undefined,
  interactionId: string | undefined,
  composedFailed: boolean,
): void {
  if (!hasProvenanceListeners(ctx)) return;
  emitProvenance(ctx, {
    executionId,
    parentExecutionId,
    interactionId,
    attempt: 1,
    actionType: action.action,
    phase: 'settled',
    scope: 'composed',
    status: composedFailed ? 'failed' : 'success',
    reason: composedFailed ? 'error' : 'recovered-by-onError',
    source: action.sourceOrigin,
  });
}

export function emitCancelledStep(
  ctx: ActionDispatcherContext,
  meta: PendingDebounceMeta,
  reason: 'abort-signal' | 'runtime-disposed',
  attempt = 0,
  startedAt?: number,
): void {
  if (!hasProvenanceListeners(ctx)) return;
  emitProvenance(ctx, {
    ...meta,
    attempt,
    phase: 'settled',
    scope: 'step',
    status: 'cancelled',
    reason,
    ...(startedAt !== undefined ? { durationMs: Math.max(0, Date.now() - startedAt) } : {}),
  });
}
