import type { ScopeRef } from '@nop-chaos/flux-core';

/**
 * WI4: the unified ItemScope implementation lives inside
 * `@nop-chaos/flux-runtime`'s state-kernel module and is reached through the
 * internal `__createItemScope__` extension attached to runtime scopes (design
 * §2.2 attachment mechanism, same channel as WI3's `project()`). This adapter
 * mirrors that internal contract structurally for cross-package callers; there
 * is no public export for the factory itself.
 */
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
  /** Unified eviction: delegate-preserving dispose + unified-cache drop. */
  __releaseItemScope__?: () => void;
  dispose?: () => void;
};

interface ItemScopeHost extends ScopeRef {
  __createItemScope__?: (options: ItemScopeCreateOptions) => ItemScopeRef;
}

export function createItemScopeOn(
  ownerScope: ScopeRef,
  options: ItemScopeCreateOptions,
): ItemScopeRef {
  const factory = (ownerScope as ItemScopeHost).__createItemScope__;
  if (!factory) {
    throw new Error(
      '[item-scope] owner scope lacks the internal __createItemScope__ extension (WI4)',
    );
  }
  return factory.call(ownerScope, options);
}
