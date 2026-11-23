/**
 * Value Shape Language
 *
 * The structural shape language used by manifest field/method declarations,
 * renderer prop/event contracts, and capability arg/result contracts.
 * Compiler/tooling shapes, not author-visible Flux primitives.
 *
 * See: docs/architecture/capability-projection-manifest.md
 */

import type { SchemaDefRule, SchemaDefRuleKind } from './types/schema.js';

export type ValueShapeKind =
  | 'string'
  | 'number'
  | 'boolean'
  | 'null'
  | 'object'
  | 'record'
  | 'array'
  | 'union'
  | 'literal'
  | 'schema-definition'
  | 'unknown';

export interface ValueShapeBase {
  kind: ValueShapeKind;
  description?: string;
}

export interface StringShape extends ValueShapeBase {
  kind: 'string';
}

export interface NumberShape extends ValueShapeBase {
  kind: 'number';
}

export interface BooleanShape extends ValueShapeBase {
  kind: 'boolean';
}

export interface NullShape extends ValueShapeBase {
  kind: 'null';
}

export interface ObjectShape extends ValueShapeBase {
  kind: 'object';
  fields: Readonly<Record<string, ValueShape>>;
  optional?: readonly string[];
  unknownKeys?: 'allow' | 'reject';
}

export interface RecordShape extends ValueShapeBase {
  kind: 'record';
  value: ValueShape;
}

export interface ArrayShape extends ValueShapeBase {
  kind: 'array';
  item: ValueShape;
}

export interface UnionShape extends ValueShapeBase {
  kind: 'union';
  anyOf: readonly ValueShape[];
}

export interface LiteralShape extends ValueShapeBase {
  kind: 'literal';
  value: string | number | boolean | null;
}

export interface UnknownShape extends ValueShapeBase {
  kind: 'unknown';
}

/**
 * Inlined nested schema definition shape.
 *
 * Declares the field classification for a nested structure embedded in a
 * renderer prop (dropdown items, select searchSource, crud quickSaveAction,
 * built-in action args, ...). The container form (array.item / record.value /
 * object.fields) decides which element the definition applies to.
 *
 * - `fieldRules` maps keys to the nested {@link import('./types/schema.js').SchemaDefRuleKind}
 *   vocabulary — string shorthand (kind name) or the full
 *   {@link import('./types/schema.js').SchemaDefRule} object form carrying
 *   `params`/`isolate`/`regionKey` (and validation constraints).
 * - `actionValue: true` marks the whole prop value as a single ActionSchema
 *   that must be preserved as a template (not expression-evaluated).
 *
 * @see docs/architecture/nested-schema-field-classification.md §3.3
 */
export interface SchemaDefinitionShape extends ValueShapeBase {
  kind: 'schema-definition';
  fieldRules: Readonly<Record<string, SchemaDefRule | SchemaDefRuleKind>>;
  actionValue?: true;
}

export type ValueShape =
  | StringShape
  | NumberShape
  | BooleanShape
  | NullShape
  | ObjectShape
  | RecordShape
  | ArrayShape
  | UnionShape
  | LiteralShape
  | SchemaDefinitionShape
  | UnknownShape;
