import { describe, expect, it } from 'vitest';
import {
  computeFlakeStats,
  computeTrend,
  formatFlakeSummary,
  type FlakeRunInput,
} from './flake-stats.js';

function runOf(
  statuses: Record<string, string>,
  extra: { runId?: string; startedAt?: string; durationMs?: number } = {},
): FlakeRunInput {
  return {
    ...extra,
    results: Object.entries(statuses).map(([spec, status]) => ({ spec, status })),
  };
}

describe('computeFlakeStats (TR5 Phase 2)', () => {
  it('classifies all four categories with tuned thresholds', () => {
    const runs: FlakeRunInput[] = [
      runOf({
        'stable.flux-spec.ts': 'passed',
        'flaky.flux-spec.ts': 'passed',
        'transient.flux-spec.ts': 'passed',
        'chronic.flux-spec.ts': 'passed',
      }),
      runOf({
        'stable.flux-spec.ts': 'passed',
        'flaky.flux-spec.ts': 'failed',
        'transient.flux-spec.ts': 'failed',
        'chronic.flux-spec.ts': 'failed',
      }),
      runOf({
        'stable.flux-spec.ts': 'passed',
        'flaky.flux-spec.ts': 'passed',
        'transient.flux-spec.ts': 'passed',
        'chronic.flux-spec.ts': 'failed',
      }),
      runOf({
        'stable.flux-spec.ts': 'passed',
        'flaky.flux-spec.ts': 'failed',
        'transient.flux-spec.ts': 'passed',
        'chronic.flux-spec.ts': 'failed',
      }),
      runOf({
        'stable.flux-spec.ts': 'passed',
        'flaky.flux-spec.ts': 'passed',
        'transient.flux-spec.ts': 'passed',
        'chronic.flux-spec.ts': 'failed',
      }),
    ];

    const stats = computeFlakeStats(runs, 20);
    const bySpec = new Map(stats.map((s) => [s.spec, s]));

    expect(bySpec.get('stable.flux-spec.ts')).toMatchObject({
      classification: 'stable-pass',
      flakeRate: 0,
      passed: 5,
      failed: 0,
      transitions: 0,
    });
    expect(bySpec.get('flaky.flux-spec.ts')).toMatchObject({
      classification: 'flake',
      flakeRate: 1,
      passed: 3,
      failed: 2,
      transitions: 4,
    });
    expect(bySpec.get('transient.flux-spec.ts')).toMatchObject({
      classification: 'transient-red',
      passed: 4,
      failed: 1,
      transitions: 2,
    });
    expect(bySpec.get('chronic.flux-spec.ts')).toMatchObject({
      classification: 'persistent-red',
      passed: 1,
      failed: 4,
      transitions: 1,
    });
    // Severity ordering: flake before persistent-red before transient-red before stable-pass
    expect(stats.map((s) => s.spec)).toEqual([
      'flaky.flux-spec.ts',
      'chronic.flux-spec.ts',
      'transient.flux-spec.ts',
      'stable.flux-spec.ts',
    ]);
  });

  it('handles oscillation edge cases (F-P-F = flake; 5/6 red ending red = persistent-red; single red episode recovered = transient-red)', () => {
    const fpf = computeFlakeStats(
      [
        runOf({ 'a.flux-spec.ts': 'failed' }),
        runOf({ 'a.flux-spec.ts': 'passed' }),
        runOf({ 'a.flux-spec.ts': 'failed' }),
      ],
      10,
    );
    expect(fpf[0]!.classification).toBe('flake');
    expect(fpf[0]!.flakeRate).toBe(1);

    const mostlyRed = computeFlakeStats(
      [
        runOf({ 'b.flux-spec.ts': 'failed' }),
        runOf({ 'b.flux-spec.ts': 'failed' }),
        runOf({ 'b.flux-spec.ts': 'failed' }),
        runOf({ 'b.flux-spec.ts': 'failed' }),
        runOf({ 'b.flux-spec.ts': 'passed' }),
        runOf({ 'b.flux-spec.ts': 'failed' }),
      ],
      10,
    );
    expect(mostlyRed[0]!.classification).toBe('persistent-red');

    const twoFailStreakRecovered = computeFlakeStats(
      [
        runOf({ 'c.flux-spec.ts': 'passed' }),
        runOf({ 'c.flux-spec.ts': 'failed' }),
        runOf({ 'c.flux-spec.ts': 'failed' }),
        runOf({ 'c.flux-spec.ts': 'passed' }),
        runOf({ 'c.flux-spec.ts': 'passed' }),
      ],
      10,
    );
    expect(twoFailStreakRecovered[0]!.classification).toBe('transient-red');
  });

  it('respects window boundary, omits specs absent from the window, and normalizes newest-first startedAt order', () => {
    // Passed newest-first (as listRunHistory returns)
    const runs: FlakeRunInput[] = [
      runOf({ 'active.flux-spec.ts': 'passed' }, { startedAt: '2026-11-28T05:00:00.000Z' }),
      runOf({ 'active.flux-spec.ts': 'passed' }, { startedAt: '2026-11-28T04:00:00.000Z' }),
      runOf({ 'active.flux-spec.ts': 'passed' }, { startedAt: '2026-11-28T03:00:00.000Z' }),
      runOf({ 'active.flux-spec.ts': 'failed', 'old-only.flux-spec.ts': 'failed' }, { startedAt: '2026-11-28T02:00:00.000Z' }),
      runOf({ 'active.flux-spec.ts': 'passed', 'old-only.flux-spec.ts': 'passed' }, { startedAt: '2026-11-28T01:00:00.000Z' }),
    ];

    const stats = computeFlakeStats(runs, 3);
    expect(stats).toHaveLength(1);
    expect(stats[0]!.spec).toBe('active.flux-spec.ts');
    expect(stats[0]!.classification).toBe('stable-pass');
    expect(stats[0]!.runs).toBe(3);

    expect(computeFlakeStats([], 20)).toEqual([]);
    expect(computeFlakeStats(runs, 0)).toEqual([]);
  });

  it('formats terminal flake summary highlighting flaky and persistent-red specs', () => {
    const stats = computeFlakeStats(
      [
        runOf({ 'a.flux-spec.ts': 'passed', 'b.flux-spec.ts': 'failed' }),
        runOf({ 'a.flux-spec.ts': 'failed', 'b.flux-spec.ts': 'failed' }),
        runOf({ 'a.flux-spec.ts': 'passed', 'b.flux-spec.ts': 'failed' }),
        runOf({ 'a.flux-spec.ts': 'failed', 'b.flux-spec.ts': 'failed' }),
      ],
      10,
    );
    const text = formatFlakeSummary(stats, 4, 10);
    expect(text).toContain('flake summary');
    expect(text).toContain('a.flux-spec.ts');
    expect(text).toContain('[flake]');
    expect(text).toContain('b.flux-spec.ts');
    expect(text).toContain('[persistent-red]');

    expect(formatFlakeSummary([], 0, 20)).toContain('no run history');
  });
});

describe('computeTrend (TR5 Phase 3)', () => {
  it('computes duration direction (up/down/flat) and failureTop ranking', () => {
    const slowing: FlakeRunInput[] = [
      runOf({ 'a.flux-spec.ts': 'failed', 'b.flux-spec.ts': 'passed' }, { runId: 'r1', startedAt: '2026-11-28T01:00:00Z', durationMs: 100 }),
      runOf({ 'a.flux-spec.ts': 'failed', 'b.flux-spec.ts': 'failed' }, { runId: 'r2', startedAt: '2026-11-28T02:00:00Z', durationMs: 110 }),
      runOf({ 'a.flux-spec.ts': 'failed', 'b.flux-spec.ts': 'passed' }, { runId: 'r3', startedAt: '2026-11-28T03:00:00Z', durationMs: 200 }),
      runOf({ 'a.flux-spec.ts': 'passed', 'b.flux-spec.ts': 'passed' }, { runId: 'r4', startedAt: '2026-11-28T04:00:00Z', durationMs: 220 }),
    ];
    const upTrend = computeTrend(slowing, 10);
    expect(upTrend.direction).toBe('up');
    expect(upTrend.deltaRatio).toBeGreaterThan(0.5);
    expect(upTrend.runsAnalyzed).toBe(4);
    expect(upTrend.minDurationMs).toBe(100);
    expect(upTrend.maxDurationMs).toBe(220);
    expect(upTrend.series.map((p) => p.runId)).toEqual(['r1', 'r2', 'r3', 'r4']);
    expect(upTrend.failureTop).toEqual([
      { spec: 'a.flux-spec.ts', failures: 3, runs: 4, failRate: 0.75 },
      { spec: 'b.flux-spec.ts', failures: 1, runs: 4, failRate: 0.25 },
    ]);

    const speeding: FlakeRunInput[] = [
      runOf({ 'a.flux-spec.ts': 'passed' }, { runId: 'r1', startedAt: '2026-11-28T01:00:00Z', durationMs: 400 }),
      runOf({ 'a.flux-spec.ts': 'passed' }, { runId: 'r2', startedAt: '2026-11-28T02:00:00Z', durationMs: 380 }),
      runOf({ 'a.flux-spec.ts': 'passed' }, { runId: 'r3', startedAt: '2026-11-28T03:00:00Z', durationMs: 200 }),
      runOf({ 'a.flux-spec.ts': 'passed' }, { runId: 'r4', startedAt: '2026-11-28T04:00:00Z', durationMs: 180 }),
    ];
    expect(computeTrend(speeding, 10).direction).toBe('down');
    expect(computeTrend(speeding, 10).failureTop).toEqual([]);

    const steady: FlakeRunInput[] = [
      runOf({ 'a.flux-spec.ts': 'passed' }, { runId: 'r1', startedAt: '2026-11-28T01:00:00Z', durationMs: 100 }),
      runOf({ 'a.flux-spec.ts': 'passed' }, { runId: 'r2', startedAt: '2026-11-28T02:00:00Z', durationMs: 102 }),
      runOf({ 'a.flux-spec.ts': 'passed' }, { runId: 'r3', startedAt: '2026-11-28T03:00:00Z', durationMs: 99 }),
      runOf({ 'a.flux-spec.ts': 'passed' }, { runId: 'r4', startedAt: '2026-11-28T04:00:00Z', durationMs: 103 }),
    ];
    expect(computeTrend(steady, 10).direction).toBe('flat');

    const empty = computeTrend([], 10);
    expect(empty.direction).toBe('flat');
    expect(empty.runsAnalyzed).toBe(0);
    expect(empty.series).toEqual([]);
    expect(empty.failureTop).toEqual([]);
  });
});
