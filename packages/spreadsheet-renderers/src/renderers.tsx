import '@nop-chaos/spreadsheet-renderers/canvas-styles.css';
import { type RendererDefinition, type RendererRegistry } from '@nop-chaos/flux-core';
import { createLazyRendererComponent, bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import { installBindings } from '@nop-chaos/flux-react';
import { spreadsheetHostContract } from './spreadsheet-manifest.js';
import type { SpreadsheetPageSchema } from './types.js';
import type { Slot } from '@nop-chaos/flux-core';

const LazySpreadsheetPageRenderer = createLazyRendererComponent<SpreadsheetPageSchema>(() =>
  import('./page-renderer.js').then((m) => m.SpreadsheetPageRenderer),
);

export const spreadsheetRendererBindings: RendererBinding[] = [
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'spreadsheet-page',
      displayName: 'Spreadsheet Page',
      category: 'spreadsheet',
      sourcePackage: '@nop-chaos/spreadsheet-renderers',
      rendererClass: 'domain-host-renderer',
      rendererTraits: ['workbench-shell', 'builder-facing'],
      slots: {
        statusPath: {
          key: 'statusPath',
          kind: 'prop',
          shape: { kind: 'string' },
          authoring: {
            displayName: 'Status Path',
            description: 'Publishes spreadsheet host summary outside the host boundary.',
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
            description: 'Initial workbook document.',
            editorType: 'object',
          },
        },
        config: {
          key: 'config',
          kind: 'prop',
          shape: {
            kind: 'object',
            fields: {
              defaultRowHeight: { kind: 'number' },
              defaultColumnWidth: { kind: 'number' },
              maxUndoDepth: { kind: 'number' },
            },
            optional: ['defaultRowHeight', 'defaultColumnWidth', 'maxUndoDepth'],
          },
          authoring: {
            displayName: 'Config',
            description:
              'Spreadsheet host configuration. The current supported knobs are default row height, default column width, and undo depth.',
            editorType: 'object',
          },
        },
        readOnly: {
          key: 'readOnly',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: {
            displayName: 'Read Only',
            description: 'Locks editing interactions while keeping host projections readable.',
            editorType: 'boolean',
          },
        },
        toolbar: {
          key: 'toolbar',
          kind: 'region',
          regionKey: 'toolbar',
        },
        body: {
          key: 'body',
          kind: 'region',
          regionKey: 'body',
        },
        dialogs: {
          key: 'dialogs',
          kind: 'region',
          regionKey: 'dialogs',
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
      hostContract: spreadsheetHostContract,
    },
    LazySpreadsheetPageRenderer,
  ),
];

export const spreadsheetRendererDefinitions: RendererDefinition[] = spreadsheetRendererBindings.map(
  (binding) => binding.definition,
);

export function registerSpreadsheetRenderers(registry: RendererRegistry) {
  return installBindings(registry, spreadsheetRendererBindings);
}
