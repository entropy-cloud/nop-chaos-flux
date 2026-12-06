import type { RendererDefinition } from '@nop-chaos/flux-core';
import { CrudRenderer } from '../crud-renderer.js';
import { transformCrudAuthoringSchema, validateCrudSchema } from '../data-schema-validation.js';
import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import { crudDefinitionSlotsA } from './slots-a.js';
import { crudDefinitionSlotsB } from './slots-b.js';
import { crudDefinitionSlotsC } from './slots-c.js';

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
    ...crudDefinitionSlotsA,
    ...crudDefinitionSlotsB,
    ...crudDefinitionSlotsC,
  },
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
