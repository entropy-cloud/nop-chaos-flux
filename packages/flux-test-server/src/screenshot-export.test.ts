import { once } from 'node:events';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { createBridgeState, disposeBridgeState, handleBridgeRequest } from './bridges.js';
import type { CdpClient } from './cdp-client.js';
import { TestGateway } from './gateway.js';
import type { BrowserHandle, PageHandle } from './launcher.js';
import { runSpecs } from './runner.js';

const PNG_HEADER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(path.join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function writeTempSpec(name: string, code: string): string {
  const dir = makeTempDir('flux-export-spec-');
  const file = path.join(dir, name);
  writeFileSync(file, code);
  return file;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('bridge.saveScreenshot (M2-WI5 screenshot export channel)', () => {
  it('writes real CDP PNG into captureDir (mkdir recursive), sanitizes tag, and falls back to capture id', async () => {
    const root = makeTempDir('flux-shot-export-');
    const captureDir = path.join(root, 'nested', 'run-dir');
    const fakeClient = { on: () => () => {}, send: async () => ({}) } as unknown as CdpClient;
    const state = await createBridgeState(fakeClient);
    let shotCalls = 0;
    const page = {
      targetId: 't-shot',
      sessionId: 's-shot',
      screenshot: async () => {
        shotCalls += 1;
        return PNG_HEADER;
      },
    } as unknown as PageHandle;

    try {
      // Flag off: zero CDP calls, zero files
      const offRes = await handleBridgeRequest(
        state,
        page,
        'bridge.saveScreenshot',
        { tag: 'deepseek-harness-visual:01-frame', id: 'cap-1' },
        { axeInjected: false, specName: 'screenshot-export.test.ts', captureDir, exportScreenshots: false },
      );
      expect(offRes).toEqual({ ok: true, skipped: true });
      expect(shotCalls).toBe(0);
      expect(existsSync(captureDir)).toBe(false);

      // Flag on: sanitizes colons/slashes, strips leading dots, writes PNG
      const onRes = await handleBridgeRequest(
        state,
        page,
        'bridge.saveScreenshot',
        { tag: 'deepseek-harness-visual:01-frame', id: 'cap-1' },
        { axeInjected: false, specName: 'screenshot-export.test.ts', captureDir, exportScreenshots: true },
      );
      expect(shotCalls).toBe(1);
      expect(onRes).toMatchObject({
        ok: true,
        tag: 'deepseek-harness-visual_01-frame',
        bytes: PNG_HEADER.length,
      });
      const expectedFile = path.join(captureDir, 'deepseek-harness-visual_01-frame.png');
      expect(onRes.path).toBe(expectedFile);
      expect(readFileSync(expectedFile).subarray(0, 8).equals(PNG_HEADER.subarray(0, 8))).toBe(true);

      // Leading dots & traversal sanitized inside captureDir
      const travRes = await handleBridgeRequest(
        state,
        page,
        'bridge.saveScreenshot',
        { tag: '../evil/tag', id: 'cap-2' },
        { axeInjected: false, specName: 'screenshot-export.test.ts', captureDir, exportScreenshots: true },
      );
      expect(travRes.tag).toBe('_evil_tag');
      expect(path.dirname(String(travRes.path))).toBe(captureDir);

      // Dot-only / empty tag falls back to capture id
      const dotRes = await handleBridgeRequest(
        state,
        page,
        'bridge.saveScreenshot',
        { tag: '...', id: 'cap-fallback-7' },
        { axeInjected: false, specName: 'screenshot-export.test.ts', captureDir, exportScreenshots: true },
      );
      expect(dotRes.tag).toBe('cap-fallback-7');
      expect(existsSync(path.join(captureDir, 'cap-fallback-7.png'))).toBe(true);

      const emptyRes = await handleBridgeRequest(
        state,
        page,
        'bridge.saveScreenshot',
        { tag: '   ', id: 'cap-empty-8' },
        { axeInjected: false, specName: 'screenshot-export.test.ts', captureDir, exportScreenshots: true },
      );
      expect(emptyRes.tag).toBe('cap-empty-8');
      expect(readdirSync(captureDir).sort()).toEqual([
        '_evil_tag.png',
        'cap-empty-8.png',
        'cap-fallback-7.png',
        'deepseek-harness-visual_01-frame.png',
      ]);
    } finally {
      disposeBridgeState(state);
    }
  });
});

describe('runSpecs screenshot export channel (M2-WI5)', () => {
  it('injects __FLUX_TEST_EXPORT_SCREENSHOTS__ and writes real PNG on bridge.saveScreenshot only when enabled', async () => {
    const runCase = async (exportScreenshots: boolean) => {
      const gateway = new TestGateway();
      const port = await gateway.listen();
      const runsDir = makeTempDir('flux-export-runs-');
      const spec = writeTempSpec('export-shot.flux-spec.ts', 'export default async () => {}');
      const evalCalls: string[] = [];
      let shotCalls = 0;

      const browser: BrowserHandle = {
        wsEndpoint: 'ws://mock',
        client: {} as BrowserHandle['client'],
        newPage: async () => {
          const targetId = 't-export-1';
          return {
            targetId,
            sessionId: 's-export-1',
            evaluate: async <T,>(expression: string): Promise<T> => {
              evalCalls.push(expression);
              if (expression.includes('export-shot.flux-spec') || expression.includes('__spec')) {
                const ws = new WebSocket(`ws://127.0.0.1:${port}/gateway?targetId=${targetId}`);
                await once(ws, 'open');
                ws.send(
                  JSON.stringify({
                    event: 'session.attach',
                    payload: { targetId, controllerId: 'c1' },
                  }),
                );
                ws.send(
                  JSON.stringify({
                    id: 1,
                    method: 'bridge.saveScreenshot',
                    params: { tag: 'ai-capability-m2:01-stopped', id: 'cap-1' },
                  }),
                );
                await new Promise<void>((resolve) => {
                  ws.on('message', (data) => {
                    const msg = JSON.parse(String(data)) as { id?: number };
                    if (msg.id === 1) resolve();
                  });
                });
                ws.close();
              }
              return true as T;
            },
            navigate: async () => {},
            screenshot: async () => {
              shotCalls += 1;
              return PNG_HEADER;
            },
            setViewport: async () => {},
            mouseDown: async () => {},
            mouseUp: async () => {},
            mouseWheel: async () => {},
            keyPress: async () => {},
            mouseMove: async () => {},
            mouseClick: async () => {},
            enableTouch: async () => {},
            touchStart: async () => {},
            touchMove: async () => {},
            touchEnd: async () => {},
            close: async () => {},
          };
        },
        close: async () => {},
      };

      const summary = await runSpecs({
        specPaths: [spec],
        baseUrl: 'http://127.0.0.1:59998',
        runsDir,
        exportScreenshots,
        overrides: { browser, gateway, gatewayPort: port, skipHttpReady: true },
      });
      await gateway.close();
      return { summary, evalCalls, shotCalls };
    };

    const disabled = await runCase(false);
    expect(disabled.evalCalls.some((c) => c.includes('__FLUX_TEST_EXPORT_SCREENSHOTS__ = false'))).toBe(true);
    expect(disabled.shotCalls).toBe(0);
    expect(readdirSync(disabled.summary.runsDir!).filter((f) => f.endsWith('.png'))).toEqual([]);

    const enabled = await runCase(true);
    expect(enabled.evalCalls.some((c) => c.includes('__FLUX_TEST_EXPORT_SCREENSHOTS__ = true'))).toBe(true);
    expect(enabled.shotCalls).toBe(1);
    const exportedPath = path.join(enabled.summary.runsDir!, 'ai-capability-m2_01-stopped.png');
    expect(existsSync(exportedPath)).toBe(true);
    expect(readFileSync(exportedPath).subarray(0, 8).equals(PNG_HEADER.subarray(0, 8))).toBe(true);
  });
});
