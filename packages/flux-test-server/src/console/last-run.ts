/**
 * WT13 P3 last-run cache: the launchpad row badge reads the newest verdict
 * each spec got from `/api/runs` history. The list endpoint carries only run
 * summaries, so the derivation walks run summaries newest-first (each run's
 * detail is one bounded fetch) until every spec has an answer or a small
 * window is exhausted — a spec that last ran 30 runs ago correctly shows `—`
 * instead of resurrecting a stale verdict.
 */

import type { ViewerStatus } from '../reporters/viewer/types.js';
import type { RunRecordTestLike } from './stack-frame.js';

export type LastRunStatus = ViewerStatus;

export interface RunListEntryLike {
  runId: string;
}

export interface RunDetailSpecLike {
  spec: string;
  status: string;
  error?: { message?: string; stack?: string };
  tests?: RunRecordTestLike[];
}

export interface LastRunDetail {
  runId?: string;
  results?: RunDetailSpecLike[];
}

export const DEFAULT_LAST_RUN_WINDOW = 5;

export interface LastRunSummary {
  status: LastRunStatus;
  runId: string;
  durationMs?: number;
}

const STATUSES: ReadonlySet<string> = new Set(['passed', 'failed', 'timeout', 'expected-failure']);

/** Fold run details (newest run first) into `spec → newest verdict`. */
export function foldLastRuns(detailsNewestFirst: Array<{ runId: string; results: RunDetailSpecLike[] }>, specs: string[]): Map<string, LastRunSummary> {
  const wanted = new Set(specs);
  const out = new Map<string, LastRunSummary>();
  for (const detail of detailsNewestFirst) {
    for (const result of detail.results) {
      if (!wanted.has(result.spec) || out.has(result.spec)) continue;
      if (!STATUSES.has(result.status)) continue;
      out.set(result.spec, { status: result.status as LastRunStatus, runId: detail.runId });
    }
  }
  return out;
}

/** Fold a live run's results (just finished in this page) over the cached map. */
export function applyRunResults(cache: Map<string, LastRunSummary>, runId: string | undefined, results: Array<{ spec: string; status: string }>): Map<string, LastRunSummary> {
  const next = new Map(cache);
  for (const result of results) {
    if (!STATUSES.has(result.status)) continue;
    next.set(result.spec, { status: result.status as LastRunStatus, runId: runId ?? 'live' });
  }
  return next;
}

/**
 * Fetch the newest verdicts for `specs`. Missing/failed run detail fetches
 * are skipped (a corrupt run dir must not blank out older answers); the
 * window bounds the request count for a 249-spec launchpad.
 */
export async function loadLastRuns(
  specs: string[],
  fetcher: (url: string) => Promise<{ ok: boolean; json: () => Promise<unknown> }> = (url) => fetch(url),
  window = DEFAULT_LAST_RUN_WINDOW,
): Promise<Map<string, LastRunSummary>> {
  const listRes = await fetcher('/__flux_test__/api/runs');
  if (!listRes.ok) return new Map();
  const list = (await listRes.json()) as { runs?: RunListEntryLike[] };
  const runIds = (list.runs ?? []).slice(0, window).map((entry) => entry.runId);
  if (runIds.length === 0) return new Map();
  const details: Array<{ runId: string; results: RunDetailSpecLike[] }> = [];
  for (const runId of runIds) {
    try {
      const res = await fetcher(`/__flux_test__/api/runs/${encodeURIComponent(runId)}`);
      if (!res.ok) continue;
      const detail = (await res.json()) as { runId?: string; results?: RunDetailSpecLike[] };
      if (Array.isArray(detail.results)) details.push({ runId: detail.runId ?? runId, results: detail.results });
    } catch {
      // one unreadable run must not blank the whole cache
    }
  }
  return foldLastRuns(details, specs);
}

/** Badge label/tier for the row badge (single owner of the mapping). */
export function lastRunBadge(summary: LastRunSummary | undefined): { label: string; tier: 'pass' | 'fail' | 'timeout' | 'none' } {
  if (!summary) return { label: '—', tier: 'none' };
  if (summary.status === 'passed') return { label: 'passed', tier: 'pass' };
  if (summary.status === 'timeout') return { label: 'timeout', tier: 'timeout' };
  if (summary.status === 'expected-failure') return { label: 'xfail', tier: 'none' };
  return { label: 'failed', tier: 'fail' };
}
