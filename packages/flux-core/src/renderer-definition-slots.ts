/**
 * Slot-declaration consumption chain (M1b, plan
 * 2026-11-23-mmr-m1b-slots-record-migration-plan).
 *
 * Explicit declarations are read `slots → genericSlots` (`slots` and
 * `genericSlots` keys are type-disjoint); unlisted keys fall through to the
 * classification ladder (META_FIELDS → raw → event → DEFAULT_FIELD_RULES →
 * prop). The former migration-window `fields` fallback is deleted with the
 * `fields` member itself (M1b Phase 3).
 */

import type { ValueShape } from './value-shape.js';
import type { RendererDefinition } from './types/renderer-definition-types.js';
import type { Slot, SlotRule } from './types/schema.js';

/** Slot-form declarations of a definition (`slots` then `genericSlots`, declaration order). */
export function resolveDefinitionSlots(definition: RendererDefinition): readonly Slot[] {
  const declared: (Slot | undefined)[] = [
    ...Object.values(definition.slots ?? {}),
    ...Object.values(definition.genericSlots ?? {}),
  ];
  return declared.filter((slot): slot is Slot => slot !== undefined);
}

/**
 * Runtime key lookup into `genericSlots`. The member is keyed by the
 * `GenericSchemaKey` literal union for declaration-time exhaustiveness, so
 * the runtime string lookup widens through this helper.
 */
function lookupGenericSlot(definition: RendererDefinition, key: string): Slot | undefined {
  const generic = definition.genericSlots as Readonly<Partial<Record<string, Slot>>> | undefined;
  return generic?.[key];
}

/**
 * Single-key explicit-declaration lookup (classifyField's explicit level):
 * `slots?.[key] ?? genericSlots?.[key]`.
 */
export function findExplicitFieldRule(
  definition: RendererDefinition,
  key: string,
): SlotRule | undefined {
  const slot = definition.slots?.[key] ?? lookupGenericSlot(definition, key);
  return slot ? slotToRule(slot) : undefined;
}

/**
 * Ordered explicit-declaration view: slot entries normalized to
 * {@link SlotRule}. The pivot `widthMode` same-kind pair merged during the
 * codemod (single slot, the 4-literal union form), so duplicate keys cannot
 * occur here anymore.
 */
export function resolveExplicitFieldRules(definition: RendererDefinition): readonly SlotRule[] {
  return resolveDefinitionSlots(definition).map(slotToRule);
}

function slotToRule(slot: Slot): SlotRule {
  switch (slot.kind) {
    case 'prop':
      return {
        key: slot.key,
        kind: 'prop',
        shape: slot.shape,
        lazyEval: slot.lazyEval,
        compile: slot.compile,
        params: slot.params,
        paramsAmbient: slot.paramsAmbient,
        allowSource: slot.allowSource,
        sourceStateKey: slot.sourceStateKey,
        booleanLike: slot.booleanLike,
      };
    case 'meta':
      return { key: slot.key, kind: 'meta', shape: slot.shape };
    case 'region':
      return {
        key: slot.key,
        kind: 'region',
        regionKey: slot.regionKey,
        regionKeySuffix: slot.regionKeySuffix,
        params: slot.params,
        paramsAmbient: slot.paramsAmbient,
        isolate: slot.isolate,
        valueFallback: slot.valueFallback,
        allowSource: slot.allowSource,
        sourceStateKey: slot.sourceStateKey,
        shape: slot.shape,
      };
    case 'event':
      // Contract metadata (payload/authoring) is read through
      // `resolveDefinitionSlots`, never through the rule form.
      return { key: slot.key, kind: 'event' };
    case 'reaction':
      return { key: slot.key, kind: 'reaction', shape: slot.shape };
    case 'schema-def':
      return {
        key: slot.key,
        kind: 'schema-def',
        shape: slot.shape,
        sourceKey: slot.sourceKey,
        regionKey: slot.regionKey,
        regionKeySuffix: slot.regionKeySuffix,
      };
    case 'raw':
      return { key: slot.key, kind: 'raw', shape: slot.shape };
  }
}

/**
 * Top-level boolean-literal gate (normalization + authored-boolean
 * diagnostic). Fires on an explicit `booleanLike: true` slot signal (the
 * legacy `valueType: 'boolean'` carrier for conflict-migrated union shapes
 * such as form `static`) or a pure `{ kind: 'boolean' }` effective shape
 * (the derived form of every other legacy `valueType: 'boolean'` site).
 *
 * Deliberately NOT a union scan: `shapeContainsBoolean` over union shapes
 * over-fires on plain boolean|string props (dialog/drawer `confirm`) whose
 * legacy declarations carried no `valueType` and were never
 * boolean-normalized. Unions — with or without an object member — stay
 * silent unless the slot explicitly declares `booleanLike`.
 */
export function slotRuleRequiresBooleanLiteral(
  rule: Pick<SlotRule, 'shape' | 'booleanLike'>,
): boolean {
  if (rule.booleanLike) {
    return true;
  }
  return rule.shape?.kind === 'boolean';
}
export function shapeContainsBoolean(shape: ValueShape | undefined): boolean {
  if (!shape) {
    return false;
  }
  if (shape.kind === 'boolean') {
    return true;
  }
  if (shape.kind === 'union') {
    return shape.anyOf.some((variant) => shapeContainsBoolean(variant));
  }
  return false;
}
