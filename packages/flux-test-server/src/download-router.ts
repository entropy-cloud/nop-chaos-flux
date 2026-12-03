import { rmSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { CdpClient } from './cdp-client.js';
import { FluxTestError } from './errors.js';
import type { PageHandle } from './launcher.js';

export interface CapturedDownload {
  suggestedFilename: string;
  guid: string;
}

interface DownloadWaiter {
  resolve: (value: CapturedDownload) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
}

export interface DownloadSlot {
  targetId: string;
  sessionId: string;
  browserContextId?: string;
  downloadDir?: string;
  behaviorArmed: boolean;
  captured: CapturedDownload | null;
  waiters: DownloadWaiter[];
}

export type DownloadPageRef = Pick<PageHandle, 'targetId' | 'sessionId' | 'browserContextId'>;

export interface DownloadRouter {
  readonly frameToTarget: Map<string, string>;
  readonly sessionToTarget: Map<string, string>;
  readonly slots: Map<string, DownloadSlot>;
  droppedOrphanCount: number;
  registerPage(page: DownloadPageRef): DownloadSlot;
  syncFrames(page: DownloadPageRef): Promise<void>;
  armDownload(page: DownloadPageRef): Promise<string>;
  waitForDownload(page: DownloadPageRef, timeoutMs: number): Promise<CapturedDownload>;
  getDownloadDir(targetId: string): string | undefined;
  disposeTarget(targetId: string): void;
  disposeAll(): void;
}

interface FrameTreeNode {
  frame?: { id?: unknown };
  childFrames?: FrameTreeNode[];
}

function bestEffortRemoveDir(dir: string | undefined): void {
  if (!dir) return;
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // best-effort temp dir cleanup
  }
}

export function createDownloadRouter(client: CdpClient): DownloadRouter {
  const frameToTarget = new Map<string, string>();
  const sessionToTarget = new Map<string, string>();
  const slots = new Map<string, DownloadSlot>();
  const unsubscribes: Array<() => void> = [];
  let frameListenersAttached = false;
  let downloadListenerAttached = false;

  const ensureFrameListeners = (): void => {
    if (frameListenersAttached || typeof client?.on !== 'function') return;
    frameListenersAttached = true;
    unsubscribes.push(
      client.on('Page.frameAttached', (event) => {
        const sessionId = event.sessionId;
        const frameId = typeof event.params.frameId === 'string' ? event.params.frameId : '';
        if (!sessionId || !frameId) return;
        const targetId = sessionToTarget.get(sessionId);
        if (targetId) frameToTarget.set(frameId, targetId);
      }),
      client.on('Page.frameDetached', (event) => {
        const frameId = typeof event.params.frameId === 'string' ? event.params.frameId : '';
        if (frameId) frameToTarget.delete(frameId);
      }),
      client.on('Page.frameNavigated', (event) => {
        const sessionId = event.sessionId;
        const frame = event.params.frame as { id?: unknown } | undefined;
        const frameId = typeof frame?.id === 'string' ? frame.id : '';
        if (!sessionId || !frameId) return;
        const targetId = sessionToTarget.get(sessionId);
        if (targetId) frameToTarget.set(frameId, targetId);
      }),
    );
  };

  const ensureDownloadListener = (): void => {
    if (downloadListenerAttached || typeof client?.on !== 'function') return;
    downloadListenerAttached = true;
    unsubscribes.push(
      client.on('Browser.downloadWillBegin', (event) => {
        const params = event.params as {
          frameId?: unknown;
          suggestedFilename?: unknown;
          guid?: unknown;
        };
        const download: CapturedDownload = {
          suggestedFilename: String(params.suggestedFilename ?? ''),
          guid: String(params.guid ?? ''),
        };
        const frameId =
          typeof params.frameId === 'string' && params.frameId.length > 0
            ? params.frameId
            : undefined;
        let slot: DownloadSlot | undefined;
        if (frameId) {
          const targetId = frameToTarget.get(frameId);
          if (!targetId) {
            router.droppedOrphanCount += 1;
            return;
          }
          slot = slots.get(targetId);
        } else if (slots.size === 1) {
          slot = slots.values().next().value;
        } else {
          router.droppedOrphanCount += 1;
          return;
        }
        if (!slot) {
          router.droppedOrphanCount += 1;
          return;
        }
        const waiter = slot.waiters.shift();
        if (waiter) {
          clearTimeout(waiter.timer);
          waiter.resolve(download);
          return;
        }
        slot.captured = download;
      }),
    );
  };

  const registerPage = (page: DownloadPageRef): DownloadSlot => {
    ensureFrameListeners();
    sessionToTarget.set(page.sessionId, page.targetId);
    const existing = slots.get(page.targetId);
    if (existing) {
      existing.sessionId = page.sessionId;
      if (page.browserContextId) existing.browserContextId = page.browserContextId;
      return existing;
    }
    const slot: DownloadSlot = {
      targetId: page.targetId,
      sessionId: page.sessionId,
      ...(page.browserContextId ? { browserContextId: page.browserContextId } : {}),
      behaviorArmed: false,
      captured: null,
      waiters: [],
    };
    slots.set(page.targetId, slot);
    return slot;
  };

  const syncFrames = async (page: DownloadPageRef): Promise<void> => {
    registerPage(page);
    if (typeof client?.send !== 'function') return;
    const response = await client.send('Page.getFrameTree', {}, page.sessionId).catch(() => ({}));
    const visit = (node: FrameTreeNode | undefined): void => {
      if (!node || typeof node !== 'object') return;
      const id = node.frame?.id;
      if (typeof id === 'string' && id.length > 0) {
        frameToTarget.set(id, page.targetId);
      }
      if (Array.isArray(node.childFrames)) {
        for (const child of node.childFrames) visit(child);
      }
    };
    visit((response as { frameTree?: FrameTreeNode }).frameTree);
  };

  const armDownload = async (page: DownloadPageRef): Promise<string> => {
    const slot = registerPage(page);
    ensureDownloadListener();
    slot.captured = null;
    await syncFrames(page);
    if (!slot.downloadDir) {
      slot.downloadDir = await mkdtemp(path.join(tmpdir(), 'flux-test-downloads-'));
    }
    if (!slot.behaviorArmed) {
      await client.send('Browser.setDownloadBehavior', {
        behavior: 'allow',
        downloadPath: slot.downloadDir,
        eventsEnabled: true,
        ...(page.browserContextId ? { browserContextId: page.browserContextId } : {}),
      });
      slot.behaviorArmed = true;
    }
    return slot.downloadDir;
  };

  const waitForDownload = async (
    page: DownloadPageRef,
    timeoutMs: number,
  ): Promise<CapturedDownload> => {
    const slot = registerPage(page);
    if (slot.captured) {
      const download = slot.captured;
      slot.captured = null;
      return download;
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const index = slot.waiters.findIndex((entry) => entry.timer === timer);
        if (index >= 0) slot.waiters.splice(index, 1);
        reject(
          new FluxTestError('bridge-download-timeout', `no download began within ${timeoutMs}ms`),
        );
      }, timeoutMs);
      slot.waiters.push({ resolve, reject, timer });
    });
  };

  const disposeTarget = (targetId: string): void => {
    const slot = slots.get(targetId);
    slots.delete(targetId);
    for (const [frameId, owner] of [...frameToTarget.entries()]) {
      if (owner === targetId) frameToTarget.delete(frameId);
    }
    if (slot) {
      if (sessionToTarget.get(slot.sessionId) === targetId) {
        sessionToTarget.delete(slot.sessionId);
      }
      for (const waiter of slot.waiters.splice(0)) {
        clearTimeout(waiter.timer);
        waiter.reject(
          new FluxTestError(
            'bridge-peer-lost',
            `target ${targetId} disposed while waiting for download`,
          ),
        );
      }
      bestEffortRemoveDir(slot.downloadDir);
      slot.downloadDir = undefined;
    }
  };

  const disposeAll = (): void => {
    for (const off of unsubscribes.splice(0)) off();
    frameListenersAttached = false;
    downloadListenerAttached = false;
    for (const targetId of [...slots.keys()]) {
      disposeTarget(targetId);
    }
    frameToTarget.clear();
    sessionToTarget.clear();
  };

  const router: DownloadRouter = {
    frameToTarget,
    sessionToTarget,
    slots,
    droppedOrphanCount: 0,
    registerPage,
    syncFrames,
    armDownload,
    waitForDownload,
    getDownloadDir: (targetId) => slots.get(targetId)?.downloadDir,
    disposeTarget,
    disposeAll,
  };
  return router;
}
