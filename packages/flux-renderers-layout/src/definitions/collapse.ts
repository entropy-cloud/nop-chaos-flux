import type { RendererDefinition, Slot, SlotKey } from '@nop-chaos/flux-core';
import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import { CollapseRenderer } from '../collapse-renderer.js';
import type { CollapseSchema } from '../schemas.js';

const collapseRendererDefinition =     {
      unknownPropPolicy: 'closed',

      type: 'collapse',
      displayName: 'Collapse',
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
                title: {
                  kind: 'region',
                  regionKey: 'titleRegionKey',
                  params: ['item', 'index', 'key'],
                  isolate: false,
                },
                body: {
                  kind: 'region',
                  regionKey: 'bodyRegionKey',
                  params: ['item', 'index', 'key'],
                  isolate: false,
                },
                leading: {
                  kind: 'region',
                  regionKey: 'leadingRegionKey',
                  params: ['item', 'index', 'key'],
                  isolate: false,
                },
                count: 'prop',
                tone: 'literal',
                disabled: 'literal',
              },
            },
          },
          authoring: {
            displayName: 'Items',
            description:
              'Collapse panel collection. Each item carries title + body + leading regions plus key/tone/count/disabled flags.',
            editorType: 'object-array',
          },
        },
        value: {
          key: 'value',
          kind: 'prop',
          shape: { kind: 'unknown' },
          authoring: {
            displayName: 'Value',
            description:
              'Currently expanded key(s): single key when multiple=false, array of keys when multiple=true.',
            editorType: 'expression',
          },
        },
        defaultValue: {
          key: 'defaultValue',
          kind: 'prop',
          shape: { kind: 'unknown' },
          authoring: {
            displayName: 'Default Value',
            description: 'Initial expanded value when value is not provided.',
            editorType: 'expression',
          },
        },
        valueOwnership: {
          key: 'valueOwnership',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 'local' },
              { kind: 'literal', value: 'controlled' },
              { kind: 'literal', value: 'scope' },
            ],
          },
          authoring: {
            displayName: 'Value Ownership',
            editorType: 'select',
            defaultValue: 'local',
          },
        },
        valueStatePath: {
          key: 'valueStatePath',
          kind: 'prop',
          shape: { kind: 'string' },
          authoring: {
            displayName: 'Value State Path',
            description: 'Scope path publishing the writable expand-state value (scope ownership).',
            editorType: 'expression',
          },
        },
        multiple: {
          key: 'multiple',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: {
            displayName: 'Multiple',
            description: 'Allow multiple panels open simultaneously (default true).',
            editorType: 'switch',
            defaultValue: true,
          },
        },
        collapsible: {
          key: 'collapsible',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: {
            displayName: 'Collapsible',
            description: 'Whether each panel can re-collapse itself (default true).',
            editorType: 'switch',
            defaultValue: true,
          },
        },
        onChange: {
          key: 'onChange',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              value: { kind: 'unknown' },
              expandedKeys: { kind: 'array', item: { kind: 'string' } },
              multiple: { kind: 'boolean' },
            },
          },
          authoring: {
            displayName: 'On Change',
            description:
              'Dispatched when expand state changes. Payload: { value, expandedKeys, multiple }. value is a single key or null when multiple=false, an array when multiple=true.',
          },
        },
      } satisfies Record<SlotKey<CollapseSchema>, Slot>,
    } satisfies RendererDefinition<CollapseSchema>;

export const collapseRendererBinding: RendererBinding = bindComponent(
  collapseRendererDefinition,
  CollapseRenderer,
);
