import type { ScopeChange, ScopeStore } from '@nop-chaos/flux-core';
import { sanitizeSnapshot } from '../scope-sanitize.js';
import { createDefaultChange, normalizeScopeChange, notifyStoreWriteObservers } from '../scope-store-shared.js';
import { createStateKernel } from './kernel.js';
import type { StateKernel } from './kernel-contract.js';

const SNAPSHOT_KEY = 'snapshot';
const LAST_CHANGE_KEY = 'lastChange';

export function createKernelScopeStore(
  initialData: Record<string, any>,
  options?: { runtimeId?: string; kernel?: StateKernel },
): ScopeStore<Record<string, any>> & { __scopeId__?: string; __runtimeId__?: string } {
  let scopeId: string | undefined;
  let runtimeId: string | undefined = options?.runtimeId;
  let revision = 0;
  const kernel = options?.kernel ?? createStateKernel();

  kernel.batch(() => {
    kernel.set(SNAPSHOT_KEY, sanitizeSnapshot(initialData));
    kernel.set(LAST_CHANGE_KEY, createDefaultChange());
  });

  const scopeStore: ScopeStore<Record<string, any>> & {
    __scopeId__?: string;
    __runtimeId__?: string;
  } = {
    getSnapshot() {
      return kernel.get(SNAPSHOT_KEY) as Record<string, any>;
    },
    getLastChange() {
      return kernel.get(LAST_CHANGE_KEY) as ScopeChange | undefined;
    },
    setSnapshot(next, change) {
      revision += 1;
      const normalizedChange: ScopeChange = {
        ...normalizeScopeChange(change, scopeId),
        revision,
        ...(runtimeId !== undefined ? { runtimeId } : {}),
      };
      kernel.batch(() => {
        kernel.set(SNAPSHOT_KEY, next);
        kernel.set(LAST_CHANGE_KEY, normalizedChange);
      });
      notifyStoreWriteObservers(scopeId, revision, next, normalizedChange, runtimeId);
    },
    subscribe(listener) {
      return kernel.subscribeDeps(undefined, () => {
        listener(kernel.get(LAST_CHANGE_KEY) as ScopeChange);
      });
    },
  };

  Object.defineProperty(scopeStore, '__scopeId__', {
    get() {
      return scopeId;
    },
    set(value: string | undefined) {
      scopeId = value;
      const current = kernel.get(LAST_CHANGE_KEY) as ScopeChange | undefined;
      if (!current?.sourceScopeId) {
        kernel.set(LAST_CHANGE_KEY, normalizeScopeChange(current, scopeId));
      }
    },
    enumerable: false,
    configurable: true,
  });

  Object.defineProperty(scopeStore, '__runtimeId__', {
    get() {
      return runtimeId;
    },
    set(value: string | undefined) {
      runtimeId = value;
    },
    enumerable: false,
    configurable: true,
  });

  Object.defineProperty(scopeStore, '__kernel__', {
    get() {
      return kernel;
    },
    enumerable: false,
    configurable: true,
  });

  return scopeStore;
}
