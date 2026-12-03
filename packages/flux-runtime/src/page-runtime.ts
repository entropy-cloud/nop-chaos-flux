import type {
  PageRuntime,
  PageStoreApi,
  ScopeChange,
  ScopeRef,
  ValidationScopeRuntime,
} from '@nop-chaos/flux-core';
import { createPageStore } from './page-store.js';
import { createStoreBackedScopeAdapter } from './store-backed-scope-adapter.js';

export function createManagedPageRuntime(
  input: {
    data?: Record<string, any>;
    pageStore?: PageStoreApi;
    modalContainer?: string;
    validationOwner?: ValidationScopeRuntime;
    scope?: ScopeRef;
    runtimeId?: string;
  } = {},
): PageRuntime {
  const data = input.data ?? {};
  const store = input.pageStore ?? createPageStore(data);
  store.setData(data);
  let nextRevision = 0;
  let lastChange: ScopeChange = {
    paths: ['*'],
    sourceScopeId: 'page',
    kind: 'replace',
    revision: nextRevision,
  };
  let lastChangeData = store.getState().data;
  let pendingScopeWrite = false;

  function setLastChange(change: ScopeChange) {
    nextRevision += 1;
    lastChange = {
      ...change,
      revision: change.revision ?? nextRevision,
    };
  }

  function syncDirectStoreChange(currentData: Record<string, any>) {
    if (pendingScopeWrite) {
      pendingScopeWrite = false;
      lastChangeData = currentData;
      return;
    }
    if (currentData !== lastChangeData) {
      lastChangeData = currentData;
      setLastChange({
        paths: ['*'],
        sourceScopeId: 'page',
        kind: 'replace',
      });
    }
  }

  const scope =
    input.scope ??
    createStoreBackedScopeAdapter({
      id: 'page',
      path: '$page',
      ...(input.runtimeId !== undefined ? { runtimeId: input.runtimeId } : {}),
      initialData: store.getState().data,
      getLastChange: () => {
        syncDirectStoreChange(store.getState().data);
        return lastChange;
      },
      setLastChange,
      getSnapshot: () => store.getState().data,
      commitSnapshot: (next) => {
        pendingScopeWrite = true;
        try {
          store.setData(next);
        } finally {
          pendingScopeWrite = false;
          lastChangeData = store.getState().data;
        }
      },
      subscribeStore: (listener) => store.subscribe(listener),
      readSignal: () => store.getState().data,
      subscriptionGate: (nextData, previousData) => {
        if (nextData === previousData) {
          return 'skip';
        }
        syncDirectStoreChange(nextData);
        return 'emit';
      },
      applyUpdate: (path, value) => {
        pendingScopeWrite = true;
        try {
          store.updateData(path, value);
        } finally {
          pendingScopeWrite = false;
          lastChangeData = store.getState().data;
        }
      },
  });
  return {
    store,
    scope,
    validationOwner: input.validationOwner,
    modalContainer: input.modalContainer,
    refresh() {
      store.refresh();
    },
  };
}
