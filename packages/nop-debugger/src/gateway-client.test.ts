import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeResponse, ProtocolError } from './protocol/codec.js';
import { GatewayClient, type GatewayTransport } from './gateway-client.js';

class MockTransport implements GatewayTransport {
  readonly sent: string[] = [];
  private messageHandler: ((data: string) => void) | null = null;
  private closeHandler: (() => void) | null = null;
  closed = false;

  /** Server-side responder: return a JSON string reply or null to stay silent. */
  responder: (message: Record<string, unknown>) => string | null = () => null;

  send(message: string): void {
    this.sent.push(message);
    const reply = this.responder(JSON.parse(message) as Record<string, unknown>);
    if (reply !== null) {
      queueMicrotask(() => this.messageHandler?.(reply));
    }
  }

  onMessage(handler: (data: string) => void): void {
    this.messageHandler = handler;
  }

  onClose(handler: () => void): void {
    this.closeHandler = handler;
  }

  close(): void {
    this.closed = true;
    this.closeHandler?.();
  }

  pushEvent(event: string, payload: unknown): void {
    this.messageHandler?.(JSON.stringify({ event, payload }));
  }

  pushRaw(data: string): void {
    this.messageHandler?.(data);
  }

  simulateClose(): void {
    this.closeHandler?.();
  }
}

describe('GatewayClient', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function makeAttachResponder(transport: MockTransport, heartbeatIntervalMs = 15000) {
    transport.responder = (message) => {
      if (message.method === 'session.attach') {
        return JSON.stringify(encodeResponse(message.id as string, { result: { sessionId: 'gw-1', heartbeatIntervalMs } }));
      }
      return null;
    };
  }

  it('attach roundtrip: connect resolves with the gateway session', async () => {
    const transport = new MockTransport();
    makeAttachResponder(transport);
    const client = new GatewayClient(() => transport, { attachParams: { appVersion: '1.0.0' } });
    const promise = client.connect();
    await vi.advanceTimersByTimeAsync(0);
    const result = await promise;
    expect(result).toMatchObject({ sessionId: 'gw-1', heartbeatIntervalMs: 15000 });
    expect(client.getState()).toBe('connected');
    const attach = JSON.parse(transport.sent[0]!);
    expect(attach.method).toBe('session.attach');
    expect(attach.params.appVersion).toBe('1.0.0');
  });

  it('correlates concurrent rpc ids to their pending requests', async () => {
    const transport = new MockTransport();
    const replies: string[] = [];
    transport.responder = (message) => {
      const inverted = message.method === 'session.attach' ? { ok: false } : { ok: true };
      replies.push(JSON.stringify(encodeResponse(message.id as string, { result: inverted })));
      return null;
    };
    const client = new GatewayClient(() => transport);
    const attachPromise = client.connect();
    await vi.advanceTimersByTimeAsync(0);
    void attachPromise;

    const slow = client.rpc('log.emit', { log: { id: 'l1', kind: 'action', label: 'x', status: 'pending', startedAt: 1 } });
    const fast = client.rpc('log.emit', { log: { id: 'l2', kind: 'action', label: 'y', status: 'pending', startedAt: 2 } });
    const fastId = JSON.parse(transport.sent[2]!).id;
    const slowId = JSON.parse(transport.sent[1]!).id;
    expect(fastId).not.toEqual(slowId);

    transport.pushRaw(replies.find((r) => r.includes(fastId))!);
    transport.pushRaw(replies.find((r) => r.includes(slowId))!);
    await expect(fast).resolves.toEqual({ ok: true });
    await expect(slow).resolves.toEqual({ ok: true });
  });

  it('rejects an rpc on timeout and frees the pending slot', async () => {
    const transport = new MockTransport();
    makeAttachResponder(transport);
    const client = new GatewayClient(() => transport, { rpcTimeoutMs: 1000 });
    const attach = client.connect();
    await vi.advanceTimersByTimeAsync(0);
    await attach;

    const rejection = client.rpc('baseline.get', { key: 'k-1' });
    const expectation = expect(rejection).rejects.toMatchObject({ code: 'gateway-timeout' });
    await vi.advanceTimersByTimeAsync(1001);
    await expectation;
  });

  it('dispatches events to subscribers and ignores unknown events', async () => {
    const transport = new MockTransport();
    makeAttachResponder(transport);
    const client = new GatewayClient(() => transport);
    const attach = client.connect();
    await vi.advanceTimersByTimeAsync(0);
    await attach;

    const seen: unknown[] = [];
    client.on('intercept.frame', (payload) => seen.push(payload));
    transport.pushEvent('intercept.frame', { eventId: 'e-1', timeoutMs: 100 });
    transport.pushEvent('intercept.degraded', { eventId: 'e-9', reason: 'timeout' });
    transport.pushEvent('totally.unknown', { whatever: true });

    expect(seen).toEqual([{ eventId: 'e-1', timeoutMs: 100 }]);
    expect(client.getUnknownEventCount()).toBe(2);
  });

  it('cleans pending rpcs on disconnect and preserves subscriptions', async () => {
    const transport = new MockTransport();
    makeAttachResponder(transport);
    const client = new GatewayClient(() => transport);
    const attach = client.connect();
    await vi.advanceTimersByTimeAsync(0);
    await attach;

    const seen: unknown[] = [];
    client.on('intercept.frame', (payload) => seen.push(payload));
    let disconnectError: unknown;
    client.rpc('baseline.get', { key: 'k-1' }).catch((error) => {
      disconnectError = error;
    });

    transport.simulateClose();
    await vi.advanceTimersByTimeAsync(0);
    expect((disconnectError as ProtocolError).code).toBe('gateway-disconnected');
    expect(client.getState()).toBe('disconnected');
    expect(client.getSessionId()).toBeNull();

    transport.pushEvent('intercept.frame', { eventId: 'e-2' });
    expect(seen).toEqual([{ eventId: 'e-2' }]);
  });

  it('sends heartbeats on the attach-provided cadence', async () => {
    const transport = new MockTransport();
    transport.responder = (message) => {
      if (message.method === 'session.attach') {
        return JSON.stringify(encodeResponse(message.id as string, { result: { sessionId: 'gw-1', heartbeatIntervalMs: 5000 } }));
      }
      return JSON.stringify(encodeResponse(message.id as string, { result: { ok: true } }));
    };
    const client = new GatewayClient(() => transport);
    const attach = client.connect();
    await vi.advanceTimersByTimeAsync(0);
    await attach;

    await vi.advanceTimersByTimeAsync(10_000);
    const heartbeatMessages = transport.sent.map((m) => JSON.parse(m) as { method: string }).filter((m) => m.method === 'session.heartbeat');
    expect(heartbeatMessages.length).toBe(2);
  });

  it('reconnect leaves no pending leaks and re-attaches cleanly', async () => {
    const transportA = new MockTransport();
    makeAttachResponder(transportA);
    const client = new GatewayClient(() => transportA, { attachParams: { sessionId: 'seed' } });
    const attach = client.connect();
    await vi.advanceTimersByTimeAsync(0);
    await attach;
    expect(transportA.closed).toBe(false);

    client.rpc('baseline.get', { key: 'k' }).catch(() => {
      // dropped on disconnect; leak-free-ness is asserted via the fresh attach below
    });
    transportA.simulateClose();
    await vi.advanceTimersByTimeAsync(0);

    const transportB = new MockTransport();
    makeAttachResponder(transportB);
    (client as unknown as { createTransport: () => GatewayTransport }).createTransport = () => transportB;
    const reconnect = client.connect();
    await vi.advanceTimersByTimeAsync(0);
    await reconnect;
    expect(client.getState()).toBe('connected');
    expect(client.getSessionId()).toBe('gw-1');
    expect(transportB.sent.length).toBe(1);
    let timeoutError: unknown;
    client.rpc('baseline.get', { key: 'k-2' }).catch((error) => {
      timeoutError = error;
    });
    await vi.advanceTimersByTimeAsync(11_000);
    expect((timeoutError as ProtocolError).code).toBe('gateway-timeout');
  });

  it('rpc rejects with ProtocolError for gateway-reported errors', async () => {
    const transport = new MockTransport();
    transport.responder = (message) => {
      if (message.method === 'session.attach') {
        return JSON.stringify(encodeResponse(message.id as string, { result: { sessionId: 'gw-1' } }));
      }
      return JSON.stringify(encodeResponse(message.id as string, { error: { code: 'forbidden', message: 'capability missing' } }));
    };
    const client = new GatewayClient(() => transport);
    const attach = client.connect();
    await vi.advanceTimersByTimeAsync(0);
    await attach;
    await expect(client.rpc('capture.upload', { id: 'x', kind: 'screenshot', encoding: 'base64', bytes: 'AA', mime: 'image/png' })).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('connect failure on unreachable transport leaves client disconnected without uncaught throws', async () => {
    let created = 0;
    const transport = new MockTransport();
    transport.responder = () => null;
    const client = new GatewayClient(() => {
      created += 1;
      return transport;
    }, { rpcTimeoutMs: 200 });
    let connectError: unknown;
    client.connect().catch((error) => {
      connectError = error;
    });
    await vi.advanceTimersByTimeAsync(250);
    expect((connectError as ProtocolError).code).toBe('gateway-timeout');
    expect(created).toBe(1);
    expect(client.getState()).toBe('disconnected');
  });

  it('attach rejection resets state and closes the transport', async () => {
    const transport = new MockTransport();
    transport.responder = (message) =>
      JSON.stringify(encodeResponse(message.id as string, { error: { code: 'rejected', message: 'no' } }));
    const client = new GatewayClient(() => transport);
    await expect(client.connect()).rejects.toMatchObject({ code: 'rejected' });
    expect(client.getState()).toBe('disconnected');
    expect(transport.closed).toBe(true);
  });

  it('non-JSON and protocol-invalid inbound messages are recorded, not thrown', async () => {
    const transport = new MockTransport();
    makeAttachResponder(transport);
    const client = new GatewayClient(() => transport);
    const attach = client.connect();
    await vi.advanceTimersByTimeAsync(0);
    await attach;

    transport.pushRaw('not json at all');
    transport.pushRaw(JSON.stringify({ id: 42, method: 'x' }));
    expect(client.getDecodeFailures().length).toBe(2);
    expect(client.getDecodeFailures()[0]).toBeInstanceOf(ProtocolError);
  });
});
