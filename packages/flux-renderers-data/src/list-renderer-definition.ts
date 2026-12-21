import type { RendererDefinition, Slot, SlotKey } from '@nop-chaos/flux-core';
import { ListRenderer } from './list-renderer.js';

import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import type { ListSchema } from './schemas.js';
/**
 * RM-5 (plan 607) sibling-extraction precedent (wizard-renderer-definition /
 * w2a-data-composition-definitions): the list definition's absorbed event
 * contracts pushed `data-renderer-definitions.ts` past the 700-line lint cap.
 */
export const listRendererDefinition: RendererDefinition = {
  unknownPropPolicy: 'closed',

  type: 'list',
  displayName: 'List',
  category: 'data',
  sourcePackage: '@nop-chaos/flux-renderers-data',
  componentCapabilityContracts: [
    {
      id: 'gotoPage',
      displayName: 'Goto Page',
      description:
        'Clamp and apply a new current page (local/scope ownership). Returns the pagination snapshot. No-op for controlled ownership.',
      args: { kind: 'object', fields: { page: { kind: 'number' } } },
      result: {
        kind: 'object',
        fields: {
          currentPage: { kind: 'number' },
          pageSize: { kind: 'number' },
          totalPages: { kind: 'number' },
          total: { kind: 'number' },
        },
      },
    },
    {
      id: 'getPagination',
      displayName: 'Get Pagination',
      description:
        'Return the current pagination snapshot { currentPage, pageSize, totalPages, total }.',
      result: {
        kind: 'object',
        fields: {
          currentPage: { kind: 'number' },
          pageSize: { kind: 'number' },
          totalPages: { kind: 'number' },
          total: { kind: 'number' },
        },
      },
    },
  ],
  slots: {
    items: {
      key: 'items',
      kind: 'prop',
      shape: { kind: 'array', item: { kind: 'unknown' } },
      authoring: {
        displayName: 'Items',
        description:
          'The single collection field: the array of records rendered through the item region.',
        editorType: 'expression',
      },
    },
    selectionMode: {
      key: 'selectionMode',
      kind: 'prop',
      shape: {
        kind: 'union',
        anyOf: [
          { kind: 'literal', value: 'none' },
          { kind: 'literal', value: 'single' },
          { kind: 'literal', value: 'multiple' },
        ],
      },
      authoring: {
        displayName: 'Selection Mode',
        description:
          'Selection ownership is local controlled state. "none" disables selection, "single" is mutually exclusive, "multiple" accumulates.',
        editorType: 'select',
        defaultValue: 'none',
      },
    },
    keyField: {
      key: 'keyField',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: {
        displayName: 'Key Field',
        description:
          'Field used to derive a stable per-item key for selection and React reconciliation. Falls back to the item index when absent.',
        editorType: 'expression',
        defaultValue: 'id',
      },
    },
    optionRow: {
      key: 'optionRow',
      kind: 'prop',
      shape: { kind: 'object', fields: {} },
      authoring: {
        displayName: 'Option Row',
        description:
          'Interaction-state channel for rows: `value` selected-value binding (owner scope, array = any-match), `valueField` compared item field (default keyField), `selectedClass` schema class for the selected state. Emits data-option-row / data-state / data-selected / aria-selected markers; absent optionRow keeps legacy output.',
        editorType: 'object',
      },
    },
    pagination: {
      key: 'pagination',
      kind: 'prop',
      shape: { kind: 'object', fields: {} },
      authoring: {
        displayName: 'Pagination',
        description:
          'Pagination / infinite-scroll configuration. Opt-in via enabled. List never owns a request: data flows via onPageChange/onLoadMore → action graph → data-source → scope items (request-sink).',
        editorType: 'object',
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
        description:
          'Where pagination interaction state lives. local = list holds currentPage; controlled = pure view driven by pagination.currentPage; scope = read/write paginationStatePath.',
        editorType: 'select',
        defaultValue: 'local',
      },
    },
    paginationStatePath: {
      key: 'paginationStatePath',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: {
        displayName: 'Pagination State Path',
        description:
          'Scope path holding { currentPage, pageSize } for scope ownership. Missing path degrades with a dev warning (no crash).',
        editorType: 'expression',
      },
    },
    pageSizeStatePath: {
      key: 'pageSizeStatePath',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: {
        displayName: 'Page Size State Path',
        description: 'Optional separate scope path for pageSize (scope ownership).',
        editorType: 'expression',
      },
    },
    onItemClick: {
      key: 'onItemClick',
      kind: 'event',
      payload: {
        kind: 'object',
        fields: {
          item: { kind: 'unknown' },
          index: { kind: 'number' },
          key: { kind: 'string' },
        },
      },
      authoring: {
        displayName: 'On Item Click',
        description:
          'Dispatched when a list item is clicked. Payload: { item, index, key }. The action scope is the per-item scope, so item/index are also reachable as scope values.',
      },
    },
    onSelectionChange: {
      key: 'onSelectionChange',
      kind: 'event',
      payload: {
        kind: 'object',
        fields: {
          selectedKeys: { kind: 'array', item: { kind: 'string' } },
          selectionMode: { kind: 'string' },
        },
      },
      authoring: {
        displayName: 'On Selection Change',
        description:
          'Dispatched when the local selection changes. Payload: { selectedKeys, selectionMode }.',
      },
    },
    reorderable: {
      key: 'reorderable',
      kind: 'prop',
      shape: { kind: 'boolean' },
      authoring: {
        displayName: 'Reorderable',
        description:
          'Drag-reorder switch (defaults to false). Gated: requires stable explicit keys, non-paged pagination, and no windowing — violations disable reorder with a dev warning (design.md §4).',
        editorType: 'switch',
        defaultValue: false,
      },
    },
    onReorder: {
      key: 'onReorder',
      kind: 'event',
      payload: {
        kind: 'object',
        fields: {
          type: { kind: 'string' },
          items: { kind: 'array', item: { kind: 'unknown' } },
          keys: { kind: 'array', item: { kind: 'string' } },
        },
      },
      authoring: {
        displayName: 'On Reorder',
        description:
          'Dispatched after a reorder drop or keyboard move. Payload: { type, items, keys }. Host writes scope `items` back (design.md §8).',
      },
    },
    onPageChange: {
      key: 'onPageChange',
      kind: 'event',
      payload: {
        kind: 'object',
        fields: {
          currentPage: { kind: 'number' },
          pageSize: { kind: 'number' },
          totalPages: { kind: 'number' },
          total: { kind: 'number' },
        },
      },
      authoring: {
        displayName: 'On Page Change',
        description:
          'Dispatched when the list actively changes its resolved current page (capability gotoPage or infinite load-more). Payload: { currentPage, pageSize, totalPages, total }. Pure passive scope/controlled reads do not dispatch.',
      },
    },
    onLoadMore: {
      key: 'onLoadMore',
      kind: 'event',
      payload: {
        kind: 'object',
        fields: {
          currentPage: { kind: 'number' },
          pageSize: { kind: 'number' },
          total: { kind: 'number' },
        },
      },
      authoring: {
        displayName: 'On Load More',
        description:
          'Dispatched when the infinite sentinel intersects (bottom reached). Payload: { currentPage, pageSize, total }. List never self-requests; the host advances the page and appends items to scope.',
      },
    },
    item: {
      key: 'item',
      kind: 'region',
      params: ['item', 'index'],
      paramsAmbient: true,
      isolate: false,
    },
    empty: {
      key: 'empty',
      kind: 'region',
      regionKey: 'empty',
      valueFallback: true,
    },
  } satisfies Record<SlotKey<ListSchema>, Slot>,
};

export const listRendererBinding: RendererBinding = bindComponent(
  listRendererDefinition,
  ListRenderer,
);
