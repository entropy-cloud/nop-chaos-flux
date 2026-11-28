import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { extractVisualArtifacts, listRunHistory, persistRunHistory, readRunHistory, resolveRunArtifact, createRunDir } from './run-history.js';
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
});
