import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BrowserHandle, PageHandle } from './launcher.js';
import { runSpecs } from './runner.js';

const tempDirs: string[] = [];
afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function writeTempSpec(name: string, code: string): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'flux-wt3-'));
  tempDirs.push(dir);
  const file = path.join(dir, name);
  writeFileSync(file, code);
  return file;
}

interface KernelFakeOptions {
  recorder: boolean;
  sessionId?: string;
  /** WT3: full DevSession handed back by the capture expression. */
  session?: unknown;
  specError?: string;
}

/** WT3 fake: in-page kernel face whose evaluate surface dispatches on the expression the runner injects. */
function kernelFakeBrowser(options: KernelFakeOptions): BrowserHandle {
  return {
    wsEndpoint: 'ws://mock',
    client: {} as BrowserHandle['client'],
    newPage: async (): Promise<PageHandle> => ({
      targetId: 't-1',
      sessionId: 's-1',
      evaluate: async <T,>(expression: string): Promise<T> => {
        if (expression.includes('installFt')) return { attached: true } as T;
        if (expression.includes('__FLUX_TEST_GATEWAY_PORT__')) return true as T;
        if (expression.includes('startRecording')) return (options.recorder ? true : false) as T;
        if (expression.includes('collectDiagnosticBundle')) {
          if (!options.recorder) return { replay: null } as T;
          return {
            replay: { steps: 3, divergences: [], bundle: { keyframes: 0, cdpFrames: 0, degraded: 0 } },
            ...(options.session !== undefined ? { session: options.session } : {}),
          } as T;
        }
        if (expression.includes('stopRecording') && expression.includes('stopped')) return { stopped: true } as T;
        if (expression.includes('.sessionId')) return (options.sessionId ?? (options.recorder ? 'sess-1' : '')) as T;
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
    }),
    close: async () => {},
  };
}

const tracedSession = {
  version: 1,
  meta: { startedAt: 1000, endedAt: 2000 },
  clock: { origin: 1000, events: [] },
  inputs: [{ seq: 1, at: 10, type: 'click' }],
  envFrames: [],
  checkpoints: [{ step: 5, epoch: 2, revisions: {}, pathHashes: { 'page::form.total': 'abc' } }],
  logs: [],
  eventAnchors: [
    { seq: 1, at: 12, kind: 'action', summary: 'action:start', kernelEventId: 1, nodeId: 'btn-1' },
    { seq: 2, at: 40, kind: 'state', summary: 'state:write', kernelEventId: 2 },
  ],
};

describe('runSpecs WT3 trace session payload', () => {
  it('failed spec persists the trace session payload into the run dir and registers it as an artifact', async () => {
    const spec = writeTempSpec('trace-fail.flux-spec.ts', 'export default async () => { throw new Error("boom"); }');
    const fake = kernelFakeBrowser({ recorder: true, specError: 'boom', session: tracedSession });
    const summary = await runSpecs({
      specPaths: [spec],
      baseUrl: 'http://127.0.0.1:59998',
      runsDir: mkdtempSync(path.join(tmpdir(), 'flux-wt3-runner-')),
      overrides: { browser: fake, skipHttpReady: true },
    });
    tempDirs.push(summary.runsDir!);
    const result = summary.results[0]!;
    expect(result.status).toBe('failed');
    expect(result.artifacts?.session).toBe('trace-fail.session.json');
    const payload = JSON.parse(readFileSync(path.join(summary.runsDir!, 'trace-fail.session.json'), 'utf8')) as {
      version: number;
      redaction: string;
      session: { anchors: unknown[]; checkpoints: unknown[]; clock: { origin?: number }; truncated?: boolean };
      frames: Array<{ file: string; kind: string }>;
      framesTruncated?: boolean;
    };
    expect(payload.version).toBe(1);
    expect(payload.redaction).toContain('redactData');
    expect(payload.session.anchors).toHaveLength(2);
    expect(payload.session.checkpoints).toHaveLength(1);
    expect(payload.session.clock.origin).toBe(1000);
    expect(payload.session.truncated).toBeUndefined();
    // no screencast (no CDP in the fake) but the failure-boundary frame is registered
    expect(payload.frames).toHaveLength(1);
    expect(payload.frames[0]).toMatchObject({ file: 'trace-fail.failed.png', kind: 'failure-boundary' });
    expect(payload.framesTruncated).toBeUndefined();
  });

  it('caps oversized sessions with the truncated marker (截断判别)', async () => {
    const spec = writeTempSpec('trace-truncated.flux-spec.ts', 'export default async () => { throw new Error("boom"); }');
    const bigSession = { ...tracedSession, eventAnchors: Array.from({ length: 1001 }, (_, i) => ({ seq: i + 1, at: i, kind: 'action', summary: 'e', kernelEventId: i + 1 })) };
    const fake = kernelFakeBrowser({ recorder: true, specError: 'boom', session: bigSession });
    const summary = await runSpecs({
      specPaths: [spec],
      baseUrl: 'http://127.0.0.1:59998',
      runsDir: mkdtempSync(path.join(tmpdir(), 'flux-wt3-runner-')),
      overrides: { browser: fake, skipHttpReady: true },
    });
    tempDirs.push(summary.runsDir!);
    const payload = JSON.parse(readFileSync(path.join(summary.runsDir!, 'trace-truncated.session.json'), 'utf8')) as {
      session: { anchors: unknown[]; truncated?: boolean };
    };
    expect(payload.session.truncated).toBe(true);
    expect(payload.session.anchors).toHaveLength(1000);
  });

  it('passing spec persists zero trace artifacts (成功 spec 零采集口径)', async () => {
    const spec = writeTempSpec('trace-pass.flux-spec.ts', 'export default async () => {}');
    const fake = kernelFakeBrowser({ recorder: true, session: tracedSession });
    const summary = await runSpecs({
      specPaths: [spec],
      baseUrl: 'http://127.0.0.1:59998',
      runsDir: mkdtempSync(path.join(tmpdir(), 'flux-wt3-runner-')),
      overrides: { browser: fake, skipHttpReady: true },
    });
    tempDirs.push(summary.runsDir!);
    expect(summary.results[0]!.artifacts?.session).toBeUndefined();
    expect(existsSync(path.join(summary.runsDir!, 'trace-pass.session.json'))).toBe(false);
  });

  it('no-recorder spec stays compatible: no session artifact, no crash (兼容判别)', async () => {
    const spec = writeTempSpec('trace-noface.flux-spec.ts', 'export default async () => { throw new Error("boom"); }');
    const fake = kernelFakeBrowser({ recorder: false, specError: 'boom', sessionId: '' });
    const summary = await runSpecs({
      specPaths: [spec],
      baseUrl: 'http://127.0.0.1:59998',
      runsDir: mkdtempSync(path.join(tmpdir(), 'flux-wt3-runner-')),
      overrides: { browser: fake, skipHttpReady: true },
    });
    tempDirs.push(summary.runsDir!);
    // only the failure screenshot lands (no recorder face → no session artifact)
    expect(summary.results[0]!.artifacts).toEqual({ screenshot: 'trace-noface.failed.png' });
    expect(existsSync(path.join(summary.runsDir!, 'trace-noface.session.json'))).toBe(false);
  });
});
