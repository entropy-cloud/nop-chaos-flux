# TextArea 多行文本

> INP-02 · 输入 · 平台 W/M · kind input · valueKind scalar · a11y `textbox[multiline]`
> 继承：BaseProps、FieldProps、InputProps、A11yProps

## 用途

多行纯文本输入：备注、描述、审计原因、地址、SQL/JSON 片段（非专业编辑器场景）。它不是富文本编辑器，也不是代码编辑器。

## 值模型

`string`。空值 `''`。不自动 trim，除非 `trim = true`。

## 属性

### 继承

- `FieldProps`、`InputProps`。

### 专有

| 属性            | 类型                                                | 默认         | 说明                              |
| --------------- | --------------------------------------------------- | ------------ | --------------------------------- |
| `rows`          | `number`                                            | `3`          | 初始行数。                        |
| `autoSize`      | `boolean \| { minRows?: number; maxRows?: number }` | `false`      | 随内容增高；超过 `maxRows` 滚动。 |
| `resize`        | `'none' \| 'vertical' \| 'horizontal' \| 'both'`    | `'vertical'` | 用户可调整方向。                  |
| `submitOnEnter` | `boolean`                                           | `false`      | 回车提交；此时 Shift+Enter 换行。 |
| `onSubmit`      | `(value: string, event) => void`                    | —            | 提交回调。                        |
| `footer`        | `ReactNode`                                         | —            | 底部区域（计数、提示、操作）。    |

## 事件

`onChange`、`onSubmit`、`onResize`（尺寸变化）。

## 插槽

`footer`、`count`、`clear`。

## 状态与变体

`idle`、`focus`、`filled`、`error`、`warning`、`disabled`、`readOnly`。

## 键盘与可访问性

- 多行 `textbox`；`submitOnEnter` 时必须说明快捷键。
- 自动增高不得导致页面跳动；滚动锚点保持在光标处。
- 错误与计数关联方式同 `TextInput`。

## 平台适配

- 移动端键盘避让 `padding` 或 `scroll`；输入区不得被键盘遮挡。
- 自动增高在移动端设 `maxRows`，避免无限增长。

## 组合与相关控件

- 富文本 → `RichTextEditor`。
- 代码/JSON → `CodeEditor`。
- 备注/原因 → 常与 `Overlay`、`Form` 组合。

## 反例与边界

- 不用 `TextArea` 编辑结构化数据；用 `CodeEditor` 或专用控件。
- 不在 `submitOnEnter` 时允许多行内容无提示。
