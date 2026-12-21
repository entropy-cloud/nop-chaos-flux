# DatePicker 日期时间选择

> INP-18 · 输入 · 平台 W/M · kind input · valueKind scalar/range/array · a11y `combobox + dialog(grid)`
> 继承：BaseProps、FieldProps、InputProps、PopupProps、A11yProps

## 用途

选择日期、时间、日期时间、月、年、区间或多日期。它是唯一的日期时间选择控件；移动端自动切换为滚轮或日历 sheet。它不是日程数据视图（用 `CalendarView`）。

## 值模型

| `selectionMode` | 值                     |
| --------------- | ---------------------- |
| `single`        | `Date \| null`         |
| `range`         | `[Date, Date] \| null` |
| `multiple`      | `Date[]`               |

`mode`（`date`、`time`、`datetime`、`month`、`year`）只决定面板与精度，不改变值类型。`timeZone` 显式传递；仅日期取当地午夜。`normalize`：区间排序、去重、去掉被 `disabledDate` 禁止的值。

## 属性

### 继承

- `FieldProps`、`InputProps`、`PopupProps`。

### 专有

| 属性            | 类型                                                  | 默认                  | 说明                              |
| --------------- | ----------------------------------------------------- | --------------------- | --------------------------------- |
| `mode`          | `'date' \| 'time' \| 'datetime' \| 'month' \| 'year'` | `'date'`              | 面板类型。                        |
| `selectionMode` | `'single' \| 'range' \| 'multiple'`                   | `'single'`            | 值模型判别键。                    |
| `format`        | `string`                                              | 模式决定              | 展示格式（`Intl`/dayjs 风格）。   |
| `valueFormat`   | `'date' \| 'iso' \| 'timestamp'`                      | `'date'`              | 序列化格式；表单值仍是 `Date`。   |
| `timeZone`      | `string`                                              | 平台                  | IANA 时区。                       |
| `min` / `max`   | `Date \| string`                                      | —                     | 可选范围。                        |
| `disabledDate`  | `(date: Date) => boolean`                             | —                     | 禁用日期。                        |
| `disabledTime`  | `(date: Date) => DisabledTime`                        | —                     | 禁用时间。                        |
| `showTime`      | `boolean \| TimeConfig`                               | `mode === 'datetime'` | 时间面板。                        |
| `timeStep`      | `{ hour?: number; minute?: number; second?: number }` | `1`                   | 时间步长。                        |
| `presets`       | `{ label: ReactNode; value: Date \| [Date, Date] }[]` | —                     | 快捷选项（今天、本月、近 7 天）。 |
| `weekStartsOn`  | `0 \| 1`                                              | 地区                  | 周起始。                          |
| `showToday`     | `boolean`                                             | `true`                | 今天按钮。                        |
| `showNow`       | `boolean`                                             | `mode !== 'date'`     | 现在按钮。                        |
| `cellRender`    | `(date, info) => ReactNode`                           | —                     | 自定义单元格（节假日、事件点）。  |
| `panelRender`   | `(panel: ReactNode) => ReactNode`                     | —                     | 面板外壳。                        |
| `dstPolicy`     | `'earlier' \| 'later' \| 'skip'`                      | `'earlier'`           | 夏令时重叠策略。                  |
| `inputReadOnly` | `boolean`                                             | 移动端 `true`         | 禁止手动输入。                    |

## 事件

`onChange(value, context)`、`onOpenChange(open, reason)`、`onPanelChange(mode, value)`、`onCalendarChange(range, info)`。

## 插槽

`prefix`、`suffix`、`clear`、`panel`、`footer`、`cell`、`preset`。

## 状态与变体

`idle`、`focus`、`open`、`filled`、`partial`（区间只选了一端）、`error`、`disabled`、`readOnly`。移动端：`auto` → 日期用日历 sheet，时间用滚轮。

## 键盘与可访问性

- 触发器是 `combobox`；面板是 `dialog` + 日期网格 `grid`。
- 方向键移动日期，PageUp/PageDown 切换月，Home/End 到周首尾，Enter 选择，Esc 关闭并归还焦点。
- 时间面板用 spinbutton 或 listbox；每个数值有标签。
- 区间选择播报“已选开始日期/已选结束日期/已选 n 天”。
- 手动输入解析失败时保留原文并标错。

## 平台适配

- 移动端默认 sheet；日期用日历，时间用滚轮（`Picker` 呈现），不在小屏弹 popover。
- 键盘弹起时面板避让。
- 触控目标 ≥ 44×44。

## 组合与相关控件

- 日程数据 → `CalendarView`。
- 查询区间 → `SearchForm` + `DatePicker(range)`。
- 业务日期 + 时区 → 显式 `timeZone`，不依赖设备时区。

## 反例与边界

- 不用字符串作为表单值；`valueFormat` 只影响序列化。
- 不在不同 mode 下返回不相干结构；`selectionMode` 是唯一判别。
- 不静默把非法日期改成今天。
