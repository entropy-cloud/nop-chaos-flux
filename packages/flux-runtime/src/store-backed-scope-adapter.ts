import type { ScopeChange, ScopeRef, ScopeWriteMeta } from '@nop-chaos/flux-core';
import { getIn } from '@nop-chaos/flux-core';
import { createScopeRef, notifyStoreWriteObservers } from './scope.js';

type ScopeSubscriptionVerdict = 'skip' | 'emit' | 'wildcard-replace-emit';

interface StoreBackedScopeAdapterInput<TSignal> {
  id: string;
  path: string;
  runtimeId?: string;
  parent?: ScopeRef;
  initialData?: Record<string, any>;
  getLastChange: () => ScopeChange;
  setLastChange: (change: ScopeChange) => void;
  getSnapshot: () => Record<string, any>;
  commitSnapshot: (next: Record<string, any>) => void;
  subscribeStore: (listener: () => void) => () => void;
  readSignal: () => TSignal;
  subscriptionGate: (next: TSignal, previous: TSignal) => ScopeSubscriptionVerdict;
  applyUpdate: (path: string, value: unknown) => void;
}

export function createStoreBackedScopeAdapter<TSignal>(
  input: StoreBackedScopeAdapterInput<TSignal>,
): ScopeRef {
  // Same-snapshot change emission (WI5 locals contract): `__notifyLocalsWrite__`
  // re-commits the identical snapshot with an explicit ScopeChange so path
  // subscriptions keep firing on locals-cell writes. The store signal does not
  // move for such commits, so the subscription gate would filter them out —
  // these subscribers are notified directly instead.
  const directListeners = new Set<(change: ScopeChange) => void>();
  return createScopeRef({
    id: input.id,
    path: input.path,
    ...(input.runtimeId !== undefined ? { runtimeId: input.runtimeId } : {}),
    ...(input.parent !== undefined ? { parent: input.parent } : {}),
    ...(input.initialData !== undefined ? { initialData: input.initialData } : {}),
    store: {
      getSnapshot: input.getSnapshot,
      getLastChange: input.getLastChange,
      setSnapshot: (next, change) => {
        const sameSnapshot = next === input.getSnapshot();
        const nextChange: ScopeChange = {
          ...(change ?? {
            paths: ['*'],
            sourceScopeId: input.id,
            kind: 'replace',
          }),
          ...(input.runtimeId !== undefined ? { runtimeId: input.runtimeId } : {}),
        };
        input.setLastChange(nextChange);
        input.commitSnapshot(next);
        const recorded = input.getLastChange();
        if (sameSnapshot) {
          for (const listener of [...directListeners]) {
            listener(recorded);
          }
        }
        notifyStoreWriteObservers(
          input.id,
          recorded.revision ?? 0,
          input.getSnapshot(),
          recorded,
          input.runtimeId,
        );
      },
      subscribe: (listener) => {
        directListeners.add(listener);
        let previous = input.readSignal();

        const unsubscribe = input.subscribeStore(() => {
          const next = input.readSignal();
          const verdict = input.subscriptionGate(next, previous);

          if (verdict === 'skip') {
            return;
          }

          previous = next;
          if (verdict === 'wildcard-replace-emit') {
            input.setLastChange({
              paths: ['*'],
              sourceScopeId: input.id,
              kind: 'replace',
            });
          }
          listener(input.getLastChange());
        });
        return () => {
          directListeners.delete(listener);
          unsubscribe();
        };
      },
    },
    update: (path, value, _scope, meta?: ScopeWriteMeta) => {
      const current = input.getSnapshot();
      const oldValue = path ? getIn(current, path) : current;
      if (Object.is(oldValue, value)) {
        return;
      }
      input.setLastChange({
        paths: [path || '*'],
        sourceScopeId: input.id,
        kind: 'update',
        origin: meta?.origin ?? 'native-edit',
        ...(meta?.execution ? { execution: meta.execution } : {}),
        ...(meta?.pathAttributions ? { pathAttributions: meta.pathAttributions } : {}),
        ...(meta?.lateWrite ? { lateWrite: true } : {}),
        ...(input.runtimeId !== undefined ? { runtimeId: input.runtimeId } : {}),
      });
      input.applyUpdate(path, value);
      const recorded = input.getLastChange();
      notifyStoreWriteObservers(
        input.id,
        recorded.revision ?? 0,
        input.getSnapshot(),
        recorded,
        input.runtimeId,
      );
    },
  });
}
