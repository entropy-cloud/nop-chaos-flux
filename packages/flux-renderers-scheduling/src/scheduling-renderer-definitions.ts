import type { RendererDefinition, Slot, SlotKey } from '@nop-chaos/flux-core';
import type { GanttSchema, KanbanSchema, CalendarSchema, BarcodeInputSchema } from './schemas.js';
import { schedulingAuxRendererBindings } from './scheduling-renderer-definitions-aux.js';
import { Gantt } from './gantt/gantt.js';
import { KanbanBoard } from './kanban/kanban-board.js';

import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
export const schedulingRendererBindings: RendererBinding[] = [
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'gantt',
      displayName: 'Gantt',
      category: 'data',
      sourcePackage: '@nop-chaos/flux-renderers-scheduling',
      defaultSchema: { type: 'gantt' },

      componentCapabilityContracts: [
        {
          id: 'zoomIn',
          displayName: 'Zoom In',
          description: 'Zoom the timeline in one level.',
        },
        {
          id: 'zoomOut',
          displayName: 'Zoom Out',
          description: 'Zoom the timeline out one level.',
        },
        {
          id: 'scrollToToday',
          displayName: 'Scroll To Today',
          description: 'Scroll the timeline to today.',
        },
        {
          id: 'scrollToTask',
          displayName: 'Scroll To Task',
          description: 'Scroll the timeline to the target task.',
          args: {
            kind: 'object',
            fields: {
              taskId: { kind: 'union', anyOf: [{ kind: 'string' }, { kind: 'number' }] },
            },
          },
        },
      ],
      slots: {
        tasks: {
          key: 'tasks',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        links: {
          key: 'links',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        resources: {
          key: 'resources',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        assignments: {
          key: 'assignments',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        columns: {
          key: 'columns',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        zoomLevels: {
          key: 'zoomLevels',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        defaultZoom: {
          key: 'defaultZoom',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        cellWidth: {
          key: 'cellWidth',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        taskBarHeight: {
          key: 'taskBarHeight',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        showWeekends: {
          key: 'showWeekends',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Show Weekends' },
        },
        showToday: {
          key: 'showToday',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Show Today' },
        },
        draggable: {
          key: 'draggable',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Draggable' },
        },
        editable: {
          key: 'editable',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Editable' },
        },
        linkable: {
          key: 'linkable',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Linkable' },
        },
        taskBar: {
          key: 'taskBar',
          kind: 'region',
          regionKey: 'taskBar',
          params: ['task'],
        },
        toolbar: {
          key: 'toolbar',
          kind: 'region',
          regionKey: 'toolbar',
        },
        editor: {
          key: 'editor',
          kind: 'region',
          regionKey: 'editor',
          params: ['task', 'onSave', 'onCancel'],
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
          valueFallback: true,
        },
        text: {
          key: 'text',
          kind: 'region',
          regionKey: 'text',
          params: ['task'],
        },
        start: {
          key: 'start',
          kind: 'region',
          regionKey: 'start',
          params: ['task'],
        },
        end: {
          key: 'end',
          kind: 'region',
          regionKey: 'end',
          params: ['task'],
        },
        duration: {
          key: 'duration',
          kind: 'region',
          regionKey: 'duration',
          params: ['task'],
        },
        predecessor: {
          key: 'predecessor',
          kind: 'region',
          regionKey: 'predecessor',
          params: ['task'],
        },
        onTaskClick: {
          key: 'onTaskClick',
          kind: 'event',
        },
        onTaskDoubleClick: {
          key: 'onTaskDoubleClick',
          kind: 'event',
        },
        onTaskDragEnd: {
          key: 'onTaskDragEnd',
          kind: 'event',
        },
        onTaskEdit: {
          key: 'onTaskEdit',
          kind: 'event',
        },
        onLinkClick: {
          key: 'onLinkClick',
          kind: 'event',
        },
        onLinkDragEnd: {
          key: 'onLinkDragEnd',
          kind: 'event',
        },
        onEmptyCellClick: {
          key: 'onEmptyCellClick',
          kind: 'event',
        },
        onZoomChange: {
          key: 'onZoomChange',
          kind: 'event',
        },
        onScroll: {
          key: 'onScroll',
          kind: 'event',
        },
        toolbarClassName: {
          key: 'toolbarClassName',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        taskBarClassName: {
          key: 'taskBarClassName',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        editorClassName: {
          key: 'editorClassName',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        emptyClassName: {
          key: 'emptyClassName',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        zoomIn: {
          key: 'zoomIn',
          kind: 'reaction',
        },
        zoomOut: {
          key: 'zoomOut',
          kind: 'reaction',
        },
        scrollToToday: {
          key: 'scrollToToday',
          kind: 'reaction',
        },
        scrollToTask: {
          key: 'scrollToTask',
          kind: 'reaction',
        },
      } satisfies Record<SlotKey<GanttSchema>, Slot>,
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
    },
    Gantt,
  ),
  bindComponent(
    {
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
        statusPath: {
          key: 'statusPath',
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
    },
    KanbanBoard,
  ),
  ...schedulingAuxRendererBindings,
];

export const schedulingRendererDefinitions: RendererDefinition[] = schedulingRendererBindings.map(
  (binding) => binding.definition,
);

export type SchedulingRendererSchema =
  | GanttSchema
  | KanbanSchema
  | CalendarSchema
  | BarcodeInputSchema;
