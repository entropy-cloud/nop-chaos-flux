import type { ScopeChange, ScopeStore } from '@nop-chaos/flux-core';
import { sanitizeSnapshot } from '../scope-sanitize.js';
import { createDefaultChange, normalizeScopeChange, notifyStoreWriteObservers } from '../scope-store-shared.js';
import {
  isKernelActionWriteWindowArmed,
  kernelActionWriteWindowGeneration,
} from './kernel.js';
import { createStateKernel } from './kernel.js';
import type { StateKernel } from './kernel-contract.js';

const SNAPSHOT_KEY = 'snapshot';
const LAST_CHANGE_KEY = 'lastChange';

export function createKernelScopeStore(
  initialData: Record<string, any>,
  options?: {
    runtimeId?: string;
    kernel?: StateKernel;
    deferInActionWriteWindow?: boolean;
  },
): ScopeStore<Record<string, any>> & { __scopeId__?: string; __runtimeId__?: string } {
  let scopeId: string | undefined;
  let runtimeId: string | undefined = options?.runtimeId;
  let revision = 0;
  // FW-6: inside an armed action-write window, per-write changes merge into
  // one accumulated change (paths union + attribution union) so the single
  // deferred flush carries the full write set, not just the last write.
  let windowAccumGeneration = -1;
  let windowAccumPaths: string[] | undefined;
  let windowAccumAttributions: Record<string, import('@nop-chaos/flux-core').PathAttributionEntry> | undefined;
  const kernel =
    options?.kernel ??
    createStateKernel({ deferInActionWriteWindow: options?.deferInActionWriteWindow ?? true });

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
    // FW-10: every setSnapshot produces exactly one observed change with a
    // strictly advancing revision — the leaf-gate license (unchanged
    // revision provably means nothing was written; the delta-1 window is
    // exactly the one observed change).
    lastChangeTracksWrites: true,
    peekLastChange() {
      // Untracked raw read when the kernel exposes the FW-10 peek face;
      // backends without it (stage-A test replica) fall back to the tracked
      // getLastChange() read (gate-dep pollution is a test-replica-only
      // artifact there — differential parity is pinned by the corresponding
      // tests).
      const peek = (kernel as StateKernel & { __peekRecord__?: (key: string) => unknown })
        .__peekRecord__;
      return peek
        ? (peek(LAST_CHANGE_KEY) as ScopeChange | undefined)
        : (kernel.get(LAST_CHANGE_KEY) as ScopeChange | undefined);
    },
    setSnapshot(next, change) {
      revision += 1;
      let normalizedChange: ScopeChange = {
        ...normalizeScopeChange(change, scopeId),
        revision,
        ...(runtimeId !== undefined ? { runtimeId } : {}),
      };
      if (isKernelActionWriteWindowArmed()) {
        const generation = kernelActionWriteWindowGeneration();
        if (windowAccumGeneration !== generation) {
          windowAccumGeneration = generation;
          windowAccumPaths = undefined;
          windowAccumAttributions = undefined;
        }
        windowAccumPaths = windowAccumPaths
          ? [...new Set([...windowAccumPaths, ...normalizedChange.paths])]
          : [...normalizedChange.paths];
        if (normalizedChange.pathAttributions) {
          windowAccumAttributions = {
            ...windowAccumAttributions,
            ...normalizedChange.pathAttributions,
          };
        }
        normalizedChange = {
          ...normalizedChange,
          paths: windowAccumPaths,
          ...(windowAccumAttributions ? { pathAttributions: windowAccumAttributions } : {}),
        };
      }
      kernel.batch(() => {
        kernel.set(SNAPSHOT_KEY, next);
        // FW-1 (plan docs/plans/2026-12-28-fw1-store-channel-deps-index-plan.md,
        // D-5 supersession): the business change is stored under the
        // LAST_CHANGE_KEY record but the kernel flush change registers the
        // business paths, so deps-aware store-channel subscriptions are
        // root-bucket indexed by business roots (the flush-change and
        // getLastChange predicates coincide for this store class). The
        // snapshot record keeps its own key in the change paths.
        (kernel as StateKernel & {
          __writeRecord__?: (key: string, value: unknown, changePaths: readonly string[]) => void;
        }).__writeRecord__!(LAST_CHANGE_KEY, normalizedChange, normalizedChange.paths);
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
