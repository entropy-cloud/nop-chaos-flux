# Table 数据表格

> `table` 是独立的数据展示组件，与 `crud` 的区别：`table` 只负责展示与行交互，不含查询表单/工具栏编排；需要完整增删改查工作流时用 `crud`（见 `crud.md`）。行为细节另见 `docs/components/table/design.md`。

> 源码：`packages/flux-renderers-data/src/table-renderer.tsx` · 契约：`packages/flux-renderers-data/src/definitions/table.ts`

## 最小示例

```jsonc
{
  "type": "page",
  "body": [
    {
      "type": "data-source",
      "name": "users",
      "action": "ajax",
      "args": { "url": "/api/users" },
    },
    {
      "type": "table",
      "source": "${users}",
      "columns": [
        { "name": "id", "label": "ID", "width": 60 },
        { "name": "name", "label": "姓名" },
        { "name": "email", "label": "邮箱" },
      ],
    },
  ],
}
```

`source` 接上游求值后的**行数据**（不是 URL；URL 写在 `data-source` 的 action args 里）。表格默认开启客户端分页并渲染内建分页栏（行集非空时），见 Props 表 `pagination`。

## 列定义（columns）

### 普通列（不带 `type`）

普通列是数据声明而非渲染器节点：`name` 指定取值字段，单元格默认渲染该字段的文本值；`label`/`width`/`fixed`/`align` 等列级 chrome 属性全部生效。

```jsonc
{
  "type": "table",
  "source": "${users}",
  "columns": [
    { "name": "id", "label": "ID", "width": 60, "fixed": "left" },
    { "name": "name", "label": "姓名", "sortable": true },
    { "name": "email", "label": "邮箱" },
    {
      "name": "score",
      "label": "评分",
      "align": "right",
      "classNameExpr": "${score < 60 ? 'text-destructive' : ''}",
    },
  ],
}
```

常用列级属性（完整见 `TableColumnSchema`，`packages/flux-renderers-data/src/schemas.ts`）：

| 属性                               | 类型                                                                               | 说明                                                             |
| ---------------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `name`                             | `string`                                                                           | 取值字段（`getIn(record, name)`）                                |
| `label`                            | `string \| SchemaInput`                                                            | 表头文本（value-or-region）                                      |
| `width` / `minWidth` / `maxWidth`  | `number \| string`                                                                 | 列宽；`columnResize` 开启时作为拖拽约束                          |
| `fixed`                            | `'left' \| 'right'`                                                                | 左/右固定列                                                      |
| `align` / `headerAlign` / `vAlign` | `left\|center\|right` / 同 / `top\|middle\|bottom`                                 | 单元格/表头水平与垂直对齐                                        |
| `sortable`                         | `boolean`                                                                          | 表头排序开关                                                     |
| `filterable` / `filterOptions`     | `boolean \| {options,source,searchable,searchConfig,multiple}` / `{label,value}[]` | 表头筛选                                                         |
| `hidden` / `toggled`               | `boolean`                                                                          | 初始隐藏 / 初始被列管理收起                                      |
| `copyable`                         | `boolean`                                                                          | 单元格复制按钮                                                   |
| `popOver`                          | `{trigger,placement,icon,content,title,showOnOverflow,onEmpty,emptyText}`          | 单元格详情弹层（`content` 为 region）                            |
| `classNameExpr`                    | `string`                                                                           | 单元格条件类名（raw 表达式，行 scope 求值，失败降级 + dev warn） |
| `resizable`                        | `boolean`                                                                          | 列级拖宽开关（表级 `columnResize` 总开关）                       |
| `children`                         | `TableColumnSchema[]`                                                              | 子列数组，声明即启用多级表头分组                                 |

### 特殊列类型：`index` / `operation`

这两个 `type` 不是注册表渲染器，是列容器内的保留语义：

- `{ "type": "index", "name": "index", "label": "序号", "width": 50 }`：序号列，不读 record，渲染跨页累计行号 `(currentPage-1)*pageSize + 页内行号 + 1`，自带居中（`data-slot="table-index-cell"`）。
- `{ "type": "operation", "label": "操作", "buttons": [...] }`：操作列，`buttons` 渲染为 region（作用域 = 当前行行 scope，见下方 cell 的作用域说明）。

```jsonc
{
  "type": "table",
  "source": "${users}",
  "columns": [
    { "name": "name", "label": "姓名" },
    {
      "type": "operation",
      "label": "操作",
      "buttons": [
        {
          "type": "button",
          "label": "编辑",
          "onClick": {
            "action": "openDialog",
            "args": {
              "title": "编辑 ${name}",
              "data": { "id": "${id}" },
              "body": { "type": "form", "id": "editForm", "body": [] },
            },
          },
        },
        {
          "type": "button",
          "label": "删除",
          "variant": "destructive",
          "onClick": {
            "action": "confirm",
            "args": { "message": "确定删除 ${name}？" },
            "then": { "action": "ajax", "args": { "url": "/api/users/${id}", "method": "delete" } },
          },
        },
      ],
    },
  ],
}
```

### 不要给列写注册表里的 `type`（mapping / image / date 等）

编译器对 columns 容器的规则（`classifySchemaDefinitionItem`，`packages/flux-compiler/src/schema-compiler/node-compiler-helpers.ts:292`）：

- 列项**不带 `type`**（或 `type` 不是注册表渲染器，如 `operation`/`index`）→ 按列语义编译：`label`/`buttons`/`cell`/`quickEdit`/`popOver`/`searchable` 提取为 region，其余列级属性由 table 消费。
- 列项**带 `type` 且能命中注册表**（如 `mapping`）→ 编译器发出 `conflicting-field-definition` 警告，列项改按该渲染器的契约编译，**容器的列级 fieldRules 全部忽略**，且 table 渲染路径不消费 `map`/`format` 等字段（不会生效）。

```text
// 错误写法（cell 不会按 map 输出，编译告警 conflicting-field-definition）：
{ "name": "status", "label": "状态", "type": "mapping", "map": { "1": "启用" } }
```

值转换/自定义单元格的正确通道是 `cell` region（作用域见下）：

```jsonc
{
  "type": "table",
  "source": "${users}",
  "columns": [
    { "name": "name", "label": "姓名" },
    {
      "name": "status",
      "label": "状态",
      "cell": {
        "type": "mapping",
        "value": "${status}",
        "map": { "1": "启用", "0": "禁用" },
      },
    },
  ],
}
```

**行级 region 的作用域**（`cell` / `buttons` / `popOver.content` 相同，见 `packages/flux-renderers-data/src/table-renderer/use-table-row-scope-cache.ts` 的 `buildRowScopePayload`）：每行 scope = 行记录字段展开到顶层（`${name}`、`${id}` 裸读）+ `$slot` 帧（`$slot.record` 整行对象、`$slot.index` 行下标）。裸写 `${record.id}` 取不到——用字段名或 `$slot.record.id`。

### 多级表头（children）

任一列声明 `children`（子列数组）即启用表头分组：`colSpan`/`rowSpan` 由 `computeHeaderRows` 自动推导（分组列 `colSpan` = 叶子数，叶子列 `rowSpan` 跨满），不支持手写；数据行只消费叶子列（`extractLeafColumns`）。

```jsonc
{
  "type": "table",
  "source": "${timesheets}",
  "columns": [
    { "name": "employee", "label": "员工" },
    {
      "label": "本周工时",
      "children": [
        { "name": "mon", "label": "周一" },
        { "name": "tue", "label": "周二" },
      ],
    },
    { "name": "total", "label": "合计" },
  ],
}
```

## Props

通用属性（`id`/`name`/`className`/`when`/`visible`/`testid`…）见 `../README.md#5-跨组件共性`。

| 属性                                               | 类型                                        | 默认值    | 说明                                                                                                                                                                                                                                                        |
| -------------------------------------------------- | ------------------------------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `source`                                           | `SchemaValue`                               |           | 行数据（上游 scope/data-source 求值结果，不是 URL）                                                                                                                                                                                                         |
| `itemKey`                                          | `string`                                    |           | 行稳定键字段（选择/树键/React key）                                                                                                                                                                                                                         |
| `columns`                                          | `TableColumnSchema[]`                       |           | 列定义，见上节                                                                                                                                                                                                                                              |
| `pagination`                                       | `object`                                    | 分页开启  | `{ enabled, currentPage, pageSize(10), pageSizeOptions, showSizeChanger, mode: 'pages'\|'infinite', serverPaged, total, hideBar }`。默认客户端分片 + 内建分页栏（行集非空即渲染；`hideBar` 只藏 UI；`serverPaged` 跳过客户端分片，翻页只发 `onPageChange`） |
| `paginationOwnership` / `paginationStatePath`      | `'local'\|'controlled'\|'scope'` / `string` | `local`   | 分页状态所有权；`scope` 时读写 `paginationStatePath`（`{currentPage,pageSize}`）                                                                                                                                                                            |
| `selectionOwnership` / `selectionStatePath`        | 同上                                        | `local`   | 行选择状态所有权（`scope` 时 table 才会把选择集写入 `selectionStatePath`，供 `batch-bar` 等消费）                                                                                                                                                           |
| `sortOwnership` / `sortStatePath`                  | 同上                                        | `local`   | 排序状态所有权（scope 值为 `SortEntry[]`）                                                                                                                                                                                                                  |
| `filterOwnership` / `filterStatePath`              | 同上                                        | `local`   | 筛选状态所有权（scope 值为 `column → {filters, keyword}`）                                                                                                                                                                                                  |
| `sort`                                             | `{column,direction} \| SortEntry[]`         |           | `controlled` 排序输入（单列对象 / multiSort 数组）                                                                                                                                                                                                          |
| `sortEntries` / `sortColumn` / `sortDirection`     |                                             |           | `controlled` 多排序输入 / 旧版单列输入                                                                                                                                                                                                                      |
| `filters`                                          | `Record<string, {filters?, keyword?}>`      |           | `controlled` 筛选输入                                                                                                                                                                                                                                       |
| `multiSort`                                        | `boolean`                                   | `false`   | 多列排序（shift-click 累积，sort state 升级为 entry 数组）                                                                                                                                                                                                  |
| `loading`                                          | `boolean`                                   |           | 加载态遮罩（配 `loadingContent`）                                                                                                                                                                                                                           |
| `stripe` / `bordered`                              | `boolean`                                   |           | 斑马纹 / 边框                                                                                                                                                                                                                                               |
| `density`                                          | `'compact'\|'default'\|'relaxed'`           | `default` | 行高 32/40/48px 档位（`packages/theme-tokens/src/styles.css`）                                                                                                                                                                                              |
| `virtualThreshold`                                 | `number`                                    |           | 行数超过阈值开启虚拟滚动；**仅在 `pagination.enabled: false` 时生效**                                                                                                                                                                                       |
| `scrollHeight`                                     | `number`                                    |           | 虚拟滚动容器高度（px），配 `virtualThreshold` 使用                                                                                                                                                                                                          |
| `autoFillHeight`                                   | `boolean \| {height?, maxHeight?}`          |           | 撑满父容器剩余视口高度；与 `affixHeader` 共存（表头在滚动容器内 sticky）                                                                                                                                                                                    |
| `columnSettings`                                   | `object`                                    |           | 列显隐/排序管理：`{ enabled, draggable(面板内拖拽排序), overlay(false=内联面板), align, toggledColumnsStatePath, orderedColumnsStatePath }`                                                                                                                 |
| `responsive`                                       | `object`                                    |           | `{ mode: 'table'\|'expand', breakpoint, expandTrigger, defaultExpanded }`；`expand` 窄屏把次要列折进可展开 detail 行                                                                                                                                        |
| `columnResize`                                     | `boolean`                                   |           | 列宽拖拽总开关（缺省按列级 `resizable` 推导）                                                                                                                                                                                                               |
| `affixHeader`                                      | `boolean`                                   |           | 表头 sticky                                                                                                                                                                                                                                                 |
| `showHeader`                                       | `boolean`                                   | `true`    | 隐藏/显示表头行                                                                                                                                                                                                                                             |
| `prefixRow` / `affixRow`                           | `{cells:[{column,value,align}]}`            |           | 表头下/表尾合计行，见「合计行」                                                                                                                                                                                                                             |
| `combineNum` / `combineFromIndex`                  | `number`                                    |           | 前 N 列连续相同值合并 rowSpan（虚拟滚动下退化为逐行计算）                                                                                                                                                                                                   |
| `draggable`                                        | `boolean`                                   |           | 行拖拽排序；配 `orderField` 持久化顺序（缺 orderField 仅视觉重排 + dev warn）                                                                                                                                                                               |
| `orderField` / `orderOwnership` / `orderStatePath` | `string` / ownership / `string`             |           | 拖拽顺序写入字段 / 所有权                                                                                                                                                                                                                                   |
| `rowChildrenField`                                 | `string`                                    |           | 树模式开关：子行数组所在字段，见「树形表格」                                                                                                                                                                                                                |
| `childrenSource`                                   | `ActionSchema`                              |           | 树节点懒加载 action，见「树形表格」                                                                                                                                                                                                                         |
| `columnWidthsOwnership` / `columnWidthsStatePath`  | ownership / `string`                        |           | 列宽 scope 持久化                                                                                                                                                                                                                                           |
| `rowSelection`                                     | `object`                                    |           | 行选择配置，见「行选择」                                                                                                                                                                                                                                    |
| `optionRow`                                        | `object`                                    |           | 选中值绑定 + 状态 marker 输出，见「选中态 schema 表达」                                                                                                                                                                                                     |
| `group`                                            | `object`                                    |           | 客户端分组聚合，见「分组与聚合」                                                                                                                                                                                                                            |
| `expandable`                                       | `object`                                    |           | 展开行：`{ expandedRowKeys, expandRowByClick, expandedRow(region), expandableWhen }`；与树形子行是两套独立机制                                                                                                                                              |
| `quickSaveAction` / `quickSaveItemAction`          | `ActionSchema`                              |           | 行级 draft 批量保存 / 单行保存 action，见「quickEdit」                                                                                                                                                                                                      |

## 事件

动作写法见 `../04-action-system.md`；payload 以 `evaluationBindings` 暴露给 action args（模板可裸读 payload 键）。

| 事件                | payload                                                                           | 说明                                                           |
| ------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `onRowClick`        | —（无 payload；dispatch scope = 行 scope，行字段可裸读）                          | 点击数据行（可编辑格/交互控件不冒泡）                          |
| `onSortChange`      | `{ type:'table:sort-change', column, direction, sort, sortEntries(多列时) }`      | 排序变化                                                       |
| `onFilterChange`    | `{ type:'table:filter-change', column, filters, keyword, filter }`                | 筛选变化                                                       |
| `onPageChange`      | `{ type:'table:page-change', page, pageSize, pagination:{currentPage,pageSize} }` | 翻页/改页大小；`component:refresh` 无 `onRefresh` 时也走此事件 |
| `onSelectionChange` | `{ type:'table:selection-change', selectedRowKeys, selection:{selectedRowKeys} }` | 选择集变化                                                     |
| `onRefresh`         | —                                                                                 | 刷新（`component:refresh` 触发时优先派发）                     |

## 插槽

| 插槽                | 说明                                                                        |
| ------------------- | --------------------------------------------------------------------------- |
| `header` / `footer` | 表格容器顶/底区域（value-or-region；footer 渲染在分页栏之下，空内容零渲染） |
| `empty`             | 空态（value-or-region）                                                     |
| `loadingContent`    | 加载态内容（value-or-region）                                               |

列级 region（写在列项上）：`label`、`cell`、`buttons`（operation 列）、`quickEdit`（`body` 简写或对象）、`popOver.content`、`searchable`、`expandable.expandedRow`；`cell`/`buttons`/`popOver.content` 的行 scope 见列定义节说明。

## 组件方法

| `component:<id>` | 参数                                                                      | 返回                 | 说明                                                                        |
| ---------------- | ------------------------------------------------------------------------- | -------------------- | --------------------------------------------------------------------------- |
| `refresh`        |                                                                           | `{ page, pageSize }` | 刷新当前视图并返回分页快照（派发 `onRefresh`，未声明则派发 `onPageChange`） |
| `getSelection`   |                                                                           | `string[]`           | 当前选中行键                                                                |
| `setSelection`   | `string[]` 或 `{ selectedRowKeys: string[] }`（action `args` 即 payload） | `string[]`           | 替换选择集并返回应用后的行键                                                |

```jsonc
{
  "type": "page",
  "body": [
    {
      "type": "table",
      "id": "userTable",
      "source": "${users}",
      "itemKey": "id",
      "rowSelection": { "type": "checkbox" },
      "columns": [{ "name": "name", "label": "姓名" }],
    },
    {
      "type": "button",
      "label": "清空选择",
      "onClick": {
        "action": "component:setSelection",
        "componentId": "userTable",
        "args": { "selectedRowKeys": [] },
      },
    },
  ],
}
```

## 行选择

```jsonc
{
  "type": "table",
  "source": "${users}",
  "itemKey": "id",
  "rowSelection": { "type": "checkbox" },
  "columns": [{ "name": "name", "label": "姓名" }],
}
```

| `rowSelection` 字段  | 类型                    | 默认       | 说明                                                                                                                         |
| -------------------- | ----------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `type`               | `'checkbox' \| 'radio'` | `checkbox` | 多选 / 单选                                                                                                                  |
| `keepOnPageChange`   | `boolean`               | `false`    | 翻页保留选择集                                                                                                               |
| `maxSelectionLength` | `number`                |            | 选择上限（超限截断）                                                                                                         |
| `checkableWhen`      | `string`                |            | 行可勾选条件（raw 表达式，行 scope 求值，失败按不可勾选处理）                                                                |
| `toggleOnRowClick`   | `boolean`               | `false`    | 点击行（非交互控件区）切换勾选                                                                                               |
| `selectAllMode`      | `'all' \| 'page'`       | `'all'`    | 表头全选作用域：`all` = 全量行集；`page` = 当前显示页（check/uncheck-all-visible；服务端分页下与 `all` 同源）。radio 下惰性  |
| `modifierSelect`     | `boolean`               | `false`    | 修饰键手势（仅 checkbox）：⇧click 从锚点行加法范围选、meta/ctrl-click 独立切换、⌘/ctrl+A 表内全选。缺省 ⇧click 是普通 toggle |
| `selectedRowKeys`    | `string[]`              |            | 初始选中行键                                                                                                                 |

选择集事件见 `onSelectionChange`；外部改写用 `component:setSelection`。

## 选中态 schema 表达（optionRow）

`optionRow` 提供「选中值绑定 + 状态 marker 输出」通道：行元素输出 `data-option-row` / `data-state` / `data-selected` / `aria-selected`，选中态由 schema 声明驱动。

```jsonc
{
  "type": "table",
  "source": "${rows}",
  "itemKey": "id",
  "optionRow": {
    "value": "${activeId}",
    "valueField": "id",
    "selectedClass": "row-on",
  },
  "columns": [{ "name": "name", "label": "姓名" }],
}
```

- `value`：选中值绑定（owner scope 表达式，数组 = 命中任意一项）；求值失败/为空兜底为无选中态。
- `valueField`：参与比对的记录字段，默认 `itemKey`。
- `selectedClass`：选中行追加的 schema 类。
- 未声明 `value` 时选中态复用 `rowSelection` 内部选择集；两者同时声明时绑定独占视觉标记（dev warn），checkbox 与 `onSelectionChange` 照常工作。
- host CSS 经 `[data-option-row][data-state~='selected']` 消费；hover 走 `[data-option-row]:hover` 且被 `@media (hover: hover)` 门控。

## 树形表格

`rowChildrenField` 开启树模式：字段指向每行记录中保存子行数组的属性；展开/折叠开关内嵌在首列单元格；子行 key 依次取 `__rowKey` → `id` → `父key::child:序号` 派生。

```jsonc
{
  "type": "table",
  "source": "${projects}",
  "itemKey": "id",
  "rowChildrenField": "tasks",
  "childrenSource": {
    "action": "ajax",
    "args": { "url": "/api/projects/${record.id}/tasks" },
  },
  "columns": [{ "name": "name", "label": "项目/任务" }],
}
```

- 子数据在行记录内时直接递归嵌套即多级树，无需 `childrenSource`。
- `childrenSource`（`ActionSchema`）：节点首次展开且无缓存子节点时派发，行记录以顶层 `record` 暴露在 action scope；结果按节点缓存，折叠再展开直接复用，失败可在开关上重试。
- `defaultExpanded`/`maxDepth` 只存在于 `flattenTreeRows` 的内部 options，未接线到 `TableSchema`，不要在 schema 中使用。
- `expandable` 是「展开行 detail」特性，与树形子行互不影响，不要混用。

## 分组与聚合（group）

在排序/过滤后的行集上做客户端全量分组：组头行整行铺满（折叠按钮 + 组名 + 成员数 + 聚合值），组顺序按数据首现序，聚合按组内全量成员求值（与分页无关）。

```jsonc
{
  "type": "table",
  "source": "${orders}",
  "itemKey": "id",
  "group": {
    "field": "category",
    "aggregates": [{ "fn": "sum", "field": "amount", "label": "金额合计" }, { "fn": "count" }],
    "missingLabel": "未分类",
  },
  "columns": [
    { "name": "category", "label": "分类" },
    { "name": "amount", "label": "金额" },
  ],
}
```

- `field` 声明即启用分组；字段缺失/null/空串的行归入 `missingLabel`（默认 `-`）兜底组。
- `aggregates[].fn` ∈ `sum | avg | min | max | count`；非 count 必须给 `field`；无有效数值渲染 `-`。
- 组头折叠态按分组键记忆，数据刷新后保持。
- 边界：树模式下 group 惰性（树优先）；`draggable` 与 group 同声明时 group 优先；`selectAllMode:'page'` 的页全选只作用于当页组员行。

## quickEdit 单元格直编

列级 `quickEdit` 让单元格常驻编辑（inline 常驻输入框 / dialog 点击弹窗编辑）。保存三选一：`saveImmediately` 失焦提交、行级 draft 保存条（配 `quickSaveAction`/`quickSaveItemAction`）、单元格内保存按钮。

```jsonc
{
  "type": "table",
  "source": "${timesheets}",
  "itemKey": "id",
  "quickSaveItemAction": {
    "action": "ajax",
    "args": { "url": "/api/timesheets/save", "method": "post", "includeScope": "*" },
  },
  "columns": [
    { "name": "employee", "label": "员工" },
    { "name": "hours", "label": "工时", "quickEdit": true },
    {
      "name": "remark",
      "label": "备注",
      "quickEdit": { "mode": "dialog", "body": { "type": "textarea", "label": "备注" } },
    },
  ],
}
```

- `quickEdit: true` 等价 `{ mode: 'inline', saveImmediately: false }`，常驻输入框，多格可同时编辑。
- 配了 `quickSaveAction`（表级）/`quickSaveItemAction`（行级）且非 `saveImmediately` 时出现行级 draft 保存条；保存把整行 draft 提交给 action（`includeScope: "*"` 连草稿一起提交）。
- `saveImmediately: true` 失焦即提交（可为 `SchemaValue` 表达式）；`body` 可换自定义编辑控件（`SchemaInput`）。
- 行内逐行保存的完整范例见 `../examples/inline-quick-edit.md`。

### editable 双态编辑

列级 `editable` 承载「导航态 ↔ 编辑态」状态机（`editable: true` 等价 `{ "editor": "text" }`），同列与 `quickEdit` 同时声明时 `editable` 优先：

```jsonc
{
  "type": "table",
  "source": "${tasks}",
  "itemKey": "id",
  "quickSaveItemAction": { "action": "ajax", "args": { "url": "/api/task/${id}" } },
  "columns": [
    { "name": "title", "label": "标题", "editable": true },
    { "name": "score", "label": "评分", "editable": { "editor": "number", "required": true } },
  ],
}
```

- 键位：导航态 `Enter`/`F2`/点击进入编辑；编辑态 `Enter` 提交、`Esc` 取消（值回滚）、失焦且值变化时提交。
- `editor` ∈ `text | number | select | date | checkbox`（`options` 供 select；`required` 拦截空提交）；checkbox「toggle 即提交」；未知 editor 该列回退只读（dev warn）。
- 写入通道：`quickSaveItemAction ?? quickSaveAction` 在场时提交即派发保存动作（失败 notify + 编辑态保持）；不在场走纯客户端 scope 写入。
- 可编辑格的点击/键盘不冒泡到行。

## 合计行（prefixRow / affixRow）

`prefixRow` 渲染在表头下方、`affixRow` 渲染为表尾 `<tfoot>`。每行 `{ cells: [{ column, value, align }] }`：`column` 匹配列 `name`，`value` 支持 `${...}` 表达式（表格 scope 求值）或对象（`SchemaInput`），缺 cells 的列留空。

```jsonc
{
  "type": "table",
  "source": "${timesheets}",
  "itemKey": "id",
  "columns": [
    { "name": "employee", "label": "员工" },
    { "name": "mon", "label": "周一" },
  ],
  "affixRow": {
    "cells": [
      { "column": "employee", "value": "合计", "align": "right" },
      { "column": "mon", "value": "${SUM(ARRAYMAP(timesheets, x => x.mon))}" },
    ],
  },
}
```

## table vs crud 选型

| 特性              | table                                        | crud                                           |
| ----------------- | -------------------------------------------- | ---------------------------------------------- |
| 查询表单 / 工具栏 | 无                                           | 内置 `queryForm` / `toolbar`                   |
| 分页              | `pagination` 配置（默认客户端分片 + 内建栏） | 内置（`TablePaginationBar` / `toolbarLayout`） |
| 数据源            | `source` 消费上游                            | `source` 或 `loadAction`                       |
| 选择/批量         | `rowSelection` + `batch-bar`                 | `selection` + `listActions` + `batch-bar`      |
| 适用场景          | 纯展示、嵌入其他容器                         | 完整 CRUD 工作流                               |
