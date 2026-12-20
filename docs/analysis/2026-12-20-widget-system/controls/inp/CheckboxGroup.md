# CheckboxGroup 复选框组

> INP-13 · 输入 · 平台 W/M · kind input · valueKind array · a11y `group`
> 继承：BaseProps、FieldProps、OptionProps、A11yProps

## 用途

从一组选项中选择任意多个：权限、标签、过滤条件、通知渠道。它也是 `Chips`、按钮组、卡片组多选的统一实现（`variant`）。

## 值模型

`T[]`。空值 `[]`。`normalize`：去重、保持选项顺序或用户点击顺序（由 `orderMode` 决定）、过滤掉不存在且不允许保留的值。

## 属性

### 继承

- `FieldProps`、`OptionProps`。

### 专有

| 属性           | 类型                                         | 默认           | 说明                   |
| -------------- | -------------------------------------------- | -------------- | ---------------------- |
| `variant`      | `'default' \| 'button' \| 'chips' \| 'card'` | `'default'`    | 外观；不改变值模型。   |
| `direction`    | `'horizontal' \| 'vertical'`                 | `'horizontal'` | 排列方向。             |
| `columns`      | `number \| Responsive`                       | —              | 网格列数。             |
| `min`          | `number`                                     | `0`            | 最少选择数。           |
| `max`          | `number`                                     | —              | 最多选择数。           |
| `selectAll`    | `boolean \| { label?: ReactNode }`           | `false`        | 全选/反选入口。        |
| `orderMode`    | `'option' \| 'selection'`                    | `'option'`     | 值的排序方式。         |
| `showCheckAll` | `boolean`                                    | 同 `selectAll` | 兼容别名，不新增使用。 |

## 事件

`onChange(T[], context)`、`onSelectAll(checked: boolean)`、`onLimitExceeded(max: number)`。

## 插槽

`option`、`selectAll`、`empty`、`loading`。

## 状态与变体

`idle`、`hover`、`focus`、`checked`、`disabled`、`readOnly`、`error`、`indeterminate`（全选入口）。

## 键盘与可访问性

- 容器是 `group`，带 `aria-labelledby`；每个选项是 checkbox。
- 每个 checkbox 可 Tab 到达；Space 切换。
- 全选入口三态（全选/半选/未选），`aria-checked="mixed"`。
- 超过 `max` 时阻止并播报原因。

## 平台适配

- 移动端 `chips`/`card` 变体换行；触控目标 ≥ 44×44。
- 长列表虚拟化；选项加载态显示在组底部。

## 组合与相关控件

- 单选 → `RadioGroup`。
- 布尔 → `Checkbox`。
- 标签输入 → `TagInput`。
- 分层多选 → `Tree.checkable`。

## 反例与边界

- 不用 `CheckboxGroup` 承载互斥选项。
- 不把 `min/max` 只做视觉提示；必须阻止或报错。
- 不在选项变化时静默丢弃已选值；给出提示。
