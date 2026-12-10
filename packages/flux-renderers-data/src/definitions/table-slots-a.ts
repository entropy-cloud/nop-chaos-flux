import type { Slot, SlotKey } from '@nop-chaos/flux-core';
import type { TableSchema } from '../schemas.js';

export const tableDefinitionSlotsA = {
        source: {
          key: 'source',
          kind: 'prop',
          shape: { kind: 'unknown' },
          authoring: {
            displayName: 'Source',
            description: 'Rows rendered by the table after upstream scope/data-source evaluation.',
            editorType: 'expression',
          },
        },
        itemKey: {
          key: 'itemKey',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        columns: {
          key: 'columns',
          kind: 'prop',
          shape: {
            kind: 'array',
            item: {
              kind: 'schema-definition',
              fieldRules: {
                label: {
                  kind: 'region',
                  regionKey: 'labelRegionKey',
                },
                buttons: {
                  kind: 'region',
                  regionKey: 'buttonsRegionKey',
                  params: ['record', 'index'],
                  isolate: true,
                },
                cell: {
                  kind: 'region',
                  regionKey: 'cellRegionKey',
                  params: ['record', 'index'],
                  isolate: true,
                },
                body: {
                  kind: 'region',
                  regionKey: 'quickEditBodyRegionKey',
                  regionKeySuffix: 'quickEditBody',
                },
                quickEdit: {
                  kind: 'region',
                  sourceKey: 'body',
                  regionKey: 'quickEditBodyRegionKey',
                  regionKeySuffix: 'quickEditBody',
                },
                popOver: {
                  kind: 'region',
                  sourceKey: 'content',
                  regionKey: 'popOver.contentRegionKey',
                  regionKeySuffix: 'popOver.content',
                  params: ['record', 'index'],
                  isolate: true,
                },
                searchable: {
                  kind: 'region',
                  regionKey: 'searchableRegionKey',
                },
              },
            },
          },
          authoring: {
            displayName: 'Columns',
            description: 'Table column definitions.',
            editorType: 'object-array',
          },
        },
        paginationOwnership: {
          key: 'paginationOwnership',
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
            displayName: 'Pagination Ownership',
            editorType: 'select',
            defaultValue: 'local',
          },
        },
        selectionOwnership: {
          key: 'selectionOwnership',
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
            displayName: 'Selection Ownership',
            editorType: 'select',
            defaultValue: 'local',
          },
        },
        sortOwnership: {
          key: 'sortOwnership',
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
            displayName: 'Sort Ownership',
            editorType: 'select',
            defaultValue: 'local',
          },
        },
        filterOwnership: {
          key: 'filterOwnership',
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
            displayName: 'Filter Ownership',
            editorType: 'select',
            defaultValue: 'local',
          },
        },
        paginationStatePath: {
          key: 'paginationStatePath',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        selectionStatePath: {
          key: 'selectionStatePath',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
} satisfies Partial<Record<SlotKey<TableSchema>, Slot>>;
