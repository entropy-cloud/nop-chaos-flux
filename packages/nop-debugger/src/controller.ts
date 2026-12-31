import type {
  ActionContext,
  ActionScope,
  ComponentHandleRegistry,
  RendererEnv,
  RendererPlugin,
  RendererRuntime,
} from '@nop-chaos/flux-core';
import { setStrictValidationGlobal } from '@nop-chaos/flux-core';
import { exposeRequestCorrelationWindowApi } from './request-correlation.js';
import { appendActionErrorEvent, createDebuggerPlugin, decorateDebuggerEnv } from './adapters.js';
import { appendActionScopeSnapshotEvent } from './action-scope-snapshot-event.js';
import {
  createSchemaPatchAuditRecorder,
  validateSchemaPatchShape,
  type PatchTargetResolvers,
} from './schema-patch.js';
import { createAutomationApi, registerAutomationApi } from './automation.js';
import {
  buildGetComponentTree,
  buildInspectByCid,
  buildInspectByElement,
  buildEvaluateNodeExpression,
} from './controller-component-inspector.js';
import {
  createRequestInstanceIdFactory,
  createSessionId,
  loadPersistedMinimized,
  loadPersistedPanelOpen,
  loadPersistedPosition,
  persistMinimized,
  persistPanelOpen,
  persistPosition,
  readWindowConfig,
  waitForDebuggerEvent,
  DEFAULT_POSITION,
} from './controller-helpers.js';
import {
  applyEventQuery,
  buildInteractionTrace,
  buildNodeDiagnostics,
  buildOverview,
  buildSessionExport,
  createDiagnosticReport,
  getLatestFailedAction,
  getLatestFailedRequest,
  getNodeAnomalies,
  getRecentFailures,
} from './diagnostics.js';
import {
  explainNodeAsync,
  explainNodeFailure,
  explainNodeMeta,
  explainNodeValue,
} from './explanations.js';
import { normalizeRedactionOptions, redactData } from './redaction.js';
import { createForestSnapshotCollector } from './snapshot-repository.js';
import { buildShareProvenanceInput, createProvenanceIndex, queryProvenanceOrEmpty, type ProvenanceIndex, type ProvenanceQuery } from './provenance.js';
import { createAssertionBridge } from './assertion-bridge.js';
import { createWhyBridge } from './why-bridge.js';
import { createSessionBridge } from './session-bridge.js';
import { resolveKernelPerfSource } from './kernel-perf-source.js';
import { wireGatewayController } from './gateway-controller.js';
import type { NopDebuggerGatewayApi } from './gateway-controller.js';
import type { DevSession } from './protocol/types.js';
import { projectShareEvidence } from './share-evidence.js';
import { createDependencyGraph } from './dependency-graph.js';
import { createStaticDependencySeeder } from './static-seeding.js';
import { suggestSelector } from './selector-suggest.js';
import { createPreviewController, type PreviewController } from './preview-controller.js';
import { createIncrementalCapturer } from './capture/screenshot.js';
import { createCdpChannelRegistry } from './capture/cdp-channel.js';
import { createDebuggerStore } from './store.js';
import type {
  NopComponentInspectResult,
  NopDebugEventQuery,
  NopDebuggerAnyTab,
  NopDebuggerAutomationApi,
  NopDebuggerController,
  NopDebuggerOptions,
  NopDebuggerPanelTabDescriptor,
  NopDebuggerSessionExportOptions,
  NopSchemaPatch,
  NopSchemaPatchApplier,
  NopSchemaPatchAuditEntry,
  NopDiagnosticReportOptions,
  NopInteractionTraceQuery,
  NopNodeDiagnosticsOptions,
  NopWaitForEventOptions,
} from './types.js';

export function createNopDebugger(options: NopDebuggerOptions = {}): NopDebuggerController {
  // R1.2 (plan 2713): expose the default-off request/error correlation window API
  // so e2e specs and host integrations can opt in per page. No behavior change here.
  exposeRequestCorrelationWindowApi();
  const windowConfig = readWindowConfig();
  const enabled = options.enabled ?? windowConfig.enabled;
  const capturePerformance = options.capturePerformance ?? enabled;
  const debuggerId = options.id ?? 'default';
  const sessionId = createSessionId(debuggerId);
  const maxEvents = options.maxEvents ?? 400;
  const exposeAutomationApi = options.exposeAutomationApi ?? false;
  const redaction = normalizeRedactionOptions(options.redaction);
  const persistedPosition = loadPersistedPosition(debuggerId);
  const persistedPanelOpen = loadPersistedPanelOpen(debuggerId);
  const persistedMinimized = loadPersistedMinimized(debuggerId);
  const initialPosition = persistedPosition ?? windowConfig.position;
  const initialPanelOpen = persistedPanelOpen ?? windowConfig.defaultOpen;
  // ux-r6 G-1：持久化位置或显式 position 配置存在即 floating；否则按 windowConfig 停靠（默认 bottom-left）
  const initialDock =
    persistedPosition ?? windowConfig.position ? ('floating' as const) : windowConfig.dock;
  const storePosition = initialPosition ?? DEFAULT_POSITION;

  // Host-registered panel tabs (AI-agnostic seam). Registry + listeners live
  // outside the event snapshot store: tab registration is chrome state, not
  // diagnostics state.
  const panelTabs = new Map<string, NopDebuggerPanelTabDescriptor>();
  const panelTabListeners = new Set<() => void>();
  // Cached list identity for useSyncExternalStore getSnapshot stability.
  let panelTabList: NopDebuggerPanelTabDescriptor[] = [];
  const notifyPanelTabListeners = () => {
    panelTabList = [...panelTabs.values()];
    for (const listener of panelTabListeners) listener();
  };

  // Schema patch state (AD-3): fail-closed bookkeeping. The host applier owns
  // schema-state atomicity; the debugger owns validation, audit, and the
  // active-patch table.
  const patchAudit = createSchemaPatchAuditRecorder();
  const activePatches = new Map<string, { revertToken: string }>();
  let schemaPatchApplier: NopSchemaPatchApplier | null = null;
  const patchTargetResolvers: PatchTargetResolvers = {
    inspectByCid: (cid) => {
      const hit = currentInspectByCid(cid);
      return hit ? { cid: hit.cid } : undefined;
    },
    getComponentTree: () => currentGetComponentTree(),
  };

  const store = createDebuggerStore({
    enabled,
    sessionId,
    maxEvents,
    defaultOpen: initialPanelOpen,
    defaultTab: windowConfig.defaultTab,
    position: storePosition,
    dock: initialDock,
    errorBufferKeepEarliest: options.errorBuffer?.keepEarliest ?? 3,
    errorBufferKeepLatest: options.errorBuffer?.keepLatest ?? 5,
  });
  store.subscribe(() => {
    if (autoScreenshotMode !== 'on-step' || typeof document === 'undefined') return;
    const latest = store.getSnapshot().events[0];
    if (!latest || latest.kind !== 'action:end' || latest.screenshotId) return;
    void (async () => {
      try {
        const rect = document.body.getBoundingClientRect();
        const { result } = await incrementalCapturer.capture({ root: document.body, width: rect.width, height: rect.height });
        store.updateEvent(latest.id, { screenshotId: result.id });
      } catch (error) {
        // auto screenshots are best-effort; record the failure cause on the event
        store.updateEvent(latest.id, {
          detail: `auto screenshot failed cause: ${error instanceof Error ? error.message : String(error)}`,
        });
      }
    })();
  });

  if (persistedMinimized) {
    store.minimize();
  }

  const requestState = new Map<
    string,
    {
      startedAt: number;
      requestInstanceId: string;
      interactionId?: string;
      nodeId?: string;
      path?: string;
    }
  >();
  const nextRequestInstanceId = createRequestInstanceIdFactory();
  let componentRegistry: ComponentHandleRegistry | undefined;
  let runtime: RendererRuntime | undefined;
  let snapshotCollector: ReturnType<typeof createForestSnapshotCollector> | undefined;
  let snapshotCollectorRuntime: RendererRuntime | undefined; // same-runtime reuse keeps epochs
  let snapshotObserverDisposer: (() => void) | undefined;
  const provenanceIndex: ProvenanceIndex | undefined = enabled
    ? createProvenanceIndex({
        maxExecutions: options.maxProvenanceExecutions,
        maxCommits: options.maxProvenanceCommits,
      })
    : undefined;
  let previewController: PreviewController | undefined;
  let latestDomShadow: ReturnType<typeof import('./dom-shadow.js').captureDomShadow> | undefined;
  const incrementalCapturer = createIncrementalCapturer();
  const cdpChannel = createCdpChannelRegistry();
  let autoScreenshotMode: 'on-step' | 'on-change' | 'off' = 'off';
  const getRuntime = () => runtime;
  const getKernelPerf = () => resolveKernelPerfSource({
      getTree: () => currentGetComponentTree(),
      getDebugData: (cid) => componentRegistry?.getHandleDebugData?.(cid) ?? undefined, getHandle: (cid) => componentRegistry?.getHandleByCid?.(cid) ?? undefined,
      getActionRootScope: () => (typeof runtime?.getActionRootScope === 'function' ? runtime.getActionRootScope() : undefined) as { store?: unknown } | undefined,
    });
  let currentInspectByCid = buildInspectByCid(componentRegistry, getRuntime);

  const dependencyGraph = createDependencyGraph();
  const staticDependencySeeder = createStaticDependencySeeder({
    graph: dependencyGraph,
    getTreeEntries: () => currentGetComponentTree(),
    getDebugData: (cid) => componentRegistry?.getHandleDebugData?.(cid),
  });
  const sessionBridge = createSessionBridge({
    sessionId,
    redaction,
    store,
    getCollector: () => snapshotCollector ?? null,
    getRuntime: () => runtime,
    getLatestScopes: () => snapshotCollector?.getLatest()?.scopes ?? null,
    getKernelPerf,
    getCdpChannel: () => cdpChannel.active(),
    ...(options.gateway?.diagnosticUpload
      ? { diagnosticUpload: () => gatewayApi?.shareDiagnostics() }
      : {}),
  });
  const whyBridge = createWhyBridge({
    getRuntime,
    explainValue: (cid: number, expression: string) => explainValue({ cid, field: expression }) as never,
    store,
    inspectByCid: (cid: number) => currentInspectByCid(cid),
    explainMeta: (cid: number, field) => explainMeta({ cid, field }) as never,
    getSnapshotCollector: () => snapshotCollector ?? null,
    dependencyGraph,
    captureEvidence: (options) => assertionBridge.captureScreenshot({ tag: options.tag, fresh: options.fresh }),
  });
  const assertionBridge = createAssertionBridge({
    onDispatched: (action: unknown, ctx?: unknown) => sessionBridge.recordDispatch(action, ctx),
    onFrame: (bytesBase64: string) => sessionBridge.addVideoFrame(bytesBase64),
    isVideoRecording: () => sessionBridge.isVideoRecording(),
    getRuntime,
    store,
    inspectByCid: (cid: number) => currentInspectByCid(cid),
    getLatestSnapshotScopes: () => snapshotCollector?.getLatest()?.scopes ?? null,
    incrementalCapturer,
  });
  let currentInspectByElement = buildInspectByElement(componentRegistry, getRuntime);
  let currentGetComponentTree = buildGetComponentTree(componentRegistry, getRuntime);
  let currentEvaluateNodeExpression = buildEvaluateNodeExpression(currentInspectByCid);

  const getSnapshot = () => store.getSnapshot();
  const getOverview = () => buildOverview(getSnapshot().events);
  const queryEvents = (query?: NopDebugEventQuery) => applyEventQuery(getSnapshot().events, query);
  const getLatestEvent = (query?: NopDebugEventQuery) => queryEvents({ ...query, limit: 1 })[0];
  const getLatestError = () => getLatestEvent({ group: 'error' });
  const getEarliestErrors = () => getSnapshot().pinnedErrors.earliest;
  const getLatestErrors = () => getSnapshot().pinnedErrors.latest;
  const getPinnedErrors = () => getSnapshot().pinnedErrors;
  const getNodeDiagnostics = (nodeOptions: NopNodeDiagnosticsOptions) =>
    buildNodeDiagnostics(getSnapshot().events, nodeOptions);
  const getInteractionTrace = (traceQuery: NopInteractionTraceQuery) =>
    buildInteractionTrace(getSnapshot().events, traceQuery);
  const getLatestFailedRequestSummary = () => getLatestFailedRequest(getSnapshot().events);
  const getLatestFailedActionSummary = () => getLatestFailedAction(getSnapshot().events);
  const getNodeAnomaliesSummary = (nodeOptions: NopNodeDiagnosticsOptions) =>
    getNodeAnomalies(getSnapshot().events, nodeOptions);
  const getRecentFailuresSummary = (options?: { sinceTimestamp?: number; limit?: number }) =>
    getRecentFailures(getSnapshot().events, options);
  const getAsyncOwnerDebugSnapshot = () =>
    runtime?.getAsyncOwnerDebugSnapshot?.() ?? { owners: [] };
  const listFormStoreDiagnosticsOwners = () =>
    runtime?.getFormStoreDiagnosticsBridge?.().listOwners() ?? [];
  const startFormStoreDiagnosticsSession = (
    query: Parameters<NopDebuggerController['startFormStoreDiagnosticsSession']>[0],
    options?: Parameters<NopDebuggerController['startFormStoreDiagnosticsSession']>[1],
  ): boolean => runtime?.getFormStoreDiagnosticsBridge?.().startSession(query, options) ?? false;
  const stopFormStoreDiagnosticsSession = (
    query: Parameters<NopDebuggerController['stopFormStoreDiagnosticsSession']>[0],
  ): boolean => runtime?.getFormStoreDiagnosticsBridge?.().stopSession(query) ?? false;
  const clearFormStoreDiagnosticsSession = (
    query: Parameters<NopDebuggerController['clearFormStoreDiagnosticsSession']>[0],
  ): boolean => runtime?.getFormStoreDiagnosticsBridge?.().clearSession(query) ?? false;
  const getFormStoreDiagnosticsSnapshot = (
    query: Parameters<NopDebuggerController['getFormStoreDiagnosticsSnapshot']>[0],
  ) => runtime?.getFormStoreDiagnosticsBridge?.().getSnapshot(query);
  const explainValue = (query: Parameters<NopDebuggerController['explainNodeValue']>[0]) =>
    explainNodeValue({
      query,
      inspect: currentInspectByCid(query.cid),
      redaction,
    });
  const explainMeta = (query: Parameters<NopDebuggerController['explainNodeMeta']>[0]) =>
    explainNodeMeta({
      query,
      inspect: currentInspectByCid(query.cid),
      redaction,
    });
  const explainFailure = (query?: Parameters<NopDebuggerController['explainNodeFailure']>[0]) =>
    explainNodeFailure({
      query,
      inspectByCid: currentInspectByCid,
      events: getSnapshot().events,
    });
  const explainAsyncSummary = (query?: Parameters<NopDebuggerController['explainNodeAsync']>[0]) =>
    explainNodeAsync({
      query,
      inspectByCid: currentInspectByCid,
      asyncSnapshot: getAsyncOwnerDebugSnapshot(),
    });
  const createReport = (reportOptions?: NopDiagnosticReportOptions) =>
    createDiagnosticReport(debuggerId, getSnapshot(), reportOptions);
  const exportSession = (sessionOptions?: NopDebuggerSessionExportOptions) =>
    buildSessionExport(debuggerId, sessionId, getSnapshot(), redaction, sessionOptions);
  const exportShareEvidence = (sessionOptions?: NopDebuggerSessionExportOptions) => {
    const events = applyEventQuery(getSnapshot().events, { ...sessionOptions?.query, limit: undefined });
    const provenance = buildShareProvenanceInput(provenanceIndex?.query({}));
    return projectShareEvidence(events, {
      eventLimit: sessionOptions?.eventLimit ?? sessionOptions?.query?.limit,
      ...(options.shareSourceStore ? { sources: { store: options.shareSourceStore, locate: () => undefined } } : {}),
      ...(provenance ? { provenance } : {}),
    });
  };
  const queryExecutionProvenance = (query: ProvenanceQuery = {}) =>
    queryProvenanceOrEmpty(provenanceIndex, query);
  const waitForEvent = (waitOptions?: NopWaitForEventOptions) =>
    waitForDebuggerEvent(store.subscribe, getLatestEvent, waitOptions);

  const automation: NopDebuggerAutomationApi = createAutomationApi({
    controllerId: debuggerId,
    sessionId,
    getSnapshot,
    getOverview,
    queryEvents,
    getLatestEvent,
    getLatestError,
    getEarliestErrors,
    getLatestErrors,
    getPinnedErrors,
    getNodeDiagnostics,
    getInteractionTrace,
    getLatestFailedRequest: getLatestFailedRequestSummary,
    getLatestFailedAction: getLatestFailedActionSummary,
    getNodeAnomalies: getNodeAnomaliesSummary,
    getRecentFailures: getRecentFailuresSummary,
    getAsyncOwnerDebugSnapshot,
    listFormStoreDiagnosticsOwners,
    startFormStoreDiagnosticsSession,
    stopFormStoreDiagnosticsSession,
    clearFormStoreDiagnosticsSession,
    getFormStoreDiagnosticsSnapshot,
    createDiagnosticReport: createReport,
    exportSession,
    waitForEvent,
    getStability: () => {
      const tracker = runtime?.getStabilityTracker?.();
      if (!tracker) return { stable: true, counters: {} };
      const snapshot = tracker.getSnapshot();
      return { stable: snapshot.stable, degraded: snapshot.degraded, counters: { ...snapshot.counters } };
    },
    getSnapshotAt: (epoch: number) => snapshotCollector?.getSnapshotAt(epoch) ?? null,
    getSnapshotEpochs: () => snapshotCollector?.getEpochs() ?? [],
    enterPreview: (epoch: number) => previewController?.enterPreview(epoch) ?? false,
    leavePreview: () => previewController?.leavePreview(),
    setPreviewPinned: (pin: boolean) => previewController?.setPinned(pin),
    isPreviewActive: () => previewController?.isActive() ?? false,
    screenshot: (options?: { cid?: string; selector?: string; format?: 'png' | 'webp'; scale?: number; tag?: string; fresh?: boolean }) => assertionBridge.captureScreenshot(options),
    setAutoScreenshotMode: (mode: 'on-step' | 'on-change' | 'off') => {
      autoScreenshotMode = mode;
    },
    waitFor: (predicate: never, options?: { timeoutMs?: number; intervalMs?: number; stableGate?: boolean }) => assertionBridge.waitFor(predicate, options),
    waitForScopePath: (predicate: { scopeId?: string; path: string; op: 'eq' | 'ne' | 'truthy' | 'defined'; value?: unknown }, options?: { timeoutMs?: number; intervalMs?: number; stableGate?: boolean }) => assertionBridge.waitForScopePath(predicate, options),
    dispatch: (action: unknown, ctx?: Record<string, unknown>) => assertionBridge.dispatch(action, ctx),
    compareScreenshot: (baselineKey: string, options?: { maxDiffRatio?: number }) => assertionBridge.compareScreenshot(baselineKey, options),
    putBaseline: (options?: { ignoreRegions?: Array<{ x: number; y: number; width: number; height: number; reason?: string }> }) => assertionBridge.putBaseline(options),
    why: (cid: number) => whyBridge.why(cid),
    startRecording: () => sessionBridge.startRecording(),
    stopRecording: () => sessionBridge.stopRecording(),
    replaySession: sessionBridge.replaySession,
    recordVideo: (options?: { fps?: number }) => sessionBridge.recordVideo(options),
    stopRecordingVideo: () => sessionBridge.stopRecordingVideo(),
    collectDiagnosticBundle: (session: DevSession) => sessionBridge.collectDiagnosticBundle(session),
    replayDiagnosticBundle: sessionBridge.replayDiagnosticBundle,
    exportShareEvidence,
    queryExecutionProvenance,
    buildAiRepairInput: (input: never) => sessionBridge.buildAiRepairInput(input),
    // mmr M5 T4-1: first call seeds the cold graph's static edges once-per-controller.
    queryDependencyImpact: async (path: string) => staticDependencySeeder.queryImpact(path),
    // WT6: reaction registry snapshot straight off the attached runtime (no
    // why-bridge/dependency-graph reconstruction); empty registry when absent.
    reactionSnapshot: async () => runtime?.getReactionDebugSnapshot?.() ?? { reactions: [] },
    suggestSelector: async (cid: string) => suggestSelector(cid),
    // [WA-debugger-002] mutation 面单源：引用 controller 同名成员，避免
    // 「store 调用 + persist 调用」方法体在 automation/controller 双面逐字双写；
    // controller 于下方构建，此处闭包仅在构造完成后被调用。
    clear: () => controller.clear(),
    pause: () => controller.pause(),
    resume: () => controller.resume(),
    show: () => controller.show(),
    hide: () => controller.hide(),
    minimize: () => controller.minimize(),
    unminimize: () => controller.unminimize(),
    toggle: () => controller.toggle(),
    setActiveTab: (tab) => controller.setActiveTab(tab),
    setPanelPosition: (position) => controller.setPanelPosition(position),
    // inspect/evaluate 三方法保留 redaction 包裹：window 暴露面消毒（刻意差异）
    inspectByCid(cid: number) {
      const raw = currentInspectByCid(cid);
      return raw ? (redactData(raw, redaction) as NopComponentInspectResult) : undefined;
    },
    inspectByElement(element: HTMLElement) {
      const raw = currentInspectByElement(element);
      return raw ? (redactData(raw, redaction) as NopComponentInspectResult) : undefined;
    },
    evaluateNodeExpression(args: { cid: number; expression: string }) {
      const raw = currentEvaluateNodeExpression(args);
      if (!raw.ok || raw.value === undefined) {
        return raw;
      }
      return {
        ...raw,
        value: redactData(raw.value, redaction),
      };
    },
    explainNodeValue: explainValue,
    explainNodeMeta: explainMeta,
    explainNodeFailure: explainFailure,
    explainNodeAsync: explainAsyncSummary,
  });

  const plugin: RendererPlugin = createDebuggerPlugin(
    store,
    enabled,
    enabled
      ? (event, kernelEventId) => {
          provenanceIndex?.recordExecution(event, kernelEventId);
        }
      : undefined,
  );

  const gatewayApi = options.gateway
    ? wireGatewayController({ store, gateway: options.gateway })
    : undefined;

  // R3.1（plan 2719）：gateway 接线时安装页面级请求关联（默认关）——
  // resolveRecordingSession 缝读 gateway 快照中的活跃录制会话，页面全部 fetch
  // （真实业务交互）注入四头 → 服务端 recorder 记账。幂等（单例 wrapper）。
  if (gatewayApi) {
    const win = globalThis as unknown as Record<string, unknown>;
    const correlationApi = win.__NOP_REQUEST_CORRELATION__ as
      | { install?: (opts: Record<string, unknown>) => boolean }
      | undefined;
    correlationApi?.install?.({
      resolveRecordingSession: () =>
        (gatewayApi as NopDebuggerGatewayApi).snapshot().recording.recordingSessionId ?? null,
    });
  }

  const controller = {
    id: debuggerId,
    enabled,
    plugin,
    sessionId,
    automation,
    gateway: gatewayApi,
    decorateEnv(env: RendererEnv) {
        return decorateDebuggerEnv({
          enabled,
          capturePerformance,
          env,
          store,
          redaction,
        requestState,
        nextRequestInstanceId,
        getStabilityTracker: () => runtime?.getStabilityTracker?.(),
        onApiFrame: (frame) => sessionBridge.recordApiFrame(frame),
      });
    },
    onActionError(error: unknown, ctx: ActionContext) {
      appendActionErrorEvent(store, error, ctx, enabled);
    },
    show() {
      store.show();
      persistPanelOpen(debuggerId, true);
    },
    hide() {
      store.hide();
      persistPanelOpen(debuggerId, false);
    },
    minimize() {
      store.minimize();
      persistMinimized(debuggerId, true);
    },
    unminimize() {
      store.unminimize();
      persistMinimized(debuggerId, false);
    },
    toggle() {
      store.toggle();
      const snap = store.getSnapshot();
      persistPanelOpen(debuggerId, snap.panelOpen);
    },
    clear() {
      store.clear();
    },
    pause() {
      store.pause();
    },
    resume() {
      store.resume();
    },
    setActiveTab(tab: NopDebuggerAnyTab) {
      store.setActiveTab(tab);
    },
    registerPanelTab(descriptor: NopDebuggerPanelTabDescriptor) {
      if (!descriptor.id.startsWith('x-')) {
        throw new Error(`[nop-debugger] panel tab id must use the "x-" prefix: ${descriptor.id}`);
      }
      if (panelTabs.has(descriptor.id)) {
        throw new Error(`[nop-debugger] panel tab id already registered: ${descriptor.id}`);
      }
      panelTabs.set(descriptor.id, descriptor);
      notifyPanelTabListeners();
      return () => {
        if (panelTabs.get(descriptor.id) === descriptor) {
          panelTabs.delete(descriptor.id);
          notifyPanelTabListeners();
        }
      };
    },
    getPanelTabs: () => panelTabList,
    subscribePanelTabs(listener: () => void) {
      panelTabListeners.add(listener);
      return () => {
        panelTabListeners.delete(listener);
      };
    },
    validateSchemaPatch(patch: NopSchemaPatch) {
      const result = validateSchemaPatchShape(patch, { controllerId: debuggerId }, patchTargetResolvers);
      patchAudit.append(
        'validate',
        result.ok,
        typeof patch?.id === 'string' && patch.id ? patch.id : '(none)',
        result.ok ? undefined : result.errors.join('; '),
      );
      return result;
    },
    registerSchemaPatchApplier(applier: NopSchemaPatchApplier) {
      if (schemaPatchApplier) {
        throw new Error('[nop-debugger] schema patch applier already registered');
      }
      schemaPatchApplier = applier;
      return () => {
        if (schemaPatchApplier === applier) {
          schemaPatchApplier = null;
        }
      };
    },
    async applySchemaPatch(patch: NopSchemaPatch) {
      const patchId = typeof patch?.id === 'string' && patch.id ? patch.id : '(none)';
      const validation = validateSchemaPatchShape(patch, { controllerId: debuggerId }, patchTargetResolvers);
      patchAudit.append(
        'validate',
        validation.ok,
        patchId,
        validation.ok ? undefined : validation.errors.join('; '),
      );
      if (!validation.ok) {
        patchAudit.append('reject', false, patchId, 'validation failed');
        throw new Error(`schema patch rejected: ${validation.errors.join('; ')}`);
      }
      if (!schemaPatchApplier) {
        patchAudit.append('reject', false, patchId, 'no applier');
        throw new Error('schema patch rejected: no applier registered');
      }
      try {
        const { revertToken } = await schemaPatchApplier.apply(patch);
        activePatches.set(patch.id, { revertToken });
        patchAudit.append('apply', true, patchId);
      } catch (error) {
        patchAudit.append('apply', false, patchId, error instanceof Error ? error.message : String(error));
        throw error;
      }
    },
    async revertSchemaPatch(patchId: string) {
      const active = activePatches.get(patchId);
      if (!active) {
        patchAudit.append('revert', false, patchId, 'no active patch');
        throw new Error(`schema patch revert rejected: no active patch ${patchId}`);
      }
      if (!schemaPatchApplier) {
        patchAudit.append('revert', false, patchId, 'no applier');
        throw new Error('schema patch revert rejected: no applier registered');
      }
      try {
        await schemaPatchApplier.revert(active.revertToken);
        activePatches.delete(patchId);
        patchAudit.append('revert', true, patchId);
      } catch (error) {
        patchAudit.append('revert', false, patchId, error instanceof Error ? error.message : String(error));
        throw error;
      }
    },
    getSchemaPatchAudit: (): NopSchemaPatchAuditEntry[] => patchAudit.list(),
    setPanelPosition(position: { x: number; y: number }) {
      store.setPosition(position);
      persistPosition(debuggerId, position);
    },
    toggleFilter(filter) {
      store.toggleFilter(filter);
    },
    queryEvents,
    getLatestEvent,
    getLatestError,
    getEarliestErrors,
    getLatestErrors,
    getPinnedErrors,
    getNodeDiagnostics,
    getInteractionTrace,
    getLatestFailedRequest: getLatestFailedRequestSummary,
    getLatestFailedAction: getLatestFailedActionSummary,
    getNodeAnomalies: getNodeAnomaliesSummary,
    getRecentFailures: getRecentFailuresSummary,
    getAsyncOwnerDebugSnapshot,
    listFormStoreDiagnosticsOwners,
    startFormStoreDiagnosticsSession,
    stopFormStoreDiagnosticsSession,
    clearFormStoreDiagnosticsSession,
    getFormStoreDiagnosticsSnapshot,
    getOverview,
    createDiagnosticReport: createReport,
    exportSession,
    exportShareEvidence,
    queryExecutionProvenance,
    registerReplayTarget: sessionBridge.registerReplayTarget,
    waitForEvent,
    registerCdpChannel: (hook) => cdpChannel.register(hook),
    explainNodeValue: explainValue,
    explainNodeMeta: explainMeta,
    explainNodeFailure: explainFailure,
    explainNodeAsync: explainAsyncSummary,
    setRuntime(nextRuntime: RendererRuntime | null) {
      runtime = nextRuntime ?? undefined;
      snapshotObserverDisposer?.();
      snapshotObserverDisposer = undefined;
      if (enabled && runtime?.registerStoreWriteObserver && runtime.getLiveScopeIds) {
        // single-line rebuild guard: only a real runtime change discards the epoch ring
        if (!snapshotCollector || snapshotCollectorRuntime !== runtime) { snapshotCollectorRuntime = runtime; snapshotCollector = createForestSnapshotCollector({ runtimeId: runtime.runtimeId, pruneScopeIds: () => runtime?.getLiveScopeIds?.() ?? [] }); }
        snapshotObserverDisposer = runtime.registerStoreWriteObserver({
          onWrite: (event) => {
            snapshotCollector!.observe(event);
            provenanceIndex?.recordCommit(event);
            for (const path of event.change.paths) {
              dependencyGraph.recordWriteEdge(event.scopeId ?? '__anonymous__', path);
            }
          },
        });
        previewController ??= createPreviewController({
          getSnapshotAt: (epoch) => snapshotCollector?.getSnapshotAt(epoch) ?? null,
          getLatestShadow: () => latestDomShadow ?? null,
        });
      }
      currentInspectByCid = buildInspectByCid(componentRegistry, getRuntime);
      currentInspectByElement = buildInspectByElement(componentRegistry, getRuntime);
      currentEvaluateNodeExpression = buildEvaluateNodeExpression(currentInspectByCid);
      store.setStrictMode(runtime?.strictMode ?? false);
    },
    subscribe(listener: () => void) {
      return store.subscribe(listener);
    },
    getSnapshot,
    setComponentRegistry(registry: ComponentHandleRegistry | null) {
      if (componentRegistry) {
        componentRegistry.setDebugEnabled?.(false);
      }
      componentRegistry = registry ?? undefined;
      if (componentRegistry) {
        componentRegistry.setDebugEnabled?.(enabled);
      }
      currentInspectByCid = buildInspectByCid(componentRegistry, getRuntime);
      currentInspectByElement = buildInspectByElement(componentRegistry, getRuntime);
      currentGetComponentTree = buildGetComponentTree(componentRegistry, getRuntime);
      currentEvaluateNodeExpression = buildEvaluateNodeExpression(currentInspectByCid);
    },
    setActionScope(nextActionScope: ActionScope | null) {
      const actionScope = nextActionScope ?? undefined;
      if (enabled && actionScope) {
        appendActionScopeSnapshotEvent({
          store,
          actionScope,
        });
      }
    },
    setStrictMode(enabled: boolean) {
      setStrictValidationGlobal(enabled);
      store.setStrictMode(enabled);
    },
    getComponentTree() {
      return currentGetComponentTree();
    },
    inspectByCid(cid: number) {
      return currentInspectByCid(cid);
    },
    inspectByElement(element: HTMLElement) {
      return currentInspectByElement(element);
    },
    evaluateNodeExpression(args: { cid: number; expression: string }) {
      return currentEvaluateNodeExpression(args);
    },
  } satisfies NopDebuggerController;

  if (exposeAutomationApi) {
    registerAutomationApi(debuggerId, automation);
  }

  return controller;
}

export { getNopDebuggerAutomationApi, installNopDebuggerWindowFlag, createNopDiagnosticReport } from './controller-public-api.js';
