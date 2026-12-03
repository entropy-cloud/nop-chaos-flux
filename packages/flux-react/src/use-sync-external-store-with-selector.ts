/**
 * fork of npm `use-sync-external-store/with-selector` (hand-copied implementation,
 * not a re-export of the npm package).
 *
 * Signature difference vs npm: `getServerSnapshot` is relaxed from required to
 * `(() => TSnapshot) | undefined` — React 19's native `useSyncExternalStore`
 * treats the third argument as optional, and this fork keeps that semantics.
 * Client rendering never invokes `getServerSnapshot`; it only applies on SSR
 * hydration (beyond the happy-dom unit-test surface).
 *
 * React-Compiler-safe memoization (P0-MA5.1-003): the npm shape relies on a
 * `useMemo` factory re-run to hand `memoizedSelector` a fresh mutable memo, and
 * the compiler hoists that memo object into a memo-cache slot reused across
 * factory runs — a constant store snapshot then short-circuits the selector
 * forever. This fork instead keeps the memo in a ref keyed by the identities of
 * `selector` / `isEqual` / `getSnapshot` / `getServerSnapshot`: any identity
 * change resets the memo (`hasMemo: false`) and the closures passed to
 * `useSyncExternalStore` read through the current ref state, so the selector
 * re-runs even when the snapshot is unchanged.
 *
 * Maintenance note: the former npm `use-sync-external-store/shim/with-selector`
 * consumers in flow-designer-renderers, nop-debugger, report-designer-renderers,
 * spreadsheet-renderers, and word-editor-renderers were migrated onto this fork
 * through `@nop-chaos/flux-react` — no workspace package imports the npm
 * with-selector shim anymore (the npm package remains only as the @tiptap/react
 * CJS alias target redirected by the flux-bundle vite alias).
 */
import { useEffect, useRef, useSyncExternalStore } from 'react';

type SelectionInst<TSelection> =
  | {
      hasValue: true;
      value: TSelection;
    }
  | {
      hasValue: false;
      value: null;
    };

type SelectorMemo<TSnapshot, TSelection> = {
  getSnapshot: () => TSnapshot;
  getServerSnapshot: (() => TSnapshot) | undefined;
  selector: (snapshot: TSnapshot) => TSelection;
  isEqual: (a: TSelection, b: TSelection) => boolean;
  hasMemo: boolean;
  snapshot: TSnapshot | undefined;
  selection: TSelection | undefined;
};

function is(x: unknown, y: unknown) {
  return (x === y && (x !== 0 || 1 / (x as number) === 1 / (y as number))) || (x !== x && y !== y);
}

const objectIs: (x: unknown, y: unknown) => boolean =
  typeof Object.is === 'function' ? Object.is : is;

// inst-pattern keyed invalidation (mirrors React's useSyncExternalStore shim
// internals): any input identity change swaps in a fresh memo (hasMemo: false)
// with revert-on-throw, so a discarded render cannot corrupt the committed memo.
function syncSelectorMemo<TSnapshot, TSelection>(
  memoRef: { current: SelectorMemo<TSnapshot, TSelection> | null },
  getSnapshot: () => TSnapshot,
  getServerSnapshot: (() => TSnapshot) | undefined,
  selector: (snapshot: TSnapshot) => TSelection,
  isEqual: (a: TSelection, b: TSelection) => boolean,
): SelectorMemo<TSnapshot, TSelection> {
  const prevMemo = memoRef.current;
  if (
    prevMemo === null ||
    prevMemo.selector !== selector ||
    prevMemo.isEqual !== isEqual ||
    prevMemo.getSnapshot !== getSnapshot ||
    prevMemo.getServerSnapshot !== getServerSnapshot
  ) {
    const nextMemo: SelectorMemo<TSnapshot, TSelection> = {
      getSnapshot,
      getServerSnapshot,
      selector,
      isEqual,
      hasMemo: false,
      snapshot: undefined,
      selection: undefined,
    };
    try {
      memoRef.current = nextMemo;
    } catch (error) {
      memoRef.current = prevMemo;
      throw error;
    }
    return nextMemo;
  }
  return prevMemo;
}

export function useSyncExternalStoreWithSelector<TSnapshot, TSelection>(
  subscribe: (listener: () => void) => () => void,
  getSnapshot: () => TSnapshot,
  getServerSnapshot: (() => TSnapshot) | undefined,
  selector: (snapshot: TSnapshot) => TSelection,
  isEqual: (a: TSelection, b: TSelection) => boolean = objectIs,
): TSelection {
  const instRef = useRef<SelectionInst<TSelection>>({
    hasValue: false,
    value: null,
  });
  const memoRef = useRef<SelectorMemo<TSnapshot, TSelection> | null>(null);

  function memoizedSelector(memo: SelectorMemo<TSnapshot, TSelection>, nextSnapshot: TSnapshot): TSelection {
    if (!memo.hasMemo) {
      const nextSelection = memo.selector(nextSnapshot);
      const inst = instRef.current;

      if (inst.hasValue && memo.isEqual(inst.value, nextSelection)) {
        memo.hasMemo = true;
        memo.snapshot = nextSnapshot;
        memo.selection = inst.value;
        return inst.value;
      }

      memo.hasMemo = true;
      memo.snapshot = nextSnapshot;
      memo.selection = nextSelection;
      return nextSelection;
    }

    const prevSnapshot = memo.snapshot as TSnapshot;
    const prevSelection = memo.selection as TSelection;

    if (objectIs(prevSnapshot, nextSnapshot)) {
      return prevSelection;
    }

    const nextSelection = memo.selector(nextSnapshot);

    if (memo.isEqual(prevSelection, nextSelection)) {
      memo.snapshot = nextSnapshot;
      return prevSelection;
    }

    memo.snapshot = nextSnapshot;
    memo.selection = nextSelection;
    return nextSelection;
  }

  function getSelectionSnapshot(): TSelection {
    const memo = syncSelectorMemo(memoRef, getSnapshot, getServerSnapshot, selector, isEqual);
    return memoizedSelector(memo, memo.getSnapshot());
  }

  function getSelectionServerSnapshot(): TSelection {
    const memo = syncSelectorMemo(memoRef, getSnapshot, getServerSnapshot, selector, isEqual);
    return memoizedSelector(memo, memo.getServerSnapshot!());
  }

  const value = useSyncExternalStore(
    subscribe,
    getSelectionSnapshot,
    getServerSnapshot ? getSelectionServerSnapshot : undefined,
  );

  useEffect(() => {
    instRef.current = {
      hasValue: true,
      value,
    };
  }, [value]);

  return value;
}
