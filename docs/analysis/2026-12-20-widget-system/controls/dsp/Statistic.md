# Statistic 统计数值

> DSP-10 · 展示 · 平台 W/M · kind display · valueKind none · a11y `figure`
> 继承：BaseProps

## 用途

突出展示一个关键数值：指标卡、账户余额、用量、倒计时、趋势。它不是表单输入，也不是进度条。

## 值模型

无表单值。展示值是 `Decimal | number | string`。

## 属性

| 属性                | 类型                                                                   | 默认     | 说明                                                 |
| ------------------- | ---------------------------------------------------------------------- | -------- | ---------------------------------------------------- |
| `title`             | `ReactNode`                                                            | —        | 指标名。                                             |
| `value`             | `Decimal \| number \| string`                                          | `*`      | 数值。                                               |
| `precision`         | `number`                                                               | —        | 小数位；`Decimal` 按精度格式化。                     |
| `prefix` / `suffix` | `ReactNode`                                                            | —        | 前缀/后缀（币种、单位、%）。                         |
| `formatter`         | `(value) => ReactNode`                                                 | —        | 自定义格式化。                                       |
| `groupSeparator`    | `boolean`                                                              | `true`   | 千分位。                                             |
| `trend`             | `'up' \| 'down' \| 'flat'`                                             | —        | 趋势方向。                                           |
| `trendValue`        | `string \| number`                                                     | —        | 趋势数值（+12.5%）。                                 |
| `trendTone`         | `'auto' \| 'positive' \| 'negative' \| 'neutral'`                      | `'auto'` | 趋势颜色语义；`auto` 时 up 为正向，但可用 `invert`。 |
| `invertTrend`       | `boolean`                                                              | `false`  | 反转趋势语义（如成本上升是坏事）。                   |
| `countdown`         | `{ deadline: Date \| number; format?: string; onFinish?: () => void }` | —        | 倒计时模式。                                         |
| `loading`           | `boolean`                                                              | `false`  | 加载。                                               |
| `extra`             | `ReactNode`                                                            | —        | 右上角附加内容。                                     |
| `footer`            | `ReactNode`                                                            | —        | 底部说明。                                           |

## 事件

`onCountdownFinish`、`onClick`（可选）。

## 插槽

`prefix`、`suffix`、`title`、`extra`、`footer`、`trend`。

## 状态与变体

`default`、`trend`、`countdown`、`loading`、`card`（由父容器决定）。趋势必须同时有箭头与文本，不只靠颜色。

## 键盘与可访问性

- `figure` + `figcaption`（标题）；数值有完整可读文本（含单位和趋势）。
- 倒计时不逐秒播报；只在关键节点（1 分钟、结束）播报。
- 趋势的“好/坏”语义通过文本表达，不依赖红绿。

## 平台适配

- 移动端数值可缩小字号但保持层级；长数值允许换行或缩略。
- 倒计时在后台暂停/校准服务器时间。

## 组合与相关控件

- 仪表盘 → `Dashboard` 模式。
- 进度 → `Progress`。
- 风险评级 → `RiskRating` 模式。

## 反例与边界

- 不用 `Statistic` 输入数值。
- 不用浮点做金额展示；传 `Decimal`。
- 不把趋势颜色当成唯一结论。
