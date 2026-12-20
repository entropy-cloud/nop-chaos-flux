import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileWithEnoentRetry } from '../lib/fs-enoent-retry.mjs';
import {
  collectStyleMetrics,
} from '../check-style-system-ratchet.mjs';
import {
  reportTransientVanish,
  TRANSIENT_VANISH_CAP,
} from '../check-style-system-ratchet.mjs';

const mockCtrl = vi.hoisted(() => ({ mode: 'enoent' as 'enoent' | 'recover' | 'eacces', calls: 0 }));


const tempDirs: string[] = [];
function makeTempDir(prefix = 'enoent-retry-'): string {
  const dir = mkdtempSync(path.join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}
afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('readFileWithEnoentRetry', () => {
  it('(a) file present → content read, no retry', () => {
    const dir = makeTempDir();
    const file = path.join(dir, 'present.css');
    writeFileSync(file, '.a { color: red; }\n');
    expect(readFileWithEnoentRetry(file)).toBe('.a { color: red; }\n');
    expect(readFileSync(file, 'utf8')).toBe('.a { color: red; }\n');
  });

  it('(b) file absent the whole time → throws ENOENT-shaped error after 1 retry', async () => {
    mockCtrl.calls = 0;
    mockCtrl.mode = 'enoent';
    await vi.resetModules();
    vi.doMock('node:fs', async (importOriginal) => {
      const actual = await importOriginal<typeof import('node:fs')>();
      return {
        ...actual,
        readFileSync: ((_path: unknown, _options: unknown) => {
          mockCtrl.calls++;
          if (mockCtrl.mode === 'recover' && mockCtrl.calls > 1) return 'recovered';
          const err = new Error(
            mockCtrl.mode === 'eacces' ? 'EACCES: permission denied' : 'ENOENT: transient',
          ) as NodeJS.ErrnoException;
          err.code = mockCtrl.mode === 'eacces' ? 'EACCES' : 'ENOENT';
          throw err;
        }) as typeof actual.readFileSync,
      };
    });
    try {
      const mod = await import('../lib/fs-enoent-retry.mjs');
      try {
        mod.readFileWithEnoentRetry('/definitely/missing.css', { retries: 1, delayMs: 1 });
        expect.unreachable('should have thrown');
      } catch (error) {
        expect((error as NodeJS.ErrnoException).code).toBe('ENOENT');
      }
      // 1 initial attempt + exactly 1 retry, then honest throw.
      expect(mockCtrl.calls).toBe(2);
    } finally {
      vi.doUnmock('node:fs');
      await vi.resetModules();
    }
  });

  it('(b2) ENOENT once then present → retry recovers the content', async () => {
    mockCtrl.calls = 0;
    await vi.resetModules();
    vi.doMock('node:fs', async (importOriginal) => {
      const actual = await importOriginal<typeof import('node:fs')>();
      return {
        ...actual,
        readFileSync: ((_p: unknown, _o: unknown) => {
          mockCtrl.calls++;
          if (mockCtrl.calls === 1) {
            const err = new Error(`ENOENT: transient`) as NodeJS.ErrnoException;
            err.code = 'ENOENT';
            throw err;
          }
          return 'recovered';
        }) as typeof actual.readFileSync,
      };
    });
    try {
      const mod = await import('../lib/fs-enoent-retry.mjs');
      expect(mod.readFileWithEnoentRetry('/flaky.css', { retries: 1, delayMs: 1 })).toBe('recovered');
      expect(mockCtrl.calls).toBe(2);
    } finally {
      vi.doUnmock('node:fs');
      await vi.resetModules();
    }
  });

  it('(c) non-ENOENT error (EACCES-shaped) throws immediately, no retry', async () => {
    mockCtrl.calls = 0;
    await vi.resetModules();
    vi.doMock('node:fs', async (importOriginal) => {
      const actual = await importOriginal<typeof import('node:fs')>();
      return {
        ...actual,
        readFileSync: (() => {
          mockCtrl.calls++;
          const err = new Error(`EACCES: permission denied`) as NodeJS.ErrnoException;
          err.code = 'EACCES';
          throw err;
        }) as typeof actual.readFileSync,
      };
    });
    try {
      const mod = await import('../lib/fs-enoent-retry.mjs');
      expect(() => mod.readFileWithEnoentRetry('/locked.css', { retries: 3, delayMs: 1 })).toThrowError(
        /EACCES/,
      );
      expect(mockCtrl.calls).toBe(1);
    } finally {
      vi.doUnmock('node:fs');
      await vi.resetModules();
    }
  });
});

describe('collectStyleMetrics transientVanished + ratchet cap', () => {
  function makeFixtureTree(): string {
    const root = makeTempDir('ratchet-fixture-');
    mkdirSync(path.join(root, 'packages', 'pkg'), { recursive: true });
    writeFileSync(path.join(root, 'packages', 'pkg', 'keep.css'), '.keep { color: red; }\n');
    writeFileSync(path.join(root, 'packages', 'pkg', 'keep.ts'), 'export const c = "#112233";\n');
    return root;
  }

  it('(b) listed file deleted pre-read → skip-and-count via injected listing', () => {
    const root = makeFixtureTree();
    const current = collectStyleMetrics({
      root,
      listFiles: () => ['packages/pkg/keep.css', 'packages/pkg/vanished.css', 'packages/pkg/keep.ts'],
    });
    expect(current.transientVanished).toEqual(['packages/pkg/vanished.css']);
    expect(current.byFile.map((row: { file: string }) => row.file)).toEqual([
      'packages/pkg/keep.css',
      'packages/pkg/keep.ts',
    ]);
    expect(current.metrics.unlayeredCssFiles).toBe(1);
  });

  it('(d) cap: >3 vanishings flip the ratchet check to failure with warning lines', () => {
    const root = makeFixtureTree();
    const vanished = ['a.css', 'b.css', 'c.css', 'd.css'];
    const current = collectStyleMetrics({ root, listFiles: () => [...vanished, 'packages/pkg/keep.ts'] });
    expect(current.transientVanished).toHaveLength(4);
    expect(TRANSIENT_VANISH_CAP).toBe(3);
    const lines: string[] = [];
    const failed = reportTransientVanish(current, { log: (line: string) => lines.push(line) });
    expect(failed).toBe(true);
    expect(lines.filter((line) => line.includes('transient vanished file skipped'))).toHaveLength(4);

    const atCap = collectStyleMetrics({ root, listFiles: () => vanished.slice(0, 3) });
    expect(reportTransientVanish(atCap, { log: () => {} })).toBe(false);
  });

  it('scan without vanishings keeps the cap gate green', () => {
    const root = makeFixtureTree();
    const current = collectStyleMetrics({ root });
    expect(current.transientVanished).toEqual([]);
    expect(reportTransientVanish(current, { log: () => {} })).toBe(false);
  });
});
