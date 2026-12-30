import type {
  CaptureUploadParams,
  CaptureUploadResult,
  CorrelateSpansQueryResult,
  FetcherMatcher,
  InterceptAuditQueryResult,
  InterceptFramePayload,
  RecordAbortParams,
  RecordExportParams,
  RecordExportResult,
  RecordMarkParams,
  RecordStartParams,
  RecordStatusResult,
  SessionAttachResult,
  VisualBaseline,
} from './protocol/types.js';
import { GatewayClient, WebSocketTransport, type GatewayTransport } from './gateway-client.js';
import { createCaptureUploader, type CaptureUploadStore } from './capture-uploader.js';
import { createSessionCache } from './session-cache.js';
import { projectShareEvidence, type ShareInputEvent } from './share-evidence.js';
import { checkGatewayShareUpload, gatewayShareUpload } from './share-gateway.js';

const MAX_FRAMES = 50;
const MAX_DEGRADED = 20;

export type NopDebuggerGatewayState = 'disconnected' | 'connecting' | 'connected';

export interface NopDebuggerGatewayDegradedEntry {
  eventId: string;
  reason: 'timeout' | 'gateway-error';
  detail?: string;
  at: number;
}

export type NopDebuggerGatewayDiagUploadStatus = 'pending' | 'uploaded' | 'failed-local';

export type RecordingActionResult<T> =
  | { available: true; result: T }
  | { available: false; reason: RecordingUnavailableReason; detail?: string };

export interface NopDebuggerGatewayDiagUpload {
  status: NopDebuggerGatewayDiagUploadStatus;
  mediaId?: string;
  url?: string;
  attempts?: number;
}

/** R2.1 (plan 2715): explicit unavailability for the recording control plane. */
export type RecordingUnavailableReason = 'not-connected' | 'capability-missing' | 'spi-missing' | 'attach-unavailable';

export interface RecordingAvailability {
  available: boolean;
  reason?: RecordingUnavailableReason;
  detail?: string;
}

export interface NopDebuggerRecordingState {
  availability: RecordingAvailability;
  recordingSessionId: string | null;
  /** R3.1（plan 2719）：最近一个 SEALED 会话（stop 后仍可 export）。 */
  lastSealedRecordingSessionId: string | null;
}

export interface NopDebuggerGatewaySnapshot {
  state: NopDebuggerGatewayState;
  sessionId: string | null;
  recording: NopDebuggerRecordingState;
  frames: InterceptFramePayload[];
  degraded: NopDebuggerGatewayDegradedEntry[];
  diagUpload: NopDebuggerGatewayDiagUpload | null;
  pendingUploads: number;
  uploadedCount: number;
  droppedCount: number;
  mirrorFailures: number;
  connectFailures: number;
  lastError: string | null;
}

export interface NopDebuggerGatewayApi {
  snapshot(): NopDebuggerGatewaySnapshot;
  subscribe(listener: () => void): () => void;
  connect(): Promise<void>;
  detach(reason?: string): Promise<void>;
  intercept: {
    register(matcher: FetcherMatcher): Promise<void>;
    resolve(
      eventId: string,
      action: 'continue' | 'modify' | 'shortCircuit',
      extra?: { patch?: Array<{ op: string; path: string; value?: unknown }>; response?: unknown },
    ): Promise<void>;
  };
  baseline: {
    get(key: string): Promise<VisualBaseline | null>;
    put(baseline: VisualBaseline): Promise<void>;
  };
  auditQuery(): Promise<InterceptAuditQueryResult>;
  spansQuery(interactionId: string): Promise<CorrelateSpansQueryResult>;
  recording: {
    /** Current explicit availability — false means "do not pretend to record". */
    availability(): RecordingAvailability;
    start(params?: RecordStartParams): Promise<RecordingActionResult<{ recordingSessionId: string }>>;
    status(recordingSessionId: string): Promise<RecordingActionResult<RecordStatusResult>>;
    mark(params: RecordMarkParams): Promise<RecordingActionResult<{ marked: true }>>;
    stop(recordingSessionId: string): Promise<RecordingActionResult<{ recordingSessionId: string }>>;
    abort(params: RecordAbortParams): Promise<RecordingActionResult<{ aborted: true }>>;
    export(params: RecordExportParams): Promise<RecordingActionResult<RecordExportResult>>;
    /**
     * R2.2（plan 2716 Phase 2）：真实 UI 交互条目 → 活跃录制会话（kind=session 上行）。
     * 无活跃会话/未连接时静默忽略；批满 10 条或 1s 定时冲刷；上行失败重回队列。
     */
    captureEntry(entry: Record<string, unknown>): void;
    /** 立即冲刷待上行条目（e2e/测试断言用）。 */
    flushEntries(): Promise<void>;
    /** 待上行条目数（观测用）。 */
    pendingEntryCount(): number;
  };
  upload(capture: CaptureUploadParams): void;
  /** M7-WI2 diagnostic-bundle channel: tracks pending/uploaded/failed-local status for the panel. */
  uploadDiagnosticBundle(capture: CaptureUploadParams): void;
  shareDiagnostics(): void;
  onUploaded(handler: (result: CaptureUploadResult, capture: CaptureUploadParams) => void): () => void;
}

/** Structural view of the debugger store event — keeps this module cycle-free with types.ts. */
interface GatewayDebugEvent extends ShareInputEvent {
  id: number;
  kind: string;
  summary: string;
  level: string;
  timestamp: number;
  interactionId?: string;
  nodeId?: string;
}

interface GatewayStoreLike {
  subscribe(listener: () => void): () => void;
  getSnapshot(): { events: GatewayDebugEvent[] };
  append(event: Record<string, unknown>): void;
  updateEvent(id: number, patch: Record<string, unknown>): boolean;
}

interface WireGatewayArgs {
  store: GatewayStoreLike;
  gateway: {
    url: string;
    rpcTimeoutMs?: number;
    diagnosticUpload?: boolean;
    /** R2.1: opt-in recording control plane; adds the 'recording' attach capability. */
    recording?: boolean;
    /** ERP bearer token for fail-closed attach (Authorization mapping server-side). */
    token?: string;
  };
  createTransport?: () => GatewayTransport;
  uploadStore?: CaptureUploadStore;
}

export function wireGatewayController(args: WireGatewayArgs): NopDebuggerGatewayApi {
  let connectFailures = 0;
  let lastError: string | null = null;
  const listeners = new Set<() => void>();
  const degraded: NopDebuggerGatewayDegradedEntry[] = [];
  const frames: InterceptFramePayload[] = [];
  const frameStoreEventIds = new Map<string, number>();
  let diagUpload: NopDebuggerGatewayDiagUpload | null = null;
  let diagUploadStoreEventId: number | undefined;

  function isDiagUpload(params: CaptureUploadParams): boolean {
    return params.id.startsWith('diag-');
  }

  // R3.1（plan 2719/#185）：snapshot() 结果必须引用稳定——useSyncExternalStore 以
  // Object.is 比较 getSnapshot 结果，每次新建对象会触发无限重渲染（max update depth）。
  // 缓存 + publish 时置脏。
  let snapshotDirty = true;
  let snapshotCache: NopDebuggerGatewaySnapshot | null = null;

  function publish(): void {
    snapshotDirty = true;
    for (const listener of listeners) listener();
  }

  const onError = (context: string, error: unknown): void => {
    const message = error instanceof Error ? error.message : String(error);
    lastError = `${context}: ${message}`;
    publish();
  };

  let attachResult: SessionAttachResult | null = null;
  const capabilities = args.gateway.diagnosticUpload
    ? ['capture', 'intercept', 'baseline']
    : ['intercept', 'baseline'];
  if (args.gateway.recording) capabilities.push('recording');
  const client = new GatewayClient(
    args.createTransport ?? (() => new WebSocketTransport(args.gateway.url)),
    {
      attachParams: {
        capabilities: [...capabilities],
        ...(args.gateway.token ? { token: args.gateway.token } : {}),
      },
      onError,
      ...(args.gateway.rpcTimeoutMs !== undefined ? { rpcTimeoutMs: args.gateway.rpcTimeoutMs } : {}),
    },
  );
  const prepare = (params: CaptureUploadParams) => args.gateway.diagnosticUpload ? checkGatewayShareUpload(params) : undefined;
  const uploader = createCaptureUploader({
    prepare,
    upload: (params) => client.rpc('capture.upload', params),
    store: args.uploadStore ?? createSessionCache(),
    onError,
  });

  client.subscribeState(() => {
    if (client.isConnected()) {
      void uploader.restore().then(() => uploader.flush(), (error) => onError('uploader.restore', error));
    }
    publish();
  });

  uploader.onChanged(publish);

  uploader.onUploaded((result, params) => {
    if (!isDiagUpload(params)) return;
    // diag 上行恒为媒体 kind——kind=session 结果（{acceptedCount,lastServerSeq}）在此不出现
    if (!('mediaId' in result) || !('url' in result)) return;
    diagUpload = { status: 'uploaded', mediaId: result.mediaId, url: result.url };
    if (diagUploadStoreEventId !== undefined) {
      args.store.updateEvent(diagUploadStoreEventId, {
        summary: `diagUpload uploaded mediaId=${result.mediaId}`,
        level: 'success',
        exportedData: { mediaId: result.mediaId, url: result.url },
      });
    }
    publish();
  });
  uploader.onDropped((params, attempts) => {
    if (!isDiagUpload(params)) return;
    diagUpload = { status: 'failed-local', attempts };
    if (diagUploadStoreEventId !== undefined) {
      args.store.updateEvent(diagUploadStoreEventId, {
        summary: `diagUpload failed-local attempts=${attempts}`,
        level: 'warning',
        exportedData: { attempts },
      });
    }
    publish();
  });

  client.on('intercept.frame', (payload) => {
    const frame = payload as InterceptFramePayload;
    frames.unshift(frame);
    if (frames.length > MAX_FRAMES) frames.length = MAX_FRAMES;
    args.store.append({
      kind: 'intercept',
      group: 'api',
      level: 'info',
      source: 'gateway:intercept',
      summary: `intercept ${frame.service} ${frame.phase}`,
      detail: `requestId=${frame.requestId} timeoutMs=${frame.timeoutMs}`,
      interactionId: frame.interactionId,
      requestInstanceId: frame.requestId,
      exportedData: { args: frame.args, result: frame.result, durationMs: frame.durationMs },
    });
    const latest = args.store.getSnapshot().events[0];
    if (latest) frameStoreEventIds.set(frame.eventId, latest.id);
    publish();
  });

  client.on('intercept.degraded', (payload) => {
    const entry = payload as { eventId: string; reason: 'timeout' | 'gateway-error'; detail?: string };
    degraded.unshift({ ...entry, at: Date.now() });
    if (degraded.length > MAX_DEGRADED) degraded.length = MAX_DEGRADED;
    const storeEventId = frameStoreEventIds.get(entry.eventId);
    if (storeEventId !== undefined) {
      args.store.updateEvent(storeEventId, {
        level: 'warning',
        detail: `intercept degraded (${entry.reason})${entry.detail ? `: ${entry.detail}` : ''}`,
      });
    }
    publish();
  });

  client.on('session.forceDetach', () => {
    void client.detach('force-detach').catch(() => {
      // gateway already tore the session down; local state follows transport close
    });
  });

  args.store.subscribe(publish);

  function uploadDiagnosticBundle(capture: CaptureUploadParams): void {
    const prepared = prepare(capture);
    if (!prepared) return;
    diagUpload = { status: 'pending' };
    args.store.append({ kind: 'notify', group: 'notify', level: 'info', source: 'gateway:diagUpload', summary: 'diagUpload pending' });
    diagUploadStoreEventId = args.store.getSnapshot().events[0]?.id;
    uploader.enqueue(prepared);
    publish();
  }

  async function connect(): Promise<void> {
    try {
      const result = await client.connect();
      attachResult = result ?? null;
      lastError = null;
    } catch (error) {
      connectFailures += 1;
      attachResult = null;
      onError('connect', error);
    }
    publish();
  }

  function recordingAvailability(): RecordingAvailability {
    if (client.getState() !== 'connected' || !attachResult) {
      return { available: false, reason: 'not-connected' };
    }
    const caps = attachResult.capabilities ?? [];
    if (!caps.includes('recording.v1')) {
      return {
        available: false,
        reason: 'capability-missing',
        detail: 'gateway did not echo recording.v1 (disabled, no permission, or recorder SPI missing)',
      };
    }
    return { available: true };
  }

  let recordingSessionIdRef: string | null = null;
  // R3.1（plan 2719）：最近一个 SEALED 会话（stop 后仍可 export）
  let lastSealedRecordingSessionIdRef: string | null = null;
  const pendingSessionEntries: Array<Record<string, unknown>> = [];
  let frontendSeq = 0;
  let sessionUploadTimer: ReturnType<typeof setTimeout> | null = null;
  let sessionFlushInFlight = false;

  function toBase64Utf8(text: string): string {
    const bytes = new TextEncoder().encode(text);
    let binary = '';
    for (const b of bytes) binary += String.fromCharCode(b);
    return btoa(binary);
  }

  async function flushSessionEntries(): Promise<void> {
    if (sessionFlushInFlight || !pendingSessionEntries.length || !recordingSessionIdRef) return;
    if (client.getState() !== 'connected') return;
    sessionFlushInFlight = true;
    const batch = pendingSessionEntries.splice(0, pendingSessionEntries.length);
    try {
      await client.rpc('capture.upload', {
        id: `sess-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        kind: 'session',
        encoding: 'base64',
        mime: 'application/json',
        bytes: toBase64Utf8(JSON.stringify(batch)),
      });
    } catch (error) {
      // 失败重回队首（保序重试）；错误入诊断流，不中断页面
      pendingSessionEntries.unshift(...batch);
      onError('recording.capture.upload', error);
    } finally {
      sessionFlushInFlight = false;
      publish();
    }
  }

  function captureEntry(entry: Record<string, unknown>): void {
    if (!recordingSessionIdRef || client.getState() !== 'connected') return;
    frontendSeq += 1;
    pendingSessionEntries.push({
      kind: 'frontend-event',
      recordingSessionId: recordingSessionIdRef,
      clientSeq: frontendSeq,
      ts: Date.now(),
      ...entry,
    });
    if (pendingSessionEntries.length >= 10) {
      void flushSessionEntries();
      return;
    }
    if (!sessionUploadTimer) {
      sessionUploadTimer = setTimeout(() => {
        sessionUploadTimer = null;
        void flushSessionEntries();
      }, 1000);
    }
    publish();
  }

  /**
   * Runs one record.* rpc with explicit unavailability semantics: never fakes a
   * recording session. Server-side SPI-missing (`nop.err.devtools.method-not-implemented`
   * on record.*) maps to reason 'spi-missing'; other rpc errors propagate as thrown
   * ProtocolError-style failures routed through onError by the caller-facing wrapper.
   */
  async function recordRpc<T>(method: string, params?: unknown, opts?: {
    onStartSessionId?: (result: T) => string | null;
  }): Promise<RecordingActionResult<T>> {
    const availability = recordingAvailability();
    if (!availability.available) {
      return { available: false, reason: availability.reason ?? 'not-connected', detail: availability.detail };
    }
    try {
      // R3.1（plan 2719）：M0 服务端 schema 要求 record.* 携带 params 对象——
      // encodeRequest 对 undefined params 会整体省略该键导致 'missing params object'。
      const result = (await client.rpc(
        method as Parameters<typeof client.rpc>[0],
        (params ?? {}) as Record<string, unknown>,
      )) as T;
      const sessionId = opts?.onStartSessionId?.(result) ?? null;
      if (sessionId) recordingSessionIdRef = sessionId;
      if (method === 'record.stop') {
        // R3.1（plan 2719）：stop 后会话 SEALED 仍可 export（stop→SEALED→export→EXPORTED
        // 是既定流程）——lastSealedRecordingSessionIdRef 供面板 export 使用；活跃 ref 与
        // pending 仍按 R2.1/R2.2 契约清空。
        lastSealedRecordingSessionIdRef = recordingSessionIdRef;
        recordingSessionIdRef = null;
        pendingSessionEntries.length = 0;
      }
      if (method === 'record.abort') {
        recordingSessionIdRef = null;
        pendingSessionEntries.length = 0;
        if (sessionUploadTimer) {
          clearTimeout(sessionUploadTimer);
          sessionUploadTimer = null;
        }
      }
      publish();
      return { available: true, result };
    } catch (error) {
      const code = (error as { code?: string }).code;
      const message = error instanceof Error ? error.message : String(error);
      if (code === 'nop.err.devtools.method-not-implemented' || message.includes('nop.err.devtools.method-not-implemented')) {
        publish();
        return { available: false, reason: 'spi-missing', detail: message };
      }
      onError(`recording.${method}`, error);
      publish();
      throw error;
    }
  }

  void connect();

  return {
    snapshot() {
      if (!snapshotDirty && snapshotCache) return snapshotCache;
      snapshotCache = {
        state: client.getState(),
        sessionId: client.getSessionId(),
        recording: {
          availability: recordingAvailability(),
          recordingSessionId: recordingSessionIdRef,
          lastSealedRecordingSessionId: lastSealedRecordingSessionIdRef,
        },
        frames: [...frames],
        degraded: [...degraded],
        diagUpload,
        pendingUploads: uploader.pendingCount(),
        uploadedCount: uploader.uploadedCount(),
        droppedCount: uploader.droppedCount(),
        mirrorFailures: 0,
        connectFailures,
        lastError,
      };
      snapshotDirty = false;
      return snapshotCache;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async connect() {
      await connect();
    },
    async detach(reason) {
      await client.detach(reason);
    },
    recording: {
      availability: recordingAvailability,
      async start(params?: RecordStartParams) {
        return recordRpc<{ recordingSessionId: string }>('record.start', params, {
          onStartSessionId: (result) => result?.recordingSessionId ?? null,
        });
      },
      async status(recordingSessionId: string) {
        return recordRpc<RecordStatusResult>('record.status', { recordingSessionId });
      },
      async mark(params: RecordMarkParams) {
        return recordRpc<{ marked: true }>('record.mark', params);
      },
      async stop(recordingSessionId: string) {
        return recordRpc<{ recordingSessionId: string }>('record.stop', { recordingSessionId });
      },
      async abort(params: RecordAbortParams) {
        return recordRpc<{ aborted: true }>('record.abort', params);
      },
      async export(params: RecordExportParams) {
        return recordRpc<RecordExportResult>('record.export', params);
      },
      captureEntry,
      flushEntries: flushSessionEntries,
      pendingEntryCount: () => pendingSessionEntries.length,
    },
    intercept: {
      async register(matcher) {
        const eventId = `reg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        await client.rpc('intercept.register', { eventId, matcher });
      },
      async resolve(eventId, action, extra) {
        await client.rpc('intercept.resolve', {
          eventId,
          action,
          ...(extra?.patch ? { patch: extra.patch } : {}),
          ...(extra?.response !== undefined ? { response: extra.response } : {}),
        });
      },
    },
    baseline: {
      async get(key) {
        const result = await client.rpc('baseline.get', { key });
        return result.baseline;
      },
      async put(baseline) {
        await client.rpc('baseline.put', { baseline });
      },
    },
    async auditQuery() {
      return client.rpc('intercept.auditQuery');
    },
    async spansQuery(interactionId) {
      return client.rpc('correlate.spansQuery', { interactionId });
    },
    upload() {},
    uploadDiagnosticBundle,
    shareDiagnostics() {
      if (!args.gateway.diagnosticUpload || !client.isConnected()) return;
      try {
        uploadDiagnosticBundle(gatewayShareUpload(projectShareEvidence(args.store.getSnapshot().events, { destination: 'gateway' })));
      } catch {
        diagUpload = { status: 'failed-local' };
        publish();
      }
    },
    onUploaded(handler) {
      return uploader.onUploaded(handler);
    },
  };
}
