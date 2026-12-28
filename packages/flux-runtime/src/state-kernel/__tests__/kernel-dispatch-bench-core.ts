/**
 * Pure logic for the FW-12 dual-backend kernel dispatch micro-benchmark
 * (plan docs/plans/2026-12-28-fw12-kernel-dispatch-bench-plan.md). Constructs
 * only parameters and sequences — real kernel loading lives in
 * kernel-dispatch.bench.ts. Workload calibers are pinned to the 2026-12-27
 * ad-hoc benchmark (docs/logs/2026/12-27.md) so before-numbers stay comparable.
 */

interface DispatchWrite {
  key: string;
  value: number;
}

export interface KernelDispatchWorkload {
  id: 'W1' | 'W2' | 'W3';
  label: string;
  keyCount: number;
  subscribers: string[];
  writes: DispatchWrite[];
  pipelineFields?: string[];
}

interface NotificationCounts {
  signal: number[];
  stageA: number[];
}

interface RunSummary {
  min: number;
  median: number;
  notificationsEquivalent: boolean;
  notificationFail: boolean;
}

// Numerical-Recipes LCG (a=1664525, c=1013904223, m=2^32) — fixed seed gives a
// reproducible uint32 sequence shared by both backends.
export function lcgSequence(seed: number, count: number): number[] {
  const out: number[] = [];
  let state = seed >>> 0;
  for (let i = 0; i < count; i += 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    out.push(state);
  }
  return out;
}

const RECORD_KEY_COUNT = 400;
const EXACT_SUBSCRIBER_COUNT = 200;
const WRITE_COUNT = 2000;
const PIPELINE_WRITE_COUNT = 500;
const PIPELINE_FIELDS = ['title', 'count', 'locked'];
const FIXED_SEED = 0x9e3779b9;

interface StoreChannelWorkload {
  id: 'W4';
  label: string;
  keyCount: number;
  subscribers: string[];
  writes: DispatchWrite[];
}

const STORE_CHANNEL_KEY_COUNT = 400;
const STORE_CHANNEL_SUBSCRIBER_COUNT = 200;
const STORE_CHANNEL_WRITE_COUNT = 500;

/**
 * FW-1 store-channel workload (plan
 * docs/plans/2026-12-28-fw1-store-channel-deps-index-plan.md): static deps ×
 * N subscribers × M business writes through a kernel scope store, dual
 * channel (deps-indexed vs wildcard alwaysBucket) comparison. Same fixed-seed
 * LCG family as W1–W3 so the numbers stay reproducible.
 */
export function buildStoreChannelWorkload(): StoreChannelWorkload {
  const keys = Array.from({ length: STORE_CHANNEL_KEY_COUNT }, (_, i) => `record-${i}`);
  const subscribers = Array.from(
    { length: STORE_CHANNEL_SUBSCRIBER_COUNT },
    (_, i) => keys[(i * 2) % STORE_CHANNEL_KEY_COUNT]!,
  );
  const rand = lcgSequence(FIXED_SEED + 1, STORE_CHANNEL_WRITE_COUNT);
  const writes: DispatchWrite[] = rand.map((n) => ({
    key: keys[n % STORE_CHANNEL_KEY_COUNT]!,
    value: n % 1000,
  }));
  return {
    id: 'W4',
    label: 'store-channel-static-deps',
    keyCount: STORE_CHANNEL_KEY_COUNT,
    subscribers,
    writes,
  };
}

export function buildWorkloads(): { W1: KernelDispatchWorkload; W2: KernelDispatchWorkload; W3: KernelDispatchWorkload } {
  const keys = Array.from({ length: RECORD_KEY_COUNT }, (_, i) => `record-${i}`);
  const exactSubscribers = keys.slice(0, EXACT_SUBSCRIBER_COUNT);
  const rand = lcgSequence(FIXED_SEED, WRITE_COUNT);
  const writes: DispatchWrite[] = rand.map((n) => ({
    key: keys[n % RECORD_KEY_COUNT],
    value: n % 1000,
  }));

  const W1: KernelDispatchWorkload = {
    id: 'W1',
    label: 'exact-subscribers',
    keyCount: RECORD_KEY_COUNT,
    subscribers: [...exactSubscribers],
    writes,
  };

  const W2: KernelDispatchWorkload = {
    id: 'W2',
    label: 'wildcard-subscriber',
    keyCount: RECORD_KEY_COUNT,
    subscribers: ['*'],
    writes: writes.map((w) => ({ ...w })),
  };

  const pipelineRand = lcgSequence(FIXED_SEED, PIPELINE_WRITE_COUNT);
  const W3: KernelDispatchWorkload = {
    id: 'W3',
    label: 'node-runtime-interpolation',
    keyCount: PIPELINE_FIELDS.length,
    subscribers: [],
    writes: pipelineRand.map((n, i) => ({
      key: PIPELINE_FIELDS[i % PIPELINE_FIELDS.length],
      value: n % 1000,
    })),
    pipelineFields: [...PIPELINE_FIELDS],
  };

  return { W1, W2, W3 };
}

export function summarizeRuns(samples: number[], notifications?: NotificationCounts): RunSummary {
  const sorted = [...samples].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median =
    sorted.length === 0 ? 0 : sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];

  let notificationsEquivalent = true;
  if (notifications) {
    const { signal, stageA } = notifications;
    notificationsEquivalent =
      signal.length === stageA.length && signal.every((count, i) => count === stageA[i]);
  }

  return {
    min: sorted.length === 0 ? 0 : sorted[0],
    median,
    notificationsEquivalent,
    notificationFail: !notificationsEquivalent,
  };
}

// Minimal load-window helpers — FW-11 (scripts/bench/lib/load-window.mjs) is
// the normative source; this copy exists because packages may not import the
// repo-root scripts directory (typecheck has allowJs:false; dep-cruiser
// package boundary). Contract caliber: contract window load < 40.
const DEFAULT_MAX_LOAD = 40;

export function parseLoadAverage(text: string | undefined): number {
  const m = /load averages?: ([\d.]+)/.exec(String(text ?? ''));
  if (!m) return -1;
  const n = Number(m[1]);
  return Number.isFinite(n) ? n : -1;
}

export function isContractWindow(load: number, max: number = DEFAULT_MAX_LOAD): boolean {
  return Number.isFinite(load) && load >= 0 && load < max;
}
