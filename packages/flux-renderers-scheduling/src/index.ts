import { type RendererRegistry  } from '@nop-chaos/flux-core';
import { schedulingRendererBindings } from './scheduling-renderer-definitions.js';

import { installBindings } from '@nop-chaos/flux-react';
export type {
  GanttSchema,
  GanttResource,
  GanttAssignment,
  KanbanSchema,
  KanbanEvents,
  KanbanColumnConfig,
  KanbanCardConfig,
  BoardData,
  BoardItem,
  CalendarSchema,
  CalendarEvent,
  CalendarResource,
  BarcodeInputSchema,
} from './schemas.js';

export type { SchedulingRendererSchema } from './scheduling-renderer-definitions.js';

export function registerSchedulingRenderers(registry: RendererRegistry) {
  return installBindings(registry, schedulingRendererBindings);
}
