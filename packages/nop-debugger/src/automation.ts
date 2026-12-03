import type { DevSession } from './protocol/types.js';
import type { AsyncOwnerDebugSnapshot, FormStoreDiagnosticsOptions, FormStoreDiagnosticsOwnerQuery, FormStoreDiagnosticsOwnerSummary, FormStoreDiagnosticsSnapshot, ReactionRegistryDebugSnapshot } from '@nop-chaos/flux-core';
import type {
  NopComponentInspectResult,
  NopDebugEvent,
  NopDebugEventQuery,
  NopNodeAsyncExplanation,
  NopNodeAsyncExplanationQuery,
  NopDebuggerAutomationApi,
  NopDebuggerController,
  NopDebuggerFailureSummary,
  NopDebuggerHub,
  NopDebuggerPinnedErrors,
  NopDebuggerSessionExport,
  NopDebuggerSessionExportOptions,
  NopDebuggerSnapshot,
  NopDebuggerTab,
  NopDebuggerWindowConfig,
  NopDiagnosticReport,
  NopDiagnosticReportOptions,
  NopExpressionEvaluationResult,
  NopInteractionTrace,
  NopInteractionTraceQuery,
  NopNodeAnomalySummary,
  NopNodeDiagnostics,
  NopNodeDiagnosticsOptions,
  NopNodeFailureExplanation,
  NopNodeFailureExplanationQuery,
  NopNodeMetaExplanation,
  NopNodeMetaExplanationQuery,
  NopNodeValueExplanation,
  NopNodeValueExplanationQuery,
  NopWaitForEventOptions,
  InstallNopDebuggerWindowFlagOptions,
} from './types.js';

export function createAutomationApi(input: {
  controllerId: string;
  sessionId: string;
  getSnapshot(): NopDebuggerSnapshot;
  getOverview(): ReturnType<NopDebuggerController['getOverview']>;
  queryEvents(query?: NopDebugEventQuery): NopDebugEvent[];
  getLatestEvent(query?: NopDebugEventQuery): NopDebugEvent | undefined;
  getLatestError(): NopDebugEvent | undefined;
  getEarliestErrors(): NopDebugEvent[];
  getLatestErrors(): NopDebugEvent[];
  getPinnedErrors(): NopDebuggerPinnedErrors;
  getNodeDiagnostics(options: NopNodeDiagnosticsOptions): NopNodeDiagnostics;
  getInteractionTrace(query: NopInteractionTraceQuery): NopInteractionTrace;
  getLatestFailedRequest(): NopDebuggerFailureSummary | undefined;
  getLatestFailedAction(): NopDebuggerFailureSummary | undefined;
  getNodeAnomalies(options: NopNodeDiagnosticsOptions): NopNodeAnomalySummary | undefined;
  getRecentFailures(options?: {
    sinceTimestamp?: number;
    limit?: number;
  }): NopDebuggerFailureSummary[];
  getAsyncOwnerDebugSnapshot(): AsyncOwnerDebugSnapshot;
  listFormStoreDiagnosticsOwners(): FormStoreDiagnosticsOwnerSummary[];
  startFormStoreDiagnosticsSession(
    query: FormStoreDiagnosticsOwnerQuery,
    options?: FormStoreDiagnosticsOptions,
  ): boolean;
  stopFormStoreDiagnosticsSession(query: FormStoreDiagnosticsOwnerQuery): boolean;
  clearFormStoreDiagnosticsSession(query: FormStoreDiagnosticsOwnerQuery): boolean;
  getFormStoreDiagnosticsSnapshot(
    query: FormStoreDiagnosticsOwnerQuery,
  ): FormStoreDiagnosticsSnapshot | undefined;
  createDiagnosticReport(options?: NopDiagnosticReportOptions): NopDiagnosticReport;
  exportSession(options?: NopDebuggerSessionExportOptions): NopDebuggerSessionExport;
  waitForEvent(options?: NopWaitForEventOptions): Promise<NopDebugEvent>;
  clear(): void;
  pause(): void;
  resume(): void;
  show(): void;
  hide(): void;
  toggle(): void;
  minimize(): void;
  unminimize(): void;
  setActiveTab(tab: NopDebuggerTab): void;
  setPanelPosition(position: { x: number; y: number }): void;
  inspectByCid(cid: number): NopComponentInspectResult | undefined;
  inspectByElement(element: HTMLElement): NopComponentInspectResult | undefined;
  evaluateNodeExpression(args: { cid: number; expression: string }): NopExpressionEvaluationResult;
  explainNodeValue(query: NopNodeValueExplanationQuery): NopNodeValueExplanation;
  explainNodeMeta(query: NopNodeMetaExplanationQuery): NopNodeMetaExplanation;
  explainNodeFailure(query?: NopNodeFailureExplanationQuery): NopNodeFailureExplanation;
  explainNodeAsync(query?: NopNodeAsyncExplanationQuery): NopNodeAsyncExplanation;
  getStability?(): { stable: boolean; degraded?: boolean; counters: Record<string, number> };
  getSnapshotAt?(epoch: number): unknown | null;
  getSnapshotEpochs?(): number[];
  enterPreview?(epoch: number): boolean;
  leavePreview?(): void;
  setPreviewPinned?(pin: boolean): void;
  isPreviewActive?(): boolean;
  screenshot?(options?: unknown): Promise<unknown>;
  setAutoScreenshotMode?(mode: 'on-step' | 'on-change' | 'off'): void;
  waitFor?(predicate: unknown, options?: { timeoutMs?: number; intervalMs?: number; stableGate?: boolean }): Promise<{ ok: boolean; attempts: number; durationMs: number; lastError?: string }>;
  waitForScopePath?(predicate: { scopeId?: string; path: string; op: 'eq' | 'ne' | 'truthy' | 'defined'; value?: unknown }, options?: { timeoutMs?: number; intervalMs?: number; stableGate?: boolean }): Promise<{ ok: boolean; attempts: number; durationMs: number; lastError?: string }>;
  dispatch?(action: unknown, ctx?: Record<string, unknown>): Promise<unknown>;
  compareScreenshot?(baselineKey: string, options?: { maxDiffRatio?: number }): Promise<{ match: boolean; diffRatio: number; missing?: boolean }>;
  putBaseline?(options?: { ignoreRegions?: Array<{ x: number; y: number; width: number; height: number; reason?: string }> }): Promise<{ key: string } | null>;
  why?(cid: number): Promise<{ verdict: string; confidence: string; parts: Array<{ category: string; verdict: string }>; evidence: Array<{ type: string; target: string; label: string }>; screenshotTag?: string }>;
  queryDependencyImpact?(path: string): Promise<{ cids: string[]; paths: string[]; degradedToPathQuery: boolean }>;
  reactionSnapshot?(): Promise<ReactionRegistryDebugSnapshot>;
  suggestSelector?(cid: string): Promise<{ selector: string; tier: string; unique: boolean } | null>;
  startRecording?(): void;
  stopRecording?(): Promise<DevSession>;
  replaySession?: NopDebuggerAutomationApi['replaySession'];
  recordVideo?(options?: { fps?: number }): void;
  stopRecordingVideo?(): Promise<{ mode: string; bytesBase64: string; byteLength: number; frameCount: number }>;
  collectDiagnosticBundle?(session: DevSession): Promise<unknown>;
  replayDiagnosticBundle?: NopDebuggerAutomationApi['replayDiagnosticBundle'];
  exportShareEvidence?: NopDebuggerAutomationApi['exportShareEvidence'];
  queryExecutionProvenance?: NopDebuggerAutomationApi['queryExecutionProvenance'];
  buildAiRepairInput?(input: unknown): unknown;
}): NopDebuggerAutomationApi {
  return {
    controllerId: input.controllerId,
    sessionId: input.sessionId,
    version: '1',
    getSnapshot: input.getSnapshot,
    getOverview: input.getOverview,
    queryEvents: input.queryEvents,
    getLatestEvent: input.getLatestEvent,
    getLatestError: input.getLatestError,
    getEarliestErrors: input.getEarliestErrors,
    getLatestErrors: input.getLatestErrors,
    getPinnedErrors: input.getPinnedErrors,
    getNodeDiagnostics: input.getNodeDiagnostics,
    getInteractionTrace: input.getInteractionTrace,
    getLatestFailedRequest: input.getLatestFailedRequest,
    getLatestFailedAction: input.getLatestFailedAction,
    getNodeAnomalies: input.getNodeAnomalies,
    getRecentFailures: input.getRecentFailures,
    getAsyncOwnerDebugSnapshot: input.getAsyncOwnerDebugSnapshot,
    listFormStoreDiagnosticsOwners: input.listFormStoreDiagnosticsOwners,
    startFormStoreDiagnosticsSession: input.startFormStoreDiagnosticsSession,
    stopFormStoreDiagnosticsSession: input.stopFormStoreDiagnosticsSession,
    clearFormStoreDiagnosticsSession: input.clearFormStoreDiagnosticsSession,
    getFormStoreDiagnosticsSnapshot: input.getFormStoreDiagnosticsSnapshot,
    createDiagnosticReport: input.createDiagnosticReport,
    exportSession: input.exportSession,
    waitForEvent: input.waitForEvent,
    clear: input.clear,
    pause: input.pause,
    resume: input.resume,
    show: input.show,
    hide: input.hide,
    toggle: input.toggle,
    minimize: input.minimize,
    unminimize: input.unminimize,
    setActiveTab: input.setActiveTab,
    setPanelPosition: input.setPanelPosition,
    getStability: input.getStability,
    getSnapshotAt: input.getSnapshotAt,
    getSnapshotEpochs: input.getSnapshotEpochs,
    enterPreview: input.enterPreview,
    leavePreview: input.leavePreview,
    setPreviewPinned: input.setPreviewPinned,
    isPreviewActive: input.isPreviewActive,
    screenshot: input.screenshot,
    setAutoScreenshotMode: input.setAutoScreenshotMode,
    waitFor: input.waitFor,
    waitForScopePath: input.waitForScopePath,
    dispatch: input.dispatch,
    compareScreenshot: input.compareScreenshot,
    putBaseline: input.putBaseline,
    why: input.why,
    queryDependencyImpact: input.queryDependencyImpact,
    reactionSnapshot: input.reactionSnapshot,
    suggestSelector: input.suggestSelector,
    startRecording: input.startRecording,
    stopRecording: input.stopRecording,
    replaySession: input.replaySession,
    recordVideo: input.recordVideo,
    stopRecordingVideo: input.stopRecordingVideo,
    collectDiagnosticBundle: input.collectDiagnosticBundle,
    replayDiagnosticBundle: input.replayDiagnosticBundle,
    exportShareEvidence: input.exportShareEvidence,
    queryExecutionProvenance: input.queryExecutionProvenance,
    buildAiRepairInput: input.buildAiRepairInput,
    inspectByCid: input.inspectByCid,
    inspectByElement: input.inspectByElement,
    evaluateNodeExpression: input.evaluateNodeExpression,
    explainNodeValue: input.explainNodeValue,
    explainNodeMeta: input.explainNodeMeta,
    explainNodeFailure: input.explainNodeFailure,
    explainNodeAsync: input.explainNodeAsync,
  };
}

export function registerAutomationApi(controllerId: string, automation: NopDebuggerAutomationApi) {
  if (typeof window === 'undefined') {
    return;
  }

  const existingHub = window.__NOP_DEBUGGER_HUB__;
  const hub: NopDebuggerHub = existingHub ?? {
    activeControllerId: controllerId,
    controllers: {},
    listControllers() {
      return Object.keys(this.controllers);
    },
    getController(targetControllerId?: string) {
      const resolvedId = targetControllerId ?? this.activeControllerId;
      return resolvedId ? this.controllers[resolvedId] : undefined;
    },
  };

  hub.controllers[controllerId] = automation;
  hub.activeControllerId = controllerId;

  window.__NOP_DEBUGGER_HUB__ = hub;
  window.__NOP_DEBUGGER_API__ = automation;
}

export function getNopDebuggerAutomationApi(
  controllerId?: string,
): NopDebuggerAutomationApi | undefined {
  if (typeof window === 'undefined') {
    return undefined;
  }

  if (!controllerId) {
    return window.__NOP_DEBUGGER_API__;
  }

  return window.__NOP_DEBUGGER_HUB__?.getController(controllerId);
}

export function installNopDebuggerWindowFlag(
  input: boolean | NopDebuggerWindowConfig | InstallNopDebuggerWindowFlagOptions,
) {
  if (typeof window !== 'undefined') {
    window.__NOP_DEBUGGER__ =
      typeof input === 'object' && input !== null && 'config' in input ? input.config : input;
  }
}
