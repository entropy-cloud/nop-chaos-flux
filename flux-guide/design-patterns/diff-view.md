# Diff View 差异对比（`diff-view`）

> 单文件或多文件差异对比视图，split（分栏）/ unified（统一）两种视图；提供 `middleContent` 时在 split 模式下渲染三栏（基/旧/新）合并对比。
>
> 源码：`packages/flux-renderers-content/src/diff-view/diff-view-renderer.tsx` · 契约：`packages/flux-renderers-content/src/diff-view/diff-view-definition.ts`
>
> 通用属性见 `../README.md#5-跨组件共性`。

## 最小示例（单文件）

```jsonc
{
  "type": "diff-view",
  "oldContent": "function add(a, b) {\n  return a + b;\n}",
  "newContent": "function add(a, b) {\n  return a + b + 1;\n}",
  "language": "typescript",
  "viewType": "split",
  "showLineNumbers": true,
}
```

## 多文件对比

```jsonc
{
  "type": "diff-view",
  "viewType": "unified",
  "files": [
    {
      "fileName": "src/utils.ts",
      "oldContent": "const x = 1;",
      "newContent": "const x = 2;",
      "status": "modified",
      "language": "typescript",
    },
    {
      "fileName": "src/new.ts",
      "oldContent": "",
      "newContent": "export const y = 3;",
      "status": "added",
      "language": "typescript",
    },
  ],
  "activeFileIndex": 0,
}
```

多文件模式渲染左侧文件列表（可按文件名搜索过滤、按状态页签筛选）+ 右侧当前文件 diff，带前后文件导航按钮与 `Ctrl+↑/↓` 快捷键。`files` 与 `oldContent`/`newContent` 互斥：同时提供时 `files` 优先（控制台警告）。

## Props

| 属性                        | 类型                   | 默认值    | 说明                                                   |
| --------------------------- | ---------------------- | --------- | ------------------------------------------------------ |
| `oldContent` / `newContent` | `string`               | `''`      | 单文件模式的旧/新内容                                  |
| `middleContent`             | `string`               |           | 三栏合并基准内容；提供后在 split 模式渲染三栏视图      |
| `files`                     | `DiffFileMeta[]`       |           | 多文件模式（见上表示例）；与 old/newContent 互斥且优先 |
| `activeFileIndex`           | `number`               | `0`       | 多文件模式初始选中索引（钳制到有效范围）               |
| `language`                  | `string`               |           | 语法高亮语言标识                                       |
| `viewType`                  | `'split' \| 'unified'` | `'split'` | 视图模式                                               |
| `showLineNumbers`           | `boolean`              | `true`    | 显示行号                                               |
| `showInlineDiff`            | `boolean`              | `true`    | 字符级行内差异高亮                                     |
| `defaultCollapsedLines`     | `number`               | `10`      | 长 hunk 折叠阈值                                       |
| `wrapLines`                 | `boolean`              | `false`   | 自动换行                                               |

### DiffFileMeta

| 字段                        | 类型                                 | 说明                                    |
| --------------------------- | ------------------------------------ | --------------------------------------- |
| `fileName`                  | `string`                             | 文件名（含路径），显示在头部与文件列表  |
| `oldContent` / `newContent` | `string`                             | 旧/新内容                               |
| `language`                  | `string`                             | 语法高亮语言（缺省用组件级 `language`） |
| `status`                    | `'added' \| 'modified' \| 'deleted'` | 文件变更状态                            |

## 事件

| 事件           | payload                      | 说明                                                                                                                                |
| -------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `onLineClick`  | `{ lineNumber, side, type }` | 点击 diff 行。`side` 为 `old`/`new`（split/unified）或 `old`/`middle`/`new`（三栏）；`type` 为该行差异类型（add/delete/context 等） |
| `onHunkExpand` | `{ hunkIndex, expanded }`    | 折叠块展开/收起时派发                                                                                                               |

## 组件方法

| `component:<id>` | 参数           | 返回           | 说明                                                        |
| ---------------- | -------------- | -------------- | ----------------------------------------------------------- |
| `toggleViewType` | 无             | `{ viewType }` | 在 split/unified 间切换，返回切换后的视图模式               |
| `setViewType`    | `{ viewType }` | `{ viewType }` | 设置视图模式；参数必须是 `split` 或 `unified`，否则返回错误 |
| `expandAll`      | 无             | —              | 展开全部折叠 hunk                                           |
| `collapseAll`    | 无             | —              | 折叠全部 hunk                                               |

## 进阶

- 头部工具栏可切换 split/unified、显示增删行统计；无差异时显示"无变更"空态。
- reaction 槽：schema 可声明 `toggleViewType` / `setViewType` / `expandAll` / `collapseAll`（ActionSchema）。用户操作工具栏或派发同名 `component:` 方法时，对应 reaction action 即被派发（"触发即派发"），可用于同步状态到外部；动作写法见 `04-action-system.md`。
- 大文本的 diff 计算经 150ms 防抖，连续输入不会逐帧重算。
