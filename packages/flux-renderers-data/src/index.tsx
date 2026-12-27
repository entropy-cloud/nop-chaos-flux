import { type RendererRegistry  } from '@nop-chaos/flux-core';
import { dataRendererBindings } from './data-renderer-definitions.js';

import { installBindings } from '@nop-chaos/flux-react';
export * from './schemas.js';
export * from './crud-schema.js';
export { TableRenderer } from './table-renderer.js';
export { DataSourceRenderer } from './data-source-renderer.js';
export { TreeRenderer } from './tree-renderer.js';
export { ListRenderer } from './list-renderer.js';
export { PaginationRenderer } from './pagination-renderer.js';
export { StatisticsRenderer } from './statistics-renderer.js';
export { StatTileRenderer } from './stat-tile-renderer.js';
export { SparklineRenderer } from './sparkline-renderer.js';
export { CrudRenderer } from './crud-renderer.js';
export { QueryFilterRenderer } from './query-filter.js';
export { BatchBarRenderer } from './batch-bar.js';
export { createCrudNormalizedSourceContext } from './crud-renderer-state.js';
export {
  batchBarRendererBinding,
  batchBarRendererDefinition,
} from './batch-bar-definition.js';
export { crudRendererBinding, crudRendererDefinition } from './crud-renderer-definition.js';
export { dataRendererBindings, dataRendererDefinitions } from './data-renderer-definitions.js';
export { useItemScopeBinding } from './use-item-scope-binding.js';
export type { ItemScopeRef } from './item-scope.js';
export { computeTotalPages, clampPage } from './list-pagination.js';
export { toggleKeySelection } from './selection-toggle.js';
export { echartsRendererBinding, echartsRendererDefinition } from './echarts-renderer-definition.js';
export { queryFilterRendererBinding, queryFilterRendererDefinition } from './query-filter-definition.js';
export { sparklineRendererBinding, sparklineRendererDefinition } from './sparkline-renderer-definition.js';

export function registerDataRenderers(registry: RendererRegistry) {
  return installBindings(registry, dataRendererBindings);
}
