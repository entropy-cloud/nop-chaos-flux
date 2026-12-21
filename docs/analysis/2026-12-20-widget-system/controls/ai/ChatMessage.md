# ChatMessage 消息气泡

> AI-01 · 智能 · 平台 W/M · kind composite · valueKind record · a11y `article` / `log`
> 继承：BaseProps、A11yProps

## 用途

一条对话消息：用户、助手、系统、工具结果。它承载角色、内容、状态、附件、引用、操作，不负责整个会话布局。

## 值模型

```ts
interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  createdAt?: Date;
  status?: 'sending' | 'sent' | 'streaming' | 'error' | 'aborted';
  name?: string;
  avatar?: string;
  attachments?: FileItem[];
  citations?: Citation[];
  reasoning?: string;
  toolCalls?: ToolCall[];
  error?: string;
  meta?: Record<string, unknown>;
}
```

## 属性

| 属性                | 类型                                       | 默认                     | 说明                    |
| ------------------- | ------------------------------------------ | ------------------------ | ----------------------- |
| `message`           | `Message`                                  | `*`                      | 消息数据。              |
| `renderContent`     | `(message) => ReactNode`                   | Markdown                 | 内容渲染。              |
| `markdown`          | `boolean`                                  | `true`                   | Markdown 渲染（清洗）。 |
| `showAvatar`        | `boolean`                                  | `true`                   | 头像。                  |
| `showName`          | `boolean`                                  | `false`                  | 名称。                  |
| `showTime`          | `boolean`                                  | `false`                  | 时间。                  |
| `status`            | `Message['status']`                        | 消息内                   | 状态覆盖。              |
| `actions`           | `boolean \| ActionConfig[]`                | `true`                   | 复制/重试/反馈。        |
| `onRetry`           | `() => void`                               | —                        | 重试。                  |
| `onCopy`            | `() => void`                               | —                        | 复制。                  |
| `onFeedback`        | `(value: 'up' \| 'down', message) => void` | —                        | 反馈。                  |
| `feedback`          | `'up' \| 'down'`                           | —                        | 当前反馈。              |
| `onCitationClick`   | `(citation) => void`                       | —                        | 引用点击。              |
| `onAttachmentClick` | `(file) => void`                           | —                        | 附件。                  |
| `streaming`         | `boolean`                                  | `status === 'streaming'` | 流式状态。              |

## 事件

`onRetry`、`onCopy`、`onFeedback`、`onCitationClick`、`onAttachmentClick`、`onAction(action)`。

## 插槽

`avatar`、`header`、`content`、`reasoning`、`toolCalls`、`citations`、`attachments`、`actions`、`footer`、`error`。

## 状态与变体

`user`、`assistant`、`system`、`tool`；`sending`、`streaming`、`sent`、`error`、`aborted`。

## 键盘与可访问性

- 消息是 `article` 或日志项；角色有文本（“你”“助手”“系统”），不只靠左右位置或颜色。
- 流式内容用 `aria-live="polite"` 且节流；不逐 token 播报；提供“停止播报”。
- 操作按钮在聚焦/常显可达；复制结果播报。
- Markdown 中的链接、代码块可访问；代码块有语言标签与复制。
- 时间用 `<time>`；状态有文本。

## 平台适配

- 移动端全宽、头像缩小、操作常显或长按；代码块横向滚动。
- 流式时自动滚动到底，用户上滑后暂停并显示“回到最新”。

## 组合与相关控件

- 输入 → `PromptInput`。
- 流式 → `StreamingText`。
- 工具 → `ToolCallCard`。
- 会话 → `ConversationList` 模式。

## 反例与边界

- 不把整段会话塞进一个消息。
- 不未经清洗渲染模型返回的 HTML。
- 不在消息气泡里放复杂表单。
