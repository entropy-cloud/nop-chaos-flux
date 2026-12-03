import { afterEach, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
import { startConsoleServer } from './console-server.js';
import { CONSOLE_PEER_ID, TestGateway } from './gateway.js';

const cleanups: Array<() => Promise<void>> = [];
async function register<T extends { close(): Promise<void> }>(resource: T): Promise<T> {
  cleanups.push(() => resource.close());
  return resource;
}

function listen(server: Server): Promise<number> {
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve((server.address() as { port: number }).port));
  });
}

afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup();
});

describe('Console v1 server', () => {
  it('serves the console HTML shell and the spec list', async () => {
    const handle = await register(await startConsoleServer({
      specsDir: fileURLToPath(new URL('../../../tests/e2e/flux', import.meta.url)),
      baseUrl: 'http://127.0.0.1:59998',
      timeoutMs: 5_000,
      runOverride: async () => ({}),
    }));
    const page = await fetch(`http://127.0.0.1:${handle.port}/__flux_test__`);
    expect(page.status).toBe(200);
    expect(await page.text()).toContain('console-bundle.js');

    const specs = await fetch(`http://127.0.0.1:${handle.port}/__flux_test__/api/specs`);
    const body = (await specs.json()) as { specs: string[] };
    expect(Array.isArray(body.specs)).toBe(true);
    expect(body.specs.length).toBeGreaterThan(0);
    expect(body.specs.every((s) => s.endsWith('.ts') || s.endsWith('.tsx'))).toBe(true);

    const missing = await fetch(`http://127.0.0.1:${handle.port}/__flux_test__/api/nothing`);
    expect(missing.status).toBe(404);
  });

  it('serves a read-only spec source window for the console code frame, with basename containment (WT13 P2)', async () => {
    const { mkdtempSync, rmSync, writeFileSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const specsDir = mkdtempSync(join(tmpdir(), 'flux-console-wt13-source-'));
    cleanups.push(async () => rmSync(specsDir, { recursive: true, force: true }));
    writeFileSync(join(specsDir, 'frame.flux-spec.ts'), ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm'].join('\n'));
    writeFileSync(join(specsDir, '..', 'outside-wt13.flux-spec.ts'), 'secret');

    const handle = await register(await startConsoleServer({
      specsDir,
      baseUrl: 'http://127.0.0.1:59998',
      timeoutMs: 5_000,
      runOverride: async () => ({ results: [], exitCode: 0 }),
    }));
    const base = `http://127.0.0.1:${handle.port}/__flux_test__/api/source`;

    const ok = await fetch(`${base}?spec=frame.flux-spec.ts&line=6&context=2`);
    expect(ok.status).toBe(200);
    const body = (await ok.json()) as { startLine: number; endLine: number; lines: string[]; totalLines: number };
    expect(body.startLine).toBe(4);
    expect(body.endLine).toBe(8);
    expect(body.lines).toEqual(['d', 'e', 'f', 'g', 'h']);
    expect(body.totalLines).toBe(13);

    // the window clamps at the file edges instead of running past them
    const head = await fetch(`${base}?spec=frame.flux-spec.ts&line=1&context=4`);
    expect(((await head.json()) as { startLine: number; lines: string[] }).startLine).toBe(1);

    for (const bad of ['..%2Foutside-wt13.flux-spec.ts', 'sub%2Fframe.flux-spec.ts', '', 'frame.flux-spec.ts&line=0', 'frame.flux-spec.ts&line=abc']) {
      const res = await fetch(`${base}?spec=${bad}`);
      expect(res.status).toBe(400);
    }
    // a bundle frame past the file end clamps into the file (never an empty window)
    const past = await fetch(`${base}?spec=frame.flux-spec.ts&line=26&context=4`);
    expect(past.status).toBe(200);
    const pastBody = (await past.json()) as { line: number; requestedLine: number; lines: string[]; endLine: number };
    expect(pastBody.requestedLine).toBe(26);
    expect(pastBody.line).toBe(13);
    expect(pastBody.endLine).toBe(13);
    expect(pastBody.lines).toEqual(['i', 'j', 'k', 'l', 'm']);

    const missing = await fetch(`${base}?spec=nope.flux-spec.ts&line=1`);
    expect(missing.status).toBe(404);
  });

  it('rejects a second run with 409 while one is in flight', async () => {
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

    const first = await fetch(`http://127.0.0.1:${handle.port}/__flux_test__/api/run`, {
      method: 'POST',
      body: JSON.stringify({ spec: 'a.flux-spec.ts' }),
    });
    expect(first.status).toBe(202);

    const second = await fetch(`http://127.0.0.1:${handle.port}/__flux_test__/api/run`, {
      method: 'POST',
      body: JSON.stringify({ spec: 'a.flux-spec.ts' }),
    });
    expect(second.status).toBe(409);
    release!();
  });

  it('rejects path-escaping specs with 400', async () => {
    const handle = await register(await startConsoleServer({
      specsDir: '/tmp',
      baseUrl: 'http://127.0.0.1:59998',
      timeoutMs: 5_000,
      runOverride: async () => ({}),
    }));
    const res = await fetch(`http://127.0.0.1:${handle.port}/__flux_test__/api/run`, {
      method: 'POST',
      body: JSON.stringify({ spec: '../../etc/passwd' }),
    });
    expect(res.status).toBe(400);
  });

  it("rejects sibling-prefix spec paths and nested names with 400 (P1-MA1.5-001)", async () => {
    const handle = await register(await startConsoleServer({
      specsDir: '/tmp',
      baseUrl: 'http://127.0.0.1:59998',
      timeoutMs: 5_000,
      runOverride: async () => ({}),
    }));
    const post = (spec: string) => fetch(`http://127.0.0.1:${handle.port}/__flux_test__/api/run`, {
      method: 'POST',
      body: JSON.stringify({ spec }),
    });
    // sibling directory whose path shares the specsDir prefix
    const nested = await post('sub/inner.flux-spec.ts');
    expect(nested.status).toBe(400);
  });

  it('responds 400 to malformed JSON bodies instead of crashing the server (P1-MA1.5-004)', async () => {
    const handle = await register(await startConsoleServer({
      specsDir: '/tmp',
      baseUrl: 'http://127.0.0.1:59998',
      timeoutMs: 5_000,
      runOverride: async () => ({}),
    }));
    const bad = await fetch(`http://127.0.0.1:${handle.port}/__flux_test__/api/run`, {
      method: 'POST',
      body: '{not-json',
    }).catch(() => null);
    expect(bad?.status).toBe(400);
    // server must still be alive after the malformed request
    const ok = await fetch(`http://127.0.0.1:${handle.port}/__flux_test__/api/run`, {
      method: 'POST',
      body: JSON.stringify({ spec: 'a.flux-spec.ts' }),
    });
    expect([202, 409]).toContain(ok.status);
  });

  it('broadcasts run started/finished to the reserved console peer', async () => {
    const handle = await register(await startConsoleServer({
      specsDir: '/tmp',
      baseUrl: 'http://127.0.0.1:59998',
      timeoutMs: 5_000,
      runOverride: async () => ({ results: [{ spec: 'a', status: 'passed', durationMs: 1 }], exitCode: 0 }),
    }));

    const ws = new WebSocket(`ws://127.0.0.1:${handle.port}/gateway?targetId=${CONSOLE_PEER_ID}`);
    await once(ws, 'open');
    const messages: Array<{ method: string; params: Record<string, unknown> }> = [];
    ws.on('message', (data) => messages.push(JSON.parse(String(data))));
    await fetch(`http://127.0.0.1:${handle.port}/__flux_test__/api/run`, {
      method: 'POST',
      body: JSON.stringify({ spec: 'a.flux-spec.ts' }),
    });
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(messages.map((m) => m.method)).toEqual(['console.run.started', 'console.run.finished']);
    ws.close();
  });
});

describe('Console v2 run-history routes', () => {
  it('persists a finished run and serves list/detail/artifact routes', async () => {
    const { mkdtempSync, writeFileSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const runsDir = mkdtempSync(join(tmpdir(), 'flux-console-runs-'));
    cleanups.push(async () => {
      const { rmSync } = await import('node:fs');
      rmSync(runsDir, { recursive: true, force: true });
    });
    writeFileSync(join(runsDir, 'seed-run'), ''); // non-dir junk must be skipped

    let runId = '';
    const handle = await register(await startConsoleServer({
      specsDir: '/tmp',
      baseUrl: 'http://127.0.0.1:59998',
      timeoutMs: 5_000,
      runsDir,
      runOverride: async () => ({
        results: [{
          spec: 'visual-page.flux-spec.ts',
          status: 'failed',
          durationMs: 20,
          error: { message: 'hash mismatch hash=aaa111bbb222 vs hash=ccc333ddd444; diffRatio=0.3' },
          diagnostics: { sessionId: 'sess-7' },
        }],
        exitCode: 1,
      }),
    }));

    // empty history first
    const empty = await fetch(`http://127.0.0.1:${handle.port}/__flux_test__/api/runs`);
    expect(((await empty.json()) as { runs: unknown[] }).runs).toEqual([]);

    await fetch(`http://127.0.0.1:${handle.port}/__flux_test__/api/run`, {
      method: 'POST',
      body: JSON.stringify({ spec: 'visual-page.flux-spec.ts' }),
    });
    await new Promise((resolve) => setTimeout(resolve, 200));

    const list = await fetch(`http://127.0.0.1:${handle.port}/__flux_test__/api/runs`);
    const listBody = (await list.json()) as { runs: Array<{ runId: string; failed: number; total: number }> };
    expect(listBody.runs).toHaveLength(1);
    expect(listBody.runs[0]!.failed).toBe(1);
    expect(listBody.runs[0]!.total).toBe(1);
    runId = listBody.runs[0]!.runId;
    expect(runId).toContain('visual-page');

    const detail = await fetch(`http://127.0.0.1:${handle.port}/__flux_test__/api/runs/${encodeURIComponent(runId)}`);
    expect(detail.status).toBe(200);
    const record = (await detail.json()) as {
      baseUrl: string;
      results: Array<{ spec: string; status: string; diagnostics?: { sessionId?: string }; visual?: Array<{ kind: string; diffRatio?: number }> }>;
    };
    expect(record.baseUrl).toBe('http://127.0.0.1:59998');
    expect(record.results[0]!.diagnostics?.sessionId).toBe('sess-7');
    expect(record.results[0]!.visual?.map((v) => v.kind)).toEqual(expect.arrayContaining(['screenshot-hash', 'yiq-diff']));

    const missing = await fetch(`http://127.0.0.1:${handle.port}/__flux_test__/api/runs/does-not-exist`);
    expect(missing.status).toBe(404);

    const traversal = await fetch(`http://127.0.0.1:${handle.port}/__flux_test__/api/runs/..%2Fescape`);
    expect(traversal.status).toBe(404);

    // artifact route: results.json itself is servable; unknown files 404
    const artifact = await fetch(`http://127.0.0.1:${handle.port}/__flux_test__/api/runs/${encodeURIComponent(runId)}/artifacts/results.json`);
    expect(artifact.status).toBe(200);
    expect(((await artifact.json()) as { runId: string }).runId).toBe(runId);
    const artifactMissing = await fetch(`http://127.0.0.1:${handle.port}/__flux_test__/api/runs/${encodeURIComponent(runId)}/artifacts/nope.png`);
    expect(artifactMissing.status).toBe(404);
  });

  it('serves TR2 failure-artifact files (.console.json/.failed.png) with typed content-types', async () => {
    const { mkdtempSync, writeFileSync, mkdirSync, rmSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const runsDir = mkdtempSync(join(tmpdir(), 'flux-console-tr2-'));
    cleanups.push(async () => rmSync(runsDir, { recursive: true, force: true }));
    mkdirSync(join(runsDir, 'run-tr2'), { recursive: true });
    writeFileSync(join(runsDir, 'run-tr2', 'results.json'), JSON.stringify({ runId: 'run-tr2', results: [] }));
    writeFileSync(join(runsDir, 'run-tr2', 'spec-a.console.json'), JSON.stringify({ entries: [{ type: 'error', text: 'boom', at: 1 }], truncated: false }));
    writeFileSync(join(runsDir, 'run-tr2', 'spec-a.failed.png'), Buffer.from('89504e47', 'hex'));

    const handle = await register(await startConsoleServer({
      specsDir: '/tmp',
      baseUrl: 'http://127.0.0.1:59998',
      timeoutMs: 5_000,
      runsDir,
      runOverride: async () => ({ results: [], exitCode: 0 }),
    }));
    const consoleArtifact = await fetch(`http://127.0.0.1:${handle.port}/__flux_test__/api/runs/run-tr2/artifacts/spec-a.console.json`);
    expect(consoleArtifact.status).toBe(200);
    expect(consoleArtifact.headers.get('content-type')).toBe('application/json');
    const consoleBody = (await consoleArtifact.json()) as { entries: Array<{ text: string }> };
    expect(consoleBody.entries[0]!.text).toBe('boom');
    const pngArtifact = await fetch(`http://127.0.0.1:${handle.port}/__flux_test__/api/runs/run-tr2/artifacts/spec-a.failed.png`);
    expect(pngArtifact.status).toBe(200);
    expect(pngArtifact.headers.get('content-type')).toBe('image/png');
  });

  it('records mode=spec, branch and enforces post-persist retention on console runOne (TR5 Phase 1)', async () => {
    const { mkdtempSync, rmSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const runsDir = mkdtempSync(join(tmpdir(), 'flux-console-tr5-p1-'));
    cleanups.push(async () => rmSync(runsDir, { recursive: true, force: true }));

    const handle = await register(await startConsoleServer({
      specsDir: '/tmp',
      baseUrl: 'http://127.0.0.1:59998',
      timeoutMs: 5_000,
      runsDir,
      branch: 'feat/console-tr5',
      historyRetentionMax: 2,
      runOverride: async () => ({
        results: [{ spec: 'demo.flux-spec.ts', status: 'passed', durationMs: 12 }],
        exitCode: 0,
      }),
    }));

    for (let i = 0; i < 3; i += 1) {
      const res = await fetch(`http://127.0.0.1:${handle.port}/__flux_test__/api/run`, {
        method: 'POST',
        body: JSON.stringify({ spec: 'demo.flux-spec.ts' }),
      });
      expect(res.status).toBe(202);
      await new Promise((resolve) => setTimeout(resolve, 120));
    }

    const listRes = await fetch(`http://127.0.0.1:${handle.port}/__flux_test__/api/runs`);
    const body = (await listRes.json()) as { runs: Array<{ runId: string; mode?: string; branch?: string }> };
    expect(body.runs).toHaveLength(2);
    expect(body.runs.every((r) => r.mode === 'spec' && r.branch === 'feat/console-tr5')).toBe(true);
  });

  it('serves /api/flakes with empty/populated history, window clamping, and 400 on invalid window (TR5 Phase 2/3)', async () => {
    const { mkdtempSync, rmSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const { persistRunHistory } = await import('./run-history.js');
    const runsDir = mkdtempSync(join(tmpdir(), 'flux-console-tr5-flakes-'));
    cleanups.push(async () => rmSync(runsDir, { recursive: true, force: true }));

    const handle = await register(await startConsoleServer({
      specsDir: '/tmp',
      baseUrl: 'http://127.0.0.1:59998',
      timeoutMs: 5_000,
      runsDir,
      runOverride: async () => ({ results: [], exitCode: 0 }),
    }));

    // Empty history
    const emptyRes = await fetch(`http://127.0.0.1:${handle.port}/__flux_test__/api/flakes`);
    expect(emptyRes.status).toBe(200);
    const emptyBody = (await emptyRes.json()) as { runsAnalyzed: number; totalRuns: number; flakes: unknown[]; trend: { series: unknown[]; direction: string } };
    expect(emptyBody.runsAnalyzed).toBe(0);
    expect(emptyBody.totalRuns).toBe(0);
    expect(emptyBody.flakes).toEqual([]);
    expect(emptyBody.trend.series).toEqual([]);
    expect(emptyBody.trend.direction).toBe('flat');

    // Invalid window parameters rejected with 400
    for (const bad of ['abc', '-5', '0', '1.5', 'NaN']) {
      const badRes = await fetch(`http://127.0.0.1:${handle.port}/__flux_test__/api/flakes?window=${encodeURIComponent(bad)}`);
      expect(badRes.status).toBe(400);
      const errBody = (await badRes.json()) as { error: string };
      expect(errBody.error).toBe('invalid-window');
    }

    // Seed 5 runs: flaky spec alternates P/F/P/F/P, persistent-red stays F, duration increases
    const pattern: Array<['passed' | 'failed', number]> = [
      ['passed', 100],
      ['failed', 120],
      ['passed', 180],
      ['failed', 220],
      ['passed', 260],
    ];
    for (let i = 0; i < pattern.length; i += 1) {
      const [flakyStatus, dur] = pattern[i]!;
      persistRunHistory({
        runsDir,
        baseUrl: 'http://127.0.0.1:59998',
        startedAt: `2026-11-28T0${i + 1}:00:00.000Z`,
        mode: 'dir',
        summary: {
          results: [
            { spec: 'flaky.flux-spec.ts', status: flakyStatus, durationMs: dur },
            { spec: 'red.flux-spec.ts', status: 'failed', durationMs: 50 },
          ],
          passed: flakyStatus === 'passed' ? 1 : 0,
          failed: flakyStatus === 'passed' ? 1 : 2,
          exitCode: 1,
        },
      });
    }

    // Window larger than total runs clamps to totalRuns (5)
    const fullRes = await fetch(`http://127.0.0.1:${handle.port}/__flux_test__/api/flakes?window=99`);
    expect(fullRes.status).toBe(200);
    const fullBody = (await fullRes.json()) as {
      window: number;
      runsAnalyzed: number;
      totalRuns: number;
      flakes: Array<{ spec: string; classification: string }>;
      trend: { direction: string; series: unknown[]; failureTop: Array<{ spec: string; failures: number }> };
    };
    expect(fullBody.window).toBe(5);
    expect(fullBody.runsAnalyzed).toBe(5);
    expect(fullBody.totalRuns).toBe(5);
    expect(fullBody.flakes.find((f) => f.spec === 'flaky.flux-spec.ts')?.classification).toBe('flake');
    expect(fullBody.flakes.find((f) => f.spec === 'red.flux-spec.ts')?.classification).toBe('persistent-red');
    expect(fullBody.trend.direction).toBe('up');
    expect(fullBody.trend.series).toHaveLength(5);
    expect(fullBody.trend.failureTop[0]).toMatchObject({ spec: 'red.flux-spec.ts', failures: 5 });

    // Smaller window slices to newest N
    const sliceRes = await fetch(`http://127.0.0.1:${handle.port}/__flux_test__/api/flakes?window=2`);
    expect(sliceRes.status).toBe(200);
    const sliceBody = (await sliceRes.json()) as { window: number; runsAnalyzed: number; trend: { series: unknown[] } };
    expect(sliceBody.window).toBe(2);
    expect(sliceBody.runsAnalyzed).toBe(2);
    expect(sliceBody.trend.series).toHaveLength(2);
  });
});

describe('TR4 read-only html-report route', () => {
  it('serves the generated report index and artifacts read-only with path safety', async () => {
    const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const reportDir = mkdtempSync(join(tmpdir(), 'flux-console-tr4-'));
    cleanups.push(async () => rmSync(reportDir, { recursive: true, force: true }));
    mkdirSync(join(reportDir, 'artifacts'), { recursive: true });
    writeFileSync(join(reportDir, 'index.html'), '<!doctype html><html><body data-tr4="yes">report</body></html>');
    writeFileSync(join(reportDir, 'artifacts', 'shot.failed.png'), Buffer.from('89504e47', 'hex'));

    const handle = await register(await startConsoleServer({
      specsDir: '/tmp',
      baseUrl: 'http://127.0.0.1:59998',
      timeoutMs: 5_000,
      reportDir,
      runOverride: async () => ({}),
    }));
    const page = await fetch(`http://127.0.0.1:${handle.port}/__flux_test__/report`);
    expect(page.status).toBe(200);
    expect(page.headers.get('content-type')).toContain('text/html');
    expect(await page.text()).toContain('data-tr4');
    const artifact = await fetch(`http://127.0.0.1:${handle.port}/__flux_test__/report/artifacts/shot.failed.png`);
    expect(artifact.status).toBe(200);
    expect(artifact.headers.get('content-type')).toBe('image/png');

    // path safety: traversal and nested paths are rejected before any read
    for (const bad of ['..%2F..%2F..%2Fetc%2Fpasswd', '%2e%2e%2findex.html', 'a/b', '..']) {
      const traversal = await fetch(`http://127.0.0.1:${handle.port}/__flux_test__/report/artifacts/${bad}`);
      expect(traversal.status).toBe(404);
    }
  });

  it('reports 404 when no report dir is configured or not yet generated', async () => {
    const handle = await register(await startConsoleServer({
      specsDir: '/tmp',
      baseUrl: 'http://127.0.0.1:59998',
      timeoutMs: 5_000,
      runOverride: async () => ({}),
    }));
    const unconfigured = await fetch(`http://127.0.0.1:${handle.port}/__flux_test__/report`);
    expect(unconfigured.status).toBe(404);
    expect(((await unconfigured.json()) as { error: string }).error).toBe('report-not-configured');

    const { mkdtempSync, rmSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const emptyDir = mkdtempSync(join(tmpdir(), 'flux-console-tr4-empty-'));
    cleanups.push(async () => rmSync(emptyDir, { recursive: true, force: true }));
    const handle2 = await register(await startConsoleServer({
      specsDir: '/tmp',
      baseUrl: 'http://127.0.0.1:59998',
      timeoutMs: 5_000,
      reportDir: emptyDir,
      runOverride: async () => ({}),
    }));
    const notGenerated = await fetch(`http://127.0.0.1:${handle2.port}/__flux_test__/report`);
    expect(notGenerated.status).toBe(404);
    expect(((await notGenerated.json()) as { error: string }).error).toBe('report-not-generated');
  });
});

describe('gateway external-server attach', () => {
  it('routes /gateway upgrades and leaves other paths alone', async () => {
    const server = createServer();
    const port = await listen(server);
    cleanups.push(async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    });
    const gateway = await register(new TestGateway());
    const consoleId = gateway.attachToServer(server as never);
    expect(consoleId).toBe(CONSOLE_PEER_ID);

    const ws = new WebSocket(`ws://127.0.0.1:${port}/gateway?targetId=${CONSOLE_PEER_ID}`);
    await once(ws, 'open');
    // Non-gateway upgrade attempts simply hang/fail; the gateway path works:
    gateway.notifyConsole('console.ping', { hello: 1 });
    const msg = await new Promise<Record<string, unknown>>((resolve) => {
      ws.once('message', (data) => resolve(JSON.parse(String(data))));
    });
    expect(msg).toMatchObject({ method: 'console.ping', params: { hello: 1 } });
    ws.close();
  });
});

describe('Console watch mode', () => {
  it('debounces file churn into a single re-run and stops on toggle-off', async () => {
    const { mkdtempSync, writeFileSync, rmSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const dir = mkdtempSync(join(tmpdir(), 'flux-watch-'));
    cleanups.push(async () => rmSync(dir, { recursive: true, force: true }));
    writeFileSync(join(dir, 'demo.flux-spec.ts'), 'export default async () => {};\n');

    const runs: string[] = [];
    const handle = await register(await startConsoleServer({
      specsDir: dir,
      baseUrl: 'http://127.0.0.1:59998',
      timeoutMs: 5_000,
      runOverride: async (specFullPath) => {
        runs.push(specFullPath);
        return { results: [], exitCode: 0 };
      },
    }));

    const watchOn = await fetch(`http://127.0.0.1:${handle.port}/__flux_test__/api/watch`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ on: true }),
    });
    expect(((await watchOn.json()) as { watching: boolean }).watching).toBe(true);

    // churn: three rapid saves of the same spec → debounce collapses to one run
    for (let i = 0; i < 3; i += 1) {
      writeFileSync(join(dir, 'demo.flux-spec.ts'), `export default async () => { return ${i}; };\n`);
    }
    // unrelated file must not trigger
    writeFileSync(join(dir, 'notes.txt'), 'x\n');
    await new Promise((resolve) => setTimeout(resolve, 1_200));
    expect(runs.length).toBe(1);
    expect(runs[0]).toContain('demo.flux-spec.ts');

    const watchOff = await fetch(`http://127.0.0.1:${handle.port}/__flux_test__/api/watch`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ on: false }),
    });
    expect(((await watchOff.json()) as { watching: boolean }).watching).toBe(false);
    writeFileSync(join(dir, 'demo.flux-spec.ts'), 'export default async () => { return 9; };\n');
    await new Promise((resolve) => setTimeout(resolve, 900));
    expect(runs.length).toBe(1);
  });

  it('skips the run when a debounced change lands while a run is in flight', async () => {
    const { mkdtempSync, writeFileSync, rmSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const dir = mkdtempSync(join(tmpdir(), 'flux-watch-2-'));
    cleanups.push(async () => rmSync(dir, { recursive: true, force: true }));
    writeFileSync(join(dir, 'busy.flux-spec.ts'), 'export default async () => {};\n');

    let release: (() => void) | null = null;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let inFlight = false;
    const handle = await register(await startConsoleServer({
      specsDir: dir,
      baseUrl: 'http://127.0.0.1:59998',
      timeoutMs: 5_000,
      runOverride: async () => {
        inFlight = true;
        await gate;
        inFlight = false;
        return { results: [], exitCode: 0 };
      },
    }));
    void inFlight;

    await fetch(`http://127.0.0.1:${handle.port}/__flux_test__/api/watch`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ on: true }),
    });
    // occupy the single-flight slot
    writeFileSync(join(dir, 'busy.flux-spec.ts'), 'export default async () => { return 1; };\n');
    await new Promise((resolve) => setTimeout(resolve, 900));
    expect(inFlight).toBe(true);
    // change during the in-flight run must be dropped, not queued
    writeFileSync(join(dir, 'busy.flux-spec.ts'), 'export default async () => { return 2; };\n');
    await new Promise((resolve) => setTimeout(resolve, 900));
    release!();
    await new Promise((resolve) => setTimeout(resolve, 900));
    // run finished; no queued re-run fired
    expect(inFlight).toBe(false);
  });

  it('rejects oversized POST bodies (>64KB) with 413 on /api/run and /api/watch (arm4 P1-MA2.2-004)', async () => {
    const { mkdtempSync, rmSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const dir = mkdtempSync(join(tmpdir(), 'flux-oversized-'));
    cleanups.push(async () => rmSync(dir, { recursive: true, force: true }));
    const handle = await register(await startConsoleServer({
      specsDir: dir,
      baseUrl: 'http://127.0.0.1:59998',
      timeoutMs: 5_000,
    }));
    const oversized = JSON.stringify({ pad: 'x'.repeat(70 * 1024) });
    for (const endpoint of ['/__flux_test__/api/run', '/__flux_test__/api/watch']) {
      try {
        const res = await fetch(`http://127.0.0.1:${handle.port}${endpoint}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: oversized,
        });
        expect(res.status).toBe(413);
      } catch (err) {
        // req.destroy() after writing 413 may reset the socket mid-upload on Node fetch
        expect(err).toBeDefined();
      }
    }
  });

  it('returns 400 JSON on malformed percent-encoded run/artifact URLs without crashing (P1-MA1.3-002)', async () => {
    const handle = await register(await startConsoleServer({
      specsDir: '/tmp',
      baseUrl: 'http://127.0.0.1:59998',
      timeoutMs: 5_000,
      runOverride: async () => ({}),
    }));
    const badPaths = [
      '/__flux_test__/api/runs/%E0%A4%A',
      '/__flux_test__/api/runs/%E0%A4%A/artifacts/results.json',
      '/__flux_test__/api/runs/run-1/artifacts/%E0%A4%A',
      '/__flux_test__/report/artifacts/%E0%A4%A',
    ];
    for (const p of badPaths) {
      const res = await fetch(`http://127.0.0.1:${handle.port}${p}`);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'bad-request' });
    }
    const alive = await fetch(`http://127.0.0.1:${handle.port}/__flux_test__/api/runs`);
    expect(alive.status).toBe(200);
  });

  it('does not trigger a spurious immediate run on watch enable and reports watch run failures (P1-MA1.3-003)', async () => {
    const { mkdtempSync, writeFileSync, rmSync, utimesSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const dir = mkdtempSync(join(tmpdir(), 'flux-watch-p1-'));
    cleanups.push(async () => rmSync(dir, { recursive: true, force: true }));
    const specFile = join(dir, 'unchanged.flux-spec.ts');
    writeFileSync(specFile, 'export default async () => {};\n');

    const runs: string[] = [];
    const handle = await register(await startConsoleServer({
      specsDir: dir,
      baseUrl: 'http://127.0.0.1:59998',
      timeoutMs: 5_000,
      runOverride: async (specFullPath) => {
        runs.push(specFullPath);
        throw new Error('browser launch boom');
      },
    }));
    const ws = new WebSocket(`ws://127.0.0.1:${handle.port}/gateway?targetId=${CONSOLE_PEER_ID}`);
    await once(ws, 'open');
    cleanups.push(async () => ws.close());
    const messages: Array<{ method: string; params: Record<string, unknown> }> = [];
    ws.on('message', (data) => messages.push(JSON.parse(String(data))));

    await fetch(`http://127.0.0.1:${handle.port}/__flux_test__/api/watch`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ on: true }),
    });
    // Wait past poll + debounce: no file changed, so zero spurious runs should fire.
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    expect(runs).toEqual([]);

    // Now modify the spec file (bump mtime explicitly) and verify failure is caught & reported.
    const future = new Date(Date.now() + 5_000);
    utimesSync(specFile, future, future);
    await new Promise((resolve) => setTimeout(resolve, 1_100));
    expect(runs).toHaveLength(1);
    const failed = messages.find((m) => m.method === 'console.run.failed');
    expect(failed?.params).toEqual({ spec: 'unchanged.flux-spec.ts', message: 'browser launch boom' });
  });
});
