# CRUD 标准操作（`crud`）

> `crud` = table + 查询表单 + 工具栏 + 分页 + 选择编排的组合容器。取数**没有** `api` 字段、**没有**顶层 `perPage`；行数据接受数组或 `{ items, total }`（兼容 `rows`/`records`/`list` 与 `count`）。列的写法与 `table` 完全一致（普通列 / `index` / `operation` / `cell` region / 多级表头），见 `table.md` §列定义。

> 源码：`packages/flux-renderers-data/src/crud-renderer.tsx` · 契约：`packages/flux-renderers-data/src/crud-definition/`

## 取数两条路径

- **`source`（推荐）**：消费上游 `data-source` 节点已准备好的数据，请求下沉到 data-source + action，刷新用 `refreshSource`。
- **`loadAction`**：CRUD 自带取数编排入口（reaction，**`dependsOn` 必填**——reaction 类字段要求非空数组，挂载即取可用私有 marker 路径，见 `data-source.md`）。

`loadAction` 派发时的 `evaluationBindings`（action args 可裸读）：`pagination: {currentPage, pageSize}`、`query`、`sort: {column, direction}`、`filters`、`selection: string[]`、`__autoPagination`（按 `pageField`/`pageSizeField` 键名展开的 `{page, perPage}` 映射，默认 `page`/`perPage`）。后端返回 `{ items, total }`。

翻页/排序/查询变化写入 scope 的 `paginationStatePath` 等路径（默认 `$_crud.<id>.pagination`），CRUD 内部据此重新派发 `loadAction`（不依赖 `dependsOn`），因此 **loadAction 不需要显式 `dependsOn` 分页路径**；`dependsOn` 只用于挂载即取或外部输入联动。一次性拉全量、前端分页/过滤加 `loadAllData: true`（仅 `loadAction` 路径生效；`source` 路径的等价物是 `clientMode.loadDataOnce`）。

## 最小示例（source 路径）

```jsonc
{
  "type": "page",
  "body": [
    {
      "type": "data-source",
      "id": "pagedUsers-source",
      "name": "pagedUsers",
      "action": "ajax",
      "args": { "url": "/api/users", "cacheTTL": 0 },
    },
    {
      "type": "crud",
      "id": "users-crud",
      "name": "users-crud",
      "source": "${pagedUsers}",
      "itemKey": "id",
      "onRefresh": { "action": "refreshSource", "targetId": "pagedUsers" },
      "queryForm": {
        "body": [{ "type": "input-text", "name": "keyword", "label": "关键字" }],
      },
      "columns": [
        { "name": "id", "label": "ID", "width": 60 },
        { "name": "name", "label": "姓名", "sortable": true },
        { "name": "email", "label": "邮箱" },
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
                  "title": "编辑用户",
                  "data": { "id": "${id}", "name": "${name}" },
                  "body": {
                    "type": "form",
                    "id": "editForm",
                    "submitAction": {
                      "action": "ajax",
                      "args": { "url": "/api/users/${id}", "method": "put" },
                    },
                    "onSubmitSuccess": {
                      "action": "closeSurface",
                      "then": { "action": "refreshSource", "targetId": "pagedUsers" },
                    },
                    "body": [
                      { "type": "input-text", "name": "name", "label": "姓名", "required": true },
                    ],
                  },
                },
              },
            },
            {
              "type": "button",
              "label": "删除",
              "onClick": {
                "action": "confirm",
                "args": { "message": "确定删除该用户？" },
                "then": {
                  "action": "ajax",
                  "args": { "url": "/api/users/${id}", "method": "delete" },
                  "then": { "action": "refreshSource", "targetId": "pagedUsers" },
                },
              },
            },
          ],
        },
      ],
      "toolbar": [
        {
          "type": "button",
          "label": "新增",
          "onClick": {
            "action": "openDialog",
            "args": {
              "title": "新增用户",
              "body": {
                "type": "form",
                "id": "createForm",
                "submitAction": {
                  "action": "ajax",
                  "args": { "url": "/api/users", "method": "post" },
                },
                "onSubmitSuccess": {
                  "action": "closeSurface",
                  "then": { "action": "refreshSource", "targetId": "pagedUsers" },
                },
                "body": [
                  { "type": "input-text", "name": "name", "label": "姓名", "required": true },
                ],
              },
            },
          },
        },
      ],
    },
  ],
}
```

关键点：

- 请求在 `data-source` 节点，CRUD 只消费 `${pagedUsers}`；`onRefresh` 指向 `refreshSource` + `targetId`（data-source 的 `name` 或 `id`）。
- 分页不写任何配置即用内建分页栏（见下节）；不要把独立 `pagination` renderer 塞进 `footerToolbar`。
- 弹窗提交后刷新外部 CRUD 的 `closeSurface` / `refreshNearest` / `onSubmitSuccess` 写法见 `page-dialog-drawer.md` §6；多 form 场景的 `submitScope` 见 `../examples/crud-with-dialog-and-search-form.md`。

## 分页：三套机制

| 路径                                            | 配置                               | 翻页联动  | 页码列表           | 统计              | 适用                                                                                                 |
| ----------------------------------------------- | ---------------------------------- | --------- | ------------------ | ----------------- | ---------------------------------------------------------------------------------------------------- |
| A. `footerToolbar` 放独立 `pagination` renderer | `[{"type":"pagination"}]`          | ❌ 不联动 | 完整               | —                 | **不要用**（页码是本地 state，不写 crud 分页 scope，不驱动刷新；还会把内建分页栏隐藏，翻页彻底失灵） |
| B. 缺省内建分页栏                               | 不写任何分页配置                   | ✅        | 完整 + 省略号      | `1-10 of 15`      | **推荐**，零配置                                                                                     |
| C. `toolbarLayout` 拆 blocks                    | `toolbarLayout: { footer: [...] }` | ✅        | `第 X 页，共 Y 页` | `共 X 条`（i18n） | 自定义布局/中文统计                                                                                  |

路径 B：`pagination.mode: 'pages'`（默认）且未配置 `toolbarLayout` 时由内建 table 渲染（`data-slot="table-pagination"`，左每页条数 / 中页码 / 右统计）。路径 C 显式配置 pagination/switch-per-page block（或 region 里出现独立 `pagination` renderer）后内建栏被抑制：

```jsonc
{
  "type": "crud",
  "id": "layout-crud",
  "source": "${pagedUsers}",
  "toolbarLayout": {
    "footer": [
      { "type": "statistics", "align": "left" },
      { "type": "pagination", "align": "right" },
    ],
  },
  "columns": [{ "name": "name", "label": "姓名" }],
}
```

- header/footer block 可用类型：`statistics`（共 X 条）、`pagination`（第 X 页，共 Y 页）、`switch-per-page`、`listActions`、`polling-toggle`；`align: 'left' | 'right'` 分列同一行左右。
- `pagination` / `switch-per-page` block 走 CRUD 的翻页管线（写 `paginationStatePath`，联动正确）。
- `pagination: { mode: 'infinite' }` 切无限滚动（底部 sentinel 触发下一页），翻页/每页条数 block 自动过滤。

## Props

通用属性见 `../README.md#5-跨组件共性`。选择/分页/排序/过滤四组状态片：CRUD 恒为 scope 拥有（`$_crud.<id>.slice`，派发给内建 table 时硬编码 scope 所有权）；`local`/`controlled` 取值仅为 schema 兼容接受，行为等同 scope。

| 属性                                                                               | 类型                                                           | 默认值                       | 说明                                                                                                                                                                                                                                                               |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `source`                                                                           | `SchemaValue`                                                  |                              | 行数据（上游 scope/data-source 求值结果）：数组或 `{ items, total }`（兼容 `rows`/`records`/`list` 与 `count`）                                                                                                                                                    |
| `loadAction`                                                                       | `ReactiveActionSchema`                                         |                              | 取数 reaction（**`dependsOn` 必填**），替代 source + onRefresh 模式                                                                                                                                                                                                |
| `loadAllData`                                                                      | `boolean`                                                      | `false`                      | 首载拉全量，前端分页/排序/过滤（仅 `loadAction` 路径）                                                                                                                                                                                                             |
| `dataStatePath`                                                                    | `string`                                                       |                              | 行数据数组镜像发布到该 scope 路径                                                                                                                                                                                                                                  |
| `statusPath`                                                                       | `string`                                                       |                              | 只读摘要发布到 scope（同 `$crud` 内容）                                                                                                                                                                                                                            |
| `columns`                                                                          | `CrudColumnSchema[]`                                           |                              | 列声明，写法同 table（含 `operation`/`fixed`/`searchable`/`filterable`/`quickEdit` 元数据）                                                                                                                                                                        |
| `itemKey`                                                                          | `string`                                                       | `id`                         | 行稳定键字段                                                                                                                                                                                                                                                       |
| `listMode`                                                                         | `'table' \| 'cards' \| 'list'`                                 | `table`                      | 行渲染载体，见「行渲染载体」                                                                                                                                                                                                                                       |
| `queryForm`                                                                        | `object`                                                       |                              | 内嵌查询表单：`{ body, actions, mode, layout, columnCount, gap, data, defaultParams, statusPath, parsePrimitiveQuery }`（`parsePrimitiveQuery` 为 schema-only deferred，无运行时消费）；`defaultCollapsed` 族已废弃（用 `filterTogglable`，误用有 authoring 告警） |
| `filterTogglable`                                                                  | `boolean \| {defaultCollapsed, collapsedLabel, expandedLabel}` |                              | 查询区折叠包络（移动端默认折叠），折叠态显示激活筛选数摘要                                                                                                                                                                                                         |
| `toolbar` / `listActions` / `footerToolbar`                                        | `SchemaInput`                                                  |                              | 顶工具栏 / 列表级动作区 / 底工具栏（region）                                                                                                                                                                                                                       |
| `toolbarLayout`                                                                    | `object`                                                       |                              | 结构化工具栏 blocks：`{ header, footer }`，见「分页」                                                                                                                                                                                                              |
| `selection`                                                                        | `boolean \| 'single' \| 'multiple' \| object`                  | 不启用                       | 选择列开关与配置，见「选择与批量操作」                                                                                                                                                                                                                             |
| `selectionField`                                                                   | `string`                                                       | `ids`                        | 选中行键发布到按钮 action scope 的变量名（AMIS `${ids}` 兼容）                                                                                                                                                                                                     |
| `autoClearSelectionOnRefresh`                                                      | `boolean`                                                      | `true`                       | 刷新 / 无限滚动加载下一页时清空选择集                                                                                                                                                                                                                              |
| `selectionOwnership` / `paginationOwnership` / `sortOwnership` / `filterOwnership` | `'local' \| 'controlled' \| 'scope'`                           | `local`                      | 四组状态片的所有权声明（恒 scope 拥有，取值仅兼容接受）                                                                                                                                                                                                            |
| `selectionStatePath` / `paginationStatePath` / `sortStatePath` / `filterStatePath` | `string`                                                       | `$_crud.<id>.selection` 等   | 覆写对应状态片的 scope 路径                                                                                                                                                                                                                                        |
| `pageField` / `pageSizeField`                                                      | `string`                                                       | `page` / `perPage`           | 请求参数名映射（`__autoPagination` 展开的键名）                                                                                                                                                                                                                    |
| `totalField`                                                                       | `string`                                                       | 读响应 `total`（或 `count`） | 自定义响应 total 字段名，设置后覆盖内建键                                                                                                                                                                                                                          |
| `defaultParams`                                                                    | `object`                                                       |                              | 默认查询参数（query 初值；与 `queryForm.defaultParams`/`queryForm.data` 合并）                                                                                                                                                                                     |
| `syncLocation`                                                                     | `boolean`                                                      | `false`                      | filter↔URL 深链同步（需宿主 `env.location`；保留键 page/pageSize/perPage/orderBy/orderDir/tab 不读写）                                                                                                                                                             |
| `pagination`                                                                       | `{ mode: 'pages' \| 'infinite' }`                              | `pages`                      | 分页模式，见「分页」                                                                                                                                                                                                                                               |
| `quickSaveAction` / `quickSaveItemAction`                                          | `ActionSchema`                                                 |                              | 行级 draft 保存 action（表级 / 单行优先），见 `table.md` §quickEdit 与「行内编辑」                                                                                                                                                                                 |
| `autoJumpToTopOnPagerChange`                                                       | `boolean`                                                      |                              | 翻页后表格容器滚动回顶部（跳过首帧）                                                                                                                                                                                                                               |
| `columnSettings`                                                                   | `object`                                                       |                              | 列显隐/排序管理 `{ enabled, draggable, overlay, toggledColumnsStatePath, orderedColumnsStatePath }`（`draggable` 为面板内列拖拽重排，与上/下移共用写通道）                                                                                                         |
| `responsive`                                                                       | `object`                                                       |                              | 同 table `responsive`：`{ mode: 'table' \| 'expand', breakpoint, expandTrigger, defaultExpanded }`（窄屏 expand detail 行）                                                                                                                                        |
| `clientMode`                                                                       | `object`                                                       |                              | `{ loadDataOnce, fetchOnFilter, filterOnAllColumns, matchFunc }`：一次拉全 + 前端过滤                                                                                                                                                                              |
| `autoGenerateQueryForm`                                                            | `boolean \| object`                                            |                              | 预留字段：自动查询表单生成**未实现**，仅为 authoring 兼容保留；请显式写 `queryForm`                                                                                                                                                                                |
| `polling`                                                                          | `{ enabled, sourceId? }`                                       |                              | 轮询编排：toggle 上游 data-source 控制器启停；间隔/停止条件配在 data-source 自身                                                                                                                                                                                   |
| `empty`                                                                            | `SchemaInput \| string`                                        |                              | 空态（value-or-region）                                                                                                                                                                                                                                            |
| `queryFormRegion` / `card` / `item`                                                | `SchemaInput`                                                  |                              | 查询区 / cards 行 / list 行模板（region）                                                                                                                                                                                                                          |

## 事件

| 事件                | payload                                                                                  | 说明                                                         |
| ------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `onQuerySubmit`     | `{ type:'crud:query-submit', query, pagination:{currentPage,pageSize}, page, pageSize }` | 查询表单提交（提交后回第 1 页重取）                          |
| `onQueryReset`      | `{ type:'crud:query-reset', query, pagination, page, pageSize }`                         | 查询表单重置                                                 |
| `onRowClick`        | —（行 scope 求值）                                                                       | 激活行                                                       |
| `onSelectionChange` | `{ selectedRowKeys }`                                                                    | 选择集变化                                                   |
| `onRefresh`         | `{ type:'refresh', refreshCount, query, selectionCleared, selectedRowKeys }`             | 刷新动作执行                                                 |
| `onError`           | `{ type:'load-error', error }`（evaluationBindings 带 `error`）                          | `loadAction` 派发失败；未声明时默认错误 toast 并保留当前数据 |

## 插槽

| 插槽                                        | 作用域参数      | 说明                  |
| ------------------------------------------- | --------------- | --------------------- |
| `toolbar` / `listActions` / `footerToolbar` | `$crud.*` 可读  | 三个工具栏区          |
| `queryFormRegion`                           |                 | 覆盖内嵌查询区        |
| `card`（cards 模式）/ `item`（list 模式）   | `item`, `index` | 按记录的行模板        |
| `empty`                                     |                 | 空态（valueFallback） |

## 组件方法

| `component:<id>`  | 参数                                         | 返回       | 说明                                                             |
| ----------------- | -------------------------------------------- | ---------- | ---------------------------------------------------------------- |
| `refresh`         |                                              | —          | 刷新数据源（重派发 `loadAction` 或 source 刷新）                 |
| `querySubmit`     | `{ values?: object }`                        | —          | 应用查询表单值并重载（查询区默认搜索按钮的目标）                 |
| `queryReset`      |                                              | —          | 重置查询表单值并重载（默认重置按钮的目标）                       |
| `getSelection`    |                                              | `string[]` | 当前选中行键                                                     |
| `clearSelection`  |                                              | —          | 清空选择集                                                       |
| `setSelection`    | `string[]` / `{selectedRowKeys}` / `{value}` | —          | 替换选择集（与 table `setSelection` 契约对齐，payload 保持宽容） |
| `toggleSelection` | `{ key }`                                    | —          | 切换单个行键（cards/list 载体模板表达选择用）                    |
| `loadMore`        |                                              | —          | `pagination.mode: 'infinite'` 下加载下一页                       |

## 注入局部变量 `$crud`

`$crud` 是 crud 注入的局部变量，**只在 crud 子树内可读**（toolbar/listActions/footerToolbar/列/行模板等子节点表达式），不是全局导入——在 crud 子树外单独引用会得到 `Unknown import alias $crud` 编译错误。

| 字段                                                  | 说明                                                                         |
| ----------------------------------------------------- | ---------------------------------------------------------------------------- |
| `loading` / `refreshing`                              | 取数中 / 刷新中（有数据背景下的重取）                                        |
| `itemCount` / `total`                                 | 当前行数 / 服务端总数（source 路径取上游声明的 total）                       |
| `hasSelection` / `selectionCount` / `selectedRowKeys` | 选择集摘要                                                                   |
| `query` / `pagination` / `sort` / `filters`           | 当前查询/分页/排序/过滤状态                                                  |
| `visibleColumnNames`                                  | 当前可见列名数组                                                             |
| `rows`                                                | 行数据通道（cards/list 载体模板未写 `items` 时由载体经 scope selector 消费） |

另有 AMIS 兼容映射：选中行键以 `selectionField`（默认 `ids`）为名注入按钮 action scope（`${ids}` 直读）；分页参数的键名映射只发生在 `loadAction` 的 `__autoPagination` 绑定，不注入 action scope。

```jsonc
{
  "type": "crud",
  "id": "query-crud",
  "source": "${pagedUsers}",
  "queryForm": {
    "body": [{ "type": "input-text", "name": "keyword", "label": "关键字" }],
  },
  "footerToolbar": [
    { "type": "text", "text": "共 ${$crud.total} 条，当前 ${$crud.itemCount} 条" },
    { "type": "text", "text": "查询: ${$crud.query.keyword || '无'}" },
  ],
  "columns": [{ "name": "name", "label": "姓名" }],
}
```

查询表单的提交/重置由 CRUD 自动接管（未写 `queryForm.actions` 时内建 搜索/重置 按钮，分别指向 `component:querySubmit` / `component:queryReset`）；自定义链用 `onQuerySubmit` / `onQueryReset` 事件。

## 选择与批量操作

`selection` 设置即启用（缺省不启用）：

```jsonc
{
  "type": "crud",
  "id": "sel-crud",
  "selection": { "type": "checkbox", "keepOnPageChange": true, "maxSelectionLength": 10 },
  "source": "${pagedUsers}",
  "listActions": [
    {
      "type": "button",
      "label": "批量删除",
      "variant": "destructive",
      "disabled": "${!$crud.hasSelection}",
      "onClick": {
        "action": "confirm",
        "args": { "message": "删除选中的 ${$crud.selectionCount} 项？" },
        "then": {
          "action": "ajax",
          "args": { "url": "/api/users/batch?ids=${ids}", "method": "delete" },
          "then": { "action": "component:refresh", "componentId": "sel-crud" },
        },
      },
    },
  ],
  "columns": [{ "name": "name", "label": "姓名" }],
}
```

简写：`true` / `'multiple'` = checkbox 多选；`'single'` = radio；`selection: {}` = 启用多选全默认。配置对象字段：`type`、`keepOnPageChange`、`maxSelectionLength`、`checkableWhen`（行 scope raw 表达式）、`toggleOnRowClick`、`selectAllMode`（`'all'` 全量 / `'page'` 当页，透传给内建 table 的 `rowSelection.selectAllMode`，radio 下惰性）。表头全选/修饰键手势的细节见 `table.md` §行选择。

selection 列 marker：表头 `data-slot="table-select-column"`、行 `data-slot="table-select-cell"`，默认靠左；居中需 host CSS 覆盖（`text-align: center` + checkbox `margin-inline: auto`）。

## batch-bar 批量操作栏

> 源码：`packages/flux-renderers-data/src/batch-bar.tsx` · 契约：`packages/flux-renderers-data/src/batch-bar-definition.ts`

`batch-bar` 是选择集驱动的批量操作栏包络：计数文案 + 动作区 + 内建清空 + 内建非空可见门控（选择集为空整条不渲染，零占位），替代「文案节点 + 按钮 + visible 门控」手工拼装。crud 宿主把它嵌进 `toolbar` / `listActions` / `footerToolbar` 并绑定 `$crud.selectedRowKeys`：

```jsonc
{
  "type": "crud",
  "id": "sel-crud",
  "selection": true,
  "source": "${pagedUsers}",
  "toolbar": [
    {
      "type": "batch-bar",
      "testid": "list-bulk-bar",
      "selectionPath": "$crud.selectedRowKeys",
      "countTemplate": "已选择 ${count} 项",
      "clearTarget": "sel-crud",
      "clearLabel": "取消选择",
      "actions": [
        {
          "type": "button",
          "label": "批量删除",
          "disabled": "${!$crud.hasSelection}",
          "onClick": { "action": "confirm", "args": { "message": "确认删除？" } },
        },
      ],
    },
  ],
  "columns": [{ "name": "name", "label": "姓名" }],
}
```

| 属性                | 类型             | 说明                                                                                                                                                                                                                              |
| ------------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `selectionPath`     | `string`（必填） | 选择集数组的 raw scope path（无 `${}`）。crud 宿主 = `"$crud.selectedRowKeys"`；table 宿主 = table 的 `selectionStatePath`（table 仅在 `selectionOwnership: 'scope'` 下写该路径，默认 `local` 不写 → bar 空转 + 一次性 dev warn） |
| `countTemplate`     | `string`         | 计数模板，在子 scope `{ count, selectedRowKeys }` 下求值；缺省走 i18n 文案；求值失败回退原始计数 + dev warn（`batch-bar-count-expr`）                                                                                             |
| `clearTarget`       | `string`         | 宿主 crud/table 组件 id；声明才渲染内建清空按钮（优先解析 crud `clearSelection`，再 table `setSelection` 空集）；缺失/不匹配 → no-op + dev warn（`batch-bar-target-invalid`）                                                     |
| `clearLabel`        | `string`         | 清空按钮文案（默认 i18n）                                                                                                                                                                                                         |
| `actions`（region） | `SchemaInput`    | 动作区，渲染在计数文案与清空按钮之间（选择集非空时随包络出现）                                                                                                                                                                    |

行为要点：可见性 = 内建非空门控 AND schema 级 `visible`（只能收窄不能绕过）；marker 根 `nop-batch-bar` + `data-slot="batch-bar"` + `data-count`；legacy `crud.bulkActions` 不复用（authoring 报错）。table 宿主示例见 `table.md` §组件方法同款结构（`selectionPath` 换 table 选择路径）。

## 行渲染载体：cards / list 模式

`listMode` 缺省 `table`（零回归）。`cards` / `list` 下 CRUD 自持选择与分页，行内容由 `card` / `item` region 表达（参数 `item` / `index`，`$slot.item` 读记录字段）：

```jsonc
{
  "type": "crud",
  "id": "list-crud",
  "listMode": "list",
  "source": "${records}",
  "itemKey": "id",
  "item": [{ "type": "text", "text": "${$slot.item.name} — ${$slot.item.status}" }],
  "columns": [{ "name": "name", "label": "姓名" }],
}
```

非表格模式下选择经模板内控件（`component:toggleSelection`）写同一选择集，`$crud` 摘要照常生效；载体模板未写 `items` 时行数据经 `$crud.rows` 通道流入。

## 行内编辑（quickEdit + quickSaveItemAction）

契约与 table 相同（`quickEdit` inline/dialog、`saveImmediately`、draft 保存条），见 `table.md` §quickEdit。CRUD 特有点：

- CRUD 顶部声明 `quickSaveItemAction` 决定单行如何保存（`quickSaveAction` 为表级兜底）；action 以当前行 scope 求值，`includeScope: "*"` 提交整行草稿。
- 行内保存 UI 是自动追加在行尾的 draft 保存条（`data-slot="table-row-save-bar"`，取消 / 保存 + 保存中 spinner）：行内有未保存脏值或保存中才出现，**不需要**在 `columns` 里手写保存按钮。
- 保存成功后通常在 `quickSaveItemAction.then` 里回读：`[{ "action": "component:refresh", "componentId": "<本 crud id>" }]`。

完整真实范例见 `../examples/inline-quick-edit.md`。

## 常用补充能力

| 能力          | 字段                                                                                        | 说明                                                                                                                       |
| ------------- | ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 列排序 / 筛选 | `columns[].sortable` / `filterable`+`filterOptions`                                         | 所有权恒 scope（`$_crud.<id>.sort` / `.filters`）                                                                          |
| 列显隐        | `columnSettings: { enabled: true }`                                                         | `$crud.visibleColumnNames` 同步；拖序已接线（`columnSettings.draggable` → `orderedColumnsStatePath`，与上/下移同一写通道） |
| 响应式展开    | `responsive: { mode: "expand", breakpoint: "sm" }`                                          | 窄屏次要列折进 detail 行                                                                                                   |
| 前端全量      | `clientMode: { loadDataOnce: true }`（source 路径）/ `loadAllData: true`（loadAction 路径） | 一次拉全，分页/过滤前端完成                                                                                                |
| 轮询          | `polling: { enabled: true, sourceId: "pagedUsers" }`                                        | toggle 上游 data-source 启停；间隔/停止条件在 data-source                                                                  |
| 折叠查询区    | `filterTogglable: { defaultCollapsed: true }`                                               | 折叠态显示激活筛选数摘要                                                                                                   |
| 无限滚动      | `pagination: { mode: "infinite" }`                                                          | sentinel 触发下一页；外部可调 `component:loadMore`                                                                         |
| URL 深链      | `syncLocation: true`（顶层）                                                                | filter↔URL 同步（需宿主 `env.location`）                                                                                   |
| 自定义空态    | `empty: { "type": "empty", "description": "暂无数据" }`                                     | value-or-region                                                                                                            |
