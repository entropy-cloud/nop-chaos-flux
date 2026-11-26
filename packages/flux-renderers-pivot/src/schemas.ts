import type {
  ActionSchema,
  BaseSchema,
  SchemaInput,
  SchemaObject,
  SchemaValue,
} from '@nop-chaos/flux-core';

export type PivotDimension = string | PivotDimensionSchema;

export interface PivotDimensionSchema extends SchemaObject {
  dimensionKey: string;
  title?: string;
  headerStyle?: Record<string, SchemaValue>;
  /** 维度列固定宽度（px），避免挤压导致维度名截断不可读；VTable 自带横向滚动。 */
  width?: number | string;
}

import type {
  PivotAggregationType,
  PivotCellType,
  PivotCornerTitleOnDimension,
} from './pivot-vocabulary.js';

export type { PivotAggregationType } from './pivot-vocabulary.js';

export type { PivotCellType } from './pivot-vocabulary.js';

export interface PivotIndicatorSchema extends SchemaObject {
  field: string;
  title?: string;
  aggregationType?: PivotAggregationType;
  cellType?: PivotCellType;
}

export interface PivotTotalsSchema extends SchemaObject {
  showGrandTotals?: boolean;
  showSubTotals?: boolean;
  subTotalsDimensions?: string[];
  grandTotalLabel?: string;
  subTotalLabel?: string;
}

export type PivotSortType = 'ASC' | 'DESC';

export interface PivotSortRuleSchema extends SchemaObject {
  field: string;
  sortType?: PivotSortType;
}

export type PivotFilterOperator = '=' | '!=' | '>' | '>=' | '<' | '<=' | 'IN' | 'NOT_IN' | 'LIKE';

export interface PivotFilterRuleSchema extends SchemaObject {
  field: string;
  operator: PivotFilterOperator;
  value: SchemaValue;
}

export interface PivotTotalsConfigSchema extends SchemaObject {
  row?: PivotTotalsSchema;
  column?: PivotTotalsSchema;
}

export interface PivotDataConfigSchema extends SchemaObject {
  totals?: PivotTotalsConfigSchema;
  sortRules?: PivotSortRuleSchema[];
  filterRules?: PivotFilterRuleSchema[];
}

export type { PivotCornerTitleOnDimension } from './pivot-vocabulary.js';

export interface PivotTableSchema extends BaseSchema {
  type: 'pivot-table';
  /** 直接数据入口（数组）；与 `source` 互斥，二者同设时 `source` 优先 + dev warn。 */
  records?: SchemaValue;
  /** 原始数据集入口（数组）；与 `records` 互斥，二者同设时优先。 */
  source?: SchemaValue;
  rowDimensions?: PivotDimension[];
  columnDimensions?: PivotDimension[];
  indicators?: PivotIndicatorSchema[];
  dataConfig?: PivotDataConfigSchema;
  cornerTitleOnDimension?: PivotCornerTitleOnDimension;
  /** 列宽模式（VTable widthMode）：autoWidth 按内容自适应（配合横向滚动避免数字截断）。缺省 adaptive。 */
  widthMode?: 'adaptive' | 'autoWidth' | 'auto' | 'standard';
  height?: number | string;
  loading?: boolean;
  empty?: SchemaInput | string;
  /** VTable theme 覆盖（映射层产出后按 key 覆盖）。 */
  theme?: Record<string, SchemaValue>;
  /** Declared event slots (interface completion M1b Phase 2). */
  onCellClick?: ActionSchema | ActionSchema[];
  onSelectionChange?: ActionSchema | ActionSchema[];
  onSort?: ActionSchema | ActionSchema[];
  onDrill?: ActionSchema | ActionSchema[];
  onCellEdit?: ActionSchema | ActionSchema[];
}
