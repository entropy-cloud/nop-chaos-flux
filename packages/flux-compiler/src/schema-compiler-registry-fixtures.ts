import {
  createRendererRegistry,
  type RendererDefinition,
} from '@nop-chaos/flux-core';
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

export const tableRenderer: RendererDefinition = {unknownPropPolicy: 'closed',
  
  type: 'table',
  fields: [
    { key: 'onRowClick', kind: 'event' },
    { key: 'onSortChange', kind: 'event' },
    { key: 'onFilterChange', kind: 'event' },
    { key: 'onPageChange', kind: 'event' },
    { key: 'onSelectionChange', kind: 'event' },
    { key: 'onRefresh', kind: 'event' },
    { key: 'empty', kind: 'region', valueFallback: true, regionKey: 'empty' },
    { key: 'loadingContent', kind: 'region', valueFallback: true, regionKey: 'loading' },
    {
      key: 'columns',
      kind: 'prop',
      contract: {
        shape: tableColumnsShape,
        displayName: 'Columns',
      },
    },
  ],
};

export const crudRenderer: RendererDefinition = {unknownPropPolicy: 'closed',
  
  type: 'crud',
  rendererClass: 'flux-owner-renderer',
  rendererTraits: ['semantic-owner', 'composite'],
  fields: [
    { key: 'queryForm', kind: 'prop' },
    { key: 'toolbar', kind: 'region' },
    { key: 'listActions', kind: 'region' },
    { key: 'footerToolbar', kind: 'region' },
    { key: 'empty', kind: 'region', valueFallback: true, regionKey: 'empty' },
    { key: 'onRowClick', kind: 'event' },
    { key: 'onSelectionChange', kind: 'event' },
    { key: 'onRefresh', kind: 'event' },
    {
      key: 'columns',
      kind: 'prop',
      contract: {
        shape: tableColumnsShape,
        displayName: 'Columns',
      },
    },
  ],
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
  fields: [{ key: 'body', kind: 'region', regionKey: 'body' }],
};

export const cardRenderer: RendererDefinition = {
  type: 'card',
  fields: [
    { key: 'title', kind: 'region', valueFallback: true, regionKey: 'title' },
    { key: 'body', kind: 'region', regionKey: 'body' },
  ],
};

export const actionButtonRenderer: RendererDefinition = {
  type: 'action-button',
  fields: [{ key: 'onClick', kind: 'event' }],
};

export const importHostRenderer: RendererDefinition = {
  type: 'import-host',
};

export const formRenderer: RendererDefinition = {
  type: 'form',
  fields: [
    { key: 'body', kind: 'region', regionKey: 'body' },
    { key: 'actions', kind: 'region', regionKey: 'actions' },
  ],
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
