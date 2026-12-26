import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useWatchSelection } from '../use-watch-selection.js';

interface TestStore<T> {
  subscribe(listener: () => void): () => void;
  getSnapshot(): T;
  setSnapshot(next: T): void;
  notify(): void;
  listenerCount: number;
}

function makeStore<T>(initial: T): TestStore<T> {
  let snapshot = initial;
  const listeners = new Set<() => void>();
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => snapshot,
    setSnapshot(next: T) {
      snapshot = next;
      for (const listener of [...listeners]) listener();
    },
    notify() {
      for (const listener of [...listeners]) listener();
    },
    get listenerCount() {
      return listeners.size;
    },
  };
}

// WI5 regression pins for the watch-bridge hook (useScopeSelector /
// useOwnScopeSelector / NodeRendererResolved / useSurfaceScopeSnapshot migrate
// points). The pins carry the fork's selection semantics onto the native
// `useSyncExternalStore` bridge.
describe('useWatchSelection', () => {
  it('keeps the selection stable and re-renders only on selection change', () => {
    const store = makeStore({ count: 1 });
    const selector = vi.fn((s: { count: number }) => s.count);
    let renderCount = 0;
    const { result } = renderHook(() => {
      renderCount++;
      return useWatchSelection(store.subscribe, store.getSnapshot, selector, Object.is);
    });

    expect(result.current).toBe(1);
    expect(renderCount).toBe(1);

    // Same content, new snapshot: watch-bridge equality pruning keeps the
    // committed selection → zero re-render.
    act(() => store.setSnapshot({ count: 1 }));
    expect(result.current).toBe(1);
    expect(renderCount).toBe(1);

    act(() => store.setSnapshot({ count: 2 }));
    expect(result.current).toBe(2);
    expect(renderCount).toBe(2);
  });

  it('re-runs the selector when the selector identity changes even on an unchanged snapshot', () => {
    const store = makeStore({ items: ['a', 'b'] });
    const { result, rerender } = renderHook(
      ({ pick }: { pick: number }) =>
        useWatchSelection(
          store.subscribe,
          store.getSnapshot,
          (s: { items: string[] }) => s.items.slice(0, pick).join(','),
          Object.is,
        ),
      { initialProps: { pick: 1 } },
    );

    expect(result.current).toBe('a');

    // New selector identity, unchanged snapshot → selector re-runs and the
    // new selection value wins (fork discriminator semantics).
    rerender({ pick: 2 });
    expect(result.current).toBe('a,b');
  });

  it('keeps the committed selection identity when a fresh selector returns an equal value', () => {
    const store = makeStore({ tags: ['x'] });
    const { result, rerender } = renderHook(
      ({ take }: { take: number }) =>
        useWatchSelection(
          store.subscribe,
          store.getSnapshot,
          (s: { tags: string[] }) => ({ value: s.tags.slice(0, take) }),
          (a: { value: string[] }, b: { value: string[] }) => a.value.join('|') === b.value.join('|'),
        ),
      { initialProps: { take: 1 } },
    );

    const first = result.current;
    expect(first.value).toEqual(['x']);

    // Fresh selector identity (new closure), equal content under the
    // equalityFn → committed selection identity preserved (fork inst-pattern).
    rerender({ take: 1 });
    expect(result.current).toBe(first);

    // Still-equal output under the widened selector → committed identity kept.
    rerender({ take: 2 });
    expect(result.current).toBe(first);

    act(() => store.setSnapshot({ tags: ['x', 'y'] }));
    expect(result.current).not.toBe(first);
    expect(result.current.value).toEqual(['x', 'y']);
  });

  it('subscribes once, prunes equal notifications, and unsubscribes on unmount', () => {
    const store = makeStore(1);
    const selector = (n: number) => n;
    const { result, unmount } = renderHook(() =>
      useWatchSelection(store.subscribe, store.getSnapshot, selector, Object.is),
    );

    expect(store.listenerCount).toBe(1);

    act(() => store.setSnapshot(1));
    expect(result.current).toBe(1);

    act(() => store.setSnapshot(2));
    expect(result.current).toBe(2);

    unmount();
    expect(store.listenerCount).toBe(0);
  });

  it('keeps the committed memo when a selector throws, then recovers (revert-on-throw)', () => {
    const store = makeStore({ n: 1 });
    let fail = false;
    const { result, rerender } = renderHook(() =>
      useWatchSelection(
        store.subscribe,
        store.getSnapshot,
        (s: { n: number }) => {
          if (fail) throw new Error('selector boom');
          return s.n;
        },
        Object.is,
      ),
    );

    expect(result.current).toBe(1);
    fail = true;
    expect(() => rerender()).toThrow('selector boom');
    fail = false;
    rerender();
    expect(result.current).toBe(1);
    act(() => store.setSnapshot({ n: 3 }));
    expect(result.current).toBe(3);
  });
});
