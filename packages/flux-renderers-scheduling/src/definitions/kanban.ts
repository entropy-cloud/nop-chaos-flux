import type { RendererDefinition, Slot, SlotKey } from '@nop-chaos/flux-core';
import { bindComponent } from '@nop-chaos/flux-react';
import { createLazyRendererComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import type { KanbanSchema } from '../schemas.js';

// 统一延迟加载机制（flux-react createLazyRendererComponent，3d 同构）：实现组件经
// 动态 import 落独立异步 chunk，注册路径禁止静态触达实现。
const LazyKanbanBoard = createLazyRendererComponent<KanbanSchema>(() =>
  import('../kanban/kanban-board.js').then((m) => m.KanbanBoard),
  { rendererType: 'kanban' },
);

const kanbanRendererDefinition: RendererDefinition =     {
      unknownPropPolicy: 'closed',

      type: 'kanban',
      displayName: 'Kanban',
      category: 'scheduling',
      sourcePackage: '@nop-chaos/flux-renderers-scheduling',
      defaultSchema: { type: 'kanban' },

      componentCapabilityContracts: [
        {
          id: 'scrollToCard',
          displayName: 'Scroll To Card',
          description: 'Scroll the board so the target card is visible.',
          args: { kind: 'object', fields: { cardId: { kind: 'string' } } },
        },
        {
          id: 'scrollToColumn',
          displayName: 'Scroll To Column',
          description: 'Scroll the board so the target column is visible.',
          args: { kind: 'object', fields: { columnId: { kind: 'string' } } },
        },
        {
          id: 'addCard',
          displayName: 'Add Card',
          description: 'Insert a card into the target column (optionally at an index).',
          args: {
            kind: 'object',
            fields: {
              columnId: { kind: 'string' },
              card: { kind: 'object', fields: {} },
              options: {
                kind: 'object',
                fields: { index: { kind: 'number' } },
                optional: ['index'],
              },
            },
          },
        },
        {
          id: 'removeCard',
          displayName: 'Remove Card',
          description: 'Remove the target card from the board.',
          args: { kind: 'object', fields: { cardId: { kind: 'string' } } },
        },
        {
          id: 'moveCard',
          displayName: 'Move Card',
          description: 'Move the target card to a column at a data index.',
          args: {
            kind: 'object',
            fields: {
              cardId: { kind: 'string' },
              toColumnId: { kind: 'string' },
              toIndex: { kind: 'number' },
            },
          },
        },
        {
          id: 'collapseColumn',
          displayName: 'Collapse Column',
          description: 'Collapse or expand the target column.',
          args: {
            kind: 'object',
            fields: { columnId: { kind: 'string' }, collapsed: { kind: 'boolean' } },
          },
        },
        {
          id: 'getData',
          displayName: 'Get Data',
          description: 'Return a snapshot of the current board data.',
          result: { kind: 'object', fields: {} },
        },
      ],
      slots: {
        data: {
          key: 'data',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        configMap: {
          key: 'configMap',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        columnsConfig: {
          key: 'columnsConfig',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        columnHeader: {
          key: 'columnHeader',
          kind: 'region',
          regionKey: 'columnHeader',
        },
        columnHeaderToolbar: {
          key: 'columnHeaderToolbar',
          kind: 'region',
          regionKey: 'columnHeaderToolbar',
        },
        columnAggregate: {
          key: 'columnAggregate',
          kind: 'prop',
          shape: {
            kind: 'object',
            fields: {
              fn: {
                kind: 'union',
                anyOf: ['sum', 'avg', 'min', 'max', 'count'].map((v) => ({
                  kind: 'literal',
                  value: v,
                })),
              },
              field: { kind: 'string' },
              label: { kind: 'string' },
            },
            optional: ['field', 'label'],
          },
          authoring: {
            displayName: 'Column Aggregate',
            description:
              'Board-level per-column header aggregate: each column aggregates its own filtered card set into the default header. fn count ignores field; sum/avg/min/max read card data[field] and skip non-numeric values ("-" fallback when none).',
          },
        },
        cardTemplate: {
          key: 'cardTemplate',
          kind: 'region',
          regionKey: 'cardTemplate',
          params: ['card', 'column', 'index'],
        },
        columnFooter: {
          key: 'columnFooter',
          kind: 'region',
          regionKey: 'columnFooter',
        },
        empty: {
          key: 'empty',
          kind: 'region',
          regionKey: 'empty',
        },
        loading: {
          key: 'loading',
          kind: 'region',
          regionKey: 'loading',
        },
        filterText: {
          key: 'filterText',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        headerClassName: {
          key: 'headerClassName',
          kind: 'prop',
          shape: { kind: 'unknown' },
          authoring: {
            displayName: 'Header Class Name',
            description: 'Board-level column header class, aligned with calendar.headerClassName.',
          },
        },
        filterCard: {
          key: 'filterCard',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        filterTags: {
          key: 'filterTags',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        columnWidth: {
          key: 'columnWidth',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        columnDraggable: {
          key: 'columnDraggable',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Column Draggable' },
        },
        draggable: {
          key: 'draggable',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Draggable' },
        },
        keyboardReorder: {
          key: 'keyboardReorder',
          kind: 'prop',
          shape: { kind: 'unknown' },
          authoring: { displayName: 'Keyboard Reorder' },
        },
        wipStrict: {
          key: 'wipStrict',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'WIP Strict' },
        },
        collapsedStatePath: {
          key: 'collapsedStatePath',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        collapsedOwnership: {
          key: 'collapsedOwnership',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: ['local', 'controlled', 'scope'].map((v) => ({ kind: 'literal', value: v })),
          },
          authoring: {
            displayName: 'Collapsed Ownership',
            editorType: 'select',
            defaultValue: 'local',
          },
        },
        columnHeaderClassName: {
          key: 'columnHeaderClassName',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        cardClassName: {
          key: 'cardClassName',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        columnFooterClassName: {
          key: 'columnFooterClassName',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        boardOwnership: {
          key: 'boardOwnership',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: ['local', 'controlled', 'scope'].map((v) => ({ kind: 'literal', value: v })),
          },
          authoring: {
            displayName: 'Kanban Ownership',
            editorType: 'select',
            defaultValue: 'local',
          },
        },
        boardStatePath: {
          key: 'boardStatePath',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        onCardMove: {
          key: 'onCardMove',
          kind: 'event',
        },
        onCardClick: {
          key: 'onCardClick',
          kind: 'event',
        },
        onColumnReorder: {
          key: 'onColumnReorder',
          kind: 'event',
        },
        onColumnClick: {
          key: 'onColumnClick',
          kind: 'event',
        },
        onCardAdd: {
          key: 'onCardAdd',
          kind: 'event',
        },
        onCardRemove: {
          key: 'onCardRemove',
          kind: 'event',
        },
        onColumnAdd: {
          key: 'onColumnAdd',
          kind: 'event',
        },
      } satisfies Record<SlotKey<KanbanSchema>, Slot>,
      genericSlots: {
        onMount: {
          key: 'onMount',
          kind: 'event',
        },
        onUnmount: {
          key: 'onUnmount',
          kind: 'event',
        },
      },
    };

export const kanbanRendererBinding: RendererBinding = bindComponent(
  kanbanRendererDefinition,
  LazyKanbanBoard,
);
