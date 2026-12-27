import type { DevSession } from './protocol/types.js';
import { createRecorder, type Recorder } from './recorder.js';
import type { ForestSnapshotCollector } from './snapshot-repository.js';
import { createSessionCache, type SessionCache } from './session-cache.js';
import { createIsolatedReplayRegistry, readLocalDevSession, readLocalDiagnosticBundle } from './isolated-replay.js';
import { createVideoRecorder } from './capture/video.js';
import { collectDiagnosticBundle as collectBundleBase } from './diagnostic-bundle.js';
import type { KernelPerfDiagnosticsInput } from './diagnostic-bundle.js';
import type { DiagnosticBundle } from './types.js';
import { buildAiRepairInput as buildAiRepairInputBase } from './ai-repair-input.js';
import { CaptureError } from './capture/screenshot.js';
import type { CdpChannelHook } from './capture/cdp-channel.js';
import { redactData, type NormalizedRedactionOptions } from './redaction.js';
import { getCommitSamples, type CommitSample } from './capture/commit-sample-channel.js';

interface SessionBridgeDeps {
  sessionId: string;
  redaction: NormalizedRedactionOptions;
  store: Parameters<typeof createRecorder>[0]['store'];
  getCollector(): ForestSnapshotCollector | null;
  getRuntime(): unknown;
  /** M7-WI2: present only when gateway diagnostic upload is enabled; late-bound to the gateway api. */
  diagnosticUpload?(): void;
  /** M7-WI2 channel A: current host CDP hook, or null when unregistered. */
  getCdpChannel?: () => CdpChannelHook | null;
  /**
   * FW-13 (scope addendum 2026-12-28): current kernel diagnostic surfaces
   * provider, or undefined when there is no live kernel (gate off / static
   * session) — the bundle then omits the kernelPerf section entirely; when
   * a kernel exists but the formula-eval gate is off, the section reports
   * the explicit "disabled" marker instead.
   */
  getKernelPerf?: () => KernelPerfDiagnosticsInput | undefined;
  /**
   * FW-9: commit-sample provider, or undefined while the commit sample
   * bridge was never installed (the bundle's commitProfile section then
   * reports the explicit disabled marker). Defaults to the module-level
   * `diag:commit` channel singleton.
   */
  getCommitSamples?: () => CommitSample[] | undefined;
}

export function createSessionBridge(deps: SessionBridgeDeps) {
  const replay = createIsolatedReplayRegistry(deps.getRuntime);
  const recorder: Recorder = createRecorder({
    redaction: deps.redaction,
    store: deps.store,
    getCollector: deps.getCollector,
    getClockEvents: () => [],
  });
  const sessionCache: SessionCache = createSessionCache();
  let videoRecorder: ReturnType<typeof createVideoRecorder> | null = null;

  return {
    recordAction(outcome: never): void {
      recorder.recordAction(outcome);
    },
    recordApiFrame(frame: { requestKey: string; api: unknown; response: unknown; status: number }): void {
      recorder.recordApiFrame(frame);
    },
    recordDispatch(action: unknown, ctx?: unknown): void {
      if (!recorder.isRecording()) return;
      recorder.recordAction({
        action,
        status: 'success',
        durationMs: 0,
        event: (ctx as { replayInput?: { event?: { type: string; payload: Record<string, unknown> } } } | undefined)?.replayInput?.event,
      } as never);
      // deterministic capture: each dispatched input settles (awaited) before the next
      // recordDispatch, so the state here reflects writes 1..N-1 — checkpoint step N-1
      const stepForCapture = recorder.currentSeq() - 1;
      if (stepForCapture > 0 && stepForCapture % 5 === 0) {
        recorder.captureCheckpointAt(stepForCapture);
      }
    },
    startRecording(): void {
      recorder.start();
    },
    async stopRecording(): Promise<DevSession> {
      const session = recorder.stop();
      await sessionCache.put(`session-${session.meta.startedAt}`, session);
      return session;
    },
    registerReplayTarget: replay.register,
    async replaySession(session: DevSession, targetId?: string) {
      return replay.replay(readLocalDevSession(session), targetId);
    },
    recordVideo(options?: { fps?: number }): void {
      videoRecorder = createVideoRecorder(options?.fps ?? 5);
    },
    async collectDiagnosticBundle(session: DevSession): Promise<unknown> {
      const cdpHook = deps.getCdpChannel?.() ?? null;
      const kernelPerf = deps.getKernelPerf?.();
      const commitSamples = deps.getCommitSamples?.() ?? getCommitSamples();
      const bundle = await collectBundleBase({
        sessionId: deps.sessionId,
        store: deps.store,
        collector: deps.getCollector(),
        buildSession: () => session,
        screenshotTagRefs: () => [],
        redact: (value) => redactData(value, deps.redaction),
        ...(cdpHook ? { cdpCapture: cdpHook } : {}),
        ...(kernelPerf ? { kernelPerf } : {}),
        ...(commitSamples ? { commitSamples } : {}),
      });
      deps.diagnosticUpload?.();
      return bundle;
    },
    async replayDiagnosticBundle(bundle: DiagnosticBundle, targetId?: string) {
      return replay.replay(readLocalDiagnosticBundle(bundle).session, targetId);
    },
    buildAiRepairInput(input: never): unknown {
      return buildAiRepairInputBase(input as never);
    },
    isVideoRecording(): boolean {
      return videoRecorder !== null;
    },
    addVideoFrame(bytesBase64: string): void {
      videoRecorder?.addFrame(bytesBase64);
    },
    async stopRecordingVideo(): Promise<{ mode: string; bytesBase64: string; byteLength: number; frameCount: number }> {
      if (!videoRecorder) {
        throw new CaptureError('recording-not-started', 'recordVideo() must be called first');
      }
      const recording = await videoRecorder.stop();
      videoRecorder = null;
      return {
        mode: recording.mode,
        bytesBase64: recording.bytesBase64,
        byteLength: recording.bytesBase64.length,
        frameCount: recording.frameCount,
      };
    },
  };
}
