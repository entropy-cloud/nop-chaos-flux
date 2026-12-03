import { EventEmitter } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type WebSocket from 'ws';
import type { CdpClient, CdpEvent } from './cdp-client.js';
import { FluxTestError } from './errors.js';
import type { BrowserHandle, PageHandle } from './launcher.js';

export class StubCdpClient {
  private events = new EventEmitter();
  closed = false;

  on(method: string, handler: (event: CdpEvent) => void): () => void {
    this.events.on(method, handler);
    return () => this.events.off(method, handler);
  }

  onClose(handler: () => void): () => void {
    this.events.on('disconnected', handler);
    return () => this.events.off('disconnected', handler);
  }

  async send(): Promise<Record<string, unknown>> {
    if (this.closed) throw new FluxTestError('cdp-closed', 'stub cdp closed');
    return {};
  }

  emitEvent(method: string, params: Record<string, unknown> = {}): void {
    this.events.emit(method, { method, params });
  }

  triggerDisconnect(): void {
    this.closed = true;
    this.events.emit('disconnected');
  }

  close(): void {
    this.closed = true;
  }
}

export interface MockPageCallbacks {
  onSpecEvaluate: (
    specMarker: string,
    page: PageHandle,
    mouseClicks: Array<{ x: number; y: number }>,
  ) => Promise<unknown>;
  onProbeEvaluate?: (expr: string, targetId: string) => unknown;
}

export function createTempSpecWriter(): {
  writeTempSpec: (name: string, code?: string) => string;
  cleanup: () => void;
} {
  const tempDirs: string[] = [];
  return {
    writeTempSpec(name: string, code = 'export default async () => {}'): string {
      const dir = mkdtempSync(path.join(tmpdir(), 'flux-p1-conc-'));
      tempDirs.push(dir);
      const file = path.join(dir, name);
      writeFileSync(file, code);
      return file;
    },
    cleanup(): void {
      for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
    },
  };
}

export function createConcurrentFakeBrowser(
  callbacks: MockPageCallbacks,
  cdp = new StubCdpClient(),
): {
  handle: BrowserHandle;
  cdp: StubCdpClient;
  createdPages: string[];
  clicksByTarget: Map<string, Array<{ x: number; y: number }>>;
  closedCount: () => number;
} {
  let seq = 0;
  let closed = 0;
  const createdPages: string[] = [];
  const clicksByTarget = new Map<string, Array<{ x: number; y: number }>>();

  const handle: BrowserHandle = {
    wsEndpoint: 'ws://mock-concurrent',
    client: cdp as unknown as CdpClient,
    newPage: async () => {
      if (cdp.closed) throw new FluxTestError('cdp-closed', 'browser already dead');
      const id = ++seq;
      const targetId = `t-${id}`;
      const sessionId = `s-${id}`;
      createdPages.push(targetId);
      const clicks: Array<{ x: number; y: number }> = [];
      clicksByTarget.set(targetId, clicks);
      const page: PageHandle = {
        targetId,
        sessionId,
        browserContextId: `ctx-${id}`,
        evaluate: async <T>(expression: string): Promise<T> => {
          if (expression.includes('__FLUX_TEST_GATEWAY_PORT__')) return true as T;
          if (expression.includes('startRecording')) return false as T;
          if (expression.includes('__NOP_DEBUGGER_API__')) {
            if (callbacks.onProbeEvaluate)
              return callbacks.onProbeEvaluate(expression, targetId) as T;
            return '' as T;
          }
          const markerMatch = /SPEC_MARKER:([A-Za-z0-9_.-]+)/.exec(expression);
          const marker = markerMatch ? markerMatch[1]! : `unknown-${targetId}`;
          return (await callbacks.onSpecEvaluate(marker, page, clicks)) as T;
        },
        navigate: async () => {},
        screenshot: async () => Buffer.from('png'),
        setViewport: async () => {},
        mouseMove: async () => {},
        mouseClick: async (x, y) => {
          clicks.push({ x, y });
        },
        mouseDown: async () => {},
        mouseUp: async () => {},
        mouseWheel: async () => {},
        keyPress: async () => {},
        enableTouch: async () => {},
        touchStart: async () => {},
        touchMove: async () => {},
        touchEnd: async () => {},
        close: async () => {},
      };
      return page;
    },
    close: async () => {
      closed += 1;
      cdp.close();
    },
  };
  return { handle, cdp, createdPages, clicksByTarget, closedCount: () => closed };
}

export async function sendGatewayRequest(
  ws: WebSocket,
  id: number,
  method: string,
  params: Record<string, unknown> = {},
): Promise<{ result?: Record<string, unknown>; error?: { message: string } }> {
  return new Promise((resolve) => {
    const onMsg = (raw: WebSocket.RawData) => {
      const msg = JSON.parse(String(raw)) as {
        id?: number;
        result?: Record<string, unknown>;
        error?: { message: string };
      };
      if (msg.id === id) {
        ws.off('message', onMsg);
        resolve(msg);
      }
    };
    ws.on('message', onMsg);
    ws.send(JSON.stringify({ id, method, params }));
  });
}
