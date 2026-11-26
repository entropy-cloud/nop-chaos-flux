import { describe, expect, it } from 'vitest';
import type { SchemaDefinitionShape } from '../value-shape.js';
import type { SchemaDefRule, SchemaDefRuleKind, SlotKind } from '../types/schema.js';
import { matchesValueShape } from './value-shape-runtime.js';

const dropdownItemShape: SchemaDefinitionShape = {
  kind: 'schema-definition',
  fieldRules: {
    label: 'prop',
    disabled: 'prop',
    destructive: 'prop',
    action: 'event',
    onClick: 'event',
  },
};

describe('schema-definition shape matching', () => {
  it('matches fully static dropdown items with enveloped action fields', () => {
    const items = [
      {
        label: 'Edit',
        action: { action: 'openDialog', args: { title: 'Edit' } },
      },
      {
        label: 'Delete',
        onClick: { action: 'confirm', args: { message: 'Sure?' } },
        destructive: true,
      },
    ];

    expect(matchesValueShape(items, { kind: 'array', item: dropdownItemShape })).toBe(true);
    expect(matchesValueShape(items[0], dropdownItemShape)).toBe(true);
  });

  it('rejects items whose action field is not action-shaped', () => {
    const bad = [{ label: 'Edit', action: { args: { title: 'no action key' } } }];

    expect(matchesValueShape(bad, { kind: 'array', item: dropdownItemShape })).toBe(false);
  });

  it('rejects non-object, non-array values', () => {
    expect(matchesValueShape('edit', dropdownItemShape)).toBe(false);
    expect(matchesValueShape(42, dropdownItemShape)).toBe(false);
  });

  it('passes unknown keys (loose mode) and expression-evaluated value fields', () => {
    expect(
      matchesValueShape(
        [{ label: '${row.label}', icon: 'Pencil', action: { action: 'openDialog' } }],
        { kind: 'array', item: dropdownItemShape },
      ),
    ).toBe(true);
  });

  it('honors required object-form rules', () => {
    const shape: SchemaDefinitionShape = {
      kind: 'schema-definition',
      fieldRules: {
        url: { kind: 'prop', required: true, shape: { kind: 'string' }, nonEmpty: true },
        method: { kind: 'prop' },
      },
    };

    expect(matchesValueShape({ method: 'post' }, shape)).toBe(false);
    expect(matchesValueShape({ url: '/r/entity', method: 'post' }, shape)).toBe(true);
    expect(matchesValueShape({ url: '/r/entity', method: 'post', extra: 1 }, shape)).toBe(true);
  });

  it('matches schema and schema-array fields by container form', () => {
    const shape: SchemaDefinitionShape = {
      kind: 'schema-definition',
      fieldRules: {
        body: 'schema-def',
        actions: 'schema-def',
        onClose: 'action',
      },
    };

    expect(
      matchesValueShape(
        {
          body: { type: 'form', body: [{ type: 'input-text', name: 'x' }] },
          actions: [{ type: 'button', label: 'OK' }],
          onClose: [{ action: 'closeSurface' }],
        },
        shape,
      ),
    ).toBe(true);

    // `schema-def` = schema/schema-array merged: the compile-side container
    // classifier accepts a single record or an array, so both forms match.
    expect(
      matchesValueShape(
        {
          body: { type: 'form' },
          actions: { type: 'button', label: 'OK' },
        },
        shape,
      ),
    ).toBe(true);

    // Scalar values are still rejected (not a schema container).
    expect(
      matchesValueShape(
        {
          body: 42,
        },
        shape,
      ),
    ).toBe(false);
  });

  it('supports actionValue whole-value semantics (single ActionSchema)', () => {
    const actionValueShape: SchemaDefinitionShape = {
      kind: 'schema-definition',
      fieldRules: {},
      actionValue: true,
    };

    expect(
      matchesValueShape({ action: 'ajax', args: { url: '/r/x' } }, actionValueShape),
    ).toBe(true);

    expect(matchesValueShape({ args: { url: '/r/x' } }, actionValueShape)).toBe(false);
    expect(matchesValueShape('/r/x', actionValueShape)).toBe(false);
  });
});

describe('slot kind vocabulary (SlotKind 7 / SchemaDefRuleKind nested)', () => {
  it('covers the top-level 7-kind vocabulary', () => {
    const kinds: SlotKind[] = [
      'prop',
      'meta',
      'region',
      'event',
      'reaction',
      'schema-def',
      'raw',
    ];

    const spec: SlotKind = kinds[0];
    expect(typeof spec).toBe('string');
    expect(kinds.length).toBe(7);
  });

  it('covers the nested 8-kind vocabulary (no meta; literal/action nested-only)', () => {
    const kinds: SchemaDefRuleKind[] = [
      'prop',
      'region',
      'event',
      'reaction',
      'schema-def',
      'raw',
      'literal',
      'action',
    ];

    const spec: SchemaDefRule | SchemaDefRuleKind = kinds[0];
    expect(typeof spec).toBe('string');
    expect(kinds.length).toBe(8);
  });

  it('accepts object-form rules in fieldRules', () => {
    const shape: SchemaDefinitionShape = {
      kind: 'schema-definition',
      fieldRules: {
        url: { kind: 'prop', required: true, shape: { kind: 'string' }, nonEmpty: true },
        data: { kind: 'prop', shape: { kind: 'object', fields: {} } },
      },
    };

    expect(matchesValueShape({ url: '/r/x', data: { a: 1 } }, shape)).toBe(true);
  });

  it('accepts object form rules carrying params/isolate/regionKey', () => {
    const shape: SchemaDefinitionShape = {
      kind: 'schema-definition',
      fieldRules: {
        title: {
          kind: 'region',
          regionKey: 'titleRegionKey',
          params: ['item', 'index', 'key'],
          isolate: false,
        },
        body: {
          kind: 'region',
          regionKey: 'bodyRegionKey',
          regionKeySuffix: 'body',
          params: ['item', 'index', 'key'],
        },
        disabled: 'literal',
      },
    };

    expect(matchesValueShape({ title: 'A', disabled: true }, shape)).toBe(true);
    expect(matchesValueShape({ title: { type: 'text' }, disabled: false }, shape)).toBe(true);
  });

  it('supports region fields (value-or-region merged: either value or schema input)', () => {
    const shape: SchemaDefinitionShape = {
      kind: 'schema-definition',
      fieldRules: {
        searchable: 'region',
      },
    };

    expect(matchesValueShape({ searchable: true }, shape)).toBe(true);
    expect(matchesValueShape({ searchable: { type: 'input-text', name: 'q' } }, shape)).toBe(
      true,
    );
  });
});
