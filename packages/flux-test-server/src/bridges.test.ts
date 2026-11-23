import { describe, expect, it } from 'vitest';
import { EventEmitter } from 'node:events';
import { createBridgeState, disposeBridgeState, handleBridgeRequest } from './bridges.js';
import type { CdpClient } from './cdp-client.js';
import type { PageHandle } from './launcher.js';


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
