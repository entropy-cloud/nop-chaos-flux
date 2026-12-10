import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { fileURLToPath } from 'node:url';
import { resolveReporters } from './index.js';
import { buildCodeFrame, buildViewerReport, createHtmlReporter, sanitizeEmbeddedJson } from './html.js';
import { computeFlakeStats, computeTrend } from '../flake-stats.js';
import type { RunSummary, SpecResult, TestRecord } from '../runner.js';

function testWith(overrides: Partial<TestRecord>): TestRecord {
  return { title: 'case', status: 'passed', durationMs: 5, assertions: [], ...overrides };
}

function resultWith(overrides: Partial<SpecResult>): SpecResult {
  return { spec: 'a.flux-spec.ts', status: 'passed', durationMs: 12, ...overrides };
}

function fixtureSummary(results: SpecResult[], runsDir?: string): RunSummary {
  const failed = results.filter((r) => r.status === 'failed' || r.status === 'timeout').length;
  return {
    results,
    passed: results.length - failed,
    failed,
    exitCode: failed > 0 ? 1 : 0,
    runId: '2026-11-29-tr4-fixture',
    ...(runsDir ? { runsDir } : {}),
  };
}

describe('html reporter (TR4)', () => {
  it('is a builtin name and requires an output dir argument', () => {
    expect(resolveReporters('html=./flux-report')[0]!.name).toBe('html');
    expect(() => resolveReporters('html')).toThrow(/requires an output dir/);
  });

  it('emits an index.html with the embedded report JSON, four-level data and artifact copies', () => {
    const tmp = mkdtempSync(path.join(os.tmpdir(), 'flux-tr4-html-'));
    try {
      const runDir = path.join(tmp, 'run');
      mkdirSync(runDir, { recursive: true });
      const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
      writeFileSync(path.join(runDir, 'alpha.failed.png'), png);
      writeFileSync(
        path.join(runDir, 'alpha.console.json'),
        JSON.stringify({ entries: [{ type: 'error', text: 'page crashed', at: 1 }], truncated: false }),
      );
      writeFileSync(
        path.join(runDir, 'alpha.network.json'),
        JSON.stringify({ entries: Array.from({ length: 301 }, (_, i) => ({ method: 'GET', url: `u${i}`, status: 200, mime: 'text/html' })), truncated: true }),
      );
      const reportDir = path.join(tmp, 'flux-report');
      const summary = fixtureSummary(
        [
          resultWith({
            spec: 'alpha.flux-spec.ts',
            status: 'failed',
            durationMs: 42,
            error: { message: 'broken </script> escape probe', stack: 'Error: broken at alpha.flux-spec.ts:7:3' },
            assertions: { passed: 3, failed: 1 },
            artifacts: { screenshot: 'alpha.failed.png', console: 'alpha.console.json', network: 'alpha.network.json', video: 'alpha.missing.json' },
            tests: [
              testWith({
                title: 'submits the form',
                status: 'failed',
                durationMs: 8,
                error: { message: 'broken </script> escape probe' },
                assertions: [{ channel: 'expect', assertion: 'expect.text', passed: false, expected: 'ok', actual: 'nope' }],
                commands: [{ id: 1, kind: 'click', summary: 'button', children: [{ id: 2, parentId: 1, kind: 'assert', summary: 'text', children: [] }] }],
              }),
            ],
          }),
          resultWith({ spec: 'beta.flux-spec.ts', status: 'passed', durationMs: 7 }),
        ],
        runDir,
      );
      const reporter = createHtmlReporter({ dir: reportDir, specsDir: tmp });
      const output = reporter.report(summary);
      expect(output.stdout).toContain('html report');

      const html = readFileSync(path.join(reportDir, 'index.html'), 'utf8');
      expect(html).toContain('window.__FLUX_REPORT__');
      expect(html).toContain('alpha.flux-spec.ts');
      expect(html).toContain('submits the form');
      expect(html).toContain('expect.text');
      expect(html).toContain('data-testid="filter-failed"');
      // JSON escape discriminator: the raw sequence must never survive into the script block
      expect(html).not.toContain('</script> escape probe');
      expect(sanitizeEmbeddedJson('<</script>')).not.toContain('</script>');
      // inline compiled CSS present (tailwind utilities emitted for viewer classes)
      expect(html).toContain('.cursor-pointer');

      // artifacts: present files copied, missing ones honestly listed, never fabricated
      expect(readFileSync(path.join(reportDir, 'artifacts', 'alpha.failed.png'))).toEqual(png);
      expect(readFileSync(path.join(reportDir, 'artifacts', 'alpha.console.json'), 'utf8')).toContain('page crashed');
      expect(existsSync(path.join(reportDir, 'artifacts', 'alpha.missing.json'))).toBe(false);
      const parsed = JSON.parse(html.match(/window\.__FLUX_REPORT__ = ([\s\S]*?);<\/script>/)![1]!) as {
        specs: Array<{ missingArtifacts: string[]; networkTruncated?: boolean; network: unknown[]; console: unknown[] }>;
      };
      expect(parsed.specs[0]!.missingArtifacts).toEqual(['alpha.missing.json']);
      expect(parsed.specs[0]!.networkTruncated).toBe(true);
      expect(parsed.specs[0]!.network).toHaveLength(300);
      expect(parsed.specs[0]!.console).toHaveLength(1);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('maps the error stack back to a best-effort code frame from the spec source', () => {
    const tmp = mkdtempSync(path.join(os.tmpdir(), 'flux-tr4-frame-'));
    try {
      writeFileSync(path.join(tmp, 'alpha.flux-spec.ts'), 'line1\nline2\nline3\nconst x = boom();\nline5\n');
      const frame = buildCodeFrame('alpha.flux-spec.ts', { message: 'boom', stack: 'Error: boom\n    at alpha.flux-spec.ts:4:11' }, tmp);
      expect(frame).toBeDefined();
      expect(frame!.errorLine).toBe(4);
      expect(frame!.source).toContain('const x = boom();');
      expect(frame!.disclaimer).toContain('偏移');
      // unknown spec source → no frame, no fabrication
      expect(buildCodeFrame('ghost.flux-spec.ts', { message: 'x', stack: 'at ghost.flux-spec.ts:1:1' }, tmp)).toBeUndefined();
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('retains the local HTML and screenshot but never packages raw artifacts into a ZIP', () => {
    const tmp = mkdtempSync(path.join(os.tmpdir(), 'flux-tr4-zip-'));
    try {
      const runDir = path.join(tmp, 'run');
      mkdirSync(runDir, { recursive: true });
      writeFileSync(path.join(runDir, 'shot.png'), Buffer.from([0x89, 0x50]));
      const reportDir = path.join(tmp, 'flux-report');
      const summary = fixtureSummary(
        [resultWith({ spec: 'alpha.flux-spec.ts', status: 'failed', artifacts: { screenshot: 'shot.png' } })],
        runDir,
      );
      createHtmlReporter({ dir: reportDir }).report(summary);
      const zipPath = `${reportDir}.zip`;
      expect(existsSync(zipPath)).toBe(false);
      expect(readFileSync(path.join(reportDir, 'artifacts', 'shot.png'))).toEqual(Buffer.from([0x89, 0x50]));
      expect(existsSync(path.join(reportDir, 'index.html'))).toBe(true);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('escapes HTML metacharacters in report.runId inside <title> (P1-MA1.3-001)', () => {
    const tmp = mkdtempSync(path.join(os.tmpdir(), 'flux-p1-title-xss-'));
    try {
      const reportDir = path.join(tmp, 'flux-report');
      const maliciousRunId = `run-1</title><script>alert("xss&'1'")</script>`;
      const summary: RunSummary = {
        ...fixtureSummary([resultWith({ spec: 'alpha.flux-spec.ts', status: 'passed', durationMs: 5 })]),
        runId: maliciousRunId,
      };
      createHtmlReporter({ dir: reportDir }).report(summary);
      const html = readFileSync(path.join(reportDir, 'index.html'), 'utf8');
      const titleMatch = html.match(/<title>([\s\S]*?)<\/title>/);
      expect(titleMatch).not.toBeNull();
      expect(titleMatch![1]).toBe(
        'Flux Test Report — run-1&lt;/title&gt;&lt;script&gt;alert(&quot;xss&amp;&#39;1&#39;&quot;)&lt;/script&gt;',
      );
      expect(html).not.toContain('</title><script>alert(');
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('TR4 performance budgets', () => {
  it('generates a 250-spec report within 5s and keeps index.html under 5MB', () => {
    const tmp = mkdtempSync(path.join(os.tmpdir(), 'flux-tr4-perf-'));
    try {
      const results: SpecResult[] = Array.from({ length: 250 }, (_, i) =>
        resultWith({
          spec: `perf-${i}.flux-spec.ts`,
          status: i % 25 === 0 ? 'failed' : 'passed',
          durationMs: 100 + i,
          assertions: { passed: 10, failed: i % 25 === 0 ? 1 : 0 },
          tests: Array.from({ length: 5 }, (_, j) =>
            testWith({
              title: `case-${j}`,
              status: i % 25 === 0 && j === 0 ? 'failed' : 'passed',
              durationMs: 20,
              error: i % 25 === 0 && j === 0 ? { message: `boom ${i}`, stack: `Error at perf-${i}.flux-spec.ts:3:1` } : undefined,
              commands: [{ id: 1, kind: 'click', summary: 'button', children: [] }],
            }),
          ),
        }),
      );
      const reportDir = path.join(tmp, 'flux-report');
      const started = Date.now();
      createHtmlReporter({ dir: reportDir, distDir: fileURLToPath(new URL('../../dist', import.meta.url)) }).report(fixtureSummary(results));
      const elapsedMs = Date.now() - started;
      expect(elapsedMs).toBeLessThanOrEqual(5_000);
      const indexBytes = readFileSync(path.join(reportDir, 'index.html')).length;
      expect(indexBytes).toBeLessThanOrEqual(5 * 1024 * 1024);
      expect(reportDir).toBeDefined();
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('buildViewerReport projection', () => {
  it('projects the TR1/TR2 fields into the viewer model', () => {
    const report = buildViewerReport(
      fixtureSummary([
        resultWith({
          spec: 'delta-must-fail.flux-spec.ts',
          status: 'expected-failure',
          durationMs: 9,
          assertions: { passed: 2, failed: 0 },
          tests: [testWith({ title: 't', assertions: [{ channel: 'expectWeb', assertion: 'expectWeb.text', passed: true }] })],
        }),
      ]),
      { now: () => new Date('2026-11-29T00:00:00Z') },
    );
    expect(report.generatedAt).toBe('2026-11-29T00:00:00.000Z');
    expect(report.total).toBe(1);
    expect(report.specs[0]!.tags).toEqual(['expected-fail']);
    expect(report.specs[0]!.tests[0]!.assertions[0]!.channel).toBe('expectWeb');
    expect(report.specs[0]!.tests[0]!.commands).toEqual([]);
    expect(report.history).toBeUndefined();
  });

  it('keeps uninjected html output byte-identical (no flaky tag, disabled flaky button, no History tab) (TR5)', () => {
    const tmp = mkdtempSync(path.join(os.tmpdir(), 'flux-tr5-byte-id-'));
    try {
      const summary = fixtureSummary([
        resultWith({ spec: 'alpha.flux-spec.ts', status: 'passed', durationMs: 10 }),
        resultWith({ spec: 'beta.flux-spec.ts', status: 'failed', durationMs: 25, error: { message: 'boom' } }),
      ]);
      const fixedNow = () => new Date('2026-11-29T00:00:00.000Z');
      const dirA = path.join(tmp, 'rep-a');
      const dirB = path.join(tmp, 'rep-b');
      createHtmlReporter({ dir: dirA, now: fixedNow }).report(summary);
      createHtmlReporter({ dir: dirB, now: fixedNow }).report(summary);

      const htmlA = readFileSync(path.join(dirA, 'index.html'), 'utf8');
      const htmlB = readFileSync(path.join(dirB, 'index.html'), 'utf8');
      expect(htmlA).toBe(htmlB);
      expect(htmlA).toContain('disabled=""');
      expect(htmlA).toContain('flaky 标记由 TR5 历史/flake 统计回填');
      expect(htmlA).not.toContain('data-testid="filter-flaky"');
      expect(htmlA).not.toContain('data-testid="tab-history"');
      expect(htmlA).not.toContain('"history":');
      const parsed = JSON.parse(htmlA.match(/window\.__FLUX_REPORT__ = ([\s\S]*?);<\/script>/)![1]!) as {
        history?: unknown;
        specs: Array<{ tags: string[] }>;
      };
      expect(parsed.history).toBeUndefined();
      expect(parsed.specs.every((s) => !s.tags.includes('flaky'))).toBe(true);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('backfills flaky tags, enables flaky button, and embeds History tab data when flakeStats/trend are injected (TR5)', () => {
    const tmp = mkdtempSync(path.join(os.tmpdir(), 'flux-tr5-inject-'));
    try {
      const historyRuns = [
        { runId: 'r1', startedAt: '2026-11-28T01:00:00Z', durationMs: 100, results: [{ spec: 'alpha.flux-spec.ts', status: 'passed' }, { spec: 'beta.flux-spec.ts', status: 'failed' }] },
        { runId: 'r2', startedAt: '2026-11-28T02:00:00Z', durationMs: 140, results: [{ spec: 'alpha.flux-spec.ts', status: 'failed' }, { spec: 'beta.flux-spec.ts', status: 'failed' }] },
        { runId: 'r3', startedAt: '2026-11-28T03:00:00Z', durationMs: 180, results: [{ spec: 'alpha.flux-spec.ts', status: 'passed' }, { spec: 'beta.flux-spec.ts', status: 'failed' }] },
        { runId: 'r4', startedAt: '2026-11-28T04:00:00Z', durationMs: 220, results: [{ spec: 'alpha.flux-spec.ts', status: 'failed' }, { spec: 'beta.flux-spec.ts', status: 'failed' }] },
      ];
      const flakeStats = computeFlakeStats(historyRuns, 10);
      const trend = computeTrend(historyRuns, 10);

      const summary = fixtureSummary([
        resultWith({ spec: 'alpha.flux-spec.ts', status: 'passed', durationMs: 20 }),
        resultWith({ spec: 'beta.flux-spec.ts', status: 'failed', durationMs: 30 }),
      ]);
      const reportDir = path.join(tmp, 'flux-report');
      const [reporter] = resolveReporters(`html=${reportDir}`, { flakeStats, trend, historyWindow: 10 });
      reporter!.report(summary);

      const html = readFileSync(path.join(reportDir, 'index.html'), 'utf8');
      expect(html).toContain('data-testid="filter-flaky"');
      expect(html).not.toContain('flaky 标记由 TR5 历史/flake 统计回填');
      expect(html).toContain('data-testid="tab-history"');
      const parsed = JSON.parse(html.match(/window\.__FLUX_REPORT__ = ([\s\S]*?);<\/script>/)![1]!) as {
        specs: Array<{ spec: string; tags: string[] }>;
        history?: { window: number; flakes?: unknown[]; trend?: { direction: string; failureTop: Array<{ spec: string }> } };
      };
      expect(parsed.specs.find((s) => s.spec === 'alpha.flux-spec.ts')!.tags).toContain('flaky');
      expect(parsed.specs.find((s) => s.spec === 'beta.flux-spec.ts')!.tags).not.toContain('flaky');
      expect(parsed.history?.window).toBe(10);
      expect(parsed.history?.trend?.direction).toBe('up');
      expect(parsed.history?.trend?.failureTop[0]!.spec).toBe('beta.flux-spec.ts');
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
