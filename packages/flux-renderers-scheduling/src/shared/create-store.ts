/**
 * Package-local minimal vanilla store primitive (followups WI4): the same
 * getState/setState/subscribe face the scheduling stores consume, with no
 * external dependency — keeps zustand out of the flux-bundle dist surface.
 */
interface VanillaStore<T extends object> {
  getState(): T;
  setState(partial: Partial<T>): void;
  subscribe(listener: () => void): () => void;
}

export function createStore<T extends object>(initialize: () => T): VanillaStore<T> {
  let state = initialize();
  const listeners = new Set<() => void>();
  return {
    getState: () => state,
    setState(partial: Partial<T>): void {
      const next = { ...state, ...partial };
      if (next === state) return;
      state = next;
      for (const listener of [...listeners]) listener();
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
