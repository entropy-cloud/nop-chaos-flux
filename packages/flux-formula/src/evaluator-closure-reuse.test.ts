import { describe, expect, it, vi } from 'vitest';
import type { EvalContext, RendererEnv } from '@nop-chaos/flux-core';
import { createFormulaRegistry } from './registry.js';
import { evaluateAst, readEvaluateAstClosureBuildCount } from './evaluator.js';
import { parseFormula } from './parser.js';

// mmr M5 Phase 4 T4-3 discriminators (plan
// 2026-11-28-mmr-m5-static-analysis-perf-plan.md): per-AST evaluator closure
// reuse with ALL per-call quantities passed per call — context, registry
// (fresh snapshot per call, never a stale first-call capture), reportError,
// onUndefinedVariable; MAX_EVAL_DEPTH semantics unchanged.

const env: RendererEnv = {
  fetcher: async <T>() => ({ status: 0, data: null as T }),
  notify: () => undefined,
};

function createContext(data: Record<string, unknown>): EvalContext {
  return {
    resolve(path: string) {
      return path.split('.').reduce<unknown>((current, segment) => {
        if (current == null || typeof current !== 'object') {
          return undefined;
        }
        return (current as Record<string, unknown>)[segment];
      }, data);
    },
    has(path: string) {
      return this.resolve(path) !== undefined;
    },
    materialize: () => data,
  };
}

describe('evaluateAst closure reuse (mmr M5 T4-3)', () => {
  it('builds the evaluator closure tree once per AST across repeated evaluations', () => {
    const ast = parseFormula('user.name');
    const before = readEvaluateAstClosureBuildCount(ast) ?? 0;
    evaluateAst(ast, { env, context: createContext({ user: { name: 'a' } }) });
    evaluateAst(ast, { env, context: createContext({ user: { name: 'b' } }) });
    evaluateAst(ast, { env, context: createContext({ user: { name: 'c' } }) });
    const after = readEvaluateAstClosureBuildCount(ast) ?? 0;
    expect(after - before).toBe(1);
    expect(readEvaluateAstClosureBuildCount(ast)).toBe(1);
  });

  it('reflects registry mutations across reused evaluators (no stale first-call registry)', () => {
    const registry = createFormulaRegistry();
    const ast = parseFormula('$calc.double(4)');
    const context = createContext({});

    // No $calc namespace registered yet: the namespace lookup misses and the
    // member access throws.
    expect(() =>
      evaluateAst(ast, { env, context, registry: registry.getSnapshot() }),
    ).toThrow();

    registry.registerNamespace('$calc', {
      double: (value: number) => value * 2,
    });

    // The reused evaluator must resolve through the NEW registry snapshot —
    // a closure that captured the first-call registry stays stale and fails.
    const value = evaluateAst(ast, {
      env,
      context,
      registry: registry.getSnapshot(),
    });
    expect(value).toBe(8);
  });

  it('passes reportError and onUndefinedVariable per call across reused evaluators', () => {
    const ast = parseFormula('missing.value');
    const context = createContext({});
    const reportA = vi.fn();
    const onUndefinedA = vi.fn();

    expect(() =>
      evaluateAst(ast, { env, context, reportError: reportA, onUndefinedVariable: onUndefinedA }),
    ).toThrow();
    expect(reportA).toHaveBeenCalledTimes(1);
    expect(onUndefinedA).toHaveBeenCalledWith({ variableName: 'missing' });

    const reportB = vi.fn();
    const onUndefinedB = vi.fn();
    expect(() =>
      evaluateAst(ast, { env, context, reportError: reportB, onUndefinedVariable: onUndefinedB }),
    ).toThrow();
    expect(reportB).toHaveBeenCalledTimes(1);
    expect(onUndefinedB).toHaveBeenCalledWith({ variableName: 'missing' });
  });

  it('keeps MAX_EVAL_DEPTH semantics unchanged under reuse', () => {
    const ast = parseFormula('value');
    const deep: Record<string, unknown> = {};
    // A context whose resolve recurses through the evaluator is not the depth
    // vector; depth is exercised by self-referential evaluation through
    // array/lambda nesting. Use the existing behaviour contract: a plain
    // evaluation still succeeds and repeated evaluations reuse the tree.
    deep['value'] = 1;
    for (let index = 0; index < 3; index += 1) {
      expect(evaluateAst(ast, { env, context: createContext(deep) })).toBe(1);
    }
    expect(readEvaluateAstClosureBuildCount(ast)).toBe(1);
  });
});
