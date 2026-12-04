import { describe, expect, it, vi } from 'vitest';
import { createFormStore } from '../form-store.js';
import { collectWriteSpineChangedPaths } from '../form-store-value-diff.js';

/**
 * P1-MA1.2-001 regression: value-path diff/notify must be path-notation
 * insensitive — `setValue('items[0].name', ...)` (setIn/parsePath already
 * accept bracket notation) must notify dot-form subscribers and record
 * canonical dot-form commit paths exactly like the dot-notation write.
 */
describe('bracket-notation write path normalization (P1-MA1.2-001)', () => {
  function makeStore(initial: Record<string, any>) {
    const store = createFormStore(initial);
    const notified = new Set<string>();
    const unsubs: Array<() => void> = [];
    const watch = (path: string) => {
      unsubs.push(
        store.subscribeToPaths([path], () => {
          notified.add(path);
        }),
      );
      return path;
    };
    return { store, notified, watch, cleanup: () => unsubs.forEach((u) => u()) };
  }

  it('bracket write notifies dot-form subscribers identically to the dot write', () => {
    const initial = { items: [{ name: 'a' }, { name: 'b' }] };

    const dot = makeStore(initial);
    dot.watch('items.0.name');
    dot.watch('items.0');
    dot.watch('items');
    dot.watch('items.1.name');
    dot.watch('items.1');

    const bracket = makeStore(initial);
    bracket.watch('items.0.name');
    bracket.watch('items.0');
    bracket.watch('items');
    bracket.watch('items.1.name');
    bracket.watch('items.1');

    dot.store.setValue('items.0.name', 'changed');
    bracket.store.setValue('items[0].name', 'changed');

    expect(dot.notified.size).toBeGreaterThan(0);
    expect(bracket.notified).toEqual(dot.notified);

    dot.cleanup();
    bracket.cleanup();
  });

  it('bracket write matches a bracket-form subscription and vice versa', () => {
    const store = createFormStore({ items: [{ name: 'a' }] });
    const listener = vi.fn();
    const unsubscribe = store.subscribeToPaths(['items[0].name'], listener);

    store.setValue('items.0.name', 'dot-write');
    expect(listener).toHaveBeenCalledTimes(1);

    store.setValue('items[0].name', 'bracket-write');
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
  });

  it('bracket write records canonical dot-form paths in commit capture', () => {
    const store = createFormStore({ items: [{ name: 'a' }] });
    store.startDiagnosticsSession();

    store.setValue('items[0].name', 'changed');

    const snapshot = store.getDiagnosticsSnapshot();
    const lastCommit = snapshot.recentCommits.at(-1);
    expect(lastCommit?.changedPaths.length).toBeGreaterThan(0);
    expect(lastCommit?.changedPaths.some((path) => path.includes('['))).toBe(false);
    // array-element writes record the array spine leaf (existing dot-form
    // semantics) — the point is canonical dot notation, not spine depth
    expect(lastCommit?.changedPaths).toEqual(dotFormCapture(store));

    store.stopDiagnosticsSession();
  });

  it('bracket write of a whole element notifies element and array listeners', () => {
    const store = createFormStore({ items: [{ name: 'a' }] });
    const elementListener = vi.fn();
    const arrayListener = vi.fn();
    const unsubElement = store.subscribeToPaths(['items.0'], elementListener);
    const unsubArray = store.subscribeToPaths(['items'], arrayListener);

    store.setValue('items[0]', { name: 'replaced' });

    expect(elementListener).toHaveBeenCalledTimes(1);
    expect(arrayListener).toHaveBeenCalledTimes(1);

    unsubElement();
    unsubArray();
  });

  it('collectWriteSpineChangedPaths emits dot-form keys for bracket paths', () => {
    const before = { items: [{ name: 'a', keep: 1 }] };
    const after = { items: [{ name: 'b', keep: 1 }] };
    const changed = new Set<string>();

    collectWriteSpineChangedPaths(before, after, 'items[0].name', changed);

    expect(changed.size).toBeGreaterThan(0);
    expect([...changed].some((path) => path.includes('['))).toBe(false);

    const dotChanged = new Set<string>();
    collectWriteSpineChangedPaths(before, after, 'items.0.name', dotChanged);
    expect(changed).toEqual(dotChanged);
  });
});

function dotFormCapture(store: ReturnType<typeof createFormStore>): readonly string[] {
  store.setValue('items.0.name', 'dot-reference');
  return store.getDiagnosticsSnapshot().recentCommits.at(-1)?.changedPaths ?? [];
}
