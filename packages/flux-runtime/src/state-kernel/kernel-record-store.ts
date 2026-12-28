import { createStateKernel } from './kernel.js';
import type { StateKernel } from './kernel-contract.js';

/**
 * WI9 (plan 2026-12-24-0700-1, D-2): kernel-backed record container that
 * replaces the retired zustand vanilla store bodies of the form/page/surface
 * stores. State lives in kernel records; a per-store revision record forces a
 * kernel flush (and therefore subscriber notification) on every commit so the
 * always-notify-on-commit semantics the characterization suites lock are
 * preserved. `getState()` returns a cached snapshot object whose identity is
 * stable between commits — the contract `useSyncExternalStore` consumers and
 * the store-backed scope adapters rely on.
 */
interface KernelRecordStore<T extends object> {
  getState(): T;
  setState(patch: Partial<T>): void;
  subscribe(listener: () => void): () => void;
  readonly kernel: StateKernel;
}

const REVISION_KEY = '__recordRevision__';

export function createKernelRecordStore<T extends object>(
  initial: T,
): KernelRecordStore<T> {
  const keys = Object.keys(initial) as (keyof T)[];
  // FW-6: record-store commits stay per-commit synchronous — their subscribers
  // include edge-triggered runtime machinery (submitting transitions, revision
  // identity) that must observe every commit.
  const kernel = createStateKernel({ deferInActionWriteWindow: false });
  let revision = 0;
  let cached: T | undefined;

  kernel.batch(() => {
    for (const key of keys) {
      kernel.set(key as string, initial[key]);
    }
    kernel.set(REVISION_KEY, 0);
  });

  return {
    getState(): T {
      if (!cached) {
        const state = {} as Record<string, unknown>;
        for (const key of keys) {
          state[key as string] = kernel.get(key as string);
        }
        cached = state as T;
      }
      return cached;
    },
    setState(patch: Partial<T>): void {
      cached = undefined;
      kernel.batch(() => {
        for (const key of Object.keys(patch) as (keyof T)[]) {
          kernel.set(key as string, patch[key] as T[keyof T]);
        }
        kernel.set(REVISION_KEY, ++revision);
      });
    },
    subscribe(listener: () => void): () => void {
      return kernel.subscribeDeps(undefined, listener);
    },
    kernel,
  };
}
