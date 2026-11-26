import type { RendererDefinition, Slot, SlotKey } from '@nop-chaos/flux-core';
import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import { DataSourceRenderer } from './data-source-renderer.js';
import { validateTableSchema } from './data-schema-validation.js';
import { TableRenderer } from './table-renderer.js';
import { crudRendererBinding } from './crud-renderer-definition.js';
import { queryFilterRendererBinding } from './query-filter-definition.js';
import { batchBarRendererBinding } from './batch-bar-definition.js';
import { w2aDataCompositionBindings } from './w2a-data-composition-definitions.js';
import { statTileRendererBinding } from './stat-tile-renderer-definition.js';
import { sparklineRendererBinding } from './sparkline-renderer-definition.js';
import { listRendererBinding } from './list-renderer-definition.js';
import { chartAndTreeRendererBindings } from './data-renderer-definitions-aux.js';

export { crudRendererBinding } from './crud-renderer-definition.js';
export { queryFilterRendererBinding } from './query-filter-definition.js';
export { batchBarRendererBinding } from './batch-bar-definition.js';
export { sparklineRendererBinding } from './sparkline-renderer-definition.js';
export { echartsRendererBinding } from './echarts-renderer-definition.js';
import { echartsRendererBinding } from './echarts-renderer-definition.js';
import type { TableSchema } from './schemas.js';

export const dataRendererBindings: RendererBinding[] = [
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'table',
      displayName: 'Table',
      category: 'data',
      sourcePackage: '@nop-chaos/flux-renderers-data',
      schemaValidator: validateTableSchema,
      componentCapabilityContracts: [
        {
          id: 'refresh',
          displayName: 'Refresh',
          description: 'Refresh the current table view and return its pagination snapshot.',
          result: {
            kind: 'object',
            fields: {
              page: { kind: 'number' },
              pageSize: { kind: 'number' },
            },
          },
        },
        {
          id: 'getSelection',
          displayName: 'Get Selection',
          description: 'Return the currently selected row keys.',
          result: { kind: 'array', item: { kind: 'string' } },
        },
        {
          id: 'setSelection',
          displayName: 'Set Selection',
          description: 'Replace the current table selection and return the applied row keys.',
          args: {
            kind: 'unknown',
          },
          result: { kind: 'array', item: { kind: 'string' } },
        },
      ],
      slots: {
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
      } satisfies Record<SlotKey<TableSchema>, Slot>,
    },
    TableRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'data-source',
      displayName: 'Data Source',
      category: 'logic',
      sourcePackage: '@nop-chaos/flux-renderers-data',
      compilation: {
        artifacts: ['data-source'],
      },
      // NOTE: `onSuccess` / `onError` are intentionally NOT declared here as
      // renderer `eventContracts` (kind:'event'). They are data-source *lifecycle
      // actions* — declared on `ActionDataSourceSchema` and compiled into the
      // data-source artifact (`compiledSources[0].onSuccess/onError`), dispatched
      // by the controller (see `runtime-sources-lifecycle.test.ts`). Declaring
      // them as renderer events would route them to `props.events`, which this
      // renderer never reads — a "lying contract". They stay author-facing via the
      // data-source schema type and are surfaced to tooling by the artifact.
      componentCapabilityContracts: [
        {
          id: 'refresh',
          displayName: 'Refresh',
          description:
            'Trigger a manual refresh. The ActionResult carries `skipped` (boolean) in `data`, reflecting whether the sendOn gate suppressed the request.',
        },
        {
          id: 'cancel',
          displayName: 'Cancel',
          description:
            'Cancel any in-flight request and stop the controller. No-op when no request is active.',
        },
        {
          id: 'start',
          displayName: 'Start',
          description:
            'Start (or resume) the controller. Idempotent: no-op when already started. Used by polling orchestrators (e.g. crud `polling.enabled`) to resume upstream data-source polling.',
        },
      ],
      slots: {
        action: {
          key: 'action',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        args: {
          key: 'args',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        formula: {
          key: 'formula',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        sendOn: {
          key: 'sendOn',
          kind: 'prop',
          shape: { kind: 'string' },
          authoring: {
            displayName: 'Send On',
            description:
              'Raw boolean expression (no `${}`). When falsy or evaluation throws, the request is skipped.',
            editorType: 'expression',
          },
        },
        initFetch: {
          key: 'initFetch',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: {
            displayName: 'Init Fetch',
            description:
              'Whether to automatically fetch on mount. Defaults to true; set to false to require an explicit refresh.',
            editorType: 'switch',
            defaultValue: true,
          },
        },
        interval: {
          key: 'interval',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        stopWhen: {
          key: 'stopWhen',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        silent: {
          key: 'silent',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        mergeToScope: {
          key: 'mergeToScope',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        mergeStrategy: {
          key: 'mergeStrategy',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        mergeKey: {
          key: 'mergeKey',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        statusPath: {
          key: 'statusPath',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        dependsOn: {
          key: 'dependsOn',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        initialData: {
          key: 'initialData',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        resultMapping: {
          key: 'resultMapping',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        control: {
          key: 'control',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        retry: {
          key: 'retry',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
      },
      genericSlots: {
        name: {
          key: 'name',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
      },
    },
    DataSourceRenderer,
  ),
  ...chartAndTreeRendererBindings,
  listRendererBinding,
  ...w2aDataCompositionBindings,
  statTileRendererBinding,
  sparklineRendererBinding,
  echartsRendererBinding,
  queryFilterRendererBinding,
  batchBarRendererBinding,
  crudRendererBinding,
];

export const dataRendererDefinitions: RendererDefinition[] = dataRendererBindings.map(
  (binding) => binding.definition,
);
