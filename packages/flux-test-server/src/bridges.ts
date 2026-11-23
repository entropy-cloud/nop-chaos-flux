import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { FluxTestError } from './errors.js';
import type { CdpClient } from './cdp-client.js';
import type { PageHandle } from './launcher.js';

/** Playwright permission names → CDP Browser.grantPermissions names. */
const PERMISSION_MAP: Record<string, string> = {
  'clipboard-read': 'clipboardReadWrite',
  'clipboard-write': 'clipboardSanitizedWrite',
};

export interface BridgeState {
  client: CdpClient;
  downloadDir: string;
  downloadBehaviorSet: boolean;
  downloadUnsubscribe: (() => void) | null;
  capturedDownload: { suggestedFilename: string; guid: string } | null;
  downloadWaiters: Array<{ resolve: (value: { suggestedFilename: string; guid: string }) => void; reject: (err: Error) => void; timer: NodeJS.Timeout }>;
}

export async function createBridgeState(client: CdpClient): Promise<BridgeState> {
  const downloadDir = await mkdtemp(path.join(tmpdir(), 'flux-test-downloads-'));
  return { client, downloadDir, downloadBehaviorSet: false, downloadUnsubscribe: null, capturedDownload: null, downloadWaiters: [] };
}

function captureDownload(state: BridgeState, params: { suggestedFilename?: string; guid?: string }): void {
  const download = { suggestedFilename: String(params.suggestedFilename ?? ''), guid: String(params.guid ?? '') };
  const waiter = state.downloadWaiters.shift();
  if (waiter) {
    clearTimeout(waiter.timer);
    waiter.resolve(download);
    return;
  }
  state.capturedDownload = download;
}

/**
 * Page→Node special-bridge requests (`bridge.*` on the real-input relay):
 * initScript / clipboard permissions / download capture, all via CDP.
 * `page` is the runner's active page (addInitScript targets its session).
 */
export async function handleBridgeRequest(state: BridgeState, page: PageHandle, method: string, params: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
  if (!method.startsWith('bridge.')) throw new FluxTestError('bridge-unknown', `not a bridge method: ${method}`);
  switch (method) {
    case 'bridge.addInitScript': {
      const source = String(params.source ?? '');
      if (!source) throw new FluxTestError('bridge-invalid-params', 'bridge.addInitScript requires source');
      await state.client.send('Page.addScriptToEvaluateOnNewDocument', { source }, page.sessionId);
      return { ok: true };
    }
    case 'bridge.grantPermissions': {
      const raw = Array.isArray(params.permissions) ? (params.permissions as string[]) : [];
      if (raw.length === 0) throw new FluxTestError('bridge-invalid-params', 'bridge.grantPermissions requires permissions');
      const permissions = raw.map((name) => PERMISSION_MAP[name] ?? name);
      await state.client.send('Browser.grantPermissions', { permissions });
      return { ok: true };
    }
    case 'bridge.armDownload': {
      // fresh arm per spec: a stale capture from an earlier spec must not
      // satisfy this spec's waitForDownload.
      state.capturedDownload = null;
      if (!state.downloadBehaviorSet) {
        await state.client.send('Browser.setDownloadBehavior', {
          behavior: 'allow',
          downloadPath: state.downloadDir,
          eventsEnabled: true,
        });
        state.downloadBehaviorSet = true;
        state.downloadUnsubscribe = state.client.on('Browser.downloadWillBegin', (event) => {
          captureDownload(state, event.params as { suggestedFilename?: string; guid?: string });
        });
      }
      return { ok: true };
    }
    case 'bridge.waitForDownload': {
      if (state.capturedDownload) {
        const download = state.capturedDownload;
        state.capturedDownload = null;
        return { suggestedFilename: download.suggestedFilename, guid: download.guid };
      }
      const timeoutMs = Number(params.timeoutMs ?? 15_000);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          const index = state.downloadWaiters.findIndex((entry) => entry.timer === timer);
          if (index >= 0) state.downloadWaiters.splice(index, 1);
          reject(new FluxTestError('bridge-download-timeout', `no download began within ${timeoutMs}ms`));
        }, timeoutMs);
        state.downloadWaiters.push({ resolve, reject, timer });
      });
    }
    default:
      throw new FluxTestError('bridge-unknown', `unknown bridge method ${method}`);
  }
}

export function disposeBridgeState(state: BridgeState): void {
  state.downloadUnsubscribe?.();
  state.downloadUnsubscribe = null;
  for (const waiter of state.downloadWaiters.splice(0)) {
    clearTimeout(waiter.timer);
    waiter.reject(new FluxTestError('bridge-peer-lost', 'bridge disposed while waiting for download'));
  }
}
