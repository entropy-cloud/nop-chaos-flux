# Pivot Table 透视表（`pivot-table`）

> 基于 @visactor/vtable 的透视表：行/列维度交叉 + 指标聚合（SUM/AVG/COUNT/MIN/MAX/NONE），支持小计总计、排序、过滤与进度条/迷你图单元格。包：`@nop-chaos/flux-renderers-pivot`。明细/列表表格用 [table.md](table.md)，不需要行列聚合的场景不要用本组件。

> 源码：`packages/flux-renderers-pivot/src/pivot-renderer.tsx` · 契约：`packages/flux-renderers-pivot/src/pivot-renderer-definitions.ts`

## 宿主注册

不在默认 bundle 内，宿主需单独注册：

```ts
import { registerPivotRenderers } from '@nop-chaos/flux-renderers-pivot';
registerPivotRenderers(registry); // pivot-table
```

`@visactor/vtable` 全量留在异步 chunk（`createLazyRendererComponent` 懒加载），注册本身零开销。

## 最小示例

```jsonc
{
  "type": "pivot-table",
  "rowDimensions": ["region"],
  "columnDimensions": ["quarter"],
  "indicators": [{ "field": "amount", "title": "销售额", "aggregationType": "SUM" }],
  "records": [
    { "region": "华东", "quarter": "Q1", "amount": 120 },
    { "region": "华东", "quarter": "Q2", "amount": 150 },
    { "region": "华北", "quarter": "Q1", "amount": 80 },
  ],
}
```

## 远程数据 + 聚合配置示例

```jsonc
{
  "type": "pivot-table",
  "id": "salesPivot",
  "source": "${salesRecords}",
  "rowDimensions": [{ "dimensionKey": "region", "title": "大区", "width": 120 }],
  "columnDimensions": ["quarter"],
  "indicators": [
    { "field": "amount", "title": "销售额", "aggregationType": "SUM", "cellType": "progressbar" },
    { "field": "amount", "title": "均值", "aggregationType": "AVG" },
  ],
  "dataConfig": {
    "totals": { "row": { "showGrandTotals": true, "grandTotalLabel": "总计" } },
    "sortRules": [{ "field": "amount", "sortType": "DESC" }],
    "filterRules": [{ "field": "amount", "operator": ">", "value": 0 }],
  },
  "widthMode": "autoWidth",
  "cornerTitleOnDimension": "row",
  "height": 400,
  "onCellClick": { "action": "showToast", "args": { "message": "cell ${event.col},${event.row}" } },
}
```

## Props

通用属性见 [../README.md#5-跨组件共性](../README.md#5-跨组件共性)；表单项通用属性对本组件无额外语义（非表单字段）。

| 属性                     | 类型                                                | 默认值     | 说明                                                                                                                       |
| ------------------------ | --------------------------------------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------- |
| `records`                | `object[]`                                          | —          | 直接数据入口（表达式/data-source 求值）。与 `source` 互斥，同设时 `source` 优先 + dev warn                                 |
| `source`                 | `object[]`                                          | —          | 原始数据集入口，优先于 `records`                                                                                           |
| `rowDimensions`          | `Dimension[]`                                       | —          | 行维度；字符串或对象（见下表），非法条目跳过 + dev warn                                                                    |
| `columnDimensions`       | `Dimension[]`                                       | —          | 列维度，结构同上                                                                                                           |
| `indicators`             | `Indicator[]`                                       | —          | 指标（值列）；**无任何合法 indicator 时整体降级空态** + dev warn                                                           |
| `dataConfig`             | `DataConfig`                                        | —          | 聚合/小计总计/排序/过滤（见下表）                                                                                          |
| `widthMode`              | `"adaptive" \| "autoWidth" \| "auto" \| "standard"` | `adaptive` | 列宽模式；schema 值 `auto` 归一化为 `autoWidth`（按内容自适应 + 横向滚动，避免数字截断）                                   |
| `cornerTitleOnDimension` | `"row" \| "column" \| "none" \| "all"`              | —          | 角头 titleOnDimension 映射；未声明不输出 corner                                                                            |
| `height`                 | `number \| string`                                  | `320`      | 容器高度（数字 px 或 CSS 高度串）                                                                                          |
| `loading`                | `boolean`                                           | `false`    | true 时渲染 loading 占位（实例释放，翻回 false 后重建）                                                                    |
| `theme`                  | `object`                                            | —          | VTable theme 覆盖：token 映射产出后按 key 覆盖，section 级对象（defaultStyle/headerStyle/bodyStyle/frameStyle…）深合并一层 |

### 维度（`rowDimensions[]` / `columnDimensions[]`）

| 形态   | 字段                   | 说明                                                |
| ------ | ---------------------- | --------------------------------------------------- |
| 字符串 | —                      | `dimensionKey` = 字符串本身，`title` 同值           |
| 对象   | `dimensionKey`（必填） | 数据字段名；缺失/空 → 条目跳过 + dev warn           |
| 对象   | `title?`               | 表头显示名；缺省 `dimensionKey`                     |
| 对象   | `headerStyle?`         | 表头样式对象（透传 VTable）                         |
| 对象   | `width?`               | 维度列固定宽度（number px 或 CSS 串），避免挤压截断 |

### 指标（`indicators[]`）

| 字段              | 类型                                                    | 默认值  | 说明                                    |
| ----------------- | ------------------------------------------------------- | ------- | --------------------------------------- |
| `field`           | `string`                                                | —       | 数据字段名（必填，空值条目跳过）        |
| `title`           | `string`                                                | `field` | 指标列显示名                            |
| `aggregationType` | `"SUM" \| "AVG" \| "COUNT" \| "MIN" \| "MAX" \| "NONE"` | `SUM`   | 聚合类型；非法值 dev warn 并降级 `NONE` |
| `cellType`        | `"text" \| "progressbar" \| "sparkline"`                | `text`  | 单元格形态；非法值回退 `text`           |

### `dataConfig`

| 字段          | 结构                                                                                                                      | 说明                                                                                                                                                       |
| ------------- | ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `totals`      | `{ row?, column? }`，每侧：`showGrandTotals?` `showSubTotals?` `subTotalsDimensions?` `grandTotalLabel?` `subTotalLabel?` | 布尔标志缺省 `false`；label 仅声明时输出。`subTotalsDimensions` 命中该侧 leaf 维度时剔除该条目（全空明细防御；全部剔除时联动关 `showSubTotals`）+ dev warn |
| `sortRules`   | `[{ field, sortType?: "ASC" \| "DESC" }]`                                                                                 | `sortType` 缺省 `ASC`；非法值 dev warn 降级 `ASC`；缺 `field` 条目跳过                                                                                     |
| `filterRules` | `[{ field, operator, value }]`                                                                                            | `operator`：`=` `!=` `>` `>=` `<` `<=` `IN` `NOT_IN` `LIKE`；非法算子/缺 `field` 条目跳过 + dev warn                                                       |

## 事件

VTable 实例事件桥接为 schema 事件；payload = `{ type, ...VTable 原始参数, col, row }`（原始参数全量透传，`col`/`row` 顶置；action 经 `${event.col}`/`${event.row}` 或裸 `${col}`/`${row}` 读取）。

| 事件                | payload（注册表声明字段）                                | VTable 事件         | 说明           |
| ------------------- | -------------------------------------------------------- | ------------------- | -------------- |
| `onCellClick`       | `{ type: "pivot:cell-click", col: number, row: number }` | `click_cell`        | 单元格点击     |
| `onSelectionChange` | `{ type: "pivot:selection-change" }`                     | `selected_cell`     | 选中单元格变化 |
| `onSort`            | `{ type: "pivot:sort-click" }`                           | `sort_click`        | 点击排序       |
| `onDrill`           | `{ type: "pivot:drill-click" }`                          | `drillmenu_click`   | 下钻菜单点击   |
| `onCellEdit`        | `{ type: "pivot:cell-edit" }`                            | `change_cell_value` | 单元格编辑提交 |

单个回调抛错被桥接层捕获（console.error），不影响表格与后续事件。

## 插槽

| 插槽    | 作用域参数 | 说明                                                                                                  |
| ------- | ---------- | ----------------------------------------------------------------------------------------------------- |
| `empty` | —          | 无合法 indicators、或数据为空/非数组时渲染（value-or-region；缺省无数据文案），此时不创建 VTable 实例 |

## 进阶

- **数据更新无 remount**：option 签名（剔除 records 的序列化）不变 + records 引用变化 → `setRecords` 增量更新（聚合/总计随之重算）；签名变化 → `updateOption` 全量；`loading`/空态期间实例 release。
- **主题链路**：读取 CSS 变量 `--background`/`--foreground`/`--border`（裸 HSL 三元组兼容）映射为 VTable theme（header/body/frame 等 section），`theme` prop 在映射结果上按 key 覆盖；监听 `data-theme`/`data-mode` 翻转自动重映射。变量缺失回退浅色默认。
- **程序化断言锚点**：实例暴露为 `window.__flux_pivot_<schema id>`（e2e/调试用）。
- **schema 校验告警**：`indicators`/维度条目结构非法、`aggregationType`/`cellType`/`cornerTitleOnDimension` 非法值在编译期发 `invalid-property-value`/`invalid-property-shape`/`missing-required-field` 诊断（不阻断编译，运行期逐条降级）。
