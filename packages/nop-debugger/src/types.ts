import type { DevSession } from './protocol/types.js';
import type { NopDebuggerGatewayApi } from './gateway-controller.js';
import type { CdpChannelHook } from './capture/cdp-channel.js';
import type {
  ActionContext,
  ActionScope,
  AsyncOwnerDebugSnapshot,
  ComponentHandleRegistry,
  FormStoreDiagnosticsBridge,
  FormStoreDiagnosticsOptions,
  FormStoreDiagnosticsOwnerQuery,
  FormStoreDiagnosticsOwnerSummary,
  FormStoreDiagnosticsSnapshot,
  InstanceFrame,
  ReactionRegistryDebugSnapshot,
  ResolvedAuthoringContract,
  RendererEnv,
  RendererPlugin,
  RendererRuntime,
  ScopeSnapshot,
} from '@nop-chaos/flux-core';
import type {
  NopExpressionEvaluationResult,
  NopNodeAsyncExplanation,
  NopNodeAsyncExplanationQuery,
  NopNodeFailureExplanation,
  NopNodeFailureExplanationQuery,
  NopNodeMetaExplanation,
  NopNodeMetaExplanationQuery,
  NopNodeValueExplanation,
  NopNodeValueExplanationQuery,
} from './types-explanations.js';
import type { ReactNode } from 'react';

export type {
  NopDebuggerExplanation,
  NopDebuggerEvidenceRef,
  NopExpressionEvaluationResult,
  NopNodeAsyncExplanation,
  NopNodeAsyncExplanationQuery,
  NopNodeFailureExplanation,
  NopNodeFailureExplanationQuery,
  NopNodeMetaExplanation,
  NopNodeMetaExplanationField,
  NopNodeMetaExplanationQuery,
  NopNodeValueExplanation,
  NopNodeValueExplanationQuery,
} from './types-explanations.js';

export type NopDebuggerTab = 'overview' | 'timeline' | 'network' | 'node';

/** Host-registered panel tab ids live in the `x-` namespace and can never collide with built-in tabs. */
export type NopDebuggerExtensionTabId = `x-${string}`;

export type NopDebuggerAnyTab = NopDebuggerTab | NopDebuggerExtensionTabId;

/** Read context handed to a panel tab render factory at activation time. */
export interface NopDebuggerPanelTabContext {
  controller: NopDebuggerController;
  /** Current panel inspect selection (null when nothing is picked). */
  getInspectSelection(): NopComponentInspectResult | null;
}

/**
 * Host-registered panel tab. `label` is captured at registration time — a host
 * that switches language re-registers the descriptor. Content is lazy: `render`
 * runs only while the tab is active.
 */
export interface NopDebuggerPanelTabDescriptor {
  id: NopDebuggerExtensionTabId;
  label: string;
  render(context: NopDebuggerPanelTabContext): ReactNode;
}

// ============================================
// Schema patch contract (AD-3; owner doc
// `docs/architecture/nop-debugger-ai.md` §Schema Patch Protocol)
// ============================================

/** Discriminated union: structural operations are inexpressible at the type level. */
export type NopSchemaPatchOp =
  | { type: 'set-prop'; field: string; value: unknown }
  | { type: 'set-expression'; field: string; expression: string };

export interface NopSchemaPatchScope {
  controllerId: string;
  target: { cid?: number; nodeId?: string; path?: string };
}

export interface NopSchemaPatch {
  id: string;
  createdAt: number;
  scope: NopSchemaPatchScope;
  ops: NopSchemaPatchOp[];
  reason?: string;
}

export type NopSchemaPatchAuditAction = 'propose' | 'validate' | 'apply' | 'revert' | 'reject';

export interface NopSchemaPatchAuditEntry {
  at: number;
  patchId: string;
  action: NopSchemaPatchAuditAction;
  ok: boolean;
  detail?: string;
}

export interface NopSchemaPatchValidationResult {
  ok: boolean;
  errors: string[];
  resolvedTarget?: { cid?: number; nodeId?: string; path?: string };
}

/**
 * Host-owned applier seam. The HOST guarantees schema-state all-or-nothing
 * apply and revert-to-pre-apply; the debugger enforces validation, audit, and
 * active-patch bookkeeping (fail-closed).
 */
export interface NopSchemaPatchApplier {
  apply(patch: NopSchemaPatch): Promise<{ revertToken: string }>;
  revert(revertToken: string): Promise<void>;
  /**
   * Optional host sandbox preview (text summary; AD-4). Absent → consumers
   * fall back to protocol-level diff previews.
   */
  preview?(patch: NopSchemaPatch): Promise<{ kind: 'rendered'; summary: string } | { kind: 'unsupported' }>;
}

export type NopDebugEventKind =
  | 'assertion'
  | 'compile:start'
  | 'compile:end'
  | 'render:start'
  | 'render:end'
  | 'action:start'
  | 'action:end'
  | 'api:start'
  | 'api:end'
  | 'api:abort'
  | 'state:snapshot'
  | 'notify'
  | 'intercept'
  | 'error';

export type NopDebugEventLevel = 'info' | 'success' | 'warning' | 'error';

export type NopDebuggerFilterKind =
  | 'assertion'
  | 'render'
  | 'action'
  | 'api'
  | 'compile'
  | 'notify'
  | 'error'
  | 'node';

export type DebuggerWindowDock = 'floating' | 'bottom-left';

export interface NopDebuggerWindowConfig {
  enabled?: boolean;
  defaultOpen?: boolean;
  defaultTab?: NopDebuggerTab;
  position?: { x: number; y: number };
  dock?: DebuggerWindowDock;
  /** WI4: optional gateway endpoint; absent/undefined keeps every behavior local. */
  gateway?: { url: string; rpcTimeoutMs?: number; diagnosticUpload?: boolean };
}

export type {
  NopDebuggerGatewayState,
  NopDebuggerGatewayDegradedEntry,
  NopDebuggerGatewayDiagUpload,
  NopDebuggerGatewayDiagUploadStatus,
  NopDebuggerGatewaySnapshot,
  NopDebuggerGatewayApi,
} from './gateway-controller.js';

export interface NopDebugEventQuery {
  kind?: NopDebugEventKind | NopDebugEventKind[];
  group?: NopDebuggerFilterKind | NopDebuggerFilterKind[];
  level?: NopDebugEventLevel | NopDebugEventLevel[];
  source?: string | string[];
  nodeId?: string;
  path?: string;
  rendererType?: string;
  actionType?: string;
  requestKey?: string;
  requestInstanceId?: string;
  interactionId?: string;
  parentEventId?: number;
  screenshotId?: string;
  text?: string;
  sinceTimestamp?: number;
  untilTimestamp?: number;
  limit?: number;
}

export interface NopDebugEventNetworkSummary {
  method: string;
  url: string;
  status?: number;
  aborted?: boolean;
  requestDataKeys?: string[];
  responseDataKeys?: string[];
  responseType?: string;
}

export interface NopDebugEvent {
  id: number;
  sessionId: string;
  timestamp: number;
  kind: NopDebugEventKind;
  group: NopDebuggerFilterKind;
  level: NopDebugEventLevel;
  source: string;
  summary: string;
  detail?: string;
  instancePath?: readonly InstanceFrame[];
  nodeId?: string;
  path?: string;
  rendererType?: string;
  actionType?: string;
  requestKey?: string;
  requestInstanceId?: string;
  interactionId?: string;
  parentEventId?: number;
  screenshotId?: string;
  durationMs?: number;
  network?: NopDebugEventNetworkSummary;
  exportedData?: unknown;
}

/** @deprecated Use `ScopeSnapshot` from `@nop-chaos/flux-core` instead. */
export type NopScopeChainEntry = ScopeSnapshot;

export interface NopDebuggerPinnedErrors {
  earliest: NopDebugEvent[];
  latest: NopDebugEvent[];
}

export interface NopDebuggerSnapshot {
  enabled: boolean;
  panelOpen: boolean;
  minimized: boolean;
  paused: boolean;
  strictMode: boolean;
  activeTab: NopDebuggerAnyTab;
  position: { x: number; y: number };
  /** launcher 停靠模式（ux-r6）：bottom-left = 无拖拽持久化位置时的默认停靠；拖拽落点即转 floating。 */
  dock: DebuggerWindowDock;
  events: NopDebugEvent[];
  filters: NopDebuggerFilterKind[];
  pinnedErrors: NopDebuggerPinnedErrors;
}

export interface NopDebuggerOverview {
  latestCompile?: NopDebugEvent;
  latestAction?: NopDebugEvent;
  latestApi?: NopDebugEvent;
  latestError?: NopDebugEvent;
  errorCount: number;
  totalEvents: number;
  countsByGroup: Record<NopDebuggerFilterKind, number>;
   renderCommitCount: number;
   renderBurstCount: number;
   renderUniqueNodeCount: number;
  slowestRenderMs?: number;
}

export interface NopNodeDiagnosticsOptions {
  nodeId?: string;
  path?: string;
  limit?: number;
}

export interface NopNodeDiagnostics {
  nodeId?: string;
  path?: string;
  rendererTypes: string[];
  totalEvents: number;
  countsByGroup: Partial<Record<NopDebuggerFilterKind, number>>;
  countsByKind: Partial<Record<NopDebugEventKind, number>>;
   renderCommitCount: number;
   renderBurstCount: number;
   latestRender?: NopDebugEvent;
  latestAction?: NopDebugEvent;
  latestApi?: NopDebugEvent;
  latestError?: NopDebugEvent;
  recentEvents: NopDebugEvent[];
}

export type NopInteractionTraceMode = 'exact' | 'related';

export interface NopInteractionTraceQuery {
  eventId?: number;
  requestKey?: string;
  requestInstanceId?: string;
  interactionId?: string;
  actionType?: string;
  nodeId?: string;
  path?: string;
  sinceTimestamp?: number;
  untilTimestamp?: number;
  limit?: number;
  mode?: NopInteractionTraceMode;
  inferFromLatest?: boolean;
}

export interface NopInteractionTrace {
  query: NopInteractionTraceQuery;
  resolvedQuery: NopInteractionTraceQuery;
  anchorEvent?: NopDebugEvent;
  totalEvents: number;
  matchedEvents: NopDebugEvent[];
  relatedErrors: NopDebugEvent[];
  latestAction?: NopDebugEvent;
  latestApi?: NopDebugEvent;
  latestError?: NopDebugEvent;
  requestKeys: string[];
  requestInstanceIds: string[];
  interactionIds: string[];
  actionTypes: string[];
  nodeIds: string[];
  paths: string[];
}

export interface NopDebuggerSessionExportOptions {
  query?: NopDebugEventQuery;
  eventLimit?: number;
}

export interface NopDebuggerRedactionMatchContext {
  key: string;
  path: string[];
  value: unknown;
}

export interface NopDebuggerRedactionOptions {
  enabled?: boolean;
  redactKeys?: string[];
  mask?: string;
  maxDepth?: number;
  redactValue?(context: NopDebuggerRedactionMatchContext): unknown;
  allowValue?(context: NopDebuggerRedactionMatchContext): boolean;
}

export interface NopDebuggerSessionExport {
  controllerId: string;
  sessionId: string;
  generatedAt: number;
  snapshot: NopDebuggerSnapshot;
  overview: NopDebuggerOverview;
  latestError?: NopDebugEvent;
  latestAction?: NopDebugEvent;
  latestApi?: NopDebugEvent;
  events: NopDebugEvent[];
  pinnedErrors: NopDebuggerPinnedErrors;
}

export interface NopDiagnosticReport {
  controllerId: string;
  sessionId: string;
  generatedAt: number;
  snapshot: Pick<NopDebuggerSnapshot, 'enabled' | 'panelOpen' | 'paused' | 'activeTab' | 'filters'>;
  overview: NopDebuggerOverview;
  latestError?: NopDebugEvent;
  latestAction?: NopDebugEvent;
  latestApi?: NopDebugEvent;
  latestInteractionTrace?: NopInteractionTrace;
  recentEvents: NopDebugEvent[];
  pinnedErrors: NopDebuggerPinnedErrors;
}

export interface NopDiagnosticReportOptions {
  query?: NopDebugEventQuery;
  eventLimit?: number;
  includeLatestInteractionTrace?: boolean;
  latestInteractionTraceQuery?: NopInteractionTraceQuery;
}

export interface NopWaitForEventOptions extends NopDebugEventQuery {
  timeoutMs?: number;
}

import type { NopSchemaFrameView } from './schema-frame.js';
export type { NopSchemaFrameView };

export interface NopComponentInspectResult {
  cid: number;
  instancePath?: readonly InstanceFrame[];
  handleId?: string;
  handleName?: string;
  handleType?: string;
  mounted: boolean;
  nodeId?: string;
  path?: string;
  rendererType?: string;
  formState?: {
    values: Record<string, unknown>;
    errors: Record<string, unknown>;
    touched: Record<string, boolean>;
    dirty: Record<string, boolean>;
    visited: Record<string, boolean>;
    submitting: boolean;
  };
  scopeData?: Record<string, unknown>;
  scopeChain?: ScopeSnapshot[];
  metaSummary?: Record<string, unknown>;
  propsSummary?: Record<string, unknown>;
  authoringContract?: ResolvedAuthoringContract;
  availableMethods?: readonly string[];
  registryEntry?: Record<string, unknown>;
  debugData?: Record<string, unknown>;
  schemaFrame?: NopSchemaFrameView;
  tagName?: string;
  className?: string;
}

export interface NopComponentTreeItem {
  cid: number;
  type: string;
  label: string;
  depth: number;
  mounted: boolean;
  instancePath?: readonly InstanceFrame[];
  nodeId?: string;
  path?: string;
  rendererType?: string;
  tagName?: string;
  className?: string;
}

export interface NopDebuggerFailureSummary {
  event?: NopDebugEvent;
  requestInstanceId?: string;
  interactionId?: string;
  nodeId?: string;
  path?: string;
  actionType?: string;
  requestKey?: string;
  hints: string[];
}

export interface NopNodeAnomalySummary {
  nodeId?: string;
  path?: string;
  recentEvents: NopDebugEvent[];
  hints: string[];
}

export interface DiagnosticBundle {
  version: 1;
  sessionId: string;
  createdAt: number;
  session: DevSession;
  keyframes: Array<{ tag: string; screenshotId?: string }>;
  patchAudit: Array<{ at: number; summary: string }>;
  uploadPath: 'gateway' | 'local';
  /** M7-WI2 channel A: high-fidelity CDP supplement frames; present only when a host hook is registered. */
  cdpFrames?: Array<{ tag: 'diag:cdp'; keyframe: string; base64: string; mime: string }>;
  /** M7-WI2 channel A: per-keyframe skip reasons (hook error/timeout); present only on degradation. */
  degraded?: string[];
}

export interface NopDebuggerAutomationApi {
  readonly controllerId: string;
  readonly sessionId: string;
  readonly version: '1';
  getSnapshot(): NopDebuggerSnapshot;
  /** M1 V2 (back-compatible): stability probe; undefined when no tracker is wired. */
  getStability?(): { stable: boolean; degraded?: boolean; counters: Record<string, number> };
  /** M1 V2 (back-compatible): forest snapshot by epoch; undefined when no collector is wired. */
  getSnapshotAt?(epoch: number): unknown | null;
  getSnapshotEpochs?(): number[];
  /** M2 V2: time-travel preview; undefined when no preview controller is wired. */
  enterPreview?(epoch: number): boolean;
  leavePreview?(): void;
  setPreviewPinned?(pin: boolean): void;
  isPreviewActive?(): boolean;
  /** M3 V2: retry-ability queries (in-process predicates) + effect dispatch. */
  waitFor?(predicate: unknown, options?: { timeoutMs?: number; intervalMs?: number; stableGate?: boolean }): Promise<{ ok: boolean; attempts: number; durationMs: number; lastError?: string }>;
  waitForScopePath?(predicate: { scopeId?: string; path: string; op: 'eq' | 'ne' | 'truthy' | 'defined'; value?: unknown }, options?: { timeoutMs?: number; intervalMs?: number; stableGate?: boolean }): Promise<{ ok: boolean; attempts: number; durationMs: number; lastError?: string }>;
  dispatch?(action: unknown, ctx?: Record<string, unknown>): Promise<unknown>;
  compareScreenshot?(baselineKey: string, options?: { maxDiffRatio?: number }): Promise<{ match: boolean; diffRatio: number; missing?: boolean }>;
  putBaseline?(options?: { ignoreRegions?: Array<{ x: number; y: number; width: number; height: number; reason?: string }> }): Promise<{ key: string } | null>;
  /** M4 V2: unified Why attribution + dependency graph + selector suggestion. */
  why?(cid: number): Promise<{ verdict: string; confidence: string; parts: Array<{ category: string; verdict: string }>; evidence: Array<{ type: string; target: string; label: string }>; screenshotTag?: string }>;
  queryDependencyImpact?(path: string): Promise<{ cids: string[]; paths: string[]; degradedToPathQuery: boolean }>;
  /** WT6: reaction registry snapshot (id/scopeId/when/watch/dependencies/disposed/fireCount); empty when no runtime is attached. */
  reactionSnapshot?(): Promise<ReactionRegistryDebugSnapshot>;
  suggestSelector?(cid: string): Promise<{ selector: string; tier: string; unique: boolean } | null>;
  /** M5 V2: session recording / deterministic replay / video. */
  startRecording?(): void;
  stopRecording?(): Promise<DevSession>;
  replaySession?(session: DevSession): Promise<{ steps: number; divergences: Array<{ step: number; path: string; expected: unknown; actual: unknown }> }>;
  recordVideo?(options?: { fps?: number }): void;
  stopRecordingVideo?(): Promise<{ mode: string; bytesBase64: string; byteLength: number; frameCount: number }>;
  /** M7 V2: production diagnostic bundle + AI repair input. */
  collectDiagnosticBundle?(session: DevSession): Promise<unknown>;
  replayDiagnosticBundle?(bundle: DiagnosticBundle): Promise<{ steps: number; divergences: Array<{ step: number; path: string; expected: unknown; actual: unknown }> }>;
  buildAiRepairInput?(input: unknown): unknown;
  /** M2 V2: S2 screenshot channel; rejects with CaptureError on invalid targets. */
  screenshot?(options?: ScreenshotAutomationOptions): Promise<unknown>;
  setAutoScreenshotMode?(mode: 'on-step' | 'on-change' | 'off'): void;
  getOverview(): NopDebuggerOverview;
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
  inspectByCid(cid: number): NopComponentInspectResult | undefined;
  inspectByElement(element: HTMLElement): NopComponentInspectResult | undefined;
  evaluateNodeExpression(args: { cid: number; expression: string }): NopExpressionEvaluationResult;
  explainNodeValue(query: NopNodeValueExplanationQuery): NopNodeValueExplanation;
  explainNodeMeta(query: NopNodeMetaExplanationQuery): NopNodeMetaExplanation;
  explainNodeFailure(query?: NopNodeFailureExplanationQuery): NopNodeFailureExplanation;
  explainNodeAsync(query?: NopNodeAsyncExplanationQuery): NopNodeAsyncExplanation;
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
}

export interface ScreenshotAutomationOptions {
  cid?: string;
  selector?: string;
  format?: 'png' | 'webp';
  scale?: number;
  maskSensitive?: boolean;
  tag?: string;
}

export type NopFormStoreDiagnosticsOwnerQuery = FormStoreDiagnosticsOwnerQuery;
export type NopFormStoreDiagnosticsOwnerSummary = FormStoreDiagnosticsOwnerSummary;
export type NopFormStoreDiagnosticsSnapshot = FormStoreDiagnosticsSnapshot;
export type NopFormStoreDiagnosticsBridge = FormStoreDiagnosticsBridge;

export interface NopDebuggerHub {
  activeControllerId?: string;
  controllers: Record<string, NopDebuggerAutomationApi>;
  listControllers(): string[];
  getController(controllerId?: string): NopDebuggerAutomationApi | undefined;
}

export interface InstallNopDebuggerWindowFlagOptions {
  config: boolean | NopDebuggerWindowConfig;
}

export interface NopErrorBufferOptions {
  keepEarliest?: number;
  keepLatest?: number;
}

export interface NopDebuggerOptions {
  id?: string;
  enabled?: boolean;
  capturePerformance?: boolean;
  maxEvents?: number;
  exposeAutomationApi?: boolean;
  redaction?: NopDebuggerRedactionOptions;
  errorBuffer?: NopErrorBufferOptions;
  /** WI4: gateway endpoint; when set, log mirror + intercept/upload channels are wired (default off). */
  gateway?: { url: string; rpcTimeoutMs?: number; diagnosticUpload?: boolean };
}

export interface NopDebuggerController {
  readonly id: string;
  readonly enabled: boolean;
  readonly plugin: RendererPlugin;
  readonly sessionId: string;
  readonly automation: NopDebuggerAutomationApi;
  /** WI4: present only when `options.gateway` was provided. */
  readonly gateway?: NopDebuggerGatewayApi | undefined;
  decorateEnv(env: RendererEnv): RendererEnv;
  onActionError(error: unknown, ctx: ActionContext): void;
  show(): void;
  hide(): void;
  toggle(): void;
  minimize(): void;
  unminimize(): void;
  clear(): void;
  pause(): void;
  resume(): void;
  setActiveTab(tab: NopDebuggerAnyTab): void;
  setPanelPosition(position: { x: number; y: number }): void;
  /**
   * Register a host-owned panel tab (AI-agnostic seam; ids must use the `x-`
   * prefix). Throws on a non-prefixed id or a duplicate id. Returns the
   * unregister function.
   */
  registerPanelTab(descriptor: NopDebuggerPanelTabDescriptor): () => void;
  getPanelTabs(): NopDebuggerPanelTabDescriptor[];
  subscribePanelTabs(listener: () => void): () => void;
  /** Validate a patch against this controller (live-tree resolution); audited. */
  validateSchemaPatch(patch: NopSchemaPatch): NopSchemaPatchValidationResult;
  /** Register the host apply/revert seam (one at a time; throws on duplicate). */
  registerSchemaPatchApplier(applier: NopSchemaPatchApplier): () => void;
  /** Validate then hand to the applier; audited; fail-closed (throws on rejection). */
  applySchemaPatch(patch: NopSchemaPatch): Promise<void>;
  /** Revert an applied patch by id via the applier's revert token. */
  revertSchemaPatch(patchId: string): Promise<void>;
  getSchemaPatchAudit(): NopSchemaPatchAuditEntry[];
  toggleFilter(filter: NopDebuggerFilterKind): void;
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
  getOverview(): NopDebuggerOverview;
  createDiagnosticReport(options?: NopDiagnosticReportOptions): NopDiagnosticReport;
  exportSession(options?: NopDebuggerSessionExportOptions): NopDebuggerSessionExport;
  waitForEvent(options?: NopWaitForEventOptions): Promise<NopDebugEvent>;
  /**
   * Register the host CDP screenshot hook (capture design §2.1 channel A; one
   * at a time; throws on duplicate). Used by diagnostic-bundle collection for
   * high-fidelity keyframe supplements tagged `diag:cdp`.
   */
  registerCdpChannel(hook: CdpChannelHook): () => void;
  setRuntime(runtime: RendererRuntime | null): void;
  setComponentRegistry(registry: ComponentHandleRegistry | null): void;
  setActionScope(actionScope: ActionScope | null): void;
  setStrictMode(enabled: boolean): void;
  getComponentTree(): NopComponentTreeItem[];
  inspectByCid(cid: number): NopComponentInspectResult | undefined;
  inspectByElement(element: HTMLElement): NopComponentInspectResult | undefined;
  evaluateNodeExpression(args: { cid: number; expression: string }): NopExpressionEvaluationResult;
  explainNodeValue(query: NopNodeValueExplanationQuery): NopNodeValueExplanation;
  explainNodeMeta(query: NopNodeMetaExplanationQuery): NopNodeMetaExplanation;
  explainNodeFailure(query?: NopNodeFailureExplanationQuery): NopNodeFailureExplanation;
  explainNodeAsync(query?: NopNodeAsyncExplanationQuery): NopNodeAsyncExplanation;
  subscribe(listener: () => void): () => void;
  getSnapshot(): NopDebuggerSnapshot;
}

declare global {
  interface Window {
    __NOP_DEBUGGER__?: boolean | NopDebuggerWindowConfig;
    __NOP_DEBUGGER_API__?: NopDebuggerAutomationApi;
    __NOP_DEBUGGER_HUB__?: NopDebuggerHub;
  }
}
