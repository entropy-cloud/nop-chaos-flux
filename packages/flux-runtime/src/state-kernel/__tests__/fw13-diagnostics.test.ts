import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createStateKernel } from '../kernel.js';
import {
  isKernelFormulaEvalCountersEnabled,
  setKernelFormulaEvalCountersEnabled,
} from '../kernel.js';
import type { StateKernel } from '../kernel-contract.js';
// Side-effect import: registers the test-local 'stage-a' record backend so
// the degraded-path pin can run the PRODUCTION kernel machinery over stage-A
// storage (the diagnostics hooks live on the production kernel factory).
import './stage-a-kernel-replica.js';

// FW-13 (debugger perf diagnostics pack) kernel-side contract tests. These
// tests are RED before the three diagnostic surfaces land: ① real read-edge
// export (`__kernelReadEdges__`), ② per-path subscription fanout stats
// (`__fanoutStats__`), ③ per-node formula-eval counters (explicit module
// gate). All three are read-only / pure-counting bypasses: none of them may
// change candidate collection, hit testing, or notification sets.

interface KernelReadEdge {
  fromPath: string;
  entrySeq: number;
  roots: readonly string[];
  armedGraphEdge: boolean;
}

interface KernelReadEdgesSnapshot {
  graphTrack: boolean;
  degraded: boolean;
  edges: readonly KernelReadEdge[];
}

interface FanoutPathStats {
  path: string;
  flushes: number;
  candidates: number;
  rechecks: number;
  hits: number;
}

interface FanoutSnapshot {
  totalFlushes: number;
  paths: readonly FanoutPathStats[];
}

function readEdges(kernel: StateKernel): KernelReadEdgesSnapshot {
  const hook = (kernel as unknown as Record<string, unknown>).__kernelReadEdges__;
  expect(hook, 'FW-13 ① read-edge export hook must exist on the kernel').toBeTypeOf('function');
  return (hook as () => KernelReadEdgesSnapshot)();
}

function fanout(kernel: StateKernel, topN?: number): FanoutSnapshot {
  const hook = (kernel as unknown as Record<string, unknown>).__fanoutStats__;
  expect(hook, 'FW-13 ② fanout stats hook must exist on the kernel').toBeTypeOf('function');
  return (hook as (topN?: number) => FanoutSnapshot)(topN);
}

function formulaEvalStats(kernel: StateKernel): {
  enabled: boolean;
  counts: readonly { nodeId: number; evals: number }[];
} {
  const hook = (kernel as unknown as Record<string, unknown>).__formulaEvalStats__;
  expect(hook, 'FW-13 ③ formula-eval stats hook must exist on the kernel').toBeTypeOf('function');
  return (hook as () => { enabled: boolean; counts: readonly { nodeId: number; evals: number }[] })();
}

/** ① Real read-edge export mirrors the actual subscription graph. */
describe('fw13 ①: kernel real read-edge export', () => {
  it('exposes one edge per recorded dependency path with entry identity and roots', () => {
    const kernel = createStateKernel();
    kernel.watch(() => `${kernel.get('a')}/${kernel.get('b.c')}`, () => {});
    kernel.watch(() => kernel.get('a'), () => {});

    const snapshot = readEdges(kernel);
    expect(snapshot.graphTrack).toBe(true);
    expect(snapshot.degraded).toBe(false);

    // recorded read paths are root-granularity (collector normalizeRootPath):
    // 'b.c' tracks as root 'b' — that IS the kernel's real read-edge detail
    const byPath = new Map(snapshot.edges.map((edge) => [edge.fromPath, edge]));
    expect(byPath.get('a')).toBeDefined();
    expect(byPath.get('b')).toBeDefined();
    expect(snapshot.edges.filter((edge) => edge.fromPath === 'a')).toHaveLength(2);

    // roots are the normalized roots of the owning entry's deps
    for (const edge of snapshot.edges) {
      if (edge.fromPath === 'a') {
        expect(edge.roots).toContain('a');
      }
      if (edge.fromPath === 'b') {
        expect(edge.roots).toContain('b');
      }
    }
    // entry identity distinguishes the two subscribers on the shared path
    const aEdges = snapshot.edges.filter((edge) => edge.fromPath === 'a');
    expect(new Set(aEdges.map((edge) => edge.entrySeq)).size).toBe(2);
    // every edge belongs to an armed graph edge on the signal backend
    expect(snapshot.edges.every((edge) => edge.armedGraphEdge)).toBe(true);
  });

  it('reflects dynamic dep re-collection (conditional branches re-collect)', () => {
    const kernel = createStateKernel();
    let branch = false;
    kernel.watch(() => (branch ? kernel.get('x') : kernel.get('y')), () => {});
    expect(readEdges(kernel).edges.map((edge) => edge.fromPath)).toEqual(['y']);
    branch = true;
    kernel.set('y', 'flip');
    expect(readEdges(kernel).edges.map((edge) => edge.fromPath)).toEqual(['x']);
  });

  it('does not leak into enumeration (non-enumerable diagnostics channel)', () => {
    const kernel = createStateKernel();
    expect(Object.keys(kernel)).not.toContain('__kernelReadEdges__');
    expect(Object.keys(kernel)).not.toContain('__fanoutStats__');
    expect(Object.keys(kernel)).not.toContain('__formulaEvalStats__');
  });

  it('stage-A backend: exported edges stay real collector-tracked reads with an explicit degraded marker (no fabrication)', () => {
    const kernel = createStateKernel({ backend: 'stage-a' });
    kernel.watch(() => `${kernel.get('a')}/${kernel.get('b')}`, () => {});
    const snapshot = readEdges(kernel);
    // stage-A has no graph track: the marker must say so honestly...
    expect(snapshot.graphTrack).toBe(false);
    expect(snapshot.degraded).toBe(true);
    // ...while the edges themselves are still the real collector-recorded
    // dependency paths (stage-A watch deps come from the collector track).
    const paths = snapshot.edges.map((edge) => edge.fromPath).sort();
    expect(paths).toEqual(['a', 'b']);
    expect(snapshot.edges.every((edge) => edge.armedGraphEdge === false)).toBe(true);
  });
});

/** ② Per-path subscription fanout stats. */
describe('fw13 ②: subscription fanout per-path stats', () => {
  it('counts exact hits for a repeated single-path write sequence', () => {
    const kernel = createStateKernel();
    let notifications = 0;
    kernel.watch(() => kernel.get('hot.path'), () => {
      notifications += 1;
    });
    kernel.watch(() => kernel.get('watched.root'), () => {});

    kernel.set('hot.path', 1);
    kernel.set('hot.path', 2);
    kernel.set('hot.path', 3);
    // a written path the subscriber does NOT depend on: flush counted, zero hits
    kernel.set('cold.path', 'x');

    expect(notifications).toBe(3);
    const snapshot = fanout(kernel);
    const hot = snapshot.paths.find((row) => row.path === 'hot.path');
    const cold = snapshot.paths.find((row) => row.path === 'cold.path');
    expect(hot).toBeDefined();
    expect(hot?.hits).toBe(3);
    expect(hot?.flushes).toBe(3);
    expect(cold).toBeDefined();
    expect(cold?.hits).toBe(0);
    expect(cold?.flushes).toBe(1);
    expect(snapshot.totalFlushes).toBe(4);
  });

  it('ranks paths by hits with stable ordering and honors topN', () => {
    const kernel = createStateKernel();
    kernel.watch(() => `${kernel.get('p1')}${kernel.get('p2')}${kernel.get('p3')}`, () => {});
    kernel.set('p1', 'a'); // hits p1+p2+p3 rows? no — one change, three paths
    kernel.set('p2', 'b');
    kernel.set('p3', 'c');
    kernel.set('p2', 'd');

    const snapshot = fanout(kernel);
    // hits: p1=1, p2=2, p3=1 → ranking p2 first, then p1/p3 (path asc)
    expect(snapshot.paths[0]?.path).toBe('p2');
    expect(snapshot.paths[0]?.hits).toBe(2);
    expect(snapshot.paths.slice(1).map((row) => row.path)).toEqual(['p1', 'p3']);

    const top1 = fanout(kernel, 1);
    expect(top1.paths).toHaveLength(1);
    expect(top1.paths[0]?.path).toBe('p2');
  });

  it('recheck accounting counts verification passes without changing notification sets', () => {
    const kernel = createStateKernel();
    const seen: string[] = [];
    kernel.watch(() => kernel.get('r'), (v) => seen.push(String(v)));
    kernel.set('r', 1);
    kernel.set('noise', 1);
    const row = fanout(kernel).paths.find((item) => item.path === 'r');
    expect(row?.rechecks).toBeGreaterThan(0);
    expect(seen).toEqual(['1']);
  });
});

/** ③ Per-node formula-eval counters behind an explicit module-level gate. */
describe('fw13 ③: per-node formula-eval counters', () => {
  beforeEach(() => setKernelFormulaEvalCountersEnabled(false));
  afterEach(() => setKernelFormulaEvalCountersEnabled(false));

  it('gate defaults to off and toggles explicitly (no import.meta.env)', () => {
    expect(isKernelFormulaEvalCountersEnabled()).toBe(false);
    setKernelFormulaEvalCountersEnabled(true);
    expect(isKernelFormulaEvalCountersEnabled()).toBe(true);
  });

  it('counts per computed node evaluations when the gate is on', () => {
    const kernel = createStateKernel();
    setKernelFormulaEvalCountersEnabled(true);
    const derived = kernel.computed(() => kernel.get('src') + '!');
    expect(derived.get()).toBe('undefined!');
    let stats = formulaEvalStats(kernel);
    expect(stats.enabled).toBe(true);
    expect(stats.counts.reduce((sum, row) => sum + row.evals, 0)).toBe(1);

    // a dep write eagerly invalidates + recomputes the attached computed
    // entry (flush loop), so the counter advances without an explicit get
    kernel.set('src', 'a');
    expect(derived.get()).toBe('a!');

    stats = formulaEvalStats(kernel);
    expect(stats.enabled).toBe(true);
    expect(stats.counts.reduce((sum, row) => sum + row.evals, 0)).toBe(2);
    expect(stats.counts.every((row) => row.nodeId > 0)).toBe(true);
  });

  it('reports zero counts and an explicit disabled marker when the gate is off', () => {
    const kernel = createStateKernel();
    const derived = kernel.computed(() => kernel.get('src') + '!');
    expect(derived.get()).toBe('undefined!');
    kernel.set('src', 'a');
    expect(derived.get()).toBe('a!');

    const stats = formulaEvalStats(kernel);
    expect(stats.enabled).toBe(false);
    expect(stats.counts).toEqual([]);
  });
});
