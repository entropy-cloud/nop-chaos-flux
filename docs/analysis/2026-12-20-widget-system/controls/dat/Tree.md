# Tree 树

> DAT-02 · 数据 · 平台 W/M · kind data · valueKind tree · a11y `treeview`
> 继承：BaseProps、CollectionProps、OptionProps、A11yProps

## 用途

层级数据展示与选择：组织架构、目录、分类、权限资源、BOM。它是数据控件，不是菜单（`Menu`）或文件选择器（`Upload`）。

## 值模型

| 模式             | 值                                                   |
| ---------------- | ---------------------------------------------------- |
| 普通选择（单选） | `Key \| null`                                        |
| 普通选择（多选） | `Key[]`                                              |
| 复选框           | `Key[]`（选中集合，按 `checkStrictly` 决定父子联动） |

`TreeNode` 保留原始数据：`{ key, title, children?, disabled?, icon?, isLeaf?, raw }`。

## 属性

### 继承

- `CollectionProps`：`items`、`getKey`、`renderItem`、`empty`。
- `OptionProps`：`fieldNames`、`loading`。

### 专有

| 属性                  | 类型                                       | 默认       | 说明                                |
| --------------------- | ------------------------------------------ | ---------- | ----------------------------------- |
| `fieldNames`          | `{ title, key, children, disabled, icon }` | 标准名     | 原始数据映射。                      |
| `checkable`           | `boolean`                                  | `false`    | 复选框模式。                        |
| `checkedKeys`         | `Key[]`                                    | —          | 受控勾选。                          |
| `defaultCheckedKeys`  | `Key[]`                                    | `[]`       | 非受控。                            |
| `onCheck`             | `(keys: Key[], info) => void`              | —          | 勾选变化。                          |
| `checkStrictly`       | `boolean`                                  | `false`    | 父子不联动。                        |
| `selectable`          | `boolean`                                  | `true`     | 可选中。                            |
| `selectedKeys`        | `Key[]`                                    | —          | 受控选中。                          |
| `multiple`            | `boolean`                                  | `false`    | 多选。                              |
| `onSelect`            | `(keys: Key[], info) => void`              | —          | 选中变化；值变化时仍走 `onChange`。 |
| `expandedKeys`        | `Key[]`                                    | —          | 受控展开。                          |
| `defaultExpandAll`    | `boolean`                                  | `false`    | 默认全展开。                        |
| `autoExpandParent`    | `boolean`                                  | `true`     | 展开父节点。                        |
| `onExpand`            | `(keys: Key[], info) => void`              | —          | 展开变化。                          |
| `loadData`            | `(node) => Promise<TreeNode[]>`            | —          | 异步加载子节点。                    |
| `draggable`           | `boolean \| ((node) => boolean)`           | `false`    | 可拖拽。                            |
| `onDrop`              | `(info: DropInfo) => void`                 | —          | 放置。                              |
| `allowDrop`           | `(info) => boolean`                        | —          | 允许放置。                          |
| `showLine`            | `boolean`                                  | `false`    | 连接线。                            |
| `showIcon`            | `boolean`                                  | `false`    | 图标。                              |
| `switcherIcon`        | `ReactNode`                                | 箭头       | 展开图标。                          |
| `blockNode`           | `boolean`                                  | `false`    | 节点占满整行。                      |
| `height`              | `number`                                   | —          | 虚拟滚动高度。                      |
| `virtual`             | `boolean`                                  | 大列表自动 | 虚拟化。                            |
| `searchValue`         | `string`                                   | —          | 搜索高亮。                          |
| `filterTreeNode`      | `(node, keyword) => boolean`               | 标题包含   | 过滤。                              |
| `titleRender`         | `(node) => ReactNode`                      | —          | 标题渲染。                          |
| `showCheckedStrategy` | `'all' \| 'parent' \| 'child'`             | `'all'`    | 提交时的勾选策略。                  |

## 事件

`onChange`（值变化）、`onCheck`、`onSelect`、`onExpand`、`onLoad`、`onDrop`、`onSearch`。

## 插槽

`title`、`icon`、`switcher`、`empty`、`loading`。

## 状态与变体

`default`、`checkable`、`multiple`、`draggable`、`lazy`、`searchable`、`virtual`、`disabled`、`readOnly`。

## 键盘与可访问性

- `role="tree"`；节点 `treeitem`，`aria-expanded`、`aria-selected`、`aria-checked`、`aria-level`、`aria-posinset`、`aria-setsize`。
- ↑↓ 节点间移动；→ 展开/进子节点；← 收起/回父节点；Home/End 首尾；Space 选择/勾选；`*` 展开同级。
- roving tabindex：树中只有一个节点可 Tab 到达。
- 异步加载播报“正在加载子节点”“加载失败”。
- 拖拽必须有键盘等价（拾起/移动/放下/取消）与位置播报。

## 平台适配

- 移动端缩进减小、节点高度增大、触控目标 ≥ 44×44；长按进入多选或拖拽。
- 大层级虚拟化；异步加载有骨架。
- 拖拽自动滚动。

## 组合与相关控件

- 树选择 → `Select.optionsMode='tree'`。
- 菜单 → `Menu`。
- 权限 → `PermissionTree` 模式。
- 文件目录 → `Table.treeMode` 或 `Tree`。

## 反例与边界

- 不用 Tree 做普通菜单导航。
- 不让父子勾选策略含糊；明确 `checkStrictly` 与 `showCheckedStrategy`。
- 不在异步树里丢失展开状态。
