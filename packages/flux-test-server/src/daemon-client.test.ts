import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Agent } from 'undici';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  runViaDaemon,
  stopDaemon,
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
