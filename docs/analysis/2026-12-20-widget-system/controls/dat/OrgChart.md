# OrgChart 组织架构图

> DAT-09 · 数据 · 平台 W/M · kind data · valueKind tree · a11y `tree`
> 继承：BaseProps、CollectionProps、A11yProps

## 用途

展示层级关系：组织架构、汇报线、客户关系、分类体系。它是有序层级图，不是任意关系图（用 `TopologyGraph`）。

## 值模型

`TreeNode<T>`：`{ key, title, children?, collapsed?, meta? }`。空值 `null`。

## 属性

### 继承

- `CollectionProps`：`getKey`、`renderItem`、`empty`。

### 专有

| 属性                  | 类型                         | 默认         | 说明       |
| --------------------- | ---------------------------- | ------------ | ---------- |
| `data`                | `TreeNode<T>`                | `*`          | 根节点。   |
| `nodeRender`          | `(node, state) => ReactNode` | 标题         | 节点内容。 |
| `layout`              | `'vertical' \| 'horizontal'` | `'vertical'` | 方向。     |
| `collapsible`         | `boolean`                    | `true`       | 可折叠。   |
| `expandedKeys`        | `string[]`                   | —            | 受控展开。 |
| `defaultExpandedKeys` | `string[]`                   | 全部         | 非受控。   |
| `onExpand`            | `(keys: string[]) => void`   | —            | 展开变化。 |
| `nodeWidth`           | `number`                     | `200`        | 节点宽。   |
| `nodeHeight`          | `number`                     | `80`         | 节点高。   |
| `gap`                 | `[number, number]`           | `[24, 48]`   | 节点间距。 |
| `zoom`                | `number`                     | `1`          | 缩放。     |
| `pan`                 | `boolean`                    | `true`       | 可平移。   |
| `minimap`             | `boolean`                    | `false`      | 小地图。   |
| `onNodeClick`         | `(node) => void`             | —            | 点击。     |
| `search`              | `string`                     | —            | 搜索高亮。 |
| `highlightKeys`       | `string[]`                   | `[]`         | 高亮。     |
| `virtual`             | `boolean`                    | 大图自动     | 视口裁剪。 |

## 事件

`onExpand`、`onNodeClick`、`onZoom`, `onPan`。

## 插槽

`node`、`edge`、`empty`、`toolbar`、`minimap`。

## 状态与变体

`vertical`、`horizontal`、`collapsed`、`zoomable`、`searching`、`loading`、`empty`。

## 键盘与可访问性

- `tree` 语义；节点 `treeitem`，有 `aria-level`、`aria-expanded`、`aria-selected`。
- ↑↓ 节点间移动，→ 展开/子节点，← 收起/父节点，Home/End，Enter 打开。
- 缩放按钮可键盘操作；支持重置视图。
- 必须有文本/列表等价视图；节点内容有可访问名。
- 连线是装饰，对读屏隐藏。

## 平台适配

- Mobile：`adapted`。默认纵向、可折叠、双指缩放、单指平移；节点卡片简化。
- 触控目标 ≥ 44×44；小地图在移动端默认关闭。

## 组合与相关控件

- 树列表 → `Tree`。
- 任意关系图 → `TopologyGraph`。
- 审批 → `ApprovalFlow`。

## 反例与边界

- 不用组织架构图编辑复杂表单。
- 不把层级图用于有环的图数据。
- 不隐藏展开/收起入口。
