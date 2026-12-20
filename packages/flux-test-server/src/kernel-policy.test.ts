import { describe, expect, it } from 'vitest';
import {
  DEFAULT_KERNEL_TEST_POLICY,
  buildKernelPolicyInitSource,
  buildKernelTestModeSource,
  extractSpecKernelPolicy,
  isDefaultKernelTestPolicy,
  parseKernelTestPolicy,
  resolveKernelTestPolicy,
} from './kernel-policy.js';
import { buildAnimationFinishShimSource } from './animation-finish-shim.js';
import { buildTimerGuardShimSource } from './timer-guard-shim.js';

describe('kernel test mode policy shape', () => {
  it('default policy is auto/native (exact current behavior)', () => {
    expect(DEFAULT_KERNEL_TEST_POLICY).toEqual({ animationPolicy: 'auto', timerPolicy: 'native' });
    expect(isDefaultKernelTestPolicy(resolveKernelTestPolicy())).toBe(true);
  });

  it('parseKernelTestPolicy drops unknown values', () => {
    expect(parseKernelTestPolicy({ animationPolicy: 'finish-immediately' })).toEqual({
      animationPolicy: 'finish-immediately',
    });
    expect(parseKernelTestPolicy({ animationPolicy: 'bogus', timerPolicy: 'guarded' })).toEqual({
      timerPolicy: 'guarded',
    });
    expect(parseKernelTestPolicy('nope')).toBeUndefined();
    expect(parseKernelTestPolicy({})).toBeUndefined();
  });

  it('spec export wins over launcher global per axis', () => {
    expect(
      resolveKernelTestPolicy(
        { animationPolicy: 'finish-immediately', timerPolicy: 'guarded' },
        { timerPolicy: 'native' },
      ),
    ).toEqual({ animationPolicy: 'finish-immediately', timerPolicy: 'native' });
    expect(resolveKernelTestPolicy(undefined, { animationPolicy: 'finish-immediately' })).toEqual({
      animationPolicy: 'finish-immediately',
      timerPolicy: 'native',
    });
  });

  it('extracts kernelTestPolicy from a spec source (ignoreConsoleErrors precedent)', () => {
    const source = [
      "import type { FtGlobal } from '@nop-chaos/flux-test-driver';",
      'export const kernelTestPolicy = { animationPolicy: "finish-immediately", timerPolicy: "guarded" };',
      'export default async () => {};',
    ].join('\n');
    expect(extractSpecKernelPolicy(source)).toEqual({
      animationPolicy: 'finish-immediately',
      timerPolicy: 'guarded',
    });
    expect(extractSpecKernelPolicy('export default async () => {};')).toBeUndefined();
    expect(
      extractSpecKernelPolicy('export const kernelTestPolicy = { animationPolicy: "bogus" };'),
    ).toBeUndefined();
  });

  it('init source sets the launcher global without clobbering existing keys', () => {
    const source = buildKernelPolicyInitSource({ animationPolicy: 'finish-immediately' });
    expect(source).toContain('__FLUX_TEST_KERNEL_POLICY__');
    expect(source).toContain('"animationPolicy":"finish-immediately"');
    expect(source).toContain('"timerPolicy":"native"');
  });

  it('mode source defines arm dispatcher + both shims, policy-gated', () => {
    const source = buildKernelTestModeSource();
    expect(source).toContain('__fluxArmKernelTestMode');
    expect(source).toContain('__fluxAnimFinish');
    expect(source).toContain('__fluxTimerGuard');
    expect(source).toContain('__FLUX_SURFACE_TRACE_HOOK__');
    expect(source).toContain("data-flux-test-anim='finish'");
    expect(source).toContain('timer-burst');
    expect(source).toContain('overlay-removed');
  });
});

describe('animation finish shim source', () => {
  it('scopes zero-duration CSS under the finish marker and scrubs via getAnimations().finish()', () => {
    const source = buildAnimationFinishShimSource();
    expect(source).toContain('data-flux-test-anim');
    expect(source).toContain('animation-duration: 0s !important');
    expect(source).toContain('transition-duration: 0s !important');
    expect(source).toContain('getAnimations({ subtree: true })');
    expect(source).toContain('animation.finish()');
    expect(source).toContain('data-closed');
    expect(source).toContain('MutationObserver');
  });
});

describe('timer guard shim source', () => {
  it('declares records-only + batched-execution semantics', () => {
    const source = buildTimerGuardShimSource({ burstThresholdMs: 1000 });
    expect(source).toContain('__FLUX_TIMER_TRACE__');
    expect(source).toContain('timer-burst');
    expect(source).toContain('driftMs');
    expect(source).toContain('realSetTimeout(drainBatch, 0)');
    // no virtual clock: native ids returned unchanged, callbacks run once
    expect(source).toContain('w.clearTimeout = (id) => realClearTimeout(id)');
  });
});
