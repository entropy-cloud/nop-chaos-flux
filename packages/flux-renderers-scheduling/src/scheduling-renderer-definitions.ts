import type { RendererDefinition } from '@nop-chaos/flux-core';
import type { GanttSchema, KanbanSchema, CalendarSchema, BarcodeInputSchema } from './schemas.js';
import { schedulingAuxRendererBindings } from './scheduling-renderer-definitions-aux.js';
import type { RendererBinding } from '@nop-chaos/flux-react';
import { ganttRendererBinding } from './definitions/gantt.js';
import { kanbanRendererBinding } from './definitions/kanban.js';

export const schedulingRendererBindings: RendererBinding[] = [
  ganttRendererBinding,
  kanbanRendererBinding,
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
