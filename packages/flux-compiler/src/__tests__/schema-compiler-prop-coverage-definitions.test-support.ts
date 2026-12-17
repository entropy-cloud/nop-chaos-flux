import type { RendererDefinition } from '@nop-chaos/flux-core';

export const formRenderer: RendererDefinition = {
  unknownPropPolicy: 'closed',

  type: 'form',
  defaultSchema: { type: 'form', body: [], actions: [] },
  slots: {
    body: {
      key: 'body',
      kind: 'region',
      regionKey: 'body',
    },
    actions: {
      key: 'actions',
      kind: 'region',
      regionKey: 'actions',
    },
    initAction: {
      key: 'initAction',
      kind: 'event',
    },
    submitAction: {
      key: 'submitAction',
      kind: 'event',
    },
    onSubmitSuccess: {
      key: 'onSubmitSuccess',
      kind: 'event',
    },
    onSubmitError: {
      key: 'onSubmitError',
      kind: 'event',
    },
    onValidateError: {
      key: 'onValidateError',
      kind: 'event',
    },
    statusPath: {
      key: 'statusPath',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: { displayName: 'Status Path' },
    },
    valuesPath: {
      key: 'valuesPath',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: { displayName: 'Values Path' },
    },
    mode: {
      key: 'mode',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    labelAlign: {
      key: 'labelAlign',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    labelWidth: {
      key: 'labelWidth',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    data: {
      key: 'data',
      kind: 'prop',
      shape: { kind: 'object', fields: {} },
      authoring: { displayName: 'Data' },
    },
    hiddenFieldPolicy: {
      key: 'hiddenFieldPolicy',
      kind: 'prop',
      shape: {
        kind: 'union',
        anyOf: [
          { kind: 'literal', value: 'validate' },
          { kind: 'literal', value: 'ignore' },
          {
            kind: 'object',
            fields: {
              validateWhenHidden: { kind: 'boolean' },
              clearValueWhenHidden: { kind: 'boolean' },
            },
            optional: ['validateWhenHidden', 'clearValueWhenHidden'],
          },
        ],
      },
      authoring: { displayName: 'Hidden Field Policy' },
    },
  },
  scopePolicy: 'form',
  validationDefaults: {
    defaultChildContractMode: 'ignore',
  },
};

export const tableRenderer: RendererDefinition = {
  unknownPropPolicy: 'closed',

  type: 'table',
  slots: {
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
    columns: {
      key: 'columns',
      kind: 'prop',
      shape: {
        kind: 'array',
        item: {
          kind: 'schema-definition',
          fieldRules: {
            label: { kind: 'region', regionKey: 'labelRegionKey' },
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
  },
};

export const treeRenderer: RendererDefinition = {
  type: 'tree',
  slots: {
    data: {
      key: 'data',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    childrenKey: {
      key: 'childrenKey',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    labelField: {
      key: 'labelField',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    keyField: {
      key: 'keyField',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    empty: {
      key: 'empty',
      kind: 'region',
      regionKey: 'empty',
      valueFallback: true,
    },
    initiallyExpanded: {
      key: 'initiallyExpanded',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    expandOnClickNode: {
      key: 'expandOnClickNode',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    statusPath: {
      key: 'statusPath',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    node: {
      key: 'node',
      kind: 'region',
      params: ['node', 'index', 'depth', 'key', 'parentNode'],
      isolate: false,
    },
  },
};

export const chartRenderer: RendererDefinition = {
  type: 'chart',
  slots: {
    onClick: {
      key: 'onClick',
      kind: 'event',
    },
    onHover: {
      key: 'onHover',
      kind: 'event',
    },
    empty: {
      key: 'empty',
      kind: 'region',
      regionKey: 'empty',
      valueFallback: true,
    },
    componentId: {
      key: 'componentId',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
  },
};

export { crudRenderer } from '../schema-compiler-prop-coverage-crud-fixture.js';
export const variantFieldRenderer: RendererDefinition = {
  type: 'variant-field',
  slots: {
    variants: {
      key: 'variants',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    selector: {
      key: 'selector',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    selectorMode: {
      key: 'selectorMode',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    defaultVariant: {
      key: 'defaultVariant',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    detectVariantAction: {
      key: 'detectVariantAction',
      kind: 'event',
    },
    transformInAction: {
      key: 'transformInAction',
      kind: 'raw',
    },
    transformOutAction: {
      key: 'transformOutAction',
      kind: 'raw',
    },
    validateValueAction: {
      key: 'validateValueAction',
      kind: 'raw',
    },
  },
  genericSlots: {
    label: {
      key: 'label',
      kind: 'region',
      regionKey: 'label',
      valueFallback: true,
    },
  },
};

export const detailFieldRenderer: RendererDefinition = {
  type: 'detail-field',
  wrap: true,
  slots: {
    viewer: {
      key: 'viewer',
      kind: 'region',
      regionKey: 'viewer',
    },
    content: {
      key: 'content',
      kind: 'region',
      regionKey: 'content',
    },
    triggerLabel: {
      key: 'triggerLabel',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    readOnly: {
      key: 'readOnly',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    surface: {
      key: 'surface',
      kind: 'raw',
    },
    transformInAction: {
      key: 'transformInAction',
      kind: 'raw',
    },
    validateValueAction: {
      key: 'validateValueAction',
      kind: 'raw',
    },
    transformOutAction: {
      key: 'transformOutAction',
      kind: 'raw',
    },
  },
  genericSlots: {
    label: {
      key: 'label',
      kind: 'region',
      regionKey: 'label',
      valueFallback: true,
    },
  },
};
