# Field 字段

> FRM-02 · 表单 · 平台 W/M · kind composite · valueKind 继承子控件 · a11y `group`
> 继承：BaseProps、FieldProps、LayoutProps、A11yProps

## 用途

所有表单控件的统一外壳：标签、必填、说明、帮助、错误、状态、布局、权限。它把子控件与 `FormStore` 连接起来；控件本身不接触表单。

## 值模型

继承子控件（`valueKind` 由子控件声明）。`Field` 负责路径绑定、校验与错误映射，不改变值。

## 属性

### 继承

- `FieldProps`：`label`、`labelPosition`、`placeholder`、`required`、`rules`、`validateOn`、`error`、`description`、`hint` 等。
- `LayoutProps`：`span`、`offset`、`order`。

### 专有

| 属性                                      | 类型                                   | 默认         | 说明                                         |
| ----------------------------------------- | -------------------------------------- | ------------ | -------------------------------------------- |
| `name`                                    | `string`                               | `*`          | 字段路径；支持 `a.b[0].c`。                  |
| `path`                                    | `string`                               | `name`       | 显式路径（优先）。                           |
| `children`                                | `ReactNode`                            | `*`          | 子控件。                                     |
| `valuePropName`                           | `string`                               | `'value'`    | 子控件的值属性（如 `checked`、`fileList`）。 |
| `trigger`                                 | `string`                               | `'onChange'` | 子控件的值变化事件。                         |
| `normalize`                               | `(value, prev, all) => unknown`        | —            | 写入前规范化。                               |
| `format`                                  | `(value) => unknown`                   | —            | 读取时格式化。                               |
| `getValueProps`                           | `(value) => Record<string, unknown>`   | —            | 把值拆成多个子属性。                         |
| `dependencies`                            | `string[]`                             | `[]`         | 依赖字段；变化时重新渲染/校验。              |
| `shouldUpdate`                            | `boolean \| ((prev, next) => boolean)` | `false`      | 是否在任意变化时重渲染。                     |
| `visibleOn` / `disabledOn` / `requiredOn` | `string \| boolean`                    | —            | 表达式联动。                                 |
| `extra`                                   | `ReactNode`                            | —            | 控件下方的附加说明。                         |
| `tooltip`                                 | `ReactNode`                            | —            | 标签旁的帮助提示。                           |
| `status`                                  | `Status`                               | 继承         | 语义状态。                                   |
| `layout`                                  | `'horizontal' \| 'vertical'`           | 继承         | 单字段布局覆盖。                             |
| `span`                                    | `number \| Responsive`                 | —            | 栅格跨度。                                   |

## 事件

`onValueChange(value, context)`（旁路）、`onErrorChange(error)`、`onDependencyChange(deps)`。

## 插槽

`label`、`tooltip`、`default`、`description`、`error`、`extra`、`suffix`。

## 状态与变体

`pristine`、`touched`、`dirty`、`validating`、`valid`、`invalid`、`warning`、`disabled`、`readOnly`、`hidden`。

## 键盘与可访问性

- 标签用 `for` 关联子控件；错误与描述用 `aria-describedby`；`aria-invalid`；必填用 `aria-required` + 文本提示。
- 错误出现时用 `role="alert"` 或关联的 live region；不抢焦点，除非提交汇总跳转。
- 分组字段（单选组、复选组）用 `group` + `aria-labelledby`。
- 标签不可点击时不要伪造 `for`。

## 平台适配

- 移动端默认纵向、标签在上；错误在控件下方；避免长标签挤压输入。
- 必填标记与说明在 200% 字号下不截断。

## 组合与相关控件

- 字段组 → `Fieldset`。
- 数组 → `ArrayField`。
- 子表单 → `SubForm`。
- 条件规则 → `ConditionBuilder`。

## 反例与边界

- 不在字段里再包一个字段。
- 不让子控件自己渲染标签与错误。
- 不把 `name` 当 DOM id；内部生成稳定 id。
- 不在 `visibleOn=false` 时仍参与校验（除非 `preserve` 明确要求）。
