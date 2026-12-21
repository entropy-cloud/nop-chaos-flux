import type { Slot, SlotKey } from '@nop-chaos/flux-core';
import type { CrudSchema } from '../crud-schema.js';

export const crudDefinitionSlotsB = {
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
        description:
          'Ownership mode for the pagination slice. The CRUD composite always owns this state in scope (per-instance `$_crud.<id>.pagination`, overridable via `paginationStatePath`); "local"/"controlled" values are accepted for schema compatibility but behave as scope-owned (docs/components/crud/design.md §4).',
        editorType: 'select',
        defaultValue: 'local',
      },
    },
    paginationStatePath: {
      key: 'paginationStatePath',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: {
        displayName: 'Pagination Path',
        description: 'Scope path used when pagination ownership is scope-based.',
        editorType: 'path',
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
        description:
          'Ownership mode for the sort slice. The CRUD composite always owns this state in scope (per-instance `$_crud.<id>.sort`, overridable via `sortStatePath`); "local"/"controlled" values are accepted for schema compatibility but behave as scope-owned (docs/components/crud/design.md §4).',
        editorType: 'select',
        defaultValue: 'local',
      },
    },
    sortStatePath: {
      key: 'sortStatePath',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: {
        displayName: 'Sort Path',
        description: 'Scope path used when sort ownership is scope-based.',
        editorType: 'path',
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
        description:
          'Ownership mode for the filter slice. The CRUD composite always owns this state in scope (per-instance `$_crud.<id>.filters`, overridable via `filterStatePath`); "local"/"controlled" values are accepted for schema compatibility but behave as scope-owned (docs/components/crud/design.md §4).',
        editorType: 'select',
        defaultValue: 'local',
      },
    },
    filterStatePath: {
      key: 'filterStatePath',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: {
        displayName: 'Filter Path',
        description: 'Scope path used when filter ownership is scope-based.',
        editorType: 'path',
      },
    },
    pageField: {
      key: 'pageField',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: {
        displayName: 'Page Field',
        description: 'Request/query field name used for the current page parameter.',
        editorType: 'text',
      },
    },
    pageSizeField: {
      key: 'pageSizeField',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: {
        displayName: 'Page Size Field',
        description: 'Request/query field name used for the page size parameter.',
        editorType: 'text',
      },
    },
    defaultParams: {
      key: 'defaultParams',
      kind: 'prop',
      shape: { kind: 'object', fields: {} },
      authoring: {
        displayName: 'Default Params',
        description: 'Default query/refresh parameters merged into the CRUD workflow input.',
        editorType: 'object',
      },
    },
    syncLocation: {
      key: 'syncLocation',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    columnSettings: {
      key: 'columnSettings',
      kind: 'prop',
      shape: { kind: 'object', fields: {} },
      authoring: {
        displayName: 'Column Settings',
        description:
          'Column visibility and order management, with overlay and inline entry modes, including in-panel column drag reorder (WI2: live).',
        editorType: 'object',
      },
    },
    responsive: {
      key: 'responsive',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    autoClearSelectionOnRefresh: {
      key: 'autoClearSelectionOnRefresh',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    autoGenerateQueryForm: {
      key: 'autoGenerateQueryForm',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    clientMode: {
      key: 'clientMode',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    polling: {
      key: 'polling',
      kind: 'prop',
      shape: { kind: 'object', fields: {} },
      authoring: {
        displayName: 'Polling',
        description:
          'Polling orchestration that toggles the upstream data-source controller start/stop based on the enabled gate and optional sourceId addressing.',
        editorType: 'object',
      },
    },
    filterTogglable: {
      key: 'filterTogglable',
      kind: 'prop',
      shape: {
        kind: 'union',
        anyOf: [{ kind: 'boolean' }, { kind: 'object', fields: {} }],
      },
      authoring: {
        displayName: 'Filter Togglable',
        description:
          'Collapsible query region configuration; when truthy the queryForm region renders inside a collapse container with a toggle button.',
        editorType: 'object',
      },
    },
    pagination: {
      key: 'pagination',
      kind: 'prop',
      shape: {
        kind: 'object',
        fields: {
          mode: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 'pages' },
              { kind: 'literal', value: 'infinite' },
            ],
          },
        },
        optional: ['mode'],
      },
      authoring: {
        displayName: 'Pagination',
        description:
          "Pagination mode: 'pages' (default, standard pagination) or 'infinite' (infinite scroll with IntersectionObserver).",
        editorType: 'object',
        defaultValue: 'pages',
      },
    },
    quickSaveAction: {
      key: 'quickSaveAction',
      kind: 'prop',
      shape: { kind: 'schema-definition', fieldRules: {}, actionValue: true },
      authoring: {
        displayName: 'Quick Save Action',
        description:
          'Action dispatched for batch quick-save (ActionSchema). Template-preserved; row scope evaluated at dispatch.',
      },
    },
    quickSaveItemAction: {
      key: 'quickSaveItemAction',
      kind: 'prop',
      shape: { kind: 'schema-definition', fieldRules: {}, actionValue: true },
      authoring: {
        displayName: 'Quick Save Item Action',
        description:
          'Action dispatched per row on quick save (ActionSchema). Template-preserved; row scope evaluated at dispatch.',
      },
    },
    loadAction: {
      key: 'loadAction',
      kind: 'reaction',
      shape: { kind: 'unknown' },
      authoring: {
        displayName: 'Load Action',
        description:
          'Action dispatched to fetch CRUD data. Receives pagination/query/sort/filters bindings. Replaces the source + onRefresh pattern.',
        editorType: 'object',
      },
    },
    loadAllData: {
      key: 'loadAllData',
      kind: 'prop',
      shape: { kind: 'boolean' },
      authoring: {
        displayName: 'Load All Data',
        description:
          'When true, fetch all data on first load and perform pagination/sort/filter client-side. Only effective when loadAction is set.',
        editorType: 'boolean',
        defaultValue: false,
      },
    },
} satisfies Partial<Record<SlotKey<CrudSchema>, Slot>>;
