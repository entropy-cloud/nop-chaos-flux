import { describe, expect, it, vi } from 'vitest';
import { makePlan, setup } from './renderer-reaction-handle-fixtures.js';

describe('registerRendererReaction (Phase 4)', () => {
  it('returns a ReactionHandle with all methods', () => {
    const { runtime, page } = setup();
    const handle = runtime.registerRendererReaction({
      id: 'r1',
      scope: page.scope,
      compiledReactionPlan: makePlan(['user']),
      dispatch: async () => ({ ok: true }),
    });

    expect(typeof handle.dispatch).toBe('function');
    expect(typeof handle.force).toBe('function');
    expect(typeof handle.ready).toBe('function');
    expect(typeof handle.pause).toBe('function');
    expect(typeof handle.resume).toBe('function');
    expect(typeof handle.getDebugState).toBe('function');

    handle.ready();
    expect(handle.getDebugState().phase).toBe('ready');
  });

  it('starts in initial-paused phase and does not fire on scope change until ready()', async () => {
    const { runtime, page } = setup();
    const dispatchCalls: unknown[] = [];
    const handle = runtime.registerRendererReaction({
      id: 'r2',
      scope: page.scope,
      compiledReactionPlan: makePlan(['user']),
      dispatch: async (_action, ctx) => {
        dispatchCalls.push(ctx?.evaluationBindings);
        return { ok: true };
      },
    });

    expect(handle.getDebugState().phase).toBe('initial-paused');

    page.scope.update('user', { id: 'u2' });
    await Promise.resolve();

    expect(dispatchCalls).toHaveLength(0);
    expect(handle.getDebugState().pendingChange).toBe(true);

    handle.ready();
    await vi.waitFor(() => {
      expect(dispatchCalls).toHaveLength(1);
    });

    handle.ready(); // idempotent
  });

  it('fires on dependsOn root change when ready', async () => {
    const { runtime, page } = setup();
    const dispatchCalls: unknown[] = [];
    const handle = runtime.registerRendererReaction({
      id: 'r3',
      scope: page.scope,
      compiledReactionPlan: makePlan(['user']),
      dispatch: async () => {
        dispatchCalls.push(Date.now());
        return { ok: true };
      },
    });
    handle.ready();

    page.scope.update('user', { id: 'u3' });
    await vi.waitFor(() => {
      expect(dispatchCalls).toHaveLength(1);
    });
  });

  it('does NOT fire on changes outside dependsOn roots', async () => {
    const { runtime, page } = setup();
    const dispatchCalls: unknown[] = [];
    const handle = runtime.registerRendererReaction({
      id: 'r4',
      scope: page.scope,
      compiledReactionPlan: makePlan(['user']),
      dispatch: async () => {
        dispatchCalls.push(true);
        return { ok: true };
      },
    });
    handle.ready();

    page.scope.update('pagination', { page: 2 });
    await Promise.resolve();

    expect(dispatchCalls).toHaveLength(0);
  });

  it('does NOT reactively fire with an EMPTY dependsOn (fail-closed, #41)', async () => {
    const { runtime, page } = setup();
    const dispatchCalls: unknown[] = [];
    const handle = runtime.registerRendererReaction({
      id: 'r4b-empty-deps',
      scope: page.scope,
      compiledReactionPlan: makePlan([], ['pagination']),
      dispatch: async () => {
        dispatchCalls.push(true);
        return { ok: true };
      },
    });
    handle.ready();

    // Any scope change — even outside the declared (nonexistent) roots — must
    // not reactively fire. #41: undefined dependency sets used to match every
    // change, so an ancestor valuesPath publication re-triggered a popup CRUD's
    // loadAction forever (fetch → state-write → fetch main-thread jam).
    page.scope.update('pagination', { page: 2 });
    page.scope.update('user', { id: 'u2' });
    await Promise.resolve();

    expect(dispatchCalls).toHaveLength(0);
    expect(handle.getDebugState().pendingChange).toBe(false);

    // Imperative dispatch and explicit force() still work.
    const result = await handle.dispatch();
    expect(result.ok).toBe(true);
    expect(dispatchCalls).toHaveLength(1);
    handle.force();
    await vi.waitFor(() => {
      expect(dispatchCalls).toHaveLength(2);
    });
  });

  it('filters self-writes via ignoreWritesTo', async () => {
    const { runtime, page } = setup();
    const dispatchCalls: unknown[] = [];
    const handle = runtime.registerRendererReaction({
      id: 'r5',
      scope: page.scope,
      compiledReactionPlan: makePlan(['user'], ['pagination']),
      dispatch: async () => {
        dispatchCalls.push(true);
        return { ok: true };
      },
    });
    handle.ready();

    // Self-write to pagination (ignored) should not re-trigger.
    page.scope.update('pagination', { page: 99 });
    await Promise.resolve();
    expect(dispatchCalls).toHaveLength(0);

    // Real change on user root triggers.
    page.scope.update('user', { id: 'changed' });
    await vi.waitFor(() => {
      expect(dispatchCalls).toHaveLength(1);
    });
  });

  it('pause/resume accumulates pending and flushes once on final resume (counter-based)', async () => {
    const { runtime, page } = setup();
    const dispatchCalls: unknown[] = [];
    const handle = runtime.registerRendererReaction({
      id: 'r6',
      scope: page.scope,
      compiledReactionPlan: makePlan(['user']),
      dispatch: async () => {
        dispatchCalls.push(true);
        return { ok: true };
      },
    });
    handle.ready();

    handle.pause();
    handle.pause();
    expect(handle.getDebugState().pauseCount).toBe(2);
    expect(handle.getDebugState().phase).toBe('explicit-paused');

    page.scope.update('user', { id: 'a' });
    page.scope.update('user', { id: 'b' });
    await Promise.resolve();
    expect(dispatchCalls).toHaveLength(0);
    expect(handle.getDebugState().pendingChange).toBe(true);

    handle.resume(); // pauseCount=1, still paused
    expect(dispatchCalls).toHaveLength(0);

    handle.resume(); // pauseCount=0, flush
    await vi.waitFor(() => {
      expect(dispatchCalls).toHaveLength(1);
    });
    expect(handle.getDebugState().phase).toBe('ready');
    expect(handle.getDebugState().pendingChange).toBe(false);
  });

  it('dispatch() invokes the action imperatively and returns the result', async () => {
    const { runtime, page } = setup();
    let calledWith: unknown = undefined;
    const handle = runtime.registerRendererReaction({
      id: 'r7',
      scope: page.scope,
      compiledReactionPlan: makePlan(['user']),
      dispatch: async (action, ctx) => {
        calledWith = { action, evaluationBindings: ctx?.evaluationBindings };
        return { ok: true, data: 'dispatched-result' };
      },
    });

    const result = await handle.dispatch({ evaluationBindings: { page: 2 } });
    expect(result.ok).toBe(true);
    expect(calledWith).toMatchObject({ evaluationBindings: { page: 2 } });
  });

  it('new dispatch() aborts the previous in-flight dispatch (per-fire AbortController)', async () => {
    const { runtime, page } = setup();
    let firstResolve: ((value: unknown) => void) | undefined;
    const seenSignals: AbortSignal[] = [];
    const handle = runtime.registerRendererReaction({
      id: 'r8',
      scope: page.scope,
      compiledReactionPlan: makePlan(['user']),
      dispatch: async (_action, ctx) => {
        seenSignals.push(ctx?.signal as AbortSignal);
        if (seenSignals.length === 1) {
          await new Promise((resolve) => {
            firstResolve = resolve;
          });
        }
        return { ok: true };
      },
    });

    const firstPromise = handle.dispatch();
    await Promise.resolve();
    expect(seenSignals[0].aborted).toBe(false);

    const secondPromise = handle.dispatch();
    await Promise.resolve();

    // First dispatch's signal should be aborted by the second.
    expect(seenSignals[0].aborted).toBe(true);

    firstResolve?.(undefined);
    const first = await firstPromise;
    const second = await secondPromise;
    // The first dispatch resolves (the underlying dispatch completed) but its signal was aborted.
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
  });

  it('dispose() makes handle inert and resolves pending dispatch to cancelled', async () => {
    const { runtime, page } = setup();
    const handle = runtime.registerRendererReaction({
      id: 'r9',
      scope: page.scope,
      compiledReactionPlan: makePlan(['user']),
      dispatch: async () => ({ ok: true }),
    });
    handle.ready();

    // Not disposed yet — dispatch works.
    const okResult = await handle.dispatch();
    expect(okResult.ok).toBe(true);

    handle.force(); // not in test scope; just exercise
    handle.pause();
    handle.resume();

    // Dispose the handle.
    handle.dispose();

    expect(handle.getDebugState().phase).toBe('disposed');

    // After dispose, dispatch resolves to cancelled with handle id in error message.
    const postDispose = await handle.dispatch();
    expect(postDispose.ok).toBe(false);
    expect(postDispose.cancelled).toBe(true);
    expect((postDispose.error as Error | undefined)?.message).toContain('ReactionHandle disposed (id: r9)');

    // Force/ready/pause/resume are silent no-ops.
    handle.force();
    handle.ready();
    handle.pause();
    handle.resume();

    // Scope change does not fire after dispose.
    const dispatchCalls: unknown[] = [];
    const handle2 = runtime.registerRendererReaction({
      id: 'r9b',
      scope: page.scope,
      compiledReactionPlan: makePlan(['user']),
      dispatch: async () => {
        dispatchCalls.push(true);
        return { ok: true };
      },
    });
    handle2.ready();
    handle2.dispose();
    page.scope.update('user', { id: 'after-dispose' });
    await Promise.resolve();
    expect(dispatchCalls).toHaveLength(0);
  });

  it('force() triggers a fire even without scope change', async () => {
    const { runtime, page } = setup();
    const dispatchCalls: unknown[] = [];
    const handle = runtime.registerRendererReaction({
      id: 'r10',
      scope: page.scope,
      compiledReactionPlan: makePlan(['user']),
      dispatch: async () => {
        dispatchCalls.push(true);
        return { ok: true };
      },
    });
    handle.ready();

    handle.force();
    await vi.waitFor(() => {
      expect(dispatchCalls).toHaveLength(1);
    });
  });

  it('bindings provider injects evaluationBindings on reactive trigger and force()', async () => {
    const { runtime, page } = setup();
    const seenBindings: Record<string, unknown>[] = [];
    const handle = runtime.registerRendererReaction({
      id: 'r11',
      scope: page.scope,
      compiledReactionPlan: makePlan(['user']),
      dispatch: async (_action, ctx) => {
        seenBindings.push(ctx?.evaluationBindings ?? {});
        return { ok: true };
      },
    });

    // Register bindings provider (simulates CRUD registering its state provider)
    handle.configure({
      bindingsProvider: () => ({
        pagination: { currentPage: 1, pageSize: 10 },
        query: { keywords: 'test' },
      }),
    });

    handle.ready();

    // Reactive trigger: scope change on dependsOn root
    page.scope.update('user', { id: 'triggered' });
    await vi.waitFor(() => {
      expect(seenBindings.length).toBeGreaterThanOrEqual(1);
    });

    // The action should have received CRUD evaluationBindings via the provider
    expect(seenBindings[seenBindings.length - 1]).toMatchObject({
      pagination: { currentPage: 1, pageSize: 10 },
      query: { keywords: 'test' },
    });

    // Force trigger should also include bindings
    seenBindings.length = 0;
    handle.force();
    await vi.waitFor(() => {
      expect(seenBindings.length).toBeGreaterThanOrEqual(1);
    });
    expect(seenBindings[seenBindings.length - 1]).toMatchObject({
      pagination: { currentPage: 1, pageSize: 10 },
    });
  });

  it('explicit dispatch bindings override provider bindings', async () => {
    const { runtime, page } = setup();
    const seenBindings: Record<string, unknown>[] = [];
    const handle = runtime.registerRendererReaction({
      id: 'r12',
      scope: page.scope,
      compiledReactionPlan: makePlan(['user']),
      dispatch: async (_action, ctx) => {
        seenBindings.push(ctx?.evaluationBindings ?? {});
        return { ok: true };
      },
    });

    handle.configure({
      bindingsProvider: () => ({
        pagination: { currentPage: 1, pageSize: 10 },
      }),
    });

    // Explicit dispatch with its own bindings — should override provider
    await handle.dispatch({
      evaluationBindings: { pagination: { currentPage: 5, pageSize: 20 } },
    });

    expect(seenBindings[0]).toMatchObject({
      pagination: { currentPage: 5, pageSize: 20 },
    });
  });
});

describe('registerRendererReaction onSettle generation guards (P1-MA2.1-016)', () => {
  it('a superseded in-flight run never overwrites fresh data via onSettle', async () => {
    const { runtime, page } = setup();
    const settled: unknown[] = [];
    const resolvers: Array<(result: { ok: boolean; data?: unknown }) => void> = [];

    const handle = runtime.registerRendererReaction({
      id: 'stale-settle-guard',
      scope: page.scope,
      compiledReactionPlan: makePlan(['user']),
      dispatch: () =>
        new Promise<{ ok: boolean; data?: unknown }>((resolve) => {
          resolvers.push(resolve);
        }),
    });
    handle.configure({
      loadCallbacks: {
        onSettle: (result) => settled.push(result),
      },
    });

    // Run 1 starts; Run 2 (imperative) supersedes it (Run 1's per-fire
    // controller aborted). Imperative dispatches bypass the reaction's running
    // lock, so the two runs genuinely overlap.
    void handle.dispatch();
    await vi.waitFor(() => expect(resolvers).toHaveLength(1));
    void handle.dispatch();
    await vi.waitFor(() => expect(resolvers).toHaveLength(2));

    // Run 2 (fresh) settles first.
    resolvers[1]?.({ ok: true, data: 'fresh' });
    await Promise.resolve();
    await Promise.resolve();

    // Run 1 (stale, ignored its abort signal) resolves late with old data.
    resolvers[0]?.({ ok: true, data: 'stale-overwrite' });
    await Promise.resolve();
    await Promise.resolve();

    // Only the fresh result may reach onSettle.
    expect(settled).toHaveLength(1);
    expect(settled[0]).toMatchObject({ ok: true, data: 'fresh' });
    void runtime;
    void page;
  });

  it('an AbortError from a superseded run settles as cancelled:true instead of a hard failure', async () => {
    const { runtime, page } = setup();
    const settled: Array<{ ok: boolean; cancelled?: boolean; error?: unknown }> = [];
    let run1Started = false;
    let rejectRun1: ((error: unknown) => void) | undefined;
    let resolveRun2: ((result: { ok: boolean }) => void) | undefined;

    const handle = runtime.registerRendererReaction({
      id: 'abort-error-cancelled',
      scope: page.scope,
      compiledReactionPlan: makePlan(['user']),
      dispatch: (_action, ctx) => {
        if (!run1Started) {
          run1Started = true;
          return new Promise<{ ok: boolean }>((_resolve, reject) => {
            rejectRun1 = reject;
            ctx?.signal?.addEventListener(
              'abort',
              () => {
                const abortError = new Error('The operation was aborted');
                abortError.name = 'AbortError';
                reject(abortError);
              },
              { once: true },
            );
          });
        }
        return new Promise<{ ok: boolean }>((resolve) => {
          resolveRun2 = resolve;
        });
      },
    });
    handle.configure({
      loadCallbacks: {
        onSettle: (result) => settled.push(result),
      },
    });

    const run1 = handle.dispatch().catch((err) => err);
    await vi.waitFor(() => expect(rejectRun1).toBeDefined());
    const run2 = handle.dispatch();
    await vi.waitFor(() => expect(resolveRun2).toBeDefined());

    // Run 2 settles fresh; Run 1 already rejected with AbortError when superseded.
    resolveRun2?.({ ok: true });
    await run2;
    await run1;

    const settledResults = settled as Array<{ ok: boolean; cancelled?: boolean }>;
    // The fresh result settles normally; the superseded AbortError must not
    // settle as a bare ok:false hard error.
    for (const entry of settledResults) {
      if (!entry.ok) {
        expect(entry.cancelled).toBe(true);
      }
    }
    expect(settledResults.some((entry) => entry.ok)).toBe(true);
  });

  it('preserves cancelled: true on onSettle when the active dispatch throws AbortError via external signal', async () => {
    const { runtime, page } = setup();
    const settled: Array<{ ok: boolean; cancelled?: boolean; error?: unknown }> = [];
    const externalController = new AbortController();

    const handle = runtime.registerRendererReaction({
      id: 'external-abort-cancelled',
      scope: page.scope,
      compiledReactionPlan: makePlan(['user']),
      dispatch: (_action, ctx) =>
        new Promise<{ ok: boolean }>((_resolve, reject) => {
          ctx?.signal?.addEventListener(
            'abort',
            () => {
              const abortError = new Error('The operation was aborted');
              abortError.name = 'AbortError';
              reject(abortError);
            },
            { once: true },
          );
        }),
    });
    handle.configure({
      loadCallbacks: {
        onSettle: (result) => settled.push(result),
      },
    });

    const p = handle.dispatch({ signal: externalController.signal }).catch((err) => err);
    externalController.abort();
    await p;

    expect(settled).toHaveLength(1);
    expect(settled[0]).toMatchObject({ ok: false, cancelled: true });
  });

  it('a late settle after dispose() never reaches loadCallbacks.onSettle', async () => {
    const { runtime, page } = setup();
    const settled: unknown[] = [];
    let resolveDispatch: ((result: { ok: boolean; data?: unknown }) => void) | undefined;

    const handle = runtime.registerRendererReaction({
      id: 'dispose-settle-guard',
      scope: page.scope,
      compiledReactionPlan: makePlan(['user']),
      dispatch: () =>
        new Promise<{ ok: boolean; data?: unknown }>((resolve) => {
          resolveDispatch = resolve;
        }),
    });
    handle.ready();
    handle.configure({
      loadCallbacks: {
        onSettle: (result) => settled.push(result),
      },
    });

    page.scope.update('user', { id: 'u1' });
    await vi.waitFor(() => expect(resolveDispatch).toBeDefined());

    handle.dispose();
    resolveDispatch?.({ ok: true, data: 'late' });
    await Promise.resolve();
    await Promise.resolve();

    expect(settled).toHaveLength(0);
    void runtime;
    void page;
  });
});
