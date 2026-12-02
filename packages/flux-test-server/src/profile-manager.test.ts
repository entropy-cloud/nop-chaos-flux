import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createManagedProfile,
  PROFILES_ROOT_DIRNAME,
  readProfileMeta,
  sweepOrphanProfiles,
  writeProfileChromePid,
} from './profile-manager.js';
import { launchBrowser } from './launcher.js';

const tempRoots: string[] = [];

function makeTempRoot(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'flux-pm-test-'));
  tempRoots.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempRoots.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('profile-manager (L1–L4)', () => {
  it('L1: creates profile under <root>/flux-test-profiles/<ownerPid>-<nonce> and removes it on cleanup', () => {
    const baseTmp = makeTempRoot();
    const handle = createManagedProfile({ baseTmpDir: baseTmp, ownerPid: 12345 });
    const profilesRoot = path.join(baseTmp, PROFILES_ROOT_DIRNAME);

    expect(handle.dir.startsWith(profilesRoot)).toBe(true);
    expect(path.basename(handle.dir)).toMatch(/^12345-/);
    expect(existsSync(handle.dir)).toBe(true);

    const meta = readProfileMeta(handle.dir);
    expect(meta?.ownerPid).toBe(12345);
    expect(typeof meta?.createdAt).toBe('number');

    writeProfileChromePid(handle.dir, 67890);
    expect(readProfileMeta(handle.dir)?.chromePid).toBe(67890);

    handle.cleanup();
    expect(existsSync(handle.dir)).toBe(false);
    expect(readdirSync(profilesRoot)).toHaveLength(0);
  });

  it('L2: launchBrowser cleans up userDataDir on early child exit and CdpClient.connect failure', async () => {
    const baseTmp = makeTempRoot();
    const profilesRoot = path.join(baseTmp, PROFILES_ROOT_DIRNAME);

    // Path A: early exit (script exits immediately with code 1)
    const earlyExitScript = path.join(baseTmp, 'early-exit.sh');
    writeFileSync(earlyExitScript, '#!/bin/sh\nexit 1\n', { mode: 0o755 });
    await expect(
      launchBrowser({
        executablePath: earlyExitScript,
        profileBaseTmpDir: baseTmp,
      }),
    ).rejects.toThrow(/browser exited with code 1/);
    expect(existsSync(profilesRoot) ? readdirSync(profilesRoot) : []).toHaveLength(0);

    // Path B: prints a bogus DevTools ws endpoint so CdpClient.connect() fails
    const badWsScript = path.join(baseTmp, 'bad-ws.sh');
    writeFileSync(
      badWsScript,
      '#!/bin/sh\necho "DevTools listening on ws://127.0.0.1:1/devtools/browser/fake" >&2\nsleep 5\n',
      { mode: 0o755 },
    );
    await expect(
      launchBrowser({
        executablePath: badWsScript,
        connectTimeoutMs: 300,
        profileBaseTmpDir: baseTmp,
      }),
    ).rejects.toThrow();
    expect(existsSync(profilesRoot) ? readdirSync(profilesRoot) : []).toHaveLength(0);
  });

  it('L3: sweeps dead ownerPid (ESRCH), SIGKILLs lingering chromePid, and never touches realpath-escaped targets', () => {
    const baseTmp = makeTempRoot();
    const profilesRoot = path.join(baseTmp, PROFILES_ROOT_DIRNAME);
    mkdirSync(profilesRoot, { recursive: true });

    // Orphan with dead ownerPid and lingering chromePid
    const orphanDir = path.join(profilesRoot, '99991-dead');
    mkdirSync(orphanDir, { recursive: true });
    writeFileSync(
      path.join(orphanDir, 'meta.json'),
      JSON.stringify({ ownerPid: 99991, chromePid: 99992, createdAt: Date.now() }),
    );

    // Alive ownerPid — must be skipped
    const aliveDir = path.join(profilesRoot, '88881-alive');
    mkdirSync(aliveDir, { recursive: true });
    writeFileSync(
      path.join(aliveDir, 'meta.json'),
      JSON.stringify({ ownerPid: 88881, chromePid: 88882, createdAt: Date.now() }),
    );

    // Symlink escaping outside profilesRoot — must never be touched
    const outsideDir = path.join(baseTmp, 'outside-do-not-delete');
    mkdirSync(outsideDir, { recursive: true });
    writeFileSync(
      path.join(outsideDir, 'meta.json'),
      JSON.stringify({ ownerPid: 99993, createdAt: Date.now() }),
    );
    symlinkSync(outsideDir, path.join(profilesRoot, '99993-escape'));

    const killedSignals: Array<{ pid: number; signal?: string | number }> = [];
    const killFn = vi.fn((pid: number, signal?: string | number) => {
      killedSignals.push({ pid, signal });
      if (pid === 99991 && signal === 0) {
        const err = new Error('ESRCH') as NodeJS.ErrnoException;
        err.code = 'ESRCH';
        throw err;
      }
      if (pid === 88881 && signal === 0) {
        return true;
      }
      return true;
    });

    const swept = sweepOrphanProfiles({ baseTmpDir: baseTmp, killFn });

    expect(swept.removed).toContain(orphanDir);
    expect(existsSync(orphanDir)).toBe(false);
    expect(killedSignals).toContainEqual({ pid: 99992, signal: 'SIGKILL' });
    expect(existsSync(aliveDir)).toBe(true);
    expect(existsSync(outsideDir)).toBe(true);
  });

  it('L4: never deletes profile directory when kill(pid, 0) throws EPERM', () => {
    const baseTmp = makeTempRoot();
    const profilesRoot = path.join(baseTmp, PROFILES_ROOT_DIRNAME);
    mkdirSync(profilesRoot, { recursive: true });

    const otherUserDir = path.join(profilesRoot, '77771-other');
    mkdirSync(otherUserDir, { recursive: true });
    writeFileSync(
      path.join(otherUserDir, 'meta.json'),
      JSON.stringify({ ownerPid: 77771, chromePid: 77772, createdAt: Date.now() }),
    );

    const killFn = vi.fn((pid: number, signal?: string | number) => {
      if (pid === 77771 && signal === 0) {
        const err = new Error('EPERM') as NodeJS.ErrnoException;
        err.code = 'EPERM';
        throw err;
      }
      return true;
    });

    const swept = sweepOrphanProfiles({ baseTmpDir: baseTmp, killFn });
    expect(swept.removed).toHaveLength(0);
    expect(existsSync(otherUserDir)).toBe(true);
    expect(killFn).not.toHaveBeenCalledWith(77772, 'SIGKILL');
  });
});
