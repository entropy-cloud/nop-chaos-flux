import { runInNewContext } from 'node:vm';
import { expect, it, vi } from 'vitest';
import { replayCaptureExpression } from './spec-replay.js';

it('failed-spec browser handoff stops the local recorder without replay, dispatch or diagnostic upload', async () => {
  const marker = 'private-runner-fixture';
  const session = { eventAnchors: [{ summary: marker }], inputs: [{ payload: marker }] };
  const stopRecording = vi.fn(async () => session);
  const replaySession = vi.fn(async () => ({ steps: 1 }));
  const dispatch = vi.fn();
  const collectDiagnosticBundle = vi.fn();
  const api = { stopRecording, replaySession, dispatch, collectDiagnosticBundle };
  const local = await runInNewContext(replayCaptureExpression(), { window: { __NOP_DEBUGGER_API__: api } });
  expect(stopRecording).toHaveBeenCalledOnce();
  expect(local).toMatchObject({ replay: { steps: 0, divergences: [], anchors: 1 }, session });
  expect(replaySession).not.toHaveBeenCalled();
  expect(dispatch).not.toHaveBeenCalled();
  expect(collectDiagnosticBundle).not.toHaveBeenCalled();
});
