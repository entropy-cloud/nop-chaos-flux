import { type TraceSessionFile } from '../../trace.js';
import type { ViewerTrace, ViewerTraceAnchor, ViewerTraceCheckpoint, ViewerTraceInput } from './types.js';

/** Inline light-data caps (WT3 Decision): the report stays self-contained with
 * light trace data; frame images always stay artifacts-relative. */
export const TRACE_INLINE_ANCHOR_CAP = 300;
export const TRACE_INLINE_CHECKPOINT_CAP = 50;
export const TRACE_INLINE_INPUT_CAP = 300;

function toAnchors(value: unknown): ViewerTraceAnchor[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((entry) => entry !== null && typeof entry === 'object')
    .map((entry) => {
      const record = entry as Record<string, unknown>;
      return {
        seq: typeof record.seq === 'number' ? record.seq : 0,
        at: typeof record.at === 'number' ? record.at : 0,
        kind: typeof record.kind === 'string' ? record.kind : '',
        summary: typeof record.summary === 'string' ? record.summary : '',
        kernelEventId: typeof record.kernelEventId === 'number' ? record.kernelEventId : 0,
        ...(typeof record.parentEventId === 'number' ? { parentEventId: record.parentEventId } : {}),
        ...(typeof record.nodeId === 'string' ? { nodeId: record.nodeId } : {}),
        ...(typeof record.actionType === 'string' ? { actionType: record.actionType } : {}),
        ...(typeof record.rendererType === 'string' ? { rendererType: record.rendererType } : {}),
        ...(typeof record.path === 'string' ? { path: record.path } : {}),
      };
    });
}

function toCheckpoints(value: unknown): ViewerTraceCheckpoint[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((entry) => entry !== null && typeof entry === 'object')
    .map((entry) => {
      const record = entry as Record<string, unknown>;
      const checkpoint: ViewerTraceCheckpoint = { step: typeof record.step === 'number' ? record.step : 0 };
      if (typeof record.epoch === 'number') checkpoint.epoch = record.epoch;
      if (record.pathHashes && typeof record.pathHashes === 'object') checkpoint.pathHashes = record.pathHashes as Record<string, string>;
      return checkpoint;
    });
}

function toInputs(value: unknown): ViewerTraceInput[] {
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

/**
 * Project a parsed `<base>.session.json` payload into the inline light trace
 * view. Unknown/absent payload yields null (the spec gets the honest absent
 * note). Frame images are never inlined — only their artifacts file refs.
 */
export function buildTraceView(payload: unknown): ViewerTrace | null {
  if (!payload || typeof payload !== 'object') return null;
  const record = payload as Partial<TraceSessionFile> & Record<string, unknown>;
  const session = (record.session && typeof record.session === 'object' ? record.session : {}) as Record<string, unknown>;
  const meta = (session.meta && typeof session.meta === 'object' ? session.meta : {}) as Record<string, unknown>;
  const clock = (session.clock && typeof session.clock === 'object' ? session.clock : {}) as Record<string, unknown>;
  const anchorsRaw = Array.isArray(session.eventAnchors) ? session.eventAnchors : Array.isArray(session.anchors) ? session.anchors : [];
  const anchors = toAnchors(anchorsRaw);
  const checkpoints = toCheckpoints(session.checkpoints);
  const inputs = toInputs(session.inputs);
  const framesRaw: unknown[] = Array.isArray(record.frames) ? (record.frames as unknown[]) : [];
  const frames = framesRaw
    .filter((entry): entry is Record<string, unknown> => entry !== null && typeof entry === 'object')
    .map((frame) => ({
      file: typeof frame.file === 'string' ? frame.file : '',
      at: typeof frame.at === 'number' ? frame.at : 0,
      ...(frame.kind === 'failure-boundary' ? { kind: 'failure-boundary' as const } : frame.kind === 'screencast' ? { kind: 'screencast' as const } : {}),
    }))
    .filter((frame) => frame.file !== '');
  const inlineTruncated = anchors.length > TRACE_INLINE_ANCHOR_CAP || checkpoints.length > TRACE_INLINE_CHECKPOINT_CAP || inputs.length > TRACE_INLINE_INPUT_CAP;
  return {
    origin: typeof clock.origin === 'number' ? clock.origin : typeof meta.startedAt === 'number' ? meta.startedAt : 0,
    anchors: anchors.slice(0, TRACE_INLINE_ANCHOR_CAP),
    checkpoints: checkpoints.slice(0, TRACE_INLINE_CHECKPOINT_CAP),
    inputs: inputs.slice(0, TRACE_INLINE_INPUT_CAP),
    frames,
    ...(session.truncated === true ? { truncated: true } : {}),
    ...(inlineTruncated ? { inlineTruncated: true } : {}),
    ...(record.framesTruncated === true ? { framesTruncated: true } : {}),
    ...(record.videoTruncated === true ? { videoTruncated: true } : {}),
  };
}
