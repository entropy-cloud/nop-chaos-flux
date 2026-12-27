interface DependencyEdge {
  from: string;
  to: string;
  kind: 'write' | 'read' | 'derive';
  /**
   * FW-13: read-edge source marker. `'collector'` = why-bridge /
   * static-seeding recordReadEdge track; `'kernel'` = flux-runtime kernel
   * real read-edge export (`__kernelReadEdges__`). Coexisting tracks stay
   * distinguishable in the panel.
   */
  origin: 'collector' | 'kernel';
}

interface DependencyImpact {
  cids: string[];
  paths: string[];
  degradedToPathQuery: boolean;
}

export interface DependencyGraph {
  recordWriteEdge(scopeId: string, path: string): void;
  recordReadEdge(cid: string, paths: readonly string[]): void;
  recordDeriveEdge(fromPath: string, cid: string): void;
  /**
   * FW-13: merge the flux-runtime kernel real read-edge export
   * (`__kernelReadEdges__` snapshot edges) as `read` edges marked
   * `origin: 'kernel'`, coexisting with the collector track. Uses the same
   * EDGE_LIMIT / degrade-on-overflow semantics as every other edge source.
   * Returns the number of NEW edges added (replay-safe dedupe).
   */
  mergeKernelReadEdges(entries: ReadonlyArray<{ fromPath: string; subscriberId: string }>): number;
  /** FW-13: read edges with their source marker (collector track vs kernel real edges). */
  readEdgeOrigins(): Array<{ from: string; to: string; origin: 'collector' | 'kernel' }>;
  queryImpact(path: string): DependencyImpact;
  edgeCount(): number;
  isDegraded(): boolean;
}

const EDGE_LIMIT = 2000;

export function createDependencyGraph(): DependencyGraph {
  const edges = new Map<string, DependencyEdge>();
  let degradedToPathQuery = false;

  function addEdge(edge: DependencyEdge): void {
    if (degradedToPathQuery) return;
    const key = `${edge.kind}:${edge.from}->${edge.to}:${edge.origin}`;
    if (!edges.has(key)) {
      edges.set(key, edge);
      if (edges.size > EDGE_LIMIT) {
        degradedToPathQuery = true;
        edges.clear();
      }
    }
  }

  return {
    recordWriteEdge(scopeId, path) {
      addEdge({ from: `${scopeId}.${path}`, to: scopeId, kind: 'write', origin: 'collector' });
    },
    recordReadEdge(cid, paths) {
      for (const path of paths) {
        addEdge({ from: path, to: cid, kind: 'read', origin: 'collector' });
      }
    },
    recordDeriveEdge(fromPath, cid) {
      addEdge({ from: fromPath, to: cid, kind: 'derive', origin: 'collector' });
    },
    queryImpact(path) {
      if (degradedToPathQuery) {
        // path-query mode:即时扫描不可用（增量边已清除），返回降级标记
        return { cids: [], paths: [], degradedToPathQuery: true };
      }
      const cids = new Set<string>();
      const paths = new Set<string>();
      // write edges: paths written under the queried prefix
      for (const edge of edges.values()) {
        if (edge.kind === 'write' && edge.from.startsWith(path)) {
          paths.add(edge.from);
        }
        if (edge.kind === 'read' && (edge.from.startsWith(path) || path.startsWith(edge.from))) {
          cids.add(edge.to);
        }
        if (edge.kind === 'derive' && (edge.from.startsWith(path) || path.startsWith(edge.from))) {
          cids.add(edge.to);
        }
      }
      return { cids: [...cids], paths: [...paths], degradedToPathQuery: false };
    },
    edgeCount: () => edges.size,
    isDegraded: () => degradedToPathQuery,
    mergeKernelReadEdges(entries) {
      let added = 0;
      for (const entry of entries) {
        const key = `read:${entry.fromPath}->${entry.subscriberId}:kernel`;
        if (degradedToPathQuery) break;
        if (!edges.has(key)) {
          edges.set(key, { from: entry.fromPath, to: entry.subscriberId, kind: 'read', origin: 'kernel' });
          added += 1;
          if (edges.size > EDGE_LIMIT) {
            degradedToPathQuery = true;
            edges.clear();
          }
        }
      }
      return added;
    },
    readEdgeOrigins() {
      const origins: Array<{ from: string; to: string; origin: 'collector' | 'kernel' }> = [];
      for (const edge of edges.values()) {
        if (edge.kind === 'read') {
          origins.push({ from: edge.from, to: edge.to, origin: edge.origin });
        }
      }
      return origins;
    },
  };
}
