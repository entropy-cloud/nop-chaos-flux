import { decodeMessage, encodeRequest, isProtocolError, ProtocolError } from './protocol/codec.js';
import type { ProtocolMethod, ProtocolMethodMap } from './protocol/methods.js';
import type { SessionAttachParams, SessionAttachResult } from './protocol/types.js';
import { checkGatewayShareUpload } from './share-gateway.js';

export type GatewayClientState = 'disconnected' | 'connecting' | 'connected';

export interface GatewayTransport {
  send(message: string): void;
  onMessage(handler: (data: string) => void): void;
  onClose(handler: () => void): void;
  close(): void;
}

export type GatewayEventHandler = (payload: unknown) => void;

export interface GatewayClientOptions {
  rpcTimeoutMs?: number;
  defaultHeartbeatIntervalMs?: number;
  attachParams?: SessionAttachParams;
  /** Structured failure-reporting seam; invoked for every internally swallowed failure. */
  onError?(context: string, error: unknown): void;
}

interface PendingRequest {
  resolve: (value: unknown) => void;
  reject: (reason: unknown) => void;
  timer: ReturnType<typeof setTimeout>;
}

const DEFAULT_RPC_TIMEOUT_MS = 10_000;
const DEFAULT_HEARTBEAT_INTERVAL_MS = 15_000;

/** R3.1（plan 2719）调试：WS 生命周期事件有界留痕（localStorage 不可用时静默）。 */
function debugWs(event: string): void {
  try {
    const w = globalThis as unknown as Record<string, unknown>;
    const log = Array.isArray(w.__r31ws) ? (w.__r31ws as string[]) : [];
    log.push(event + '@' + new Date().toISOString());
    w.__r31ws = log.slice(-20);
  } catch {
    /* diagnostics must never break the transport */
  }
}

export class WebSocketTransport implements GatewayTransport {
  private socket: WebSocket | null = null;
  private queue: string[] = [];
  private messageHandler: ((data: string) => void) | null = null;
  private closeHandler: (() => void) | null = null;

  constructor(url: string) {
    if (typeof WebSocket === 'undefined') {
      throw new ProtocolError('gateway-unavailable', 'WebSocket is not available in this environment');
    }
    const socket = new WebSocket(url);
    this.socket = socket;
    socket.onopen = () => {
      for (const message of this.queue.splice(0)) {
        socket.send(message);
      }
    };
    socket.onmessage = (event) => {
      this.messageHandler?.(typeof event.data === 'string' ? event.data : String(event.data));
    };
    socket.onclose = () => {
      debugWs('close');
      this.closeHandler?.();
    };
    socket.onerror = () => {
      debugWs('error');
      this.closeHandler?.();
    };
  }

  send(message: string): void {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      debugWs('send ' + message.slice(0, 60));
      this.socket.send(message);
      return;
    }
    debugWs('queue ' + message.slice(0, 60) + ' readyState=' + (this.socket ? this.socket.readyState : 'null'));
    this.queue.push(message);
  }

  onMessage(handler: (data: string) => void): void {
    this.messageHandler = handler;
  }

  onClose(handler: () => void): void {
    this.closeHandler = handler;
  }

  close(): void {
    this.queue = [];
    if (this.socket) {
      this.socket.onopen = null;
      this.socket.onmessage = null;
      this.socket.onclose = null;
      this.socket.onerror = null;
      this.socket.close();
      this.socket = null;
    }
  }
}

export class GatewayClient {
  private transport: GatewayTransport | null = null;
  private state: GatewayClientState = 'disconnected';
  private seq = 0;
  private pending = new Map<string, PendingRequest>();
  private eventHandlers = new Map<string, Set<GatewayEventHandler>>();
  private stateListeners = new Set<() => void>();
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private sessionId: string | null = null;
  private unknownEventCount = 0;
  private readonly rpcTimeoutMs: number;
  private readonly defaultHeartbeatIntervalMs: number;
  private readonly attachParams: SessionAttachParams;
  private readonly onError: (context: string, error: unknown) => void;
  private readonly decodeFailures: ProtocolError[] = [];

  constructor(
    private readonly createTransport: () => GatewayTransport,
    options: GatewayClientOptions = {},
  ) {
    this.rpcTimeoutMs = options.rpcTimeoutMs ?? DEFAULT_RPC_TIMEOUT_MS;
    this.defaultHeartbeatIntervalMs = options.defaultHeartbeatIntervalMs ?? DEFAULT_HEARTBEAT_INTERVAL_MS;
    this.attachParams = options.attachParams ?? {};
    this.onError = options.onError ?? (() => {});
  }

  getState(): GatewayClientState {
    return this.state;
  }

  getSessionId(): string | null {
    return this.sessionId;
  }

  getUnknownEventCount(): number {
    return this.unknownEventCount;
  }

  getDecodeFailures(): ProtocolError[] {
    return this.decodeFailures;
  }

  subscribeState(listener: () => void): () => void {
    this.stateListeners.add(listener);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  on(event: string, handler: GatewayEventHandler): () => void {
    let handlers = this.eventHandlers.get(event);
    if (!handlers) {
      handlers = new Set();
      this.eventHandlers.set(event, handlers);
    }
    handlers.add(handler);
    return () => {
      handlers.delete(handler);
    };
  }

  async connect(attachParams?: SessionAttachParams): Promise<SessionAttachResult> {
    if (this.state !== 'disconnected') {
      throw new ProtocolError('gateway-state', `connect() while ${this.state}`);
    }
    this.state = 'connecting';
    this.notifyState();
    try {
      this.transport = this.createTransport();
    } catch (error) {
      this.state = 'disconnected';
      this.notifyState();
      throw error;
    }
    this.transport.onMessage((data) => this.handleRawMessage(data));
    this.transport.onClose(() => this.handleClose());
    let result: SessionAttachResult;
    try {
      // M0 契约：sessionId 由客户端生成并随 attach 上行（服务端 requireString 校验）；
    // 缺省时本地生成（R2.1 plan 2715 真宿主验证补缺）。
    const params = { ...this.attachParams, ...attachParams };
    const sessionId = typeof params.sessionId === 'string' && params.sessionId.length > 0
      ? params.sessionId
      : `sess-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    result = await this.rpc('session.attach', { ...params, sessionId });
    } catch (error) {
      this.state = 'disconnected';
      this.notifyState();
      this.transport.close();
      this.transport = null;
      throw error;
    }
    this.sessionId = result.sessionId;
    this.state = 'connected';
    this.startHeartbeat(result.heartbeatIntervalMs);
    this.notifyState();
    return result;
  }

  async detach(reason?: string): Promise<void> {
    const sessionId = this.sessionId;
    this.stopHeartbeat();
    if (sessionId && this.transport) {
      try {
        await this.rpc('session.detach', { sessionId, reason });
      } catch (error) {
        this.onError('session.detach', error);
      }
    }
    this.transport?.close();
    this.transport = null;
    this.sessionId = null;
    this.state = 'disconnected';
    this.notifyState();
  }

  isConnected(): boolean {
    return this.state === 'connected';
  }

  rpc<M extends ProtocolMethod>(method: M, params?: ProtocolMethodMap[M]['params']): Promise<ProtocolMethodMap[M]['result']> {
    if (method === 'log.emit') return Promise.reject(new ProtocolError('share-disabled', 'share-disabled'));
    // R2.2（plan 2716 契约缺口 Fix）：share 校验只约束诊断分享上传（diag- 前缀）——
    // 原实现对所有 capture.upload 强制 share-evidence 形状，kind=session 录制条目
    // （{acceptedCount,lastServerSeq} 通道）被无条件拒绝，浏览器录制上行成为死路。
    let payload = params;
    if (method === 'capture.upload') {
      const shareParams = params as ProtocolMethodMap['capture.upload']['params'];
      payload = shareParams.id.startsWith('diag-')
        ? (checkGatewayShareUpload(shareParams) as ProtocolMethodMap['capture.upload']['params'])
        : shareParams;
      if (shareParams.id.startsWith('diag-') && !payload) {
        return Promise.reject(new ProtocolError('share-invalid', 'share-invalid'));
      }
    }
    if (!this.transport) {
      return Promise.reject(new ProtocolError('gateway-disconnected', `rpc ${method} with no transport`));
    }
    const id = `req-${++this.seq}`;
    let request: ReturnType<typeof encodeRequest>;
    try {
      request = encodeRequest(method, payload, id);
    } catch (error) {
      this.onError(`encodeRequest ${method}`, error);
      return Promise.reject(error);
    }
    return new Promise((resolve, reject) => {
      const timeoutMs = this.rpcTimeoutMs ?? 15_000;
      const timer = setTimeout(
        () => {
          this.pending.delete(id);
          reject(new ProtocolError('gateway-timeout', `rpc ${method} timed out after ${timeoutMs}ms`));
        },
        timeoutMs,
      );
      this.pending.set(id, { resolve: resolve as (value: unknown) => void, reject, timer });
      try {
        this.transport!.send(JSON.stringify(request));
      } catch (error) {
        this.onError(`transport.send ${method}`, error);
        clearTimeout(timer);
        this.pending.delete(id);
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    }) as Promise<ProtocolMethodMap[M]['result']>;
  }

  private handleRawMessage(data: string): void {
    let parsed: unknown;
    try {
      parsed = JSON.parse(data);
    } catch (error) {
      this.onError('decode', error);
      this.decodeFailures.push(new ProtocolError('invalid-envelope', 'non-JSON gateway message'));
      return;
    }
    let message: ReturnType<typeof decodeMessage>;
    try {
      message = decodeMessage(parsed);
    } catch (error) {
      if (isProtocolError(error)) {
        this.decodeFailures.push(error);
        return;
      }
      throw error;
    }
    if ('event' in message) {
      this.dispatchEvent(message.event, message.payload);
      return;
    }
    if (!('method' in message)) {
      const pending = this.pending.get(message.id);
      if (!pending) return;
      this.pending.delete(message.id);
      clearTimeout(pending.timer);
      if (message.error) {
        pending.reject(new ProtocolError(message.error.code, message.error.message));
      } else {
        pending.resolve(message.result);
      }
    }
  }

  private dispatchEvent(event: string, payload: unknown): void {
    const handlers = this.eventHandlers.get(event);
    if (!handlers || handlers.size === 0) {
      this.unknownEventCount += 1;
      return;
    }
    for (const handler of handlers) {
      handler(payload);
    }
  }

  private startHeartbeat(intervalMs?: number): void {
    this.stopHeartbeat();
    const period = intervalMs ?? this.defaultHeartbeatIntervalMs;
    if (period <= 0) return;
    this.heartbeatTimer = setInterval(() => {
      if (!this.sessionId) return;
      void this.rpc('session.heartbeat', { sessionId: this.sessionId, ts: Date.now() }).catch((error) => {
        this.onError('session.heartbeat', error);
      });
    }, period);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private handleClose(): void {
    this.transport = null;
    this.sessionId = null;
    this.stopHeartbeat();
    for (const [id, pending] of Array.from(this.pending)) {
      clearTimeout(pending.timer);
      pending.reject(new ProtocolError('gateway-disconnected', `pending rpc ${id} dropped on disconnect`));
    }
    this.pending.clear();
    if (this.state !== 'disconnected') {
      this.state = 'disconnected';
      this.notifyState();
    }
  }

  private notifyState(): void {
    for (const listener of this.stateListeners) listener();
  }
}
