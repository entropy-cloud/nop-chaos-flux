import { describe, expect, it } from 'vitest';
import { buildTraceView, TRACE_INLINE_ANCHOR_CAP, TRACE_INLINE_CHECKPOINT_CAP, TRACE_INLINE_INPUT_CAP } from './trace-view.js';

function payloadWith(overrides: { session?: Record<string, unknown>; frames?: unknown[]; framesTruncated?: boolean; videoTruncated?: boolean } = {}): unknown {
  return {
    version: 1,
    redaction: 'in-page',
    session: {
      meta: { startedAt: 1000 },
      clock: { origin: 1000 },
      eventAnchors: [{ seq: 1, at: 10, kind: 'action', summary: 'a', kernelEventId: 1 }],
      checkpoints: [{ step: 5, pathHashes: { 'page::a': 'h' } }],
      inputs: [{ seq: 1, at: 10, type: 'click' }],
      envFrames: [],
      logs: [],
      ...overrides.session,
    },
    frames: [{ file: 'a.frame-0.jpeg', at: 1200, kind: 'screencast' }, { file: 'a.failed.png', at: 3000, kind: 'failure-boundary' }],
    ...overrides,
  };
}

describe('buildTraceView (WT3 轻数据内联 caps Decision)', () => {
  it('projects the payload into the light view with origin and frame refs', () => {
    const view = buildTraceView(payloadWith({}));
    expect(view).not.toBeNull();
    expect(view!.origin).toBe(1000);
    expect(view!.anchors).toHaveLength(1);
    expect(view!.anchors[0]).toMatchObject({ seq: 1, kind: 'action' });
    expect(view!.checkpoints[0]).toMatchObject({ step: 5 });
    expect(view!.inputs[0]).toMatchObject({ type: 'click' });
    expect(view!.frames).toEqual([
      { file: 'a.frame-0.jpeg', at: 1200, kind: 'screencast' },
      { file: 'a.failed.png', at: 3000, kind: 'failure-boundary' },
    ]);
    expect(view!.truncated).toBeUndefined();
    expect(view!.inlineTruncated).toBeUndefined();
  });

  it('marks inline caps honestly (超限 truncated 判别)', () => {
    const anchors = Array.from({ length: TRACE_INLINE_ANCHOR_CAP + 1 }, (_, i) => ({ seq: i + 1, at: i, kind: 'action', summary: 'e', kernelEventId: i + 1 }));
    const checkpoints = Array.from({ length: TRACE_INLINE_CHECKPOINT_CAP + 1 }, (_, i) => ({ step: i + 1, pathHashes: {} }));
    const inputs = Array.from({ length: TRACE_INLINE_INPUT_CAP + 1 }, (_, i) => ({ seq: i + 1, at: i, type: 'click' }));
    const view = buildTraceView(payloadWith({ session: { eventAnchors: anchors, checkpoints, inputs } }))!;
    expect(view.inlineTruncated).toBe(true);
    expect(view.anchors).toHaveLength(TRACE_INLINE_ANCHOR_CAP);
    expect(view.checkpoints).toHaveLength(TRACE_INLINE_CHECKPOINT_CAP);
    expect(view.inputs).toHaveLength(TRACE_INLINE_INPUT_CAP);
  });

  it('propagates runner-side truncation markers', () => {
    const view = buildTraceView(payloadWith({ session: { truncated: true }, framesTruncated: true, videoTruncated: true }))!;
    expect(view.truncated).toBe(true);
    expect(view.framesTruncated).toBe(true);
    expect(view.videoTruncated).toBe(true);
  });

  it('falls back to meta.startedAt when clock.origin is absent and returns null on junk', () => {
    const payload = payloadWith({}) as { session: Record<string, unknown> };
    delete payload.session.clock;
    expect(buildTraceView(payload)!.origin).toBe(1000);
    expect(buildTraceView(null)).toBeNull();
    expect(buildTraceView('junk')).toBeNull();
  });
});
