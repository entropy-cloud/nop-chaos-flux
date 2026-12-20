# Kanban 看板

> DAT-06 · 数据 · 平台 W/M · kind data · valueKind dataset · a11y `list + drag alternative`
> 继承：BaseProps、DataProps、A11yProps

## 用途

按状态分栏的卡片流：任务、商机、工单、审批、发布。它强调拖拽流转与列容量，不是普通网格。

## 值模型

卡片 `T[]`；列由 `columns` 或 `groupBy` 派生。卡片移动通过 `onCardMove` 上报，不直接修改数据。

## 属性

### 继承

- `DataProps`：`dataSource`、`rowKey`、`loading`、`error`、`permissions`。

### 专有

| 属性            | 类型                                               | 默认       | 说明                                                      |
| --------------- | -------------------------------------------------- | ---------- | --------------------------------------------------------- |
| `columns`       | `KanbanColumn[]`                                   | `*`        | 列定义：`key`、`title`、`limit`、`color`、`collapsible`。 |
| `groupBy`       | `string`                                           | `'status'` | 卡片按此字段分栏。                                        |
| `cardRender`    | `(card, column) => ReactNode`                      | 默认卡片   | 卡片内容。                                                |
| `cardKey`       | `string`                                           | `rowKey`   | 卡片标识。                                                |
| `onCardMove`    | `(card, from, to, index) => void \| Promise<void>` | —          | 移动；异步时乐观更新并回滚。                              |
| `draggable`     | `boolean`                                          | `true`     | 可拖拽。                                                  |
| `allowDrop`     | `(card, toColumn, index) => boolean`               | —          | 允许放置。                                                |
| `onWipExceeded` | `(column, limit) => void`                          | —          | 超过 WIP 限制。                                           |
| `swimlanes`     | `{ key; title; filter }[]`                         | —          | 泳道。                                                    |
| `columnWidth`   | `number`                                           | `280`      | 列宽。                                                    |
| `columnScroll`  | `boolean`                                          | `true`     | 列内滚动。                                                |
| `virtual`       | `boolean`                                          | 大列表自动 | 虚拟化。                                                  |
| `collapsible`   | `boolean`                                          | `false`    | 列可折叠。                                                |
| `onCardClick`   | `(card) => void`                                   | —          | 卡片点击。                                                |
| `onAddCard`     | `(column) => void`                                 | —          | 新增卡片。                                                |
| `cardActions`   | `ActionConfig[] \| ((card) => ActionConfig[])`     | —          | 卡片操作。                                                |

## 事件

`onCardMove`、`onCardClick`、`onAddCard`、`onColumnCollapse`、`onWipExceeded`、`onDragStart`、`onDragEnd`。

## 插槽

`columnHeader`、`card`、`cardActions`、`columnFooter`、`empty`、`loading`、`dragOverlay`。

## 状态与变体

`idle`、`dragging`、`over`、`loading`、`error`、`wipExceeded`、`collapsed`、`swimlane`。

## 键盘与可访问性

- 列是 `list`，卡片是 `listitem` 或按钮；列标题有 heading。
- 拖拽必须有键盘等价：聚焦卡片 → Space 拾起 → ↑↓/←→ 移动 → Enter 放下 → Esc 取消；位置变化 `aria-live` 播报。
- 卡片操作不能只在 hover 显示；触屏常显或滑动。
- WIP 超限用文本提示，不只红色。

## 平台适配

- Mobile：横向分页滚动，一列一屏；长按拾起；边缘自动滚动；纵向滚动列内。
- 触控目标 ≥ 44×44；卡片操作放底部 sheet。
- 手势与页面滚动仲裁。

## 组合与相关控件

- 列表 → `List`。
- 甘特 → `Gantt`。
- 表格 → `Table`。
- 销售漏斗 → `PipelineBoard` 模式。

## 反例与边界

- 不让拖拽成为唯一流转方式；提供菜单“移动到…”。
- 不在拖动时丢失服务端排序。
- 不忽略 WIP 限制而不提示。
