import type { CapabilityContract } from '@nop-chaos/flux-core';

export const crudComponentCapabilityContracts: readonly CapabilityContract[] = [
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
      id: 'setSelection',
      displayName: 'Set Selection',
      description:
        'Replace the CRUD-owned selection with the given row keys (table setSelection handle parity, used by post-action chains such as batch write-backs). Args stay permissive (kind: unknown) matching the table setSelection contract — template-evaluated payloads may arrive in the preserve-literal envelope.',
      args: { kind: 'unknown' },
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
];
