import type {
  BaseSchema,
  FieldCompileContext,
  RendererDefinition,
  RendererRegistry,
  RendererSchemaValidationContext,
  Slot,
  SlotKey,
} from '@nop-chaos/flux-core';
import type { RendererAuthoringTransformContext } from '@nop-chaos/flux-core';
import {} from '@nop-chaos/flux-core';
import { createLazyRendererComponent, bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import { installBindings } from '@nop-chaos/flux-react';
import { reportDesignerHostContract } from './report-designer-manifest.js';
import type {
  ReportDesignerPageSchemaInput,
  ReportDesignerPageSchema,
  ReportInspectorShellSchema,
} from './types.js';
import type { ReportDesignerConfig } from '@nop-chaos/report-designer-core';
import type {
  ReportFieldPanelSchema,
  ReportInspectorSchema,
  ReportToolbarSchema,
} from './schemas.js';
import { ReportFieldPanelRenderer } from './field-panel-renderer.js';
import { ReportInspectorShellRenderer } from './inspector-shell-renderer.js';
import { ReportDesignerPageRenderer } from './page-renderer.js';
import { ReportInspectorRenderer } from './report-designer-inspector.js';
import { ReportToolbarRenderer } from './report-designer-toolbar.js';
export { defineReportDesignerPageSchema } from './types.js';

function authoringTransformReportDesignerPage(
  context: RendererAuthoringTransformContext<BaseSchema>,
): BaseSchema {
  const next = { ...context.schema } as BaseSchema & {
    config?: ReportDesignerConfig;
    designer?: ReportDesignerConfig;
  };
  if (next.config === undefined && next.designer !== undefined) {
    next.config = next.designer;
    delete next.designer;
  }
  return next;
}

const useEagerRenderersInTests =
  (globalThis as { process?: { env?: { VITEST?: string } } }).process?.env?.VITEST === 'true';

const LazyReportFieldPanelRenderer = useEagerRenderersInTests
  ? ReportFieldPanelRenderer
  : createLazyRendererComponent<ReportFieldPanelSchema>(() =>
      import('./field-panel-renderer.js').then((m) => m.ReportFieldPanelRenderer),
    );
const LazyReportInspectorShellRenderer = useEagerRenderersInTests
  ? ReportInspectorShellRenderer
  : createLazyRendererComponent<ReportInspectorShellSchema>(() =>
      import('./inspector-shell-renderer.js').then((m) => m.ReportInspectorShellRenderer),
    );
const LazyReportDesignerPageRenderer = useEagerRenderersInTests
  ? ReportDesignerPageRenderer
  : createLazyRendererComponent<ReportDesignerPageSchema>(() =>
      import('./page-renderer.js').then((m) => m.ReportDesignerPageRenderer),
    );
const LazyReportInspectorRenderer = useEagerRenderersInTests
  ? ReportInspectorRenderer
  : createLazyRendererComponent<ReportInspectorSchema>(() =>
      import('./report-designer-inspector.js').then((m) => m.ReportInspectorRenderer),
    );
const LazyReportToolbarRenderer = useEagerRenderersInTests
  ? ReportToolbarRenderer
  : createLazyRendererComponent<ReportToolbarSchema>(() =>
      import('./report-designer-toolbar.js').then((m) => m.ReportToolbarRenderer),
    );

const actionIntentShape = {
  kind: 'union' as const,
  anyOf: [
    { kind: 'literal' as const, value: 'neutral' },
    { kind: 'literal' as const, value: 'primary' },
    { kind: 'literal' as const, value: 'danger' },
    { kind: 'literal' as const, value: 'warning' },
    { kind: 'literal' as const, value: 'success' },
    { kind: 'literal' as const, value: 'info' },
  ],
};

const reportDesignerConfigShape = {
  kind: 'object' as const,
  fields: {
    kind: { kind: 'string' as const },
    fieldSources: { kind: 'array' as const, item: { kind: 'object' as const, fields: {} } },
    maxUndoDepth: { kind: 'number' as const },
    features: {
      kind: 'object' as const,
      fields: {
        fieldPanel: { kind: 'boolean' as const },
        inspector: { kind: 'boolean' as const },
        preview: { kind: 'boolean' as const },
        expressionEditor: { kind: 'boolean' as const },
        dragFieldToCell: { kind: 'boolean' as const },
        dragFieldToRange: { kind: 'boolean' as const },
        customPropertyPanels: { kind: 'boolean' as const },
      },
      optional: [
        'fieldPanel',
        'inspector',
        'preview',
        'expressionEditor',
        'dragFieldToCell',
        'dragFieldToRange',
        'customPropertyPanels',
      ],
    },
    inspector: {
      kind: 'object' as const,
      fields: {
        mode: {
          kind: 'union' as const,
          anyOf: [
            { kind: 'literal' as const, value: 'panel' },
            { kind: 'literal' as const, value: 'drawer' },
          ],
        },
        body: { kind: 'object' as const, fields: {} },
        byTarget: { kind: 'object' as const, fields: {} },
        byProfile: { kind: 'object' as const, fields: {} },
      },
      optional: ['mode', 'body', 'byTarget', 'byProfile'],
    },
    preview: {
      kind: 'object' as const,
      fields: {
        provider: { kind: 'string' as const },
      },
      optional: ['provider'],
    },
  },
  optional: ['kind', 'fieldSources', 'maxUndoDepth', 'features', 'inspector', 'preview'],
};

function compileToolbarItemsOverride(value: unknown, context: FieldCompileContext): unknown {
  if (!Array.isArray(value)) {
    return context.compileValue(value);
  }

  return value.map((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return context.compileValue(item, `${context.sourcePath}[${index}]`);
    }

    return compileToolbarItem(item as Record<string, unknown>, context, index);
  });
}

function validateReportToolbarItems(context: RendererSchemaValidationContext<BaseSchema>) {
  const items = (context.schema as ReportToolbarSchema).itemsOverride;
  if (!Array.isArray(items)) {
    return;
  }

  items.forEach((item, index) => {
    for (const key of ['disabled', 'active', 'visible'] as const) {
      const value = item[key];
      if (value === undefined || typeof value === 'boolean') {
        continue;
      }
      if (
        typeof value === 'string' &&
        value.trim().startsWith('${') &&
        value.trim().endsWith('}')
      ) {
        continue;
      }

      context.emit({
        code: 'invalid-property-value',
        path: `/itemsOverride/${index}/${key}`,
        message: `Invalid boolean value for report toolbar item "${key}". Use a boolean literal or a \${expr} expression.`,
      });
    }
  });
}

function compileToolbarItem(
  item: Record<string, unknown>,
  context: FieldCompileContext,
  index: number,
) {
  const normalizeBooleanLikeCandidate = (candidate: unknown): boolean | undefined =>
    typeof candidate === 'boolean' ? candidate : undefined;
  const result: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(item)) {
    const sourcePath = `${context.sourcePath}[${index}].${key}`;
    result[key] = context.compileValue(value, sourcePath);
    if (key === 'disabled' || key === 'active' || key === 'visible') {
      result[key] = context.compileValue(value, sourcePath, {
        transform: normalizeBooleanLikeCandidate,
      });
    }
  }

  return result;
}

export type { ReportDesignerPageSchemaInput, ReportDesignerPageSchema };

export const reportDesignerRendererBindings: RendererBinding[] = [
  bindComponent(
    {
      type: 'report-inspector-shell',
      displayName: 'Report Inspector Shell',
      category: 'report-designer',
      slots: {
        noSelectionLabel: {
          key: 'noSelectionLabel',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        emptyLabel: {
          key: 'emptyLabel',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        errorLabel: {
          key: 'errorLabel',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
      } satisfies Record<SlotKey<ReportInspectorShellSchema>, Slot>,
      genericSlots: {
        title: {
          key: 'title',
          kind: 'region',
          regionKey: 'title',
          valueFallback: true,
        },
      },
    },
    LazyReportInspectorShellRenderer,
  ),
  bindComponent(
    {
      type: 'report-inspector',
      displayName: 'Report Inspector',
      category: 'report-designer',
      slots: {
        body: {
          key: 'body',
          kind: 'region',
          regionKey: 'body',
        },
        emptyLabel: {
          key: 'emptyLabel',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        noSelectionLabel: {
          key: 'noSelectionLabel',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
      } satisfies Record<SlotKey<ReportInspectorSchema>, Slot>,
    },
    LazyReportInspectorRenderer,
  ),
  bindComponent(
    {
      type: 'report-field-panel',
      displayName: 'Report Field Panel',
      category: 'report-designer',
      slots: {
        fieldSources: {
          key: 'fieldSources',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        emptyLabel: {
          key: 'emptyLabel',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        showFieldSourceHeader: {
          key: 'showFieldSourceHeader',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        dragEnabled: {
          key: 'dragEnabled',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        keyboardInsertEnabled: {
          key: 'keyboardInsertEnabled',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
      } satisfies Record<SlotKey<ReportFieldPanelSchema>, Slot>,
      genericSlots: {
        title: {
          key: 'title',
          kind: 'region',
          regionKey: 'title',
          valueFallback: true,
        },
      },
    },
    LazyReportFieldPanelRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'report-designer-page',
      authoringTransform: authoringTransformReportDesignerPage,
      displayName: 'Report Designer Page',
      category: 'report-designer',
      sourcePackage: '@nop-chaos/report-designer-renderers',
      rendererClass: 'domain-host-renderer',
      rendererTraits: ['workbench-shell', 'builder-facing'],
      slots: {
        statusPath: {
          key: 'statusPath',
          kind: 'prop',
          shape: { kind: 'string' },
          authoring: {
            displayName: 'Status Path',
            description: 'Publishes report designer host summary outside the host boundary.',
            editorType: 'path',
          },
        },
        document: {
          key: 'document',
          kind: 'prop',
          shape: { kind: 'object', fields: {} },
          required: true,
          authoring: {
            displayName: 'Document',
            description: 'Initial report template document.',
            editorType: 'object',
          },
        },
        config: {
          key: 'config',
          kind: 'prop',
          shape: reportDesignerConfigShape,
          required: true,
          authoring: {
            displayName: 'Config',
            description: 'Report designer runtime config.',
            editorType: 'object',
          },
        },
        profile: {
          key: 'profile',
          kind: 'prop',
          shape: { kind: 'object', fields: {} },
          authoring: {
            displayName: 'Profile',
            description: 'Optional report profile adapter.',
            editorType: 'object',
          },
        },
        adapters: {
          key: 'adapters',
          kind: 'prop',
          shape: { kind: 'object', fields: {} },
          authoring: {
            displayName: 'Adapters',
            description: 'Optional host adapter bag.',
            editorType: 'object',
          },
        },
        toolbar: {
          key: 'toolbar',
          kind: 'region',
          regionKey: 'toolbar',
        },
        fieldPanel: {
          key: 'fieldPanel',
          kind: 'region',
          regionKey: 'fieldPanel',
        },
        inspector: {
          key: 'inspector',
          kind: 'region',
          regionKey: 'inspector',
        },
        dialogs: {
          key: 'dialogs',
          kind: 'region',
          regionKey: 'dialogs',
        },
        body: {
          key: 'body',
          kind: 'region',
          regionKey: 'body',
        },
      } satisfies Record<string, Slot>,
      genericSlots: {
        title: {
          key: 'title',
          kind: 'region',
          regionKey: 'title',
          valueFallback: true,
        },
      },
      actionScopePolicy: 'new',
      hostContract: reportDesignerHostContract,
    },
    LazyReportDesignerPageRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'report-toolbar',
      displayName: 'Report Toolbar',
      category: 'report-designer',
      schemaValidator: validateReportToolbarItems,
      slots: {
        itemsOverride: {
          key: 'itemsOverride',
          kind: 'prop',
          shape: {
            kind: 'array',
            item: {
              kind: 'object',
              fields: {
                type: { kind: 'string' },
                intent: actionIntentShape,
              },
              optional: ['type', 'intent'],
            },
          },
          compile: compileToolbarItemsOverride,
          authoring: {
            displayName: 'Items Override',
            description: 'Toolbar item overrides merged with report toolbar defaults.',
            editorType: 'object-array',
          },
        },
      } satisfies Record<SlotKey<ReportToolbarSchema>, Slot>,
    },
    LazyReportToolbarRenderer,
  ),
];

export const reportDesignerRendererDefinitions: RendererDefinition[] =
  reportDesignerRendererBindings.map((binding) => binding.definition);

export function registerReportDesignerRenderers(registry: RendererRegistry) {
  return installBindings(registry, reportDesignerRendererBindings);
}
