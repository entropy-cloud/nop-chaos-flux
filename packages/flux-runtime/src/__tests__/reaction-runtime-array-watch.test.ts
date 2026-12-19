import { describe, expect, it, vi } from 'vitest';
import {
  createRendererRegistry,
  type ActionContext,
  type RendererEnv,
  type RendererHelpers,
  type SchemaValue,
} from '@nop-chaos/flux-core';
import { createExpressionCompiler, createFormulaCompiler } from '@nop-chaos/flux-formula';
import { compileReaction } from '@nop-chaos/flux-compiler';
import { createRendererRuntime } from '../index.js';
import { toRendererBindings, installBindings, bindComponent } from '@nop-chaos/flux-react-bindings';
import { registerReaction as registerOwnedReaction } from '../async-data/reaction-runtime.js';

const notify = vi.fn();
const env: RendererEnv = {
  fetcher: async <T>() => ({ status: 0, data: null as T }),
  notify,
};

const expressionCompiler = createExpressionCompiler(createFormulaCompiler());

function createRuntime() {
  return createRendererRuntime({
    registry: installBindings(
      createRendererRegistry(),
      toRendererBindings([bindComponent({ type: 'text' as const }, () => null)]),
    ),
    env,
    expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
  });
}

/** Reaction runs are microtask-batched; a couple of turns settles one batch. */
async function flushReactionBatch(): Promise<void> {
  await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('array watch semantics', () => {
  it('fires when ANY watched path changes (not just the first entry)', async () => {
    vi.useRealTimers();

    const runtime = createRuntime();
    const page = runtime.createPageRuntime({ userId: 0, filters: 'none', page: 1, firedWith: '' });
    const dispatch = vi.fn(
      (action: Parameters<RendererHelpers['dispatch']>[0], ctx?: Partial<ActionContext>) =>
        runtime.dispatch(
          {
            action: 'setValue',
            args: {
              path: 'firedWith',
              value: (ctx?.evaluationBindings as { value?: SchemaValue } | undefined)?.value,
            },
          },
          { runtime, scope: page.scope },
        ),
    );

    const registration = registerOwnedReaction({
      id: 'array-watch-any-entry',
      runtime,
      scope: page.scope,
      compiledReaction: compileReaction(
        'array-watch-any-entry',
        {
          type: 'reaction',
          watch: ['${userId}', '${filters}'],
          actions: { action: 'custom:noop' },
        },
        expressionCompiler,
      ),
      helpers: { dispatch },
    });

    page.scope.update('userId', 1);
    await vi.waitFor(() => {
      expect(dispatch).toHaveBeenCalledTimes(1);
    });
    // The array watch evaluates to the whole tuple: [userId, filters].
    expect(page.scope.get('firedWith')).toEqual([1, 'none']);

    page.scope.update('filters', 'active');
    await vi.waitFor(() => {
      expect(dispatch).toHaveBeenCalledTimes(2);
    });
    expect(page.scope.get('firedWith')).toEqual([1, 'active']);

    registration.dispose();
  });

  it('does not fire when an unwatched path changes', async () => {
    vi.useRealTimers();

    const runtime = createRuntime();
    const page = runtime.createPageRuntime({ userId: 0, filters: 'none', page: 1, firedWith: '' });
    const dispatch = vi.fn();

    const registration = registerOwnedReaction({
      id: 'array-watch-unrelated',
      runtime,
      scope: page.scope,
      compiledReaction: compileReaction(
        'array-watch-unrelated',
        {
          type: 'reaction',
          watch: ['${userId}', '${filters}'],
          actions: { action: 'custom:noop' },
        },
        expressionCompiler,
      ),
      helpers: { dispatch },
    });

    page.scope.update('page', 2);
    await flushReactionBatch();
    expect(dispatch).not.toHaveBeenCalled();
    expect(page.scope.get('firedWith')).toBe('');

    registration.dispose();
  });
});
