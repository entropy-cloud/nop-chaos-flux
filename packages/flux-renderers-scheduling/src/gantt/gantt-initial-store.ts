import { t } from '@nop-chaos/flux-i18n';
import type { RendererResolvedProps } from '@nop-chaos/flux-core';
import type { GanttSchema, GanttStoreApi } from './gantt.types.js';
import { createGanttStore } from './gantt-store.js';

export function createInitialStore(
  resolved: Readonly<RendererResolvedProps<GanttSchema>>,
): GanttStoreApi {
  const s = createGanttStore({
    cellWidth: resolved.cellWidth ?? 40,
    defaultZoom: resolved.defaultZoom ?? 'week',
    taskBarHeight: resolved.taskBarHeight ?? 28,
    zoomLevels: resolved.zoomLevels ?? [
      {
        key: 'day',
        label: t('scheduling.gantt.zoomDay'),
        minCellWidth: 40,
        scales: [{ unit: 'day', step: 1, format: '%m/%d' }],
      },
      {
        key: 'week',
        label: t('scheduling.gantt.zoomWeek'),
        minCellWidth: 80,
        scales: [
          { unit: 'week', step: 1, format: '%Y' },
          { unit: 'day', step: 1, format: '%d' },
        ],
      },
      {
        key: 'month',
        label: t('scheduling.gantt.zoomMonth'),
        minCellWidth: 60,
        scales: [
          { unit: 'month', step: 1, format: '%Y' },
          { unit: 'day', step: 1, format: '%d' },
        ],
      },
    ],
  });
  s.parse(resolved.tasks ?? [], resolved.links ?? [], resolved.resources, resolved.assignments);
  return s;
}
