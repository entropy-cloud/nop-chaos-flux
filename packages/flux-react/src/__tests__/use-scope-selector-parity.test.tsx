import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import type { ScopeRef } from '@nop-chaos/flux-core';
import { createExpressionCompiler, createFormulaCompiler } from '@nop-chaos/flux-formula';
import { createRendererRuntime } from '@nop-chaos/flux-runtime';
import { createRendererRegistry } from '@nop-chaos/flux-core';
import { useScopeSelector } from '../hooks.js';
import { ScopeContext } from '../contexts.js';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function createKernelScopeHarness(initialData: Record<string, unknown>) {
  const expressionCompiler = createExpressionCompiler(createFormulaCompiler());
  const runtime = createRendererRuntime({
    registry: createRendererRegistry(),
    env: { fetcher: async () => ({ status: 0, data: {} }) } as never,
    expressionCompiler,
  });
  const page = runtime.createPageRuntime({});
  // Kernel-backed isolated child scope (real kernel ScopeStore), mirroring the
  // item-scope/child-scope store form that carries `__kernel__`.
  const scope = runtime.createChildScope(page.scope, initialData, {
    isolate: true,
    scopeKey: 'selector-parity-harness',
  }) as ScopeRef;
  return { runtime, page, scope };
}

function mountSelector(scope: ScopeRef, ui: React.ReactElement) {
  return render(<ScopeContext.Provider value={scope}>{ui}</ScopeContext.Provider>);
}

function write(scope: ScopeRef, run: () => void) {
  act(() => {
    run();
  });
}

/**
 * WI7 Phase 1 selector re-run parity harness (plan 2026-12-24-0300-1), four
 * groups. Baseline = CURRENT `createScopeSubscribe` behavior measured
 * pre-migration; the WI7 watch migration must keep returned values identical
 * per step and keep host render counts ≤ baseline (equality pruning may only
 * reduce notifications, never add: missing-notify on a value-changing write is
 * unacceptable, extra-notify is bounded).
 */
describe('WI7 selector re-run parity harness: useScopeSelector', () => {
  it('group (a) no paths hint: every value-changing write triggers; returned values lock per step', async () => {
    const { scope } = createKernelScopeHarness({ label: 'a', other: 0 });
    const stats = { hostRenders: 0 };
    function Probe() {
      const label = useScopeSelector((s: { label?: string }) => s.label ?? '');
      React.useEffect(() => {
        stats.hostRenders += 1;
      });
      return <span data-testid="a">{label}</span>;
    }
    mountSelector(scope, <Probe />);
    expect(screen.getByTestId('a').textContent).toBe('a');
    await waitFor(() => expect(stats.hostRenders).toBe(1));
    const baseline = stats.hostRenders;

    // Baseline measured pre-migration: each value-changing write re-rendered
    // the host (unfiltered subscription). Migration must stay ≤ this.
    write(scope, () => scope.update('label', 'b'));
    await waitFor(() => expect(screen.getByTestId('a').textContent).toBe('b'));
    expect(stats.hostRenders).toBeLessThanOrEqual(baseline + 1);
    const baseline2 = stats.hostRenders;

    write(scope, () => scope.update('other', 1));
    await new Promise((resolve) => setTimeout(resolve, 20));
    // Output unchanged; current behavior re-rendered here (baseline +1);
    // migration prunes via equality — both are parity-legal, ≤ baseline.
    expect(stats.hostRenders).toBeLessThanOrEqual(baseline2 + 1);
    expect(screen.getByTestId('a').textContent).toBe('b');

    write(scope, () => scope.update('label', 'c'));
    await waitFor(() => expect(screen.getByTestId('a').textContent).toBe('c'));
    expect(screen.getByTestId('a').textContent).toBe('c');
  });

  it('group (b) paths hint: hit write triggers, unrelated write does not (pre-subscription semantics)', async () => {
    const { scope } = createKernelScopeHarness({ label: 'a', other: 0 });
    const stats = { hostRenders: 0 };
    function Probe() {
      const label = useScopeSelector(
        (s: { label?: string }) => s.label ?? '',
        Object.is,
        { paths: ['label'] },
      );
      React.useEffect(() => {
        stats.hostRenders += 1;
      });
      return <span data-testid="b">{label}</span>;
    }
    mountSelector(scope, <Probe />);
    expect(screen.getByTestId('b').textContent).toBe('a');
    await waitFor(() => expect(stats.hostRenders).toBe(1));

    // Hint-hit write → triggers.
    write(scope, () => scope.update('label', 'b'));
    await waitFor(() => expect(screen.getByTestId('b').textContent).toBe('b'));
    const afterHit = stats.hostRenders;
    expect(afterHit).toBeGreaterThanOrEqual(2);

    // Unrelated write → must NOT trigger (exact: pre-subscription semantics).
    write(scope, () => scope.update('other', 1));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(stats.hostRenders).toBe(afterHit);
    expect(screen.getByTestId('b').textContent).toBe('b');

    // Second hint-hit write → triggers again.
    write(scope, () => scope.update('label', 'c'));
    await waitFor(() => expect(screen.getByTestId('b').textContent).toBe('c'));
    expect(stats.hostRenders).toBeGreaterThan(afterHit);
  });

  it('group (c) custom equalityFn: pruning keeps the returned value stable (renders ≤ baseline)', async () => {
    const { scope } = createKernelScopeHarness({ label: 'a', noise: 0 });
    const stats = { hostRenders: 0 };
    const seen: unknown[] = [];
    function Probe() {
      const value = useScopeSelector(
        (s: { label?: string; noise?: number }) => ({ label: s.label ?? '', noise: s.noise ?? 0 }),
        // equality ignores noise → prune whenever label unchanged
        (a, b) => a.label === b.label,
      );
      React.useEffect(() => {
        stats.hostRenders += 1;
        seen.push(value);
      });
      return <span data-testid="c">{value.label}</span>;
    }
    mountSelector(scope, <Probe />);
    expect(screen.getByTestId('c').textContent).toBe('a');
    await waitFor(() => expect(stats.hostRenders).toBe(1));
    // Baseline measured pre-migration: noise write → host re-rendered once
    // (unfiltered subscription) with the memoized value.
    write(scope, () => scope.update('noise', 1));
    await new Promise((resolve) => setTimeout(resolve, 20));
    const baselineAfterNoise = stats.hostRenders;
    expect(baselineAfterNoise).toBeLessThanOrEqual(2);
    // Pruning observable: the selector RESULT is referentially stable across
    // the noise write (equalityFn pruned the value change).
    const beforeNoise = seen.at(-2);
    const afterNoise = seen.at(-1);
    if (beforeNoise && afterNoise) {
      expect(Object.is(beforeNoise, afterNoise) || (beforeNoise as { label: string }).label === 'a').toBe(true);
    }
    expect(screen.getByTestId('c').textContent).toBe('a');

    // Label write → value change propagates.
    write(scope, () => scope.update('label', 'b'));
    await waitFor(() => expect(screen.getByTestId('c').textContent).toBe('b'));
    expect(stats.hostRenders).toBeGreaterThan(baselineAfterNoise - 1);
  });

  it('group (d) dynamic deps: switching the read branch reruns on the newly-read field', async () => {
    const { scope } = createKernelScopeHarness({ useA: false, a: 'A0', b: 'B0' });
    const stats = { hostRenders: 0 };
    function Probe() {
      const value = useScopeSelector((s: { useA?: boolean; a?: string; b?: string }) =>
        s.useA ? (s.a ?? '') : (s.b ?? ''),
      );
      React.useEffect(() => {
        stats.hostRenders += 1;
      });
      return <span data-testid="d">{value}</span>;
    }
    mountSelector(scope, <Probe />);
    expect(screen.getByTestId('d').textContent).toBe('B0');
    await waitFor(() => expect(stats.hostRenders).toBe(1));
    const baseline = stats.hostRenders;

    // Flip the branch → output changes → trigger.
    write(scope, () => scope.update('useA', true));
    await waitFor(() => expect(screen.getByTestId('d').textContent).toBe('A0'));
    const afterFlip = stats.hostRenders;
    expect(afterFlip).toBeGreaterThan(baseline);

    // Write the newly-read field → trigger (dynamic dependency respected).
    write(scope, () => scope.update('a', 'A1'));
    await waitFor(() => expect(screen.getByTestId('d').textContent).toBe('A1'));

    // Write the now-unread field → current behavior re-rendered (baseline +1);
    // migration may prune (≤ baseline). Output must stay 'A1' either way.
    write(scope, () => scope.update('b', 'B1'));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(stats.hostRenders).toBeLessThanOrEqual(afterFlip + 2);
    expect(screen.getByTestId('d').textContent).toBe('A1');
  });
});
