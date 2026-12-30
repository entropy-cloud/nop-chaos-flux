import { describe, expect, it } from 'vitest';
import { createNopDebugger, getNopDebuggerAutomationApi } from './index.js';
import type { StoreWriteObserver } from '@nop-chaos/flux-core';

interface FakeRuntime {
  runtimeId: string;
  registerStoreWriteObserver(observer: StoreWriteObserver): () => void;
  getLiveScopeIds(): string[];
}

function createFakeRuntime(runtimeId: string): FakeRuntime & { observers: StoreWriteObserver[] } {
  const observers: StoreWriteObserver[] = [];
  return {
    runtimeId,
    observers,
    registerStoreWriteObserver(observer: StoreWriteObserver) {
      observers.push(observer);
      return () => {
        const index = observers.indexOf(observer);
        if (index >= 0) observers.splice(index, 1);
      };
    },
    getLiveScopeIds: () => ['m1-demo'],
  };
}

function writeOnce(runtime: FakeRuntime & { observers: StoreWriteObserver[] }, value: number): void {
  for (const observer of [...runtime.observers]) {
    observer.onWrite({
      runtimeId: runtime.runtimeId,
      commitId: `c-${value}`,
      scopeId: 'm1-demo',
      revision: value,
      snapshot: { m1Demo: `written-${value}` },
      change: { paths: ['m1Demo'], kind: 'replace', revision: value },
    } as never);
  }
}

async function readEpochs(): Promise<number[]> {
  await new Promise((resolve) => setTimeout(resolve, 0));
  const api = (window as { __NOP_DEBUGGER_API__?: { getSnapshotEpochs?(): number[] } }).__NOP_DEBUGGER_API__;
  return api?.getSnapshotEpochs?.() ?? [];
}

describe('controller setRuntime — forest snapshot collector survives same-runtime churn', () => {
  it('re-firing setRuntime with the same runtime (StrictMode effect churn) keeps accumulated epochs', async () => {
    const controller = createNopDebugger({ id: 'setruntime-churn', enabled: true, exposeAutomationApi: true });
    const runtime = createFakeRuntime('runtime-churn');
    controller.setRuntime(runtime as never);
    controller.setRuntime(runtime as never);
    writeOnce(runtime, 1);
    expect(await readEpochs()).not.toHaveLength(0);
    // churn again AFTER the write: the collector must not be recreated (epoch drop)
    controller.setRuntime(runtime as never);
    controller.setRuntime(null);
    controller.setRuntime(runtime as never);
    const epochs = await readEpochs();
    expect(epochs).not.toHaveLength(0);
    const snapshot = (
      getNopDebuggerAutomationApi() as { getSnapshotAt?(epoch: number): unknown } | undefined
    )?.getSnapshotAt?.(epochs[epochs.length - 1]) as { scopes?: Record<string, unknown> } | null | undefined;
    expect(snapshot?.scopes?.['m1-demo']).toBeDefined();
  });

  it('a real runtime change still rebuilds the collector for the new runtimeId', async () => {
    const controller = createNopDebugger({ id: 'setruntime-swap', enabled: true, exposeAutomationApi: true });
    const runtimeA = createFakeRuntime('runtime-a');
    const runtimeB = createFakeRuntime('runtime-b');
    controller.setRuntime(runtimeA as never);
    writeOnce(runtimeA, 1);
    expect(await readEpochs()).not.toHaveLength(0);
    controller.setRuntime(runtimeB as never);
    writeOnce(runtimeB, 2);
    const epochs = await readEpochs();
    expect(epochs).not.toHaveLength(0);
    const api = getNopDebuggerAutomationApi() as { getSnapshotAt?(epoch: number): unknown } | undefined;
    const snapshot = api?.getSnapshotAt?.(epochs[epochs.length - 1]) as { scopes?: Record<string, unknown> } | null | undefined;
    expect(snapshot?.scopes?.['m1-demo']).toMatchObject({ m1Demo: 'written-2' });
  });
});
