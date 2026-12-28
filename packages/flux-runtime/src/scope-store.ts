import type { ScopeStore } from '@nop-chaos/flux-core';
import { createKernelScopeStore } from './state-kernel/kernel-scope-store.js';

export {
  registerStoreWriteObserver,
  notifyStoreWriteObservers,
  createDefaultChange,
} from './scope-store-shared.js';

// WI2: ScopeStore runs on the state kernel (kernel-scope-store adapter);
// the 4-method signature and the ScopeChange diagnostic surface are unchanged.
// WI9 retired the legacy zustand body and the shared observer-registry helpers
// moved to scope-store-shared.ts (deps cycle resolved).
export function createScopeStore(
  initialData: Record<string, any>,
  options?: { runtimeId?: string; deferInActionWriteWindow?: boolean },
): ScopeStore<Record<string, any>> {
  return createKernelScopeStore(initialData, options);
}
