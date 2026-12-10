import type { Slot, SlotKey } from '@nop-chaos/flux-core';
import type { TableSchema } from '../schemas.js';

export const tableDefinitionSlotsB = {
        sortStatePath: {
          key: 'sortStatePath',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        filterStatePath: {
          key: 'filterStatePath',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        sort: {
          key: 'sort',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        sortEntries: {
          key: 'sortEntries',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        sortColumn: {
          key: 'sortColumn',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        sortDirection: {
          key: 'sortDirection',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        filters: {
          key: 'filters',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        header: {
          key: 'header',
          kind: 'region',
          regionKey: 'header',
          valueFallback: true,
        },
        footer: {
          key: 'footer',
          kind: 'region',
          regionKey: 'footer',
          valueFallback: true,
        },
        loading: {
          key: 'loading',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        stripe: {
          key: 'stripe',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        bordered: {
          key: 'bordered',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        density: {
          key: 'density',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        virtualThreshold: {
          key: 'virtualThreshold',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        scrollHeight: {
          key: 'scrollHeight',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        autoFillHeight: {
          key: 'autoFillHeight',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        columnSettings: {
          key: 'columnSettings',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        responsive: {
          key: 'responsive',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        columnResize: {
          key: 'columnResize',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        affixHeader: {
          key: 'affixHeader',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        showHeader: {
          key: 'showHeader',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        prefixRow: {
          key: 'prefixRow',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        affixRow: {
          key: 'affixRow',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        combineNum: {
          key: 'combineNum',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        combineFromIndex: {
          key: 'combineFromIndex',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        draggable: {
          key: 'draggable',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        orderField: {
          key: 'orderField',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        orderOwnership: {
          key: 'orderOwnership',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        orderStatePath: {
          key: 'orderStatePath',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        rowChildrenField: {
          key: 'rowChildrenField',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        childrenSource: {
          key: 'childrenSource',
          kind: 'prop',
          shape: { kind: 'schema-definition', fieldRules: {}, actionValue: true },
          authoring: {
            displayName: 'Children Source',
            description:
              'Action dispatched on tree-node expand to lazy-load children (ActionSchema). Template-preserved; row scope evaluated at dispatch.',
          },
        },
        columnWidthsOwnership: {
          key: 'columnWidthsOwnership',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        columnWidthsStatePath: {
          key: 'columnWidthsStatePath',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        multiSort: {
          key: 'multiSort',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        pagination: {
          key: 'pagination',
          kind: 'prop',
          shape: { kind: 'object', fields: {} },
          authoring: {
            displayName: 'Pagination',
            description: 'Pagination configuration for the table shell.',
            editorType: 'object',
          },
        },
        rowSelection: {
          key: 'rowSelection',
          kind: 'prop',
          shape: { kind: 'object', fields: {} },
          authoring: {
            displayName: 'Row Selection',
            description:
              'Selection configuration for checkbox/radio row selection. `modifierSelect` (checkbox mode only, default false) enables modifier gestures: shift-click additive range from the last acted row (anchor), meta/ctrl-click independent toggle, ⌘/ctrl+A select-all inside the table. `selectAllMode` ("all" default | "page") scopes the header select-all and its checkbox state to the current display page (server-paged tables keep the flowed-in row set).',
            editorType: 'object',
          },
        },
        optionRow: {
          key: 'optionRow',
          kind: 'prop',
          shape: { kind: 'object', fields: {} },
          authoring: {
            displayName: 'Option Row',
            description:
              'Interaction-state channel for rows: `value` selected-value binding (owner scope, array = any-match), `valueField` compared item field (default itemKey), `selectedClass` schema class for the selected state. Emits data-option-row / data-state / data-selected / aria-selected markers on the row; absent optionRow keeps legacy output.',
            editorType: 'object',
          },
        },
        group: {
          key: 'group',
          kind: 'prop',
          shape: { kind: 'object', fields: {} },
          authoring: {
            displayName: 'Group',
            description:
              'Client-side grouping over the sorted/filtered row set (D1 G-D). `field` groups rows by first-appearance order (declaring it enables grouping); `aggregates` renders per-group `fn` (sum/avg/min/max/count) values in the header; `missingLabel` names the fallback group for missing/null/empty values. Group headers are rows with data-slot="table-group-header" and collapse via the chevron toggle; collapsed state survives data refreshes keyed by group. Inert under tree mode (tree precedence); suppresses drag-sort ordering while active.',
            editorType: 'object',
          },
        },
        expandable: {
          key: 'expandable',
          kind: 'prop',
          shape: {
            kind: 'schema-definition',
            fieldRules: {
              expandedRow: {
                kind: 'region',
                regionKey: 'expandedRowRegionKey',
                params: ['record', 'index'],
                isolate: true,
              },
            },
          },
          authoring: {
            displayName: 'Expandable',
            description: 'Expanded-row configuration for the table.',
            editorType: 'object',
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
        onRowClick: {
          key: 'onRowClick',
          kind: 'event',
        },
        onSortChange: {
          key: 'onSortChange',
          kind: 'event',
        },
        onFilterChange: {
          key: 'onFilterChange',
          kind: 'event',
        },
        onPageChange: {
          key: 'onPageChange',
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
        empty: {
          key: 'empty',
          kind: 'region',
          regionKey: 'empty',
          valueFallback: true,
        },
        loadingContent: {
          key: 'loadingContent',
          kind: 'region',
          regionKey: 'loading',
          valueFallback: true,
        },
} satisfies Partial<Record<SlotKey<TableSchema>, Slot>>;
