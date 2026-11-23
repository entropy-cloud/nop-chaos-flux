import { 
  isPlainObject,
  isSchemaInput, type FieldCompileContext,
  type RendererDefinition,
  type RendererRegistry,
 } from '@nop-chaos/flux-core';
import { createLazyRendererComponent , bindComponent} from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import { installBindings } from '@nop-chaos/flux-react';
import type { ActionIntent } from '@nop-chaos/flow-designer-core';
import { designerHostContract } from './designer-manifest.js';
import {
  DesignerCanvasRenderer,
  DesignerPageRenderer,
  DesignerPaletteRenderer,
} from './designer-page.js';
import { DesignerFieldRenderer } from './designer-field.js';
import { DesignerNodeCardRenderer } from './designer-node-card.js';
import { DesignerEdgeRowRenderer } from './designer-edge-row.js';
import type {
  DesignerCanvasSchema,
  DesignerEdgeRowSchema,
  DesignerFieldSchema,
  DesignerNodeCardSchema,
  DesignerPageSchema,
  DesignerPaletteSchema,
} from './schemas.js';

const useEagerRenderersInTests =
  (globalThis as { process?: { env?: { VITEST?: string } } }).process?.env?.VITEST === 'true';

const LazyDesignerPageRenderer = useEagerRenderersInTests
  ? DesignerPageRenderer
  : createLazyRendererComponent<DesignerPageSchema>(
      () => import('./designer-page.js').then((m) => m.DesignerPageRenderer),
    );
const LazyDesignerCanvasRenderer = useEagerRenderersInTests
  ? DesignerCanvasRenderer
  : createLazyRendererComponent<DesignerCanvasSchema>(
      () => import('./designer-page.js').then((m) => m.DesignerCanvasRenderer),
    );
const LazyDesignerPaletteRenderer = useEagerRenderersInTests
  ? DesignerPaletteRenderer
  : createLazyRendererComponent<DesignerPaletteSchema>(
      () => import('./designer-page.js').then((m) => m.DesignerPaletteRenderer),
    );
const LazyDesignerFieldRenderer = useEagerRenderersInTests
  ? DesignerFieldRenderer
  : createLazyRendererComponent<DesignerFieldSchema>(
      () => import('./designer-field.js').then((m) => m.DesignerFieldRenderer),
    );
const LazyDesignerNodeCardRenderer = useEagerRenderersInTests
  ? DesignerNodeCardRenderer
  : createLazyRendererComponent<DesignerNodeCardSchema>(
      () => import('./designer-node-card.js').then((m) => m.DesignerNodeCardRenderer),
    );
const LazyDesignerEdgeRowRenderer = useEagerRenderersInTests
  ? DesignerEdgeRowRenderer
  : createLazyRendererComponent<DesignerEdgeRowSchema>(
      () => import('./designer-edge-row.js').then((m) => m.DesignerEdgeRowRenderer),
    );

function compileDesignerConfig(value: unknown, context: FieldCompileContext): unknown {
  const normalizeBooleanLikeCandidate = (candidate: unknown): boolean | undefined =>
    typeof candidate === 'boolean' ? candidate : undefined;
  const isToolbarRuntimeField = (path: string) =>
    /\.toolbar\.items\.\d+\.(text|body|level|disabled|active|visible)$/.test(path);

  if (!isPlainObject(value) && context.sourcePath.endsWith('.config')) {
    return context.compileValue(value);
  }

  if (Array.isArray(value)) {
    return value.map((item, index) =>
      compileDesignerConfig(item, { ...context, sourcePath: `${context.sourcePath}.${index}` }),
    );
  }

  if (!isPlainObject(value)) {
    return context.compileValue(value);
  }

  const record = value as Record<string, unknown>;
  const result: Record<string, unknown> = {};

  for (const [key, child] of Object.entries(record)) {
    const childPath = `${context.sourcePath}.${key}`;

    if (isToolbarRuntimeField(childPath)) {
      result[key] = child;
      continue;
    }

    if (
      isSchemaInput(child) &&
      (key === 'body' || key === 'quickActions' || (key === 'inspector' && context.sourcePath.endsWith('.inspector')))
    ) {
      result[key] = context.compileSchema(child, {
        basePath: childPath,
        parentPath: context.sourcePath,
      });
      continue;
    }

    if (key === 'disabled' || key === 'active' || key === 'visible') {
      result[key] = context.compileValue(child, childPath, {
        transform: normalizeBooleanLikeCandidate,
      });
    } else {
      result[key] = compileDesignerConfig(child, {
        ...context,
        sourcePath: childPath,
      });
    }
  }

  return result;
}

function validateDesignerToolbarIntent(value: unknown): value is ActionIntent {
  return (
    value === 'neutral' ||
    value === 'primary' ||
    value === 'danger' ||
    value === 'warning' ||
    value === 'success' ||
    value === 'info'
  );
}

function validateDesignerConfigToolbar(context: import('@nop-chaos/flux-core').RendererSchemaValidationContext) {
  if (context.schema.type !== 'designer-page') {
    return;
  }

  const config = (context.schema as { config?: unknown }).config;
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    return;
  }

  const toolbar = (config as { toolbar?: { items?: unknown } }).toolbar;
  if (!toolbar || !Array.isArray(toolbar.items)) {
    return;
  }

  toolbar.items.forEach((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return;
    }

    const button = item as { type?: unknown; intent?: unknown };
    for (const key of ['disabled', 'active', 'visible'] as const) {
      const value = (item as Record<string, unknown>)[key];
      if (value === undefined || typeof value === 'boolean') {
        continue;
      }
      if (typeof value === 'string' && value.trim().startsWith('${') && value.trim().endsWith('}')) {
        continue;
      }

      context.emit({
        code: 'invalid-property-value',
        path: `/config/toolbar/items/${index}/${key}`,
        message: `Invalid boolean value for Flow Designer toolbar item "${key}". Use a boolean literal or a \${expr} expression.`,
      });
    }

    if (button.type !== 'button' || button.intent === undefined) {
      return;
    }

    if (!validateDesignerToolbarIntent(button.intent)) {
      context.emit({
        code: 'invalid-property-value',
        path: `/config/toolbar/items/${index}/intent`,
        message:
          'Invalid value for property "intent" on Flow Designer toolbar button. Expected neutral | primary | danger | warning | success | info.',
      });
    }
  });
}

function validateDesignerPageDocumentPrerequisite(
  context: import('@nop-chaos/flux-core').RendererSchemaValidationContext,
) {
  if (context.schema.type !== 'designer-page') {
    return;
  }

  const schema = context.schema as {
    config?: { documentMode?: unknown };
    document?: unknown;
    treeDocument?: unknown;
  };
  const documentMode = schema.config?.documentMode;

  if (documentMode === 'tree') {
    if (schema.treeDocument !== undefined) {
      return;
    }

    context.emit({
      code: 'missing-required-field',
      path: '/treeDocument',
      message: 'designer-page in tree mode requires treeDocument.',
    });
    return;
  }

  if (schema.document !== undefined) {
    return;
  }

  context.emit({
    code: 'missing-required-field',
    path: '/document',
    message: 'designer-page in graph mode requires document.',
  });
}

function validateDesignerPageSchema(context: import('@nop-chaos/flux-core').RendererSchemaValidationContext) {
  validateDesignerConfigToolbar(context);
  validateDesignerPageDocumentPrerequisite(context);
}

export const flowDesignerRendererBindings: RendererBinding[] = [  bindComponent({unknownPropPolicy: 'closed',
    
    type: 'designer-page',
        displayName: 'Designer Page',
    sourcePackage: '@nop-chaos/flow-designer-renderers',
    rendererClass: 'domain-host-renderer',
    rendererTraits: ['workbench-shell', 'builder-facing'],
    schemaValidator: validateDesignerPageSchema,
    fields: [
      { key: 'title', kind: 'region', valueFallback: true, regionKey: 'title' },
      {
        key: 'statusPath',
        kind: 'prop',
        contract: {
          shape: { kind: 'string' },
          displayName: 'Status Path',
          description: 'Publishes designer host summary outside the host boundary.',
          editorType: 'path',
        },
      },
      {
        key: 'document',
        kind: 'prop',
        contract: {
          shape: { kind: 'object', fields: {} },
          displayName: 'Document',
          description: 'Initial designer graph document. Required unless config.documentMode is tree.',
          editorType: 'object',
        },
      },
      {
        key: 'treeDocument',
        kind: 'prop',
        contract: {
          shape: { kind: 'object', fields: {} },
          displayName: 'Tree Document',
          description: 'Initial designer tree document for tree mode. Required when config.documentMode is tree.',
          editorType: 'object',
        },
      },
      {
        key: 'treeDocumentEpoch',
        kind: 'prop',
        contract: {
          shape: { kind: 'number' },
          displayName: 'Tree Document Epoch',
          description: 'Monotonically increasing host epoch that authorizes tree document replacement.',
          editorType: 'number',
        },
      },
      {
        key: 'treeDocumentAckSessionId',
        kind: 'prop',
        contract: {
          shape: { kind: 'string' },
          displayName: 'Tree Document Ack Session',
          description: 'Host acknowledgement session id for the pending tree writeback head.',
          editorType: 'string',
        },
      },
      {
        key: 'treeDocumentAckDispatchId',
        kind: 'prop',
        contract: {
          shape: { kind: 'number' },
          displayName: 'Tree Document Ack Dispatch',
          description: 'Host acknowledgement dispatch id for the pending tree writeback head.',
          editorType: 'number',
        },
      },
      {
        key: 'treeDocumentChangeAction',
        kind: 'prop',
        contract: {
          shape: { kind: 'object', fields: {} },
          displayName: 'Tree Document Change Action',
          description: 'Single-root action dispatched for every committed tree change with treeDocument bindings.',
          editorType: 'action',
        },
      },
      {
        key: 'config',
        kind: 'prop',
        compile: compileDesignerConfig,
        contract: {
          shape: { kind: 'object', fields: {} },
          displayName: 'Config',
          description: 'Designer host configuration.',
          editorType: 'designer-config',
          required: true,
        },
      },
      { key: 'toolbar', kind: 'region', regionKey: 'toolbar' },
      { key: 'inspector', kind: 'region', regionKey: 'inspector' },
      { key: 'dialogs', kind: 'region', regionKey: 'dialogs' },
      {
        key: 'title',
        kind: 'prop',
        contract: {
          shape: { kind: 'unknown' },
          displayName: 'Title',
          description: 'Optional designer page title content rendered above the workbench toolbar.',
          editorType: 'slot',
        },
      },
    ],
    actionScopePolicy: 'new',
    hostContract: designerHostContract,
  }, LazyDesignerPageRenderer),
  bindComponent({
    type: 'designer-field',
        fields: [
      { key: 'label', kind: 'region', valueFallback: true, regionKey: 'label' },
      { key: 'name', kind: 'prop' },
      { key: 'fieldType', kind: 'prop' },
      { key: 'options', kind: 'prop' },
    ],
  }, LazyDesignerFieldRenderer),
  bindComponent({
    type: 'designer-canvas',
        fields: [],
  }, LazyDesignerCanvasRenderer),
  bindComponent({
    type: 'designer-palette',
        fields: [],
  }, LazyDesignerPaletteRenderer),
  bindComponent({
    type: 'designer-node-card',
        fields: [{ key: 'nodeId', kind: 'prop' }],
  }, LazyDesignerNodeCardRenderer),
  bindComponent({
    type: 'designer-edge-row',
        fields: [{ key: 'edgeId', kind: 'prop' }],
  }, LazyDesignerEdgeRowRenderer),
];

export const flowDesignerRendererDefinitions: RendererDefinition[] = flowDesignerRendererBindings.map((binding) => binding.definition);

export function registerFlowDesignerRenderers(registry: RendererRegistry) {
  return installBindings(registry, flowDesignerRendererBindings);
}

export function extendFlowDesignerRegistry(baseRegistry: RendererRegistry): RendererRegistry {
  return registerFlowDesignerRenderers(baseRegistry);
}

/**
 * @deprecated Use `extendFlowDesignerRegistry()` for register/extend semantics.
 */
export function createFlowDesignerRegistry(baseRegistry: RendererRegistry): RendererRegistry {
  return extendFlowDesignerRegistry(baseRegistry);
}
