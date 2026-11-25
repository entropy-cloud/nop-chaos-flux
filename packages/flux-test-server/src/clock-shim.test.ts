import { describe, expect, it } from 'vitest';
import { runInNewContext } from 'node:vm';
import { buildClockRestoreSource, buildClockShimSource } from './clock-shim.js';

interface ClockSandbox {
  Date: DateConstructor;
  setTimeout: (fn: () => void, delay?: number) => ReturnType<typeof setTimeout>;
  clearTimeout: (id: number | undefined) => void;
  setInterval: (fn: () => void, delay?: number) => ReturnType<typeof setInterval>;
  clearInterval: (id: number | undefined) => void;
  performance: { now: () => number };
  window: Record<string, unknown>;
  __result: unknown;
}

function makeSandbox(): ClockSandbox {
  const sandbox: ClockSandbox = {
    Date,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    performance,
    window: {},
    __result: undefined,
  };
  sandbox.window = sandbox as unknown as Record<string, unknown>;
  return sandbox;
}

describe('clock shim (fake clock, Playwright setFixedTime parity)', () => {
  it('freezes Date.now/new Date at the fixed instant while timers keep running', () => {
    const sandbox = makeSandbox();
    runInNewContext(`${buildClockShimSource(1_700_000_000_000)}; __result = { now: Date.now(), iso: new Date().toISOString(), str: String(Date()) };`, sandbox as unknown as Record<string, unknown>);
    const result = sandbox.__result as { now: number; iso: string; str: string };
    expect(result.now).toBe(1_700_000_000_000);
    expect(result.iso).toBe('2023-11-14T22:13:20.000Z');
    expect(typeof result.str).toBe('string');
    // constructor with args keeps passthrough semantics
    runInNewContext('__result = new Date(0).getTime();', sandbox as unknown as Record<string, unknown>);
    expect(sandbox.__result).toBe(0);
  });

  it('performance.now keeps advancing from the anchored offset', async () => {
    const sandbox = makeSandbox();
    runInNewContext(`${buildClockShimSource(1_000_000)}; __result = performance.now();`, sandbox as unknown as Record<string, unknown>);
    expect(sandbox.__result).toBeGreaterThanOrEqual(1_000_000);
    await new Promise((resolve) => setTimeout(resolve, 20));
    runInNewContext('__result = performance.now();', sandbox as unknown as Record<string, unknown>);
    expect(sandbox.__result).toBeGreaterThan(1_000_000 + 5);
  });

  it('restore unwinds the takeover: Date.now ticks and __fluxClock is removed', async () => {
    const sandbox = makeSandbox();
    runInNewContext(buildClockShimSource(1_700_000_000_000), sandbox as unknown as Record<string, unknown>);
    runInNewContext(`${buildClockRestoreSource()}; __result = window.__fluxClock;`, sandbox as unknown as Record<string, unknown>);
    expect(sandbox.__result).toBeUndefined();
    const before = sandbox.Date.now();
    await new Promise((resolve) => setTimeout(resolve, 15));
    expect(sandbox.Date.now()).toBeGreaterThanOrEqual(before);
    expect(sandbox.Date.now()).not.toBe(1_700_000_000_000);
  });

  it('restore without an installed shim reports restored:false', () => {
    const sandbox = makeSandbox();
    runInNewContext(`__result = (${buildClockRestoreSource()});`, sandbox as unknown as Record<string, unknown>);
    expect(sandbox.__result).toEqual({ restored: false });
  });

  it('re-applying with a new epoch moves the fixed instant', () => {
    const sandbox = makeSandbox();
    runInNewContext(`${buildClockShimSource(1)}; ${buildClockShimSource(2)}; __result = Date.now();`, sandbox as unknown as Record<string, unknown>);
    expect(sandbox.__result).toBe(2);
  });
});
