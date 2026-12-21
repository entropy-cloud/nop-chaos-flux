import { type RendererDefinition, type RendererRegistry } from '@nop-chaos/flux-core';
import { createLazyRendererComponent, bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import { installBindings } from '@nop-chaos/flux-react';
import { wordEditorHostContract } from './word-editor-manifest.js';
import type { WordEditorPageSchema } from './types.js';
import { WordEditorPage } from './word-editor-page.js';
import type { Slot } from '@nop-chaos/flux-core';
export { defineWordEditorPageSchema } from './types.js';
export type { WordEditorPageSchema, WordEditorPageSchemaInput } from './types.js';

const useEagerRenderersInTests =
  (globalThis as { process?: { env?: { VITEST?: string } } }).process?.env?.VITEST === 'true';

const LazyWordEditorPage = useEagerRenderersInTests
  ? WordEditorPage
  : createLazyRendererComponent<WordEditorPageSchema>(() =>
      import('./word-editor-page.js').then((m) => m.WordEditorPage),
    );

const wordEditorPanelConfigShape = {
  kind: 'object' as const,
  fields: {
    generator: { kind: 'literal' as const, value: 'default' },
  },
  optional: ['generator'],
};

// P3.2（plan 553，裁决③）：payload 统一 `serialized` primary；旧 SavedDocumentData 三顶层键
// 保留一版兼容读（description 注记 deprecated；ValueShape 无结构化 deprecated 标志）。
const savedDocumentDataShape = {
  kind: 'object' as const,
  fields: {
    serialized: {
      kind: 'string' as const,
      description: 'Serialized document JSON (primary, P3.2 裁决③).',
    },
    data: {
      kind: 'object' as const,
      fields: {},
      description: 'Deprecated compat: saved document object (one version).',
    },
    paperSettings: {
      kind: 'object' as const,
      fields: {},
      description: 'Deprecated compat: paper settings (one version).',
    },
    savedAt: {
      kind: 'string' as const,
      description: 'Deprecated compat: save timestamp (one version).',
    },
  },
};

export const wordEditorRendererBindings: RendererBinding[] = [
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'word-editor-page',
      displayName: 'Word Editor Page',
      category: 'word-editor',
      sourcePackage: '@nop-chaos/word-editor-renderers',
      rendererClass: 'domain-host-renderer',
      rendererTraits: ['workbench-shell', 'builder-facing'],
      slots: {
        config: {
          key: 'config',
          kind: 'prop',
          shape: {
            kind: 'object',
            fields: {
              leftPanel: wordEditorPanelConfigShape,
              rightPanel: wordEditorPanelConfigShape,
            },
            optional: ['leftPanel', 'rightPanel'],
          },
          authoring: {
            displayName: 'Config',
            description: 'Config-driven side-panel contract for the word editor workbench shell.',
            editorType: 'object',
          },
        },
        statusPath: {
          key: 'statusPath',
          kind: 'prop',
          shape: { kind: 'string' },
          authoring: {
            displayName: 'Status Path',
            description: 'Publishes word editor host summary outside the host boundary.',
            editorType: 'path',
          },
        },
        onBack: {
          key: 'onBack',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              type: { kind: 'string' },
              nativeEvent: { kind: 'unknown' },
              currentTarget: { kind: 'unknown' },
              target: { kind: 'unknown' },
            },
            optional: ['nativeEvent', 'currentTarget', 'target'],
          },
          authoring: {
            displayName: 'Back',
            description: 'Handles navigation back from the workbench shell.',
          },
        },
        onSave: {
          key: 'onSave',
          kind: 'event',
          payload: savedDocumentDataShape,
          authoring: {
            displayName: 'Save',
            description: 'Handles save completion for the current document.',
          },
        },
        initialDocument: {
          key: 'initialDocument',
          kind: 'prop',
          shape: { kind: 'object', fields: {} },
          authoring: {
            displayName: 'Initial Document',
            description: 'Initial word document data.',
            editorType: 'object',
          },
        },
        datasets: {
          key: 'datasets',
          kind: 'prop',
          shape: { kind: 'array', item: { kind: 'object', fields: {} } },
          authoring: {
            displayName: 'Datasets',
            description: 'Initial dataset definitions available to the editor.',
            editorType: 'array',
          },
        },
        initialCharts: {
          key: 'initialCharts',
          kind: 'prop',
          shape: { kind: 'array', item: { kind: 'object', fields: {} } },
          authoring: {
            displayName: 'Initial Charts',
            description: 'Initial chart placeholders.',
            editorType: 'array',
          },
        },
        initialCodes: {
          key: 'initialCodes',
          kind: 'prop',
          shape: { kind: 'array', item: { kind: 'object', fields: {} } },
          authoring: {
            displayName: 'Initial Codes',
            description: 'Initial code placeholders.',
            editorType: 'array',
          },
        },
        readOnly: {
          key: 'readOnly',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: {
            displayName: 'Read Only',
            description:
              'Open the word editor in read-only mode: the canvas bridge blocks editing and editing shortcuts are disabled.',
            editorType: 'boolean',
          },
        },
        toolbar: {
          key: 'toolbar',
          kind: 'region',
          regionKey: 'toolbar',
        },
        leftPanel: {
          key: 'leftPanel',
          kind: 'region',
          regionKey: 'leftPanel',
        },
        rightPanel: {
          key: 'rightPanel',
          kind: 'region',
          regionKey: 'rightPanel',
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
      hostContract: wordEditorHostContract,
    },
    LazyWordEditorPage,
  ),
];

export const wordEditorRendererDefinitions: RendererDefinition[] = wordEditorRendererBindings.map(
  (binding) => binding.definition,
);

export function registerWordEditorRenderers(registry: RendererRegistry) {
  return installBindings(registry, wordEditorRendererBindings);
}
