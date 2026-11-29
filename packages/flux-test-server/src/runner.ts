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
import { armSpecRecording, captureSpecTrace, stopSpecRecording, type KernelEventCounts, type SpecReplayView } from './spec-replay.js';
import { summarizeSessionForTrace, TRACE_REDACTION_NOTE, type TraceSessionFile } from './trace.js';
import type { AssertionSemantic } from './semantic.js';
import { buildCommandTree, type CommandLogEntry, type CommandLogNode } from './command-tree.js';
import { handleProbeRequest } from './probe.js';

export interface SpecDiagnostics {
  /** M5 DevSession: in-page kernel sessionId (window.__NOP_DEBUGGER_API__). */
  sessionId?: string;
  /** TR6: flux-test console diagnostic anchor (`<consoleBase>/__flux_test__#/runs/<runId>`).
   * Absent when no console service is serving the run (CLI direct run). */
  replayUrl?: string;
  /** TR6: failed-spec replay evidence (steps/divergences/bundle counts) collected
   * in the page-alive window via stopRecording → collectDiagnosticBundle + replaySession. */
  replay?: SpecReplayView;
  /** WT3 delivery-round fix: structured surfacing for failures in the
   * diagnostics/trace capture tail (page gone / payload write failure). */
  captureError?: string;
}


/** Assertion-level record (TR1 four-level model: run → spec → test → assertion). */
interface AssertionRecord {
  channel: 'expect' | 'expectWeb';
  assertion: string;
  passed: boolean;
  expected?: string;
  actual?: string;
  durationMs?: number;
  message?: string;
  semantic?: AssertionSemantic;
  /** WT1 Phase 3: seq of the most recent command entry in the case window at arrival; absent = spec-level. */
  commandSeq?: number;
}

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

interface TestFramePayload {
  phase: 'start' | 'end' | 'attach';
  title?: unknown;
  status?: unknown;
  durationMs?: unknown;
  error?: { message?: unknown; stack?: unknown };
  attached?: unknown;
  gatewayConnected?: unknown;
}

interface SpecEventWindow {
  specTitle: string;
  usedFtTest: boolean;
  open: { title: string; startedAt: number; seqStart: number; assertions: AssertionRecord[]; lastCommandSeq?: number } | null;
  tests: TestRecord[];
  pendingAssertions: AssertionRecord[];
  commandEntries: CommandLogEntry[];
  maxSeq: number;
  kernelAttach: { attached: boolean; gatewayConnected: boolean } | null;
  dropped: number;
  closed: boolean;
}

function toAssertionRecord(payload: unknown): AssertionRecord | null {
  if (!payload || typeof payload !== 'object') return null;
  const raw = payload as Record<string, unknown>;
  if (typeof raw.assertion !== 'string' || typeof raw.passed !== 'boolean') return null;
  const record: AssertionRecord = {
    channel: raw.channel === 'expectWeb' ? 'expectWeb' : 'expect',
    assertion: raw.assertion,
    passed: raw.passed,
  };
  if (raw.expected !== undefined && raw.expected !== null) record.expected = summarizeAssert(raw.expected);
  if (raw.actual !== undefined && raw.actual !== null) record.actual = summarizeAssert(raw.actual);
  if (typeof raw.durationMs === 'number') record.durationMs = raw.durationMs;
  if (typeof raw.message === 'string') record.message = raw.message;
  // TR6: structured semantic passthrough — absent on legacy frames (byte-compatible)
  if (raw.semantic && typeof raw.semantic === 'object') record.semantic = raw.semantic as AssertionSemantic;
  return record;
}

function summarizeAssert(value: unknown): string {
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

function collectCovered(nodes: CommandLogNode[], covered: Set<number>): void {
  for (const node of nodes) {
    covered.add(node.id);
    collectCovered(node.children, covered);
  }
}

/** WT1 Phase 3: bind case assertions to their arrival-time step node (commandSeq). */
function deriveCommandStatuses(nodes: CommandLogNode[], assertions: AssertionRecord[]): void {
  for (const node of nodes) {
    const bound = assertions.filter((assertion) => assertion.commandSeq === node.id);
    if (bound.length > 0) node.status = bound.some((assertion) => !assertion.passed) ? 'fail' : 'pass';
    deriveCommandStatuses(node.children, assertions);
  }
}

function withCommandStatuses(test: TestRecord): TestRecord {
  if (test.commands) deriveCommandStatuses(test.commands, test.assertions);
  return test;
}

/** Attach the collected window to a finished SpecResult. */
function closeSpecWindow(result: SpecResult, window: SpecEventWindow): void {
  window.closed = true;
  // a case left open at spec settle (crash/timeout) closes with the spec verdict
  if (window.open) {
    window.tests.push({
      title: window.open.title,
      status: result.status === 'timeout' ? 'timeout' : result.status === 'passed' ? 'passed' : 'failed',
      durationMs: Math.max(0, Date.now() - window.open.startedAt),
      ...(result.error ? { error: result.error } : {}),
      assertions: window.open.assertions,
      commands: buildCommandTree(window.commandEntries.filter((entry) => entry.seq > window.open!.seqStart)),
    });
    window.open = null;
  }
  if (window.tests.length === 0 || window.pendingAssertions.length > 0) {
    if (window.tests.length === 0) {
      // no ft.test grouping → single default case titled by the spec basename
      window.tests.push({
        title: window.specTitle,
        status: result.status === 'timeout' ? 'timeout' : result.status === 'passed' ? 'passed' : 'failed',
        durationMs: result.durationMs,
        ...(result.error ? { error: result.error } : {}),
        assertions: [...window.pendingAssertions],
        commands: buildCommandTree(window.commandEntries),
      });
    } else {
      window.tests.push({
        title: '(unattributed)',
        status: 'passed',
        durationMs: 0,
        assertions: [...window.pendingAssertions],
      });
    }
    window.pendingAssertions = [];
  } else if (window.commandEntries.length > 0) {
    // commands recorded outside any ft.test window (before the first case or
    // after the last) must not be lost: merge the uncovered remainder into the
    // last case's tree so the persisted log stays complete.
    const covered = new Set<number>();
    for (const test of window.tests) {
      collectCovered(test.commands ?? [], covered);
    }
    const leftover = window.commandEntries.filter((entry) => !covered.has(entry.seq));
    if (leftover.length > 0) {
      const last = window.tests[window.tests.length - 1]!;
      last.commands = [...(last.commands ?? []), ...buildCommandTree(leftover)];
    }
  }
  let passed = 0;
  let failed = 0;
  for (const test of window.tests) {
    for (const assertion of test.assertions) {
      if (assertion.passed) passed += 1;
      else failed += 1;
    }
  }
  result.assertions = { passed, failed };
  result.tests = window.tests.map(withCommandStatuses);
}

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
      entries?: Array<{ seq?: unknown; kind?: unknown; summary?: unknown; parentId?: unknown; durationMs?: unknown; nodeId?: unknown; actionType?: unknown; rendererType?: unknown; path?: unknown }>;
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
      });
      window.maxSeq = Math.max(window.maxSeq, entry.seq);
      if (window.open && entry.seq > window.open.seqStart) window.open.lastCommandSeq = entry.seq;
    }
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
          runId: run.runId,
          getKernelEventCounts: () => ({ emitted: window?.commandEntries.length ?? 0, dropped: window?.dropped ?? 0 }),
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
      if (capture.artifacts.screenshot || capture.artifacts.console || capture.artifacts.network || capture.artifacts.video || capture.artifacts.session || capture.artifacts.frames) {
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
}

async function runSingleSpec(options: SingleSpecOptions): Promise<void> {
  const { browser, gatewayPort, timeoutMs, baseUrl } = options;
  const page = await browser.newPage(baseUrl, options.viewport);
  activePage = page;
  const disposeCapture = options.cdp
    ? wireSpecCapture(options.cdp, page.sessionId, options.capture, { screenshot: options.screenshotMode, video: options.video, unattributed: options.unattributed })
    : null;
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
    // failure screenshot must happen while the page is still alive (before close)
    const traceFrames = await finalizeSpecCapture(options.capture, page, { screenshot: options.screenshotMode, video: options.video, failed: !succeeded });
    // M5 DevSession hook: grab the in-page kernel sessionId before the page
    // goes away so failed specs can link to a diagnostic session.
    if (options.diagnosticsRef) {
      try {
        const sessionId = await page.evaluate('window.__NOP_DEBUGGER_API__ && window.__NOP_DEBUGGER_API__.sessionId || ""', 2_000);
        // TR6: armed recording is always stopped in the page-alive window —
        // success path stops with zero collection; failure/timeout additionally
        // collects the diagnostic bundle and replays the session for divergences.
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
