import { afterEach, describe, expect, it } from 'vitest';
import { buildFtGlobal, readKernelTestPolicy } from './ft.js';
import { installFt } from './kernel.js';
import type { DebuggerApiView, FtKernelTestPolicy } from './types.js';

function makeApi(): DebuggerApiView {
  return {
    controllerId: 'c-1',
    sessionId: 's-1',
    getSnapshot: () => ({ scopes: {} }),
    getStability: () => ({ stable: true, counters: {} }),
  } as DebuggerApiView;
}

type PolicyHost = { __FLUX_TEST_KERNEL_POLICY__?: Partial<FtKernelTestPolicy> };

const policyHost = globalThis as unknown as PolicyHost;

afterEach(() => {
  delete policyHost.__FLUX_TEST_KERNEL_POLICY__;
});

describe('readKernelTestPolicy', () => {
  it('defaults to auto/native (mode off installs nothing)', () => {
    expect(readKernelTestPolicy({})).toEqual({ animationPolicy: 'auto', timerPolicy: 'native' });
    expect(readKernelTestPolicy({ __FLUX_TEST_KERNEL_POLICY__: undefined })).toEqual({
      animationPolicy: 'auto',
      timerPolicy: 'native',
    });
  });

  it('reads an active policy global', () => {
    expect(
      readKernelTestPolicy({
        __FLUX_TEST_KERNEL_POLICY__: { animationPolicy: 'finish-immediately', timerPolicy: 'guarded' },
      }),
    ).toEqual({ animationPolicy: 'finish-immediately', timerPolicy: 'guarded' });
    expect(
      readKernelTestPolicy({ __FLUX_TEST_KERNEL_POLICY__: { timerPolicy: 'guarded' } }),
    ).toEqual({ animationPolicy: 'auto', timerPolicy: 'guarded' });
  });
});

describe('ft.testMode', () => {
  it('exposes the default policy and empty traces when the mode is off', () => {
    const ft = buildFtGlobal(() => makeApi());
    expect(ft.testMode.policy).toEqual({ animationPolicy: 'auto', timerPolicy: 'native' });
    expect(ft.testMode.surfaceTrace()).toEqual([]);
    expect(ft.testMode.timerTrace()).toEqual([]);
    expect(ft.testMode.animationScrubs()).toBe(0);
  });

  it('surfaces the active policy, surface/timer traces, and animation scrub count', () => {
    const host = globalThis as unknown as {
      __FLUX_TEST_KERNEL_POLICY__?: Partial<FtKernelTestPolicy>;
      __FLUX_SURFACE_TRACE__?: Array<{ seq: number; kind: string; t: number }>;
      __FLUX_TIMER_TRACE__?: Array<{ seq: number; kind: string; driftMs?: number }>;
      __fluxAnimFinish?: { scrubbed?: { count?: number } };
    };
    host.__FLUX_TEST_KERNEL_POLICY__ = { animationPolicy: 'finish-immediately' };
    host.__FLUX_SURFACE_TRACE__ = [{ seq: 1, kind: 'open', t: 1 }];
    host.__FLUX_TIMER_TRACE__ = [{ seq: 2, kind: 'timer-burst', driftMs: 2_900 }];
    host.__fluxAnimFinish = { scrubbed: { count: 7 } };
    try {
      const ft = buildFtGlobal(() => makeApi());
      expect(ft.testMode.policy).toEqual({ animationPolicy: 'finish-immediately', timerPolicy: 'native' });
      expect(ft.testMode.surfaceTrace()).toEqual([{ seq: 1, kind: 'open', t: 1 }]);
      expect(ft.testMode.timerTrace()).toEqual([{ seq: 2, kind: 'timer-burst', driftMs: 2_900 }]);
      expect(ft.testMode.animationScrubs()).toBe(7);
      // snapshot copies, not live references
      ft.testMode.surfaceTrace().push({ seq: 9, kind: 'close', t: 9 });
      expect(host.__FLUX_SURFACE_TRACE__).toHaveLength(1);
    } finally {
      delete host.__FLUX_TEST_KERNEL_POLICY__;
      delete host.__FLUX_SURFACE_TRACE__;
      delete host.__FLUX_TIMER_TRACE__;
      delete host.__fluxAnimFinish;
    }
  });
});

describe('installFt kernel test mode read', () => {
  it('reports the active policy on the attach result', async () => {
    const originalWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      console: { error: () => {} },
      addEventListener: () => {},
      __NOP_DEBUGGER_API__: makeApi(),
      __FLUX_TEST_KERNEL_POLICY__: { animationPolicy: 'finish-immediately', timerPolicy: 'guarded' },
    };
    try {
      const result = await installFt();
      expect(result.testModePolicy).toEqual({
        animationPolicy: 'finish-immediately',
        timerPolicy: 'guarded',
      });
    } finally {
      (globalThis as { window?: unknown }).window = originalWindow;
      delete (
        globalThis as unknown as { window?: { __FLUX_FT__?: unknown } }
      ).window?.__FLUX_FT__;
    }
  });

  it('reports mode-off policy when no global is set', async () => {
    const originalWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      console: { error: () => {} },
      addEventListener: () => {},
      __NOP_DEBUGGER_API__: makeApi(),
    };
    try {
      const result = await installFt();
      expect(result.testModePolicy).toEqual({ animationPolicy: 'auto', timerPolicy: 'native' });
    } finally {
      (globalThis as { window?: unknown }).window = originalWindow;
      delete (globalThis as unknown as { window?: { __FLUX_FT__?: unknown } }).window?.__FLUX_FT__;
    }
  });
});
