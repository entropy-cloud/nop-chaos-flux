# CalendarView 日程日历

> DAT-05 · 数据 · 平台 W/M · kind data · valueKind dataset · a11y `grid + agenda list`
> 继承：BaseProps、DataProps、PermissionProps、A11yProps

## 用途

按时间展示与操作事件：排班、会议、工单、维护窗口、交易日。它不是日期选择器（`DatePicker`）。

## 值模型

`Event[]`：

```ts
interface Event {
  id: string;
  title: string;
  start: Date;
  end: Date;
  allDay?: boolean;
  resourceId?: string;
  color?: string;
  status?: string;
  raw?: unknown;
}
```

## 属性

### 继承

- `DataProps`：`dataSource`、`loading`、`error`、`permissions`。

### 专有

| 属性            | 类型                                               | 默认           | 说明                     |
| --------------- | -------------------------------------------------- | -------------- | ------------------------ |
| `view`          | `'month' \| 'week' \| 'day' \| 'agenda'`           | `'month'`      | 视图。                   |
| `date`          | `Date`                                             | 今天           | 当前日期。               |
| `onDateChange`  | `(date: Date) => void`                             | —              | 日期变化。               |
| `events`        | `Event[]`                                          | `[]`           | 事件。                   |
| `eventRender`   | `(event) => ReactNode`                             | 标题           | 事件渲染。               |
| `onEventClick`  | `(event, event) => void`                           | —              | 点击事件。               |
| `onEventDrop`   | `(event, start, end, allDay) => void`              | —              | 拖拽改期。               |
| `onEventResize` | `(event, start, end) => void`                      | —              | 调整时长。               |
| `selectable`    | `boolean`                                          | `true`         | 区间选择。               |
| `onSelectRange` | `(start, end) => void`                             | —              | 选择区间。               |
| `draggable`     | `boolean`                                          | `false`        | 事件可拖。               |
| `resizable`     | `boolean`                                          | `false`        | 事件可调整。             |
| `resources`     | `Resource[]`                                       | `[]`           | 资源（人、房间、设备）。 |
| `resourceField` | `string`                                           | `'resourceId'` | 资源字段。               |
| `timeZone`      | `string`                                           | 平台           | IANA 时区。              |
| `weekStartsOn`  | `0 \| 1`                                           | 地区           | 周起始。                 |
| `min` / `max`   | `Date`                                             | —              | 可显示范围。             |
| `businessHours` | `{ days: number[]; start: string; end: string }[]` | —              | 工作时间。               |
| `slotDuration`  | `string`                                           | `'00:30'`      | 时间粒度。               |
| `slotHeight`    | `number`                                           | `24`           | 每格高度。               |
| `showWeekends`  | `boolean`                                          | `true`         | 显示周末。               |
| `headerToolbar` | `HeaderToolbar`                                    | 默认           | 导航/视图切换。          |
| `height`        | `number \| string`                                 | 自适应         | 高度。                   |
| `scrollToTime`  | `string`                                           | 当前时间       | 初始滚动时间。           |
| `allDaySlot`    | `boolean`                                          | `true`         | 全天行。                 |

## 事件

`onDateChange`、`onViewChange`、`onEventClick`、`onEventDrop`、`onEventResize`、`onSelectRange`、`onRangeChange`。

## 插槽

`header`、`event`、`dayCell`、`timeCell`、`resourceHeader`、`agendaItem`、`empty`、`loading`。

## 状态与变体

`month`、`week`、`day`、`agenda`、`resource`、`editable`、`loading`、`error`。

## 键盘与可访问性

- 网格语义：日期单元格是 `gridcell`，有完整日期标签；事件是可聚焦按钮，有标题、时间、资源。
- 方向键在日期间移动，PageUp/PageDown 换月，Enter 选择，N 新建（可选）。
- 必须有议程/列表等价视图；颜色不是唯一状态。
- 拖拽改期必须有键盘等价（选中事件 → 移动日期 → 确认）与播报。
- 时区明确显示，跨时区事件不歧义。

## 平台适配

- Mobile：默认 `agenda` 或 `day`，左右滑动切换周期；月视图事件点 + 列表。
- 触控目标 ≥ 44×44；拖拽长按拾起，边缘自动滚动。
- 横屏显示资源视图。

## 组合与相关控件

- 日期选择 → `DatePicker`。
- 排班表 → `Table` 或 `Gantt`。
- 工单 → `ApprovalFlow` + `CalendarView`。

## 反例与边界

- 不用日历视图做日期输入。
- 不隐藏时区。
- 不让拖拽成为唯一改期方式。
