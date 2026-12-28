import { afterEach, describe, expect, it } from 'vitest';
import type { RendererEnv } from '@nop-chaos/flux-core';
import type { DynamicRuntimeValue } from '@nop-chaos/flux-core';
import { createExpressionCompiler } from './expression-compiler.js';
import {
  __formulaLeafEvalStats__,
  __resetFormulaLeafEvalStats__,
  isFormulaLeafEvalCountersEnabled,
  setFormulaLeafEvalCountersEnabled,
} from './leaf-eval-diagnostics.js';

// FW-10 (plan docs/plans/2026-12-28-fw10-formula-signal-graph-plan.md):
// formula-leaf-eval-count contract counter face (M5-prereq metric 5).
// Form follows FW-13③: explicit module-level gate, NOT import.meta.env;
// single boolean check when off; snapshot + reset diagnostic hooks.


function compileDynamic<T>(compiler: ReturnType<typeof createExpressionCompiler>, source: string) {
  // compileValue<T> treats its input as the compiled literal type; the source
  // string is the authoring form, the compiled value shape is irrelevant for
  // these gate/counter tests (results are asserted via evaluate*).
  return compiler.compileValue(source) as DynamicRuntimeValue<T>;
}

const env: RendererEnv = {
  fetcher: async <T>() => ({ status: 0, data: null as T }),
  notify: () => undefined,
};

function makeScope(data: Record<string, any>) {
  return {
    id: 'test',
    path: 'test',
    value: data,
    get(path: string) {
      return path.split('.').reduce<unknown>((cur, seg) => {
        if (cur == null || typeof cur !== 'object') return undefined;
        return (cur as Record<string, unknown>)[seg];
      }, data);
    },
    has(path: string) {
      return this.get(path) !== undefined;
    },
    readOwn: () => data,
    readVisible: () => data,
    materializeVisible: () => data,
    update: () => undefined,
    merge: () => {},
  };
}

afterEach(() => {
  setFormulaLeafEvalCountersEnabled(false);
  __resetFormulaLeafEvalStats__();
});

describe('formula-leaf-eval-count counter face (FW-10 Phase 1)', () => {
  it('gate off: counters disabled, zero counting traffic', () => {
    setFormulaLeafEvalCountersEnabled(false);
    expect(isFormulaLeafEvalCountersEnabled()).toBe(false);

    const compiler = createExpressionCompiler();
    const state = compiler.createState(compileDynamic(compiler, '${a} + ${b}'));
    const scope = makeScope({ a: 1, b: 2 });
    compiler.evaluateValue(compileDynamic(compiler, '${a} + ${b}'), scope, env, state);

    const stats = __formulaLeafEvalStats__();
    expect(stats.enabled).toBe(false);
    expect(stats.leafExecs).toBe(0);
    expect(stats.leafThrows).toBe(0);
  });

  it('gate on: leaf execs accumulate per evaluateLeaf/exec execution', () => {
    setFormulaLeafEvalCountersEnabled(true);

    const compiler = createExpressionCompiler();
    const compiled = compileDynamic(compiler, '${a} + ${b}');
    const scope = makeScope({ a: 1, b: 2 });

    // Three separate leaves (separate states): each exec counts once.
    for (let i = 0; i < 3; i += 1) {
      const state = compiler.createState(compiled);
      compiler.evaluateValue(compiled, scope, env, state);
    }

    const stats = __formulaLeafEvalStats__();
    expect(stats.enabled).toBe(true);
    expect(stats.leafExecs).toBe(3);
  });

  it('gate on: repeated passes over the same leaves keep counting (before-form workload ≫ 1)', () => {
    setFormulaLeafEvalCountersEnabled(true);
    __resetFormulaLeafEvalStats__();

    const compiler = createExpressionCompiler();
    const scope = makeScope({ f0: 0, f1: 1, f2: 2, f3: 3 });
    // 6 leaves × 4 passes over the same scope: the current (pre-gate) form
    // re-executes every leaf on every resolve pass.
    const leaves = [0, 1, 2, 3, 4, 5].map((i) => {
      const compiled = compileDynamic(compiler, '${f' + (i % 4) + '} + 1');
      const state = compiler.createState(compiled);
      return { compiled, state };
    });
    for (let pass = 0; pass < 4; pass += 1) {
      for (const leaf of leaves) {
        compiler.evaluateValue(leaf.compiled, scope, env, leaf.state);
      }
    }

    const stats = __formulaLeafEvalStats__();
    // before form: 6 leaves × 4 passes = 24 executions (≫ 1).
    expect(stats.leafExecs).toBe(24);
  });

  it('gate on: throwing leaf execution counts as a leaf exec (throw caliber)', () => {
    setFormulaLeafEvalCountersEnabled(true);
    __resetFormulaLeafEvalStats__();

    const compiler = createExpressionCompiler();
    const scope = makeScope({});
    const state = compiler.createState(compileDynamic(compiler, '${missing.x}'));
    expect(() => compiler.evaluateValue(compileDynamic(compiler, '${missing.x}'), scope, env, state)).toThrow();

    const stats = __formulaLeafEvalStats__();
    expect(stats.leafExecs).toBe(1);
    expect(stats.leafThrows).toBe(1);
  });
});
