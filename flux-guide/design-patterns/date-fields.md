# 日期时间字段族

> Flux 提供七种日期时间相关字段，共享 `BoundFieldSchemaBase` 基础属性（见 [`../README.md#5-跨组件共性`](../README.md#5-跨组件共性)）。实现集中在 `packages/flux-renderers-form/src/renderers/`，共享月历/格式化工具在 `packages/flux-renderers-form/src/renderers/date/`。

---

## 字段选型

| 字段             | 选择内容    | 交互形态                                                                    | 值格式（默认 `valueFormat`）          |
| ---------------- | ----------- | --------------------------------------------------------------------------- | ------------------------------------- |
| `input-date`     | 日期        | **popover 月历网格**（trigger 按钮 + 点选 + 清除）                          | `YYYY-MM-DD`                          |
| `input-datetime` | 日期 + 时间 | popover 月历网格 + 时间编辑（默认数字框，`steppers` 时 ±步进器）            | `YYYY-MM-DD HH:mm`                    |
| `input-time`     | 时间        | 原生 `<input type="time">`；`steppers: true` 时切换为 ±小时/±分钟循环步进器 | `HH:mm`                               |
| `input-month`    | 年月        | 原生 `<input type="month">`                                                 | `YYYY-MM`                             |
| `input-quarter`  | 季度        | 年份输入框 + Q1-Q4 下拉                                                     | `YYYY-Qq`（如 `2024-Q3`）             |
| `input-year`     | 年份        | 4 位数字输入框                                                              | `YYYY`                                |
| `date-range`     | 日期范围    | popover：月历区间（`date`/`datetime`）或起止原生时间输入（`time`）          | `"start,end"` 分隔符拼接字符串（`,`） |

日期家族只用一套自研 token：`YYYY`/`YY`/`MM`/`DD`/`HH`/`mm`/`ss`；`input-quarter` 的值走专用解析（`YYYY-Q[1-4]`），不经 token 系统。解析失败一律降级为 `undefined`，不抛错。

## 1. InputDate 日期（popover 月历选择器）

> 源码：`packages/flux-renderers-form/src/renderers/input-date-renderer.tsx` · 契约：`packages/flux-renderers-form/src/renderers/date-renderer-definitions.ts`

`input-date` 渲染为一个按钮触发器，点击弹出**月历网格**（单日选择、点选即回写），不是普通文本输入框。

```jsonc
{
  "type": "input-date",
  "name": "birthday",
  "label": "生日",
  "valueFormat": "YYYY-MM-DD",
  "displayFormat": "YYYY-MM-DD",
  "placeholder": "选择日期",
  "clearable": true,
  "minDate": "2020-01-01",
  "maxDate": "today",
}
```

| 属性                  | 类型      | 默认值          | 说明                                                               |
| --------------------- | --------- | --------------- | ------------------------------------------------------------------ |
| `valueFormat`         | `string`  | `YYYY-MM-DD`    | 值的存储格式（token 见上）。                                       |
| `displayFormat`       | `string`  | = `valueFormat` | 触发器展示格式。                                                   |
| `clearable`           | `boolean` | `false`         | 已选值后显示清除按钮。                                             |
| `placeholder`         | `string`  | -               | 未选时触发器占位文本。                                             |
| `minDate` / `maxDate` | `string`  | -               | 可选范围边界；月历中范围外日期禁选（支持相对值，见「共享行为」）。 |
| `utc`                 | `boolean` | `false`         | 按 UTC 而非本地时区解析/存储。                                     |

组件方法：`component:clear`（清为 `undefined`）、`component:focus`（聚焦触发器）。

## 2. InputDatetime 日期时间

> 源码：`packages/flux-renderers-form/src/renderers/input-datetime-renderer.tsx` · 契约：`packages/flux-renderers-form/src/renderers/date-renderer-definitions.ts`

```jsonc
{
  "type": "input-datetime",
  "name": "meetingTime",
  "label": "会议时间",
  "valueFormat": "YYYY-MM-DD HH:mm",
  "timeFormat": "HH:mm",
  "clearable": true,
}
```

| 属性                                                        | 类型      | 默认值             | 说明                                                               |
| ----------------------------------------------------------- | --------- | ------------------ | ------------------------------------------------------------------ |
| `valueFormat`                                               | `string`  | `YYYY-MM-DD HH:mm` | 存储格式；时间区是否保留进存储值取决于其中是否含 `HH`/`mm` token。 |
| `displayFormat`                                             | `string`  | = `valueFormat`    | 触发器展示格式。                                                   |
| `timeFormat`                                                | `string`  | `HH:mm`            | popover 内时间输入粒度；包含 `ss` 时秒可编辑。                     |
| `steppers`                                                  | `boolean` | `false`            | 时间区切换为 ±小时/±分钟循环步进器（默认数字框）。                 |
| `hourStep` / `minuteStep`                                   | `number`  | `1` / `5`          | 步进量；小时 0-23 循环，分钟进位到小时并在 24:00 回绕。            |
| `clearable` / `placeholder` / `minDate` / `maxDate` / `utc` | -         | -                  | 同 `input-date`。                                                  |

日期与时间在同一 popover 内一次完成：月历选日期（保留已选时间），时间区按上表形态编辑。

```jsonc
{
  "type": "input-datetime",
  "name": "dueAt",
  "label": "截止时间",
  "valueFormat": "YYYY-MM-DD HH:mm",
  "steppers": true,
  "hourStep": 1,
  "minuteStep": 5,
}
```

## 3. InputTime 时间

> 源码：`packages/flux-renderers-form/src/renderers/input-time-renderer.tsx` · 契约：`packages/flux-renderers-form/src/renderers/date-renderer-definitions.ts`

默认渲染为原生 `<input type="time">`（浏览器自带时间选择/步进），支持范围钳制与清除。

```jsonc
{
  "type": "input-time",
  "name": "workHours",
  "label": "工作时间",
  "valueFormat": "HH:mm",
  "minTime": "09:00",
  "maxTime": "18:00",
  "clearable": true,
}
```

| 属性                        | 类型      | 默认值          | 说明                                                     |
| --------------------------- | --------- | --------------- | -------------------------------------------------------- |
| `valueFormat`               | `string`  | `HH:mm`         | 存储格式。                                               |
| `displayFormat`             | `string`  | = `valueFormat` | 展示格式。                                               |
| `minTime` / `maxTime`       | `string`  | -               | 可选时间窗（超窗值在提交/选择时钳制到边界）。            |
| `steppers`                  | `boolean` | `false`         | 切换为 ±小时/±分钟两组循环步进按钮（不渲染原生 input）。 |
| `hourStep` / `minuteStep`   | `number`  | `1` / `5`       | 步进量；小时 0-23 循环，分钟进位到小时并在午夜回绕。     |
| `clearable` / `placeholder` | -         | -               | 同 `input-date`。                                        |

组件方法：`component:clear` / `component:focus`（日期族共用）。

## 4. InputMonth / InputQuarter / InputYear

> 源码：`packages/flux-renderers-form/src/renderers/period-renderers.tsx` · 契约：`packages/flux-renderers-form/src/renderers/date-renderer-definitions.ts`

三者共用同一 period 实现，仅默认格式与选择粒度不同：

```jsonc
{
  "type": "form",
  "body": [
    { "type": "input-month", "name": "reportMonth", "label": "报表月份" },
    { "type": "input-quarter", "name": "fiscalQuarter", "label": "财务季度" },
    { "type": "input-year", "name": "birthYear", "label": "出生年份" },
  ],
}
```

| 属性                        | 类型                       | 默认值                         | 说明                                                                      |
| --------------------------- | -------------------------- | ------------------------------ | ------------------------------------------------------------------------- |
| `selectionMode`             | `"single"` \| `"range"`    | `single`                       | `range` 时渲染起止两个选择器，值为主格式经 `delimiter` 拼接的两段字符串。 |
| `valueFormat`               | `string`                   | `YYYY-MM` / `YYYY-Qq` / `YYYY` | 存储格式（按类型默认）。                                                  |
| `displayFormat`             | `string`                   | = `valueFormat`                | 展示格式。                                                                |
| `delimiter`                 | `string`                   | `,`                            | range 模式两段的拼接分隔符。                                              |
| `shortcuts`                 | `{ label, start, end? }[]` | -                              | 快捷区间按钮；range 模式须提供 `end`，single 模式只需 `start`。           |
| `minDate` / `maxDate`       | `string`                   | -                              | 可选期间边界；越界提交钳制到边界。                                        |
| `clearable` / `placeholder` | -                          | -                              | 同 `input-date`。                                                         |

组件方法：`component:clear` / `component:focus`。

## 5. DateRange 日期范围

> 源码：`packages/flux-renderers-form/src/renderers/date-range-renderer.tsx` · 契约：`packages/flux-renderers-form/src/renderers/date-renderer-definitions.ts`

值是**单个分隔符拼接字符串**（默认 `","`），不是数组：`"2024-01-01,2024-01-07"`。起止会在读写时自动归一化（start > end 时交换）。

```jsonc
{
  "type": "date-range",
  "name": "dateRange",
  "label": "日期范围",
  "rangeKind": "date",
  "valueFormat": "YYYY-MM-DD",
  "placeholder": "选择起止日期",
  "clearable": true,
  "shortcuts": [{ "label": "元旦周", "start": "2024-01-01", "end": "2024-01-07" }],
  "presets": [
    { "label": "近 7 天", "value": { "relative": "last7days" } },
    { "label": "自定义区间", "value": { "start": "2024-01-01", "end": "2024-01-31" } },
  ],
}
```

| 属性                                        | 类型                                 | 默认值          | 说明                                                                                                                                                                                       |
| ------------------------------------------- | ------------------------------------ | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `rangeKind`                                 | `"date"` \| `"datetime"` \| `"time"` | `date`          | 范围种类；决定默认 `valueFormat`（`YYYY-MM-DD` / `YYYY-MM-DD HH:mm` / `HH:mm`）与 popover 形态（月历区间 / 月历+起止时间数字框 / 起止原生时间输入）。                                      |
| `valueFormat`                               | `string`                             | 按 `rangeKind`  | 两端共用的存储格式。                                                                                                                                                                       |
| `displayFormat`                             | `string`                             | = `valueFormat` | 展示格式。                                                                                                                                                                                 |
| `delimiter`                                 | `string`                             | `,`             | 值内两段的分隔符；触发器展示为 `start ${delimiter} end`。                                                                                                                                  |
| `placeholder`                               | `string`                             | -               | 未选时触发器占位（单字符串）。                                                                                                                                                             |
| `shortcuts`                                 | `{ label, start, end }[]`            | -               | popover 顶部快捷区间；`start`/`end` 为符合 `valueFormat` 的日期字符串（点击即按该区间写值）。                                                                                              |
| `presets`                                   | `{ label, value }[]`                 | -               | 相对/绝对预设：`value` 为 `{ start, end }` 或 `{ relative }`；`relative` 支持 `today` / `yesterday` / `last7days` / `last30days` / `thisMonth` / `lastMonth`，选中后解析为绝对区间写入值。 |
| `minDate` / `maxDate` / `utc` / `clearable` | -                                    | -               | 同 `input-date`。                                                                                                                                                                          |

组件方法：`component:clear` / `component:focus`。

## 共享行为

- **相对日期**：`minDate`/`maxDate`/`value` 支持 `now`、`today`、`now±N[dhms]`、`today±Nd`（大小写不敏感；解析为 ISO 即可参与比较）。
- **UTC 存储**：`utc: true` 时以本地壁钟分量序列化为 UTC instant，跨时区宿主显示不漂移。
- **清除**：日期族 `clearable` 均默认 `false`，需显式开启。
- **常见误写**：存储格式是 `valueFormat`（`BoundFieldSchemaBase.format` 是值校验枚举）；范围边界是 `minDate`/`maxDate`/`minTime`/`maxTime`，不是 `min`/`max`；`showTime` 不存在（datetime 的时间编辑由 `timeFormat`/`steppers` 控制）。

## 展示示例

playground 复杂页面 `sundial-detail`（`apps/playground/src/complex-pages/page-schemas/sundial-detail.json`）演示了：

- `input-date` popover 月历（`sundial-input-date-demo` 区块）
- `input-datetime` 步进器模式（日期选择对话框，一个 popover 内月历选日期 + ±1h/±5m 时间步进器，复刻 Sundial）
