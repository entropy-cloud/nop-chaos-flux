import type { Slot, SlotKey } from '@nop-chaos/flux-core';
import type { CrudSchema } from '../crud-schema.js';

export const crudDefinitionSlotsA = {
    statusPath: {
      key: 'statusPath',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: {
        displayName: 'Status Path',
        description: 'Publishes the readonly CRUD summary to scope.',
        editorType: 'path',
      },
    },
    source: {
      key: 'source',
      kind: 'prop',
      shape: {
        kind: 'union',
        anyOf: [
          { kind: 'array', item: { kind: 'unknown' } },
          { kind: 'unknown', description: 'Data source expression or source schema.' },
        ],
      },
      authoring: {
        displayName: 'Source',
        description: 'Rows rendered by the CRUD table.',
        editorType: 'source',
      },
      allowSource: true,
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
            searchable: {
              kind: 'region',
              regionKey: 'searchableRegionKey',
            },
          },
        },
      },
      authoring: {
        displayName: 'Columns',
        description:
          'Table column declarations, including operation, fixed, searchable, filterable, and quick-edit metadata.',
        editorType: 'crud-columns',
      },
    },
    listMode: {
      key: 'listMode',
      kind: 'prop',
      shape: {
        kind: 'union',
        anyOf: [
          { kind: 'literal', value: 'table' },
          { kind: 'literal', value: 'cards' },
          { kind: 'literal', value: 'list' },
        ],
      },
      authoring: {
        displayName: 'List Mode',
        description:
          "Row rendering carrier: 'table' (default, zero-regression), 'cards', or 'list'. In cards/list modes CRUD self-holds selection and drives pagination.",
        editorType: 'select',
        defaultValue: 'table',
      },
    },
    card: {
      key: 'card',
      kind: 'region',
      params: ['item', 'index'],
      isolate: false,
    },
    item: {
      key: 'item',
      kind: 'region',
      params: ['item', 'index'],
      isolate: false,
    },
    itemKey: {
      key: 'itemKey',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: {
        displayName: 'Row Key',
        description: 'Stable record key field used by CRUD/table selection and row identity.',
        editorType: 'text',
      },
    },
    selection: {
      key: 'selection',
      kind: 'prop',
      shape: { kind: 'unknown' },
      authoring: {
        displayName: 'Selection',
        description:
          'Row selection enablement & config: true / "multiple" (checkbox), "single" (radio), or a config object. Setting it (truthy) enables the selection column; omit to disable. Config fields include keepOnPageChange, maxSelectionLength, checkableWhen, toggleOnRowClick, and selectAllMode ("all" default | "page" — scopes the header select-all to the current page).',
        editorType: 'object',
      },
    },
    selectionField: {
      key: 'selectionField',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: {
        displayName: 'Selection Field',
        description:
          'Batch-action payload field carrying the selected row keys (AMIS-parity `${ids}` template). Default: ids.',
        editorType: 'text',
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
        description:
          'Ownership mode for the selection slice. The CRUD composite always owns this state in scope (per-instance `$_crud.<id>.selection`, overridable via `selectionStatePath`); "local"/"controlled" values are accepted for schema compatibility but behave as scope-owned (docs/components/crud/design.md §4).',
        editorType: 'select',
        defaultValue: 'local',
      },
    },
    selectionStatePath: {
      key: 'selectionStatePath',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: {
        displayName: 'Selection Path',
        description: 'Scope path used when selection ownership is scope-based.',
        editorType: 'path',
      },
    },
} satisfies Partial<Record<SlotKey<CrudSchema>, Slot>>;
