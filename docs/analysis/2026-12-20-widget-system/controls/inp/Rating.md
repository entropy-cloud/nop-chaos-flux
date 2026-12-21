# Rating 评分

> INP-07 · 输入 · 平台 W/M · kind input · valueKind scalar · a11y `radiogroup`（整星）/ `slider`（半星）
> 继承：BaseProps、FieldProps、A11yProps

## 用途

离散等级的快速输入：满意度、风险等级、服务质量、星级。它不是进度条，也不是滑块。

## 值模型

`number`。空值 `null`（未评分），不是 `0`。`normalize`：夹到 `[0, count]`，按 `allowHalf` 取整或取半。

## 属性

### 继承

- `FieldProps`、`BaseProps`。

### 专有

| 属性            | 类型                              | 默认     | 说明                           |
| --------------- | --------------------------------- | -------- | ------------------------------ |
| `count`         | `number`                          | `5`      | 等级数。                       |
| `allowHalf`     | `boolean`                         | `false`  | 允许半星；切换为 slider 语义。 |
| `allowClear`    | `boolean`                         | `true`   | 点击当前值可清空。             |
| `character`     | `ReactNode`                       | 星形图标 | 自定义图标。                   |
| `color`         | `string`                          | 主题色   | 选中颜色。                     |
| `tooltips`      | `string[]`                        | —        | 每级提示。                     |
| `onHoverChange` | `(value: number \| null) => void` | —        | 悬停预览。                     |

## 事件

`onChange`、`onHoverChange`。

## 插槽

`character`、`tooltip`。

## 状态与变体

`idle`、`hover`、`filled`、`disabled`、`readOnly`、`error`。尺寸走 `size`。

## 键盘与可访问性

- 整星：`radiogroup`，每个星是 `radio`，←→ 移动并选择，Home/End 到首尾。
- 半星：`slider`，步长 `0.5`，带 `aria-valuetext`。
- 每级有可访问名（“1 星，共 5 星”）；只读时用一个文本摘要。
- 颜色不是唯一编码；选中数有文本。

## 平台适配

- 触控目标 ≥ 44×44；星之间间距足够。
- 移动端默认整星；半星只在有精确需求时使用。

## 组合与相关控件

- 风险评级 → `RiskRating` 模式（`Rating + Progress + Badge`）。
- 数值区间 → `Slider`。
- 只读展示 → `Rating readOnly` + 文本。

## 反例与边界

- 不用评分输入选择多值。
- 不用 0 表示“未评分”。
- 不把颜色作为唯一等级线索。
