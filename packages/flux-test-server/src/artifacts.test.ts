import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { WebSocket } from 'ws';
import { MockCdpServer, pageHandlers } from './mock-cdp.js';
import { CdpClient } from './cdp-client.js';
import { createBrowserHandle, type BrowserHandle } from './launcher.js';
import { runSpecs } from './runner.js';
import { persistRunHistory, readRunHistory } from './run-history.js';
import {
  createSpecCapture,
  finalizeSpecCapture,
  maskSensitiveHeaders,
  NETWORK_BODY_CAP,
} from './artifacts.js';
import { TRACE_FRAME_DECODE_CAP } from './trace.js';

const tempDirs: string[] = [];
function writeTempSpec(name: string, code: string): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'flux-tr2-'));
  tempDirs.push(dir);
  const file = path.join(dir, name);
  writeFileSync(file, code);
  return file;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const SESSION = 'session-1';

interface HandlerOptions {
  /** Broadcast when the failing spec evaluate is answered (capture window still open). */
  injectInWindow?: () => void;
  /** Broadcast when the post-run diagnostics evaluate is answered (window closed, handlers still attached). */
  injectTail?: () => void;
}

type MockHandler = (
  socket: WebSocket,
  msg: { id: number; method: string; params: Record<string, unknown> },
) => Record<string, unknown> | void;

interface MockRun {
  mock: MockCdpServer;
  browser: BrowserHandle;
  close: () => Promise<void>;
}

async function startMockBrowser(handlerOptions: HandlerOptions = {}): Promise<MockRun> {
  const ref: { mock?: MockCdpServer } = {};
  const base = pageHandlers((event, params) => ref.mock!.broadcast(event, params, SESSION));
  const handler: MockHandler = (socket, msg) => {
    const expression = String(msg.params.expression ?? '');
    if (msg.method === 'Runtime.evaluate' && expression.includes('boom-marker')) {
      // broadcast before the failure response bytes: the frames are processed
      // while the capture window is deterministically still open
      handlerOptions.injectInWindow?.();
      socket.send(
        JSON.stringify({
          id: msg.id,
          result: {
            exceptionDetails: {
              text: 'Uncaught Error: boom',
              exception: { description: 'Error: boom-marker thrown' },
            },
          },
        }),
      );
      return;
    }
    if (msg.method === 'Runtime.evaluate' && expression.includes('sessionId')) {
      // the diagnostics sessionId probe runs after the window closed but before
      // page.close: events landing here exercise the closed-window tail
      // attribution (matched on `sessionId` so TR6 arm/stop/replay evaluates
      // — which also reference __NOP_DEBUGGER_API__ — do not trigger the tail)
      handlerOptions.injectTail?.();
      socket.send(JSON.stringify({ id: msg.id, result: { result: { value: '' } } }));
      return;
    }
    return base(socket, msg);
  };
  const mock = new MockCdpServer({ handler });
  ref.mock = mock;
  const { wsEndpoint } = await mock.listen();
  const client = await CdpClient.connect(wsEndpoint);
  const browser = createBrowserHandle(client, wsEndpoint);
  return {
    mock,
    browser,
    close: async () => {
      await browser.close();
      await mock.close();
    },
  };
}

function runsDir(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'flux-tr2-runs-'));
  tempDirs.push(dir);
  return dir;
}

const FAILING_SPEC =
  'export default async (): Promise<void> => { throw new Error("boom-marker"); };';

describe('TR2 screenshot modes (CDP captureScreenshot)', () => {
  it('fullPage sends captureBeyondViewport: true', async () => {
    const run = await startMockBrowser();
    try {
      const spec = writeTempSpec('fullpage-fail.flux-spec.ts', FAILING_SPEC);
      const summary = await runSpecs({
        specPaths: [spec],
        baseUrl: 'http://127.0.0.1:59998',
        screenshot: 'fullPage',
        runsDir: runsDir(),
        overrides: { browser: run.browser, skipHttpReady: true },
      });
      const shots = run.mock.requests.filter((r) => r.method === 'Page.captureScreenshot');
      expect(shots.length).toBe(1);
      expect(shots[0]!.params.captureBeyondViewport).toBe(true);
      expect(summary.results[0]!.artifacts?.screenshot).toBe('fullpage-fail.failed.png');
    } finally {
      await run.close();
    }
  });

  it('default viewport screenshots without captureBeyondViewport', async () => {
    const run = await startMockBrowser();
    try {
      const spec = writeTempSpec('viewport-fail.flux-spec.ts', FAILING_SPEC);
      const summary = await runSpecs({
        specPaths: [spec],
        baseUrl: 'http://127.0.0.1:59998',
        runsDir: runsDir(),
        overrides: { browser: run.browser, skipHttpReady: true },
      });
      const shots = run.mock.requests.filter((r) => r.method === 'Page.captureScreenshot');
      expect(shots.length).toBe(1);
      expect(shots[0]!.params.captureBeyondViewport).toBeUndefined();
      expect(summary.results[0]!.artifacts?.screenshot).toBeTruthy();
    } finally {
      await run.close();
    }
  });

  it('screenshot off sends zero captureScreenshot requests', async () => {
    const run = await startMockBrowser();
    try {
      const spec = writeTempSpec('off-fail.flux-spec.ts', FAILING_SPEC);
      const summary = await runSpecs({
        specPaths: [spec],
        baseUrl: 'http://127.0.0.1:59998',
        screenshot: 'off',
        runsDir: runsDir(),
        overrides: { browser: run.browser, skipHttpReady: true },
      });
      expect(run.mock.requests.filter((r) => r.method === 'Page.captureScreenshot')).toHaveLength(
        0,
      );
      expect(summary.results[0]!.artifacts).toBeUndefined();
    } finally {
      await run.close();
    }
  });
});

describe('TR2 console/network capture and unattributed exceptions', () => {
  it('buffers window events, writes failure records, and routes late exceptions to the run record', async () => {
    const run = await startMockBrowser({
      injectInWindow: () => {
        for (let i = 1; i <= 3; i++) {
          run.mock.broadcast(
            'Runtime.consoleAPICalled',
            { type: 'error', args: [{ type: 'string', value: `console-hit-${i}` }] },
            SESSION,
          );
        }
        run.mock.broadcast(
          'Network.responseReceived',
          {
            response: { url: 'http://x/api/data', status: 500, mimeType: 'application/json' },
            request: { method: 'GET' },
          },
          SESSION,
        );
      },
      injectTail: () => {
        run.mock.broadcast(
          'Runtime.consoleAPICalled',
          { type: 'log', args: [{ type: 'string', value: 'late-frame-must-drop' }] },
          SESSION,
        );
        run.mock.broadcast(
          'Runtime.exceptionThrown',
          {
            exceptionDetails: {
              text: 'Uncaught',
              exception: { description: 'Error: outside-window-crash' },
              stackTrace: { callFrames: [{ functionName: 'boot' }] },
            },
          },
          SESSION,
        );
      },
    });
    const runs = runsDir();
    try {
      const spec = writeTempSpec('capture-fail.flux-spec.ts', FAILING_SPEC);
      const summary = await runSpecs({
        specPaths: [spec],
        baseUrl: 'http://127.0.0.1:59998',
        screenshot: 'off',
        runsDir: runs,
        overrides: { browser: run.browser, skipHttpReady: true },
      });

      expect(summary.results[0]!.status).toBe('failed');
      expect(summary.results[0]!.artifacts?.console).toBe('capture-fail.console.json');
      expect(summary.results[0]!.artifacts?.network).toBe('capture-fail.network.json');
      const consoleRecord = JSON.parse(
        readFileSync(path.join(summary.runsDir!, 'capture-fail.console.json'), 'utf8'),
      ) as { entries: Array<{ type: string; text: string }>; truncated: boolean };
      expect(consoleRecord.entries).toHaveLength(3);
      expect(consoleRecord.entries.map((e) => e.text)).toEqual([
        'console-hit-1',
        'console-hit-2',
        'console-hit-3',
      ]);
      expect(consoleRecord.truncated).toBe(false);
      const networkRecord = JSON.parse(
        readFileSync(path.join(summary.runsDir!, 'capture-fail.network.json'), 'utf8'),
      ) as { entries: Array<{ method: string; url: string; status: number; mime: string }> };
      expect(networkRecord.entries[0]).toMatchObject({
        method: 'GET',
        url: 'http://x/api/data',
        status: 500,
        mime: 'application/json',
      });

      // attribution discriminator: late console frame dropped, late exception → run record
      expect(consoleRecord.entries.some((e) => e.text === 'late-frame-must-drop')).toBe(false);
      expect(summary.unattributedExceptions).toHaveLength(1);
      expect(summary.unattributedExceptions![0]).toMatchObject({
        message: 'Error: outside-window-crash',
        targetId: 'target-1',
        spec: 'capture-fail.flux-spec.ts',
      });
      expect(typeof summary.unattributedExceptions![0]!.stackDigest).toBe('string');

      // round-trip through run history
      const history = persistRunHistory({
        summary,
        baseUrl: 'http://127.0.0.1:59998',
        runId: summary.runId,
        runsDir: path.dirname(summary.runsDir!),
      });
      const record = readRunHistory(history.runId, runs);
      expect(record!.unattributedExceptions).toHaveLength(1);
      expect(record!.unattributedExceptions![0]).toMatchObject({
        targetId: 'target-1',
        spec: 'capture-fail.flux-spec.ts',
      });
      expect(record!.results[0]!.artifacts?.console).toBe('capture-fail.console.json');
    } finally {
      await run.close();
    }
  });
});

describe('WT11 network forensics (postData + headers + sensitive masking)', () => {
  it('maskSensitiveHeaders masks Authorization/Cookie/Proxy-Authorization/Set-Cookie with length evidence', () => {
    const { headers, masked } = maskSensitiveHeaders({
      Authorization: 'Bearer secret-token-123',
      'X-Trace-Id': 't-1',
      Cookie: 'a=1; b=2',
      'Proxy-Authorization': 'Basic abc',
      'Set-Cookie': 'sid=xyz',
      'content-type': 'application/json',
    });
    expect(headers).toEqual({
      Authorization: '<masked:23>',
      'X-Trace-Id': 't-1',
      Cookie: '<masked:8>',
      'Proxy-Authorization': '<masked:9>',
      'Set-Cookie': '<masked:7>',
      'content-type': 'application/json',
    });
    expect(masked.sort()).toEqual(['Authorization', 'Cookie', 'Proxy-Authorization', 'Set-Cookie']);
  });

  it('captures postData and headers end-to-end, masking sensitive names (window-open only)', async () => {
    const run = await startMockBrowser({
      injectInWindow: () => {
        run.mock.broadcast(
          'Network.requestWillBeSent',
          {
            requestId: 'req-1',
            request: {
              method: 'POST',
              url: 'http://x/api/submit',
              headers: {
                Authorization: 'Bearer secret-token-123',
                'Content-Type': 'application/json',
              },
              postData: JSON.stringify({ user: 'abc', pay: 'ok' }),
            },
          },
          SESSION,
        );
        run.mock.broadcast(
          'Network.requestWillBeSentExtraInformation',
          { requestId: 'req-1', headers: { cookie: 'a=1; b=2' } },
          SESSION,
        );
        run.mock.broadcast(
          'Network.responseReceivedExtraInformation',
          { requestId: 'req-1', headers: { 'set-cookie': 'sid=xyz' } },
          SESSION,
        );
        run.mock.broadcast(
          'Network.responseReceived',
          {
            requestId: 'req-1',
            response: {
              url: 'http://x/api/submit',
              status: 500,
              mimeType: 'application/json',
              headers: { 'content-length': '42' },
            },
            request: { method: 'POST' },
          },
          SESSION,
        );
        run.mock.broadcast(
          'Network.requestWillBeSent',
          {
            requestId: 'req-2',
            request: {
              method: 'POST',
              url: 'http://x/api/big',
              headers: {},
              postData: 'x'.repeat(NETWORK_BODY_CAP + 100),
            },
          },
          SESSION,
        );
        run.mock.broadcast(
          'Network.responseReceived',
          {
            requestId: 'req-2',
            response: { url: 'http://x/api/big', status: 200, mimeType: 'application/json' },
            request: { method: 'POST' },
          },
          SESSION,
        );
      },
    });
    const runs = runsDir();
    try {
      const spec = writeTempSpec('net-forensics-fail.flux-spec.ts', FAILING_SPEC);
      const summary = await runSpecs({
        specPaths: [spec],
        baseUrl: 'http://127.0.0.1:59998',
        screenshot: 'off',
        runsDir: runs,
        overrides: { browser: run.browser, skipHttpReady: true },
      });
      expect(summary.results[0]!.artifacts?.network).toBe('net-forensics-fail.network.json');
      const record = JSON.parse(
        readFileSync(path.join(summary.runsDir!, 'net-forensics-fail.network.json'), 'utf8'),
      ) as {
        entries: Array<{
          method: string;
          url: string;
          status: number;
          postData?: string;
          bodyTruncated?: boolean;
          requestHeaders?: Record<string, string>;
          responseHeaders?: Record<string, string>;
          maskedHeaders?: string[];
        }>;
      };
      const first = record.entries[0]!;
      expect(first).toMatchObject({
        method: 'POST',
        url: 'http://x/api/submit',
        status: 500,
        postData: '{"user":"abc","pay":"ok"}',
      });
      expect(first.bodyTruncated).toBeUndefined();
      expect(first.requestHeaders!.Authorization).toBe('<masked:23>');
      expect(first.requestHeaders!['Content-Type']).toBe('application/json');
      expect(first.requestHeaders!.cookie).toBe('<masked:8>');
      expect(first.responseHeaders!['set-cookie']).toBe('<masked:7>');
      expect(first.maskedHeaders!.sort()).toEqual(['Authorization', 'cookie', 'set-cookie']);
      const big = record.entries[1]!;
      expect(big.postData).toHaveLength(NETWORK_BODY_CAP);
      expect(big.bodyTruncated).toBe(true);
    } finally {
      await run.close();
    }
  });
});

describe('TR2 video keyframes', () => {
  it('startScreencast + ack + video.json when video enabled', async () => {
    const run = await startMockBrowser({
      injectInWindow: () => {
        for (let i = 1; i <= 3; i++) {
          run.mock.broadcast(
            'Page.screencastFrame',
            { data: Buffer.from(`jpeg-frame-${i}`).toString('base64'), sessionId: 'frame-sess' },
            SESSION,
          );
        }
      },
    });
    const runs = runsDir();
    try {
      const spec = writeTempSpec('video-fail.flux-spec.ts', FAILING_SPEC);
      const summary = await runSpecs({
        specPaths: [spec],
        baseUrl: 'http://127.0.0.1:59998',
        screenshot: 'off',
        video: true,
        runsDir: runs,
        overrides: { browser: run.browser, skipHttpReady: true },
      });

      const starts = run.mock.requests.filter((r) => r.method === 'Page.startScreencast');
      expect(starts).toHaveLength(1);
      expect(starts[0]!.params.everyNthFrame).toBe(4);
      const acks = run.mock.requests.filter((r) => r.method === 'Page.screencastFrameAck');
      expect(acks.length).toBe(3);
      expect(acks[0]!.params.sessionId).toBe('frame-sess');
      expect(summary.results[0]!.artifacts?.video).toBe('video-fail.video.json');
      const video = JSON.parse(
        readFileSync(path.join(summary.runsDir!, 'video-fail.video.json'), 'utf8'),
      ) as {
        mode: string;
        mime: string;
        frameCount: number;
        frames: Array<{ bytesBase64: string; at: number }>;
        truncated: boolean;
      };
      expect(video.mode).toBe('keyframes');
      expect(video.mime).toBe('image/jpeg');
      expect(video.frameCount).toBe(3);
      expect(video.truncated).toBe(false);
      expect(
        video.frames.map((f) => Buffer.from(f.bytesBase64, 'base64').toString('utf8')),
      ).toEqual(['jpeg-frame-1', 'jpeg-frame-2', 'jpeg-frame-3']);
      expect(
        video.frames[0]!.at <= video.frames[1]!.at && video.frames[1]!.at <= video.frames[2]!.at,
      ).toBe(true);
      expect(run.mock.requests.some((r) => r.method === 'Page.stopScreencast')).toBe(true);
    } finally {
      await run.close();
    }
  });

  it('video defaults off: zero startScreencast requests', async () => {
    const run = await startMockBrowser();
    try {
      const spec = writeTempSpec('novideo-fail.flux-spec.ts', FAILING_SPEC);
      const summary = await runSpecs({
        specPaths: [spec],
        baseUrl: 'http://127.0.0.1:59998',
        screenshot: 'off',
        runsDir: runsDir(),
        overrides: { browser: run.browser, skipHttpReady: true },
      });
      expect(run.mock.requests.some((r) => r.method === 'Page.startScreencast')).toBe(false);
      expect(summary.results[0]!.artifacts?.video).toBeUndefined();
    } finally {
      await run.close();
    }
  });
});

describe('WT3 frame disk chain (failure boundary + decode cap)', () => {
  const frameBase64 = (text: string) => Buffer.from(text).toString('base64');

  async function finalizeWith(
    frames: Array<{ bytesBase64: string; at: number }>,
    options: { failed: boolean; video: boolean },
  ) {
    const dir = mkdtempSync(path.join(tmpdir(), 'flux-wt3-frames-'));
    tempDirs.push(dir);
    const capture = createSpecCapture('wt3-demo.flux-spec.ts', dir);
    capture.frames.push(...frames);
    capture.frameBytes = frames.reduce((acc, frame) => acc + frame.bytesBase64.length, 0);
    const page = { screenshot: async () => Buffer.from('failure-png') };
    const result = await finalizeSpecCapture(capture, page, { screenshot: 'viewport', ...options });
    return { capture, result, dir };
  }

  it('failed + video: decodes frames to jpeg files, indexes them, and registers the failure-boundary frame', async () => {
    const { capture, result, dir } = await finalizeWith(
      [
        { bytesBase64: frameBase64('jpeg-a'), at: 2000 },
        { bytesBase64: frameBase64('jpeg-b'), at: 1000 },
      ],
      { failed: true, video: true },
    );
    expect(result.framesTruncated).toBe(false);
    expect(result.frameIndex.map((entry) => entry.kind)).toEqual([
      'screencast',
      'screencast',
      'failure-boundary',
    ]);
    expect(result.frameIndex.map((entry) => entry.file)).toEqual([
      'wt3-demo.frame-1.jpeg',
      'wt3-demo.frame-0.jpeg',
      'wt3-demo.failed.png',
    ]);
    expect(result.frameIndex.map((entry) => entry.at)).toEqual([
      1000,
      2000,
      result.frameIndex[2]!.at,
    ]);
    expect(capture.artifacts.frames).toEqual(['wt3-demo.frame-0.jpeg', 'wt3-demo.frame-1.jpeg']);
    expect(existsSync(path.join(dir, 'wt3-demo.frame-0.jpeg'))).toBe(true);
    expect(readFileSync(path.join(dir, 'wt3-demo.frame-0.jpeg'), 'utf8')).toBe('jpeg-a');
    expect(readFileSync(path.join(dir, 'wt3-demo.frame-1.jpeg'), 'utf8')).toBe('jpeg-b');
    expect(existsSync(path.join(dir, 'wt3-demo.failed.png'))).toBe(true);
  });

  it('degrades beyond the decode cap: files capped, framesTruncated honest', async () => {
    const frames = Array.from({ length: TRACE_FRAME_DECODE_CAP + 1 }, (_, i) => ({
      bytesBase64: frameBase64(`jpeg-${i}`),
      at: 1000 + i,
    }));
    const { capture, result } = await finalizeWith(frames, { failed: true, video: true });
    expect(result.framesTruncated).toBe(true);
    expect(capture.artifacts.frames).toHaveLength(TRACE_FRAME_DECODE_CAP);
    expect(result.frameIndex.filter((entry) => entry.kind === 'screencast')).toHaveLength(
      TRACE_FRAME_DECODE_CAP,
    );
  });

  it('passing spec: zero frame files and no failure-boundary frame (成功 spec 零采集口径)', async () => {
    const { capture, result } = await finalizeWith(
      [{ bytesBase64: frameBase64('jpeg-a'), at: 1000 }],
      { failed: false, video: true },
    );
    expect(result.frameIndex).toEqual([]);
    expect(result.framesTruncated).toBe(false);
    expect(capture.artifacts.frames).toBeUndefined();
    expect(capture.artifacts.screenshot).toBeUndefined();
  });
});
