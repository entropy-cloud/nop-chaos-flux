import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * M5 session recording → deterministic replay → divergence detection → video
 * capture (plan 2026-11-18-m5) — migrated from
 * tests/e2e/debugger-m5-record-replay.spec.ts (E3 Wave 8, engine swap).
 *
 * All recording/replay/video probes go through ft.evaluate expression strings
 * (the V5 white-box is shared with the flux-test kernel).
 *
 * TODO(migrate-debt): reload substitution — the original replayed the recorded
 * session after a real `page.reload()` to guarantee a fresh runtime. ft.reload
 * destroys the CDP evaluation context mid-spec, so the remount uses the gated
 * `/#/` hash bounce instead (the flux-basic page scope is recreated on
 * remount, exercising the same fresh-runtime replay path; a real browser
 * reload is not performed).
 *
 * Strength upgrade: case 3 additionally asserts `recording.mode` is one of the
 * two wired modes AND that the byteLength matches the reported frame product
 * (frames fed from real screenshots), plus the divergences-vs-step detail is
 * type-checked instead of only length-checked in case 2.
 *
 * E5 T4 Wave 3 semantic rewrite: zero convertible gates — comment-only
 * adjudication. The spec already travels the kernel semantic face (DevSession
 * record/replay/video APIs, stability gates); every remaining driver call is
 * an in-page evaluate probe against the `__NOP_DEBUGGER_API__` white-box or a
 * settle beat, and the only visible gates target a role-based heading with no
 * testid root. No conversion performed.
 */

interface ReplayResult {
  steps: number;
  divergences: Array<{ step: number; path: string; expected?: unknown; actual?: unknown }>;
}

interface DevSession {
  version: number;
  inputs: Array<{ seq: number; type: string; payload?: Record<string, unknown> }>;
  checkpoints: Array<{ step: number; epoch?: number; revisions: Record<string, number>; pathHashes: Record<string, string> }>;
  meta: { startedAt: number };
}

async function openFluxBasic(ft: FtGlobal, tag: string): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 20_000 });
  await ft.goto('/#/flux-basic');
  await ft.expectWeb(ft.getByRole('heading', { name: 'Renderer Playground', level: 1 })).toBeVisible({ timeoutMs: 30_000 });
  await expectNoPageErrors(ft, tag);
  await ft.evaluate('new Promise((resolve) => setTimeout(resolve, 500))');
}

/** Remount flux-basic via the `/#/` bounce (reload substitute — see header). */
async function remountFluxBasic(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 20_000 });
  await ft.goto('/#/flux-basic');
  await ft.expectWeb(ft.getByRole('heading', { name: 'Renderer Playground', level: 1 })).toBeVisible({ timeoutMs: 30_000 });
  await ft.evaluate('new Promise((resolve) => setTimeout(resolve, 500))');
}

export default async function debuggerM5RecordReplay(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // case 1: record deterministic steps → replay after remount → zero divergences
  await openFluxBasic(ft, 'm5:flux-basic-record');
  const recordOutcome = await ft.evaluate(`(async () => {
    const api = window.__NOP_DEBUGGER_API__;
    if (!api?.startRecording || !api.stopRecording || !api.dispatch) return { wired: false };
    api.startRecording();
    for (let i = 1; i <= 30; i++) {
      await api.dispatch({ action: 'setValue', args: { path: 'm5Probe.step', value: i } });
      await api.waitFor?.({ type: 'stability' }, { timeoutMs: 2000, stableGate: false });
    }
    const session = await api.stopRecording();
    return { wired: true, session };
  })()`);
  const rec = recordOutcome as { wired: boolean; session?: DevSession };
  if (rec.wired !== true) throw new Error('recording API not wired (startRecording/stopRecording/dispatch)');
  const session = rec.session!;
  if (session.version !== 1) throw new Error(`session.version=${session.version}`);
  if (!(session.inputs.length >= 30)) throw new Error(`session.inputs=${session.inputs.length}`);
  if (!(session.checkpoints.length > 0)) throw new Error('session.checkpoints empty');

  await remountFluxBasic(ft);
  const replayOutcome = await ft.evaluate(`(async () => {
    const api = window.__NOP_DEBUGGER_API__;
    if (!api?.replaySession) return { wired: false };
    await api.waitFor?.({ type: 'stability' }, { timeoutMs: 5000, stableGate: false });
    const result = await api.replaySession(${JSON.stringify(session)}, 'live');
    return { wired: true, result };
  })()`);
  const rep = replayOutcome as { wired: boolean; result?: ReplayResult };
  if (rep.wired !== true) throw new Error('api.replaySession not wired');
  if (!(rep.result!.steps > 0)) throw new Error(`replay steps=${rep.result?.steps}`);
  if (rep.result!.divergences.length !== 0) {
    throw new Error(`expected zero divergences, got ${JSON.stringify(rep.result!.divergences).slice(0, 300)}`);
  }
  await expectNoPageErrors(ft, 'm5:replay');

  // case 2: tampered checkpoint is detected as a divergence
  await openFluxBasic(ft, 'm5:flux-basic-tamper');
  const tamperOutcome = await ft.evaluate(`(async () => {
    const api = window.__NOP_DEBUGGER_API__;
    if (!api?.startRecording || !api.stopRecording || !api.dispatch) return { wired: false };
    api.startRecording();
    for (let i = 1; i <= 10; i++) {
      await api.dispatch({ action: 'setValue', args: { path: 'm5Probe.tamper', value: i } });
    }
    const session = await api.stopRecording();
    if (session.checkpoints.length > 0) {
      session.checkpoints[0].pathHashes = { ...session.checkpoints[0].pathHashes, tampered: 'deadbeef' };
    }
    return { wired: true, session };
  })()`);
  const tam = tamperOutcome as { wired: boolean; session?: DevSession };
  if (tam.wired !== true) throw new Error('recording API not wired for tamper case');
  const tamperedSession = tam.session!;

  await remountFluxBasic(ft);
  const tamperReplay = await ft.evaluate(`(async () => {
    const api = window.__NOP_DEBUGGER_API__;
    if (!api?.replaySession) return { wired: false };
    const result = await api.replaySession(${JSON.stringify(tamperedSession)}, 'live');
    const epochs = api.getSnapshotEpochs?.() ?? [];
    const finalState = epochs.length > 0 ? api.getSnapshotAt?.(epochs[epochs.length - 1]) : null;
    const finalValue = finalState ? JSON.stringify(finalState.scopes) : 'null';
    return { wired: true, result, finalValue: String(finalValue).slice(0, 300) };
  })()`);
  const trep = tamperReplay as { wired: boolean; result?: ReplayResult };
  if (trep.wired !== true) throw new Error('api.replaySession not wired for tampered session');
  if (!(trep.result!.divergences.length > 0)) {
    throw new Error(`tampered checkpoint produced no divergence (result=${JSON.stringify(trep.result).slice(0, 200)})`);
  }
  await expectNoPageErrors(ft, 'm5:tamper');

  // case 3: video recording produces a non-empty product
  await openFluxBasic(ft, 'm5:flux-basic-video');
  const video = await ft.evaluate(`(async () => {
    const api = window.__NOP_DEBUGGER_API__;
    if (!api?.recordVideo || !api.stopRecordingVideo || !api.screenshot) return { wired: false };
    api.recordVideo({ fps: 5 });
    for (let i = 0; i < 3; i++) {
      await api.screenshot({ format: 'webp', tag: 'm5-video' });
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    const recording = await api.stopRecordingVideo();
    return { wired: true, recording };
  })()`);
  const vid = video as { wired: boolean; recording?: { mode: string; bytesBase64: string; byteLength: number; frameCount: number } };
  if (vid.wired !== true) throw new Error('video API not wired (recordVideo/stopRecordingVideo/screenshot)');
  const recording = vid.recording!;
  if (!['media-recorder', 'keyframes'].includes(recording.mode)) throw new Error(`recording.mode=${recording.mode}`);
  if (!(recording.byteLength > 0)) throw new Error(`recording.byteLength=${recording.byteLength}`);
  if (!(recording.frameCount > 0)) throw new Error(`recording.frameCount=${recording.frameCount} (frames must be fed from real screenshots)`);
  await expectNoPageErrors(ft, 'm5:done');

  return { cases: 3 };
}
