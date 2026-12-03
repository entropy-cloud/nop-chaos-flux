import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  acquireDaemonLock,
  computeDaemonInstanceKey,
  computeDaemonVersionHash,
  readDaemonState,
  releaseDaemonLock,
  removeDaemonState,
  type DaemonClientOptions,
  type DaemonHealthResponse,
  type DaemonStateRecord,
} from './daemon-protocol.js';
import { FluxTestError } from './errors.js';
import { discoverBrowserExecutable } from './launcher.js';
import type { RunnerOptions, RunSummary } from './runner.js';
import { Agent } from 'undici';

export const daemonDispatcherOptions = { headersTimeout: 0, bodyTimeout: 0 } as const;

export function createDaemonDispatcher(): Agent {
  return new Agent(daemonDispatcherOptions);
}

let daemonDispatcher: Agent | undefined;
export function getDaemonDispatcher(): Agent {
  return (daemonDispatcher ??= createDaemonDispatcher());
}

type FetchInit = RequestInit & { dispatcher?: unknown };

export interface DaemonStatusResult {
  running: boolean;
  instanceKey: string;
  state: DaemonStateRecord | null;
  health: DaemonHealthResponse | null;
}

function resolveInstanceKey(options: DaemonClientOptions = {}): string {
  if (options.instanceKey) return options.instanceKey;
  const executablePath = discoverBrowserExecutable(options.executablePath);
  const headless = options.headless !== false;
  return computeDaemonInstanceKey(executablePath, headless, options.additionalArgs ?? []);
}

async function probeDaemonHealth(
  state: DaemonStateRecord,
  timeoutMs = 500,
): Promise<DaemonHealthResponse | null> {
  try {
    const res = await fetch(`http://127.0.0.1:${state.port}/health`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${state.token}` },
      signal: AbortSignal.timeout(timeoutMs),
      dispatcher: getDaemonDispatcher(),
    } as FetchInit);
    if (!res.ok) return null;
    const body = (await res.json()) as DaemonHealthResponse;
    return body && body.ok === true ? body : null;
  } catch {
    return null;
  }
}

async function defaultSpawnDaemon(
  instanceKey: string,
  options: DaemonClientOptions,
): Promise<void> {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const cliEntry = path.join(here, 'cli.js');
  const args = [cliEntry, '--daemon-serve', '--daemon-instance-key', instanceKey];
  if (options.executablePath) {
    args.push('--browser', options.executablePath);
  }
  if (options.headless === false) {
    args.push('--headed');
  }
  const child = spawn(process.execPath, args, {
    detached: true,
    stdio: 'ignore',
    env: {
      ...process.env,
      ...(options.idleTimeoutMs !== undefined
        ? { FLUX_TEST_DAEMON_IDLE_MS: String(options.idleTimeoutMs) }
        : {}),
    },
  });
  child.unref();
}

export async function queryDaemonStatus(
  options: DaemonClientOptions = {},
): Promise<DaemonStatusResult> {
  const baseTmpDir = options.baseTmpDir ?? tmpdir();
  const instanceKey = resolveInstanceKey(options);
  const state = readDaemonState(instanceKey, baseTmpDir);
  if (!state) {
    return { running: false, instanceKey, state: null, health: null };
  }
  const health = await probeDaemonHealth(state, options.healthTimeoutMs ?? 500);
  return {
    running: Boolean(health?.ok),
    instanceKey,
    state,
    health,
  };
}

export async function stopDaemon(options: DaemonClientOptions = {}): Promise<boolean> {
  const baseTmpDir = options.baseTmpDir ?? tmpdir();
  const instanceKey = resolveInstanceKey(options);
  const state = readDaemonState(instanceKey, baseTmpDir);
  if (!state) return false;

  try {
    const res = await fetch(`http://127.0.0.1:${state.port}/shutdown`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${state.token}` },
      signal: AbortSignal.timeout(2_000),
      dispatcher: getDaemonDispatcher(),
    } as FetchInit);
    if (res.ok) {
      const deadline = Date.now() + 3_000;
      while (Date.now() < deadline && readDaemonState(instanceKey, baseTmpDir)) {
        await new Promise((r) => setTimeout(r, 30));
      }
      removeDaemonState(instanceKey, baseTmpDir);
      return true;
    }
    if (res.status === 409) {
      return false;
    }
  } catch {
    // daemon unreachable -> best-effort terminate stale process
  }

  try {
    process.kill(state.pid, 'SIGTERM');
  } catch {
    // already dead
  }
  removeDaemonState(instanceKey, baseTmpDir);
  return true;
}

export async function ensureDaemon(options: DaemonClientOptions = {}): Promise<DaemonStateRecord> {
  const baseTmpDir = options.baseTmpDir ?? tmpdir();
  const instanceKey = resolveInstanceKey(options);
  const expectedVersionHash = options.versionHash ?? computeDaemonVersionHash();
  const healthTimeoutMs = options.healthTimeoutMs ?? 500;

  const existing = readDaemonState(instanceKey, baseTmpDir);
  if (existing) {
    const health = await probeDaemonHealth(existing, healthTimeoutMs);
    if (health && health.versionHash === expectedVersionHash) {
      return existing;
    }
    // Stale or versionHash drifted -> stop old daemon in-place
    await stopDaemon({ ...options, baseTmpDir, instanceKey });
  }

  const lockPath = await acquireDaemonLock(instanceKey, baseTmpDir);
  try {
    // Re-check after acquiring lock in case a peer CLI just spawned the daemon
    const afterLock = readDaemonState(instanceKey, baseTmpDir);
    if (afterLock) {
      const health = await probeDaemonHealth(afterLock, healthTimeoutMs);
      if (health && health.versionHash === expectedVersionHash) {
        return afterLock;
      }
      await stopDaemon({ ...options, baseTmpDir, instanceKey });
    }

    const spawner = options.spawnDaemon ?? ((key) => defaultSpawnDaemon(key, options));
    await spawner(instanceKey);

    const deadline = Date.now() + (options.spawnTimeoutMs ?? 15_000);
    while (Date.now() < deadline) {
      const state = readDaemonState(instanceKey, baseTmpDir);
      if (state && state.versionHash === expectedVersionHash) {
        const health = await probeDaemonHealth(state, healthTimeoutMs);
        if (health && health.versionHash === expectedVersionHash) {
          return state;
        }
      }
      await new Promise((r) => setTimeout(r, 50));
    }

    throw new FluxTestError(
      'cdp-launch-failed',
      `flux-test daemon failed to become healthy within ${options.spawnTimeoutMs ?? 15_000}ms`,
      { instanceKey },
    );
  } finally {
    releaseDaemonLock(lockPath);
  }
}

export async function runViaDaemon(
  runOptions: RunnerOptions,
  clientOptions: DaemonClientOptions = {},
): Promise<RunSummary> {
  const state = await ensureDaemon(clientOptions);
  const { onResult: _ignoreOnResult, overrides: _ignoreOverrides, ...serializable } = runOptions;
  const res = await fetch(`http://127.0.0.1:${state.port}/run`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${state.token}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(serializable),
    dispatcher: getDaemonDispatcher(),
  } as FetchInit);
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new FluxTestError(
      'cdp-request-failed',
      `daemon /run failed with HTTP ${res.status}: ${text}`,
    );
  }
  return (await res.json()) as RunSummary;
}
