import { describe, expect, it } from 'vitest';
import { normalizeRootPaths } from '@nop-chaos/flux-core';
import { createStateKernel } from '../kernel.js';
import type { StateKernel } from '../kernel-contract.js';
import { createStageAStateKernel } from './stage-a-kernel-replica.js';

// WI6 (signal-graph track) regression pins. These pins are RED before the
// graph-edge implementation lands: they consume the kernel-internal
// `__graphEdgeStats__` diagnostic hook (non-enumerable, not part of the
// frozen contract) that only exists once watch/computed invalidation is
// driven by alien-signals dependency edges over ScopeSignalRegistry cells.
// The frozen contract face (StateKernel signatures, Computed.dependencies,
// registration-order notification) is asserted unchanged.

interface GraphEdgeStats {
  armedEdges: number;
  edgeFirings: number;
  edgeRoots: readonly (readonly string[])[];
}

function graphStats(kernel: StateKernel): GraphEdgeStats {
  const hook = (kernel as unknown as Record<string, unknown>).__graphEdgeStats__;
  expect(hook, 'graph-edge diagnostics hook must exist on the kernel').toBeTypeOf('function');
  return (hook as () => GraphEdgeStats)();
}

function createStageAKernel(): StateKernel {
  return createStageAStateKernel();
}

/**
 * Pin ① — graph-edge invalidation vs collector-track invalidation decide the
 * same candidate set for the same write sequence, and notification order is
 * registration order on BOTH backends. The signal backend must fire edges
 * for dep writes and NOT fire them for non-dep writes (edge-driven, not
 * conservative-always).
 */
describe('wi6 pin 1: graph-edge invalidation parity and precision', () => {
  it('signal backend invalidates via edges with the same trigger sequence as the collector track', () => {
    const script = (kernel: StateKernel): string[] => {
      const order: string[] = [];
      kernel.watch(() => kernel.get('a'), (v) => order.push(`w1:${String(v)}`));
      kernel.watch(() => `${kernel.get('a')}|${kernel.get('b')}`, (v) => order.push(`w2:${String(v)}`));
      kernel.watch(() => kernel.get('c'), (v) => order.push(`w3:${String(v)}`));
      kernel.batch(() => {
        kernel.set('a', 1);
        kernel.set('noise', 'x');
        kernel.set('b', 2);
      });
      return order;
    };

    const signalOrder = script(createStateKernel());
    const stageAOrder = script(createStageAKernel());
    expect(signalOrder).toEqual(['w1:1', 'w2:1|2']);
    expect(stageAOrder).toEqual(signalOrder);
  });

  it('edges fire on dependency writes only (edgeFirings unchanged for non-dep writes)', () => {
    const kernel = createStateKernel();
    kernel.watch(() => kernel.get('a'), () => {});
    const before = graphStats(kernel);
    expect(before.armedEdges).toBe(1);

    kernel.set('unrelated', 42);
    const afterNoise = graphStats(kernel);
    expect(afterNoise.edgeFirings).toBe(before.edgeFirings);

    kernel.set('a', 'hit');
    const afterHit = graphStats(kernel);
    expect(afterHit.edgeFirings).toBeGreaterThan(afterNoise.edgeFirings);
  });
});

/**
 * Pin ② — `Computed.dependencies` diagnostic face (frozen `readonly string[]`
 * path set) stays consistent with the graph-edge root export: the armed edge
 * for a kernel-managed entry covers exactly the normalized roots of the
 * collector-produced dependency paths.
 */
describe('wi6 pin 2: dependencies diagnostic face vs edge export', () => {
  it('armed edge roots equal normalizeRootPaths(Computed.dependencies)', () => {
    const kernel = createStateKernel();
    const computed = kernel.computed(() => `${kernel.get('form.name')}/${kernel.get('form.title')}`);
    expect(computed.get()).toBe('undefined/undefined');
    // Lazy contract: the edge arms only when the computed gains a subscription
    // entry (ensureComputedEntry) — a bare get() never subscribes.
    const dispose = computed.subscribe(() => {});
    const stats = graphStats(kernel);
    expect(stats.armedEdges).toBe(1);
    expect(stats.edgeRoots[0]).toEqual([...normalizeRootPaths(computed.dependencies)]);
    expect(computed.dependencies).toEqual(['form']);
    dispose();
  });

  it('watch re-evaluation re-arms the edge to the new dependency roots (dynamic deps)', () => {
    const kernel = createStateKernel();
    let branch = false;
    kernel.watch(() => (branch ? kernel.get('x') : kernel.get('y')), () => {});
    expect(graphStats(kernel).edgeRoots[0]).toEqual(['y']);
    branch = true;
    kernel.set('y', 'switch');
    expect(graphStats(kernel).edgeRoots[0]).toEqual(['x']);
  });
});

/**
 * Pin ③ — §2.1 semantics 6 on the graph track: registration-order
 * notification and cascade BFS at the next batch boundary are preserved when
 * invalidation decisions come from dependency edges.
 */
describe('wi6 pin 3: registration order + cascade BFS on the graph track', () => {
  it('same-change notifications follow registration order; cascade writes queue as the next change in the same flush', () => {
    const kernel = createStateKernel();
    const order: string[] = [];
    kernel.watch(() => kernel.get('src'), () => {
      order.push('w1');
      if (!kernel.has('cascade')) {
        kernel.set('cascade', 'from-w1');
      }
    });
    kernel.watch(() => kernel.get('src'), () => order.push('w2'));
    kernel.watch(() => kernel.get('src'), () => order.push('w3'));
    kernel.watch(() => kernel.get('cascade'), () => order.push('w4'));

    expect(graphStats(kernel).armedEdges).toBe(4);
    kernel.set('src', 'go');
    expect(order).toEqual(['w1', 'w2', 'w3', 'w4']);
  });

  it('equals-aware pruning still applies after edge-driven invalidation', () => {
    const kernel = createStateKernel();
    let calls = 0;
    kernel.watch(() => ({ v: kernel.get('a') }), () => {
      calls += 1;
    }, (x, y) => x.v === y.v);
    kernel.set('a', 1);
    kernel.set('a', 1); // same-value write is skipped at record level
    kernel.set('a', 2);
    kernel.set('a', 2);
    expect(calls).toBe(2); // initial set + value change; stable-value reruns pruned
  });
});
