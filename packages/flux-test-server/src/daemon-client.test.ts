import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Agent } from 'undici';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  runViaDaemon,
  stopDaemon,
  ensureDaemon,
  createDaemonDispatcher,
  getDaemonDispatcher,
  daemonDispatcherOptions,
} from './daemon-client.js';
import { readDaemonState, type DaemonStateRecord } from './daemon-protocol.js';
import type { RunnerOptions, RunSummary } from './runner.js';

vi.mock('./daemon-protocol.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./daemon-protocol.js')>();
  return {
    ...actual,
    readDaemonState: vi.fn(),
  };
});

const readDaemonStateMock = vi.mocked(readDaemonState);

const fakeState: DaemonStateRecord = {
  pid: 4321,
  port: 45981,
  token: 'test-token',
  startedAt: Date.now(),
  idleTimeoutMs: 0,
  versionHash: 'test-hash',
};

const fakeSummary: RunSummary = {
  results: [],
  passed: 0,
  failed: 0,
  exitCode: 0,
};

const runOptions: RunnerOptions = {
  baseUrl: 'http://127.0.0.1:14275',
  specs: ['tests/e2e/flux/a.spec.ts'],
} as unknown as RunnerOptions;

type FetchInit = RequestInit & { dispatcher?: unknown };

interface FakeResponse {
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
}

const fetchMock = vi.fn<(url: string | URL, init?: FetchInit) => Promise<FakeResponse>>();

function healthResponse(): FakeResponse {
  return {
    ok: true,
    status: 200,
    json: async () => ({ ok: true, versionHash: fakeState.versionHash }),
  };
}

beforeEach(() => {
  readDaemonStateMock.mockReset();
  readDaemonStateMock.mockReturnValue(fakeState);
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => {
    throw new Error('fetch not stubbed for this test');
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('daemon-client long-run timeout safety', () => {
  it('declares a dispatcher config disabling headers/body timeouts', () => {
    expect(daemonDispatcherOptions).toEqual({ headersTimeout: 0, bodyTimeout: 0 });
    const agent = createDaemonDispatcher();
    expect(agent).toBeInstanceOf(Agent);
    expect(agent).not.toBe(getDaemonDispatcher());
  });

  it('POST /run carries the shared long-run-safe dispatcher agent', async () => {
    fetchMock
      .mockImplementationOnce(async () => healthResponse())
      .mockImplementationOnce(async () => ({
        ok: true,
        status: 200,
        json: async () => fakeSummary,
      }));

    const summary = await runViaDaemon(runOptions, { versionHash: fakeState.versionHash });
    expect(summary).toEqual(fakeSummary);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [, runInit] = fetchMock.mock.calls[1];
    expect(new URL(String(fetchMock.mock.calls[1][0])).pathname).toBe('/run');
    const dispatcher = (runInit as FetchInit).dispatcher;
    expect(dispatcher).toBe(getDaemonDispatcher());
    expect(dispatcher).toBeInstanceOf(Agent);
  });

  it('/health and /shutdown go through the same long-run-safe dispatcher', async () => {
    fetchMock
      .mockImplementationOnce(async () => healthResponse())
      .mockImplementationOnce(async () => ({
        ok: true,
        status: 200,
        json: async () => fakeSummary,
      }))
      .mockImplementationOnce(async () => ({
        ok: true,
        status: 200,
        json: async () => ({}),
      }));

    await runViaDaemon(runOptions, { versionHash: fakeState.versionHash });
    // After the shutdown POST succeeds the state file disappears -> no 3s poll loop
    readDaemonStateMock.mockReturnValue(null);
    readDaemonStateMock.mockReturnValueOnce(fakeState);
    await stopDaemon({ versionHash: fakeState.versionHash, instanceKey: 'k' });

    const healthInit = fetchMock.mock.calls[0][1] as FetchInit;
    const shutdownCall = fetchMock.mock.calls[2];
    expect(new URL(String(shutdownCall[0])).pathname).toBe('/shutdown');
    expect((shutdownCall[1] as FetchInit).dispatcher).toBe(getDaemonDispatcher());
    expect(healthInit.dispatcher).toBe(getDaemonDispatcher());
  });

  it('source-level: every daemon fetch call passes the long-run-safe dispatcher', () => {
    const source = readFileSync(
      fileURLToPath(new URL('./daemon-client.ts', import.meta.url)),
      'utf8',
    );
    expect(source).toContain('new Agent(daemonDispatcherOptions)');
    expect(source).toContain('headersTimeout: 0');
    expect(source).toContain('bodyTimeout: 0');
    const fetchCallCount = (source.match(/await fetch\(/g) ?? []).length;
    expect(fetchCallCount).toBeGreaterThan(0);
    expect(source.match(/dispatcher: getDaemonDispatcher\(\)/g)?.length).toBe(fetchCallCount);
  });
});

describe('daemon-client busy/stale safety (P1-MA1.1-001 / P1-MA1.1-002)', () => {
  it('does not SIGTERM a live daemon when /shutdown times out but /health reports ok', async () => {
    const aliveState = { ...fakeState, pid: process.pid };
    readDaemonStateMock.mockReturnValue(aliveState);
    fetchMock
      .mockImplementationOnce(async () => {
        throw new Error('shutdown fetch timed out');
      })
      .mockImplementationOnce(async () => healthResponse());
    const killSpy = vi.spyOn(process, 'kill').mockImplementation(() => true);
    try {
      const stopped = await stopDaemon({
        instanceKey: 'busy-alive',
        versionHash: fakeState.versionHash,
      });
      expect(stopped).toBe(false);
      expect(killSpy).not.toHaveBeenCalledWith(expect.any(Number), 'SIGTERM');
    } finally {
      killSpy.mockRestore();
    }
  });

  it('handles ESRCH cleanly: dead pid is not killed, state cleanup still reports stopped', async () => {
    const deadState = { ...fakeState, pid: 999_999 };
    readDaemonStateMock.mockReturnValue(deadState);
    fetchMock.mockImplementation(async () => {
      throw new Error('unreachable daemon');
    });
    const killSpy = vi
      .spyOn(process, 'kill')
      .mockImplementation(() => {
        const err = new Error('esrch') as NodeJS.ErrnoException;
        err.code = 'ESRCH';
        throw err;
      });
    try {
      const stopped = await stopDaemon({ instanceKey: 'dead-pid' });
      expect(stopped).toBe(true);
      expect(killSpy).toHaveBeenCalledWith(deadState.pid, 'SIGTERM');
    } finally {
      killSpy.mockRestore();
    }
  });

  it('never kills or removes state when the state file now belongs to a newer daemon', async () => {
    const oldState = { ...fakeState, pid: process.pid, token: 'old-token' };
    const freshState = { ...fakeState, pid: process.pid, token: 'fresh-token' };
    readDaemonStateMock.mockReturnValueOnce(oldState).mockReturnValue(freshState);
    fetchMock.mockImplementation(async () => {
      throw new Error('unreachable daemon');
    });
    const killSpy = vi.spyOn(process, 'kill').mockImplementation(() => true);
    try {
      const stopped = await stopDaemon({ instanceKey: 'ownership-guard' });
      expect(stopped).toBe(false);
      expect(killSpy).not.toHaveBeenCalledWith(expect.any(Number), 'SIGTERM');
    } finally {
      killSpy.mockRestore();
    }
  });

  it('ensureDaemon reuses a busy-but-alive daemon once it becomes healthy instead of respawning', async () => {
    const aliveState = { ...fakeState, pid: process.pid };
    readDaemonStateMock.mockReturnValue(aliveState);
    fetchMock
      .mockImplementationOnce(async () => {
        throw new Error('probe timed out while busy');
      })
      .mockImplementation(async () => healthResponse());
    const spawn = vi.fn(async () => {});
    const state = await ensureDaemon({
      instanceKey: 'busy-reuse',
      versionHash: fakeState.versionHash,
      spawnDaemon: spawn,
    });
    expect(state).toBe(aliveState);
    expect(spawn).not.toHaveBeenCalled();
  });

  it('ensureDaemon refuses to spawn a duplicate when the daemon stays alive but unhealthy', async () => {
    const aliveState = { ...fakeState, pid: process.pid };
    readDaemonStateMock.mockReturnValue(aliveState);
    fetchMock.mockImplementation(async () => {
      throw new Error('probe timed out while busy');
    });
    const spawn = vi.fn(async () => {});
    await expect(
      ensureDaemon({
        instanceKey: 'busy-blocked',
        versionHash: fakeState.versionHash,
        spawnDaemon: spawn,
        busyRecoveryTimeoutMs: 250,
      }),
    ).rejects.toThrowError(/alive but unhealthy/);
    expect(spawn).not.toHaveBeenCalled();
  });

  it('ensureDaemon does not respawn when a version-drifted daemon answers /shutdown with 409 busy', async () => {
    const driftedState = { ...fakeState, pid: process.pid, versionHash: 'old-hash' };
    readDaemonStateMock.mockReturnValue(driftedState);
    fetchMock
      .mockImplementationOnce(async () => ({
        ok: true,
        status: 200,
        json: async () => ({ ok: true, versionHash: 'old-hash' }),
      }))
      .mockImplementationOnce(async () => ({
        ok: false,
        status: 409,
        json: async () => ({ error: 'daemon busy' }),
      }));
    const spawn = vi.fn(async () => {});
    await expect(
      ensureDaemon({
        instanceKey: 'busy-drift',
        versionHash: 'new-hash',
        spawnDaemon: spawn,
      }),
    ).rejects.toThrowError(/busy|alive/);
    expect(spawn).not.toHaveBeenCalled();
  });
});
