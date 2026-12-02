import { describe, expect, it } from 'vitest';
import { createDependencyGraph } from './dependency-graph.js';
import { seedStaticDependencyEdges } from './static-seeding.js';

function makeGraph() {
  return createDependencyGraph();
}

describe('static dependency seeding (mmr M5 T4-1 consumer wiring)', () => {
  it('seeds static dependencies as read edges so a cold queryImpact is non-empty', () => {
    const graph = makeGraph();
    expect(graph.queryImpact('filters').cids).toEqual([]);

    const seeded = seedStaticDependencyEdges({
      graph,
      treeEntries: [{ cid: 1 }, { cid: 2 }],
      getDebugData: (cid) => ({
        nodeInstance: {
          templateNode: {
            staticAnalysis: {
              dependencies: cid === 1 ? ['filters', 'user'] : ['user'],
            },
          },
        },
      }),
    });

    expect(seeded).toBe(2);
    const filtersImpact = graph.queryImpact('filters');
    expect(filtersImpact.cids).toEqual(['1']);
    expect(filtersImpact.degradedToPathQuery).toBe(false);
    const userImpact = graph.queryImpact('user');
    expect(userImpact.cids).toEqual(['1', '2']);
  });

  it('skips nodes without static dependencies and tolerates missing debug data', () => {
    const graph = makeGraph();
    const seeded = seedStaticDependencyEdges({
      graph,
      treeEntries: [{ cid: 1 }, { cid: 2 }, { cid: 3 }],
      getDebugData: (cid) => {
        if (cid === 1) {
          return {
            nodeInstance: {
              templateNode: { staticAnalysis: { dependencies: [] } },
            },
          };
        }
        if (cid === 2) {
          return { nodeInstance: { templateNode: {} } };
        }
        return undefined;
      },
    });
    expect(seeded).toBe(0);
    expect(graph.edgeCount()).toBe(0);
    expect(graph.queryImpact('user').cids).toEqual([]);
  });

  it('unions static seed edges with runtime read edges (both channels visible)', () => {
    const graph = makeGraph();
    seedStaticDependencyEdges({
      graph,
      treeEntries: [{ cid: 1 }],
      getDebugData: () => ({
        nodeInstance: {
          templateNode: { staticAnalysis: { dependencies: ['staticRoot'] } },
        },
      }),
    });
    // Runtime channel: why-bridge style lazy edge for a root the static
    // projection cannot know (e.g. an ephemeral evaluation surface).
    graph.recordReadEdge('1', ['runtimeOnlyRoot']);

    expect(graph.queryImpact('staticRoot').cids).toEqual(['1']);
    expect(graph.queryImpact('runtimeOnlyRoot').cids).toEqual(['1']);
    expect(graph.edgeCount()).toBe(2);
  });

  it('respects degraded mode: seeding is a no-op after EDGE_LIMIT overflow', () => {
    const graph = makeGraph();
    // Fill beyond the 2000-edge limit with runtime edges to force degradation.
    for (let index = 0; index < 2001; index += 1) {
      graph.recordReadEdge(`cid-${index}`, [`path-${index}`]);
    }
    expect(graph.isDegraded()).toBe(true);

    const seeded = seedStaticDependencyEdges({
      graph,
      treeEntries: [{ cid: 9999 }],
      getDebugData: () => ({
        nodeInstance: {
          templateNode: { staticAnalysis: { dependencies: ['filters'] } },
        },
      }),
    });

    expect(seeded).toBe(1);
    const impact = graph.queryImpact('filters');
    expect(impact.degradedToPathQuery).toBe(true);
    expect(impact.cids).toEqual([]);
    expect(graph.edgeCount()).toBe(0);
  });
});
