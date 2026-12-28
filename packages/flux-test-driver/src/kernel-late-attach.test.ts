import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// startLogEmit consumes the native-clock seam; capture the 1s tick callback and
// freeze the monotonic clock so ticks run deterministically under test control.
const h = vi.hoisted(() => ({
  ticks: [] as Array<() => void>,
  clock: { now: 0 },
}));

vi.mock('./native-clock.js', () => ({
  nativeMonotonicNow: () => h.clock.now,
  nativeDateNow: () => h.clock.now,
  nativeSleep: (ms: number) => {
    h.clock.now += ms;
    return Promise.resolve();
  },
  nativeSetTimeout: (() => 0) as unknown as typeof globalThis.setTimeout,
  nativeClearTimeout: (() => {}) as unknown as typeof globalThis.clearTimeout,
  nativeSetInterval: ((fn: () => void) => {
    h.ticks.push(fn);
    return h.ticks.length;
  }) as unknown as typeof globalThis.setInterval,
  nextPollIntervalMs: (_attempt: number, explicit?: number) => explicit ?? 10,
}));

import type { DebuggerApiView } from './types.js';

type InstallFt = typeof import('./kernel.js').installFt;

async function freshInstallFt(): Promise<InstallFt> {
  // kernel.ts keeps module-level gatewaySocket/logTimer state; a fresh module
  // instance per test keeps each install isolated.
  vi.resetModules();
  const mod = await import('./kernel.js');
  return mod.installFt;
}

class FakeWebSocket {
  static OPEN = 1;
  static instances: FakeWebSocket[] = [];
  readonly url: string;
  readyState = 1;
  readonly sent: string[] = [];
  private readonly listeners = new Map<string, Array<(event?: unknown) => void>>();

  constructor(url: string) {
    this.url = url;
    FakeWebSocket.instances.push(this);
  }

  send(data: string): void {
    this.sent.push(data);
  }

  addEventListener(type: string, fn: (event?: unknown) => void): void {
    const list = this.listeners.get(type) ?? [];
    list.push(fn);
    this.listeners.set(type, list);
  }

  removeEventListener(type: string, fn: (event?: unknown) => void): void {
    this.listeners.set(
      type,
      (this.listeners.get(type) ?? []).filter((registered) => registered !== fn),
    );
  }

  emitOpen(): void {
    for (const fn of this.listeners.get('open') ?? []) fn({});
  }
}

interface FakeWindow {
  console: { error: (...args: unknown[]) => void };
  addEventListener: (type: string, fn: unknown) => void;
  __NOP_DEBUGGER_API__?: DebuggerApiView;
  __FLUX_TEST_GATEWAY_PORT__?: number;
  __FLUX_TEST_TARGET_ID__?: string;
  __FLUX_TEST_ERRORS_INSTALLED__?: boolean;
  __FLUX_TEST_ERRORS__?: unknown[];
  __FLUX_FT__?: unknown;
  [key: string]: unknown;
}

function makeWindow(kernel?: DebuggerApiView): FakeWindow {
  return {
    console: { error: () => {} },
    addEventListener: () => {},
    __NOP_DEBUGGER_API__: kernel,
    __FLUX_TEST_GATEWAY_PORT__: 9876,
    __FLUX_TEST_TARGET_ID__: 'target-1',
  };
}

function makeKernel(): DebuggerApiView {
  return {
    controllerId: 'controller-1',
    sessionId: 'session-1',
    getSnapshot: () => ({ scopes: {} }),
    getStability: () => ({ stable: true, counters: {} }),
    queryEvents: () => [],
  } as unknown as DebuggerApiView;
}

function attachFrames(
  socket: FakeWebSocket,
): Array<{ attached?: boolean; gatewayConnected?: boolean }> {
  return socket.sent
    .map((raw) =>
      JSON.parse(raw) as {
        event: string;
        payload?: { phase?: string; attached?: boolean; gatewayConnected?: boolean };
      },
    )
    .filter((frame) => frame.event === 'test.result' && frame.payload?.phase === 'attach')
    .map((frame) => frame.payload as { attached?: boolean; gatewayConnected?: boolean });
}

describe('startLogEmit late-attach re-emission', () => {
  beforeEach(() => {
    h.ticks.length = 0;
    h.clock.now = 0;
    FakeWebSocket.instances = [];
    vi.stubGlobal('WebSocket', FakeWebSocket);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('re-emits attached:true exactly once when the kernel mounts after installFt', async () => {
    const installFt = await freshInstallFt();
    const win = makeWindow();
    vi.stubGlobal('window', win);

    const result = await installFt({ gateway: true, waitForKernelMs: 0 });
    expect(result.attached).toBe(false);
    expect(result.gatewayConnected).toBe(true);

    const socket = FakeWebSocket.instances[0]!;
    socket.emitOpen();
    expect(attachFrames(socket).map((frame) => frame.attached)).toEqual([false]);

    // The kernel mounts late — a login-gated route mount during the spec body.
    win.__NOP_DEBUGGER_API__ = makeKernel();
    h.ticks[0]!();
    expect(attachFrames(socket).map((frame) => frame.attached)).toEqual([false, true]);

    // One-shot: later ticks do not re-emit.
    h.ticks[0]!();
    expect(attachFrames(socket).map((frame) => frame.attached)).toEqual([false, true]);
  });

  it('never re-emits while the kernel stays absent', async () => {
    const installFt = await freshInstallFt();
    const win = makeWindow();
    vi.stubGlobal('window', win);

    const result = await installFt({ gateway: true, waitForKernelMs: 0 });
    expect(result.attached).toBe(false);

    const socket = FakeWebSocket.instances[0]!;
    socket.emitOpen();
    h.ticks[0]!();
    h.ticks[0]!();
    expect(attachFrames(socket).map((frame) => frame.attached)).toEqual([false]);
  });

  it('re-emits the same attached:true value when the kernel was present at install', async () => {
    const installFt = await freshInstallFt();
    const win = makeWindow(makeKernel());
    vi.stubGlobal('window', win);

    const result = await installFt({ gateway: true, waitForKernelMs: 0 });
    expect(result.attached).toBe(true);

    const socket = FakeWebSocket.instances[0]!;
    socket.emitOpen();
    expect(attachFrames(socket).map((frame) => frame.attached)).toEqual([true]);

    h.ticks[0]!();
    // Redundant but harmless: the runner merges last-wins with the same value.
    expect(attachFrames(socket).map((frame) => frame.attached)).toEqual([true, true]);
  });
});