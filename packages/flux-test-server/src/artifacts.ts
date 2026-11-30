import { writeFileSync } from 'node:fs';
import path from 'node:path';
import type { CdpClient, CdpEvent } from './cdp-client.js';
import { TRACE_FRAME_DECODE_CAP, type TraceFrameRef } from './trace.js';

export type ScreenshotMode = 'off' | 'viewport' | 'fullPage';

interface ConsoleEntry {
  type: string;
  text: string;
  at: number;
}

interface NetworkEntry {
  method: string;
  url: string;
  status: number;
  mime: string;
}

interface VideoFrame {
  bytesBase64: string;
  at: number;
}

export interface UnattributedException {
  message?: string;
  stackDigest?: string;
  at: number;
}

/** Run-relative artifact references persisted on SpecResult. */
export interface SpecArtifacts {
  screenshot?: string;
  console?: string;
  network?: string;
  video?: string;
  /** WT3: failed-spec trace session payload (session + frame index). */
  session?: string;
  /** WT3: decoded screencast frame files (image/jpeg, artifacts-relative). */
  frames?: string[];
  /** WT9: DOM snapshot html files (artifacts-relative, per sampled anchor). */
  domSnapshots?: string[];
  /** WT9: full AXTree json files (same anchor chain as domSnapshots). */
  axTrees?: string[];
  /** WT9: c-tier mutation supplement frames (jpeg, artifacts-relative). */
  mutationFrames?: string[];
  /** WT9: b-tier per-anchor forced frames (jpeg, artifacts-relative). */
  forcedFrames?: string[];
}

export interface SpecCapture {
  /** Sanitized spec base used to build flat artifact filenames. */
  base: string;
  /** Artifact output dir (run dir by default, RunnerOptions.artifactsDir override). */
  dir: string;
  /** True while the current spec window is open (events between open/close are buffered). */
  open: boolean;
  console: ConsoleEntry[];
  network: NetworkEntry[];
  consoleTruncated: boolean;
  networkTruncated: boolean;
  frames: VideoFrame[];
  frameBytes: number;
  videoTruncated: boolean;
  artifacts: SpecArtifacts;
}

// Caps keep bounded memory/disk on long designer specs (Network.responseReceived
// fires per asset/xhr; unbounded buffers would balloon a 300s spec run).
const CONSOLE_CAP = 500;
const NETWORK_CAP = 500;
const UNATTRIBUTED_CAP = 50;
const VIDEO_MAX_FRAMES = 600;
/** Screencast thinning: keep every Nth frame (Page.startScreencast everyNthFrame). */
const VIDEO_EVERY_NTH_FRAME = 4;
/** Short CDP timeout for the failure screenshot so a hung compositor cannot
 * stall the failure path. */
const SCREENSHOT_TIMEOUT_MS = 2_500;

function sanitizeSpecBase(specName: string): string {
  return (specName.replace(/\.flux-spec\.ts$/, '') || 'spec').replace(/[^A-Za-z0-9._-]+/g, '-');
}

export function createSpecCapture(specName: string, dir: string): SpecCapture {
  return {
    base: sanitizeSpecBase(specName),
    dir,
    open: false,
    console: [],
    network: [],
    consoleTruncated: false,
    networkTruncated: false,
    frames: [],
    frameBytes: 0,
    videoTruncated: false,
    artifacts: {},
  };
}

/** Stable short digest of an exception stack (djb2 hex) — full stacks stay on the spec error. */
function stackDigest(stack: string): string {
  let hash = 5381;
  for (let i = 0; i < stack.length; i++) {
    hash = ((hash << 5) + hash + stack.charCodeAt(i)) | 0;
  }
  return (hash >>> 0).toString(16);
}

function summarizeConsoleArgs(args: unknown): string {
  if (!Array.isArray(args)) return '';
  return args
    .map((arg) => {
      const value = (arg as { value?: unknown; description?: string } | undefined)?.value;
      if (value !== undefined) {
        try {
          return typeof value === 'string' ? value : JSON.stringify(value) ?? String(value);
        } catch {
          return String(value);
        }
      }
      return (arg as { description?: string } | undefined)?.description ?? '';
    })
    .join(' ')
    .slice(0, 500);
}

function toExceptionEntry(event: CdpEvent): UnattributedException {
  const details = (event.params ?? {}).exceptionDetails as
    | { text?: unknown; exception?: { description?: unknown; value?: unknown }; stackTrace?: { callFrames?: unknown[] } }
    | undefined;
  const description = details?.exception?.description;
  const message = typeof description === 'string' && description
    ? description
    : typeof details?.exception?.value === 'string' && details.exception.value
      ? details.exception.value
      : typeof details?.text === 'string'
        ? details.text
        : 'unknown exception';
  const entry: UnattributedException = { at: Date.now() };
  if (message) entry.message = message.slice(0, 500);
  const frames = details?.stackTrace?.callFrames;
  if (Array.isArray(frames) && frames.length > 0) {
    entry.stackDigest = stackDigest(JSON.stringify(frames));
  }
  return entry;
}

interface PageLike {
  screenshot(options?: { fullPage?: boolean; timeoutMs?: number }): Promise<Buffer>;
}

interface CaptureWiringOptions {
  screenshot: ScreenshotMode;
  video: boolean;
  unattributed: UnattributedException[];
  /** WT9: screencast-frame arrival tap (mutation correlation, runner-epoch). */
  onScreencastFrame?: () => void;
}

/**
 * Per-spec CDP capture: enable Runtime/Network on the page session, buffer
 * console/network frames while the spec window is open, collect screencast
 * keyframes when video is on, and route exceptions arriving after the window
 * closed into the run-level unattributed list. Returns a dispose fn that must
 * be called when the page closes (prevents cross-spec handler accumulation).
 */
export function wireSpecCapture(client: CdpClient, sessionId: string, capture: SpecCapture, options: CaptureWiringOptions): () => void {
  const offs: Array<() => void> = [];
  const isCurrent = (event: CdpEvent): boolean => event.sessionId === sessionId;

  offs.push(
    client.on('Runtime.consoleAPICalled', (event) => {
      if (!isCurrent(event) || !capture.open) return;
      if (capture.console.length >= CONSOLE_CAP) {
        capture.consoleTruncated = true;
        return;
      }
      const params = event.params as { type?: unknown; args?: unknown };
      capture.console.push({
        type: typeof params.type === 'string' ? params.type : 'unknown',
        text: summarizeConsoleArgs(params.args),
        at: Date.now(),
      });
    }),
    client.on('Network.responseReceived', (event) => {
      if (!isCurrent(event) || !capture.open) return;
      if (capture.network.length >= NETWORK_CAP) {
        capture.networkTruncated = true;
        return;
      }
      const params = event.params as { response?: Record<string, unknown>; request?: { method?: unknown } } | undefined;
      const response = params?.response ?? {};
      capture.network.push({
        method: typeof params?.request?.method === 'string' ? params.request.method : '',
        url: typeof response.url === 'string' ? response.url : '',
        status: typeof response.status === 'number' ? response.status : 0,
        mime: typeof response.mimeType === 'string' ? response.mimeType : '',
      });
    }),
    client.on('Runtime.exceptionThrown', (event) => {
      // Window closed (late settle / inter-spec gap) → run-level unattributed
      // exception, mirroring Playwright's global error collection. Exceptions
      // inside the open window surface through the spec error itself.
      if (!isCurrent(event) || capture.open) return;
      if (options.unattributed.length < UNATTRIBUTED_CAP) {
        options.unattributed.push(toExceptionEntry(event));
      }
    }),
  );

  if (options.video) {
    offs.push(
      client.on('Page.screencastFrame', (event) => {
        if (!isCurrent(event)) return;
        options.onScreencastFrame?.();
        const data = typeof event.params.data === 'string' ? event.params.data : '';
        if (data && capture.frames.length < VIDEO_MAX_FRAMES && capture.frameBytes < 32 * 1024 * 1024) {
          capture.frames.push({ bytesBase64: data, at: Date.now() });
          capture.frameBytes += data.length;
        } else if (data) {
          capture.videoTruncated = true;
        }
        const frameSessionId = typeof event.params.sessionId === 'string' ? event.params.sessionId : undefined;
        void client.send('Page.screencastFrameAck', frameSessionId ? { sessionId: frameSessionId } : {}, sessionId).catch(() => {
          // ack failures must never break the spec
        });
      }),
    );
    void client.send('Page.startScreencast', { everyNthFrame: VIDEO_EVERY_NTH_FRAME }, sessionId).catch(() => {
      // video is best-effort; a failed start leaves artifacts.video absent
    });
  }

  void client.send('Runtime.enable', {}, sessionId).catch(() => {
    // capture channels are best-effort diagnostics
  });
  void client.send('Network.enable', {}, sessionId).catch(() => {
    // capture channels are best-effort diagnostics
  });

  return () => {
    for (const off of offs.splice(0)) off();
    if (options.video) {
      void client.send('Page.stopScreencast', {}, sessionId).catch(() => {
        // page/session may already be gone
      });
    }
  };
}

/**
 * Close out a spec's capture: on failure write the screenshot (page is still
 * open here — call before page.close), console/network records, and (video on)
 * the keyframe record. Failed specs additionally decode screencast frames into
 * `artifacts/<base>.frame-<n>.jpeg` files (WT3 frame-disk chain) and register
 * the failure screenshot as a failure-boundary frame. Returns the frame index
 * consumed by the trace session payload. Every write degrades to a skip on
 * error so artifact collection never changes the spec verdict.
 */
export async function finalizeSpecCapture(
  capture: SpecCapture,
  page: PageLike,
  options: { screenshot: ScreenshotMode; video: boolean; failed: boolean },
): Promise<{ frameIndex: TraceFrameRef[]; framesTruncated: boolean }> {
  const frameIndex: TraceFrameRef[] = [];
  if (options.failed && options.screenshot !== 'off') {
    try {
      const png = await page.screenshot({ fullPage: options.screenshot === 'fullPage', timeoutMs: SCREENSHOT_TIMEOUT_MS });
      if (png.length > 0) {
        const name = `${capture.base}.failed.png`;
        writeFileSync(path.join(capture.dir, name), png);
        capture.artifacts.screenshot = name;
        // WT3 boundary-frame channel Decision: the runner-side failure
        // captureScreenshot doubles as the failure-boundary frame (zero extra
        // page round-trip); discriminated in the frame index via kind.
        frameIndex.push({ file: name, at: Date.now(), kind: 'failure-boundary' });
      }
    } catch {
      // page already crashed / CDP gone — screenshot absent, verdict untouched
    }
  }
  if (options.failed && capture.console.length > 0) {
    try {
      const name = `${capture.base}.console.json`;
      writeFileSync(path.join(capture.dir, name), JSON.stringify({ entries: capture.console, truncated: capture.consoleTruncated }, null, 2));
      capture.artifacts.console = name;
    } catch {
      // best-effort
    }
  }
  if (options.failed && capture.network.length > 0) {
    try {
      const name = `${capture.base}.network.json`;
      writeFileSync(path.join(capture.dir, name), JSON.stringify({ entries: capture.network, truncated: capture.networkTruncated }, null, 2));
      capture.artifacts.network = name;
    } catch {
      // best-effort
    }
  }
  let framesTruncated = false;
  if (options.video && capture.frames.length > 0) {
    try {
      const name = `${capture.base}.video.json`;
      writeFileSync(
        path.join(capture.dir, name),
        JSON.stringify({ mode: 'keyframes', mime: 'image/jpeg', frameCount: capture.frames.length, frames: capture.frames, truncated: capture.videoTruncated }, null, 2),
      );
      capture.artifacts.video = name;
    } catch {
      // best-effort
    }
    if (options.failed) {
      const decode = capture.frames.slice(0, TRACE_FRAME_DECODE_CAP);
      framesTruncated = capture.frames.length > TRACE_FRAME_DECODE_CAP;
      const files: string[] = [];
      for (let i = 0; i < decode.length; i++) {
        const frame = decode[i]!;
        try {
          const file = `${capture.base}.frame-${i}.jpeg`;
          writeFileSync(path.join(capture.dir, file), Buffer.from(frame.bytesBase64, 'base64'));
          files.push(file);
          frameIndex.push({ file, at: frame.at, kind: 'screencast' });
        } catch {
          // single-frame decode failure stays best-effort
        }
      }
      if (files.length > 0) capture.artifacts.frames = files;
    }
  }
  frameIndex.sort((a, b) => a.at - b.at);
  return { frameIndex, framesTruncated };
}
