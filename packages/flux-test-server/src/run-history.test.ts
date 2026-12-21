import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  applyRetention,
  createRunDir,
  extractVisualArtifacts,
  listRunHistory,
  persistRunHistory,
  readRunHistory,
  resolveBranch,
  resolveRunArtifact,
} from './run-history.js';
import { deriveRunMode, parseArgs } from './cli.js';
import type { RunSummary } from './runner.js';

const cleanups: Array<() => void> = [];
function tempRunsDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'flux-runs-'));
  cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

function summary(partial?: Partial<RunSummary>): RunSummary {
  return {
    results: [
      { spec: 'demo-smoke.flux-spec.ts', status: 'passed', durationMs: 100 },
      {
        spec: 'visual-page.flux-spec.ts',
        status: 'failed',
        durationMs: 200,
        error: { message: 'vqa: identical DOM produced different content hashes hash=abc123def456 vs hash=789abc012def; diffRatio=0.42' },
        diagnostics: { sessionId: 'sess-42' },
      },
    ],
    passed: 1,
    failed: 1,
    exitCode: 1,
    ...partial,
  };
}

describe('run history persistence', () => {
  it('persists a run record with visual artifacts and diagnostics', () => {
    const runsDir = tempRunsDir();
    const { runId, dir } = persistRunHistory({ summary: summary(), baseUrl: 'http://127.0.0.1:4175', runsDir, startedAt: '2026-11-25T01:02:03.000Z' });
    expect(runId).toContain('2026-11-25T01-02-03');
    expect(runId).toContain('demo-smoke');
    const record = readRunHistory(runId, runsDir);
    expect(record).not.toBeNull();
    expect(record!.baseUrl).toBe('http://127.0.0.1:4175');
    expect(record!.failed).toBe(1);
    expect(record!.durationMs).toBe(300);
    const failedSpec = record!.results.find((r) => r.status === 'failed');
    expect(failedSpec?.diagnostics?.sessionId).toBe('sess-42');
    const kinds = (failedSpec?.visual ?? []).map((a) => a.kind);
    expect(kinds).toContain('screenshot-hash');
    expect(kinds).toContain('yiq-diff');
    const yiq = (failedSpec?.visual ?? []).find((a) => a.kind === 'yiq-diff');
    expect(yiq?.diffRatio).toBeCloseTo(0.42);
    expect(dir).toContain(runId);
  });

  it('lists persisted runs newest-first and skips corrupt dirs', () => {
    const runsDir = tempRunsDir();
    persistRunHistory({ summary: summary(), baseUrl: 'http://a', runsDir, startedAt: '2026-11-25T01:00:00.000Z' });
    persistRunHistory({ summary: summary({ results: [summary().results[0]!] }), baseUrl: 'http://b', runsDir, startedAt: '2026-11-25T02:00:00.000Z' });
    mkdirSync(join(runsDir, 'garbage'), { recursive: true });
    writeFileSync(join(runsDir, 'garbage', 'results.json'), '{not json');
    const runs = listRunHistory(runsDir);
    expect(runs).toHaveLength(2);
    expect(runs[0]!.startedAt > runs[1]!.startedAt).toBe(true);
    expect(runs.every((r) => typeof r.runId === 'string' && r.total > 0)).toBe(true);
  });

  it('rejects unsafe run ids and path traversal on read/artifact resolution', () => {
    const runsDir = tempRunsDir();
    expect(readRunHistory('../escape', runsDir)).toBeNull();
    expect(readRunHistory('nope', runsDir)).toBeNull();
    expect(resolveRunArtifact('../escape', 'img.png', runsDir)).toBeNull();
    const { runId } = persistRunHistory({ summary: summary(), baseUrl: 'http://a', runsDir });
    expect(resolveRunArtifact(runId, 'missing.png', runsDir)).toBeNull();
  });

  it('extracts nothing from clean messages', () => {
    expect(extractVisualArtifacts(undefined)).toEqual([]);
    expect(extractVisualArtifacts({ message: 'page heading text was empty' })).toEqual([]);
  });

  it('createRunDir pre-creates the dir and persistRunHistory reuses the external runId (TR2)', () => {
    const runsDir = tempRunsDir();
    const created = createRunDir({ runsDir, specName: 'demo-smoke.flux-spec.ts' });
    expect(existsSync(created.dir)).toBe(true);
    expect(created.runId).toContain('demo-smoke');
    const persisted = persistRunHistory({ summary: summary(), baseUrl: 'http://a', runsDir, runId: created.runId });
    expect(persisted.runId).toBe(created.runId);
    expect(persisted.dir).toBe(created.dir);
    expect(readRunHistory(created.runId, runsDir)).not.toBeNull();
  });

  it('persists unattributedExceptions on the run record and omits the field when absent (TR2)', () => {
    const runsDir = tempRunsDir();
    const withExceptions = summary({
      unattributedExceptions: [{ message: 'Error: bootstrap crash', stackDigest: 'a1b2c3d4', at: 1_700_000_000_000 }],
    });
    const { runId } = persistRunHistory({ summary: withExceptions, baseUrl: 'http://a', runsDir });
    const record = readRunHistory(runId, runsDir);
    expect(record!.unattributedExceptions).toEqual([{ message: 'Error: bootstrap crash', stackDigest: 'a1b2c3d4', at: 1_700_000_000_000 }]);
    const bare = persistRunHistory({ summary: summary(), baseUrl: 'http://a', runsDir, startedAt: '2026-11-28T05:00:00.000Z' });
    expect(readRunHistory(bare.runId, runsDir)!.unattributedExceptions).toBeUndefined();
  });

  it('writes runs-index.json with grouping fields (mode/branch) sorted newest-first (TR5)', () => {
    const runsDir = tempRunsDir();
    const r1 = persistRunHistory({
      summary: summary(),
      baseUrl: 'http://a',
      runsDir,
      startedAt: '2026-11-28T01:00:00.000Z',
      mode: 'spec',
      branch: 'feat/tr5',
    });
    const r2 = persistRunHistory({
      summary: summary(),
      baseUrl: 'http://a',
      runsDir,
      startedAt: '2026-11-28T03:00:00.000Z',
      mode: 'full',
      branch: 'main',
    });
    const r3 = persistRunHistory({
      summary: summary(),
      baseUrl: 'http://a',
      runsDir,
      startedAt: '2026-11-28T02:00:00.000Z',
      mode: 'dir',
    });

    const indexPath = join(runsDir, 'runs-index.json');
    expect(existsSync(indexPath)).toBe(true);
    const index = JSON.parse(readFileSync(indexPath, 'utf8')) as {
      version: number;
      entries: Array<{ runId: string; mode?: string; branch?: string }>;
    };
    expect(index.version).toBe(1);
    expect(index.entries.map((e) => e.runId)).toEqual([r2.runId, r3.runId, r1.runId]);
    expect(index.entries[0]!.mode).toBe('full');
    expect(index.entries[0]!.branch).toBe('main');
    expect(index.entries[1]!.mode).toBe('dir');
    expect(index.entries[1]!.branch).toBeUndefined();
    expect(index.entries[2]!.mode).toBe('spec');
    expect(index.entries[2]!.branch).toBe('feat/tr5');

    const listed = listRunHistory(runsDir);
    expect(listed.map((e) => e.runId)).toEqual([r2.runId, r3.runId, r1.runId]);
    expect(listed[0]!.mode).toBe('full');
    expect(listed[0]!.branch).toBe('main');
    expect(readRunHistory(r1.runId, runsDir)!.mode).toBe('spec');
    expect(readRunHistory(r1.runId, runsDir)!.branch).toBe('feat/tr5');
  });

  it('rebuilds runs-index.json atomically when index is deleted or corrupt (TR5)', () => {
    const runsDir = tempRunsDir();
    const r1 = persistRunHistory({ summary: summary(), baseUrl: 'http://a', runsDir, startedAt: '2026-11-28T01:00:00.000Z', mode: 'spec' });
    const r2 = persistRunHistory({ summary: summary(), baseUrl: 'http://a', runsDir, startedAt: '2026-11-28T02:00:00.000Z', mode: 'dir' });
    const indexPath = join(runsDir, 'runs-index.json');

    // Case 1: deleted index
    rmSync(indexPath);
    expect(existsSync(indexPath)).toBe(false);
    const afterDelete = listRunHistory(runsDir);
    expect(afterDelete.map((e) => e.runId)).toEqual([r2.runId, r1.runId]);
    expect(existsSync(indexPath)).toBe(true);

    // Case 2: corrupt index JSON
    writeFileSync(indexPath, '{corrupt json');
    const afterCorrupt = listRunHistory(runsDir);
    expect(afterCorrupt.map((e) => e.runId)).toEqual([r2.runId, r1.runId]);
    const rebuilt = JSON.parse(readFileSync(indexPath, 'utf8')) as { version: number; entries: Array<{ runId: string }> };
    expect(rebuilt.version).toBe(1);
    expect(rebuilt.entries.map((e) => e.runId)).toEqual([r2.runId, r1.runId]);
  });

  it('includes legacy run directories without index or mode/branch fields via fallback scan (TR5)', () => {
    const runsDir = tempRunsDir();
    const legacyId = '2026-11-20T10-00-00-000Z-legacy';
    mkdirSync(join(runsDir, legacyId), { recursive: true });
    writeFileSync(
      join(runsDir, legacyId, 'results.json'),
      JSON.stringify({
        runId: legacyId,
        startedAt: '2026-11-20T10:00:00.000Z',
        durationMs: 50,
        baseUrl: 'http://legacy',
        passed: 1,
        failed: 0,
        total: 1,
        exitCode: 0,
        results: [{ spec: 'legacy.flux-spec.ts', status: 'passed', durationMs: 50 }],
      }),
    );

    const listed = listRunHistory(runsDir);
    expect(listed).toHaveLength(1);
    expect(listed[0]!.runId).toBe(legacyId);
    expect(listed[0]!.mode).toBeUndefined();
    expect(listed[0]!.branch).toBeUndefined();
    expect(existsSync(join(runsDir, 'runs-index.json'))).toBe(true);
  });

  it('applies count and age retention, keeps newest/keepRunId, and never deletes regex-mismatched dirs (TR5)', () => {
    const runsDir = tempRunsDir();
    const ids: string[] = [];
    for (let i = 1; i <= 5; i += 1) {
      const { runId } = persistRunHistory({
        summary: summary(),
        baseUrl: 'http://a',
        runsDir,
        startedAt: `2026-11-2${i}T01:00:00.000Z`,
        mode: 'dir',
      });
      ids.push(runId);
    }
    // Non-matching directories must never be deleted by retention
    mkdirSync(join(runsDir, 'pinned-baseline'), { recursive: true });
    writeFileSync(
      join(runsDir, 'pinned-baseline', 'results.json'),
      JSON.stringify({
        runId: 'pinned-baseline',
        startedAt: '2025-01-01T00:00:00.000Z',
        durationMs: 10,
        baseUrl: 'http://a',
        passed: 1,
        failed: 0,
        total: 1,
        exitCode: 0,
        results: [],
      }),
    );
    mkdirSync(join(runsDir, 'unrelated-notes'), { recursive: true });

    // Disabled retention (0) deletes nothing
    const disabled = applyRetention(runsDir, { maxEntries: 0 });
    expect(disabled.deleted).toEqual([]);
    expect(existsSync(join(runsDir, ids[0]!))).toBe(true);

    // Count retention: max=3 deletes the 2 oldest managed runs, preserves pinned-baseline & unrelated-notes
    const res = applyRetention(runsDir, { maxEntries: 3 });
    expect(res.deleted).toHaveLength(2);
    expect(res.deleted).toEqual(expect.arrayContaining([ids[0]!, ids[1]!]));
    expect(res.kept).toBe(3);
    expect(res.skipped).toBeGreaterThanOrEqual(1);
    expect(existsSync(join(runsDir, ids[0]!))).toBe(false);
    expect(existsSync(join(runsDir, ids[1]!))).toBe(false);
    expect(existsSync(join(runsDir, ids[2]!))).toBe(true);
    expect(existsSync(join(runsDir, ids[3]!))).toBe(true);
    expect(existsSync(join(runsDir, ids[4]!))).toBe(true);
    expect(existsSync(join(runsDir, 'pinned-baseline'))).toBe(true);
    expect(existsSync(join(runsDir, 'unrelated-notes'))).toBe(true);

    // Age retention: maxAgeDays=1 relative to 2026-11-26T00:00:00Z keeps ids[4] (Nov 25) and keepRunId ids[2] (Nov 23)
    const ageRes = applyRetention(runsDir, {
      maxEntries: 0,
      maxAgeDays: 1,
      keepRunId: ids[2]!,
      now: () => new Date('2026-11-26T00:00:00.000Z'),
    });
    expect(ageRes.deleted).toEqual([ids[3]!]);
    expect(existsSync(join(runsDir, ids[2]!))).toBe(true);
    expect(existsSync(join(runsDir, ids[4]!))).toBe(true);
    expect(existsSync(join(runsDir, ids[3]!))).toBe(false);
  });

  it('resolves branch priority (--branch > GITHUB_HEAD_REF > GITHUB_REF_NAME) and CLI mode/retention flags (TR5)', () => {
    expect(resolveBranch('explicit', { GITHUB_HEAD_REF: 'pr-head', GITHUB_REF_NAME: 'main' })).toBe('explicit');
    expect(resolveBranch(undefined, { GITHUB_HEAD_REF: 'pr-head', GITHUB_REF_NAME: '12/merge' })).toBe('pr-head');
    expect(resolveBranch(undefined, { GITHUB_HEAD_REF: '  ', GITHUB_REF_NAME: 'main' })).toBe('main');
    expect(resolveBranch(undefined, {})).toBeUndefined();

    expect(deriveRunMode({ specs: ['a.flux-spec.ts'] })).toBe('spec');
    expect(deriveRunMode({ dir: 'tests/e2e/flux' })).toBe('dir');
    expect(deriveRunMode({})).toBe('full');

    const parsed = parseArgs(['--branch', 'feat/x', '--history-retention-max', '50', '--history-retention-days', '14']);
    expect(parsed.malformed).toBeUndefined();
    expect(parsed.branch).toBe('feat/x');
    expect(parsed.historyRetentionMax).toBe(50);
    expect(parsed.historyRetentionDays).toBe(14);

    const off = parseArgs(['--history-retention-max', 'off', '--history-retention-days', '0']);
    expect(off.malformed).toBeUndefined();
    expect(off.historyRetentionMax).toBe(0);
    expect(off.historyRetentionDays).toBe(0);

    expect(parseArgs(['--history-retention-max', '-1']).malformed).toBe(true);
    expect(parseArgs(['--history-retention-days', 'abc']).malformed).toBe(true);

    const flakeFlags = parseArgs(['--flake-summary', '--flake-stats', '--flake-window', '15']);
    expect(flakeFlags.malformed).toBeUndefined();
    expect(flakeFlags.flakeSummary).toBe(true);
    expect(flakeFlags.flakeStats).toBe(true);
    expect(flakeFlags.flakeWindow).toBe(15);
    expect(parseArgs(['--flake-window', '0']).malformed).toBe(true);
    expect(parseArgs(['--flake-window', 'abc']).malformed).toBe(true);
  });
});
