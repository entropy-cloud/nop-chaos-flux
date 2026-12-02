import type { DependencyGraph } from './dependency-graph.js';

/**
 * mmr M5 T4-1 consumer wiring (plan 2026-11-28-mmr-m5-static-analysis-perf-plan.md,
 * §8.4 zero-read-product rule): seeds the debugger dependency graph's cold
 * state with the compiler-computed static dependencies of every mounted
 * node, as `read` edges keyed by cid. Runs once per controller lifetime at
 * first `queryDependencyImpact` use — before seeding, a cold graph answers
 * `queryImpact` with an empty impact set because `recordReadEdge` is only
 * written lazily by why-bridge queries. Runtime edges continue to accrue
 * incrementally afterwards; EDGE_LIMIT semantics are untouched.
 *
 * Boundary note (honest): the debug-data channel that carries
 * `nodeInstance.templateNode` is populated only while the component-registry
 * debug capture is enabled (`debugEnabled`), which is the normal state for
 * any debugger session that would call `queryDependencyImpact`. With debug
 * capture disabled the seed finds no nodes and the query behaves exactly as
 * before this seeding existed (empty cold impact, no degradation).
 */
export interface StaticSeedTreeEntry {
  cid: number;
}

export interface StaticSeedDebugData {
  nodeInstance?: { templateNode?: { staticAnalysis?: { dependencies?: readonly string[] } } };
}

export function seedStaticDependencyEdges(input: {
  graph: DependencyGraph;
  treeEntries: readonly StaticSeedTreeEntry[];
  getDebugData(cid: number): StaticSeedDebugData | undefined;
}): number {
  let seededCids = 0;
  for (const entry of input.treeEntries) {
    const templateNode = input.getDebugData(entry.cid)?.nodeInstance?.templateNode;
    const dependencies = templateNode?.staticAnalysis?.dependencies ?? [];
    if (dependencies.length > 0) {
      input.graph.recordReadEdge(String(entry.cid), dependencies);
      seededCids += 1;
    }
  }
  return seededCids;
}

/**
 * Controller-facing wrapper: owns the once-per-controller idempotence flag
 * and delegates impact queries to the graph after the first-call seed.
 */
export function createStaticDependencySeeder(input: {
  graph: DependencyGraph;
  getTreeEntries(): readonly StaticSeedTreeEntry[];
  getDebugData(cid: number): StaticSeedDebugData | undefined;
}): { queryImpact(path: string): ReturnType<DependencyGraph['queryImpact']> } {
  let seeded = false;
  return {
    queryImpact(path: string) {
      if (!seeded) {
        seeded = true;
        seedStaticDependencyEdges({
          graph: input.graph,
          treeEntries: input.getTreeEntries(),
          getDebugData: input.getDebugData,
        });
      }
      return input.graph.queryImpact(path);
    },
  };
}
