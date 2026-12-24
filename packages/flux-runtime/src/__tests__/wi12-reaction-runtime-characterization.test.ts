import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRendererRegistry, type ForceableReactionRegistration, type RendererEnv } from '@nop-chaos/flux-core';
import { createExpressionCompiler, createFormulaCompiler } from '@nop-chaos/flux-formula';
import { compileReaction } from '@nop-chaos/flux-compiler';
import { createRendererRuntime } from '../index.js';
import { toRendererBindings, installBindings, bindComponent } from '@nop-chaos/flux-react-bindings';
import { textRenderer, env } from './test-fixtures.js';

const expressionCompiler = createExpressionCompiler(createFormulaCompiler());

function createRuntime(notify?: RendererEnv['notify']) {
  return createRendererRuntime({
    registry: installBindings(
      createRendererRegistry(),
      toRendererBindings([bindComponent(textRenderer, () => null)]),
    ),
    env: notify ? { ...env, notify } : env,
    expressionCompiler,
  });
}

function compileCountReaction(id: string, options?: { debounce?: number }) {
  return compileReaction(
    id,
    {
      type: 'reaction',
      watch: '${count}',
      ...(options?.debounce !== undefined ? { debounce: options.debounce } : {}),
      actions: {
        action: 'setValue',
        args: { path: 'message', value: 'count:${count}' },
      },
    },
    expressionCompiler,
  );
}

async function flushMicrotasks() {
  for (let i = 0; i < 8; i += 1) {
    await Promise.resolve();
  }
}

/**
 * WI12 characterization (plan 2026-12-24-0500-1 Phase 1): lock the reaction
 * scheduling semantics that the subscription-consumer migration must preserve:
 * microtask batching of same-tick writes, debounce window reset, force()
 * routed through the same queue, miss writes producing zero runs, and
 * disposal cutting all notifications. The suite runs UNMODIFIED against the
 * migrated subscription entry (Phase 2 parity gate).
 */
describe('wi12 reaction-runtime characterization', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('wi12 batches multiple same-tick dependency-hit writes into one microtask run with aggregated paths', async () => {
    const runtime = createRuntime();
    const page = runtime.createPageRuntime({ count: 0, message: 'start' });
    const dispatches: unknown[] = [];

    const registration = runtime.registerReaction({
      id: 'wi12-batch',
      scope: page.scope,
      compiledReaction: compileCountReaction('wi12-batch'),
      dispatch: async (action, ctx) => {
        dispatches.push({ action, ctx });
        return runtime.dispatch(action, {
          runtime,
          scope: ctx?.scope ?? page.scope,
          page,
        });
      },
    });

    page.scope.update('count', 1);
    page.scope.update('count', 2);
    page.scope.update('count', 3);

    // Same-tick writes: nothing has run yet (microtask scheduling).
    expect(dispatches).toHaveLength(0);
    expect(page.scope.get('message')).toBe('start');

    await flushMicrotasks();
    await vi.runAllTimersAsync();

    // One run total, observing the latest value.
    expect(dispatches).toHaveLength(1);
    expect(page.scope.get('message')).toBe('count:3');

    registration.dispose();
  });

  it('wi12 resets the debounce timer on writes inside the window', async () => {
    const runtime = createRuntime();
    const page = runtime.createPageRuntime({ count: 0, message: 'start' });
    const dispatch = vi.fn(async (action: never, ctx: never) =>
      runtime.dispatch(action, {
        runtime,
        scope: (ctx as { scope?: typeof page.scope } | undefined)?.scope ?? page.scope,
        page,
      }),
    );

    const registration = runtime.registerReaction({
      id: 'wi12-debounce',
      scope: page.scope,
      compiledReaction: compileCountReaction('wi12-debounce', { debounce: 20 }),
      dispatch: dispatch as never,
    });

    page.scope.update('count', 1);
    await vi.advanceTimersByTimeAsync(10);
    expect(dispatch).not.toHaveBeenCalled();

    // Second write inside the debounce window resets the timer: the run must
    // land a full 20ms after THIS write, not 10ms after the first.
    page.scope.update('count', 2);
    await vi.advanceTimersByTimeAsync(15);
    expect(dispatch).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(10);
    await flushMicrotasks();

    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(page.scope.get('message')).toBe('count:2');

    registration.dispose();
  });

  it('wi12 routes force() through the same queue as write triggers', async () => {
    const runtime = createRuntime();
    const page = runtime.createPageRuntime({ count: 0, message: 'start' });
    const dispatch = vi.fn();

    const registration = runtime.registerReaction({
      id: 'wi12-force',
      scope: page.scope,
      compiledReaction: compileCountReaction('wi12-force'),
      dispatch: dispatch as never,
    });

    // No dependency write at all: only the forced run.
    (registration as ForceableReactionRegistration).force(['count']);
    expect(dispatch).not.toHaveBeenCalled();

    await flushMicrotasks();
    await vi.runAllTimersAsync();

    expect(dispatch).toHaveBeenCalledTimes(1);

    // A second force while not running queues another single run.
    (registration as ForceableReactionRegistration).force();
    await flushMicrotasks();
    await vi.runAllTimersAsync();
    expect(dispatch).toHaveBeenCalledTimes(2);

    registration.dispose();
  });

  it('wi12 produces zero runs for dependency-miss writes', async () => {
    const runtime = createRuntime();
    const page = runtime.createPageRuntime({ count: 0, other: 0, message: 'start' });
    const dispatch = vi.fn();

    const registration = runtime.registerReaction({
      id: 'wi12-miss',
      scope: page.scope,
      compiledReaction: compileCountReaction('wi12-miss'),
      dispatch: dispatch as never,
    });

    page.scope.update('other', 1);
    page.scope.update('other', 2);
    await flushMicrotasks();
    await vi.runAllTimersAsync();

    expect(dispatch).not.toHaveBeenCalled();
    expect(page.scope.get('message')).toBe('start');

    registration.dispose();
  });

  it('wi12 produces zero notifications after dispose', async () => {
    const runtime = createRuntime();
    const page = runtime.createPageRuntime({ count: 0, message: 'start' });
    const dispatch = vi.fn();

    const registration = runtime.registerReaction({
      id: 'wi12-dispose',
      scope: page.scope,
      compiledReaction: compileCountReaction('wi12-dispose'),
      dispatch: dispatch as never,
    });

    registration.dispose();
    page.scope.update('count', 9);
    await flushMicrotasks();
    await vi.runAllTimersAsync();

    expect(dispatch).not.toHaveBeenCalled();
    expect(page.scope.get('message')).toBe('start');
  });
});
