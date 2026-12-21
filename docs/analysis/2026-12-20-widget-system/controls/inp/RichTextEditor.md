# RichTextEditor 富文本编辑器

> INP-19 · 输入 · 平台 W/M · kind input · valueKind scalar · a11y `textbox[multiline] + toolbar`
> 继承：BaseProps、FieldProps、InputProps、A11yProps

## 用途

所见即所得的富文本：公告、邮件模板、合同条款、知识库。它不是代码编辑器，也不是 Markdown 预览器。

## 值模型

`string`。`output = 'html'` 时是清洗后的 HTML；`output = 'json'` 时是文档模型 JSON。空值 `''` 或空文档。输出必须始终经过 `sanitize`。

## 属性

### 继承

- `FieldProps`、`InputProps`。

### 专有

| 属性                      | 类型                                                                                                                                                                   | 默认      | 说明                         |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ---------------------------- |
| `output`                  | `'html' \| 'json'`                                                                                                                                                     | `'html'`  | 值格式。                     |
| `toolbar`                 | `'full' \| 'basic' \| 'minimal' \| string[]`                                                                                                                           | `'basic'` | 工具栏预置或自定义按钮列表。 |
| `modules`                 | `{ link?: boolean; image?: boolean; table?: boolean; codeBlock?: boolean; list?: boolean; alignment?: boolean; color?: boolean; mentions?: boolean; emoji?: boolean }` | 全开      | 能力开关。                   |
| `minHeight` / `maxHeight` | `number \| string`                                                                                                                                                     | `160` / — | 编辑区高度。                 |
| `placeholder`             | `string`                                                                                                                                                               | —         | 占位。                       |
| `maxLength`               | `number`                                                                                                                                                               | —         | 纯文本长度上限。             |
| `paste`                   | `'clean' \| 'plain' \| 'allow'`                                                                                                                                        | `'clean'` | 粘贴策略。                   |
| `uploadImage`             | `(file: File) => Promise<string>`                                                                                                                                      | —         | 图片上传适配器。             |
| `mentionSource`           | `OptionsSource`                                                                                                                                                        | —         | @ 提及数据源。               |
| `sanitize`                | `boolean`                                                                                                                                                              | 恒为 true | 输出清洗；不可关闭。         |
| `onReady`                 | `(editor) => void`                                                                                                                                                     | —         | 初始化完成。                 |

## 事件

`onChange(value, context)`、`onFocus`、`onBlur`、`onReady`、`onUploadError`。

## 插槽

`toolbar`、`toolbarStart`、`toolbarEnd`、`footer`、`mentionItem`。

## 状态与变体

`idle`、`focus`、`filled`、`error`、`disabled`、`readOnly`、`uploading`。

## 键盘与可访问性

- 编辑区 `role="textbox"` + `aria-multiline="true"`；工具栏是 `toolbar`，roving tabindex。
- 快捷键：Ctrl/Cmd+B/I/U、Ctrl+K 链接、Ctrl+Z/Y、Esc 关闭弹层。
- 工具栏按钮有可访问名与 `aria-pressed`（格式状态）。
- 粘贴时保留纯文本降级；图片有 alt 输入。
- 读屏播报格式变化与上传状态，但不逐字符播报。

## 平台适配

- 移动端工具栏精简、可横向滚动、吸顶；编辑区键盘避让。
- 图片/附件走移动端文件选择与相机。
- 触控目标 ≥ 44×44。

## 组合与相关控件

- 纯文本 → `TextArea`。
- Markdown/代码 → `CodeEditor`。
- 文档查看 → `DocumentViewer`。
- 邮件模板 → `RichTextEditor` + `TextField`（主题）。

## 反例与边界

- 不把未清洗 HTML 直接渲染；展示端同样清洗。
- 不用富文本编辑 JSON/公式。
- 不在粘贴时保留外部样式与脚本。
