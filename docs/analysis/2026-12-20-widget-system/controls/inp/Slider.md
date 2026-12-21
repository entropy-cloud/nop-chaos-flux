# Slider 滑块

> INP-06 · 输入 · 平台 W/M · kind input · valueKind scalar/range · a11y `slider`
> 继承：BaseProps、FieldProps、A11yProps

## 用途

在一个连续或离散区间内选取数值：音量、折扣率、风险阈值、金额区间、时间范围。它不是精确数值输入（用 `NumberInput`），也不是进度展示（用 `Progress`）。

## 值模型

`number | [number, number]`。单值还是区间由 `range` 或值类型决定；空值不合法，必须有默认值。`normalize`：夹到 `[min, max]`、按 `step` 对齐、区间排序。

## 属性

### 继承

- `FieldProps`、`BaseProps`。

### 专有

| 属性                        | 类型                                  | 默认       | 说明                           |
| --------------------------- | ------------------------------------- | ---------- | ------------------------------ |
| `min`                       | `number`                              | `0`        | 最小值。                       |
| `max`                       | `number`                              | `100`      | 最大值。                       |
| `step`                      | `number`                              | `1`        | 步长；`marks` 存在时可不对齐。 |
| `range`                     | `boolean`                             | 值类型推断 | 双滑块区间。                   |
| `marks`                     | `Record<number, ReactNode> \| Mark[]` | —          | 刻度与文案。                   |
| `dots`                      | `boolean`                             | `false`    | 在每个刻度显示点。             |
| `vertical`                  | `boolean`                             | `false`    | 垂直方向。                     |
| `reverse`                   | `boolean`                             | `false`    | 反向。                         |
| `tooltip`                   | `'always' \| 'hover' \| 'never'`      | `'hover'`  | 值提示。                       |
| `formatTooltip`             | `(value: number) => ReactNode`        | —          | 提示格式化。                   |
| `showInput`                 | `boolean`                             | `false`    | 旁边显示可编辑数字框。         |
| `onChangeComplete`          | `(value) => void`                     | —          | 拖动结束（用于提交查询）。     |
| `onDragStart` / `onDragEnd` | `() => void`                          | —          | 拖动生命周期。                 |

## 事件

`onChange`、`onChangeComplete`、`onDragStart`、`onDragEnd`。

## 插槽

`mark`、`tooltip`、`prefix`、`suffix`。

## 状态与变体

`idle`、`hover`、`dragging`、`focus-visible`、`disabled`、`readOnly`、`error`。`marks` 与 `dots` 可组合。

## 键盘与可访问性

- `role="slider"`；区间是双滑块，每个滑块独立可聚焦并带“最小值/最大值”名。
- ←→ 步进，↑↓ 步进，PageUp/PageDown 大步，Home/End 到边界。
- `aria-valuemin`、`aria-valuemax`、`aria-valuenow`、`aria-valuetext`（带单位）。
- 拖动时的值变化节流播报。

## 平台适配

- 触控滑块的命中区 ≥ 44×44，视觉可小。
- 垂直滑块在移动端避免与页面滚动冲突；使用手势仲裁。
- 与 `PullToRefresh` 同屏时，水平滑块优先，垂直滚动交给页面。

## 组合与相关控件

- 精确输入 → `NumberInput`。
- 区间 + 日期 → `DatePicker(range)`。
- 进度展示 → `Progress`。
- 评分 → `Rating`。

## 反例与边界

- 不用滑块输入金额等需要精确值的字段。
- 不给滑块设无限 `max`；必须有边界。
- 不用颜色作为唯一区分刻度的方式。
