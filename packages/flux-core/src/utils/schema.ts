import type { BaseSchema, SchemaInput } from '../types.js';
import type { CompiledNode, CompiledSchema, TemplateNode } from '../types/node-identity.js';
import { isPlainObject } from './object.js';

export function isSchema(value: unknown): value is BaseSchema {
  return isPlainObject(value) && typeof value.type === 'string';
}

export function isSchemaArray(value: unknown): value is BaseSchema[] {
  return Array.isArray(value) && value.every((item) => isSchema(item));
}

export function isSchemaInput(value: unknown): value is SchemaInput {
  return isSchema(value) || isSchemaArray(value);
}

/**
 * The single compiled-product criterion (M2 plan 2026-11-26-mmr-m2): a
 * `CompiledNode` carries a `kind` member in the closed four-kind union.
 */
export function isCompiledNode(input: unknown): input is CompiledNode {
  if (!input || typeof input !== 'object') {
    return false;
  }

  const kind = (input as { kind?: unknown }).kind;

  return kind === 'render' || kind === 'nodes' || kind === 'error' || kind === 'empty';
}

/**
 * Render-node probe. Two legitimate inputs exist: compiled render nodes
 * (`kind: 'render'` — the narrowing of {@link isCompiledNode}) and raw
 * TemplateNode-shaped payloads without a discriminant (hand-assembled
 * template trees reaching normalize/fragment paths — render-nodes
 * `isTemplateNode(input)` and dialog-host-surface). The duck probe remains
 * the semantic contract for the latter (M2 plan, isTemplateNode 重锚裁定).
 */
export function isTemplateNode(input: unknown): input is TemplateNode {
  if (!input || typeof input !== 'object') {
    return false;
  }

  if (isCompiledNode(input)) {
    return (input as CompiledNode).kind === 'render';
  }

  const candidate = input as Partial<TemplateNode>;

  return (
    typeof candidate.templateNodeId === 'number' &&
    typeof candidate.templatePath === 'string' &&
    typeof candidate.type === 'string' &&
    !!candidate.component &&
    !!candidate.schema &&
    !!candidate.regions
  );
}

export function createNodeId(path: string, schema: BaseSchema): string {
  if (schema.id) {
    return schema.id;
  }

  return path.replace(/[^a-zA-Z0-9_.\-:]/g, '_');
}

/**
 * Extract the render roots from a compiled product, mirroring the
 * pre-M2 root shape (single node for `render`, the children array for
 * `nodes` containers, empty for null/error/empty kinds) — the accessor
 * render-nodes and tooling use to consume `compile()` results.
 */
export function extractCompiledRoots(
  schema: CompiledSchema,
): TemplateNode | readonly TemplateNode[] {
  const node = schema.node;
  if (node === null) return [];
  if (node.kind === 'render') return node;
  if (node.kind === 'nodes') {
    return node.children.filter((child): child is TemplateNode => child.kind === 'render');
  }
  return [];
}

/**
 * First render root of a compiled product (`undefined` when there is none) —
 * the `Array.isArray(roots) ? roots[0] : roots` consumer pattern, collapsed.
 */
export function firstCompiledRoot(schema: CompiledSchema): TemplateNode | undefined {
  const node = schema.node;
  if (node === null) return undefined;
  if (node.kind === 'render') return node;
  if (node.kind === 'nodes') {
    return node.children.find((child): child is TemplateNode => child.kind === 'render');
  }
  return undefined;
}
