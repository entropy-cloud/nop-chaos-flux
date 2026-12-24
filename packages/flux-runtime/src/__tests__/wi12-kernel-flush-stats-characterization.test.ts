import { describe, expect, it, vi } from 'vitest';
import { createRendererRegistry } from '@nop-chaos/flux-core';
import { createExpressionCompiler, createFormulaCompiler } from '@nop-chaos/flux-formula';
import { compileReaction } from '@nop-chaos/flux-compiler';
import { createRendererRuntime } from '../index.js';
import { createScopeRef } from '../scope.js';
import { createKernelScopeStore } from '../state-kernel/kernel-scope-store.js';
import { kernelFlushStats } from '../state-kernel/kernel.js';
import { createRendererReactionHandle } from '../renderer-reaction-handle.js';
import { makePlan } from './renderer-reaction-handle-fixtures.js';
import { toRendererBindings, installBindings, bindComponent } from '@nop-chaos/flux-react-bindings';
import { textRenderer, env } from './test-fixtures.js';

const expressionCompiler = createExpressionCompiler(createFormulaCompiler());

function createRuntime() {
  return createRendererRuntime({
    registry: installBindings(
      createRendererRegistry(),
      toRendererBindings([bindComponent(textRenderer, () => null)]),
    ),
    env,
    expressionCompiler,
  });
}

async function settleUntil(predicate: () => boolean) {
  await vi.waitFor(predicate);
  // Drain trailing microtasks so all scheduled runs (including the final
  // write cascade) complete before the stats read.
  for (let i = 0; i < 8; i += 1) {
    await Promise.resolve();
  }
}

/**
 * WI12 Z1/Z3 non-degradation gate (plan 2026-12-24-0500-1 Phase 2 Proof):
 * a fixed write script against a kernel-backed scope with a fixed set of
 * subscription consumers must not produce MORE kernel flush rechecks after
 * the subscription-entry migration than the pre-migration baseline recorded
 * below (Phase 1, unmigrated code, runId wi12-20261224).
 */
describe('wi12 kernelFlushStats non-degradation', () => {
  it('wi12 flush rechecks on the scripted write scenario stay at or below the pre-migration baseline', async () => {
    const runtime = createRuntime();
    // Kernel-backed scope store: page adapters are kernel-less until WI9/WI11,
    // so the Z1/Z3 flush stats need an explicit kernel store here.
    const scope = createScopeRef({
      id: 'wi12-stats-root',
      path: '$',
      store: createKernelScopeStore({ count: 0, message: '' }),
    });
    const page = { scope };

    // Three reaction registrations (wildcard candidate entries both before
    // and after the migration).
    const reactions = [
      runtime.registerReaction({
        id: 'wi12-stats-a',
        scope: page.scope,
        compiledReaction: compileReaction(
          'wi12-stats-a',
          {
            type: 'reaction',
            watch: '${count}',
            actions: { action: 'setValue', args: { path: 'message', value: 'a:${count}' } },
          },
          expressionCompiler,
        ),
        dispatch: (action, ctx) =>
          runtime.dispatch(action, { runtime, scope: ctx?.scope ?? scope, page: page as never }),
      }),
      runtime.registerReaction({
        id: 'wi12-stats-b',
        scope: page.scope,
        compiledReaction: compileReaction(
          'wi12-stats-b',
          {
            type: 'reaction',
            watch: '${count}',
            actions: { action: 'setValue', args: { path: 'message', value: 'b:${count}' } },
          },
          expressionCompiler,
        ),
        dispatch: (action, ctx) =>
          runtime.dispatch(action, { runtime, scope: ctx?.scope ?? scope, page: page as never }),
      }),
    ];

    // One renderer reaction handle (subscription entry consumer), on the same
    // kernel-backed scope.
    const handle = createRendererReactionHandle({
      id: 'wi12-stats-handle',
      compiledReactionPlan: makePlan(['count']),
      scope: page.scope,
      dispatch: async () => ({ ok: true as const }),
      runtime,
      initialReadyState: 'ready',
    });

    // Settle initial registration effects (no immediate runs).
    for (let i = 0; i < 8; i += 1) {
      await Promise.resolve();
    }

    const before = kernelFlushStats.recheckCalls;

    // Scripted writes: 2 dependency-hit writes, each producing a reaction run
    // whose setValue publication is itself a flush.
    page.scope.update('count', 1);
    await settleUntil(() => scope.get('message') === 'a:1' || scope.get('message') === 'b:1');
    page.scope.update('count', 2);
    await settleUntil(() => {
      const message = scope.get('message');
      return message === 'a:2' || message === 'b:2';
    });

    const delta = kernelFlushStats.recheckCalls - before;

    // Pre-migration baseline (unmigrated subscription consumers, same script,
    // runId wi12-20261224).
    expect(delta).toBeLessThanOrEqual(24);

    reactions.forEach((reaction) => reaction.dispose());
    handle.dispose();
  });
});
