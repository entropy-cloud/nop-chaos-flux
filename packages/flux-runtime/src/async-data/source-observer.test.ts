import { describe, expect, it, vi } from 'vitest';
import { createRendererRegistry, type RendererEnv } from '@nop-chaos/flux-core';
import { createExpressionCompiler, createFormulaCompiler } from '@nop-chaos/flux-formula';
import { createRendererRuntime } from '../index.js';
import { toRendererBindings, installBindings, bindComponent } from '@nop-chaos/flux-react-bindings';
import { env, textRenderer } from '../__tests__/test-fixtures.js';
import { createSourceObserver } from './source-observer.js';

const expressionCompiler = createExpressionCompiler(createFormulaCompiler());

describe('createSourceObserver', () => {
  it('resolves all entries and publishes values', async () => {
    const runtime = createRendererRuntime({
      registry: installBindings(createRendererRegistry(), toRendererBindings([bindComponent(textRenderer, () => null)])),
      env,
      expressionCompiler,
    });
    const page = runtime.createPageRuntime({});
    const observer = createSourceObserver(runtime);

    observer.run({
      scope: page.scope,
      entries: [
        { key: 'a', source: { type: 'data-source', formula: '${1 + 1}' } as never },
        { key: 'b', source: { type: 'data-source', formula: '${2 + 2}' } as never },
      ],
    });

    await vi.waitFor(() => {
      expect(observer.getSnapshot().value.a).toBe(2);
      expect(observer.getSnapshot().value.b).toBe(4);
    });

    observer.dispose();
  });

  it('aborts previous run when a new run starts', async () => {
    let firstResolve: ((value: unknown) => void) | undefined;
    let secondResolve: ((value: unknown) => void) | undefined;
    let callCount = 0;
    const runtime = createRendererRuntime({
      registry: createRendererRegistry([textRenderer]),
      env: {
        ...env,
        fetcher: async <T>() => {
          callCount += 1;
          return new Promise((resolve) => {
            if (callCount === 1) {
              firstResolve = resolve;
            } else {
              secondResolve = resolve;
            }
          }).then(() => ({ status: 0, data: { run: callCount } as T }));
        },
      } as RendererEnv,
      expressionCompiler,
    });
    const page = runtime.createPageRuntime({});
    const observer = createSourceObserver(runtime);

    observer.run({
      scope: page.scope,
      entries: [
        {
          key: 'data',
          source: { type: 'data-source', action: 'ajax', args: { url: '/api/first' } } as never,
        },
      ],
    });

    await vi.waitFor(() => expect(callCount).toBe(1));

    observer.run({
      scope: page.scope,
      entries: [
        {
          key: 'data',
          source: { type: 'data-source', action: 'ajax', args: { url: '/api/second' } } as never,
        },
      ],
    });

    await vi.waitFor(() => expect(callCount).toBe(2));

    secondResolve?.(undefined);

    await vi.waitFor(() => {
      expect(observer.getSnapshot().value.data).toEqual({ run: 2 });
    });

    firstResolve?.(undefined);
    await Promise.resolve();
    await Promise.resolve();

    expect(observer.getSnapshot().value.data).toEqual({ run: 2 });

    observer.dispose();
  });

  it('publishes transient error state when post-settlement processing throws', async () => {
    const runtime = createRendererRuntime({
      registry: createRendererRegistry([textRenderer]),
      env,
      expressionCompiler,
    });
    const page = runtime.createPageRuntime({});
    const observer = createSourceObserver(runtime);
    const listener = vi.fn(() => {
      if (listener.mock.calls.length === 2) {
        throw new Error('listener failed');
      }
    });

    observer.subscribe(listener);
    observer.run({
      scope: page.scope,
      entries: [
        {
          key: 'value',
          stateKey: 'sourceState',
          source: { type: 'data-source', formula: '${1 + 1}' } as never,
        },
      ],
    });

    await vi.waitFor(() => {
      expect(observer.getSnapshot().value.sourceState).toMatchObject({
        loading: false,
        status: 'error',
      });
      expect((observer.getSnapshot().value.sourceState as { error?: unknown }).error).toBeInstanceOf(Error);
    });

    observer.dispose();
  });

  it('classifies cancelled source results as idle instead of error', async () => {
    const runtime = createRendererRuntime({
      registry: createRendererRegistry([textRenderer]),
      env,
      expressionCompiler,
    });
    const observer = createSourceObserver({
      ...runtime,
      executeSource: vi.fn().mockResolvedValue({
        ok: false,
        cancelled: true,
        error: Object.assign(new Error('cancelled'), { name: 'AbortError' }),
      }),
    } as typeof runtime);
    const page = runtime.createPageRuntime({});

    observer.run({
      scope: page.scope,
      entries: [
        {
          key: 'value',
          stateKey: 'sourceState',
          source: { type: 'data-source', formula: '${1}' } as never,
        },
      ],
    });

    await vi.waitFor(() => {
      expect(observer.getSnapshot().value.sourceState).toMatchObject({
        loading: false,
        status: 'idle',
      });
    });

    observer.dispose();
  });

  it('keeps rejected source errors attached to the matching entry only', async () => {
    const errorA = new Error('source-a failed');
    const errorB = new Error('source-b failed');
    const executeSource = vi
      .fn()
      .mockRejectedValueOnce(errorA)
      .mockRejectedValueOnce(errorB);
    const runtime = createRendererRuntime({
      registry: createRendererRegistry([textRenderer]),
      env,
      expressionCompiler,
    });
    const observer = createSourceObserver({
      ...runtime,
      executeSource,
    } as typeof runtime);
    const page = runtime.createPageRuntime({});

    observer.run({
      scope: page.scope,
      entries: [
        { key: 'a', stateKey: 'aState', source: { type: 'data-source', formula: '${1}' } as never },
        { key: 'b', stateKey: 'bState', source: { type: 'data-source', formula: '${2}' } as never },
      ],
    });

    await vi.waitFor(() => {
      expect(observer.getSnapshot().value.aState).toMatchObject({ status: 'error', error: errorA });
      expect(observer.getSnapshot().value.bState).toMatchObject({ status: 'error', error: errorB });
    });

    observer.dispose();
  });
});
