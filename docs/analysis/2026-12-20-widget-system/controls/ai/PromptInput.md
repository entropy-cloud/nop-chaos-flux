# PromptInput 提示输入

> AI-02 · 智能 · 平台 W/M · kind composite · valueKind scalar · a11y `textbox[multiline]`
> 继承：BaseProps、FieldProps、InputProps、A11yProps

## 用途

AI 对话的输入区：多行文本、附件、快捷指令、发送/停止、语音、历史。它是专用组合，不是通用 `TextArea`。

## 值模型

`string`。附件是旁路状态（`FileItem[]`），不作为值的一部分；提交时通过 `onSubmit(value, { attachments })` 上报。

## 属性

### 继承

- `FieldProps`、`InputProps`。

### 专有

| 属性                                     | 类型                                                               | 默认                         | 说明                           |
| ---------------------------------------- | ------------------------------------------------------------------ | ---------------------------- | ------------------------------ |
| `onSubmit`                               | `(value: string, context: SubmitContext) => void \| Promise<void>` | `*`                          | 提交。                         |
| `rows`                                   | `number`                                                           | `1`                          | 初始行数。                     |
| `autoSize`                               | `boolean \| { minRows; maxRows }`                                  | `{ minRows: 1, maxRows: 8 }` | 自动增高。                     |
| `submitOnEnter`                          | `boolean`                                                          | `true`                       | Enter 发送；Shift+Enter 换行。 |
| `allowAttachments`                       | `boolean`                                                          | `true`                       | 允许附件。                     |
| `attachments`                            | `FileItem[]`                                                       | `[]`                         | 附件。                         |
| `onAttachmentAdd` / `onAttachmentRemove` | `(file) => void`                                                   | —                            | 附件变化。                     |
| `accept`                                 | `string`                                                           | —                            | 附件类型。                     |
| `maxAttachments`                         | `number`                                                           | `5`                          | 附件上限。                     |
| `commands`                               | `CommandItem[]`                                                    | `[]`                         | `/` 快捷指令。                 |
| `mentionSource`                          | `OptionsSource`                                                    | —                            | `@` 引用数据源。               |
| `generating`                             | `boolean`                                                          | `false`                      | 正在生成；显示停止。           |
| `onStop`                                 | `() => void`                                                       | —                            | 停止生成。                     |
| `loading`                                | `boolean`                                                          | `false`                      | 发送中。                       |
| `voice`                                  | `boolean`                                                          | `false`                      | 语音输入入口。                 |
| `onVoice`                                | `() => void`                                                       | —                            | 语音。                         |
| `history`                                | `string[]`                                                         | `[]`                         | 历史输入；↑↓ 调用。            |
| `draftKey`                               | `string`                                                           | —                            | 草稿持久化键。                 |
| `footer`                                 | `ReactNode`                                                        | —                            | 底部工具区。                   |
| `actions`                                | `ReactNode`                                                        | 默认                         | 右侧动作。                     |

## 事件

`onSubmit`、`onChange`、`onStop`、`onAttachmentAdd`、`onAttachmentRemove`、`onCommand`、`onVoice`、`onHistoryNavigate`。

## 插槽

`prefix`、`suffix`、`actions`、`attachments`、`footer`、`send`、`stop`、`voice`、`commandMenu`、`mentionMenu`。

## 状态与变体

`idle`、`typing`、`sending`、`generating`、`error`、`disabled`；可带附件、指令、提及。

## 键盘与可访问性

- 多行 textbox；Enter 发送、Shift+Enter 换行在占位/帮助中说明。
- 输入法组合期间不发送（`isComposing`）。
- 发送/停止按钮有可访问名与状态；生成中可停止。
- 附件列表可删除，文件名可读；错误可重试。
- `/` 与 `@` 菜单是 listbox，↑↓/Enter/Esc；与输入焦点协调。
- 长度限制与错误用文本提示。

## 平台适配

- 移动端固定在底部、消费安全区、键盘避让；语音入口更突出。
- 触控目标 ≥ 44×44；附件横向滚动。
- 长按粘贴/选择保持原生行为。

## 组合与相关控件

- 消息 → `ChatMessage`。
- 流式 → `StreamingText`。
- 附件 → `Upload`。
- 人机确认 → `HumanInTheLoop` 模式。

## 反例与边界

- 不在输入框中渲染对话历史。
- 不拦截普通文本的 Enter（非 AI 场景用 TextArea）。
- 不在生成中允许重复提交。
