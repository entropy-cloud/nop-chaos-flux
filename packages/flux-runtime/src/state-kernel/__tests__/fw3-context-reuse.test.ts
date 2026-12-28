import { describe, expect, it } from 'vitest';
import type { CompiledRuntimeValue, RendererEnv, ScopeRef } from '@nop-chaos/flux-core';
import { createExpressionCompiler, createFormulaCompiler } from '@nop-chaos/flux-formula';
import { createEvalContext } from '@nop-chaos/flux-formula';
import { createRevisionScopedEvalContext } from '../../eval-context-cache.js';
import {
  __fw3EvalContextCacheEntry,
  __fw3EvalContextReuseStats,
  __fw3ResetEvalContextReuseStats,
} from '../../eval-context-cache.js';
import { createKernelScopeStore } from '../kernel-scope-store.js';
import { createScopeRef } from '../../scope.js';
import { env } from '../../__tests__/test-fixtures.js';

type StoreHandle = ReturnType<typeof createKernelScopeStore>;

function makeScope(initial?: Record<string, unknown>): { scope: ScopeRef; store: StoreHandle } {
  const store = createKernelScopeStore(
    (initial ?? { title: 'init', count: 0, nested: { value: 1 } }) as Record<string, any>,
  );
  const scope = createScopeRef({ id: 'fw3-root', path: '$', store });
  return { scope, store };
}

function makeCompiler() {
  return createExpressionCompiler(createFormulaCompiler(), {
    contextFactory: createRevisionScopedEvalContext,
  });
}

function compileDynamic(compiler: ReturnType<typeof makeCompiler>, source: string) {
  return compiler.compileValue(source) as CompiledRuntimeValue<string>;
}

function revisionOf(scope: ScopeRef): number {
  return scope.store?.getLastChange()?.revision ?? 0;
}

describe('FW-3 eval-context reuse (scope, kernel revision)', () => {
  it('same-revision multi-exec reuses one context (seam counters)', () => {
    __fw3ResetEvalContextReuseStats();
    const { scope } = makeScope();
    scope.update('title', 'written', { origin: 'native-edit' });
    const compiler = makeCompiler();
    const compiled = compileDynamic(compiler, '${title}');
    const first = compiler.evaluateValue(compiled, scope, env as unknown as RendererEnv);
    const second = compiler.evaluateValue(compiled, scope, env as unknown as RendererEnv);
    const third = compiler.evaluateValue(compiled, scope, env as unknown as RendererEnv);
    expect(first).toBe('written');
    expect(second).toBe('written');
    expect(third).toBe('written');
    const stats = __fw3EvalContextReuseStats();
    expect(stats.created).toBe(1);
    expect(stats.reused).toBe(2);
    const entry = __fw3EvalContextCacheEntry(scope);
    expect(entry).not.toBeNull();
    expect(entry?.revision).toBe(revisionOf(scope));
  });

  it('revision change reallocates the context', () => {
    __fw3ResetEvalContextReuseStats();
    const { scope } = makeScope();
    scope.update('title', 'v1', { origin: 'native-edit' });
    const compiler = makeCompiler();
    const compiled = compileDynamic(compiler, '${title}');
    expect(compiler.evaluateValue(compiled, scope, env as unknown as RendererEnv)).toBe('v1');
    const createdBefore = __fw3EvalContextReuseStats().created;
    scope.update('title', 'v2', { origin: 'native-edit' });
    expect(compiler.evaluateValue(compiled, scope, env as unknown as RendererEnv)).toBe('v2');
    const stats = __fw3EvalContextReuseStats();
    expect(stats.created).toBe(createdBefore + 1);
    expect(__fw3EvalContextCacheEntry(scope)?.revision).toBe(revisionOf(scope));
  });

  it('materialized snapshot rides the context lifecycle: reused within revision, reallocated on invalidation', () => {
    __fw3ResetEvalContextReuseStats();
    const { scope } = makeScope();
    scope.update('title', 'v1', { origin: 'native-edit' });
    const compiler = makeCompiler();
    const compiled = compileDynamic(compiler, '${title}');
    compiler.evaluateValue(compiled, scope, env as unknown as RendererEnv);
    const ctxA = createRevisionScopedEvalContext(scope);
    const ctxB = createRevisionScopedEvalContext(scope);
    expect(ctxA).toBe(ctxB);
    const snapA = ctxA.materialize();
    const snapB = ctxB.materialize();
    expect(snapA).toBe(snapB);
    scope.update('count', 42, { origin: 'native-edit' });
    const ctxC = createRevisionScopedEvalContext(scope);
    expect(ctxC).not.toBe(ctxA);
    const snapC = ctxC.materialize();
    expect(snapC).not.toBe(snapA);
    expect(snapC.count).toBe(42);
    expect(snapA.count).toBe(0);
  });

  it('differential equivalence: resolve/has/materialize outputs byte-identical vs fresh contexts', () => {
    __fw3ResetEvalContextReuseStats();
    const { scope } = makeScope();
    scope.update('title', 'equivalence', { origin: 'native-edit' });
    const compiler = makeCompiler();
    const compiled = compileDynamic(compiler, '${title}');
    compiler.evaluateValue(compiled, scope, env as unknown as RendererEnv);
    const reused = createRevisionScopedEvalContext(scope);
    const paths = ['title', 'nested.value', 'nested.missing.deep', 'absent'];
    for (const path of paths) {
      const fresh = createEvalContext(scope);
      expect(reused.resolve(path)).toBe(fresh.resolve(path));
      expect(reused.has(path)).toBe(fresh.has(path));
    }
    const freshMaterialized = createEvalContext(scope).materialize();
    expect(JSON.stringify(reused.materialize())).toBe(JSON.stringify(freshMaterialized));
    expect(reused.resolve('title')).toBe('equivalence');
    expect(reused.has('title')).toBe(true);
    expect(reused.has('absent')).toBe(false);
  });

  it('leak surface: rapid revision churn keeps a single bounded cache entry per scope', () => {
    __fw3ResetEvalContextReuseStats();
    const { scope } = makeScope();
    const compiler = makeCompiler();
    const compiled = compileDynamic(compiler, '${title}');
    const churnWrites = 5000;
    for (let i = 0; i < churnWrites; i += 1) {
      scope.update('title', `v${i}`, { origin: 'native-edit' });
      compiler.evaluateValue(compiled, scope, env as unknown as RendererEnv);
    }
    const stats = __fw3EvalContextReuseStats();
    expect(stats.created).toBeLessThanOrEqual(churnWrites + 1);
    const entry = __fw3EvalContextCacheEntry(scope);
    expect(entry).not.toBeNull();
    expect(entry?.revision).toBe(revisionOf(scope));
    expect(compiler.evaluateValue(compiled, scope, env as unknown as RendererEnv)).toBe(
      `v${churnWrites - 1}`,
    );
  });
});
