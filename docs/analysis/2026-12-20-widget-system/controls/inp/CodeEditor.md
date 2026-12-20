# CodeEditor 代码编辑器

> INP-20 · 输入 · 平台 W（M: readOnly 优先） · kind input · valueKind scalar · a11y `textbox[multiline]`
> 继承：BaseProps、FieldProps、InputProps、A11yProps

## 用途

代码、JSON、公式、SQL、YAML、XML、Markdown 源码的结构化编辑：高亮、补全、诊断、格式化、折叠。它不是富文本，也不是单纯的高亮展示（只读时用 `readOnly`）。

## 值模型

`string`。空值 `''`。`output` 恒为字符串；结构化校验通过 `diagnostics` 或 `jsonSchema` 上报，不改变值。

## 属性

### 继承

- `FieldProps`、`InputProps`。

### 专有

| 属性                      | 类型                                                                                                           | 默认          | 说明                  |
| ------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------- | --------------------- |
| `language`                | `'plaintext' \| 'json' \| 'javascript' \| 'typescript' \| 'sql' \| 'xml' \| 'yaml' \| 'markdown' \| 'formula'` | `'plaintext'` | 语言模式。            |
| `theme`                   | `'light' \| 'dark' \| 'auto'`                                                                                  | `'auto'`      | 主题。                |
| `lineNumbers`             | `boolean`                                                                                                      | `true`        | 行号。                |
| `foldGutter`              | `boolean`                                                                                                      | `true`        | 代码折叠。            |
| `highlightActiveLine`     | `boolean`                                                                                                      | `true`        | 当前行高亮。          |
| `autocompletion`          | `boolean`                                                                                                      | `true`        | 自动补全。            |
| `diagnostics`             | `boolean`                                                                                                      | `true`        | 语法/模式诊断。       |
| `jsonSchema`              | `unknown`                                                                                                      | —             | JSON 校验 schema。    |
| `formatOnPaste`           | `boolean`                                                                                                      | `false`       | 粘贴时格式化。        |
| `formatOnSave`            | `boolean`                                                                                                      | `false`       | Ctrl/Cmd+S 时格式化。 |
| `minHeight` / `maxHeight` | `number \| string`                                                                                             | `120` / —     | 编辑区高度。          |
| `tabSize`                 | `number`                                                                                                       | `2`           | 缩进宽度。            |
| `onDiagnostics`           | `(items: Diagnostic[]) => void`                                                                                | —             | 诊断结果。            |
| `onFormat`                | `(value: string) => void`                                                                                      | —             | 格式化后。            |

## 事件

`onChange`、`onFocus`、`onBlur`、`onDiagnostics`、`onFormat`、`onSave`（Ctrl/Cmd+S）。

## 插槽

`toolbar`、`footer`、`diagnostics`、`status`。

## 状态与变体

`idle`、`focus`、`error`（诊断错误）、`warning`、`disabled`、`readOnly`、`formatting`。

## 键盘与可访问性

- 编辑区是 `textbox` + `aria-multiline`；行号不是内容。
- Tab 插入缩进；Esc 后 Tab 离开编辑器（提供“Tab 捕获”切换）。
- 诊断错误通过 `aria-describedby` 与状态区播报；不逐键播报。
- 只读时提供“复制全部”按钮与可选择的文本。
- 移动端默认 `readOnly` 或精简编辑；完整编辑标记 `adapted`。

## 平台适配

- Web 全功能；移动端只读优先，编辑时关闭自动补全与悬浮提示。
- 软键盘避让；横向滚动而不是折行（`wordWrap` 可配）。
- 触控目标：工具栏按钮 ≥ 44×44。

## 组合与相关控件

- 富文本 → `RichTextEditor`。
- JSON 展示 → `Text(format='json')` 或只读 `CodeEditor`。
- 公式 → `FormulaEditor` 可由 `CodeEditor(language='formula')` + 函数提示实现。
- 差异 → `DiffViewer`。

## 反例与边界

- 不用代码编辑器编辑普通短文本。
- 不把诊断当校验的唯一来源；表单仍有 `rules`。
- 不在移动端强行提供完整 IDE 体验；声明支持等级。
