import type { RendererDefinition } from '@nop-chaos/flux-core';

export const crudRenderer: RendererDefinition = {
  unknownPropPolicy: 'closed',

  type: 'crud',
  slots: {
    queryForm: {
      key: 'queryForm',
      kind: 'prop',
      shape: { kind: 'object', fields: {} },
      authoring: { displayName: 'Query Form' },
    },
    toolbar: {
      key: 'toolbar',
      kind: 'region',
      shape: { kind: 'unknown' },
      authoring: { displayName: 'Toolbar' },
    },
    listActions: {
      key: 'listActions',
      kind: 'region',
      shape: { kind: 'unknown' },
      authoring: { displayName: 'List Actions' },
    },
    footerToolbar: {
      key: 'footerToolbar',
      kind: 'region',
      shape: { kind: 'unknown' },
      authoring: { displayName: 'Footer Toolbar' },
    },
    empty: {
      key: 'empty',
      kind: 'region',
      regionKey: 'empty',
      valueFallback: true,
    },
    onQuerySubmit: {
      key: 'onQuerySubmit',
      kind: 'event',
    },
    onQueryReset: {
      key: 'onQueryReset',
      kind: 'event',
    },
    onRowClick: {
      key: 'onRowClick',
      kind: 'event',
    },
    onSelectionChange: {
      key: 'onSelectionChange',
      kind: 'event',
    },
    onRefresh: {
      key: 'onRefresh',
      kind: 'event',
    },
    statusPath: {
      key: 'statusPath',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: { displayName: 'Status Path' },
    },
    source: {
      key: 'source',
      kind: 'prop',
      shape: { kind: 'union', anyOf: [] },
      authoring: { displayName: 'Source' },
    },
    columns: {
      key: 'columns',
      kind: 'prop',
      shape: {
        kind: 'array',
        item: {
          kind: 'schema-definition',
          fieldRules: {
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
          },
        },
      },
      authoring: { displayName: 'Columns' },
    },
    itemKey: {
      key: 'itemKey',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: { displayName: 'Row Key' },
    },
    pageField: {
      key: 'pageField',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: { displayName: 'Page Field' },
    },
    pageSizeField: {
      key: 'pageSizeField',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: { displayName: 'Page Size Field' },
    },
    defaultParams: {
      key: 'defaultParams',
      kind: 'prop',
      shape: { kind: 'object', fields: {} },
      authoring: { displayName: 'Default Params' },
    },
    toolbarLayout: {
      key: 'toolbarLayout',
      kind: 'prop',
      shape: { kind: 'object', fields: {} },
      authoring: { displayName: 'Toolbar Layout' },
    },
    selection: {
      key: 'selection',
      kind: 'prop',
      shape: { kind: 'object', fields: {} },
      authoring: { displayName: 'Selection' },
    },
    selectionStatePath: {
      key: 'selectionStatePath',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: { displayName: 'Selection Path' },
    },
    selectionOwnership: {
      key: 'selectionOwnership',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: { displayName: 'Selection Ownership' },
    },
    paginationOwnership: {
      key: 'paginationOwnership',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: { displayName: 'Pagination Ownership' },
    },
    paginationStatePath: {
      key: 'paginationStatePath',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: { displayName: 'Pagination Path' },
    },
    sortOwnership: {
      key: 'sortOwnership',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: { displayName: 'Sort Ownership' },
    },
    sortStatePath: {
      key: 'sortStatePath',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: { displayName: 'Sort Path' },
    },
    filterOwnership: {
      key: 'filterOwnership',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: { displayName: 'Filter Ownership' },
    },
    filterStatePath: {
      key: 'filterStatePath',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: { displayName: 'Filter Path' },
    },
    columnSettings: {
      key: 'columnSettings',
      kind: 'prop',
      shape: { kind: 'object', fields: {} },
      authoring: { displayName: 'Column Settings' },
    },
  },
  genericSlots: {
    name: {
      key: 'name',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
  },
};
