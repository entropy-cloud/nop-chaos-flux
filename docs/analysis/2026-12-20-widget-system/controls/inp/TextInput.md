# TextInput 文本输入

> INP-01 · 输入 · 平台 W/M · kind input · valueKind scalar · a11y `textbox`
> 继承：BaseProps、FieldProps、InputProps、A11yProps

## 用途

单行文本输入。它覆盖普通文本、密码、搜索、邮箱、电话、URL，以及银行/电信/ERP 常见的标识符格式。它不处理数值语义（用 `NumberInput`），不处理多行（用 `TextArea`），不处理一次性验证码（用 `OTPInput`），不处理 PIN/密钥（用 `SecureInput`）。

## 值模型

`string`。空值为 `''`。`normalize`：按 `type` 与 `format` 清洗（去首尾空白、统一全半角、按掩码去分隔符），但保留原始输入到 `context.raw`。

## 属性

### 继承

- `FieldProps`：`label`、`placeholder`、`required`、`rules`、`error`、`prefix`、`suffix`、`clearable` 等。
- `InputProps`：`maxLength`、`inputMode`、`autoComplete`、`trim`、`transform`、`showCount`、`addonBefore`、`addonAfter` 等。

### 专有

| 属性             | 类型                                                                                                                 | 默认      | 说明                                                       |
| ---------------- | -------------------------------------------------------------------------------------------------------------------- | --------- | ---------------------------------------------------------- |
| `type`           | `'text' \| 'password' \| 'search' \| 'email' \| 'url' \| 'tel'`                                                      | `'text'`  | 输入语义；决定浏览器自动填充与键盘。                       |
| `format`         | `'plain' \| 'bankCard' \| 'iban' \| 'phone' \| 'idCard' \| 'taxNo' \| 'licensePlate' \| 'vin' \| 'imei' \| 'custom'` | `'plain'` | 标识符格式预置；只影响展示、分组与默认校验，不改变值类型。 |
| `mask`           | `string \| RegExp \| MaskPattern`                                                                                    | —         | 输入掩码；如 `'9999 9999 9999 9999'`。                     |
| `unmask`         | `boolean`                                                                                                            | `true`    | 值是否去掉掩码字符；`false` 时值包含分隔符。               |
| `separator`      | `string`                                                                                                             | 格式决定  | 分组分隔符；仅展示。                                       |
| `caseTransform`  | `'none' \| 'upper' \| 'lower'`                                                                                       | `'none'`  | 大小写规范化。                                             |
| `revealPassword` | `boolean`                                                                                                            | `true`    | 密码是否显示“显示/隐藏”按钮。                              |
| `copyable`       | `boolean`                                                                                                            | `false`   | 是否显示复制按钮；敏感值需配合 `redaction`。               |
| `enterToSubmit`  | `boolean`                                                                                                            | `false`   | 回车提交所在表单。                                         |
| `onEnter`        | `(value: string, event) => void`                                                                                     | —         | 回车回调；与 `enterToSubmit` 二选一。                      |
| `onClear`        | `() => void`                                                                                                         | —         | 清空回调。                                                 |
| `onReveal`       | `() => void`                                                                                                         | —         | 密码/敏感内容揭示；触发审计。                              |

## 事件

| 事件       | 载荷               | 说明     |
| ---------- | ------------------ | -------- |
| `onChange` | `(value, context)` | 值变化。 |
| `onEnter`  | `(value, event)`   | 回车。   |
| `onClear`  | `()`               | 清空。   |
| `onReveal` | `()`               | 揭示。   |

## 插槽

`prefix`、`suffix`、`addonBefore`、`addonAfter`、`clear`、`count`、`reveal`。

## 状态与变体

- 状态：`idle`、`focus`、`filled`、`error`、`warning`、`disabled`、`readOnly`、`loading`。
- `type = 'search'` 时显示搜索图标与清空按钮。
- `format` 只提供展示与默认校验；业务校验仍用 `rules`。

## 键盘与可访问性

- 单行 `textbox`；`type = 'password'` 仍是 textbox，不暴露明文给读屏。
- 显示/隐藏按钮用 `aria-pressed` 与可访问名；揭示事件记审计。
- 错误通过 `aria-invalid` 与 `aria-describedby` 关联；计数用 `aria-live="polite"` 但不逐键播报。
- 清除按钮必须有可访问名；不能用纯图标。

## 平台适配

- `inputMode` 与 `enterKeyHint` 必填于移动端；`autoComplete` 对敏感字段默认 `off`。
- 软键盘避让 `avoidKeyboard = 'scroll'`。
- 触控目标：清空/揭示按钮 ≥ 44×44 命中区。

## 组合与相关控件

- 数值 → `NumberInput`。
- 多行 → `TextArea`。
- 验证码 → `OTPInput`。
- PIN/密钥 → `SecureInput`。
- 标识符 → `IdentifierInput` 模式（本文档 `format` + 校验器注册表）。
- 搜索 → `SearchForm` 或 `Select.searchable`。

## 反例与边界

- 不用 `TextInput` 输入金额、利率、数量；会丢精度。
- 不用占位符代替标签。
- 不在 `type = 'password'` 上记录值到日志或埋点。
- 不把邮箱/URL 校验只交给浏览器；服务端同样校验。
