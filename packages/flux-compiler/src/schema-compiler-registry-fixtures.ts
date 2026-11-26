import { createRendererRegistry, type RendererDefinition } from '@nop-chaos/flux-core';
import { createExpressionCompiler, createFormulaCompiler } from '@nop-chaos/flux-formula';
import { createSchemaCompiler } from './index.js';

const tableColumnsShape = {
  kind: 'array' as const,
  item: {
    kind: 'schema-definition' as const,
    fieldRules: {
      label: { kind: 'region' as const, regionKey: 'labelRegionKey' },
      buttons: {
        kind: 'region' as const,
        regionKey: 'buttonsRegionKey',
        params: ['record', 'index'],
        isolate: true,
      },
      cell: {
        kind: 'region' as const,
        regionKey: 'cellRegionKey',
        params: ['record', 'index'],
        isolate: true,
      },
      body: {
        kind: 'region' as const,
        regionKey: 'quickEditBodyRegionKey',
        regionKeySuffix: 'quickEditBody',
      },
    },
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
      shape: tableColumnsShape,
      authoring: { displayName: 'Columns' },
    },
  },
};

export const crudRenderer: RendererDefinition = {
  unknownPropPolicy: 'closed',

  type: 'crud',
  rendererClass: 'flux-owner-renderer',
  rendererTraits: ['semantic-owner', 'composite'],
  slots: {
    queryForm: {
      key: 'queryForm',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    toolbar: {
      key: 'toolbar',
      kind: 'region',
    },
    listActions: {
      key: 'listActions',
      kind: 'region',
    },
    footerToolbar: {
      key: 'footerToolbar',
      kind: 'region',
    },
    empty: {
      key: 'empty',
      kind: 'region',
      regionKey: 'empty',
      valueFallback: true,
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
    columns: {
      key: 'columns',
      kind: 'prop',
      shape: tableColumnsShape,
      authoring: { displayName: 'Columns' },
    },
  },
};

export const dataSourceRenderer: RendererDefinition = {
  type: 'data-source',
  compilation: {
    artifacts: ['data-source'],
  },
};

export const localDataRendererDefinitions: RendererDefinition[] = [
  tableRenderer,
  crudRenderer,
  dataSourceRenderer,
];

export const textRenderer: RendererDefinition = {
  type: 'text',
};

export const pageRenderer: RendererDefinition = {
  type: 'page',
  slots: {
    body: {
      key: 'body',
      kind: 'region',
      regionKey: 'body',
    },
  },
};

export const cardRenderer: RendererDefinition = {
  type: 'card',
  slots: {
    body: {
      key: 'body',
      kind: 'region',
      regionKey: 'body',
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

export const actionButtonRenderer: RendererDefinition = {
  type: 'action-button',
  slots: {
    onClick: {
      key: 'onClick',
      kind: 'event',
    },
  },
};

export const importHostRenderer: RendererDefinition = {
  type: 'import-host',
};

export const formRenderer: RendererDefinition = {
  type: 'form',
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
  },
  scopePolicy: 'form',
  validation: {
    kind: 'container',
  },
  validationDefaults: {
    defaultChildContractMode: 'ignore',
  },
};

export const inputRenderer: RendererDefinition = {
  type: 'input-text',
  validation: {
    kind: 'field',
    getFieldPath(schema) {
      return typeof schema.name === 'string' ? schema.name : undefined;
    },
    collectRules() {
      return [];
    },
  },
};

export function createTestCompiler(definitions: RendererDefinition[]) {
  const registry = createRendererRegistry(definitions);
  return createSchemaCompiler({
    registry,
    expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
  });
}
