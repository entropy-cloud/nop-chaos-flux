import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { finalizeSpecCapture, type ScreenshotMode, type SpecCapture } from './artifacts.js';
import {
  createBridgeState,
  disposeBridgeState,
  handleBridgeRequest,
  type BridgeSpecContext,
  type BridgeState,
} from './bridges.js';
import type { CdpClient } from './cdp-client.js';
import type { DomCaptureHandle, FrameStrategy } from './dom-capture.js';
import { isFluxTestError } from './errors.js';
import { CONSOLE_PEER_ID, type GatewayPageEvent, type TestGateway } from './gateway.js';
import type { BrowserHandle, PageHandle } from './launcher.js';
import { captureProbeSnapshot, handleProbeRequest, type ProbeSnapshotSeeds } from './probe.js';
import type { SpecDiagnostics } from './runner.js';
import {
  captureSpecTrace,
  stopSpecRecording,
  type KernelEventCounts,
  type SpecReplayView,
} from './spec-replay.js';
import {
  buildCommandTree,
  toAssertionRecord,
  withCommandStatuses,
  type SpecEventWindow,
  type TestFramePayload,
} from './spec-window.js';
import {
  summarizeSessionForTrace,
  TRACE_REDACTION_NOTE,
  type TraceDomSnapshotRef,
  type TraceSessionFile,
} from './trace.js';

export interface SpecExecutionContext {
  targetId: string;
  specName: string;
  page: PageHandle;
  window: SpecEventWindow;
  capture: SpecCapture;
  bridgeState: BridgeState;
  bridgeContext: BridgeSpecContext;
  wt9Ref: { current?: DomCaptureHandle };
  lastMouse: { x: number; y: number } | null;
  createdAt: number;
  disposed: boolean;
  collectProbeSeeds: () => ProbeSnapshotSeeds;
  getKernelEventCounts: () => KernelEventCounts;
}

export interface CreateSpecContextOptions {
  specName: string;
  page: PageHandle;
  capture: SpecCapture;
  bridgeState: BridgeState;
  window?: SpecEventWindow;
}

export interface RoutedGatewayEvent {
  name: GatewayPageEvent;
  targetId: string;
  payload: unknown;
}

export function createSpecEventWindow(specName: string): SpecEventWindow {
  return {
    specTitle: specName.replace(/\.flux-spec\.ts$/, ''),
    usedFtTest: false,
    open: null,
    tests: [],
    pendingAssertions: [],
    commandEntries: [],
    maxSeq: 0,
    kernelAttach: null,
    dropped: 0,
    closed: false,
  };
}

export function createSpecContext(options: CreateSpecContextOptions): SpecExecutionContext {
  const window = options.window ?? createSpecEventWindow(options.specName);
  const collectProbeSeeds = (): ProbeSnapshotSeeds => {
    const cids: number[] = [];
    const paths: string[] = [];
    const scan = (
      assertions: Array<
        { passed?: boolean; semantic?: { cid?: unknown; scopePath?: unknown } } | unknown
      >,
    ): void => {
      for (const assertion of (assertions ?? []) as Array<Record<string, unknown>>) {
        if (!assertion || assertion.passed !== false) continue;
        const semantic = assertion.semantic as { cid?: unknown; scopePath?: unknown } | undefined;
        if (typeof semantic?.cid === 'number' || typeof semantic?.cid === 'string') {
          const cid = Number(semantic.cid);
          if (Number.isFinite(cid) && !cids.includes(cid)) cids.push(cid);
        }
        if (
          typeof semantic?.scopePath === 'string' &&
          semantic.scopePath &&
          !paths.includes(semantic.scopePath)
        ) {
          paths.push(semantic.scopePath);
        }
      }
    };
    scan(window.open?.assertions ?? []);
    scan(window.pendingAssertions);
    for (const test of window.tests) scan(test.assertions);
    return { cids, paths };
  };

  const getKernelEventCounts = (): KernelEventCounts => ({
    emitted: window.commandEntries.length,
    dropped: window.dropped,
  });

  return {
    targetId: options.page.targetId,
    specName: options.specName,
    page: options.page,
    window,
    capture: options.capture,
    bridgeState: options.bridgeState,
    bridgeContext: { axeInjected: false },
    wt9Ref: {},
    lastMouse: null,
    createdAt: Date.now(),
    disposed: false,
    collectProbeSeeds,
    getKernelEventCounts,
  };
}

export function routeGatewayEvent(
  ctxMap: Map<string, SpecExecutionContext>,
  event: RoutedGatewayEvent,
): void {
  const ctx = ctxMap.get(event.targetId);
  if (!ctx || ctx.disposed || ctx.window.closed) return;
  const { window } = ctx;

  if (event.name === 'assert.result') {
    const record = toAssertionRecord(event.payload);
    if (!record) return;
    if (window.open) {
      if (window.open.lastCommandSeq !== undefined) record.commandSeq = window.open.lastCommandSeq;
      window.open.assertions.push(record);
    } else {
      window.pendingAssertions.push(record);
    }
    return;
  }

  if (event.name === 'test.result') {
    const frame = event.payload as TestFramePayload;
    if (frame?.phase === 'attach') {
      window.kernelAttach = {
        attached: frame.attached === true,
        gatewayConnected: frame.gatewayConnected === true,
      };
      return;
    }
    if (frame?.phase === 'start' && typeof frame.title === 'string') {
      window.usedFtTest = true;
      window.open = {
        title: frame.title,
        startedAt: Date.now(),
        seqStart: window.maxSeq,
        assertions: [],
      };
      return;
    }
    if (frame?.phase === 'end' && window.open && typeof frame.title === 'string') {
      const open = window.open;
      window.tests.push(
        withCommandStatuses({
          title: open.title,
          status: frame.status === 'failed' ? 'failed' : 'passed',
          durationMs:
            typeof frame.durationMs === 'number'
              ? frame.durationMs
              : Math.max(0, Date.now() - open.startedAt),
          ...(frame.error && typeof frame.error.message === 'string'
            ? {
                error: {
                  message: frame.error.message,
                  ...(typeof frame.error.stack === 'string' ? { stack: frame.error.stack } : {}),
                },
              }
            : {}),
          assertions: open.assertions,
          commands: buildCommandTree(
            window.commandEntries.filter((entry) => entry.seq > open.seqStart),
          ),
        }),
      );
      window.open = null;
    }
    return;
  }

  if (event.name === 'log.emit') {
    const payload = event.payload as
      | {
          dropped?: unknown;
          entries?: Array<{
            seq?: unknown;
            kind?: unknown;
            summary?: unknown;
            parentId?: unknown;
            durationMs?: unknown;
            nodeId?: unknown;
            actionType?: unknown;
            rendererType?: unknown;
            path?: unknown;
            detail?: unknown;
            result?: unknown;
            resultTruncated?: unknown;
          }>;
        }
      | undefined;
    if (typeof payload?.dropped === 'number' && payload.dropped > 0)
      window.dropped += payload.dropped;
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
        ...(typeof entry.detail === 'string' && entry.detail.length > 0
          ? { detail: entry.detail }
          : {}),
        ...(typeof entry.result === 'string' && entry.result.length > 0
          ? { result: entry.result }
          : {}),
        ...(entry.resultTruncated === true ? { resultTruncated: true } : {}),
      });
      window.maxSeq = Math.max(window.maxSeq, entry.seq);
      if (window.open && entry.seq > window.open.seqStart) window.open.lastCommandSeq = entry.seq;
      ctx.wt9Ref.current?.onKernelAnchor(entry.seq);
    }
    return;
  }

  if (event.name === 'dom.mutated') {
    const at = (event.payload as { at?: unknown } | undefined)?.at;
    ctx.wt9Ref.current?.onMutationNotify(typeof at === 'number' ? at : Date.now());
  }
}

function resolveProbeContext(
  ctxMap: Map<string, SpecExecutionContext>,
  params: Record<string, unknown>,
  targetId: string,
): { ctx: SpecExecutionContext; ambiguous: boolean } {
  const explicitTarget =
    typeof params.targetId === 'string' && params.targetId.length > 0 ? params.targetId : undefined;
  if (explicitTarget) {
    const found = ctxMap.get(explicitTarget);
    if (!found || found.disposed) {
      throw new Error(`probe channel: no active page for target ${explicitTarget}`);
    }
    return { ctx: found, ambiguous: false };
  }
  if (targetId && targetId !== CONSOLE_PEER_ID) {
    const direct = ctxMap.get(targetId);
    if (direct && !direct.disposed) {
      return { ctx: direct, ambiguous: false };
    }
  }
  const active = [...ctxMap.values()].filter((c) => !c.disposed);
  if (active.length === 0) {
    throw new Error('probe channel: no active page');
  }
  if (active.length === 1) {
    return { ctx: active[0]!, ambiguous: false };
  }
  // Multiple active contexts without explicit params.targetId → most recent active + ambiguous flag (§3).
  return { ctx: active[active.length - 1]!, ambiguous: true };
}

export async function routeGatewayRequest(
  ctxMap: Map<string, SpecExecutionContext>,
  method: string,
  params: Record<string, unknown>,
  targetId: string,
): Promise<Record<string, unknown>> {
  if (method.startsWith('probe.')) {
    const { ctx, ambiguous } = resolveProbeContext(ctxMap, params, targetId);
    const answer = await handleProbeRequest({ getPage: () => ctx.page }, method, params);
    return ambiguous ? { ...answer, ambiguous: true } : answer;
  }

  const ctx = ctxMap.get(targetId);
  if (!ctx || ctx.disposed) {
    throw new Error(`input channel: no active page for target ${targetId}`);
  }

  if (method.startsWith('bridge.')) {
    return handleBridgeRequest(ctx.bridgeState, ctx.page, method, params, ctx.bridgeContext);
  }
  if (method === 'input.move' || method === 'input.hover' || method === 'input.click') {
    const x = Number(params.x);
    const y = Number(params.y);
    ctx.lastMouse = { x, y };
    if (method === 'input.click') {
      const clickButton = params.button === 'right' ? 'right' : 'left';
      await ctx.page.mouseClick(x, y, clickButton);
    } else {
      await ctx.page.mouseMove(x, y);
    }
    return { ok: true };
  }
  if (method === 'input.mousedown' || method === 'input.mouseup') {
    const x = Number(params.x ?? ctx.lastMouse?.x ?? 0);
    const y = Number(params.y ?? ctx.lastMouse?.y ?? 0);
    if (method === 'input.mousedown') await ctx.page.mouseDown(x, y);
    else await ctx.page.mouseUp(x, y);
    return { ok: true };
  }
  if (method === 'input.wheel') {
    await ctx.page.mouseWheel(
      Number(params.x ?? 0),
      Number(params.y ?? 0),
      Number(params.deltaX ?? 0),
      Number(params.deltaY ?? 0),
    );
    return { ok: true };
  }
  if (method === 'input.key') {
    await ctx.page.keyPress(String(params.key ?? ''), Number(params.modifiers ?? 0));
    return { ok: true };
  }
  if (method === 'input.touch.tap') {
    await ctx.page.enableTouch();
    const x = Number(params.x);
    const y = Number(params.y);
    await ctx.page.touchStart(x, y);
    await ctx.page.touchEnd();
    return { ok: true };
  }
  if (method === 'input.touch.drag') {
    await ctx.page.enableTouch();
    const from = (params.from ?? {}) as { x?: number; y?: number };
    const to = (params.to ?? {}) as { x?: number; y?: number };
    const x0 = Number(from.x);
    const y0 = Number(from.y);
    const x1 = Number(to.x);
    const y1 = Number(to.y);
    const steps = Math.max(1, Number(params.steps ?? 8));
    await ctx.page.touchStart(x0, y0);
    for (let i = 1; i <= steps; i += 1) {
      await ctx.page.touchMove(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps);
    }
    await ctx.page.touchEnd();
    return { ok: true };
  }
  if (method === 'emulation.viewport') {
    await ctx.page.setViewport(Number(params.width), Number(params.height));
    return { ok: true };
  }
  throw new Error(`input channel: unknown method ${method}`);
}

export function disposeSpecContext(
  ctx: SpecExecutionContext,
  ctxMap?: Map<string, SpecExecutionContext>,
): void {
  ctx.disposed = true;
  ctx.window.closed = true;
  ctx.capture.open = false;
  ctx.wt9Ref.current = undefined;
  ctxMap?.delete(ctx.targetId);
}

/** Attach all four gateway page-event taps + request router for a ctxMap. */
export function wireGatewayContexts(
  gateway: TestGateway,
  ctxMap: Map<string, SpecExecutionContext>,
): () => void {
  const offAssert = gateway.on('assert.result', (arg) =>
    routeGatewayEvent(ctxMap, {
      name: 'assert.result',
      targetId: arg.targetId,
      payload: arg.payload,
    }),
  );
  const offTest = gateway.on('test.result', (arg) =>
    routeGatewayEvent(ctxMap, {
      name: 'test.result',
      targetId: arg.targetId,
      payload: arg.payload,
    }),
  );
  const offLog = gateway.on('log.emit', (arg) =>
    routeGatewayEvent(ctxMap, { name: 'log.emit', targetId: arg.targetId, payload: arg.payload }),
  );
  const offMutated = gateway.on('dom.mutated', (arg) =>
    routeGatewayEvent(ctxMap, {
      name: 'dom.mutated',
      targetId: arg.targetId,
      payload: arg.payload,
    }),
  );
  gateway.onRequest((method, params, targetId) =>
    routeGatewayRequest(ctxMap, method, params, targetId),
  );
  return () => {
    offAssert();
    offTest();
    offLog();
    offMutated();
  };
}

export interface SharedBrowserRuntime {
  browser: BrowserHandle;
  bridgeState: BridgeState;
  cdp?: CdpClient;
  crashed: boolean;
  shuttingDown: boolean;
  rebuilding: Promise<void> | null;
  closingTargets: Set<string>;
  abortHandlers: Map<string, (reason: string) => void>;
  offClose?: () => void;
  offDetached?: () => void;
}

export function isBrowserCrashError(err: unknown): boolean {
  if (isFluxTestError(err) && err.code === 'cdp-closed') return true;
  const msg = err instanceof Error ? err.message : String(err);
  return /browser-crashed|cdp-closed|Target closed|Session closed|WebSocket is not open|Connection closed/i.test(
    msg,
  );
}

export function toCrashMessage(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes('browser-crashed') ? msg : `browser-crashed: ${msg}`;
}

function isRealCdpClient(client: unknown): client is CdpClient {
  const c = client as Partial<CdpClient> | undefined;
  return typeof c?.send === 'function' && typeof c?.on === 'function';
}

function attachCrashListeners(slot: SharedBrowserRuntime): void {
  const cdp = slot.cdp;
  if (!cdp) return;
  if (typeof cdp.onClose === 'function') {
    slot.offClose = cdp.onClose(() => {
      if (slot.shuttingDown) return;
      slot.crashed = true;
      for (const [, abort] of [...slot.abortHandlers]) {
        abort('browser-crashed: CDP connection disconnected');
      }
      slot.abortHandlers.clear();
    });
  }
  if (typeof cdp.on === 'function') {
    slot.offDetached = cdp.on('Target.detachedFromTarget', (event) => {
      if (slot.shuttingDown) return;
      const targetId = String(event.params.targetId ?? '');
      if (targetId && slot.closingTargets.has(targetId)) return;
      if (targetId && slot.abortHandlers.has(targetId)) {
        slot.crashed = true;
        const abort = slot.abortHandlers.get(targetId)!;
        slot.abortHandlers.delete(targetId);
        abort(`browser-crashed: Target.detachedFromTarget (${targetId})`);
      } else if (slot.abortHandlers.size > 0) {
        slot.crashed = true;
        for (const [, abort] of [...slot.abortHandlers]) {
          abort('browser-crashed: Target.detachedFromTarget storm');
        }
        slot.abortHandlers.clear();
      }
    });
  }
}

export async function createSharedBrowserRuntime(
  createBrowser: () => Promise<BrowserHandle>,
): Promise<SharedBrowserRuntime> {
  const browser = await createBrowser();
  const bridgeState = await createBridgeState(browser.client);
  const cdp = isRealCdpClient(browser.client) ? browser.client : undefined;
  const slot: SharedBrowserRuntime = {
    browser,
    bridgeState,
    cdp,
    crashed: false,
    shuttingDown: false,
    rebuilding: null,
    closingTargets: new Set(),
    abortHandlers: new Map(),
  };
  attachCrashListeners(slot);
  return slot;
}

export async function disposeSharedBrowserRuntime(
  slot: SharedBrowserRuntime,
  closeBrowser: boolean,
): Promise<void> {
  slot.shuttingDown = true;
  slot.offClose?.();
  slot.offDetached?.();
  slot.abortHandlers.clear();
  disposeBridgeState(slot.bridgeState);
  if (closeBrowser) {
    await slot.browser.close().catch(() => {});
  }
}

export async function ensureHealthyBrowser(
  slot: SharedBrowserRuntime,
  canRebuild: boolean,
  createBrowser: () => Promise<BrowserHandle>,
): Promise<void> {
  if (!slot.crashed || !canRebuild) return;
  if (!slot.rebuilding) {
    slot.rebuilding = (async () => {
      slot.offClose?.();
      slot.offDetached?.();
      disposeBridgeState(slot.bridgeState);
      await slot.browser.close().catch(() => {});
      const browser = await createBrowser();
      const bridgeState = await createBridgeState(browser.client);
      slot.browser = browser;
      slot.bridgeState = bridgeState;
      slot.cdp = isRealCdpClient(browser.client) ? browser.client : undefined;
      slot.crashed = false;
      slot.closingTargets.clear();
      attachCrashListeners(slot);
    })().finally(() => {
      slot.rebuilding = null;
    });
  }
  await slot.rebuilding;
}

export interface FinalizeSpecDiagnosticsOptions {
  ctx: SpecExecutionContext;
  wt9: DomCaptureHandle | null;
  succeeded: boolean;
  armed: boolean;
  screenshotMode: ScreenshotMode;
  video: boolean;
  diagnosticsRef?: { current?: SpecDiagnostics };
  consoleBaseUrl?: string;
  runId?: string;
  frameStrategy?: FrameStrategy;
}

export async function finalizeSpecDiagnostics(
  options: FinalizeSpecDiagnosticsOptions,
): Promise<void> {
  const { ctx, wt9, succeeded, armed } = options;
  const { page, capture } = ctx;
  const traceFrames = await finalizeSpecCapture(capture, page, {
    screenshot: options.screenshotMode,
    video: options.video,
    failed: !succeeded,
  });
  const wt9Final = wt9 ? await wt9.finalize().catch(() => null) : null;
  if (wt9Final) {
    if (wt9Final.snapshots.length > 0) {
      capture.artifacts.domSnapshots = wt9Final.snapshots.map((s) => s.html);
      capture.artifacts.axTrees = wt9Final.snapshots.map((s) => s.ax);
    }
    const mutationFiles = wt9Final.frames.filter((f) => f.kind === 'mutation').map((f) => f.file);
    const forcedFiles = wt9Final.frames
      .filter((f) => f.kind === 'anchor-forced')
      .map((f) => f.file);
    if (mutationFiles.length > 0) capture.artifacts.mutationFrames = mutationFiles;
    if (forcedFiles.length > 0) capture.artifacts.forcedFrames = forcedFiles;
    for (const f of wt9Final.frames)
      traceFrames.frameIndex.push({ file: f.file, at: f.at, kind: f.kind });
  }
  if (!options.diagnosticsRef) return;

  let captureFailure: string | undefined;
  try {
    const sessionId = await page.evaluate(
      'window.__NOP_DEBUGGER_API__ && window.__NOP_DEBUGGER_API__.sessionId || ""',
      2_000,
    );
    let replay: SpecReplayView | undefined;
    let traceSession: unknown;
    if (armed) {
      if (succeeded) {
        await stopSpecRecording(page);
      } else {
        const captured = await captureSpecTrace(page, ctx.getKernelEventCounts());
        replay = captured.view ?? undefined;
        traceSession = captured.session;
      }
    }
    const diagnostics: SpecDiagnostics = {};
    if (sessionId) diagnostics.sessionId = String(sessionId);
    if (!succeeded) {
      try {
        const snapshot = await captureProbeSnapshot(page, ctx.collectProbeSeeds());
        if (
          snapshot.entries.some((entry) => {
            if (entry.state !== 'ok' || entry.result === null || typeof entry.result !== 'object')
              return false;
            const inner = (entry.result as { result?: unknown }).result;
            return inner !== null && typeof inner === 'object';
          })
        ) {
          const probeName = `${capture.base}.probe.json`;
          writeFileSync(
            path.join(capture.dir, probeName),
            JSON.stringify(
              {
                ...snapshot,
                note: 'collected runner-side at spec settle (window closed); kernel absent seeds record per-entry errors',
              },
              null,
              2,
            ),
          );
          capture.artifacts.probe = probeName;
        }
      } catch {
        // best-effort forensics
      }
    }
    if (replay) diagnostics.replay = replay;
    if (!succeeded && options.consoleBaseUrl && options.runId) {
      diagnostics.replayUrl = `${options.consoleBaseUrl}/__flux_test__#/runs/${options.runId}`;
    }
    if (Object.keys(diagnostics).length > 0) options.diagnosticsRef.current = diagnostics;
    if (!succeeded && traceSession) {
      try {
        const { session } = summarizeSessionForTrace(traceSession);
        const name = `${capture.base}.session.json`;
        const payload: TraceSessionFile = {
          version: 1,
          redaction: TRACE_REDACTION_NOTE,
          session,
          frames: traceFrames.frameIndex,
          ...(traceFrames.framesTruncated ? { framesTruncated: true } : {}),
          ...(capture.videoTruncated ? { videoTruncated: true } : {}),
          ...(wt9Final && wt9Final.snapshots.length > 0
            ? {
                domSnapshots: wt9Final.snapshots as TraceDomSnapshotRef[],
                ...(wt9Final.snapshotTruncated ? { domTruncated: true } : {}),
                ...(wt9Final.snapshotSkippedOversize > 0
                  ? { domSkippedOversize: wt9Final.snapshotSkippedOversize }
                  : {}),
                frameStrategy: options.frameStrategy ?? 'off',
                ...(wt9Final.mutationTruncated ? { mutationTruncated: true } : {}),
                ...(wt9Final.forcedTruncated ? { forcedTruncated: true } : {}),
              }
            : {}),
        };
        writeFileSync(path.join(capture.dir, name), JSON.stringify(payload, null, 2));
        capture.artifacts.session = name;
      } catch (err) {
        captureFailure = `trace payload write failed: ${err instanceof Error ? err.message : String(err)}`;
      }
    }
  } catch (err) {
    captureFailure = `diagnostics capture failed (page gone): ${err instanceof Error ? err.message : String(err)}`;
  }
  if (captureFailure) {
    options.diagnosticsRef.current = {
      ...(options.diagnosticsRef.current ?? {}),
      captureError: captureFailure,
    };
  }
}
