import { mkdtempSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { deriveDevServerPort, DEV_SERVER_PORT_RANGE, resolveWorktreeRoot } from './worktree-port.js';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

const tempDirs: string[] = [];
function makeTempDir(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'worktree-port-'));
  tempDirs.push(dir);
  return dir;
}
afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('deriveDevServerPort', () => {
  it('is stable for the same root', () => {
    const root = makeTempDir();
    expect(deriveDevServerPort(root)).toBe(deriveDevServerPort(root));
    expect(deriveDevServerPort(root)).not.toBe(deriveDevServerPort(makeTempDir()));
  });

  it('stays within 4175 ≤ port < 4375', () => {
    for (let i = 0; i < 50; i++) {
      const port = deriveDevServerPort(makeTempDir());
      expect(port).toBeGreaterThanOrEqual(4175);
      expect(port).toBeLessThan(4175 + DEV_SERVER_PORT_RANGE);
    }
  });

  it('main worktree anchor is 4353', () => {
    // The 4353 anchor is the digest of the canonical main-checkout path; a linked
    // worktree resolves to a different root, so only the mapping contract holds there.
    const gitStat = statSync(path.join(repoRoot, '.git'));
    const isMainCheckout = gitStat.isDirectory();
    if (isMainCheckout) {
      expect(deriveDevServerPort(repoRoot)).toBe(4353);
    } else {
      expect(deriveDevServerPort(repoRoot)).toBeGreaterThanOrEqual(4175);
      expect(deriveDevServerPort(repoRoot)).toBeLessThan(4175 + DEV_SERVER_PORT_RANGE);
    }
    expect(deriveDevServerPort(resolveWorktreeRoot(repoRoot))).toBe(deriveDevServerPort(repoRoot));
  });

  it('distributes distinct roots across the port range without collapsing to one port', () => {
    // Fixed roots, not random temp dirs: over a 200-port range, 8 random draws
    // collide with ~13% probability (birthday) — a probabilistic flake, not a
    // behavior signal. A hash-mod mapping cannot guarantee injectivity, so the
    // honest contract is: deterministic per root, in range, and non-degenerate
    // (a sample of 32 distinct roots spreads well past one or two ports).
    const roots = Array.from({ length: 32 }, (_, i) => path.join(repoRoot, `wt-port-sample-${i}`));
    const samplePorts = roots.map((root) => deriveDevServerPort(root));
    expect(new Set(samplePorts).size).toBeGreaterThanOrEqual(16);
  });
});

describe('resolveWorktreeRoot', () => {
  it('finds a `.git` file (linked worktree) from a nested start dir', () => {
    const root = makeTempDir();
    writeFileSync(path.join(root, '.git'), 'gitdir: /somewhere/else\n');
    mkdirSync(path.join(root, 'packages', 'pkg', 'src'), { recursive: true });
    expect(resolveWorktreeRoot(path.join(root, 'packages', 'pkg', 'src'))).toBe(root);
  });

  it('finds a `.git` directory (main checkout) from a nested start dir', () => {
    const root = makeTempDir();
    mkdirSync(path.join(root, '.git'), { recursive: true });
    mkdirSync(path.join(root, 'apps', 'site'), { recursive: true });
    expect(resolveWorktreeRoot(path.join(root, 'apps', 'site'))).toBe(root);
  });

  it('finds pnpm-workspace.yaml when .git is absent', () => {
    const root = makeTempDir();
    writeFileSync(path.join(root, 'pnpm-workspace.yaml'), 'packages:\n  - packages/*\n');
    expect(resolveWorktreeRoot(path.join(root, 'a', 'b'))).toBe(root);
  });

  it('falls back to startDir when no ancestor marker exists', () => {
    const root = makeTempDir();
    expect(resolveWorktreeRoot(root)).toBe(root);
  });
});
