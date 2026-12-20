import { describe, expect, it } from 'vitest';
import { buildTimerGuardShimSource } from './timer-guard-shim.js';

interface TimerEntry {
  id: number;
  callback: () => void;
  delay: number;
  interval: boolean;
}

interface GuardShape {
  trace: Array<{
    seq: number;
    kind: 'timer-fire' | 'timer-late' | 'timer-burst';
    name?: string;
    delay?: number;
    callbacks?: Array<{ name: string; delay: number; scheduledAt: number }>;
    scheduledAt?: number;
    firedAt?: number;
    driftMs?: number;
  }>;
}

function install(now: { value: number }, thresholdMs = 1_000) {
  const timers: TimerEntry[] = [];
  let nextId = 1;
  const register = (callback: () => void, delay: number, interval: boolean): number => {
    const entry: TimerEntry = { id: nextId++, callback, delay, interval };
    timers.push(entry);
    return entry.id;
  };
  const window: Record<string, unknown> = {
    setTimeout: (callback: () => void, delay = 0) => register(callback, Number(delay) || 0, false),
    setInterval: (callback: () => void, delay = 0) => register(callback, Number(delay) || 0, true),
    clearTimeout: (id: number) => {
      const index = timers.findIndex((t) => t.id === id && !t.interval);
      if (index >= 0) timers.splice(index, 1);
    },
    clearInterval: (id: number) => {
      const index = timers.findIndex((t) => t.id === id && t.interval);
      if (index >= 0) timers.splice(index, 1);
    },
  };
  const performance = { now: () => now.value };
  // Indirect eval inside a function scope: the shim source references
  // window/performance as free identifiers and returns its completion value.
  // eslint-disable-next-line no-new-func -- shim sources are plain IIFE strings by contract
  const result = new Function(
    'src',
    'window',
    'performance',
    'return eval(src);',
  )(buildTimerGuardShimSource({ burstThresholdMs: thresholdMs }), window, performance) as Record<string, unknown>;
  const guard = window.__fluxTimerGuard as GuardShape;
  const setTimeoutW = window.setTimeout as (fn: () => void, delay?: number) => number;
  const setIntervalW = window.setInterval as (fn: () => void, delay?: number) => number;
  const clearTimeoutW = window.clearTimeout as (id: number) => void;
  return { timers, result, guard, setTimeoutW, setIntervalW, clearTimeoutW };
}

describe('timer guard shim', () => {
  it('wraps setTimeout/setInterval and returns native ids', () => {
    const clock = { value: 0 };
    const { timers, result, setTimeoutW, setIntervalW, clearTimeoutW } = install(clock);
    expect(result).toMatchObject({ applied: true, burstThresholdMs: 1_000 });
    const ran: number[] = [];
    const oneshot = () => ran.push(1);
    const repeating = () => ran.push(2);
    const id = setTimeoutW(oneshot, 10);
    const intervalId = setIntervalW(repeating, 20);
    expect(timers.map((t) => t.interval)).toEqual([false, true]);
    expect(timers.map((t) => t.delay)).toEqual([10, 20]);
    clearTimeoutW(id);
    expect(timers.filter((t) => !t.interval)).toHaveLength(0);
    void intervalId;
    expect(ran).toEqual([]);
  });

  it('runs on-time callbacks immediately and records the fire trace', () => {
    const clock = { value: 0 };
    const { timers, guard, setTimeoutW } = install(clock);
    const ran: string[] = [];
    const onTime = () => ran.push('a');
    setTimeoutW(onTime, 10);
    clock.value = 15; // drift = 15 - 0 - 10 = 5 < threshold
    timers[0]!.callback();
    expect(ran).toEqual(['a']);
    const fires = guard.trace.filter((entry) => entry.kind === 'timer-fire');
    expect(fires).toHaveLength(1);
    expect(fires[0]).toMatchObject({ name: 'onTime', delay: 10, driftMs: 5 });
    expect(fires[0]!.firedAt).toBe(15);
  });

  it('coalesces burst-delayed callbacks: exactly once, original schedule order, shared batch entry', () => {
    const clock = { value: 0 };
    const { timers, guard, setTimeoutW } = install(clock);
    const ran: string[] = [];
    const first = () => ran.push('first');
    const second = () => ran.push('second');
    setTimeoutW(first, 10);
    setTimeoutW(second, 20);
    expect(timers.filter((t) => !t.interval)).toHaveLength(2);

    // burst: both fire far past schedule, second fires before first
    clock.value = 4_000;
    timers.filter((t) => !t.interval)[1]!.callback();
    timers.filter((t) => !t.interval)[0]!.callback();
    expect(ran).toEqual([]); // held back for the shared batch drain

    // drain macrotask was scheduled through the native channel
    const drains = timers.filter((t) => !t.interval).slice(2);
    expect(drains.length).toBeGreaterThanOrEqual(1);
    clock.value = 4_001;
    for (const drain of drains) drain.callback();

    expect(ran).toEqual(['first', 'second']); // schedule order, each exactly once
    const burst = guard.trace.filter((entry) => entry.kind === 'timer-burst');
    expect(burst).toHaveLength(1);
    expect(burst[0]!.callbacks).toEqual([
      { name: 'first', delay: 10, scheduledAt: 0 },
      { name: 'second', delay: 20, scheduledAt: 0 },
    ]);
    expect(burst[0]!.driftMs).toBe(4_001); // firedAt 4001 - min scheduledAt 0
    expect(guard.trace.filter((entry) => entry.kind === 'timer-late')).toHaveLength(2);
  });

  it('keeps the trace ring capped', () => {
    const clock = { value: 0 };
    const { timers, guard, setTimeoutW } = install(clock);
    const noop = () => {};
    for (let i = 0; i < 1_200; i += 1) {
      setTimeoutW(noop, 0);
      timers.filter((t) => !t.interval).at(-1)!.callback();
    }
    expect(guard.trace.length).toBeLessThanOrEqual(500);
  });
});
