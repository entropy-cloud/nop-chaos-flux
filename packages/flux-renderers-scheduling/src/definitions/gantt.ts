import type { RendererDefinition, Slot, SlotKey } from '@nop-chaos/flux-core';
import { bindComponent } from '@nop-chaos/flux-react';
import { createLazyRendererComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import type { GanttSchema } from '../schemas.js';

// 统一延迟加载机制（flux-react createLazyRendererComponent，3d 同构）：实现组件经
// 动态 import 落独立异步 chunk，注册路径禁止静态触达实现。
const LazyGantt = createLazyRendererComponent<GanttSchema>(() =>
  import('../gantt/gantt.js').then((m) => m.Gantt),
  { rendererType: 'gantt' },
);

const ganttRendererDefinition: RendererDefinition =     {
      unknownPropPolicy: 'closed',

      type: 'gantt',
      displayName: 'Gantt',
      category: 'scheduling',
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
        {
          id: 'undo',
          displayName: 'Undo',
          description: 'Undo the last committed task/link change.',
        },
        {
          id: 'redo',
          displayName: 'Redo',
          description: 'Redo the last undone task/link change.',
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
        undo: {
          key: 'undo',
          kind: 'reaction',
        },
        redo: {
          key: 'redo',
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
    };

export const ganttRendererBinding: RendererBinding = bindComponent(
  ganttRendererDefinition,
  LazyGantt,
);
