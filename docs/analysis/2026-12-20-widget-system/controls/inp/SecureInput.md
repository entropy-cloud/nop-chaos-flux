# SecureInput 安全输入

> INP-11 · 输入 · 平台 W/M · kind input · valueKind scalar · a11y `password textbox`
> 继承：BaseProps、FieldProps、InputProps、PermissionProps、A11yProps

## 用途

采集 PIN、支付密码、密钥、MFA 码等不能进入日志、DOM 属性、埋点、剪贴板历史的敏感值。它不是一个“带眼睛图标的密码框”，而是有安全策略的输入控件。

## 值模型

`string`。空值 `''`。值只在内存中存在，不写入 `data-*`、`aria-*`、错误消息或序列化表单快照；提交后按宿主策略清理。

## 属性

### 继承

- `FieldProps`、`InputProps`、`PermissionProps`。

### 专有

| 属性             | 类型                                                         | 默认         | 说明                                      |
| ---------------- | ------------------------------------------------------------ | ------------ | ----------------------------------------- |
| `type`           | `'pin' \| 'password' \| 'mfa' \| 'key'`                      | `'password'` | 安全输入类型。                            |
| `length`         | `number`                                                     | —            | PIN/MFA 的固定长度。                      |
| `mask`           | `boolean \| string`                                          | `true`       | 掩码；字符串为掩码字符。                  |
| `keypad`         | `'none' \| 'numeric' \| 'randomized'`                        | `'none'`     | 屏幕键盘；`randomized` 需提供无障碍替代。 |
| `allowPaste`     | `boolean`                                                    | `false`      | 是否允许粘贴。                            |
| `copyable`       | `boolean`                                                    | `false`      | 恒为 false；字段不允许复制出。            |
| `antiScreenshot` | `boolean`                                                    | `false`      | 尽力阻止截屏（平台能力决定）。            |
| `autoSubmit`     | `boolean`                                                    | `false`      | 达到长度自动提交。                        |
| `maxAttempts`    | `number`                                                     | —            | 最大尝试次数。                            |
| `lockoutSeconds` | `number`                                                     | `60`         | 锁定时间。                                |
| `biometric`      | `boolean`                                                    | `false`      | 允许设备生物识别替代输入（若宿主支持）。  |
| `showStrength`   | `boolean`                                                    | `false`      | 密钥强度提示。                            |
| `generateKey`    | `boolean`                                                    | `false`      | 提供生成密钥动作。                        |
| `onComplete`     | `(value: string) => void`                                    | —            | 输入完成。                                |
| `onAttempt`      | `(result: { success: boolean; remaining?: number }) => void` | —            | 尝试结果。                                |
| `onLockout`      | `(until: Date) => void`                                      | —            | 触发锁定。                                |

## 事件

`onChange`（仅上报长度/状态时可省略值）、`onComplete`、`onAttempt`、`onLockout`、`onBiometric`。

## 插槽

`keypad`、`strength`、`attempts`、`biometric`、`lockout`。

## 状态与变体

`idle`、`focus`、`filled`、`verifying`、`error`、`locked`、`disabled`、`readOnly`。

## 键盘与可访问性

- `type="password"` 的 textbox；`aria-label` 明确用途；不把每一位作为独立可读元素。
- 错误只播报“密码错误，还可尝试 n 次”，不播报长度以外的内容。
- 随机键盘对读屏用户不可用：必须提供标准输入作为等价路径，或检测到读屏时关闭随机化。
- 屏幕键盘按钮有可访问名，但不在焦点移动时读出按键位置（防侧信道）。
- 生物识别按钮有明确名称与失败回退。

## 平台适配

- `autoComplete="off"`、`spellCheck=false`、禁止输入法联想；移动端禁止截屏由平台能力尽力而为。
- 键盘避让；屏幕键盘与系统键盘互斥。
- 触控目标 ≥ 44×44。
- 不把值放入剪贴板；不提供“显示密码”除非策略允许。

## 组合与相关控件

- 普通密码登录 → 仍是本控件，但策略为 `password`。
- 验证码 → `OTPInput`（非机密场景）。
- 支付确认 → `Keypad` + `SecureInput`。
- 密钥管理 → `CodeEditor(readOnly)` 只展示公钥/指纹。

## 反例与边界

- 不用 `TextInput type="password"` 承担合规要求。
- 不在错误消息、遥测、崩溃报告中带值。
- 不把随机键盘当作唯一输入方式。
