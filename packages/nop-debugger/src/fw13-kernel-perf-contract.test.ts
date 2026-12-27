import { describe, expect, it } from 'vitest';
import { createDependencyGraph } from './dependency-graph.js';
import {
  collectDiagnosticBundle,
  rankFanoutPaths,
  type KernelPerfDiagnosticsInput,
} from './diagnostic-bundle.js';
import type { DiagnosticBundle } from './types-diagnostics.js';
import type { NopDebuggerStore } from './store.js';
import { createSessionBridge } from './session-bridge.js';

// FW-13 Phase 2 contract tests: nop-debugger consumes the three flux-runtime
// kernel diagnostic surfaces (real read-edge export / per-path fanout stats /
// per-node formula-eval counters). The kernel side is replaced by a fake
// fixture matching the Phase 1 contract (`__kernelReadEdges__` /
// `__fanoutStats__` / `__formulaEvalStats__` snapshot shapes).

/** Fake kernel fixture carrying the three FW-13 Phase 1 snapshot shapes. */
function createFakeKernelFixture() {
  return {
    __kernelReadEdges__: () => ({
      graphTrack: true,
      degraded: false,
      edges: [
        { fromPath: 'values.items', entrySeq: 1, roots: ['values'], armedGraphEdge: true },
        { fromPath: 'values.total', entrySeq: 2, roots: ['values'], armedGraphEdge: true },
      ],
    }),
    __fanoutStats__: () => ({
      totalFlushes: 5,
      paths: [
        { path: 'b', flushes: 2, candidates: 4, rechecks: 3, hits: 2 },
        { path: 'a', flushes: 3, candidates: 6, rechecks: 4, hits: 3 },
        { path: 'c', flushes: 1, candidates: 1, rechecks: 0, hits: 0 },
      ],
    }),
    __formulaEvalStats__: () => ({
      enabled: true,
      counts: [
        { nodeId: 7, evals: 3 },
        { nodeId: 2, evals: 5 },
      ],
    }),
  };
}

describe('fw13: dependency-graph kernel real-edge source', () => {
  it('merges kernel real read edges as read edges with a distinct origin marker', () => {
    const graph = createDependencyGraph();
    graph.recordReadEdge('collector-cid', ['values.items']);

    const merged = graph.mergeKernelReadEdges([
      { fromPath: 'values.total', subscriberId: 'entry-2' },
    ]);
    expect(merged).toBe(1);
    expect(graph.edgeCount()).toBe(2);
    // real edge participates in impact query
    const impact = graph.queryImpact('values.total');
    expect(impact.cids).toContain('entry-2');
    // origins are distinguishable
    const origins = graph.readEdgeOrigins();
    expect(origins).toContainEqual({ from: 'values.items', to: 'collector-cid', origin: 'collector' });
    expect(origins).toContainEqual({ from: 'values.total', to: 'entry-2', origin: 'kernel' });
  });

  it('keeps EDGE_LIMIT/degrade semantics unchanged when merging kernel edges', () => {
    const graph = createDependencyGraph();
    const bulk = Array.from({ length: 2100 }, (_, i) => ({ fromPath: `p${i}`, subscriberId: `s${i}` }));
    const merged = graph.mergeKernelReadEdges(bulk);
    // degrade-on-overflow fires after the edge that pushes size past the
    // limit is accepted (identical to collector-track addEdge semantics);
    // the remaining entries are dropped and edges are cleared.
    expect(merged).toBe(2001);
    expect(graph.isDegraded()).toBe(true);
    expect(graph.edgeCount()).toBe(0);
  });

  it('dedupes identical kernel edges on re-merge (snapshot replay safe)', () => {
    const graph = createDependencyGraph();
    const edges = [{ fromPath: 'x', subscriberId: 'e1' }];
    graph.mergeKernelReadEdges(edges);
    const merged = graph.mergeKernelReadEdges(edges);
    expect(merged).toBe(0);
    expect(graph.edgeCount()).toBe(1);
  });
});

describe('fw13: fanout top-N ranking face', () => {
  it('ranks by hits desc with stable path-asc tie-break', () => {
    const ranked = rankFanoutPaths(createFakeKernelFixture().__fanoutStats__());
    expect(ranked.map((row) => row.path)).toEqual(['a', 'b', 'c']);
  });

  it('honors topN and returns path-level rows only', () => {
    const ranked = rankFanoutPaths(createFakeKernelFixture().__fanoutStats__(), 2);
    expect(ranked).toHaveLength(2);
    expect(ranked[0]).toMatchObject({ path: 'a', hits: 3 });
    expect(ranked.every((row) => typeof row.path === 'string')).toBe(true);
  });
});

describe('fw13: formula-eval + kernel perf sections in the diagnostic bundle', () => {
  it('embeds read edges, fanout ranking and formula counts when the kernel surfaces are present', async () => {
    const kernel = createFakeKernelFixture();
    const input: KernelPerfDiagnosticsInput = { kernel };
    const bundle = (await collectDiagnosticBundle({
      sessionId: 'fw13',
      store: { getSnapshot: () => ({ events: [] }) } as unknown as NopDebuggerStore,
      collector: null,
      buildSession: () => ({}) as never,
      screenshotTagRefs: () => [],
      redact: (value) => value,
      kernelPerf: input,
    })) as DiagnosticBundle;

    expect(bundle.kernelPerf).toBeDefined();
    expect(bundle.kernelPerf?.readEdges?.degraded).toBe(false);
    expect(bundle.kernelPerf?.readEdges?.edges).toHaveLength(2);
    expect(bundle.kernelPerf?.fanoutRanking?.[0]?.path).toBe('a');
    expect(bundle.kernelPerf?.formulaEval?.enabled).toBe(true);
    expect(bundle.kernelPerf?.formulaEval?.counts).toHaveLength(2);
  });

  it('marks the formula-eval section explicitly "disabled" when the gate is off', async () => {
    const kernel = createFakeKernelFixture();
    kernel.__formulaEvalStats__ = () => ({ enabled: false, counts: [] });
    const bundle = (await collectDiagnosticBundle({
      sessionId: 'fw13-off',
      store: { getSnapshot: () => ({ events: [] }) } as unknown as NopDebuggerStore,
      collector: null,
      buildSession: () => ({}) as never,
      screenshotTagRefs: () => [],
      redact: (value) => value,
      kernelPerf: { kernel },
    })) as DiagnosticBundle;

    expect(bundle.kernelPerf?.formulaEval).toEqual({ enabled: false, status: 'disabled', counts: [] });
  });

  it('omits the kernelPerf section when no kernel surface is provided', async () => {
    const bundle = (await collectDiagnosticBundle({
      sessionId: 'fw13-none',
      store: { getSnapshot: () => ({ events: [] }) } as unknown as NopDebuggerStore,
      collector: null,
      buildSession: () => ({}) as never,
      screenshotTagRefs: () => [],
      redact: (value) => value,
    })) as DiagnosticBundle;
    expect(bundle.kernelPerf).toBeUndefined();
  });
});

describe('fw13 addendum: session-bridge kernelPerf wiring', () => {
  const fakeKernel = createFakeKernelFixture();
  const baseDeps = {
    sessionId: 'fw13-bridge',
    redaction: {} as never,
    store: {
      getSnapshot: () => ({ events: [] }),
      subscribe: () => () => {},
    } as unknown as NopDebuggerStore,
    getCollector: () => null,
    getRuntime: () => undefined,
  };

  it('populates bundle.kernelPerf when the provider yields a kernel', async () => {
    const bridge = createSessionBridge({
      ...baseDeps,
      getKernelPerf: () => ({ kernel: fakeKernel }) as KernelPerfDiagnosticsInput,
    });
    const bundle = (await bridge.collectDiagnosticBundle({} as never)) as DiagnosticBundle;
    expect(bundle.kernelPerf).toBeDefined();
    expect(bundle.kernelPerf?.readEdges?.edges.length).toBeGreaterThan(0);
    expect(bundle.kernelPerf?.fanoutRanking?.[0]?.path).toBe('a');
    expect(bundle.kernelPerf?.formulaEval?.enabled).toBe(true);
  });

  it('marks formulaEval disabled through the wired path when the gate is off (provider still present)', async () => {
    const gateOffKernel = { ...fakeKernel, __formulaEvalStats__: () => ({ enabled: false, counts: [] }) };
    const bridge = createSessionBridge({
      ...baseDeps,
      getKernelPerf: () => ({ kernel: gateOffKernel }) as KernelPerfDiagnosticsInput,
    });
    const bundle = (await bridge.collectDiagnosticBundle({} as never)) as DiagnosticBundle;
    expect(bundle.kernelPerf?.formulaEval).toEqual({ enabled: false, status: 'disabled', counts: [] });
    expect(bundle.kernelPerf?.readEdges?.edges.length).toBeGreaterThan(0);
  });

  it('omits kernelPerf when no provider is registered (gate off / no kernel)', async () => {
    const bridge = createSessionBridge(baseDeps);
    const bundle = (await bridge.collectDiagnosticBundle({} as never)) as DiagnosticBundle;
    expect(bundle.kernelPerf).toBeUndefined();
  });
});
