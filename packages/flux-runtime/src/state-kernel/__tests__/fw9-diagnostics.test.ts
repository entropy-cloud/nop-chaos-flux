import { describe, expect, it } from 'vitest';
import { createStateKernel } from '../kernel.js';
import { KERNEL_WRITE_TIMELINE_CAPACITY } from '../kernel-diagnostics.js';
import type { StateKernel } from '../kernel-contract.js';

// FW-9 Phase 1 kernel-side contract tests: per-write timeline ring buffer
// (`__kernelWriteTimeline__`) attached at the EXISTING FW-13 recordFlush
// bypass point — no second instrumentation point. Read-only / pure bypass:
// none of it may change candidate collection, hit testing, or notification
// sets (red line 3 self-check).

interface WriteTimelineEntry {
  revision: number;
  paths: readonly string[];
  notifiedCount: number;
  timestamp: number;
}

interface WriteTimelineSnapshot {
  capacity: number;
  dropped: number;
  degraded: boolean;
  entries: readonly WriteTimelineEntry[];
}

function writeTimeline(kernel: StateKernel): WriteTimelineSnapshot {
  const hook = (kernel as unknown as Record<string, unknown>).__kernelWriteTimeline__;
  expect(hook, 'FW-9 write timeline export hook must exist on the kernel').toBeTypeOf('function');
  return (hook as () => WriteTimelineSnapshot)();
}

describe('fw9: kernel per-write timeline', () => {
  it('records every flush write precisely (revision / paths / notifiedCount / timestamp)', () => {
    const kernel = createStateKernel();
    let notifications = 0;
    kernel.watch(() => kernel.get('a'), () => {
      notifications += 1;
    });

    kernel.set('a', 1);
    kernel.set('b', 2);
    kernel.set('a', 3);

    const snapshot = writeTimeline(kernel);
    expect(snapshot.capacity).toBe(KERNEL_WRITE_TIMELINE_CAPACITY);
    expect(snapshot.dropped).toBe(0);
    expect(snapshot.degraded).toBe(false);
    expect(snapshot.entries).toHaveLength(3);

    expect(snapshot.entries[0]).toMatchObject({ revision: 1, paths: ['a'], notifiedCount: 1 });
    expect(snapshot.entries[1]).toMatchObject({ revision: 2, paths: ['b'], notifiedCount: 0 });
    expect(snapshot.entries[2]).toMatchObject({ revision: 3, paths: ['a'], notifiedCount: 1 });
    for (const entry of snapshot.entries) {
      expect(entry.timestamp).toBeGreaterThan(0);
    }
    // notifications actually delivered match the recorded counts
    expect(notifications).toBe(2);
    // revisions are strictly increasing (kernel write order)
    expect(snapshot.entries[1]!.revision).toBe(snapshot.entries[0]!.revision + 1);
    expect(snapshot.entries[2]!.revision).toBe(snapshot.entries[1]!.revision + 1);
  });

  it('records multi-path batched writes as one timeline entry with all paths', () => {
    const kernel = createStateKernel();
    kernel.batch(() => {
      kernel.set('x', 1);
      kernel.set('y', 2);
    });
    const snapshot = writeTimeline(kernel);
    expect(snapshot.entries).toHaveLength(1);
    expect([...snapshot.entries[0]!.paths].sort()).toEqual(['x', 'y']);
  });

  it('overwrites the oldest entry on overflow and reports the drop honestly', () => {
    const kernel = createStateKernel();
    for (let i = 0; i < KERNEL_WRITE_TIMELINE_CAPACITY + 5; i += 1) {
      kernel.set(`k${i % 7}`, i);
    }
    const snapshot = writeTimeline(kernel);
    expect(snapshot.entries).toHaveLength(KERNEL_WRITE_TIMELINE_CAPACITY);
    expect(snapshot.dropped).toBe(5);
    expect(snapshot.degraded).toBe(true);
    // ring keeps the NEWEST writes: first retained entry is write #6 (index 5, 0-based)
    expect(snapshot.entries[0]!.revision).toBe(6);
    expect(snapshot.entries.at(-1)!.revision).toBe(KERNEL_WRITE_TIMELINE_CAPACITY + 5);
  });

  it('does not leak into enumeration (non-enumerable diagnostics channel)', () => {
    const kernel = createStateKernel();
    expect(Object.keys(kernel)).not.toContain('__kernelWriteTimeline__');
  });

  it('is instance-cohesive (two kernels keep independent timelines)', () => {
    const kernelA = createStateKernel();
    const kernelB = createStateKernel();
    kernelA.set('a', 1);
    expect(writeTimeline(kernelA).entries).toHaveLength(1);
    expect(writeTimeline(kernelB).entries).toHaveLength(0);
  });

  it('red line 3: attaching and reading the timeline leaves subscription sets unchanged', () => {
    const kernel = createStateKernel();
    const seen: string[] = [];
    kernel.watch(() => kernel.get('a'), () => seen.push('hit'));
    const before = writeTimeline(kernel).entries.length;
    kernel.set('a', 1);
    void writeTimeline(kernel);
    kernel.set('a', 2);
    const snapshot = writeTimeline(kernel);
    expect(snapshot.entries.length).toBe(before + 2);
    // identical notification semantics with the diagnostic face present + read
    expect(seen).toEqual(['hit', 'hit']);
  });
});
