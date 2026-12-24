import type { ScopeRef } from '@nop-chaos/flux-core';

/**
 * WI5 dedup (duplicates-baseline 2026-12-24 +3 debt): content no longer
 * mirrors the data package's item-scope adapter. Both containers reach the
 * same runtime channel — the internal `__createItemScope__` extension
 * attached to runtime scopes by `@nop-chaos/flux-runtime`'s state-kernel
 * (WI4/WI5) — so this file collapses to a local option mapping plus one
 * factory call (WI3 thin-shell precedent). No public export for the factory
 * itself.
 */

/** Local option mapping over the runtime internal extension contract. */
export interface ItemScopeCreateOptions {
  segmentKey?: string;
  collectionPath: string;
  itemKey: string;
  index: number;
  record: Record<string, unknown>;
  isolated?: boolean;
  locals?: Record<string, unknown>;
  scopeKey?: string;
  pathSuffix?: string;
  source?: ScopeRef['source'];
  createScope?: (
    payload: Record<string, unknown>,
    options: {
      scopeKey?: string;
      pathSuffix?: string;
      isolate?: boolean;
      source?: ScopeRef['source'];
    },
  ) => ScopeRef;
  disposeScope?: (scopeId: string) => void;
}

export type ItemScopeRef = ScopeRef & {
  readonly options: ItemScopeCreateOptions;
  mergeChangedRoots(roots: Record<string, unknown>): void;
  __releaseItemScope__?: () => void;
  dispose?: () => void;
};

export function createItemScopeOn(
  ownerScope: ScopeRef,
  options: ItemScopeCreateOptions,
): ItemScopeRef {
  const factory = (
    ownerScope as ScopeRef & {
      __createItemScope__?: (o: ItemScopeCreateOptions) => ItemScopeRef;
    }
  ).__createItemScope__;
  if (!factory) {
    throw new Error('[cards:item-scope] owner scope lacks the internal __createItemScope__ extension');
  }
  return factory.call(ownerScope, options);
}
