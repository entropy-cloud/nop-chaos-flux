# RadioGroup 单选组

> INP-14 · 输入 · 平台 W/M · kind input · valueKind scalar · a11y `radiogroup`
> 继承：BaseProps、FieldProps、OptionProps、A11yProps

## 用途

互斥选择：状态、类型、套餐、布局、风险级别。它也是 `SegmentedControl`、按钮组、卡片选择、标签选择的统一实现（`variant`）。

## 值模型

`T | null`。空值 `null`（未选择），不是第一个选项。`normalize`：值必须存在于选项；除非 `allowCustom`，否则不存在则置空并报错。

## 属性

### 继承

- `FieldProps`、`OptionProps`。

### 专有

| 属性           | 类型                                                        | 默认           | 说明                 |
| -------------- | ----------------------------------------------------------- | -------------- | -------------------- |
| `variant`      | `'default' \| 'segmented' \| 'button' \| 'card' \| 'chips'` | `'default'`    | 外观；不改变值模型。 |
| `direction`    | `'horizontal' \| 'vertical'`                                | `'horizontal'` | 排列方向。           |
| `columns`      | `number \| Responsive`                                      | —              | 网格列数。           |
| `allowClear`   | `boolean`                                                   | `false`        | 允许取消选择。       |
| `optionRender` | `(option, state) => ReactNode`                              | —              | 自定义选项内容。     |

## 事件

`onChange(T | null, context)`。

## 插槽

`option`、`empty`、`loading`。

## 状态与变体

`idle`、`hover`、`focus`、`checked`、`disabled`、`readOnly`、`error`。`segmented` 用于少量选项；`card` 用于套餐/方案对比。

## 键盘与可访问性

- `role="radiogroup"`；每个选项 `role="radio"`。
- roving tabindex：Tab 进入选中项（或第一项），方向键移动并选择，Home/End 到首尾。
- 组有可访问名；选项有文本标签。
- 卡片变体的整卡可点击，但内部链接/按钮不触发选择。

## 平台适配

- 移动端分段控件可横向滚动；卡片转单列或横滑。
- 触控目标 ≥ 44×44。

## 组合与相关控件

- 多选 → `CheckboxGroup`。
- 开关 → `Switch`。
- 套餐选择 → `PlanSelector` 模式。

## 反例与边界

- 不用单选组做多选。
- 不默认选中第一项来“省事”；需要默认值时显式设置 `defaultValue`。
- 不用颜色区分选项而不给文本。
