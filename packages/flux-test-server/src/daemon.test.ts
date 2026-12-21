import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  computeDaemonInstanceKey,
  getDaemonLockPath,
  getDaemonStatePath,
  readDaemonState,
  removeDaemonState,
  writeDaemonState,
} from './daemon-protocol.js';
import { startDaemonServer, type DaemonServerHandle } from './daemon-server.js';
import { ensureDaemon, queryDaemonStatus, stopDaemon } from './daemon-client.js';
import { createManagedProfile, PROFILES_ROOT_DIRNAME } from './profile-manager.js';
import type { BrowserHandle } from './launcher.js';
import type { RunSummary } from './runner.js';

const tempDirs: string[] = [];
const servers: DaemonServerHandle[] = [];

function makeTempDir(prefix = 'flux-daemon-test-'): string {
  const dir = mkdtempSync(path.join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function createFakeBrowser(options?: {
  onGetVersion?: () => Promise<Record<string, unknown>>;
  onClose?: () => Promise<void>;
  pid?: number;
}): BrowserHandle {
  return {
    wsEndpoint: 'ws://127.0.0.1:9222/devtools/browser/fake',
    pid: options?.pid ?? 42424,
    client: {
      send: vi.fn(async (method: string) => {
        if (method === 'Browser.getVersion') {
          return options?.onGetVersion
            ? options.onGetVersion()
            : { product: 'Chrome/120.0', protocolVersion: '1.3' };
        }
        return {};
      }),
      on: vi.fn(() => () => {}),
      onClose: vi.fn(() => () => {}),
      close: vi.fn(),
    } as unknown as BrowserHandle['client'],
    newPage: vi.fn(),
    close: vi.fn(async () => {
      await options?.onClose?.();
    }),
  };
}

afterEach(async () => {
  for (const s of servers.splice(0)) {
    await s.close().catch(() => {});
  }
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('daemon protocol & server (P3 proof scenarios ①–⑦ + L5)', () => {
  it('① computeDaemonInstanceKey depends only on executablePath + headless + sorted(additionalArgs) when worktreeRoot is omitted', () => {
    const k1 = computeDaemonInstanceKey('/usr/bin/chrome', true, ['--b=2', '--a=1']);
    const k2 = computeDaemonInstanceKey('/usr/bin/chrome', true, ['--a=1', '--b=2']);
    const k3 = computeDaemonInstanceKey('/usr/bin/chrome', false, ['--a=1', '--b=2']);
    const k4 = computeDaemonInstanceKey('/usr/bin/chromium', true, ['--a=1', '--b=2']);

    expect(k1).toBe(k2);
    expect(k1).not.toBe(k3);
    expect(k1).not.toBe(k4);
    expect(k1).toMatch(/^[a-f0-9]{64}$/);
    // Legacy call shape (worktreeRoot omitted) keeps its historical key — same as explicit ''.
    expect(k1).toBe(computeDaemonInstanceKey('/usr/bin/chrome', true, ['--a=1', '--b=2'], ''));
  });

  it('①b differing worktreeRoot produces differing instance keys', () => {
    const base = computeDaemonInstanceKey('/usr/bin/chrome', true, ['--a=1'], '/wt/a');
    expect(computeDaemonInstanceKey('/usr/bin/chrome', true, ['--a=1'], '/wt/b')).not.toBe(base);
    expect(computeDaemonInstanceKey('/usr/bin/chrome', true, ['--a=1'])).not.toBe(base);
    expect(computeDaemonInstanceKey('/usr/bin/chrome', true, ['--a=1'], '/wt/a')).toBe(base);
  });

  it('② rejects missing or invalid Bearer token with HTTP 403 on /health, /run, /shutdown', async () => {
    const baseTmp = makeTempDir();
    const server = await startDaemonServer({
      baseTmpDir: baseTmp,
      instanceKey: 'auth-test-key',
      versionHash: 'v1',
      idleTimeoutMs: 60_000,
      createBrowser: async () => createFakeBrowser(),
      runSpecsImpl: async () => ({ results: [], passed: 0, failed: 0, exitCode: 0 }),
    });
    servers.push(server);

    const base = `http://127.0.0.1:${server.state.port}`;
    for (const [method, url] of [
      ['GET', `${base}/health`],
      ['POST', `${base}/run`],
      ['POST', `${base}/shutdown`],
    ] as const) {
      const noAuth = await fetch(url, { method });
      expect(noAuth.status).toBe(403);
      const badAuth = await fetch(url, {
        method,
        headers: { Authorization: 'Bearer wrong-token' },
      });
      expect(badAuth.status).toBe(403);
    }
  });

  it('③ /health validates token and probes CDP Browser.getVersion', async () => {
    const baseTmp = makeTempDir();
    const onGetVersion = vi.fn(async () => ({ product: 'Chrome/120' }));
    const server = await startDaemonServer({
      baseTmpDir: baseTmp,
      instanceKey: 'health-test-key',
      versionHash: 'v-health',
      idleTimeoutMs: 60_000,
      createBrowser: async () => createFakeBrowser({ onGetVersion }),
      runSpecsImpl: async () => ({ results: [], passed: 0, failed: 0, exitCode: 0 }),
    });
    servers.push(server);

    const res = await fetch(`http://127.0.0.1:${server.state.port}/health`, {
      headers: { Authorization: `Bearer ${server.state.token}` },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; inFlight: number; versionHash: string };
    expect(body.ok).toBe(true);
    expect(body.inFlight).toBe(0);
    expect(body.versionHash).toBe('v-health');
    expect(onGetVersion).toHaveBeenCalledTimes(1);
  });

  it('④ inFlight > 0 blocks idle TTL (80ms) and returns 409 on /shutdown; settles to 0 then idle exits', async () => {
    const baseTmp = makeTempDir();
    let releaseRun!: () => void;
    const runStarted = new Promise<void>((resolve) => {
      releaseRun = resolve;
    });
    let resolveBlockedRun!: (summary: RunSummary) => void;
    const blockedRunPromise = new Promise<RunSummary>((resolve) => {
      resolveBlockedRun = resolve;
    });

    const onIdleShutdown = vi.fn();
    const server = await startDaemonServer({
      baseTmpDir: baseTmp,
      instanceKey: 'inflight-ttl-key',
      versionHash: 'v1',
      idleTimeoutMs: 80,
      onShutdownComplete: onIdleShutdown,
      createBrowser: async () => createFakeBrowser(),
      runSpecsImpl: async () => {
        releaseRun();
        return blockedRunPromise;
      },
    });
    servers.push(server);

    const base = `http://127.0.0.1:${server.state.port}`;
    const headers = {
      Authorization: `Bearer ${server.state.token}`,
      'content-type': 'application/json',
    };

    const runReq = fetch(`${base}/run`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        specPaths: ['/tmp/a.flux-spec.ts'],
        baseUrl: 'http://127.0.0.1:4175',
      }),
    });
    await runStarted;

    // Wait longer than 80ms idle TTL while inFlight === 1 -> must NOT shut down
    await new Promise((r) => setTimeout(r, 150));
    expect(onIdleShutdown).not.toHaveBeenCalled();

    // /shutdown while inFlight === 1 -> must return HTTP 409
    const shutdownBusy = await fetch(`${base}/shutdown`, { method: 'POST', headers });
    expect(shutdownBusy.status).toBe(409);

    // Settle in-flight request -> inFlight drops to 0 -> idle TTL fires after 80ms
    resolveBlockedRun({ results: [], passed: 0, failed: 0, exitCode: 0 });
    const runRes = await runReq;
    expect(runRes.status).toBe(200);

    await new Promise((r) => setTimeout(r, 200));
    expect(onIdleShutdown).toHaveBeenCalledTimes(1);
  });

  it('⑤ versionHash drift triggers in-place stop of old daemon and respawn of new daemon', async () => {
    const baseTmp = makeTempDir();
    const instanceKey = 'version-drift-key';
    const oldServer = await startDaemonServer({
      baseTmpDir: baseTmp,
      instanceKey,
      versionHash: 'old-version-hash',
      idleTimeoutMs: 60_000,
      createBrowser: async () => createFakeBrowser(),
      runSpecsImpl: async () => ({ results: [], passed: 0, failed: 0, exitCode: 0 }),
    });
    servers.push(oldServer);

    let spawnedNew = false;
    const ensured = await ensureDaemon({
      baseTmpDir: baseTmp,
      instanceKey,
      versionHash: 'new-version-hash',
      spawnDaemon: async () => {
        spawnedNew = true;
        const fresh = await startDaemonServer({
          baseTmpDir: baseTmp,
          instanceKey,
          versionHash: 'new-version-hash',
          idleTimeoutMs: 60_000,
          createBrowser: async () => createFakeBrowser(),
          runSpecsImpl: async () => ({ results: [], passed: 0, failed: 0, exitCode: 0 }),
        });
        servers.push(fresh);
      },
    });

    expect(spawnedNew).toBe(true);
    expect(ensured.versionHash).toBe('new-version-hash');
    expect(ensured.port).not.toBe(oldServer.state.port);
  });

  it('⑥ L5: POST /shutdown leaves 0 profile dirs and deletes daemon state file & lock', async () => {
    const baseTmp = makeTempDir();
    const instanceKey = 'l5-shutdown-key';
    const profile = createManagedProfile({ baseTmpDir: baseTmp });
    const profilesRoot = path.join(baseTmp, PROFILES_ROOT_DIRNAME);

    const server = await startDaemonServer({
      baseTmpDir: baseTmp,
      instanceKey,
      versionHash: 'v1',
      idleTimeoutMs: 60_000,
      createBrowser: async () =>
        createFakeBrowser({
          onClose: async () => {
            profile.cleanup();
          },
        }),
      runSpecsImpl: async () => ({ results: [], passed: 0, failed: 0, exitCode: 0 }),
    });
    servers.push(server);

    expect(existsSync(getDaemonStatePath(instanceKey, baseTmp))).toBe(true);
    expect(readdirSync(profilesRoot)).toHaveLength(1);

    const statusBefore = await queryDaemonStatus({ baseTmpDir: baseTmp, instanceKey });
    expect(statusBefore.running).toBe(true);

    const stopped = await stopDaemon({ baseTmpDir: baseTmp, instanceKey });
    expect(stopped).toBe(true);

    expect(existsSync(getDaemonStatePath(instanceKey, baseTmp))).toBe(false);
    expect(existsSync(getDaemonLockPath(instanceKey, baseTmp))).toBe(false);
    expect(readdirSync(profilesRoot)).toHaveLength(0);
    expect(readDaemonState(instanceKey, baseTmp)).toBeNull();
  });

  it('⑦ /health skips the CDP probe and reports ok while a run is in flight (P1-MA1.1-001)', async () => {
    const baseTmp = makeTempDir();
    let releaseRun!: () => void;
    const runStarted = new Promise<void>((resolve) => {
      releaseRun = resolve;
    });
    let resolveBlockedRun!: (summary: RunSummary) => void;
    const blockedRunPromise = new Promise<RunSummary>((resolve) => {
      resolveBlockedRun = resolve;
    });

    const server = await startDaemonServer({
      baseTmpDir: baseTmp,
      instanceKey: 'busy-health-key',
      versionHash: 'v1',
      idleTimeoutMs: 60_000,
      createBrowser: async () =>
        createFakeBrowser({
          onGetVersion: async () => {
            throw new Error('cdp wedged while busy');
          },
        }),
      runSpecsImpl: async () => {
        releaseRun();
        return blockedRunPromise;
      },
    });
    servers.push(server);

    const base = `http://127.0.0.1:${server.state.port}`;
    const headers = {
      Authorization: `Bearer ${server.state.token}`,
      'content-type': 'application/json',
    };

    const runReq = fetch(`${base}/run`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        specPaths: ['/tmp/a.flux-spec.ts'],
        baseUrl: 'http://127.0.0.1:4175',
      }),
    });
    await runStarted;

    const res = await fetch(`${base}/health`, { headers });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; inFlight: number };
    expect(body.ok).toBe(true);
    expect(body.inFlight).toBe(1);

    resolveBlockedRun({ results: [], passed: 0, failed: 0, exitCode: 0 });
    expect((await runReq).status).toBe(200);
  });

  it('⑧ removeDaemonState is ownership-checked by pid+token (P1-MA1.1-001)', () => {
    const baseTmp = makeTempDir();
    const key = 'owner-check-key';
    writeDaemonState(
      key,
      { pid: 1, port: 1, token: 'token-a', startedAt: 0, idleTimeoutMs: 1_000, versionHash: 'v' },
      baseTmp,
    );

    removeDaemonState(key, baseTmp, { pid: 2, token: 'token-a' });
    expect(existsSync(getDaemonStatePath(key, baseTmp))).toBe(true);

    removeDaemonState(key, baseTmp, { pid: 1, token: 'token-b' });
    expect(existsSync(getDaemonStatePath(key, baseTmp))).toBe(true);

    removeDaemonState(key, baseTmp, { pid: 1, token: 'token-a' });
    expect(existsSync(getDaemonStatePath(key, baseTmp))).toBe(false);
  });

  it('⑨ an old daemon close() must never delete a newer daemon’s state file (P1-MA1.1-001)', async () => {
    const baseTmp = makeTempDir();
    const instanceKey = 'state-ownership-key';
    const oldServer = await startDaemonServer({
      baseTmpDir: baseTmp,
      instanceKey,
      versionHash: 'old-version',
      idleTimeoutMs: 60_000,
      createBrowser: async () => createFakeBrowser(),
      runSpecsImpl: async () => ({ results: [], passed: 0, failed: 0, exitCode: 0 }),
    });
    servers.push(oldServer);

    const newServer = await startDaemonServer({
      baseTmpDir: baseTmp,
      instanceKey,
      versionHash: 'new-version',
      idleTimeoutMs: 60_000,
      createBrowser: async () => createFakeBrowser(),
      runSpecsImpl: async () => ({ results: [], passed: 0, failed: 0, exitCode: 0 }),
    });
    servers.push(newServer);

    // Old daemon shuts down while the newer daemon owns the state file
    await oldServer.close();

    const current = readDaemonState(instanceKey, baseTmp);
    expect(current).not.toBeNull();
    expect(current?.token).toBe(newServer.state.token);
    expect(current?.port).toBe(newServer.state.port);
  });
});

describe('daemon bundle-cache observability endpoints', () => {
  it('/cache/stats reports counters and /cache/clear resets them', async () => {
    const baseTmp = makeTempDir();
    const server = await startDaemonServer({
      baseTmpDir: baseTmp,
      instanceKey: 'cache-endpoints-test-key',
      versionHash: 'v1',
      idleTimeoutMs: 60_000,
      createBrowser: async () => createFakeBrowser(),
      runSpecsImpl: async () => ({ results: [], passed: 0, failed: 0, exitCode: 0 }),
    });
    servers.push(server);

    const base = `http://127.0.0.1:${server.state.port}`;
    const auth = { Authorization: `Bearer ${server.state.token}` };

    const stats1 = await (await fetch(`${base}/cache/stats`, { headers: auth })).json();
    expect(stats1.cache).toBeDefined();
    expect(typeof stats1.cache.hits).toBe('number');
    expect(typeof stats1.cache.misses).toBe('number');

    const cleared = await (
      await fetch(`${base}/cache/clear`, { method: 'POST', headers: auth })
    ).json();
    expect(cleared.ok).toBe(true);
    expect(cleared.cache.hits).toBe(0);
    expect(cleared.cache.misses).toBe(0);

    // Unauthorized access rejected like other endpoints
    const noAuth = await fetch(`${base}/cache/stats`);
    expect(noAuth.status).toBe(403);
  });
});
