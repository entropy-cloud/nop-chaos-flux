# Popconfirm 气泡确认

> FBK-05 · 反馈 · 平台 W/M · kind feedback · valueKind none · a11y `alertdialog`
> 继承：BaseProps、PopupProps、A11yProps

## 用途

在触发元素旁做轻量确认：删除、停用、提交、覆盖。它是危险动作的前置拦截，不是表单容器。

## 值模型

无值。`onConfirm` / `onCancel` 上报结果。

## 属性

### 继承

- `PopupProps`：`open`、`defaultOpen`、`onOpenChange`、`trigger`、`placement`、`dismissOnEsc`、`dismissOnOutside`、`returnFocus`。

### 专有

| 属性             | 类型                          | 默认       | 说明                           |
| ---------------- | ----------------------------- | ---------- | ------------------------------ |
| `title`          | `ReactNode`                   | `*`        | 确认问题。                     |
| `description`    | `ReactNode`                   | —          | 补充说明（后果、影响范围）。   |
| `confirmText`    | `ReactNode`                   | i18n“确认” | 确认按钮。                     |
| `cancelText`     | `ReactNode`                   | i18n“取消” | 取消按钮。                     |
| `onConfirm`      | `() => void \| Promise<void>` | `*`        | 确认；异步时 loading。         |
| `onCancel`       | `() => void`                  | —          | 取消。                         |
| `confirmLoading` | `boolean`                     | `false`    | 外部加载。                     |
| `tone`           | `Tone`                        | `'danger'` | 确认按钮语义。                 |
| `icon`           | `ReactNode`                   | 警告图标   | 图标。                         |
| `showCancel`     | `boolean`                     | `true`     | 显示取消。                     |
| `disabled`       | `boolean`                     | `false`    | 禁用触发。                     |
| `error`          | `Error \| string`             | —          | 确认失败信息；失败时保持打开。 |

## 事件

`onConfirm`、`onCancel`、`onOpenChange`。

## 插槽

`title`、`description`、`icon`、`actions`、`trigger`。

## 状态与变体

`closed`、`open`、`confirming`、`error`、`disabled`。

## 键盘与可访问性

- `alertdialog` 语义；打开时焦点进入取消按钮（破坏性动作的默认安全选择），或按 `initialFocus` 指定。
- Tab 在确认/取消间循环；Esc 取消；关闭后焦点归还触发元素。
- 确认异步失败时保持打开，显示错误，焦点回到确认按钮。
- 标题与描述正确关联；错误用 `role="alert"`。

## 平台适配

- 移动端长文本改为 `Overlay actionSheet`；短确认保留气泡。
- 触控目标 ≥ 44×44；气泡不得超出视口。

## 组合与相关控件

- 复杂确认（原因、附件）→ `Overlay` + `Form`。
- 提示 → `Tooltip`。
- 菜单动作 → `DropdownMenu` 内的危险项 + `Popconfirm`。

## 反例与边界

- 不用 `Popconfirm` 承载输入表单。
- 不用它做非破坏性操作。
- 不把确认按钮默认聚焦在危险动作上。
