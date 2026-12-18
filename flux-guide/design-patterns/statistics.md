# 统计数字（`statistics` / `stat-tile` / `sparkline`）

> 三个纯展示数据组件：`statistics` 渲染"共 N 条"总条数文本（常配 crud/table `footerToolbar`）；`stat-tile` 是 BI KPI 卡片（大数字 + 涨跌 + 迷你趋势）；`sparkline` 是独立 SVG 迷你趋势图原子。均无事件、无组件方法。

## statistics（总条数）

> 源码：`packages/flux-renderers-data/src/statistics-renderer.tsx` · 契约：`packages/flux-renderers-data/src/w2a-data-composition-definitions.ts`

```jsonc
{ "type": "statistics", "total": "${pagedUsers.total}" }
```

| 属性    | 类型   | 默认值 | 说明                                                                                                  |
| ------- | ------ | ------ | ----------------------------------------------------------------------------------------------------- |
| `total` | number | `0`    | 总条数；undefined/null 按 0 渲染。文本模板 i18n（中文「共 N 条」），可经 `flux.pagination.total` 覆盖 |

典型位置：crud / table 的 `footerToolbar`（见 `crud.md`）；crud 上下文里常用 `$crud.total` 绑定内置总数（该别名由 crud 编译期注入，校验器无法静态验证）。

## stat-tile（KPI 卡片）

> 源码：`packages/flux-renderers-data/src/stat-tile-renderer.tsx` · 契约：`packages/flux-renderers-data/src/stat-tile-renderer-definition.ts`

```jsonc
{
  "type": "stat-tile",
  "label": "本月营收",
  "value": "${kpi.revenue}",
  "prefix": "¥",
  "suffix": "万",
  "delta": { "value": 12.5, "label": "同比 +12.5%", "direction": "up" },
  "sparkline": "${kpi.trend}",
  "formatter": { "thousands": true, "decimals": 1 },
}
```

| 属性        | 类型                                      | 默认值                            | 说明                                                                                                                           |
| ----------- | ----------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `label`     | string \| schema                          |                                   | 卡片标题（value-or-region）                                                                                                    |
| `value`     | SchemaValue                               |                                   | KPI 数字（支持 `${expr}`）；null/undefined/非数字渲染 `--` 占位；数字字符串会解析                                              |
| `prefix`    | string                                    |                                   | 数值前缀（如 `¥`）                                                                                                             |
| `suffix`    | string                                    |                                   | 数值后缀（如 `万`）                                                                                                            |
| `delta`     | number \| `{ value, label?, direction? }` |                                   | 同比/环比：数字即百分数（`12.5` 显示 `+12.5%`）；对象可自定义 label 与方向；方向缺省按符号推导（正 up / 负 down / 零 neutral） |
| `sparkline` | number[] \| `${expr}`                     |                                   | 迷你趋势数据；空/非法数据降级为无 sparkline，KPI 数字照常渲染                                                                  |
| `formatter` | `{ thousands?, decimals? }`               | `thousands: false`、`decimals: 0` | 千分位与小数位（`Intl.NumberFormat`，随宿主 locale）                                                                           |
| `status`    | `'up' \| 'down' \| 'neutral'`             |                                   | 涨跌色显式声明，优先于 delta 对象的 `direction` 与符号推导：up 正向色 / down 负向色 / neutral 灰                               |

内置 sparkline 固定 96×32 布局（单点渲染圆点、无渐变/平滑配置）；需要这些能力用独立 `sparkline` 组件组合。

## sparkline（迷你趋势图）

> 源码：`packages/flux-renderers-data/src/sparkline-renderer.tsx` · 契约：`packages/flux-renderers-data/src/sparkline-renderer-definition.ts`

```jsonc
{
  "type": "sparkline",
  "data": "${trend.weekly}",
  "width": 120,
  "height": 32,
  "fill": true,
  "smooth": true,
  "color": { "status": "up" },
}
```

| 属性     | 类型                   | 默认值         | 说明                                                                                                                                   |
| -------- | ---------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `data`   | number[] \| `${expr}`  |                | 趋势数据；空/非法数据渲染空占位（`data-slot="sparkline-empty"`）                                                                       |
| `width`  | number                 | `120`          | 画布宽 px                                                                                                                              |
| `height` | number                 | `32`           | 画布高 px                                                                                                                              |
| `color`  | string \| `{ status }` | 首尾值推导方向 | 静态描边色；或 `{ status: 'up' \| 'down' \| 'neutral' }` 按趋势语义取 CSS 变量（`--success` / `--destructive` / `--muted-foreground`） |
| `fill`   | boolean                | `false`        | 折线下方渐变填充（顶 25% 透明度渐隐）                                                                                                  |
| `smooth` | boolean                | `false`        | 贝塞尔平滑曲线（缺省折线）                                                                                                             |
| `min`    | number                 | 数据最小值     | 显式 Y 域下界                                                                                                                          |
| `max`    | number                 | 数据最大值     | 显式 Y 域上界                                                                                                                          |

- 趋势方向推导：末值 > 首值 → `up`，反之 `down`，相等 `neutral`；`color.status` 或根元素 `data-status` 可显式覆盖。
- 单个数据点渲染居中圆点；min/max 传入后显式固定 Y 域（多条 sparkline 对齐刻度时用）。
- 纯展示零交互（无事件），`aria-hidden`。

## 进阶

- **stat-tile vs sparkline**：stat-tile 内嵌 sparkline 是卡片级组合语义（固定 96×32、无配置）；独立 `sparkline` 是可自由摆放的展示原子（可配 fill/smooth/min/max）。二者共享同一套路径计算（`sparkline-path.ts`）。
- **涨跌色**：stat-tile `status` 与 sparkline `color.status` 走主题 token（`text-success` / `text-destructive` / `text-muted-foreground`、对应 CSS 变量），随主题切换。
- **空态契约**：三者对空/非法数据都是降级渲染（`--` 占位 / 无趋势线 / 空占位），不抛错、不显示错误 UI。
