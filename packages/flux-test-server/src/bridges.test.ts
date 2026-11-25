import { describe, expect, it } from 'vitest';
import { EventEmitter } from 'node:events';
import { createBridgeState, disposeBridgeState, handleBridgeRequest } from './bridges.js';
import { CdpClient } from './cdp-client.js';
import type { PageHandle } from './launcher.js';
import { MockCdpServer, pageHandlers } from './mock-cdp.js';


class FakeCdpClient {
  private events = new EventEmitter();
  sent: Array<{ method: string; params: Record<string, unknown>; sessionId?: string }> = [];
  /** Scripted CDP responses: method → result (or error throw). */
  responses = new Map<string, Record<string, unknown>>();

  /** CdpClient.on contract: unsubscribe fn. */
  on(method: string, handler: (event: unknown) => void): () => void {
    this.events.on(method, handler);
    return () => {
      this.events.off(method, handler);
    };
  }

  emit(method: string, event: { method: string; params: Record<string, unknown> }): void {
    this.events.emit(method, event);
  }

  async send(method: string, params: Record<string, unknown> = {}, sessionId?: string): Promise<Record<string, unknown>> {
    this.sent.push({ method, params, sessionId });
    const response = this.responses.get(method);
    if (response) return response;
    return {};
  }
}

function makePage(): PageHandle {
  return { targetId: 't-1', sessionId: 'sess-1' } as unknown as PageHandle;
}

describe('handleBridgeRequest (E3 wave 12 special bridges)', () => {
  it('rejects non-bridge and unknown bridge methods', async () => {
    const state = await createBridgeState(new FakeCdpClient() as unknown as CdpClient);
    await expect(handleBridgeRequest(state, makePage(), 'input.click', {})).rejects.toThrow(/not a bridge method/);
    await expect(handleBridgeRequest(state, makePage(), 'bridge.nope', {})).rejects.toThrow(/unknown bridge method/);
    disposeBridgeState(state);
  });

  it('addInitScript requires source and targets the active page session', async () => {
    const client = new FakeCdpClient();
    const state = await createBridgeState(client as unknown as CdpClient);
    const page = makePage();
    await expect(handleBridgeRequest(state, page, 'bridge.addInitScript', {})).rejects.toThrow(/requires source/);
    await handleBridgeRequest(state, page, 'bridge.addInitScript', { source: 'window.__hook = 1' });
    expect(client.sent.at(-1)).toMatchObject({ method: 'Page.addScriptToEvaluateOnNewDocument', sessionId: 'sess-1' });
    expect(client.sent.at(-1)!.params).toEqual({ source: 'window.__hook = 1' });
    disposeBridgeState(state);
  });

  it('grantPermissions maps Playwright names to CDP names at browser level', async () => {
    const client = new FakeCdpClient();
    const state = await createBridgeState(client as unknown as CdpClient);
    await expect(handleBridgeRequest(state, makePage(), 'bridge.grantPermissions', {})).rejects.toThrow(/requires permissions/);
    await handleBridgeRequest(state, makePage(), 'bridge.grantPermissions', { permissions: ['clipboard-read', 'clipboard-write'] });
    expect(client.sent.at(-1)).toMatchObject({ method: 'Browser.grantPermissions' });
    expect(client.sent.at(-1)!.params).toEqual({ permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] });
    disposeBridgeState(state);
  });

  it('waitForDownload resolves only after arm + Browser.downloadWillBegin (discriminative order)', async () => {
    const client = new FakeCdpClient();
    const state = await createBridgeState(client as unknown as CdpClient);
    const page = makePage();
    await expect(handleBridgeRequest(state, page, 'bridge.waitForDownload', { timeoutMs: 50 })).rejects.toThrow(/bridge-download-timeout|timed out/);
    await handleBridgeRequest(state, page, 'bridge.armDownload', {});
    expect(client.sent.some((entry) => entry.method === 'Browser.setDownloadBehavior' && entry.params.behavior === 'allow')).toBe(true);
    client.emit('Browser.downloadWillBegin', { method: 'Browser.downloadWillBegin', params: { suggestedFilename: 'users-42.csv', guid: 'g-1' } });
    const download = await handleBridgeRequest(state, page, 'bridge.waitForDownload', {});
    expect(download).toEqual({ suggestedFilename: 'users-42.csv', guid: 'g-1' });
    // arm is idempotent for setDownloadBehavior but clears stale captures
    await handleBridgeRequest(state, page, 'bridge.armDownload', {});
    expect(client.sent.filter((entry) => entry.method === 'Browser.setDownloadBehavior')).toHaveLength(1);
    disposeBridgeState(state);
  });
});

describe('capability bridges (E3 wave 14): upload / timezone / axe / clock', () => {
  it('setInputFiles walks DOM.getDocument → DOM.querySelector → DOM.setFileInputFiles with server-side temp files', async () => {
    const client = new FakeCdpClient();
    client.responses.set('DOM.getDocument', { root: { nodeId: 1 } });
    client.responses.set('DOM.querySelector', { nodeId: 42 });
    const state = await createBridgeState(client as unknown as CdpClient);
    const page = makePage();
    await expect(handleBridgeRequest(state, page, 'bridge.setInputFiles', { selector: 'input' })).rejects.toThrow(/requires files/);
    await expect(handleBridgeRequest(state, page, 'bridge.setInputFiles', { files: [{ name: 'a.png', bufferBase64: 'AQID' }] })).rejects.toThrow(/requires selector/);
    const result = await handleBridgeRequest(state, page, 'bridge.setInputFiles', {
      selector: '[data-testid="upload"]',
      files: [
        { name: 'scene-1.png', mimeType: 'image/png', bufferBase64: Buffer.from([1, 2, 3]).toString('base64') },
        { name: 'b.bin', bufferBase64: '' },
      ],
    });
    expect(result).toMatchObject({ ok: true, count: 2 });
    const methods = client.sent.map((entry) => entry.method);
    expect(methods).toEqual(['DOM.getDocument', 'DOM.querySelector', 'DOM.setFileInputFiles']);
    expect(client.sent[0]).toMatchObject({ method: 'DOM.getDocument', sessionId: 'sess-1' });
    expect(client.sent[1]!.params).toMatchObject({ nodeId: 1, selector: '[data-testid="upload"]' });
    const files = client.sent[2]!.params.files as string[];
    expect(client.sent[2]).toMatchObject({ method: 'DOM.setFileInputFiles', sessionId: 'sess-1', params: { nodeId: 42 } });
    expect(files).toHaveLength(2);
    expect(files[0]).toContain('scene-1.png');
    // the buffer content landed on disk (temp-file bounce)
    const { readFileSync } = await import('node:fs');
    expect(readFileSync(files[0]!).equals(Buffer.from([1, 2, 3]))).toBe(true);
    disposeBridgeState(state);
  });

  it('setInputFiles fails with bridge-upload-failed when the selector matches nothing', async () => {
    const client = new FakeCdpClient();
    client.responses.set('DOM.getDocument', { root: { nodeId: 1 } });
    client.responses.set('DOM.querySelector', { nodeId: 0 });
    const state = await createBridgeState(client as unknown as CdpClient);
    await expect(handleBridgeRequest(state, makePage(), 'bridge.setInputFiles', { selector: '#missing', files: [{ name: 'a', bufferBase64: '' }] })).rejects.toThrow(/no element matches/);
    disposeBridgeState(state);
  });

  it('setTimezoneOverride sends Emulation.setTimezoneOverride on the page session', async () => {
    const client = new FakeCdpClient();
    const state = await createBridgeState(client as unknown as CdpClient);
    await expect(handleBridgeRequest(state, makePage(), 'bridge.setTimezoneOverride', {})).rejects.toThrow(/requires timezoneId/);
    await handleBridgeRequest(state, makePage(), 'bridge.setTimezoneOverride', { timezoneId: 'Asia/Shanghai' });
    expect(client.sent).toEqual([{ method: 'Emulation.setTimezoneOverride', params: { timezoneId: 'Asia/Shanghai' }, sessionId: 'sess-1' }]);
    disposeBridgeState(state);
  });

  it('axeRun injects the axe-core bundle once then evaluates the analysis expression', async () => {
    const state = await createBridgeState(new FakeCdpClient() as unknown as CdpClient);
    const summary = { violations: [{ id: 'label', impact: 'critical', tags: ['wcag2a'], nodeCount: 1, nodes: [{ target: ['input'], html: '<input>' }] }], passes: 3, incomplete: 0, inapplicable: 90 };
    const evaluated: string[] = [];
    const page = makePage();
    (page as unknown as { evaluate: unknown }).evaluate = async (expr: string) => {
      evaluated.push(expr);
      return summary;
    };
    (state as unknown as { axeInjected: boolean }).axeInjected = true; // discriminative: injection skipped when already armed
    const result = await handleBridgeRequest(state, page, 'bridge.axeRun', { withRules: ['label'] });
    expect(result).toEqual(summary);
    expect(evaluated).toHaveLength(1);
    expect(evaluated[0]).toContain('axe.run(document');
    // injection path: an unarmed state evaluates the bundle first, then the analysis
    (state as unknown as { axeInjected: boolean }).axeInjected = false;
    await handleBridgeRequest(state, page, 'bridge.axeRun', { withTags: ['wcag2a'] });
    expect(evaluated).toHaveLength(3);
    expect(evaluated[1]).toContain('window.axe=axe');
    expect(evaluated[1]).toContain('; true');
    expect(evaluated[2]).toContain('axe.run(document');
    disposeBridgeState(state);
  });

  it('clockSetFixedTime evaluates the shim and clockRestore evaluates the restore source', async () => {
    const client = new FakeCdpClient();
    const state = await createBridgeState(client as unknown as CdpClient);
    const page = makePage();
    const evaluated: string[] = [];
    (page as unknown as { evaluate: unknown }).evaluate = async (expr: string) => {
      evaluated.push(expr);
      return expr.includes('__fluxClock.restore') ? { restored: true } : { fixed: 123 };
    };
    await expect(handleBridgeRequest(state, page, 'bridge.clockSetFixedTime', {})).rejects.toThrow(/requires epochMs/);
    const result = await handleBridgeRequest(state, page, 'bridge.clockSetFixedTime', { epochMs: 123 });
    expect(result).toEqual({ fixed: 123 });
    expect(evaluated[0]).toContain('Date.now = () => fixed');
    expect(evaluated[0]).toContain('= 123');
    const restored = await handleBridgeRequest(state, page, 'bridge.clockRestore', {});
    expect(restored).toEqual({ restored: true });
    disposeBridgeState(state);
  });
});

describe('capability bridges against MockCdpServer (full CDP wire sequence)', () => {
  it('setInputFiles + setTimezoneOverride + touch sequence hit the mock endpoint in order', async () => {
    const server = new MockCdpServer({ handler: pageHandlers(() => {}) });
    const { wsEndpoint } = await server.listen();
    const client = await CdpClient.connect(wsEndpoint);
    const { targetId } = await client.send('Target.createTarget', { url: 'about:blank' });
    const sessionId = String((await client.send('Target.attachToTarget', { targetId, flatten: true })).sessionId);
    const state = await createBridgeState(client);
    const page = { targetId, sessionId } as unknown as PageHandle;
    await handleBridgeRequest(state, page, 'bridge.setTimezoneOverride', { timezoneId: 'Asia/Shanghai' });
    await handleBridgeRequest(state, page, 'bridge.setInputFiles', { selector: '#upload', files: [{ name: 'x.png', bufferBase64: '' }] });
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 5, y: 5 }] }, sessionId);
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }, sessionId);
    const methods = server.requests.map((entry) => entry.method);
    expect(methods).toContain('Emulation.setTimezoneOverride');
    expect(methods.filter((m) => m === 'DOM.getDocument')).toHaveLength(1);
    expect(methods.filter((m) => m === 'DOM.querySelector')).toHaveLength(1);
    expect(methods.filter((m) => m === 'DOM.setFileInputFiles')).toHaveLength(1);
    expect(methods.filter((m) => m === 'Input.dispatchTouchEvent')).toHaveLength(2);
    const tzParams = server.requests.find((entry) => entry.method === 'Emulation.setTimezoneOverride')!.params;
    expect(tzParams.timezoneId).toBe('Asia/Shanghai');
    const files = server.requests.find((entry) => entry.method === 'DOM.setFileInputFiles')!.params.files as string[];
    expect(files[0]).toContain('x.png');
    disposeBridgeState(state);
    client.close();
  });
});
