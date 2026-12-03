import { expect, it, vi } from 'vitest';
import { wireGatewayController } from './gateway-controller.js';
import { projectShareEvidence, readShareEvidence } from './share-evidence.js';
import { gatewayShareUpload } from './share-gateway.js';
import { createDebuggerStore } from './store.js';
import type { GatewayTransport } from './gateway-client.js';
import type { CaptureUploadParams } from './protocol/types.js';

it('blocks raw media, raw mirror and legacy session uploads at the outbound transport', async () => {
  const marker = 'private-gateway-fixture';
  const sent: { id: string; method: string; params: CaptureUploadParams }[] = [];
  let failUpload = false;
  let accept: (data: string) => void = () => {};
  const transport: GatewayTransport = {
    close: () => {},
    onClose: () => {},
    onMessage: (handler) => { accept = handler; },
    send: (text) => {
      const request = JSON.parse(text);
      sent.push(request);
      const fail = request.method === 'capture.upload' && failUpload;
      if (fail) failUpload = false;
      queueMicrotask(() => accept(JSON.stringify(fail ? { id: request.id, error: { code: 'offline', message: marker } }
        : { id: request.id, result: request.method === 'session.attach'
          ? { sessionId: 'transport-session', heartbeatIntervalMs: 60_000 }
          : { mediaId: 'media', url: 'https://test.invalid' } })));
    },
  };
  const store = createDebuggerStore({ enabled: true, sessionId: marker, maxEvents: 100, defaultOpen: false, defaultTab: 'overview', position: { x: 0, y: 0 }, errorBufferKeepEarliest: 3, errorBufferKeepLatest: 5 });
  const bytes = btoa(JSON.stringify({ version: 1, raw: marker }));
  const records = new Map<string, unknown>([['up:legacy', { params: { id: 'legacy', kind: 'session', encoding: 'base64', bytes, mime: 'application/json' } }]]);
  const gateway = wireGatewayController({ store: store as never, gateway: { url: 'wss://test.invalid', diagnosticUpload: true }, createTransport: () => transport,
    uploadStore: {
      putRecord: async (key, value) => { records.set(key, value); },
      getRecord: async (key) => records.get(key) ?? null,
      deleteRecord: async (key) => { records.delete(key); },
      recordKeys: async () => [...records.keys()],
    },
  });
  try {
    await vi.waitFor(() => expect(gateway.snapshot().state).toBe('connected'));
    store.append({ kind: 'error', group: 'error', level: 'error', source: marker, summary: marker, detail: marker });
    gateway.upload({ id: marker, kind: 'screenshot', encoding: 'base64', bytes, mime: 'image/png' });
    gateway.uploadDiagnosticBundle({ id: 'diag-legacy', kind: 'session', encoding: 'base64', bytes, mime: 'application/json' });
    gateway.uploadDiagnosticBundle({ id: 'diag-large', kind: 'session', encoding: 'base64', bytes: 'A'.repeat(12_000), mime: 'application/json' });
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(sent.some((call) => call.method === 'log.emit' || call.method === 'capture.upload')).toBe(false);
    gateway.shareDiagnostics();
    await vi.waitFor(() => expect(gateway.snapshot().uploadedCount).toBe(1));
    const params = sent.find((call) => call.method === 'capture.upload')!.params;
    expect(Object.keys(params).sort()).toEqual(['bytes', 'encoding', 'id', 'kind', 'mime', 'refs']);
    const evidence = readShareEvidence(atob(params.bytes), 'gateway');
    expect(params.refs).toEqual({ sessionId: evidence.packageId });
    expect(evidence.events).toContainEqual({ id: 1, kind: 'error', level: 'error', code: 'runtime-error', durationMs: null, parent: null, source: null });
    expect(JSON.stringify(sent)).not.toContain(marker);
    await gateway.detach();
    const restored = gatewayShareUpload(projectShareEvidence(store.getSnapshot().events, { destination: 'gateway' }));
    records.set(`up:${restored.id}`, { params: { ...restored, refs: { ...restored.refs, tag: marker } }, attempts: 0 });
    failUpload = true;
    await gateway.connect();
    await vi.waitFor(() => expect(gateway.snapshot().uploadedCount).toBe(2), { timeout: 3_000 });
    const uploads = sent.filter((call) => call.method === 'capture.upload');
    expect(uploads.slice(1).map((call) => call.params)).toEqual([restored, restored]);
    expect(JSON.stringify(sent)).not.toContain(marker);
    expect(records.has('up:legacy')).toBe(true);
  } finally {
    await gateway.detach();
  }
});
