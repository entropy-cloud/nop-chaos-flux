# DiffViewer 差异查看

> DAT-12 · 数据 · 平台 W/M · kind data · valueKind scalar · a11y `region + text`
> 继承：BaseProps、A11yProps

## 用途

比较两段文本/代码/配置：审计前后值、版本对比、配置变更、合并冲突。它是只读视图，不是编辑器。

## 值模型

`{ oldValue: string; newValue: string }`，或直接 `value: string`（统一 diff 文本）。

## 属性

| 属性               | 类型                           | 默认          | 说明             |
| ------------------ | ------------------------------ | ------------- | ---------------- |
| `oldValue`         | `string`                       | `*`           | 旧文本。         |
| `newValue`         | `string`                       | `*`           | 新文本。         |
| `language`         | `string`                       | `'plaintext'` | 语法高亮语言。   |
| `mode`             | `'split' \| 'inline'`          | `'split'`     | 并排或内联。     |
| `contextLines`     | `number`                       | `3`           | 上下文行数。     |
| `ignoreWhitespace` | `boolean`                      | `false`       | 忽略空白差异。   |
| `ignoreCase`       | `boolean`                      | `false`       | 忽略大小写。     |
| `wordWrap`         | `boolean`                      | `false`       | 自动换行。       |
| `showLineNumbers`  | `boolean`                      | `true`        | 行号。           |
| `collapsed`        | `boolean`                      | `false`       | 折叠未变化区域。 |
| `onCollapseChange` | `(collapsed: boolean) => void` | —             | 折叠变化。       |
| `renderContent`    | `(line, side) => ReactNode`    | —             | 自定义行内容。   |
| `loading`          | `boolean`                      | `false`       | 加载。           |
| `error`            | `Error`                        | —             | 错误。           |

## 事件

`onCollapseChange`、`onLineClick`。

## 插槽

`header`、`lineNumber`、`content`、`empty`、`loading`、`footer`。

## 状态与变体

`split`、`inline`、`collapsed`、`wordWrap`、`loading`、`error`、`noChanges`。

## 键盘与可访问性

- 区域有标题“差异：旧值 vs 新值”；每行有可读文本，新增/删除有“新增/删除”前缀，不只靠红绿。
- 可聚焦滚动区域，方向键/PageUp/PageDown 滚动。
- 折叠按钮可键盘操作，`aria-expanded`。
- 对超长文件提供摘要（新增 n 行、删除 m 行）与“跳到下一处变化”。

## 平台适配

- Mobile 默认 `inline`；横向滚动并排模式。
- 等宽字体、可换行；触控目标用于折叠按钮。

## 组合与相关控件

- 审计 → `AuditTrail` 模式。
- 代码编辑 → `CodeEditor`。
- 合并冲突 → `DiffViewer` + 选择动作。

## 反例与边界

- 不用 `DiffViewer` 编辑内容。
- 不对二进制文件做文本 diff；给出元数据。
- 不隐藏“无差异”的结果。
