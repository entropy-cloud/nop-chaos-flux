import type { RendererDefinition } from '@nop-chaos/flux-core';
import type { GanttSchema, KanbanSchema, CalendarSchema, BarcodeInputSchema } from './schemas.js';
import { Calendar } from './calendar/calendar.js';
import { Gantt } from './gantt/gantt.js';
import { KanbanBoard } from './kanban/kanban-board.js';
import { BarcodeInputRenderer } from './barcode-input/barcode-input.js';
import { barcodeInputFieldRules, createBarcodeInputFieldValidation } from './barcode-input/barcode-input-schemas.js';

import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
export const schedulingRendererBindings: RendererBinding[] = [  bindComponent({unknownPropPolicy: 'closed',
    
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
    fields: [
      { key: 'tasks', kind: 'prop' },
      { key: 'links', kind: 'prop' },
      { key: 'resources', kind: 'prop' },
      { key: 'assignments', kind: 'prop' },
      { key: 'columns', kind: 'prop' },
      { key: 'zoomLevels', kind: 'prop' },
      { key: 'defaultZoom', kind: 'prop' },
      { key: 'cellWidth', kind: 'prop' },
      { key: 'taskBarHeight', kind: 'prop' },
      { key: 'showWeekends', kind: 'prop', contract: { displayName: 'Show Weekends', shape: { kind: 'boolean' } } },
      { key: 'showToday', kind: 'prop', contract: { displayName: 'Show Today', shape: { kind: 'boolean' } } },
      { key: 'draggable', kind: 'prop', contract: { displayName: 'Draggable', shape: { kind: 'boolean' } } },
      { key: 'editable', kind: 'prop', contract: { displayName: 'Editable', shape: { kind: 'boolean' } } },
      { key: 'linkable', kind: 'prop', contract: { displayName: 'Linkable', shape: { kind: 'boolean' } } },
      { key: 'taskBar', kind: 'region', regionKey: 'taskBar', params: ['task'] },
      { key: 'toolbar', kind: 'region', regionKey: 'toolbar' },
      { key: 'editor', kind: 'region', regionKey: 'editor', params: ['task', 'onSave', 'onCancel'] },
      { key: 'empty', kind: 'region', regionKey: 'empty' },
      { key: 'loading', kind: 'region', valueFallback: true, regionKey: 'loading' },
      { key: 'text', kind: 'region', regionKey: 'text', params: ['task'] },
      { key: 'start', kind: 'region', regionKey: 'start', params: ['task'] },
      { key: 'end', kind: 'region', regionKey: 'end', params: ['task'] },
      { key: 'duration', kind: 'region', regionKey: 'duration', params: ['task'] },
      { key: 'predecessor', kind: 'region', regionKey: 'predecessor', params: ['task'] },
      { key: 'onTaskClick', kind: 'event' },
      { key: 'onTaskDoubleClick', kind: 'event' },
      { key: 'onTaskDragEnd', kind: 'event' },
      { key: 'onTaskEdit', kind: 'event' },
      { key: 'onLinkClick', kind: 'event' },
      { key: 'onLinkDragEnd', kind: 'event' },
      { key: 'onEmptyCellClick', kind: 'event' },
      { key: 'onZoomChange', kind: 'event' },
      { key: 'onScroll', kind: 'event' },
      { key: 'onMount', kind: 'event' },
      { key: 'onUnmount', kind: 'event' },
      { key: 'toolbarClassName', kind: 'prop' },
      { key: 'taskBarClassName', kind: 'prop' },
      { key: 'editorClassName', kind: 'prop' },
      { key: 'emptyClassName', kind: 'prop' },
      { key: 'zoomIn', kind: 'reaction' },
      { key: 'zoomOut', kind: 'reaction' },
      { key: 'scrollToToday', kind: 'reaction' },
      { key: 'scrollToTask', kind: 'reaction' },
    ],
  }, Gantt),
  bindComponent({unknownPropPolicy: 'closed',
    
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
            options: { kind: 'object', fields: { index: { kind: 'number' } }, optional: ['index'] },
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
    fields: [
      { key: 'data', kind: 'prop' },
      { key: 'configMap', kind: 'prop' },
      // consumed: used in collapsedMap for controlled collapsed state
      { key: 'columnsConfig', kind: 'prop' },
      { key: 'columnHeader', kind: 'region', regionKey: 'columnHeader' },
      { key: 'columnHeaderToolbar', kind: 'region', regionKey: 'columnHeaderToolbar' },
      {
        key: 'columnAggregate',
        kind: 'prop',
        contract: {
          displayName: 'Column Aggregate',
          description:
            'Board-level per-column header aggregate: each column aggregates its own filtered card set into the default header. fn count ignores field; sum/avg/min/max read card data[field] and skip non-numeric values ("-" fallback when none).',
          shape: {
            kind: 'object',
            fields: {
              fn: {
                kind: 'union',
                anyOf: ['sum', 'avg', 'min', 'max', 'count'].map((v) => ({ kind: 'literal', value: v })),
              },
              field: { kind: 'string' },
              label: { kind: 'string' },
            },
            optional: ['field', 'label'],
          },
        },
      },
      { key: 'cardTemplate', kind: 'region', regionKey: 'cardTemplate', params: ['card', 'column', 'index'] },
      { key: 'columnFooter', kind: 'region', regionKey: 'columnFooter' },
      { key: 'empty', kind: 'region', regionKey: 'empty' },
      { key: 'loading', kind: 'region', regionKey: 'loading' },
      { key: 'filterText', kind: 'prop' },
      { key: 'filterCard', kind: 'prop' },
      { key: 'filterTags', kind: 'prop' },
      { key: 'columnWidth', kind: 'prop' },
      {
        key: 'columnDraggable',
        kind: 'prop',
        contract: { displayName: 'Column Draggable', shape: { kind: 'boolean' } }
      },
      { key: 'draggable', kind: 'prop', contract: { displayName: 'Draggable', shape: { kind: 'boolean' } } },
      {
        key: 'keyboardReorder',
        kind: 'prop',
        contract: { displayName: 'Keyboard Reorder', shape: { kind: 'unknown' } }
      },
      { key: 'wipStrict', kind: 'prop', contract: { displayName: 'WIP Strict', shape: { kind: 'boolean' } } },

      { key: 'collapsedStatePath', kind: 'prop' },
      {
        key: 'collapsedOwnership',
        kind: 'prop',
        contract: {
          displayName: 'Collapsed Ownership',
          shape: {
            kind: 'union',
            anyOf: ['local', 'controlled', 'scope'].map((v) => ({ kind: 'literal', value: v })),
          },
          editorType: 'select',
          defaultValue: 'local',
        },
      },
      // consumed: applied to KanbanColumn sub-elements
      { key: 'columnHeaderClassName', kind: 'prop' },
      { key: 'cardClassName', kind: 'prop' },
      { key: 'columnFooterClassName', kind: 'prop' },
      // consumed: boardOwnership/boardStatePath gate board ownership
      // (controlled -> rawData read-only; scope -> boardStatePath writes)
      {
        key: 'boardOwnership',
        kind: 'prop',
        contract: {
          displayName: 'Kanban Ownership',
          shape: {
            kind: 'union',
            anyOf: ['local', 'controlled', 'scope'].map((v) => ({ kind: 'literal', value: v })),
          },
          editorType: 'select',
          defaultValue: 'local',
        },
      },
      { key: 'boardStatePath', kind: 'prop' },
      // legacy: declared for schema compatibility (design §7); board
      // ownership reads boardStatePath only (CR P2-4 sync)
      { key: 'statusPath', kind: 'prop' },
      { key: 'onMount', kind: 'event' },
      { key: 'onUnmount', kind: 'event' },
      { key: 'onCardMove', kind: 'event' },
      { key: 'onCardClick', kind: 'event' },
      { key: 'onColumnReorder', kind: 'event' },
      { key: 'onColumnClick', kind: 'event' },
      { key: 'onCardAdd', kind: 'event' },
      { key: 'onCardRemove', kind: 'event' },
      { key: 'onColumnAdd', kind: 'event' },
    ],
  }, KanbanBoard),
  bindComponent({unknownPropPolicy: 'closed',
    
    type: 'calendar',
    displayName: 'Calendar',
    category: 'scheduling',
    sourcePackage: '@nop-chaos/flux-renderers-scheduling',
    defaultSchema: { type: 'calendar', view: 'month' },
    
    // P1-MA9.2-001 (plan 748): capability declarations aligned with useImperativeHandle.
    componentCapabilityContracts: [
      { id: 'goNext', displayName: 'Next', description: 'Navigate to the next period.' },
      { id: 'goPrev', displayName: 'Previous', description: 'Navigate to the previous period.' },
      { id: 'goToday', displayName: 'Today', description: 'Navigate to today.' },
      { id: 'setView', displayName: 'Set View', description: 'Switch the calendar view (month/week/day).' },
      { id: 'scrollToDate', displayName: 'Scroll To Date', description: 'Scroll the calendar to the given date.' },
      { id: 'exportToPNG', displayName: 'Export PNG', description: 'Export the calendar as a PNG image.' },
      { id: 'exportToPrint', displayName: 'Export Print', description: 'Export the calendar for printing.' },
    ],
    fields: [
      {
        key: 'view',
        kind: 'prop',
        contract: {
          displayName: 'View',
          shape: {
            kind: 'union',
            anyOf: ['month', 'week', 'day'].map((v) => ({ kind: 'literal', value: v })),
          },
          editorType: 'select',
          defaultValue: 'month',
        },
      },
      { key: 'date', kind: 'prop' },
      { key: 'events', kind: 'prop' },
      { key: 'resources', kind: 'prop' },
      {
        key: 'firstDayOfWeek',
        kind: 'prop',
        contract: {
          displayName: 'First Day Of Week',
          shape: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 0 },
              { kind: 'literal', value: 1 },
            ],
          },
          editorType: 'select',
          defaultValue: 0,
        },
      },
      {
        key: 'monthShape',
        kind: 'prop',
        contract: {
          displayName: 'Month Shape',
          shape: {
            kind: 'union',
            anyOf: ['resource', 'grid'].map((v) => ({ kind: 'literal', value: v })),
          },
          editorType: 'select',
          defaultValue: 'resource',
        },
      },
      { key: 'showWeekends', kind: 'prop', contract: { displayName: 'Show Weekends', shape: { kind: 'boolean' } } },
      { key: 'maxConcurrent', kind: 'prop' },
      { key: 'eventTemplate', kind: 'region', regionKey: 'eventTemplate' },
      { key: 'loading', kind: 'region', regionKey: 'loading' },
      { key: 'empty', kind: 'region', regionKey: 'empty' },
      { key: 'body', kind: 'region', regionKey: 'body' },
      { key: 'headerClassName', kind: 'prop' },
      { key: 'eventClassName', kind: 'prop' },
      { key: 'emptyClassName', kind: 'prop' },
      { key: 'onEventClick', kind: 'event' },
      { key: 'onDateChange', kind: 'event' },
      { key: 'onDateSelect', kind: 'event' },
      { key: 'onViewChange', kind: 'event' },
      { key: 'onEventChange', kind: 'event' },
      // Sole creation channel for drag-create; onEventChange is NOT fired during creation.
      { key: 'onEventCreate', kind: 'event' },
      // @reserved — batch scheduling wired in future design (§12.5)
      { key: 'onBatchSchedule', kind: 'event' },
      // @reserved — iCal import wired in future design (§12.6)
      { key: 'onImport', kind: 'event' },
      { key: 'onImportError', kind: 'event' },
      // @reserved — timezone selector wired in future design (§12.7)
      { key: 'onTimezoneChange', kind: 'event' },
      // @reserved — group collapse UI not wired yet (design §12.3); kept
      // registered for schema-surface stability, same pattern as
      // onBatchSchedule/onImport/onTimezoneChange.
      { key: 'onGroupToggle', kind: 'event' },
      {
        key: 'showCrossDayLines',
        kind: 'prop',
        contract: { displayName: 'Show Cross Day Lines', shape: { kind: 'boolean' } }
      },
      {
        key: 'timezoneSelector',
        kind: 'prop',
        contract: { displayName: 'Timezone Selector', shape: { kind: 'boolean' } }
      },
      {
        key: 'batchScheduling',
        kind: 'prop',
        contract: { displayName: 'Batch Scheduling', shape: { kind: 'boolean' } }
      },
      { key: 'resources[].resources', kind: 'prop' },
      { key: 'resources[].open', kind: 'prop' },
      {
        key: 'viewOwnership',
        kind: 'prop',
        contract: {
          displayName: 'View Ownership',
          shape: {
            kind: 'union',
            anyOf: ['local', 'controlled', 'scope'].map((v) => ({ kind: 'literal', value: v })),
          },
          editorType: 'select',
          defaultValue: 'local',
        },
      },
      { key: 'viewStatePath', kind: 'prop' },
      {
        key: 'dateOwnership',
        kind: 'prop',
        contract: {
          displayName: 'Date Ownership',
          shape: {
            kind: 'union',
            anyOf: ['local', 'controlled', 'scope'].map((v) => ({ kind: 'literal', value: v })),
          },
          editorType: 'select',
          defaultValue: 'local',
        },
      },
      { key: 'dateStatePath', kind: 'prop' },
      { key: 'locale', kind: 'prop' },
      { key: 'statusPath', kind: 'prop' },
      { key: 'loadAction', kind: 'event' },
      { key: 'onMount', kind: 'event' },
      { key: 'onUnmount', kind: 'event' },
      { key: 'print', kind: 'reaction' },
      { key: 'exportPNG', kind: 'reaction' },
      // @reserved — iCal import/export wired in future design (§12.6)
      { key: 'importICal', kind: 'reaction' },
      { key: 'exportToICal', kind: 'reaction' },
    ],
  }, Calendar),
  bindComponent({
    type: 'barcode-input',
    displayName: 'Barcode Input',
    category: 'scheduling',
    // verified: sourcePackage aligns with scheduling package per B-CD-01
    sourcePackage: '@nop-chaos/flux-renderers-scheduling',
    defaultSchema: { type: 'barcode-input', name: 'barcode' },
    
    // P1-MA9.2-001 (plan 748): capability declarations aligned with barcode-input handle methods.
    componentCapabilityContracts: [
      { id: 'clear', displayName: 'Clear', description: 'Clear the current barcode value.' },
      { id: 'reset', displayName: 'Reset', description: 'Reset the scanner to its initial state.' },
      { id: 'focus', displayName: 'Focus', description: 'Focus the barcode input.' },
      { id: 'scanNow', displayName: 'Scan Now', description: 'Trigger an immediate barcode scan.' },
      { id: 'stopScan', displayName: 'Stop Scan', description: 'Stop the active barcode scan.' },
      { id: 'resetWasmPromise', displayName: 'Reset WASM', description: 'Reset the WASM barcode detector promise.' },
    ],
    fields: barcodeInputFieldRules,
    validation: createBarcodeInputFieldValidation(),
    wrap: false,
  }, BarcodeInputRenderer),
];

export const schedulingRendererDefinitions: RendererDefinition[] = schedulingRendererBindings.map((binding) => binding.definition);

export type SchedulingRendererSchema = GanttSchema | KanbanSchema | CalendarSchema | BarcodeInputSchema;
