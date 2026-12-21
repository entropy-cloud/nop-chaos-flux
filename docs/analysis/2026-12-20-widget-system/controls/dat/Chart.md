# Chart 图表

> DAT-04 · 数据 · 平台 W/M · kind data · valueKind dataset · a11y `figure + data table`
> 继承：BaseProps、ChartProps、A11yProps

## 用途

声明式数据可视化：折线、柱、饼、面积、散点、雷达、仪表、漏斗、热力、桑基、K 线、地图、迷你图。图表类型是 `preset`，不是值模型联合。

## 值模型

`T[]` 数据集。层级数据用 `path`/`parent` 字段，图数据用 `source`/`target` 字段；`encoding` 把字段映射到视觉通道。

## 属性

### 继承

- `ChartProps`（`02-property-conventions.md` §12）：`data`、`encoding`、`mark`、`preset`、`transform`、`scale`、`axes`、`legend`、`tooltip`、`tableView`、`ariaLabel`。

### 专有

| 属性             | 类型                                                                    | 默认         | 说明                     |
| ---------------- | ----------------------------------------------------------------------- | ------------ | ------------------------ |
| `height`         | `number \| string`                                                      | `320`        | 图表高度。               |
| `responsive`     | `boolean`                                                               | `true`       | 随容器宽度重排。         |
| `colorPalette`   | `string[]`                                                              | 主题         | 系列色板。               |
| `animation`      | `boolean`                                                               | `true`       | 动画；减少动效时关闭。   |
| `stack`          | `false \| 'normal' \| 'percent'`                                        | `false`      | 堆叠。                   |
| `curve`          | `'linear' \| 'smooth' \| 'step'`                                        | `'linear'`   | 折线插值。               |
| `barGap`         | `number`                                                                | 主题         | 柱间距。                 |
| `barRadius`      | `number`                                                                | `0`          | 柱圆角。                 |
| `innerRadius`    | `number \| string`                                                      | `0`          | 饼/环内径。              |
| `orient`         | `'vertical' \| 'horizontal'`                                            | `'vertical'` | 柱/条方向。              |
| `showGrid`       | `boolean`                                                               | `true`       | 网格线。                 |
| `dataZoom`       | `false \| { type: 'slider' \| 'inside'; start?: number; end?: number }` | `false`      | 缩放。                   |
| `brush`          | `boolean`                                                               | `false`      | 框选。                   |
| `crosshair`      | `boolean`                                                               | `true`       | 十字准线。               |
| `markLine`       | `MarkLine[]`                                                            | `[]`         | 参考线（阈值、均值）。   |
| `markArea`       | `MarkArea[]`                                                            | `[]`         | 区间标注。               |
| `annotations`    | `Annotation[]`                                                          | `[]`         | 数据点标注。             |
| `thresholds`     | `{ value: number; tone: Tone; label?: string }[]`                       | `[]`         | 阈值分区。               |
| `numberFormat`   | `string`                                                                | —            | 数值格式。               |
| `timeZone`       | `string`                                                                | 平台         | 时间轴时区。             |
| `loading`        | `boolean`                                                               | `false`      | 加载。                   |
| `error`          | `Error`                                                                 | —            | 错误。                   |
| `emptyText`      | `ReactNode`                                                             | i18n         | 空态。                   |
| `onDataClick`    | `(point, event) => void`                                                | —            | 数据点点击。             |
| `onLegendChange` | `(visibleSeries: string[]) => void`                                     | —            | 图例切换。               |
| `onBrushEnd`     | `(range) => void`                                                       | —            | 框选。                   |
| `onZoom`         | `(range) => void`                                                       | —            | 缩放。                   |
| `export`         | `{ formats: ('png' \| 'svg' \| 'csv')[]; onExport?: (format) => void }` | —            | 导出。                   |
| `summary`        | `string`                                                                | 自动生成     | 读屏摘要；优先业务语言。 |

## 事件

`onDataClick`、`onLegendChange`、`onBrushEnd`、`onZoom`、`onExport`、`onRetry`。

## 插槽

`header`、`footer`、`tooltip`、`legend`、`empty`、`loading`、`error`、`tableView`。

## 状态与变体

`idle`、`loading`、`empty`、`error`、`zoomed`、`brushed`、`stacked`、`horizontal`。`preset` 覆盖常见类型；`mark` + `encoding` 是底层契约。

## 键盘与可访问性

- `figure` + `ariaLabel`；图例可键盘切换（每个图例项是按钮，`aria-pressed`）。
- 数据点必须可通过键盘浏览：方向键在系列/数据点间移动，Enter 查看详情；tooltip 在聚焦时显示。
- 必须提供数据表回退（`tableView`）或文本摘要；`ariaLabel` 不能替代数据。
- 不只靠颜色区分系列：线型、点形、直接标签至少再给一种。
- 动画可关；不在数据更新时逐点播报。

## 平台适配

- Mobile：`adapted`。降低标签密度、图例可折叠、tooltip 用点按；横向滚动或缩放；高度按内容。
- 大数据降采样；移动端减少动画与阴影。
- 触控目标：数据点附近的热区 ≥ 44×44（可重叠时选最近点）。

## 组合与相关控件

- 表格 → `Table`（明细）。
- 透视图 → `PivotTable`。
- 拓扑/流程图 → `TopologyGraph` / `FlowDesigner`。
- 仪表盘 → `Dashboard` 模式。

## 反例与边界

- 不用图表编辑数据。
- 不用 3D 饼图或纯装饰动画。
- 不在饼图放超过 7 类；用条形。
- 不截断 y 轴误导比较（除非显式标注）。
- 不把颜色作为唯一编码。
