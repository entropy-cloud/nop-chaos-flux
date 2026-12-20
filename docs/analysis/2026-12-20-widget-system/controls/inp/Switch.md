# Switch 开关

> INP-15 · 输入 · 平台 W/M · kind input · valueKind scalar（boolean） · a11y `switch`
> 继承：BaseProps、FieldProps、A11yProps

## 用途

立即生效的二元状态：启用/停用、上线/下线、通知开关。与 `Checkbox` 的差别是语义：`Switch` 表示即时生效，`Checkbox` 表示随表单提交。

## 值模型

`boolean`。空值 `false`。

## 属性

### 继承

- `FieldProps`、`BaseProps`。

### 专有

| 属性                | 类型                      | 默认    | 说明                     |
| ------------------- | ------------------------- | ------- | ------------------------ |
| `checkedChildren`   | `ReactNode`               | —       | 开启态文案/图标。        |
| `uncheckedChildren` | `ReactNode`               | —       | 关闭态文案/图标。        |
| `loading`           | `boolean`                 | `false` | 切换中；阻止重复操作。   |
| `size`              | `'sm' \| 'md' \| 'lg'`    | `'md'`  | 尺寸。                   |
| `confirm`           | `string \| ConfirmConfig` | —       | 切换前确认（危险操作）。 |

## 事件

`onChange(boolean, context)`。异步 `onChange` 时显示 loading，失败回滚到原值并提示。

## 插槽

`checkedChildren`、`uncheckedChildren`、`loading`。

## 状态与变体

`idle`、`hover`、`focus-visible`、`checked`、`loading`、`disabled`、`readOnly`、`error`。

## 键盘与可访问性

- `role="switch"`；Space 切换；`aria-checked`。
- 有可见标签或 `aria-label`；`checkedChildren` 不能替代标签。
- 切换结果用 `aria-live` 播报（成功/失败）。

## 平台适配

- 触控目标 ≥ 44×44。
- 移动端设置页常见“标签 + 开关”；整行可点，但不要误触链接。

## 组合与相关控件

- 提交型布尔 → `Checkbox`。
- 多选 → `CheckboxGroup`。
- 模式切换（多于两个）→ `RadioGroup.segmented`。

## 反例与边界

- 不在表单提交前用 `Switch` 表示待提交状态；用 `Checkbox`。
- 不用开关做三态；用 `RadioGroup`。
- 不在切换失败时静默保留新值。
