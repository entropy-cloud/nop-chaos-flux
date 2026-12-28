/**
 * FW-6 criterion contract: action-driven multi-store-write sequences batch
 * into a single kernel flush notification with per-subscriber wake sets
 * exactly equal to the union of the per-write wake sets (roadmap red line 3).
 *
 * Carrier: the action dispatcher opens/closes a kernel action-write window
 * around the dispatch loop (`writeBatch.begin/end`, decision (d): explicit
 * begin/end token that survives await segments; pending writes drain at the
 * earlier of the macrotask boundary or window end).
 *
 * Dispatcher is kernel-decoupled (flux-action-core), so the wrapper contract
 * is exercised here in flux-runtime through a test adapter writing through a
 * kernel-backed scope store — the same write channel production adapters use
 * (`ctx.scope.update` → `scopeStore.setSnapshot` → kernel).
 */
import { describe, expect, it } from 'vitest';
import type {
  ActionContext,
  ActionRuntimeAdapter,
  CompiledActionNode,
  ScopeChange,
  ScopeRef,
} from '@nop-chaos/flux-core';
import { createActionDispatcher } from '@nop-chaos/flux-action-core';
import {
  beginKernelActionWriteWindow,
  createStateKernel,
  endKernelActionWriteWindow,
} from '../kernel.js';
import { createKernelScopeStore } from '../kernel-scope-store.js';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function setIn(snapshot: Record<string, any>, path: string, value: unknown): Record<string, any> {
  const segments = path.split('.');
  const root = { ...snapshot };
  let cursor = root;
  for (let i = 0; i < segments.length - 1; i += 1) {
    const segment = segments[i]!;
    cursor[segment] = { ...(cursor[segment] as Record<string, any> | undefined) };
    cursor = cursor[segment];
  }
  cursor[segments[segments.length - 1]!] = value;
  return root;
}

function staticNode(action: string, args?: Record<string, unknown>): CompiledActionNode {
  return {
    action,
    payload: args
      ? {
          args: {
            isStatic: true,
            staticValue: args,
            evaluate: () => args,
          } as never,
        }
      : {},
    targeting: {},
    control: {},
    source: { action, ...(args ? { args } : {}) },
    sourcePath: `fw6/${action}`,
    sourceOrigin: {
      compiledPath: `fw6/${action}`,
      callSite: { assetId: 'asset://fw6/test.json', path: `fw6/${action}` },
    },
  } as CompiledActionNode;
}

function setValueNode(path: string, value: unknown): CompiledActionNode {
  return staticNode('setValue', { path, value });
}

function createFw6Harness(options?: { writeBatch?: boolean }) {
  const kernel = createStateKernel();
  const store = createKernelScopeStore({}, { kernel });
  const scope = {
    store,
    update(path: string, value: unknown) {
      store.setSnapshot(setIn(store.getSnapshot(), path, value), {
        paths: [path],
        kind: 'update',
      });
    },
  } as unknown as ScopeRef;

  const notifications: ScopeChange[] = [];
  store.subscribe((change) => {
    notifications.push(change);
  });

  const adapter: ActionRuntimeAdapter = {
    async invokeBuiltInAction(invocation, ctx) {
      switch (invocation.action) {
        case 'setValue': {
          const path = invocation.args?.path as string;
          const value = invocation.args?.value;
          ctx.scope.update(path, value, { origin: 'action' });
          return { ok: true, data: value };
        }
        case 'throwing': {
          throw new Error('fw6-boom');
        }
        default:
          return { ok: true };
      }
    },
    invokeComponentAction: async () => ({ ok: true }),
    async invokeNamespacedAction(invocation, ctx) {
      if (invocation.method === 'asyncMultiWrite') {
        await sleep(20);
        for (const path of ['m1', 'm2', 'm3']) {
          ctx.scope.update(path, true, { origin: 'action' });
        }
        return { ok: true };
      }
      if (invocation.method === 'asyncNoop') {
        await sleep(30);
        return { ok: true };
      }
      return { ok: true };
    },
  };

  const dispatcher = createActionDispatcher({
    getEnv: (() => ({ notify: () => undefined })) as never,
    evaluator: {
      evaluate: <T,>(target: unknown) => target as T,
      compileValue: <T,>(value: T) =>
        ({ isStatic: true, staticValue: value, evaluate: () => value }) as never,
      evaluateCompiled: <T,>(compiled: {
        isStatic?: boolean;
        staticValue?: unknown;
        evaluate?: (ctx: unknown) => unknown;
      }) => (compiled?.isStatic ? compiled.staticValue : compiled?.evaluate?.({})) as T,
    } as never,
    adapter,
    ...(options?.writeBatch === false
      ? {}
      : {
          writeBatch: {
            begin: beginKernelActionWriteWindow,
            end: endKernelActionWriteWindow,
          },
        }),
  });

  const baseCtx: ActionContext = {
    runtime: { id: 'fw6-rt' } as never,
    scope,
  };

  return { kernel, store, notifications, dispatcher, baseCtx };
}

describe('FW-6 action multi-write batch contract', () => {
  it('sync shape: 3 writes across dispatch steps collapse to 1 notification with union paths', async () => {
    const { dispatcher, notifications, baseCtx } = createFw6Harness();
    const program = {
      nodes: [setValueNode('a', 1), setValueNode('b', 2), setValueNode('c', 3)], isFullyStatic: false,
    };

    await dispatcher.dispatch(program, baseCtx);

    expect(notifications.length).toBe(1);
    expect([...notifications[0]!.paths].sort()).toEqual(['a', 'b', 'c']);
    expect(dispatcher).toBeTruthy();
  });

  it('sync shape: per-subscriber wake sets equal union, each subscriber woken exactly once', async () => {
    const { kernel, dispatcher, baseCtx } = createFw6Harness();
    const program = {
      nodes: [setValueNode('a', 1), setValueNode('b', 2), setValueNode('c', 3)], isFullyStatic: false,
    };

    let snapshotWakes = 0;
    const unsubscribeSnapshot = kernel.subscribeDeps(['snapshot'], () => {
      snapshotWakes += 1;
    });
    let wildcardWakes = 0;
    const unsubscribeWildcard = kernel.subscribeDeps(undefined, () => {
      wildcardWakes += 1;
    });

    try {
      await dispatcher.dispatch(program, baseCtx);
    } finally {
      unsubscribeSnapshot();
      unsubscribeWildcard();
    }

    expect(snapshotWakes).toBe(1);
    expect(wildcardWakes).toBe(1);
  });

  it('async shape: multi-write after an await segment still collapses to 1 notification', async () => {
    const { dispatcher, notifications, baseCtx } = createFw6Harness();
    const program = { nodes: [staticNode('fw6:asyncMultiWrite')], isFullyStatic: false };

    await dispatcher.dispatch(program, baseCtx);
    await sleep(10);

    expect(notifications.length).toBe(1);
    expect([...notifications[0]!.paths].sort()).toEqual(['m1', 'm2', 'm3']);
  });

  it('async shape: a write followed by a slow async step is delivered promptly (macrotask drain)', async () => {
    const { dispatcher, notifications, baseCtx } = createFw6Harness();
    const program = { nodes: [setValueNode('q', 1), staticNode('fw6:asyncNoop')], isFullyStatic: false };

    const pending = dispatcher.dispatch(program, baseCtx);
    await sleep(5);
    // Drain timer fires at the macrotask boundary while the async step is
    // still pending — the executed write must already be notified.
    expect(notifications.length).toBe(1);
    expect([...notifications[0]!.paths]).toEqual(['q']);

    await pending;
  });

  it('error path: writes executed before a throwing step are flushed on window end', async () => {
    const { dispatcher, notifications, baseCtx } = createFw6Harness();
    const program = { nodes: [setValueNode('e1', 1), staticNode('throwing'), setValueNode('e2', 2)], isFullyStatic: false };

    const result = await dispatcher.dispatch(program, baseCtx);

    // Dispatch routes handler failures through the result state machine and
    // stops the sequence — executed writes before the failure must still be
    // flushed exactly once on window end.
    expect(result.ok).toBe(false);
    expect(notifications.length).toBe(1);
    expect([...notifications[0]!.paths]).toEqual(['e1']);
  });

  it('production path: real createKernelScopeStore fallback kernel batches (3 writes → 1 notification)', async () => {
    // Closure-audit regression guard: the production scope-store channel goes
    // through the `createKernelScopeStore` fallback kernel (no injected
    // kernel, default `deferInActionWriteWindow: true`). A test-injected
    // kernel would mask an opt-out defect on the production channel.
    const store = createKernelScopeStore({});
    const scope = {
      store,
      update(path: string, value: unknown) {
        store.setSnapshot(setIn(store.getSnapshot(), path, value), {
          paths: [path],
          kind: 'update',
        });
      },
    } as unknown as ScopeRef;
    const notifications: ScopeChange[] = [];
    store.subscribe((change) => {
      notifications.push(change);
    });

    // The window primitives are process-wide (module-level state), so the
    // harness dispatcher's writeBatch arms the same window the fallback
    // kernel participates in.
    const { dispatcher } = createFw6Harness();
    const program = {
      nodes: [setValueNode('a', 1), setValueNode('b', 2), setValueNode('c', 3)],
      isFullyStatic: false,
    };

    await dispatcher.dispatch(program, {
      runtime: { id: 'fw6-prod-rt' } as never,
      scope,
    });

    expect(notifications.length).toBe(1);
    expect([...notifications[0]!.paths].sort()).toEqual(['a', 'b', 'c']);
  });

  it('control: without the write window the sequence notifies per write (baseline behavior)', async () => {
    const { dispatcher, notifications, baseCtx } = createFw6Harness({ writeBatch: false });
    const program = {
      nodes: [setValueNode('a', 1), setValueNode('b', 2), setValueNode('c', 3)], isFullyStatic: false,
    };

    await dispatcher.dispatch(program, baseCtx);

    expect(notifications.length).toBe(3);
  });
});
