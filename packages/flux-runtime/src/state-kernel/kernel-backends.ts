/**
 * WI11 backend seam + FW-13 formula-eval counter gate: module-level state
 * extracted from `kernel.ts` (file-size gate). `kernel.ts` re-exports the
 * public names verbatim, so consumers are unaffected.
 */
import { createSignalRecordStorage } from './kernel-signal-backend.js';
import type { KernelRecordStorage } from './kernel-signal-backend.js';

export type KernelBackendId = 'signal' | 'stage-a';

// WI11 Phase 3: production default is the signal backend (alien-signals
// ScopeSignalRegistry storage); 'stage-a' remains a test-level option.
/**
 * WI11 backend seam (test-level only — NOT part of the frozen
 * `kernel-contract.ts` surface, never exported from a barrel). `'stage-a'`
 * is the Phase-A record storage, registered ONLY by the test-local replica
 * (`__tests__/stage-a-kernel-replica.ts`, Decision D1) — production `src/`
 * carries zero stage-A implementation; `'signal'` is the Phase-B
 * alien-signals `ScopeSignalRegistry` storage. Production default is
 * governed by `DEFAULT_BACKEND`.
 */
type RecordStorageFactory = () => KernelRecordStorage;

const backendFactories = new Map<KernelBackendId, RecordStorageFactory>([
  ['signal', createSignalRecordStorage],
]);

/**
 * INTERNAL test-local backend registration (WI11 D1 differential carrier).
 * Not exported from any barrel; consumed only by
 * `__tests__/stage-a-kernel-replica.ts` once the stage-A storage leaves
 * `src/` (Phase 5 zustand removal). Production code never calls this.
 */
export function registerKernelRecordBackendForTests(
  id: Exclude<KernelBackendId, 'signal'>,
  factory: () => KernelRecordStorage,
): void {
  backendFactories.set(id, factory);
}

// WI11 Phase 3: production default is the signal backend (alien-signals
// ScopeSignalRegistry storage); 'stage-a' remains a test-level option.

export function resolveKernelRecordStorage(id: KernelBackendId): KernelRecordStorage {
  const factory = backendFactories.get(id);
  if (!factory) {
    throw new Error(
      `[state-kernel] unknown backend "${String(id)}"; test-local backends must be registered via registerKernelRecordBackendForTests (see __tests__/stage-a-kernel-replica.ts)`,
    );
  }
  return factory();
}
