import { useEffect, useMemo, useState } from 'react';
import type { RendererHelpers } from '@nop-chaos/flux-core';
import { SLOT_LOCALS_KEY } from '@nop-chaos/flux-core';
import { useRenderScope } from '@nop-chaos/flux-react';
import { createItemScopeOn, type ItemScopeRef } from './item-scope.js';

/**
 * WI4: unified item-scope wiring shared by the item containers (list/cards) —
 * keyed create → cache-hit synchronous record sync → changed-roots merge
 * effect → unified release/dispose effect. Container-specific extras (rowRef,
 * option-row state, reorder handle) stay with each component; region rendering
 * stays in each component.
 */
export function useItemScopeBinding(
  helpers: Pick<RendererHelpers, 'createScope' | 'disposeScope'>,
  item: unknown,
  index: number,
  itemKey: string,
): ItemScopeRef {
  const ownerScope = useRenderScope();
  const itemRecord = useMemo(() => ({ item, index }), [item, index]);
  const [itemScope] = useState<ItemScopeRef>(() => {
    const scope = createItemScopeOn(ownerScope, {
      collectionPath: 'items',
      itemKey,
      index,
      record: itemRecord,
      createScope: helpers.createScope,
      disposeScope: helpers.disposeScope,
    });
    // Cache-hit with a moved/changed item: sync synchronously so the first
    // paint already sees the current record (fresh creations carry it).
    if (scope.options.record !== itemRecord) {
      scope.mergeChangedRoots({
        ...itemRecord,
        [SLOT_LOCALS_KEY]: { record: itemRecord, index },
      });
    }
    return scope;
  });

  useEffect(() => {
    itemScope.mergeChangedRoots({
      ...itemRecord,
      [SLOT_LOCALS_KEY]: { record: itemRecord, index },
    });
  }, [itemScope, itemRecord, index]);

  useEffect(() => {
    return () => {
      if (itemScope.__releaseItemScope__) {
        itemScope.__releaseItemScope__();
        return;
      }
      helpers.disposeScope(itemScope.id);
    };
  }, [helpers, itemScope]);

  return itemScope;
}
