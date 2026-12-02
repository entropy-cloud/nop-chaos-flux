import { describe, expect, it } from 'vitest';
import {
  applyShardAndOrder,
  parseShardOption,
  resolveWorkerPlan,
  type ShardOptions,
} from './worker-plan.js';

describe('resolveWorkerPlan', () => {
  it('computes default workers from cpuCount formula and caps by specCount', () => {
    expect(resolveWorkerPlan({ specCount: 10, cpuCount: 4 }).workers).toBe(2);
    expect(resolveWorkerPlan({ specCount: 10, cpuCount: 8 }).workers).toBe(2);
    expect(resolveWorkerPlan({ specCount: 10, cpuCount: 16 }).workers).toBe(4);
    expect(resolveWorkerPlan({ specCount: 10, cpuCount: 32 }).workers).toBe(4);
    expect(resolveWorkerPlan({ specCount: 1, cpuCount: 16 }).workers).toBe(1);
    expect(resolveWorkerPlan({ specCount: 3, cpuCount: 16 }).workers).toBe(3);
    expect(resolveWorkerPlan({ specCount: 2, workers: 8, cpuCount: 16 }).workers).toBe(2);
  });

  it('enforces conflict precedence --serial > --no-multi-instance > --workers N with notice', () => {
    const serialWins = resolveWorkerPlan({ specCount: 10, serial: true, workers: 4, cpuCount: 16 });
    expect(serialWins.workers).toBe(1);
    expect(serialWins.multiInstance).toBe(true);
    expect(serialWins.notice).toContain('--serial');

    const serialOverNoMulti = resolveWorkerPlan({
      specCount: 10,
      serial: true,
      multiInstance: false,
      workers: 4,
      cpuCount: 16,
    });
    expect(serialOverNoMulti.workers).toBe(1);
    expect(serialOverNoMulti.multiInstance).toBe(false);
    expect(serialOverNoMulti.notice).toContain('--serial');

    const noMultiWins = resolveWorkerPlan({
      specCount: 10,
      multiInstance: false,
      workers: 4,
      cpuCount: 16,
    });
    expect(noMultiWins.workers).toBe(1);
    expect(noMultiWins.multiInstance).toBe(false);
    expect(noMultiWins.notice).toContain('--no-multi-instance');

    const plainSerial = resolveWorkerPlan({ specCount: 10, serial: true, cpuCount: 16 });
    expect(plainSerial.workers).toBe(1);
    expect(plainSerial.notice).toBeUndefined();
  });

  it('defaults reuseBrowser=true, retries=0, failFast=false, multiInstance=true', () => {
    const plan = resolveWorkerPlan({ specCount: 5, cpuCount: 8 });
    expect(plan).toMatchObject({
      workers: 2,
      multiInstance: true,
      reuseBrowser: true,
      retries: 0,
      failFast: false,
    });
  });

  it('rejects invalid workers, retries, and shard values', () => {
    expect(() => resolveWorkerPlan({ specCount: 5, workers: 0 })).toThrow(/workers/);
    expect(() => resolveWorkerPlan({ specCount: 5, workers: -2 })).toThrow(/workers/);
    expect(() => resolveWorkerPlan({ specCount: 5, workers: 1.5 })).toThrow(/workers/);
    expect(() => resolveWorkerPlan({ specCount: 5, retries: -1 })).toThrow(/retries/);
    expect(() => resolveWorkerPlan({ specCount: 5, retries: 1.2 })).toThrow(/retries/);
    expect(() => resolveWorkerPlan({ specCount: 5, shard: { index: 0, total: 2 } })).toThrow(
      /shard/,
    );
    expect(() => resolveWorkerPlan({ specCount: 5, shard: { index: 3, total: 2 } })).toThrow(
      /shard/,
    );
    expect(() => resolveWorkerPlan({ specCount: 5, shard: { index: 1, total: 0 } })).toThrow(
      /shard/,
    );
  });
});

describe('parseShardOption', () => {
  it('parses valid 1-based i/n pairs and rejects malformed inputs', () => {
    expect(parseShardOption('1/3')).toEqual({ index: 1, total: 3 });
    expect(parseShardOption('3/3')).toEqual({ index: 3, total: 3 });
    expect(parseShardOption('0/3')).toBeNull();
    expect(parseShardOption('4/3')).toBeNull();
    expect(parseShardOption('1/0')).toBeNull();
    expect(parseShardOption('a/b')).toBeNull();
    expect(parseShardOption('1/2/3')).toBeNull();
    expect(parseShardOption(undefined)).toBeNull();
  });
});

describe('applyShardAndOrder (LPT + deterministic round-robin sharding)', () => {
  const specs = [
    '/specs/a.flux-spec.ts',
    '/specs/b.flux-spec.ts',
    '/specs/c.flux-spec.ts',
    '/specs/d.flux-spec.ts',
    '/specs/e.flux-spec.ts',
    '/specs/f.flux-spec.ts',
  ];

  it('orders dispatch by historical duration descending while preserving originalIndex for output ordering', () => {
    const history = new Map<string, number>([
      ['a.flux-spec.ts', 100],
      ['b.flux-spec.ts', 900],
      ['c.flux-spec.ts', 400],
      ['d.flux-spec.ts', 1200],
      ['e.flux-spec.ts', 400],
      ['f.flux-spec.ts', 50],
    ]);
    const ordered = applyShardAndOrder(specs, { historicalDurations: history });
    expect(ordered.dispatchOrder.map((e) => e.specPath)).toEqual([
      '/specs/d.flux-spec.ts',
      '/specs/b.flux-spec.ts',
      '/specs/c.flux-spec.ts',
      '/specs/e.flux-spec.ts',
      '/specs/a.flux-spec.ts',
      '/specs/f.flux-spec.ts',
    ]);
    // original input order preserved separately
    expect(ordered.inputOrder.map((e) => e.specPath)).toEqual(specs);
  });

  it('falls back to file size and then uniform weight when history is absent', () => {
    const sizes: Record<string, number> = {
      '/specs/a.flux-spec.ts': 10,
      '/specs/b.flux-spec.ts': 500,
      '/specs/c.flux-spec.ts': 250,
    };
    const bySize = applyShardAndOrder(specs.slice(0, 3), {
      getFileSize: (p) => sizes[p] ?? 0,
    });
    expect(bySize.dispatchOrder.map((e) => e.specPath)).toEqual([
      '/specs/b.flux-spec.ts',
      '/specs/c.flux-spec.ts',
      '/specs/a.flux-spec.ts',
    ]);

    const uniform = applyShardAndOrder(specs.slice(0, 3), {
      getFileSize: () => 0,
    });
    expect(uniform.dispatchOrder.map((e) => e.specPath)).toEqual(specs.slice(0, 3));
  });

  it('partitions LPT-sorted specs via deterministic round-robin with exact union and empty intersection', () => {
    const history = new Map<string, number>([
      ['a.flux-spec.ts', 100],
      ['b.flux-spec.ts', 900],
      ['c.flux-spec.ts', 400],
      ['d.flux-spec.ts', 1200],
      ['e.flux-spec.ts', 300],
      ['f.flux-spec.ts', 50],
    ]);
    const shardList: ShardOptions[] = [
      { index: 1, total: 3 },
      { index: 2, total: 3 },
      { index: 3, total: 3 },
    ];
    const parts = shardList.map((shard) =>
      applyShardAndOrder(specs, { shard, historicalDurations: history }).dispatchOrder.map(
        (e) => e.specPath,
      ),
    );
    // LPT order is [d(1200), b(900), c(400), e(300), a(100), f(50)]
    // Round-robin: shard 1 -> [d, e], shard 2 -> [b, a], shard 3 -> [c, f]
    expect(parts[0]).toEqual(['/specs/d.flux-spec.ts', '/specs/e.flux-spec.ts']);
    expect(parts[1]).toEqual(['/specs/b.flux-spec.ts', '/specs/a.flux-spec.ts']);
    expect(parts[2]).toEqual(['/specs/c.flux-spec.ts', '/specs/f.flux-spec.ts']);

    const flat = parts.flat();
    expect(new Set(flat).size).toBe(specs.length);
    expect(new Set(flat)).toEqual(new Set(specs));

    // Deterministic across repeated calls
    const repeat = applyShardAndOrder(specs, {
      shard: { index: 2, total: 3 },
      historicalDurations: history,
    });
    expect(repeat.dispatchOrder.map((e) => e.specPath)).toEqual(parts[1]);
    // inputOrder of shard 2 preserves original input ordering [a, b]
    expect(repeat.inputOrder.map((e) => e.specPath)).toEqual([
      '/specs/a.flux-spec.ts',
      '/specs/b.flux-spec.ts',
    ]);
  });
});
