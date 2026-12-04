import type {
  AggregationRule,
  AggregationType,
  FilterRules,
  IColumnDimension,
  IIndicator,
  IRowDimension,
  PartialTableThemeDefine,
  PivotTableConstructorOptions,
  ShowColumnRowType,
  SortRule,
  SortType,
  Totals,
} from '@visactor/vtable/es/ts-types';
import { PIVOT_AGGREGATION_TYPES, PIVOT_CELL_TYPES, PIVOT_CORNER_TITLE_VALUES } from './pivot-vocabulary.js';
import type { PivotCellType } from './pivot-vocabulary.js';
import type {
  PivotAggregationType,
  PivotDimension,
  PivotFilterRuleSchema,
  PivotIndicatorSchema,
  PivotSortRuleSchema,
  PivotTableSchema,
  PivotTotalsSchema,
} from './schemas.js';
import { warnOnce } from './pivot-warn.js';

// WA-pivot-001 (plan 568): shared with pivot-vocabulary.ts (was a second
// hand-copied runtime list).
const VALID_AGGREGATION_TYPES: readonly PivotAggregationType[] = PIVOT_AGGREGATION_TYPES;

const FALLBACK_THEME_TOKENS: Required<DesignTokenThemeInput> = {
  background: '#ffffff',
  foreground: '#1f2328',
  border: '#d0d7de',
  primary: '#0969da',
};

function devWarn(message: string): void {
  if (typeof console !== 'undefined' && typeof console.warn === 'function') {
    console.warn(`[pivot-table] ${message}`);
  }
}

/**
 * leaf 行/列维度上的小计是退化配置：VTable 在 subTotalsDimensions 命中 leaf 维度时
 * 渲染出全空明细单元格（小计/合计仍有值）。ux-r2 活页探针证据：`['region','quarter']`
 * → 明细全空，剔除 quarter 后恢复；全 leaf 时需联动关闭 showSubTotals，避免 VTable
 * 「无 subTotalsDimensions 即全层级小计」语义重新引入退化形态。
 */
function stripLeafSubtotalDimensions(
  side: PivotTotalsSchema,
  leafDimensionKey: string | null,
  sideLabel: 'row' | 'column',
): { showSubTotals: boolean; subTotalsDimensions?: string[] } {
  const showSubTotals = side.showSubTotals === true;
  if (!Array.isArray(side.subTotalsDimensions) || !leafDimensionKey) {
    return {
      showSubTotals,
      ...(Array.isArray(side.subTotalsDimensions)
        ? { subTotalsDimensions: side.subTotalsDimensions }
        : {}),
    };
  }
  if (!side.subTotalsDimensions.includes(leafDimensionKey)) {
    return { showSubTotals, subTotalsDimensions: side.subTotalsDimensions };
  }
  const remaining = side.subTotalsDimensions.filter((d) => d !== leafDimensionKey);
  if (remaining.length === 0) {
    if (showSubTotals) {
      warnOnce(
        `pivot-totals-leaf-${sideLabel}-${leafDimensionKey}`,
        `[pivot-table] totals.${sideLabel}.subTotalsDimensions only references leaf dimension "${leafDimensionKey}"; removed and showSubTotals disabled — VTable renders empty detail cells with leaf subtotals`,
      );
    }
    return { showSubTotals: false };
  }
  warnOnce(
    `pivot-totals-leaf-${sideLabel}-${leafDimensionKey}`,
    `[pivot-table] totals.${sideLabel}.subTotalsDimensions references leaf dimension "${leafDimensionKey}"; entry removed — VTable renders empty detail cells with leaf subtotals`,
  );
  return { showSubTotals, subTotalsDimensions: remaining };
}

export interface DesignTokenThemeInput {
  background?: string;
  foreground?: string;
  border?: string;
  primary?: string;
}

export interface NormalizedIndicator {
  indicator: IIndicator;
  aggregationType: PivotAggregationType;
}

function normalizeDimension(value: PivotDimension): IRowDimension | IColumnDimension | null {
  if (typeof value === 'string') {
    if (value.length === 0) {
      devWarn(`dimension 字符串为空，已跳过`);
      return null;
    }
    return {
      dimensionKey: value,
      title: value,
      headerType: 'text',
    };
  }
  if (value && typeof value === 'object') {
    const dimensionKey = value.dimensionKey;
    if (typeof dimensionKey !== 'string' || dimensionKey.length === 0) {
      devWarn(`dimension 对象缺少合法 dimensionKey，已跳过`);
      return null;
    }
    return {
      dimensionKey,
      title: value.title ?? dimensionKey,
      headerType: 'text',
      ...(value.headerStyle ? { headerStyle: value.headerStyle } : {}),
      ...(value.width !== undefined ? { width: value.width } : {}),
    };
  }
  devWarn(`dimension 条目非法（非字符串/非对象），已跳过`);
  return null;
}

function normalizeIndicators(indicators: PivotIndicatorSchema[] | undefined): NormalizedIndicator[] {
  if (!Array.isArray(indicators)) {
    return [];
  }
  const normalized: NormalizedIndicator[] = [];
  for (const entry of indicators) {
    if (!entry || typeof entry !== 'object') {
      devWarn(`indicator 条目非法（非对象），已跳过`);
      continue;
    }
    const field = entry.field;
    if (typeof field !== 'string' || field.length === 0) {
      devWarn(`indicator 缺少合法 field，已跳过`);
      continue;
    }
    let aggregationType: PivotAggregationType = 'SUM';
    if (entry.aggregationType === undefined) {
      aggregationType = 'SUM';
    } else if ((VALID_AGGREGATION_TYPES as readonly string[]).includes(entry.aggregationType)) {
      aggregationType = entry.aggregationType;
    } else {
      devWarn(`indicator "${field}" aggregationType "${String(entry.aggregationType)}" 非法，降级 NONE`);
      aggregationType = 'NONE';
    }
    const cellType = (PIVOT_CELL_TYPES as readonly unknown[]).includes(entry.cellType)
      ? (entry.cellType as PivotCellType)
      : 'text';
    const indicator: IIndicator = {
      indicatorKey: field,
      title: entry.title ?? field,
      headerType: 'text',
      cellType,
    } as IIndicator;
    normalized.push({ indicator, aggregationType });
  }
  return normalized;
}

function buildAggregationRules(
  normalized: NormalizedIndicator[],
): AggregationRule<AggregationType>[] {
  return normalized.map(({ indicator, aggregationType }) => {
    const field = (indicator as { indicatorKey?: string }).indicatorKey;
    return {
      indicatorKey: field ?? '',
      field: field ?? '',
      aggregationType,
    } as AggregationRule<AggregationType>;
  });
}

function normalizeTotalsSide(
  side: PivotTotalsSchema | undefined,
  leafDimensionKey: string | null,
  sideLabel: 'row' | 'column',
): Totals['row'] | undefined {
  if (!side) {
    return undefined;
  }
  const leafGuarded = stripLeafSubtotalDimensions(side, leafDimensionKey, sideLabel);
  const result: Totals['row'] = {
    showGrandTotals: side.showGrandTotals === true,
    showSubTotals: leafGuarded.showSubTotals,
  };
  if (leafGuarded.subTotalsDimensions) {
    result.subTotalsDimensions = leafGuarded.subTotalsDimensions;
  }
  if (typeof side.grandTotalLabel === 'string') {
    result.grandTotalLabel = side.grandTotalLabel;
  }
  if (typeof side.subTotalLabel === 'string') {
    result.subTotalLabel = side.subTotalLabel;
  }
  return result;
}

function buildTotals(
  schema: PivotOptionInput,
  rowLeafKey: string | null,
  columnLeafKey: string | null,
): Totals | undefined {
  const totals = schema.dataConfig?.totals;
  if (!totals) {
    return undefined;
  }
  const row = normalizeTotalsSide(totals.row, rowLeafKey, 'row');
  const column = normalizeTotalsSide(totals.column, columnLeafKey, 'column');
  if (!row && !column) {
    return undefined;
  }
  return {
    ...(row ? { row } : {}),
    ...(column ? { column } : {}),
  };
}

function normalizeSortRules(rules: PivotSortRuleSchema[] | undefined): SortRule[] {
  if (!Array.isArray(rules)) {
    return [];
  }
  const result: SortRule[] = [];
  for (const rule of rules) {
    if (!rule || typeof rule.field !== 'string' || rule.field.length === 0) {
      devWarn(`sortRule 缺少合法 field，已跳过`);
      continue;
    }
    let sortType: SortType;
    if (rule.sortType === 'DESC') {
      sortType = 'DESC' as SortType;
    } else if (rule.sortType === 'ASC') {
      sortType = 'ASC' as SortType;
    } else {
      if (rule.sortType !== undefined) {
        devWarn(`sortRule "${rule.field}" sortType "${String(rule.sortType)}" 非法，降级 ASC`);
      }
      sortType = 'ASC' as SortType;
    }
    result.push({ sortField: rule.field, sortType });
  }
  return result;
}

function buildFilterPredicate(rule: PivotFilterRuleSchema): ((row: Record<string, unknown>) => boolean) | null {
  const { field, operator, value } = rule;
  switch (operator) {
    case '=':
      return (row) => row[field] === value;
    case '!=':
      return (row) => row[field] !== value;
    case '>':
      return (row) => (row[field] as number) > (value as number);
    case '>=':
      return (row) => (row[field] as number) >= (value as number);
    case '<':
      return (row) => (row[field] as number) < (value as number);
    case '<=':
      return (row) => (row[field] as number) <= (value as number);
    case 'IN':
      return (row) => Array.isArray(value) && (value as unknown[]).includes(row[field]);
    case 'NOT_IN':
      return (row) => Array.isArray(value) && !(value as unknown[]).includes(row[field]);
    case 'LIKE':
      return (row) => String(row[field] ?? '').includes(String(value));
    default:
      return null;
  }
}

function normalizeFilterRules(rules: PivotFilterRuleSchema[] | undefined): FilterRules {
  if (!Array.isArray(rules)) {
    return [];
  }
  const result: FilterRules = [];
  for (const rule of rules) {
    if (!rule || typeof rule.field !== 'string' || rule.field.length === 0) {
      devWarn(`filterRule 缺少合法 field，已跳过`);
      continue;
    }
    const predicate = buildFilterPredicate(rule);
    if (!predicate) {
      devWarn(`filterRule "${rule.field}" operator "${String(rule.operator)}" 非法，已跳过`);
      continue;
    }
    result.push({ filterFunc: predicate });
  }
  return result;
}

function normalizeCorner(schema: PivotOptionInput): { titleOnDimension: ShowColumnRowType } | undefined {
  const value = schema.cornerTitleOnDimension;
  if (value === undefined) {
    return undefined;
  }
  if ((PIVOT_CORNER_TITLE_VALUES as readonly unknown[]).includes(value)) {
    return { titleOnDimension: value as ShowColumnRowType };
  }
  devWarn(`cornerTitleOnDimension "${String(value)}" 非法，忽略`);
  return undefined;
}

/** buildPivotOption 所需的 schema 面（与 RendererResolvedProps 兼容，type 可选）。 */
export type PivotOptionInput = Pick<
  PivotTableSchema,
  'indicators' | 'rowDimensions' | 'columnDimensions' | 'dataConfig' | 'cornerTitleOnDimension' | 'widthMode'
>;

export function buildPivotOption(
  schema: PivotOptionInput,
  records: unknown,
): PivotTableConstructorOptions | null {
  const normalizedIndicators = normalizeIndicators(schema.indicators);
  if (normalizedIndicators.length === 0) {
    devWarn('未配置任何合法 indicators，渲染空态');
    return null;
  }

  const rows: IRowDimension[] = [];
  const columns: IColumnDimension[] = [];
  if (Array.isArray(schema.rowDimensions)) {
    for (const dim of schema.rowDimensions) {
      const normalized = normalizeDimension(dim);
      if (normalized) {
        rows.push(normalized as IRowDimension);
      }
    }
  }
  if (Array.isArray(schema.columnDimensions)) {
    for (const dim of schema.columnDimensions) {
      const normalized = normalizeDimension(dim);
      if (normalized) {
        columns.push(normalized as IColumnDimension);
      }
    }
  }

  const dataConfig: PivotTableConstructorOptions['dataConfig'] = {};
  const aggregationRules = buildAggregationRules(normalizedIndicators);
  if (aggregationRules.length > 0) {
    dataConfig.aggregationRules = aggregationRules;
  }
  const rowLeafKey = rows.length > 0 ? (rows[rows.length - 1].dimensionKey ?? null) : null;
  const columnLeafKey =
    columns.length > 0 ? (columns[columns.length - 1].dimensionKey ?? null) : null;
  const totals = buildTotals(schema, rowLeafKey, columnLeafKey);
  if (totals) {
    dataConfig.totals = totals;
  }
  const sortRules = normalizeSortRules(schema.dataConfig?.sortRules);
  if (sortRules.length > 0) {
    dataConfig.sortRules = sortRules;
  }
  const filterRules = normalizeFilterRules(schema.dataConfig?.filterRules);
  if (filterRules.length > 0) {
    dataConfig.filterRules = filterRules;
  }

  const corner = normalizeCorner(schema);

  return {
    records: Array.isArray(records) ? records : [],
    rows,
    columns,
    indicators: normalizedIndicators.map(({ indicator }) => indicator),
    ...(schema.widthMode
      ? { widthMode: schema.widthMode === 'auto' ? ('autoWidth' as const) : schema.widthMode }
      : {}),
    ...(corner ? { corner } : {}),
    ...(Object.keys(dataConfig).length > 0 ? { dataConfig } : {}),
  };
}

/** 读取 flux design token（CSS 变量）→ 解析为色值；缺 document 或变量缺失时回退默认（LIGHT 语义）。 */
export function resolveDesignTokens(): DesignTokenThemeInput {
  if (typeof document === 'undefined') {
    return { ...FALLBACK_THEME_TOKENS };
  }
  const probe = document.createElement('div');
  probe.style.position = 'fixed';
  probe.style.visibility = 'hidden';
  probe.style.left = '-9999px';
  document.body.appendChild(probe);
  // 裸 HSL 分量主题（如 --background: 220 13% 18%）下 `var(--token)` 作为颜色值非法，
  // computed 回落 transparent/initial；此时以 hsl(var(--token)) 包裹再试，避免恒回退 light fallback。
  const isResolved = (value: string) =>
    value.length > 0 && value !== 'rgba(0, 0, 0, 0)' && value !== 'transparent' && value !== 'initial';
  const resolveToken = (
    styleProperty: 'background' | 'color' | 'border',
    computedProperty: 'backgroundColor' | 'color' | 'borderColor',
    varName: string,
    valuePrefix = '',
  ): string => {
    probe.style.setProperty(styleProperty, `${valuePrefix}var(${varName})`);
    let value = getComputedStyle(probe)[computedProperty];
    if (!isResolved(value)) {
      probe.style.setProperty(styleProperty, `${valuePrefix}hsl(var(${varName}))`);
      value = getComputedStyle(probe)[computedProperty];
    }
    return value;
  };
  try {
    const background = resolveToken('background', 'backgroundColor', '--background');
    const foreground = resolveToken('color', 'color', '--foreground');
    const border = resolveToken('border', 'borderColor', '--border', '1px solid ');
    return {
      background: isResolved(background) ? background : FALLBACK_THEME_TOKENS.background,
      foreground: isResolved(foreground) ? foreground : FALLBACK_THEME_TOKENS.foreground,
      border: isResolved(border) ? border : FALLBACK_THEME_TOKENS.border,
    };
  } catch {
    return { ...FALLBACK_THEME_TOKENS };
  } finally {
    probe.remove();
  }
}

/** design token → VTable theme 映射（纯函数；缺失字段回退默认色）。 */
export function mapDesignTokensToVTableTheme(tokens: DesignTokenThemeInput): PartialTableThemeDefine {
  const background = tokens.background ?? FALLBACK_THEME_TOKENS.background;
  const foreground = tokens.foreground ?? FALLBACK_THEME_TOKENS.foreground;
  const border = tokens.border ?? FALLBACK_THEME_TOKENS.border;
  const style = { bgColor: background, color: foreground, borderColor: border };
  return {
    underlayBackgroundColor: background,
    defaultStyle: style,
    headerStyle: style,
    rowHeaderStyle: style,
    bodyStyle: style,
    frameStyle: { borderColor: border },
  };
}

const DANGEROUS_PATH_SEGMENTS = new Set(['__proto__', 'constructor', 'prototype']);

function copySafeRecord(source: Record<string, unknown>, base?: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (base) {
    for (const [key, value] of Object.entries(base)) {
      if (!DANGEROUS_PATH_SEGMENTS.has(key)) out[key] = value;
    }
  }
  for (const [key, value] of Object.entries(source)) {
    if (!DANGEROUS_PATH_SEGMENTS.has(key)) out[key] = value;
  }
  return out;
}

/**
 * schema `theme` 覆盖合并：按 key 覆盖，section 级对象（defaultStyle/headerStyle/bodyStyle/
 * frameStyle 等）深合并一层——覆盖指定键而保留映射层其余键（VTable 内部同样按 section 合并）。
 */
export function mergeThemeOverrides(
  base: PartialTableThemeDefine,
  overrides: Record<string, unknown>,
): PartialTableThemeDefine {
  const merged = copySafeRecord(base as Record<string, unknown>);
  for (const [key, value] of Object.entries(overrides)) {
    if (DANGEROUS_PATH_SEGMENTS.has(key)) continue;
    const baseValue = Object.hasOwn(merged, key) ? merged[key] : undefined;
    if (
      baseValue &&
      typeof baseValue === 'object' &&
      !Array.isArray(baseValue) &&
      value &&
      typeof value === 'object' &&
      !Array.isArray(value)
    ) {
      merged[key] = copySafeRecord(
        value as Record<string, unknown>,
        baseValue as Record<string, unknown>,
      );
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      merged[key] = copySafeRecord(value as Record<string, unknown>);
    } else {
      merged[key] = value;
    }
  }
  return merged as PartialTableThemeDefine;
}
