import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeResponse } from './protocol/codec.js';
import { wireGatewayController, type NopDebuggerGatewayApi } from './gateway-controller.js';
import type { GatewayTransport } from './gateway-client.js';

/**
 * R2.1 (plan 2715): explicit recording control-plane availability.
 * The gateway never fakes a recording session: capability-missing, not-connected and
 * server-side SPI-missing each map to a distinct explicit `available:false` reason,
 * while a connected+capable gateway runs the real start→status→stop state machine.
 */

class MockTransport implements GatewayTransport {
  readonly sent: string[] = [];
  private messageHandler: ((data: string) => void) | null = null;
  responder: (message: Record<string, unknown>) => string | null = () => null;

  send(message: string): void {
    this.sent.push(message);
    const reply = this.responder(JSON.parse(message) as Record<string, unknown>);
    if (reply !== null) queueMicrotask(() => this.messageHandler?.(reply));
  }

  onMessage(handler: (data: string) => void): void {
    this.messageHandler = handler;
  }

  onClose(_handler: () => void): void {}

  close(): void {}
}

function lastMethod(transport: MockTransport): string {
  return (JSON.parse(transport.sent[transport.sent.length - 1]!) as { method: string }).method;
}

async function wireAndConnect(options: {
  recording?: boolean;
  token?: string;
  attachResult?: Record<string, unknown>;
}): Promise<NopDebuggerGatewayApi> {
  const transport = new MockTransport();
  const attachResult = options.attachResult ?? {
    sessionId: 'gw-1',
    capabilities: options.recording ? ['intercept', 'baseline', 'recording.v1'] : ['intercept', 'baseline'],
  };
  transport.responder = (message) => {
    if (message.method === 'session.attach') {
      return JSON.stringify(encodeResponse(message.id as string, { result: attachResult }));
    }
    return null;
  };
  const api = wireGatewayController({
    store: {
      subscribe: () => () => undefined,
      getSnapshot: () => ({ events: [] }),
      append: () => undefined,
      updateEvent: () => false,
    },
    gateway: { url: 'ws://gateway.test', recording: options.recording, token: options.token },
    createTransport: () => transport,
  });
  await api.connect();
  await vi.advanceTimersByTimeAsync(0);
  return api;
}

describe('gateway recording control plane (R2.1, plan 2715)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('unavailable before connect (not-connected), without sending any rpc', async () => {
    const transport = new MockTransport();
    const api = wireGatewayController({
      store: { subscribe: () => () => undefined, getSnapshot: () => ({ events: [] }), append: () => undefined, updateEvent: () => false },
      gateway: { url: 'ws://gateway.test', recording: true },
      createTransport: () => transport,
    });
    const result = await api.recording.start();
    expect(result).toEqual({ available: false, reason: 'not-connected' });
    // auto-attach fires, but no record.* rpc ever leaves the client
    expect(transport.sent.some((m) => (JSON.parse(m) as { method: string }).method.startsWith('record.'))).toBe(false);
  });

  it('negotiates recording capability and token on attach', async () => {
    const transport = new MockTransport();
    const api = await (async () => {
      const attachResult = { sessionId: 'gw-1', capabilities: ['intercept', 'baseline', 'recording.v1'] };
      transport.responder = (message) => {
        if (message.method === 'session.attach') {
          return JSON.stringify(encodeResponse(message.id as string, { result: attachResult }));
        }
        return null;
      };
      const wired = wireGatewayController({
        store: { subscribe: () => () => undefined, getSnapshot: () => ({ events: [] }), append: () => undefined, updateEvent: () => false },
        gateway: { url: 'ws://gateway.test', recording: true, token: 'erp-token-1' },
        createTransport: () => transport,
      });
      await wired.connect();
      await vi.advanceTimersByTimeAsync(0);
      return wired;
    })();
    const attach = JSON.parse(transport.sent[0]!) as { params: Record<string, unknown> };
    expect(attach.params.capabilities).toContain('recording');
    expect(attach.params.token).toBe('erp-token-1');
    expect(api.snapshot().recording.availability.available).toBe(true);
    void api;
  });

  it('explicitly capability-missing when gateway does not echo recording.v1', async () => {
    // gateway echoes attach but WITHOUT recording.v1 (disabled / no permission / SPI missing)
    const api = await wireAndConnect({
      recording: true,
      attachResult: { sessionId: 'gw-1', capabilities: ['intercept', 'baseline'] },
    });
    const result = await api.recording.start();
    expect(result).toMatchObject({ available: false, reason: 'capability-missing' });
    expect(api.snapshot().recording.recordingSessionId).toBeNull();
  });

  it('maps server-side method-not-implemented to spi-missing without throwing', async () => {
    const transport = new MockTransport();
    const api = await (async () => {
      const attachResult = { sessionId: 'gw-1', capabilities: ['intercept', 'baseline', 'recording.v1'] };
      transport.responder = (message) => {
        if (message.method === 'session.attach') {
          return JSON.stringify(encodeResponse(message.id as string, { result: attachResult }));
        }
        if (typeof message.method === 'string' && message.method.startsWith('record.')) {
          return JSON.stringify(encodeResponse(message.id as string, { error: { code: 'nop.err.devtools.method-not-implemented', message: 'recorder SPI missing' } }));
        }
        return null;
      };
      const wired = wireGatewayController({
        store: { subscribe: () => () => undefined, getSnapshot: () => ({ events: [] }), append: () => undefined, updateEvent: () => false },
        gateway: { url: 'ws://gateway.test', recording: true },
        createTransport: () => transport,
      });
      await wired.connect();
      await vi.advanceTimersByTimeAsync(0);
      return wired;
    })();
    const result = await api.recording.start();
    expect(result).toMatchObject({ available: false, reason: 'spi-missing' });
    expect(api.snapshot().recording.recordingSessionId).toBeNull();
  });

  it('runs the real start→mark→status→stop state machine when capable', async () => {
    const transport = new MockTransport();
    let session: Record<string, unknown> | null = null;
    const api = await (async () => {
      const attachResult = { sessionId: 'gw-1', capabilities: ['intercept', 'baseline', 'recording.v1'] };
      transport.responder = (message) => {
        if (message.method === 'session.attach') {
          return JSON.stringify(encodeResponse(message.id as string, { result: attachResult }));
        }
        const method = message.method as string;
        if (method === 'record.start') {
          session = { recordingSessionId: 'rec-1', state: 'ACTIVE', currentSeq: 0, entryCount: 0, droppedCount: 0, activeRequestCount: 0, limitWarning: false, truncated: false, createdAt: 1, sealedAt: 0 };
          return JSON.stringify(encodeResponse(message.id as string, { result: { recordingSessionId: 'rec-1', currentSeq: 0, limits: {} } }));
        }
        if (method === 'record.mark') {
          return JSON.stringify(encodeResponse(message.id as string, { result: { marked: true } }));
        }
        if (method === 'record.status') {
          return JSON.stringify(encodeResponse(message.id as string, { result: { ...session, currentSeq: 2, entryCount: 2 } }));
        }
        if (method === 'record.stop') {
          return JSON.stringify(encodeResponse(message.id as string, { result: { recordingSessionId: 'rec-1', state: 'SEALED', currentSeq: 2, droppedCount: 0 } }));
        }
        return null;
      };
      const wired = wireGatewayController({
        store: { subscribe: () => () => undefined, getSnapshot: () => ({ events: [] }), append: () => undefined, updateEvent: () => false },
        gateway: { url: 'ws://gateway.test', recording: true },
        createTransport: () => transport,
      });
      await wired.connect();
      await vi.advanceTimersByTimeAsync(0);
      return wired;
    })();

    const started = await api.recording.start();
    expect(started).toMatchObject({ available: true, result: { recordingSessionId: 'rec-1' } });
    expect(api.snapshot().recording.recordingSessionId).toBe('rec-1');

    const marked = await api.recording.mark({ recordingSessionId: 'rec-1', label: 'step-1' });
    expect(marked).toMatchObject({ available: true, result: { marked: true } });

    const status = await api.recording.status('rec-1');
    expect(status).toMatchObject({ available: true, result: { entryCount: 2 } });

    const stopped = await api.recording.stop('rec-1');
    expect(stopped).toMatchObject({ available: true, result: { state: 'SEALED' } });
    expect(api.snapshot().recording.recordingSessionId).toBeNull();
    expect(lastMethod(transport)).toBe('record.stop');
  });
});

describe('recording session-entry upload (R2.2 Phase 2, plan 2716)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function wireWithRecordingUpload(recordResponder?: (message: Record<string, unknown>) => string | null) {
    const transport = new MockTransport();
    transport.responder = (message) => {
      if (message.method === 'session.attach') {
        return JSON.stringify(encodeResponse(message.id as string, {
          result: { sessionId: 'gw-1', capabilities: ['intercept', 'baseline', 'recording.v1'] },
        }));
      }
      if (message.method === 'record.start' || message.method === 'record.stop') {
        if (message.method === 'record.start') {
          return JSON.stringify(encodeResponse(message.id as string, { result: { recordingSessionId: 'rec-1', currentSeq: 0, limits: {} } }));
        }
        return JSON.stringify(encodeResponse(message.id as string, { result: { recordingSessionId: 'rec-1', state: 'SEALED', currentSeq: 0, droppedCount: 0 } }));
      }
      if (recordResponder) return recordResponder(message);
      return null;
    };
    const api = wireGatewayController({
      store: { subscribe: () => () => undefined, getSnapshot: () => ({ events: [] }), append: () => undefined, updateEvent: () => false },
      gateway: { url: 'ws://gateway.test', recording: true },
      createTransport: () => transport,
    });
    return { api, transport, waitReady: () => vi.advanceTimersByTimeAsync(0) };
  }

  it('captureEntry buffers without an active session and never uploads', async () => {
    const { api, transport } = wireWithRecordingUpload();
    await vi.advanceTimersByTimeAsync(0);
    api.recording.captureEntry({ label: 'x' });
    await api.recording.flushEntries();
    expect(transport.sent.some((m) => m.includes('capture.upload'))).toBe(false);
  });

  it('flushes buffered entries as kind=session upload after the timer and resets pending count', async () => {
    const { api, transport } = wireWithRecordingUpload();
    await vi.advanceTimersByTimeAsync(0);
    const started = await api.recording.start();
    expect(started).toMatchObject({ available: true });
    console.log('DBG state:', JSON.stringify(api.snapshot().state), 'sess:', api.snapshot().recording.recordingSessionId);
    api.recording.captureEntry({ label: 'click-1' });
    console.log('DBG pending:', api.recording.pendingEntryCount(), 'lastError:', api.snapshot().lastError);
    await vi.advanceTimersByTimeAsync(1100);
    console.log('DBG after timer pending:', api.recording.pendingEntryCount(), 'lastError:', api.snapshot().lastError, new Error().stack);
    expect(api.recording.pendingEntryCount()).toBe(0);
    const uploadFrame = transport.sent.find((m) => m.includes('capture.upload'))!;
    const parsed = JSON.parse(uploadFrame) as { params: { kind: string; bytes: string; mime: string } };
    expect(parsed.params.kind).toBe('session');
    expect(parsed.params.mime).toBe('application/json');
    const decoded = JSON.parse(atob(parsed.params.bytes)) as Array<Record<string, unknown>>;
    expect(decoded).toHaveLength(1);
    expect(decoded[0]).toMatchObject({ kind: 'frontend-event', label: 'click-1', recordingSessionId: 'rec-1' });
    expect(typeof decoded[0]!.clientSeq).toBe('number');
  });

  it('flushes immediately at the 10-entry batch threshold', async () => {
    let uploads = 0;
    const { api, transport } = wireWithRecordingUpload((message) => {
      if (message.method === 'capture.upload') {
        uploads++;
        return JSON.stringify(encodeResponse(message.id as string, { result: { acceptedCount: 10, lastServerSeq: 10 } }));
      }
      return null;
    });
    await vi.advanceTimersByTimeAsync(0);
    await api.recording.start();
    for (let i = 0; i < 10; i++) api.recording.captureEntry({ label: `e${i}` });
    await vi.advanceTimersByTimeAsync(0);
    expect(uploads).toBe(1);
    expect(transport.sent.some((m) => m.includes('capture.upload'))).toBe(true);
  });

  it('stops clear pending entries and halts further uploads', async () => {
    const { api, transport } = wireWithRecordingUpload();
    await vi.advanceTimersByTimeAsync(0);
    await api.recording.start();
    api.recording.captureEntry({ label: 'x' });
    await api.recording.stop('rec-1');
    expect(api.recording.pendingEntryCount()).toBe(0);
    api.recording.captureEntry({ label: 'y' });
    await vi.advanceTimersByTimeAsync(1100);
    expect(transport.sent.some((m) => m.includes('capture.upload'))).toBe(false);
  });
});
