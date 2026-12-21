# SubForm 子表单

> FRM-05 · 表单 · 平台 W/M · kind composite · valueKind record · a11y `group`
> 继承：BaseProps、FieldProps、LayoutProps、A11yProps

## 用途

嵌套对象：地址、联系人、账户信息、配置块。它复用父表单的校验与布局，只改变值的路径前缀；不创建第二个 `FormStore`。

## 值模型

`Record<string, unknown>`。空值 `{}`。路径为父路径 + 子路径，例如 `customer.address.city`。

## 属性

### 继承

- `FieldProps`、`LayoutProps`。

### 专有

| 属性                   | 类型                                       | 默认       | 说明             |
| ---------------------- | ------------------------------------------ | ---------- | ---------------- |
| `name`                 | `string`                                   | `*`        | 对象路径。       |
| `title`                | `ReactNode`                                | —          | 子表单标题。     |
| `description`          | `ReactNode`                                | —          | 说明。           |
| `children`             | `ReactNode`                                | `*`        | 子字段。         |
| `layout`               | `'horizontal' \| 'vertical'`               | 继承       | 布局。           |
| `columns`              | `number \| Responsive`                     | 继承       | 列数。           |
| `mode`                 | `'inline' \| 'modal' \| 'drawer'`          | `'inline'` | 编辑形态。       |
| `open` / `defaultOpen` | `boolean`                                  | `false`    | 弹层编辑。       |
| `onOpenChange`         | `(open: boolean) => void`                  | —          | 弹层开关。       |
| `onSave`               | `(value: Record<string, unknown>) => void` | —          | 弹层保存。       |
| `summaryRender`        | `(value) => ReactNode`                     | —          | 弹层模式的摘要。 |
| `collapsible`          | `boolean`                                  | `false`    | 可折叠。         |
| `defaultCollapsed`     | `boolean`                                  | `false`    | 默认折叠。       |
| `errors`               | `Record<string, FieldError>`               | 表单       | 子字段错误。     |

## 事件

`onOpenChange`、`onSave`、`onFieldChange(path, value)`。

## 插槽

`title`、`description`、`default`、`actions`、`summary`、`error`。

## 状态与变体

`inline`、`modal`、`drawer`、`collapsed`、`dirty`、`error`、`disabled`、`readOnly`。

## 键盘与可访问性

- `group` + 标题；`fieldset/legend` 或 `aria-labelledby`。
- 弹层模式遵循 `Overlay` 的焦点陷阱与归还；保存失败保持打开。
- 子字段错误关联到各自控件；组级错误汇总。
- 折叠头是 disclosure 按钮。

## 平台适配

- 移动端长对象默认 `drawer` 或分段；短对象 inline。
- 弹层键盘避让；保存按钮吸底。

## 组合与相关控件

- 数组 → `ArrayField`。
- 步骤 → `Wizard`。
- 详情 → `Descriptions`。
- 弹层 → `Overlay`。

## 反例与边界

- 不创建独立表单 store。
- 不用 SubForm 重复父级字段。
- 不在弹层关闭时丢失未保存值而不提示。
