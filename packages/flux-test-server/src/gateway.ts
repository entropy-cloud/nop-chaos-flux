import { EventEmitter } from 'node:events';
import WebSocket, { WebSocketServer } from 'ws';
import { FluxTestError } from './errors.js';

/** Reserved gateway peer id for the Test Console page (not a browser target). */
export const CONSOLE_PEER_ID = '__console__';

/** M0 protocol local subset event names (page → Node). WT9 adds `dom.mutated`
 * (MutationObserver debounce notify — channel shape mirrors capture.upload). */
export type GatewayPageEvent =
  | 'session.attach'
  | 'session.detach'
  | 'log.emit'
  | 'assert.result'
  | 'test.result'
  | 'capture.upload'
  | 'dom.mutated';

export interface GatewayPeer {
  targetId: string;
  sendRequest(method: string, params?: Record<string, unknown>, timeoutMs?: number): Promise<Record<string, unknown>>;
  notify(method: string, params?: Record<string, unknown>): void;
}

export interface GatewayOptions {
  port?: number;
  /** Idle timeout: peer considered lost if no ws traffic in this window. Default off. */
  idleTimeoutMs?: number;
  /**
   * P1-MA2.1R2-01: when set, WebSocket upgrades must present this token in the
   * `?token=` query parameter or they are rejected 403 before the handshake.
   * Loopback origins alone do not authenticate — the page under test is served
   * from loopback and is exactly the threat model.
   */
  token?: string;
}

interface PendingRequest {
  resolve: (value: Record<string, unknown>) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
}

interface PeerRecord {
  targetId: string;
  ws: WebSocket;
  pending: Map<number, PendingRequest>;
  nextId: number;
}

interface IncomingMessage {
  id?: number;
  method?: string;
  params?: Record<string, unknown>;
  result?: Record<string, unknown>;
  error?: { message: string };
  event?: string;
  payload?: unknown;
}

export type GatewayRequestHandler = (method: string, params: Record<string, unknown>, targetId: string) => Promise<Record<string, unknown>>;

/**
 * P1-MA2.1-001: the gateway binds to loopback only; browser-originated
 * upgrades must present a loopback Origin (or none, for Node/non-browser
 * peers). Foreign origins are rejected before the WebSocket handshake.
 */
function isLoopbackOrigin(origin: string): boolean {
  try {
    const url = new URL(origin);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
    return ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  } catch {
    return false;
  }
}

export class TestGateway {
  private wss: WebSocketServer | null = null;
  private events = new EventEmitter();
  private peers = new Map<string, PeerRecord>();

  /**
   * Attach to an external HTTP server (noServer mode): WebSocket upgrades for
   * gateway paths are routed here, other paths belong to the HTTP handler
   * (e.g. the Console page). Returns the reserved console peer id.
   */
  attachToServer(server: { on: (event: 'upgrade', handler: (...args: never[]) => void) => void }): string {
    this.wss = new WebSocketServer({ noServer: true });
    this.wss.on('connection', (ws: WebSocket, req: { url?: string }) => {
      this.registerConnection(ws, req);
    });
    server.on('upgrade', ((req: { url?: string; headers: Record<string, string | undefined> }, socket: unknown, head: Buffer) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      if (url.pathname !== '/gateway') return;
      // P1-MA1.5-003: browser-initiated upgrades carry an Origin header; a
      // malicious web page's origin will not match the server's own host.
      // Non-browser clients (CLI, tests) send no Origin and are allowed.
      const origin = req.headers.origin;
      if (origin) {
        const host = req.headers.host ?? '127.0.0.1';
        let originHost = '';
        try {
          originHost = new URL(origin).host;
        } catch {
          originHost = '\u0000-invalid';
        }
        if (originHost !== host) {
          (socket as { destroy?: () => void }).destroy?.();
          return;
        }
      }
      this.wss!.handleUpgrade(req as never, socket as never, head, (ws: WebSocket) => {
        this.wss!.emit('connection', ws, req);
      });
    }) as never);
    return CONSOLE_PEER_ID;
  }

  /** Send a notify frame to the console peer (no-op if detached). */
  notifyConsole(method: string, params: Record<string, unknown> = {}): void {
    const peer = this.peers.get(CONSOLE_PEER_ID);
    if (peer && peer.ws.readyState === WebSocket.OPEN) {
      peer.ws.send(JSON.stringify({ method, params }));
    }
  }

  /** Listen and return the actual bound port. */
  async listen(options: GatewayOptions = {}): Promise<number> {
    const port = options.port ?? 0;
    return new Promise((resolve, reject) => {
      this.wss = new WebSocketServer(
        {
          port,
          host: '127.0.0.1',
          verifyClient: (info, callback) => {
            // P1-MA2.1-001: daemon main path must match attachToServer's
            // Origin posture — no Origin (Node peers) and loopback origins
            // pass; anything else gets a 403 before upgrade.
            const origin = info.origin || info.req.headers.origin;
            if (origin && !isLoopbackOrigin(String(origin))) {
              callback(false, 403, 'forbidden origin');
              return;
            }
            // P1-MA2.1R2-01: loopback origin alone does not authenticate — the
            // page under test is served from loopback. Require the per-gateway
            // token when one is configured.
            if (options.token) {
              const url = new URL(info.req.url ?? '/', 'http://127.0.0.1');
              if (url.searchParams.get('token') !== options.token) {
                callback(false, 403, 'forbidden token');
                return;
              }
            }
            callback(true);
          },
        },
        () => {
          const address = this.wss!.address() as { port: number };
          resolve(address.port);
        },
      );
      this.wss.on('error', reject);
      this.wss.on('connection', (ws: WebSocket, req: { url?: string }) => {
        this.registerConnection(ws, req);
      });
    });
  }

  private failPendingRequests(peer: PeerRecord, message: string): void {
    for (const [, entry] of peer.pending) {
      clearTimeout(entry.timer);
      entry.reject(new FluxTestError('gateway-peer-lost', message));
    }
    peer.pending.clear();
  }

  private registerConnection(ws: WebSocket, req: { url?: string }): void {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const targetId = url.searchParams.get('targetId') ?? '';
    if (!targetId) {
      ws.close(4000, 'missing targetId');
      return;
    }
    const peer: PeerRecord = { targetId, ws, pending: new Map(), nextId: 1 };
    // P1-MA2.1-002: a reconnect for the same targetId replaces the previous
    // peer; fail the replaced peer's pending requests and close its socket so
    // its later close event cannot clobber the new registration.
    const replaced = this.peers.get(targetId);
    this.peers.set(targetId, peer);
    if (replaced && replaced !== peer) {
      this.failPendingRequests(replaced, `peer ${targetId} was replaced by a newer connection`);
      if (replaced.ws.readyState === WebSocket.OPEN) {
        replaced.ws.close(4002, 'replaced by newer connection');
      }
    }
    this.events.emit('attach', { targetId, payload: undefined });
    ws.on('message', (data: WebSocket.RawData) => this.handlePeerMessage(peer, String(data)));
    ws.on('close', () => {
      // Only the peer still registered for this targetId may delete the
      // mapping and emit detach — a replaced socket must not remove the
      // newer peer or emit a false detach.
      if (this.peers.get(targetId) !== peer) return;
      this.peers.delete(targetId);
      this.failPendingRequests(peer, `peer ${targetId} disconnected with pending request`);
      this.events.emit('detach', { targetId, payload: undefined });
    });
  }

  private requestHandler: GatewayRequestHandler | null = null;
  private prefixHandlers: Array<{ prefix: string; handler: GatewayRequestHandler }> = [];

  /**
   * Register the fallback handler for page→Node requests ({method,params,id}
   * frames). Single-slot: a later call replaces the previous fallback (the
   * runner re-registers per run). Prefix handlers registered via
   * `onRequestPrefix` are never affected by this call.
   */
  onRequest(handler: GatewayRequestHandler): void {
    this.requestHandler = handler;
  }

  /**
   * WT5 mux: register a method-prefix handler (longest prefix wins) routed
   * before the fallback `onRequest` handler. Lets the console control channel
   * (`console.command.*`) coexist with the runner's per-run input handler on
   * the single request frame pipeline without clobbering it.
   */
  onRequestPrefix(prefix: string, handler: GatewayRequestHandler): void {
    this.prefixHandlers = [...this.prefixHandlers.filter((entry) => entry.prefix !== prefix), { prefix, handler }];
  }

  private dispatchRequest(method: string, params: Record<string, unknown>, targetId: string): Promise<Record<string, unknown>> {
    const matches = this.prefixHandlers.filter((entry) => method.startsWith(entry.prefix));
    matches.sort((a, b) => b.prefix.length - a.prefix.length);
    if (matches[0]) return matches[0].handler(method, params, targetId);
    if (this.requestHandler) return this.requestHandler(method, params, targetId);
    throw new Error('no request handler registered');
  }

  private handlePeerMessage(peer: PeerRecord, raw: string): void {
    let msg: IncomingMessage;
    try {
      msg = JSON.parse(raw) as IncomingMessage;
    } catch {
      return;
    }
    if (typeof msg.method === 'string' && typeof msg.id === 'number' && msg.event === undefined) {
      // page→Node request (mux: longest matching prefix handler, else fallback);
      // sync throws from dispatchRequest become rejections on the same chain
      const id = msg.id;
      const method = msg.method;
      const params = msg.params ?? {};
      const targetId = peer.targetId;
      Promise.resolve()
        .then(() => this.dispatchRequest(method, params, targetId))
        .then((result) => peer.ws.send(JSON.stringify({ id, result })))
        .catch((err: Error) => peer.ws.send(JSON.stringify({ id, error: { message: String(err.message ?? err) } })));
      return;
    }
    if (typeof msg.id === 'number') {
      const entry = peer.pending.get(msg.id);
      if (!entry) return;
      peer.pending.delete(msg.id);
      clearTimeout(entry.timer);
      if (msg.error) {
        entry.reject(new FluxTestError('gateway-peer-lost', msg.error.message));
      } else {
        entry.resolve(msg.result ?? {});
      }
      return;
    }
    if (typeof msg.event === 'string') {
      // P1-MA2.1R2-01: the kernel binds its channel via the session.attach
      // payload, not the URL parameter. A payload claiming a different
      // targetId than the connection was registered with is an impersonation
      // attempt — fail closed before the claim can reroute test results.
      if (
        msg.event === 'session.attach' &&
        msg.payload &&
        typeof msg.payload === 'object' &&
        typeof (msg.payload as { targetId?: unknown }).targetId === 'string' &&
        (msg.payload as { targetId: string }).targetId !== peer.targetId
      ) {
        peer.ws.close(4003, 'targetId mismatch');
        return;
      }
      this.events.emit(msg.event, { targetId: peer.targetId, payload: msg.payload });
    }
  }

  on(event: GatewayPageEvent | 'attach' | 'detach', handler: (arg: { targetId: string; payload: unknown }) => void): () => void {
    this.events.on(event, handler);
    return () => this.events.off(event, handler);
  }

  private requirePeer(targetId: string): PeerRecord {
    const peer = this.peers.get(targetId);
    if (!peer) {
      throw new FluxTestError('gateway-no-peer', `no attached peer for target ${targetId}`);
    }
    return peer;
  }

  getPeer(targetId: string): GatewayPeer {
    const peer = this.requirePeer(targetId);
    return {
      targetId,
      sendRequest: (method, params = {}, timeoutMs = 10_000) => {
        const id = peer.nextId++;
        return new Promise((resolve, reject) => {
          const timer = setTimeout(() => {
            peer.pending.delete(id);
            reject(new FluxTestError('gateway-peer-lost', `request ${method} timed out after ${timeoutMs}ms`, { method }));
          }, timeoutMs);
          peer.pending.set(id, { resolve, reject, timer });
          if (peer.ws.readyState !== WebSocket.OPEN) {
            clearTimeout(timer);
            peer.pending.delete(id);
            reject(new FluxTestError('gateway-peer-lost', 'peer socket not open'));
            return;
          }
          peer.ws.send(JSON.stringify({ id, method, params }));
        });
      },
      notify: (method, params = {}) => {
        if (peer.ws.readyState === WebSocket.OPEN) {
          peer.ws.send(JSON.stringify({ method, params }));
        }
      },
    };
  }

  async close(): Promise<void> {
    const wss = this.wss;
    if (!wss) return;
    for (const [targetId, peer] of this.peers) {
      peer.ws.close(4001, 'gateway shutting down');
      this.failPendingRequests(peer, `peer ${targetId} disconnected with pending request`);
      this.events.emit('detach', { targetId, payload: undefined });
    }
    this.peers.clear();
    await new Promise<void>((resolve) => wss.close(() => resolve()));
    this.wss = null;
  }
}
