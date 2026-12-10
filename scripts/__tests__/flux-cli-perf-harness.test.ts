import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_MANIFEST_PATH,
  verifyManifestAgainstLive,
  verifyManifestFile,
} from '../bench/lib/flux-cli-perf-samples.mjs';
import {
  buildAbbaOrder,
  computeMedian,
  computePercentile,
  evaluateLoadGate,
  executeBenchmarkPlan,
  parseFluxReport,
  parseHarnessArgs,
  parsePlaywrightReport,
  resolveFinalExitCode,
  resolveScenarioList,
} from '../bench/lib/harness-core.mjs';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

function makeTempDir() {
  const dir = mkdtempSync(path.join(tmpdir(), 'flux-perf-harness-test-'));
  tempDirs.push(dir);
  return dir;
}

describe('flux-cli-perf-samples manifest verification', () => {
  it('verifies the checked-in frozen manifest cleanly against live git trees', () => {
    const result = verifyManifestFile(DEFAULT_MANIFEST_PATH);
    expect(result.ok).toBe(true);
    expect(result.drifts).toEqual([]);
  });

  it('detects oid mismatch, missing entries, extra entries, and dangling scenarioMap paths', () => {
    const manifest = JSON.parse(readFileSync(DEFAULT_MANIFEST_PATH, 'utf8'));
    const live = {
      newCommit: manifest.meta.newCommit,
      oldCommit: manifest.meta.oldCommit,
      newSamples: manifest.samples.new.map((e: { path: string; oid: string }) => ({ ...e })),
      oldSamples: manifest.samples.old.map((e: { path: string; oid: string }) => ({ ...e })),
    };

    const tampered = structuredClone(manifest);
    tampered.samples.new[0].oid = '0000000000000000000000000000000000000000';
    tampered.samples.old.push({
      path: 'tests/e2e/ghost-extra.spec.ts',
      oid: '1111111111111111111111111111111111111111',
    });
    tampered.samples.old.shift();
    tampered.scenarioMap['crud-demo'].flux = 'tests/e2e/flux/nonexistent.flux-spec.ts';

    const result = verifyManifestAgainstLive(tampered, live);
    expect(result.ok).toBe(false);
    expect(result.drifts.some((d: string) => d.includes('oid mismatch'))).toBe(true);
    expect(result.drifts.some((d: string) => d.includes('missing in git tree'))).toBe(true);
    expect(result.drifts.some((d: string) => d.includes('extra in git tree'))).toBe(true);
    expect(result.drifts.some((d: string) => d.includes('scenarioMap.crud-demo.flux'))).toBe(true);
  });

  it('exits non-zero from CLI --verify when manifest has oid drift', () => {
    const dir = makeTempDir();
    const tamperedPath = path.join(dir, 'tampered-samples.json');
    const manifest = JSON.parse(readFileSync(DEFAULT_MANIFEST_PATH, 'utf8'));
    manifest.samples.new[0].oid = 'deadbeefdeadbeefdeadbeefdeadbeefdeadbeef';
    writeFileSync(tamperedPath, JSON.stringify(manifest, null, 2), 'utf8');

    let exitCode = 0;
    let stderr = '';
    try {
      execFileSync(
        process.execPath,
        [
          path.resolve('scripts/bench/lib/flux-cli-perf-samples.mjs'),
          '--verify',
          '--manifest',
          tamperedPath,
        ],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
      );
    } catch (err: unknown) {
      const e = err as { status?: number; stderr?: string };
      exitCode = e.status ?? 1;
      stderr = e.stderr ?? '';
    }
    expect(exitCode).toBe(1);
    expect(stderr).toContain('DRIFT DETECTED');
    expect(stderr).toContain('oid mismatch');
  });
});

describe('harness-core CLI args, ABBA ordering, scenarios, and stats', () => {
  it('parses defaults and explicit CLI flags accurately', () => {
    const defaults = parseHarnessArgs([], { today: '2026-12-01', repoRoot: '/repo' });
    expect(defaults.engine).toBe('both');
    expect(defaults.engines).toEqual(['flux', 'playwright']);
    expect(defaults.scenariosRaw).toBe('default');
    expect(defaults.rounds).toBe(3);
    expect(defaults.warmup).toBe(1);
    expect(defaults.outDir).toBe(path.resolve('/repo', '_tmp/flux-cli-perf/2026-12-01'));
    expect(defaults.playwrightWorktree).toBe(
      path.resolve('/repo', '../nop-chaos-flux-pw-baseline'),
    );
    expect(defaults.cypressHarness).toBe(
      path.resolve('/repo', '../nop-chaos-flux-cypress-harness'),
    );
    expect(defaults.fluxRoot).toBe(path.resolve('/repo'));
    expect(defaults.devServerRoot).toBe(path.resolve('/repo'));
    expect(defaults.allowLoaded).toBe(false);
    expect(defaults.loadThreshold).toBe(0.7);
    expect(defaults.port).toBe(4175);

    const custom = parseHarnessArgs(
      [
        '--engine',
        'flux',
        '--scenarios',
        'crud-demo,kanban-demo',
        '--rounds',
        '2',
        '--warmup',
        '0',
        '--out',
        '/tmp/custom-out',
        '--playwright-worktree',
        '/pw-wt',
        '--flux-root',
        '/perf-wt',
        '--allow-loaded',
        '--load-threshold',
        '0.85',
        '--port',
        '4176',
      ],
      { today: '2026-12-01', repoRoot: '/repo' },
    );
    expect(custom.engine).toBe('flux');
    expect(custom.engines).toEqual(['flux']);
    expect(custom.scenariosRaw).toBe('crud-demo,kanban-demo');
    expect(custom.rounds).toBe(2);
    expect(custom.warmup).toBe(0);
    expect(custom.outDir).toBe(path.resolve('/tmp/custom-out'));
    expect(custom.playwrightWorktree).toBe(path.resolve('/pw-wt'));
    expect(custom.fluxRoot).toBe(path.resolve('/perf-wt'));
    expect(custom.allowLoaded).toBe(true);
    expect(custom.loadThreshold).toBe(0.85);
    expect(custom.port).toBe(4176);

    const cypress = parseHarnessArgs(['--engine', 'cypress', '--cypress-harness', '/cy-harness'], {
      repoRoot: '/repo',
    });
    expect(cypress.engine).toBe('cypress');
    expect(cypress.engines).toEqual(['cypress']);
    expect(cypress.cypressHarness).toBe(path.resolve('/cy-harness'));

    const all = parseHarnessArgs(['--engine', 'all'], { repoRoot: '/repo' });
    expect(all.engine).toBe('all');
    expect(all.engines).toEqual(['flux', 'playwright', 'cypress']);
  });

  it('rejects invalid engine, rounds, warmup, and unknown flags', () => {
    expect(() => parseHarnessArgs(['--engine', 'bogus'], { repoRoot: '/repo' })).toThrow(
      /--engine/,
    );
    expect(() => parseHarnessArgs(['--rounds', '0'], { repoRoot: '/repo' })).toThrow(/--rounds/);
    expect(() => parseHarnessArgs(['--warmup', '-1'], { repoRoot: '/repo' })).toThrow(/--warmup/);
    expect(() => parseHarnessArgs(['--unknown-flag'], { repoRoot: '/repo' })).toThrow(
      /Unknown argument/,
    );
  });

  it('produces exact ABBA alternation order for N=1, N=2, N=3, and single-engine runs', () => {
    expect(buildAbbaOrder(1, ['flux', 'playwright'])).toEqual([['flux', 'playwright']]);
    expect(buildAbbaOrder(2, ['flux', 'playwright'])).toEqual([
      ['flux', 'playwright'],
      ['playwright', 'flux'],
    ]);
    expect(buildAbbaOrder(3, ['flux', 'playwright'])).toEqual([
      ['flux', 'playwright'],
      ['playwright', 'flux'],
      ['flux', 'playwright'],
    ]);
    expect(buildAbbaOrder(3, ['flux'])).toEqual([['flux'], ['flux'], ['flux']]);
  });

  it('produces the three-way ABBA alternation order for N=1, N=2, N=3', () => {
    const engines = ['flux', 'playwright', 'cypress'];
    expect(buildAbbaOrder(1, engines)).toEqual([engines]);
    expect(buildAbbaOrder(2, engines)).toEqual([engines, [...engines].reverse()]);
    expect(buildAbbaOrder(3, engines)).toEqual([
      ['flux', 'playwright', 'cypress'],
      ['cypress', 'playwright', 'flux'],
      ['flux', 'playwright', 'cypress'],
    ]);
  });

  it('keeps the refused --write-baseline exit code 4 non-zero even when the run itself passed', () => {
    expect(resolveFinalExitCode(true, 0)).toBe(4);
    expect(resolveFinalExitCode(true, 1)).toBe(4);
    expect(resolveFinalExitCode(false, 0)).toBe(0);
    expect(resolveFinalExitCode(false, 3)).toBe(3);
  });

  it('resolves cypress scenario mappings from scenarioMap and samples', () => {
    const manifest = JSON.parse(readFileSync(DEFAULT_MANIFEST_PATH, 'utf8'));
    const allEngines = resolveScenarioList('default', manifest, ['flux', 'playwright', 'cypress']);
    expect(allEngines.map((s: { name: string }) => s.name)).toEqual([
      'crud-demo',
      'kanban-demo',
      'input-suggest',
    ]);
    for (const scenario of allEngines) {
      expect(scenario.cypress, `${scenario.name} cypress path`).toMatch(
        /^cypress\/e2e\/.+\.cy\.js$/,
      );
    }
    const cyOnly = resolveScenarioList('default', manifest, ['cypress']);
    expect(cyOnly).toHaveLength(3);

    const missing = {
      ...manifest,
      samples: { ...manifest.samples, cypress: [] },
      scenarioMap: {
        ...manifest.scenarioMap,
        'crud-demo': { ...manifest.scenarioMap['crud-demo'], cypress: null },
      },
    };
    expect(() => resolveScenarioList('default', missing, ['cypress'])).toThrow(
      /cypress spec mapping/,
    );
  });

  it('resolves default mirrors and full manifest --scenarios all', () => {
    const manifest = JSON.parse(readFileSync(DEFAULT_MANIFEST_PATH, 'utf8'));
    const mirrors = resolveScenarioList('default', manifest, ['flux', 'playwright']);
    expect(mirrors.map((s: { name: string }) => s.name)).toEqual([
      'crud-demo',
      'kanban-demo',
      'input-suggest',
    ]);
    expect(mirrors[0]).toEqual({
      name: 'crud-demo',
      flux: 'tests/e2e/flux/crud-demo.flux-spec.ts',
      playwright: 'tests/e2e/crud-demo.spec.ts',
      cypress: 'cypress/e2e/crud-demo.cy.js',
    });

    const allFlux = resolveScenarioList('all', manifest, ['flux']);
    expect(allFlux.length).toBe(manifest.meta.counts.new);

    const allPw = resolveScenarioList('all', manifest, ['playwright']);
    expect(allPw.length).toBe(manifest.meta.counts.old);

    const allBoth = resolveScenarioList('all', manifest, ['flux', 'playwright']);
    expect(allBoth.filter((s: { flux?: string }) => s.flux).length).toBe(manifest.meta.counts.new);
    expect(allBoth.filter((s: { playwright?: string }) => s.playwright).length).toBe(
      manifest.meta.counts.old,
    );
  });

  it('computes median and p95 accurately', () => {
    expect(computeMedian([])).toBeNull();
    expect(computeMedian([10])).toBe(10);
    expect(computeMedian([30, 10, 20])).toBe(20);
    expect(computeMedian([40, 10, 30, 20])).toBe(25);

    expect(computePercentile([], 95)).toBeNull();
    expect(computePercentile([12], 95)).toBe(12);
    // R-7 linear interpolation for [10, 20, 30]: idx = 0.95 * 2 = 1.9 => 20 + 0.9 * (30 - 20) = 29
    expect(computePercentile([30, 10, 20], 95)).toBeCloseTo(29, 6);
    const seq = Array.from({ length: 20 }, (_, i) => i + 1);
    // idx = 0.95 * 19 = 18.05 => 19 + 0.05 * (20 - 19) = 19.05
    expect(computePercentile(seq, 95)).toBeCloseTo(19.05, 6);
  });

  it('evaluates machine load gate with and without --allow-loaded', () => {
    const clean = evaluateLoadGate({
      loadAvg1m: 4.0,
      cpuCount: 16,
      threshold: 0.7,
      allowLoaded: false,
    });
    expect(clean.perCoreLoad).toBeCloseTo(0.25, 4);
    expect(clean.exceeded).toBe(false);
    expect(clean.loadGated).toBe(false);
    expect(clean.overridden).toBe(false);

    const gated = evaluateLoadGate({
      loadAvg1m: 14.4,
      cpuCount: 16,
      threshold: 0.7,
      allowLoaded: false,
    });
    expect(gated.perCoreLoad).toBeCloseTo(0.9, 4);
    expect(gated.exceeded).toBe(true);
    expect(gated.loadGated).toBe(true);
    expect(gated.overridden).toBe(false);

    const overridden = evaluateLoadGate({
      loadAvg1m: 14.4,
      cpuCount: 16,
      threshold: 0.7,
      allowLoaded: true,
    });
    expect(overridden.exceeded).toBe(true);
    expect(overridden.loadGated).toBe(false);
    expect(overridden.overridden).toBe(true);
  });
});

describe('dual-engine report parsing and exit-code semantics', () => {
  it('treats Playwright exit 1 with valid JSON report as valid drift-red result (not infra failure)', () => {
    const pwJson = {
      config: { version: '1.63.0', workers: 2 },
      suites: [
        {
          title: 'kanban-demo.spec.ts',
          file: 'kanban-demo.spec.ts',
          specs: [],
          suites: [
            {
              title: 'Kanban',
              specs: [
                {
                  title: 'renders columns',
                  ok: true,
                  tests: [{ status: 'expected', results: [{ status: 'passed', duration: 2100 }] }],
                },
                {
                  title: 'drags card across column',
                  ok: false,
                  tests: [
                    { status: 'unexpected', results: [{ status: 'failed', duration: 6400 }] },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };

    const parsed = parsePlaywrightReport(pwJson, 1);
    expect(parsed.infraFailure).toBe(false);
    expect(parsed.exitCode).toBe(1);
    expect(parsed.passed).toBe(1);
    expect(parsed.failed).toBe(1);
    expect(parsed.durationMs).toBe(8500);
    expect(parsed.cases).toHaveLength(2);
    expect(parsed.cases[1].status).toBe('failed');
  });

  it('treats missing or malformed Playwright JSON report as infra failure', () => {
    const missing = parsePlaywrightReport(null, 1);
    expect(missing.infraFailure).toBe(true);
    const malformed = parsePlaywrightReport({ bad: true }, 1);
    expect(malformed.infraFailure).toBe(true);
  });

  it('parses flux-test JSON v2 report cleanly and flags missing JSON as infra failure', () => {
    const fluxJson = {
      engine: 'flux-test',
      version: 2,
      total: 1,
      passed: 1,
      failed: 0,
      exitCode: 0,
      results: [
        {
          spec: 'crud-demo.flux-spec.ts',
          status: 'passed',
          durationMs: 11013,
          tests: [{ title: 'crud-demo', status: 'passed', durationMs: 11013 }],
        },
      ],
    };

    const parsed = parseFluxReport(fluxJson, 0);
    expect(parsed.infraFailure).toBe(false);
    expect(parsed.passed).toBe(1);
    expect(parsed.failed).toBe(0);
    expect(parsed.durationMs).toBe(11013);
    expect(parsed.cases).toEqual([{ title: 'crud-demo', status: 'passed', durationMs: 11013 }]);

    expect(parseFluxReport(null, 2).infraFailure).toBe(true);
  });
});

describe('executeBenchmarkPlan orchestration with fake runner', () => {
  const sampleManifest = {
    schemaVersion: 1,
    meta: {
      newCommit: '9a4a8d101e9da4b693dc58fd44856b99dac1cea5',
      oldCommit: '72f5bb025047a2ba222d51a4c0ed918c31afb61f',
      counts: { new: 3, old: 3, cypress: 0 },
    },
    defaultMirrorScenarios: ['crud-demo', 'kanban-demo'],
    scenarioMap: {
      'crud-demo': {
        flux: 'tests/e2e/flux/crud-demo.flux-spec.ts',
        playwright: 'tests/e2e/crud-demo.spec.ts',
        cypress: 'cypress/e2e/crud-demo.cy.js',
      },
      'kanban-demo': {
        flux: 'tests/e2e/flux/kanban-demo.flux-spec.ts',
        playwright: 'tests/e2e/kanban-demo.spec.ts',
        cypress: 'cypress/e2e/kanban-demo.cy.js',
      },
    },
    samples: {
      new: [
        { path: 'tests/e2e/flux/crud-demo.flux-spec.ts', oid: 'a' },
        { path: 'tests/e2e/flux/kanban-demo.flux-spec.ts', oid: 'b' },
      ],
      old: [
        { path: 'tests/e2e/crud-demo.spec.ts', oid: 'c' },
        { path: 'tests/e2e/kanban-demo.spec.ts', oid: 'd' },
      ],
      cypress: [
        { path: 'cypress/e2e/crud-demo.cy.js', oid: 'e' },
        { path: 'cypress/e2e/kanban-demo.cy.js', oid: 'f' },
      ],
    },
  };

  it('executes warmup + ABBA formal rounds serially, excludes warmup from median/p95, and preserves Playwright exit-1 drift reds', async () => {
    const callOrder: string[] = [];
    const wallTable: Record<string, number[]> = {
      'crud-demo:flux': [99999, 10000, 12000, 11000],
      'crud-demo:playwright': [88888, 30000, 32000, 31000],
      'kanban-demo:flux': [77777, 5000, 7000, 6000],
      'kanban-demo:playwright': [66666, 20000, 22000, 21000],
    };
    const callCount: Record<string, number> = {};

    const result = await executeBenchmarkPlan(
      {
        engine: 'both',
        engines: ['flux', 'playwright'],
        scenariosRaw: 'crud-demo,kanban-demo',
        rounds: 3,
        warmup: 1,
        allowLoaded: false,
        loadThreshold: 0.7,
        fluxRoot: '/perf-wt',
        playwrightWorktree: '/pw-wt',
        outDir: '/tmp/out',
        port: 4175,
        xlangPort: 4180,
      },
      {
        manifest: sampleManifest,
        sampleLoad: () => ({ loadAvg1m: 3.2, cpuCount: 16 }),
        envMetaBase: {
          machine: 'Apple M4 Max',
          os: 'darwin 27.0.0 arm64',
          browsers: { flux: { version: 'Chrome 135' }, playwright: { version: 'Chromium 135' } },
          concurrency: { flux: 1, playwright: 2 },
          fairnessNotes: ['screenshot: failure-only aligned'],
        },
        runEngine: async ({ engine, scenario, phase, round }) => {
          callOrder.push(`${scenario.name}:${phase}:${round}:${engine}`);
          const key = `${scenario.name}:${engine}`;
          const idx = callCount[key] ?? 0;
          callCount[key] = idx + 1;
          const wallMs = wallTable[key][idx];
          if (engine === 'flux') {
            return {
              wallMs,
              parsed: {
                infraFailure: false,
                exitCode: 0,
                passed: 1,
                failed: 0,
                durationMs: wallMs - 1000,
                cases: [{ title: scenario.name, status: 'passed', durationMs: wallMs - 1000 }],
              },
            };
          }
          // kanban-demo simulates Playwright exit-1 drift red with valid JSON
          const isKanban = scenario.name === 'kanban-demo';
          return {
            wallMs,
            parsed: {
              infraFailure: false,
              exitCode: isKanban ? 1 : 0,
              passed: isKanban ? 5 : 6,
              failed: isKanban ? 2 : 0,
              durationMs: wallMs - 2000,
              cases: [
                { title: 'c1', status: 'passed', durationMs: wallMs - 4000 },
                { title: 'c2', status: isKanban ? 'failed' : 'passed', durationMs: 2000 },
              ],
            },
          };
        },
      },
    );

    expect(result.exitCode).toBe(0);
    expect(result.env.loadGated).toBe(false);
    expect(result.env.newCommit).toBe(sampleManifest.meta.newCommit);
    expect(result.env.oldCommit).toBe(sampleManifest.meta.oldCommit);
    expect(callOrder).toEqual([
      'crud-demo:warmup:1:flux',
      'crud-demo:warmup:1:playwright',
      'crud-demo:formal:1:flux',
      'crud-demo:formal:1:playwright',
      'crud-demo:formal:2:playwright',
      'crud-demo:formal:2:flux',
      'crud-demo:formal:3:flux',
      'crud-demo:formal:3:playwright',
      'kanban-demo:warmup:1:flux',
      'kanban-demo:warmup:1:playwright',
      'kanban-demo:formal:1:flux',
      'kanban-demo:formal:1:playwright',
      'kanban-demo:formal:2:playwright',
      'kanban-demo:formal:2:flux',
      'kanban-demo:formal:3:flux',
      'kanban-demo:formal:3:playwright',
    ]);

    const crudSummary = result.results.scenarios['crud-demo'].summary;
    // Warmup 99999/88888 must be excluded
    expect(crudSummary.flux.wallMs.median).toBe(11000);
    expect(crudSummary.playwright.wallMs.median).toBe(31000);
    expect(crudSummary.flux.durationMs.median).toBe(10000);
    expect(crudSummary.playwright.durationMs.median).toBe(29000);
    expect(crudSummary.speedup.durationMedian).toBeCloseTo(2.9, 4);

    const kanbanSummary = result.results.scenarios['kanban-demo'].summary;
    expect(kanbanSummary.playwright.failedTotal).toBe(6); // 2 failed * 3 formal rounds
    expect(kanbanSummary.playwright.wallMs.median).toBe(21000);
  });

  it('halts with loadGated=true and non-zero exit when machine load exceeds threshold without --allow-loaded', async () => {
    const result = await executeBenchmarkPlan(
      {
        engine: 'flux',
        engines: ['flux'],
        scenariosRaw: 'crud-demo',
        rounds: 1,
        warmup: 0,
        allowLoaded: false,
        loadThreshold: 0.7,
        fluxRoot: '/perf-wt',
        playwrightWorktree: '/pw-wt',
        outDir: '/tmp/out',
        port: 4175,
        xlangPort: 4180,
      },
      {
        manifest: sampleManifest,
        sampleLoad: () => ({ loadAvg1m: 16.0, cpuCount: 16 }),
        envMetaBase: {
          machine: 'M4',
          os: 'darwin',
          browsers: {},
          concurrency: { flux: 1 },
          fairnessNotes: [],
        },
        runEngine: async () => ({
          wallMs: 5000,
          parsed: {
            infraFailure: false,
            exitCode: 0,
            passed: 1,
            failed: 0,
            durationMs: 4000,
            cases: [],
          },
        }),
      },
    );

    expect(result.exitCode).toBe(3);
    expect(result.env.loadGated).toBe(true);
    expect(result.results.loadGated).toBe(true);
  });

  it('records loadGateOverride when --allow-loaded is passed on a loaded machine', async () => {
    const result = await executeBenchmarkPlan(
      {
        engine: 'flux',
        engines: ['flux'],
        scenariosRaw: 'crud-demo',
        rounds: 1,
        warmup: 0,
        allowLoaded: true,
        loadThreshold: 0.7,
        fluxRoot: '/perf-wt',
        playwrightWorktree: '/pw-wt',
        outDir: '/tmp/out',
        port: 4175,
        xlangPort: 4180,
      },
      {
        manifest: sampleManifest,
        sampleLoad: () => ({ loadAvg1m: 16.0, cpuCount: 16 }),
        envMetaBase: {
          machine: 'M4',
          os: 'darwin',
          browsers: {},
          concurrency: { flux: 1 },
          fairnessNotes: [],
        },
        runEngine: async () => ({
          wallMs: 5000,
          parsed: {
            infraFailure: false,
            exitCode: 0,
            passed: 1,
            failed: 0,
            durationMs: 4000,
            cases: [],
          },
        }),
      },
    );

    expect(result.exitCode).toBe(0);
    expect(result.env.loadGated).toBe(false);
    expect(result.env.loadGateOverride).toBe(true);
    expect(result.results.loadGateOverride).toBe(true);
  });

  it('returns non-zero exit when an engine suffers an infra failure (missing JSON report)', async () => {
    const result = await executeBenchmarkPlan(
      {
        engine: 'playwright',
        engines: ['playwright'],
        scenariosRaw: 'crud-demo',
        rounds: 1,
        warmup: 0,
        allowLoaded: false,
        loadThreshold: 0.7,
        fluxRoot: '/perf-wt',
        playwrightWorktree: '/pw-wt',
        outDir: '/tmp/out',
        port: 4175,
        xlangPort: 4180,
      },
      {
        manifest: sampleManifest,
        sampleLoad: () => ({ loadAvg1m: 1.0, cpuCount: 16 }),
        envMetaBase: {
          machine: 'M4',
          os: 'darwin',
          browsers: {},
          concurrency: { playwright: 2 },
          fairnessNotes: [],
        },
        runEngine: async () => ({
          wallMs: 500,
          parsed: {
            infraFailure: true,
            exitCode: 1,
            passed: 0,
            failed: 0,
            durationMs: null,
            cases: [],
            error: 'missing json',
          },
        }),
      },
    );

    expect(result.exitCode).toBe(1);
    expect(result.results.infraFailures).toBe(1);
  });
});
