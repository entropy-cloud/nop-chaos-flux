import { describe, expect, it, vi } from 'vitest';
import type {
  ActionContext,
  ActionExecutionProvenance,
  ActionResult,
  ActionRuntimeAdapter,
  CompiledActionNode,
  CompiledActionProgram,
  RendererPlugin,
  ScopeRef,
} from '@nop-chaos/flux-core';
import { createExpressionCompiler, createFormulaCompiler } from '@nop-chaos/flux-formula';
import { createActionDispatcher } from './action-dispatcher.js';

function createMockScope(initial: Record<string, unknown> = {}): ScopeRef {
  let data = { ...initial };
  return {
    id: 'scope-1',
    path: '$',
    get value() {
      return data;
    },
    get: (path: string) => data[path],
    has: (path: string) => Object.prototype.hasOwnProperty.call(data, path),
    readOwn: () => data,
    readVisible: () => data,
    materializeVisible: () => ({ ...data }),
    update: (path: string, value: unknown) => {
      data = { ...data, [path]: value };
    },
    merge: (patch: Record<string, unknown>) => {
      data = { ...data, ...patch };
    },
  };
}

function createHarness(options: {
  invokeBuiltIn?: ActionRuntimeAdapter['invokeBuiltInAction'];
  invokeNamespaced?: ActionRuntimeAdapter['invokeNamespacedAction'];
  plugins?: RendererPlugin[];
} = {}) {
  const events: ActionExecutionProvenance[] = [];
  const provenancePlugin: RendererPlugin = {
    name: 'provenance-capture',
    onActionExecution(event) {
      events.push(event);
    },
  };
  const expressionCompiler = createExpressionCompiler(createFormulaCompiler());
  const evaluator = {
    evaluate: <T = unknown>(target: unknown) => target as T,
    evaluateCompiled: <T = unknown>(compiled: { staticValue?: unknown; isStatic?: boolean; evaluate?: (ctx: unknown) => unknown }) =>
      (compiled?.isStatic ? compiled.staticValue : compiled?.evaluate?.({})) as T,
  };
  const adapter: ActionRuntimeAdapter = {
    invokeBuiltInAction:
      options.invokeBuiltIn ?? (async () => ({ ok: true })),
    invokeComponentAction: async () => ({ ok: true }),
    invokeNamespacedAction: options.invokeNamespaced ?? (async () => ({ ok: true })),
  };
  const dispatcher = createActionDispatcher({
    getEnv: () => ({
      notify: () => undefined,
      fetcher: async () => ({ status: 0, data: {} }),
    }) as never,
    plugins: [...(options.plugins ?? []), provenancePlugin],
    evaluator: evaluator as never,
    adapter,
    expressionCompiler,
  });

  const baseCtx: ActionContext = {
    runtime: { id: 'rt-1' } as never,
    scope: createMockScope(),
    interactionId: 'int-1',
  };

  return { dispatcher, events, baseCtx };
}

function makeCompiledNode(
  action: string,
  pointer: string,
  extra: Partial<CompiledActionNode> = {},
): CompiledActionNode {
  const args =
    action === 'setValue'
      ? { path: 'value', value: pointer }
      : action === 'ajax'
        ? { url: '/api/mes/report', method: 'post' }
        : undefined;
  return {
    action,
    payload: args
      ? {
          args: {
            isStatic: true,
            staticValue: args,
            evaluate: () => args,
          } as never,
        }
      : {},
    targeting: {},
    control: {},
    source: args ? { action, args } : { action },
    sourcePath: pointer,
    sourceOrigin: {
      compiledPath: pointer,
      callSite: {
        assetId: 'asset://mes/page.json',
        schemaRevision: 'rev-1',
        authorPointer: pointer,
        compiledPath: pointer,
      },
    },
    ...extra,
  };
}

describe('flux-action-core execution provenance', () => {
  it('distinguishes two same-named parallel steps finishing out of order with unique executionIds and shared parentExecutionId', async () => {
    const resolvers: Array<() => void> = [];
    const seenExecutions: Array<{ pointer?: string; executionId?: string; parentExecutionId?: string; attempt?: number }> = [];

    const { dispatcher, events, baseCtx } = createHarness({
      invokeBuiltIn: async (invocation, ctx) => {
        seenExecutions.push({
          pointer: invocation.actionNode.sourceOrigin?.callSite?.authorPointer,
          executionId: ctx.execution?.executionId,
          parentExecutionId: ctx.execution?.parentExecutionId,
          attempt: ctx.execution?.attempt,
        });
        await new Promise<void>((resolve) => {
          resolvers.push(resolve);
        });
        return { ok: true, data: invocation.actionNode.sourceOrigin?.callSite?.authorPointer };
      },
    });

    const parallelProgram: CompiledActionProgram = {
      isFullyStatic: true,
      nodes: [
        makeCompiledNode('setValue', '/onClick', {
          parallel: [
            makeCompiledNode('setValue', '/onClick/parallel/0'),
            makeCompiledNode('setValue', '/onClick/parallel/1'),
          ],
        }),
      ],
    };

    const pending = dispatcher.dispatch(parallelProgram, baseCtx);
    // Wait a tick for both parallel branches to start
    await Promise.resolve();
    await Promise.resolve();
    expect(resolvers).toHaveLength(2);
    // Resolve second branch BEFORE first branch (out-of-order completion)
    resolvers[1]!();
    await Promise.resolve();
    resolvers[0]!();
    const res = await pending;
    expect(res.ok).toBe(true);

    expect(seenExecutions).toHaveLength(2);
    expect(seenExecutions[0]!.executionId).toBeTruthy();
    expect(seenExecutions[1]!.executionId).toBeTruthy();
    expect(seenExecutions[0]!.executionId).not.toBe(seenExecutions[1]!.executionId);
    expect(seenExecutions[0]!.parentExecutionId).toBeTruthy();
    expect(seenExecutions[0]!.parentExecutionId).toBe(seenExecutions[1]!.parentExecutionId);

    const settledSteps = events.filter((e) => e.phase === 'settled' && e.scope === 'step');
    const branch0 = settledSteps.find((e) => e.source?.callSite?.authorPointer === '/onClick/parallel/0');
    const branch1 = settledSteps.find((e) => e.source?.callSite?.authorPointer === '/onClick/parallel/1');
    expect(branch0?.executionId).toBe(seenExecutions[0]!.executionId);
    expect(branch1?.executionId).toBe(seenExecutions[1]!.executionId);
    expect(branch0?.status).toBe('success');
    expect(branch1?.status).toBe('success');
  });

  it('preserves sourceOrigin across beforeAction plugin recompile', async () => {
    const rewritePlugin: RendererPlugin = {
      name: 'rewrite-args',
      beforeAction(action) {
        return { ...action, args: { path: 'x', value: 42 } };
      },
    };
    const { dispatcher, events, baseCtx } = createHarness({ plugins: [rewritePlugin] });

    const program: CompiledActionProgram = {
      isFullyStatic: true,
      nodes: [makeCompiledNode('setValue', '/body/0/onClick')],
    };

    await dispatcher.dispatch(program, baseCtx);
    const settled = events.find((e) => e.phase === 'settled' && e.scope === 'step');
    expect(settled?.source?.callSite?.authorPointer).toBe('/body/0/onClick');
    expect(settled?.source?.callSite?.schemaRevision).toBe('rev-1');
  });

  it('records guard-skipped, debounce-superseded, and runtime-disposed queued cancellations directly', async () => {
    vi.useFakeTimers();
    try {
      const { dispatcher, events, baseCtx } = createHarness();

      // 1. Guard skipped (when: false)
      const guardedProgram: CompiledActionProgram = {
        isFullyStatic: true,
        nodes: [
          makeCompiledNode('setValue', '/onClick/guarded', {
            when: { isStatic: true, staticValue: false, evaluate: () => false } as never,
          }),
        ],
      };
      const guardRes = await dispatcher.dispatch(guardedProgram, baseCtx);
      expect(guardRes.skipped).toBe(true);
      const guardSettled = events.find(
        (e) => e.phase === 'settled' && e.source?.callSite?.authorPointer === '/onClick/guarded',
      );
      expect(guardSettled?.status).toBe('skipped');
      expect(guardSettled?.reason).toBe('guard-skipped');
      expect(guardSettled?.attempt).toBe(0);

      // 2. Same-key debounce superseded
      const debouncedNode = makeCompiledNode('setValue', '/onClick/debounced', {
        control: { debounce: 50 },
      });
      const firstPromise = dispatcher.dispatch({ isFullyStatic: true, nodes: [debouncedNode] }, baseCtx);
      const secondPromise = dispatcher.dispatch({ isFullyStatic: true, nodes: [debouncedNode] }, baseCtx);

      const firstRes = await firstPromise;
      expect(firstRes.cancelled).toBe(true);
      const superseded = events.find(
        (e) => e.phase === 'settled' && e.reason === 'debounce-superseded',
      );
      expect(superseded?.status).toBe('cancelled');
      expect(superseded?.attempt).toBe(0);

      // 3. Runtime disposal cancels remaining pending debounce
      dispatcher.dispose();
      const secondRes = await secondPromise;
      expect(secondRes.cancelled).toBe(true);
      const disposed = events.find(
        (e) => e.phase === 'settled' && e.reason === 'runtime-disposed',
      );
      expect(disposed?.status).toBe('cancelled');
      expect(disposed?.attempt).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('separates action retry attempts from transport retries and preserves step failure on onError recovery', async () => {
    let callCount = 0;
    const { dispatcher, events, baseCtx } = createHarness({
      invokeBuiltIn: async (invocation, ctx) => {
        if (invocation.action === 'setValue') {
          callCount += 1;
          if (callCount === 1) {
            return { ok: false, error: new Error('transient-1') };
          }
          return { ok: true, data: ctx.execution?.attempt };
        }
        if (invocation.action === 'ajax') {
          // Request-backed action reports 3 transport attempts without action-core retrying
          return { ok: true, attempts: 3, failureCount: 2 } as ActionResult;
        }
        return { ok: true };
      },
      invokeNamespaced: async (invocation) => {
        if (invocation.actionName === 'host:failStep') {
          return { ok: false, error: new Error('step-boom') };
        }
        return { ok: true };
      },
    });

    // Action retry
    const retryNode = makeCompiledNode('setValue', '/onClick/retry', {
      control: { retry: { times: 2, delay: 0 } },
    });
    const retryRes = await dispatcher.dispatch({ isFullyStatic: true, nodes: [retryNode] }, baseCtx);
    expect(retryRes.ok).toBe(true);
    const retryAttempts = events.filter(
      (e) => e.phase === 'attempt-end' && e.source?.callSite?.authorPointer === '/onClick/retry',
    );
    expect(retryAttempts).toHaveLength(2);
    expect(retryAttempts[0]!.executionId).toBe(retryAttempts[1]!.executionId);
    expect(retryAttempts[0]!.attempt).toBe(1);
    expect(retryAttempts[0]!.status).toBe('failed');
    expect(retryAttempts[1]!.attempt).toBe(2);
    expect(retryAttempts[1]!.status).toBe('success');

    // Transport retry on ajax: action attempt stays 1, transportAttempts = 3
    const ajaxNode = makeCompiledNode('ajax', '/onClick/ajax', {
      control: { retry: { times: 2, delay: 0 } },
    });
    await dispatcher.dispatch({ isFullyStatic: true, nodes: [ajaxNode] }, baseCtx);
    const ajaxSettled = events.find(
      (e) => e.phase === 'settled' && e.scope === 'step' && e.source?.callSite?.authorPointer === '/onClick/ajax',
    );
    expect(ajaxSettled?.attempt).toBe(1);
    expect(ajaxSettled?.transportAttempts).toBe(3);

    // Step failure recovered by onError: step stays failed, composed settles success
    const recoverNode = makeCompiledNode('host:failStep', '/onClick/fail', {
      control: { continueOnError: true },
      onError: [makeCompiledNode('host:recoverStep', '/onClick/fail/onError')],
    });
    const recoverRes = await dispatcher.dispatch({ isFullyStatic: true, nodes: [recoverNode] }, baseCtx);
    expect(recoverRes.ok).toBe(true);
    const stepSettled = events.find(
      (e) => e.phase === 'settled' && e.scope === 'step' && e.source?.callSite?.authorPointer === '/onClick/fail',
    );
    const composedSettled = events.find(
      (e) => e.phase === 'settled' && e.scope === 'composed' && e.source?.callSite?.authorPointer === '/onClick/fail',
    );
    expect(stepSettled?.status).toBe('failed');
    expect(composedSettled?.status).toBe('success');
    expect(composedSettled?.reason).toBe('recovered-by-onError');
  });

  it('settles timeout once and records late completion without overwriting terminal status', async () => {
    vi.useFakeTimers();
    try {
      let resolveLate!: (result: ActionResult) => void;
      const { dispatcher, events, baseCtx } = createHarness({
        invokeBuiltIn: () =>
          new Promise<ActionResult>((resolve) => {
            resolveLate = resolve;
          }),
      });

      const timedNode = makeCompiledNode('setValue', '/onClick/timed', {
        control: { timeout: 20 },
      });
      const pending = dispatcher.dispatch({ isFullyStatic: true, nodes: [timedNode] }, baseCtx);
      await vi.advanceTimersByTimeAsync(25);
      const res = await pending;
      expect(res.timedOut).toBe(true);

      const settledBeforeLate = events.filter(
        (e) => e.phase === 'settled' && e.scope === 'step' && e.source?.callSite?.authorPointer === '/onClick/timed',
      );
      expect(settledBeforeLate).toHaveLength(1);
      expect(settledBeforeLate[0]!.status).toBe('timed-out');
      expect(settledBeforeLate[0]!.reason).toBe('timeout');

      // Late completion arrives after timeout
      resolveLate({ ok: true, data: 'late' });
      await vi.advanceTimersByTimeAsync(0);

      // Still only ONE terminal settled event for this executionId
      const settledAfterLate = events.filter(
        (e) => e.phase === 'settled' && e.scope === 'step' && e.source?.callSite?.authorPointer === '/onClick/timed',
      );
      expect(settledAfterLate).toHaveLength(1);
      expect(settledAfterLate[0]!.status).toBe('timed-out');

      // Late result recorded factually with lateResult: true
      const lateEvent = events.find((e) => e.lateResult === true);
      expect(lateEvent?.executionId).toBe(settledBeforeLate[0]!.executionId);
      expect(lateEvent?.status).toBe('success');
    } finally {
      vi.useRealTimers();
    }
  });
});
