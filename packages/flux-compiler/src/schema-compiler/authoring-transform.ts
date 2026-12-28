import type {
  BaseSchema,
  RendererDefinition,
  RendererPlugin,
  RendererRegistry,
  SchemaInput,
} from '@nop-chaos/flux-core';
import { isSchemaInput } from '@nop-chaos/flux-core';
import { schemaPathToJsonPointer, type SchemaCompilerDiagnosticsContext } from './diagnostics.js';
import { classifyField } from './fields.js';
import { applyWrapComponentPlugins } from './shape-validation.js';

export function applyRendererAuthoringTransform(
  schema: BaseSchema,
  renderer: RendererDefinition,
  path: string,
  diagnostics: SchemaCompilerDiagnosticsContext,
  schemaUrl?: string,
): BaseSchema {
  if (!renderer.authoringTransform) {
    return schema;
  }

  return renderer.authoringTransform({
    schema,
    path,
    schemaUrl,
    emit(issue) {
      diagnostics.emit({
        ...issue,
        path: issue.path ?? schemaPathToJsonPointer(path),
        source: issue.source ?? 'renderer',
      });
    },
  });
}

export function canonicalizeSchemaInput(
  schema: SchemaInput,
  options: {
    basePath: string;
    schemaUrl?: string;
    registry: RendererRegistry;
    plugins?: RendererPlugin[];
    maxDepth: number;
  },
  diagnostics: SchemaCompilerDiagnosticsContext,
  depth = 0,
  nodeOrigin?: Map<object, object>,
): SchemaInput {
  if (depth > options.maxDepth) {
    return schema;
  }

  if (Array.isArray(schema)) {
    const canonicalArray = schema.map(
      (item, index) =>
        canonicalizeSchemaInput(
          item,
          {
            ...options,
            basePath: `${options.basePath}[${index}]`,
          },
          diagnostics,
          depth + 1,
          nodeOrigin,
        ) as BaseSchema,
    );
    nodeOrigin?.set(canonicalArray, schema);
    return canonicalArray;
  }

  const renderer = options.registry.get(schema.type);

  if (!renderer) {
    return schema;
  }

  const wrappedRenderer = applyWrapComponentPlugins(renderer, options.plugins);
  const canonicalNode = applyRendererAuthoringTransform(
    schema,
    wrappedRenderer,
    options.basePath,
    diagnostics,
    options.schemaUrl,
  );
  const nextNode: Record<string, unknown> = { ...canonicalNode };

  for (const key of Object.keys(canonicalNode)) {
    const rule = classifyField(wrappedRenderer, key);
    const value = canonicalNode[key];

    // Merged region gate (M1a: value-or-region folded into `region`): the
    // canonicalizer recurses only for schema-input values, mirroring the
    // compile-side gate (plain values stay as-is for the prop fallback).
    if (rule.kind === 'region' && isSchemaInput(value)) {
      nextNode[key] = canonicalizeSchemaInput(
        value,
        {
          ...options,
          basePath: `${options.basePath}.${rule.regionKey ?? key}`,
        },
        diagnostics,
        depth + 1,
        nodeOrigin,
      );
    }
  }

  nodeOrigin?.set(nextNode, schema);
  return nextNode as BaseSchema;
}
