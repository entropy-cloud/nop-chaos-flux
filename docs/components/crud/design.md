# CRUD 组件设计

## 1. 组件定位

- `crud` 是面向业务数据工作流的复合 renderer，用来把查询表单、数据加载、表格展示、工具栏动作、列表级动作、行操作和列管理组织成一个稳定的 schema 契约。
- `crud` 继续采用 Flux 当前 owner 分层，不把 `table`、`form`、`dialog`、`data-source` 重新揉成一个黑盒 owner。
- 当前 live baseline 已补齐 CRUD 主工作流的最小闭环：queryForm -> refresh params summary、`$crud` 摘要发布、header/footer toolbar blocks、selection-aware listActions、operation 列回归验证，以及 left/right fixed columns 的 table-level live behavior。

## 2. 设计目标

1. 覆盖 AMIS `crud` 的高频业务能力面，包括 operation 列、查询过滤、列排序、列显隐、固定列、响应式展开、列表级动作、批量操作模式、顶部/底部工具栏、前端一次性加载模式、快速编辑入口等。
2. 保持 Flux 自己的命名和 owner 语义，避免把 AMIS 的历史字段名原样复制为最终 DSL。
3. 提供一套简单、稳定、可文档化的 AMIS -> Flux 迁移映射。
4. 将尚未完全实现的能力明确标注为“契约已定义 / 运行时待补齐”，避免文档制造假已完成基线。

> amis 仅作参考之一，**非标尺**。Flux 按 `existing-components-improvement-analysis.md` §0.2 原则裁决：请求下沉 data-source + action（不开组件级 api）、前端不做导出、命名对齐 shadcn/ui。逐项决定见下决策表（与 §9 特性对比列表互补：§9 对照 AMIS 能力面，本表给出 Flux 采纳裁决）。

### Flux 决策表

> Flux 决策主语。amis 仅作参考之一，**非标尺**。请求下沉 data-source + action（不开组件级 api）、前端不做导出、命名对齐 shadcn/ui（X3 §1/§3）。列：`能力 | 采纳 | 不采纳 | 理由`。本表与 §9 特性对比列表互补：§9 对照 AMIS 能力面，本表给出 Flux 采纳裁决。

| 能力                                                                             | 采纳                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | 不采纳                                                                                  | 理由                                                                                                                                                                                                                                                                                              |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `source`（数组 + `{items,total}` 结果消费）                                      | **实现**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | —                                                                                       | 当前基线                                                                                                                                                                                                                                                                                          |
| `queryForm` region（submit/reset 接入 CRUD query summary）                       | **实现**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | —                                                                                       | 当前基线 **实现**现状注记（R2-2b 复核 D-5，2026-09-24）：提交控件注入以 schema.id ?? schema.name 为条件（createCrudQueryFormRegion L91），无 id/name 的 queryForm 无按钮；region 从不声明 submitAction，Enter 不触发提交——修复前 queryForm 提交仅可依赖显式按钮。原「实现」裁定在两缺口修复后恢复 |
| `toolbar` / `footerToolbar` region + `toolbarLayout` 块                          | **实现**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | —                                                                                       | 当前基线                                                                                                                                                                                                                                                                                          |
| `listActions`（selection-aware）                                                 | **实现**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | —                                                                                       | 当前基线                                                                                                                                                                                                                                                                                          |
| `$crud` 只读摘要 + `statusPath`                                                  | **实现**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | —                                                                                       | 当前基线                                                                                                                                                                                                                                                                                          |
| `clientMode.loadDataOnce` / `fetchOnFilter`                                      | **实现**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | —                                                                                       | 当前基线                                                                                                                                                                                                                                                                                          |
| `quickSaveAction` / `quickSaveItemAction`（quick edit — per-row save）           | **实现**（per-row save 范式）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | —                                                                                       | 当前基线。行级 `useRowQuickEditDraft` 维护整行 draft，`quickSaveItemAction` 作为行保存入口。操作列（`type: 'operation'`）渲染保存/取消按钮。per-cell 保存按钮移除（向后兼容：无操作列时降级为 per-cell）                                                                                          |
| `autoClearSelectionOnRefresh`                                                    | **实现**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | —                                                                                       | 当前基线                                                                                                                                                                                                                                                                                          |
| 事件 + 句柄（onQuerySubmit/onQueryReset/onRowClick/onSelectionChange/onRefresh） | **实现**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | —                                                                                       | 当前基线                                                                                                                                                                                                                                                                                          |
| selection/pagination/sort/filter ownership 透传底层 table                        | **实现**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | —                                                                                       | 当前基线                                                                                                                                                                                                                                                                                          |
| `selection.keepOnPageChange`（跨页选择保留）                                     | **实现**：翻页不清空；`true` 时 select-all 合并当前页、select-all(false) 仅移除当前页；与 `autoClearSelectionOnRefresh` 协同（refresh 受控、pagination 永不清空）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | —                                                                                       | 跨页选择保留是高频 CRUD 批量操作需求（如多页选完统一删除）；命名清晰，与 data-source/action 下沉原则不冲突                                                                                                                                                                                        |
| `selection.maxSelectionLength`（选择上限）                                       | **实现**：达上限未选行 checkbox disabled；select-all 截断到上限；radio 单选忽略此字段                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | —                                                                                       | 选择上限是常见业务约束（如"最多选 3 项"）                                                                                                                                                                                                                                                         |
| `selection.toggleOnRowClick`（点击行切换选中）                                   | **实现**：点击行（排除 input/textarea/button/a/checkbox/switch 等交互控件）切换选中；`maxSelectionLength` 已满时点击未选行不触发；仅在实际 toggle 时 `preventDefault`（改进 amis 始终 preventDefault 阻止文本选择的缺陷）；自定义 `onRowClick` 先执行，toggle 链式追加；行 `data-row-toggleable="true"` marker 驱动 `cursor: pointer`                                                                                                                                                                                                                                                                                                                                                                 | —                                                                                       | amis `checkOnItemClick`；ERP 批量选择高频需求                                                                                                                                                                                                                                                     |
| `selection.maxKeepSelectionLength`                                               | —                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | **不采纳（删字段）**                                                                    | 仅与 `keepOnPageChange: true` 联用才有意义；超限策略（LRU/FIFO/block-new）属 feature 级设计而非契约漂移修复；如未来需要应由 E1d 连同 `selectionRetentionStrategy` 一起设计后重新引入                                                                                                              |
| `selection.checkableWhen`（按行可勾选条件）                                      | **实现**：raw expression（不包裹 `${}`），行 scope 下延迟求值；falsy → disabled；求值失败按 `when` 语义视为 falsy                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | —                                                                                       | 按行可勾选条件（如"仅 active 行可选"）是高频业务需求；与 Flux 统一表达式机制一致，不引入散落条件属性（X3 §1 "核心已简化"）                                                                                                                                                                        |
| 自动轮询刷新                                                                     | **实现**：走 data-source `interval` + CRUD orchestrates 启停（`polling.enabled`/`sourceId` + `useCrudPolling` 调用上游 data-source 的 `start`/`cancel` capability）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | amis 组件级 `api`/`initFetch`/`sendOn`/`asyncApi`/`silentPolling`/`stopAutoRefreshWhen` | 请求下沉 data-source + action，不开组件级短路径（X3 §1/§3）；CRUD 仅 toggle，不重造 interval                                                                                                                                                                                                      |
| 可折叠查询区（`filterTogglable`）                                                | **实现**：`filterTogglable: true \| { defaultCollapsed, collapsedLabel, expandedLabel }`，折叠态显示 active filter 摘要 + "展开"按钮；展开态完整 queryForm + "折叠"按钮；折叠 state 默认 local                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | —                                                                                       | 当前 queryForm 不再永远内联可见；state owner 默认 local（未来可扩 scope-owned）                                                                                                                                                                                                                   |
| 无限滚动分页                                                                     | **实现**：`pagination.mode: 'infinite'`（缺省 `'pages'`），table 底部 sentinel `<div>` 经 `IntersectionObserver` 触发 next-page；与 `clientMode.loadDataOnce` 协同禁用；at-last-page no-op                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | —                                                                                       | 当前仅分页（`mode: 'pages'`）；infinite 累计合并 rows 通过 pageSize 增长表达                                                                                                                                                                                                                      |
| cards/list 模式                                                                  | **实现**：`listMode?: 'table' \| 'cards' \| 'list'`（缺省 `'table'`，零回归）。`'cards'`/`'list'` 下 CRUD 以对应 renderer 为行渲染载体（经 `helpers.render` 按 type 解析，不与 carrier 包产生硬依赖），selection 由 CRUD 自持（carrier `selectionMode:'none'` + 模板控件绑定 `selectionStatePath`），pagination 按载体能力承载（见 §4.1 carrier 边界）                                                                                                                                                                                                                                                                                                                                                | —                                                                                       | Q2 决策已裁定 cards/list 为 table 之外的可选行渲染载体；本 plan（`2026-06-24-2358-2`）收口 E1d deferred 项                                                                                                                                                                                        |
| ~~`syncLocation`（URL 同步查询参数）/ `parsePrimitiveQuery`~~                    | **已采纳并落地（勘误 2026-12-19 契约对齐；`parsePrimitiveQuery` 除外）**：顶层 `syncLocation` 经 `use-crud-url-sync.ts` 的 `useUrlFilterSync` 实现 filter↔URL 深链（`syncLocation: true` 且宿主提供 `env.location` 时挂载恢复一次、变更恒 replace 回写、不订阅 popstate；缺省关闭；保留键 page/pageSize/perPage/orderBy/orderDir/tab 不读写）；早期「不采纳」裁决被 plan 512 L3.5 推翻。`parsePrimitiveQuery` 仅在 `CrudQueryFormConfig`（`queryForm.parsePrimitiveQuery`）声明，无运行时消费，属 schema-only dead config（deferred）；`CrudSchema` 顶层没有该字段。`queryForm.syncLocation` 子键仍声明于 `CrudQueryFormConfig`，但无运行时消费（dead subkey），有效配置只读 crud 顶层 `syncLocation` | —                                                                                       | 宿主提供 `env.location` 时启用；URL 同步一律配在 crud 顶层；`parsePrimitiveQuery` 不作为已落地能力承诺                                                                                                                                                                                            |
| `clientMode.matchFunc`                                                           | **暂不实现**（DESIGN-ACK-NOT-IMPL）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | —                                                                                       | 契约已定义，runtime deferred                                                                                                                                                                                                                                                                      |
| `autoGenerateQueryForm`                                                          | **暂不实现**（DESIGN-ACK-NOT-IMPL）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | —                                                                                       | schema 存在，runtime 未实现                                                                                                                                                                                                                                                                       |
| 列拖拽重排（`columnSettings.draggable`）                                         | **已实现**：CRUD 将 `columnSettings` 原样透传内部 table（`crud-renderer-schema-builders.ts`），由 table `reorderColumn` 写 `orderedColumnsStatePath`（缺失则写组件 local 顺序），不新增 CRUD schema 字段                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | —                                                                                       | 列设置面板行拖拽把手与上/下移共用同一写通道；与表级 `draggable` + `orderField` 行拖拽是两条独立通道                                                                                                                                                                                               |
| 服务端分页完整 request owner                                                     | **暂不实现**（DESIGN-ACK-NOT-IMPL）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | —                                                                                       | 已落地 source-result 消费，完整 owner 待补                                                                                                                                                                                                                                                        |
| amis filter as dialog/drawer                                                     | —                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | **不采纳**                                                                              | 用 Flux surface（dialog/drawer renderer）表达                                                                                                                                                                                                                                                     |
| 导出 `export-csv`/`export-excel`                                                 | —                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | **不采纳**                                                                              | 后台职责，前端不做（analysis §5 / X3 §3）                                                                                                                                                                                                                                                         |

## 3. 非目标

- 不保留 AMIS 的字符串脚本事件、`actionType` 风格事件协议、`xxxApi` 顶层命名作为 Flux 正式命名。
- 不在本轮把 `crud` 运行时一次性扩成巨型实现。
- `crud` 通过 `loadAction` 成为自身列表数据的获取者（编排入口），但请求语义（ajax/formula/custom dispatch、网络、缓存）仍由 action 引擎统一处理；`crud` 不重造请求层，也不取代 `data-source` 的请求 owner 地位。`source` 路径保留为降级兼容。

## 4. 核心原则

### 4.1 CRUD 是工作流壳，不是第二个 Table

- 查询表单仍是 `form` 语义。
- 列展示、排序、筛选、选择、展开、分页仍以 `table` 为底层载体。
- 对话框和抽屉仍由按钮自己通过 action 打开。
- `crud` 负责的是这些子能力的组合协作和迁移友好 authoring 面。
- 当前 live baseline 中，`crud.empty` 保持与底层 `table.empty` 相同的 `value-or-region` 契约，不再把 richer empty content 压平成纯文本。

### 4.1.1 CRUD 的请求入口属于 workflow shell，不属于 table

- `crud` 可以拥有列表请求的**编排入口**，但这不改变 `table` 的 interaction-owner 边界。
- `table` 继续拥有 selection / pagination / sort / filter / visible-columns 等交互轴；它消费 rows，不拥有请求协议。
- 因此 `loadAction` 的定位应是：`crud` 自带的数据获取入口，用于把 query + table interaction + request dispatch 收敛成一个上层 workflow，而不是把 `table` 升级成请求 owner。
- `source` 与 `loadAction` 是两条并存路径：
  - `source`：消费父级已准备好的数据，或上游 `data-source` 的结果。
  - `loadAction`：由 CRUD 自己声明“如何拉取这份列表数据”。
- 无论走哪条路径，`table` 都仍然只是数据消费与交互 owner，不承载请求语义。

#### 4.1.2 行渲染载体边界（`listMode`）

`listMode` 选择行渲染载体，缺省 `'table'`（与改动前逐字节一致，零回归）。非 table 模式下 CRUD 始终拥有 selection 与 pagination 状态（与 table 模式同源 scope state path），carrier 只负责"把行集合画出来"：

| 载体            | 渲染方式                                                                                                    | selection 所有权                                                                                  | pagination 所有权                                                                                                                                          |
| --------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `table`（缺省） | 内部 `<TableRenderer>`（直组件装配）                                                                        | scope-owned，透传给 table runtime（`useTableSelection` 三态全 wired）                             | scope-owned，透传给 table runtime                                                                                                                          |
| `cards`         | 经 `helpers.render({ type:'cards', ... })` 按 type 解析渲染（不与 `flux-renderers-content` 产生包级硬依赖） | CRUD 自持：carrier `selectionMode:'none'`，选择经 `card` 模板内控件绑定 `selectionStatePath` 表达 | CRUD 自载：CRUD 预切片当前页 `filteredRows` 喂给 carrier `items`，footer 渲染分页（`PaginationPrevious`/`PaginationNext` 绑定 CRUD `paginationStatePath`） |
| `list`          | 经 `helpers.render({ type:'list', ... })` 按 type 解析渲染（`list` 与 CRUD 同包）                           | CRUD 自持：carrier `selectionMode:'none'`，选择经 `item` 模板内控件绑定 `selectionStatePath` 表达 | 复用 list runtime：`paginationOwnership:'scope'` + `paginationStatePath`（list 按 scope 分页切片），footer 仍由 CRUD 渲染分页控件                          |

裁定要点（来自 E1d deferred 收口依据，区分「schema 声明」与「runtime 落地」）：

- **不要求 cards/list renderer 新增能力。** cards renderer 当前无 pagination 字段、selection 仅 local（schema 声明 `selectionOwnership` 但 runtime 零引用）；list renderer pagination runtime 落地（支持 `paginationOwnership:'scope'`）但 selection 仅 local。因此非 table 模式下 CRUD 自持 selection（经模板控件写同一 `selectionStatePath`，`$crud` 摘要 / selection-aware `listActions` 因读同一 scope state 而继续生效）。
- **请求下沉不变**：cards/list 模式复用 CRUD 已有的 `filteredRows`（来自 `source`），不引入组件级请求。
- **operation 列不自动 lowering**：cards/list 用 `card`/`item` 模板表达行内容（含 operation 等价物，如模板内 `button`）；table operation 列到 cards/list 的自动等价属 feature 级设计，显式 deferred（见 plan `Deferred But Adjudicated`）。
- 模板内 selection 控件示例：因 `checkbox` renderer 是字段双向绑定（写 boolean 到 `name` 路径，不支持数组隶属切换），且 carrier item 作用域的 `setValue` 写只落在 item 本地 store（不回传 CRUD scope），非 table 模式 selection 经模板内 `button` 调用 CRUD 句柄的 `toggleSelection` capability（`{ action: 'component:toggleSelection', componentId, args: { key: '${$slot.item.id}' } }`）。该 capability 在 CRUD 自身 scope 写 `selectionStatePath` 数组（与 table 模式同一 scope state path）。模板内 selection 显示态（如 button label）应直接读 `selectionStatePath`（store-backed，reactive），而非 `$crud.selectedRowKeys`——后者是只读摘要 overlay，仅对 CRUD 直接子节点 reactive（经 CRUD 重渲染刷新），对经 `helpers.render` 嵌套的 carrier item 节点不保证 reactive（尤其在 React Compiler 自动 memo 下 carrier schema 内容不变不重渲染时）。`$crud` 摘要 / selection-aware `listActions` 仍因读同一 scope state path 而继续生效。

### 4.2 Operation 列继续由用户声明

- 用户在 `columns` 中自行声明 `type: 'operation'` 列。
- 行操作按钮继续写在 `columns[].buttons`。
- 不引入 `rowActions -> operation 列` 的隐式 lowering。

### 4.3 优先支持“简单迁移”，不是“字段原样克隆”

- Flux 正式字段使用 `queryForm`、`toolbar`、`footerToolbar`、`itemKey`、`pageSizeField`、`columnSettings` 等命名。
- 对应 AMIS 的 `filter`、`headerToolbar`、`footerToolbar`、`primaryField`、`perPageField`、`columns-toggler` 能稳定映射过来。
- 迁移示例里允许通过 `migrationHints` 记录原始 AMIS 来源，方便工具链和人工核对，但它不是运行时依赖。

### 4.4 CRUD 对表达式暴露稳定语义字段，不暴露内部重算信号

- CRUD scope / `evaluationBindings` 的目标，是给 schema 表达式提供**稳定语义字段**，而不是泄露 renderer 内部的实现技巧。
- 推荐公开的字段形状是：
  - `query.*`
  - `pagination.currentPage` / `pagination.pageSize`
  - `sort.column` / `sort.direction`
  - `filters.*`
  - `selection`
- 像 `refreshCount` 这类只服务 renderer 内部重算或强制刷新的计数器，不应进入 author-facing contract。
- 一旦内部抖动信号进入 `$crud` 或 `evaluationBindings`，作者就会开始依赖偶然实现，后续 contract 很难收敛。

## 5. 组件边界

`crud` 负责：

- 查询区与列表刷新协作
- 顶部/底部工具栏布局与列表级动作入口
- 列管理、字段选择、列顺序、固定列、响应式展开这类 CRUD authoring 高频能力的统一入口
- 通过 `$crud` / `statusPath` 暴露只读摘要，供内外部消费

`crud` 不负责重新定义：

- 表单验证规则
- 数据请求协议
- dialog/drawer surface 生命周期
- 单元格渲染原语

## 6. 正式 Schema 设计

### 6.1 顶层字段

核心字段：

- `name`
- `statusPath`
- `queryForm`
- `source`
- `loadAction`
- `loadAllData`
- `toolbar`
- `footerToolbar`
- `toolbarLayout`
- `listActions`
- `columns`
- `empty`
- `listMode`（`'table' | 'cards' | 'list'`，缺省 `'table'`；cards/list 模式分别消费 `card`/`item` 模板，见 §4.1.1）
- `card` / `item`（cards/list 模式的行模板 region，`item`/`index` 参数）
- `itemKey`
- `selectionOwnership` / `selectionStatePath`
- `paginationOwnership` / `paginationStatePath`
- `sortOwnership` / `sortStatePath`
- `filterOwnership` / `filterStatePath`
- `selection`
- `pageField` / `pageSizeField`
- `defaultParams`
- `syncLocation`
- `columnSettings`
- `responsive`
- `autoGenerateQueryForm`
- `clientMode`
- `polling`（`{ enabled?: boolean | string; sourceId?: string }`，E1d；`stopWhen` @reserved——停止条件配置在**上游 data-source**，见 §Polling 启停状态发布）
- `filterTogglable`（`boolean | { defaultCollapsed?: boolean; collapsedLabel?: string; expandedLabel?: string }`，E1d）
- `pagination.mode`（`'pages' | 'infinite'`，缺省 `'pages'`，E1d；顶层 `pagination: { mode }` 配置入口）
- `quickSaveAction` / `quickSaveItemAction`
- `migrationHints`
- `onQuerySubmit` / `onQueryReset` / `onRowClick` / `onSelectionChange` / `onRefresh` / `onError`

per-row quick edit 要求用户在 `columns` 中声明一个 `type: 'operation'` 列，其 `buttons` 中包含保存/取消按钮：

```json
{
  "type": "operation",
  "label": "操作",
  "buttons": [
    { "type": "button", "label": "保存", "actionType": "saveQuickEditRow" },
    { "type": "button", "label": "取消", "actionType": "cancelQuickEditRow" }
  ]
}
```

无操作列时自动降级为 per-cell 保存行为（向后兼容）。

其中新增字段的设计语义为：

- `loadAction`: CRUD 自带的数据加载入口。运行时以 CRUD scope 的稳定 bindings 执行。
- `loadAllData`: 仅在 `loadAction` 模式下生效。首次拉全量 rows，后续分页/排序/筛选在前端完成。
- `onError`: `loadAction` 失败时的可选覆盖钩子；缺省行为仍是“保持当前数据 + 默认错误提示”。

### 6.2 列字段

`columns[]` 在 `table` 现有列定义基础上扩展下列迁移关键字段：

- `fixed: 'left' | 'right'`
- `hidden`
- `toggled`
- `align`
- `sortable`
- `searchable: boolean | SchemaInput`
- `filterable: boolean | { options, source, searchable, searchConfig, multiple }`
- `quickEdit: boolean | { mode, body, saveImmediately }`
- `buttons`

这使 Flux `crud` 在设计层可覆盖 AMIS 中最常见的：

- operation 列
- left/right fixed columns
- header quick search / filter
- quick edit
- columns toggler 所需的列显隐基础元数据

### 6.3 工具栏与列表动作建模

Flux 不复制 AMIS 的字符串数组工具栏协议作为正式契约，但要覆盖其能力：

- `listActions`: 列表级动作集合，包括新增、刷新、导出，以及依赖 selection 的批量动作
- `toolbar`: 顶部 region
- `footerToolbar`: 底部 region
- `toolbarLayout`: 对分页、统计、批量操作、每页数量切换等标准块做结构化声明

对迁移工具而言：

- `headerToolbar` -> `toolbar` 和 `listActions`
- `footerToolbar` -> `footerToolbar`
- `columns-toggler` -> `columnSettings`

批量操作不再是单独 canonical 字段：

- 依赖 selection 的操作直接写进 `listActions`
- 是否禁用、显示哪些统计、传哪些 id，统一通过 `$crud.hasSelection`、`$crud.selectedRowKeys`、`$crud.selectionCount` 表达
- `bulkActions` 不再属于支持中的 authoring surface；迁移输入必须先转成 canonical `listActions`
- **分页块 a11y（WCAG 4.1.2，已落地）**：`pagination` block 的 `PaginationPrevious` 在首页时与 `PaginationNext` 对称输出 `aria-disabled="true"`，且 `onClick` 首页边界直接 return（不派发 no-op 翻页）；禁用态仍保留 `pointer-events-none opacity-50` 视觉。

### 6.4 查询区建模

Flux 统一用 `queryForm` 表达 AMIS 的 `filter` / `autoGenerateFilter`：

- 显式查询表单 -> `queryForm.body`
- 自动生成查询区 -> `autoGenerateQueryForm`
- 地址栏同步 -> `syncLocation`（顶层 `CrudSchema.syncLocation`）
- Query 原始类型解析 -> `parsePrimitiveQuery`（仅 `queryForm` 子键 `CrudQueryFormConfig.parsePrimitiveQuery` 声明的 schema-only 遗留声明，无运行时消费，deferred；不是 crud 顶层字段）
- 查询区折叠 -> `filterTogglable`（E1d）

#### `filterTogglable` 字段（E1d）

`filterTogglable` 控制查询区的折叠/展开行为，类型为 `boolean | CrudFilterToggleConfig`：

- `filterTogglable: true` 或 `filterTogglable: { ... }` → 启用折叠态
- `filterTogglable: { defaultCollapsed: true }` → 初次渲染为折叠态
- `collapsedLabel` / `expandedLabel` → 折叠/展开按钮文案，缺省走 i18n（`flux.crud.expandQuery` / `flux.crud.collapseQuery`）

折叠态显示一行摘要（active filter count + 展开按钮）；展开态显示完整 queryForm + submit/reset controls + 折叠按钮。折叠 state 默认 local（`React.useState`），未来按需扩展为 scope-owned。

**勘误（2026-12-19 契约对齐）**：顶层 `syncLocation` 已实现（`use-crud-url-sync.ts` 的 `useUrlFilterSync`，plan 512 L3.5）——需要宿主提供 `env.location`；缺省关闭；开启时挂载恢复一次、变更恒 replace 回写、不订阅 popstate；保留键（page/pageSize/perPage/orderBy/orderDir/tab）不读写；同页多实例键冲突时后到者降级关闭并警告。`queryForm.syncLocation` 子键仍为 schema 声明（`CrudQueryFormConfig`）但无运行时消费（dead subkey），有效配置只读 crud 顶层 `syncLocation`；`parsePrimitiveQuery` 仅在 `CrudQueryFormConfig` 声明，同样是 schema-only dead config（无运行时消费，deferred），不是 crud 顶层字段。

### 6.5 前端一次性加载模式

AMIS 的 `loadDataOnce`、`loadDataOnceFetchOnFilter`、`matchFunc` 在 Flux 里收敛为：

```ts
clientMode: {
  loadDataOnce?: boolean;
  fetchOnFilter?: boolean;
  filterOnAllColumns?: boolean;
  matchFunc?: SchemaValue;
}
```

这比零散顶层字段更容易扩展，也更符合 Flux 复合配置风格。

当前 live runtime 已落地 `loadDataOnce` / `fetchOnFilter` 的第一版语义，但仍未实现 `matchFunc`。`matchFunc` 只有在仓库需要一条明确的“自定义前端记录匹配”契约时才值得收口，例如多字段联合匹配、非默认字符串匹配规则、或业务自定义 record/query 布尔判定。若当前没有这类明确需求，建议继续 deferred，避免在 CRUD 本地过滤之上过早引入更宽的匹配契约。

## 7. 运行期状态归属

- 查询提交状态 -> `queryForm` 内部 `form`
- 列表加载/刷新/错误 -> `source` owner 或 CRUD `loadAction` workflow owner
- 表格分页/排序/筛选/选择/展开 -> 底层 `table`
- table visible-columns / ordered-columns -> 底层 `table` column-settings owner state
- 交互状态所有权总览（table 交互轴 / CRUD 只读聚合 / 列拖拽与行拖拽 / `syncLocation` 层级）见 `docs/references/renderer-interfaces.md` 的 Table / CRUD Interaction-State Ownership 节
- dialog/drawer 开合 -> 对应 surface owner
- quick edit 提交 -> 显式 action 或后续表格编辑 owner
- CRUD 透传给 table 的 `empty` 必须保留 authored React/region 内容；只有调用方自己传入字符串时，live path 才会表现为纯文本空态。
- CRUD 内部 table 已回到标准 renderer 装配路径；CRUD 自己不再手工伪造 table renderer props，也不再从 raw schema 回填 quick-save contract。

当前 live baseline 中，`crud-renderer.tsx` 不再自己维护另一套 query/column-settings bridge 逻辑：

- query submit/reset 继续通过 query-form component handle + owner state path 收口
- table pagination/sort/filter/selection/visible-columns 继续通过内部 `table` 的 scope-owned state path 收口
- CRUD 只把这些 owner 结果聚合成 `$crud` / `statusPath` 只读摘要，而不在 renderer 主体里重新发明第二套交互 state owner
- 当 `columnSettings.toggledColumnsStatePath` / `orderedColumnsStatePath` 指向的 owner 值是显式空数组时，CRUD summary 必须保留这份空结果；它表示当前没有可见列，而不是“未提供 owner state”。

`crud.statusPath` 和 `$crud` 暴露的是只读摘要：

```ts
interface CrudStatusSummary {
  loading: boolean;
  refreshing: boolean;
  itemCount: number;
  total?: number;
  hasSelection: boolean;
  selectionCount: number;
  selectedRowKeys: string[];
  query?: Record<string, unknown>;
  pagination?: { currentPage?: number; pageSize?: number };
  sort?: { column?: string; direction?: 'asc' | 'desc' };
  filters?: Record<string, { filters?: string[]; keyword?: string }>;
  visibleColumnNames?: string[];
  /** 响应式行通道（M3, plan 2026-11-27-mmr-m3）：list/cards carrier 模板经 scope selector 读 `$crud.rows`，carrier 不再 bake items。 */
  rows?: unknown[];
}
```

`visibleColumnNames` 的 live baseline 已接线到与内部 `table` 相同的 `columnSettings.toggledColumnsStatePath` / `orderedColumnsStatePath`，因此 CRUD footer/toolbar/statusPath 读取到的是同一份列可见性 owner 结果，而不是 renderer-local 推测值。

`sort` / `filters` 也与内部 `table` 使用同一份 owner DTO：CRUD 不再为相同 `sortStatePath` / `filterStatePath` 发布另一套兼容 shape。

### B3.1 契约收口（行身份 / 数据收缩钳制 / nullish 归一化 / falsy filter）

> 来源：`docs/plans/2026-06-26-0520-1-b31-table-row-identity-pagination-clamp-sort-selection-plan.md`。下列契约与 live code 一致。

- **T5 render-time 钳制（透传底层 table）**：CRUD 的分页钳制由内部 `table` 在渲染期承担（`currentPage` 钳到 `[1, totalPages]`，totalPages 基于传入 `source` 行数）。CRUD 把 `filteredRows` 作为 `source` 透传给 table，table 据此切片；当删行 / 批量动作使 `source` 收缩到总行数 `< (currentPage-1)*pageSize` 时，table 自动落到末页（非空），CRUD 不卡空页。该钳制是纯渲染期派生，不回写 scope；server-side「钳制后页码进入下次请求」属请求 owner（data-source / action）职责。`$crud.pagination.currentPage` 仍读 scope owner 原值（钳制前的展示结论见 `table/design.md` §7 B3.1）。
- **T27 nullish 归一化契约（已落地，显式化）**：`normalizeCrudSourceValue` 对 source 归一化——`items` / `rows` / `records` / `list` 任一为数组即取用，否则 `[]`（故 `{items:null}` / `{items:undefined}` 得 `[]`，空网格无 toast）；`total` 回退序为 `total` → `count` → `rows.length`（故 `{total:null}` 得 `rows.length`）。空行时 `totalPages = max(1, ceil(0/pageSize)) = 1`，无无限分页循环。
- **F1 falsy-but-present filter 语义（已落地，显式化）**：client-mode（`clientMode.loadDataOnce` / header filter）下，filter 值 `0`（number）被视为**有效 filter**而非「无 filter」丢弃——keep-filter 判定的 `else return true` 分支保留 number `0`，match 阶段 `cell === value` 匹配 `=== 0` 的行。string `"0"`（trim 后 length > 0）同理保留。仅 `null` / `undefined` / 空串 / 空数组被视为「无 filter」。
- **F2 cleared-field query 语义（已落地，显式化）**：两层语义需区分——(1) **client-mode 行匹配**（`applyQueryToRows`）按 F1 判定丢弃 `null`/`undefined`/空串/空数组字段（清空字段不约束 client 结果）；(2) **发布的 query payload**（`onQuerySubmit` 的 `query`）反映 queryForm `getValues()` 经 `toRecord` 归一化的原值——**清空字段不自动省略 key**，而是按其在表单中的清空值（`""`/`null` 等）透传进 `query`。这是默认契约（CRUD 不引入 per-field send-empty 开关）；若后端要求「清空 = 省略 key」，经 `transformOutAction` submit-transformer 或 query-adaptor 在请求层剔除空值（与 Flux「请求下沉」一致，不把请求语义塞进 queryForm）。
- **T3 pageSize 不变量（透传底层 table）**：见 `table/design.md` §7 B3.1——翻页写回始终携带当前 pageSize，CRUD scope pagination 的 pageSize 独立解析、不被默认值覆盖。

### B3.3 裁定（嵌套 crud 状态隔离 / id 唯一性契约）

> 来源：`docs/plans/2026-06-26-0830-1-b33-table-advanced-tree-aggregate-perf-plan.md`。下列裁定与 live code 一致，非叙事。

- **T24 嵌套 crud containment / ID 命名空间隔离（已落地，显式化）**：每个 CRUD 的 owner state 按 id/cid 命名空间隔离——`createCrudOwnerPaths`（`crud-renderer-ownership.ts`）把 query/pagination/sort/filter/selection state 各自落到 `$_crud.${id ?? cid ?? 'crud'}.<slice>` 独立 path。因此多个 CRUD 共存（sibling 或嵌套于 expandable row / dialog / 嵌套 scope）时，刷新/翻页/选择 A 不覆盖 B，B 分页独立——隔离 by construction（不依赖运行时 guard）。B3.3 T24 锚（`crud-b33-nested-isolation.test.tsx`）：(1) `createCrudOwnerPaths` unit——distinct id → distinct paths、same id → 命名空间碰撞；(2) 集成——sibling crud A/B 各自 per-instance `$crud` 摘要，选 A 行 → A `selectionCount=1` 而 B `=0`；翻 A 页 → A `currentPage=2` 而 B `=1`。嵌套 crud-in-expandable-row 复用同一 owner-path 机制。
- **T24 id 冲突防御 guard 裁定（裁定：doc-only non-goal）**：隔离仅在嵌套 CRUD 有 **distinct id/cid** 时成立；两个 CRUD 共享同一 `id`（authoring 失误）会导致 owner-path 命名空间碰撞（状态互相覆盖）。裁定为 **doc-only non-goal**（不实现运行时 guard）：(1) 运行时 id-collision 检测需要在某个中心 registry 跟踪所有活跃 CRUD 的 owner-path（含 mount/unmount/HMR/strict-mode double-mount），跨 ownership 边界且易误报；(2) 本 roadmap 是测试/文档边界债，不引入新的运行时检测层。契约改为**显式文档化「CRUD id 必须在其共享 scope 内唯一」**：作者须为共存 CRUD 提供 distinct `id`（或 `cid` 自动区分），否则状态会别名。这是 authoring 契约，非运行时保证。

`onQuerySubmit` / `onQueryReset` 的 live payload 也已回到支持中的 semantic contract：它们都会发布带 `type`, `query`, `page`, `pageSize`, `pagination` 的语义事件对象，因此 action handlers 可同时读取 `ActionContext.event` 与同形的 `evaluationBindings`。

### 7.2 `loadAction` 的 bindings 边界

- `loadAction` 看到的 bindings 应当是 CRUD workflow 的**稳定查询摘要**，不是 renderer 内部状态机快照。
- 推荐暴露的 bindings 为：
  - `query`
  - `pagination`
  - `sort`
  - `filters`
  - `selection`
- 这些 bindings 的目标，是让一次 dispatch 拿到需要的查询上下文；它们不是新的持久 owner scope，也不替代 `statusPath`。
- 如果只是为了 action/evaluation 暂时暴露一份查询上下文，应优先使用 `evaluationBindings`，而不是为一次 dispatch 额外创建短命 child scope。

#### Polling 启停状态发布（E1d）

`polling.enabled` truthy 时，`useCrudPolling` 在 CRUD mount/effect 阶段经 `componentRegistry.resolve({ componentId: polling.sourceId })` 寻址上游 data-source handle，调用其 `start` capability（data-source renderer 注册的 capability 之一）；CRUD unmount 或 `effectiveEnabled` 转 false 时调用 `cancel` capability。`polling.sourceId` 缺省时回退到 nearest data-source。`interval` / `stopWhen` 由上游 data-source 自身配置，CRUD 不重造请求层——**`CrudPollingConfig.stopWhen` 已移除（@reserved）**：停止条件一律配置在 data-source 上（`stopWhen` 经 `source-compiler.ts` 编译为 `CompiledRuntimeValue<boolean>`，由 data-source 控制器消费，见 `api-data-source-controller-state.ts`），CRUD 侧配置会静默无效（2-1 裁决：移除字段，对齐 calendar @reserved 先例）。`$crud.refreshing`/`statusPath.refreshing` 由 status summary 暴露：loadAction 模式为 `loading && 已有行`（对齐 data-source `isRefreshing` 先例，首载不置 refreshing）；source 模式为 `onRefresh` 派发 in-flight 窗口（2-2）。toolbar polling-toggle block（`toolbarLayout.header/footer` 含 `{ type: 'polling-toggle' }`）暴露 user-controlled override。

#### Infinite scroll 累计合并（E1d）

`pagination.mode: 'infinite'` 时，CRUD 内部 table 的 `pagination.enabled = false`、`pageSize = currentPage * pageSize`（累计行数）。table 底部 sentinel `<div data-slot="crud-infinite-sentinel">` 经 `IntersectionObserver` 触发 next-page：`scope.update(paginationStatePath, { currentPage: currentPage + 1, pageSize })` + `handleRefresh()`。toolbar 的 `pagination` / `switch-per-page` block 在 infinite 模式下不渲染（其他 block 不受影响）。`clientMode.loadDataOnce === true` → sentinel 始终不渲染，状态区显示"已加载全部 N 条"。at-last-page（`currentPage >= Math.ceil(total / pageSize)`）→ sentinel 仍渲染但 onLoadMore no-op，状态区显示"没有更多了"。**状态区 a11y（WCAG 4.1.3，已落地）**：状态文本容器 `data-slot="crud-infinite-status"` 带 `role="status"` + `aria-live="polite"`（对照 mobile `infinite-scroll` 先例），加载中/已加载完毕/加载失败文本变更对读屏用户可见播报。

**loadAction 模式的累计合并（1-2 修复落地）**：`loadAction` + `infinite` 组合下，逐页请求沿用 offset 契约——`currentPage` 递增、`pageSize` 保持基础值，每次响应的 rows 按 **concat 直接拼接**进累计集合（`crud-renderer-load.ts` `onSettle` 中 `page > lastSettledPage` 才 append，reload/查询变更/服务端纠正等非递增场景整页替换；不做 key 去重，offset 分页保证无重复）。累计行数经 table `pageSize = currentPage * pageSize` 增长表达（累计页越多展示越多），sentinel 在末页（at-last-page）或视口填满后自然停止触发。`handleLoadMore` 在该模式下返回 settle 驱动的 thenable（`useCrudLoadAction.loadMore()`），使 `useInfiniteScroll` 的 loading/error 状态与 G5 并发守卫对 loadAction 路径同样生效。

### 7.1 选择字段语义（`CrudSelectionConfig`）

`selection` 配置块在 `keepOnPageChange` / `maxSelectionLength` / `checkableWhen` 上的最终语义如下（crud 透传到底层 `table` 的 `useTableSelection` 真实消费）。`maxKeepSelectionLength` 已从 schema 删除（不采纳）。

- **`keepOnPageChange`**（默认 `false`）— 显式跨页保留控制。
  - `true`：`handleSelectAll(true)` 把当前可见行 **合并** 进已有 selection（保留跨页已选 keys）；`handleSelectAll(false)` 仅 **移除当前可见行** 的 keys（不清空跨页已选）。翻页（pagination）永不触发清空。
  - `false`（缺省）：`handleSelectAll(true)` **替换** 为当前可见行（现行行为）；`handleSelectAll(false)` **清空全部** selection。
  - 与 `autoClearSelectionOnRefresh` 的协同：`autoClearSelectionOnRefresh` 仅作用于 **刷新（refresh）** 路径；翻页（pagination）不受其影响。`keepOnPageChange: true` 是跨页保留的显式声明，覆盖 select-all 的合并/移除语义；它 **不** 覆盖 refresh 的清空判定（refresh 仍按 `autoClearSelectionOnRefresh` 行事）。
- **`maxSelectionLength`**（缺省 `undefined` = 不限）— 当前 selection 总量上限。
  - 达到上限后：未选行 checkbox 进入 `disabled`；`handleSelectRow(rowKey, true)` 被拒绝（no-op，selection 不变）。
  - `handleSelectAll(true)`：按当前可见行顺序追加可勾选行，直到达到上限即 **截断**（不抛错、不补全）。
  - radio 单选模式（`selection.type: 'radio'`）忽略此字段——radio 本质单选，上限无意义。
- **`checkableWhen`**（缺省 `undefined` = 全部可勾选）— 按行可勾选条件，类型为 Flux 表达式字符串（raw expression，**不**包裹 `${}`，如 `"status === 'active'"`；表达式由 table 在行 scope 下延迟求值，schema 编译期不解析，避免在 CRUD scope 缺少 `record` 时出错）。
  - 在行 scope（含 `record` / `index` 绑定）下求值；truthy 行 checkbox 可勾选、falsy 行 checkbox `disabled` 且不可被全选纳入。
  - 表达式求值失败按 Flux 现行 `when` 语义处理：视为 falsy（disabled）。
  - radio 单选模式同样消费 `checkableWhen`（不可勾选行 radio disabled）。
- **`maxKeepSelectionLength`** — **不采纳（删字段）**。仅与 `keepOnPageChange: true` 联用才有意义，超限策略（阻止新选 / LRU / FIFO）属 feature 级设计，超出契约漂移修复范围。如未来需要，应由 E1d 连同 `selectionRetentionStrategy` 一起设计。
- **控制列对齐**：选择列表头（全选 checkbox）与行内选择 cell 水平居中（cell `text-center` + Checkbox/Radio `mx-auto`），宽度固定 40px；序号列（`type:'index'`）表头与 body 均默认居中（显式 `headerAlign` 优先）。契约细节见 `docs/components/table/design.md`。

## 8. AMIS 迁移映射

| AMIS 字段                              | Flux 正式字段                                                                  | 说明                                                                                                                                                                                                                                                          |
| -------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `api`                                  | `loadAction`（首选）/ `source`（降级）                                         | `loadAction` 是 CRUD 自带的 action 入口：翻页/查询/排序/筛选/刷新自动 dispatch，零手工事件接线，响应经 `normalizeCrudSourceValue` 消化并同步 `page`/`total`。`source` 路径保留为降级兼容（消费父级或上游 `data-source` 已准备好的数据）。两条路径并存，不互改 |
| `loadDataOnce`                         | `loadAllData`（`loadAction` 模式）/ `clientMode.loadDataOnce`（`source` 模式） | `loadAllData` 仅在 `loadAction` 模式下生效：首次拉全量 rows，后续分页/排序/筛选在前端完成。`clientMode.loadDataOnce` 仅用于 `source` 模式。两者命名独立、不互改，避免跨路径语义混淆                                                                           |
| `filter`                               | `queryForm`                                                                    | 查询表单统一映射                                                                                                                                                                                                                                              |
| `autoGenerateFilter`                   | `autoGenerateQueryForm`                                                        | 自动生成查询区                                                                                                                                                                                                                                                |
| `headerToolbar`                        | `toolbar`                                                                      | 顶部工具栏 region                                                                                                                                                                                                                                             |
| `footerToolbar`                        | `footerToolbar`                                                                | 底部工具栏 region                                                                                                                                                                                                                                             |
| `bulkActions`                          | `listActions`                                                                  | 批量动作降级为列表级动作中的 selection-aware 普通 action                                                                                                                                                                                                      |
| `primaryField`                         | `itemKey`                                                                      | 行唯一键                                                                                                                                                                                                                                                      |
| `pageField`                            | `pageField`                                                                    | 分页页码参数名                                                                                                                                                                                                                                                |
| `perPageField`                         | `pageSizeField`                                                                | 每页数量参数名                                                                                                                                                                                                                                                |
| `columnsTogglable` / `columns-toggler` | `columnSettings`                                                               | 列选择/列排序入口                                                                                                                                                                                                                                             |
| `keepItemSelectionOnPageChange`        | `selection.keepOnPageChange`                                                   | 跨页保留勾选                                                                                                                                                                                                                                                  |
| `maxItemSelectionLength`               | `selection.maxSelectionLength`                                                 | 选择总量上限（达上限 disabled + select-all 截断）                                                                                                                                                                                                             |
| `maxKeepItemSelectionLength`           | **不采纳（删字段）**                                                           | 超限策略属 feature 设计（LRU/FIFO/block-new），超出漂移修复范围；如需由 E1d 连同 `selectionRetentionStrategy` 重新引入                                                                                                                                        |
| `itemCheckableOn`                      | `selection.checkableWhen`                                                      | 按行可勾选条件（Flux 表达式，falsy → disabled）                                                                                                                                                                                                               |
| `loadDataOnce`                         | `clientMode.loadDataOnce`                                                      | 前端一次性加载                                                                                                                                                                                                                                                |
| `loadDataOnceFetchOnFilter`            | `clientMode.fetchOnFilter`                                                     | 查询后是否重新请求                                                                                                                                                                                                                                            |
| `matchFunc`                            | `clientMode.matchFunc`                                                         | 前端匹配函数                                                                                                                                                                                                                                                  |
| `quickSaveApi`                         | `quickSaveAction`                                                              | 批量 quick edit 保存（per-row save 范式中为降级 fallback，当无 `quickSaveItemAction` 时使用）                                                                                                                                                                 |
| `quickSaveItemApi`                     | `quickSaveItemAction`                                                          | 行级保存入口（per-row save 首选）。配合 `type: 'operation'` 列中的保存按钮使用                                                                                                                                                                                |
| `itemAction`                           | `onRowClick` 或 operation 列按钮                                               | 推荐落到显式 row action                                                                                                                                                                                                                                       |

## 9. 特性对比列表

| 能力                    | AMIS CRUD | Flux 当前运行时                                                                                                                                                                                                                                                                                | Flux 本次契约基线                                   |
| ----------------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| operation 列按钮        | 已支持    | 已支持                                                                                                                                                                                                                                                                                         | 已覆盖                                              |
| 行点击动作              | 已支持    | 已支持                                                                                                                                                                                                                                                                                         | 已覆盖                                              |
| 查询表单                | 已支持    | 已支持基础版（submit/reset 已接入 CRUD query summary）                                                                                                                                                                                                                                         | 已覆盖                                              |
| 自动生成查询区          | 已支持    | 未实现                                                                                                                                                                                                                                                                                         | 已定义                                              |
| 顶部/底部工具栏         | 已支持    | 已支持 header/footer region + 标准 toolbar blocks 基础版                                                                                                                                                                                                                                       | 已覆盖                                              |
| 列表级动作              | 已支持    | 已支持基础版                                                                                                                                                                                                                                                                                   | 已覆盖                                              |
| 批量操作                | 已支持    | 可由 `listActions + $crud selection` 表达                                                                                                                                                                                                                                                      | 已覆盖                                              |
| 列排序                  | 已支持    | table 已有基础 sort state                                                                                                                                                                                                                                                                      | 已覆盖                                              |
| 列头快速搜索            | 已支持    | 已支持基础版：header search input + active-state trigger + clear action                                                                                                                                                                                                                        | 已覆盖基础版                                        |
| 列头快速过滤            | 已支持    | 已支持基础版：header filter menu/state + active-state trigger + clear action                                                                                                                                                                                                                   | 已覆盖基础版                                        |
| 左/右固定列             | 已支持    | 已支持 table/crud live sticky columns 基础版                                                                                                                                                                                                                                                   | 已覆盖                                              |
| 多列时的字段选择        | 已支持    | 已支持基础版（列显隐 + 列顺序调整：上/下移与 `columnSettings.draggable` 列拖拽重排，`overlay: false` inline panel 已落地）                                                                                                                                                                     | 已覆盖基础版                                        |
| 列拖拽排序              | 已支持    | 已支持（`columnSettings.draggable` 接线，拖拽把手 + `orderedColumnsStatePath` 单写通道，缺失 path 时写 local）                                                                                                                                                                                 | 已覆盖                                              |
| 响应式更多列展开        | 已支持    | 已支持基础版：`responsive.mode: 'expand'` 会在低于 `breakpoint` 时把次要列移入 expandable detail row                                                                                                                                                                                           | 已覆盖基础版                                        |
| 服务端分页              | 已支持    | 未实现完整请求 owner baseline；当前支持消费上游 source-result object（如 `{ items, total }`）并通过 `onRefresh -> refreshSource` 回到上游请求 owner；infinite scroll 已实现（E1d，累计合并 + clientMode 协同 + at-last-page no-op），但完整 server-owned 请求+分页+filter pipeline 仍 deferred | 已定义（infinite 已实现，server-owner 仍 deferred） |
| 前端一次性加载分页/过滤 | 已支持    | 已支持基础版：`loadDataOnce` / `fetchOnFilter`                                                                                                                                                                                                                                                 | 已覆盖基础版                                        |
| quick edit              | 已支持    | 已支持 per-row save：行级 `useRowQuickEditDraft` 共享 draft + 操作列保存按钮，覆盖 inline / dialog / custom body。保留 per-cell 降级路径（无操作列时）。visible saving feedback（spinner + saving text）                                                                                       | 已覆盖                                              |
| 动态列                  | 已支持    | 部分可通过 source 注入                                                                                                                                                                                                                                                                         | 已覆盖设计入口                                      |
| 地址栏同步查询参数      | 已支持    | 已实现：顶层 `syncLocation` 经 `useCrudUrlSync`/`useUrlFilterSync` 做 filter↔URL 深链（需宿主 `env.location`，缺省关闭）                                                                                                                                                                       | 已覆盖                                              |

说明：

- “当前运行时”反映仓库当前代码状态。
- “本次契约基线”表示已经进入正式设计和 TypeScript schema，可作为后续实现与迁移工具的依据。
- 当前仍未完成或显式 deferred 的 table-heavy / editing-heavy 能力包括 `columnSettings` 持久化策略扩展（`draggable` 列拖拽重排与 `overlay: false` inline panel 已落地）、`parsePrimitiveQuery`（仅 `queryForm` 子键 `CrudQueryFormConfig` 声明，schema-only，无运行时消费）、richer responsive expansion parity、更丰富的 header search/filter source/search UX、`matchFunc`，以及更完整的 API/request-owned `source` 驱动 CRUD workflow（当前已落地 source-result consumption、upstream refresh cooperation、quickEdit baseline、`clientMode.loadDataOnce` / `fetchOnFilter` 基线、polling orchestration (E1d)、collapsible query region (E1d)、infinite scroll (E1d)），不应误读为已全部落地。

## 10. 迁移策略

建议迁移器遵循下面顺序：

1. 直接保留 `type: 'crud'` 和 `columns`。
2. 将 `api` 转成 `source`。
3. 将 `filter` / `autoGenerateFilter` 转成 `queryForm` / `autoGenerateQueryForm`。
4. 将 `headerToolbar` / `footerToolbar` 转成 `toolbar` / `footerToolbar`，并把动作类块归并到 `listActions`。
5. 将 `primaryField` 转成 `itemKey`。
6. 将 `columns-toggler`、`columnsTogglable` 提炼到 `columnSettings`。
7. 将 `loadDataOnce` 相关字段提炼到 `clientMode`。
8. 将 `quickSaveApi` / `quickSaveItemApi` 转成 action 形式。

## 11. 最小示例

```json
{
  "type": "crud",
  "itemKey": "id",
  "source": "${users}",
  "columns": [
    { "name": "name", "label": "姓名" },
    {
      "type": "operation",
      "label": "操作",
      "buttons": [{ "type": "button", "label": "查看" }]
    }
  ]
}
```

## 12. 关联示例

- `docs/components/crud/example.json`
- `docs/components/crud/migration-example.json`

## 13. 关联文档

- `docs/components/table/design.md`
- `docs/components/form/design.md`
- `docs/components/dialog/design.md`
- `docs/components/data-source/design.md`
- `docs/architecture/action-interaction-state.md`

## 14. 响应式行为

> 来源：`docs/architecture/mobile-responsive-baseline.md`（M0 基线）、mobile-roadmap M4a。
> 裁定（Decision）：小屏行为仅在 `useIsMobile()`（< 768px）为真时生效，**桌面（缺省）行为完全不变**。响应式是内部运行时分支，不新增任何 schema 字段（遵循 baseline §7「不引入 mobileUI 标志位 / 不新建 \*-mobile 组件」）。

### 工具栏简化

| 断点              | 行为                                                                                                                       | 实现                                                                                                                                                                                                  |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| < 768px (mobile)  | `switch-per-page`（每页条数切换）block 隐藏；toolbar layout 由横排 `flex-wrap ... justify-between` 改为纵列堆叠 `flex-col` | `crud-renderer-toolbar.tsx:195` `resolveToolbarBlocks`（live 实现文件，`crud-renderer.tsx` 调用）复用既有 headerBlocks 过滤机制；`crud-renderer-toolbar.tsx` `CrudToolbarBlocks` 消费 `useIsMobile()` |
| ≥ 768px (desktop) | 全部 toolbar block 渲染；横向 `justify-between` 布局                                                                       | 维持现状，无回归                                                                                                                                                                                      |

保留的小屏 block：`listActions`（selection-aware 列表动作）、`statistics`（总数）、`pagination`（上一页/下一页 + 页码指示）、`polling-toggle`。隐藏的低频 block：`switch-per-page`。`bulkActions` 不在 toolbar 协议内（已由 `normalizeToolbarBlocks` 丢弃，归 `listActions`），无单独折叠动作（业务出现高频多选场景时再细化，见 mobile-roadmap Non-Blocking Follow-ups）。

`pagination` block 在小屏保留「上一页 / 当前页 of 总页 / 下一页」的最简形态；当前本就没有页码 jumper，故「页码简化」即保留该最简形态、仅去掉 page-size 切换。infinite 模式的既有 `pagination`/`switch-per-page` 过滤优先级不变，mobile 过滤与之叠加。

### 查询区默认折叠

| 断点              | 行为                                                                                           | 实现                                                                                                                |
| ----------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| < 768px (mobile)  | 即便 schema 配置 `filterTogglable.defaultCollapsed: false`，初次渲染仍强制折叠；用户可手动展开 | `crud-query-region.tsx` `CrudQueryRegion` 接收 `isMobile`，初始 `collapsed = isMobile \|\| config.defaultCollapsed` |
| ≥ 768px (desktop) | 维持 schema 配置（缺省展开）                                                                   | 维持现状，无回归                                                                                                    |

折叠态仍显示 active filter 数量摘要 + 展开按钮（E1d 落地的 collapse UI 不变）；移动端仅改变 **默认** 初值，不改变折叠/展开交互本身。未启用 `filterTogglable` 的查询区不受影响（始终内联，无折叠 UI）。

### DOM marker（供样式 / e2e 程序化断言）

- `.nop-crud` 根在小屏增 `data-responsive="narrow"`（桌面缺省不输出该属性）。
- `[data-slot="<slot>-toolbar-layout"]`（header/footer）在小屏同样增 `data-responsive="narrow"`，class 由 `flex-wrap items-center justify-between` 切到 `flex-col items-stretch`。
- **异步加载就绪 marker（plan 593 C2/C3，已落地）**：CRUD 根在 `loadAction` 生命周期中发布 `data-load-state="idle|loading|ready|error"`（成功 settle 值为 `ready`，与 form 的 `loaded` 有意区分——不要统一）；source 模式把 `sourceRefreshInFlight` 投影到同一属性。底层 table 根同时发布 `data-loading`（presence）+ `aria-busy="true"`；loading 期间空表单行带 `data-loading-placeholder`。契约测试：`packages/flux-renderers-data/src/__tests__/crud-load-state-contract.test.tsx`。下游 E2E 等 `data-load-state="ready"` 或 `"error"`，不等 `networkidle`。

### 触摸适配

- 工具栏切换按钮、分页按钮复用 `@nop-chaos/ui` Button 的既有触摸目标（M2c 已保证 default/lg ≥44px），crud 不重复声明。
- 表格小屏卡片堆叠（`responsive.mode: 'expand'` + `nop-hairline`/`nop-safe-bottom`）由 M1b 在内嵌 table 层落地，crud 仅透传 `responsive`（见 §6.1），不重复实现。

## Enterprise Table Capability Boundary (WI16)

> **WI16 adjudication material / recommendation — subject to human owner gate.** 本节是 CRUD 侧边界裁定材料，不构成产品范围批准，也不新增能力、schema 字段、请求契约或运行时行为。逐能力 live 证据、完整裁定矩阵与未来触发以 `docs/components/table/design.md` §14 为准；本节只写 CRUD 侧边界，不重复 table 矩阵。

- **live、保持不变**：CRUD 的 page/pageSize/total 分页状态、selection 及对底层 table 的 pagination/sort/filter/columnSettings 透传。`keepOnPageChange` 等选择语义见 §7.1（`:365-370`）与决策表（`:34`）。交互状态 owner 仍是 table；CRUD 只是 workflow shell 的 orchestration 与只读 `$crud`/`statusPath` 摘要，不建第二套 table 状态 owner（`docs/references/renderer-interfaces.md:996` Table / CRUD Interaction-State Ownership；§4.1/§4.1.1 `:59-92`）。
- **完整服务端请求 owner 仍 deferred**：完整 server-owned request + pagination + filter pipeline 仍为 `DESIGN-ACK-NOT-IMPL`（`:47`、`:426`）。当前 live baseline 只消费上游 source-result（`{items,total}`）并配合 `onRefresh`/upstream refresh 编排，不是完整 server request-owner 协议。
- **无 cursor schema / 消费契约**：`packages/flux-renderers-data/src/crud-schema.ts` 无 cursor schema 或 query/response 消费契约。上游额外 `nextCursor`/`prevCursor` payload 字段被忽略（fixture `crud-loadaction-ajax.test.tsx:67,71`）；flux 不读取、不承诺它们。服务端游标分页仍为 known limitation，本 WI 不新增字段或行为。
- **无聚合下推、无导出**：table 的 group/aggregate 仅客户端（已加载行集），本 WI 不做 pushdown；导出 Excel/CSV 保持 rejected（`:49`，后台职责），CRUD 不新增导出能力。
- **未来触发**：任何 cursor 或聚合下推都须先修改 CRUD query/data-source 契约（request/response、ownership、生命周期、page/total 语义），并另立 human-approved plan 定义服务端协议、server mock、e2e、错误/空页/末页与一致性语义；在此之前不加占位字段，也不以现有编排冒充已支持。
