import type { RendererDefinition } from '@nop-chaos/flux-core';
import { crudComponentCapabilityContracts } from './contracts.js';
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
  componentCapabilityContracts: crudComponentCapabilityContracts,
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
          rows: { kind: 'array', item: { kind: 'unknown' } },
        },
        optional: ['total', 'query', 'pagination', 'sort', 'filters', 'visibleColumnNames', 'rows'],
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
