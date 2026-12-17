import { afterEach, describe, expect, it, vi } from 'vitest';
import { scheduleCoalescedFlush } from '../flush-scheduler.js';

/**
 * Manual frame pump: the rAF path is driven by invoking the captured callbacks
 * (never `advanceTimersByTime`). Fake timers are used ONLY for the no-rAF
 * fallback branch.
 */
function installFramePump() {
  let queue: FrameRequestCallback[] = [];
  const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb: FrameRequestCallback) => {
    queue.push(cb);
    return queue.length;
  });
  const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
  return {
    rafSpy,
    cancelSpy,
    get depth() {
      return queue.length;
    },
    /** Run every frame callback queued so far (callbacks may queue the next frame). */
    pump(): void {
      const run = queue;
      queue = [];
      for (const cb of run) cb(0);
    },
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('scheduleCoalescedFlush (M2-WI3 triple-rAF coalescing)', () => {
  it('flushes once for N requests inside one window (requests merge)', () => {
    const pump = installFramePump();
    const onFlush = vi.fn();
    const flush = scheduleCoalescedFlush(onFlush);

    for (let i = 0; i < 10; i++) flush.request();
    expect(onFlush).not.toHaveBeenCalled();
    // one pending frame guard: a single chain is armed, not one per request
    expect(pump.depth).toBe(1);

    pump.pump();
    pump.pump();
    expect(onFlush).not.toHaveBeenCalled();
    pump.pump();
    expect(onFlush).toHaveBeenCalledTimes(1);

    for (let i = 0; i < 5; i++) flush.request();
    expect(onFlush).toHaveBeenCalledTimes(1);
  });

  it('schedules again after a flush lands', () => {
    const pump = installFramePump();
    const onFlush = vi.fn();
    const flush = scheduleCoalescedFlush(onFlush);

    flush.request();
    pump.pump();
    pump.pump();
    pump.pump();
    expect(onFlush).toHaveBeenCalledTimes(1);

    flush.request();
    pump.pump();
    pump.pump();
    pump.pump();
    expect(onFlush).toHaveBeenCalledTimes(2);
  });

  it('flushes on a later frame, never synchronously', () => {
    const pump = installFramePump();
    const onFlush = vi.fn();
    const flush = scheduleCoalescedFlush(onFlush);
    flush.request();
    pump.pump();
    expect(onFlush).not.toHaveBeenCalled();
    pump.pump();
    pump.pump();
    expect(onFlush).toHaveBeenCalledTimes(1);
  });

  it('cancel drops the pending window and queued requests', () => {
    const pump = installFramePump();
    const onFlush = vi.fn();
    const flush = scheduleCoalescedFlush(onFlush);

    flush.request();
    flush.cancel();
    expect(pump.cancelSpy).toHaveBeenCalledTimes(1);
    // the frame callback the pump captured before cancel must not flush
    pump.pump();
    pump.pump();
    pump.pump();
    expect(onFlush).not.toHaveBeenCalled();

    // still usable after cancel
    flush.request();
    pump.pump();
    pump.pump();
    pump.pump();
    expect(onFlush).toHaveBeenCalledTimes(1);
  });

  it('falls back to a timer window when requestAnimationFrame is unavailable', () => {
    // Simulate an environment with no rAF at all (the fallback branch):
    // `typeof globalThis.requestAnimationFrame` must read 'undefined'. The
    // descriptor is restored in `finally`, so nothing leaks into another case.
    vi.useFakeTimers();
    const scope = globalThis as unknown as Record<string, unknown>;
    const original = Object.getOwnPropertyDescriptor(scope, 'requestAnimationFrame');
    Object.defineProperty(scope, 'requestAnimationFrame', { value: undefined, configurable: true, writable: true });
    try {
      const onFlush = vi.fn();
      const flush = scheduleCoalescedFlush(onFlush);
      for (let i = 0; i < 8; i++) flush.request();
      expect(onFlush).not.toHaveBeenCalled();
      vi.advanceTimersByTime(49);
      expect(onFlush).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(onFlush).toHaveBeenCalledTimes(1);

      flush.request();
      flush.cancel();
      vi.advanceTimersByTime(500);
      expect(onFlush).toHaveBeenCalledTimes(1);
    } finally {
      if (original) Object.defineProperty(scope, 'requestAnimationFrame', original);
    }
  });
});
