# ECharts 图表（`echarts`）

> 透传 Apache ECharts 原生 `option` 的图表渲染器：覆盖 `chart`（recharts）不支持的扩展类型（sankey/treemap/tree/gauge/funnel/radar/map/boxplot/candlestick 等全量 22 类 series）、dataset/encode 原生语义与丰富交互。echarts 是 optional peer + 懒 chunk，未挂载本组件的宿主零加载。普通柱/折/饼/散点/面积/热力用 `chart` 更轻，见 `chart.md`。

> 源码：`packages/flux-renderers-data/src/echarts-renderer.tsx` · 契约：`packages/flux-renderers-data/src/echarts-renderer-definition.ts`

## 最小示例

```jsonc
{
  "type": "echarts",
  "height": 320,
  "option": {
    "tooltip": { "trigger": "axis" },
    "xAxis": { "type": "category", "data": ["一月", "二月", "三月"] },
    "yAxis": { "type": "value" },
    "series": [{ "type": "line", "data": [150, 230, 224] }],
  },
}
```

- `option` 是 **ECharts 原生 option 对象**（或解析为对象的表达式），整体透传 `setOption`——属性名/语义以 ECharts 文档为准，flux 不做二次封装。
- option 里不能写函数（JSON 无法表达函数）：`renderItem` 等 custom series 回调经表达式绑定由宿主提供（`xui:imports` 注册的 builder 返回含函数的 option）。

## Props

通用属性见 `../README.md#5-跨组件共性`。

| 属性          | 类型                                                             | 默认值       | 说明                                                                                                                    |
| ------------- | ---------------------------------------------------------------- | ------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `option`      | object \| 表达式                                                 |              | ECharts 原生 option；非对象 → 显式空态，不 setOption                                                                    |
| `dataset`     | `{ source, dimensions?, transform? }`                            |              | schema 级数据绑定：`source` 为 `${expr}`（行数组/列式对象/二维数组）或静态数组；存在时**覆盖** `option.dataset`         |
| `renderer`    | `'canvas' \| 'svg'`                                              | `'canvas'`   | init 渲染模式                                                                                                           |
| `initOptions` | `{ width?, height?, devicePixelRatio?, useDirtyRect?, locale? }` |              | `echarts.init` 第三参透传                                                                                               |
| `theme`       | string \| object                                                 | `'flux'`     | 主题；缺省应用自动注册的 `flux` 主题（读 `--chart-1..5` 等 CSS 变量，与 recharts 侧视觉一致）；指定则透传               |
| `notMerge`    | boolean                                                          | `false`      | `setOption` 第二参：true 时全量替换而非合并                                                                             |
| `lazyUpdate`  | boolean                                                          | `false`      | `setOption` 第二参：延迟更新                                                                                            |
| `height`      | number \| string                                                 | `'400px'`    | 容器高度                                                                                                                |
| `events`      | `Record<on*名, ActionSchema>`                                    |              | ECharts 原生事件桥接，见下节                                                                                            |
| `map`         | `{ name, geoJson }`                                              |              | 地图注册桥接：init 前 `registerMap(name, geoJson)`（幂等）；`option.series[].map` 引用同名地图；仅注册数据不生成 series |
| `empty`       | string \| schema                                                 | 「暂无数据」 | 空态插槽（value-or-region）                                                                                             |
| `componentId` | string                                                           | 节点 `id`    | 组件句柄 id；同时用作 `window.__flux_echarts_<id>` 观察锚点（e2e 取实例句柄）                                           |

## 事件

事件写在 `events` 映射里（flux `on*` 名 → ECharts 原生事件名），payload 是 **ECharts 原生 event params**；action args 里 `${event.xxx}` 在**派发期**求值（模板原样保留到 dispatch，不经编译期深求值）：

| `events` 键             | 原生事件              | payload              |
| ----------------------- | --------------------- | -------------------- |
| `onClick`               | `click`               | echarts event params |
| `onDblClick`            | `dblclick`            | echarts event params |
| `onMouseOver`           | `mouseover`           | echarts event params |
| `onMouseOut`            | `mouseout`            | echarts event params |
| `onMouseDown`           | `mousedown`           | echarts event params |
| `onMouseUp`             | `mouseup`             | echarts event params |
| `onContextMenu`         | `contextmenu`         | echarts event params |
| `onDataZoom`            | `dataZoom`            | echarts event params |
| `onLegendSelectChanged` | `legendselectchanged` | echarts event params |

未知键 warn 忽略；事件 action 派发失败捕获 + warn，不崩页面。

## dataset + encode 数据绑定

数据由外部 data-source 加载到 scope，渲染器零请求；`dataset.source` 经表达式消费：

```jsonc
{
  "type": "echarts",
  "dataset": { "source": "${salesRows}", "dimensions": ["month", "revenue"] },
  "option": {
    "xAxis": { "type": "category" },
    "yAxis": { "type": "value" },
    "series": [{ "type": "bar", "encode": { "x": "month", "y": "revenue" } }],
  },
}
```

- `source` 三种形态：对象数组、列式对象（每键一列）、二维数组；非法形态 warn 且不注入 dataset。
- `dimensions` 与 source 键不一致、`encode` 引用未声明维度 → dev warn（ECharts 语义继续）。
- 空数组 → 显式空态（`data-empty="true"`），不 init 实例。
- 图结构类（sankey/tree/treemap/radar/graph/sunburst）按 ECharts 原生语义在 series 内嵌 `data`（及 `links`），不适用 dataset+encode。

## 事件示例

```jsonc
{
  "type": "echarts",
  "componentId": "trendChart",
  "option": { "series": [{ "type": "gauge", "data": [{ "value": 68 }] }] },
  "events": {
    "onClick": {
      "action": "showToast",
      "args": { "level": "info", "message": "clicked: ${event.name}" },
    },
    "onLegendSelectChanged": {
      "action": "setValue",
      "args": { "path": "legendSelected", "value": "${event.selected}" },
    },
  },
}
```

## 插槽

| 插槽    | 作用域参数（`$slot.xxx`） | 说明                           |
| ------- | ------------------------- | ------------------------------ |
| `empty` | —                         | 空态内容，覆盖默认「暂无数据」 |

## 组件方法

| `component:<id>` | 参数 | 返回 | 说明                                                                            |
| ---------------- | ---- | ---- | ------------------------------------------------------------------------------- |
| `resize`         | —    | —    | 请求当前 echarts 实例重算布局（容器尺寸变化一般由内置 ResizeObserver 自动处理） |

## 进阶

- **选型差异**：`chart` = 声明式配置（`chartType`/`source`/`series.dataRegionKey`，recharts 封装）；`echarts` = option 透传（全量原生能力，flux 只管生命周期/主题/事件桥）。同一页面可混用。
- **按需加载**：echarts 符号仅经 `echarts-setup.ts` 单一注册模块进入（22 类 series + 全组件 + canvas/svg renderer），渲染器懒加载使 echarts 整体位于懒 chunk；裁剪点即该文件的注册清单。
- **生命周期**：懒加载 → init（theme/renderer/initOptions）→ setOption（引用比对，option 引用不变不重设）→ ResizeObserver 自动 resize → 卸载 dispose；`loading`/空数据时不 init（只预载 chunk）。
- **失败路径**：echarts chunk 加载失败 → `data-slot="echarts-error"` 占位 + warn，不崩溃且不掩盖空态。
- **地图**：GeoJSON 由宿主经 data-source 加载进 scope，`map.geoJson` 表达式绑定；未就绪/非法 → warn + 空态，就绪后重走 init。
- **主题切换**：`flux` 主题在 init 时解析 CSS 变量，运行时切主题 token 需重挂载组件。
