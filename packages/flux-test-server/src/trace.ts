/**
 * WT3 trace channel pure core (Node side): session summarization with caps,
 * frame↔anchor alignment, adjacent-checkpoint path-hash diffs, and step→anchor
 * proximity mapping. Consumes only the DevSession wire shape (protocol-level
 * structural types — no nop-debugger implementation dependency).
 */

/** WT3 Decision: failed/timeout spec trace payload caps (TR2 truncation semantics). */
export const TRACE_ANCHORS_CAP = 1000;
export const TRACE_CHECKPOINTS_CAP = 200;
export const TRACE_ENV_FRAMES_CAP = 50;
export const TRACE_INPUTS_CAP = 500;
export const TRACE_LOGS_CAP = 100;
/** WT3 Decision: frame file decode cap (screencast itself is already capped at 600/32MB). */
export const TRACE_FRAME_DECODE_CAP = 200;

export interface TraceAnchor {
  seq: number;
  at: number;
  kind: string;
  summary: string;
  kernelEventId: number;
  parentEventId?: number;
  nodeId?: string;
  actionType?: string;
  rendererType?: string;
  path?: string;
}

export interface TraceCheckpoint {
  step: number;
  epoch?: number;
  revisions?: Record<string, number>;
  pathHashes?: Record<string, string>;
}

export interface TraceInput {
  seq: number;
  at: number;
  type: string;
}

export interface TraceFrameRef {
  file: string;
  at: number;
  kind: 'screencast' | 'failure-boundary' | 'mutation' | 'anchor-forced';
}

/** WT9 DOM snapshot dual-artifact index entry (same anchor chain as frames). */
export interface TraceDomSnapshotRef {
  seq: number;
  at: number;
  html: string;
  ax: string;
  bytes: number;
}

export interface TraceSession {
  version: 1;
  meta: { startedAt?: number; endedAt?: number };
  clock: { origin?: number };
  anchors: TraceAnchor[];
  checkpoints: TraceCheckpoint[];
  inputs: TraceInput[];
  envFrames: unknown[];
  logs: unknown[];
  truncated?: boolean;
}

export interface TraceSessionFile {
  version: 1;
  /** Redaction already happened in-page (nop-debugger redactData) — the Node side never re-redacts. */
  redaction: string;
  session: TraceSession;
  frames: TraceFrameRef[];
  framesTruncated?: boolean;
  videoTruncated?: boolean;
  /** WT9 DOM snapshot/AXTree dual index (sampled anchor chain). */
  domSnapshots?: TraceDomSnapshotRef[];
  domTruncated?: boolean;
  domSkippedOversize?: number;
  /** WT9 frame-strategy disclosure (c/b supplement channels). */
  frameStrategy?: 'off' | 'mutation' | 'every-event';
  mutationTruncated?: boolean;
  forcedTruncated?: boolean;
}

export const TRACE_REDACTION_NOTE = 'redacted in-page by nop-debugger redactData before session handoff; Node side performs no second-pass redaction';

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function capCount(value: unknown, cap: number): { items: unknown[]; truncated: boolean } {
  const items = Array.isArray(value) ? value : [];
  return { items: items.slice(0, cap), truncated: items.length > cap };
}

export function toTraceAnchors(value: unknown): TraceAnchor[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is Record<string, unknown> => entry !== null && typeof entry === 'object').map((entry) => {
    const anchor: TraceAnchor = {
      seq: typeof entry.seq === 'number' ? entry.seq : 0,
      at: typeof entry.at === 'number' ? entry.at : 0,
      kind: typeof entry.kind === 'string' ? entry.kind : '',
      summary: typeof entry.summary === 'string' ? entry.summary : '',
      kernelEventId: typeof entry.kernelEventId === 'number' ? entry.kernelEventId : 0,
      ...(typeof entry.parentEventId === 'number' ? { parentEventId: entry.parentEventId } : {}),
      ...(typeof entry.nodeId === 'string' ? { nodeId: entry.nodeId } : {}),
      ...(typeof entry.actionType === 'string' ? { actionType: entry.actionType } : {}),
      ...(typeof entry.rendererType === 'string' ? { rendererType: entry.rendererType } : {}),
      ...(typeof entry.path === 'string' ? { path: entry.path } : {}),
    };
    return anchor;
  });
}

export function toTraceCheckpoints(value: unknown): TraceCheckpoint[] {
  if (!Array.isArray(value)) return [];
  return value.map((entry) => {
    const record = asRecord(entry);
    const checkpoint: TraceCheckpoint = { step: typeof record.step === 'number' ? record.step : 0 };
    if (typeof record.epoch === 'number') checkpoint.epoch = record.epoch;
    if (record.revisions && typeof record.revisions === 'object') checkpoint.revisions = record.revisions as Record<string, number>;
    if (record.pathHashes && typeof record.pathHashes === 'object') checkpoint.pathHashes = record.pathHashes as Record<string, string>;
    return checkpoint;
  });
}

export function toTraceInputs(value: unknown): TraceInput[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((entry) => entry !== null && typeof entry === 'object')
    .map((entry) => {
      const record = entry as Record<string, unknown>;
      return {
        seq: typeof record.seq === 'number' ? record.seq : 0,
        at: typeof record.at === 'number' ? record.at : 0,
        type: typeof record.type === 'string' ? record.type : '',
      };
    });
}

/** Normalize an in-page DevSession into the trace payload session with caps applied. */
export function summarizeSessionForTrace(raw: unknown): { session: TraceSession; truncated: boolean } {
  const record = asRecord(raw);
  const meta = asRecord(record.meta);
  const clock = asRecord(record.clock);
  const anchors = capCount(record.eventAnchors, TRACE_ANCHORS_CAP);
  const checkpoints = capCount(record.checkpoints, TRACE_CHECKPOINTS_CAP);
  const envFrames = capCount(record.envFrames, TRACE_ENV_FRAMES_CAP);
  const inputs = capCount(record.inputs, TRACE_INPUTS_CAP);
  const logs = capCount(record.logs, TRACE_LOGS_CAP);
  const truncated = anchors.truncated || checkpoints.truncated || envFrames.truncated || inputs.truncated || logs.truncated;
  const session: TraceSession = {
    version: 1,
    meta: {
      ...(typeof meta.startedAt === 'number' ? { startedAt: meta.startedAt } : {}),
      ...(typeof meta.endedAt === 'number' ? { endedAt: meta.endedAt } : {}),
    },
    clock: { ...(typeof clock.origin === 'number' ? { origin: clock.origin } : {}) },
    anchors: toTraceAnchors(anchors.items),
    checkpoints: toTraceCheckpoints(checkpoints.items),
    inputs: toTraceInputs(inputs.items),
    envFrames: envFrames.items,
    logs: logs.items,
    ...(truncated ? { truncated: true } : {}),
  };
  return { session, truncated };
}

export interface AlignedFrame {
  index: number;
  /** Absolute epoch ms (screencast frames carry epoch timestamps natively). */
  at: number;
  /** Relative-to-origin coverage interval start (inclusive, ms). */
  fromRel: number;
  /** Relative-to-origin coverage interval end (exclusive, ms; last frame → +Infinity). */
  toRel: number;
  anchorCount: number;
  anchorSeqs: number[];
}

export interface AlignedAnchor {
  seq: number;
  /** Index into the input frames array when the anchor falls inside a frame's coverage; null = 无帧. */
  frameIndex: number | null;
}

/**
 * Align screencast frames (epoch ms) with session event anchors (relative ms
 * from session start): anchor absolute time = origin + anchor.at; each frame
 * covers [at, nextAt). Every anchor lands in exactly one interval or none
 * (before the first frame / after the last one — honestly 无帧).
 */
export function alignFramesToAnchors(
  frames: ReadonlyArray<{ at: number }>,
  anchors: ReadonlyArray<{ seq: number; at: number }>,
  origin: number,
): { frames: AlignedFrame[]; anchors: AlignedAnchor[] } {
  const alignedFrames: AlignedFrame[] = frames.map((frame, index) => ({
    index,
    at: frame.at,
    fromRel: frame.at - origin,
    toRel: index + 1 < frames.length ? frames[index + 1]!.at - origin : Number.POSITIVE_INFINITY,
    anchorCount: 0,
    anchorSeqs: [],
  }));
  const alignedAnchors: AlignedAnchor[] = anchors.map((anchor) => {
    const abs = origin + anchor.at;
    const hit = alignedFrames.find((frame, index) => frame.at <= abs && (index + 1 >= alignedFrames.length || abs < alignedFrames[index + 1]!.at));
    if (!hit) return { seq: anchor.seq, frameIndex: null };
    hit.anchorCount += 1;
    hit.anchorSeqs.push(anchor.seq);
    return { seq: anchor.seq, frameIndex: hit.index };
  });
  return { frames: alignedFrames, anchors: alignedAnchors };
}

export interface CheckpointTransition {
  fromStep: number;
  toStep: number;
  changes: Array<{ path: string; kind: 'added' | 'removed' | 'changed' }>;
}

/**
 * Adjacent-checkpoint path-hash diff (checkpoint density is every 5 automation
 * steps per the recorder contract — steps without checkpoints show the honest
 * empty state, see the trace panel disclosure).
 */
export function diffAdjacentCheckpoints(checkpoints: ReadonlyArray<TraceCheckpoint>): CheckpointTransition[] {
  const transitions: CheckpointTransition[] = [];
  for (let i = 1; i < checkpoints.length; i++) {
    const prev = checkpoints[i - 1]!.pathHashes ?? {};
    const next = checkpoints[i]!.pathHashes ?? {};
    const changes: CheckpointTransition['changes'] = [];
    for (const path of Object.keys(next)) {
      if (!(path in prev)) changes.push({ path, kind: 'added' });
      else if (prev[path] !== next[path]) changes.push({ path, kind: 'changed' });
    }
    for (const path of Object.keys(prev)) {
      if (!(path in next)) changes.push({ path, kind: 'removed' });
    }
    transitions.push({ fromStep: checkpoints[i - 1]!.step, toStep: checkpoints[i]!.step, changes });
  }
  return transitions;
}

/** Nearest anchor by relative time (for step→anchor divergence highlighting). */
export function nearestAnchorSeq(anchors: ReadonlyArray<{ seq: number; at: number }>, atMs: number): number | null {
  let best: { seq: number; delta: number } | null = null;
  for (const anchor of anchors) {
    const delta = Math.abs(anchor.at - atMs);
    if (!best || delta < best.delta) best = { seq: anchor.seq, delta };
  }
  return best ? best.seq : null;
}
