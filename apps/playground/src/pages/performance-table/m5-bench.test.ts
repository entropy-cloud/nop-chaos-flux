import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  armM5ScopeStoreWakeWrapper,
  getM5WakeStats,
  installM5Bench,
  uninstallM5Bench,
} from './m5-bench.js';

function createFakeScopeStore() {
  const listeners = new Set<(change: unknown) => void>();
  let snapshot = { v: 0 };
  return {
    getSnapshot: () => snapshot,
    subscribe(listener: (change: unknown) => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    update(next: { v: number }) {
      const prev = snapshot;
      snapshot = next;
      for (const listener of Array.from(listeners)) {
        listener({ paths: ['v'], prev, next });
      }
    },
    liveListenerCount: () => listeners.size,
  };
}

describe('m5-bench wake wrapper', () => {
  beforeEach(() => {
    uninstallM5Bench();
  });

  afterEach(() => {
    uninstallM5Bench();
  });

  it('counts live listener wake-ups per store update and is idempotent per store', () => {
    const store = createFakeScopeStore();
    const armed = armM5ScopeStoreWakeWrapper({
      store,
      scopeId: 'scope-a',
      atLayoutPhase: true,
    });
    expect(armed).toBe(true);

    const first: string[] = [];
    const unsubscribeFirst = store.subscribe((change) => {
      first.push(JSON.stringify(change));
    });
    const second = store.subscribe(() => undefined);

    expect(getM5WakeStats()).toMatchObject({
      armed: true,
      armedAtLayoutPhase: true,
      scopeId: 'scope-a',
      registrations: 2,
      woken: 0,
    });

    store.update({ v: 1 });
    expect(getM5WakeStats().woken).toBe(2);
    expect(first).toEqual([JSON.stringify({ paths: ['v'], prev: { v: 0 }, next: { v: 1 } })]);

    unsubscribeFirst();
    second();
    store.update({ v: 2 });
    expect(getM5WakeStats().woken).toBe(2);

    const rearm = armM5ScopeStoreWakeWrapper({ store, scopeId: 'scope-a', atLayoutPhase: true });
    expect(rearm).toBe(true);
    expect(getM5WakeStats().registrations).toBe(2);
  });

  it('re-arming on a fresh store resets counters to the new store population', () => {
    const storeA = createFakeScopeStore();
    const storeB = createFakeScopeStore();
    armM5ScopeStoreWakeWrapper({ store: storeA, scopeId: 'a', atLayoutPhase: true });
    storeA.subscribe(() => undefined);
    storeA.update({ v: 1 });
    expect(getM5WakeStats().woken).toBe(1);

    armM5ScopeStoreWakeWrapper({ store: storeB, scopeId: 'b', atLayoutPhase: true });
    expect(getM5WakeStats()).toMatchObject({ scopeId: 'b', registrations: 0, woken: 0 });

    storeB.subscribe(() => undefined);
    storeB.update({ v: 1 });
    expect(getM5WakeStats().woken).toBe(1);
    expect(storeA.liveListenerCount()).toBe(1);
  });

  it('rejects stores without a subscribe function', () => {
    // Module-level wake state persists across this file's tests; this case
    // only asserts the rejection of malformed store handles.
    expect(armM5ScopeStoreWakeWrapper({ store: {}, scopeId: 'x', atLayoutPhase: false })).toBe(
      false,
    );
    expect(armM5ScopeStoreWakeWrapper({ store: null, scopeId: 'x', atLayoutPhase: false })).toBe(
      false,
    );
  });

  it('install/uninstall manages the window API', () => {
    const host = {
      getMetrics: () => ({
        commitCount: 0,
        totalActualDuration: 0,
        lastActualDuration: 0,
        averageActualDuration: 0,
        maxActualDuration: 0,
        lastCommitAt: 0,
        commitRevision: 0,
      }),
      getPageRuntime: () => null,
    };
    installM5Bench(host);
    expect(typeof window.__NOP_M5_BENCH__?.runInteractionScript).toBe('function');
    uninstallM5Bench();
    expect(window.__NOP_M5_BENCH__).toBeUndefined();
  });
});
