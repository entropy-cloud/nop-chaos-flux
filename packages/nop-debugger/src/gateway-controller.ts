import type {
  CaptureUploadParams,
  CaptureUploadResult,
  CorrelateSpansQueryResult,
  FetcherMatcher,
  InterceptAuditQueryResult,
  InterceptFramePayload,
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

export interface NopDebuggerGatewayDiagUpload {
  status: NopDebuggerGatewayDiagUploadStatus;
  mediaId?: string;
  url?: string;
  attempts?: number;
}

export interface NopDebuggerGatewaySnapshot {
  state: NopDebuggerGatewayState;
  sessionId: string | null;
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
  gateway: { url: string; rpcTimeoutMs?: number; diagnosticUpload?: boolean };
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

  function publish(): void {
    for (const listener of listeners) listener();
  }

  const onError = (context: string, error: unknown): void => {
    const message = error instanceof Error ? error.message : String(error);
    lastError = `${context}: ${message}`;
    publish();
  };

  const client = new GatewayClient(
    args.createTransport ?? (() => new WebSocketTransport(args.gateway.url)),
    {
      attachParams: { capabilities: args.gateway.diagnosticUpload ? ['capture', 'intercept', 'baseline'] : ['intercept', 'baseline'] },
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
      await client.connect();
      lastError = null;
    } catch (error) {
      connectFailures += 1;
      onError('connect', error);
    }
    publish();
  }

  void connect();

  return {
    snapshot() {
      return {
        state: client.getState(),
        sessionId: client.getSessionId(),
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
