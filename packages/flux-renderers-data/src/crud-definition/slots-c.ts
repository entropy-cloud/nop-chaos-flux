import type { Slot, SlotKey } from '@nop-chaos/flux-core';
import type { CrudSchema } from '../crud-schema.js';

export const crudDefinitionSlotsC = {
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
} satisfies Partial<Record<SlotKey<CrudSchema>, Slot>>;
