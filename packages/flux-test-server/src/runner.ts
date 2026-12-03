import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { TestGateway } from './gateway.js';
import { createBridgeState, disposeBridgeState, handleBridgeRequest } from './bridges.js';
import { launchBrowser, waitForHttpReady, type BrowserHandle, type LauncherOptions, type PageHandle } from './launcher.js';
import { bundleSpec, bundleStandalone, specEvaluateExpression } from './spec-loader.js';
import { createRunDir } from './run-dir.js';
import {
  createSpecCapture,
  finalizeSpecCapture,
  wireSpecCapture,
  type ScreenshotMode,
  type SpecArtifacts,
  type SpecCapture,
  type UnattributedException,
} from './artifacts.js';
import type { CdpClient } from './cdp-client.js';
import { armSpecRecording, captureSpecTrace, collectSpecShare, stopSpecRecording, type KernelEventCounts, type SpecReplayView } from './spec-replay.js';
import { summarizeSessionForTrace, TRACE_REDACTION_NOTE, type TraceDomSnapshotRef, type TraceSessionFile } from './trace.js';
import { createDomCapture, type DomCaptureHandle, type FrameStrategy, type SnapshotDensity } from './dom-capture.js';
import type { CommandLogNode } from './command-tree.js';
import { toAssertionRecord, withCommandStatuses, closeSpecWindow, buildCommandTree, type AssertionRecord, type SpecEventWindow, type TestFramePayload } from './spec-window.js';
import { handleProbeRequest, captureProbeSnapshot, type ProbeSnapshotSeeds } from './probe.js';

export interface SpecDiagnostics {
  /** M5 DevSession: in-page kernel sessionId (window.__NOP_DEBUGGER_API__). */
  sessionId?: string;
  /** TR6: flux-test console diagnostic anchor (`<consoleBase>/__flux_test__#/runs/<runId>`).
   * Absent when no console service is serving the run (CLI direct run). */
  replayUrl?: string;
  /** Local failed-spec recording evidence; no automatic replay. */
  replay?: SpecReplayView;
  /** WT3 delivery-round fix: structured surfacing for failures in the
   * diagnostics/trace capture tail (page gone / payload write failure). */
  captureError?: string;
}


/** Assertion-level record (TR1 four-level model: run → spec → test → assertion). */
/** Case-level record (TR1). `commands` are the kernel entries recorded during the case window. */
export interface TestRecord {
  title: string;
  status: 'passed' | 'failed' | 'timeout';
  durationMs: number;
  error?: { message: string; stack?: string };
  assertions: AssertionRecord[];
  commands?: CommandLogNode[];
}

/** WT1 kernel-attachment summary for a spec window; degraded (false fields) is honest, not an error. */
interface KernelAttachSummary {
  attached: boolean;
  gatewayConnected: boolean;
  dropped: number;
}

export interface SpecResult {
  spec: string;
  status: 'passed' | 'failed' | 'timeout' | 'expected-failure';
  durationMs: number;
  error?: { message: string; stack?: string };
  assertions?: { passed: number; failed: number };
  tests?: TestRecord[];
  diagnostics?: SpecDiagnostics;
  /** WT1: kernel attach/gateway status + rate-limit dropped count for this spec window. */
  kernelAttach?: KernelAttachSummary;
  /** Run-relative artifact file names produced for this spec (TR2). */
  artifacts?: SpecArtifacts;
}

export interface RunnerOptions {
  specPaths: string[];
  baseUrl: string;
  viewport?: { width: number; height: number };
  timeoutMs?: number;
  workers?: number;
  launcher?: LauncherOptions;
  /** Basename (no ext) of specs expected to fail; they report 'expected-failure' and don't flip exit code. */
  expectedFailures?: string[];
  /** Per-spec timeout override keyed by basename (with ext); wins over timeoutMs. */
  specTimeouts?: Record<string, number>;
  reportPath?: string;
  onResult?: (result: SpecResult) => void;
  onShareEvidence?: (serialized: string) => void;
  /** In-page driver entry (flux-test-driver index.ts); bundled and injected before each spec. */
  driverEntryPath?: string;
  /** Failure screenshot mode (Cypress screenshotOnRunFailure parity); default 'viewport'. */
  screenshot?: ScreenshotMode;
  /** Record per-spec screencast keyframes (Cypress video parity); default off. */
  video?: boolean;
  /** Artifact output dir override (Cypress screenshotsFolder parity); default = run dir. */
  artifactsDir?: string;
  /** History runs dir (default _tmp/flux-runs); the run dir is created here up front. */
  runsDir?: string;
  /** WT9: capture DOM snapshot + AXTree dual artifacts at kernel anchors; default off (zero collection). */
  captureDomSnapshots?: boolean;
  /** WT9 snapshot density tier: 'sampled' (default: first + every Nth + final) | 'per-anchor'. */
  snapshotDensity?: SnapshotDensity;
  /** WT9 frame strategy: 'off' (default) | 'mutation' (c-tier supplement) | 'every-event' (b-tier forced). */
  frameStrategy?: FrameStrategy;
  /** TR6: base URL of a serving flux-test console; failure specs get
   * `replayUrl = <consoleBaseUrl>/__flux_test__#/runs/<runId>`. Absent (CLI direct
   * run without a console) → replayUrl stays undefined and the viewer annotates it. */
  consoleBaseUrl?: string;
  /** Test hooks: inject browser/gateway instead of launching real ones; skips base-URL canary. */
  overrides?: { browser?: BrowserHandle; gateway?: TestGateway; gatewayPort?: number; skipHttpReady?: boolean };
}

/** Real-input relay target: the page of the currently running spec. */
let activePage: PageHandle | null = null;

export interface RunSummary {
  results: SpecResult[];
  passed: number;
  failed: number;
  exitCode: number;
  /** Run dir created up front by runSpecs; persistRunHistory must reuse it. */
  runId?: string;
  runsDir?: string;
  /** Exceptions that landed outside any spec window (TR2 run-level collection). */
  unattributedExceptions?: UnattributedException[];
}

// --- TR1 four-level aggregation: per-spec event window ----------------------
// The gateway page events (assert.result / test.result / log.emit) are
// attributed to the currently running spec's window; the window closes when
// the spec settles (success or error) and late frames are dropped so they
// can never bleed into the next spec's record.

export async function runSpecs(options: RunnerOptions): Promise<RunSummary> {
  const timeoutMs = options.timeoutMs ?? 30_000;
  const results: SpecResult[] = [];
  const expected = new Set(options.expectedFailures ?? []);
  const screenshotMode: ScreenshotMode = options.screenshot ?? 'viewport';
  const video = options.video ?? false;
  // run dir exists from the first moment so mid-run artifacts (failure
  // screenshots, console/network records) land next to results.json; the
  // persistRunHistory call sites must consume this same runId/runsDir.
  const run = createRunDir({ runsDir: options.runsDir, specName: options.specPaths[0] ? path.basename(options.specPaths[0]) : undefined });
  const artifactsDir = options.artifactsDir ?? run.dir;
  const unattributed: UnattributedException[] = [];

  if (!options.overrides?.skipHttpReady) {
    await waitForHttpReady(new URL('__healthcanary__', options.baseUrl).toString().replace('__healthcanary__/', ''));
  }

  const gateway = options.overrides?.gateway ?? new TestGateway();
  const gatewayPort = options.overrides?.gatewayPort ?? (options.overrides?.gateway ? 0 : await gateway.listen());
  const browser: BrowserHandle = options.overrides?.browser ?? await launchBrowser(options.launcher);
  const bridgeState = await createBridgeState(browser.client);
  // CDP capture needs a real client; injected fake browsers (tests) carry a
  // bare stub and skip the CDP wiring entirely.
  const cdp = browser.client as CdpClient | undefined;
  const cdpReady = typeof cdp?.send === 'function' && typeof cdp?.on === 'function';
  let lastMouse: { x: number; y: number } | null = null;
  let window: SpecEventWindow | null = null;
  const offAssert = gateway.on('assert.result', (arg) => {
    if (!window || window.closed) return;
    if (activePage && arg.targetId !== activePage.targetId) return;
    const record = toAssertionRecord(arg.payload);
    if (!record) return;
    if (window.open) {
      if (window.open.lastCommandSeq !== undefined) record.commandSeq = window.open.lastCommandSeq;
      window.open.assertions.push(record);
    } else window.pendingAssertions.push(record);
  });
  const offTestFrame = gateway.on('test.result', (arg) => {
    if (!window || window.closed) return;
    if (activePage && arg.targetId !== activePage.targetId) return;
    const frame = arg.payload as TestFramePayload;
    if (frame?.phase === 'attach') {
      window.kernelAttach = { attached: frame.attached === true, gatewayConnected: frame.gatewayConnected === true };
      return;
    }
    if (frame?.phase === 'start' && typeof frame.title === 'string') {
      window.usedFtTest = true;
      window.open = { title: frame.title, startedAt: Date.now(), seqStart: window.maxSeq, assertions: [] };
      return;
    }
    if (frame?.phase === 'end' && window.open && typeof frame.title === 'string') {
      const open = window.open;
      window.tests.push(withCommandStatuses({
        title: open.title,
        status: frame.status === 'failed' ? 'failed' : 'passed',
        durationMs: typeof frame.durationMs === 'number' ? frame.durationMs : Math.max(0, Date.now() - open.startedAt),
        ...(frame.error && typeof frame.error.message === 'string'
          ? { error: { message: frame.error.message, ...(typeof frame.error.stack === 'string' ? { stack: frame.error.stack } : {}) } }
          : {}),
        assertions: open.assertions,
        commands: buildCommandTree(window.commandEntries.filter((entry) => entry.seq > open.seqStart)),
      }));
      window.open = null;
    }
  });
  const offLog = gateway.on('log.emit', (arg) => {
    if (!window || window.closed) return;
    if (activePage && arg.targetId !== activePage.targetId) return;
    const payload = arg.payload as {
      dropped?: unknown;
      entries?: Array<{ seq?: unknown; kind?: unknown; summary?: unknown; parentId?: unknown; durationMs?: unknown; nodeId?: unknown; actionType?: unknown; rendererType?: unknown; path?: unknown; detail?: unknown; result?: unknown; resultTruncated?: unknown }>;
    } | undefined;
    if (typeof payload?.dropped === 'number' && payload.dropped > 0) window.dropped += payload.dropped;
    for (const entry of payload?.entries ?? []) {
      if (typeof entry.seq !== 'number' || typeof entry.kind !== 'string') continue;
      window.commandEntries.push({
        seq: entry.seq,
        kind: entry.kind,
        summary: String(entry.summary ?? ''),
        ...(typeof entry.parentId === 'number' ? { parentId: entry.parentId } : {}),
        ...(typeof entry.durationMs === 'number' ? { durationMs: entry.durationMs } : {}),
        ...(typeof entry.nodeId === 'string' ? { nodeId: entry.nodeId } : {}),
        ...(typeof entry.actionType === 'string' ? { actionType: entry.actionType } : {}),
        ...(typeof entry.rendererType === 'string' ? { rendererType: entry.rendererType } : {}),
        ...(typeof entry.path === 'string' ? { path: entry.path } : {}),
        ...(typeof entry.detail === 'string' && entry.detail.length > 0 ? { detail: entry.detail } : {}),
        ...(typeof entry.result === 'string' && entry.result.length > 0 ? { result: entry.result } : {}),
        ...(entry.resultTruncated === true ? { resultTruncated: true } : {}),
      });
      window.maxSeq = Math.max(window.maxSeq, entry.seq);
      if (window.open && entry.seq > window.open.seqStart) window.open.lastCommandSeq = entry.seq;
      wt9Ref.current?.onKernelAnchor(entry.seq);
    }
  });
  // WT9 c-tier channel: dom.mutated notify → supplement-frame decision. The
  // capture handle itself is created per spec inside runSingleSpec (needs the
  // page session); the subscription stays run-scoped like the other gateway taps.
  const wt9Ref: { current?: DomCaptureHandle } = {};
  // WT11 probe snapshot seeds: scan the still-open window for failing assertions
  // carrying semantic cid/scopePath (honest empty seeds when none recorded).
  const collectProbeSeeds = (): ProbeSnapshotSeeds => {
    const cids: number[] = [];
    const paths: string[] = [];
    const scan = (assertions: Array<{ passed?: boolean; semantic?: { cid?: unknown; scopePath?: unknown } } | unknown>): void => {
      for (const assertion of (assertions ?? []) as Array<Record<string, unknown>>) {
        if (!assertion || assertion.passed !== false) continue;
        const semantic = assertion.semantic as { cid?: unknown; scopePath?: unknown } | undefined;
        if (typeof semantic?.cid === 'number' || typeof semantic?.cid === 'string') {
          const cid = Number(semantic.cid);
          if (Number.isFinite(cid) && !cids.includes(cid)) cids.push(cid);
        }
        if (typeof semantic?.scopePath === 'string' && semantic.scopePath && !paths.includes(semantic.scopePath)) paths.push(semantic.scopePath);
      }
    };
    scan(window?.open?.assertions ?? []);
    scan(window?.pendingAssertions ?? []);
    for (const test of window?.tests ?? []) scan(test.assertions);
    return { cids, paths };
  };
  const offMutated = gateway.on('dom.mutated', (arg) => {
    if (!window || window.closed) return;
    if (activePage && arg.targetId !== activePage.targetId) return;
    const at = (arg.payload as { at?: unknown } | undefined)?.at;
    wt9Ref.current?.onMutationNotify(typeof at === 'number' ? at : Date.now());
  });
  gateway.onRequest(async (method, params) => {
    if (!activePage) throw new Error('input channel: no active page');
    // WT6 probe channel: same fallback slot as the input mux (needs activePage);
    // the WT5 console.command.* prefix mux dispatches before this and is unaffected.
    if (method.startsWith('probe.')) {
      return handleProbeRequest({ getPage: () => activePage }, method, params);
    }
    if (method.startsWith('bridge.')) {
      return handleBridgeRequest(bridgeState, activePage, method, params);
    }
    if (method === 'input.move' || method === 'input.hover' || method === 'input.click') {
      const x = Number(params.x);
      const y = Number(params.y);
      lastMouse = { x, y };
      if (method === 'input.click') {
        const clickButton = params.button === 'right' ? 'right' : 'left';
        await activePage.mouseClick(x, y, clickButton);
      } else {
        await activePage.mouseMove(x, y);
      }
      return { ok: true };
    }
    if (method === 'input.mousedown' || method === 'input.mouseup') {
      const x = Number(params.x ?? lastMouse?.x ?? 0);
      const y = Number(params.y ?? lastMouse?.y ?? 0);
      if (method === 'input.mousedown') await activePage.mouseDown(x, y);
      else await activePage.mouseUp(x, y);
      return { ok: true };
    }
    if (method === 'input.wheel') {
      await activePage.mouseWheel(Number(params.x ?? 0), Number(params.y ?? 0), Number(params.deltaX ?? 0), Number(params.deltaY ?? 0));
      return { ok: true };
    }
    if (method === 'input.key') {
      await activePage.keyPress(String(params.key ?? ''), Number(params.modifiers ?? 0));
      return { ok: true };
    }
    if (method === 'input.touch.tap') {
      // Touch-capable context first: without it Chromium headless does not
      // synthesize TouchEvents from dispatchTouchEvent sequences.
      await activePage.enableTouch();
      const x = Number(params.x);
      const y = Number(params.y);
      await activePage.touchStart(x, y);
      await activePage.touchEnd();
      return { ok: true };
    }
    if (method === 'input.touch.drag') {
      await activePage.enableTouch();
      const from = (params.from ?? {}) as { x?: number; y?: number };
      const to = (params.to ?? {}) as { x?: number; y?: number };
      const x0 = Number(from.x);
      const y0 = Number(from.y);
      const x1 = Number(to.x);
      const y1 = Number(to.y);
      const steps = Math.max(1, Number(params.steps ?? 8));
      await activePage.touchStart(x0, y0);
      for (let i = 1; i <= steps; i += 1) {
        await activePage.touchMove(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps);
      }
      await activePage.touchEnd();
      return { ok: true };
    }
    if (method === 'emulation.viewport') {
      await activePage.setViewport(Number(params.width), Number(params.height));
      return { ok: true };
    }
    throw new Error(`input channel: unknown method ${method}`);
  });
  const driverCode = options.driverEntryPath ? (await bundleStandalone(options.driverEntryPath, 'flux_test_driver')).code : undefined;

  try {
    for (const specPath of options.specPaths) {
      const started = Date.now();
      const name = path.basename(specPath);
      // fresh page per spec → axe-core must be re-injected for this session
      bridgeState.axeInjected = false;
      const expectFail = expected.has(name.replace(/\.flux-spec\.ts$/, '')) || expected.has(name);
      let result: SpecResult;
      const diagnosticsRef: { current?: SpecDiagnostics } = {};
      const capture = createSpecCapture(name, artifactsDir);
      window = { specTitle: name.replace(/\.flux-spec\.ts$/, ''), usedFtTest: false, open: null, tests: [], pendingAssertions: [], commandEntries: [], maxSeq: 0, kernelAttach: null, dropped: 0, closed: false };
      try {
        const specTimeout = options.specTimeouts?.[name] ?? timeoutMs;
        await runSingleSpec({
          specPath,
          baseUrl: options.baseUrl,
          browser,
          gatewayPort,
          timeoutMs: specTimeout,
          viewport: options.viewport,
          driverCode,
          diagnosticsRef,
          capture,
          screenshotMode,
          video,
          unattributed,
          cdp: cdpReady ? cdp : undefined,
          ...(options.consoleBaseUrl ? { consoleBaseUrl: options.consoleBaseUrl } : {}),
          wt9Ref,
          ...(options.captureDomSnapshots ? { captureDomSnapshots: true } : {}),
          ...(options.snapshotDensity ? { snapshotDensity: options.snapshotDensity } : {}),
          ...(options.frameStrategy ? { frameStrategy: options.frameStrategy } : {}),
          runId: run.runId,
          getKernelEventCounts: () => ({ emitted: window?.commandEntries.length ?? 0, dropped: window?.dropped ?? 0 }),
          // WT11 probe snapshot seeds: failing assertions' semantic cid/scopePath.
          getProbeSeeds: collectProbeSeeds,
          onShareEvidence: expectFail ? undefined : options.onShareEvidence,
        });
        result = { spec: name, status: expectFail ? 'failed' : 'passed', durationMs: Date.now() - started, diagnostics: diagnosticsRef.current };
        if (expectFail) {
          result.error = { message: 'spec passed but was marked expected-failure' };
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        const isTimeout = message.includes('spec-timeout');
        result = {
          spec: name,
          status: isTimeout ? 'timeout' : expectFail ? 'expected-failure' : 'failed',
          durationMs: Date.now() - started,
          error: { message, stack: err instanceof Error ? err.stack : undefined },
          diagnostics: diagnosticsRef.current,
        };
      }
      // window closes on spec settle; later frames for this page are dropped
      closeSpecWindow(result, window);
      // WT1: honest attach summary — no attach frame (driver never ran/never
      // connected) records as fully degraded rather than a silently empty tree.
      result.kernelAttach = { attached: window.kernelAttach?.attached ?? false, gatewayConnected: window.kernelAttach?.gatewayConnected ?? false, dropped: window.dropped };
      if (capture.artifacts.screenshot || capture.artifacts.console || capture.artifacts.network || capture.artifacts.video || capture.artifacts.session || capture.artifacts.frames || capture.artifacts.domSnapshots || capture.artifacts.probe) {
        result.artifacts = capture.artifacts;
      }
      activePage = null;
      results.push(result);
      options.onResult?.(result);
    }
  } finally {
    offAssert();
    offTestFrame();
    offLog();
    offMutated();
    disposeBridgeState(bridgeState);
    await browser.close();
    if (!options.overrides?.gateway) {
      await gateway.close();
    }
  }

  const failed = results.filter((r) => r.status === 'failed' || r.status === 'timeout').length;
  if (options.reportPath) {
    mkdirSync(path.dirname(options.reportPath), { recursive: true });
    writeFileSync(options.reportPath, JSON.stringify({ results, failed, total: results.length }, null, 2));
  }
  return {
    results,
    passed: results.length - failed,
    failed,
    exitCode: failed > 0 ? 1 : 0,
    runId: run.runId,
    runsDir: run.dir,
    ...(unattributed.length > 0 ? { unattributedExceptions: unattributed } : {}),
  };
}

interface SingleSpecOptions {
  specPath: string;
  baseUrl: string;
  browser: BrowserHandle;
  gatewayPort: number;
  timeoutMs: number;
  viewport?: { width: number; height: number };
  driverCode?: string;
  diagnosticsRef?: { current?: SpecDiagnostics };
  capture: SpecCapture;
  screenshotMode: ScreenshotMode;
  video: boolean;
  unattributed: UnattributedException[];
  cdp?: CdpClient;
  consoleBaseUrl?: string;
  runId?: string;
  /** WT2 coverage: peer-side gateway log.emit accumulated counts for this spec window. */
  getKernelEventCounts?: () => KernelEventCounts;
  /** WT11 probe snapshot seeds (failing assertions' semantic cid/scopePath). */
  getProbeSeeds?: () => ProbeSnapshotSeeds;
  onShareEvidence?: RunnerOptions['onShareEvidence'];
  /** WT9 per-spec capture handle slot (created in runSingleSpec, fed by runSpecs taps). */
  wt9Ref?: { current?: DomCaptureHandle };
  captureDomSnapshots?: boolean;
  snapshotDensity?: SnapshotDensity;
  frameStrategy?: FrameStrategy;
}

async function runSingleSpec(options: SingleSpecOptions): Promise<void> {
  const { browser, gatewayPort, timeoutMs, baseUrl } = options;
  const page = await browser.newPage(baseUrl, options.viewport);
  activePage = page;
  const wt9Ref = options.wt9Ref ?? {};
  const disposeCapture = options.cdp
    ? wireSpecCapture(options.cdp, page.sessionId, options.capture, {
        screenshot: options.screenshotMode,
        video: options.video,
        unattributed: options.unattributed,
        // WT9: screencast arrivals feed mutation correlation (compositor-covered changes)
        onScreencastFrame: () => wt9Ref.current?.onScreencastFrame(),
      })
    : null;
  // WT9 capture channel: DOM snapshot/AXTree dual artifacts + c/b frame tiers.
  // Opt-in only — absent switches leave zero collection (honest default-off).
  const wt9 =
    options.cdp && (options.captureDomSnapshots || options.frameStrategy === 'mutation' || options.frameStrategy === 'every-event')
      ? createDomCapture(options.cdp, page.sessionId, options.capture, {
          density: options.snapshotDensity ?? 'sampled',
          strategy: options.frameStrategy ?? 'off',
        })
      : null;
  if (wt9) {
    wt9Ref.current = wt9;
    try {
      // current document (driver installs later in this document) + future
      // documents (addScriptToEvaluateOnNewDocument = bridge.addInitScript path)
      await page.evaluate('window.__FLUX_TEST_CAPTURE_MUTATIONS__ = true; true');
      await options.cdp!.send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__FLUX_TEST_CAPTURE_MUTATIONS__ = true;' }, page.sessionId);
    } catch {
      // arming is best-effort — a failed arm degrades to screencast-only frames
    }
  }
  let succeeded = false;
  let armed = false;
  // WT3 delivery-round fix: failures in the diagnostics/trace capture tail are
  // registered here and surfaced on SpecDiagnostics.captureError instead of
  // being swallowed silently.
  const diagnosticsCaptureFailure: { current?: string } = {};
  const setDiagnosticsCaptureFailure = (message: string): void => {
    diagnosticsCaptureFailure.current = message;
  };

  try {
    await page.evaluate(`window.__FLUX_TEST_GATEWAY_PORT__ = ${gatewayPort}; window.__FLUX_TEST_TARGET_ID__ = ${JSON.stringify(page.targetId)}; true`);
    if (options.driverCode) {
      await page.evaluate(`(async function () {\n${options.driverCode}\n;await flux_test_driver.installFt({ gateway: true, waitForKernelMs: 15_000 });\n})()`, 30_000);
    }
    // TR6 recording arm: page-ready window, before the spec body. Best-effort —
    // pages without an attached kernel (or without the recorder face) stay unarmed.
    try {
      armed = await page.evaluate(armSpecRecording(), 2_000) === true;
    } catch {
      armed = false;
    }
    const bundled = await bundleSpec(options.specPath);
    // spec window opens right before the spec body runs
    options.capture.open = true;
    const specPromise: Promise<unknown> = page.evaluate(specEvaluateExpression(bundled), timeoutMs + 5_000);
    const timeout = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`spec-timeout: exceeded ${timeoutMs}ms`)), timeoutMs),
    );
    await Promise.race([specPromise, timeout]);
    succeeded = true;
  } finally {
    options.capture.open = false;
    if (!succeeded && options.onShareEvidence) {
      const serialized = await collectSpecShare(page);
      if (serialized) options.onShareEvidence(serialized);
    }
    // failure screenshot must happen while the page is still alive (before close)
    const traceFrames = await finalizeSpecCapture(options.capture, page, { screenshot: options.screenshotMode, video: options.video, failed: !succeeded });
    // WT9 channel close-out (page still alive so the terminal anchor snapshot
    // can land); supplement/forced frame refs merge into the frame index.
    const wt9Final = wt9 ? await wt9.finalize().catch(() => null) : null;
    if (wt9Final) {
      if (wt9Final.snapshots.length > 0) {
        options.capture.artifacts.domSnapshots = wt9Final.snapshots.map((s) => s.html);
        options.capture.artifacts.axTrees = wt9Final.snapshots.map((s) => s.ax);
      }
      const mutationFiles = wt9Final.frames.filter((f) => f.kind === 'mutation').map((f) => f.file);
      const forcedFiles = wt9Final.frames.filter((f) => f.kind === 'anchor-forced').map((f) => f.file);
      if (mutationFiles.length > 0) options.capture.artifacts.mutationFrames = mutationFiles;
      if (forcedFiles.length > 0) options.capture.artifacts.forcedFrames = forcedFiles;
      for (const f of wt9Final.frames) traceFrames.frameIndex.push({ file: f.file, at: f.at, kind: f.kind });
    }
    // M5 DevSession hook: grab the in-page kernel sessionId before the page
    // goes away so failed specs can link to a diagnostic session.
    if (options.diagnosticsRef) {
      try {
        const sessionId = await page.evaluate('window.__NOP_DEBUGGER_API__ && window.__NOP_DEBUGGER_API__.sessionId || ""', 2_000);
        // TR6: armed recording is always stopped in the page-alive window —
        // success path stops with zero collection; failure retains the local recording.
        let replay: SpecReplayView | undefined;
        let traceSession: unknown;
        if (armed) {
          if (succeeded) {
            await stopSpecRecording(page);
          } else {
            const captured = await captureSpecTrace(page, options.getKernelEventCounts?.());
            replay = captured.view ?? undefined;
            traceSession = captured.session;
          }
        }
        const diagnostics: SpecDiagnostics = {};
        if (sessionId) diagnostics.sessionId = String(sessionId);
        // WT11 probe snapshot: failed/timeout specs, page still alive — read-only
        // probe answers (reactions + failing-seed why/dependencyImpact) land as
        // <base>.probe.json. Best-effort; per-entry errors stay honest in-payload.
        if (!succeeded && options.getProbeSeeds) {
          try {
            const snapshot = await captureProbeSnapshot(page, options.getProbeSeeds());
            // all-error/empty snapshot (kernel not attached) = honest absence, no artifact.
            // The envelope's inner `result` must be a structured answer (api
            // methods return objects); garbage passthrough stays excluded.
            if (
              snapshot.entries.some((entry) => {
                if (entry.state !== 'ok' || entry.result === null || typeof entry.result !== 'object') return false;
                const inner = (entry.result as { result?: unknown }).result;
                return inner !== null && typeof inner === 'object';
              })
            ) {
              const probeName = `${options.capture.base}.probe.json`;
              writeFileSync(path.join(options.capture.dir, probeName), JSON.stringify({ ...snapshot, note: 'collected runner-side at spec settle (window closed); kernel absent seeds record per-entry errors' }, null, 2));
              options.capture.artifacts.probe = probeName;
            }
          } catch {
            // probe snapshot is best-effort forensics — absence is honest
          }
        }
        if (replay) diagnostics.replay = replay;
        if (!succeeded && options.consoleBaseUrl && options.runId) {
          diagnostics.replayUrl = `${options.consoleBaseUrl}/__flux_test__#/runs/${options.runId}`;
        }
        if (Object.keys(diagnostics).length > 0) options.diagnosticsRef.current = diagnostics;
        // WT3 trace payload: failed/timeout specs persist the full session
        // (capped, in-page-redacted) plus the frame index next to the artifacts.
        if (!succeeded && traceSession) {
          try {
            const { session } = summarizeSessionForTrace(traceSession);
            const name = `${options.capture.base}.session.json`;
            const payload: TraceSessionFile = {
              version: 1,
              redaction: TRACE_REDACTION_NOTE,
              session,
              frames: traceFrames.frameIndex,
              ...(traceFrames.framesTruncated ? { framesTruncated: true } : {}),
              ...(options.capture.videoTruncated ? { videoTruncated: true } : {}),
              ...(wt9Final && wt9Final.snapshots.length > 0
                ? {
                    domSnapshots: wt9Final.snapshots as TraceDomSnapshotRef[],
                    ...(wt9Final.snapshotTruncated ? { domTruncated: true } : {}),
                    ...(wt9Final.snapshotSkippedOversize > 0 ? { domSkippedOversize: wt9Final.snapshotSkippedOversize } : {}),
                    frameStrategy: options.frameStrategy ?? 'off',
                    ...(wt9Final.mutationTruncated ? { mutationTruncated: true } : {}),
                    ...(wt9Final.forcedTruncated ? { forcedTruncated: true } : {}),
                  }
                : {}),
            };
            writeFileSync(path.join(options.capture.dir, name), JSON.stringify(payload, null, 2));
            options.capture.artifacts.session = name;
          } catch (err) {
            // trace payload stays best-effort (never changes the spec verdict) but
            // the failure is surfaced structurally instead of being swallowed
            setDiagnosticsCaptureFailure(`trace payload write failed: ${err instanceof Error ? err.message : String(err)}`);
          }
        }
      } catch (err) {
        // page already gone (crash/timeout) — diagnostics carry the capture failure
        setDiagnosticsCaptureFailure(`diagnostics capture failed (page gone): ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    if (diagnosticsCaptureFailure.current && options.diagnosticsRef) {
      options.diagnosticsRef.current = { ...(options.diagnosticsRef.current ?? {}), captureError: diagnosticsCaptureFailure.current };
    }
    // handlers stay attached (window closed) until the page actually closes:
    // exceptions landing in this tail are run-level unattributed exceptions
    disposeCapture?.();
    await page.close();
  }
}
