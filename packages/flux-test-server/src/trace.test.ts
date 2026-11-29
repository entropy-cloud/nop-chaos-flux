import { describe, expect, it } from 'vitest';
import {
  alignFramesToAnchors,
  diffAdjacentCheckpoints,
  nearestAnchorSeq,
  summarizeSessionForTrace,
  TRACE_ANCHORS_CAP,
  TRACE_CHECKPOINTS_CAP,
  TRACE_FRAME_DECODE_CAP,
} from './trace.js';

function anchor(seq: number, at: number): { seq: number; at: number; kind: string; summary: string; kernelEventId: number } {
  return { seq, at, kind: 'action', summary: `e${seq}`, kernelEventId: seq };
}

describe('summarizeSessionForTrace (WT3 落盘口径 caps Decision)', () => {
  it('passes a small session through with the baseline fields intact', () => {
    const raw = {
      version: 1,
      meta: { startedAt: 1000, endedAt: 2000 },
      clock: { origin: 1000, events: [] },
      inputs: [{ seq: 1, at: 5, type: 'click' }],
      envFrames: [],
      checkpoints: [{ step: 5, epoch: 3, revisions: {}, pathHashes: { 'page::form.total': 'abc' } }],
      logs: [],
      eventAnchors: [anchor(1, 12)],
    };
    const { session, truncated } = summarizeSessionForTrace(raw);
    expect(truncated).toBe(false);
    expect(session.truncated).toBeUndefined();
    expect(session.clock.origin).toBe(1000);
    expect(session.anchors).toEqual([anchor(1, 12)]);
    expect(session.checkpoints[0]).toEqual({ step: 5, epoch: 3, revisions: {}, pathHashes: { 'page::form.total': 'abc' } });
    expect(session.inputs).toEqual([{ seq: 1, at: 5, type: 'click' }]);
  });

  it('caps every collection at the Decision numbers and marks truncated honestly', () => {
    const anchors = Array.from({ length: TRACE_ANCHORS_CAP + 1 }, (_, i) => anchor(i + 1, i));
    const checkpoints = Array.from({ length: TRACE_CHECKPOINTS_CAP + 1 }, (_, i) => ({ step: i + 1, pathHashes: {} }));
    const raw = { meta: {}, clock: {}, inputs: [], envFrames: Array.from({ length: 51 }, () => ({})), logs: Array.from({ length: 101 }, () => ({})), checkpoints, eventAnchors: anchors };
    const { session, truncated } = summarizeSessionForTrace(raw);
    expect(truncated).toBe(true);
    expect(session.truncated).toBe(true);
    expect(session.anchors).toHaveLength(TRACE_ANCHORS_CAP);
    expect(session.checkpoints).toHaveLength(TRACE_CHECKPOINTS_CAP);
    expect(session.envFrames).toHaveLength(50);
    expect(session.logs).toHaveLength(100);
  });

  it('degrades non-object payloads to an honest empty session', () => {
    const { session } = summarizeSessionForTrace(null);
    expect(session.anchors).toEqual([]);
    expect(session.anchors).toHaveLength(0);
    expect(session.clock.origin).toBeUndefined();
  });
});

describe('alignFramesToAnchors (WT3 帧↔锚对齐 Decision)', () => {
  it('converts the anchor baseline via origin and hits the covering frame', () => {
    // frames at absolute 2000/3000; origin 1000 → anchor at 1200 falls in frame 0
    const result = alignFramesToAnchors([{ at: 2000 }, { at: 3000 }], [anchor(1, 1200), anchor(2, 1250), anchor(3, 3500)], 1000);
    expect(result.frames[0]).toMatchObject({ index: 0, at: 2000, fromRel: 1000, toRel: 2000, anchorCount: 2 });
    expect(result.frames[0].anchorSeqs).toEqual([1, 2]);
    // the last frame covers to infinity → anchor 3 (abs 4500) lands there
    expect(result.frames[1].anchorCount).toBe(1);
    expect(result.anchors.map((a) => a.frameIndex)).toEqual([0, 0, 1]);
    expect(result.anchors[2]).toEqual({ seq: 3, frameIndex: 1 });
  });

  it('marks anchors before the first frame as 无帧 (honest), later anchors hit the infinite tail', () => {
    const result = alignFramesToAnchors([{ at: 5000 }], [anchor(1, 100), anchor(2, 4200)], 1000);
    expect(result.anchors[0]).toEqual({ seq: 1, frameIndex: null });
    expect(result.anchors[1]).toEqual({ seq: 2, frameIndex: 0 });
    expect(result.frames[0].anchorCount).toBe(1);
    expect(result.frames[0].toRel).toBe(Number.POSITIVE_INFINITY);
  });

  it('handles empty frames and empty anchors without breaking (compat)', () => {
    expect(alignFramesToAnchors([], [anchor(1, 5)], 1000).anchors[0].frameIndex).toBeNull();
    expect(alignFramesToAnchors([{ at: 100 }], [], 0).anchors).toEqual([]);
  });
});

describe('diffAdjacentCheckpoints (相邻 checkpoint 口径)', () => {
  it('diffs path hashes between adjacent checkpoints with added/removed/changed kinds', () => {
    const transitions = diffAdjacentCheckpoints([
      { step: 5, pathHashes: { 'page::a': 'h1', 'page::b': 'h2' } },
      { step: 10, pathHashes: { 'page::a': 'h1x', 'page::c': 'h3' } },
    ]);
    expect(transitions).toEqual([
      {
        fromStep: 5,
        toStep: 10,
        changes: [
          { path: 'page::a', kind: 'changed' },
          { path: 'page::c', kind: 'added' },
          { path: 'page::b', kind: 'removed' },
        ],
      },
    ]);
  });

  it('yields an empty transition list without checkpoints (密度空态事实)', () => {
    expect(diffAdjacentCheckpoints([])).toEqual([]);
    expect(diffAdjacentCheckpoints([{ step: 5 }])).toEqual([]);
  });
});

describe('nearestAnchorSeq (步→锚映射)', () => {
  it('picks the closest anchor by relative time', () => {
    const anchors = [anchor(1, 100), anchor(2, 400), anchor(3, 900)];
    expect(nearestAnchorSeq(anchors, 380)).toBe(2);
    expect(nearestAnchorSeq(anchors, 850)).toBe(3);
  });
  it('returns null without anchors', () => {
    expect(nearestAnchorSeq([], 5)).toBeNull();
  });
});

describe('trace frame decode cap constant (Decision 数值)', () => {
  it('stays at the registered Decision value', () => {
    expect(TRACE_FRAME_DECODE_CAP).toBe(200);
  });
});
