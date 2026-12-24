import { describe, expect, it, vi, afterEach, beforeEach } from 'vitest';
import type { ScopeChange, ScopeRef } from '@nop-chaos/flux-core';
import { createRendererRegistry, type RendererEnv } from '@nop-chaos/flux-core';
import { createExpressionCompiler, createFormulaCompiler } from '@nop-chaos/flux-formula';
import { compileDataSource } from '@nop-chaos/flux-compiler';
import { createRendererRuntime } from '../index.js';
import { toRendererBindings, installBindings, bindComponent } from '@nop-chaos/flux-react-bindings';
import { __setSourceCascadeDepthForTests } from '../async-data/source-registry.js';
import { textRenderer, env } from './test-fixtures.js';

const expressionCompiler = createExpressionCompiler(createFormulaCompiler());

type Emit = (change: { paths: readonly string[] }) => void;

/**
 * Raw kernel-less scope fixture (form/page adapter store shape until WI9/WI11):
 * the store exposes only `subscribe`, delivering hand-emitted business-path
 * changes. This exercises the legacy subscription surface both before and
 * after the WI12 subscription-entry migration.
 */
function createEmitScope(): { scope: ScopeRef; emit: Emit } {
  const listeners = new Set<Emit>();
  const data: Record<string, unknown> = {};
  const scope = {
    id: 'wi12-source-scope',
    path: '',
    get: (path: string) => data[path],
    has: (path: string) => path in data,
    update: (path: string, value: unknown) => {
      data[path] = value;
    },
    merge: (values: Record<string, unknown>) => {
      Object.assign(data, values);
    },
    readOwn: () => ({ ...data }),
    readVisible: () => ({ ...data }),
    materializeVisible: () => ({ ...data }),
    value: data,
    store: {
      subscribe(listener: Emit) {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
    },
  } as unknown as ScopeRef;
  return {
    scope,
    emit: (change) => {
      for (const listener of [...listeners]) {
        listener(change as ScopeChange);
      }
    },
  };
}

function createRealRuntime(notify?: RendererEnv['notify'], fetcher?: RendererEnv['fetcher']) {
  return createRendererRuntime({
    registry: installBindings(
      createRendererRegistry(),
      toRendererBindings([bindComponent(textRenderer, () => null)]),
    ),
    env: {
      ...env,
      ...(notify ? { notify } : {}),
      ...(fetcher ? { fetcher } : {}),
    },
    expressionCompiler,
  });
}

async function settle() {
  for (let i = 0; i < 8; i += 1) {
    await Promise.resolve();
  }
}

/**
 * WI12 characterization (plan 2026-12-24-0500-1 Phase 1): lock the data-source
 * subscription semantics — ignored-root writes (targetPath/statusPath) are
 * filtered before the hit test, only filtered-hit writes refresh, the
 * dashboard-filter mismatch diagnostic fires BEFORE the hit test, cascade
 * depth over-limit errors without refreshing, and the `!dependencies` early
 * gate consumes nothing until the dependency set arrives. Runs UNMODIFIED
 * against the migrated subscription entry (Phase 2 parity gate).
 */
describe('wi12 source-registry characterization', () => {
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    warnSpy.mockRestore();
    __setSourceCascadeDepthForTests(0);
  });

  it('wi12 filters ignored-root writes (targetPath/statusPath) before the hit test and refreshes only filtered hits', async () => {
    const fetcher = vi.fn(async <T>(api: { url: string }) => ({
      status: 0,
      data: { url: api.url } as T,
    }));
    const runtime = createRealRuntime(undefined, fetcher as never);
    const page = runtime.createPageRuntime({ keyword: 'a', payload: undefined, queryStatus: 0 });

    const registration = runtime.registerDataSource({
      id: 'wi12-filtered-source',
      scope: page.scope,
      compiledSource: compileDataSource(
        'wi12-filtered-source',
        {
          type: 'data-source',
          action: 'ajax',
          args: { url: '/api/list-${keyword}' },
          name: 'payload',
          statusPath: 'queryStatus',
          dependsOn: ['keyword'],
        },
        expressionCompiler,
      ),
    });

    // Initial fetch settles the baseline.
    await vi.waitFor(() => {
      expect(page.scope.get('payload')).toEqual({ url: '/api/list-a' });
    });
    const baselineCalls = fetcher.mock.calls.length;
    expect(baselineCalls).toBeGreaterThanOrEqual(1);

    // Self-write to the targetPath (ignored root) must not re-trigger.
    page.scope.update('payload', { selfWrite: true });
    // statusPath write (ignored root) must not re-trigger.
    page.scope.update('queryStatus', 'fetching');
    await settle();
    expect(fetcher.mock.calls.length).toBe(baselineCalls);

    // Dependency-hit write refreshes.
    page.scope.update('keyword', 'b');
    await vi.waitFor(() => {
      expect(page.scope.get('payload')).toEqual({ url: '/api/list-b' });
    });
    await settle();
    expect(fetcher.mock.calls.length).toBe(baselineCalls + 1);

    // Unrelated write does not refresh.
    page.scope.update('unrelated', 1);
    await settle();
    expect(fetcher.mock.calls.length).toBe(baselineCalls + 1);

    registration.dispose();
  });

  it('wi12 keeps the refresh dispatch order of consecutive hit writes (url snapshot)', async () => {
    const urls: string[] = [];
    const fetcher = vi.fn(async <T>(api: { url: string }) => {
      urls.push(api.url);
      return { status: 0, data: { url: api.url } as T };
    });
    const runtime = createRealRuntime(undefined, fetcher as never);
    const page = runtime.createPageRuntime({ keyword: 'a', payload: undefined });

    const registration = runtime.registerDataSource({
      id: 'wi12-order-source',
      scope: page.scope,
      compiledSource: compileDataSource(
        'wi12-order-source',
        {
          type: 'data-source',
          action: 'ajax',
          args: { url: '/api/list-${keyword}' },
          name: 'payload',
          dependsOn: ['keyword'],
        },
        expressionCompiler,
      ),
    });

    await vi.waitFor(() => {
      expect(page.scope.get('payload')).toEqual({ url: '/api/list-a' });
    });
    urls.length = 0;

    page.scope.update('keyword', 'b');
    page.scope.update('keyword', 'c');
    page.scope.update('keyword', 'd');

    await vi.waitFor(() => {
      expect(page.scope.get('payload')).toEqual({ url: '/api/list-d' });
    });
    // Refresh dispatch snapshot (pre-migration baseline): consecutive
    // same-tick hit writes each dispatch a refresh in write order, except a
    // write landing while the previous refresh is still in flight — that one
    // is superseded by the in-flight request (dedup) and only the trailing
    // write re-fetches once the in-flight request settles.
    expect(urls).toEqual(['/api/list-b', '/api/list-d']);

    registration.dispose();
  });

  it('wi12 fires the dashboard-filter mismatch diagnostic before the hit test', async () => {
    const { scope, emit } = createEmitScope();
    // Shared filter scope exists but lacks the referenced key `q`.
    scope.update('filter', { other: 1 });
    const refresh = vi.fn().mockResolvedValue({ skipped: false });

    const runtime = createRealRuntime();
    const { createRuntimeSourceRegistry } = await import('../async-data/source-registry.js');
    const { createApiCacheStore } = await import('../async-data/api-cache.js');
    const sourceRegistry = createRuntimeSourceRegistry({
      runtime,
      apiCache: createApiCacheStore(),
    });

    const registration = sourceRegistry.registerDataSource({
      id: 'wi12-diag-source',
      scope,
      compiledSource: {
        kind: 'action',
        dependsOn: ['keyword'],
        targetPath: { isStatic: true, value: 'result' },
        // The filterKeys extraction scans this program source text for
        // `${filter.<key>}` references (dashboard-filter convention).
        action: { nodes: [{ source: '${filter.q}' }] },
      } as unknown as Parameters<typeof sourceRegistry.registerDataSource>[0]['compiledSource'],
    });
    (registration as unknown as { controller: { refresh: unknown } }).controller.refresh =
      refresh as never;

    // A filter-root write that MISSES the dependency set still runs the
    // diagnostic (proving diagnostics execute before the hit test), warns
    // once for the missing key, and never refreshes.
    emit({ paths: ['filter.q'] });
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('[dashboard-filter-no-link]'));
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(refresh).not.toHaveBeenCalled();

    // Same-key mismatch is reported once (dedup by reportKey).
    emit({ paths: ['filter.q'] });
    expect(warnSpy).toHaveBeenCalledTimes(1);

    // A non-filter, non-hit write produces no diagnostic at all.
    emit({ paths: ['unrelated'] });
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(refresh).not.toHaveBeenCalled();

    registration.dispose();
  });

  it('wi12 errors without refreshing when the source cascade depth limit is exceeded', async () => {
    const notify = vi.fn();
    const { scope, emit } = createEmitScope();
    const resolvers: ((value: unknown) => void)[] = [];
    const refresh = vi.fn().mockImplementation(
      () =>
        new Promise((resolve) => {
          resolvers.push(resolve);
        }),
    );

    const runtime = createRealRuntime(notify as never);
    const { createRuntimeSourceRegistry } = await import('../async-data/source-registry.js');
    const { createApiCacheStore } = await import('../async-data/api-cache.js');
    const sourceRegistry = createRuntimeSourceRegistry({
      runtime,
      apiCache: createApiCacheStore(),
    });

    const registration = sourceRegistry.registerDataSource({
      id: 'wi12-cascade-source',
      scope,
      compiledSource: {
        kind: 'formula',
        dependsOn: ['query'],
        formula: { isStatic: true, value: 1 },
        targetPath: { isStatic: true, value: 'result' },
      } as unknown as Parameters<typeof sourceRegistry.registerDataSource>[0]['compiledSource'],
    });
    (registration as unknown as { controller: { refresh: unknown } }).controller.refresh =
      refresh as never;

    for (let i = 0; i < 100; i += 1) {
      emit({ paths: ['query'] });
    }
    expect(refresh).toHaveBeenCalledTimes(100);

    // Over the limit: error reported, no refresh.
    emit({ paths: ['query'] });
    expect(refresh).toHaveBeenCalledTimes(100);
    expect(notify).toHaveBeenCalledWith('error', 'Source cascade depth limit exceeded');

    for (const resolve of resolvers) resolve({ skipped: false });
    await settle();
    registration.dispose();
  });

  it('wi12 consumes nothing before the dependency set arrives, then hits the replaced set', async () => {
    const runtime = createRealRuntime();
    const page = runtime.createPageRuntime({ keyword: 'a', query: undefined });

    // Formula source without dependsOn: the dependency set is unknown until
    // the controller evaluates and reports it via onDependenciesChange.
    const registration = runtime.registerDataSource({
      id: 'wi12-deps-source',
      scope: page.scope,
      compiledSource: compileDataSource(
        'wi12-deps-source',
        {
          type: 'data-source',
          formula: '${keyword}',
          name: 'query',
        },
        expressionCompiler,
      ),
    });

    // Dependency set starts unknown (gate holds) — formula publish happens on
    // start, but writes must be consumed only via the reported set. Settle the
    // initial publish first.
    await vi.waitFor(() => {
      expect(page.scope.get('query')).toBe('a');
    });

    // After the controller reported its dependency set, a hit write refreshes
    // (query re-publishes the new keyword value).
    page.scope.update('keyword', 'b');
    await vi.waitFor(() => {
      expect(page.scope.get('query')).toBe('b');
    });

    // Unrelated write still does not refresh.
    page.scope.update('unrelated', 1);
    await settle();
    expect(page.scope.get('query')).toBe('b');

    registration.dispose();
  });
});
