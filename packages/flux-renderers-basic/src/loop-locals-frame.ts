import type { StructuralLoopBindings } from '@nop-chaos/flux-core';
import { SLOT_LOCALS_KEY, SLOT_PARENT_KEY } from '@nop-chaos/flux-core';

/**
 * WI4 (D-3): unified locals base frame for the loop/recurse/tabs fragment
 * family. The frame shape is the kernel ItemScope locals base —
 * `{ index, record }` — and the loop's item/index/key name mapping plus the
 * itemData flattening are applied over it. NO store / ItemScope instance is
 * created here: the fragment family keeps its `$slot` fragment form (design
 * §2.2 适用范围矩阵), and the ERP contracts `$slot.{record,index}` (table) and
 * `$slot.{item,index,key}` (loop/recurse/tabs) stay verbatim.
 *
 * The key-skip order in `applyItemDataToLocalsFrame` (`$slot` → `$parent` →
 * itemName → indexName → keyName, conflicts skip) is an ERP compatibility
 * surface and is regression-locked in `structural-loop` tests.
 */

export interface LoopLocalsFrameInput {
  item: unknown;
  index: number;
  itemKey: string;
  bindings: StructuralLoopBindings;
  itemData?: Record<string, unknown>;
}

/** Unified locals base frame (kernel ItemScope locals shape). */
export interface LoopLocalsBaseFrame {
  index: number;
  record: unknown;
}

export function buildLoopLocalsBaseFrame(
  input: Pick<LoopLocalsFrameInput, 'item' | 'index'>,
): LoopLocalsBaseFrame {
  return { index: input.index, record: input.item };
}

/**
 * Flatten `itemData` onto a locals frame, skipping keys that would collide
 * with the slot contract (`$slot` / `$parent`) or the loop's declared
 * item/index/key binding names. Key-skip order is the ERP compatibility
 * surface — keep it verbatim.
 */
export function applyItemDataToLocalsFrame(
  frame: Record<string, unknown>,
  input: Pick<LoopLocalsFrameInput, 'bindings' | 'itemData'>,
): void {
  if (!input.itemData) {
    return;
  }
  for (const [key, value] of Object.entries(input.itemData)) {
    if (
      key === SLOT_LOCALS_KEY ||
      key === SLOT_PARENT_KEY ||
      key === input.bindings.itemName ||
      key === input.bindings.indexName ||
      (input.bindings.keyName && key === input.bindings.keyName)
    ) {
      continue;
    }
    frame[key] = value;
  }
}
