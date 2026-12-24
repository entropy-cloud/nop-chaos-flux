import { describe, expect, it, vi } from 'vitest';
import type { ScopeRef } from '@nop-chaos/flux-core';
import { shallowEqual } from '@nop-chaos/flux-core';
import { createScopeRef } from '../../scope.js';
import { createKernelScopeStore } from '../kernel-scope-store.js';
import { kernelFlushStats } from '../kernel.js';
import type { ScopeKernelView } from '../scope-kernel-extensions.js';

function createKernelScope(initialData: Record<string, unknown>): ScopeRef {
  const store = createKernelScopeStore(initialData);
  return createScopeRef({ id: 'root', path: '$', store });
}

/**
 * WI7 render-parity companion at kernel level (plan 2026-12-24-0300-1): the
 * flux-react harness (`packages/flux-react/src/__tests__/node-renderer-resolved-render-parity.test.tsx`)
 * locks render counts and reference stability; THIS test carries the
 * `kernelFlushStats.recheckCalls` evidence on the same scripted write
 * sequence, driving the same resolution shape NodeRendererResolved mounts on
 * the `scope.computed` channel. Numbers are the migration's recheck-path
 * baseline:
 *
 * - hit write:            recheckCalls delta > 0
 * - unrelated write:      recheckCalls delta > 0 (kernel rechecked, equals
 *                         pruned the notification — the React render count in
 *                         the harness stays +0)
 * - no-op merge (same):   delta = 0 (kernel skips the Object.is-identical
 *                         snapshot write entirely)
 */
describe('WI7 resolution recheck parity (kernelFlushStats)', () => {
  it('recheck path runs on every effective write; no-op merges skip it', () => {
    const scope = createKernelScope({ label: 'a', count: 1, other: 0 });
    const view = scope as ScopeKernelView;

    // Same resolution shape as NodeRendererResolved: meta + projected props,
    // explicit shallowEqual equals.
    const cell = view.computed!(
      () => ({
        label: scope.readOwn().label,
        disabled: ((scope.readOwn().count as number) ?? 0) > 5,
      }),
      (a, b) =>
        Object.is(a.label, b.label) &&
        Object.is(a.disabled, b.disabled) &&
        shallowEqual(a as Record<string, unknown>, b as Record<string, unknown>),
    )!;
    expect(cell).toBeDefined();

    let notifications = 0;
    cell.subscribe(() => {
      notifications += 1;
    });
    expect(cell.get()).toEqual({ label: 'a', disabled: false });

    const recheckDelta = (run: () => void) => {
      const before = kernelFlushStats.recheckCalls;
      run();
      return kernelFlushStats.recheckCalls - before;
    };

    // Hit write: recheck ran.
    expect(recheckDelta(() => scope.update('label', 'b'))).toBeGreaterThan(0);
    expect(cell.get()).toEqual({ label: 'b', disabled: false });
    expect(notifications).toBe(1);

    // Unrelated write: kernel rechecked the resolution, equals pruned it.
    expect(recheckDelta(() => scope.update('other', 1))).toBeGreaterThan(0);
    expect(notifications).toBe(1);

    // No-op merge: kernel skips the Object.is-identical snapshot write.
    expect(recheckDelta(() => scope.merge({ label: 'b' }))).toBe(0);
    expect(notifications).toBe(1);

    // Meta-hit no-change write: rechecked, pruned (React render stays 0).
    expect(recheckDelta(() => scope.update('count', 2))).toBeGreaterThan(0);
    expect(notifications).toBe(1);
    expect(cell.get()).toEqual({ label: 'b', disabled: false });
    expect(vi.isMockFunction(() => {})).toBe(false);
  });
});
