import { defineRendererFamily } from '@nop-chaos/flux-core';
import type { Slot, SlotKey } from '@nop-chaos/flux-core';
import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import { CardsRenderer } from './cards-renderer.js';
import type { CardsSchema } from './schemas.js';

const defineContentRenderer = defineRendererFamily({
  sourcePackage: '@nop-chaos/flux-renderers-content',
  defaultSchema: (type) => ({ type }),
});

// M3 (plan 2026-11-27-mmr-m3 Phase 2): extracted from
// content-renderer-definitions.ts (oversized-code-files split by responsibility)
// when the cards contract grew the scope-pagination slots.
export const cardsRendererBinding: RendererBinding = bindComponent(
  defineContentRenderer({
    unknownPropPolicy: 'closed',

    type: 'cards',
    displayName: 'Cards',
    category: 'data',
    slots: {
      items: {
        key: 'items',
        kind: 'prop',
        shape: { kind: 'array', item: { kind: 'unknown' } },
        authoring: {
          displayName: 'Items',
          description:
            'The single collection field: the array of records rendered through the card region.',
          editorType: 'expression',
        },
      },
      columns: {
        key: 'columns',
        kind: 'prop',
        shape: { kind: 'unknown' },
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
            'Field used to derive a stable per-card key. Falls back to the card index when absent.',
          editorType: 'expression',
          defaultValue: 'id',
        },
      },
      pagination: {
        key: 'pagination',
        kind: 'prop',
        shape: {
          kind: 'object',
          fields: {
            enabled: { kind: 'boolean' },
            pageSize: { kind: 'number' },
            currentPage: { kind: 'number' },
            total: { kind: 'number' },
          },
          optional: ['enabled', 'pageSize', 'currentPage', 'total'],
        },
        authoring: {
          displayName: 'Pagination',
          description:
            'Page-mode slicing configuration. Opt-in via enabled. Cards renders no pagination UI — the page advances by scope/action writes (CRUD carrier: the crud footer writes the shared scope path).',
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
            'Where pagination interaction state lives. local = seeded page state; controlled = pure view of pagination.currentPage; scope = read paginationStatePath.',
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
            'Scope path holding { currentPage, pageSize } (scope ownership). The CRUD carrier binds the crud-owned path so footer pagination drives the carrier without remounting.',
        },
      },
      onItemClick: {
        key: 'onItemClick',
        kind: 'event',
        payload: {
          kind: 'object',
          fields: {
            type: { kind: 'literal', value: 'cards:item-click' },
            item: { kind: 'unknown' },
            index: { kind: 'number' },
            key: { kind: 'string' },
          },
        },
        authoring: {
          displayName: 'On Item Click',
          description:
            "Dispatched when a card is clicked. Payload: { type: 'cards:item-click', item, index, key }. The action scope is the per-card scope, so item/index are also reachable as scope values.",
        },
      },
      onSelectionChange: {
        key: 'onSelectionChange',
        kind: 'event',
        payload: {
          kind: 'object',
          fields: {
            type: { kind: 'literal', value: 'cards:selection-change' },
            selectedKeys: { kind: 'array', item: { kind: 'string' } },
            selectionMode: { kind: 'string' },
          },
        },
        authoring: {
          displayName: 'On Selection Change',
          description:
            "Dispatched when the local selection changes. Payload: { type: 'cards:selection-change', selectedKeys, selectionMode }.",
        },
      },
      card: {
        key: 'card',
        kind: 'region',
        params: ['item', 'index'],
        isolate: false,
      },
      empty: {
        key: 'empty',
        kind: 'region',
        regionKey: 'empty',
        valueFallback: true,
      },
    } satisfies Record<SlotKey<CardsSchema>, Slot>,
  }),
  CardsRenderer,
);
