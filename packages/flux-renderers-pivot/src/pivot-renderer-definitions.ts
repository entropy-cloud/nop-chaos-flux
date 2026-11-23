import type { BaseSchema, RendererDefinition, RendererSchemaValidationContext } from '@nop-chaos/flux-core';
import { PIVOT_AGGREGATION_TYPES, PIVOT_CELL_TYPES, PIVOT_CORNER_TITLE_VALUES } from './pivot-vocabulary.js';
import { createLazyRendererComponent , bindComponent} from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import type { PivotTableSchema } from './schemas.js';

// 统一延迟加载机制：@visactor/vtable 全量留在 pivot 异步 chunk。
const LazyPivotTableRenderer = createLazyRendererComponent<PivotTableSchema>(
  () => import('./pivot-renderer.js').then((m) => m.PivotTableRenderer),
);

// WA-pivot-001 (plan 568): vocabulary lives in pivot-vocabulary.ts (single
// source with the schema unions and the option normalizer).
const VALID_AGGREGATION_TYPES = PIVOT_AGGREGATION_TYPES;
const VALID_CELL_TYPES = PIVOT_CELL_TYPES;
const VALID_CORNER_VALUES = PIVOT_CORNER_TITLE_VALUES;

function toPointer(path: string, ...segments: Array<string | number>): string {
  return [path, ...segments.map((segment) => String(segment))].join('.');
}

/** 校验 dimensions/indicators 结构，非法 dev warn（schema 级 emit，不抛错）。 */
function validatePivotSchema(context: RendererSchemaValidationContext<BaseSchema>): void {
  if (context.schema.type !== 'pivot-table') {
    return;
  }
  const schema = context.schema as PivotTableSchema;
  const { path, emit } = context;
  if (schema.indicators !== undefined && !Array.isArray(schema.indicators)) {
    emit({
      code: 'invalid-property-shape',
      path: toPointer(path, 'indicators'),
      message: 'pivot-table.indicators must be an array when provided.',
    });
  }
  if (Array.isArray(schema.indicators)) {
    schema.indicators.forEach((indicator, index) => {
      if (!indicator || typeof indicator !== 'object' || Array.isArray(indicator)) {
        emit({
          code: 'invalid-property-shape',
          path: toPointer(path, 'indicators', index),
          message: 'pivot-table.indicators entries must be objects.',
        });
        return;
      }
      if (typeof indicator.field !== 'string' || indicator.field.length === 0) {
        emit({
          code: 'missing-required-field',
          path: toPointer(path, 'indicators', index, 'field'),
          message: 'pivot-table indicator requires a non-empty field.',
        });
      }
      if (
        indicator.aggregationType !== undefined &&
        !VALID_AGGREGATION_TYPES.includes(indicator.aggregationType)
      ) {
        emit({
          code: 'invalid-property-value',
          path: toPointer(path, 'indicators', index, 'aggregationType'),
          message: `pivot-table indicator aggregationType must be one of ${VALID_AGGREGATION_TYPES.join(', ')}.`,
        });
      }
      if (indicator.cellType !== undefined && !VALID_CELL_TYPES.includes(indicator.cellType)) {
        emit({
          code: 'invalid-property-value',
          path: toPointer(path, 'indicators', index, 'cellType'),
          message: `pivot-table indicator cellType must be one of ${VALID_CELL_TYPES.join(', ')}.`,
        });
      }
    });
  }
  for (const key of ['rowDimensions', 'columnDimensions'] as const) {
    const dimensions = schema[key];
    if (dimensions === undefined) {
      continue;
    }
    if (!Array.isArray(dimensions)) {
      emit({
        code: 'invalid-property-shape',
        path: toPointer(path, key),
        message: `pivot-table.${key} must be an array when provided.`,
      });
      continue;
    }
    dimensions.forEach((dimension, index) => {
      if (typeof dimension === 'string') {
        if (dimension.length === 0) {
          emit({
            code: 'invalid-property-value',
            path: toPointer(path, key, index),
            message: `pivot-table.${key} string entries must be non-empty.`,
          });
        }
        return;
      }
      if (!dimension || typeof dimension !== 'object' || Array.isArray(dimension)) {
        emit({
          code: 'invalid-property-shape',
          path: toPointer(path, key, index),
          message: `pivot-table.${key} entries must be strings or dimension objects.`,
        });
        return;
      }
      if (typeof dimension.dimensionKey !== 'string' || dimension.dimensionKey.length === 0) {
        emit({
          code: 'missing-required-field',
          path: toPointer(path, key, index, 'dimensionKey'),
          message: `pivot-table.${key} dimension objects require a non-empty dimensionKey.`,
        });
      }
    });
  }
  if (
    schema.cornerTitleOnDimension !== undefined &&
    !VALID_CORNER_VALUES.includes(schema.cornerTitleOnDimension)
  ) {
    emit({
      code: 'invalid-property-value',
      path: toPointer(path, 'cornerTitleOnDimension'),
      message: `pivot-table.cornerTitleOnDimension must be one of ${VALID_CORNER_VALUES.join(', ')}.`,
    });
  }
}

export const pivotRendererBindings: RendererBinding[] = [  bindComponent({unknownPropPolicy: 'closed',
    
    type: 'pivot-table',
    displayName: 'Pivot Table',
    category: 'data',
    sourcePackage: '@nop-chaos/flux-renderers-pivot',
        schemaValidator: validatePivotSchema,
    fields: [
      { key: 'label', kind: 'prop' },
      {
        key: 'records',
        kind: 'prop',
        contract: {
          shape: { kind: 'array', item: { kind: 'object', fields: {} } },
          displayName: 'Records',
          description:
            '直接数据入口（对象数组）。与 source 互斥，二者同设时 source 优先 + dev warn。',
          editorType: 'expression',
        },
      },
      {
        key: 'source',
        kind: 'prop',
        contract: {
          shape: { kind: 'array', item: { kind: 'object', fields: {} } },
          displayName: 'Source',
          description: '原始数据集入口（对象数组），优先于 records。',
          editorType: 'expression',
        },
      },
      {
        key: 'rowDimensions',
        kind: 'prop',
        contract: {
          shape: {
            kind: 'array',
            item: {
              kind: 'union',
              anyOf: [
                { kind: 'string' },
                {
                  kind: 'object',
                  fields: {
                    dimensionKey: { kind: 'string' },
                    title: { kind: 'string' },
                    width: { kind: 'union', anyOf: [{ kind: 'number' }, { kind: 'string' }] },
                  },
                  optional: ['title', 'width'],
                },
              ],
            },
          },
          displayName: 'Row Dimensions',
          description: '行维度：字符串或 { dimensionKey, title?, headerStyle?, width? } 对象。',
          editorType: 'array',
        },
      },
      {
        key: 'columnDimensions',
        kind: 'prop',
        contract: {
          shape: {
            kind: 'array',
            item: {
              kind: 'union',
              anyOf: [
                { kind: 'string' },
                {
                  kind: 'object',
                  fields: {
                    dimensionKey: { kind: 'string' },
                    title: { kind: 'string' },
                    width: { kind: 'union', anyOf: [{ kind: 'number' }, { kind: 'string' }] },
                  },
                  optional: ['title', 'width'],
                },
              ],
            },
          },
          displayName: 'Column Dimensions',
          description: '列维度：字符串或 { dimensionKey, title?, headerStyle?, width? } 对象。',
          editorType: 'array',
        },
      },
      {
        key: 'indicators',
        kind: 'prop',
        contract: {
          shape: {
            kind: 'array',
            item: {
              kind: 'object',
              fields: {
                field: { kind: 'string' },
                title: { kind: 'string' },
                aggregationType: {
                  kind: 'union',
                  anyOf: [
                    { kind: 'literal', value: 'SUM' },
                    { kind: 'literal', value: 'AVG' },
                    { kind: 'literal', value: 'COUNT' },
                    { kind: 'literal', value: 'MIN' },
                    { kind: 'literal', value: 'MAX' },
                    { kind: 'literal', value: 'NONE' },
                  ],
                },
                cellType: {
                  kind: 'union',
                  anyOf: [
                    { kind: 'literal', value: 'text' },
                    { kind: 'literal', value: 'progressbar' },
                    { kind: 'literal', value: 'sparkline' },
                  ],
                },
              },
              optional: ['title', 'aggregationType', 'cellType'],
            },
          },
          displayName: 'Indicators',
          description: '指标（值列）：field + 聚合类型 + cellType。',
          editorType: 'array',
        },
      },
      {
        key: 'dataConfig',
        kind: 'prop',
        contract: {
          shape: { kind: 'object', fields: {} },
          displayName: 'Data Config',
          description: '聚合/排序/过滤/小计总计配置（totals/sortRules/filterRules）。',
          editorType: 'object',
        },
      },
      {
        key: 'widthMode',
        kind: 'prop',
        contract: {
          shape: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 'adaptive' },
              { kind: 'literal', value: 'autoWidth' },
              { kind: 'literal', value: 'auto' },
              { kind: 'literal', value: 'standard' },
            ],
          },
          displayName: 'Width Mode',
          description: '列宽模式：autoWidth 按内容自适应（schema 值 `auto` 会归一化为 autoWidth）。缺省 adaptive。',
          defaultValue: 'adaptive',
        },
      },
      {
        key: 'cornerTitleOnDimension',
        kind: 'prop',
        contract: {
          shape: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 'row' },
              { kind: 'literal', value: 'column' },
              { kind: 'literal', value: 'none' },
              { kind: 'literal', value: 'all' },
            ],
          },
          displayName: 'Corner Title On Dimension',
          description: '角标 titleOnDimension 映射。',
          editorType: 'select',
        },
      },
      {
        key: 'widthMode',
        kind: 'prop',
        contract: {
          shape: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 'adaptive' },
              { kind: 'literal', value: 'auto' },
              { kind: 'literal', value: 'standard' },
            ],
          },
          displayName: 'Width Mode',
          description: 'VTable 列宽模式：auto 按内容自适应（配合横向滚动避免数字截断）。缺省 adaptive。',
          editorType: 'select',
          defaultValue: 'adaptive',
        },
      },
      {
        key: 'height',
        kind: 'prop',
        contract: {
          shape: {
            kind: 'union',
            anyOf: [{ kind: 'number' }, { kind: 'string' }],
          },
          displayName: 'Height',
          defaultValue: 320,
        },
      },
      {
        key: 'loading',
        kind: 'prop',
        contract: { shape: { kind: 'boolean' }, displayName: 'Loading', defaultValue: false }
      },
      {
        key: 'theme',
        kind: 'prop',
        contract: {
          shape: { kind: 'object', fields: {} },
          displayName: 'Theme',
          description: 'VTable theme 覆盖（映射层产出后按 key 覆盖）。',
          editorType: 'object',
        },
      },
      { key: 'empty', kind: 'region', valueFallback: true, regionKey: 'empty' },
      {
        key: 'onCellClick',
        kind: 'event',
        contract: {
          displayName: 'On Cell Click',
          payload: {
            kind: 'object',
            fields: {
              type: { kind: 'literal', value: 'pivot:cell-click' },
              col: { kind: 'number' },
              row: { kind: 'number' },
            },
          },
        },
      },
      {
        key: 'onSelectionChange',
        kind: 'event',
        contract: {
          displayName: 'On Selection Change',
          payload: {
            kind: 'object',
            fields: {
              type: { kind: 'literal', value: 'pivot:selection-change' },
            },
          },
        },
      },
      {
        key: 'onSort',
        kind: 'event',
        contract: {
          displayName: 'On Sort Click',
          payload: {
            kind: 'object',
            fields: {
              type: { kind: 'literal', value: 'pivot:sort-click' },
            },
          },
        },
      },
      {
        key: 'onDrill',
        kind: 'event',
        contract: {
          displayName: 'On Drill Click',
          payload: {
            kind: 'object',
            fields: {
              type: { kind: 'literal', value: 'pivot:drill-click' },
            },
          },
        },
      },
      {
        key: 'onCellEdit',
        kind: 'event',
        contract: {
          displayName: 'On Cell Edit',
          payload: {
            kind: 'object',
            fields: {
              type: { kind: 'literal', value: 'pivot:cell-edit' },
            },
          },
        },
      },
    ],
  }, LazyPivotTableRenderer),
];

export const pivotRendererDefinitions: RendererDefinition[] = pivotRendererBindings.map((binding) => binding.definition);
