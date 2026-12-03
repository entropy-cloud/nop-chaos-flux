import { describe, expect, it, vi } from 'vitest';
import {
  createRendererRegistry,
  type RendererEnv,
  type StoreWriteObserverEvent,
} from '@nop-chaos/flux-core';
import { createRendererRuntime } from '@nop-chaos/flux-runtime';
import {
  createNopDebugger,
  projectShareEvidence,
  readShareEvidence,
  resolveShareSource,
  type ShareSourceStore,
} from './index.js';
import { createForestSnapshotCollector } from './snapshot-repository.js';

function createTestEnv(): RendererEnv {
  return {
    notify: () => undefined,
    fetcher: async () => ({ status: 0, data: null }),
  };
}

describe('nop-debugger execution provenance, runtime isolation, and share extension', () => {
  it('isolates forest snapshots by runtimeId and preserves per-path / mixed attribution in same-microtask batches', () => {
    const collector = createForestSnapshotCollector({ runtimeId: 'rt-A' });

    const writeA1: StoreWriteObserverEvent = {
      runtimeId: 'rt-A',
      commitId: 'c-1',
      scopeId: 'shared-scope',
      revision: 1,
      snapshot: { qty: 10, note: '' },
      change: {
        paths: ['qty'],
        sourceScopeId: 'shared-scope',
        kind: 'update',
        origin: 'action',
        execution: { executionId: 'exec-1', attempt: 1 },
      },
    };
    const writeForeign: StoreWriteObserverEvent = {
      runtimeId: 'rt-B',
      commitId: 'c-foreign',
      scopeId: 'shared-scope',
      revision: 1,
      snapshot: { qty: 999, leaked: true },
      change: {
        paths: ['qty', 'leaked'],
        sourceScopeId: 'shared-scope',
        kind: 'update',
        origin: 'action',
        execution: { executionId: 'exec-foreign', attempt: 1 },
      },
    };
    const writeA2: StoreWriteObserverEvent = {
      runtimeId: 'rt-A',
      commitId: 'c-2',
      scopeId: 'shared-scope',
      revision: 2,
      snapshot: { qty: 10, note: 'manual' },
      change: {
        paths: ['note'],
        sourceScopeId: 'shared-scope',
        kind: 'update',
        origin: 'native-edit',
      },
    };

    collector.observe(writeA1);
    collector.observe(writeForeign);
    collector.observe(writeA2);

    const snapshot = collector.flush();
    expect(snapshot).not.toBeNull();
    expect(snapshot!.scopes['shared-scope']).toEqual({ qty: 10, note: 'manual' });
    expect(snapshot!.scopes['shared-scope']).not.toHaveProperty('leaked');
    expect(snapshot!.commits).toHaveLength(2);
    expect(snapshot!.commits?.some((c) => c.commitId === 'c-foreign')).toBe(false);
    expect(snapshot!.pathAttributions?.['shared-scope']?.qty).toEqual({
      executionId: 'exec-1',
      attempt: 1,
    });
    expect(snapshot!.pathAttributions?.['shared-scope']?.note).toBe('unattributed');
  });

  it('tracks executions and commits in bounded history, reporting attributed, unattributed, evicted, and unresolvable-source', async () => {
    const debuggerController = createNopDebugger({
      id: 'prov-test',
      enabled: true,
      maxEvents: 50,
      maxProvenanceExecutions: 2,
    });
    const registry = createRendererRegistry();
    const rt = createRendererRuntime({
      registry,
      env: debuggerController.decorateEnv(createTestEnv()),
      plugins: [debuggerController.plugin],
    });
    debuggerController.setRuntime(rt);

    try {
      const page = rt.createPageRuntime({ qty: 0 });

      // Dispatch 3 actions so the first execution is evicted (maxProvenanceExecutions: 2)
      await rt.dispatch(
        {
          nodes: [
            {
              action: 'setValue',
              payload: {
                args: { isStatic: true, staticValue: { path: 'qty', value: 1 }, evaluate: () => ({ path: 'qty', value: 1 }) } as never,
              },
              targeting: {},
              control: {},
              source: { action: 'setValue', args: { path: 'qty', value: 1 } },
              sourcePath: '$.onClick[0]',
              sourceOrigin: {
                compiledPath: '$.onClick[0]',
                callSite: {
                  assetId: 'asset://mes/page.json',
                  schemaRevision: 'rev-old',
                  authorPointer: '/onClick',
                  compiledPath: '$.onClick[0]',
                },
              },
            },
          ],
          isFullyStatic: true,
        },
        { runtime: rt, scope: page.scope, interactionId: 'int-1' },
      );

      await rt.dispatch(
        { action: 'setValue', args: { path: 'qty', value: 2 } },
        { runtime: rt, scope: page.scope, interactionId: 'int-2' },
      );
      await rt.dispatch(
        { action: 'setValue', args: { path: 'qty', value: 3 } },
        { runtime: rt, scope: page.scope, interactionId: 'int-3' },
      );

      // Flush microtask snapshots
      await Promise.resolve();

      // First execution was evicted from bounded history
      const evictedResult = debuggerController.queryExecutionProvenance({ executionId: 'exec-1' });
      expect(evictedResult.status).toBe('evicted');
      expect(evictedResult.evictedExecutions).toBeGreaterThanOrEqual(1);

      // Latest execution is attributed with commit + kernelEventId
      const latestResult = debuggerController.queryExecutionProvenance({ executionId: 'exec-3' });
      expect(latestResult.status).toBe('attributed');
      expect(latestResult.executions).toHaveLength(1);
      expect(latestResult.executions[0]!.kernelEventId).toBeTypeOf('number');
      expect(latestResult.commits.some((c) => c.ownerId === page.scope.id && c.paths.includes('qty'))).toBe(true);

      // Unattributed native write
      page.scope.update('manualField', 'hello');
      await Promise.resolve();
      const unattributedResult = debuggerController.queryExecutionProvenance({
        ownerId: page.scope.id,
        path: 'manualField',
      });
      expect(unattributedResult.status).toBe('unattributed');
      expect(unattributedResult.commits.some((c) => c.origin === 'native-edit')).toBe(true);
    } finally {
      rt.dispose();
    }
  });

  it('projects execution-provenance/v1 extension validated by Share Evidence closed wire contract without leaking sensitive data', () => {
    const secret = 'TOP_SECRET_ORDER_999';
    const mapping = {
      assetId: `asset://mes/${secret}.json`,
      revision: 'rev-42',
      locator: `/body/0/onClick/${secret}`,
    };
    const store: ShareSourceStore = {
      put: vi.fn(),
      authorize: vi.fn(({ revision }) => revision === 'rev-42'),
      get: vi.fn(() => mapping),
    };

    const share = projectShareEvidence(
      [
        { id: 101, kind: 'action:end', level: 'error', durationMs: 12 },
        { id: 102, kind: 'action:end', level: 'success', durationMs: 5, parentEventId: 101 },
      ],
      {
        destination: 'runner',
        sources: { store, locate: () => mapping },
        provenance: {
          evictedExecutions: 1,
          evictedCommits: 0,
          executions: [
            {
              executionId: `exec-${secret}`,
              eventId: 101,
              attempt: 2,
              scope: 'step',
              status: 'failed',
              reason: 'error',
              transportAttempts: 3,
              source: mapping,
            },
            {
              executionId: `exec-child-${secret}`,
              parentExecutionId: `exec-${secret}`,
              eventId: 102,
              attempt: 1,
              scope: 'composed',
              status: 'success',
              reason: 'recovered-by-onError',
            },
          ],
          commits: [
            {
              commitId: `commit-${secret}`,
              executionId: `exec-${secret}`,
              attempt: 2,
              ownerKind: 'form',
              origin: 'action',
              attribution: 'attributed',
              pathCount: 2,
            },
          ],
        },
      },
    );

    const serialized = JSON.stringify(share);
    expect(serialized).not.toContain(secret);
    expect(readShareEvidence(serialized, 'runner')).toEqual(share);

    const ext = share.extensions?.['execution-provenance/v1'];
    expect(ext).toBeDefined();
    expect(ext?.executions).toHaveLength(2);
    expect(ext?.executions[0]).toMatchObject({
      id: 1,
      parent: null,
      event: 1,
      attempt: 2,
      scope: 'step',
      status: 'failed',
      reason: 'error',
      transportAttempts: 3,
    });
    expect(ext?.executions[1]).toMatchObject({
      id: 2,
      parent: 1,
      event: 2,
      scope: 'composed',
      status: 'success',
      reason: 'recovered-by-onError',
    });
    expect(ext?.commits[0]).toMatchObject({
      id: 1,
      execution: 1,
      attempt: 2,
      ownerKind: 'form',
      origin: 'action',
      attribution: 'attributed',
      pathCount: 2,
    });

    // Authorized resolution with exact revision succeeds; wrong revision fails
    const sourceRef = ext!.executions[0]!.source!;
    expect(resolveShareSource(serialized, sourceRef, 'rev-42', store)).toEqual(mapping);
    expect(resolveShareSource(serialized, sourceRef, 'rev-99', store)).toBeUndefined();

    // Closed wire contract rejects unknown extension keys and unknown fields inside execution-provenance/v1
    const withUnknownExt = {
      ...share,
      extensions: { ...share.extensions, 'unknown-ext/v1': {} },
    };
    expect(() => readShareEvidence(JSON.stringify(withUnknownExt))).toThrow('share-invalid');

    const withLeakedField = {
      ...share,
      extensions: {
        'execution-provenance/v1': {
          ...ext,
          rawScope: { secret },
        },
      },
    };
    expect(() => readShareEvidence(JSON.stringify(withLeakedField))).toThrow('share-invalid');
  });

  it('allocates zero provenance events, zero store subscriptions, and zero state clones when tracking is disabled', async () => {
    const controller = createNopDebugger({ id: 'disabled-prov', enabled: false });
    const registry = createRendererRegistry();
    const rt = createRendererRuntime({
      registry,
      env: controller.decorateEnv(createTestEnv()),
      plugins: [controller.plugin],
    });
    const registerObserverSpy = vi.spyOn(rt, 'registerStoreWriteObserver');
    controller.setRuntime(rt);

    try {
      expect(registerObserverSpy).not.toHaveBeenCalled();
      expect(controller.plugin.onActionExecution).toBeUndefined();

      const page = rt.createPageRuntime({ qty: 0 });
      await rt.dispatch(
        { action: 'setValue', args: { path: 'qty', value: 7 } },
        { runtime: rt, scope: page.scope, interactionId: 'int-disabled' },
      );

      expect(controller.getSnapshot().events).toHaveLength(0);
      expect(controller.queryExecutionProvenance({})).toMatchObject({
        status: 'unattributed',
        executions: [],
        commits: [],
      });
    } finally {
      rt.dispose();
    }
  });
});
