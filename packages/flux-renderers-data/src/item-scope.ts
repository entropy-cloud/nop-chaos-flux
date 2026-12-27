import type { ScopeRef } from '@nop-chaos/flux-core';
import { SLOT_LOCALS_KEY } from '@nop-chaos/flux-core';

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

/** WI5: internal locals-registration channel (runtime scopes attach it). */
export interface LocalsHost extends ScopeRef {
  __registerLocals__?: (locals: Record<string, unknown>) => void;
  /** §2.3 rule 2: register a writable LocalCell-backed locals root. */
  __registerLocalsCell__?: (root: string, initial?: Record<string, unknown>) => void;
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

/**
 * WI5 (D-1a reroute): read the row's `$slot` frame through the locals channel
 * (`get('$slot')`) instead of spreading it out of `readOwn()`/`readVisible()`
 * snapshots — the payload no longer embeds `$slot`, so snapshot spreads would
 * silently drop it (index loss).
 */
export function readRowSlotFrame(scope: ScopeRef): Record<string, unknown> {
  const frame = scope.get(SLOT_LOCALS_KEY);
  return frame !== null && typeof frame === 'object'
    ? { ...(frame as Record<string, unknown>) }
    : {};
}

export function commitRowRecord(
  rowScope: ScopeRef,
  committedRecord: Record<string, unknown>,
  slotFrame: Record<string, unknown> | undefined,
): void {
  const record = committedRecord;
  const slot = { ...(slotFrame ?? {}), record, index: (slotFrame?.index as number | undefined) ?? 0 };
  const merger = rowScope as ScopeRef & {
    mergeChangedRoots?: (roots: Record<string, unknown>) => void;
  };
  if (typeof merger.mergeChangedRoots === 'function') {
    // WI5: frame + business roots move together through the ItemScope
    // changed-roots merge (the `$slot` frame rides the locals channel).
    merger.mergeChangedRoots({ ...record, [SLOT_LOCALS_KEY]: slot });
    return;
  }
  rowScope.merge(record);
}
