import type { RendererDefinition, Slot, SlotKey } from '@nop-chaos/flux-core';
import { validateTableSchema } from '../data-schema-validation.js';
import { TableRenderer } from '../table-renderer.js';
import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import type { TableSchema } from '../schemas.js';
import { tableDefinitionSlotsA } from './table-slots-a.js';
import { tableDefinitionSlotsB } from './table-slots-b.js';

const tableRendererDefinition: RendererDefinition = {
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
    ...tableDefinitionSlotsA,
    ...tableDefinitionSlotsB,
  } satisfies Record<SlotKey<TableSchema>, Slot>,
};

export const tableRendererBinding: RendererBinding = bindComponent(
  tableRendererDefinition,
  TableRenderer,
);
