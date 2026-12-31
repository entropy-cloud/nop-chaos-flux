import type { ScopeChange, ScopeDependencySet } from '@nop-chaos/flux-core';
import { __formulaLeafEvalStats__ } from '@nop-chaos/flux-formula';
import type { KernelRecordStorage } from './kernel-signal-backend.js';

/**
 * FW-13 kernel diagnostic facility (plan 2026-12-28-fw13-debugger-perf-diagnostics-plan).
 *
 * Three READ-ONLY / pure-counting channels attached as NON-ENUMERABLE members
 * on the kernel object (WI6 `__graphEdgeStats__` precedent; Decision: NOT
 * kernel-contract methods — the frozen WI1 contract stays untouched):
 *
 * ① `__kernelReadEdges__()` — real read-edge snapshot: per-entry
 *    collector-recorded dependency paths (root granularity) with entry
 *    identity and WI6 armed-edge marking. On backends without
 *    `subscribeRoots` (stage-A test replica) `graphTrack` is false,
 *    `degraded` is true and no edge claims an armed graph edge — no
 *    fabrication.
 * ② `__fanoutStats__(topN?)` — per-path write→flush/candidates/rechecks/hits
 *    counting bypass recorded inside the flush loop. Pure counting: it never
 *    participates in candidate collection, hit testing, or notification
 *    ordering. A change's flush totals are attributed to every path in
 *    `change.paths` (multi-path batched changes are an approximation by
 *    design; single-path counts are exact). Path-level ranking only — kernel
 *    entries carry no consumer labels.
 * ③ `__formulaEvalStats__()` — per-computed-node evaluation counts behind an
 *    explicit module-level gate (NOT `import.meta.env`: library packages have
 *    no bundler-define guarantee; P9's DEV-gate precedent lives in the
 *    playground app layer). When off, the counting bypass is a single boolean
 *    check — zero counters, zero map traffic. Production consumers wanting
 *    dead-code elimination can constant-fold through their own Vite `define`.
 * ④ `__formulaLeafEvalStats__()` — FW-10 leaf-level counter face. The
 *    counters themselves live in flux-formula
 *    (`leaf-eval-diagnostics.ts`, module-level gate + module-level totals);
 *    this kernel member is a proxy hook so diagnostics consumers reach the
 *    leaf caliber through the same non-enumerable diagnostic surface as ③.
 *    Module totals are process-wide (not instance-cohesive) — disclosed
 *    caliber difference, planned and adjudicated by the FW-10 plan.
 */

/** FW-13 ③ explicit module-level test/diagnostic switch. */
let formulaEvalCountersEnabled = false;

export function setKernelFormulaEvalCountersEnabled(enabled: boolean): void {
  formulaEvalCountersEnabled = enabled;
}

export function isKernelFormulaEvalCountersEnabled(): boolean {
  return formulaEvalCountersEnabled;
}

/** FW-9: explicit per-write timeline ring capacity.
 *
 * Rationale: FW-7 profiling measured ~81 commits per keystroke burst on the
 * performance-table page; 256 slots keep ~3 such bursts of interleaved
 * cascade writes per kernel instance (~seconds of coverage at the observed
 * ~30ms/commit) as a small fixed array. Overflow drops the OLDEST entry and
 * reports the drop via `dropped` — honest degradation, never silent loss.
 */
export const KERNEL_WRITE_TIMELINE_CAPACITY = 256;

/** FW-9: one per-flush write record (revision-ordered, instance-cohesive). */
interface KernelWriteTimelineEntry {
  revision: number;
  paths: readonly string[];
  notifiedCount: number;
  timestamp: number;
}

interface KernelWriteTimelineSnapshot {
  capacity: number;
  /** Number of oldest entries overwritten after the ring filled (honest degradation marker). */
  dropped: number;
  degraded: boolean;
  entries: readonly KernelWriteTimelineEntry[];
}

interface FanoutPathStat {
  path: string;
  flushes: number;
  candidates: number;
  rechecks: number;
  hits: number;
}

/** Structural view of the kernel's subscriber entries (avoid a kernel.ts type export cycle). */
interface SubscriberEntryLike {
  deps: ScopeDependencySet | undefined;
  seq: number;
  roots: readonly string[];
  graph?: { roots: readonly string[]; dispose: () => void } | undefined;
}

interface KernelDiagnosticsContext {
  subscribers: readonly SubscriberEntryLike[];
  storage: KernelRecordStorage;
  /** WI6 edge-firing counter getter (kernel-instance-local mutable state). */
  edgeFirings: () => number;
}

interface KernelDiagnosticsFacility {
  /** FW-13 ③ gated counting bypass (single boolean check when the gate is off). */
  recordFormulaEval(nodeId: number): void;
  /** FW-13 ② flush-loop counting bypass (call once per materialized change). */
  recordFlush(change: ScopeChange, candidateCount: number, rechecks: number, hits: number): void;
  /** Attach the three non-enumerable diagnostic members onto the kernel object. */
  attach(kernel: object): void;
}

export function createKernelDiagnosticsFacility(context: KernelDiagnosticsContext): KernelDiagnosticsFacility {
  // FW-13 ② instance-cohesive stats (one kernel per scope; panels aggregate
  // across instances themselves). No new global mutable totals.
  const fanoutPaths = new Map<string, FanoutPathStat>();
  let fanoutTotalFlushes = 0;
  // FW-13 ③ per-node (kernel computed id) evaluation counters; empty while
  // the gate is off. Counts are instance-cohesive; the gate is module-level
  // (one explicit test/diagnostic switch by design).
  const formulaEvalCounts = new Map<number, number>();
  // FW-9 per-write timeline: pushed inside the SAME recordFlush bypass (no
  // second instrumentation point). Pure bypass — never touches candidate
  // collection or notification sets (red line 3).
  const writeTimeline: KernelWriteTimelineEntry[] = [];
  let writeTimelineDropped = 0;

  return {
    recordFormulaEval(nodeId: number): void {
      if (!formulaEvalCountersEnabled) {
        return;
      }
      formulaEvalCounts.set(nodeId, (formulaEvalCounts.get(nodeId) ?? 0) + 1);
    },
    recordFlush(change: ScopeChange, candidateCount: number, rechecks: number, hits: number): void {
      fanoutTotalFlushes += 1;
      for (const path of change.paths) {
        let stat = fanoutPaths.get(path);
        if (!stat) {
          stat = { path, flushes: 0, candidates: 0, rechecks: 0, hits: 0 };
          fanoutPaths.set(path, stat);
        }
        stat.flushes += 1;
        stat.candidates += candidateCount;
        stat.rechecks += rechecks;
        stat.hits += hits;
      }
      writeTimeline.push({
        revision: change.revision ?? 0,
        paths: [...change.paths],
        notifiedCount: hits,
        timestamp: Date.now(),
      });
      if (writeTimeline.length > KERNEL_WRITE_TIMELINE_CAPACITY) {
        writeTimeline.shift();
        writeTimelineDropped += 1;
      }
    },
    attach(kernel: object): void {
      // WI6 internal graph-edge diagnostics (non-enumerable: never part of
      // the public StateKernel surface). Consumed by the wi6 regression pins.
      Object.defineProperty(kernel, '__graphEdgeStats__', {
        value: (): {
          armedEdges: number;
          edgeFirings: number;
          edgeRoots: readonly (readonly string[])[];
        } => {
          const armed: readonly (readonly string[])[] = [];
          for (const entry of context.subscribers) {
            if (entry.graph) {
              (armed as string[][]).push([...entry.graph.roots]);
            }
          }
          return { armedEdges: armed.length, edgeFirings: context.edgeFirings(), edgeRoots: armed };
        },
        enumerable: false,
      });

      Object.defineProperty(kernel, '__kernelReadEdges__', {
        value: (): {
          graphTrack: boolean;
          degraded: boolean;
          edges: readonly {
            fromPath: string;
            entrySeq: number;
            roots: readonly string[];
            armedGraphEdge: boolean;
          }[];
        } => {
          const graphTrack = typeof context.storage.subscribeRoots === 'function';
          const edges: {
            fromPath: string;
            entrySeq: number;
            roots: readonly string[];
            armedGraphEdge: boolean;
          }[] = [];
          for (const entry of context.subscribers) {
            const deps = entry.deps;
            if (!deps) {
              continue;
            }
            for (const fromPath of deps.paths) {
              edges.push({
                fromPath,
                entrySeq: entry.seq,
                roots: [...entry.roots],
                armedGraphEdge: entry.graph !== undefined,
              });
            }
          }
          return { graphTrack, degraded: !graphTrack, edges };
        },
        enumerable: false,
      });

      Object.defineProperty(kernel, '__kernelWriteTimeline__', {
        value: (): KernelWriteTimelineSnapshot => ({
          capacity: KERNEL_WRITE_TIMELINE_CAPACITY,
          dropped: writeTimelineDropped,
          degraded: writeTimelineDropped > 0,
          entries: [...writeTimeline],
        }),
        enumerable: false,
      });

      Object.defineProperty(kernel, '__fanoutStats__', {
        value: (topN?: number): { totalFlushes: number; paths: readonly FanoutPathStat[] } => {
          const ranked = [...fanoutPaths.values()].sort((a, b) =>
            a.hits !== b.hits ? b.hits - a.hits : a.path < b.path ? -1 : a.path > b.path ? 1 : 0,
          );
          return {
            totalFlushes: fanoutTotalFlushes,
            paths: typeof topN === 'number' && topN >= 0 ? ranked.slice(0, topN) : ranked,
          };
        },
        enumerable: false,
      });

      Object.defineProperty(kernel, '__formulaEvalStats__', {
        value: (): { enabled: boolean; counts: readonly { nodeId: number; evals: number }[] } => ({
          enabled: formulaEvalCountersEnabled,
          counts: formulaEvalCountersEnabled
            ? [...formulaEvalCounts].map(([nodeId, evals]) => ({ nodeId, evals }))
            : [],
        }),
        enumerable: false,
      });

      Object.defineProperty(kernel, '__formulaLeafEvalStats__', {
        value: __formulaLeafEvalStats__,
        enumerable: false,
      });
    },
  };
}

// WI13 (Z1/Z3) flush diagnostics for equivalence tests and micro-benchmarks.
// (moved out of kernel.ts for the file-size gate; kernel.ts re-exports it)
export const kernelFlushStats = { recheckCalls: 0, lastChangeRevision: 0 };
