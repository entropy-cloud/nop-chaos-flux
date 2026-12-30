export type RpcRequestId = string;

export interface RpcRequest {
  id: RpcRequestId;
  method: string;
  params?: unknown;
}

export interface RpcError {
  code: string;
  message: string;
}

export interface RpcResponse {
  id: RpcRequestId;
  result?: unknown;
  error?: RpcError;
}

export interface RpcEvent {
  event: string;
  payload: unknown;
}

export type RpcMessage = RpcRequest | RpcResponse | RpcEvent;

export type DevLogKind =
  | 'action'
  | 'api'
  | 'render'
  | 'eval'
  | 'state'
  | 'assertion'
  | 'capture'
  | 'error'
  | 'intercept'
  | 'lifecycle';

export type DevLogStatus = 'pending' | 'passed' | 'failed' | 'skipped';

export interface DevLogRefs {
  interactionId?: string;
  cid?: string;
  nodeId?: string;
  epoch?: number;
  snapshotId?: string;
  screenshotId?: string;
  spanId?: string;
}

export interface DevLogEntry {
  id: string;
  parentId?: string;
  kind: DevLogKind;
  label: string;
  status: DevLogStatus;
  startedAt: number;
  endedAt?: number;
  refs?: DevLogRefs;
  display?: Record<string, unknown>;
}

export interface FetcherMatcher {
  url?: string;
  method?: string;
  service?: string;
}

export interface SessionAttachParams {
  sessionId?: string;
  permissions?: string[];
  /** ERP bearer token — mapped to Authorization header server-side (attach is fail-closed). */
  token?: string;
  appVersion?: string;
  schemaFingerprint?: string;
  capabilities?: string[];
  userAgent?: string;
  locale?: string;
}

export interface SessionAttachResult {
  sessionId: string;
  capabilities?: string[];
  heartbeatIntervalMs?: number;
}

export interface SessionDetachParams {
  sessionId: string;
  reason?: string;
}

export interface SessionHeartbeatParams {
  sessionId: string;
  ts: number;
}

export interface SessionHeartbeatResult {
  ok: true;
  ts: number;
}

export interface LogEmitParams {
  log: DevLogEntry;
}

export interface OkResult {
  ok: true;
}

export interface InterceptRegisterParams {
  eventId: string;
  matcher: FetcherMatcher;
}

export interface InterceptResolveParams {
  eventId: string;
  action: 'continue' | 'modify' | 'shortCircuit';
  patch?: Array<{ op: string; path: string; value?: unknown }>;
  response?: unknown;
}

export type CaptureKind = 'screenshot' | 'video' | 'session';

export interface CaptureRefs {
  epoch?: number;
  cid?: string;
  interactionId?: string;
  tag?: string;
  sessionId?: string;
}

export interface CaptureUploadParams {
  id: string;
  kind: CaptureKind;
  encoding: 'base64';
  bytes: string;
  mime: string;
  refs?: CaptureRefs;
  redactionProof?: { maskApplied: boolean; ruleSetVersion?: string };
}

/**
 * R2.2（plan 2716 契约缺口 Fix）：kind=media → {mediaId,url}；kind=session →
 * {acceptedCount,lastServerSeq}（服务端 RecordingGatewaySpi.appendClientEntries）。
 */
export type CaptureUploadResult =
  | { mediaId: string; url: string }
  | { acceptedCount: number; lastServerSeq: number };

export function isSessionUploadResult(
  result: CaptureUploadResult,
): result is { acceptedCount: number; lastServerSeq: number } {
  return 'acceptedCount' in result;
}

export type InterceptAuditQueryParams = Record<never, never>;

export interface GatewayAuditEntry {
  eventId: string;
  service?: string;
  phase?: InterceptPhase;
  requestId?: string;
  action?: 'continue' | 'modify' | 'shortCircuit' | 'expired' | 'dropped';
  at?: number;
  [key: string]: unknown;
}

export interface InterceptAuditQueryResult {
  entries: GatewayAuditEntry[];
  droppedAuditCount: number;
}

export interface GatewaySpan {
  spanId: string;
  interactionId: string;
  service: string;
  durationMs: number;
  [key: string]: unknown;
}

export interface CorrelateSpansQueryParams {
  interactionId: string;
}

export interface CorrelateSpansQueryResult {
  spans: GatewaySpan[];
  droppedSpanCount: number;
}

export type RecordingState =
  | 'ACTIVE'
  | 'DRAINING'
  | 'GRACE'
  | 'SEALED'
  | 'EXPORTED'
  | 'ABORTED'
  | 'EXPIRED';

export interface RecordStartParams {
  options?: Record<string, unknown>;
  capabilities?: string[];
  owner?: { userId?: string };
}

export interface RecordStartResult {
  recordingSessionId: string;
  currentSeq: number;
  limits: Record<string, unknown>;
}

export interface RecordMarkParams {
  recordingSessionId: string;
  label: string;
  payload?: Record<string, unknown>;
}

export interface RecordMarkResult {
  marked: true;
}

export interface RecordStatusParams {
  recordingSessionId: string;
}

export interface RecordStatusResult {
  recordingSessionId: string;
  state: RecordingState;
  currentSeq: number;
  entryCount: number;
  droppedCount: number;
  activeRequestCount: number;
  limitWarning: boolean;
  truncated: boolean;
  createdAt: number;
  sealedAt: number;
}

export interface RecordStopParams {
  recordingSessionId: string;
}

export interface RecordStopResult {
  recordingSessionId: string;
  state: RecordingState;
  currentSeq: number;
  droppedCount: number;
}

export interface RecordExportParams {
  recordingSessionId: string;
  options?: Record<string, unknown>;
}

export interface RecordExportResult {
  bundleRef?: string;
  bundleDir?: string;
  /** 服务端 RecordingBundleExporter 实际返回键（format=dir-ref 形态）。 */
  bundleDirRef?: string;
  bundleZipBase64?: string;
}

export interface RecordAbortParams {
  recordingSessionId: string;
  reason?: string;
}

export interface RecordAbortResult {
  aborted: true;
}

export interface RecordResumeParams {
  recordingSessionId: string;
}

export interface RecordResumeResult {
  resumed: true;
  state: RecordingState;
}

export interface BaselineGetParams {
  key: string;
}

export interface BaselineGetResult {
  baseline: VisualBaseline | null;
}

export interface BaselinePutParams {
  baseline: VisualBaseline;
}

export interface VisualBaselineRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface VisualBaselineIgnoreRegion {
  cid?: string;
  rect?: VisualBaselineRect;
  reason: string;
}

export interface VisualBaseline {
  key: string;
  imageRef: string;
  createdAt: number;
  schemaFingerprint?: string;
  viewport?: { width: number; height: number };
  ignoreRegions?: VisualBaselineIgnoreRegion[];
}

export type InterceptPhase = 'before:handler' | 'after:handler';

export interface InterceptFramePayload {
  eventId: string;
  phase: InterceptPhase;
  service: string;
  requestId: string;
  interactionId?: string;
  args?: unknown;
  result?: unknown;
  durationMs?: number;
  timeoutMs: number;
}

export interface InterceptFrameEvent {
  event: 'intercept.frame';
  payload: InterceptFramePayload;
}

export interface InterceptDegradedEvent {
  event: 'intercept.degraded';
  payload: { eventId: string; reason: 'timeout' | 'gateway-error'; detail?: string };
}

export type CaptureBackend = 'cdp' | 'foreign-object' | 'raster-fallback';

export interface ScreenshotResultWire {
  id: string;
  backend: CaptureBackend;
  width: number;
  height: number;
  encoding: 'base64';
  bytes: string;
  mime: 'image/png' | 'image/webp' | 'image/jpeg';
  hash: string;
  createdAt: number;
  refs?: CaptureRefs;
  degraded?: { reasons: string[] };
}

export interface ClockEvent {
  at: number;
  kind: 'setTimeout' | 'setInterval' | 'clearTimeout' | 'clearInterval' | 'date-now' | 'tick';
  timerId?: string;
  delayMs?: number;
}

export interface SessionInputEvent {
  seq: number;
  at: number;
  type: string;
  cid?: string;
  nodeId?: string;
  payload?: unknown;
}

export interface EnvStreamFrame {
  at: number;
  data?: unknown;
  close?: boolean;
}

export interface SessionEnvFrame {
  requestId: string;
  channel: 'fetcher' | 'stream' | 'socket';
  at?: number;
  request?: unknown;
  response?: unknown;
  frames?: EnvStreamFrame[];
  status?: number;
  error?: { code: string; message: string };
}

export interface SessionCheckpoint {
  step: number;
  epoch?: number;
  revisions: Record<string, number>;
  pathHashes: Record<string, string>;
}

/** WT2 kernel event boundary anchor: one per kernel event arriving while armed. */
export interface SessionEventAnchor {
  seq: number;
  at: number;
  kind: string;
  summary: string;
  kernelEventId: number;
  parentEventId?: number;
  nodeId?: string;
  actionType?: string;
  rendererType?: string;
  path?: string;
}

export interface DevSession {
  version: 1;
  meta: {
    appVersion?: string;
    schemaFingerprint?: string;
    startedAt: number;
    endedAt?: number;
    userAgent?: string;
    locale?: string;
  };
  clock: { origin: number; events: ClockEvent[] };
  inputs: SessionInputEvent[];
  envFrames: SessionEnvFrame[];
  checkpoints: SessionCheckpoint[];
  logs: DevLogEntry[];
  eventAnchors?: SessionEventAnchor[];
}
