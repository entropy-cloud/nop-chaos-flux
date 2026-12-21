# Checkbox 复选框

> INP-12 · 输入 · 平台 W/M · kind input · valueKind scalar（boolean） · a11y `checkbox`
> 继承：BaseProps、FieldProps、A11yProps

## 用途

单选布尔值：同意条款、启用某选项、表格行选择（由 `Table.selection` 内部使用）。多值集合用 `CheckboxGroup`。

## 值模型

`boolean`。空值 `false`。`indeterminate` 是 UI 状态，不是第三个值；值仍是 `boolean`。

## 属性

### 继承

- `FieldProps`、`BaseProps`。

### 专有

| 属性            | 类型        | 默认    | 说明                                   |
| --------------- | ----------- | ------- | -------------------------------------- |
| `indeterminate` | `boolean`   | `false` | 半选视觉；不改变值。                   |
| `label`         | `ReactNode` | —       | 复选框中显示的标签（与字段标签不同）。 |
| `description`   | `ReactNode` | —       | 标签下的说明。                         |
| `size`          | `Size`      | `'md'`  | 尺寸。                                 |

## 事件

`onChange(boolean, context)`。

## 插槽

`label`、`description`、`indeterminateIcon`。

## 状态与变体

`idle`、`hover`、`focus-visible`、`checked`、`indeterminate`、`disabled`、`readOnly`、`error`。

## 键盘与可访问性

- 原生 checkbox；Space 切换。
- `aria-checked` 为 `true`/`false`/`mixed`（仅当 `indeterminate`）。
- 标签与控件关联；说明用 `aria-describedby`。
- 错误通过 `aria-invalid` 与错误文本关联。

## 平台适配

- 触控目标 ≥ 44×44；视觉框可小。
- 标签区域整体可点击，但不吞掉链接等子元素。

## 组合与相关控件

- 多选 → `CheckboxGroup`。
- 开关语义 → `Switch`。
- 表格选择 → `Table.selection`。

## 反例与边界

- 不用 `indeterminate` 表示第三种业务值。
- 不用复选框做互斥选择。
- 不在 `label` 中嵌套另一个可交互控件。
