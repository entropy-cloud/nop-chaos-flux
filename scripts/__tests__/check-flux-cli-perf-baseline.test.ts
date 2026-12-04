import { describe, expect, it } from 'vitest';
import {
  CONTROLLED_METRIC_KEYS,
  comparePerfResults,
  mergeBaselineUpdate,
  validatePerfBaseline,
} from '../check-flux-cli-perf-baseline.mjs';

const COMMIT = '63b10e21daead95a9bf8d0f0f24188876b05431a';

const SCENARIO_SEEDS: Array<[string, number, number]> = [
  ['crud-demo', 3000, 1600],
  ['kanban-demo', 5300, 3600],
  ['input-suggest', 3500, 2100],
];

function maxAllowed(baselineMs: number, tolerance = 0.05): number {
  return Number((baselineMs * (1 + tolerance)).toFixed(2));
}

function makeBaseline(overrides: Record<string, unknown> = {}) {
  const mirrorScenarios: Record<string, unknown> = {};
  const ratchetBounds: Record<
    string,
    { baselineMs: number; previousMs: number | null; maxAllowedMs: number }
  > = {};
  for (const [name, wall, dur] of SCENARIO_SEEDS) {
    mirrorScenarios[name] = {
      flux: {
        wallMs: { median: wall, p95: Number((wall * 1.02).toFixed(3)) },
        durationMs: { median: dur, p95: Number((dur * 1.02).toFixed(3)) },
      },
      playwright: {
        wallMs: { median: wall * 3, p95: wall * 3.2 },
        durationMs: { median: dur * 8, p95: dur * 9 },
      },
      cypress: {
        wallMs: { median: wall * 5, p95: wall * 6 },
        durationMs: { median: dur * 7, p95: dur * 8 },
      },
    };
    ratchetBounds[`mirror.${name}.flux.wallMedianMs`] = {
      baselineMs: wall,
      previousMs: null,
      maxAllowedMs: maxAllowed(wall),
    };
    ratchetBounds[`mirror.${name}.flux.durMedianMs`] = {
      baselineMs: dur,
      previousMs: null,
      maxAllowedMs: maxAllowed(dur),
    };
  }
  ratchetBounds['fullSuite.flux249WallMs'] = {
    baselineMs: 646000,
    previousMs: null,
    maxAllowedMs: maxAllowed(646000),
  };
  ratchetBounds['fullSuite.fluxMatchedWallMs'] = {
    baselineMs: 613000,
    previousMs: null,
    maxAllowedMs: maxAllowed(613000),
  };
  ratchetBounds['fullSuite.fluxBatch3WallMs'] = {
    baselineMs: 5910.49,
    previousMs: null,
    maxAllowedMs: maxAllowed(5910.49),
  };

  return {
    schemaVersion: 1,
    measuredAt: '2026-12-03T11:29:33.062Z',
    commit: COMMIT,
    tolerance: 0.05,
    env: {
      machine: 'Apple M4 Max (16 cores)',
      os: 'darwin 27.0.0 arm64',
      chrome: 'Google Chrome 158',
      concurrency: { flux: 1, playwright: 2, cypress: 1 },
    },
    mirrorScenarios,
    fullSuite: {
      playwright203WallMs: 3622383.04,
      flux249WallMs: 646000,
      fluxMatchedWallMs: 613000,
      cypressBatch3WallMs: 43727.1,
      fluxBatch3WallMs: 5910.49,
    },
    ratchetBounds,
    ...overrides,
  };
}

function makeHarnessResults(overrides: Record<string, unknown> = {}) {
  const scenarios: Record<string, unknown> = {};
  for (const [name, wall, dur] of SCENARIO_SEEDS) {
    scenarios[name] = {
      paths: {},
      summary: {
        flux: {
          wallMs: { median: wall, p95: wall * 1.02 },
          durationMs: { median: dur, p95: dur * 1.02 },
        },
      },
    };
  }
  return {
    schemaVersion: 1,
    engines: ['flux'],
    loadGated: false,
    loadGateOverride: false,
    infraFailures: 0,
    scenarios,
    ...overrides,
  };
}

describe('CONTROLLED_METRIC_KEYS', () => {
  it('declares exactly the 9 Flux-controlled ratchet keys', () => {
    expect(CONTROLLED_METRIC_KEYS).toEqual([
      'mirror.crud-demo.flux.wallMedianMs',
      'mirror.crud-demo.flux.durMedianMs',
      'mirror.kanban-demo.flux.wallMedianMs',
      'mirror.kanban-demo.flux.durMedianMs',
      'mirror.input-suggest.flux.wallMedianMs',
      'mirror.input-suggest.flux.durMedianMs',
      'fullSuite.flux249WallMs',
      'fullSuite.fluxMatchedWallMs',
      'fullSuite.fluxBatch3WallMs',
    ]);
  });
});

describe('validatePerfBaseline (offline shape gate)', () => {
  it('accepts a valid first-registration baseline (previousMs: null)', () => {
    const result = validatePerfBaseline(makeBaseline(), { samplesOk: true });
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.hints).toEqual([]);
  });

  it('accepts a valid baseline whose previousMs sits within +5% of the prior generation', () => {
    const baseline = makeBaseline();
    // previousMs = baselineMs / 1.049  -> baselineMs ~ +4.9% vs previous, inside tolerance
    const bound = baseline.ratchetBounds['mirror.crud-demo.flux.wallMedianMs'];
    bound.previousMs = Number((bound.baselineMs / 1.049).toFixed(4));
    const result = validatePerfBaseline(baseline, { samplesOk: true });
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('rejects missing required top-level fields', () => {
    for (const key of [
      'schemaVersion',
      'measuredAt',
      'commit',
      'tolerance',
      'env',
      'mirrorScenarios',
      'fullSuite',
      'ratchetBounds',
    ]) {
      const baseline = makeBaseline();
      delete (baseline as Record<string, unknown>)[key];
      const result = validatePerfBaseline(baseline, { samplesOk: true });
      expect(result.ok, `missing ${key} must be red`).toBe(false);
      expect(
        result.errors.some((e) => e.includes(key)),
        `error for ${key}`,
      ).toBe(true);
    }
  });

  it('rejects NaN / non-positive / non-finite metric numbers', () => {
    const baseline = makeBaseline();
    (baseline.mirrorScenarios as Record<string, { flux: { wallMs: { median: number } } }>)[
      'crud-demo'
    ].flux.wallMs.median = Number.NaN;
    const result = validatePerfBaseline(baseline, { samplesOk: true });
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('crud-demo'))).toBe(true);

    const zeroFull = makeBaseline();
    (zeroFull.fullSuite as Record<string, number>).flux249WallMs = 0;
    expect(validatePerfBaseline(zeroFull, { samplesOk: true }).ok).toBe(false);
  });

  it('rejects tolerance > 0.05 and non-positive tolerance', () => {
    expect(validatePerfBaseline(makeBaseline({ tolerance: 0.06 }), { samplesOk: true }).ok).toBe(
      false,
    );
    expect(validatePerfBaseline(makeBaseline({ tolerance: 0 }), { samplesOk: true }).ok).toBe(
      false,
    );
    expect(validatePerfBaseline(makeBaseline({ tolerance: 0.05 }), { samplesOk: true }).ok).toBe(
      true,
    );
  });

  it('rejects maxAllowedMs deviating more than 0.02ms from baselineMs * (1 + tolerance)', () => {
    const baseline = makeBaseline();
    baseline.ratchetBounds['mirror.crud-demo.flux.wallMedianMs'].maxAllowedMs =
      maxAllowed(3000) + 0.03;
    const result = validatePerfBaseline(baseline, { samplesOk: true });
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('maxAllowedMs'))).toBe(true);
  });

  it('rejects a missing or incomplete 9-key ratchetBounds set', () => {
    const baseline = makeBaseline();
    delete baseline.ratchetBounds['fullSuite.fluxBatch3WallMs'];
    expect(validatePerfBaseline(baseline, { samplesOk: true }).ok).toBe(false);

    const extra = makeBaseline();
    extra.ratchetBounds['mirror.crud-demo.playwright.wallMedianMs'] = {
      baselineMs: 1,
      previousMs: null,
      maxAllowedMs: 1.05,
    };
    expect(validatePerfBaseline(extra, { samplesOk: true }).ok).toBe(false);
  });

  it('rejects a missing samples manifest', () => {
    const result = validatePerfBaseline(makeBaseline(), { samplesOk: false });
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('flux-cli-perf-samples.json'))).toBe(true);
  });
});

describe('offline ratchet regression check (previousMs)', () => {
  it('is red when baselineMs regresses more than +5% vs previousMs', () => {
    const baseline = makeBaseline();
    const bound = baseline.ratchetBounds['mirror.crud-demo.flux.wallMedianMs'];
    bound.previousMs = 3000;
    bound.baselineMs = 3200; // 3200 > 3000 * 1.05 = 3150
    bound.maxAllowedMs = maxAllowed(3200);
    const result = validatePerfBaseline(baseline, { samplesOk: true });
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('mirror.crud-demo.flux.wallMedianMs'))).toBe(true);
  });

  it('is green at +4.9% (inside the ±5% tolerance) without a tightening hint', () => {
    const baseline = makeBaseline();
    const bound = baseline.ratchetBounds['mirror.crud-demo.flux.wallMedianMs'];
    bound.previousMs = 3000;
    bound.baselineMs = 3147; // 3147 <= 3150
    bound.maxAllowedMs = maxAllowed(3147);
    const result = validatePerfBaseline(baseline, { samplesOk: true });
    expect(result.ok).toBe(true);
    expect(result.hints).toEqual([]);
  });

  it('prints a tightening hint when baselineMs improves more than 5% vs previousMs and stays green', () => {
    const baseline = makeBaseline();
    const bound = baseline.ratchetBounds['mirror.crud-demo.flux.wallMedianMs'];
    bound.previousMs = 3200;
    bound.baselineMs = 3000; // 3000 < 3200 * 0.95 = 3040
    bound.maxAllowedMs = maxAllowed(3000);
    const result = validatePerfBaseline(baseline, { samplesOk: true });
    expect(result.ok).toBe(true);
    expect(result.hints.some((h) => h.includes('tighten'))).toBe(true);
  });
});

describe('comparePerfResults (--compare online mode)', () => {
  it('is red when a measured candidate exceeds maxAllowedMs (+5.1%)', () => {
    const baseline = makeBaseline();
    const results = makeHarnessResults();
    (results.scenarios as Record<string, { summary: { flux: { wallMs: { median: number } } } }>)[
      'crud-demo'
    ].summary.flux.wallMs.median = 3000 * 1.051;
    const result = comparePerfResults(baseline, results);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('mirror.crud-demo.flux.wallMedianMs'))).toBe(true);
  });

  it('is green when the candidate sits inside the ±5% tolerance (+4.9%)', () => {
    const baseline = makeBaseline();
    const results = makeHarnessResults();
    (results.scenarios as Record<string, { summary: { flux: { wallMs: { median: number } } } }>)[
      'crud-demo'
    ].summary.flux.wallMs.median = 3000 * 1.049;
    const result = comparePerfResults(baseline, results);
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.hints).toEqual([]);
  });

  it('is green with a tightening hint when the candidate improves more than 5%', () => {
    const baseline = makeBaseline();
    const results = makeHarnessResults();
    (results.scenarios as Record<string, { summary: { flux: { wallMs: { median: number } } } }>)[
      'crud-demo'
    ].summary.flux.wallMs.median = 2680;
    const result = comparePerfResults(baseline, results);
    expect(result.ok).toBe(true);
    expect(
      result.hints.some(
        (h) => h.includes('tighten') && h.includes('mirror.crud-demo.flux.wallMedianMs'),
      ),
    ).toBe(true);
  });

  it('skips unmeasured slots but errors when no controlled metric was measured at all', () => {
    const baseline = makeBaseline();
    const empty = makeHarnessResults({ scenarios: {} });
    const none = comparePerfResults(baseline, empty);
    expect(none.ok).toBe(false);

    const partial = makeHarnessResults({
      scenarios: {
        'crud-demo': (makeHarnessResults().scenarios as Record<string, unknown>)['crud-demo'],
      },
    });
    const result = comparePerfResults(baseline, partial);
    expect(result.ok).toBe(true);
    expect(result.checked).toEqual([
      'mirror.crud-demo.flux.wallMedianMs',
      'mirror.crud-demo.flux.durMedianMs',
    ]);
  });
});

describe('mergeBaselineUpdate (--write-baseline safe partial merge)', () => {
  it('rejects updates with infraFailures > 0', () => {
    expect(() =>
      mergeBaselineUpdate(makeBaseline(), makeHarnessResults({ infraFailures: 1 }), {
        commit: COMMIT,
      }),
    ).toThrow(/infraFailures/);
  });

  it('rejects updates with loadGated === true', () => {
    expect(() =>
      mergeBaselineUpdate(makeBaseline(), makeHarnessResults({ loadGated: true }), {
        commit: COMMIT,
      }),
    ).toThrow(/loadGated/);
  });

  it('rolls the measured flux baselineMs into previousMs and recomputes maxAllowedMs', () => {
    const existing = makeBaseline();
    const results = makeHarnessResults({
      scenarios: {
        'crud-demo': {
          summary: {
            flux: { wallMs: { median: 2700, p95: 2800 }, durationMs: { median: 1500, p95: 1600 } },
          },
        },
      },
    });
    const merged = mergeBaselineUpdate(existing, results, {
      commit: COMMIT,
      measuredAt: '2026-12-04T00:00:00.000Z',
    });

    const wall = merged.ratchetBounds['mirror.crud-demo.flux.wallMedianMs'];
    expect(wall.baselineMs).toBe(2700);
    expect(wall.previousMs).toBe(3000);
    expect(wall.maxAllowedMs).toBe(maxAllowed(2700));
    expect(Math.abs(wall.maxAllowedMs - 2700 * 1.05)).toBeLessThanOrEqual(0.02);

    const dur = merged.ratchetBounds['mirror.crud-demo.flux.durMedianMs'];
    expect(dur.baselineMs).toBe(1500);
    expect(dur.previousMs).toBe(1600);

    expect(
      (merged.mirrorScenarios as Record<string, { flux: { wallMs: { median: number } } }>)[
        'crud-demo'
      ].flux.wallMs.median,
    ).toBe(2700);
    expect(merged.measuredAt).toBe('2026-12-04T00:00:00.000Z');
    expect(merged.commit).toBe(COMMIT);
  });

  it('preserves fullSuite and unmeasured scenario slots intact on a single-scenario flux-only update', () => {
    const existing = makeBaseline();
    const fullSuiteBefore = JSON.parse(JSON.stringify(existing.fullSuite));
    const kanbanBefore = JSON.parse(JSON.stringify(existing.mirrorScenarios['kanban-demo']));
    const inputBefore = JSON.parse(JSON.stringify(existing.mirrorScenarios['input-suggest']));
    const boundsBefore = JSON.parse(JSON.stringify(existing.ratchetBounds));

    const results = makeHarnessResults({
      scenarios: {
        'crud-demo': {
          summary: {
            flux: { wallMs: { median: 2700, p95: 2800 }, durationMs: { median: 1500, p95: 1600 } },
          },
        },
      },
    });
    const merged = mergeBaselineUpdate(existing, results, { commit: COMMIT });

    expect(merged.fullSuite).toEqual(fullSuiteBefore);
    expect(merged.mirrorScenarios['kanban-demo']).toEqual(kanbanBefore);
    expect(merged.mirrorScenarios['input-suggest']).toEqual(inputBefore);
    for (const key of CONTROLLED_METRIC_KEYS.filter((k) => !k.startsWith('mirror.crud-demo.'))) {
      expect(merged.ratchetBounds[key]).toEqual(boundsBefore[key]);
    }
    // the measured ratchet key itself moved
    expect(merged.ratchetBounds['mirror.crud-demo.flux.wallMedianMs']).not.toEqual(
      boundsBefore['mirror.crud-demo.flux.wallMedianMs'],
    );
  });

  it('keeps the reference playwright/cypress slots of a measured scenario untouched by a flux-only merge', () => {
    const existing = makeBaseline();
    const pwBefore = existing.mirrorScenarios['crud-demo'].playwright;
    const cyBefore = existing.mirrorScenarios['crud-demo'].cypress;
    const results = makeHarnessResults({
      scenarios: {
        'crud-demo': {
          summary: {
            flux: { wallMs: { median: 2700, p95: 2800 }, durationMs: { median: 1500, p95: 1600 } },
            playwright: pwBefore,
            cypress: cyBefore,
          },
        },
      },
    });
    const merged = mergeBaselineUpdate(existing, results, { commit: COMMIT });
    expect(merged.mirrorScenarios['crud-demo'].playwright).toEqual(pwBefore);
    expect(merged.mirrorScenarios['crud-demo'].cypress).toEqual(cyBefore);
  });

  it('refuses to merge a regressed candidate exceeding baselineMs * (1 + tolerance) so offline gate cannot be poisoned', () => {
    const existing = makeBaseline();
    const results = makeHarnessResults({
      scenarios: {
        'crud-demo': {
          summary: {
            // crud-demo baseline wall median is 3000ms (maxAllowedMs 3150ms); 3600ms is +20% regression
            flux: { wallMs: { median: 3600, p95: 3700 }, durationMs: { median: 1600, p95: 1700 } },
          },
        },
      },
    });
    expect(() => mergeBaselineUpdate(existing, results, { commit: COMMIT })).toThrow(
      /regression|exceeds|maxAllowedMs/i,
    );
    // existing baseline must remain unmutated
    expect(existing.ratchetBounds['mirror.crud-demo.flux.wallMedianMs'].baselineMs).toBe(3000);
    expect(existing.ratchetBounds['mirror.crud-demo.flux.wallMedianMs'].previousMs).toBeNull();
  });

  it('allows merge when candidate is within tolerance (+4.9%) and preserves validatePerfBaseline pass', () => {
    const existing = makeBaseline();
    const results = makeHarnessResults({
      scenarios: {
        'crud-demo': {
          summary: {
            flux: { wallMs: { median: 3140, p95: 3200 }, durationMs: { median: 1600, p95: 1700 } },
          },
        },
      },
    });
    const merged = mergeBaselineUpdate(existing, results, { commit: COMMIT });
    expect(merged.ratchetBounds['mirror.crud-demo.flux.wallMedianMs'].baselineMs).toBe(3140);
    expect(merged.ratchetBounds['mirror.crud-demo.flux.wallMedianMs'].previousMs).toBe(3000);
    expect(validatePerfBaseline(merged, { samplesOk: true }).ok).toBe(true);
  });
});
