import { statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadRecentRunRecords } from './run-history.js';

export interface ShardOptions {
  /** 1-based shard index (1 <= index <= total). */
  index: number;
  /** Total number of shards (>= 1). */
  total: number;
}

export interface ResolveWorkerPlanInput {
  specCount: number;
  workers?: number;
  serial?: boolean;
  multiInstance?: boolean;
  reuseBrowser?: boolean;
  retries?: number;
  failFast?: boolean;
  shard?: ShardOptions;
  /** Override CPU core count for deterministic unit tests; defaults to os.cpus().length. */
  cpuCount?: number;
}

export interface ResolvedWorkerPlan {
  workers: number;
  multiInstance: boolean;
  reuseBrowser: boolean;
  retries: number;
  failFast: boolean;
  shard?: ShardOptions;
  /** Optional CLI notice emitted when --serial or --no-multi-instance overrides --workers N. */
  notice?: string;
}

export interface OrderedSpecEntry {
  specPath: string;
  originalIndex: number;
  weight: number;
}

export interface ShardedSpecPlan {
  /** Dispatch order: LPT descending by estimated weight (ties broken by originalIndex). */
  dispatchOrder: OrderedSpecEntry[];
  /** Output order: selected specs sorted by originalIndex ascending. */
  inputOrder: OrderedSpecEntry[];
}

export function parseShardOption(raw: string | undefined): ShardOptions | null {
  if (!raw || raw.startsWith('--')) return null;
  const parts = raw.split('/');
  if (parts.length !== 2) return null;
  const [rawIndex, rawTotal] = parts;
  if (!rawIndex || !rawTotal || !/^\d+$/.test(rawIndex) || !/^\d+$/.test(rawTotal)) return null;
  const index = Number(rawIndex);
  const total = Number(rawTotal);
  if (
    !Number.isInteger(index) ||
    !Number.isInteger(total) ||
    total < 1 ||
    index < 1 ||
    index > total
  ) {
    return null;
  }
  return { index, total };
}

export function resolveWorkerPlan(input: ResolveWorkerPlanInput): ResolvedWorkerPlan {
  if (input.workers !== undefined) {
    if (!Number.isInteger(input.workers) || input.workers < 1) {
      throw new Error(
        `flux-test: --workers requires a positive integer, got ${String(input.workers)}`,
      );
    }
  }
  if (input.retries !== undefined) {
    if (!Number.isInteger(input.retries) || input.retries < 0) {
      throw new Error(
        `flux-test: --retries requires a non-negative integer, got ${String(input.retries)}`,
      );
    }
  }
  if (input.shard !== undefined) {
    const { index, total } = input.shard;
    if (
      !Number.isInteger(index) ||
      !Number.isInteger(total) ||
      total < 1 ||
      index < 1 ||
      index > total
    ) {
      throw new Error(
        `flux-test: --shard requires 1-based i/n with 1 <= i <= n, got ${String(index)}/${String(total)}`,
      );
    }
  }

  const cpuCount = input.cpuCount ?? os.cpus().length;
  const multiInstance = input.multiInstance !== false;
  const reuseBrowser = input.reuseBrowser !== false;
  const retries = input.retries ?? 0;
  const failFast = input.failFast === true;

  let workers: number;
  let notice: string | undefined;

  // Precedence: --serial > --no-multi-instance > --workers N
  if (input.serial === true) {
    workers = 1;
    if (input.workers !== undefined || input.multiInstance === false) {
      notice = 'flux-test: --serial wins, workers forced to 1';
    }
  } else if (!multiInstance) {
    workers = 1;
    if (input.workers !== undefined) {
      notice = 'flux-test: --no-multi-instance wins, workers forced to 1';
    }
  } else {
    const defaultWorkers = Math.min(4, Math.max(2, Math.floor(cpuCount / 4)));
    const requested = input.workers ?? defaultWorkers;
    workers = input.specCount <= 1 ? 1 : Math.min(requested, input.specCount);
  }

  return {
    workers,
    multiInstance,
    reuseBrowser,
    retries,
    failFast,
    ...(input.shard ? { shard: input.shard } : {}),
    ...(notice ? { notice } : {}),
  };
}

function defaultGetFileSize(specPath: string): number {
  try {
    return statSync(specPath).size;
  } catch {
    return 0;
  }
}

function lookupHistoricalDuration(
  historicalDurations: ReadonlyMap<string, number> | Record<string, number> | undefined,
  specPath: string,
): number | undefined {
  if (!historicalDurations) return undefined;
  const base = path.basename(specPath);
  const val =
    historicalDurations instanceof Map
      ? (historicalDurations.get(base) ?? historicalDurations.get(specPath))
      : ((historicalDurations as Record<string, number>)[base] ??
        (historicalDurations as Record<string, number>)[specPath]);
  return typeof val === 'number' && Number.isFinite(val) && val > 0 ? val : undefined;
}

export function applyShardAndOrder(
  specPaths: string[],
  options: {
    shard?: ShardOptions;
    historicalDurations?: ReadonlyMap<string, number> | Record<string, number>;
    getFileSize?: (specPath: string) => number;
  } = {},
): ShardedSpecPlan {
  const getFileSize = options.getFileSize ?? defaultGetFileSize;
  const entries: OrderedSpecEntry[] = specPaths.map((specPath, originalIndex) => {
    const hist = lookupHistoricalDuration(options.historicalDurations, specPath);
    const weight = hist ?? getFileSize(specPath);
    return { specPath, originalIndex, weight };
  });

  // LPT descending by weight; ties broken deterministically by originalIndex ascending.
  const lptSorted = [...entries].sort((a, b) => {
    if (b.weight !== a.weight) return b.weight - a.weight;
    return a.originalIndex - b.originalIndex;
  });

  let selected = lptSorted;
  if (options.shard) {
    const { index, total } = options.shard;
    if (
      !Number.isInteger(index) ||
      !Number.isInteger(total) ||
      total < 1 ||
      index < 1 ||
      index > total
    ) {
      throw new Error(
        `flux-test: --shard requires 1-based i/n with 1 <= i <= n, got ${String(index)}/${String(total)}`,
      );
    }
    const targetRemainder = index - 1;
    selected = lptSorted.filter((_, k) => k % total === targetRemainder);
  }

  const inputOrder = [...selected].sort((a, b) => a.originalIndex - b.originalIndex);
  return { dispatchOrder: selected, inputOrder };
}

/**
 * Load recent per-spec median durations from run-history for LPT scheduling.
 * Returns an empty map when no history exists or reading fails.
 */
export function loadHistoricalSpecDurations(runsDir?: string, window = 5): Map<string, number> {
  const samples = new Map<string, number[]>();
  try {
    const { records } = loadRecentRunRecords(runsDir, window);
    for (const record of records) {
      for (const res of record.results ?? []) {
        if (
          typeof res.spec === 'string' &&
          typeof res.durationMs === 'number' &&
          Number.isFinite(res.durationMs) &&
          res.durationMs > 0
        ) {
          let list = samples.get(res.spec);
          if (!list) {
            list = [];
            samples.set(res.spec, list);
          }
          list.push(res.durationMs);
        }
      }
    }
  } catch {
    return new Map();
  }
  const medians = new Map<string, number>();
  for (const [spec, list] of samples) {
    list.sort((a, b) => a - b);
    medians.set(spec, list[Math.floor(list.length / 2)]!);
  }
  return medians;
}
