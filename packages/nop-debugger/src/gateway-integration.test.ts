import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Ajv from 'ajv';
import { createNopDebugger } from './controller.js';
import type { NopDebuggerController } from './types.js';
import type { InterceptFramePayload } from './protocol/types.js';
import methodsSchema from '../protocol/methods.schema.json';

class MockWebSocket {
  static instances: MockWebSocket[] = [];
  static OPEN = 1;
  static CLOSED = 3;
  static server: (message: unknown) => Record<string, unknown> | null = () => null;
  readonly OPEN = 1;
  readonly CLOSED = 3;
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  readonly sent: unknown[] = [];

  constructor(public url: string) {
    MockWebSocket.instances.push(this);
    queueMicrotask(() => this.open());
  }

  static reset(): void {
    MockWebSocket.instances = [];
  }

  open(): void {
    this.readyState = MockWebSocket.OPEN;
    this.onopen?.();
  }

  send(data: string): void {
    const message = JSON.parse(data) as { id: string; method: string };
    this.sent.push(message);
    const reply = MockWebSocket.server(message);
    if (reply) {
      queueMicrotask(() => this.onmessage?.({ data: JSON.stringify(reply) }));
    }
  }

  pushEvent(event: string, payload: unknown): void {
    queueMicrotask(() => this.onmessage?.({ data: JSON.stringify({ event, payload }) }));
  }

  close(): void {
    if (this.readyState === MockWebSocket.CLOSED) return;
    this.readyState = MockWebSocket.CLOSED;
    this.onclose?.();
  }
}

function ok(id: string) {
  return { id, result: { ok: true } };
}

function makeGatewayServer() {
  const received: Array<{ id: string; method: string; params?: unknown }> = [];
  MockWebSocket.server = (message) => {
    const msg = message as { id: string; method: string; params?: unknown };
    received.push(msg);
    switch (msg.method) {
      case 'session.attach':
        return { id: msg.id, result: { sessionId: 'gw-session-1', heartbeatIntervalMs: 60000 } };
      case 'log.emit':
      case 'intercept.register':
      case 'intercept.resolve':
      case 'session.heartbeat':
      case 'baseline.put':
        return ok(msg.id);
      case 'capture.upload':
        return { id: msg.id, result: { mediaId: `media-${(msg.params as { id: string }).id}`, url: 'oss://bucket/media' } };
      case 'baseline.get':
        return {
          id: msg.id,
          result: { baseline: { key: (msg.params as { key: string }).key, imageRef: 'oss://bucket/b.webp', createdAt: 1 } },
        };
      case 'intercept.auditQuery':
        return {
          id: msg.id,
          result: {
            entries: [{ eventId: 'e-1', service: 'user/query', action: 'continue', at: 1 }],
            droppedAuditCount: 2,
          },
        };
      case 'correlate.spansQuery':
        return {
          id: msg.id,
          result: {
            spans: [{ spanId: 'sp-1', interactionId: 'it-1', service: 'user-service', durationMs: 42 }],
            droppedSpanCount: 0,
          },
        };
      default:
        return ok(msg.id);
    }
  };
  return received;
}

async function waitFor(predicate: () => boolean, label: string): Promise<void> {
  await vi.waitFor(
    () => {
      if (!predicate()) {
        throw new Error(`condition not met: ${label}`);
      }
    },
    { timeout: 3000, interval: 20 },
  );
}

describe('gateway integration (mock gateway full chain)', () => {
  let controller: NopDebuggerController;

  beforeEach(() => {
    MockWebSocket.reset();
    vi.stubGlobal('WebSocket', MockWebSocket);
    makeGatewayServer();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('attach -> log mirror -> register -> frame -> resolve modify -> auditQuery -> spansQuery -> upload -> baseline', async () => {
    controller = createNopDebugger({ id: 'gw-int', enabled: true, gateway: { url: 'wss://mock', rpcTimeoutMs: 1000 } });
    const gateway = controller.gateway!;
    await waitFor(() => gateway.snapshot().state === 'connected', 'gateway connected');
    expect(gateway.snapshot().sessionId).toBe('gw-session-1');
    expect(MockWebSocket.instances.length).toBe(1);
    const socket = MockWebSocket.instances[0]!;

    controller.onActionError(new Error('boom'), {
      runtime: {} as never,
      scope: {} as never,
    } as never);
    await waitFor(() => socket.sent.some((m) => (m as { method: string }).method === 'log.emit'), 'log mirrored');
    const mirrored = socket.sent.filter((m) => (m as { method: string }).method === 'log.emit');
    expect(mirrored.length).toBe(1);

    await expect(gateway.intercept.register({ service: 'user/query' })).resolves.toBeUndefined();
    await expect(
      gateway.intercept.resolve('e-1', 'modify', { patch: [{ op: 'replace', path: '/id', value: 8 }] }),
    ).resolves.toBeUndefined();

    const frame: InterceptFramePayload = {
      eventId: 'e-1',
      phase: 'before:handler',
      service: 'user/query',
      requestId: 'r-1',
      interactionId: 'it-1',
      timeoutMs: 3000,
      args: { id: 7 },
    };
    socket.pushEvent('intercept.frame', frame);
    await waitFor(() => gateway.snapshot().frames.length === 1, 'frame recorded');
    const interceptEvents = controller.queryEvents({ kind: 'intercept' });
    expect(interceptEvents.length).toBe(1);
    expect(interceptEvents[0]!.interactionId).toBe('it-1');
    expect(interceptEvents[0]!.requestInstanceId).toBe('r-1');

    socket.pushEvent('intercept.degraded', { eventId: 'e-1', reason: 'timeout', detail: 'no operator response' });
    await waitFor(() => gateway.snapshot().degraded.length === 1, 'degraded recorded');
    expect(interceptEvents[0]!.id).toBeTypeOf('number');

    await waitFor(() => {
      const event = controller.queryEvents({ kind: 'intercept' })[0]!;
      return event.level === 'warning';
    }, 'degraded mapped to entry status');

    const audit = await gateway.auditQuery();
    expect(audit).toMatchObject({ droppedAuditCount: 2 });
    expect(audit.entries[0]).toMatchObject({ eventId: 'e-1' });

    const spans = await gateway.spansQuery('it-1');
    expect(spans.spans[0]).toMatchObject({ spanId: 'sp-1', durationMs: 42 });

    let uploadedResult: { mediaId: string; url: string } | null = null;
    gateway.onUploaded((result) => {
      uploadedResult = result;
    });
    gateway.upload({ id: 'shot-1', kind: 'screenshot', encoding: 'base64', bytes: 'AAAA', mime: 'image/png' });
    await waitFor(() => uploadedResult !== null, 'upload result delivered');
    expect(uploadedResult).toEqual({ mediaId: 'media-shot-1', url: 'oss://bucket/media' });
    await waitFor(() => gateway.snapshot().uploadedCount === 1, 'upload counted');

    await expect(gateway.baseline.get('fp-1:1280x800:step-1')).resolves.toMatchObject({ key: 'fp-1:1280x800:step-1' });
    await expect(
      gateway.baseline.put({ key: 'fp-1', imageRef: 'oss://bucket/b.webp', createdAt: 1 }),
    ).resolves.toBeUndefined();
  });

  it('unreachable gateway keeps local behavior intact and counts failures', async () => {
    MockWebSocket.server = () => null;
    controller = createNopDebugger({ id: 'gw-int-off', enabled: true, gateway: { url: 'wss://mock', rpcTimeoutMs: 200 } });
    const gateway = controller.gateway!;
    await waitFor(() => gateway.snapshot().connectFailures >= 1, 'connect failure counted');
    expect(gateway.snapshot().state).toBe('disconnected');
    expect(gateway.snapshot().lastError).toContain('timed out');

    controller.onActionError(new Error('boom'), { runtime: {} as never, scope: {} as never } as never);
    expect(controller.queryEvents({ kind: 'error' }).length).toBe(1);
    expect(gateway.snapshot().mirrorFailures).toBe(0);
  });

  it('log mirror drains a large backlog in capped batches without dropping events', async () => {
    controller = createNopDebugger({ id: 'gw-int-batch', enabled: true, gateway: { url: 'wss://mock', rpcTimeoutMs: 1000 } });
    const gateway = controller.gateway!;
    await waitFor(() => gateway.snapshot().state === 'connected', 'gateway connected');
    const socket = MockWebSocket.instances[0]!;
    for (let i = 0; i < 120; i++) {
      controller.onActionError(new Error(`boom-${i}`), { runtime: {} as never, scope: {} as never } as never);
    }
    await waitFor(
      () => socket.sent.filter((m) => (m as { method: string }).method === 'log.emit').length === 120,
      'all events eventually mirrored despite batch cap',
    );
    expect(socket.sent.filter((m) => (m as { method: string }).method === 'log.emit').length).toBe(120);
    expect(gateway.snapshot().mirrorFailures).toBe(0);
  });

  it('no gateway option leaves controller.gateway undefined', () => {
    controller = createNopDebugger({ id: 'gw-int-none' });
    expect(controller.gateway).toBeUndefined();
  });

  it('diagnostic upload enabled: collectDiagnosticBundle enqueues a schema-valid kind=session capture with truthful redactionProof', async () => {
    controller = createNopDebugger({
      id: 'gw-diag-on',
      enabled: true,
      gateway: { url: 'wss://mock', rpcTimeoutMs: 1000, diagnosticUpload: true },
    });
    const gateway = controller.gateway!;
    await waitFor(() => gateway.snapshot().state === 'connected', 'gateway connected');
    const socket = MockWebSocket.instances[0]!;

    const bundle = (await controller.automation.collectDiagnosticBundle!({
      version: 1,
      meta: { startedAt: 1 },
      clock: { origin: 1, events: [] },
      inputs: [],
      envFrames: [],
      checkpoints: [],
      logs: [],
    } as never)) as { uploadPath: string; sessionId: string };
    expect(bundle.uploadPath).toBe('gateway');

    await waitFor(
      () => socket.sent.some((m) => (m as { method: string }).method === 'capture.upload'),
      'diag capture.upload sent',
    );
    const uploadMessage = socket.sent.find((m) => (m as { method: string }).method === 'capture.upload')!;
    const params = (uploadMessage as { params: Record<string, unknown> }).params;
    expect(params.kind).toBe('session');
    expect(params.mime).toBe('application/json');
    expect(params.encoding).toBe('base64');
    expect((params.refs as { sessionId?: string }).sessionId).toBe(controller.sessionId);
    const proof = params.redactionProof as { maskApplied: boolean };
    expect(proof.maskApplied).toBe(true);
    const decoded = JSON.parse(atob(params.bytes as string)) as { sessionId: string };
    expect(decoded.sessionId).toBe(bundle.sessionId);

    const ajv = new Ajv({ strict: false, allErrors: true });
    const validate = ajv.compile(
      (methodsSchema as { definitions: Record<string, unknown> }).definitions.captureUploadParams as object,
    );
    expect(validate(params)).toBe(true);

    await waitFor(() => gateway.snapshot().diagUpload?.status === 'uploaded', 'diagUpload uploaded');
    expect(gateway.snapshot().diagUpload?.mediaId).toMatch(/^media-diag-/);
    expect(gateway.snapshot().diagUpload).toMatchObject({ status: 'uploaded' });
    const diagEvents = controller.queryEvents({ source: 'gateway:diagUpload' });
    expect(diagEvents.length).toBe(1);
    expect(diagEvents[0]!.summary).toContain('uploaded');
    expect(diagEvents[0]!.level).toBe('success');
  });

  it('diagnostic upload disabled or absent: collectDiagnosticBundle never enqueues and stays local', async () => {
    controller = createNopDebugger({
      id: 'gw-diag-off',
      enabled: true,
      gateway: { url: 'wss://mock', rpcTimeoutMs: 1000 },
    });
    const gateway = controller.gateway!;
    await waitFor(() => gateway.snapshot().state === 'connected', 'gateway connected');
    const socket = MockWebSocket.instances[0]!;
    const session = {
      version: 1,
      meta: { startedAt: 1 },
      clock: { origin: 1, events: [] },
      inputs: [],
      envFrames: [],
      checkpoints: [],
      logs: [],
    };
    const bundle = (await controller.automation.collectDiagnosticBundle!(session as never)) as {
      uploadPath: string;
    };
    expect(bundle.uploadPath).toBe('local');
    expect(socket.sent.some((m) => (m as { method: string }).method === 'capture.upload')).toBe(false);
    expect(gateway.snapshot().diagUpload).toBeNull();
    expect(controller.queryEvents({ source: 'gateway:diagUpload' })).toHaveLength(0);

    const noGatewayController = createNopDebugger({ id: 'gw-diag-plain', enabled: true });
    const plainBundle = (await noGatewayController.automation.collectDiagnosticBundle!(
      session as never,
    )) as { uploadPath: string };
    expect(plainBundle.uploadPath).toBe('local');
  });

  it('diagnostic upload failure: local retention with retry, then delivered after gateway recovery', async () => {
    const received: Array<{ id: string; method: string; params?: unknown }> = [];
    let uploadFailures = 2;
    MockWebSocket.server = (message) => {
      const msg = message as { id: string; method: string; params?: unknown };
      received.push(msg);
      if (msg.method === 'capture.upload' && uploadFailures > 0) {
        uploadFailures -= 1;
        return { id: msg.id, error: { code: 'archive-unavailable', message: 'gateway down' } };
      }
      if (msg.method === 'session.attach') {
        return { id: msg.id, result: { sessionId: 'gw-session-1', heartbeatIntervalMs: 60000 } };
      }
      if (msg.method === 'capture.upload') {
        return { id: msg.id, result: { mediaId: `media-${(msg.params as { id: string }).id}`, url: 'oss://bucket/media' } };
      }
      return ok(msg.id);
    };
    controller = createNopDebugger({
      id: 'gw-diag-retry',
      enabled: true,
      gateway: { url: 'wss://mock', rpcTimeoutMs: 1000, diagnosticUpload: true },
    });
    const gateway = controller.gateway!;
    await waitFor(() => gateway.snapshot().state === 'connected', 'gateway connected');

    await controller.automation.collectDiagnosticBundle!({
      version: 1,
      meta: { startedAt: 1 },
      clock: { origin: 1, events: [] },
      inputs: [],
      envFrames: [],
      checkpoints: [],
      logs: [],
    } as never);
    await waitFor(() => gateway.snapshot().diagUpload?.status === 'pending', 'diagUpload pending');
    expect(gateway.snapshot().pendingUploads).toBe(1);

    await waitFor(() => gateway.snapshot().diagUpload?.status === 'uploaded', 'diag uploaded after retries');
    expect(gateway.snapshot().uploadedCount).toBe(1);
    const uploadCalls = received.filter((m) => m.method === 'capture.upload');
    expect(uploadCalls.length).toBe(3);
    await waitFor(() => {
      const localRetained = controller.queryEvents({ source: 'gateway:diagUpload' })[0]!;
      return localRetained.summary.includes('uploaded');
    }, 'store event reflects uploaded status');
    expect(controller.queryEvents({ source: 'gateway:diagUpload' })[0]!.level).toBe('success');
    expect(gateway.snapshot().diagUpload).toMatchObject({ status: 'uploaded', url: 'oss://bucket/media' });
  });
});
