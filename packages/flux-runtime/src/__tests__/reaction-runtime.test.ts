import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRendererRegistry, type RendererEnv } from '@nop-chaos/flux-core';
import { createExpressionCompiler, createFormulaCompiler } from '@nop-chaos/flux-formula';
import { compileReaction } from '@nop-chaos/flux-compiler';
import { createRendererRuntime } from '../index.js';
import { toRendererBindings, installBindings, bindComponent } from '@nop-chaos/flux-react-bindings';
import {
  __getGlobalCascadeDepthForTests,
  __setGlobalCascadeDepthForTests,
  registerReaction as registerOwnedReaction,
} from '../async-data/reaction-runtime.js';

const textRenderer = {
  type: 'text' as const,
};

const notify = vi.fn();
const env: RendererEnv = {
  fetcher: async <T>() => ({ status: 0, data: null as T }),
  notify,
};

function createRuntime() {
  return createRendererRuntime({
    registry: installBindings(createRendererRegistry(), toRendererBindings([bindComponent(textRenderer, () => null)])),
    env,
    expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
  });
}

const expressionCompiler = createExpressionCompiler(createFormulaCompiler());

describe('registerReaction dispose race with scheduled microtask', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    __setGlobalCascadeDepthForTests(0);
    notify.mockReset();
  });

  it('does not create a debounce setTimeout when dispose races the scheduled microtask', async () => {
    const runtime = createRuntime();
    const page = runtime.createPageRuntime({ count: 0 });

    const registration = runtime.registerReaction({
      id: 'debounce-dispose-race',
      scope: page.scope,
      compiledReaction: compileReaction(
        'debounce-dispose-race',
        {
          type: 'reaction',
          watch: '${count}',
          debounce: 50,
          actions: { action: 'setValue', args: { path: 'flag', value: true } },
        },
        expressionCompiler,
      ),
      dispatch: vi.fn(),
    });

    page.scope.update('count', 1);
    registration.dispose();

    const pendingBeforeFlush = vi.getTimerCount();

    await Promise.resolve();

    const pendingAfterFlush = vi.getTimerCount();

    expect(pendingBeforeFlush).toBe(0);
    expect(pendingAfterFlush).toBe(0);
  });

  it('does not invoke the action when dispose races the scheduled microtask', async () => {
    const runtime = createRuntime();
    const page = runtime.createPageRuntime({ count: 0 });
    const dispatch = vi.fn();

    const registration = runtime.registerReaction({
      id: 'debounce-dispose-no-action',
      scope: page.scope,
      compiledReaction: compileReaction(
        'debounce-dispose-no-action',
        {
          type: 'reaction',
          watch: '${count}',
          debounce: 50,
          actions: { action: 'setValue', args: { path: 'flag', value: true } },
        },
        expressionCompiler,
      ),
      dispatch,
    });

    page.scope.update('count', 1);
    registration.dispose();

    await Promise.resolve();
    vi.advanceTimersByTime(100);

    expect(dispatch).not.toHaveBeenCalled();
  });

  it('still fires the action when dispose does NOT race the microtask', async () => {
    vi.useRealTimers();

    const runtime = createRuntime();
    const page = runtime.createPageRuntime({ count: 0, message: 'initial' });

    const registration = runtime.registerReaction({
      id: 'debounce-normal',
      scope: page.scope,
      compiledReaction: compileReaction(
        'debounce-normal',
        {
          type: 'reaction',
          watch: '${count}',
          debounce: 20,
          actions: { action: 'setValue', args: { path: 'message', value: 'fired' } },
        },
        expressionCompiler,
      ),
      dispatch: (action, ctx) =>
        runtime.dispatch(action, { runtime, scope: ctx?.scope ?? page.scope, page }),
    });

    try {
      page.scope.update('count', 1);

      await vi.waitFor(() => {
        expect(page.scope.get('message')).toBe('fired');
      });
    } finally {
      registration.dispose();
    }
  });

  it('exposes queued/running async diagnostics and stale-drops superseded late settles', async () => {
    vi.useRealTimers();

    const runtime = createRuntime();
    const page = runtime.createPageRuntime({ count: 0 });
    let resolveFirst: (() => void) | undefined;
    let resolveSecond: (() => void) | undefined;
    let dispatchCount = 0;

    const registration = runtime.registerReaction({
      id: 'async-reaction-diagnostics',
      scope: page.scope,
      compiledReaction: compileReaction(
        'async-reaction-diagnostics',
        {
          type: 'reaction',
          watch: '${count}',
          actions: { action: 'custom:noop' },
        },
        expressionCompiler,
      ),
      dispatch: vi.fn(async () => {
        dispatchCount += 1;

        await new Promise<void>((resolve) => {
          if (dispatchCount === 1) {
            resolveFirst = resolve;
          } else {
            resolveSecond = resolve;
          }
        });

        return { ok: true };
      }),
    });

    try {
      page.scope.update('count', 1);

      await vi.waitFor(() => {
        const reaction = runtime
          .getReactionDebugSnapshot?.()
          .reactions.find((entry) => entry.id === 'async-reaction-diagnostics');
        expect(reaction?.running).toBe(true);
      });

      page.scope.update('count', 2);

      await vi.waitFor(() => {
        const reaction = runtime
          .getReactionDebugSnapshot?.()
          .reactions.find((entry) => entry.id === 'async-reaction-diagnostics');
        expect(reaction?.queued).toBe(true);
      });

      resolveFirst?.();

      await vi.waitFor(() => {
        const reaction = runtime
          .getReactionDebugSnapshot?.()
          .reactions.find((entry) => entry.id === 'async-reaction-diagnostics');
        expect(reaction?.running).toBe(true);
        expect(reaction?.async?.recentRuns.some((run) => run.outcome === 'stale-dropped')).toBe(
          true,
        );
      });

      resolveSecond?.();

      await vi.waitFor(() => {
        const reaction = runtime
          .getReactionDebugSnapshot?.()
          .reactions.find((entry) => entry.id === 'async-reaction-diagnostics');
        expect(reaction?.queued).toBe(false);
        expect(reaction?.running).toBe(false);
        expect(reaction?.async?.recentRuns.some((run) => run.outcome === 'succeeded')).toBe(true);
      });
    } finally {
      registration.dispose();
    }
  });

  it('marks reaction runs as cancelled when dispatch returns a cancelled result', async () => {
    const runtime = createRuntime();
    const page = runtime.createPageRuntime({ count: 0 });

    const registration = runtime.registerReaction({
      id: 'cancelled-reaction-result',
      scope: page.scope,
      compiledReaction: compileReaction(
        'cancelled-reaction-result',
        {
          type: 'reaction',
          watch: '${count}',
          actions: { action: 'custom:noop' },
        },
        expressionCompiler,
      ),
      dispatch: vi
        .fn()
        .mockResolvedValue({ ok: false, cancelled: true, error: new Error('aborted') }),
    });

    try {
      page.scope.update('count', 1);

      await vi.waitFor(() => {
        const reaction = runtime
          .getReactionDebugSnapshot?.()
          .reactions.find((entry) => entry.id === 'cancelled-reaction-result');
        expect(
          reaction?.async?.recentRuns.some((run) => run.outcome === 'cancelled' && run.cancelled),
        ).toBe(true);
      });
    } finally {
      registration.dispose();
    }
  });

  it('forwards an abort signal into dispatched reaction actions and aborts it on dispose', async () => {
    const runtime = createRuntime();
    const page = runtime.createPageRuntime({ count: 0 });
    let capturedSignal: AbortSignal | undefined;
    let releaseDispatch: (() => void) | undefined;

    const registration = runtime.registerReaction({
      id: 'reaction-abort-signal',
      scope: page.scope,
      compiledReaction: compileReaction(
        'reaction-abort-signal',
        {
          type: 'reaction',
          watch: '${count}',
          actions: { action: 'custom:noop' },
        },
        expressionCompiler,
      ),
      dispatch: vi.fn(async (_action, ctx) => {
        capturedSignal = ctx?.signal;
        await new Promise<void>((resolve) => {
          releaseDispatch = resolve;
        });
        return { ok: true };
      }),
    });

    page.scope.update('count', 1);

    await vi.waitFor(() => {
      expect(capturedSignal).toBeDefined();
    });

    expect(capturedSignal?.aborted).toBe(false);

    registration.dispose();

    expect(capturedSignal?.aborted).toBe(true);
    releaseDispatch?.();
  });

  it('marks reaction runs as failed when dispatch returns non-cancelled ok:false', async () => {
    const runtime = createRuntime();
    const page = runtime.createPageRuntime({ count: 0 });

    const registration = runtime.registerReaction({
      id: 'failed-reaction-result',
      scope: page.scope,
      compiledReaction: compileReaction(
        'failed-reaction-result',
        {
          type: 'reaction',
          watch: '${count}',
          actions: { action: 'custom:noop' },
        },
        expressionCompiler,
      ),
      dispatch: vi.fn().mockResolvedValue({
        ok: false,
        attempts: 2,
        failureCount: 2,
        providerKind: 'host',
      }),
    });

    try {
      page.scope.update('count', 1);

      await vi.waitFor(() => {
        const reaction = runtime
          .getReactionDebugSnapshot?.()
          .reactions.find((entry) => entry.id === 'failed-reaction-result');
        expect(reaction?.async?.recentRuns.some((run) => run.outcome === 'failed')).toBe(true);
      });
    } finally {
      registration.dispose();
    }
  });

  it('does not underflow the global cascade counter when the limit is exceeded', async () => {
    __setGlobalCascadeDepthForTests(200);

    const runtime = createRuntime();
    const page = runtime.createPageRuntime({ count: 0 });

    const registration = runtime.registerReaction({
      id: 'global-cascade-limit',
      scope: page.scope,
      compiledReaction: compileReaction(
        'global-cascade-limit',
        {
          type: 'reaction',
          watch: '${count}',
          actions: { action: 'custom:noop' },
        },
        expressionCompiler,
      ),
      dispatch: vi.fn(),
    });

    page.scope.update('count', 1);
    await Promise.resolve();
    await Promise.resolve();

    expect(notify).not.toHaveBeenCalled();
    expect(__getGlobalCascadeDepthForTests()).toBe(200);

    registration.dispose();
  });

  it('reports the retained cascade-limit failure through the host channel', async () => {
    __setGlobalCascadeDepthForTests(200);

    const runtime = createRuntime();
    const page = runtime.createPageRuntime({ count: 0 });

    const registration = registerOwnedReaction({
      id: 'global-cascade-limit-reporting',
      runtime,
      scope: page.scope,
      compiledReaction: compileReaction(
        'global-cascade-limit-reporting',
        {
          type: 'reaction',
          watch: '${count}',
          actions: { action: 'custom:noop' },
        },
        expressionCompiler,
      ),
      helpers: { dispatch: vi.fn() },
    });

    page.scope.update('count', 1);
    await Promise.resolve();
    await Promise.resolve();

    expect(notify).toHaveBeenCalledWith('error', 'Global reaction cascade depth limit exceeded');

    registration.dispose();
  });

  it('subscribe guard buffers scope changes until after evaluateWatchValue initialization', async () => {
    const runtime = createRuntime();
    const page = runtime.createPageRuntime({ count: 0 });
    const dispatch = vi.fn().mockResolvedValue({ ok: true });

    const reactionRuntime = await import('../async-data/reaction-runtime.js');

    // Register a reaction with immediate:true so it fires on registration
    const registration = reactionRuntime.registerReaction({
      id: 'subscribe-guard',
      scope: page.scope,
      runtime,
      compiledReaction: compileReaction(
        'subscribe-guard',
        {
          type: 'reaction',
          watch: '${count}',
          immediate: true,
          actions: { action: 'custom:noop' },
        },
        expressionCompiler,
      ),
      helpers: { dispatch },
    });

    // After initialization (subscribed=true), a scope change should trigger dispatch
    page.scope.update('count', 1);

    await vi.waitFor(() => {
      expect(dispatch).toHaveBeenCalled();
    });

    registration.dispose();
  });
});

describe('registerReaction dispose with a queued run', () => {
  it('settles the queued run handle as cancelled so governance never shows a phantom running run', async () => {
    const { createAsyncGovernanceStore } = await import('../async-data/async-governance.js');
    const asyncGovernance = createAsyncGovernanceStore();
    const runtime = createRuntime();
    const page = runtime.createPageRuntime({ count: 0 });
    let releaseDispatch: ((value: { ok: boolean }) => void) | undefined;
    const dispatch = vi.fn(
      () =>
        new Promise<{ ok: boolean }>((resolve) => {
          releaseDispatch = resolve;
        }),
    );

    const registration = registerOwnedReaction({
      id: 'queued-dispose',
      runtime,
      scope: page.scope,
      asyncGovernance,
      compiledReaction: compileReaction(
        'queued-dispose',
        { type: 'reaction', watch: '${count}', actions: { action: 'custom:noop' } },
        expressionCompiler,
      ),
      helpers: { dispatch } as never,
    });

    page.scope.update('count', 1);
    await vi.waitFor(() => expect(dispatch).toHaveBeenCalledTimes(1));
    page.scope.update('count', 2);
    await Promise.resolve();

    registration.dispose();
    releaseDispatch?.({ ok: true });
    await Promise.resolve();
    await Promise.resolve();

    const owners = asyncGovernance.getSnapshot().owners;
    expect(owners.length).toBeGreaterThan(0);
    for (const owner of owners) {
      expect(owner.currentRun?.outcome).not.toBe('running');
    }
  });
});

describe('registerReaction concurrency fixes (P1-MA2.1-015)', () => {
  it('force() during an in-flight run does not bypass the running lock and never double-fires once:true reactions', async () => {
    const runtime = createRuntime();
    const page = runtime.createPageRuntime({ count: 0 });
    let resolveDispatch: (() => void) | undefined;
    const dispatch = vi.fn(
      () =>
        new Promise<{ ok: boolean }>((resolve) => {
          resolveDispatch = () => resolve({ ok: true });
        }),
    );

    const registration = registerOwnedReaction({
      id: 'force-once-lock',
      runtime,
      scope: page.scope,
      compiledReaction: compileReaction(
        'force-once-lock',
        {
          type: 'reaction',
          watch: '${count}',
          once: true,
          actions: { action: 'custom:noop' },
        },
        expressionCompiler,
      ),
      helpers: { dispatch } as never,
    });
    const forceable = registration as unknown as { force: (paths?: string[]) => void };

    page.scope.update('count', 1);
    await vi.waitFor(() => expect(dispatch).toHaveBeenCalledTimes(1));

    // Force while the first run is still in flight.
    forceable.force(['count']);
    resolveDispatch?.();

    await vi.waitFor(() => expect(dispatch.mock.calls.length).toBeGreaterThanOrEqual(1));
    await new Promise((resolve) => setTimeout(resolve, 20));

    // once:true must hold: the queued force rerun must not produce a second dispatch.
    expect(dispatch).toHaveBeenCalledTimes(1);
  });

  it('consumes the queued governance run handle on same-tick double writes (no orphan pendingRun)', async () => {
    const { createAsyncGovernanceStore } = await import('../async-data/async-governance.js');
    const asyncGovernance = createAsyncGovernanceStore();
    const runtime = createRuntime();
    const page = runtime.createPageRuntime({ count: 0 });
    let resolveDispatch: (() => void) | undefined;
    const dispatch = vi.fn(
      () =>
        new Promise<{ ok: boolean }>((resolve) => {
          resolveDispatch = () => resolve({ ok: true });
        }),
    );

    const registration = registerOwnedReaction({
      id: 'pending-run-consume',
      runtime,
      scope: page.scope,
      asyncGovernance,
      compiledReaction: compileReaction(
        'pending-run-consume',
        { type: 'reaction', watch: '${count}', actions: { action: 'custom:noop' } },
        expressionCompiler,
      ),
      helpers: { dispatch } as never,
    });

    // Same-tick double write: second write registers a queued pendingRun.
    page.scope.update('count', 1);
    page.scope.update('count', 2);

    await vi.waitFor(() => expect(dispatch).toHaveBeenCalledTimes(1));
    resolveDispatch?.();

    await vi.waitFor(() => {
      const owner = asyncGovernance.getSnapshot().owners[0];
      expect(owner?.currentRun).toBeUndefined();
    });

    // Dispose after everything settled: previously this settled the orphaned
    // pendingRun, producing a spurious stale-dropped/cancelled audit entry.
    registration.dispose();

    const owner = asyncGovernance.getSnapshot().owners[0];
    const suspicious = owner.recentRuns.filter(
      (run: { outcome: string }) => run.outcome === 'stale-dropped' || run.outcome === 'cancelled',
    );
    expect(suspicious).toEqual([]);
  });

  it('respects the debounce window for changes arriving while a run is in flight', async () => {
    const runtime = createRuntime();
    const page = runtime.createPageRuntime({ count: 0 });
    let resolveDispatch: (() => void) | undefined;
    const dispatch = vi.fn(
      () =>
        new Promise<{ ok: boolean }>((resolve) => {
          resolveDispatch = () => resolve({ ok: true });
        }),
    );

    const registration = registerOwnedReaction({
      id: 'debounce-while-running',
      runtime,
      scope: page.scope,
      compiledReaction: compileReaction(
        'debounce-while-running',
        {
          type: 'reaction',
          watch: '${count}',
          debounce: 50,
          actions: { action: 'custom:noop' },
        },
        expressionCompiler,
      ),
      helpers: { dispatch } as never,
    });

    page.scope.update('count', 1);
    await vi.waitFor(() => expect(dispatch).toHaveBeenCalledTimes(1));

    // Change arrives while run 1 is in flight.
    page.scope.update('count', 2);
    resolveDispatch?.();

    // Immediately after run 1 settles, the queued rerun must still be waiting
    // inside the 50ms debounce window (the old implementation fired instantly).
    await new Promise((resolve) => setTimeout(resolve, 15));
    expect(dispatch).toHaveBeenCalledTimes(1);

    await vi.waitFor(() => expect(dispatch).toHaveBeenCalledTimes(2), { timeout: 1000 });

    registration.dispose();
  });
});
