# FlowDesigner 流程设计器

> DAT-10 · 数据 · 平台 W（M: readonly） · kind data · valueKind record · a11y `application + graph alternative`
> 继承：BaseProps、LayoutProps、A11yProps

## 用途

节点/连线的可视化编辑画布：审批流、工作流、数据管道、决策图。它是编辑器，不是只读拓扑图（`TopologyGraph`）或组织架构图（`OrgChart`）。

## 值模型

```ts
interface Flow {
  nodes: FlowNode[];
  edges: FlowEdge[];
}
interface FlowNode {
  id: string;
  type: string;
  position: { x: number; y: number };
  data: Record<string, unknown>;
  selected?: boolean;
}
interface FlowEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
  label?: string;
  data?: Record<string, unknown>;
}
```

## 属性

### 继承

- `LayoutProps`。

### 专有

| 属性                          | 类型                                         | 默认                       | 说明             |
| ----------------------------- | -------------------------------------------- | -------------------------- | ---------------- |
| `value`                       | `Flow`                                       | `*`                        | 受控图。         |
| `defaultValue`                | `Flow`                                       | `{ nodes: [], edges: [] }` | 非受控。         |
| `onChange`                    | `(flow: Flow, reason: ChangeReason) => void` | —                          | 图变化。         |
| `nodeTypes`                   | `Record<string, NodeType>`                   | 内建                       | 节点类型注册表。 |
| `edgeTypes`                   | `Record<string, EdgeType>`                   | 内建                       | 连线类型。       |
| `nodeRender`                  | `(node) => ReactNode`                        | —                          | 节点渲染。       |
| `edgeRender`                  | `(edge) => ReactNode`                        | —                          | 连线渲染。       |
| `onConnect`                   | `(connection: Connection) => void`           | —                          | 新建连线。       |
| `onNodeClick` / `onEdgeClick` | `(item, event) => void`                      | —                          | 点击。           |
| `onSelectionChange`           | `(nodes: string[], edges: string[]) => void` | —                          | 选择。           |
| `selectedKeys`                | `{ nodes?: string[]; edges?: string[] }`     | —                          | 受控选择。       |
| `readOnly`                    | `boolean`                                    | `false`                    | 只读。           |
| `connectable`                 | `boolean`                                    | `true`                     | 可连线。         |
| `snapToGrid`                  | `boolean`                                    | `true`                     | 吸附网格。       |
| `gridSize`                    | `number`                                     | `16`                       | 网格。           |
| `pan`                         | `boolean`                                    | `true`                     | 平移。           |
| `zoom`                        | `number`                                     | `1`                        | 缩放。           |
| `minZoom` / `maxZoom`         | `number`                                     | `0.25` / `2`               | 缩放范围。       |
| `fitView`                     | `boolean`                                    | `true`                     | 初始适配。       |
| `minimap`                     | `boolean`                                    | `true`                     | 小地图。         |
| `controls`                    | `boolean`                                    | `true`                     | 缩放控件。       |
| `background`                  | `'dots' \| 'lines' \| 'none'`                | `'dots'`                   | 背景。           |
| `deleteKeyCode`               | `string \| string[]`                         | `['Backspace', 'Delete']`  | 删除快捷键。     |
| `autoLayout`                  | `false \| 'dagre' \| 'elk'`                  | `false`                    | 自动布局。       |
| `layoutDirection`             | `'TB' \| 'LR'`                               | `'TB'`                     | 布局方向。       |
| `validate`                    | `(flow: Flow) => FlowError[]`                | 内建                       | 校验。           |
| `onValidate`                  | `(errors: FlowError[]) => void`              | —                          | 校验结果。       |
| `history`                     | `boolean`                                    | `true`                     | 撤销/重做。      |

## 事件

`onChange`、`onConnect`、`onNodeClick`、`onEdgeClick`、`onSelectionChange`、`onNodesChange`、`onEdgesChange`、`onValidate`、`onUndo`、`onRedo`、`onDrop`。

## 插槽

`toolbar`、`node`、`edge`、`sidebar`、`propertyPanel`、`minimap`、`controls`、`empty`、`contextMenu`。

## 状态与变体

`editable`、`readonly`、`connecting`、`dragging`、`selected`、`invalid`、`layouting`、`loading`。

## 键盘与可访问性

- 画布是 `application`，有自己的键盘模型；必须提供节点列表/表格等价视图与表单编辑路径。
- Tab 进入画布；方向键移动选中节点（按住修饰键微调）；Enter 打开节点；Delete 删除；Ctrl+Z/Y 撤销。
- 连线可用“从节点 A 连接到节点 B”的菜单完成，不依赖鼠标拖拽。
- 节点变化通过 `aria-live` 播报（位置、连接、校验）。
- 缩放控件、小地图按钮可键盘操作。

## 平台适配

- Mobile：`readonly`。可查看、平移、缩放、点开节点详情；编辑在桌面完成。
- 触控：单指平移、双指缩放；长按拾起节点。
- 性能：节点超过阈值启用视口裁剪与简化渲染。

## 组合与相关控件

- 只读图 → `TopologyGraph`。
- 层级图 → `OrgChart`。
- 属性编辑 → `Form` + `PropertyPanel`。
- 审批展示 → `ApprovalFlow` 模式。

## 反例与边界

- 不用流程设计器做自由绘图/白板。
- 不把校验错误只画成红色；要有错误列表与文本。
- 不让拖拽成为唯一连接方式。
- 不在移动端强行提供完整编辑。
