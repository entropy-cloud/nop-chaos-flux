# Chart 图表（`chart`）

> 基于 recharts 的声明式图表：传入行数组 `source` + `chartType` 即出图，适合 bar/line/pie/scatter/area/heatmap 的轻量场景。需要 sankey/treemap/gauge/map 等扩展类型或 ECharts 原生语义（dataset/encode、dataZoom）时用 `echarts`，见 `echarts.md`。

> 源码：`packages/flux-renderers-data/src/chart-renderer.tsx` · 契约：`packages/flux-renderers-data/src/data-renderer-definitions-aux.ts`

## 最小示例

```jsonc
{
  "type": "chart",
  "chartType": "bar",
  "source": "${monthlySales}", // 行数组：[{ month, amount }, ...]
  "xAxis": { "dataKey": "month" },
  "yAxis": { "label": "金额" },
  "height": 300,
  "title": "月度销售额",
}
```

- 数据结构是**行数组**：每行一个记录，系列经 `series[].dataRegionKey` 指向行里的数值字段。
- 不写 `xAxis.dataKey` 时不渲染 X 轴；`chartType` 缺省/非法回落 `'bar'`。

## Props

通用属性见 `../README.md#5-跨组件共性`；`title` 可写字符串或 schema fragment（value-or-region）。

| 属性             | 类型                                                           | 默认值                        | 说明                                                                                                                     |
| ---------------- | -------------------------------------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `chartType`      | `'bar' \| 'line' \| 'pie' \| 'scatter' \| 'area' \| 'heatmap'` | `'bar'`                       | 图表类型；`series[0].type` 可覆盖顶层类型（非法值回落 `'bar'`）                                                          |
| `source`         | 行数组                                                         |                               | 数据绑定（`${expr}` 指向 scope 中的记录数组）；非数组按空处理                                                            |
| `series`         | ChartSeries[]                                                  |                               | 系列声明，见下表                                                                                                         |
| `xAxis`          | `{ dataKey?, label? }`                                         |                               | X 轴：`dataKey` 是行中类别字段，`label` 轴名                                                                             |
| `yAxis`          | `{ label?, integerTicks? }` \| `YAxis[]`                       |                               | 单轴形态向后兼容；数组形态启用双/多轴（须至少一个 series 带 `yAxisId` 才生效），缺省下标 0 → left、其余 → right          |
| `height`         | number \| string                                               | `400`                         | 高度 px；窄容器（<768px）下数值高度封顶 300                                                                              |
| `legend`         | boolean                                                        | 多系列 `true`，单系列 `false` | 图例；pie 恒为逐切片图例                                                                                                 |
| `stacked`        | boolean                                                        | `false`                       | 堆积（仅 bar/area 生效）                                                                                                 |
| `grid`           | boolean                                                        | `true`                        | 网格线（仅笛卡尔类型）                                                                                                   |
| `colors`         | string[]                                                       | 5 个 `--chart-N` 主题色       | 系列调色板，超出循环取色                                                                                                 |
| `referenceLines` | `{ value, label?, color?, dashed? }[]`                         |                               | 水平参考线（SPC 的 UCL/CL/LCL），仅 line/bar/area 渲染；信息进入无障碍摘要                                               |
| `band`           | `{ upper, lower, color?, opacity? }`                           |                               | 上下界阴影带，缺任一边界则忽略；缺省色 `--chart-2`、透明度 0.08                                                          |
| `markers`        | `{ dataKey?, indices?, color? }`                               |                               | 异常点标记（仅 line）：`dataKey` 按行内布尔标志挑点，`indices` 按点下标；无 markers 时为无点折线；缺省色 `--destructive` |
| `brush`          | boolean                                                        | `false`                       | recharts Brush 数据缩放条（line/bar/area，需 `xAxis.dataKey`）                                                           |
| `loading`        | boolean                                                        |                               | 加载态（spinner）；loading 优先于空态                                                                                    |
| `empty`          | string \| schema                                               | 「暂无数据」                  | 空态插槽（value-or-region）                                                                                              |
| `componentId`    | string                                                         | 节点 `id`                     | 组件句柄 id（`component:refresh` 等寻址）                                                                                |

**`series[]`（ChartSeries）**：

| 字段             | 类型                             | 说明                                                                                  |
| ---------------- | -------------------------------- | ------------------------------------------------------------------------------------- |
| `name`           | string                           | 系列名（图例/tooltip 标签）                                                           |
| `type`           | ChartType                        | 仅**首个系列**的 `type` 生效：覆盖顶层 `chartType` 决定整体图表类型                   |
| `data`           | `number[] \| { name?, value }[]` | 直接内联数据（仅 `source` 为空时消费首个系列的 `data`；两者同设时 source 优先并告警） |
| `dataRegionKey`  | string                           | 从 `source` 每行取值字段（系列数据键）                                                |
| `yAxisId`        | number                           | 双轴归属（`yAxis` 数组下标），缺省 0                                                  |
| `colors`         | string[]                         | 逐点定长色板（按点索引取色，超出循环），仅 bar/scatter                                |
| `colorRegionKey` | string                           | 从每行记录取色值（CSS 颜色字符串），仅 bar/scatter；与 `colors` 互斥                  |

**`yAxis[]`（YAxis）**：`{ label?, position?: 'left' \| 'right', integerTicks? }`；`integerTicks: true` 强制整数刻度（0..ceil(max)，避免 1.5/2.5 半格）。

## 事件

| 事件      | payload       | 说明                                                                                                 |
| --------- | ------------- | ---------------------------------------------------------------------------------------------------- |
| `onClick` | 原生 DOM 事件 | 画布点击（或 Enter/Space 键激活）触发；**不是**数据点事件，payload 无 `dataKey`/`value` 之类图表字段 |
| `onHover` | 原生 DOM 事件 | 鼠标进入画布触发                                                                                     |

```jsonc
{
  "type": "chart",
  "chartType": "bar",
  "source": "${chartData}",
  "height": 300,
  "onClick": { "action": "showToast", "args": { "level": "info", "message": "图表被点击" } },
}
```

## 插槽

| 插槽    | 作用域参数（`$slot.xxx`） | 说明                                              |
| ------- | ------------------------- | ------------------------------------------------- |
| `title` | —                         | 标题（value-or-region：字符串或 schema fragment） |
| `empty` | —                         | 空态内容，覆盖默认「暂无数据」                    |

## 组件方法

| `component:<id>` | 参数 | 返回 | 说明                                                |
| ---------------- | ---- | ---- | --------------------------------------------------- |
| `resize`         | —    | —    | 重新测量容器宽度并重算布局（recharts 按容器宽渲染） |

## 常用配方

堆积面积图：

```jsonc
{
  "type": "chart",
  "chartType": "area",
  "source": "${regionSales}",
  "xAxis": { "dataKey": "quarter" },
  "height": 300,
  "stacked": true,
  "legend": true,
}
```

SPC 控制图（参考线 + 控制限带 + 失控点标记）：

```jsonc
{
  "type": "chart",
  "chartType": "line",
  "source": "${spcSamples}",
  "xAxis": { "dataKey": "subgroupNo" },
  "series": [{ "name": "均值", "dataRegionKey": "mean" }],
  "referenceLines": [
    { "value": 13.5, "label": "UCL", "dashed": true, "color": "#ef4444" },
    { "value": 10.2, "label": "CL", "color": "#16a34a" },
    { "value": 6.9, "label": "LCL", "dashed": true, "color": "#ef4444" },
  ],
  "band": { "upper": 13.5, "lower": 6.9 },
  "markers": { "dataKey": "isOutOfControl", "color": "#ef4444" },
}
```

逐点上色（单系列多色，bar/scatter；如"逾期红 / 今天橙 / 未来蓝"）：

```jsonc
{
  "type": "chart",
  "chartType": "bar",
  "source": "${pressure?.items}",
  "xAxis": { "dataKey": "bucket" },
  "series": [{ "name": "压力", "dataRegionKey": "count", "colorRegionKey": "tone" }],
}
```

heatmap：行结构为 `{ x, y, value }`（x/y 类别、value 数值），畸形行丢弃；单图超过 2000 格截断渲染。自绘网格（recharts 无原生 heatmap），无轴/图例/tooltip。

双轴折线：`yAxis` 写数组并给系列标 `yAxisId`：

```jsonc
{
  "type": "chart",
  "chartType": "line",
  "source": "${metrics}",
  "xAxis": { "dataKey": "date" },
  "yAxis": [{ "label": "销量", "integerTicks": true }, { "label": "转化率" }],
  "series": [
    { "name": "销量", "dataRegionKey": "orders", "yAxisId": 0 },
    { "name": "转化率", "dataRegionKey": "cvr", "yAxisId": 1 },
  ],
}
```

## 进阶

- **静默空白检测**：`source` 非空但所有系列键都取不到值 → 显示空态 + dev 告警（避免"有数据但图是白的"难排查）。
- **无障碍**：画布 `role="img"` + sr-only 数据摘要（前 20 条 + 参考线），标题参与可达名。
- **窄容器适配**：实测容器宽 <768px 时数值高度封顶 300px、图例换行（`data-responsive="narrow"` 标记）。
