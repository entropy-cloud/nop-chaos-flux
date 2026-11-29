import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { once } from 'node:events';
import WebSocket from 'ws';
import type { BrowserHandle, PageHandle } from './launcher.js';
import { runSpecs } from './runner.js';
import { TestGateway } from './gateway.js';

const tempDirs: string[] = [];
function writeTempSpec(name: string, code: string): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'flux-runner-wt1-'));
  tempDirs.push(dir);
  const file = path.join(dir, name);
  writeFileSync(file, code);
  return file;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function fakeBrowser(script: { resolveWith: unknown; delayMs: number }): BrowserHandle {
  const pages: PageHandle[] = [];
  const handle: BrowserHandle = {
    wsEndpoint: 'ws://mock',
    client: {} as BrowserHandle['client'],
    newPage: async () => {
      const page: PageHandle = {
        targetId: `t-${pages.length + 1}`,
        sessionId: 's-1',
        evaluate: async <T,>(expression: string): Promise<T> => {
          void expression;
          if (script.delayMs > 0) await new Promise((resolve) => setTimeout(resolve, script.delayMs));
          if (script.resolveWith instanceof Error) throw script.resolveWith;
          return script.resolveWith as T;
        },
        navigate: async () => {},
        screenshot: async () => Buffer.from('failed-png-bytes'),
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
      pages.push(page);
      return page;
    },
    close: async () => {},
  };
  void pages;
  return handle;
}

// WT1 whitebox step tree: kernel attach status + dropped accounting + extended
// semantic-step fields + log.inject real-input equivalent events + node status.
describe('runSpecs whitebox step tree (WT1)', () => {
  async function injectFrames(port: number, targetId: string, send: (ws: WebSocket) => void): Promise<void> {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/gateway?targetId=${targetId}`);
    await once(ws, 'open');
    await new Promise((resolve) => setTimeout(resolve, 120));
    send(ws);
    await new Promise((resolve) => setTimeout(resolve, 80));
    ws.close();
  }

  it('records kernel attach status, dropped count, and extended semantic-step fields', async () => {
    const gateway = new TestGateway();
    const port = await gateway.listen();
    const spec = writeTempSpec('wt1-attach.flux-spec.ts', 'export default async () => {}');
    const runPromise = runSpecs({
      specPaths: [spec],
      baseUrl: 'http://127.0.0.1:59998',
      overrides: {
        browser: fakeBrowser({ resolveWith: 'ok', delayMs: 250 }),
        gateway,
        gatewayPort: port,
        skipHttpReady: true,
      },
    });
    await injectFrames(port, 't-1', (ws) => {
      ws.send(JSON.stringify({ event: 'test.result', payload: { phase: 'attach', attached: true, gatewayConnected: true } }));
      ws.send(JSON.stringify({ event: 'log.emit', payload: { dropped: 3, entries: [
        { seq: 1, kind: 'action', summary: 'submit form', nodeId: 'node-7', actionType: 'submit', rendererType: 'form', path: 'page/form' },
        { seq: 2, kind: 'render', summary: 'render panel', parentId: 1, nodeId: 'node-9' },
      ] } }));
    });
    const run = await runPromise;
    await gateway.close();

    const result = run.results[0]!;
    expect(result.kernelAttach).toEqual({ attached: true, gatewayConnected: true, dropped: 3 });
    const node = result.tests![0]!.commands![0]!;
    expect(node).toMatchObject({ id: 1, kind: 'action', actionType: 'submit', rendererType: 'form', path: 'page/form' });
    expect(node.children[0]).toMatchObject({ id: 2, parentId: 1, nodeId: 'node-9' });
    // no status fields derived without bound assertions (neutral = absent)
    expect(node.status).toBeUndefined();
    expect(node.children[0]!.status).toBeUndefined();
  });

  it('reports a degraded kernelAttach summary when no attach frame arrives', async () => {
    const gateway = new TestGateway();
    const port = await gateway.listen();
    const spec = writeTempSpec('wt1-degraded.flux-spec.ts', 'export default async () => {}');
    const runPromise = runSpecs({
      specPaths: [spec],
      baseUrl: 'http://127.0.0.1:59998',
      overrides: {
        browser: fakeBrowser({ resolveWith: 'ok', delayMs: 150 }),
        gateway,
        gatewayPort: port,
        skipHttpReady: true,
      },
    });
    await injectFrames(port, 't-1', (ws) => {
      ws.send(JSON.stringify({ event: 'log.emit', payload: { entries: [{ seq: 1, kind: 'action', summary: 'legacy click' }] } }));
    });
    const run = await runPromise;
    await gateway.close();

    const result = run.results[0]!;
    expect(result.kernelAttach).toEqual({ attached: false, gatewayConnected: false, dropped: 0 });
    // legacy events without the extended fields keep building the tree (byte-compatible)
    expect(result.tests![0]!.commands![0]).toMatchObject({ id: 1, kind: 'action', summary: 'legacy click' });
    expect('nodeId' in result.tests![0]!.commands![0]!).toBe(false);
  });

  it('binds case assertions to the arrival-time step node and derives node fail status', async () => {
    const gateway = new TestGateway();
    const port = await gateway.listen();
    const spec = writeTempSpec('wt1-binding.flux-spec.ts', 'export default async () => {}');
    const runPromise = runSpecs({
      specPaths: [spec],
      baseUrl: 'http://127.0.0.1:59998',
      overrides: {
        browser: fakeBrowser({ resolveWith: 'ok', delayMs: 250 }),
        gateway,
        gatewayPort: port,
        skipHttpReady: true,
      },
    });
    await injectFrames(port, 't-1', (ws) => {
      ws.send(JSON.stringify({ event: 'test.result', payload: { phase: 'start', title: 'case A' } }));
      ws.send(JSON.stringify({ event: 'log.emit', payload: { entries: [
        { seq: 1, kind: 'action', summary: 'click save' },
        { seq: 2, kind: 'render', summary: 'render form', parentId: 1 },
      ] } }));
      ws.send(JSON.stringify({ event: 'assert.result', payload: { channel: 'expect', assertion: 'visible', passed: false, expected: 'true', actual: 'false' } }));
      ws.send(JSON.stringify({ event: 'assert.result', payload: { channel: 'expect', assertion: 'prop', passed: true, expected: '1', actual: '1' } }));
      ws.send(JSON.stringify({ event: 'test.result', payload: { phase: 'end', title: 'case A', status: 'failed' } }));
    });
    const run = await runPromise;
    await gateway.close();

    const test = run.results[0]!.tests!.find((t) => t.title === 'case A')!;
    // both assertions arrive after the render step → bound to seq 2
    expect(test.assertions.every((assertion) => assertion.commandSeq === 2)).toBe(true);
    const clickNode = test.commands!.find((node) => node.id === 1)!;
    const renderNode = clickNode.children[0]!;
    expect(renderNode.status).toBe('fail');
    expect(clickNode.status).toBeUndefined();
  });

  it('keeps assertions without an active step spec-level and unbound (neutral nodes)', async () => {
    const gateway = new TestGateway();
    const port = await gateway.listen();
    const spec = writeTempSpec('wt1-speclevel.flux-spec.ts', 'export default async () => {}');
    const runPromise = runSpecs({
      specPaths: [spec],
      baseUrl: 'http://127.0.0.1:59998',
      overrides: {
        browser: fakeBrowser({ resolveWith: 'ok', delayMs: 250 }),
        gateway,
        gatewayPort: port,
        skipHttpReady: true,
      },
    });
    await injectFrames(port, 't-1', (ws) => {
      ws.send(JSON.stringify({ event: 'log.emit', payload: { entries: [{ seq: 1, kind: 'action', summary: 'early click' }] } }));
      ws.send(JSON.stringify({ event: 'assert.result', payload: { channel: 'expect', assertion: 'page-ok', passed: false } }));
    });
    const run = await runPromise;
    await gateway.close();

    const test = run.results[0]!.tests![0]!;
    expect(test.assertions[0]!.commandSeq).toBeUndefined();
    expect(test.commands![0]!.status).toBeUndefined();
  });
});
