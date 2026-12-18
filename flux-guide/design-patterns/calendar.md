# Calendar 日历（`calendar`）

> 支持月/周/日视图、资源分组折叠、拖拽事件编辑、拖拽创建、时区选择、打印与图片导出。

## 最小示例

```json
{
  "type": "calendar",
  "view": "month",
  "events": [
    {
      "id": "1",
      "title": "项目评审",
      "start": "2026-07-22T09:00",
      "end": "2026-07-22T11:00",
      "type": "meeting",
      "status": "confirmed"
    },
    {
      "id": "2",
      "title": "提交周报",
      "start": "2026-07-24T17:00",
      "end": "2026-07-24T18:00",
      "type": "deadline"
    }
  ],
  "firstDayOfWeek": 1,
  "showWeekends": true,
  "locale": "zh-CN"
}
```

> 事件 `status`：`scheduled | confirmed | cancelled`；`color` 可自定义事件颜色；
> `resourceId` 关联资源。

## 周视图

```json
{
  "type": "calendar",
  "view": "week",
  "date": "2026-07-22",
  "events": [
    { "id": "e1", "title": "站会", "start": "2026-07-22T09:30", "end": "2026-07-22T10:00" },
    { "id": "e2", "title": "需求评审", "start": "2026-07-22T14:00", "end": "2026-07-22T16:00" }
  ],
  "maxConcurrent": 4
}
```

## 资源分组视图

```json
{
  "type": "calendar",
  "view": "day",
  "date": "2026-07-22",
  "events": [
    {
      "id": "e1",
      "title": "面试",
      "start": "2026-07-22T10:00",
      "end": "2026-07-22T11:00",
      "resourceId": "room-a"
    },
    {
      "id": "e2",
      "title": "会议",
      "start": "2026-07-22T10:00",
      "end": "2026-07-22T11:00",
      "resourceId": "room-b"
    }
  ],
  "resources": [
    {
      "id": "room-group",
      "title": "会议室",
      "type": "group",
      "open": true,
      "resources": [
        { "id": "room-a", "title": "会议室 A", "type": "room" },
        { "id": "room-b", "title": "会议室 B", "type": "room" }
      ]
    }
  ]
}
```

> 资源用 `title`（`text` 已废弃）。`resources[].resources` 嵌套子资源，`open` 控制
> 分组初始折叠。

## 自定义事件模板

```json
{
  "type": "calendar",
  "view": "month",
  "events": [],
  "eventTemplate": [
    { "type": "text", "text": "${event.title}", "className": "font-medium" },
    { "type": "text", "text": "${event.start}", "className": "text-xs text-gray-500" }
  ]
}
```

## Props

| 属性                              | 类型                                  | 默认值               | 说明                                                   |
| --------------------------------- | ------------------------------------- | -------------------- | ------------------------------------------------------ |
| `view`                            | `'month' \| 'week' \| 'day'`          | `'month'`            | 视图模式                                               |
| `date`                            | `string` (ISO)                        | 今天                 | 当前日期                                               |
| `events`                          | `CalendarEvent[]`                     | -                    | 事件数组（`status`/`color`/`resourceId`）              |
| `resources`                       | `CalendarResource[]`                  | -                    | 资源列表（`resources[]` 嵌套 + `open`）                |
| `firstDayOfWeek`                  | `0 \| 1`                              | `0`                  | 每周第一天（0=周日 1=周一）                            |
| `monthShape`                      | `'resource' \| 'grid' \| 'week-grid'` | `'resource'`         | 月视图形态                                             |
| `showWeekends`                    | `boolean`                             | `true`               | 显示周末                                               |
| `maxConcurrent`                   | `number`                              | `4`                  | 事件重叠最大行数                                       |
| `confirmOnDrop`                   | `boolean`                             | `false`              | 拖拽换位前弹确认对话框（确认后才派发 `onEventChange`） |
| `showCrossDayLines`               | `boolean`                             | `true`               | 显示跨日线                                             |
| `timezoneSelector`                | `boolean`                             | -                    | 显示时区选择器（保留）                                 |
| `batchScheduling`                 | `boolean`                             | -                    | 批量排期（保留）                                       |
| `locale`                          | `string`                              | `navigator.language` | 区域语言                                               |
| `viewOwnership` / `dateOwnership` | `'local' \| 'controlled' \| 'scope'`  | `'local'`            | 视图/日期所有权                                        |
| `viewStatePath` / `dateStatePath` | `string`                              | -                    | scope 模式下视图/日期的存储路径                        |
| `statusPath`                      | `string`                              | -                    | 业务状态字段路径（已注册，未接线）                     |
| `headerClassName`                 | `string`                              | -                    | 头部类名                                               |
| `eventClassName`                  | `string`                              | -                    | 事件类名                                               |
| `emptyClassName`                  | `string`                              | -                    | 空状态类名                                             |

通用属性见 `../README.md#5-跨组件共性`。

## 插槽

| 插槽            | 说明             |
| --------------- | ---------------- |
| `body`          | 覆盖默认整体布局 |
| `eventTemplate` | 自定义事件渲染   |
| `loading`       | 加载中           |
| `empty`         | 空状态           |

## 事件

| 事件                    | payload                                                          | 说明                                                                     |
| ----------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `onEventClick`          | `{ event, resource?, date }`                                     | 事件点击                                                                 |
| `onDateChange`          | `{ date, view }`（date 为 ISO 字符串）                           | 当前日期变化                                                             |
| `onDateSelect`          | `{ date, inMonth }`                                              | 月网格中的日期格点击                                                     |
| `onViewChange`          | `{ view, date }`                                                 | 视图切换                                                                 |
| `onEventChange`         | `{ eventId, fromResource, toResource, fromDate, toDate, event }` | 拖拽换位提交；**受控事件**：未配置本事件时拖拽不落位（console 警告一次） |
| `onEventCreate`         | `{ event }`（拖拽创建的新事件对象）                              | 拖拽创建新事件（创建通道唯一入口）                                       |
| `loadAction`            | -                                                                | 数据加载钩子（fire-and-forget；失败进入错误提示，不炸画布）              |
| `onGroupToggle`         | 保留，未接线                                                     | -                                                                        |
| `onImportError`         | 保留，未接线                                                     | -                                                                        |
| `onBatchSchedule`       | 保留，未接线                                                     | -                                                                        |
| `onImport`              | 保留，未接线                                                     | -                                                                        |
| `onTimezoneChange`      | 保留，未接线                                                     | -                                                                        |
| `onMount` / `onUnmount` | -                                                                | 挂载完成 / 卸载前                                                        |

## Reactions

`print` / `exportPNG`（经组件句柄 invoke 路径派发，可用）；`importICal` /
`exportToICal`（已声明预留，暂未接实现）。

## 组件方法（`component:<id>`）

| 方法                                        | 说明       |
| ------------------------------------------- | ---------- |
| `goNext()`                                  | 下一周期   |
| `goPrev()`                                  | 上一周期   |
| `goToday()`                                 | 回到今天   |
| `setView(view)`                             | 切换视图   |
| `scrollToDate(date)`                        | 滚动到日期 |
| `exportToPNG(element?, fileName?, signal?)` | 导出为图片 |
| `exportToPrint()`                           | 打印       |

## 进阶

- 事件是受控数据：拖拽换位/键盘移动都只派发 `onEventChange`，宿主改 `events` prop 后
  才真正落位；`confirmOnDrop: true` 时先弹确认对话框。
- 拖拽创建（空白格拖出时间片）统一走 `onEventCreate`，宿主把新事件并入 `events`。
- 视图/日期可用 `viewOwnership`/`dateOwnership` 交由宿主受控或写入 scope 路径，实现
  多组件联动的当前日期。
