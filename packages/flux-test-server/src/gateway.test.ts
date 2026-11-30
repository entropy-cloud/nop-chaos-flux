import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { TestGateway } from './gateway.js';

const gateways: TestGateway[] = [];
const sockets: WebSocket[] = [];
async function startGateway() {
  const gateway = new TestGateway();
  const port = await gateway.listen();
  gateways.push(gateway);
  return { gateway, port };
}

function connectPeer(port: number, targetId: string): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/?targetId=${targetId}`);
    ws.on('open', () => {
      sockets.push(ws);
      resolve(ws);
    });
    ws.on('error', reject);
  });
}

function nextMessage(ws: WebSocket): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    ws.once('message', (data: unknown) => resolve(JSON.parse(String(data))));
  });
}

afterEach(async () => {
  for (const ws of sockets.splice(0)) ws.terminate();
  await Promise.all(gateways.splice(0).map((g) => g.close()));
});

describe('TestGateway', () => {
  it('binds a peer by targetId and routes requests both ways', async () => {
    const { gateway, port } = await startGateway();
    const attachEvents: string[] = [];
    gateway.on('attach', ({ targetId }) => attachEvents.push(targetId));
    const peerWs = await connectPeer(port, 't-1');

    const replyTask = nextMessage(peerWs).then((msg) => {
      peerWs.send(JSON.stringify({ id: msg.id, result: { pong: true } }));
    });
    const peer = gateway.getPeer('t-1');
    const result = await peer.sendRequest('ping');
    await replyTask;
    expect(result).toEqual({ pong: true });
    expect(attachEvents).toEqual(['t-1']);
  });

  it('routes page events with payload to subscribers', async () => {
    const { gateway, port } = await startGateway();
    const peerWs = await connectPeer(port, 't-2');
    const seen: Array<{ targetId: string; payload: unknown }> = [];
    gateway.on('log.emit', (arg) => seen.push(arg));
    peerWs.send(JSON.stringify({ event: 'log.emit', payload: { level: 'info' } }));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(seen).toEqual([{ targetId: 't-2', payload: { level: 'info' } }]);
  });

  it('routes the WT9 dom.mutated page event to subscribers', async () => {
    const { gateway, port } = await startGateway();
    const ws = await connectPeer(port, 'wt9-target');
    const seen: Array<{ targetId: string; payload: unknown }> = [];
    gateway.on('dom.mutated', (arg) => seen.push(arg));
    ws.send(JSON.stringify({ event: 'dom.mutated', payload: { at: 1_234 } }));
    await new Promise((r) => setTimeout(r, 20));
    expect(seen).toEqual([{ targetId: 'wt9-target', payload: { at: 1_234 } }]);
  });

  it('rejects pending requests with gateway-peer-lost when the socket drops', async () => {
    const { gateway, port } = await startGateway();
    const peerWs = await connectPeer(port, 't-3');
    const peer = gateway.getPeer('t-3');
    const pending = peer.sendRequest('slow');
    peerWs.terminate();
    await expect(pending).rejects.toMatchObject({ code: 'gateway-peer-lost' });
    await gateway.close();
  });

  it('rejects requests with gateway-peer-lost on timeout', async () => {
    const { gateway, port } = await startGateway();
    await connectPeer(port, 't-4');
    const peer = gateway.getPeer('t-4');
    await expect(peer.sendRequest('never', {}, 40)).rejects.toMatchObject({ code: 'gateway-peer-lost' });
  });

  it('throws gateway-no-peer for unknown targets', async () => {
    const { gateway } = await startGateway();
    expect(() => gateway.getPeer('missing')).toThrowError(/no attached peer/);
  });

  it('closes connections on shutdown and detaches peers', async () => {
    const { gateway, port } = await startGateway();
    const detachEvents: string[] = [];
    gateway.on('detach', ({ targetId }) => detachEvents.push(targetId));
    await connectPeer(port, 't-5');
    await gateway.close();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(detachEvents).toEqual(['t-5']);
  });
});

describe('TestGateway request mux (WT5)', () => {
  it('routes console.command.* to the prefix handler while input.* goes to the fallback', async () => {
    const { gateway, port } = await startGateway();
    const seen: string[] = [];
    gateway.onRequestPrefix('console.command.', async (method) => {
      seen.push(method);
      return { via: 'prefix' };
    });
    gateway.onRequest(async (method) => ({ via: 'fallback', method }));
    const consoleWs = await connectPeer(port, '__console__');
    consoleWs.send(JSON.stringify({ id: 1, method: 'console.command.status', params: {} }));
    const consoleReply = await nextMessage(consoleWs);
    expect(consoleReply.result).toEqual({ via: 'prefix' });

    const pageWs = await connectPeer(port, 'page-1');
    pageWs.send(JSON.stringify({ id: 2, method: 'input.click', params: { x: 1 } }));
    const pageReply = await nextMessage(pageWs);
    expect(pageReply.result).toEqual({ via: 'fallback', method: 'input.click' });
    expect(seen).toEqual(['console.command.status']);
  });

  it('longest matching prefix wins and uncovered methods still reach the fallback', async () => {
    const { gateway, port } = await startGateway();
    gateway.onRequestPrefix('console.', async () => ({ via: 'console' }));
    gateway.onRequestPrefix('console.command.', async () => ({ via: 'command' }));
    gateway.onRequest(async () => ({ via: 'fallback' }));
    const ws = await connectPeer(port, 'p');
    ws.send(JSON.stringify({ id: 1, method: 'console.command.rerun', params: {} }));
    expect((await nextMessage(ws)).result).toEqual({ via: 'command' });
    ws.send(JSON.stringify({ id: 2, method: 'console.log.list', params: {} }));
    expect((await nextMessage(ws)).result).toEqual({ via: 'console' });
    ws.send(JSON.stringify({ id: 3, method: 'bridge.ping', params: {} }));
    expect((await nextMessage(ws)).result).toEqual({ via: 'fallback' });
  });

  it('fallback re-registration (runner per-run) never clobbers prefix handlers', async () => {
    const { gateway, port } = await startGateway();
    gateway.onRequestPrefix('console.command.', async () => ({ via: 'prefix' }));
    gateway.onRequest(async () => ({ via: 'first' }));
    const ws = await connectPeer(port, 'p');
    gateway.onRequest(async () => ({ via: 'second' }));
    ws.send(JSON.stringify({ id: 1, method: 'console.command.status', params: {} }));
    expect((await nextMessage(ws)).result).toEqual({ via: 'prefix' });
    ws.send(JSON.stringify({ id: 2, method: 'input.click', params: {} }));
    expect((await nextMessage(ws)).result).toEqual({ via: 'second' });
  });

  it('answers uncovered requests with an error frame when no handler matches', async () => {
    const { port } = await startGateway();
    const ws = await connectPeer(port, 'p');
    ws.send(JSON.stringify({ id: 1, method: 'orphan.method', params: {} }));
    const reply = await nextMessage(ws);
    expect((reply.error as { message?: string } | undefined)?.message).toContain('no request handler registered');
  });
});
