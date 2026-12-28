import { describe, expect, it } from 'vitest';
import {
  buildStoreChannelWorkload,
  buildWorkloads,
  isContractWindow,
  lcgSequence,
  summarizeRuns,
} from './kernel-dispatch-bench-core.js';

describe('kernel-dispatch bench core: lcgSequence determinism', () => {
  it('same seed and count produce the identical sequence', () => {
    const a = lcgSequence(0x9e3779b9, 16);
    const b = lcgSequence(0x9e3779b9, 16);
    expect(a).toEqual(b);
    expect(a).toHaveLength(16);
  });

  it('sequences are consistent across call instances and differ across seeds', () => {
    const first = lcgSequence(42, 8);
    const second = lcgSequence(42, 8);
    expect(second[3]).toBe(first[3]);
    expect(lcgSequence(43, 8)).not.toEqual(first);
  });

  it('values stay within the uint32 range and are reproducible prefixes', () => {
    const seq = lcgSequence(7, 32);
    for (const value of seq) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(2 ** 32);
      expect(Number.isInteger(value)).toBe(true);
    }
    expect(lcgSequence(7, 8)).toEqual(seq.slice(0, 8));
  });
});

describe('kernel-dispatch bench core: workload contracts', () => {
  it('W1 = 400 keys + 200 exact-path subscribers × 2000 writes (2026-12-27 caliber)', () => {
    const { W1 } = buildWorkloads();
    expect(W1.keyCount).toBe(400);
    expect(W1.subscribers).toHaveLength(200);
    expect(W1.writes).toHaveLength(2000);
    for (const path of W1.subscribers) {
      expect(path).not.toBe('*');
    }
    for (const write of W1.writes) {
      expect(write.key).toMatch(/^record-\d+$/);
      expect(Number(write.key.slice('record-'.length))).toBeLessThan(400);
    }
  });

  it('W2 = the exact W1 write sequence × 1 wildcard subscriber', () => {
    const { W1, W2 } = buildWorkloads();
    expect(W2.keyCount).toBe(W1.keyCount);
    expect(W2.writes).toEqual(W1.writes);
    expect(W2.subscribers).toEqual(['*']);
  });

  it('W3 = node-runtime text interpolation pipeline × 500 writes (2026-12-27 caliber)', () => {
    const { W3 } = buildWorkloads();
    expect(W3.writes).toHaveLength(500);
    expect(W3.pipelineFields?.slice().sort()).toEqual(['count', 'locked', 'title']);
  });

  it('W4 = FW-1 store-channel workload: 400 keys + 200 static-deps subscribers × 500 writes', () => {
    const W4 = buildStoreChannelWorkload();
    expect(W4.keyCount).toBe(400);
    expect(W4.subscribers).toHaveLength(200);
    expect(W4.writes).toHaveLength(500);
    for (const path of W4.subscribers) {
      expect(path).toMatch(/^record-\d+$/);
    }
  });

  it('all workloads share the same fixed LCG seed → rebuild is byte-identical', () => {
    expect(buildWorkloads()).toEqual(buildWorkloads());
    expect(buildStoreChannelWorkload()).toEqual(buildStoreChannelWorkload());
  });
});

describe('kernel-dispatch bench core: summarizeRuns', () => {
  it('computes min and median over samples (median of middle pair for even counts)', () => {
    expect(summarizeRuns([5, 1, 9, 3])).toMatchObject({ min: 1, median: 4 });
    expect(summarizeRuns([7, 3, 11])).toMatchObject({ min: 3, median: 7 });
  });

  it('marks the notification-equivalence fail flag only on mismatch', () => {
    const equal = { signal: [1, 2, 3], stageA: [1, 2, 3] };
    expect(summarizeRuns([1], equal).notificationsEquivalent).toBe(true);
    expect(summarizeRuns([1], equal).notificationFail).toBe(false);

    const divergent = { signal: [1, 2, 3], stageA: [1, 2, 4] };
    expect(summarizeRuns([1], divergent).notificationsEquivalent).toBe(false);
    expect(summarizeRuns([1], divergent).notificationFail).toBe(true);

    const lengthMismatch = { signal: [1, 2], stageA: [1, 2, 3] };
    expect(summarizeRuns([1], lengthMismatch).notificationFail).toBe(true);

    expect(summarizeRuns([1]).notificationFail).toBe(false);
  });
});

describe('kernel-dispatch bench core: load-window judgment (FW-11 caliber)', () => {
  it('contract window is load < 40; unknown load (-1) is never a contract window', () => {
    expect(isContractWindow(0)).toBe(true);
    expect(isContractWindow(39.9)).toBe(true);
    expect(isContractWindow(40)).toBe(false);
    expect(isContractWindow(-1)).toBe(false);
  });

  it('rejects NaN / undefined load readings', () => {
    expect(isContractWindow(Number.NaN)).toBe(false);
  });
});
