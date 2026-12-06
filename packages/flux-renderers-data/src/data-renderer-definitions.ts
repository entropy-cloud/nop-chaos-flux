import type { RendererDefinition } from '@nop-chaos/flux-core';
import type { RendererBinding } from '@nop-chaos/flux-react';
import { crudRendererBinding } from './crud-renderer-definition.js';
import { queryFilterRendererBinding } from './query-filter-definition.js';
import { batchBarRendererBinding } from './batch-bar-definition.js';
import { w2aDataCompositionBindings } from './w2a-data-composition-definitions.js';
import { statTileRendererBinding } from './stat-tile-renderer-definition.js';
import { sparklineRendererBinding } from './sparkline-renderer-definition.js';
import { listRendererBinding } from './list-renderer-definition.js';
import { chartAndTreeRendererBindings } from './data-renderer-definitions-aux.js';

export { crudRendererBinding } from './crud-renderer-definition.js';
export { queryFilterRendererBinding } from './query-filter-definition.js';
export { batchBarRendererBinding } from './batch-bar-definition.js';
export { sparklineRendererBinding } from './sparkline-renderer-definition.js';
export { echartsRendererBinding } from './echarts-renderer-definition.js';
import { echartsRendererBinding } from './echarts-renderer-definition.js';
import { tableRendererBinding } from './definitions/table.js';
import { dataSourceRendererBinding } from './definitions/data-source.js';

export const dataRendererBindings: RendererBinding[] = [
  tableRendererBinding,
  dataSourceRendererBinding,
  ...chartAndTreeRendererBindings,
  listRendererBinding,
  ...w2aDataCompositionBindings,
  statTileRendererBinding,
  sparklineRendererBinding,
  echartsRendererBinding,
  queryFilterRendererBinding,
  batchBarRendererBinding,
  crudRendererBinding,
];

export const dataRendererDefinitions: RendererDefinition[] = dataRendererBindings.map(
  (binding) => binding.definition,
);
