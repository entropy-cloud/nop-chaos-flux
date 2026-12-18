# AI 卫星组件（`ai-message-list` / `ai-bubble` / `ai-sender` …）

> 配合 `ai-chat` 中枢使用的 13 个组件。中枢的接入、`ai` 命名空间动作、工具循环、宿主接线与消息引擎见 [ai.md](ai.md)；本页只写各组件自己的契约与「和中枢怎么衔接」。

## 消息列表与气泡

### ai-message-list

> 源码：`packages/flux-renderers-ai/src/renderers/ai-message-list.tsx` · 契约：`packages/flux-renderers-ai/src/definitions/p0-renderer-bindings.ts`

消息列表容器：从 `AiChatProvider` 上下文读消息（无上下文时渲染空列表），自动滚动到底部 + 空态插槽。被 `ai-chat` 内嵌使用，`showTimestamp`/`showAvatar` 透传给每个 `ai-bubble`。

```json
{
  "type": "ai-message-list",
  "autoScroll": true,
  "emptyRegion": [{ "type": "text", "text": "开始对话吧" }]
}
```

| 属性            | 类型      | 默认值  | 说明                   |
| --------------- | --------- | ------- | ---------------------- |
| `autoScroll`    | `boolean` | `true`  | 新消息自动滚动到底部   |
| `showTimestamp` | `boolean` | `false` | 透传给每个 `ai-bubble` |
| `showAvatar`    | `boolean` | `false` | 透传给每个 `ai-bubble` |

插槽：`emptyRegion`（value-or-region）——消息为空时的占位模板。消息数超过 200 启用虚拟滚动；未钉底时显示「回到底部」按钮，中止 / 出错 / 工具循环超限渲染对应状态行。

### ai-bubble

> 源码：`packages/flux-renderers-ai/src/renderers/ai-bubble/index.tsx` · 契约：`packages/flux-renderers-ai/src/definitions/p0-renderer-bindings.ts`

单条消息气泡：角色对齐、markdown 流式缓冲、工具调用块、分支切换、HITL 审批。`message` 以表达式从 scope 取（如 `${message}`）；`ai-chat` 子树内 `branches` / `onApproval` 缺省由上下文接管。助手消息按块内联渲染（reasoning → text → tool-call×N → data parts）；user 消息带内建编辑入口，助手消息带 copy/重试操作栏（重试仅挂在最后一条助手消息）。程序化视图组件 `AiBubbleView` 可宿主直接组合。

```json
{
  "type": "ai-bubble",
  "message": "${message}",
  "placement": "auto",
  "showAvatar": true
}
```

| 属性                          | 类型                                 | 默认值      | 说明                                                           |
| ----------------------------- | ------------------------------------ | ----------- | -------------------------------------------------------------- |
| `message`                     | 表达式 → `ChatMessage`               | -           | 消息对象                                                       |
| `placement`                   | `'start' \| 'end' \| 'auto'`         | `'auto'`    | 对齐；auto 按角色（assistant 左 / user 右）                    |
| `shape`                       | `'corner' \| 'rounded' \| 'none'`    | `'rounded'` | 气泡圆角形态                                                   |
| `showAvatar`                  | `boolean`                            | `false`     | 渲染角色头像（lucide Bot/User）                                |
| `showTimestamp`               | `boolean`                            | `false`     | 渲染 `metadata.createdAt` 时间脚注                             |
| `avatar`                      | 表达式 → ReactNode                   | 角色默认    | 头像覆盖（宿主注入组件时优先）                                 |
| `branches` / `activeBranchId` | 表达式                               | -           | 分支集 + 激活分支；当前消息 id 在集合中才渲染 prev/next 选择器 |
| `toolRenderers`               | 表达式 → `BubbleToolRendererMatch[]` | -           | 每工具自定义卡片注册表；缺省通用回退卡片                       |

| 事件             | payload                                     | 说明                                        |
| ---------------- | ------------------------------------------- | ------------------------------------------- |
| `onBranchChange` | `{ type: 'ai:branch-change', branchId }`    | 分支切换（`ai-chat` 子树内由 context 接管） |
| `onApproval`     | `{ type: 'ai:tool-call-approval', action }` | HITL 审批（独立气泡路径）                   |

## 发送与语音输入

### ai-sender

> 源码：`packages/flux-renderers-ai/src/renderers/ai-sender.tsx` · 契约：`packages/flux-renderers-ai/src/definitions/p0-renderer-bindings.ts`

输入发送器：提交键模式、字数限制、草稿清空、富文本扩展。`ai-chat` 子树内自动接引擎（发送 / 停止 / 草稿通道），此时 `onSubmit` 仅作通知；独立使用时经 `onSubmit` 自行接线，如下例投递给 `ai-chat` 的 ComponentHandle：

```json
{
  "type": "ai-sender",
  "placeholder": "输入消息…",
  "submitType": "enter",
  "maxLength": 500,
  "showWordLimit": true,
  "onSubmit": {
    "action": "component:sendMessage",
    "componentId": "chat-1",
    "args": { "text": "${text}" }
  }
}
```

| 属性               | 类型                                                   | 默认值    | 说明                                                                                                       |
| ------------------ | ------------------------------------------------------ | --------- | ---------------------------------------------------------------------------------------------------------- |
| `placeholder`      | `string`                                               | -         | 占位文本                                                                                                   |
| `loading`          | 表达式 → `boolean`                                     | 引擎状态  | 流式进行中（发送位切停止钮）；独立使用缺省 `false`，可表达式指定                                           |
| `maxLength`        | `number`                                               | -         | 草稿最大长度                                                                                               |
| `showWordLimit`    | `boolean`                                              | `false`   | 渲染 `n/maxLength` 计数器（需 `maxLength`）                                                                |
| `submitType`       | `'enter' \| 'ctrlEnter' \| 'shiftEnter'`               | `'enter'` | 提交键                                                                                                     |
| `clearOnSubmit`    | `boolean`                                              | `true`    | 提交后清空草稿                                                                                             |
| `senderExtensions` | 表达式 → `React.ComponentType<AiSenderExtensionProps>` | -         | 富文本扩展（Tiptap：`@nop-chaos/flux-renderers-ai/rich-text` 的 `${$ai.tiptapSender}`）；缺省内置 Textarea |

| 事件       | payload    | 说明                                                                 |
| ---------- | ---------- | -------------------------------------------------------------------- |
| `onSubmit` | `{ text }` | 提交（纯文本序列化后）；ai-chat 子树内 renderer 已先经上下文引擎发送 |
| `onCancel` | `{}`       | 中止流式请求                                                         |
| `onChange` | `{ text }` | 草稿变化                                                             |

### ai-voice-input

> 源码：`packages/flux-renderers-ai/src/renderers/ai-voice-input.tsx` · 契约：`packages/flux-renderers-ai/src/ai-renderer-definitions-aux.ts`

语音输入按钮：直接调用 Web Speech API（用户手势触发的浏览器能力，不走 `RendererEnv`）。浏览器不支持时按钮禁用并在挂载时派发 `onError('unsupported')`。`onResult` 输出转写文本，宿主通常喂给 `ai-sender` 草稿或 `component:sendMessage`。

```json
{
  "type": "ai-voice-input",
  "lang": "zh-CN",
  "continuous": false,
  "interimResults": false,
  "onResult": {
    "action": "component:setSenderDraft",
    "componentId": "chat-1",
    "args": { "text": "${transcript}" }
  }
}
```

| 属性             | 类型      | 默认值  | 说明                                           |
| ---------------- | --------- | ------- | ---------------------------------------------- |
| `lang`           | `string`  | -       | BCP-47 语言标签（传 `SpeechRecognition.lang`） |
| `continuous`     | `boolean` | `false` | 连续识别（缺省单句）                           |
| `interimResults` | `boolean` | `false` | 输出中间（非最终）结果                         |

| 事件       | payload                                   | 说明                                                          |
| ---------- | ----------------------------------------- | ------------------------------------------------------------- |
| `onResult` | `{ type: 'ai:voice-result', transcript }` | 识别结果（每批非空转写，interim 开启时含中间结果）            |
| `onError`  | `{ type: 'ai:voice-error', reason }`      | `reason: 'unsupported' \| 'permission-denied' \| 'no-result'` |

## 会话与引导

### ai-conversations

> 源码：`packages/flux-renderers-ai/src/renderers/ai-conversations.tsx` · 契约：`packages/flux-renderers-ai/src/definitions/p1-renderer-bindings.ts`

会话侧栏：列表/搜索/重命名/删除/新建。数据（`conversations`/`activeId`）由宿主以表达式从 scope 提供，组件只派发意图事件。内建标题子串搜索框与删除二次确认（确认后才派发 `onItemDelete`）。

```json
{
  "type": "ai-conversations",
  "conversations": "${conversations}",
  "activeId": "${activeId}",
  "showRenameControls": true,
  "onItemClick": { "action": "ai:switchConversation", "args": { "id": "${id}" } },
  "onCreate": { "action": "ai:createConversation" }
}
```

| 属性                 | 类型                            | 默认值 | 说明                |
| -------------------- | ------------------------------- | ------ | ------------------- |
| `conversations`      | 表达式 → `AiConversationInfo[]` | -      | 会话列表            |
| `activeId`           | 表达式 → `string`               | -      | 激活会话 id         |
| `showRenameControls` | `boolean`                       | `true` | 显示重命名/删除操作 |

| 事件           | payload                                               | 说明       |
| -------------- | ----------------------------------------------------- | ---------- |
| `onItemClick`  | `{ type: 'ai:conversation-click', id, conversation }` | 点击会话   |
| `onItemRename` | `{ type: 'ai:conversation-rename', id, title }`       | 提交重命名 |
| `onItemDelete` | `{ type: 'ai:conversation-delete', id }`              | 确认删除   |
| `onCreate`     | `{ type: 'ai:conversation-create' }`                  | 点击新建   |

`AiConversationInfo` 可选展示字段（宿主数据提供时渲染，缺席时为普通列表）：`group`（分组头）、`status`（行首圆点）、`updatedLabel`（行尾时间标签）。

### ai-welcome

> 源码：`packages/flux-renderers-ai/src/renderers/ai-welcome.tsx` · 契约：`packages/flux-renderers-ai/src/definitions/p1-renderer-bindings.ts`

空会话欢迎区：标题/描述/图标/对齐 + 底部操作区。

```json
{
  "type": "ai-welcome",
  "title": "有什么可以帮你？",
  "description": "选择下面的推荐问题开始",
  "icon": "sparkles",
  "align": "center",
  "footer": [{ "type": "ai-prompts", "items": "${prompts}" }]
}
```

| 属性          | 类型                            | 默认值     | 说明                                                                                               |
| ------------- | ------------------------------- | ---------- | -------------------------------------------------------------------------------------------------- |
| `title`       | `string`                        | -          | 标题                                                                                               |
| `description` | `string`                        | -          | 描述文案                                                                                           |
| `icon`        | `string`                        | -          | 预设名（`bot`/`user`/`sparkles`/`chat`/`lightbulb`/`search`）渲染 lucide；其它非空字符串按字面渲染 |
| `iconLucide`  | 表达式 → lucide 组件            | -          | 宿主注入的图标组件，解析成功时优先于 `icon`                                                        |
| `align`       | `'left' \| 'center' \| 'right'` | `'center'` | 对齐                                                                                               |

插槽：`footer`（value-or-region）——底部操作区（常放 `ai-prompts`）。

### ai-prompts

> 源码：`packages/flux-renderers-ai/src/renderers/ai-prompts.tsx` · 契约：`packages/flux-renderers-ai/src/definitions/p1-renderer-bindings.ts`

提示词推荐卡片列表（静态 prompt），点击触发 `onSelect`。常用于 `ai-welcome` 底部或 `ai-chat` 的 `emptyState`。`item.icon` 按字面渲染（emoji / 字符），无 lucide 预设映射。

```json
{
  "type": "ai-prompts",
  "items": [
    { "label": "写一封周报", "description": "根据本周任务生成", "icon": "📝" },
    { "label": "总结这份文档", "badge": "推荐" }
  ],
  "layout": "vertical",
  "size": "md",
  "onSelect": { "action": "ai:send", "args": { "text": "${item.label}" } }
}
```

| 属性     | 类型                                                                         | 默认值       | 说明       |
| -------- | ---------------------------------------------------------------------------- | ------------ | ---------- |
| `items`  | 表达式 → `AiPromptItem[]`（`label` 必填；`description`/`icon`/`badge` 可选） | -            | 提示词列表 |
| `layout` | `'vertical' \| 'horizontal' \| 'wrap'`                                       | `'vertical'` | 排布方向   |
| `size`   | `'sm' \| 'md' \| 'lg'`                                                       | `'md'`       | 尺寸       |

| 事件       | payload                                     | 说明           |
| ---------- | ------------------------------------------- | -------------- |
| `onSelect` | `{ type: 'ai:prompt-select', item, index }` | 点击提示词卡片 |

## 消息反馈与建议

### ai-feedback

> 源码：`packages/flux-renderers-ai/src/renderers/ai-feedback.tsx` · 契约：`packages/flux-renderers-ai/src/definitions/p1-renderer-bindings.ts`

消息底部动作条。内建副作用：copy 写剪贴板（写失败不翻「已复制」）；refresh 经 ai-chat 上下文 regenerate 最后一条助手回复（busy 静默跳过，无上下文仅通知）；like/dislike 写 `message.metadata.feedback`（再点取消）；sources 打开 Popover 列出 `message.metadata.sources`（容忍 string / `{ label \| title, url }`）。`onAction` 是通知事件，动作语义由渲染器执行。

```json
{
  "type": "ai-feedback",
  "message": "${message}",
  "onAction": { "action": "showToast", "args": { "message": "${action}" } }
}
```

| 属性      | 类型                                                                   | 默认值               | 说明                                                                           |
| --------- | ---------------------------------------------------------------------- | -------------------- | ------------------------------------------------------------------------------ |
| `message` | 表达式 → `ChatMessage`                                                 | -                    | 消息对象（copy/refresh 的内容来源）                                            |
| `actions` | 表达式 → `('copy' \| 'refresh' \| 'like' \| 'dislike' \| 'sources')[]` | `['copy','refresh']` | 展示的动作子集（按序渲染，未知名过滤；显式 `[]` 渲染空动作条；缺省回退默认集） |

| 事件       | payload                                           | 说明               |
| ---------- | ------------------------------------------------- | ------------------ |
| `onAction` | `{ type: 'ai:feedback-action', action, message }` | 任一动作点击后通知 |

### ai-suggestions

> 源码：`packages/flux-renderers-ai/src/renderers/ai-suggestions.tsx` · 契约：`packages/flux-renderers-ai/src/ai-renderer-definitions-aux.ts`

动态建议胶囊条：`expand` 全展示 / `scroll` 横向滚动（运行时缺省）/ `popover` 超出 `maxVisible` 折叠进 Popover（+N）。`item.icon` 命中预设（`pencil`/`languages`/`lightbulb`/`sparkles`/`plus`）渲染 lucide，其它非空字符串按字面渲染。

```json
{
  "type": "ai-suggestions",
  "items": [{ "text": "继续展开第 2 点" }, { "text": "换一种口吻" }],
  "overflowMode": "popover",
  "maxVisible": 3,
  "onSelect": { "action": "ai:send", "args": { "text": "${item.text}" } }
}
```

| 属性           | 类型                                                      | 默认值     | 说明                         |
| -------------- | --------------------------------------------------------- | ---------- | ---------------------------- |
| `items`        | 表达式 → `AiSuggestionItem[]`（`text` 必填；`icon` 可选） | -          | 建议列表                     |
| `overflowMode` | `'expand' \| 'scroll' \| 'popover'`                       | `'scroll'` | 溢出策略（见上方说明）       |
| `maxVisible`   | `number`                                                  | `3`        | popover 模式下溢出前可见数量 |

| 事件       | payload                                         | 说明         |
| ---------- | ----------------------------------------------- | ------------ |
| `onSelect` | `{ type: 'ai:suggestion-select', item, index }` | 点击建议胶囊 |

## 工具调用与内容组件

### ai-tool-call

> 源码：`packages/flux-renderers-ai/src/renderers/ai-tool-call.tsx` · 契约：`packages/flux-renderers-ai/src/definitions/registry-renderer-bindings.ts`

单次工具调用卡片：状态图标/工具名/参数与结果展开/HITL 审批脚注（行框由 `packages/flux-renderers-ai/src/renderers/ai-tool-call-frame.tsx` 承载）。`toolCall`/`state` 以表达式从消息块或引擎状态取。

```json
{
  "type": "ai-tool-call",
  "toolCall": "${toolCall}",
  "state": "${toolCallState}",
  "defaultOpen": false,
  "body": [{ "type": "text", "text": "${toolCall.function.name}" }],
  "onApproval": {
    "action": "ajax",
    "args": { "url": "/api/approve", "data": { "id": "${toolCallId}", "action": "${action}" } }
  }
}
```

| 属性          | 类型                           | 默认值  | 说明                                                                                            |
| ------------- | ------------------------------ | ------- | ----------------------------------------------------------------------------------------------- |
| `toolCall`    | 表达式 → `ChatToolCall`        | -       | 工具调用对象                                                                                    |
| `state`       | 表达式 → `ChatToolCallUIState` | -       | `{ status, open?, result?, approval? }`；`status` 缺省 `'running'`；`open` 宿主写值可钉住展开态 |
| `defaultOpen` | `boolean`                      | `false` | 参数面板默认展开                                                                                |

插槽：`body`（value-or-region）——替换内建参数/结果展开区（行框仍保留）。区域无独立作用域注入，`${toolCall}` 从外围 scope 解析。

| 事件         | payload                                                           | 说明                                                                       |
| ------------ | ----------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `onApproval` | `{ type: 'ai:tool-call-approval', action, toolCall, toolCallId }` | 用户点击 approve/reject；引擎只持有 `state.approval`，工作流由宿主动作决定 |

### ai-attachments

> 源码：`packages/flux-renderers-ai/src/renderers/ai-attachments.tsx` · 契约：`packages/flux-renderers-ai/src/definitions/registry-renderer-bindings.ts`

附件选择/展示：图片缩略图或文件卡片行，支持拖拽与粘贴；`maxSize`/`maxFiles` 超限走 `onError` 并显示可见拒绝提示，不收下文件。`value` 缺省时组件持有内部非受控列表。发送（上传）按钮：先派发 `onUpload`（宿主持久化，`status: uploading/success/error` 宿主驱动），随后在 ai-chat 上下文内把图片附件组装为 `image_url` parts 经引擎发送并清空列表；非图片附件不可发送（按钮禁用 + 提示）。

```json
{
  "type": "ai-attachments",
  "value": "${attachments}",
  "mode": "auto",
  "accept": "image/*,.pdf",
  "multiple": true,
  "maxSize": 10485760,
  "maxFiles": 5,
  "enableDrop": true,
  "onUpload": { "action": "ajax", "args": { "url": "/api/upload" } }
}
```

| 属性         | 类型                          | 默认值   | 说明                                       |
| ------------ | ----------------------------- | -------- | ------------------------------------------ |
| `value`      | 表达式 → `AiAttachment[]`     | -        | 受控附件列表（`id`/`url` 必填）            |
| `mode`       | `'image' \| 'card' \| 'auto'` | `'auto'` | image=缩略图，card=文件行；auto 按 MIME 判 |
| `accept`     | `string`                      | -        | 接受的文件类型（HTML `accept` 属性）       |
| `multiple`   | `boolean`                     | `true`   | 允许多文件                                 |
| `maxSize`    | `number`                      | -        | 单文件字节上限                             |
| `maxFiles`   | `number`                      | -        | 文件数量上限                               |
| `enableDrop` | `boolean`                     | `true`   | 启用拖拽 + 粘贴                            |

| 事件       | payload                                          | 说明                                           |
| ---------- | ------------------------------------------------ | ---------------------------------------------- |
| `onChange` | `{ type: 'ai:attachments-change', attachments }` | 附件列表变化                                   |
| `onError`  | `{ type: 'ai:attachments-error', reason }`       | `attachment-too-large` / `attachment-too-many` |
| `onUpload` | `{ type: 'ai:attachments-upload', attachments }` | 点击发送（先通知宿主，随后发送图片附件）       |

### ai-citations

> 源码：`packages/flux-renderers-ai/src/renderers/ai-citations.tsx` · 契约：`packages/flux-renderers-ai/src/ai-renderer-definitions-aux.ts`

引用标注：`inline` 模式把 `message.content` 中的 `[N]` / `[N,M]` 角标解析为悬停卡（代码块与行内代码内跳过）；`list` 模式把来源渲染为底部参考文献列表。来源优先级：显式 `sources`（含 `[]`，可显式禁用渲染）> `message.metadata.sources` > `data-sources` 内容分片。inline 模式渲染的是 `message.content` 的纯文本副本，宿主应放在 region（如 `afterMessages`），避免与气泡 markdown 重复渲染同一段文本。

```json
{
  "type": "ai-citations",
  "message": "${message}",
  "mode": "inline",
  "onSourceClick": { "action": "showToast", "args": { "message": "${source.url}" } }
}
```

| 属性      | 类型                                                                        | 默认值     | 说明                                             |
| --------- | --------------------------------------------------------------------------- | ---------- | ------------------------------------------------ |
| `message` | 表达式 → `ChatMessage`                                                      | -          | 消息对象（`[N]` 解析与 `metadata.sources` 读取） |
| `sources` | 表达式 → `AiCitationSource[]`（`index` 必填；`title`/`url`/`snippet` 可选） | -          | 显式来源，覆盖 `metadata.sources`                |
| `mode`    | `'inline' \| 'list'`                                                        | `'inline'` | 角标 / 底部列表                                  |

| 事件            | payload                                        | 说明         |
| --------------- | ---------------------------------------------- | ------------ |
| `onSourceClick` | `{ type: 'ai:citation-click', source, index }` | 点击引用来源 |

### ai-token-usage

> 源码：`packages/flux-renderers-ai/src/renderers/ai-token-usage.tsx` · 契约：`packages/flux-renderers-ai/src/ai-renderer-definitions-aux.ts`

Token 用量展示：用量优先级显式 `usage` > `message.metadata.usage`（连接器填充的 OpenAI 风格用量），渲染环形（total / `contextLimit`）+ 文本计数；`contextLimit` 缺省时环省略、只显示文本；无任何用量时渲染 muted 占位。费用记账是宿主职责，组件只渲染 `usage.cost`（`$x.xxxx`）。

```json
{
  "type": "ai-token-usage",
  "message": "${message}",
  "contextLimit": 128000,
  "showCost": true,
  "onClick": { "action": "showToast", "args": { "message": "${usage.total_tokens}" } }
}
```

| 属性           | 类型                    | 默认值 | 说明                             |
| -------------- | ----------------------- | ------ | -------------------------------- |
| `message`      | 表达式 → `ChatMessage`  | -      | 消息对象（读 `metadata.usage`）  |
| `usage`        | 表达式 → `AiTokenUsage` | -      | 显式用量，覆盖 `metadata.usage`  |
| `contextLimit` | `number`                | -      | 上下文窗口上限（环的分母）       |
| `showCost`     | `boolean`               | `true` | 渲染 `usage.cost` 金额（存在时） |

| 事件      | payload                                   | 说明                                     |
| --------- | ----------------------------------------- | ---------------------------------------- |
| `onClick` | `{ type: 'ai:token-usage-click', usage }` | 点击用量区域；`usage` 为解析后的用量对象 |
