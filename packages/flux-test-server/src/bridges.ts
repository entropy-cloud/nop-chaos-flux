import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { FluxTestError } from './errors.js';
import type { CdpClient } from './cdp-client.js';
import type { PageHandle } from './launcher.js';
import { buildAxeRunExpression, resolveAxeSource, type AxeRunOptions } from './axe-runner.js';
import { buildClockRestoreSource, buildClockShimSource } from './clock-shim.js';

/** Playwright permission names → CDP Browser.grantPermissions names. */
const PERMISSION_MAP: Record<string, string> = {
  'clipboard-read': 'clipboardReadWrite',
  'clipboard-write': 'clipboardSanitizedWrite',
};

export interface BridgeState {
  client: CdpClient;
  downloadDir: string;
  uploadDir: string;
  downloadBehaviorSet: boolean;
  downloadUnsubscribe: (() => void) | null;
  capturedDownload: { suggestedFilename: string; guid: string } | null;
  downloadWaiters: Array<{ resolve: (value: { suggestedFilename: string; guid: string }) => void; reject: (err: Error) => void; timer: NodeJS.Timeout }>;
  /** axe-core has been injected into the active page session. */
  axeInjected: boolean;
}

export async function createBridgeState(client: CdpClient): Promise<BridgeState> {
  const downloadDir = await mkdtemp(path.join(tmpdir(), 'flux-test-downloads-'));
  const uploadDir = await mkdtemp(path.join(tmpdir(), 'flux-test-uploads-'));
  return { client, downloadDir, uploadDir, downloadBehaviorSet: false, downloadUnsubscribe: null, capturedDownload: null, downloadWaiters: [], axeInjected: false };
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
    case 'bridge.setInputFiles': {
      const selector = String(params.selector ?? '');
      const raw = Array.isArray(params.files) ? (params.files as Array<Record<string, unknown>>) : [];
      if (!selector) throw new FluxTestError('bridge-invalid-params', 'bridge.setInputFiles requires selector');
      if (raw.length === 0) throw new FluxTestError('bridge-invalid-params', 'bridge.setInputFiles requires files');
      const base64Of = (file: Record<string, unknown>): string =>
        typeof file.bufferBase64 === 'string'
          ? file.bufferBase64
          : Buffer.from(String(file.buffer ?? '')).toString('base64');
      const files: string[] = [];
      const batchDir = path.join(state.uploadDir, `${Date.now()}-${process.pid}`);
      await mkdir(batchDir, { recursive: true });
      for (const [index, file] of raw.entries()) {
        const name = String(file.name ?? `upload-${index}`);
        // Basename-only temp file: Chrome derives the input's File.name from
        // the path basename, so a per-request batch dir keeps names intact.
        const target = path.join(batchDir, path.basename(name) || `upload-${index}`);
        await writeFile(target, Buffer.from(base64Of(file), 'base64'));
        files.push(target);
      }
      // CDP file-upload path: node id → matching input → files attribute.
      const document = await state.client.send('DOM.getDocument', {}, page.sessionId);
      const rootNodeId = Number((document.root as { nodeId?: number } | undefined)?.nodeId ?? 0);
      if (!rootNodeId) throw new FluxTestError('bridge-upload-failed', 'DOM.getDocument returned no root node');
      const query = await state.client.send('DOM.querySelector', { nodeId: rootNodeId, selector }, page.sessionId);
      const nodeId = Number((query as { nodeId?: number }).nodeId ?? 0);
      if (!nodeId) throw new FluxTestError('bridge-upload-failed', `no element matches ${selector}`);
      await state.client.send('DOM.setFileInputFiles', { files, nodeId }, page.sessionId);
      return { ok: true, count: files.length };
    }
    case 'bridge.setTimezoneOverride': {
      const timezoneId = String(params.timezoneId ?? '');
      if (!timezoneId) throw new FluxTestError('bridge-invalid-params', 'bridge.setTimezoneOverride requires timezoneId');
      await state.client.send('Emulation.setTimezoneOverride', { timezoneId }, page.sessionId);
      return { ok: true };
    }
    case 'bridge.axeRun': {
      const options: AxeRunOptions = {
        withTags: Array.isArray(params.withTags) ? (params.withTags as string[]) : undefined,
        withRules: Array.isArray(params.withRules) ? (params.withRules as string[]) : undefined,
      };
      if (!state.axeInjected) {
        // Value-terminate the UMD source so Runtime.evaluate's returnByValue
        // serializes `true` instead of axe's circular export surface.
        await page.evaluate(`${resolveAxeSource()}; true`);
        state.axeInjected = true;
      }
      const summary = await page.evaluate(buildAxeRunExpression(options));
      return summary as Record<string, unknown>;
    }
    case 'bridge.clockSetFixedTime': {
      const epochMs = Number(params.epochMs);
      if (!Number.isFinite(epochMs)) throw new FluxTestError('bridge-invalid-params', 'bridge.clockSetFixedTime requires epochMs');
      return (await page.evaluate(buildClockShimSource(epochMs))) as Record<string, unknown>;
    }
    case 'bridge.clockRestore': {
      return (await page.evaluate(buildClockRestoreSource())) as Record<string, unknown>;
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
