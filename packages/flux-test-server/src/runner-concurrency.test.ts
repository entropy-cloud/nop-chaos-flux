import { EventEmitter, once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import type { CdpClient, CdpEvent } from './cdp-client.js';
import { FluxTestError } from './errors.js';
import { CONSOLE_PEER_ID, TestGateway } from './gateway.js';
import type { BrowserHandle, PageHandle } from './launcher.js';
import { runSpecs } from './runner.js';

const tempDirs: string[] = [];

function writeTempSpec(name: string, code = 'export default async () => {}'): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'flux-p1-conc-'));
  tempDirs.push(dir);
  const file = path.join(dir, name);
  writeFileSync(file, code);
  return file;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

class StubCdpClient {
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

interface MockPageCallbacks {
  onSpecEvaluate: (
    specMarker: string,
    page: PageHandle,
    mouseClicks: Array<{ x: number; y: number }>,
  ) => Promise<unknown>;
  onProbeEvaluate?: (expr: string, targetId: string) => unknown;
}

function createConcurrentFakeBrowser(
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

async function sendGatewayRequest(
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

describe('P1 runner concurrency, isolation, routing, retries, fail-fast, crash recovery, and pre-bundling', () => {
  it('Proof ①: workers=3 reaches peak concurrency 3 and routes events + input.*/bridge.* by targetId with zero crosstalk', async () => {
    const gateway = new TestGateway();
    const port = await gateway.listen();
    const specs = Array.from({ length: 6 }, (_, i) =>
      writeTempSpec(
        `spec-${i + 1}.flux-spec.ts`,
        `export default async () => { return "SPEC_MARKER:spec-${i + 1}"; }`,
      ),
    );

    let inFlight = 0;
    let peakInFlight = 0;
    const browser = createConcurrentFakeBrowser({
      onSpecEvaluate: async (marker, page) => {
        inFlight += 1;
        peakInFlight = Math.max(peakInFlight, inFlight);
        try {
          const ws = new WebSocket(`ws://127.0.0.1:${port}/gateway?targetId=${page.targetId}`);
          await once(ws, 'open');
          const idx = Number(marker.replace('spec-', ''));
          ws.send(
            JSON.stringify({
              event: 'log.emit',
              payload: { entries: [{ seq: idx, kind: 'action', summary: `act-${marker}` }] },
            }),
          );
          ws.send(
            JSON.stringify({
              event: 'assert.result',
              payload: { channel: 'expect', assertion: `assert-${marker}`, passed: true },
            }),
          );
          const clickRes = await sendGatewayRequest(ws, 1, 'input.click', {
            x: idx * 10,
            y: idx * 20,
          });
          expect(clickRes.result).toEqual({ ok: true });
          const tzRes = await sendGatewayRequest(ws, 2, 'bridge.setTimezoneOverride', {
            timezoneId: 'UTC',
          });
          expect(tzRes.result).toEqual({ ok: true });
          await new Promise((r) => setTimeout(r, 80));
          ws.close();
          return 'ok';
        } finally {
          inFlight -= 1;
        }
      },
    });

    const summary = await runSpecs({
      specPaths: specs,
      baseUrl: 'http://127.0.0.1:59998',
      workers: 3,
      overrides: { browser: browser.handle, gateway, gatewayPort: port, skipHttpReady: true },
    });
    await gateway.close();

    expect(summary.exitCode).toBe(0);
    expect(peakInFlight).toBe(3);
    expect(summary.results).toHaveLength(6);
    for (let i = 0; i < 6; i += 1) {
      const expectedName = `spec-${i + 1}.flux-spec.ts`;
      const r = summary.results[i]!;
      expect(r.spec).toBe(expectedName);
      expect(r.status).toBe('passed');
      // Zero crosstalk: each spec received ONLY its own assertion and command log
      expect(r.tests?.[0]?.assertions.map((a) => a.assertion)).toEqual([`assert-spec-${i + 1}`]);
      expect(r.tests?.[0]?.commands?.map((c) => c.summary)).toEqual([`act-spec-${i + 1}`]);
    }
    // Every target received exactly 1 click (routed by targetId)
    for (const [, clicks] of browser.clicksByTarget) {
      expect(clicks).toHaveLength(1);
    }
  });

  it('Proof ②: CONSOLE_PEER_ID probe.* resolves explicit targetId, unique active fallback, and multi-active ambiguous marker', async () => {
    const gateway = new TestGateway();
    const port = await gateway.listen();
    const specA = writeTempSpec(
      'probe-a.flux-spec.ts',
      'export default async () => "SPEC_MARKER:probe-a"',
    );
    const specB = writeTempSpec(
      'probe-b.flux-spec.ts',
      'export default async () => "SPEC_MARKER:probe-b"',
    );

    let releaseA!: () => void;
    let releaseB!: () => void;
    let aReady!: () => void;
    let bReady!: () => void;
    const aReadyP = new Promise<void>((r) => {
      aReady = r;
    });
    const bReadyP = new Promise<void>((r) => {
      bReady = r;
    });
    const targetIds: Record<string, string> = {};

    const browser = createConcurrentFakeBrowser({
      onSpecEvaluate: async (marker, page) => {
        targetIds[marker] = page.targetId;
        if (marker === 'probe-a') {
          aReady();
          await new Promise<void>((r) => {
            releaseA = r;
          });
        } else {
          bReady();
          await new Promise<void>((r) => {
            releaseB = r;
          });
        }
        return 'ok';
      },
      onProbeEvaluate: (_expr, targetId) => ({ targetId, ok: true }),
    });

    const runPromise = runSpecs({
      specPaths: [specA, specB],
      baseUrl: 'http://127.0.0.1:59998',
      workers: 2,
      overrides: { browser: browser.handle, gateway, gatewayPort: port, skipHttpReady: true },
    });

    await Promise.all([aReadyP, bReadyP]);
    const consoleWs = new WebSocket(`ws://127.0.0.1:${port}/gateway?targetId=${CONSOLE_PEER_ID}`);
    await once(consoleWs, 'open');

    // Explicit targetId while 2 contexts are active -> exact target, no ambiguous flag
    const explicit = await sendGatewayRequest(consoleWs, 1, 'probe.reactions', {
      targetId: targetIds['probe-a'],
    });
    expect(explicit.result).toMatchObject({
      probe: 'reactions',
      result: { targetId: targetIds['probe-a'] },
    });
    expect(explicit.result?.ambiguous).toBeUndefined();

    // No targetId while 2 contexts are active -> most recent active + ambiguous: true
    const ambig = await sendGatewayRequest(consoleWs, 2, 'probe.reactions', {});
    expect(ambig.result?.ambiguous).toBe(true);
    expect(ambig.result?.result).toMatchObject({ targetId: expect.stringMatching(/^t-/) });

    // Finish spec B so only spec A remains active -> unique active fallback without ambiguous
    releaseB();
    await new Promise((r) => setTimeout(r, 60));
    const unique = await sendGatewayRequest(consoleWs, 3, 'probe.reactions', {});
    expect(unique.result).toMatchObject({
      probe: 'reactions',
      result: { targetId: targetIds['probe-a'] },
    });
    expect(unique.result?.ambiguous).toBeUndefined();

    releaseA();
    consoleWs.close();
    const summary = await runPromise;
    await gateway.close();
    expect(summary.exitCode).toBe(0);
  });

  it('Proof ③: single spec failure or timeout does not affect concurrent sibling specs', async () => {
    const specFail = writeTempSpec(
      'fail.flux-spec.ts',
      'export default async () => "SPEC_MARKER:fail"',
    );
    const specTimeout = writeTempSpec(
      'timeout.flux-spec.ts',
      'export default async () => "SPEC_MARKER:timeout"',
    );
    const specOk = writeTempSpec('ok.flux-spec.ts', 'export default async () => "SPEC_MARKER:ok"');

    const browser = createConcurrentFakeBrowser({
      onSpecEvaluate: async (marker) => {
        if (marker === 'fail') {
          await new Promise((r) => setTimeout(r, 20));
          throw new Error('sibling-boom');
        }
        if (marker === 'timeout') {
          await new Promise((r) => setTimeout(r, 400));
          return 'late';
        }
        await new Promise((r) => setTimeout(r, 60));
        return 'ok';
      },
    });

    const summary = await runSpecs({
      specPaths: [specFail, specTimeout, specOk],
      baseUrl: 'http://127.0.0.1:59998',
      workers: 3,
      timeoutMs: 120,
      overrides: { browser: browser.handle, skipHttpReady: true },
    });

    expect(summary.results.map((r) => [r.spec, r.status])).toEqual([
      ['fail.flux-spec.ts', 'failed'],
      ['timeout.flux-spec.ts', 'timeout'],
      ['ok.flux-spec.ts', 'passed'],
    ]);
    expect(summary.passed).toBe(1);
    expect(summary.failed).toBe(2);
    expect(summary.exitCode).toBe(1);
  });

  it('Proof ④: browser crash marks in-flight spec browser-crashed, rebuilds BrowserHandle for subsequent specs, and retries flips it green', async () => {
    const spec1 = writeTempSpec(
      'crash-first.flux-spec.ts',
      'export default async () => "SPEC_MARKER:crash-first"',
    );
    const spec2 = writeTempSpec(
      'after-crash.flux-spec.ts',
      'export default async () => "SPEC_MARKER:after-crash"',
    );

    // Part A: without retries -> spec1 fails with browser-crashed, browser rebuilds, spec2 passes
    let launchCountA = 0;
    const summaryNoRetry = await runSpecs({
      specPaths: [spec1, spec2],
      baseUrl: 'http://127.0.0.1:59998',
      workers: 1,
      retries: 0,
      overrides: {
        skipHttpReady: true,
        createBrowser: async () => {
          launchCountA += 1;
          const myLaunch = launchCountA;
          const cdp = new StubCdpClient();
          const fake = createConcurrentFakeBrowser(
            {
              onSpecEvaluate: async (marker) => {
                if (marker === 'crash-first' && myLaunch === 1) {
                  setTimeout(() => cdp.triggerDisconnect(), 15);
                  await new Promise((r) => setTimeout(r, 500));
                }
                return 'ok';
              },
            },
            cdp,
          );
          return fake.handle;
        },
      },
    });

    expect(launchCountA).toBe(2);
    expect(summaryNoRetry.results[0]).toMatchObject({
      spec: 'crash-first.flux-spec.ts',
      status: 'failed',
    });
    expect(summaryNoRetry.results[0]?.error?.message).toContain('browser-crashed');
    expect(summaryNoRetry.results[1]).toMatchObject({
      spec: 'after-crash.flux-spec.ts',
      status: 'passed',
    });

    // Part B: with retries=1 -> crashed spec retries on rebuilt browser and turns green!
    let launchCountB = 0;
    const summaryWithRetry = await runSpecs({
      specPaths: [spec1, spec2],
      baseUrl: 'http://127.0.0.1:59998',
      workers: 1,
      retries: 1,
      overrides: {
        skipHttpReady: true,
        createBrowser: async () => {
          launchCountB += 1;
          const myLaunch = launchCountB;
          const cdp = new StubCdpClient();
          const fake = createConcurrentFakeBrowser(
            {
              onSpecEvaluate: async (marker) => {
                if (marker === 'crash-first' && myLaunch === 1) {
                  setTimeout(
                    () => cdp.emitEvent('Target.detachedFromTarget', { targetId: 't-1' }),
                    15,
                  );
                  await new Promise((r) => setTimeout(r, 500));
                }
                return 'ok';
              },
            },
            cdp,
          );
          return fake.handle;
        },
      },
    });

    expect(launchCountB).toBeGreaterThanOrEqual(2);
    expect(summaryWithRetry.exitCode).toBe(0);
    expect(summaryWithRetry.results[0]).toMatchObject({
      spec: 'crash-first.flux-spec.ts',
      status: 'passed',
      attempts: 2,
    });
    expect(summaryWithRetry.results[1]).toMatchObject({
      spec: 'after-crash.flux-spec.ts',
      status: 'passed',
    });
  });

  it('Proof ⑤: --retries 1 retries only failed/timeout specs with attempts=2 and never retries expected-failure', async () => {
    const flaky = writeTempSpec(
      'flaky.flux-spec.ts',
      'export default async () => "SPEC_MARKER:flaky"',
    );
    const expFail = writeTempSpec(
      'known.flux-spec.ts',
      'export default async () => "SPEC_MARKER:known"',
    );
    const counts = new Map<string, number>();

    const browser = createConcurrentFakeBrowser({
      onSpecEvaluate: async (marker) => {
        const n = (counts.get(marker) ?? 0) + 1;
        counts.set(marker, n);
        if (marker === 'flaky' && n === 1) throw new Error('first-attempt-flake');
        if (marker === 'known') throw new Error('expected-bug');
        return 'ok';
      },
    });

    const summary = await runSpecs({
      specPaths: [flaky, expFail],
      baseUrl: 'http://127.0.0.1:59998',
      workers: 2,
      retries: 1,
      expectedFailures: ['known'],
      overrides: { browser: browser.handle, skipHttpReady: true },
    });

    expect(summary.exitCode).toBe(0);
    expect(counts.get('flaky')).toBe(2);
    expect(counts.get('known')).toBe(1);
    expect(summary.results[0]).toMatchObject({
      spec: 'flaky.flux-spec.ts',
      status: 'passed',
      attempts: 2,
    });
    expect(summary.results[1]).toMatchObject({
      spec: 'known.flux-spec.ts',
      status: 'expected-failure',
    });
  });

  it('Proof ⑥: --fail-fast stops dispatching new specs after first non-expected-failure and drains in-flight', async () => {
    const specs = [
      writeTempSpec('ff-1-fail.flux-spec.ts', 'export default async () => "SPEC_MARKER:ff-1-fail"'),
      writeTempSpec(
        'ff-2-inflight.flux-spec.ts',
        'export default async () => "SPEC_MARKER:ff-2-inflight"',
      ),
      writeTempSpec(
        'ff-3-queued.flux-spec.ts',
        'export default async () => "SPEC_MARKER:ff-3-queued"',
      ),
      writeTempSpec(
        'ff-4-queued.flux-spec.ts',
        'export default async () => "SPEC_MARKER:ff-4-queued"',
      ),
    ];
    const started: string[] = [];
    const finished: string[] = [];

    const browser = createConcurrentFakeBrowser({
      onSpecEvaluate: async (marker) => {
        started.push(marker);
        if (marker === 'ff-1-fail') {
          await new Promise((r) => setTimeout(r, 20));
          finished.push(marker);
          throw new Error('fail-fast-trigger');
        }
        await new Promise((r) => setTimeout(r, 90));
        finished.push(marker);
        return 'ok';
      },
    });

    const summary = await runSpecs({
      specPaths: specs,
      baseUrl: 'http://127.0.0.1:59998',
      workers: 2,
      failFast: true,
      overrides: {
        browser: browser.handle,
        skipHttpReady: true,
        // Fix deterministic LPT weights so ff-1 and ff-2 start first
        historicalDurations: {
          'ff-1-fail.flux-spec.ts': 400,
          'ff-2-inflight.flux-spec.ts': 300,
          'ff-3-queued.flux-spec.ts': 200,
          'ff-4-queued.flux-spec.ts': 100,
        },
      },
    });

    expect(started).toEqual(['ff-1-fail', 'ff-2-inflight']);
    expect(finished).toContain('ff-2-inflight');
    expect(summary.results.map((r) => [r.spec, r.status])).toEqual([
      ['ff-1-fail.flux-spec.ts', 'failed'],
      ['ff-2-inflight.flux-spec.ts', 'passed'],
    ]);
    expect(summary.exitCode).toBe(1);
  });

  it('Proof ⑦: RunSummary.results preserves original specPaths order regardless of LPT dispatch or completion order', async () => {
    const specs = [
      writeTempSpec(
        'first-fast.flux-spec.ts',
        'export default async () => "SPEC_MARKER:first-fast"',
      ),
      writeTempSpec(
        'second-slow.flux-spec.ts',
        'export default async () => "SPEC_MARKER:second-slow"',
      ),
      writeTempSpec(
        'third-medium.flux-spec.ts',
        'export default async () => "SPEC_MARKER:third-medium"',
      ),
    ];
    const dispatchOrder: string[] = [];
    const completionOrder: string[] = [];

    const browser = createConcurrentFakeBrowser({
      onSpecEvaluate: async (marker) => {
        dispatchOrder.push(marker);
        const delay = marker === 'second-slow' ? 90 : marker === 'third-medium' ? 50 : 10;
        await new Promise((r) => setTimeout(r, delay));
        return 'ok';
      },
    });

    const summary = await runSpecs({
      specPaths: specs,
      baseUrl: 'http://127.0.0.1:59998',
      workers: 3,
      onResult: (r) => completionOrder.push(r.spec),
      overrides: {
        browser: browser.handle,
        skipHttpReady: true,
        historicalDurations: {
          'first-fast.flux-spec.ts': 10,
          'second-slow.flux-spec.ts': 900,
          'third-medium.flux-spec.ts': 500,
        },
      },
    });

    // Dispatched in LPT descending order
    expect(dispatchOrder).toEqual(['second-slow', 'third-medium', 'first-fast']);
    // Completed fastest-first
    expect(completionOrder[0]).toBe('first-fast.flux-spec.ts');
    // Output results strictly in original input order
    expect(summary.results.map((r) => r.spec)).toEqual([
      'first-fast.flux-spec.ts',
      'second-slow.flux-spec.ts',
      'third-medium.flux-spec.ts',
    ]);
  });

  it('Proof ⑨: reuseBrowser=false boots and tears down independent browser + gateway per spec; reuseBrowser=true shares one', async () => {
    const specA = writeTempSpec(
      'rb-a.flux-spec.ts',
      'export default async () => "SPEC_MARKER:rb-a"',
    );
    const specB = writeTempSpec(
      'rb-b.flux-spec.ts',
      'export default async () => "SPEC_MARKER:rb-b"',
    );

    let perSpecBrowsers = 0;
    let perSpecBrowsersClosed = 0;
    let perSpecGateways = 0;
    let perSpecGatewaysClosed = 0;

    const noReuseSummary = await runSpecs({
      specPaths: [specA, specB],
      baseUrl: 'http://127.0.0.1:59998',
      workers: 2,
      reuseBrowser: false,
      overrides: {
        skipHttpReady: true,
        createBrowser: async () => {
          perSpecBrowsers += 1;
          const fake = createConcurrentFakeBrowser({ onSpecEvaluate: async () => 'ok' });
          const origClose = fake.handle.close;
          fake.handle.close = async () => {
            perSpecBrowsersClosed += 1;
            await origClose();
          };
          return fake.handle;
        },
        createGateway: async () => {
          perSpecGateways += 1;
          const gw = new TestGateway();
          const port = await gw.listen();
          const origClose = gw.close.bind(gw);
          gw.close = async () => {
            perSpecGatewaysClosed += 1;
            await origClose();
          };
          return { gateway: gw, port };
        },
      },
    });

    expect(noReuseSummary.exitCode).toBe(0);
    expect(perSpecBrowsers).toBe(2);
    expect(perSpecBrowsersClosed).toBe(2);
    expect(perSpecGateways).toBe(2);
    expect(perSpecGatewaysClosed).toBe(2);

    // Default reuseBrowser=true shares 1 browser + 1 gateway across all specs
    let sharedBrowsers = 0;
    let sharedGateways = 0;
    const reuseSummary = await runSpecs({
      specPaths: [specA, specB],
      baseUrl: 'http://127.0.0.1:59998',
      workers: 2,
      reuseBrowser: true,
      overrides: {
        skipHttpReady: true,
        createBrowser: async () => {
          sharedBrowsers += 1;
          return createConcurrentFakeBrowser({ onSpecEvaluate: async () => 'ok' }).handle;
        },
        createGateway: async () => {
          sharedGateways += 1;
          const gw = new TestGateway();
          const port = await gw.listen();
          return { gateway: gw, port };
        },
      },
    });
    expect(reuseSummary.exitCode).toBe(0);
    expect(sharedBrowsers).toBe(1);
    expect(sharedGateways).toBe(1);
  });

  it('Proof ⑩: parallel pre-bundling runs before spec execution, respects workers cap, and calls bundleSpec exactly once per spec', async () => {
    const specs = Array.from({ length: 6 }, (_, i) =>
      writeTempSpec(
        `pb-${i + 1}.flux-spec.ts`,
        `export default async () => "SPEC_MARKER:pb-${i + 1}"`,
      ),
    );
    let activeBundles = 0;
    let peakBundles = 0;
    const bundleCalls = new Map<string, number>();
    let firstSpecEvalStarted = false;
    let bundledAfterEvalStarted = 0;

    const browser = createConcurrentFakeBrowser({
      onSpecEvaluate: async () => {
        firstSpecEvalStarted = true;
        return 'ok';
      },
    });

    const summary = await runSpecs({
      specPaths: specs,
      baseUrl: 'http://127.0.0.1:59998',
      workers: 2,
      retries: 1,
      overrides: {
        browser: browser.handle,
        skipHttpReady: true,
        bundleSpec: async (specPath) => {
          if (firstSpecEvalStarted) bundledAfterEvalStarted += 1;
          const name = path.basename(specPath);
          bundleCalls.set(name, (bundleCalls.get(name) ?? 0) + 1);
          activeBundles += 1;
          peakBundles = Math.max(peakBundles, activeBundles);
          await new Promise((r) => setTimeout(r, 30));
          activeBundles -= 1;
          return { code: `var __flux_spec__ = { default: async () => "SPEC_MARKER:${name}" };` };
        },
      },
    });

    expect(summary.exitCode).toBe(0);
    expect(peakBundles).toBe(2);
    expect(bundledAfterEvalStarted).toBe(0);
    expect(bundleCalls.size).toBe(6);
    for (const count of bundleCalls.values()) {
      expect(count).toBe(1);
    }
  });
});
