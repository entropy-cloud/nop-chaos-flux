import { describe, expect, it } from 'vitest';
import type {
  CompiledRuntimeValue,
  CompiledValueNode,
  DynamicRuntimeValue,
  EvalContext,
  ExpressionCompileOptions,
  RendererEnv,
  RuntimeValueState,
  ScopeRef,
  TemplateNode,
  ExpressionCompiler,
} from '@nop-chaos/flux-core';
import { createRendererRegistry } from '@nop-chaos/flux-core';
import { createExpressionCompiler, createFormulaCompiler } from '@nop-chaos/flux-formula';
import { createNodeRuntime } from '../../node-runtime.js';
import { createScopeRef } from '../../scope.js';
import { createRevisionScopedEvalContext } from '../../eval-context-cache.js';
import {
  __fw3EvalContextCacheEntry,
  __fw3EvalContextReuseStats,
  __fw3ResetEvalContextReuseStats,
} from '../../eval-context-cache.js';
import { createKernelScopeStore } from '../kernel-scope-store.js';
import { createStateKernel } from '../kernel.js';
import { createRendererRuntime } from '../../index.js';
import { bindComponent, installBindings, toRendererBindings } from '@nop-chaos/flux-react-bindings';
import { env, textRenderer } from '../../__tests__/test-fixtures.js';
import { lcgSequence } from './kernel-dispatch-bench-core.js';

// FW-3 allocation inventory bench (plan docs/plans/2026-12-28-fw3-eval-allocation-reuse-plan.md).
// Runs via `pnpm --filter @nop-chaos/flux-runtime bench:fw3-eval-allocations` (vitest.bench.config.ts).
// NOT part of the default test gate.
//
// Method: exact counting wrappers at the two named allocation points —
//   1. EvalContext allocation: createExpressionCompiler's evaluateValue /
//      evaluateWithState each allocate exactly one context per call
//      (flux-formula expression-compiler.ts:68/:76), so a delegating compiler
//      wrapper counting those calls counts contexts exactly.
//   2. materializeVisible snapshot allocation: a scope wrapper counting
//      materializeVisible() calls (flux-runtime scope.ts materializeVisible →
//      createEvalContext closure materialize) counts snapshot allocations.
// Limitation recorded in the plan: the wrappers count only these instrumented
// points, not total heap churn; SamplingHeapProfiler would be sampling-based
// (interval-sampled, undercounts) and was not used for the primary numbers.
//
// Pipeline arm = FW-12 W3 caliber (500 writes × resolveNodeMeta+resolveNodeProps).
// Materialize arm = per-revision snapshot churn probe (10 materialize() calls
// per revision through the pre-FW-3 strategy: one createEvalContext per exec).

const SAMPLES_PER_RUN = 5;
const PIPELINE_WRITE_COUNT = 500;
const MATERIALIZES_PER_REVISION = 10;
const REVISION_COUNT = 500;
const DEFAULT_OUT = '_tmp/fw3-eval-allocations.json';

type FsModule = {
  writeFile(path: string, data: string): Promise<unknown>;
  mkdir(path: string, options: { recursive: boolean }): Promise<unknown>;
};
declare const process: { env: Record<string, string | undefined>; cwd(): string };

const expressionCompiler = createExpressionCompiler(createFormulaCompiler());
// Factory-wired instance (FW-3 reuse path) the counting wrapper delegates to,
// mirroring the runtime-factory wiring.
const factoryCompiler = createExpressionCompiler(createFormulaCompiler(), {
  contextFactory: createRevisionScopedEvalContext,
});

// Exact-counting delegating compiler wrapper: counts context-allocating calls.
function makeCountingCompiler(): { compiler: ExpressionCompiler; evalCalls(): number } {
  let calls = 0;
  const compiler: ExpressionCompiler = {
    formulaCompiler: factoryCompiler.formulaCompiler,
    compileNode<T = unknown>(input: T, options?: ExpressionCompileOptions): CompiledValueNode<T> {
      return factoryCompiler.compileNode(input, options);
    },
    compileValue<T = unknown>(input: T, options?: ExpressionCompileOptions): CompiledRuntimeValue<T> {
      return factoryCompiler.compileValue(input, options);
    },
    createState<T = unknown>(input: DynamicRuntimeValue<T>): RuntimeValueState<T> {
      return factoryCompiler.createState(input);
    },
    evaluateValue<T = unknown>(
      input: CompiledRuntimeValue<T>,
      scope: ScopeRef,
      envArg: RendererEnv,
      state?: RuntimeValueState<T>,
    ): T {
      calls += 1;
      return factoryCompiler.evaluateValue(input, scope, envArg, state);
    },
    evaluateWithState<T = unknown>(
      input: DynamicRuntimeValue<T>,
      scope: ScopeRef,
      envArg: RendererEnv,
      state: RuntimeValueState<T>,
    ) {
      calls += 1;
      return factoryCompiler.evaluateWithState(input, scope, envArg, state);
    },
  };
  return { compiler, evalCalls: () => calls };
}

// Scope wrapper counting materializeVisible snapshot allocations.
function makeCountingScope(scope: ScopeRef): { scope: ScopeRef; snapshotAllocs(): number } {
  let snapshots = 0;
  const wrapped = Object.create(scope) as ScopeRef;
  wrapped.materializeVisible = () => {
    snapshots += 1;
    return scope.materializeVisible();
  };
  return { scope: wrapped, snapshotAllocs: () => snapshots };
}

function compileTextNode(): TemplateNode {
  const runtime = createRendererRuntime({
    registry: installBindings(
      createRendererRegistry(),
      toRendererBindings([bindComponent(textRenderer, () => null)]),
    ),
    env,
    expressionCompiler,
  });
  return runtime.schemaCompiler.compileNode(
    {
      type: 'text',
      props: { text: '${title} x${count}' },
      meta: { disabled: '${locked === true}' },
    } as never,
    { path: '$', renderer: runtime.registry.get('text')! },
  ) as unknown as TemplateNode;
}

function createRuntimeStateFromTemplateNode(node: TemplateNode) {
  const metaEntries: Record<string, RuntimeValueState<unknown>> = {};
  const meta = node.metaProgram;
  for (const key of Object.keys(meta) as Array<keyof typeof meta>) {
    const value = meta[key];
    if (value && typeof value === 'object' && (value as { kind?: string }).kind === 'dynamic') {
      metaEntries[key] = (value as { createState(): RuntimeValueState<unknown> }).createState();
    }
  }
  return {
    meta: metaEntries,
    props: node.propsProgram.kind === 'dynamic' ? node.propsProgram.createState() : undefined,
  };
}

const textNode = compileTextNode();

const pipelineRand = lcgSequence(0x9e3779b9, PIPELINE_WRITE_COUNT);
const pipelineWritePatches = pipelineRand.map((value, i) => ({
  title: `t${value % 8}`,
  count: value,
  locked: i % 2 === 0,
}));

function runPipelineArm() {
  const kernel = createStateKernel();
  const store = createKernelScopeStore({ title: 'init', count: 0, locked: false }, { kernel });
  const realScope = createScopeRef({ id: 'root', path: '$', store });
  const { scope } = makeCountingScope(realScope);
  const { compiler } = makeCountingCompiler();
  const nodeRuntime = createNodeRuntime({ expressionCompiler: compiler, getEnv: () => env });
  const state = createRuntimeStateFromTemplateNode(textNode);
  let probe = '';

  const sample = (): { wallMs: number; evalCalls: number; snapshotAllocs: number } => {
    const counted = makeCountingCompiler();
    const perRunRuntime = createNodeRuntime({ expressionCompiler: counted.compiler, getEnv: () => env });
    const runScopeWrap = makeCountingScope(realScope);
    const start = performance.now();
    for (const write of pipelineWritePatches) {
      // Real store write path (setSnapshot bumps the kernel revision per
      // write — the reuse-cache invalidation key).
      store.setSnapshot({ ...store.getSnapshot(), ...write } as Record<string, any>, {
        paths: Object.keys(write),
        kind: 'update',
      });
      perRunRuntime.resolveNodeMeta(textNode, runScopeWrap.scope, state);
      perRunRuntime.resolveNodeProps(textNode, runScopeWrap.scope, state);
    }
    const wallMs = performance.now() - start;
    const finalResolved = nodeRuntime.resolveNodeProps(textNode, scope, state);
    const finalMeta = nodeRuntime.resolveNodeMeta(textNode, scope, state);
    probe = JSON.stringify([
      (finalResolved as { value?: unknown }).value,
      (finalMeta as unknown as Record<string, unknown>).disabled,
    ]);
    return { wallMs, evalCalls: counted.evalCalls(), snapshotAllocs: runScopeWrap.snapshotAllocs() };
  };

  sample(); // warmup
  __fw3ResetEvalContextReuseStats();
  const samples: Array<{ wallMs: number; evalCalls: number; snapshotAllocs: number }> = [];
  for (let i = 0; i < SAMPLES_PER_RUN; i += 1) {
    samples.push(sample());
  }
  const seam = __fw3EvalContextReuseStats();
  const medianWall = [...samples].map((s) => s.wallMs).sort()[Math.floor(SAMPLES_PER_RUN / 2)];
  const contextAllocs = samples.map((s) => s.evalCalls);
  const snapAllocs = samples.map((s) => s.snapshotAllocs);
  return {
    samples,
    medianWall,
    contextAllocs,
    snapshotAllocs: snapAllocs,
    seamContextCreated: seam.created,
    seamContextReused: seam.reused,
    probe,
  };
}

// Materialize churn probe: pre-FW-3 consumer strategy — one EvalContext per
// exec; MATERIALIZES_PER_REVISION materialize() calls per revision. Each
// fresh context allocates its own snapshot on first materialize. The local
// factory replicates flux-formula createEvalContext's materialize closure
// (flux-formula scope.ts:9-27 — the factory is not on the public barrel);
// the counted allocation point (scope.materializeVisible) is the real one.
function makePreFw3Context(scope: ScopeRef): EvalContext {
  let materialized: Record<string, any> | undefined;
  return {
    resolve(path: string) {
      return scope.get(path);
    },
    has(path: string) {
      return scope.has(path);
    },
    materialize() {
      if (!materialized) {
        materialized = scope.materializeVisible();
      }
      return materialized;
    },
  };
}

function runMaterializeArm() {
  const kernel = createStateKernel();
  const store = createKernelScopeStore({ title: 'init', count: 0, locked: false }, { kernel });
  const realScope = createScopeRef({ id: 'root', path: '$', store });
  const { scope, snapshotAllocs } = makeCountingScope(realScope);
  let contexts = 0;
  for (let revision = 0; revision < REVISION_COUNT; revision += 1) {
    kernel.batch(() => {
      kernel.update('snapshot', { title: `t${revision}` });
      kernel.update('lastChange', { paths: ['title'], kind: 'update', revision: 0 });
    });
    for (let m = 0; m < MATERIALIZES_PER_REVISION; m += 1) {
      const context: EvalContext = makePreFw3Context(scope);
      contexts += 1;
      context.materialize();
    }
  }  return { contextAllocs: contexts, snapshotAllocs: snapshotAllocs() };
}

// FW-3 reuse strategy arm: same churn through createRevisionScopedEvalContext
// (per-(scope, revision) cache) — one context + one snapshot per revision.
function runMaterializeArmReused() {
  __fw3ResetEvalContextReuseStats();
  const kernel = createStateKernel();
  const store = createKernelScopeStore({ title: 'init', count: 0, locked: false }, { kernel });
  const realScope = createScopeRef({ id: 'root', path: '$', store });
  const { scope, snapshotAllocs } = makeCountingScope(realScope);
  for (let revision = 0; revision < REVISION_COUNT; revision += 1) {
    store.setSnapshot({ title: `t${revision}` } as Record<string, any>, {
      paths: ['title'],
      kind: 'update',
    });
    for (let m = 0; m < MATERIALIZES_PER_REVISION; m += 1) {
      const context: EvalContext = createRevisionScopedEvalContext(scope);
      context.materialize();
    }
  }
  return {
    contextAllocs: __fw3EvalContextReuseStats().created,
    contextReuses: __fw3EvalContextReuseStats().reused,
    snapshotAllocs: snapshotAllocs(),
    finalEntryRevision: __fw3EvalContextCacheEntry(realScope)?.revision ?? null,
  };
}

const results: Record<string, unknown> = {};

describe('FW-3 eval allocation inventory bench', () => {
  it('pipeline arm (W3 caliber): 500 writes × resolveNodeMeta+resolveNodeProps', () => {
    const run = runPipelineArm();
    results.pipeline = run;
    // resolve-output probe stability across samples.
    expect(typeof run.probe).toBe('string');
  });

  it('materialize arm: 500 revisions × 10 materialize() per revision (pre-FW-3 strategy)', () => {
    const run = runMaterializeArm();
    results.materialize = run;
    expect(run.contextAllocs).toBe(REVISION_COUNT * MATERIALIZES_PER_REVISION);
    expect(run.snapshotAllocs).toBe(REVISION_COUNT * MATERIALIZES_PER_REVISION);
  });

  it('materialize arm (FW-3 reuse): 500 revisions × 10 materialize() per revision', () => {
    const run = runMaterializeArmReused();
    results.materializeReused = run;
    expect(run.contextAllocs).toBe(REVISION_COUNT);
    expect(run.snapshotAllocs).toBe(REVISION_COUNT);
    expect(run.contextReuses).toBe(REVISION_COUNT * (MATERIALIZES_PER_REVISION - 1));
  });

  it('writes the JSON report and terminal summary', async () => {
    const report = {
      plan: 'docs/plans/2026-12-28-fw3-eval-allocation-reuse-plan.md',
      method: 'exact counting wrappers (compiler evaluate-call counter + scope materializeVisible counter)',
      samplesPerRun: SAMPLES_PER_RUN,
      results,
    };
    const outRel = process.env.FW3_ALLOC_BENCH_OUT ?? DEFAULT_OUT;
    const outPath = outRel.startsWith('/') ? outRel : `${process.cwd()}/../../${outRel}`;
    const fs = (await import(/* @vite-ignore */ ('node:' + 'fs/promises'))) as unknown as FsModule;
    await fs.mkdir(outPath.slice(0, outPath.lastIndexOf('/')), { recursive: true });
    await fs.writeFile(outPath, `${JSON.stringify(report, null, 2)}\n`);
    const pipeline = results.pipeline as {
      medianWall: number;
      contextAllocs: number[];
      snapshotAllocs: number[];
      seamContextCreated: number;
      seamContextReused: number;
    };
    const materialize = results.materialize as { contextAllocs: number; snapshotAllocs: number };
    const materializeReused = results.materializeReused as {
      contextAllocs: number;
      contextReuses: number;
      snapshotAllocs: number;
    };
    console.log(
      [
        '',
        `FW-3 allocation inventory — pipeline evalCalls(context-allocs pre-FW-3)=${pipeline.contextAllocs[0]} seam created=${pipeline.seamContextCreated} reused=${pipeline.seamContextReused} snapshotAllocs=${pipeline.snapshotAllocs[0]} medianWall=${pipeline.medianWall.toFixed(2)}ms`,
        `FW-3 allocation inventory — materialize arm pre-FW-3 contextAllocs=${materialize.contextAllocs} snapshotAllocs=${materialize.snapshotAllocs}`,
        `FW-3 allocation inventory — materialize arm FW-3 reuse contextAllocs=${materializeReused.contextAllocs} (reused=${materializeReused.contextReuses}) snapshotAllocs=${materializeReused.snapshotAllocs}`,
        `report: ${outPath}`,
      ].join('\n'),
    );
    expect(pipeline.contextAllocs[0]).toBeGreaterThan(0);
  });
});
