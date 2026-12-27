// Fixture derived from packages/flux-runtime/src/state-kernel/kernel.ts shape
// (DEFAULT_BACKEND line + a second 'signal' usage that must stay untouched).
export type KernelBackendId = 'signal' | 'stage-a';

// Production default is the signal backend; exported only so the fixture
// lints clean (no-unused-vars) while keeping the exact line shape the flip
// regex matches (unanchored match keeps 'export ' prefix intact).
export const DEFAULT_BACKEND: KernelBackendId = 'signal';

export function resolveBackendUnused(options?: { backend?: KernelBackendId }): KernelBackendId {
  return options?.backend ?? 'signal';
}
