# Form 表单

> FRM-01 · 表单 · 平台 W/M · kind composite · valueKind record · a11y `form`
> 继承：BaseProps、LayoutProps、A11yProps

## 用途

值收集、校验、提交、重置、错误汇总、脏检查。它是表单状态的唯一所有者；子控件通过 `FieldContext` 读写，不各自持有表单值。

## 值模型

`Record<string, unknown>`。初始值 `initialValues`，当前值 `values`。提交时返回同一结构；服务端错误按 `path` 映射回字段。

## 属性

### 继承

- `LayoutProps`：`direction`、`gap`、`columns` 等。

### 专有

| 属性                       | 类型                                                         | 默认         | 说明                     |
| -------------------------- | ------------------------------------------------------------ | ------------ | ------------------------ |
| `initialValues`            | `Record<string, unknown>`                                    | `{}`         | 初始值。                 |
| `values`                   | `Record<string, unknown>`                                    | —            | 受控值。                 |
| `onValuesChange`           | `(changed, all, context) => void`                            | —            | 值变化。                 |
| `onFieldsChange`           | `(changedFields, allFields) => void`                         | —            | 字段状态变化。           |
| `onSubmit`                 | `(values, context) => void \| Promise<void \| SubmitResult>` | —            | 提交。                   |
| `onFinishFailed`           | `(errors: FieldError[], values) => void`                     | —            | 校验失败。               |
| `onReset`                  | `(values) => void`                                           | —            | 重置。                   |
| `onDirtyChange`            | `(dirty: boolean) => void`                                   | —            | 脏状态变化。             |
| `layout`                   | `'horizontal' \| 'vertical' \| 'inline'`                     | `'vertical'` | 布局。                   |
| `labelPosition`            | `'top' \| 'start' \| 'end' \| 'hidden'`                      | `'top'`      | 标签位置。               |
| `labelWidth`               | `number \| string`                                           | `120`        | 标签宽度（horizontal）。 |
| `colon`                    | `boolean`                                                    | `true`       | 标签冒号。               |
| `columns`                  | `number \| Responsive`                                       | `1`          | 栅格列数。               |
| `size`                     | `Size`                                                       | `'md'`       | 控件默认尺寸。           |
| `variant`                  | `string`                                                     | `'default'`  | 控件默认外观。           |
| `disabled`                 | `boolean`                                                    | `false`      | 全局禁用。               |
| `readOnly`                 | `boolean`                                                    | `false`      | 全局只读。               |
| `loading`                  | `boolean`                                                    | `false`      | 提交中。                 |
| `validateOn`               | `'change' \| 'blur' \| 'submit' \| 'manual'`                 | `'submit'`   | 默认校验时机。           |
| `scrollToError`            | `boolean`                                                    | `true`       | 提交失败滚动到首个错误。 |
| `errorSummary`             | `boolean`                                                    | `true`       | 顶部错误汇总（带跳转）。 |
| `showActions`              | `boolean`                                                    | `true`       | 默认动作区。             |
| `actions`                  | `ReactNode \| ActionConfig[]`                                | 提交/重置    | 动作区。                 |
| `submitText` / `resetText` | `ReactNode`                                                  | i18n         | 按钮文案。               |
| `preserve`                 | `boolean`                                                    | `true`       | 字段卸载后保留值。       |
| `autoComplete`             | `string`                                                     | `'off'`      | 表单级自动填充。         |

## 事件

`onSubmit`、`onFinishFailed`、`onValuesChange`、`onFieldsChange`、`onReset`、`onDirtyChange`。

## 插槽

`header`、`default`、`actions`、`errorSummary`、`footer`。

## 状态与变体

`idle`、`dirty`、`validating`、`submitting`、`success`、`error`、`disabled`、`readOnly`；`horizontal`、`vertical`、`inline`。

## 键盘与可访问性

- 原生 `form`；标题用 heading，不用 `aria-label` 替代可见标题。
- Enter 提交只在单行输入且无 `submitOnEnter` 冲突时；多行文本 Enter 换行。
- 错误汇总在提交失败后出现，`role="alert"`，每条错误是链接，跳到字段并聚焦。
- 字段用 `aria-invalid`、`aria-describedby` 关联错误与说明。
- 不使用自动聚焦作为默认；首个错误优先。
- 提交按钮 `type="submit"`；禁用只用于提交中，不用来掩盖校验错误。

## 平台适配

- Mobile：单列、标签在上、动作区吸底（键盘避让）、提交按钮全宽。
- 长表单分节或 `Wizard`；不把 40 个字段堆一页。
- 触控目标 ≥ 44×44。

## 组合与相关控件

- 多步 → `Wizard`。
- 查询 → `SearchForm` 模式。
- 可编辑表 → `Table.editMode` + `Form`。
- 条件 → `ConditionBuilder`。
- 弹层编辑 → `Overlay` + `Form`。

## 反例与边界

- 不在控件内部私存表单值。
- 不在提交失败时清空输入。
- 不用 `disabled` 隐藏校验错误。
- 不在表单里嵌套另一个 `form`。
