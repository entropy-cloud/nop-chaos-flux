# 编辑器（editor / markdown-editor / code-editor / xlang-debug-editor）

> 三个文本编辑类表单字段：`editor`（TipTap 富文本，HTML/JSON 值）、`markdown-editor`（Markdown 源码编辑 + 实时预览）、`code-editor`（CodeMirror 代码/SQL/表达式编辑）。只读渲染 markdown 用展示型 `markdown`（`flux-renderers-content`，见 `content-display-components.md`），不是本页任何一个。 页末另附 `xlang-debug-editor`（xlang 在线调试工具，不是表单字段）。

通用表单项属性见 `../README.md#5-跨组件共性`；事件接动作的写法见 `../04-action-system.md`。

---

## Editor 富文本编辑器（`editor`）

TipTap 富文本字段，工具栏加粗/标题/列表/链接/图片等，值默认序列化为 HTML。

> 源码：`packages/flux-renderers-form-advanced/src/editor-renderer.tsx` · 契约：`packages/flux-renderers-form-advanced/src/editor-schemas.ts`

```jsonc
{
  "type": "editor",
  "name": "content",
  "label": "正文",
  "placeholder": "输入正文…",
  "toolbar": ["bold", "italic", "h1", "link"],
  "outputFormat": "html",
}
```

### Props

| 属性           | 类型                  | 默认值 | 说明                                                                |
| -------------- | --------------------- | ------ | ------------------------------------------------------------------- |
| `value`        | `string \| object`    | -      | 字段值：HTML 字符串（默认）或 TipTap JSON 文档（随 `outputFormat`） |
| `placeholder`  | `string`              | -      | 空文档占位文字（渲染在空段落上）                                    |
| `toolbar`      | `boolean \| string[]` | `true` | `false` 隐藏工具栏；数组按默认工具栏白名单过滤；只读态不渲染工具栏  |
| `outputFormat` | `'html' \| 'json'`    | `html` | 序列化格式：HTML 字符串或 TipTap JSON 文档                          |

工具栏按钮 id（`toolbar` 数组取值）：`bold`、`italic`、`underline`、`strike`、`h1`、`h2`、`bulletList`、`orderedList`、`code`、`blockquote`、`link`、`image`、`highlight`、`undo`、`redo`。

### 组件方法

| `component:<id>` | 参数 | 返回   | 说明                                     |
| ---------------- | ---- | ------ | ---------------------------------------- |
| `clear`          | -    | `void` | 清空为空字符串（同时取消挂起的防抖提交） |
| `focus`          | -    | `void` | 聚焦编辑器                               |

### 进阶

- **出入站净化**：载入与每次写回字段前都过 DOMPurify（`sanitizeHtml`）；`outputFormat: 'json'` 时对 TipTap 文档递归剥离不安全 `link` mark、丢弃不安全 `src` 的 `image` 节点。链接协议白名单 `http/https/mailto/tel`，工具栏输入不安全链接给行内报错而不是静默失败。
- HTML 输出为尾随防抖提交（300ms），失焦时同步 flush，保证 blur 校验/表单提交读到最新值；JSON 输出即时提交不防抖。编辑器持有焦点期间到达的外部 `setValue` 会排队、失焦后应用（不丢更新、不打断光标）。
- `image` 按钮仅支持 URL 输入（`src` 过安全校验，接受 `data:image` 类内联图），无上传通道。

---

## MarkdownEditor Markdown 编辑器（`markdown-editor`）

Markdown 源码 Textarea + 实时预览（预览复用注册的展示型 `markdown` 渲染器，保证预览/渲染一致性）。

> 源码：`packages/flux-renderers-form/src/renderers/markdown-editor-renderer.tsx`

```jsonc
{
  "type": "markdown-editor",
  "name": "doc",
  "label": "文档",
  "viewMode": "split",
  "toolbar": true,
  "placeholder": "输入 Markdown…",
}
```

### Props

| 属性          | 类型                             | 默认值  | 说明                                         |
| ------------- | -------------------------------- | ------- | -------------------------------------------- |
| `placeholder` | `string`                         | i18n    | 源码输入框占位文字                           |
| `viewMode`    | `'split' \| 'edit' \| 'preview'` | `split` | 分栏（移动端自动单列）/ 仅编辑 / 仅预览      |
| `toolbar`     | `boolean`                        | `true`  | Markdown 语法工具栏开关（只读/禁用时不渲染） |

### 组件方法

| `component:<id>` | 参数 | 返回   | 说明           |
| ---------------- | ---- | ------ | -------------- |
| `clear`          | -    | `void` | 清空为空字符串 |
| `focus`          | -    | `void` | 聚焦源码输入框 |

### 进阶

- 值结构：markdown 源码字符串（`stringAdapter`）。
- 工具栏按钮（对选区插入语法）：`bold` `italic` `strike` `code`｜`heading` `quote` `ul` `ol` `hr`｜`link` `image` `table`。
- 输入框高度随内容自动增长：`rows=8` 起步，上限 480px（超出内部滚动）。
- 预览区渲染异常时回退为纯文本展示（错误边界）。

---

## CodeEditor 代码编辑器（`code-editor`）

CodeMirror 6 编辑器，13 种语言模式；表达式/SQL 模式带补全与面板，支持 diff 双栏、静态高亮、全屏。**`unknownPropPolicy: closed`，只接受下表属性。**

> 源码：`packages/flux-code-editor/src/code-editor-renderer.tsx` · 契约：`packages/flux-code-editor/src/types.ts`

```jsonc
{
  "type": "code-editor",
  "name": "sqlText",
  "label": "查询 SQL",
  "language": "sql",
  "lineNumbers": true,
  "height": 300,
  "sqlConfig": {
    "dialect": "mysql",
    "uppercaseKeywords": true,
    "format": true,
  },
  "onEditorMount": { "action": "showToast", "args": { "message": "编辑器已挂载" } },
}
```

### Props

| 属性               | 类型                                                                                                                                                        | 默认值                          | 说明                                                                                                                                                                                   |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `language`         | `'expression' \| 'xlang' \| 'sql' \| 'json' \| 'javascript' \| 'typescript' \| 'html' \| 'css' \| 'plaintext' \| 'python' \| 'yaml' \| 'xml' \| 'markdown'` | 必填                            | 语言模式                                                                                                                                                                               |
| `mode`             | `'expression' \| 'template' \| 'code'`                                                                                                                      | -                               | 编辑器模式覆盖（如 template 模式）                                                                                                                                                     |
| `value`            | `string`                                                                                                                                                    | -                               | 初始/受控文本值                                                                                                                                                                        |
| `diffValue`        | `string`                                                                                                                                                    | -                               | 声明后切换为双栏 diff（左 `diffValue` / 右 `value`）MergeView                                                                                                                          |
| `colorize`         | `boolean`                                                                                                                                                   | `false`                         | 仅静态高亮 `<pre>` 只读渲染，不实例化编辑器（与 `readOnly` 正交）                                                                                                                      |
| `placeholder`      | `string`                                                                                                                                                    | -                               | 空内容占位                                                                                                                                                                             |
| `readOnly`         | `boolean`                                                                                                                                                   | `false`                         | 只读（`disabled` 同效）                                                                                                                                                                |
| `required`         | `boolean`                                                                                                                                                   | `false`                         | 必填校验                                                                                                                                                                               |
| `lineNumbers`      | `boolean`                                                                                                                                                   | 非 expression 为 `true`         | 行号                                                                                                                                                                                   |
| `folding`          | `boolean`                                                                                                                                                   | `false`                         | 代码折叠                                                                                                                                                                               |
| `autoHeight`       | `boolean`                                                                                                                                                   | expression 为 `true`            | 高度随内容增长                                                                                                                                                                         |
| `allowFullscreen`  | `boolean`                                                                                                                                                   | `false`                         | 全屏按钮                                                                                                                                                                               |
| `height`           | `number \| string`                                                                                                                                          | expression `'auto'`，其余 `300` | 编辑器高度                                                                                                                                                                             |
| `width`            | `number \| string`                                                                                                                                          | `'100%'`                        | 编辑器宽度（数字按 px）                                                                                                                                                                |
| `editorTheme`      | `'light' \| 'dark'`                                                                                                                                         | 跟随宿主色彩模式                | 配色主题                                                                                                                                                                               |
| `expressionConfig` | `object`                                                                                                                                                    | -                               | expression 模式：`variables`（含 `source: 'scope'` 引用）、`functions`（含 `source: 'builtin'`）、`showFriendlyNames`、`lint`、`showFunctionDocs`                                      |
| `sqlConfig`        | `object`                                                                                                                                                    | -                               | sql 模式：`tables`（含 `source: 'scope'`）、`dialect`（`standard/mysql/postgresql/sqlite/mssql`）、`keywords`、`uppercaseKeywords`、`format`、`execution`、`snippets`、`variablePanel` |
| `options`          | `object`                                                                                                                                                    | -                               | 附加编辑器选项透传                                                                                                                                                                     |

### 事件

| 事件                 | payload                | 说明                                                                                                   |
| -------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------ |
| `onChange`           | `string`               | 编辑器值变化                                                                                           |
| `onFocus` / `onBlur` | -                      | 焦点进入/离开。renderer 显式声明的事件（WI7 通用字段事件词表仅 onChange/onBlur，此处为例外声明，合法） |
| `onEditorMount`      | `{ editorId: string }` | CodeMirror EditorView（或 MergeView）挂载完成后                                                        |

### 组件方法

| `component:<id>` | 参数 | 返回      | 说明                                                            |
| ---------------- | ---- | --------- | --------------------------------------------------------------- |
| `clear`          | -    | `void`    | 清空为空字符串                                                  |
| `reset`          | -    | `void`    | 重置为初始值                                                    |
| `focus`          | -    | `void`    | 聚焦编辑器                                                      |
| `getEditorView`  | -    | `unknown` | 返回底层 CodeMirror `EditorView` 实例（不可序列化的不透明句柄） |

### 进阶

- expression 模式补全来自 `expressionConfig.variables/functions`（数组或 `source` 引用）；SQL 模式补全来自 `sqlConfig.tables`。lint 仅 expression 模式生效。
- 三种渲染形态互斥优先级：`diffValue` 声明 → 双栏 MergeView；否则 `colorize: true` → 静态高亮只读；否则可编辑 `EditorView`。
- sql 模式配置了 `format` / `snippets` / `variablePanel.enabled` / `execution.enabled` 之一时出现 SQL 工具栏（格式化、代码片段、变量面板、执行）；`execution.enabled` 且 `showPreview` 非 `false` 时，执行后显示结果面板。
- `height: 'auto'` + `autoHeight: true` 是 expression 字段（如表达式编辑器嵌入表单行）的典型组合。

---

## XlangDebugEditor 在线调试编辑器（`xlang-debug-editor`）

> xlang 源码的在线调试工作台：CodeMirror 编辑器 + 断点 gutter + 调试面板，经 WebSocket 网关连接后端调试器。它是开发工具，不是表单字段：不绑定 `name`，也没有事件与组件方法。

> 源码：`packages/flux-xlang-debug/src/assembly/xlang-debug-editor.tsx` · 契约：`packages/flux-xlang-debug/src/assembly/renderer.ts`

### 最小示例

```jsonc
{
  "type": "xlang-debug-editor",
  "sourcePath": "demo.xpl",
  "serverUrl": "/ws/xlang-debugger",
  "initialSource": "function greet(name) {\n  return \"hello, \" + name;\n}\n\nreturn greet(\"xlang\");\n",
}
```

### Props

| 属性            | 类型     | 默认值   | 说明                                                                          |
| --------------- | -------- | -------- | ----------------------------------------------------------------------------- |
| `sourcePath`    | `string` | **必填** | 调试文档锚点：断点 gutter、内容同步、诊断编译共用；调试状态按单实例单锚点设计 |
| `serverUrl`     | `string` | **必填** | 调试 WebSocket 网关地址，如 `/ws/xlang-debugger`                              |
| `initialSource` | `string` | —        | 初始源码                                                                      |

### 进阶

- **宿主前提**：必须提供 `env.openSocket`（建立调试连接）与 `env.fetcher`（诊断编译请求）。缺 `openSocket` 时状态栏为「已断开」并提示「env.openSocket 不可用」；连接失败时以 `role="alert"` 显示错误。
- **界面**：编辑区 + 连接状态栏（`connecting` / `connected` / `disconnected`）+ 调试面板；配色跟随宿主的 `data-mode` / `dark` 类。
- **懒加载**：定义同步注册，CodeMirror / lezer 实现在首个 `xlang-debug-editor` 节点渲染时才加载，见 [renderer-lazy-loading.md](../../docs/architecture/renderer-lazy-loading.md)。
- 由 `@nop-chaos/flux` 默认注册（`registerXlangDebugEditorRenderers`）；`unknownPropPolicy` 为 `closed`。
