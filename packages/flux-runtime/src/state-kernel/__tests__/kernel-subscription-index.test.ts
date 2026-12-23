import { describe, expect, it } from 'vitest';
import { normalizeRootPath } from '@nop-chaos/flux-core';
import type { ScopeChange, ScopeDependencySet } from '@nop-chaos/flux-core';
import { createStateKernel, kernelFlushStats } from '../kernel.js';
import { scopeChangeHitsDependencies } from '../../scope-change.js';

// Brute-force O(N) reference (mirror of the pre-index kernel flush): flat
// subscriber array, full snapshot scan per change, recheck via
// scopeChangeHitsDependencies. The kernel under test must stay byte-equivalent
// to this on hit sets AND notification order per change.

function buildDependencySet(deps: readonly string[] | undefined): ScopeDependencySet | undefined {
  if (!deps) {
    return undefined;
  }
  if (deps.length === 0) {
    return { paths: [], wildcard: false, broadAccess: false };
  }
  const wildcard = deps.includes('*');
  return { paths: wildcard ? ['*'] : [...deps], wildcard, broadAccess: wildcard };
}

interface ShadowEntry {
  id: number;
  deps: ScopeDependencySet | undefined;
  active: boolean;
  onFlush: (change: ScopeChange) => void;
}

interface ShadowTracker {
  roots: Set<string>;
  wildcard: boolean;
}

interface HitRecord {
  rev: number;
  id: number;
}

function finalizeFrom(tracker: ShadowTracker): ScopeDependencySet {
  return {
    paths: tracker.wildcard ? ['*'] : Array.from(tracker.roots).sort(),
    wildcard: tracker.wildcard,
    broadAccess: tracker.wildcard,
  };
}

function createShadow() {
  const records: Record<string, unknown> = {};
  const entries: ShadowEntry[] = [];
  const pending = new Set<string>();
  const log: HitRecord[] = [];
  let batchDepth = 0;
  let flushing = false;
  let revision = 0;
  let recheckCalls = 0;
  const trackers: ShadowTracker[] = [];
  let lastChangeRevision = 0;

  function read(key: string): unknown {
    const tracker = trackers[trackers.length - 1];
    if (tracker) {
      if (key === '*') {
        tracker.wildcard = true;
      } else {
        const root = normalizeRootPath(key);
        if (root) {
          tracker.roots.add(root);
        }
      }
    }
    return records[key];
  }

  function write(key: string, value: unknown): void {
    if (Object.is(records[key], value)) {
      return;
    }
    records[key] = value;
    pending.add(key);
    if (batchDepth === 0 && !flushing) {
      flush();
    }
  }

  function flush(): void {
    flushing = true;
    try {
      while (pending.size > 0) {
        const keys = Array.from(pending);
        pending.clear();
        const change: ScopeChange = { paths: keys, kind: 'update', revision: ++revision };
        lastChangeRevision = change.revision ?? 0;
        for (const entry of [...entries]) {
          if (!entry.active) {
            continue;
          }
          recheckCalls += 1;
          if (!scopeChangeHitsDependencies(change, entry.deps)) {
            continue;
          }
          log.push({ rev: change.revision ?? 0, id: entry.id });
          entry.onFlush(change);
        }
      }
    } finally {
      flushing = false;
    }
  }

  function removeEntry(entry: ShadowEntry): void {
    if (!entry.active) {
      return;
    }
    entry.active = false;
    const index = entries.indexOf(entry);
    if (index >= 0) {
      entries.splice(index, 1);
    }
  }

  function subscribeDeps(deps: readonly string[] | undefined, listener: () => void, id: number): () => void {
    const entry: ShadowEntry = { id, deps: buildDependencySet(deps), active: true, onFlush: () => listener() };
    entries.push(entry);
    return () => {
      removeEntry(entry);
    };
  }

  function watch(
    readKeys: readonly string[],
    listener: (next: string, prev: string) => void,
    id: number,
  ): () => void {
    let hasPrev = false;
    let prev = '';
    const entry: ShadowEntry = { id, deps: undefined, active: true, onFlush: () => rerun() };

    function evaluate(): { value: string; deps: ScopeDependencySet } {
      const tracker: ShadowTracker = { roots: new Set(), wildcard: false };
      trackers.push(tracker);
      let value: string;
      try {
        value = readKeys.map((key) => String(read(key))).join('|');
      } finally {
        trackers.pop();
      }
      return { value, deps: finalizeFrom(tracker) };
    }

    function rerun(): void {
      const { value, deps } = evaluate();
      entry.deps = deps;
      if (hasPrev && value === prev) {
        return;
      }
      const old = prev;
      prev = value;
      hasPrev = true;
      listener(value, old);
    }

    const first = evaluate();
    prev = first.value;
    hasPrev = true;
    entry.deps = first.deps;
    entries.push(entry);
    return () => {
      removeEntry(entry);
    };
  }

  function createComputed(readKeys: readonly string[], id: number) {
    const state: {
      hasValue: boolean;
      value: string;
      dirty: boolean;
      deps: ScopeDependencySet | undefined;
      entry: ShadowEntry | undefined;
    } = { hasValue: false, value: '', dirty: true, deps: undefined, entry: undefined };
    const listeners = new Set<() => void>();

    function recompute(): void {
      const tracker: ShadowTracker = { roots: new Set(), wildcard: false };
      trackers.push(tracker);
      let next: string;
      try {
        next = readKeys.map((key) => String(read(key))).join('|');
      } finally {
        trackers.pop();
      }
      const deps = finalizeFrom(tracker);
      state.deps = deps;
      if (state.entry) {
        state.entry.deps = deps;
      }
      state.dirty = false;
      if (state.hasValue && state.value === next) {
        return;
      }
      state.value = next;
      state.hasValue = true;
    }

    function invalidate(): void {
      const before = state.value;
      const hadValue = state.hasValue;
      state.dirty = true;
      recompute();
      if (hadValue !== state.hasValue || !Object.is(before, state.value)) {
        for (const listener of [...listeners]) {
          listener();
        }
      }
    }

    function get(): string {
      const needsEvaluation =
        !state.hasValue || state.dirty || state.entry === undefined || pending.size > 0;
      if (needsEvaluation) {
        recompute();
      }
      return state.value;
    }

    function subscribe(listener: () => void): () => void {
      if (!state.entry) {
        if (!state.hasValue || !state.deps) {
          recompute();
        }
        const entry: ShadowEntry = { id, deps: state.deps, active: true, onFlush: () => invalidate() };
        state.entry = entry;
        entries.push(entry);
      }
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && state.entry) {
          removeEntry(state.entry);
          state.entry = undefined;
          state.dirty = true;
        }
      };
    }

    return { get, subscribe };
  }

  function batch(fn: () => void): void {
    batchDepth += 1;
    try {
      fn();
    } finally {
      batchDepth -= 1;
      if (batchDepth === 0 && !flushing) {
        flush();
      }
    }
  }

  return {
    records,
    log,
    read,
    write,
    batch,
    subscribeDeps,
    watch,
    createComputed,
    stats: {
      get recheckCalls() {
        return recheckCalls;
      },
      get lastRev() {
        return lastChangeRevision;
      },
    },
  };
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const KEY_POOL = ['a', 'b', 'b.c', 'items', 'items[0]', 'items[0].name', 'f', 'g.h', 'zzz', '*'];

const DEPS_VARIANTS: (readonly string[] | undefined)[] = [
  undefined,
  [],
  ['*'],
  ['a'],
  ['b.c'],
  ['items[0].name'],
  ['items'],
  ['a', 'b.c'],
  ['zzz'],
  ['items[0]', 'f'],
  ['g.h'],
  ['b'],
];

describe('kernel subscription index equivalence (WI13 Phase 1)', () => {
  it('matches the brute-force O(N) reference on hit sets, notification order, and records across randomized scenarios', () => {
    for (const seed of [1]) {
      const rng = mulberry32(seed);
      const kernel = createStateKernel();
      const kernelLog: HitRecord[] = [];
      const shadowLog: HitRecord[] = [];
      const shadow = createShadow();
      const bindings: { unsubK: () => void; unsubS: () => void }[] = [];
      const dynamicKeys: string[] = [];
      const allKeys = (): string[] => [...KEY_POOL, ...dynamicKeys];
      let nextId = 1;
      let nextValue = 1;

      const pick = <T,>(items: readonly T[]): T => items[Math.floor(rng() * items.length)]!;

      function makeBehavior(id: number): { kernelListener: () => void; shadowListener: () => void } {
        const shouldWrite = rng() < 0.3;
        const writeKey = `w${id}`;
        dynamicKeys.push(writeKey);
        const writeValue = nextValue++;
        return {
          kernelListener: () => {
            kernelLog.push({ rev: kernelFlushStats.lastChangeRevision, id });
            if (shouldWrite) {
              kernel.set(writeKey, writeValue);
            }
          },
          shadowListener: () => {
            shadowLog.push({ rev: shadow.stats.lastRev, id });
            if (shouldWrite) {
              shadow.write(writeKey, writeValue);
            }
          },
        };
      }

      for (let step = 0; step < 140; step += 1) {
        kernelLog.length = 0;
        shadowLog.length = 0;
        const roll = rng();

        if (roll < 0.3) {
          const key = pick(allKeys());
          const value = nextValue++;
          kernel.set(key, value);
          shadow.write(key, value);
        } else if (roll < 0.45) {
          const writes = Array.from({ length: 1 + Math.floor(rng() * 3) }, () => ({
            key: pick(allKeys()),
            value: nextValue++,
          }));
          kernel.batch(() => {
            for (const w of writes) {
              kernel.set(w.key, w.value);
            }
          });
          shadow.batch(() => {
            for (const w of writes) {
              shadow.write(w.key, w.value);
            }
          });
        } else if (roll < 0.65) {
          const id = nextId++;
          const deps = pick(DEPS_VARIANTS);
          const behavior = makeBehavior(id);
          const unsubK = kernel.subscribeDeps(deps, behavior.kernelListener);
          const unsubS = shadow.subscribeDeps(deps, behavior.shadowListener, id);
          bindings.push({ unsubK, unsubS });
        } else if (roll < 0.75) {
          if (bindings.length > 0) {
            const index = Math.floor(rng() * bindings.length);
            const binding = bindings[index];
            bindings.splice(index, 1);
            binding.unsubK();
            binding.unsubS();
          }
        } else if (roll < 0.88) {
          const id = nextId++;
          const readKeys = Array.from({ length: 1 + Math.floor(rng() * 3) }, () => pick(allKeys()));
          const behavior = makeBehavior(id);
          const unsubK = kernel.watch(
            () => readKeys.map((key) => String(kernel.get(key))).join('|'),
            behavior.kernelListener,
          );
          const unsubS = shadow.watch(readKeys, behavior.shadowListener, id);
          bindings.push({ unsubK, unsubS });
        } else {
          const id = nextId++;
          const readKeys = Array.from({ length: 1 + Math.floor(rng() * 3) }, () => pick(allKeys()));
          const behavior = makeBehavior(id);
          const computed = kernel.computed(() => readKeys.map((key) => String(kernel.get(key))).join('|'));
          const shadowComputed = shadow.createComputed(readKeys, id);
          const unsubK = computed.subscribe(behavior.kernelListener);
          const unsubS = shadowComputed.subscribe(behavior.shadowListener);
          void computed.get();
          void shadowComputed.get();
          bindings.push({ unsubK, unsubS });
        }

        expect(shadowLog, `seed ${seed} step ${step} notification log`).toEqual(kernelLog);
        for (const key of allKeys()) {
          expect(kernel.get(key), `seed ${seed} step ${step} record ${key}`).toBe(
            shadow.records[key] ?? undefined,
          );
        }
      }
    }
  });
});

// ---- Phase 2: micro-benchmark + hit-count evidence (evidence, not a gate) ----

interface BenchWrite {
  key: string;
  value: number;
}

interface BenchResult {
  callbacks: number;
  recheckCalls: number;
  wallMs: number;
}

function makeBenchWrites(poolSize: number, writeCount: number, seed: number): BenchWrite[] {
  const rng = mulberry32(seed);
  return Array.from({ length: writeCount }, (_, i) => ({
    key: `k${Math.floor(rng() * poolSize)}`,
    value: i + 1,
  }));
}

function benchKernel(subscriberCount: number, fanoutKeys: number, writes: BenchWrite[]): BenchResult {
  const kernel = createStateKernel();
  let callbacks = 0;
  const onNotify = () => {
    callbacks += 1;
  };
  for (let i = 0; i < subscriberCount; i += 1) {
    const deps: string[] = [];
    for (let k = 0; k < fanoutKeys; k += 1) {
      deps.push(`k${(i + k) % 100}`);
    }
    kernel.subscribeDeps(deps, onNotify);
  }
  kernel.subscribeDeps(undefined, onNotify);
  kernel.subscribeDeps(['*'], onNotify);
  kernel.subscribeDeps([], onNotify);

  kernelFlushStats.recheckCalls = 0;
  const start = performance.now();
  for (const w of writes) {
    kernel.set(w.key, w.value);
  }
  return { callbacks, recheckCalls: kernelFlushStats.recheckCalls, wallMs: performance.now() - start };
}

function benchShadow(subscriberCount: number, fanoutKeys: number, writes: BenchWrite[]): BenchResult {
  const shadow = createShadow();
  let callbacks = 0;
  const onNotify = () => {
    callbacks += 1;
  };
  for (let i = 0; i < subscriberCount; i += 1) {
    const deps: string[] = [];
    for (let k = 0; k < fanoutKeys; k += 1) {
      deps.push(`k${(i + k) % 100}`);
    }
    shadow.subscribeDeps(deps, onNotify, i);
  }
  shadow.subscribeDeps(undefined, onNotify, subscriberCount);
  shadow.subscribeDeps(['*'], onNotify, subscriberCount + 1);
  shadow.subscribeDeps([], onNotify, subscriberCount + 2);

  const start = performance.now();
  for (const w of writes) {
    shadow.write(w.key, w.value);
  }
  return { callbacks, recheckCalls: shadow.stats.recheckCalls, wallMs: performance.now() - start };
}

describe('kernel subscription index micro-benchmark (WI13 Phase 2)', () => {
  it('keeps callback counts identical to the brute-force reference and records scan/time evidence', () => {
    const lines: string[] = [];
    for (const subscriberCount of [100, 1000]) {
      for (const [label, fanoutKeys] of [['1%', 1], ['10%', 10]] as const) {
        const writes = makeBenchWrites(100, 1000, subscriberCount * 10 + fanoutKeys);
        const before = benchShadow(subscriberCount, fanoutKeys, writes);
        const after = benchKernel(subscriberCount, fanoutKeys, writes);
        expect(after.callbacks).toBe(before.callbacks);
        lines.push(
          `N=${subscriberCount} fanout=${label} writes=1000 callbacks before=${before.callbacks} after=${after.callbacks} ` +
            `rechecks before=${before.recheckCalls} after=${after.recheckCalls} ` +
            `wallMs before=${before.wallMs.toFixed(1)} after=${after.wallMs.toFixed(1)}`,
        );
      }
    }
    console.log(`[wi13-bench]\n${lines.join('\n')}`);
  });
});
