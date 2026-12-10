import type { RendererDefinition, Slot, SlotKey } from '@nop-chaos/flux-core';
import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import { GridRenderer } from '../grid-renderer.js';
import type { GridSchema } from '../schemas.js';

const gridRendererDefinition =     {
      unknownPropPolicy: 'closed',

      type: 'grid',
      displayName: 'Grid',
      category: 'layout',
      sourcePackage: '@nop-chaos/flux-renderers-layout',
      slots: {
        items: {
          key: 'items',
          kind: 'prop',
          shape: {
            kind: 'array',
            item: {
              kind: 'schema-definition',
              fieldRules: {
                body: {
                  kind: 'region',
                  regionKey: 'bodyRegionKey',
                  params: ['item', 'index', 'key'],
                  isolate: false,
                },
              },
            },
          },
          authoring: {
            displayName: 'Items',
            description:
              'Grid item collection. Each item carries a body region plus optional colSpan/rowSpan.',
            editorType: 'object-array',
          },
        },
        columns: {
          key: 'columns',
          kind: 'prop',
          shape: { kind: 'union', anyOf: [{ kind: 'number' }, { kind: 'string' }] },
          authoring: {
            displayName: 'Columns',
            description:
              'Number of columns (→ repeat(N, minmax(0,1fr))) or raw CSS grid-template-columns string.',
            editorType: 'expression',
          },
        },
        responsiveColumns: {
          key: 'responsiveColumns',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        gap: {
          key: 'gap',
          kind: 'prop',
          shape: { kind: 'union', anyOf: [{ kind: 'number' }, { kind: 'string' }] },
          authoring: {
            displayName: 'Gap',
            description: 'Gap between grid items (number → px, string → raw CSS).',
            editorType: 'expression',
          },
        },
        autoFlow: {
          key: 'autoFlow',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 'row' },
              { kind: 'literal', value: 'column' },
              { kind: 'literal', value: 'dense' },
              { kind: 'literal', value: 'row dense' },
              { kind: 'literal', value: 'column dense' },
            ],
          },
          authoring: {
            displayName: 'Auto Flow',
            editorType: 'select',
          },
        },
        alignItems: {
          key: 'alignItems',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 'start' },
              { kind: 'literal', value: 'end' },
              { kind: 'literal', value: 'center' },
              { kind: 'literal', value: 'stretch' },
            ],
          },
          authoring: {
            displayName: 'Align Items',
            editorType: 'select',
          },
        },
        justifyItems: {
          key: 'justifyItems',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 'start' },
              { kind: 'literal', value: 'end' },
              { kind: 'literal', value: 'center' },
              { kind: 'literal', value: 'stretch' },
            ],
          },
          authoring: {
            displayName: 'Justify Items',
            editorType: 'select',
          },
        },
      } satisfies Record<SlotKey<GridSchema>, Slot>,
    } satisfies RendererDefinition<GridSchema>;

export const gridRendererBinding: RendererBinding = bindComponent(
  gridRendererDefinition,
  GridRenderer,
);
