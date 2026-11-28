import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { RunSummary, SpecResult, SpecDiagnostics } from './runner.js';
import type { UnattributedException } from './artifacts.js';
import { defaultRunsDir, createRunDir } from './run-dir.js';

export { defaultRunsDir, createRunDir };


export interface VisualArtifact {
  kind: 'screenshot-hash' | 'yiq-diff';
  baseHash?: string;
  actualHash?: string;
  diffRatio?: number;
  /** Deferred (Console v2 gallery; reopen = M3 capture pipeline persisting image refs):
   * the kernel capture channel persists base/actual PNGs next to results.json. */
  baseImageRef?: string;
  actualImageRef?: string;
  message: string;
}

interface RunHistorySpecResult extends SpecResult {
  visual?: VisualArtifact[];
  diagnostics?: SpecDiagnostics;
}

export interface RunHistoryRecord {
  runId: string;
  startedAt: string;
  durationMs: number;
  baseUrl: string;
  passed: number;
  failed: number;
  total: number;
  exitCode: number;
  results: RunHistorySpecResult[];
  /** Exceptions thrown outside any spec window (bootstrap / inter-spec gaps). */
  unattributedExceptions?: UnattributedException[];
}

export interface RunHistoryEntry {
  runId: string;
  startedAt: string;
  durationMs: number;
  baseUrl: string;
  passed: number;
  failed: number;
  total: number;
}

interface PersistRunHistoryOptions {
  summary: RunSummary;
  baseUrl: string;
  startedAt?: string;
  runsDir?: string;
  /** Pre-generated run id (RunSummary.runId from the runner's early run dir). */
  runId?: string;
  now?: () => Date;
}

/** Visual assertion evidence lives in failure messages today (hash=/diffRatio=
 * in the thrown error). Structured kernel capture events are the eventual
 * source; parsing the persisted message keeps the data plane read-only from
 * results.json without recomputation. */
export function extractVisualArtifacts(error?: { message?: string }): VisualArtifact[] {
  const message = error?.message ?? '';
  if (!message) return [];
  const artifacts: VisualArtifact[] = [];
  const hashMatches = [...message.matchAll(/(?:hash|baseHash|actualHash)[=:]([0-9a-f]{6,64})/g)];
  if (hashMatches.length >= 2) {
    artifacts.push({
      kind: 'screenshot-hash',
      baseHash: hashMatches[0]![1],
      actualHash: hashMatches[1]![1],
      message: message.slice(0, 500),
    });
  } else if (hashMatches.length === 1) {
    artifacts.push({ kind: 'screenshot-hash', actualHash: hashMatches[0]![1], message: message.slice(0, 500) });
  }
  for (const match of message.matchAll(/diffRatio[=:]\s*([0-9.]+)/g)) {
    artifacts.push({ kind: 'yiq-diff', diffRatio: Number(match[1]), message: message.slice(0, 500) });
  }
  return artifacts;
}

function slugFromSpecs(specs: Array<{ spec?: string }>): string {
  return (specs[0]?.spec?.replace(/\.flux-spec\.ts$/, '') ?? 'run').replace(/[^a-z0-9_-]+/gi, '-').slice(0, 60) || 'run';
}

export function persistRunHistory(options: PersistRunHistoryOptions): { runId: string; dir: string } {
  const now = options.now ?? (() => new Date());
  const startedAt = options.startedAt ?? now().toISOString();
  const stamp = startedAt.replace(/[:.]/g, '-');
  const runId = options.runId ?? `${stamp}-${slugFromSpecs(options.summary.results)}`;
  const runsDir = options.runsDir ?? defaultRunsDir();
  const dir = path.join(runsDir, runId);
  mkdirSync(dir, { recursive: true });
  const record: RunHistoryRecord = {
    runId,
    startedAt,
    durationMs: options.summary.results.reduce((acc, r) => acc + r.durationMs, 0),
    baseUrl: options.baseUrl,
    passed: options.summary.passed,
    failed: options.summary.failed,
    total: options.summary.results.length,
    exitCode: options.summary.exitCode,
    ...(options.summary.unattributedExceptions?.length ? { unattributedExceptions: options.summary.unattributedExceptions } : {}),
    results: options.summary.results.map((result) => ({
      ...result,
      visual: extractVisualArtifacts(result.error),
      ...(result.diagnostics ? { diagnostics: result.diagnostics } : {}),
    })),
  };
  writeFileSync(path.join(dir, 'results.json'), JSON.stringify(record, null, 2));
  return { runId, dir };
}

function isSafeRunId(runId: string): boolean {
  return /^[0-9A-Za-z._-]+$/.test(runId) && !runId.includes('..');
}

export function listRunHistory(runsDir?: string): RunHistoryEntry[] {
  const dir = runsDir ?? defaultRunsDir();
  if (!existsSync(dir)) return [];
  const entries: RunHistoryEntry[] = [];
  for (const name of readdirSync(dir)) {
    if (!isSafeRunId(name)) continue;
    const file = path.join(dir, name, 'results.json');
    if (!existsSync(file)) continue;
    try {
      const record = JSON.parse(readFileSync(file, 'utf8')) as RunHistoryRecord;
      entries.push({
        runId: record.runId,
        startedAt: record.startedAt,
        durationMs: record.durationMs,
        baseUrl: record.baseUrl,
        passed: record.passed,
        failed: record.failed,
        total: record.total,
      });
    } catch {
      // corrupt run dir — skip, history must never break the console
    }
  }
  return entries.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

export function readRunHistory(runId: string, runsDir?: string): RunHistoryRecord | null {
  if (!isSafeRunId(runId)) return null;
  const file = path.join(runsDir ?? defaultRunsDir(), runId, 'results.json');
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as RunHistoryRecord;
  } catch {
    return null;
  }
}

/** Resolve a file inside a run dir for artifact serving; null unless strictly inside. */
export function resolveRunArtifact(runId: string, fileName: string, runsDir?: string): string | null {
  if (!isSafeRunId(runId) || !/^[A-Za-z0-9._-]+$/.test(fileName) || fileName.includes('..')) return null;
  const dir = path.join(runsDir ?? defaultRunsDir(), runId);
  const file = path.join(dir, fileName);
  return file.startsWith(dir) && existsSync(file) ? file : null;
}
