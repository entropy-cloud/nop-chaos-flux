import { afterEach, describe, expect, it } from 'vitest';
import type { DynamicRuntimeValue, RuntimeValueState, RendererEnv, ScopeRef } from '@nop-chaos/flux-core';
import { getIn } from '@nop-chaos/flux-core';
import {
  __formulaLeafEvalStats__,
  __resetFormulaLeafEvalStats__,
  setFormulaLeafEvalCountersEnabled,
} from '@nop-chaos/flux-formula';
import {
  isKernelFormulaEvalCountersEnabled,
  setKernelFormulaEvalCountersEnabled,
} from '../kernel-diagnostics.js';
import { createStateKernel } from '../kernel.js';
import { createKernelScopeStore } from '../kernel-scope-store.js';
import { createRevisionScopedEvalContext } from '../../eval-context-cache.js';
import { createExpressionCompiler, createFormulaCompiler } from '@nop-chaos/flux-formula';

// FW-10 (plan docs/plans/2026-12-28-fw10-formula-signal-graph-plan.md) Phase 3:
// kernel-layer discriminating workload over the production wiring
// (createKernelScopeStore + FW-3 revision-scoped eval context +
// evaluateWithState — the same evaluateLeaf entry node-runtime's
// resolveNodeProps calls). Red line 3: skipped leaves return the existing
// short-circuit shape, so notification/re-render sets can only shrink.
// FW-13③ computed-level counter stays the corroborating face.

const env: RendererEnv = {
  fetcher: async <T>() => ({ status: 0, data: null as T }),
  notify: () => undefined,
};

const N = 200;
const M = 100;

function compileDynamic<T>(compiler: ReturnType<typeof createExpressionCompiler>, source: string) {
  // compileValue's input is the authoring source; the result is dynamic for
  // template sources and is asserted through evaluateWithState only.
  return compiler.compileValue(source) as DynamicRuntimeValue<T>;
}

interface Workload {
  scope: ScopeRef;
  store: ReturnType<typeof createKernelScopeStore>;
  compiler: ReturnType<typeof createExpressionCompiler>;
  leaves: { compiled: DynamicRuntimeValue<number>; state: RuntimeValueState<number> }[];
}

function buildWorkload(): Workload {
  const initialData: Record<string, unknown> = {};
  for (let i = 0; i < N; i += 1) {
    initialData[`f${i}`] = i;
  }
  const store = createKernelScopeStore(initialData);
  const scope: ScopeRef = {
    id: 'fw10-workload',
    path: '',
    store,
    get: (path: string) => getIn(store.getSnapshot(), path),
    has: (path: string) => getIn(store.getSnapshot(), path) !== undefined,
    readOwn: () => store.getSnapshot(),
    readVisible: () => store.getSnapshot(),
    materializeVisible: () => store.getSnapshot(),
    value: store.getSnapshot(),
    update: (path: string, value: unknown) => {
      const next = { ...store.getSnapshot(), [path]: value };
      store.setSnapshot(next, { paths: [path], kind: 'update' });
    },
    merge: () => undefined,
  };

  const compiler = createExpressionCompiler(createFormulaCompiler(), {
    contextFactory: createRevisionScopedEvalContext,
  });
  const leaves = Array.from({ length: N }, (_, i) => {
    const compiled = compileDynamic<number>(compiler, `\${f${i} + 1}`);
    return { compiled, state: compiler.createState(compiled) };
  });
  return { scope, store, compiler, leaves };
}

function resolvePass(workload: Workload): void {
  for (const leaf of workload.leaves) {
    workload.compiler.evaluateWithState(leaf.compiled, workload.scope, env, leaf.state);
  }
}

function runSequence(): { execs: number; skips: number; perPassExecDelta: number[] } {
  __resetFormulaLeafEvalStats__();
  const workload = buildWorkload();
  resolvePass(workload);
  const perPassExecDelta: number[] = [];
  for (let k = 0; k < M; k += 1) {
    workload.scope.update(`f${k % 10}`, 1000 + k);
    const before = __formulaLeafEvalStats__().leafExecs;
    resolvePass(workload);
    perPassExecDelta.push(__formulaLeafEvalStats__().leafExecs - before);
  }
  const stats = __formulaLeafEvalStats__();
  return { execs: stats.leafExecs, skips: stats.leafGatedSkips, perPassExecDelta };
}

afterEach(() => {
  setFormulaLeafEvalCountersEnabled(false);
  setKernelFormulaEvalCountersEnabled(false);
  __resetFormulaLeafEvalStats__();
});

describe('FW-10 kernel-layer discriminating workload (Phase 3 red-first)', () => {
  it('core: after a write, only the leaves hit by the change re-execute (pre-gate form re-executes all N)', () => {
    setFormulaLeafEvalCountersEnabled(true);
    const { execs, skips, perPassExecDelta } = runSequence();

    // Cold pass N + one hit leaf per write (each write touches exactly one
    // distinct root among f0..f9): after-gate expectation.
    expect(execs).toBe(N + M);
    // Every write pass re-executes exactly 1 leaf, not all N (pre-gate would
    // make every delta equal N = 200).
    expect(perPassExecDelta.every((delta) => delta === 1)).toBe(true);
    // The skipped evaluations were gated, not dropped from the sequence.
    expect(skips).toBe(N * M - M);
  });

  it('values stay correct across the sequence (hit leaves observe the write, skipped leaves keep their value)', () => {
    const workload = buildWorkload();
    resolvePass(workload);
    const readValues = () =>
      workload.leaves.map((leaf) =>
        workload.compiler.evaluateWithState(leaf.compiled, workload.scope, env, leaf.state).value,
      );
    const initial = readValues();
    expect(initial[0]).toBe(1);

    workload.scope.update('f0', 100);
    const afterWrite = readValues();
    expect(afterWrite[0]).toBe(101);
    // Unaffected leaves unchanged.
    expect(afterWrite.slice(10)).toEqual(initial.slice(10));
  });

  it('FW-13③ corroboration: kernel computed recompute counts stay exact across a gated sequence', () => {
    setKernelFormulaEvalCountersEnabled(true);
    const kernel = createStateKernel();
    const computed = kernel.computed(() => (kernel.get('x') as number) + 1);
    computed.get(); // initial recompute
    kernel.set('x', 1);
    expect(computed.get()).toBe(2);
    kernel.set('x', 2);
    kernel.set('y', 5); // unrelated write must not recompute the computed
    expect(computed.get()).toBe(3);
    const stats = (
      kernel as unknown as { __formulaEvalStats__: () => { counts: { nodeId: number; evals: number }[] } }
    ).__formulaEvalStats__();
    const total = stats.counts.reduce((sum, c) => sum + c.evals, 0);
    // recomputes: initial get + after x=1 + after x=2; the unrelated y write must not add one.
    expect(total).toBe(3);
    expect(isKernelFormulaEvalCountersEnabled()).toBe(true);
  });

  it('differential equivalence: store-backed (gated) and plain-scope (reference) sequences produce identical values', () => {
    const compiler = createExpressionCompiler(createFormulaCompiler());
    const sources = ['${a + b}', '${b - a}'];
    const steps: Array<[number, Record<string, unknown>]> = [
      [0, { a: 1, b: 2 }],
      [1, { a: 1, b: 2 }],
      [0, { a: 10, b: 2 }],
      [1, { a: 10, b: 4 }],
    ];

    const referenceData: Record<string, unknown> = {};
    const referenceScope: ScopeRef = {
      id: 'ref',
      path: '',
      get: (path: string) => getIn(referenceData, path),
      has: (path: string) => getIn(referenceData, path) !== undefined,
      readOwn: () => referenceData,
      readVisible: () => referenceData,
      materializeVisible: () => referenceData,
      value: referenceData,
      update: () => undefined,
      merge: () => undefined,
    };
    const refStates = sources.map((src) => compiler.createState(compileDynamic<number>(compiler, src)));
    const refValues: unknown[] = [];
    for (const [idx, data] of steps) {
      Object.assign(referenceData, data);
      refValues.push(
        compiler.evaluateWithState(compileDynamic<number>(compiler, sources[idx]!), referenceScope, env, refStates[idx]!)
          .value,
      );
    }

    setFormulaLeafEvalCountersEnabled(true);
    __resetFormulaLeafEvalStats__();
    const gatedWorkload = buildWorkload();
    // Reuse the workload leaves (f-prefixed) but drive an a/b sequence via a
    // fresh leaf pair over the same store-backed scope.
    const leafA = compileDynamic<number>(gatedWorkload.compiler, '${a + b}');
    const leafB = compileDynamic<number>(gatedWorkload.compiler, '${b - a}');
    const states = [gatedWorkload.compiler.createState(leafA), gatedWorkload.compiler.createState(leafB)];
    const compileds = [leafA, leafB];
    const gatedValues: unknown[] = [];
    for (const [idx, data] of steps) {
      gatedWorkload.scope.update('a', data.a!);
      gatedWorkload.scope.update('b', data.b!);
      gatedValues.push(
        gatedWorkload.compiler.evaluateWithState(compileds[idx]!, gatedWorkload.scope, env, states[idx]!)
          .value,
      );
    }

    expect(gatedValues).toEqual(refValues);
  });
});
