# OTPInput 验证码输入

> INP-04 · 输入 · 平台 W/M · kind input · valueKind scalar · a11y `group + textbox`
> 继承：BaseProps、FieldProps、InputProps、A11yProps

## 用途

一次性验证码、短信码、支付密码的分格输入。它不是普通密码框，也不是安全键盘（PIN/密钥用 `SecureInput`）。

## 值模型

`string`。空值 `''`。长度为 `length` 时才完整；不自动补零。

## 属性

### 继承

- `FieldProps`、`InputProps`。

### 专有

| 属性         | 类型                                                       | 默认        | 说明                                           |
| ------------ | ---------------------------------------------------------- | ----------- | ---------------------------------------------- |
| `length`     | `number`                                                   | `6`         | 总位数，4–8。                                  |
| `groups`     | `number[]`                                                 | —           | 分组显示，如 `[3, 3]`；总和必须等于 `length`。 |
| `type`       | `'numeric' \| 'alphanumeric' \| 'text'`                    | `'numeric'` | 字符集。                                       |
| `mask`       | `boolean`                                                  | `false`     | 掩码显示。                                     |
| `autoSubmit` | `boolean`                                                  | `false`     | 填满自动触发 `onComplete`。                    |
| `autoFocus`  | `boolean`                                                  | `false`     | 自动聚焦第一格。                               |
| `paste`      | `'allow' \| 'clean' \| 'reject'`                           | `'clean'`   | 粘贴策略；`clean` 去非字符。                   |
| `separator`  | `ReactNode`                                                | —           | 分组间分隔。                                   |
| `onComplete` | `(value: string) => void`                                  | —           | 填满回调。                                     |
| `resend`     | `{ seconds: number; onResend: () => void; text?: string }` | —           | 重发与倒计时。                                 |
| `shake`      | `boolean`                                                  | `false`     | 错误抖动；尊重 `reduceMotion`。                |

## 事件

`onChange`、`onComplete`、`onResend`、`onFocusCell`。

## 插槽

`separator`、`resend`、`countdown`、`prefix`、`suffix`。

## 状态与变体

`idle`、`focus`、`filled`、`complete`、`error`、`disabled`、`readOnly`、`expired`。

## 键盘与可访问性

- 容器 `group` + 单一可访问名“验证码，共 6 位”；每格有“第 n 位”标签，或整体用一个隐藏 textbox。
- 数字键输入、Backspace 回退、←→ 移动、粘贴分配。
- 填满与错误用 `aria-live` 播报；不逐格播报。
- 自动提交前给用户可见提示。

## 平台适配

- `inputMode="numeric"`；iOS 使用 `oneTimeCode` 自动填充。
- 移动端分格命中区 ≥ 44×44。
- 键盘弹起时输入区保持可见。

## 组合与相关控件

- 支付密码/PIN → `SecureInput`。
- 多因子登录 → `LoginFlow` 模式。
- 重发倒计时 → `Statistic(countdown)` 或内建 `resend`。

## 反例与边界

- 不要用 6 个独立 `TextInput` 手工拼。
- 不在验证码错误时清空全部（除非安全策略要求）；保留并选中。
- 不把验证码写入日志或 URL。
