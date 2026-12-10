import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { RunSummary, SpecResult, SpecDiagnostics } from './runner-types.js';
import type { UnattributedException } from './artifacts.js';
import { defaultRunsDir, createRunDir } from './run-dir.js';

export { defaultRunsDir, createRunDir };

export type RunHistoryMode = 'spec' | 'dir' | 'full';

export const DEFAULT_HISTORY_RETENTION_MAX = 200;
const RUNS_INDEX_FILE = 'runs-index.json';
const RUN_ID_DIR_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}(?:-\d{3})?Z-[0-9A-Za-z._-]+$/;
let tempWriteCounter = 0;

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
  mode?: RunHistoryMode;
  branch?: string;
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
  mode?: RunHistoryMode;
  branch?: string;
}

interface RunsIndexFile {
  version: 1;
  updatedAt: string;
  entries: RunHistoryEntry[];
}

interface PersistRunHistoryOptions {
  summary: RunSummary;
  baseUrl: string;
  startedAt?: string;
  runsDir?: string;
  /** Pre-generated run id (RunSummary.runId from the runner's early run dir). */
  runId?: string;
  mode?: RunHistoryMode;
  branch?: string;
  now?: () => Date;
}

export interface RetentionOptions {
  /** Max managed runs to retain (default 200; <= 0 disables count-based cleanup). */
  maxEntries?: number;
  /** Max age in days for managed runs (default disabled; <= 0 disables age-based cleanup). */
  maxAgeDays?: number;
  /** Run id that must survive this retention pass (e.g. just-persisted run). */
  keepRunId?: string;
  now?: () => Date;
}

export interface RetentionResult {
  deleted: string[];
  kept: number;
  skipped: number;
}

/** Resolve branch label with precedence: explicit --branch > GITHUB_HEAD_REF > GITHUB_REF_NAME. */
export function resolveBranch(explicit?: string, env: NodeJS.ProcessEnv = process.env): string | undefined {
  const candidates = [explicit, env.GITHUB_HEAD_REF, env.GITHUB_REF_NAME];
  for (const raw of candidates) {
    const trimmed = raw?.trim();
    if (trimmed) return trimmed;
  }
  return undefined;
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

function isSafeRunId(runId: string): boolean {
  return /^[0-9A-Za-z._-]+$/.test(runId) && !runId.includes('..');
}

function isRetentionManagedRunId(runId: string): boolean {
  return isSafeRunId(runId) && RUN_ID_DIR_PATTERN.test(runId);
}

function toHistoryEntry(record: RunHistoryRecord): RunHistoryEntry {
  return {
    runId: record.runId,
    startedAt: record.startedAt,
    durationMs: record.durationMs,
    baseUrl: record.baseUrl,
    passed: record.passed,
    failed: record.failed,
    total: record.total,
    ...(record.mode ? { mode: record.mode } : {}),
    ...(record.branch ? { branch: record.branch } : {}),
  };
}

function sortEntriesNewestFirst(entries: RunHistoryEntry[]): RunHistoryEntry[] {
  return [...entries].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

function isValidIndexEntry(entry: unknown): entry is RunHistoryEntry {
  if (!entry || typeof entry !== 'object') return false;
  const e = entry as Record<string, unknown>;
  return (
    typeof e.runId === 'string' &&
    isSafeRunId(e.runId) &&
    typeof e.startedAt === 'string' &&
    typeof e.durationMs === 'number' &&
    typeof e.baseUrl === 'string' &&
    typeof e.passed === 'number' &&
    typeof e.failed === 'number' &&
    typeof e.total === 'number'
  );
}

function readJsonFileOrNull<T>(filePath: string): T | null {
  if (!existsSync(filePath)) return null;
  try {
    return JSON.parse(readFileSync(filePath, 'utf8')) as T;
  } catch {
    return null;
  }
}

function readRunsIndex(runsDir: string): RunHistoryEntry[] | null {
  const parsed = readJsonFileOrNull<Partial<RunsIndexFile>>(path.join(runsDir, RUNS_INDEX_FILE));
  if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.entries)) return null;
  if (!parsed.entries.every(isValidIndexEntry)) return null;
  return parsed.entries;
}

/** Atomic single-process index write (tmp file + rename). */
function writeRunsIndexAtomic(runsDir: string, entries: RunHistoryEntry[], now: () => Date = () => new Date()): void {
  mkdirSync(runsDir, { recursive: true });
  const payload: RunsIndexFile = {
    version: 1,
    updatedAt: now().toISOString(),
    entries: sortEntriesNewestFirst(entries),
  };
  const indexPath = path.join(runsDir, RUNS_INDEX_FILE);
  tempWriteCounter += 1;
  const tmpPath = path.join(runsDir, `.${RUNS_INDEX_FILE}.${process.pid}.${tempWriteCounter}.tmp`);
  writeFileSync(tmpPath, JSON.stringify(payload, null, 2));
  renameSync(tmpPath, indexPath);
}

/** Collect dir names in runsDir that are scan-eligible (safe name + results.json present). */
function scanEligibleRunNames(runsDir: string): Set<string> {
  const names = new Set<string>();
  for (const name of readdirSync(runsDir)) {
    if (!isSafeRunId(name)) continue;
    if (existsSync(path.join(runsDir, name, 'results.json'))) names.add(name);
  }
  return names;
}

function scanRunHistoryEntries(runsDir: string, candidateNames?: Set<string>): RunHistoryEntry[] {
  const names = candidateNames ?? scanEligibleRunNames(runsDir);
  const entries: RunHistoryEntry[] = [];
  for (const name of names) {
    const record = readJsonFileOrNull<RunHistoryRecord>(path.join(runsDir, name, 'results.json'));
    if (record && typeof record.runId === 'string' && typeof record.startedAt === 'string') {
      entries.push(toHistoryEntry(record));
    }
  }
  return sortEntriesNewestFirst(entries);
}

export function persistRunHistory(options: PersistRunHistoryOptions): { runId: string; dir: string } {
  const now = options.now ?? (() => new Date());
  const startedAt = options.startedAt ?? now().toISOString();
  const stamp = startedAt.replace(/[:.]/g, '-');
  const runId = options.runId ?? `${stamp}-${slugFromSpecs(options.summary.results)}`;
  const runsDir = options.runsDir ?? defaultRunsDir();
  const dir = path.join(runsDir, runId);
  mkdirSync(dir, { recursive: true });
  const branch = options.branch?.trim() || undefined;
  const record: RunHistoryRecord = {
    runId,
    startedAt,
    durationMs: options.summary.results.reduce((acc, r) => acc + r.durationMs, 0),
    baseUrl: options.baseUrl,
    passed: options.summary.passed,
    failed: options.summary.failed,
    total: options.summary.results.length,
    exitCode: options.summary.exitCode,
    ...(options.mode ? { mode: options.mode } : {}),
    ...(branch ? { branch } : {}),
    ...(options.summary.unattributedExceptions?.length ? { unattributedExceptions: options.summary.unattributedExceptions } : {}),
    results: options.summary.results.map((result) => ({
      ...result,
      visual: extractVisualArtifacts(result.error),
      ...(result.diagnostics ? { diagnostics: result.diagnostics } : {}),
    })),
  };
  writeFileSync(path.join(dir, 'results.json'), JSON.stringify(record, null, 2));

  // Incrementally upsert into runs-index.json when valid; otherwise rebuild from disk so legacy dirs stay indexed.
  const existing = readRunsIndex(runsDir);
  const nextEntries = existing
    ? [...existing.filter((e) => e.runId !== runId), toHistoryEntry(record)]
    : scanRunHistoryEntries(runsDir);
  writeRunsIndexAtomic(runsDir, nextEntries, now);
  return { runId, dir };
}

export function listRunHistory(runsDir?: string): RunHistoryEntry[] {
  const dir = runsDir ?? defaultRunsDir();
  if (!existsSync(dir)) return [];
  const candidates = scanEligibleRunNames(dir);
  const indexed = readRunsIndex(dir);
  if (indexed && indexed.length === candidates.size && indexed.every((entry) => candidates.has(entry.runId))) {
    return sortEntriesNewestFirst(indexed);
  }
  const rebuilt = scanRunHistoryEntries(dir, candidates);
  try {
    writeRunsIndexAtomic(dir, rebuilt);
  } catch {
    // read-only directory must not break listing
  }
  return rebuilt;
}

/** Remove oldest managed run directories beyond count/age retention limits. */
export function applyRetention(runsDir?: string, options: RetentionOptions = {}): RetentionResult {
  const dir = runsDir ?? defaultRunsDir();
  if (!existsSync(dir)) return { deleted: [], kept: 0, skipped: 0 };
  const maxEntries = options.maxEntries === undefined ? DEFAULT_HISTORY_RETENTION_MAX : options.maxEntries;
  const maxAgeDays = options.maxAgeDays ?? 0;
  const now = options.now ?? (() => new Date());
  const allEntries = listRunHistory(dir);
  const managed = allEntries.filter((entry) => isRetentionManagedRunId(entry.runId));
  const unmanaged = allEntries.filter((entry) => !isRetentionManagedRunId(entry.runId));

  if (maxEntries <= 0 && maxAgeDays <= 0) {
    return { deleted: [], kept: managed.length, skipped: unmanaged.length };
  }

  const nowMs = now().getTime();
  const maxAgeMs = maxAgeDays > 0 ? maxAgeDays * 86_400_000 : 0;
  const keepId = options.keepRunId;
  const hasKeepInManaged = Boolean(keepId && managed.some((e) => e.runId === keepId));
  const keptManaged: RunHistoryEntry[] = [];
  const toDelete: RunHistoryEntry[] = [];

  // Reserve one slot for keepRunId when count-limited so the just-persisted run always survives.
  const remainingQuota = maxEntries > 0 ? Math.max(0, maxEntries - (hasKeepInManaged ? 1 : 0)) : Number.POSITIVE_INFINITY;
  let nonKeepKept = 0;

  for (const entry of managed) {
    if (keepId && entry.runId === keepId) {
      keptManaged.push(entry);
      continue;
    }
    const overCount = maxEntries > 0 && nonKeepKept >= remainingQuota;
    const parsedTime = Date.parse(entry.startedAt);
    const overAge = maxAgeMs > 0 && Number.isFinite(parsedTime) && nowMs - parsedTime > maxAgeMs;
    if (overCount || overAge) {
      toDelete.push(entry);
    } else {
      nonKeepKept += 1;
      keptManaged.push(entry);
    }
  }

  const resolvedRoot = path.resolve(dir);
  const deleted: string[] = [];
  for (const entry of toDelete) {
    if (!isRetentionManagedRunId(entry.runId)) continue;
    const target = path.resolve(dir, entry.runId);
    if (!target.startsWith(`${resolvedRoot}${path.sep}`)) continue;
    rmSync(target, { recursive: true, force: true });
    deleted.push(entry.runId);
  }

  if (deleted.length > 0) {
    const deletedSet = new Set(deleted);
    const surviving = allEntries.filter((entry) => !deletedSet.has(entry.runId));
    writeRunsIndexAtomic(dir, surviving, now);
  }

  return { deleted, kept: keptManaged.length, skipped: unmanaged.length };
}

export function readRunHistory(runId: string, runsDir?: string): RunHistoryRecord | null {
  if (!isSafeRunId(runId)) return null;
  return readJsonFileOrNull<RunHistoryRecord>(path.join(runsDir ?? defaultRunsDir(), runId, 'results.json'));
}

/** Load up to `window` newest full RunHistoryRecord objects (index-first bounded IO). */
export function loadRecentRunRecords(runsDir?: string, window = 20): { records: RunHistoryRecord[]; totalRuns: number } {
  const entries = listRunHistory(runsDir);
  if (window <= 0 || entries.length === 0) return { records: [], totalRuns: entries.length };
  const records: RunHistoryRecord[] = [];
  for (const entry of entries.slice(0, window)) {
    const rec = readRunHistory(entry.runId, runsDir);
    if (rec) records.push(rec);
  }
  return { records, totalRuns: entries.length };
}

/** Resolve a file inside a run dir for artifact serving; null unless strictly inside. */
export function resolveRunArtifact(runId: string, fileName: string, runsDir?: string): string | null {
  if (!isSafeRunId(runId) || !/^[A-Za-z0-9._-]+$/.test(fileName) || fileName.includes('..')) return null;
  const dir = path.join(runsDir ?? defaultRunsDir(), runId);
  const file = path.join(dir, fileName);
  return file.startsWith(dir) && existsSync(file) ? file : null;
}
