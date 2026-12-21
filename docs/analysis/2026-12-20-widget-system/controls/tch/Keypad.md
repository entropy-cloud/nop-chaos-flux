# Keypad 键盘

> TCH-04 · 触控 · 平台 W/M · kind primitive · valueKind scalar · a11y `group + buttons`
> 继承：BaseProps、PlatformProps、A11yProps

## 用途

屏幕上的数字/金额/密码键盘：POS、柜面、移动银行、密码确认。它补充系统软键盘，而不是替代普通文本输入。

## 值模型

`string`（原始按键序列）；`type='amount'` 时由控件规范化（最多一个小数点、精度限制），但仍输出字符串，由 `NumberInput` 转 `Decimal`。

## 属性

| 属性           | 类型                                                          | 默认                  | 说明                       |
| -------------- | ------------------------------------------------------------- | --------------------- | -------------------------- |
| `type`         | `'numeric' \| 'amount' \| 'password' \| 'idcard' \| 'custom'` | `'numeric'`           | 键盘类型。                 |
| `value`        | `string`                                                      | `''`                  | 受控值。                   |
| `defaultValue` | `string`                                                      | `''`                  | 非受控。                   |
| `onChange`     | `(value: string) => void`                                     | —                     | 按键变化。                 |
| `onConfirm`    | `(value: string) => void`                                     | —                     | 确认。                     |
| `maxLength`    | `number`                                                      | —                     | 最大长度。                 |
| `precision`    | `number`                                                      | `2`                   | `amount` 小数位。          |
| `mask`         | `boolean`                                                     | `type === 'password'` | 掩码。                     |
| `randomize`    | `boolean`                                                     | `false`               | 随机数字；读屏时强制关闭。 |
| `showConfirm`  | `boolean`                                                     | `true`                | 确认键。                   |
| `confirmText`  | `ReactNode`                                                   | i18n                  | 确认文案。                 |
| `deleteKey`    | `ReactNode`                                                   | 删除图标              | 删除键。                   |
| `extraKeys`    | `KeyDef[]`                                                    | `[]`                  | 自定义键。                 |
| `haptic`       | `boolean`                                                     | `false`               | 触觉。                     |
| `safeArea`     | `boolean`                                                     | `true`                | 底部安全区。               |
| `disabled`     | `boolean`                                                     | `false`               | 禁用。                     |

## 事件

`onChange`、`onConfirm`、`onKeyPress(key)`、`onDelete`, `onClear`。

## 插槽

`display`、`keys`、`confirm`、`delete`、`extra`。

## 状态与变体

`numeric`、`amount`、`password`、`idcard`、`custom`；`disabled`、`masked`、`randomized`。

## 键盘与可访问性

- 每个按键是原生按钮，有可访问名（“1”“删除”“确认”）。
- 密码键盘不播报按键值；只播报“已输入 n 位”。
- 随机化键盘对读屏用户不可用：检测到读屏时关闭随机化，或提供标准输入。
- 金额显示用 `aria-live="polite"`，节流。
- 物理键盘输入同样支持。

## 平台适配

- 移动端固定在底部、消费安全区；与系统键盘互斥。
- POS/柜面横屏大按键；触控目标 ≥ 48×48。
- 长按删除连续删除。

## 组合与相关控件

- 金额 → `NumberInput` 显示 + `Keypad` 输入。
- 密码 → `SecureInput` + `Keypad`。
- 验证码 → `OTPInput`。
- 收银 → `POSCheckout` 模式。

## 反例与边界

- 不用 `Keypad` 输入普通文本。
- 不把密码值暴露在 DOM 属性。
- 不随机化而不提供无障碍替代。
