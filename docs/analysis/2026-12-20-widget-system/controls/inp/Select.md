# Select 选择器

> INP-16 · 输入 · 平台 W/M · kind input · valueKind scalar/array · a11y `combobox + listbox`（树形为 `treeview`）
> 继承：BaseProps、FieldProps、InputProps、OptionProps、PopupProps、A11yProps

## 用途

从选项中选择一个或多个值。它是全平台唯一的选择控件：单选、多选、标签、组合框、树选择、级联选择都由同一个契约的 `type` 与 `optionsMode` 表达。它不负责远程实体检索的业务语义（用 `EntityPicker` 模式 + `OptionsSource.adapter`）。

## 值模型

| `type`     | 值                    |
| ---------- | --------------------- |
| `single`   | `T \| null`           |
| `multiple` | `T[]`                 |
| `tags`     | `T[]`（可包含创建项） |

空值：`single` 为 `null`，其余为 `[]`。`normalize`：去重、保持选项顺序、`maxTagCount` 只影响展示、过滤不存在且不允许保留的值。

## 属性

### 继承

- `FieldProps`、`InputProps`、`OptionProps`、`PopupProps`。

### 专有

| 属性                   | 类型                                                 | 默认                 | 说明                            |
| ---------------------- | ---------------------------------------------------- | -------------------- | ------------------------------- |
| `type`                 | `'single' \| 'multiple' \| 'tags'`                   | `'single'`           | 值模型判别键。                  |
| `optionsMode`          | `'flat' \| 'tree' \| 'cascade'`                      | `'flat'`             | 选项结构。                      |
| `searchable`           | `boolean`                                            | 控件决定             | 可搜索；异步时触发 `onSearch`。 |
| `tokenSeparators`      | `string[]`                                           | `[',']`              | `tags` 模式的分隔符。           |
| `maxTagCount`          | `number \| 'responsive'`                             | —                    | 多选标签显示上限。              |
| `tagRender`            | `(option, onRemove) => ReactNode`                    | —                    | 自定义标签。                    |
| `selectAll`            | `boolean`                                            | `false`              | 多选全选入口。                  |
| `showCheckedStrategy`  | `'parent' \| 'child' \| 'all'`                       | `'child'`            | 树形复选返回策略。              |
| `treeCheckable`        | `boolean`                                            | `false`              | 树形复选框。                    |
| `treeDefaultExpandAll` | `boolean`                                            | `false`              | 树形默认展开。                  |
| `changeOnSelect`       | `boolean`                                            | `false`              | 级联：选中任一级即提交。        |
| `displayRender`        | `(labels, selected) => ReactNode`                    | `labels.join(' / ')` | 级联展示。                      |
| `optionRender`         | `(option, state) => ReactNode`                       | —                    | 自定义选项。                    |
| `groupBy`              | `string \| ((option) => string)`                     | —                    | 分组。                          |
| `footer`               | `ReactNode`                                          | —                    | 下拉底部（创建、管理、统计）。  |
| `onReachEnd`           | `() => void`                                         | —                    | 下拉滚动到底；用于异步分页。    |
| `onCreate`             | `(input: string) => Option<T> \| Promise<Option<T>>` | —                    | `tags` 创建选项。               |

## 事件

`onChange(value, context)`、`onSearch(keyword)`、`onOpenChange(open, reason)`、`onScroll(event)`、`onReachEnd()`、`onCreate(input)`、`onDeselect(option)`。

## 插槽

`tag`、`option`、`empty`、`loading`、`footer`、`dropdownHeader`、`prefix`、`suffix`、`clear`。

## 状态与变体

`idle`、`focus`、`open`、`filled`、`searching`、`loading`、`empty`、`error`、`disabled`、`readOnly`。`variant`：`default`、`outline`、`ghost`。移动端呈现为 `sheet` 或滚轮。

## 键盘与可访问性

- 组合框：触发器 `combobox`，列表 `listbox`；树形为 `treeview`。
- ↑↓ 移动，Enter 选择，Esc 关闭，Backspace 在多选中删除最后一项，Home/End 到首尾。
- `aria-expanded`、`aria-controls`、`aria-activedescendant`；多选用 `aria-multiselectable`。
- 已选标签有“移除 X”的可访问名。
- 虚拟列表时 `aria-setsize`/`aria-posinset` 必须正确。

## 平台适配

- 移动端 `presentation: auto`：单选→底部 sheet；多选→全屏 sheet；树/级联→可钻取列表。
- 软键盘弹起时保持高亮项可见。
- 触控目标 ≥ 44×44。

## 组合与相关控件

- 固定少量互斥 → `RadioGroup`。
- 固定少量多选 → `CheckboxGroup`。
- 自动完成/实体检索 → `EntityPicker` 模式。
- 标签自由输入 → `TagInput`。
- 级联地址 → `AddressField` 模式。

## 反例与边界

- 不在 `type` 之外再用 `multiple` 布尔；`type` 是唯一判别。
- 不把大批量数据一次性塞进 `options`；用 `OptionsSource.async`。
- 不用 `Select` 编辑结构化对象；用 `SubForm`。
- 不在搜索时清空已选值。
