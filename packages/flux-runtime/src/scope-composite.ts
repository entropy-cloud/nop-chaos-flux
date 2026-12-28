import type { ScopeChange, ScopeRef, ScopeStore } from '@nop-chaos/flux-core';
import { DANGEROUS_KEYS, sanitizeSnapshot } from './scope-sanitize.js';
import { createDefaultChange } from './scope-store.js';

function safeCreate(parent: Record<string, any>): Record<string, any> {
  return Object.create(parent) as Record<string, any>;
}

export function createVisibleViewHelpers(
  parent: ScopeRef | undefined,
  store: ScopeStore<Record<string, any>>,
  isolate?: boolean,
) {
  let lastOwnSnapshotForView: Record<string, any> | undefined;
  let lastParentSnapshotForView: Record<string, any> | undefined;
  let lastVisibleView: Record<string, any> | undefined;

  let lastOwnSnapshotForMat: Record<string, any> | undefined;
  let lastParentSnapshotForMat: Record<string, any> | undefined;
  let lastMaterialized: Record<string, any> | undefined;

  function readVisible(): Record<string, any> {
    const ownSnapshot = store.getSnapshot();

    if (!parent || isolate) {
      return ownSnapshot;
    }

    const parentVisible = parent.readVisible();

    if (
      lastVisibleView &&
      lastOwnSnapshotForView === ownSnapshot &&
      lastParentSnapshotForView === parentVisible
    ) {
      return lastVisibleView;
    }

    lastOwnSnapshotForView = ownSnapshot;
    lastParentSnapshotForView = parentVisible;
    lastVisibleView = sanitizeSnapshot(Object.assign(safeCreate(parentVisible), ownSnapshot));

    return lastVisibleView;
  }

  function materializeVisible(): Record<string, any> {
    const ownSnapshot = store.getSnapshot();

    if (!parent || isolate) {
      return ownSnapshot;
    }

    const parentMat = parent.materializeVisible();

    if (
      lastMaterialized &&
      lastOwnSnapshotForMat === ownSnapshot &&
      lastParentSnapshotForMat === parentMat
    ) {
      return lastMaterialized;
    }

    lastOwnSnapshotForMat = ownSnapshot;
    lastParentSnapshotForMat = parentMat;

    const result: Record<string, any> = {};
    for (const key of Object.keys(parentMat)) {
      if (!DANGEROUS_KEYS.has(key)) {
        result[key] = parentMat[key];
      }
    }
    for (const key of Object.keys(ownSnapshot)) {
      if (!DANGEROUS_KEYS.has(key)) {
        result[key] = ownSnapshot[key];
      }
    }
    lastMaterialized = result;

    return lastMaterialized;
  }

  return { readVisible, materializeVisible };
}

export function createCompositeScopeStore(
  ownStore: ScopeStore<Record<string, any>>,
  parent: ScopeRef,
  readVisible: () => Record<string, any>,
  scopeId: string,
): ScopeStore<Record<string, any>> {
  let lastChange = createDefaultChange(scopeId);
  let disposed = false;
  const activeUnsubscribers = new Set<() => void>();

  function cleanupSubscription(unsubscribe: () => void) {
    if (!activeUnsubscribers.delete(unsubscribe)) {
      return;
    }

    unsubscribe();
  }

  // P12 (plan 2026-09-28-6): a parent change whose paths are ALL shadowed
  // by the child's own root keys cannot alter the composed visible view —
  // the prototype-chain lookup hits the own snapshot first for those
  // subtrees. Skip the readVisible() rebuild and the listener fan-out.
  // Changes without path information keep the safe (always-notify) path.
  const parentChangeFullyShadowed = (change: ScopeChange): boolean => {
    const paths = change?.paths;
    if (!paths || paths.length === 0) {
      return false;
    }
    const ownSnapshot = ownStore.getSnapshot();
    for (const path of paths) {
      const dot = path.indexOf('.');
      const bracket = path.indexOf('[');
      const cut = dot === -1 ? bracket : bracket === -1 ? dot : Math.min(dot, bracket);
      const root = cut === -1 ? path : path.slice(0, cut);
      if (!root || !Object.prototype.hasOwnProperty.call(ownSnapshot, root)) {
        return false;
      }
    }
    return true;
  };

  // Plan 552 (IS-lab-hidden-001/002): lastChange must track the own store
  // EAGERLY — from store creation, not from the first subscriber. Mount-time
  // writes (field default-value pushes, hiddenFieldPolicy clears) fire before
  // later sibling nodes subscribe; with listener-scoped tracking the missed
  // change was never replayed, getLastChange() kept returning the initial
  // wildcard change, and the useSyncExternalStore subscribe-time consistency
  // check saw "no change" — the node latched its first evaluation forever.
  // P1-MA2.1-012: also track parent.store eagerly (same rationale — parent
  // updates occurring before the child gains subscribers must advance
  // lastChange, otherwise the child latches a stale parent value). The
  // subscription is released in dispose() together with the own-store one.
  const trackLastChange = ownStore.subscribe((change) => {
    lastChange = change;
  });
  activeUnsubscribers.add(trackLastChange);

  const trackParentLastChange =
    parent.store?.subscribe((change) => {
      if (!parentChangeFullyShadowed(change)) {
        lastChange = change;
      }
    }) ?? (() => {});
  activeUnsubscribers.add(trackParentLastChange);

  const store: ScopeStore<Record<string, any>> & { dispose?: () => void } = {
    getSnapshot: readVisible,
    getLastChange() {
      return lastChange;
    },
    // FW-10: composite stores interleave independent child/parent revision
    // counters — getLastChange() observes only the LAST of possibly several
    // changes (and descendant adapter channels can commit changes without a
    // revision bump), so the leaf gate is fully disabled here (pre-gate
    // behavior).
    lastChangeTracksWrites: false,
    setSnapshot(next: Record<string, any>, change?: ScopeChange) {
      ownStore.setSnapshot(next, change);
    },
    subscribe(listener) {
      if (disposed) {
        return () => {};
      }

      let lastVisibleForParent: Record<string, any> | undefined;

      const unsubOwn = ownStore.subscribe((change) => {
        lastChange = change;
        lastVisibleForParent = readVisible();
        listener(change);
      });
      const unsubParent =
        parent.store?.subscribe((change) => {
          if (parentChangeFullyShadowed(change)) {
            return;
          }
          const nextVisible = readVisible();
          if (nextVisible === lastVisibleForParent) {
            return;
          }
          lastVisibleForParent = nextVisible;
          lastChange = change;
          listener(change);
        }) ?? (() => {});

      const unsubscribe = () => {
        unsubOwn();
        unsubParent();
      };

      activeUnsubscribers.add(unsubscribe);

      return () => {
        cleanupSubscription(unsubscribe);
      };
    },
    dispose() {
      if (disposed) {
        return;
      }

      disposed = true;

      for (const unsubscribe of Array.from(activeUnsubscribers)) {
        cleanupSubscription(unsubscribe);
      }
    },
  };

  return store;
}
