import { describe, expect, it, vi } from 'vitest';
import type { ForceableReactionRegistration } from '@nop-chaos/flux-core';
import { createRendererReactionHandle } from '../renderer-reaction-handle.js';
import { makePlan, setup } from './renderer-reaction-handle-fixtures.js';

type CapturedRuntime = ReturnType<typeof setup>['runtime'];

function spyRegistrationForce(runtime: CapturedRuntime): {
  forces: (readonly string[] | undefined)[];
} {
  const forces: (readonly string[] | undefined)[] = [];
  const original = runtime.registerReaction.bind(runtime);
  (runtime as { registerReaction: unknown }).registerReaction = (
    input: Parameters<CapturedRuntime['registerReaction']>[0],
  ) => {
    const registration = original(input) as ForceableReactionRegistration;
    return {
      ...registration,
      force(paths?: readonly string[]) {
        forces.push(paths);
        registration.force(paths);
      },
    } as ForceableReactionRegistration;
  };
  return { forces };
}

/**
 * WI12 characterization (plan 2026-12-24-0500-1 Phase 1): lock the renderer
 * reaction handle semantics — plan-level + renderer-level ignore-roots are
 * applied before the hit test, ready-state hits force with the FILTERED
 * paths, paused-state hits accumulate pending and flush merged on resume,
 * an empty dependsOn fails closed with zero triggers, and dispose cuts
 * everything. Runs UNMODIFIED against the migrated subscription entry
 * (Phase 2 parity gate).
 */
describe('wi12 renderer-reaction-handle characterization', () => {
  it('wi12 applies plan-level ignore-roots before the hit test', async () => {
    const { runtime, page } = setup();
    const { forces } = spyRegistrationForce(runtime);
    const dispatch = vi.fn(async () => ({ ok: true as const }));

    const handle = createRendererReactionHandle({
      id: 'wi12-plan-ignore',
      compiledReactionPlan: makePlan(['user'], ['pagination']),
      scope: page.scope,
      dispatch: dispatch as never,
      runtime,
      initialReadyState: 'ready',
    });

    // Ignored root write: no force, no dispatch.
    page.scope.update('pagination', { page: 2 });
    expect(forces).toHaveLength(0);
    expect(dispatch).not.toHaveBeenCalled();

    // Hit write forces.
    page.scope.update('user', { id: 'u2' });
    expect(forces).toHaveLength(1);

    handle.dispose();
  });

  it('wi12 applies renderer-level ignore-roots configured after creation', async () => {
    const { runtime, page } = setup();
    const { forces } = spyRegistrationForce(runtime);
    const dispatch = vi.fn(async () => ({ ok: true as const }));

    const handle = createRendererReactionHandle({
      id: 'wi12-renderer-ignore',
      compiledReactionPlan: makePlan(['user'], ['planOwned']),
      scope: page.scope,
      dispatch: dispatch as never,
      runtime,
      initialReadyState: 'ready',
    });
    handle.configure({ ignoreWritesTo: ['rendererOwned'] });

    // Renderer-declared root write: filtered before the hit test.
    page.scope.update('rendererOwned', { busy: true });
    expect(forces).toHaveLength(0);

    // Plan-level root still filtered; hit root still fires.
    page.scope.update('planOwned', 1);
    expect(forces).toHaveLength(0);
    page.scope.update('user', { id: 'u2' });
    expect(forces).toHaveLength(1);

    handle.dispose();
  });

  it('wi12 forces with the filtered (ignore-roots-removed) paths', async () => {
    const { runtime, page } = setup();
    const { forces } = spyRegistrationForce(runtime);
    const dispatch = vi.fn(async () => ({ ok: true as const }));

    const handle = createRendererReactionHandle({
      id: 'wi12-filtered-paths',
      compiledReactionPlan: makePlan(['user'], ['pagination']),
      scope: page.scope,
      dispatch: dispatch as never,
      runtime,
      initialReadyState: 'ready',
    });

    // merge-style publication delivering several paths in one change: the
    // ignored root is stripped from the paths handed to force().
    page.scope.merge({ user: { id: 'u2' }, pagination: { page: 3 } });
    expect(forces).toHaveLength(1);
    expect(forces[0]).toEqual(['user']);

    handle.dispose();
  });

  it('wi12 accumulates pending hits while paused and flushes merged paths on ready', async () => {
    const { runtime, page } = setup();
    const { forces } = spyRegistrationForce(runtime);
    const dispatch = vi.fn(async () => ({ ok: true as const }));

    const handle = createRendererReactionHandle({
      id: 'wi12-pending',
      compiledReactionPlan: makePlan(['user'], ['pagination']),
      scope: page.scope,
      dispatch: dispatch as never,
      runtime,
      initialReadyState: 'paused',
    });

    page.scope.update('user', { id: 'u2' });
    expect(forces).toHaveLength(0);
    expect(handle.getDebugState()).toMatchObject({ pendingChange: true });

    // Ignored-root writes while paused are filtered before accumulation.
    page.scope.merge({ user: { id: 'u3' }, pagination: { page: 4 } });
    expect(handle.getDebugState().pendingChangedPaths).toEqual(['user', 'user']);

    handle.ready();
    expect(forces).toHaveLength(1);
    expect(forces[0]).toEqual(['user', 'user']);
    expect(handle.getDebugState()).toMatchObject({ pendingChange: false, phase: 'ready' });

    handle.dispose();
  });

  it('wi12 fails closed on an empty dependsOn (zero triggers)', async () => {
    const { runtime, page } = setup();
    const { forces } = spyRegistrationForce(runtime);
    const dispatch = vi.fn(async () => ({ ok: true as const }));

    const handle = createRendererReactionHandle({
      id: 'wi12-fail-closed',
      compiledReactionPlan: makePlan([]),
      scope: page.scope,
      dispatch: dispatch as never,
      runtime,
      initialReadyState: 'ready',
    });

    page.scope.update('user', { id: 'u9' });
    page.scope.update('other', 1);
    expect(forces).toHaveLength(0);
    expect(dispatch).not.toHaveBeenCalled();

    handle.dispose();
  });

  it('wi12 produces zero triggers after dispose', async () => {
    const { runtime, page } = setup();
    const { forces } = spyRegistrationForce(runtime);
    const dispatch = vi.fn(async () => ({ ok: true as const }));

    const handle = createRendererReactionHandle({
      id: 'wi12-handle-dispose',
      compiledReactionPlan: makePlan(['user']),
      scope: page.scope,
      dispatch: dispatch as never,
      runtime,
      initialReadyState: 'ready',
    });

    handle.dispose();
    page.scope.update('user', { id: 'u10' });
    expect(forces).toHaveLength(0);
    expect(dispatch).not.toHaveBeenCalled();
    expect(handle.getDebugState()).toMatchObject({ disposed: true });
  });
});
