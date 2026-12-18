# Kanban 看板（`kanban`）

> 拖拽式看板：列管理、卡片/列拖拽、键盘重排、过滤、WIP 限制与折叠状态持久化。

> 源码：`packages/flux-renderers-scheduling/src/kanban/kanban-board.tsx` · 契约：`packages/flux-renderers-scheduling/src/definitions/kanban.ts`

## 最小示例

```json
{
  "type": "kanban",
  "data": {
    "col-1": {
      "id": "col-1",
      "type": "column",
      "children": ["card-1", "card-2"],
      "data": { "title": "待办", "cardLimit": 10 }
    },
    "col-2": {
      "id": "col-2",
      "type": "column",
      "children": ["card-3"],
      "data": { "title": "进行中", "cardLimit": 5, "wipStrict": true }
    },
    "col-3": { "id": "col-3", "type": "column", "children": [], "data": { "title": "已完成" } },
    "card-1": {
      "id": "card-1",
      "type": "card",
      "parentId": "col-1",
      "children": [],
      "data": { "title": "设计评审", "points": 3 },
      "meta": { "tags": [{ "id": "design", "text": "设计" }] }
    },
    "card-2": {
      "id": "card-2",
      "type": "card",
      "parentId": "col-1",
      "children": [],
      "data": { "title": "技术预研", "points": 5 },
      "meta": { "tags": [{ "id": "dev", "text": "研发" }] }
    },
    "card-3": {
      "id": "card-3",
      "type": "card",
      "parentId": "col-2",
      "children": [],
      "data": { "title": "实现登录页", "points": 8 },
      "meta": { "tags": [{ "id": "dev", "text": "研发" }] }
    }
  },
  "columnsConfig": {
    "col-1": { "id": "col-1", "collapsed": false },
    "col-2": { "id": "col-2", "collapsed": false }
  },
  "draggable": true,
  "columnWidth": 280
}
```

> `data` 是 `id → BoardItem` 的扁平图结构（`type: root | column | card | divider`，
> `children` 为子 id 数组）。列标题与 WIP（`data.cardLimit`/`data.wipStrict`）取列节点
> `data`；卡片标题读 `title`/`data.title`，描述读 `content`/`data.description`，颜色、
> 标签、成员读 `meta.color`/`meta.tags`（`{ id, text, color? }[]`）/`meta.members`。
> `columnsConfig` 仅在 `collapsedOwnership: 'controlled'` 时消费 `collapsed`，其余字段
> 运行时不读取。

## 过滤卡片

```json
{
  "type": "kanban",
  "data": {
    "col-1": { "type": "column", "children": ["card-1"], "data": { "title": "任务" } },
    "card-1": {
      "type": "card",
      "parentId": "col-1",
      "children": [],
      "data": { "title": "Task" },
      "meta": { "tags": [{ "id": "urgent", "text": "紧急" }] }
    }
  },
  "filterText": "${searchKeyword}",
  "filterCard": "${card.title}",
  "filterTags": ["urgent"]
}
```

> `filterTags` 是标签 **id** 数组，作为初始选中集（匹配 `meta.tags[].id`）。
> `filterCard` 是**表达式**（作用域 `{ card, text }`，`card` 为 BoardItem 节点），如
> `"${card.title}"` 或 `"${card.data.title}"`——注意它不是属性路径字符串；仅当过滤文本
> 非空时生效，声明后接管默认的 title/description 文本匹配。

## 列头聚合（columnAggregate）

一条板级声明，每列在默认列头内嵌各自的聚合值（`data-slot="kanban-column-aggregate"`，
如 `sum: 30`）：

```json
{
  "type": "kanban",
  "columnAggregate": { "fn": "sum", "field": "points", "label": "分数" },
  "data": {}
}
```

- `fn`：`sum | avg | min | max | count`；`count` 忽略 `field`，恒等于卡片数（空列为 `0`）
- `field`：卡片 `data` 中的数值字段；sum/avg/min/max 聚合时跳过缺失/非数值，全部无效时
  显示 `-`（开发态一次性 dev warn），不抛错
- `label`：列头文案，缺省用 `fn` 词元；`avg` 保留两位小数
- 聚合与列头计数徽章同源（当前过滤可见卡片集），过滤联动一致
- 声明 `columnHeader` region 时整头被 region 接管，聚合不再渲染

## 状态所有权

```json
{
  "type": "kanban",
  "data": {},
  "columnsConfig": {},
  "collapsedOwnership": "scope",
  "collapsedStatePath": "kanban.collapsed",
  "boardOwnership": "scope",
  "boardStatePath": "kanban.board"
}
```

- `collapsedOwnership`：`'local' | 'controlled' | 'scope'`，列折叠状态所有权；
  scope 模式存入 `collapsedStatePath`
- `boardOwnership` / `boardStatePath`：整板数据所有权；controlled 模式 mutation 被丢弃
  （不派发事件、返回失败），需宿主经 `data` prop 驱动
- `statusPath`：业务状态字段路径（已注册，未接线）

## Props

| 属性                    | 类型                                                   | 默认值    | 说明                                                                                                  |
| ----------------------- | ------------------------------------------------------ | --------- | ----------------------------------------------------------------------------------------------------- |
| `data`                  | `Record<string, BoardItem>`                            | -         | 看板数据（root/column/card/divider 图结构，见最小示例注）                                             |
| `configMap`             | `Record<string, { render, isDraggable?, className? }>` | -         | 按卡片类型（`data.type`）的渲染配置，优先于 `cardTemplate` 插槽                                       |
| `columnsConfig`         | `Record<string, KanbanColumnConfig>`                   | -         | 列配置（仅 controlled 模式 `collapsed` 生效）                                                         |
| `filterText`            | `string`                                               | -         | 过滤文本初始值（缺省匹配卡片 title/description）                                                      |
| `filterCard`            | 表达式（作用域 `{card, text}`）                        | -         | 接管文本过滤判定（见过滤节）                                                                          |
| `filterTags`            | `string[]`                                             | -         | 标签 id 数组（初始选中集）                                                                            |
| `columnWidth`           | `number \| 'auto' \| 'equal'`                          | `280`     | 列宽（auto 模式缺省 280，可拖拽调宽）                                                                 |
| `columnDraggable`       | `boolean`                                              | `true`    | 列可拖拽重排                                                                                          |
| `draggable`             | `boolean`                                              | `true`    | 卡片可拖拽                                                                                            |
| `keyboardReorder`       | `boolean \| { enabled?, keys?: { prev?, next? } }`     | -         | 键盘移动卡片；缺省=跟随 `draggable`，`true` 与拖拽解耦，`false` 强制关闭；object 形式可自定义按键组合 |
| `wipStrict`             | `boolean`                                              | -         | 全局 WIP 严格模式（超限列禁入新卡；列级 `data.wipStrict` 可覆盖）                                     |
| `columnAggregate`       | `{ fn, field?, label? }`                               | -         | 列头聚合（见上节）                                                                                    |
| `collapsedOwnership`    | `'local' \| 'controlled' \| 'scope'`                   | `'local'` | 折叠状态所有权                                                                                        |
| `collapsedStatePath`    | `string`                                               | -         | scope 模式折叠状态存储路径                                                                            |
| `boardOwnership`        | `'local' \| 'controlled' \| 'scope'`                   | `'local'` | 整板数据所有权                                                                                        |
| `boardStatePath`        | `string`                                               | -         | scope 模式整板数据存储路径                                                                            |
| `statusPath`            | `string`                                               | -         | 业务状态字段路径（已注册，未接线）                                                                    |
| `columnHeaderClassName` | `string`                                               | -         | 列头类名                                                                                              |
| `cardClassName`         | `string`                                               | -         | 卡片类名                                                                                              |
| `columnFooterClassName` | `string`                                               | -         | 列底部类名                                                                                            |

通用属性见 `../README.md#5-跨组件共性`。

## 插槽

| 插槽                  | 作用域参数                | 说明                       |
| --------------------- | ------------------------- | -------------------------- |
| `columnHeader`        | -                         | 列头整头接管（聚合不渲染） |
| `columnHeaderToolbar` | -                         | 列头工具栏                 |
| `cardTemplate`        | `card`、`column`、`index` | 卡片模板自定义渲染         |
| `columnFooter`        | -                         | 列底部区域                 |
| `empty`               | -                         | 空状态                     |
| `loading`             | -                         | 加载中                     |

## 事件

| 事件                    | payload                                                          | 说明                          |
| ----------------------- | ---------------------------------------------------------------- | ----------------------------- |
| `onCardMove`            | `{ cardId, fromColumnId, toColumnId, fromIndex, toIndex, card }` | 卡片拖拽/键盘移动             |
| `onCardClick`           | `{ cardId, columnId, index, card }`                              | 卡片点击                      |
| `onCardAdd`             | `{ cardId, columnId, index, card }`                              | 添加卡片（controlled 不派发） |
| `onCardRemove`          | `{ cardId, columnId, index, card }`                              | 删除卡片（controlled 不派发） |
| `onColumnReorder`       | `{ columnId, fromIndex, toIndex }`                               | 列重排（拖拽或键盘方向键）    |
| `onColumnClick`         | `{ columnId }`                                                   | 列头点击                      |
| `onColumnAdd`           | `{ columnId, index }`                                            | 新建列（controlled 不派发）   |
| `onMount` / `onUnmount` | -                                                                | 挂载完成 / 卸载前             |

## 组件方法（`component:<id>`）

| 方法             | 参数                                       | 说明                                             |
| ---------------- | ------------------------------------------ | ------------------------------------------------ |
| `scrollToCard`   | `{ cardId }`                               | 滚动看板使目标卡片可见                           |
| `scrollToColumn` | `{ columnId }`                             | 滚动看板使目标列可见                             |
| `addCard`        | `{ columnId, card, options?: { index? } }` | 向目标列插入卡片（可指定位置）                   |
| `removeCard`     | `{ cardId }`                               | 删除目标卡片                                     |
| `moveCard`       | `{ cardId, toColumnId, toIndex }`          | 移动卡片到目标列指定数据位（目标列缺失返回失败） |
| `collapseColumn` | `{ columnId, collapsed }`                  | 折叠/展开目标列（controlled 折叠返回失败）       |
| `getData`        | -                                          | 返回当前整板数据快照                             |

## 进阶

- handle 驱动与 UI 驱动共用同一条 mutation 通道（undo + 事件 + 活动日志）；
  controlled 模式下 mutation 被丢弃并显式报失败，事件不派发。
- WIP：`cardLimit` 在列 `data` 中声明；`wipStrict`（板级或列级）开启后超限列禁入新卡。
