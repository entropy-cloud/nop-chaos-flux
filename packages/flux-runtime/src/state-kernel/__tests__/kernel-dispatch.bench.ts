import { describe, expect, it } from 'vitest';
import type { NodeRuntimeState, RuntimeValueState, ScopeChange, ScopeRef, TemplateNode } from '@nop-chaos/flux-core';
import { createRendererRegistry } from '@nop-chaos/flux-core';
import { createExpressionCompiler, createFormulaCompiler } from '@nop-chaos/flux-formula';
import { createNodeRuntime } from '../../node-runtime.js';
import { createScopeRef } from '../../scope.js';
import { createKernelScopeStore } from '../kernel-scope-store.js';
import { createStateKernel } from '../kernel.js';
import type { StateKernel } from '../kernel-contract.js';
import { createStageAStateKernel } from './stage-a-kernel-replica.js';
// Registers the test-level 'stage-a' backend (same as the differential test).
import './stage-a-kernel-replica.js';
import { createRendererRuntime } from '../../index.js';
import { bindComponent, installBindings, toRendererBindings } from '@nop-chaos/flux-react-bindings';
import { env, textRenderer } from '../../__tests__/test-fixtures.js';
import {
  buildWorkloads,
  buildStoreChannelWorkload,
  isContractWindow,
  parseLoadAverage,
  summarizeRuns,
} from './kernel-dispatch-bench-core.js';
import type { KernelDispatchWorkload } from './kernel-dispatch-bench-core.js';

const SAMPLES_PER_RUN = 5;
const DEFAULT_OUT = '_tmp/fw12-kernel-dispatch-bench.json';

// Node builtins are imported through a computed specifier: this package's
// tsconfig program must stay free of @types/node globals (a triple-slash
// reference here would retype `setTimeout` repo-wide and break existing
// suites). Vitest externalizes node builtins at runtime.
type FsModule = {
  writeFile(path: string, data: string): Promise<unknown>;
  mkdir(path: string, options?: { recursive?: boolean }): Promise<unknown>;
};
type Spawned = {
  stdout: { on(event: 'data', cb: (chunk: string) => void): void } | null;
  on(event: 'close' | 'error', cb: () => void): void;
};
type ChildProcessModule = {
  spawn(command: string, options: { stdio: string[] }): Spawned;
};
// Module-local `process` shape — the package compile has no @types/node.
declare const process: { env: Record<string, string | undefined>; cwd(): string };

async function readLoadAverage(): Promise<number> {
  const childProcess = (await import(
    /* @vite-ignore */ ('node:' + 'child_process')
  )) as unknown as ChildProcessModule;
  return new Promise((resolveLoad) => {
    const child = childProcess.spawn('uptime', { stdio: ['ignore', 'pipe', 'ignore'] });
    let text = '';
    child.stdout?.on('data', (chunk: string) => {
      text += String(chunk);
    });
    child.on('close', () => resolveLoad(parseLoadAverage(text)));
    child.on('error', () => resolveLoad(-1));
  });
}

async function resolveReportPath(outRel: string): Promise<string> {
  if (outRel.startsWith('/')) return outRel;
  // Walk up from cwd to the workspace root (pnpm-workspace.yaml marker);
  // relative outs always land in the repo-level gitignored _tmp/.
  const fs = (await import(/* @vite-ignore */ ('node:' + 'fs'))) as unknown as {
    existsSync(path: string): boolean;
  };
  let dir = process.cwd();
  while (!fs.existsSync(`${dir}/pnpm-workspace.yaml`)) {
    const parent = dir.slice(0, dir.lastIndexOf('/'));
    if (!parent || parent === dir) break;
    dir = parent;
  }
  return `${dir}/${outRel}`;
}

/**
 * FW-12 dual-backend kernel dispatch micro-benchmark (plan
 * docs/plans/2026-12-28-fw12-kernel-dispatch-bench-plan.md). Not in the
 * default test gate (the bench suffix does not match the default test/spec
 * include globs); run via `pnpm bench:kernel-dispatch`. Research caliber only —
 * numbers carry
 * no compliance claims (M5-prereq Human Gate 1 face is separate; this is the
 * kernel-layer face complementary to the FW-11 m5 page-level face).
 *
 * Loading mirrors kernel-cross-backend-differential.test.ts (WI11 Phase 4):
 * createStateKernel() signal default vs createStageAStateKernel() replica,
 * same fixed-seed LCG write sequence, per-write notification-count
 * equivalence asserted — the bench fails (nonzero exit) on inequivalence and
 * outputs no numbers.
 */
interface BackendResult {
  backend: 'signal' | 'stage-a';
  samples: number[];
  min: number;
  median: number;
  notificationCounts: number[];
  resolvedProbe?: string;
}

const results: Record<string, { signal: BackendResult; stageA: BackendResult }> = {};

interface StoreChannelArmResult {
  samples: number[];
  min: number;
  median: number;
  notificationCounts: number[];
  fanout: { candidates: number; rechecks: number; hits: number };
}

const storeChannelResults: Record<
  string,
  { indexed: StoreChannelArmResult; wildcard: StoreChannelArmResult }
> = {};

const expressionCompiler = createExpressionCompiler(createFormulaCompiler());
const nodeRuntime = createNodeRuntime({ expressionCompiler, getEnv: () => env });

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

function createRuntimeStateFromTemplateNode(node: TemplateNode): NodeRuntimeState {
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

function createScope(kernel: StateKernel): ScopeRef {
  const store = createKernelScopeStore({ title: 'init', count: 0, locked: false }, { kernel });
  return createScopeRef({ id: 'root', path: '$', store });
}

function runSubscriberWorkload(kernel: StateKernel, workload: KernelDispatchWorkload): BackendResult {
  const counts: number[] = [];
  let notifications = 0;
  const unsubs = workload.subscribers.map((path) =>
    kernel.subscribeDeps([path], () => {
      notifications += 1;
    }),
  );

  const sample = (): number => {
    const start = performance.now();
    for (const write of workload.writes) {
      kernel.set(write.key, write.value);
      counts.push(notifications);
    }
    return performance.now() - start;
  };

  sample(); // warmup (not recorded)
  counts.length = 0;
  const samples: number[] = [];
  for (let i = 0; i < SAMPLES_PER_RUN; i += 1) {
    counts.length = 0;
    samples.push(sample());
  }
  for (const unsub of unsubs) unsub();

  const summary = summarizeRuns(samples);
  return {
    backend: 'signal',
    samples,
    min: summary.min,
    median: summary.median,
    notificationCounts: [...counts],
  };
}

const textNode = compileTextNode();

function runPipelineWorkload(kernel: StateKernel): BackendResult {
  const scope = createScope(kernel);
  const state = createRuntimeStateFromTemplateNode(textNode);
  const counts: number[] = [];
  let resolvedProbe = '';
  let triggers = 0;
  kernel.subscribeDeps(undefined, () => {
    triggers += 1;
  });

  const sample = (): number => {
    triggers = 0;
    counts.length = 0;
    const start = performance.now();
    const step = (write: { title: string; count: number; locked: boolean }): void => {
      kernel.batch(() => {
        for (const [key, value] of Object.entries(write)) {
          kernel.update('snapshot', { [key]: value });
        }
        kernel.update('lastChange', { paths: Object.keys(write), kind: 'update', revision: 0 });
      });
      nodeRuntime.resolveNodeMeta(textNode, scope, state);
      nodeRuntime.resolveNodeProps(textNode, scope, state);
      counts.push(triggers);
    };
    for (const write of pipelineWritePatches) {
      step(write);
    }
    const finalResolved = nodeRuntime.resolveNodeProps(textNode, scope, state);
    const finalMeta = nodeRuntime.resolveNodeMeta(textNode, scope, state);
    resolvedProbe = JSON.stringify([
      (finalResolved as { value?: unknown }).value,
      (finalMeta as unknown as Record<string, unknown>).disabled,
    ]);
    return performance.now() - start;
  };

  sample(); // warmup
  const samples: number[] = [];
  for (let i = 0; i < SAMPLES_PER_RUN; i += 1) {
    samples.push(sample());
  }
  const summary = summarizeRuns(samples);
  return {
    backend: 'signal',
    samples,
    min: summary.min,
    median: summary.median,
    notificationCounts: [...counts],
    resolvedProbe,
  };
}

const workloads = buildWorkloads();
const storeChannelWorkload = buildStoreChannelWorkload();

/**
 * FW-1 W4 store-channel workload runner (dual channel). Subscribers register
 * through the kernel internal change channel: the `indexed` arm carries
 * static deps (root-bucket indexed after the FW-1 unification), the
 * `wildcard` arm registers deps-less (legacy alwaysBucket proxy). Both arms
 * run the identical write sequence through a kernel scope store; the
 * per-write notification counts of the two arms must be identical (wake-set
 * preservation guard — the bench fails without emitting numbers on
 * divergence). Fanout counters come from the FW-13② `__fanoutStats__` face.
 */
function runStoreChannelWorkload(kernel: StateKernel): { indexed: StoreChannelArmResult; wildcard: StoreChannelArmResult } {
  const initial: Record<string, number> = {};
  for (let i = 0; i < storeChannelWorkload.keyCount; i += 1) {
    initial[`record-${i}`] = 0;
  }
  const store = createKernelScopeStore(initial, { kernel });
  const changeOf = (write: { key: string; value: number }): ScopeChange => ({
    paths: [write.key],
    kind: 'update',
    revision: 0,
  });

  const runArm = (mode: 'indexed' | 'wildcard'): StoreChannelArmResult => {
    const counts: number[] = [];
    let notifications = 0;
    const channel = (kernel as unknown as {
      __subscribeChange__: (spec: {
        deps?: { paths: string[]; wildcard: boolean; broadAccess: boolean };
        onFlush: (change: ScopeChange) => void;
      }) => () => void;
    }).__subscribeChange__;
    const unsubs = storeChannelWorkload.subscribers.map((path) =>
      channel({
        ...(mode === 'indexed'
          ? { deps: { paths: [path], wildcard: false, broadAccess: false } }
          : {}),
        onFlush: () => {
          notifications += 1;
        },
      }),
    );

    const writeAll = (): void => {
      const snapshot = store.getSnapshot() as Record<string, number>;
      for (const write of storeChannelWorkload.writes) {
        notifications = 0;
        store.setSnapshot({ ...snapshot, [write.key]: write.value }, changeOf(write));
        counts.push(notifications);
      }
    };

    const sample = (): number => {
      const start = performance.now();
      writeAll();
      return performance.now() - start;
    };

    sample(); // warmup (not recorded)
    counts.length = 0;
    const samples: number[] = [];
    for (let i = 0; i < SAMPLES_PER_RUN; i += 1) {
      counts.length = 0;
      samples.push(sample());
    }
    for (const unsub of unsubs) unsub();

    const fanoutPaths = (kernel as unknown as {
      __fanoutStats__?: () => { paths: readonly { candidates: number; rechecks: number; hits: number }[] };
    }).__fanoutStats__?.().paths ?? [];
    const fanout = fanoutPaths.reduce(
      (acc, p) => ({
        candidates: acc.candidates + p.candidates,
        rechecks: acc.rechecks + p.rechecks,
        hits: acc.hits + p.hits,
      }),
      { candidates: 0, rechecks: 0, hits: 0 },
    );
    const summary = summarizeRuns(samples);
    return { samples, min: summary.min, median: summary.median, notificationCounts: [...counts], fanout };
  };

  return { indexed: runArm('indexed'), wildcard: runArm('wildcard') };
}

function assertStoreChannelEquivalence(
  label: string,
  arms: { indexed: StoreChannelArmResult; wildcard?: StoreChannelArmResult },
): void {
  const indexed = arms.indexed;
  // Semantics lock (FW-1): subscribers are distinct static paths, so the
  // indexed arm must wake exactly the subscribers whose root equals the
  // written key (0 or 1 per write here); the wildcard arm must wake all
  // subscribers on every write (legacy alwaysBucket semantics, unchanged).
  const subscriberSet = new Set(storeChannelWorkload.subscribers);
  if (indexed.notificationCounts.length !== storeChannelWorkload.writes.length) {
    throw new Error(`${label}: W4 write-count divergence indexed=${indexed.notificationCounts.length}`);
  }
  for (let i = 0; i < indexed.notificationCounts.length; i += 1) {
    const write = storeChannelWorkload.writes[i]!;
    const expectedIndexed = subscriberSet.has(write.key) ? 1 : 0;
    if (indexed.notificationCounts[i] !== expectedIndexed) {
      throw new Error(`${label}: W4 indexed-arm wake divergence at write ${i} (${write.key}) got=${indexed.notificationCounts[i]} expected=${expectedIndexed}`);
    }
    if (arms.wildcard && arms.wildcard.notificationCounts[i] !== storeChannelWorkload.subscribers.length) {
      throw new Error(`${label}: W4 wildcard-arm wake divergence at write ${i} got=${arms.wildcard.notificationCounts[i]} expected=${storeChannelWorkload.subscribers.length}`);
    }
  }
}

// Deterministic title/count/locked patch series for the W3 interpolation
// pipeline (same fixed-seed LCG family; resolve outputs must be identical on
// both backends per the differential precedent).
const pipelineWritePatches = workloads.W3.writes.map((write, i) => ({
  title: `t${write.value % 8}`,
  count: write.value,
  locked: i % 2 === 0,
}));

function backendFactory(backend: 'signal' | 'stage-a'): () => StateKernel {
  return backend === 'signal' ? createStateKernel : createStageAStateKernel;
}

describe('kernel-dispatch bench: dual-backend equivalence + timing', () => {
  for (const workload of [workloads.W1, workloads.W2]) {
    it(`${workload.id} (${workload.label}): ${workload.writes.length} writes, notification-count equivalence per write`, () => {
      const run = (backend: 'signal' | 'stage-a'): BackendResult => {
        const kernel = backendFactory(backend)();
        const result = runSubscriberWorkload(kernel, workload);
        return { ...result, backend };
      };
      const signal = run('signal');
      const stageA = run('stage-a');
      const summary = summarizeRuns([0], { signal: signal.notificationCounts, stageA: stageA.notificationCounts });
      expect(summary.notificationsEquivalent, `${workload.id} notification counts diverged`).toBe(true);
      results[workload.id] = { signal, stageA };
    });
  }

  it('W3 (node-runtime interpolation): 500 writes, resolve equivalence', () => {
    const run = (backend: 'signal' | 'stage-a'): BackendResult => {
      const kernel = backendFactory(backend)();
      return { ...runPipelineWorkload(kernel), backend };
    };
    const signal = run('signal');
    const stageA = run('stage-a');
    // resolve-output probe (final resolved props/meta) must be identical too.
    expect(signal.resolvedProbe).toBe(stageA.resolvedProbe);
    expect(signal.notificationCounts).toEqual(stageA.notificationCounts);
    results.W3 = { signal, stageA };
  });

  it('W4 (FW-1 store-channel): indexed vs wildcard arms — per-write wake-count equivalence', () => {
    const run = (backend: 'signal' | 'stage-a'): { indexed: StoreChannelArmResult; wildcard: StoreChannelArmResult } => {
      const kernel = backendFactory(backend)();
      return runStoreChannelWorkload(kernel);
    };
    const signal = run('signal');
    const stageA = run('stage-a');
    assertStoreChannelEquivalence('signal', signal);
    assertStoreChannelEquivalence('stage-a', stageA);
    assertStoreChannelEquivalence('cross-backend-indexed', {
      indexed: signal.indexed,
    });
    storeChannelResults.signal = signal;
    storeChannelResults['stage-a'] = stageA;
  });
});

describe('kernel-dispatch bench: report', () => {
  it('writes the JSON report and terminal summary', async () => {
    const loadAverage = await readLoadAverage();
    const contractWindow = isContractWindow(loadAverage);
    const report = {
      plan: 'docs/plans/2026-12-28-fw12-kernel-dispatch-bench-plan.md',
      caliber: '2026-12-27 ad-hoc kernel dispatch benchmark (FW-12); research numbers only, no compliance claims',
      samplesPerRun: SAMPLES_PER_RUN,
      load: { loadAverage, isContractWindow: contractWindow },
      workloads: Object.fromEntries(
        Object.entries(results).map(([id, r]) => [
          id,
          {
            signal: { samples: r.signal.samples, min: r.signal.min, median: r.signal.median },
            'stage-a': { samples: r.stageA.samples, min: r.stageA.min, median: r.stageA.median },
            ratioMedian: r.stageA.median / r.signal.median,
          },
        ]),
      ),
      storeChannel: Object.fromEntries(
        Object.entries(storeChannelResults).map(([backend, arms]) => [
          backend,
          {
            indexed: {
              samples: arms.indexed.samples,
              median: arms.indexed.median,
              fanout: arms.indexed.fanout,
            },
            wildcard: {
              samples: arms.wildcard.samples,
              median: arms.wildcard.median,
              fanout: arms.wildcard.fanout,
            },
          },
        ]),
      ),
    };

    const outPath = await resolveReportPath(process.env.KERNEL_DISPATCH_BENCH_OUT ?? DEFAULT_OUT);
    const fs = (await import(/* @vite-ignore */ ('node:' + 'fs/promises'))) as unknown as FsModule;
    await fs.mkdir(outPath.slice(0, outPath.lastIndexOf('/')), { recursive: true });
    await fs.writeFile(outPath, `${JSON.stringify(report, null, 2)}\n`);

    const lines = [
      '',
      `kernel-dispatch bench (FW-12) — load ${loadAverage} (${contractWindow ? 'contract' : 'NON-contract'} window)`,
      'workload  signal(ms,median)  stage-a(ms,median)  ratio(stage-a/signal)',
    ];
    for (const [id, r] of Object.entries(results)) {
      lines.push(
        `${id.padEnd(9)} ${r.signal.median.toFixed(2).padStart(17)} ${r.stageA.median.toFixed(2).padStart(19)} ${r.stageA.median / r.signal.median > 1 ? `${(r.stageA.median / r.signal.median).toFixed(1)}x` : `${(r.signal.median / r.stageA.median).toFixed(2)}x inv`}`,
      );
    }
    lines.push(`report: ${outPath}`);
    for (const [backend, arms] of Object.entries(storeChannelResults)) {
      lines.push(
        `W4[${backend}] indexed median=${arms.indexed.median.toFixed(2)}ms fanout(c/r/h)=${arms.indexed.fanout.candidates}/${arms.indexed.fanout.rechecks}/${arms.indexed.fanout.hits} | wildcard median=${arms.wildcard.median.toFixed(2)}ms fanout(c/r/h)=${arms.wildcard.fanout.candidates}/${arms.wildcard.fanout.rechecks}/${arms.wildcard.fanout.hits}`,
      );
    }
    lines.push('P8 discipline: per-workload ratios only — no "overall Nx faster" claim.');
    console.log(lines.join('\n'));
    expect(Object.keys(results).sort()).toEqual(['W1', 'W2', 'W3']);
    expect(Object.keys(storeChannelResults).sort()).toEqual(['signal', 'stage-a']);
  });
});
