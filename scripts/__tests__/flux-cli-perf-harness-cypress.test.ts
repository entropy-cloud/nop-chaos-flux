import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MANIFEST_PATH,
  verifyManifestAgainstLive,
} from '../bench/lib/flux-cli-perf-samples.mjs';
import {
  executeBenchmarkPlan,
  parseCypressReport,
} from '../bench/lib/harness-core.mjs';

describe('cypress report parsing and exit-code semantics', () => {
  const fakeCypressJson = {
    stats: { suites: 1, tests: 3, passes: 2, failures: 1, duration: 12000 },
    tests: [
      { title: ['Standard CRUD demo', 'loads the seeded list'], state: 'passed', duration: 3000 },
      { title: ['Standard CRUD demo', 'filters rows by keyword'], state: 'passed', duration: 4000 },
      { title: ['Kanban', 'drag card reorder between columns'], state: 'failed', duration: 5000 },
    ],
  };

  it('treats Cypress exit 1 with valid JSON report as valid drift-red result (not infra failure)', () => {
    const parsed = parseCypressReport(fakeCypressJson, 1);
    expect(parsed.infraFailure).toBe(false);
    expect(parsed.exitCode).toBe(1);
    expect(parsed.passed).toBe(2);
    expect(parsed.failed).toBe(1);
    expect(parsed.durationMs).toBe(12000);
    expect(parsed.cases).toHaveLength(3);
    expect(parsed.cases[2].title).toBe('Kanban > drag card reorder between columns');
    expect(parsed.cases[2].status).toBe('failed');
    expect(parsed.cases[2].durationMs).toBe(5000);
  });

  it('treats Cypress exit 0 with valid JSON report as clean pass', () => {
    const passJson = { stats: { passes: 1, failures: 0 }, tests: [{ title: ['t1'], state: 'passed', duration: 100 }] };
    const parsed = parseCypressReport(passJson, 0);
    expect(parsed.infraFailure).toBe(false);
    expect(parsed.passed).toBe(1);
    expect(parsed.failed).toBe(0);
  });

  it('falls back to recursive suites shape when flat tests array is absent', () => {
    const suitesJson = {
      stats: { passes: 1, failures: 0 },
      suites: [
        {
          title: 'E3 input autocomplete',
          tests: [{ title: 'keyboard Escape closes popover', state: 'passed', duration: 900 }],
        },
      ],
    };
    const parsed = parseCypressReport(suitesJson, 0);
    expect(parsed.infraFailure).toBe(false);
    expect(parsed.cases).toEqual([
      { title: 'E3 input autocomplete > keyboard Escape closes popover', status: 'passed', durationMs: 900 },
    ]);
  });

  it('treats missing, malformed, or zero-case Cypress JSON report as infra failure', () => {
    expect(parseCypressReport(null, 1).infraFailure).toBe(true);
    expect(parseCypressReport({ bad: true }, 1).infraFailure).toBe(true);
    const zeroCases = parseCypressReport({ stats: { tests: 0 }, tests: [], suites: [] }, 7);
    expect(zeroCases.infraFailure).toBe(true);
    expect(zeroCases.error).toContain('zero test cases');
  });

  it('manifest --verify detects drift in the cypress slot (oid mismatch + dangling scenarioMap.cypress)', () => {
    const manifest = JSON.parse(readFileSync(DEFAULT_MANIFEST_PATH, 'utf8'));
    expect(manifest.samples.cypress.length).toBeGreaterThan(0);
    expect(manifest.meta.counts.cypress).toBe(manifest.samples.cypress.length);
    for (const name of ['crud-demo', 'kanban-demo', 'input-suggest']) {
      expect(manifest.scenarioMap[name].cypress).toMatch(new RegExp(`^cypress/e2e/${name}\\.cy\\.js$`));
    }

    const tampered = structuredClone(manifest);
    tampered.samples.cypress[0].oid = '0000000000000000000000000000000000000000';
    tampered.scenarioMap['crud-demo'].cypress = 'cypress/e2e/nonexistent.cy.js';

    const live = {
      newCommit: manifest.meta.newCommit,
      oldCommit: manifest.meta.oldCommit,
      newSamples: manifest.samples.new,
      oldSamples: manifest.samples.old,
      cypressSamples: manifest.samples.cypress,
      cypressVersion: manifest.meta.cypressVersion,
    };
    const result = verifyManifestAgainstLive(tampered, live);
    expect(result.ok).toBe(false);
    expect(result.drifts.some((d: string) => d.includes('cypress: oid mismatch'))).toBe(true);
    expect(result.drifts.some((d: string) => d.includes('scenarioMap.crud-demo.cypress'))).toBe(true);
  });
});

describe('executeBenchmarkPlan three-engine cypress orchestration', () => {
  const sampleManifest = {
    schemaVersion: 1,
    meta: {
      newCommit: '9a4a8d101e9da4b693dc58fd44856b99dac1cea5',
      oldCommit: '72f5bb025047a2ba222d51a4c0ed918c31afb61f',
      counts: { new: 2, old: 2, cypress: 2 },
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

  it('runs the three-engine ABBA order (N=3, warmup 1) and preserves Cypress exit-1 drift reds + cypress speedup', async () => {
    const callOrder: string[] = [];
    const result = await executeBenchmarkPlan(
      {
        engine: 'all',
        engines: ['flux', 'playwright', 'cypress'],
        scenariosRaw: 'crud-demo',
        rounds: 3,
        warmup: 1,
        allowLoaded: true,
        loadThreshold: 0.7,
        fluxRoot: '/perf-wt',
        playwrightWorktree: '/pw-wt',
        cypressHarness: '/cy-harness',
        outDir: '/tmp/out',
        port: 4175,
        xlangPort: 4180,
      },
      {
        manifest: sampleManifest,
        sampleLoad: () => ({ loadAvg1m: 8.0, cpuCount: 16 }),
        envMetaBase: {
          machine: 'M4',
          os: 'darwin',
          browsers: { cypress: { version: '16.4.0', bootModel: 'per-spec-file' } },
          concurrency: { flux: 1, playwright: 2, cypress: 1 },
          fairnessNotes: ['Cypress boots per spec file'],
        },
        runEngine: async ({ engine, scenario, phase, round }) => {
          callOrder.push(`${scenario.name}:${phase}:${round}:${engine}`);
          const isCy = engine === 'cypress';
          const isCyDrift = isCy && scenario.name === 'crud-demo';
          return {
            wallMs: 20000,
            parsed: {
              infraFailure: false,
              exitCode: isCyDrift ? 1 : 0,
              passed: isCyDrift ? 5 : 6,
              failed: isCyDrift ? 1 : 0,
              durationMs: 15000,
              cases: [{ title: 'c', status: 'passed', durationMs: 15000 }],
            },
          };
        },
      },
    );

    expect(result.exitCode).toBe(0);
    expect(callOrder).toEqual([
      'crud-demo:warmup:1:flux',
      'crud-demo:warmup:1:playwright',
      'crud-demo:warmup:1:cypress',
      'crud-demo:formal:1:flux',
      'crud-demo:formal:1:playwright',
      'crud-demo:formal:1:cypress',
      'crud-demo:formal:2:cypress',
      'crud-demo:formal:2:playwright',
      'crud-demo:formal:2:flux',
      'crud-demo:formal:3:flux',
      'crud-demo:formal:3:playwright',
      'crud-demo:formal:3:cypress',
    ]);

    const summary = result.results.scenarios['crud-demo'].summary;
    expect(summary.cypress.validRounds).toBe(3);
    expect(summary.cypress.failedTotal).toBe(3);
    expect(summary.speedupCypress.durationMedian).toBe(1);
    expect(summary.speedupCypress.wallMedian).toBe(1);
    expect(result.env.protocol.abbaFormula).toContain('cypress');
    expect(result.env.fairnessNotes.some((n: string) => n.includes('per spec file'))).toBe(true);
  });

  it('counts Cypress missing-report runs as infra failures (non-zero exit)', async () => {
    const result = await executeBenchmarkPlan(
      {
        engine: 'cypress',
        engines: ['cypress'],
        scenariosRaw: 'crud-demo',
        rounds: 1,
        warmup: 0,
        allowLoaded: false,
        loadThreshold: 0.7,
        fluxRoot: '/perf-wt',
        playwrightWorktree: '/pw-wt',
        cypressHarness: '/cy-harness',
        outDir: '/tmp/out',
        port: 4175,
        xlangPort: 4180,
      },
      {
        manifest: sampleManifest,
        sampleLoad: () => ({ loadAvg1m: 1.0, cpuCount: 16 }),
        envMetaBase: { machine: 'M4', os: 'darwin', browsers: {}, concurrency: { cypress: 1 }, fairnessNotes: [] },
        runEngine: async () => ({
          wallMs: 300,
          parsed: {
            infraFailure: true,
            exitCode: 1,
            passed: 0,
            failed: 0,
            durationMs: null,
            cases: [],
            error: 'missing or malformed Cypress JSON report',
          },
        }),
      },
    );

    expect(result.exitCode).toBe(1);
    expect(result.results.infraFailures).toBe(1);
  });
});
