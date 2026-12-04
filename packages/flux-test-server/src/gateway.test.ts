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

describe('gateway origin policy (P1-MA2.1-001)', () => {
  it('rejects foreign origins with 403 on listen() upgrades', async () => {
    const { port } = await startGateway();
    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/?targetId=evil`, {
        headers: { origin: 'https://evil.example' },
      });
      ws.on('unexpected-response', (_req, res) => {
        try {
          expect((res as { statusCode: number }).statusCode).toBe(403);
          resolve();
        } catch (err) {
          reject(err);
        }
      });
      ws.on('open', () => {
        ws.terminate();
        reject(new Error('foreign origin connection was allowed'));
      });
      ws.on('error', () => {});
    });
  });

  it('allows loopback origins (localhost / 127.0.0.1 / [::1]) on listen() upgrades', async () => {
    const { port } = await startGateway();
    const origins = ['http://localhost:3999', 'https://127.0.0.1:8443', 'http://[::1]:5000'];
    for (const [i, origin] of origins.entries()) {
      await new Promise<void>((resolve, reject) => {
        const ws = new WebSocket(`ws://127.0.0.1:${port}/?targetId=loop-${i}`, {
          headers: { origin },
        });
        ws.on('open', () => {
          ws.close();
          resolve();
        });
        ws.on('unexpected-response', (_req, res) => {
          reject(new Error(`loopback origin ${origin} rejected with ${(res as { statusCode: number }).statusCode}`));
        });
        ws.on('error', reject);
      });
    }
  });
});

describe('gateway credential policy (P1-MA2.1R2-01)', () => {
  it('rejects upgrades without the expected token with 403 when a token is configured', async () => {
    const gateway = new TestGateway();
    gateways.push(gateway);
    const port = await gateway.listen({ token: 's3cret-token' });
    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/?targetId=t-tokenless`);
      ws.on('unexpected-response', (_req, res) => {
        try {
          expect((res as { statusCode: number }).statusCode).toBe(403);
          resolve();
        } catch (err) {
          reject(err);
        }
      });
      ws.on('open', () => {
        ws.terminate();
        reject(new Error('unauthenticated connection was allowed'));
      });
      ws.on('error', () => {});
    });
  });

  it('rejects upgrades with a wrong token with 403 when a token is configured', async () => {
    const gateway = new TestGateway();
    gateways.push(gateway);
    const port = await gateway.listen({ token: 's3cret-token' });
    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/?targetId=t-impersonator&token=wrong`);
      ws.on('unexpected-response', (_req, res) => {
        try {
          expect((res as { statusCode: number }).statusCode).toBe(403);
          resolve();
        } catch (err) {
          reject(err);
        }
      });
      ws.on('open', () => {
        ws.terminate();
        reject(new Error('wrong-token connection was allowed'));
      });
      ws.on('error', () => {});
    });
  });

  it('accepts upgrades presenting the correct token (kernel driver path stays open)', async () => {
    const gateway = new TestGateway();
    gateways.push(gateway);
    const port = await gateway.listen({ token: 's3cret-token' });
    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/?targetId=t-legit&token=s3cret-token`);
      ws.on('open', () => {
        ws.close();
        resolve();
      });
      ws.on('unexpected-response', (_req, res) => {
        reject(new Error(`correct-token connection rejected with ${(res as { statusCode: number }).statusCode}`));
      });
      ws.on('error', reject);
    });
  });

  it('binds the peer targetId via the session.attach payload and closes mismatches', async () => {
    const { gateway, port } = await startGateway();
    const attachEvents: Array<{ targetId: string; payload: unknown }> = [];
    gateway.on('session.attach', (arg) => attachEvents.push(arg));
    const ws = await connectPeer(port, 'claimed-target');
    let closed = false;
    ws.on('close', () => {
      closed = true;
    });
    ws.send(JSON.stringify({ event: 'session.attach', payload: { targetId: 'other-target' } }));
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(closed).toBe(true);
    expect(attachEvents).toEqual([]);

    // the impersonating connection must not have claimed the other target
    expect(() => gateway.getPeer('other-target')).toThrowError(/no attached peer/);
  });

  it('accepts a session.attach payload matching the URL targetId (kernel attach path)', async () => {
    const { gateway, port } = await startGateway();
    const attachEvents: Array<{ targetId: string; payload: unknown }> = [];
    gateway.on('session.attach', (arg) => attachEvents.push(arg));
    const ws = await connectPeer(port, 'kernel-target');
    let closed = false;
    ws.on('close', () => {
      closed = true;
    });
    ws.send(
      JSON.stringify({ event: 'session.attach', payload: { targetId: 'kernel-target', controllerId: 'c-1' } }),
    );
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(closed).toBe(false);
    expect(attachEvents).toEqual([
      { targetId: 'kernel-target', payload: { targetId: 'kernel-target', controllerId: 'c-1' } },
    ]);
  });
});

describe('peer reconnect race (P1-MA2.1-002)', () => {
  it('keeps the newer peer registered and emits no false detach when the replaced socket closes', async () => {
    const { gateway, port } = await startGateway();
    const detachEvents: string[] = [];
    gateway.on('detach', ({ targetId }) => detachEvents.push(targetId));

    const first = await connectPeer(port, 'race');
    const stalePeer = gateway.getPeer('race');
    const stalePending = stalePeer.sendRequest('slow', {}, 5_000);
    // The rejection lands as soon as the replacement registers; keep a
    // handler attached so it is never an unhandled rejection.
    stalePending.catch(() => {});

    const second = await connectPeer(port, 'race');

    // Old socket closes AFTER the replacement registered for the same targetId
    first.terminate();
    await expect(stalePending).rejects.toMatchObject({ code: 'gateway-peer-lost' });
    await new Promise((resolve) => setTimeout(resolve, 30));

    // The replaced socket's close must not detach the newer peer
    expect(detachEvents).toEqual([]);

    // Newer peer stays addressable and its channel works end-to-end
    const newPeer = gateway.getPeer('race');
    const replyTask = nextMessage(second).then((msg) => {
      second.send(JSON.stringify({ id: msg.id, result: { pong: true } }));
    });
    expect(await newPeer.sendRequest('ping')).toEqual({ pong: true });
    await replyTask;

    // When the new socket itself closes, exactly one detach fires
    second.terminate();
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(detachEvents).toEqual(['race']);
  });
});
