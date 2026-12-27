/**
 * FW-9 (plan 2026-12-28-fw9-commit-profile-why-verdict-plan): commit-sample
 * capture channel — a capture-style FRAME channel (tag `diag:commit`, `diag:cdp`
 * precedent), NOT a session-events kind. Host pages install the bridge under
 * DEV (playground page-level install module precedent:
 * convergence-profile-install.ts) and forward their `<Profiler onRender>`
 * samples into it. Module-level singleton by design: one commit channel per
 * host page session, mirroring the controller window-flag discipline.
 *
 * P8 caliber obligation: `actualDurationMs` is React `<Profiler>`
 * `actualDuration` — the commit render time of the committed subtree, NOT the
 * scheduling wait. Every sample carries the caliber annotation verbatim.
 */

export const COMMIT_FRAME_TAG = 'diag:commit';

export const COMMIT_DURATION_CALIBER = 'commit-render-time';

export const P8_DURATION_CALIBER_NOTE =
  'actualDurationMs = React <Profiler> actualDuration: commit render time of the committed subtree, NOT scheduling wait (P8 caliber)';

export type CommitPhase = 'mount' | 'update' | 'nested-update';

export interface CommitSample {
  commitId: string;
  actualDurationMs: number;
  phase: CommitPhase;
  timestamp: number;
  /** P8 caliber annotation, always set — never fabricate a sample without it. */
  durationCaliber: typeof COMMIT_DURATION_CALIBER;
  durationCaliberNote: string;
}

export interface CommitFrameCapture {
  tag: typeof COMMIT_FRAME_TAG;
  sample: CommitSample;
}

const COMMIT_SAMPLE_RING_CAPACITY = 256;
const COMMIT_PHASES: readonly CommitPhase[] = ['mount', 'update', 'nested-update'];

interface CommitChannelState {
  installed: boolean;
  onSample: ((sample: CommitSample) => void) | null;
  ring: CommitSample[];
  frames: CommitFrameCapture[];
  dropped: number;
  seq: number;
}

let channel: CommitChannelState = {
  installed: false,
  onSample: null,
  ring: [],
  frames: [],
  dropped: 0,
  seq: 0,
};

function resetChannel(): void {
  channel = { installed: false, onSample: null, ring: [], frames: [], dropped: 0, seq: 0 };
}

/**
 * Install the commit-sample bridge (one live installation per session; a
 * second install throws — same discipline as the CDP channel registry).
 * Returns the uninstall disposer.
 */
export function installCommitSampleBridge(onSample: (sample: CommitSample) => void): () => void {
  if (channel.installed) {
    throw new Error('[nop-debugger] commit sample bridge already installed');
  }
  if (typeof onSample !== 'function') {
    throw new Error('[nop-debugger] commit sample bridge requires an onSample callback');
  }
  resetChannel();
  channel.installed = true;
  channel.onSample = onSample;
  return () => {
    if (channel.onSample === onSample) {
      resetChannel();
    }
  };
}

export function isCommitSampleBridgeInstalled(): boolean {
  return channel.installed;
}

/**
 * Record one commit sample. Contract violations (bridge not installed,
 * non-finite/negative duration, unknown phase) are REJECTED — the channel
 * never fabricates or repairs samples. Returns the recorded sample or null.
 */
export function recordCommitSample(input: {
  commitId?: string;
  actualDurationMs: number;
  phase: CommitPhase;
  timestamp?: number;
}): CommitSample | null {
  if (!channel.installed) {
    return null;
  }
  if (
    typeof input.actualDurationMs !== 'number' ||
    !Number.isFinite(input.actualDurationMs) ||
    input.actualDurationMs < 0
  ) {
    return null;
  }
  if (!COMMIT_PHASES.includes(input.phase)) {
    return null;
  }
  const sample: CommitSample = {
    commitId: input.commitId ?? `commit-${++channel.seq}`,
    actualDurationMs: input.actualDurationMs,
    phase: input.phase,
    timestamp: input.timestamp ?? Date.now(),
    durationCaliber: COMMIT_DURATION_CALIBER,
    durationCaliberNote: P8_DURATION_CALIBER_NOTE,
  };
  channel.ring.push(sample);
  if (channel.ring.length > COMMIT_SAMPLE_RING_CAPACITY) {
    channel.ring.shift();
    channel.dropped += 1;
  }
  channel.frames.push({ tag: COMMIT_FRAME_TAG, sample });
  channel.onSample?.(sample);
  return sample;
}

/** Ring snapshot, or undefined when the bridge was never installed (honest degradation — consumers mark disabled). */
export function getCommitSamples(): CommitSample[] | undefined {
  return channel.installed ? [...channel.ring] : undefined;
}

export function collectCommitFrames(): CommitFrameCapture[] {
  return channel.frames.slice();
}

export function resetCommitSampleChannelForTests(): void {
  resetChannel();
}
