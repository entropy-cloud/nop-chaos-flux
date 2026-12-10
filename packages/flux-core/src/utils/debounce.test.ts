import { describe, expect, it, vi, afterEach, beforeEach } from 'vitest';
import { cancelPendingDebounce, scheduleDebounce } from './debounce.js';

describe('scheduleDebounce', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('resolves after the given timeout', async () => {
    const map = new Map<string, any>();
    const promise = scheduleDebounce(map, 'key', 10, () => 'result');

    expect(map.has('key')).toBe(true);

    const value = await promise;
    expect(value).toBe('result');
    expect(map.has('key')).toBe(false);
  });

  it('cancels previous pending for the same key', async () => {
    const map = new Map<string, any>();
    const firstResolve = vi.fn();

    const firstPromise = scheduleDebounce(map, 'key', 100, () => 'first');
    firstPromise.then(firstResolve);

    const secondPromise = scheduleDebounce(map, 'key', 10, () => 'second');

    await secondPromise;
    await expect(secondPromise).resolves.toBe('second');

    await vi.waitFor(() => {
      expect(firstResolve).toHaveBeenCalledWith(undefined);
    });
  });

  it('supports multiple independent keys', async () => {
    const map = new Map<string, any>();

    const [r1, r2] = await Promise.all([
      scheduleDebounce(map, 'a', 10, () => 'A'),
      scheduleDebounce(map, 'b', 10, () => 'B'),
    ]);

    expect(r1).toBe('A');
    expect(r2).toBe('B');
  });

  it('propagates factory rejection', async () => {
    const map = new Map<string, any>();
    const error = new Error('factory failed');

    await expect(
      scheduleDebounce(map, 'key', 10, () => Promise.reject(error)),
    ).rejects.toThrow('factory failed');

    expect(map.has('key')).toBe(false);
  });

  it('propagates sync factory throw', async () => {
    const map = new Map<string, any>();

    await expect(
      scheduleDebounce(map, 'key', 10, () => {
        throw new Error('sync fail');
      }),
    ).rejects.toThrow('sync fail');

    expect(map.has('key')).toBe(false);
  });

  it('works with async factory', async () => {
    const map = new Map<string, any>();
    const value = await scheduleDebounce(map, 'key', 10, async () => {
      return 'async-result';
    });

    expect(value).toBe('async-result');
  });
});

describe('cancelPendingDebounce', () => {
  it('cancels pending entry and resolves with given value', async () => {
    const map = new Map<string, any>();
    const resolveSpy = vi.fn();

    const promise = scheduleDebounce(map, 'key', 100, () => 'never');
    promise.then(resolveSpy);

    expect(map.has('key')).toBe(true);

    const cancelled = cancelPendingDebounce(map, 'key', 'cancelled');
    expect(cancelled).toBe(true);
    expect(map.has('key')).toBe(false);

    await vi.waitFor(() => {
      expect(resolveSpy).toHaveBeenCalledWith('cancelled');
    });
  });

  it('returns false for non-existent key', () => {
    const map = new Map<string, any>();
    const result = cancelPendingDebounce(map, 'nonexistent');
    expect(result).toBe(false);
  });

  it('resolves with undefined when no resolveWith given', async () => {
    const map = new Map<string, any>();
    const resolveSpy = vi.fn();

    const promise = scheduleDebounce(map, 'key', 100, () => 'never');
    promise.then(resolveSpy);

    cancelPendingDebounce(map, 'key');

    await vi.waitFor(() => {
      expect(resolveSpy).toHaveBeenCalledWith(undefined);
    });
  });

  it('does not affect other keys', async () => {
    const map = new Map<string, any>();
    const resolveSpy = vi.fn();

    const promise = scheduleDebounce(map, 'keep', 10, () => 'kept');
    promise.then(resolveSpy);
    scheduleDebounce(map, 'cancel', 100, () => 'lost');

    cancelPendingDebounce(map, 'cancel');

    await promise;
    expect(resolveSpy).toHaveBeenCalledWith('kept');
  });
});

// P1-MA2.1-003: debounce windows must observe abort signals — an aborted
// interaction must never run its debounced factory, and the abort listener
// must not leak past the end of the debounce window.
describe('scheduleDebounce abort signal', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('rejects immediately without scheduling when signal is already aborted', async () => {
    const pending = new Map();
    const controller = new AbortController();
    controller.abort();
    let factoryCalled = false;

    const promise = scheduleDebounce(pending, 'a', 100, () => {
      factoryCalled = true;
      return 1;
    }, controller.signal);

    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
    expect(pending.has('a')).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    expect(factoryCalled).toBe(false);
  });

  it('cancels the timer and rejects when aborted mid-window', async () => {
    const pending = new Map();
    const controller = new AbortController();
    let factoryCalled = false;

    const promise = scheduleDebounce(pending, 'a', 100, () => {
      factoryCalled = true;
      return 1;
    }, controller.signal);

    expect(pending.has('a')).toBe(true);
    controller.abort();

    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
    expect(pending.has('a')).toBe(false);

    await vi.advanceTimersByTimeAsync(200);
    expect(factoryCalled).toBe(false);
  });

  it('detaches the abort listener when the timer fires normally', async () => {
    const pending = new Map();
    const controller = new AbortController();

    const promise = scheduleDebounce(pending, 'a', 50, () => 'done', controller.signal);
    await vi.advanceTimersByTimeAsync(50);
    await expect(promise).resolves.toBe('done');

    // The abort listener must be gone: firing the signal afterwards must not
    // reject the already-settled promise or resurrect the map entry.
    controller.abort();
    await vi.advanceTimersByTimeAsync(50);
    await expect(promise).resolves.toBe('done');
    expect(pending.has('a')).toBe(false);
  });

  it('detaches the abort listener when superseded by cancelPendingDebounce', async () => {
    const pending = new Map();
    const controller = new AbortController();

    const promise = scheduleDebounce(pending, 'a', 100, () => 'original', controller.signal);
    cancelPendingDebounce(pending, 'a', 'replaced');
    await expect(promise).resolves.toBe('replaced');

    // Aborting after cancellation must not reject the resolved promise again.
    controller.abort();
    await expect(promise).resolves.toBe('replaced');
    expect(pending.has('a')).toBe(false);
  });

  it('does not cancel a sibling entry when the signal is pre-aborted', async () => {
    const pending = new Map();
    const controller = new AbortController();

    const sibling = scheduleDebounce(pending, 'a', 100, () => 'sibling');
    controller.abort();

    await expect(
      scheduleDebounce(pending, 'a', 100, () => 'never', controller.signal),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(pending.has('a')).toBe(true);

    await vi.advanceTimersByTimeAsync(100);
    await expect(sibling).resolves.toBe('sibling');
  });
});
