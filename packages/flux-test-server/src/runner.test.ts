import { mkdtempSync, writeFileSync, rmSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { once } from 'node:events';
import { runInNewContext } from 'node:vm';
import WebSocket from 'ws';
import type { BrowserHandle, PageHandle } from './launcher.js';
import { runSpecs } from './runner.js';
import { TestGateway } from './gateway.js';
import { persistRunHistory, readRunHistory } from './run-history.js';

const tempDirs: string[] = [];
function writeTempSpec(name: string, code: string): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'flux-runner-'));
  tempDirs.push(dir);
  const file = path.join(dir, name);
  writeFileSync(file, code);
  return file;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

interface FakePageScript {
  resolveWith: unknown;
  delayMs: number;
}

function fakeBrowser(script: FakePageScript): BrowserHandle {
  const pages: PageHandle[] = [];
  const evaluateCalls: string[] = [];
  const handle: BrowserHandle = {
    wsEndpoint: 'ws://mock',
    client: {} as BrowserHandle['client'],
    newPage: async () => {
      const page: PageHandle = {
        targetId: `t-${pages.length + 1}`,
        sessionId: 's-1',
        evaluate: async <T,>(expression: string): Promise<T> => {
          evaluateCalls.push(expression);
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
  void evaluateCalls;
  return handle;
}

interface KernelFakeOptions {
  /** Page carries the recorder face (startRecording/stopRecording/...). */
  recorder: boolean;
  sessionId?: string;
  /** WT2: in-page session eventAnchors length reported by the capture expression. */
  anchors?: number;
  /** WT3: full DevSession handed back by the capture expression. */
  session?: unknown;
  specError?: string;
  delayMs?: number;
}

/** TR6 fake: an in-page kernel face whose evaluate surface dispatches on the expression the runner injects. */
function kernelFakeBrowser(options: KernelFakeOptions): { handle: BrowserHandle; evaluateCalls: string[] } {
  const evaluateCalls: string[] = [];
  const handle: BrowserHandle = {
    wsEndpoint: 'ws://mock',
    client: {} as BrowserHandle['client'],
    newPage: async () => {
      const page: PageHandle = {
        targetId: `t-${evaluateCalls.length + 1}`,
        sessionId: 's-1',
        evaluate: async <T,>(expression: string): Promise<T> => {
          evaluateCalls.push(expression);
          if (expression.includes('installFt')) return { attached: true } as T;
          if (expression.includes('__FLUX_TEST_GATEWAY_PORT__')) return true as T;
          if (expression.includes('startRecording')) return (options.recorder ? true : false) as T;
          if (expression.includes('stopRecording')) {
            const api = options.recorder ? {
              stopRecording: async () => options.session ?? {
                version: 1, meta: { startedAt: 1 }, clock: { origin: 1, events: [] }, inputs: [], envFrames: [], checkpoints: [], logs: [],
                eventAnchors: Array.from({ length: options.anchors ?? 0 }, (_, i) => ({ seq: i + 1, at: i, kind: 'error', summary: 'local', kernelEventId: i + 1 })),
              },
              replaySession: () => { throw new Error('automatic replay is forbidden'); },
              collectDiagnosticBundle: () => { throw new Error('automatic upload is forbidden'); },
            } : undefined;
            return await runInNewContext(expression, { window: { __NOP_DEBUGGER_API__: api } }) as T;
          }
          if (expression.includes('.sessionId')) return (options.sessionId ?? (options.recorder ? 'sess-1' : '')) as T;
          // spec body evaluate
          if (options.delayMs) await new Promise((resolve) => setTimeout(resolve, options.delayMs));
          if (options.specError) throw new Error(options.specError);
          return 'done' as T;
        },
        navigate: async () => {},
        screenshot: async () => Buffer.from('png'),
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
      return page;
    },
    close: async () => {},
  };
  return { handle, evaluateCalls };
}

describe('runSpecs', () => {
  it('marks passing specs and aggregates exit code 0', async () => {
    const spec = writeTempSpec('ok.flux-spec.ts', 'export default async () => {}');
    const summary = await runSpecs({
      specPaths: [spec],
      baseUrl: 'http://127.0.0.1:59998',
      overrides: { browser: fakeBrowser({ resolveWith: 'done', delayMs: 0 }), skipHttpReady: true },
    });
    expect(summary.exitCode).toBe(0);
    expect(summary.results[0]).toMatchObject({ spec: 'ok.flux-spec.ts', status: 'passed' });
  });

  it('injects kernel test mode only when a non-default policy resolves (mode-off = bit-identical)', async () => {
    const spec = writeTempSpec('kernel-mode.flux-spec.ts', 'export default async () => {}');

    // mode-on: non-default launcher policy → policy global + arm call injected
    const withPolicy = kernelFakeBrowser({ recorder: true });
    const onSummary = await runSpecs({
      specPaths: [spec],
      baseUrl: 'http://127.0.0.1:59998',
      kernelTestPolicy: { animationPolicy: 'finish-immediately', timerPolicy: 'guarded' },
      overrides: { browser: withPolicy.handle, skipHttpReady: true },
    });
    expect(onSummary.exitCode).toBe(0);
    const onCalls = withPolicy.evaluateCalls.join('\n');
    expect(onCalls).toContain('__FLUX_TEST_KERNEL_POLICY__');
    expect(onCalls).toContain('"animationPolicy":"finish-immediately"');
    expect(onCalls).toContain('__fluxArmKernelTestMode');

    // mode-off: no policy → the runner injects nothing. (The spec bundle and
    // driver legitimately carry static guard/read text for the policy global;
    // assert on the runner injection's resolved-policy JSON literal instead.)
    const noPolicy = kernelFakeBrowser({ recorder: true });
    const offSummary = await runSpecs({
      specPaths: [spec],
      baseUrl: 'http://127.0.0.1:59998',
      overrides: { browser: noPolicy.handle, skipHttpReady: true },
    });
    expect(offSummary.exitCode).toBe(0);
    const offCalls = noPolicy.evaluateCalls.join('\n');
    expect(offCalls).not.toContain('"animationPolicy":"finish-immediately"');
  });

  it('marks failing specs with error message and exit code 1', async () => {
    const spec = writeTempSpec('bad.flux-spec.ts', 'export default async () => { throw new Error("boom"); }');
    const summary = await runSpecs({
      specPaths: [spec],
      baseUrl: 'http://127.0.0.1:59998',
      overrides: { browser: fakeBrowser({ resolveWith: new Error('boom'), delayMs: 0 }), skipHttpReady: true },
    });
    expect(summary.exitCode).toBe(1);
    expect(summary.results[0]).toMatchObject({ status: 'failed' });
    expect(summary.results[0]?.error?.message).toContain('boom');
  });

  it('marks specs exceeding timeout as timeout', async () => {
    const spec = writeTempSpec('slow.flux-spec.ts', 'export default async () => {}');
    const summary = await runSpecs({
      specPaths: [spec],
      baseUrl: 'http://127.0.0.1:59998',
      timeoutMs: 60,
      overrides: { browser: fakeBrowser({ resolveWith: 'late', delayMs: 300 }), skipHttpReady: true },
    });
    expect(summary.results[0]).toMatchObject({ status: 'timeout' });
    expect(summary.exitCode).toBe(1);
  });

  it('specTimeouts override wins over the global timeoutMs', async () => {
    const spec = writeTempSpec('slow-perf.flux-spec.ts', 'export default async () => {}');
    const summary = await runSpecs({
      specPaths: [spec],
      baseUrl: 'http://127.0.0.1:59998',
      timeoutMs: 60,
      specTimeouts: { 'slow-perf.flux-spec.ts': 1_000 },
      overrides: { browser: fakeBrowser({ resolveWith: 'late', delayMs: 300 }), skipHttpReady: true },
    });
    expect(summary.results[0]).toMatchObject({ status: 'passed' });
  });

  it('treats expected-failure specs as non-blocking and passed specs under that flag as failures', async () => {
    const okSpec = writeTempSpec('unexpectedly-ok.flux-spec.ts', 'export default async () => {}');
    const summary = await runSpecs({
      specPaths: [okSpec],
      baseUrl: 'http://127.0.0.1:59998',
      expectedFailures: ['unexpectedly-ok'],
      overrides: { browser: fakeBrowser({ resolveWith: 'done', delayMs: 0 }), skipHttpReady: true },
    });
    expect(summary.results[0]).toMatchObject({ status: 'failed' });
    expect(summary.results[0]?.error?.message).toContain('passed but was marked expected-failure');
    expect(summary.exitCode).toBe(1);
  });

  it('reports a genuinely failing spec as expected-failure without flipping exit code', async () => {
    const spec = writeTempSpec('known-bug.flux-spec.ts', 'export default async () => {}');
    const summary = await runSpecs({
      specPaths: [spec],
      baseUrl: 'http://127.0.0.1:59998',
      expectedFailures: ['known-bug'],
      overrides: { browser: fakeBrowser({ resolveWith: new Error('known bug'), delayMs: 0 }), skipHttpReady: true },
    });
    expect(summary.results[0]).toMatchObject({ status: 'expected-failure' });
    expect(summary.exitCode).toBe(0);
  });

  it('writes a JSON report when reportPath is given', async () => {
    const spec = writeTempSpec('reported.flux-spec.ts', 'export default async () => {}');
    const reportPath = path.join(tempDirs[tempDirs.length - 1]!, 'report.json');
    await runSpecs({
      specPaths: [spec],
      baseUrl: 'http://127.0.0.1:59998',
      reportPath,
      overrides: { browser: fakeBrowser({ resolveWith: 'ok', delayMs: 0 }), skipHttpReady: true },
    });
    const report = JSON.parse(readFileSync(reportPath, 'utf8')) as { total: number; results: Array<{ status: string }> };
    expect(report.total).toBe(1);
    expect(report.results[0]?.status).toBe('passed');
  });

  it('runs each spec in a fresh tab', async () => {
    const specA = writeTempSpec('a.flux-spec.ts', 'export default async () => {}');
    const specB = writeTempSpec('b.flux-spec.ts', 'export default async () => {}');
    const created: string[] = [];
    const browser = fakeBrowser({ resolveWith: 'ok', delayMs: 0 });
    const originalNewPage = browser.newPage;
    browser.newPage = async (url) => {
      const page = await originalNewPage(url);
      created.push(page.targetId);
      return page;
    };
    const summary = await runSpecs({
      specPaths: [specA, specB],
      baseUrl: 'http://127.0.0.1:59998',
      overrides: { browser, skipHttpReady: true },
    });
    expect(summary.exitCode).toBe(0);
    expect(created).toEqual(['t-1', 't-2']);
  });

  it('does not launch a real gateway in override mode', async () => {
    const spec = writeTempSpec('g.flux-spec.ts', 'export default async () => {}');
    const gateway = new TestGateway();
    const summary = await runSpecs({
      specPaths: [spec],
      baseUrl: 'http://127.0.0.1:59998',
      overrides: { browser: fakeBrowser({ resolveWith: 'ok', delayMs: 0 }), gateway, skipHttpReady: true },
    });
    expect(summary.exitCode).toBe(0);
    await gateway.close();
  });
});

// TR2 failure artifacts: run dir is created up front, failure screenshots are
// written into it, and persistRunHistory must consume the same runId/runsDir.
describe('runSpecs failure artifacts (TR2)', () => {
  it('writes a non-empty failure screenshot into the run dir and references it', async () => {
    const runsDir = mkdtempSync(path.join(tmpdir(), 'flux-tr2-runs-'));
    tempDirs.push(runsDir);
    const spec = writeTempSpec('shot-fail.flux-spec.ts', 'export default async () => { throw new Error("boom"); }');
    const summary = await runSpecs({
      specPaths: [spec],
      baseUrl: 'http://127.0.0.1:59998',
      runsDir,
      overrides: { browser: fakeBrowser({ resolveWith: new Error('boom'), delayMs: 0 }), skipHttpReady: true },
    });
    expect(summary.runId).toBeTruthy();
    expect(summary.runsDir).toBe(path.join(runsDir, summary.runId!));
    const shot = summary.results[0]!.artifacts?.screenshot;
    expect(shot).toBe('shot-fail.failed.png');
    const bytes = readFileSync(path.join(summary.runsDir!, shot!));
    // discriminator: the fake screenshot must return identifiable non-empty bytes
    expect(bytes.length).toBeGreaterThan(0);
    expect(bytes.toString('utf8')).toContain('failed-png');
  });

  it('does not screenshot or set artifacts on passing specs', async () => {
    const runsDir = mkdtempSync(path.join(tmpdir(), 'flux-tr2-runs-'));
    tempDirs.push(runsDir);
    const spec = writeTempSpec('shot-pass.flux-spec.ts', 'export default async () => {}');
    const summary = await runSpecs({
      specPaths: [spec],
      baseUrl: 'http://127.0.0.1:59998',
      runsDir,
      overrides: { browser: fakeBrowser({ resolveWith: 'ok', delayMs: 0 }), skipHttpReady: true },
    });
    expect(summary.results[0]!.artifacts).toBeUndefined();
    expect(readdirSync(summary.runsDir!).filter((f) => f.endsWith('.png'))).toEqual([]);
  });

  it('threads RunSummary.runId/runsDir into persistRunHistory (one directory, no split state)', async () => {
    const runsDir = mkdtempSync(path.join(tmpdir(), 'flux-tr2-runs-'));
    tempDirs.push(runsDir);
    const spec = writeTempSpec('threaded.flux-spec.ts', 'export default async () => {}');
    const summary = await runSpecs({
      specPaths: [spec],
      baseUrl: 'http://127.0.0.1:59998',
      runsDir,
      overrides: { browser: fakeBrowser({ resolveWith: 'ok', delayMs: 0 }), skipHttpReady: true },
    });
    // persist expects the runs parent dir; cli passes dirname(summary.runsDir)
    const history = persistRunHistory({ summary, baseUrl: 'http://127.0.0.1:59998', runId: summary.runId, runsDir: path.dirname(summary.runsDir!) });
    expect(history.dir).toBe(summary.runsDir);
    expect(history.runId).toBe(summary.runId);
    expect(existsSync(path.join(summary.runsDir!, 'results.json'))).toBe(true);
    expect(readRunHistory(summary.runId!, runsDir)).not.toBeNull();
  });

  it('persistRunHistory without an external runId keeps the legacy fresh-runid behavior', () => {
    const runsDir = mkdtempSync(path.join(tmpdir(), 'flux-tr2-runs-'));
    tempDirs.push(runsDir);
    const history = persistRunHistory({
      summary: { results: [{ spec: 'legacy.flux-spec.ts', status: 'passed', durationMs: 5 }], passed: 1, failed: 0, exitCode: 0 },
      baseUrl: 'http://127.0.0.1:59998',
      runsDir,
      startedAt: '2026-11-28T01:02:03.000Z',
    });
    expect(history.runId).toContain('2026-11-28T01-02-03');
    expect(history.runId).toContain('legacy');
    expect(readRunHistory(history.runId, runsDir)).not.toBeNull();
  });
});


// TR1 four-level report model: run → spec → test → assertion/command entries.
// A fake page peer (targetId t-1) injects assert.result / test.result /
// log.emit frames through the real gateway while the spec is in flight.
describe('runSpecs four-level report aggregation (TR1)', () => {
  async function injectFrames(port: number, targetId: string, send: (ws: WebSocket) => void): Promise<void> {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/gateway?targetId=${targetId}`);
    await once(ws, 'open');
    // give the runner's per-spec window time to open before injecting frames
    await new Promise((resolve) => setTimeout(resolve, 120));
    send(ws);
    await new Promise((resolve) => setTimeout(resolve, 80));
    ws.close();
  }

  it('attributes injected assertions and command-log entries to the default single test', async () => {
    const gateway = new TestGateway();
    const port = await gateway.listen();
    const spec = writeTempSpec('four-level.flux-spec.ts', 'export default async () => {}');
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
      ws.send(JSON.stringify({ event: 'log.emit', payload: { entries: [
        { seq: 1, kind: 'action', summary: 'click submit' },
        { seq: 2, kind: 'render', summary: 'render form', parentId: 1 },
      ] } }));
      ws.send(JSON.stringify({ event: 'assert.result', payload: { channel: 'expect', assertion: 'visible', passed: true, expected: 'true', actual: 'true', durationMs: 3 } }));
      ws.send(JSON.stringify({ event: 'assert.result', payload: { channel: 'expect', assertion: 'prop', passed: false, expected: '1', actual: '2', durationMs: 4, message: 'prop mismatch' } }));
    });
    const run = await runPromise;
    await gateway.close();

    const result = run.results[0]!;
    expect(result.status).toBe('passed');
    expect(result.assertions).toEqual({ passed: 1, failed: 1 });
    expect(result.tests).toHaveLength(1);
    const test = result.tests![0]!;
    expect(test.title).toBe('four-level');
    expect(test.status).toBe('passed');
    expect(test.assertions).toHaveLength(2);
    expect(test.assertions[0]).toMatchObject({ channel: 'expect', assertion: 'visible', passed: true, expected: 'true', durationMs: 3 });
    expect(test.assertions[1]).toMatchObject({ assertion: 'prop', passed: false, message: 'prop mismatch' });
    // command-log tree preserved: child nests under parent
    expect(test.commands).toHaveLength(1);
    expect(test.commands![0]).toMatchObject({ id: 1, kind: 'action', summary: 'click submit' });
    expect(test.commands![0]!.children).toHaveLength(1);
    expect(test.commands![0]!.children[0]).toMatchObject({ id: 2, parentId: 1, kind: 'render' });
  });

  it('synthesizes a default failed test carrying the spec error and assertions', async () => {
    const gateway = new TestGateway();
    const port = await gateway.listen();
    const spec = writeTempSpec('four-level-fail.flux-spec.ts', 'export default async () => {}');
    const run = await (async () => {
      const runPromise = runSpecs({
        specPaths: [spec],
        baseUrl: 'http://127.0.0.1:59998',
        overrides: {
          browser: fakeBrowser({ resolveWith: new Error('boom'), delayMs: 250 }),
          gateway,
          gatewayPort: port,
          skipHttpReady: true,
        },
      });
      await injectFrames(port, 't-1', (ws) => {
        ws.send(JSON.stringify({ event: 'assert.result', payload: { channel: 'expectWeb', assertion: 'toBeVisible', passed: false, expected: 'visible', actual: 'false', durationMs: 120 } }));
      });
      return await runPromise;
    })();
    await gateway.close();

    const result = run.results[0]!;
    expect(result.status).toBe('failed');
    expect(result.assertions).toEqual({ passed: 0, failed: 1 });
    const test = result.tests![0]!;
    expect(test.title).toBe('four-level-fail');
    expect(test.status).toBe('failed');
    expect(test.error?.message).toContain('boom');
    expect(test.assertions[0]).toMatchObject({ channel: 'expectWeb', assertion: 'toBeVisible', passed: false });
  });

  it('ft.test frames register case titles and slice command entries per test window', async () => {
    const gateway = new TestGateway();
    const port = await gateway.listen();
    const spec = writeTempSpec('four-level-cases.flux-spec.ts', 'export default async () => {}');
    const run = await (async () => {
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
        ws.send(JSON.stringify({ event: 'test.result', payload: { phase: 'start', title: 'case one' } }));
        ws.send(JSON.stringify({ event: 'assert.result', payload: { channel: 'expect', assertion: 'visible', passed: true, expected: 'true', actual: 'true', durationMs: 1 } }));
        ws.send(JSON.stringify({ event: 'test.result', payload: { phase: 'end', title: 'case one', status: 'passed', durationMs: 25 } }));
        ws.send(JSON.stringify({ event: 'test.result', payload: { phase: 'start', title: 'case two' } }));
        ws.send(JSON.stringify({ event: 'assert.result', payload: { channel: 'expect', assertion: 'prop', passed: false, expected: '1', actual: '2', durationMs: 2 } }));
        ws.send(JSON.stringify({ event: 'log.emit', payload: { entries: [
          { seq: 5, kind: 'action', summary: 'fill total' },
        ] } }));
        ws.send(JSON.stringify({ event: 'test.result', payload: { phase: 'end', title: 'case two', status: 'failed', durationMs: 40, error: { message: 'case two blew up', stack: 'Error: case two blew up' } } }));
      });
      return await runPromise;
    })();
    await gateway.close();

    const result = run.results[0]!;
    expect(result.assertions).toEqual({ passed: 1, failed: 1 });
    expect(result.tests).toHaveLength(2);
    expect(result.tests![0]).toMatchObject({ title: 'case one', status: 'passed', durationMs: 25 });
    expect(result.tests![0]!.assertions).toHaveLength(1);
    expect(result.tests![1]).toMatchObject({ title: 'case two', status: 'failed', durationMs: 40 });
    expect(result.tests![1]!.error?.message).toBe('case two blew up');
    expect(result.tests![1]!.assertions).toHaveLength(1);
    expect(result.tests![1]!.assertions[0]).toMatchObject({ assertion: 'prop', passed: false });
  });

  it('drops late assert.result frames after the spec window closed (no cross-spec bleed)', async () => {
    const gateway = new TestGateway();
    const port = await gateway.listen();
    const spec = writeTempSpec('four-level-late.flux-spec.ts', 'export default async () => {}');
    const run = await runSpecs({
      specPaths: [spec],
      baseUrl: 'http://127.0.0.1:59998',
      overrides: {
        browser: fakeBrowser({ resolveWith: 'ok', delayMs: 0 }),
        gateway,
        gatewayPort: port,
        skipHttpReady: true,
      },
    });
    // window closed: a stale page peer's frames must not affect the record
    const ws = new WebSocket(`ws://127.0.0.1:${port}/gateway?targetId=t-late`);
    await once(ws, 'open');
    ws.send(JSON.stringify({ event: 'assert.result', payload: { channel: 'expect', assertion: 'visible', passed: false } }));
    await new Promise((resolve) => setTimeout(resolve, 80));
    ws.close();
    // the window already closed: the late failed assertion must not be counted
    expect(run.results[0]!.assertions).toEqual({ passed: 0, failed: 0 });
    expect(run.results[0]!.tests![0]!.assertions).toHaveLength(0);
    await gateway.close();
  });

  it('persists the four-level model through run history (schema round-trip)', () => {
    const runsDir = mkdtempSync(path.join(tmpdir(), 'flux-history-4l-'));
    try {
      const { runId } = persistRunHistory({
        summary: {
          results: [{
            spec: 'four-level.flux-spec.ts',
            status: 'failed',
            durationMs: 12,
            error: { message: 'boom', stack: 'Error: boom' },
            assertions: { passed: 1, failed: 1 },
            tests: [{
              title: 'four-level',
              status: 'failed',
              durationMs: 12,
              error: { message: 'boom', stack: 'Error: boom' },
              assertions: [{ channel: 'expect', assertion: 'prop', passed: false, expected: '1', actual: '2', durationMs: 4, message: 'mismatch' }],
              commands: [{ id: 1, kind: 'action', summary: 'click', children: [{ id: 2, parentId: 1, kind: 'render', summary: 'form', children: [] }] }],
            }],
          }],
          passed: 0,
          failed: 1,
          exitCode: 1,
        },
        baseUrl: 'http://127.0.0.1:59998',
        runsDir,
      });
      const record = readRunHistory(runId, runsDir);
      expect(record).not.toBeNull();
      const result = record!.results[0]!;
      // legacy fields intact
      expect(result).toMatchObject({ spec: 'four-level.flux-spec.ts', status: 'failed', durationMs: 12 });
      // four-level fields round-trip
      expect(result.assertions).toEqual({ passed: 1, failed: 1 });
      expect(result.tests![0]!.assertions[0]).toMatchObject({ assertion: 'prop', channel: 'expect' });
      expect(result.tests![0]!.commands![0]!.children[0]!.parentId).toBe(1);
    } finally {
      rmSync(runsDir, { recursive: true, force: true });
    }
  });
});

describe('runSpecs local failed-spec recording', () => {
  it('retains the V1 trace and does not request automatic replay or diagnostic upload', async () => {
    const spec = writeTempSpec('replay-fail.flux-spec.ts', 'export default async () => { throw new Error("boom"); }');
    const fake = kernelFakeBrowser({ recorder: true, specError: 'boom', anchors: 1 });
    const summary = await runSpecs({
      specPaths: [spec],
      baseUrl: 'http://127.0.0.1:59998',
      consoleBaseUrl: 'http://127.0.0.1:45100',
      overrides: { browser: fake.handle, skipHttpReady: true },
    });
    const result = summary.results[0]!;
    expect(result.status).toBe('failed');
    expect(result.diagnostics?.sessionId).toBe('sess-1');
    expect(result.diagnostics?.replay).toEqual({ steps: 0, divergences: [], coverage: { kernelEvents: 0, anchors: 1, ratio: 1, aligned: false } });
    const raw = readFileSync(path.join(summary.runsDir!, result.artifacts!.session!), 'utf8');
    expect(JSON.parse(raw)).toMatchObject({ version: 1, session: { version: 1, anchors: [{ summary: 'local' }] } });
    expect(result.diagnostics?.replayUrl).toBe(`http://127.0.0.1:45100/__flux_test__#/runs/${summary.runId}`);
    const calls = fake.evaluateCalls.join('\n');
    expect(calls.indexOf('startRecording')).toBeLessThan(calls.indexOf('installFt') === -1 ? calls.length : calls.indexOf('flux_test_driver'));
    expect(calls).toContain('await api.stopRecording()');
    expect(calls).not.toContain('collectDiagnosticBundle');
    expect(calls).not.toContain('replaySession');
  });

  it('success-path spec stops the armed recording with zero collection overhead', async () => {
    const spec = writeTempSpec('replay-pass.flux-spec.ts', 'export default async () => {}');
    const fake = kernelFakeBrowser({ recorder: true });
    const summary = await runSpecs({
      specPaths: [spec],
      baseUrl: 'http://127.0.0.1:59998',
      consoleBaseUrl: 'http://127.0.0.1:45100',
      overrides: { browser: fake.handle, skipHttpReady: true },
    });
    const result = summary.results[0]!;
    expect(result.status).toBe('passed');
    expect(result.diagnostics?.replay).toBeUndefined();
    expect(result.diagnostics?.replayUrl).toBeUndefined();
    const calls = fake.evaluateCalls.join('\n');
    expect(calls).toContain('stopRecording');
    expect(calls).not.toContain('collectDiagnosticBundle');
    expect(calls).not.toContain('replaySession');
  });

  it('degrades to sessionId-only when the page has no kernel/recorder face', async () => {
    const spec = writeTempSpec('replay-noface.flux-spec.ts', 'export default async () => { throw new Error("boom"); }');
    const fake = kernelFakeBrowser({ recorder: false, specError: 'boom', sessionId: '' });
    const summary = await runSpecs({
      specPaths: [spec],
      baseUrl: 'http://127.0.0.1:59998',
      consoleBaseUrl: 'http://127.0.0.1:45100',
      overrides: { browser: fake.handle, skipHttpReady: true },
    });
    const result = summary.results[0]!;
    expect(result.status).toBe('failed');
    expect(result.diagnostics?.replay).toBeUndefined();
    expect(result.diagnostics?.sessionId).toBeUndefined();
    // no console service → replayUrl honestly absent (CLI direct-run degradation)
  });

  it('omits replayUrl when no consoleBaseUrl is configured (CLI direct run)', async () => {
    const spec = writeTempSpec('replay-noconsole.flux-spec.ts', 'export default async () => { throw new Error("boom"); }');
    const fake = kernelFakeBrowser({ recorder: true, specError: 'boom' });
    const summary = await runSpecs({
      specPaths: [spec],
      baseUrl: 'http://127.0.0.1:59998',
      overrides: { browser: fake.handle, skipHttpReady: true },
    });
    const result = summary.results[0]!;
    expect(result.status).toBe('failed');
    expect(result.diagnostics?.replay).toBeDefined();
    expect(result.diagnostics?.replayUrl).toBeUndefined();
  });

  it('reports a thin session honestly (steps=0, empty divergences, no fabricated error)', async () => {
    const spec = writeTempSpec('replay-thin.flux-spec.ts', 'export default async () => { throw new Error("boom"); }');
    const fake = kernelFakeBrowser({ recorder: true, specError: 'boom' });
    const summary = await runSpecs({
      specPaths: [spec],
      baseUrl: 'http://127.0.0.1:59998',
      consoleBaseUrl: 'http://127.0.0.1:45100',
      overrides: { browser: fake.handle, skipHttpReady: true },
    });
    const result = summary.results[0]!;
    expect(result.diagnostics?.replay).toEqual({ steps: 0, divergences: [], coverage: { kernelEvents: 0, anchors: 0, ratio: 1, aligned: true } });
    expect(result.diagnostics?.replay?.error).toBeUndefined();
    expect(result.diagnostics?.replay?.bundle).toBeUndefined();
  });

  it('merges WT2 coverage from the independent gateway boundary into the replay view', async () => {
    const spec = writeTempSpec('replay-coverage.flux-spec.ts', 'export default async () => { throw new Error("boom"); }');
    const fake = kernelFakeBrowser({ recorder: true, specError: 'boom', anchors: 6 });
    const summary = await runSpecs({
      specPaths: [spec],
      baseUrl: 'http://127.0.0.1:59998',
      overrides: { browser: fake.handle, skipHttpReady: true },
    });
    const result = summary.results[0]!;
    // no gateway frames in the fake → kernelEvents=0 → anchors can never self-confirm
    expect(result.diagnostics?.replay?.coverage).toEqual({ kernelEvents: 0, anchors: 6, ratio: 1, aligned: false });
  });
});
