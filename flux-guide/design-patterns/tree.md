# Tree & TreeSelect 树形组件

> `tree`（`type: 'tree'`）是只读的层级数据展示控件：缩进、展开/收起、搜索、可选节点高亮。表单树形选择用 `tree-select`（下拉触发器）或 `input-tree`（内嵌面板），见 `form-advanced-fields.md`；纯结构递归渲染用 `loop` + `recurse`，见 `../07-structural-nodes.md`。

## Tree（`tree`）

> 源码：`packages/flux-renderers-data/src/tree-renderer.tsx` · 契约：`packages/flux-renderers-data/src/data-renderer-definitions-aux.ts`

### 最小示例

```jsonc
{
  "type": "tree",
  "label": "文件目录",
  "data": "${fileTree}",
  // 三个字段映射均有默认值，这里显式写出便于对照
  "keyField": "id",
  "labelField": "label",
  "childrenKey": "children",
  "searchable": true,
  "initiallyExpanded": 1,
}
```

### Props

`className`/`when`/`testid` 等通用属性见 `../README.md#5-跨组件共性`；`label`/`title` 不渲染可见文本，用作无障碍名称（aria-label，回退 `title` → `id`）。

| 属性                | 类型                | 默认值       | 说明                                                                                                     |
| ------------------- | ------------------- | ------------ | -------------------------------------------------------------------------------------------------------- |
| `data`              | 节点对象数组        | —            | 树数据；非数组视为空                                                                                     |
| `childrenKey`       | `string`            | `'children'` | 子节点数组所在字段                                                                                       |
| `labelField`        | `string`            | `'label'`    | 节点显示文本字段                                                                                         |
| `keyField`          | `string`            | `'id'`       | 节点键字段；缺失时回退 `node:<index>`                                                                    |
| `initiallyExpanded` | `boolean \| number` | —            | `true` 全部展开；数字 N = 展开 `depth < N` 的层级                                                        |
| `expandOnClickNode` | `boolean`           | `false`      | `true` 时点击整行切换展开；缺省仅箭头触发                                                                |
| `searchable`        | `boolean`           | `false`      | 顶部搜索框：本地子串过滤，命中高亮，命中节点的祖先强制展开                                               |
| `showIcon`          | `boolean`           | `false`      | 显示节点图标（需配合 `iconField`）                                                                       |
| `iconField`         | `string`            | —            | 图标字段；取 lucide 图标名                                                                               |
| `showGuideLine`     | `boolean`           | `false`      | 用层级引导线替代缩进表达层级                                                                             |
| `multiple`          | `boolean`           | `false`      | 多选模式：点击/Enter 切换节点键选中，输出为 `aria-selected` / `data-selected` 状态（无事件、无字段绑定） |
| `statusPath`        | `string`            | —            | 把树摘要 `{kind:'tree', nodeCount(根节点数), childrenKey, keyField, labelField}` 发布到 scope 路径       |

### 插槽

| 插槽    | 作用域参数（`$slot.xxx`）                 | 说明                                                  |
| ------- | ----------------------------------------- | ----------------------------------------------------- |
| `node`  | `node` `index` `depth` `key` `parentNode` | 自定义节点内容；未声明时渲染 `labelField` 文本 + 图标 |
| `empty` | —                                         | 数据为空或搜索无结果时的空状态（声明于 `empty` 键）   |

`node` 插槽参数**只经 `$slot.*` 访问**（不展开为顶层裸名）：`${$slot.node.xxx}`、`${$slot.index}`、`${$slot.depth}`、`${$slot.key}`、`${$slot.parentNode.xxx}`。声明 `isolate: false`，外部 scope 数据仍可见。

```jsonc
{
  "type": "tree",
  "data": "${orgTree}",
  "showIcon": true,
  "iconField": "icon",
  "showGuideLine": true,
  "multiple": true,
  "node": [{ "type": "text", "text": "${$slot.node.label} (${$slot.node.count})" }],
  "empty": [{ "type": "text", "text": "暂无数据" }],
}
```

### 事件

无。`tree` 是展示控件：选择是纯 DOM 状态（`data-selected` / `aria-selected`），需要把选中写回数据流时用 `tree-select`/`input-tree`，或在 `node` 插槽内自行接动作。

### 进阶

- 键盘导航符合 tree 惯例：ArrowUp/Down/Home/End 移动焦点，ArrowRight/Left 展开/折叠/跳父级，Enter/Space 展开或多选切换。
- 单个已展开节点的大子集按批（每批 50）增量挂载，避免一次性渲染数万子节点卡死主线程。
- 展开状态是组件内部状态；搜索激活时展开受搜索结果接管，搜索期间手动展开/折叠被抑制。

## tree-select / input-tree 共享语义

> 源码：`packages/flux-renderers-form-advanced/src/tree-controls.tsx`（数据管线：`packages/flux-renderers-form-advanced/src/tree-control-pipeline.tsx`）

`tree-select` 与 `input-tree` 共用同一数据管线：`input-tree` 内嵌展示选项面板，`tree-select` 经触发器 + Popover（移动端 Sheet）展示。完整字段表与选型见 `form-advanced-fields.md`；本节只讲两者共享的树数据契约。

### options 数据结构与字段映射

| 属性                 | 默认值       | 说明                                                                                                        |
| -------------------- | ------------ | ----------------------------------------------------------------------------------------------------------- |
| `options`            | —            | 节点对象数组；也可写 `{ "type": "source", ... }` 远程加载描述或表达式                                       |
| `optionsSourceState` | —            | `options` 走 source 加载时的瞬态通道（`loading`/`error`）：加载中禁用交互并显示 loading，错误显示在控件下方 |
| `childrenKey`        | `'children'` | 子节点字段                                                                                                  |
| `labelField`         | `'label'`    | 显示文本字段                                                                                                |
| `valueField`         | `'value'`    | 值字段（注意与展示型 `tree` 的 `keyField: 'id'` 不同）                                                      |

节点值缺失时回退 `label:index` 组合串作为键（label 也缺失时为 `Node <序号>`）。节点可带 `deferChildren: true` 声明「子节点未加载」（见下）。

### 选择语义

| 属性             | 默认值     | 说明                                                                          |
| ---------------- | ---------- | ----------------------------------------------------------------------------- |
| `treeMode`       | `'normal'` | `'radio'` 单选 / `'checkbox'` 多选（多选值为数组）；`'normal'` 展示面板       |
| `cascade`        | `false`    | 勾选父节点联动全部后代（`onlyLeaf` 下联动叶后代），半选态由后代推导           |
| `onlyLeaf`       | `false`    | 仅叶节点可选                                                                  |
| `showPathLabel`  | `false`    | 显示 `父 / 子` 路径标签                                                       |
| `enableNodePath` | `false`    | 写入值为路径键（`valuePath`，各级 value 以 `pathSeparator` 连接，默认 `'/'`） |
| `clearable`      | `false`    | 有选中时显示清除；单选清为 `undefined`，多选清为 `[]`                         |
| `placeholder`    | —          | 触发器占位文本（`tree-select`）                                               |

### 异步加载与搜索

```jsonc
{
  "type": "tree-select",
  "name": "region",
  "label": "地区",
  "treeMode": "checkbox",
  "options": "${topRegions}",
  // 展开 deferChildren 节点时拉取子节点；${expandedNodeValue} 为该节点值
  "childrenSource": {
    "action": "ajax",
    "args": { "url": "/api/region-children?parentId=${expandedNodeValue}" },
  },
  // 声明后搜索走远程；${searchQuery} 为查询词（300ms 防抖）
  "searchSource": {
    "action": "ajax",
    "args": { "url": "/api/region-search?q=${searchQuery}" },
  },
  "searchable": true,
}
```

- **懒加载子节点**：节点声明 `deferChildren: true` 且配置了 `childrenSource` 时，首次展开触发拉取，成功后子树合并进 options 并清除标记；失败显示内联错误 + 重试。只声明 `deferChildren` 而无 `childrenSource` 的节点退化为无子节点（开发期警告）。`childrenSource` 也可用 `{ "formula": ... }` 形式。
- **远程搜索**：`searchable: true` 且声明 `searchSource` 时，输入防抖 300ms 后拉取，结果替换 options；未声明 `searchSource` 时为本地子串过滤。
- **`options` 远程加载**：`"options": { "type": "source", "action": "ajax", "args": { ... } }` 形式由运行时执行，加载/错误态经 `optionsSourceState` 呈现。

### 组件方法

`tree-select` 与 `input-tree` 相同：

| `component:<id>` | 参数 | 返回   | 说明                                        |
| ---------------- | ---- | ------ | ------------------------------------------- |
| `clear`          | —    | `void` | 清除选择（多选清 `[]`，单选清 `undefined`） |
| `focus`          | —    | `void` | 聚焦控件                                    |

### 最小示例

```jsonc
{
  "type": "input-tree",
  "name": "department",
  "label": "部门",
  "treeMode": "radio",
  "onlyLeaf": true,
  "searchable": true,
  "clearable": true,
  "options": [
    {
      "label": "研发部",
      "value": "rd",
      "children": [
        { "label": "前端组", "value": "fe" },
        { "label": "后端组", "value": "be" },
      ],
    },
  ],
}
```
