import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStateKernel } from '../kernel.js';
// Registers the test-level 'stage-a' backend (Decision D1 replica).
import './stage-a-kernel-replica.js';
import type { StateKernel } from '../kernel-contract.js';

// WI1 followups (plan 2026-12-25-2200-1): explicit assertions for the three
// WI2 deferred gaps — subscribeDeps three-state, listener error isolation /
// fn-inside-write interception, computed laziness. The semantics live in the
// kernel layer shared by both record-storage backends, so each case runs
// symmetrically against 'stage-a' and 'signal' via the test-level
// `options.backend` seam (same harness as kernel-semantics.test.ts).
const BACKENDS = ['stage-a', 'signal'] as const;

function describeBothBackends(
  name: string,
  body: (createKernel: () => StateKernel) => void,
): void {
  for (const backend of BACKENDS) {
    describe(`${name} [backend=${backend}]`, () => {
      body(() => createStateKernel({ backend }));
    });
  }
}

describeBothBackends('A-01 subscribeDeps([]) empty deps never match', (createKernel) => {
  it('A-01 does not notify an empty-deps subscriber for any write', () => {
    const kernel = createKernel();
    let calls = 0;
    kernel.subscribeDeps([], () => {
      calls += 1;
    });

    kernel.set('a', 1);
    kernel.set('a.b', 2);
    kernel.batch(() => {
      kernel.set('c', 3);
      kernel.set('a', 4);
    });

    expect(calls).toBe(0);
    expect(kernel.get('a')).toBe(4);
  });
});

describeBothBackends("A-02 subscribeDeps(['*']) wildcard matches every write", (createKernel) => {
  it("A-02 notifies a ['*'] subscriber on every write path", () => {
    const kernel = createKernel();
    const paths: number[] = [];
    kernel.subscribeDeps(['*'], () => {
      paths.push(1);
    });

    kernel.set('a', 1);
    expect(paths.length).toBe(1);
    kernel.set('b.c', 2);
    expect(paths.length).toBe(2);
    kernel.set('a', 3);
    expect(paths.length).toBe(3);
    kernel.batch(() => {
      kernel.set('x', 1);
      kernel.set('y', 2);
      expect(paths.length).toBe(3);
    });
    // §2.1 semantics 1: one notification per affected subscriber per batch.
    expect(paths.length).toBe(4);
  });
});

describeBothBackends('A-03 subscribeDeps exact path hits only that path', (createKernel) => {
  it('A-03 notifies only on writes under the subscribed exact path', () => {
    const kernel = createKernel();
    let hits = 0;
    let rootWrites = 0;
    kernel.subscribeDeps(['a.b'], () => {
      hits += 1;
    });
    kernel.subscribeDeps(['a'], () => {
      rootWrites += 1;
    });

    kernel.set('a.c', 1);
    expect(hits).toBe(0);
    expect(rootWrites).toBe(1);

    kernel.set('a.b', 2);
    expect(hits).toBe(1);
    expect(rootWrites).toBe(2);

    kernel.set('a.b.c', 3);
    expect(hits).toBe(2);
    expect(rootWrites).toBe(3);
  });
});

describeBothBackends('A-04 listener error isolation keeps registration order', (createKernel) => {
  it('A-04 later listeners still run after a throwing listener, error is reported, state stays consistent', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const kernel = createKernel();
      const order: string[] = [];
      kernel.subscribeDeps(['a'], () => {
        order.push('L1');
        throw new Error('L1 boom');
      });
      kernel.subscribeDeps(['a'], () => {
        order.push('L2');
      });

      kernel.set('a', 1);

      expect(order).toEqual(['L1', 'L2']);
      expect(errorSpy).toHaveBeenCalled();
      expect(String(errorSpy.mock.calls[0]?.[0])).toContain('[state-kernel]');
      expect(String(errorSpy.mock.calls[0]?.[1])).toContain('L1 boom');

      expect(kernel.get('a')).toBe(1);
      kernel.set('a', 2);
      expect(kernel.get('a')).toBe(2);
      expect(order).toEqual(['L1', 'L2', 'L1', 'L2']);
    } finally {
      errorSpy.mockRestore();
    }
  });
});

describeBothBackends('A-05 write inside watch/computed fn is intercepted', (createKernel) => {
  it('A-05 ignores set/update inside a watch fn, reports once, and does not recurse', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const kernel = createKernel();
      let runs = 0;
      const stop = kernel.watch(
        () => {
          runs += 1;
          kernel.set('inside', runs);
          kernel.update('inside-patch', { v: runs });
          return kernel.get('a');
        },
        () => {},
      );

      kernel.set('a', 1);
      expect(runs).toBe(2);
      expect(errorSpy.mock.calls.length).toBeGreaterThanOrEqual(4);
      expect(errorSpy.mock.calls.some((call) => String(call[1]).includes('ignored'))).toBe(true);
      expect(kernel.has('inside')).toBe(false);
      expect(kernel.has('inside-patch')).toBe(false);

      kernel.set('outside', 'ok');
      expect(kernel.get('outside')).toBe('ok');
      stop();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('A-05 ignores writes inside a computed fn without breaking that evaluation', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const kernel = createKernel();
      kernel.set('a', 1);
      const computed = kernel.computed(() => {
        kernel.set('computed-write', 'blocked');
        return (Number(kernel.get('a')) || 0) + 1;
      });

      expect(computed.get()).toBe(2);
      expect(kernel.has('computed-write')).toBe(false);
      expect(errorSpy.mock.calls.some((call) => String(call[1]).includes('ignored'))).toBe(true);

      kernel.set('a', 5);
      expect(computed.get()).toBe(6);
    } finally {
      errorSpy.mockRestore();
    }
  });
});

describeBothBackends('A-06 computed is lazy and dirty-on-write', (createKernel) => {
  it('A-06 evaluates zero times before first get, once per read after upstream writes', () => {
    const kernel = createKernel();
    let runs = 0;
    const computed = kernel.computed(() => {
      runs += 1;
      return (Number(kernel.get('a')) || 0) * 2;
    });

    expect(runs).toBe(0);

    expect(computed.get()).toBe(0);
    expect(runs).toBe(1);

    kernel.set('a', 5);
    expect(runs).toBe(1);

    expect(computed.get()).toBe(10);
    expect(runs).toBe(2);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});
