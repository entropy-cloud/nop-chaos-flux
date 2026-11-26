import type { RendererDefinition } from '@nop-chaos/flux-core';
import { createRendererRegistry } from '@nop-chaos/flux-core';
import { createExpressionCompiler, createFormulaCompiler } from '@nop-chaos/flux-formula';
import { createSchemaCompiler } from './index.js';

export function createCompiler(...definitions: RendererDefinition[]) {
  return createSchemaCompiler({
    registry: createRendererRegistry(definitions),
    expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
  });
}

export const noop = () => null;

export function compileNode(
  compiler: ReturnType<typeof createSchemaCompiler>,
  schema: Record<string, unknown>,
) {
  const compiled = compiler.compile(schema as any);
  return Array.isArray(compiled.root) ? compiled.root[0] : compiled.root;
}

export const dialogRenderer: RendererDefinition = {
  type: 'dialog',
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
    onOpen: {
      key: 'onOpen',
      kind: 'event',
    },
    onClose: {
      key: 'onClose',
      kind: 'event',
    },
    container: {
      key: 'container',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    showMask: {
      key: 'showMask',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
  },
  genericSlots: {
    title: {
      key: 'title',
      kind: 'region',
      regionKey: 'title',
      valueFallback: true,
    },
  },
};

export const drawerRenderer: RendererDefinition = {
  type: 'drawer',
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
    onOpen: {
      key: 'onOpen',
      kind: 'event',
    },
    onClose: {
      key: 'onClose',
      kind: 'event',
    },
    container: {
      key: 'container',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    showMask: {
      key: 'showMask',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
  },
  genericSlots: {
    title: {
      key: 'title',
      kind: 'region',
      regionKey: 'title',
      valueFallback: true,
    },
  },
};

export const buttonRenderer: RendererDefinition = {
  unknownPropPolicy: 'closed',

  type: 'button',
  slots: {
    onClick: {
      key: 'onClick',
      kind: 'event',
    },
    variant: {
      key: 'variant',
      kind: 'prop',
      shape: { kind: 'union', anyOf: [{ kind: 'literal', value: 'default' }] },
      authoring: { displayName: 'Variant' },
    },
    size: {
      key: 'size',
      kind: 'prop',
      shape: { kind: 'union', anyOf: [{ kind: 'literal', value: 'default' }] },
      authoring: { displayName: 'Size' },
    },
  },
  genericSlots: {
    label: {
      key: 'label',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: { displayName: 'Label' },
    },
    disabled: {
      key: 'disabled',
      kind: 'prop',
      shape: { kind: 'boolean' },
      authoring: { displayName: 'Disabled' },
    },
  },
};

export const loopRenderer: RendererDefinition = {
  type: 'loop',
  defaultSchema: { type: 'loop', body: [] },
  slots: {
    empty: {
      key: 'empty',
      kind: 'region',
      regionKey: 'empty',
    },
    items: {
      key: 'items',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    itemName: {
      key: 'itemName',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    indexName: {
      key: 'indexName',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    keyName: {
      key: 'keyName',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    itemData: {
      key: 'itemData',
      kind: 'prop',
      shape: { kind: 'unknown' },
      lazyEval: true,
      params: ['item', 'index', 'key'],
    },
    keyBy: {
      key: 'keyBy',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    body: {
      key: 'body',
      kind: 'region',
      params: ['item', 'index'],
    },
  },
};

export const recurseRenderer: RendererDefinition = {
  type: 'recurse',
  slots: {
    items: {
      key: 'items',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    itemName: {
      key: 'itemName',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    indexName: {
      key: 'indexName',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    keyName: {
      key: 'keyName',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    itemData: {
      key: 'itemData',
      kind: 'prop',
      shape: { kind: 'unknown' },
      lazyEval: true,
      params: ['item', 'index', 'key'],
    },
    keyBy: {
      key: 'keyBy',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    maxDepth: {
      key: 'maxDepth',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
  },
};

export const tabsRenderer: RendererDefinition = {
  unknownPropPolicy: 'closed',

  type: 'tabs',
  slots: {
    toolbar: {
      key: 'toolbar',
      kind: 'region',
      regionKey: 'toolbar',
    },
    onChange: {
      key: 'onChange',
      kind: 'event',
    },
    items: {
      key: 'items',
      kind: 'prop',
      shape: {
        kind: 'array',
        item: {
          kind: 'schema-definition',
          fieldRules: {
            label: { kind: 'region', regionKey: 'labelRegionKey' },
            title: {
              kind: 'region',
              regionKey: 'titleRegionKey',
              params: ['item', 'index', 'key'],
              isolate: true,
            },
            body: {
              kind: 'region',
              regionKey: 'bodyRegionKey',
              params: ['item', 'index', 'key'],
              isolate: true,
            },
            toolbar: {
              kind: 'region',
              regionKey: 'toolbarRegionKey',
              params: ['item', 'index', 'key'],
              isolate: true,
            },
            disabled: 'literal',
          },
        },
      },
      authoring: { displayName: 'Items' },
    },
  },
};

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

export { crudRenderer } from './schema-compiler-prop-coverage-crud-fixture.js';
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
