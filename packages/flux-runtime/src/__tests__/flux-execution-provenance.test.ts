import { describe, expect, it, vi } from 'vitest';
import {
  createRendererRegistry,
  type RendererEnv,
  type StoreWriteObserverEvent,
} from '@nop-chaos/flux-core';
import { createRendererRuntime } from '../runtime-factory.js';

function createTestEnv(): RendererEnv {
  return {
    notify: () => undefined,
    fetcher: async () => ({ status: 0, data: null }),
  };
}

describe('flux-runtime execution provenance and commit attribution', () => {
  it('isolates same-microtask writes across two runtimes with identical local scope keys', async () => {
    const registry = createRendererRegistry();
    const rtA = createRendererRuntime({ registry, env: createTestEnv() });
    const rtB = createRendererRuntime({ registry, env: createTestEnv() });

    const seenA: StoreWriteObserverEvent[] = [];
    const seenB: StoreWriteObserverEvent[] = [];
    const unsubA = rtA.registerStoreWriteObserver({ onWrite: (e) => seenA.push(e) });
    const unsubB = rtB.registerStoreWriteObserver({ onWrite: (e) => seenB.push(e) });

    try {
      const pageA = rtA.createPageRuntime({ qty: 0 });
      const pageB = rtB.createPageRuntime({ qty: 0 });
      const scopeA = rtA.createChildScope(pageA.scope, { qty: 1 }, { scopeKey: 'shared-scope' });
      const scopeB = rtB.createChildScope(pageB.scope, { qty: 1 }, { scopeKey: 'shared-scope' });

      // Same-microtask interleaved writes
      scopeA.update('qty', 10, {
        origin: 'action',
        execution: { executionId: 'exec-A', attempt: 1 },
      });
      scopeB.update('qty', 20, {
        origin: 'action',
        execution: { executionId: 'exec-B', attempt: 1 },
      });

      await Promise.resolve();

      expect(seenA.length).toBeGreaterThanOrEqual(1);
      expect(seenB.length).toBeGreaterThanOrEqual(1);
      expect(seenA.every((e) => e.runtimeId === rtA.runtimeId)).toBe(true);
      expect(seenB.every((e) => e.runtimeId === rtB.runtimeId)).toBe(true);
      expect(seenA.some((e) => e.change.execution?.executionId === 'exec-B')).toBe(false);
      expect(seenB.some((e) => e.change.execution?.executionId === 'exec-A')).toBe(false);
      expect(seenA.some((e) => e.change.execution?.executionId === 'exec-A' && e.commitId)).toBe(true);
      expect(seenB.some((e) => e.change.execution?.executionId === 'exec-B' && e.commitId)).toBe(true);
    } finally {
      unsubA();
      unsubB();
      rtA.dispose();
      rtB.dispose();
    }
  });

  it('preserves explicit execution context across import overlay delegated writes and attributes to actual written owner', async () => {
    const registry = createRendererRegistry();
    const rt = createRendererRuntime({ registry, env: createTestEnv() });
    const events: StoreWriteObserverEvent[] = [];
    const unsub = rt.registerStoreWriteObserver({ onWrite: (e) => events.push(e) });

    try {
      const page = rt.createPageRuntime({ status: 'draft' });
      const overlay = rt.createChildScope(
        page.scope,
        { helper: 'imported' },
        { scopeKey: 'imports-overlay', delegateWrites: true },
      );

      await rt.dispatch(
        { action: 'setValue', args: { path: 'status', value: 'reported' } },
        { runtime: rt, scope: overlay, interactionId: 'int-overlay' },
      );

      expect(page.scope.get('status')).toBe('reported');
      const write = events.find(
        (e) => e.scopeId === page.scope.id && e.change.paths.includes('status'),
      );
      expect(write).toBeDefined();
      expect(write?.runtimeId).toBe(rt.runtimeId);
      expect(write?.change.sourceScopeId).toBe(page.scope.id);
      expect(write?.change.origin).toBe('action');
      expect(write?.change.execution?.executionId).toBeTruthy();
      expect(write?.change.execution?.attempt).toBe(1);
    } finally {
      unsub();
      rt.dispose();
    }
  });

  it('distinguishes native-edit, resource, and mixed-path form commits and stays zero-allocation when form diagnostics disabled', async () => {
    const registry = createRendererRegistry();
    const rt = createRendererRuntime({ registry, env: createTestEnv() });
    const scopeEvents: StoreWriteObserverEvent[] = [];
    const unsub = rt.registerStoreWriteObserver({ onWrite: (e) => scopeEvents.push(e) });

    try {
      const page = rt.createPageRuntime({ count: 0 });
      const form = rt.createFormRuntime({
        id: 'mes-form',
        parentScope: page.scope,
        initialValues: { qty: 0, note: '' },
      });

      // Disabled diagnostics: no commits captured
      form.setValue('qty', 5);
      expect(form.store.getDiagnosticsSnapshot().enabled).toBe(false);
      expect(form.store.getDiagnosticsSnapshot().commitCount).toBe(0);
      expect(form.store.getDiagnosticsSnapshot().recentCommits).toEqual([]);

      // Enable diagnostics session
      const bridge = rt.getFormStoreDiagnosticsBridge!();
      expect(bridge.startSession({ formId: 'mes-form' })).toBe(true);

      // 1. Native edit (no execution)
      form.setValue('note', 'manual edit');
      // 2. Action-driven setValues
      await rt.dispatch(
        { action: 'setValues', args: { values: { qty: 12 } } },
        { runtime: rt, scope: page.scope, form, interactionId: 'int-form' },
      );
      // 3. Resource commit directly on scope
      page.scope.update('remoteStatus', 'synced', { origin: 'resource' });

      const snap = bridge.getSnapshot({ formId: 'mes-form' });
      expect(snap?.commitCount).toBe(2);
      const nativeCommit = snap?.recentCommits[0];
      const actionCommit = snap?.recentCommits[1];

      expect(nativeCommit?.origin).toBe('native-edit');
      expect(nativeCommit?.execution).toBeUndefined();
      expect(nativeCommit?.changedPaths).toContain('note');
      expect(nativeCommit?.commitId).toBeTruthy();

      expect(actionCommit?.origin).toBe('action');
      expect(actionCommit?.execution?.executionId).toBeTruthy();
      expect(actionCommit?.execution?.attempt).toBe(1);
      expect(actionCommit?.changedPaths).toContain('qty');

      const resourceWrite = scopeEvents.find((e) => e.change.paths.includes('remoteStatus'));
      expect(resourceWrite?.change.origin).toBe('resource');
      expect(resourceWrite?.change.execution).toBeUndefined();

      // 4. Failed action with no observed writes creates zero attributed commits
      const commitCountBeforeFail = bridge.getSnapshot({ formId: 'mes-form' })!.commitCount;
      const failRes = await rt.dispatch(
        { action: 'unknown:failNow' },
        { runtime: rt, scope: page.scope, form, interactionId: 'int-fail' },
      );
      expect(failRes.ok).toBe(false);
      expect(bridge.getSnapshot({ formId: 'mes-form' })!.commitCount).toBe(commitCountBeforeFail);
    } finally {
      unsub();
      rt.dispose();
    }
  });

  it('records late writes after timeout factually with the original execution reference', async () => {
    vi.useFakeTimers();
    const registry = createRendererRegistry();
    const rt = createRendererRuntime({ registry, env: createTestEnv() });
    const scopeEvents: StoreWriteObserverEvent[] = [];
    const unsub = rt.registerStoreWriteObserver({ onWrite: (e) => scopeEvents.push(e) });

    try {
      const page = rt.createPageRuntime({ lateField: 'initial' });
      const actionScope = rt.createActionScope({ id: 'late-scope' });
      let triggerLateWrite!: () => void;
      actionScope.registerNamespace('mes', {
        kind: 'host',
        invoke: async (_method, _payload, ctx) => {
          await new Promise<void>((resolve) => {
            triggerLateWrite = resolve;
          });
          ctx.scope.update('lateField', 'written-after-timeout', {
            origin: 'action',
            execution: ctx.execution,
            lateWrite: true,
          });
          return { ok: true };
        },
      });

      const pending = rt.dispatch(
        { action: 'mes:slowWrite', timeout: 20 },
        { runtime: rt, scope: page.scope, actionScope, interactionId: 'int-late' },
      );

      await vi.advanceTimersByTimeAsync(25);
      const res = await pending;
      expect(res.timedOut).toBe(true);

      // Late write happens after timeout settled
      triggerLateWrite();
      await vi.advanceTimersByTimeAsync(0);

      const lateWriteEvent = scopeEvents.find((e) => e.change.paths.includes('lateField'));
      expect(lateWriteEvent).toBeDefined();
      expect(lateWriteEvent?.change.execution?.executionId).toBeTruthy();
      expect(lateWriteEvent?.change.lateWrite).toBe(true);
    } finally {
      unsub();
      rt.dispose();
      vi.useRealTimers();
    }
  });
});
