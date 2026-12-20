# Text 文本

> DSP-01 · 展示 · 平台 W/M · kind display · valueKind none · a11y 取决于语义
> 继承：BaseProps、A11yProps

## 用途

排版原语：标题、正文、说明、标签、代码、数字、Markdown/HTML 的安全只读渲染。它是“读”的控件，不接收输入（输入用 `TextInput` 或 `TextArea`）。

## 值模型

无值。内容通过 `content`（ReactNode）或 children 提供。

## 属性

### 继承

- `BaseProps`。

### 专有

| 属性         | 类型                                                                                                   | 默认      | 说明                                      |
| ------------ | ------------------------------------------------------------------------------------------------------ | --------- | ----------------------------------------- |
| `content`    | `ReactNode`                                                                                            | —         | 文本内容；与 children 二选一。            |
| `variant`    | `'body' \| 'caption' \| 'label' \| 'h1' \| 'h2' \| 'h3' \| 'h4' \| 'h5' \| 'h6' \| 'code' \| 'number'` | `'body'`  | 排版语义；标题同时产生对应 heading 元素。 |
| `format`     | `'plain' \| 'markdown' \| 'html' \| 'json'`                                                            | `'plain'` | 内容格式；`html`/`markdown` 必须清洗。    |
| `tone`       | `Tone`                                                                                                 | 继承      | 语义色。                                  |
| `size`       | `Size`                                                                                                 | 继承      | 字号。                                    |
| `weight`     | `'regular' \| 'medium' \| 'semibold' \| 'bold'`                                                        | 继承      | 字重。                                    |
| `align`      | `'start' \| 'center' \| 'end' \| 'justify'`                                                            | `'start'` | 对齐。                                    |
| `truncate`   | `boolean \| { lines?: number; tooltip?: boolean }`                                                     | `false`   | 截断；多行用 `lines`。                    |
| `copyable`   | `boolean \| { text?: string; onCopy?: () => void }`                                                    | `false`   | 复制按钮。                                |
| `code`       | `boolean`                                                                                              | `false`   | 行内代码样式。                            |
| `selectable` | `boolean`                                                                                              | `true`    | 可选择文本。                              |

## 事件

`onCopy`（复制成功）、`onLinkClick`（渲染 Markdown/HTML 内的链接时）。

## 插槽

`default`、`prefix`、`suffix`、`copy`。

## 状态与变体

`tone` 与 `variant` 正交；`truncate` 有 `tooltip` 时展开全文。`format = 'html'` 必须经过白名单清洗，禁止脚本、事件属性、`javascript:` URL。

## 键盘与可访问性

- `variant = h1..h6` 必须产生真实 heading，保证页面标题层级连续。
- `copyable` 的按钮有可访问名；复制结果播报。
- 截断时保留完整可访问名，或用 `tooltip` 提供全文。
- 纯装饰文本不设置 `role`。

## 平台适配

- 移动端长文本可选中、可复制；截断行数按断点。
- 200% 字号下不截断关键信息。

## 组合与相关控件

- 可编辑文本 → `TextInput` / `TextArea`。
- 键值展示 → `Descriptions`。
- 富文本展示 → `RichTextEditor readOnly` 或 `Text(format='html')`。

## 反例与边界

- 不用 `Text` 加粗大字号来伪造 heading。
- 不渲染未清洗 HTML。
- 不用 `Text` 承担表单标签；用 `Field.label`。
