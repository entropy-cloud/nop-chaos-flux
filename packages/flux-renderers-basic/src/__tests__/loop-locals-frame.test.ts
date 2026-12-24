import { describe, expect, it } from 'vitest';
import {
  applyItemDataToLocalsFrame,
  buildLoopLocalsBaseFrame,
} from '../loop-locals-frame.js';
import { buildSlotBindings, resolveLoopBindings } from '../structural-loop.js';

// WI4 Phase 4 (D-3): the loop/recurse/tabs fragment family keeps its `$slot`
// fragment form (no store). The locals base frame is the kernel ItemScope
// locals shape `{ index, record }`; `$slot.{item,index,key}` stays verbatim
// and the itemData key-skip order is the ERP compatibility surface.

describe('loop locals base frame (WI4 D-3 unification)', () => {
  it('builds the unified { index, record } base frame', () => {
    const item = { id: 'u1' };
    expect(buildLoopLocalsBaseFrame({ item, index: 3 })).toEqual({ index: 3, record: item });
  });

  it('maps item/index/key names over the base frame ($slot.{item,index,key} verbatim)', () => {
    const item = { id: 'u1' };
    expect(
      buildSlotBindings({
        item,
        index: 2,
        itemKey: 'item-key',
        bindings: resolveLoopBindings({ itemName: 'row', indexName: 'rowIndex', keyName: 'rowKey' }),
      }),
    ).toEqual({ row: item, rowIndex: 2, rowKey: 'item-key' });

    expect(
      buildSlotBindings({
        item,
        index: 0,
        itemKey: '0',
        bindings: resolveLoopBindings({}),
      }),
    ).toEqual({ item, index: 0 });
  });

  it('preserves the itemData key-skip order verbatim ($slot → $parent → item/index/key names)', () => {
    const slotBindings = buildSlotBindings({
      item: { id: 'u1' },
      index: 1,
      itemKey: 'k1',
      bindings: resolveLoopBindings({ itemName: 'row', indexName: 'rowIndex', keyName: 'rowKey' }),
      itemData: {
        $slot: 'from-item-data',
        $parent: 'from-item-data',
        row: 'conflict-item',
        rowIndex: 'conflict-index',
        rowKey: 'conflict-key',
        extra: 'value',
      },
    });

    expect(slotBindings).toEqual({
      row: { id: 'u1' },
      rowIndex: 1,
      rowKey: 'k1',
      extra: 'value',
    });
    expect(slotBindings.$slot).toBeUndefined();
    expect(slotBindings.$parent).toBeUndefined();
  });

  it('applies itemData onto an existing locals frame through the shared skip rule', () => {
    const frame: Record<string, unknown> = { item: 'kept', index: 9 };
    applyItemDataToLocalsFrame(frame, {
      bindings: resolveLoopBindings({}),
      itemData: { item: 'skipped', index: 'skipped', other: 1 },
    });
    expect(frame).toEqual({ item: 'kept', index: 9, other: 1 });
  });

  it('inner each shadowing wins over outer bindings (nested each, design §2.3 rule 7)', () => {
    const outer = buildSlotBindings({
      item: { level: 'outer' },
      index: 0,
      itemKey: 'o0',
      bindings: resolveLoopBindings({}),
    });
    const inner = buildSlotBindings({
      item: { level: 'inner' },
      index: 1,
      itemKey: 'i1',
      bindings: resolveLoopBindings({}),
    });
    // The inner frame is a full replacement: same-name keys shadow the outer.
    const merged = { ...outer, ...inner };
    expect(merged.item).toEqual({ level: 'inner' });
    expect(merged.index).toBe(1);
  });
});
