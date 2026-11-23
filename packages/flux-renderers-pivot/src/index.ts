import { type RendererRegistry  } from '@nop-chaos/flux-core';
import { pivotRendererBindings } from './pivot-renderer-definitions.js';

import { installBindings } from '@nop-chaos/flux-react';
export type {
  PivotDimension,
  PivotDimensionSchema,
  PivotAggregationType,
  PivotCellType,
  PivotIndicatorSchema,
  PivotTotalsSchema,
  PivotSortType,
  PivotSortRuleSchema,
  PivotFilterOperator,
  PivotFilterRuleSchema,
  PivotTotalsConfigSchema,
  PivotDataConfigSchema,
  PivotCornerTitleOnDimension,
  PivotTableSchema,
} from './schemas.js';

export { pivotRendererDefinitions, pivotRendererBindings } from './pivot-renderer-definitions.js';

export function registerPivotRenderers(registry: RendererRegistry) {
  return installBindings(registry, pivotRendererBindings);
}
