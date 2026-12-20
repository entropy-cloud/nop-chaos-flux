# PivotTable 透视表

> DAT-03 · 数据 · 平台 W（M: readonly） · kind data · valueKind dataset · a11y `table`
> 继承：BaseProps、DataProps、PermissionProps、A11yProps

## 用途

多维聚合分析：行维度、列维度、值度量、筛选、合计、下钻。它与 `Table` 的区别是渲染的是聚合结果，不是原始行。

## 值模型

`T[]` 原始数据集；内部派生聚合矩阵。单元格值是 `Decimal | number | string`。

## 属性

### 继承

- `DataProps`：`dataSource`、`loading`、`error`、`permissions`、`export`。

### 专有

| 属性               | 类型                          | 默认       | 说明                 |
| ------------------ | ----------------------------- | ---------- | -------------------- |
| `rows`             | `string[]`                    | `*`        | 行维度字段。         |
| `columns`          | `string[]`                    | `[]`       | 列维度字段。         |
| `values`           | `ValueField[]`                | `*`        | 度量字段与聚合。     |
| `filters`          | `FilterField[]`               | `[]`       | 筛选维度。           |
| `showRowTotal`     | `boolean`                     | `true`     | 行合计。             |
| `showColumnTotal`  | `boolean`                     | `true`     | 列合计。             |
| `showSubtotal`     | `boolean`                     | `false`    | 小计。               |
| `collapsedKeys`    | `string[]`                    | `[]`       | 折叠的维度值。       |
| `onCollapseChange` | `(keys: string[]) => void`    | —          | 折叠变化。           |
| `onDrillDown`      | `(cell: CellContext) => void` | —          | 下钻到明细。         |
| `heatmap`          | `boolean`                     | `false`    | 热力着色。           |
| `stickyHeaders`    | `boolean`                     | `true`     | 固定行/列头。        |
| `maxColumns`       | `number`                      | `100`      | 最大列数；超出提示。 |
| `valueFormat`      | `(value, field) => ReactNode` | 默认格式化 | 数值展示。           |

```ts
interface ValueField {
  field: string;
  aggregation: 'sum' | 'avg' | 'min' | 'max' | 'count' | 'distinct';
  title?: string;
  precision?: number;
  unit?: string;
}
```

## 事件

`onDrillDown`、`onCollapseChange`、`onFilterChange`、`onExport`、`onRetry`。

## 插槽

`header`、`toolbar`、`cell`、`rowHeader`、`columnHeader`、`totalCell`、`empty`、`loading`。

## 状态与变体

`idle`、`loading`、`empty`、`error`、`heatmap`、`drillable`、`collapsed`。

## 键盘与可访问性

- 真实 `table` 语义；行/列头用 `th` + `scope`；合计单元格有文本“合计”。
- 下钻按钮有“查看 X 的明细”可访问名。
- 大表虚拟化；键盘可滚动。
- 颜色热力不是唯一编码；数值始终可见。
- 提供“导出数据表”作为图形化聚合的等价视图。

## 平台适配

- 移动端 `readonly` 或 `adapted`：限制列维度，横向滚动，单元格点击查看明细。
- 导出与打印遵循脱敏与权限。

## 组合与相关控件

- 明细 → `Table`。
- 图表 → `Chart`。
- 报表 → `ReportDesigner`。
- 导出 → `DataProps.export`。

## 反例与边界

- 不用透视表编辑原始行。
- 不在前端对百万行做全量聚合；服务端下推。
- 不让度量字段隐式转 `number` 丢失精度。
