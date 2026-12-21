# NumberInput 数字输入

> INP-03 · 输入 · 平台 W/M · kind input · valueKind scalar · a11y `spinbutton`
> 继承：BaseProps、FieldProps、InputProps、A11yProps

## 用途

精确数值输入：金额、百分比、汇率、利率、数量、税额、用量。它是全平台唯一的数值入口，值永远是 `Decimal`，不是 JavaScript `number`。

## 值模型

`Decimal | null`。空值为 `null`（不是 `0`）。`normalize`：按 `precision` 与 `rounding` 规范化；`clampOnBlur` 时在失焦后夹到 `[min, max]`，输入过程中不夹。

## 属性

### 继承

- `FieldProps`、`InputProps`。

### 专有

| 属性                 | 类型                                                                     | 默认                 | 说明                                  |
| -------------------- | ------------------------------------------------------------------------ | -------------------- | ------------------------------------- |
| `format`             | `'plain' \| 'money' \| 'percent' \| 'rate' \| 'quantity'`                | `'plain'`            | 展示格式；不改变值类型。              |
| `currency`           | `string`                                                                 | —                    | ISO 4217；`format = 'money'` 时必填。 |
| `unit`               | `string`                                                                 | —                    | 单位后缀（`kg`、`MWh`、`GB`、`%`）。  |
| `precision`          | `number`                                                                 | 格式决定             | 小数位数；`money` 默认币种精度。      |
| `rounding`           | `Rounding`                                                               | `'halfUp'`           | 舍入方式。                            |
| `min`                | `Decimal \| number \| string`                                            | —                    | 最小值。                              |
| `max`                | `Decimal \| number \| string`                                            | —                    | 最大值。                              |
| `step`               | `Decimal \| number \| string`                                            | `1`                  | 步进。                                |
| `showStepper`        | `boolean`                                                                | `true`               | 是否显示加减按钮。                    |
| `stepperPosition`    | `'suffix' \| 'both'`                                                     | `'suffix'`           | 步进按钮位置。                        |
| `thousandsSeparator` | `boolean`                                                                | `format !== 'plain'` | 千分位。                              |
| `allowNegative`      | `boolean`                                                                | `true`               | 是否允许负数。                        |
| `clampOnBlur`        | `boolean`                                                                | `true`               | 失焦时夹到范围。                      |
| `display`            | `'input' \| 'text'`                                                      | `'input'`            | 只读展示时用 `text`。                 |
| `onStep`             | `(value: Decimal, direction: 1 \| -1) => void`                           | —                    | 步进回调。                            |
| `onInvalid`          | `(reason: 'type' \| 'min' \| 'max' \| 'precision', raw: string) => void` | —                    | 非法输入。                            |

## 事件

`onChange(Decimal | null, context)`、`onStep`、`onInvalid`。

## 插槽

`prefix`（币种符号）、`suffix`（单位）、`stepperUp`、`stepperDown`、`addonBefore`、`addonAfter`。

## 状态与变体

`idle`、`focus`、`filled`、`error`、`warning`、`disabled`、`readOnly`。`format` 决定展示，不改变交互。

## 键盘与可访问性

- `role="spinbutton"`；`aria-valuemin`、`aria-valuemax`、`aria-valuenow`、`aria-valuetext`（含币种/单位）。
- ↑↓ 步进；PageUp/PageDown 大步；Home/End 到边界。
- `inputMode="decimal"`；移动端允许小数点与负号。
- 读屏播报格式化值，不播报原始浮点。

## 平台适配

- 移动端用 `decimal` 键盘；不弹全键盘。
- 触控步进按钮 ≥ 44×44 命中区。
- 大额输入支持分组粘贴（`1,234,567.89`）。

## 组合与相关控件

- 金额 + 币种 → `NumberInput(format='money') + Select(currency)`。
- 金额大写 → `AmountInWords` 模式。
- 数量 + 单位 → `NumberInput(unit)`。
- 百分比 → `format='percent'`，值仍是 `0.15` 还是 `15` 由 `percentScale` 明确（默认 `0.15`）。

## 反例与边界

- 不用 `TextInput` 输入金额。
- 不用 `number` 作为值；不在内部 `parseFloat`。
- 不用 `0` 表示空值。
- 不在输入过程中强制夹取范围，否则用户无法输入。
- 聚合与合计必须声明舍入策略与尾差处理。
