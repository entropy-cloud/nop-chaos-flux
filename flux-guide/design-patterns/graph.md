# Graph 图可视化（`graph`）

> 只读图/拓扑可视化：节点 + 边 + 自动布局（dagre 分层 / flow 直通），内置缩放、平移、单选、搜索与节点 region 自定义。包：`@nop-chaos/flux-renderers-graph`。可编辑流程画布（连线/拖拽节点）不是本组件能力，用 Flow Designer（`docs/architecture/flow-designer/design.md`）。

> 源码：`packages/flux-renderers-graph/src/graph-renderer.tsx` · 契约：`packages/flux-renderers-graph/src/graph-definitions.ts`

## 宿主注册

不在默认 bundle 内，宿主需单独注册：

```ts
import { registerGraphRenderers } from '@nop-chaos/flux-renderers-graph';
registerGraphRenderers(registry); // graph
```

重型依赖 `@xyflow/react` + `dagre` 全部留在异步 chunk（`createLazyRendererComponent` 懒加载），注册本身零开销。

## 最小示例

```jsonc
{
  "type": "graph",
  "id": "topo",
  "nodes": [
    { "id": "gw-a", "label": "入口网关", "type": "gateway", "level": "info" },
    {
      "id": "svc-1",
      "label": "订单服务",
      "type": "service",
      "level": "warning",
      "data": { "host": "web-1" },
    },
    { "id": "db-1", "label": "主库", "type": "db", "level": "error" },
  ],
  "edges": [
    { "source": "gw-a", "target": "svc-1" },
    { "source": "svc-1", "target": "db-1", "label": "读写", "animated": true },
  ],
  "layout": "hierarchy",
  "orientation": "LR",
  "onNodeClick": { "action": "showToast", "args": { "message": "点击 ${event.nodeId}" } },
}
```

## Props

通用属性见 [../README.md#5-跨组件共性](../README.md#5-跨组件共性)。

| 属性                  | 类型                    | 默认值      | 说明                                                                                           |
| --------------------- | ----------------------- | ----------- | ---------------------------------------------------------------------------------------------- |
| `nodes`               | `GraphNode[]`           | —           | 节点数组（表达式/data-source 注入）。缺 `id` 的节点被过滤                                      |
| `edges`               | `GraphEdge[]`           | —           | 边数组。悬挂边（引用缺失节点）跳过 + dev warn，渲染永不抛错                                    |
| `layout`              | `"flow" \| "hierarchy"` | `flow`      | flow：位置直通 xyflow；hierarchy：dagre 按边关系分层                                           |
| `orientation`         | `"LR" \| "TB"`          | `LR`        | 分层方向，仅 `layout: "hierarchy"` 生效                                                        |
| `labelField`          | `string`                | `"label"`   | 节点标签读取字段（region 未提供时的回退显示）                                                  |
| `typeField`           | `string`                | `"type"`    | 节点类型字段（搜索匹配用）                                                                     |
| `levelField`          | `string`                | `"level"`   | 业务原始判别字段，值经 `levelMap` 映射为语义级                                                 |
| `levelMap`            | `object`                | 内建映射    | 原始值 → `info\|success\|warning\|danger`；与内建映射浅合并（见进阶）。未命中不发语义级 marker |
| `fitView`             | `boolean`               | `true`      | 数据/布局变化后自动适配视口                                                                    |
| `zoomable`            | `boolean`               | `true`      | 滚轮缩放                                                                                       |
| `pannable`            | `boolean`               | `true`      | 拖拽平移                                                                                       |
| `selectable`          | `boolean`               | `true`      | 点击选中；**单选模型**，多选/框选始终禁用；点击空白清除选中                                    |
| `searchable`          | `boolean`               | `false`     | 显示内建搜索框；`component:search` 句柄不受此开关限制                                          |
| `showControls`        | `boolean`               | `true`      | 右下角控件条（缩放/适配/布局切换）                                                             |
| `minZoom` / `maxZoom` | `number`                | `0.2` / `2` | 缩放边界                                                                                       |

### 节点/边数据结构

| 字段                        | 类型      | 必填 | 说明                                                    |
| --------------------------- | --------- | ---- | ------------------------------------------------------- |
| `nodes[].id`                | `string`  | 是   | 节点唯一标识                                            |
| `nodes[].label`             | `string`  | 否   | 缺省标签字段（`labelField` 可改）                       |
| `nodes[].type`              | `string`  | 否   | 节点类型（搜索/分组用）                                 |
| `nodes[].level`             | `string`  | 否   | 业务原始级别，经 `levelMap` 映射                        |
| `nodes[].data`              | `object`  | 否   | 业务字段容器（node region 经 `$slot.node.data.*` 绑定） |
| `edges[].source` / `target` | `string`  | 是   | 起止节点 id；任一缺失 → 该边跳过 + dev warn             |
| `edges[].id`                | `string`  | 否   | 缺省自动生成 `${source}->${target}`                     |
| `edges[].label`             | `string`  | 否   | 边上标签                                                |
| `edges[].animated`          | `boolean` | 否   | 流动虚线动画                                            |
| `edges[].type`              | `string`  | 否   | 业务边类型                                              |

## 事件

| 事件                | payload                                             | 说明                                                      |
| ------------------- | --------------------------------------------------- | --------------------------------------------------------- |
| `onNodeClick`       | `{ type: "graph:node-click", nodeId, node }`        | 节点单击；`node` 为完整节点数据                           |
| `onNodeDoubleClick` | `{ type: "graph:node-double-click", nodeId, node }` | 节点双击                                                  |
| `onSelectionChange` | `{ type: "graph:selection-change", nodeId, node }`  | 选中变化；`nodeId`/`node` 同步更新，取消选中时均为 `null` |

action 参数经 `${event.nodeId}`、`${event.node.data.xxx}` 读取。

## 插槽

| 插槽    | 作用域参数（`$slot.xxx`）                 | 说明                                                               |
| ------- | ----------------------------------------- | ------------------------------------------------------------------ |
| `node`  | `node`（完整节点数据）、`nodeId`、`index` | 节点内容模板；提供时优先于 `labelField` 文本回退                   |
| `empty` | —                                         | `nodes` 与 `edges` 均为空时渲染（value-or-region；缺省无数据文案） |

```jsonc
{
  "type": "graph",
  "nodes": [{ "id": "svc-1", "label": "订单服务", "data": { "host": "web-1", "qps": 320 } }],
  "edges": [],
  "node": { "type": "text", "text": "${$slot.node.label}（${$slot.node.data.host}）" },
}
```

## 组件方法

需目标声明 `id`，经 `component:<method>` 动作调用（见 [../07-structural-nodes.md](../07-structural-nodes.md)）：

| `component:<id>`     | 参数                                | 返回                   | 说明                                                         |
| -------------------- | ----------------------------------- | ---------------------- | ------------------------------------------------------------ |
| `zoomIn` / `zoomOut` | —                                   | —                      | 以画布中心缩放一步（步进 1.2，受 `minZoom`/`maxZoom` 限制）  |
| `fitView`            | `{ padding?: number }`              | —                      | 全图适配视口；缺省 padding 0.12                              |
| `resetView`          | —                                   | —                      | 视口回到初始状态                                             |
| `setLayout`          | `{ layout: "flow" \| "hierarchy" }` | `{ layout, skipped? }` | 运行时切换布局；非法值忽略（返回 `skipped: true`）           |
| `focusNode`          | `{ nodeId: string }`                | `{ located }`          | 定位并选中节点；未知 id 回退全图 fitView（`located: false`） |
| `search`             | `{ keyword: string }`               | `{ count }`            | 本地子串搜索并定位第一个命中；空串清除搜索                   |

## 进阶

- **levelMap 内建映射**（缺省即生效，自定义项浅合并覆盖）：`error`/`policy_violation` → `danger`，`warning` → `warning`，`success` → `success`，`info` → `info`。语义级经节点 `data-level` marker 发布（配合主题样式着色）。
- **搜索匹配范围**：`labelField`/`typeField`/`levelField` 三字段值拼接后做大小写不敏感子串匹配；内建搜索框 Enter/Shift+Enter 在命中间循环定位。
- **schema `layout` prop 与 `component:setLayout` 双向收敛**：prop 是 schema 驱动源（值变化单向同步进内部布局态）；句柄切换只写内部态、不改 schema prop，两者等值时互不覆盖。
- **畸形数据硬契约**：渲染永不抛错——缺 `id` 节点过滤、悬挂边跳过（数据变化时 dev warn 一次）、`nodes` 非空而 `edges` 为空正常渲染孤立节点。
- 运行态 DOM 标记：根节点 `data-slot="graph"`、`data-layout`、搜索期间 `data-state="searching"`；节点 `data-slot="graph-node"` + `data-level`/`data-selected`/`data-matching`。
