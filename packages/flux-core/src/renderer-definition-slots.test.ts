import { describe, expect, it } from 'vitest';
import {
  findExplicitFieldRule,
  resolveDefinitionSlots,
  resolveExplicitFieldRules,
  shapeContainsBoolean,
  slotRuleRequiresBooleanLiteral,
} from './renderer-definition-slots.js';
import type { RendererDefinition } from './index.js';

function makeRenderer(definition: Record<string, unknown>): RendererDefinition {
  return definition as unknown as RendererDefinition;
}

const regionSlot = { key: 'body', kind: 'region', regionKey: 'body' } as const;
const propSlot = {
  key: 'level',
  kind: 'prop',
  shape: { kind: 'number' },
  authoring: { displayName: 'Slot Level' },
} as const;
const genericMetaSlot = {
  key: 'disabled',
  kind: 'meta',
  shape: { kind: 'boolean' },
  authoring: { displayName: 'Disabled' },
} as const;

describe('resolveDefinitionSlots', () => {
  it('concatenates slots and genericSlots in declaration order', () => {
    const renderer = makeRenderer({
      type: 'slots-probe',
      slots: { body: regionSlot, level: propSlot },
      genericSlots: { disabled: genericMetaSlot },
    });

    expect(resolveDefinitionSlots(renderer)).toEqual([regionSlot, propSlot, genericMetaSlot]);
  });

  it('returns an empty array when neither record is declared', () => {
    expect(resolveDefinitionSlots(makeRenderer({ type: 'bare' }))).toEqual([]);
  });
});

describe('findExplicitFieldRule (slots → genericSlots)', () => {
  it('reads slots first', () => {
    const renderer = makeRenderer({
      type: 'slots-only',
      slots: { level: propSlot },
    });

    expect(findExplicitFieldRule(renderer, 'level')).toMatchObject({
      key: 'level',
      kind: 'prop',
      shape: { kind: 'number' },
    });
  });

  it('reads genericSlots second', () => {
    const renderer = makeRenderer({
      type: 'ladder',
      genericSlots: { disabled: genericMetaSlot },
    });

    expect(findExplicitFieldRule(renderer, 'disabled')?.kind).toBe('meta');
    expect(findExplicitFieldRule(renderer, 'nowhere')).toBeUndefined();
  });

  it('returns undefined for definitions without explicit declarations', () => {
    expect(findExplicitFieldRule(makeRenderer({ type: 'bare' }), 'body')).toBeUndefined();
  });
});

describe('resolveExplicitFieldRules', () => {
  it('returns an empty array when no slots are declared', () => {
    expect(resolveExplicitFieldRules(makeRenderer({ type: 'bare' }))).toEqual([]);
  });

  it('normalizes slot entries in slots-then-genericSlots order', () => {
    const renderer = makeRenderer({
      type: 'hybrid',
      slots: { level: propSlot },
      genericSlots: { disabled: genericMetaSlot },
    });

    const rules = resolveExplicitFieldRules(renderer);
    expect(rules.map((rule) => rule.key)).toEqual(['level', 'disabled']);
    expect(rules[0]).toMatchObject({ key: 'level', kind: 'prop', shape: { kind: 'number' } });
  });

  it('normalizes every slot kind without losing compile-relevant members', () => {
    const renderer = makeRenderer({
      type: 'kinds',
      slots: {
        lazy: { key: 'lazy', kind: 'prop', shape: { kind: 'unknown' }, lazyEval: true, params: ['item'] },
        meta: { key: 'title', kind: 'meta' },
        region: { key: 'body', kind: 'region', regionKey: 'body', valueFallback: true },
        event: { key: 'onClick', kind: 'event', payload: { kind: 'unknown' } },
        reaction: { key: 'loadAction', kind: 'reaction' },
        schemaDef: { key: 'columns', kind: 'schema-def', shape: { kind: 'unknown' }, sourceKey: 'schema' },
        raw: { key: 'events', kind: 'raw' },
      },
    });

    expect(resolveExplicitFieldRules(renderer)).toEqual([
      { key: 'lazy', kind: 'prop', shape: { kind: 'unknown' }, lazyEval: true, params: ['item'] },
      { key: 'title', kind: 'meta' },
      { key: 'body', kind: 'region', regionKey: 'body', valueFallback: true },
      { key: 'onClick', kind: 'event' },
      { key: 'loadAction', kind: 'reaction' },
      { key: 'columns', kind: 'schema-def', shape: { kind: 'unknown' }, sourceKey: 'schema' },
      { key: 'events', kind: 'raw' },
    ]);
  });
});

describe('shapeContainsBoolean (helper)', () => {
  it('detects booleans through unions', () => {
    expect(shapeContainsBoolean({ kind: 'boolean' })).toBe(true);
    expect(shapeContainsBoolean({ kind: 'union', anyOf: [{ kind: 'boolean' }, { kind: 'string' }] })).toBe(true);
    expect(shapeContainsBoolean({ kind: 'union', anyOf: [{ kind: 'string' }, { kind: 'number' }] })).toBe(false);
    expect(shapeContainsBoolean({ kind: 'string' })).toBe(false);
    expect(shapeContainsBoolean(undefined)).toBe(false);
  });
});

describe('slotRuleRequiresBooleanLiteral (top-level boolean gate)', () => {
  it('fires on the explicit booleanLike marker and pure boolean shapes only', () => {
    const booleanStringUnion = { kind: 'union' as const, anyOf: [{ kind: 'boolean' as const }, { kind: 'string' as const }] };
    expect(slotRuleRequiresBooleanLiteral({ booleanLike: true, shape: booleanStringUnion })).toBe(true);
    expect(slotRuleRequiresBooleanLiteral({ shape: { kind: 'boolean' } })).toBe(true);
    // 非标记 union 一律静默（含 boolean 成员也不触发）——dialog confirm 判别位。
    expect(slotRuleRequiresBooleanLiteral({ shape: booleanStringUnion })).toBe(false);
    expect(slotRuleRequiresBooleanLiteral({ shape: { kind: 'union', anyOf: [{ kind: 'boolean' }, { kind: 'object', fields: {} }] } })).toBe(false);
    expect(slotRuleRequiresBooleanLiteral({ shape: { kind: 'string' } })).toBe(false);
    expect(slotRuleRequiresBooleanLiteral({})).toBe(false);
  });
});
