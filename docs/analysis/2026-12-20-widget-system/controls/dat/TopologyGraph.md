# TopologyGraph 拓扑图

> DAT-13 · 数据 · 平台 W（M: adapted） · kind data · valueKind dataset · a11y `figure + graph alternative`
> 继承：BaseProps、DataProps、A11yProps

## 用途

展示大规模关系网络：网络拓扑、依赖关系、服务调用、风控关系、知识图谱。它是只读/半交互视图，不是流程编辑器（`FlowDesigner`）。

## 值模型

```ts
interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
}
interface GraphNode {
  id: string;
  label: string;
  type?: string;
  status?: 'normal' | 'warning' | 'error' | 'offline';
  group?: string;
  weight?: number;
  raw?: unknown;
}
interface GraphEdge {
  id?: string;
  source: string;
  target: string;
  label?: string;
  type?: string;
  weight?: number;
  status?: string;
}
```

## 属性

### 继承

- `DataProps`：`dataSource`、`loading`、`error`、`permissions`。

### 专有

| 属性                | 类型                                                     | 默认        | 说明                       |
| ------------------- | -------------------------------------------------------- | ----------- | -------------------------- |
| `data`              | `GraphData`                                              | `*`         | 图数据。                   |
| `layout`            | `'force' \| 'dagre' \| 'circular' \| 'radial' \| 'grid'` | `'force'`   | 布局。                     |
| `layoutOptions`     | `Record<string, unknown>`                                | —           | 布局参数。                 |
| `nodeRender`        | `(node, state) => ReactNode`                             | 标签        | 节点渲染。                 |
| `edgeRender`        | `(edge, state) => ReactNode`                             | 线          | 边渲染。                   |
| `onNodeClick`       | `(node) => void`                                         | —           | 节点点击。                 |
| `onEdgeClick`       | `(edge) => void`                                         | —           | 边点击。                   |
| `selectedKeys`      | `string[]`                                               | —           | 选中节点。                 |
| `onSelectionChange` | `(keys: string[]) => void`                               | —           | 选择。                     |
| `zoom`              | `number`                                                 | `1`         | 缩放。                     |
| `pan`               | `boolean`                                                | `true`      | 平移。                     |
| `fitView`           | `boolean`                                                | `true`      | 适配。                     |
| `minimap`           | `boolean`                                                | 大图 `true` | 小地图。                   |
| `clustering`        | `boolean`                                                | `false`     | 聚合。                     |
| `clusterThreshold`  | `number`                                                 | `100`       | 聚合阈值。                 |
| `focusKey`          | `string`                                                 | —           | 聚焦节点。                 |
| `onFocus`           | `(key: string) => void`                                  | —           | 聚焦。                     |
| `edgeRouting`       | `'straight' \| 'orthogonal' \| 'curved'`                 | `'curved'`  | 边路由。                   |
| `animatedEdges`     | `boolean`                                                | `false`     | 流动动画；减少动效时关闭。 |
| `maxNodes`          | `number`                                                 | `5000`      | 超过时提示并聚合。         |
| `legend`            | `LegendItem[]`                                           | —           | 图例。                     |
| `toolbar`           | `ReactNode`                                              | —           | 工具栏。                   |

## 事件

`onNodeClick`、`onEdgeClick`、`onSelectionChange`、`onFocus`、`onLayoutEnd`、`onZoom`、`onClusterChange`。

## 插槽

`node`、`edge`、`tooltip`、`legend`、`toolbar`、`minimap`、`empty`、`loading`、`error`。

## 状态与变体

`force`、`hierarchical`、`radial`、`clustered`、`focused`、`animated`、`loading`、`empty`、`error`。

## 键盘与可访问性

- `figure` + 标题；图必须有文本/表格等价视图（节点表、边表、摘要）。
- 节点可通过键盘聚焦：Tab 进入图，方向键在相邻节点间移动，Enter 查看详情。
- 聚焦节点时播报名称、类型、状态、连接数。
- 颜色/大小不是唯一编码；状态有文本。
- 缩放按钮可键盘操作；不能只靠画布鼠标。

## 平台适配

- Mobile：`adapted`。默认聚焦 + 邻域、聚合、隐藏小地图；双指缩放、单指平移。
- 大图裁剪视口、分层布局；动画可关。
- 触控节点命中区 ≥ 44×44（视觉可小）。

## 组合与相关控件

- 可编辑流程 → `FlowDesigner`。
- 层级 → `OrgChart`。
- 告警面板 → `NetworkAlarmPanel` 模式。
- 关系明细 → `Table`。

## 反例与边界

- 不用拓扑图展示少量结构化数据（用表格）。
- 不在 5000 节点时不聚合还强行动画。
- 不把颜色作为唯一状态。
