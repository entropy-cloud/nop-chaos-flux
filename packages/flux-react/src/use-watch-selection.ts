/**
 * WI5 migration surface (internal module — deliberately NOT on the public
 * export): hook-ified extraction of the useScopeSelector watch-bridge pattern
 * (hooks.ts, WI7). Fork permanent-keep call points (store-level plain-store
 * consumers adjudicated in plan 2026-12-26-2100-1) do NOT go through this
 * bridge — it only carries the scope/kernel-backed migrate points onto native
 * `useSyncExternalStore`.
 *
 * This is not a compatibility shim: the fork
 * (`useSyncExternalStoreWithSelector`) has no zustand/退役-object relationship
 * to this module. The bridge reproduces the two semantics the fork carried for
 * the migrate points:
 *
 * 1. Notification pruning stays on the subscribe channel (kernel
 *    `watch(fn, listener, equals)` equality pruning, or a legacy filtered
 *    subscribe for kernel-less stores) — unchanged from the WI7 pattern.
 * 2. Selection memoization lives in a ref keyed by the `selector` /
 *    `equalityFn` / `getSnapshot` identities: any identity change re-runs the
 *    selector even on an unchanged snapshot, and an equal selection keeps the
 *    committed value identity (fork inst-pattern behavior, pinned by
 *    `__tests__/use-watch-selection.test.tsx`). Mutations are revert-on-throw:
 *    a throwing selector leaves the previous cache untouched.
 */
import { useRef, useSyncExternalStore } from 'react';

type SelectionCache<TSnapshot, TSelection> = {
  selector: (snapshot: TSnapshot) => TSelection;
  isEqual: (a: TSelection, b: TSelection) => boolean;
  getSnapshot: () => TSnapshot;
  hasValue: boolean;
  snapshot: TSnapshot | undefined;
  selection: TSelection | undefined;
};

export function useWatchSelection<TSnapshot, TSelection>(
  subscribe: (listener: () => void) => () => void,
  getSnapshot: () => TSnapshot,
  selector: (snapshot: TSnapshot) => TSelection,
  isEqual: (a: TSelection, b: TSelection) => boolean,
  getServerSnapshot?: () => TSnapshot,
): TSelection {
  const cacheRef = useRef<SelectionCache<TSnapshot, TSelection> | null>(null);

  function getSelection(): TSelection {
    const nextSnapshot = getSnapshot();
    const cache = cacheRef.current;

    if (
      cache !== null &&
      cache.selector === selector &&
      cache.isEqual === isEqual &&
      cache.getSnapshot === getSnapshot
    ) {
      if (cache.hasValue && Object.is(cache.snapshot, nextSnapshot)) {
        return cache.selection as TSelection;
      }
      const nextSelection = selector(nextSnapshot);
      if (cache.hasValue && isEqual(cache.selection as TSelection, nextSelection)) {
        cache.snapshot = nextSnapshot;
        return cache.selection as TSelection;
      }
      cache.hasValue = true;
      cache.snapshot = nextSnapshot;
      cache.selection = nextSelection;
      return nextSelection;
    }

    const nextSelection = selector(nextSnapshot);
    if (cache !== null && cache.hasValue && isEqual(cache.selection as TSelection, nextSelection)) {
      // selector/equalityFn/getSnapshot identity change with an equal
      // selection: keep the committed selection identity (fork inst-pattern).
      cacheRef.current = {
        selector,
        isEqual,
        getSnapshot,
        hasValue: true,
        snapshot: nextSnapshot,
        selection: cache.selection,
      };
      return cache.selection as TSelection;
    }
    cacheRef.current = {
      selector,
      isEqual,
      getSnapshot,
      hasValue: true,
      snapshot: nextSnapshot,
      selection: nextSelection,
    };
    return nextSelection;
  }

  return useSyncExternalStore(
    subscribe,
    getSelection,
    getServerSnapshot ? () => selector(getServerSnapshot()) : undefined,
  );
}
