import { describe, expect, it, vi } from 'vitest';
import { createRendererRegistry, type RendererEnv } from '@nop-chaos/flux-core';
import { compileDataSource } from '@nop-chaos/flux-compiler';
import { createExpressionCompiler, createFormulaCompiler } from '@nop-chaos/flux-formula';
import { createRendererRuntime } from '../index.js';
import { toRendererBindings, installBindings, bindComponent } from '@nop-chaos/flux-react-bindings';
import { textRenderer, env } from './test-fixtures.js';

const expressionCompiler = createExpressionCompiler(createFormulaCompiler());

describe('createRendererRuntime', () => {
  it('refreshes registered data sources by name within an explicit scope', async () => {
    const runtime = createRendererRuntime({
      registry: installBindings(createRendererRegistry(), toRendererBindings([bindComponent(textRenderer, () => null)])),
      env,
      expressionCompiler,
    });
    const page = runtime.createPageRuntime({ price: 2, qty: 3 });

    const registration = runtime.registerDataSource({
      id: 'scoped-total',
      scope: page.scope,
      compiledSource: compileDataSource(
        'scoped-total',
        {
          type: 'data-source',
          name: 'total',
          formula: '${(price || 0) * (qty || 0)}',
        },
        expressionCompiler,
      ),
    });

    await vi.waitFor(() => {
      expect(page.scope.get('total')).toBe(6);
    });

    page.scope.update('qty', 5);

    await expect(
      runtime.refreshDataSource({ name: 'total', scope: page.scope }),
    ).resolves.toEqual({ found: true, result: { skipped: false, ok: true } });
    expect(page.scope.get('total')).toBe(10);

    registration.dispose();
  });

  it('auto-recomputes formula sources when dependent scope paths change', async () => {
    const runtime = createRendererRuntime({
      registry: createRendererRegistry([textRenderer]),
      env,
      expressionCompiler,
    });
    const page = runtime.createPageRuntime({ price: 2, qty: 3, note: 'ignore' });

    const registration = runtime.registerDataSource({
      id: 'auto-total',
      scope: page.scope,
      compiledSource: compileDataSource(
        'auto-total',
        {
          type: 'data-source',
          name: 'total',
          formula: '${(price || 0) * (qty || 0)}',
        },
        expressionCompiler,
      ),
    });

    await vi.waitFor(() => {
      expect(page.scope.get('total')).toBe(6);
    });

    page.scope.update('note', 'still ignore');
    await Promise.resolve();
    expect(page.scope.get('total')).toBe(6);

    page.scope.update('qty', 4);

    await vi.waitFor(() => {
      expect(page.scope.get('total')).toBe(8);
    });

    registration.dispose();
  });

  it('auto-refreshes api sources when request dependencies change', async () => {
    const fetcherImpl: RendererEnv['fetcher'] = async <T>(api: { url: string }) => ({
      status: 0,
      data: { url: api.url } as T,
    });
    const fetcher = vi.fn(fetcherImpl);
    const runtime = createRendererRuntime({
      registry: createRendererRegistry([textRenderer]),
      env: {
        ...env,
        fetcher: ((api, ctx) => fetcher(api, ctx)) as RendererEnv['fetcher'],
      },
      expressionCompiler,
    });
    const page = runtime.createPageRuntime({ userId: 1, note: 'ignore' });

    const registration = runtime.registerDataSource({
      id: 'user-api-source',
      scope: page.scope,
      compiledSource: compileDataSource(
        'user-api-source',
        {
          type: 'data-source',
          action: 'ajax',
          args: { url: '/api/users/${userId}' },
          name: 'payload',
        },
        expressionCompiler,
      ),
    });

    await vi.waitFor(() => {
      expect(page.scope.get('payload')).toEqual({ url: '/api/users/1' });
    });

    page.scope.update('note', 'still ignore');
    await Promise.resolve();
    expect(fetcher).toHaveBeenCalledTimes(1);

    page.scope.update('userId', 2);

    await vi.waitFor(() => {
      expect(page.scope.get('payload')).toEqual({ url: '/api/users/2' });
    });

    expect(fetcher).toHaveBeenCalledTimes(2);
    registration.dispose();
  });

  it('does not auto-refresh api sources without discovered dependencies on unrelated scope writes', async () => {
    const fetcherImpl: RendererEnv['fetcher'] = async <T>(api: { url: string }) => ({
      status: 0,
      data: { url: api.url } as T,
    });
    const fetcher = vi.fn(fetcherImpl);
    const runtime = createRendererRuntime({
      registry: createRendererRegistry([textRenderer]),
      env: {
        ...env,
        fetcher: ((api, ctx) => fetcher(api, ctx)) as RendererEnv['fetcher'],
      },
      expressionCompiler,
    });
    const page = runtime.createPageRuntime({});

    const registration = runtime.registerDataSource({
      id: 'static-user-api-source',
      scope: page.scope,
      compiledSource: compileDataSource(
        'static-user-api-source',
        {
          type: 'data-source',
          action: 'ajax',
          args: { url: '/api/users/static' },
          name: 'payload',
        },
        expressionCompiler,
      ),
    });

    await vi.waitFor(() => {
      expect(page.scope.get('payload')).toEqual({ url: '/api/users/static' });
    });

    page.scope.update('$_crud.request-owned.query', { values: {}, refreshCount: 0 });
    page.scope.update('$_crud.request-owned.pagination', { currentPage: 1, pageSize: 10 });

    await Promise.resolve();
    await Promise.resolve();

    expect(fetcher).toHaveBeenCalledTimes(1);
    registration.dispose();
  });

  it('supersedes an in-flight api source refresh with the latest request', async () => {
    let callCount = 0;
    let releaseSecond: (() => void) | undefined;
    const fetcher = vi.fn(async <T>(api: { url: string }, ctx: { signal?: AbortSignal }) => {
      callCount += 1;

      if (callCount === 1) {
        return new Promise((_, reject) => {
          ctx.signal?.addEventListener(
            'abort',
            () => {
              reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
            },
            { once: true },
          );
        }) as Promise<{ status: number; data: T }>;
      }

      await new Promise<void>((resolve) => {
        releaseSecond = resolve;
      });

      return {
        status: 0,
        data: { url: api.url } as T,
      };
    });
    const runtime = createRendererRuntime({
      registry: createRendererRegistry([textRenderer]),
      env: {
        ...env,
        fetcher: fetcher as RendererEnv['fetcher'],
      },
      expressionCompiler,
    });
    const page = runtime.createPageRuntime({ userId: 1 });

    const registration = runtime.registerDataSource({
      id: 'latest-user-api-source',
      scope: page.scope,
      compiledSource: compileDataSource(
        'latest-user-api-source',
        {
          type: 'data-source',
          action: 'ajax',
          args: { url: '/api/users/${userId}' },
          name: 'payload',
        },
        expressionCompiler,
      ),
    });

    await vi.waitFor(() => {
      expect(fetcher).toHaveBeenCalledTimes(1);
    });

    page.scope.update('userId', 2);

    await vi.waitFor(() => {
      expect(fetcher).toHaveBeenCalledTimes(2);
    });

    releaseSecond?.();

    await vi.waitFor(() => {
      expect(page.scope.get('payload')).toEqual({ url: '/api/users/2' });
    });

    registration.dispose();
  });

  it('keeps the in-flight api source request when refresh dedup is ignore-new', async () => {
    let callCount = 0;
    let firstSignal: AbortSignal | undefined;
    let releaseFirst: (() => void) | undefined;
    const fetcher = vi.fn(async <T>(api: { url: string }, ctx: { signal?: AbortSignal }) => {
      callCount += 1;

      if (callCount === 1) {
        firstSignal = ctx.signal;
        await new Promise<void>((resolve) => {
          releaseFirst = resolve;
        });
      }

      return {
        status: 0,
        data: { url: api.url } as T,
      };
    });
    const runtime = createRendererRuntime({
      registry: createRendererRegistry([textRenderer]),
      env: {
        ...env,
        fetcher: ((api, ctx) => fetcher(api, ctx)) as RendererEnv['fetcher'],
      },
      expressionCompiler,
    });
    const page = runtime.createPageRuntime({ userId: 1 });

    const registration = runtime.registerDataSource({
      id: 'stable-user-api-source',
      scope: page.scope,
      compiledSource: compileDataSource(
        'stable-user-api-source',
        {
          type: 'data-source',
          action: 'ajax',
          args: { url: '/api/users/${userId}' },
          name: 'payload',
          control: {
            dedup: 'ignore-new',
          },
        },
        expressionCompiler,
      ),
    });

    await vi.waitFor(() => {
      expect(fetcher).toHaveBeenCalledTimes(1);
    });

    page.scope.update('userId', 2);
    await Promise.resolve();
    await Promise.resolve();

    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(firstSignal?.aborted).toBe(false);

    releaseFirst?.();

    await vi.waitFor(() => {
      expect(page.scope.get('payload')).toEqual({ url: '/api/users/1' });
    });

    registration.dispose();
  });
});
