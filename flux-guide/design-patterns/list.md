# List 列表（`list`）

> `list` 按行渲染自定义模板的集合容器，适合卡片流/非结构化行展示；结构化多列数据用 `table`，卡片网格用 `cards`（见 `cards.md`）。数据字段是 `items`（**没有** `source`），行模板是 `item` region。

> 源码：`packages/flux-renderers-data/src/list-renderer.tsx` · 契约：`packages/flux-renderers-data/src/list-renderer-definition.ts`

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
      "type": "list",
      "items": "${users}",
      "item": [{ "type": "text", "text": "${$slot.item.name} - ${$slot.item.email}" }],
    },
  ],
}
```

`item` region 运行在每行的 item scope：`${item.xxx}` / `${index}` 是顶层 scope 键可裸读，`$slot.item` / `$slot.index` 显式取行上下文。

## Props

通用属性见 `../README.md#5-跨组件共性`。

| 属性                  | 类型                                 | 默认值  | 说明                                                                                                                                                                                     |
| --------------------- | ------------------------------------ | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `items`               | `SchemaValue`                        |         | 集合数据（表达式绑定，上游 data-source/scope 准备）                                                                                                                                      |
| `item`                | `SchemaInput`                        |         | 每行模板（region，参数 `item`/`index`）                                                                                                                                                  |
| `empty`               | `SchemaInput \| string`              |         | 空态（value-or-region）                                                                                                                                                                  |
| `selectionMode`       | `'none' \| 'single' \| 'multiple'`   | `none`  | 行选择；选择状态为本地受控 state（`single` 互斥，`multiple` 累积）                                                                                                                       |
| `keyField`            | `string`                             | `id`    | 稳定行键字段（选择与 React key；缺字段回退行下标）                                                                                                                                       |
| `optionRow`           | `object`                             |         | 选中值绑定 + 状态 marker 输出，见下节                                                                                                                                                    |
| `pagination`          | `object`                             | 不启用  | `{ enabled, mode: 'page'\|'infinite'(默认 'page'), pageSize(10), pageSizeOptions([10,20,50,100]), currentPage, total(默认 items.length), hasMore, showSizeChanger }`；`enabled` 是开启门 |
| `paginationOwnership` | `'local' \| 'controlled' \| 'scope'` | `local` | 分页交互状态归属：`local` 组件自持；`controlled` 纯视图（读 `pagination.currentPage`）；`scope` 读写 `paginationStatePath`                                                               |
| `paginationStatePath` | `string`                             |         | `scope` 所有权下持有 `{ currentPage, pageSize }`；路径缺失降级 + dev warn                                                                                                                |
| `pageSizeStatePath`   | `string`                             |         | `scope` 所有权下 pageSize 的独立路径（可选）                                                                                                                                             |
| `reorderable`         | `boolean`                            | `false` | 拖拽重排开关；门控：稳定显式 key + 非分页 + 非窗口化，违反即整体禁用 + dev warn                                                                                                          |

## 事件

payload 以 `evaluationBindings` 暴露给 action args（payload 键可裸读）；`onItemClick`/`onReorder` 的 dispatch scope 同时是行/item 作用域。

| 事件                | payload                                                                 | 说明                                                                          |
| ------------------- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `onItemClick`       | `{ type:'list:item-click', item, index, key }`                          | 点击行                                                                        |
| `onSelectionChange` | `{ type:'list:selection-change', selectedKeys, selectionMode }`         | 本地选择集变化                                                                |
| `onReorder`         | `{ type:'list:reorder', items, keys }`                                  | 拖拽/键盘重排落定后；宿主负责把 `items` 写回 scope                            |
| `onPageChange`      | `{ type:'list:page-change', currentPage, pageSize, totalPages, total }` | 解析后的当前页变化（`gotoPage` 或无限加载）；纯被动读 scope/controlled 不派发 |
| `onLoadMore`        | `{ type:'list:load-more', currentPage, pageSize, total }`               | 无限模式底部哨兵相交                                                          |

## 插槽

| 插槽    | 作用域参数（`$slot.xxx`） | 说明                  |
| ------- | ------------------------- | --------------------- |
| `item`  | `item`, `index`           | 每行模板              |
| `empty` |                           | 空态（valueFallback） |

## 组件方法

| `component:<id>` | 参数       | 返回                                           | 说明                                                        |
| ---------------- | ---------- | ---------------------------------------------- | ----------------------------------------------------------- |
| `gotoPage`       | `{ page }` | `{ currentPage, pageSize, totalPages, total }` | 钳位并应用新页码（local/scope 所有权；controlled 下 no-op） |
| `getPagination`  |            | `{ currentPage, pageSize, totalPages, total }` | 当前分页快照                                                |

## 分页与无限滚动

`list` **从不自己发请求**：翻页/加载更多只派发事件，数据经 动作 → data-source → scope `items` 流回（request-sink 模式）。

```jsonc
{
  "type": "list",
  "items": "${users}",
  "pagination": { "enabled": true, "mode": "page", "pageSize": 10 },
  "item": [{ "type": "text", "text": "${$slot.item.name}" }],
}
```

`mode: 'page'` 对 `items` 客户端切片；`mode: 'infinite'` 累积渲染并由底部哨兵派发 `onLoadMore`，宿主在动作里取下一页并把数据并回 scope 的 `items`（`hasMore` 为 false 或行集为空时哨兵停用）。无限模式行数超过 150（内部阈值）自动启用窗口化虚拟渲染（无需配置；页模式不虚拟化）。

## 选择模式与选中态

```jsonc
{
  "type": "list",
  "items": "${users}",
  "selectionMode": "multiple",
  "keyField": "id",
  "onSelectionChange": {
    "action": "showToast",
    "args": { "message": "已选 ${selectedKeys.length} 项" },
  },
  "item": [{ "type": "text", "text": "${$slot.item.name}" }],
}
```

### 选中态 schema 表达（optionRow）

`optionRow` 提供选中值绑定 + 标准 marker 输出（`data-option-row` / `data-state` / `data-selected` / `aria-selected`），替代 visible 双渲染或 CSS hover 模拟：

```jsonc
{
  "type": "list",
  "items": "${rows}",
  "keyField": "id",
  "optionRow": {
    "value": "${activeId}",
    "valueField": "id",
    "selectedClass": "my-row-on",
  },
  "item": [{ "type": "text", "text": "${$slot.item.name}" }],
}
```

- `value`：选中值绑定（owner scope 表达式，数组 = 命中任意一项）；求值失败/为空兜底为无选中态。
- `valueField`：比对的 item 字段，默认 `keyField`；`selectedClass`：选中行追加的 schema 类。
- 未声明 `value` 时选中态复用 `selectionMode` 内部选择集；同时声明时绑定独占视觉标记（dev warn），`onSelectionChange` 照常派发。
- host CSS 经 `[data-option-row][data-state~='selected']` 消费；hover 走 `[data-option-row]:hover` 且被 `@media (hover: hover)` 门控（触摸端 no-op）。

## list vs table 选型

| 特性     | list                               | table                             |
| -------- | ---------------------------------- | --------------------------------- |
| 渲染方式 | 自定义行模板（`item` region）      | 按列渲染（`columns`）             |
| 数据字段 | `items`                            | `source`                          |
| 选择     | `selectionMode`（本地受控）        | `rowSelection`（可 scope 持久化） |
| 分页     | `pagination`（事件驱动，宿主取数） | 内建分页栏 + 客户端切片           |
| 适用场景 | 卡片流、移动端行展示、非结构化行   | 结构化多列数据                    |
