import { afterEach, describe, expect, it } from 'vitest';
import { once } from 'node:events';
import WebSocket from 'ws';
import { startConsoleServer } from './console-server.js';
import { CONSOLE_PEER_ID, TestGateway } from './gateway.js';

const cleanups: Array<() => Promise<void>> = [];
async function register<T extends { close(): Promise<void> }>(resource: T): Promise<T> {
  cleanups.push(() => resource.close());
  return resource;
}

afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup();
});

// WT5 helper: request/response frames over a gateway peer socket.
interface PeerFrame {
  method?: string;
  id?: number;
  params?: Record<string, unknown>;
  result?: Record<string, unknown>;
  error?: { message: string };
}

function collectFrames(ws: WebSocket): PeerFrame[] {
  const frames: PeerFrame[] = [];
  ws.on('message', (data) => frames.push(JSON.parse(String(data)) as PeerFrame));
  return frames;
}

async function openPeer(port: number, targetId: string): Promise<WebSocket> {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/gateway?targetId=${encodeURIComponent(targetId)}`);
  await once(ws, 'open');
  socketsToClose.push(ws);
  return ws;
}

const socketsToClose: WebSocket[] = [];

async function requestVia(ws: WebSocket, id: number, method: string, params: Record<string, unknown> = {}, frames: PeerFrame[]): Promise<PeerFrame> {
  ws.send(JSON.stringify({ id, method, params }));
  for (let i = 0; i < 100; i += 1) {
    const found = frames.find((frame) => frame.id === id);
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(`no response frame for request id ${id} (${method})`);
}

describe('WT5 console bidirectional control channel + assert forwarding', () => {
  afterEach(async () => {
    for (const ws of socketsToClose.splice(0)) ws.close();
  });

  it('serves the tailwind console.css artifact and links it from the shell', async () => {
    const handle = await register(await startConsoleServer({
      specsDir: '/tmp',
      baseUrl: 'http://127.0.0.1:59998',
      timeoutMs: 5_000,
      runOverride: async () => ({}),
    }));
    const page = await fetch(`http://127.0.0.1:${handle.port}/__flux_test__`);
    const html = await page.text();
    expect(html).toContain('/__flux_test__/console.css');
    // WT7: tokens live in the shared src/theme/tokens.css compiled into
    // console.css — the shell no longer inlines a (dark-only) token block.
    expect(html).not.toContain('--background');
    expect(html).toContain('data-mode="dark"');
    const css = await fetch(`http://127.0.0.1:${handle.port}/__flux_test__/console.css`);
    expect(css.status).toBe(200);
    expect(css.headers.get('content-type')).toBe('text/css; charset=utf-8');
  });

  it('forwards assert.result to the console peer as console.assert', async () => {
    const handle = await register(await startConsoleServer({
      specsDir: '/tmp',
      baseUrl: 'http://127.0.0.1:59998',
      timeoutMs: 5_000,
      runOverride: async () => ({}),
    }));
    const consoleWs = await openPeer(handle.port, CONSOLE_PEER_ID);
    const consoleFrames = collectFrames(consoleWs);
    const pageWs = await openPeer(handle.port, 'page-1');
    pageWs.send(JSON.stringify({ event: 'assert.result', payload: { assertion: 'expect x visible', passed: false, channel: 'expect' } }));
    await new Promise((resolve) => setTimeout(resolve, 150));
    const forwarded = consoleFrames.find((frame) => frame.method === 'console.assert');
    expect(forwarded).toBeDefined();
    expect(forwarded!.params).toMatchObject({ targetId: 'page-1', payload: { assertion: 'expect x visible', passed: false } });
  });

  it('runs console.command.rerun end-to-end with status transitions and run lifecycle pushback', async () => {
    let release: (() => void) | null = null;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const handle = await register(await startConsoleServer({
      specsDir: '/tmp',
      baseUrl: 'http://127.0.0.1:59998',
      timeoutMs: 5_000,
      runOverride: async () => {
        await gate;
        return { results: [{ spec: 'a.flux-spec.ts', status: 'passed', durationMs: 1 }], exitCode: 0 };
      },
    }));
    const ws = await openPeer(handle.port, CONSOLE_PEER_ID);
    const frames = collectFrames(ws);

    const idle = await requestVia(ws, 1, 'console.command.status', {}, frames);
    expect(idle.result).toEqual({ running: false });

    const rerun = await requestVia(ws, 2, 'console.command.rerun', { spec: 'a.flux-spec.ts' }, frames);
    expect(rerun.result).toEqual({ started: true });

    const busy = await requestVia(ws, 3, 'console.command.status', {}, frames);
    expect(busy.result).toEqual({ running: true, spec: 'a.flux-spec.ts' });

    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(frames.some((frame) => frame.method === 'console.run.started')).toBe(true);
    release!();
    await new Promise((resolve) => setTimeout(resolve, 200));
    const finished = frames.find((frame) => frame.method === 'console.run.finished');
    expect(finished).toBeDefined();
    const settled = await requestVia(ws, 4, 'console.command.status', {}, frames);
    expect(settled.result).toEqual({ running: false });
  });

  it('rejects console.command.rerun with run-in-progress while a run is in flight', async () => {
    let release: (() => void) | null = null;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const handle = await register(await startConsoleServer({
      specsDir: '/tmp',
      baseUrl: 'http://127.0.0.1:59998',
      timeoutMs: 5_000,
      runOverride: async () => {
        await gate;
        return { results: [], exitCode: 0 };
      },
    }));
    const ws = await openPeer(handle.port, CONSOLE_PEER_ID);
    const frames = collectFrames(ws);
    await requestVia(ws, 1, 'console.command.rerun', { spec: 'a.flux-spec.ts' }, frames);
    const second = await requestVia(ws, 2, 'console.command.rerun', { spec: 'a.flux-spec.ts' }, frames);
    expect(second.error?.message).toBe('run-in-progress');
    const badSpec = await requestVia(ws, 3, 'console.command.rerun', { spec: '../../etc/passwd' }, frames);
    expect(badSpec.error?.message).toBe('bad-spec');
    const unknown = await requestVia(ws, 4, 'console.command.nope', {}, frames);
    expect(unknown.error?.message).toContain('unknown console.command method');
    release!();
    await new Promise((resolve) => setTimeout(resolve, 100));
  });

  it('mux-dispatches input.* and console.command.* without crosstalk after a runner fallback re-registration', async () => {
    let release: (() => void) | null = null;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const gateway = new TestGateway();
    const handle = await register(await startConsoleServer({
      specsDir: '/tmp',
      baseUrl: 'http://127.0.0.1:59998',
      timeoutMs: 5_000,
      gatewayOverride: gateway,
      runOverride: async () => {
        await gate;
        return { results: [], exitCode: 0 };
      },
    }));

    // Simulate the runner's per-run fallback registration happening AFTER the
    // console-server startup registration (the historical single-slot overwrite).
    const activePage = true;
    gateway.onRequest(async (method) => {
      if (!activePage) throw new Error('input channel: no active page');
      return { channel: 'input-fallback', method };
    });

    const consoleWs = await openPeer(handle.port, CONSOLE_PEER_ID);
    const consoleFrames = collectFrames(consoleWs);
    const pageWs = await openPeer(handle.port, 'runner-page');
    const pageFrames = collectFrames(pageWs);

    const status = await requestVia(consoleWs, 10, 'console.command.status', {}, consoleFrames);
    expect(status.result).toEqual({ running: false });
    const click = await requestVia(pageWs, 11, 'input.click', { x: 1, y: 2 }, pageFrames);
    expect(click.result).toMatchObject({ channel: 'input-fallback', method: 'input.click' });

    // Interleave both channels while a run is actively in flight.
    await requestVia(consoleWs, 12, 'console.command.rerun', { spec: 'a.flux-spec.ts' }, consoleFrames);
    const [clickDuringRun, statusDuringRun] = await Promise.all([
      requestVia(pageWs, 13, 'input.wheel', { x: 3, y: 4 }, pageFrames),
      requestVia(consoleWs, 14, 'console.command.status', {}, consoleFrames),
    ]);
    expect(clickDuringRun.result).toMatchObject({ channel: 'input-fallback', method: 'input.wheel' });
    expect(statusDuringRun.result).toEqual({ running: true, spec: 'a.flux-spec.ts' });

    // console.command from a non-console peer is refused.
    const forbidden = await requestVia(pageWs, 15, 'console.command.status', {}, pageFrames);
    expect(forbidden.error?.message).toContain('reserved for the console peer');

    release!();
    await new Promise((resolve) => setTimeout(resolve, 100));
  });
});
