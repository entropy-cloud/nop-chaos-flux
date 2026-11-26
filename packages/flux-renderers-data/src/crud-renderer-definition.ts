import type { RendererDefinition, Slot, SlotKey } from '@nop-chaos/flux-core';
import { CrudRenderer } from './crud-renderer.js';
import { transformCrudAuthoringSchema, validateCrudSchema } from './data-schema-validation.js';

import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import type { CrudSchema } from './crud-schema.js';
export const crudRendererDefinition: RendererDefinition = {
  unknownPropPolicy: 'closed',

  type: 'crud',
  displayName: 'CRUD',
  category: 'data',
  sourcePackage: '@nop-chaos/flux-renderers-data',
  rendererClass: 'flux-owner-renderer',
  rendererTraits: ['semantic-owner', 'composite'],
  authoringTransform: transformCrudAuthoringSchema,
  schemaValidator: validateCrudSchema,
  componentCapabilityContracts: [
    {
      id: 'refresh',
      displayName: 'Refresh',
      description: 'Refresh the CRUD table source.',
    },
    {
      id: 'querySubmit',
      displayName: 'Query Submit',
      description:
        'Apply the embedded query form values and reload (the query-form default Search button target).',
      args: {
        kind: 'object',
        fields: {
          values: { kind: 'object', fields: {} },
        },
        optional: ['values'],
      },
    },
    {
      id: 'queryReset',
      displayName: 'Query Reset',
      description:
        'Reset the embedded query form values and reload (the query-form default Reset button target).',
    },
    {
      id: 'getSelection',
      displayName: 'Get Selection',
      description: 'Return selected row keys.',
      result: { kind: 'array', item: { kind: 'string' } },
    },
    {
      id: 'clearSelection',
      displayName: 'Clear Selection',
      description: 'Clear the current selection.',
    },
    {
      id: 'toggleSelection',
      displayName: 'Toggle Selection',
      description:
        'Toggle a single row key in the CRUD-owned selectionStatePath (used by non-table carrier templates to express selection).',
      args: { kind: 'object', fields: { key: { kind: 'string' } } },
    },
    {
      id: 'loadMore',
      displayName: 'Load More',
      description:
        'Load the next page of data when the CRUD pagination mode is "infinite". Triggers the loadAction or source refresh.',
    },
  ],
  injectedLocals: {
    $crud: {
      kind: 'injected-local',
      shape: {
        kind: 'object',
        fields: {
          loading: { kind: 'boolean' },
          refreshing: { kind: 'boolean' },
          itemCount: { kind: 'number' },
          total: { kind: 'number' },
          hasSelection: { kind: 'boolean' },
          selectionCount: { kind: 'number' },
          selectedRowKeys: { kind: 'array', item: { kind: 'string' } },
          query: { kind: 'object', fields: {} },
          pagination: { kind: 'object', fields: {} },
          sort: { kind: 'object', fields: {} },
          filters: { kind: 'object', fields: {} },
          visibleColumnNames: { kind: 'array', item: { kind: 'string' } },
        },
        optional: ['total', 'query', 'pagination', 'sort', 'filters', 'visibleColumnNames'],
      },
    },
  },
  slots: {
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
          'Column visibility and order management, including overlay and inline entry modes; drag reorder is still deferred.',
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
    dataStatePath: {
      key: 'dataStatePath',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    autoJumpToTopOnPagerChange: {
      key: 'autoJumpToTopOnPagerChange',
      kind: 'prop',
      shape: { kind: 'boolean' },
    },
    totalField: {
      key: 'totalField',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    hideQuickSaveBtn: {
      key: 'hideQuickSaveBtn',
      kind: 'prop',
      shape: { kind: 'boolean' },
    },
    queryForm: {
      key: 'queryForm',
      kind: 'prop',
      shape: { kind: 'object', fields: {} },
      authoring: {
        displayName: 'Query Form',
        description: 'Optional embedded query form configuration or migrated AMIS filter form.',
        editorType: 'object',
      },
    },
    queryFormRegion: {
      key: 'queryFormRegion',
      kind: 'region',
      regionKey: 'queryFormRegion',
    },
    toolbar: {
      key: 'toolbar',
      kind: 'region',
      shape: { kind: 'unknown' },
      authoring: {
        displayName: 'Toolbar',
        description: 'Top toolbar region or migrated headerToolbar content.',
        editorType: 'region',
      },
    },
    listActions: {
      key: 'listActions',
      kind: 'region',
      shape: { kind: 'unknown' },
      authoring: {
        displayName: 'List Actions',
        description:
          'List-level actions such as create, refresh, export, or selection-driven batch actions.',
        editorType: 'region',
      },
    },
    footerToolbar: {
      key: 'footerToolbar',
      kind: 'region',
      shape: { kind: 'unknown' },
      authoring: {
        displayName: 'Footer Toolbar',
        description: 'Bottom toolbar region or migrated footerToolbar content.',
        editorType: 'region',
      },
    },
    empty: {
      key: 'empty',
      kind: 'region',
      regionKey: 'empty',
      valueFallback: true,
    },
    headerClassName: {
      key: 'headerClassName',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    bodyClassName: {
      key: 'bodyClassName',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    onQuerySubmit: {
      key: 'onQuerySubmit',
      kind: 'event',
      authoring: {
        displayName: 'Query Submit',
        description: 'Runs when the CRUD query form submits.',
      },
    },
    onQueryReset: {
      key: 'onQueryReset',
      kind: 'event',
      authoring: {
        displayName: 'Query Reset',
        description: 'Runs when the CRUD query form resets.',
      },
    },
    onRowClick: {
      key: 'onRowClick',
      kind: 'event',
      authoring: {
        displayName: 'Row Click',
        description: 'Runs when the user activates a row.',
      },
    },
    onSelectionChange: {
      key: 'onSelectionChange',
      kind: 'event',
      payload: {
        kind: 'object',
        fields: {
          selectedRowKeys: { kind: 'array', item: { kind: 'string' } },
        },
      },
      authoring: {
        displayName: 'Selection Change',
        description: 'Runs when CRUD selection changes.',
      },
    },
    onRefresh: {
      key: 'onRefresh',
      kind: 'event',
      authoring: {
        displayName: 'Refresh',
        description: 'Runs when the CRUD refresh action executes.',
      },
    },
    onError: {
      key: 'onError',
      kind: 'event',
      authoring: {
        displayName: 'Load Error',
        description:
          'Runs when a loadAction dispatch fails. When omitted, the default behavior shows an error toast and keeps the current data.',
      },
    },
    toolbarLayout: {
      key: 'toolbarLayout',
      kind: 'prop',
      shape: { kind: 'object', fields: {} },
      authoring: {
        displayName: 'Toolbar Layout',
        description:
          'Structured toolbar blocks such as pagination, statistics, and columns toggler.',
        editorType: 'object',
      },
    },
  } satisfies Record<SlotKey<CrudSchema>, Slot>,
  genericSlots: {
    name: {
      key: 'name',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
  },
};

export const crudRendererBinding: RendererBinding = bindComponent(
  crudRendererDefinition,
  CrudRenderer,
);
