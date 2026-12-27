import type { DevSession } from './protocol/types.js';
import type { DiagnosticBundle, NopDebugEvent } from './types.js';
import type { NopDebuggerStore } from './store.js';
import type { ForestSnapshotCollector } from './snapshot-repository.js';
import { captureCdpKeyframeSupplements, type CdpChannelHook } from './capture/cdp-channel.js';
import { buildCommitProfileSection } from './commit-profile.js';
import type { CommitSample } from './capture/commit-sample-channel.js';


/**
 * FW-13: host-side hook carrying the flux-runtime kernel diagnostic
 * surfaces. The `kernel` object exposes the three non-enumerable snapshot
 * faces from Phase 1 (`__kernelReadEdges__` / `__fanoutStats__` /
 * `__formulaEvalStats__`); the shape is structural so tests can inject a
 * fake kernel fixture without importing flux-runtime.
 */
export interface KernelPerfDiagnosticsInput {
  kernel: {
    __kernelReadEdges__?(): {
      graphTrack: boolean;
      degraded: boolean;
      edges: ReadonlyArray<{ fromPath: string; entrySeq: number; roots: readonly string[]; armedGraphEdge: boolean }>;
    };
    __fanoutStats__?(topN?: number): {
      totalFlushes: number;
      paths: ReadonlyArray<{ path: string; flushes: number; candidates: number; rechecks: number; hits: number }>;
    };
    __formulaEvalStats__?(): {
      enabled: boolean;
      counts: ReadonlyArray<{ nodeId: number; evals: number }>;
    };
    /** FW-9: per-write timeline ring snapshot. */
    __kernelWriteTimeline__?(): {
      capacity: number;
      dropped: number;
      degraded: boolean;
      entries: ReadonlyArray<{ revision: number; paths: readonly string[]; notifiedCount: number; timestamp: number }>;
    };
  };
}

interface FanoutRankingRow {
  path: string;
  flushes: number;
  candidates: number;
  rechecks: number;
  hits: number;
}

/**
 * FW-13 ②: rank per-path subscription fanout rows (hits desc, path asc
 * tie-break — stable). Path-level ranking only; consumer-level attribution
 * is out of scope for FW-13 (kernel entries carry no consumer labels).
 */
export function rankFanoutPaths(
  snapshot: { paths: ReadonlyArray<FanoutRankingRow> },
  topN?: number,
): FanoutRankingRow[] {
  const ranked = [...snapshot.paths].sort((a, b) =>
    a.hits !== b.hits ? b.hits - a.hits : a.path < b.path ? -1 : a.path > b.path ? 1 : 0,
  );
  return typeof topN === 'number' && topN >= 0 ? ranked.slice(0, topN) : ranked;
}

function buildKernelPerfSection(input: KernelPerfDiagnosticsInput): NonNullable<DiagnosticBundle['kernelPerf']> {
  const section: DiagnosticBundle['kernelPerf'] = {};
  const readEdges = input.kernel.__kernelReadEdges__?.();
  if (readEdges) {
    section.readEdges = readEdges;
  }
  const fanout = input.kernel.__fanoutStats__?.();
  if (fanout) {
    section.fanoutRanking = rankFanoutPaths(fanout);
  }
  const formulaEval = input.kernel.__formulaEvalStats__?.();
  if (formulaEval) {
    section.formulaEval = formulaEval.enabled
      ? { enabled: true, status: 'ok', counts: [...formulaEval.counts] }
      : // explicit disabled marker — the DEV gate is off; never fabricate counts
        { enabled: false, status: 'disabled', counts: [] };
  }
  return section;
}
export interface DiagnosticBundleDeps {
  sessionId: string;
  store: NopDebuggerStore;
  collector: ForestSnapshotCollector | null;
  buildSession(): DevSession;
  screenshotTagRefs(tag: string): Array<{ screenshotId?: string }>;
  redact(value: unknown): unknown;
  /** M7-WI2 channel A: present only when a host CDP hook is registered. */
  cdpCapture?: CdpChannelHook;
  cdpTimeoutMs?: number;
  /** FW-13: optional kernel diagnostic surfaces hook (real edges / fanout / formula-eval). */
  kernelPerf?: KernelPerfDiagnosticsInput;
  /** FW-9: commit samples from the `diag:commit` channel; undefined = bridge never installed (gate off). */
  commitSamples?: readonly CommitSample[];
}

export async function collectDiagnosticBundle(deps: DiagnosticBundleDeps): Promise<DiagnosticBundle> {
  const session = deps.buildSession();
  const events: NopDebugEvent[] = deps.store.getSnapshot().events;
  const keyframes: Array<{ tag: string; screenshotId?: string }> = [];
  const seenTags = new Set<string>();

  // 首末帧
  if (events.length > 0) {
    keyframes.push({ tag: 'first' });
    keyframes.push({ tag: 'last' });
  }
  // 断言失败 / Why verdict 关键帧（按 refs.tag 前缀挑选）
  for (const event of events) {
    const isAssertionFailure = event.kind === 'assertion' && event.level === 'error';
    const hasWhyTag = event.screenshotId !== undefined && event.summary.includes('why:');
    if (!isAssertionFailure && !hasWhyTag) continue;
    const tag = event.summary;
    if (seenTags.has(tag)) continue;
    seenTags.add(tag);
    keyframes.push({ tag, screenshotId: event.screenshotId });
  }

  const patchAudit = events
    .filter((event) => event.kind === 'compile:start' || event.kind === 'state:snapshot')
    .slice(0, 20)
    .map((event) => ({ at: event.timestamp, summary: deps.redact(event.summary) as string }));

  const bundle: DiagnosticBundle = {
    version: 1,
    sessionId: deps.sessionId,
    createdAt: Date.now(),
    session: deps.redact(session) as DevSession,
    keyframes,
    patchAudit,
    uploadPath: 'local',
  };

  if (deps.kernelPerf) {
    const section = buildKernelPerfSection(deps.kernelPerf);
    if (Object.keys(section).length > 0) {
      bundle.kernelPerf = section;
    }
  }

  // FW-9 commitProfile: kernel timeline × fanout × commit samples. Omitted
  // entirely when neither a kernel surface nor the sample bridge exists
  // (static session); gate off (bridge never installed) → explicit disabled
  // marker; kernel surfaces missing → rows degrade to `unattributed`.
  if (deps.commitSamples || deps.kernelPerf) {
    const timeline = deps.kernelPerf?.kernel.__kernelWriteTimeline__?.();
    const fanout = deps.kernelPerf?.kernel.__fanoutStats__?.();
    bundle.commitProfile = buildCommitProfileSection({
      samples: deps.commitSamples,
      kernelTimeline: timeline,
      kernelFanout: fanout,
    });
  }

  if (deps.cdpCapture) {
    const supplement = await captureCdpKeyframeSupplements({
      keyframeTags: keyframes.map((frame) => frame.tag),
      hook: deps.cdpCapture,
      ...(deps.cdpTimeoutMs !== undefined ? { timeoutMs: deps.cdpTimeoutMs } : {}),
    });
    bundle.cdpFrames = supplement.frames;
    if (supplement.degraded.length > 0) {
      bundle.degraded = supplement.degraded;
    }
  }

  return bundle;
}
