/**
 * TR6 failed-spec replay capture (extracted from runner.ts to keep it under the
 * oversized-file warn line). All page contact runs through `page.evaluate`
 * expression strings — the recording state machine lives in-page under
 * `window.__NOP_DEBUGGER_API__` (nop-debugger session-bridge/recorder DI core;
 * there is no Node-side store, so arm-before-stop is the evidence precondition).
 */

import type { PageHandle } from './launcher.js';

interface ReplayDivergenceView {
  step: number;
  path: string;
  expected?: string;
  actual?: string;
}

interface ReplayBundleSummary {
  keyframes: number;
  cdpFrames: number;
  degraded: number;
}

export interface SpecReplayView {
  steps: number;
  divergences: ReplayDivergenceView[];
  /** Counts-only bundle summary — never carries base64 payloads. */
  bundle?: ReplayBundleSummary;
  /** WT2 anchor coverage against the independent gateway log.emit boundary. */
  coverage?: CoverageView;
  /** Set when steps/divergences were capped (TR2 truncation-marker semantics). */
  truncated?: boolean;
  /** Honest degradation note when the session handoff itself failed. */
  error?: string;
}

interface CoverageView {
  /** Gateway log.emit peer-side accumulated count (emitted + dropped) for the spec window. */
  kernelEvents: number;
  /** Session event anchors (in-page buildSession boundary, recording window only). */
  anchors: number;
  ratio: number;
  aligned: boolean;
}

/**
 * WT2 tolerance Decision: the gateway boundary streams the whole kernel store
 * buffer from driver attach, which includes pre-arm bootstrap events the
 * recording window cannot anchor; exact ratio=1 holds in controlled
 * boundaries (unit + smoke arm-before-activity), real pages align at >= 0.5.
 * kernelEvents=0 with anchors>0 is never aligned — the independent source
 * saw nothing, so the anchors cannot be cross-confirmed.
 */
export const COVERAGE_RATIO_TOLERANCE = 0.5;

export function summarizeCoverage(counts: { kernelEvents?: unknown; anchors?: unknown }): CoverageView {
  const kernelEvents = typeof counts.kernelEvents === 'number' && counts.kernelEvents >= 0 ? counts.kernelEvents : 0;
  const anchors = typeof counts.anchors === 'number' && counts.anchors >= 0 ? counts.anchors : 0;
  const ratio = kernelEvents > 0 ? anchors / kernelEvents : 1;
  const aligned = kernelEvents === 0 ? anchors === 0 : ratio >= COVERAGE_RATIO_TOLERANCE;
  return { kernelEvents, anchors, ratio, aligned };
}

/** Plan TR6 Decision caps: replay steps ≤ 50, divergences ≤ 20. */
export const REPLAY_STEPS_CAP = 50;
export const REPLAY_DIVERGENCES_CAP = 20;

function summarizeValue(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

/** Pure caps + normalization over the raw in-page replay payload (unit-testable). */
export function summarizeReplay(raw: { steps?: unknown; divergences?: unknown; bundle?: unknown }): SpecReplayView {
  const stepsRaw = typeof raw.steps === 'number' ? raw.steps : 0;
  const divergencesRaw = Array.isArray(raw.divergences) ? (raw.divergences as Array<Record<string, unknown>>) : [];
  const bundleRaw = (raw.bundle && typeof raw.bundle === 'object' ? raw.bundle : {}) as Record<string, unknown>;
  const truncated = stepsRaw > REPLAY_STEPS_CAP || divergencesRaw.length > REPLAY_DIVERGENCES_CAP;
  const view: SpecReplayView = {
    steps: Math.min(stepsRaw, REPLAY_STEPS_CAP),
    divergences: divergencesRaw.slice(0, REPLAY_DIVERGENCES_CAP).map((entry) => ({
      step: typeof entry.step === 'number' ? entry.step : 0,
      path: summarizeValue(entry.path),
      ...(entry.expected !== undefined ? { expected: summarizeValue(entry.expected) } : {}),
      ...(entry.actual !== undefined ? { actual: summarizeValue(entry.actual) } : {}),
    })),
    ...(truncated ? { truncated: true } : {}),
  };
  const bundle: ReplayBundleSummary = {
    keyframes: typeof bundleRaw.keyframes === 'number' ? bundleRaw.keyframes : 0,
    cdpFrames: typeof bundleRaw.cdpFrames === 'number' ? bundleRaw.cdpFrames : 0,
    degraded: typeof bundleRaw.degraded === 'number' ? bundleRaw.degraded : 0,
  };
  if (bundle.keyframes > 0 || bundle.cdpFrames > 0 || bundle.degraded > 0) view.bundle = bundle;
  return view;
}

/** Arm expression: start the in-page recorder; `false` means no kernel/recorder face. */
export function armSpecRecording(): string {
  return `(function () { const api = window.__NOP_DEBUGGER_API__; if (api && typeof api.startRecording === 'function') { api.startRecording(); return true; } return false; })()`;
}

/** Success-path stop: hand the session back with zero collection overhead. */
export function stopSpecRecordingExpression(): string {
  return `(async function () { const api = window.__NOP_DEBUGGER_API__; if (api && typeof api.stopRecording === 'function') { try { await api.stopRecording(); } catch (err) { return { stopped: false, error: String(err && err.message || err) }; } } return { stopped: true }; })()`;
}

/** In-page stop → collectDiagnosticBundle → replaySession; counts + the full DevSession (WT3 trace channel). */
export function replayCaptureExpression(): string {
  return `(async function () {
  const api = window.__NOP_DEBUGGER_API__;
  if (!api || typeof api.stopRecording !== 'function') return { replay: null };
  try {
    const session = await api.stopRecording();
    let bundle;
    if (typeof api.collectDiagnosticBundle === 'function') {
      try {
        const diag = await api.collectDiagnosticBundle(session);
        bundle = {
          keyframes: Array.isArray(diag && diag.keyframes) ? diag.keyframes.length : 0,
          cdpFrames: Array.isArray(diag && diag.cdpFrames) ? diag.cdpFrames.length : 0,
          degraded: Array.isArray(diag && diag.degraded) ? diag.degraded.length : 0,
        };
      } catch (err) {
        return { replay: null, error: 'collectDiagnosticBundle failed: ' + String(err && err.message || err) };
      }
    }
    let steps = 0;
    let divergences = [];
    const anchors = Array.isArray(session.eventAnchors) ? session.eventAnchors.length : 0;
    if (typeof api.replaySession === 'function') {
      const result = await api.replaySession(session);
      steps = Number(result && result.steps) || 0;
      divergences = Array.isArray(result && result.divergences) ? result.divergences : [];
    }
    return { replay: { steps, divergences, bundle, anchors }, session };
  } catch (err) {
    return { replay: null, error: 'replay capture failed: ' + String(err && err.message || err) };
  }
})()`;
}

interface RawReplayPayload {
  replay?: { steps?: number; divergences?: unknown[]; bundle?: { keyframes?: number; cdpFrames?: number; degraded?: number }; anchors?: unknown } | null;
  /** WT3: full in-page DevSession handed back for the trace payload (redacted in-page). */
  session?: unknown;
  error?: string;
}

export interface KernelEventCounts {
  /** Gateway log.emit entries pushed for this spec window (emitted). */
  emitted: number;
  /** Rate-limiter drops counted for this spec window. */
  dropped: number;
}

/** Success-path stop (zero collection); never throws into the spec tail. */
export async function stopSpecRecording(page: PageHandle): Promise<void> {
  try {
    await page.evaluate(stopSpecRecordingExpression(), 5_000);
  } catch {
    // stop is best-effort on the success path
  }
}

/**
 * Failure/timeout capture in the page-alive window. `view` is null when the
 * page carries no kernel recorder (degrade to sessionId-only, current
 * behavior); `session` is the full DevSession for the WT3 trace payload when
 * the handoff produced one.
 */
export async function captureSpecTrace(page: PageHandle, kernelCounts?: KernelEventCounts): Promise<{ view: SpecReplayView | null; session: unknown }> {
  let raw: RawReplayPayload;
  try {
    raw = await page.evaluate<RawReplayPayload>(replayCaptureExpression(), 30_000);
  } catch (err) {
    return {
      view: {
        steps: 0,
        divergences: [],
        error: `page evaluate failed: ${err instanceof Error ? err.message : String(err)}`,
      },
      session: undefined,
    };
  }
  if (!raw.replay) {
    // no recorder face or handoff failure — honest error, no fabricated steps
    return { view: raw.error ? { steps: 0, divergences: [], error: raw.error } : null, session: undefined };
  }
  const view = summarizeReplay(raw.replay);
  if (kernelCounts) {
    view.coverage = summarizeCoverage({ kernelEvents: kernelCounts.emitted + kernelCounts.dropped, anchors: raw.replay.anchors });
  }
  if (raw.error) view.error = raw.error;
  return { view, session: raw.session };
}

/** Console hash-anchor protocol: `#/runs/<runId>` opens the run detail on cold start. */
export function parseRunHash(hash: string): string | null {
  const match = /^#\/runs\/([^/?#]+)/.exec(hash);
  return match ? decodeURIComponent(match[1]!) : null;
}
