# AI 组件家族（ai-chat 及卫星组件）

AI 对话渲染器家族：`ai-chat` 中枢组件 + 13 个卫星组件，配套框架无关的消息引擎（MessageEngine）、React 适配器与流式连接器。包：`@nop-chaos/flux-renderers-ai`，宿主启动时注册：

```ts
import { registerAiRenderers } from '@nop-chaos/flux-renderers-ai';
registerAiRenderers(registry); // 注册全部 ai-* type
```

## 组件总览

| type               | 角色         | 说明                                                 |
| ------------------ | ------------ | ---------------------------------------------------- |
| `ai-chat`          | 中枢容器     | 内嵌消息列表 + 气泡 + 发送器，持有 MessageEngine     |
| `ai-message-list`  | 消息列表     | 自动滚到底部 + 空态插槽                              |
| `ai-bubble`        | 单条消息气泡 | 角色对齐、markdown 流式缓冲、分支切换、HITL 审批     |
| `ai-sender`        | 输入发送器   | 提交键模式、字数限制、富文本扩展                     |
| `ai-conversations` | 会话侧栏     | 会话列表 / 重命名 / 删除 / 新建                      |
| `ai-welcome`       | 空会话欢迎区 | 标题/描述/图标/对齐/底部操作区                       |
| `ai-prompts`       | 提示词推荐   | 静态 prompt 卡片列表，点击触发 `onSelect`            |
| `ai-feedback`      | 消息反馈     | copy/refresh/like/dislike/sources 动作条，`onAction` |
| `ai-tool-call`     | 工具调用展示 | 状态/参数面板/审批（HITL），body 插槽                |
| `ai-attachments`   | 附件管理     | 图片/文件列表，拖拽粘贴，上传事件                    |
| `ai-citations`     | 引用标注     | 内联 `[N]` 角标或底部来源列表                        |
| `ai-voice-input`   | 语音输入按钮 | Web Speech API，`onResult` 输出转写文本              |
| `ai-token-usage`   | Token 用量环 | 读取 `message.metadata.usage`，环 + 文本计数         |
| `ai-suggestions`   | 动态建议胶囊 | overflowMode: expand/scroll/popover                  |

通用属性（`id`/`name`/`className`/`when`/`visible`/`disabled`/`testid` 等）见 `../README.md#5-跨组件共性`；动作写法见 `../04-action-system.md`，表达式见 `../02-expression-syntax.md`。

## 最小集成（ai-chat 中枢）

```json
{
  "type": "page",
  "xui:imports": [{ "from": "ai", "as": "ai" }],
  "body": [
    {
      "type": "ai-chat",
      "connector": "${$ai.connectors.mock}",
      "placeholder": "Ask the mock AI anything…",
      "submitType": "enter",
      "header": {
        "type": "flex",
        "direction": "row",
        "align": "center",
        "justify": "between",
        "body": [{ "type": "text", "text": "AI Chat" }]
      },
      "className": "flex flex-col h-[70vh] max-w-3xl mx-auto"
    }
  ]
}
```

## 宿主接线（宿主代码完成）

1. **流式能力**：`RendererEnv` 必须提供 `stream`（SSE 流式 fetch，见 `docs/architecture/renderer-env.md`）。
2. **连接器**：宿主用 `createStreamBasedAiConnector({ env, buildRequest })` 构建 `AiConnector`，经 `xui:imports` 命名空间暴露，schema 用表达式引用（如 `${$ai.connectors.mock}`）。
3. **注册**：`registerAiRenderers(registry)`。

```ts
import { createStreamBasedAiConnector } from '@nop-chaos/flux-renderers-ai';

const connector = createStreamBasedAiConnector({
  env, // 必须含 env.stream，缺省时请求直接抛错
  buildRequest: (req) => ({
    url: 'https://api.example.com/v1/chat/completions',
    method: 'POST',
    data: { messages: req.messages, stream: true },
  }),
});
// 把 { connectors: { mock: connector } } 经 importLoader 挂入表达式求值环境
```

## ai-chat（中枢）

一个组件内组装消息列表、气泡流式渲染与发送器；可选绑定宿主外部引擎实现多会话共享。

### Props

| 属性                            | 类型                                                   | 默认值         | 说明                                                                                      |
| ------------------------------- | ------------------------------------------------------ | -------------- | ----------------------------------------------------------------------------------------- |
| `connector`                     | 表达式 → `AiConnector`                                 | -              | 流式连接器（宿主经 `xui:imports` 注入）                                                   |
| `engine`                        | 表达式 → `MessageEngine`                               | 自建           | 绑定外部引擎（如 `useConversation` 的活动引擎）；缺省自建引擎（零配置默认）               |
| `systemPrompt`                  | `string`                                               | -              | 系统提示词                                                                                |
| `placeholder`                   | `string`                                               | -              | 发送框占位                                                                                |
| `submitType`                    | `'enter' \| 'ctrlEnter' \| 'shiftEnter'`               | `'enter'`      | 提交键                                                                                    |
| `maxLength` / `showWordLimit`   | `number` / `boolean`                                   | -              | 字数限制与计数器（透传内嵌 sender）                                                       |
| `showTimestamp`                 | `boolean`                                              | `false`        | 气泡渲染 `metadata.createdAt` 时间脚注                                                    |
| `showAvatar`                    | `boolean`                                              | `false`        | 气泡渲染角色头像（lucide Bot/User）                                                       |
| `initialMessages`               | 表达式 → `ChatMessage[]`                               | -              | 初始消息（历史会话恢复）                                                                  |
| `senderExtensions`              | 表达式 → `React.ComponentType<AiSenderExtensionProps>` | -              | 富文本发送器扩展（如 `${$ai.tiptapSender}`，见 `@nop-chaos/flux-renderers-ai/rich-text`） |
| `tools` / `toolExecutor`        | 表达式                                                 | -              | agentic 工具循环（见下方「工具循环」）                                                    |
| `maxToolRounds`                 | `number`                                               | `8`            | 工具循环最大轮数                                                                          |
| `conversationController`        | 表达式 → `AiConversationController`                    | -              | 会话控制器（宿主注入）；`ai:` 会话类动作依赖它                                            |
| `activeConversationId`          | 表达式 → `string`                                      | -              | 当前会话 id（宿主管理）；变化触发 `onConversationChange`                                  |
| `branches` / `activeBranchId`   | 表达式                                                 | -              | 消息分支集 + 激活分支（宿主管理，见「分支」）                                             |
| `toolRenderers`                 | 表达式 → `BubbleToolRendererMatch[]`                   | -              | 每工具自定义卡片注册表；缺省用通用回退卡片                                                |
| `requestKey`                    | 表达式 → `string`                                      | -              | `questionCard` 区域的宿主内容参数（区域模板读 `${requestKey}`）                           |
| `componentId` / `componentName` | `string`                                               | 节点 id/testid | `component:<method>` 的显式身份                                                           |

### 插槽（regions）

| 区域             | 说明                                                                                                                                            |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `header`         | 顶部区域                                                                                                                                        |
| `beforeMessages` | 消息列表上方                                                                                                                                    |
| `afterMessages`  | 消息列表下方                                                                                                                                    |
| `emptyState`     | 空消息列表占位                                                                                                                                  |
| `footer`         | 底部区域                                                                                                                                        |
| `questionCard`   | 接管发送器（takeover composer slot）：区域存在且渲染非 null 时替换内嵌发送器；缺省或渲染 null 时回退内嵌发送器。区域 scope 可读 `${requestKey}` |

区域 scope 投影（`ai` scope label）：`${isProcessing}`、`${messages}`（回合边界的快照）、`${activeConversationId}`、`${requestKey}`。

### 事件

| 事件                   | payload                                     | 说明                                                  |
| ---------------------- | ------------------------------------------- | ----------------------------------------------------- |
| `onResponseComplete`   | `{ message }`（末条助手消息快照）           | 一次回复完整结束（requestState→completed）            |
| `onError`              | `{ error }`（引擎 lastError）               | 请求/流式错误                                         |
| `onAbort`              | `{}`                                        | 用户中止                                              |
| `onConversationChange` | `{ conversationId }`                        | `activeConversationId` 变化（首挂载不触发）           |
| `onBranchChange`       | `{ type: 'ai:branch-change', branchId }`    | 气泡分支切换（宿主据此 `component:setMessages` 加载） |
| `onApproval`           | `{ type: 'ai:tool-call-approval', action }` | 气泡路径 HITL 审批（approve/reject）                  |

### 组件方法（`component:<id>`）

| 方法             | 参数                                     | 说明                                               |
| ---------------- | ---------------------------------------- | -------------------------------------------------- |
| `sendMessage`    | `{ text }` 或 `{ parts }`                | 发送文本/多模态消息；流式中再发被显式拒绝          |
| `abort`          | -                                        | 中止当前请求                                       |
| `clear`          | -                                        | 清空消息；流式中被显式拒绝                         |
| `getMessages`    | -                                        | 返回只读消息快照                                   |
| `setMessages`    | `{ messages }`                           | 替换消息列表（分支加载）                           |
| `regenerate`     | `{ branchId? }`                          | 重新生成最后一条助手回复                           |
| `setSenderDraft` | `{ text, mode?: 'append' \| 'replace' }` | 写发送器草稿（缺省 append；replace 空串=清空草稿） |

### `ai` 命名空间动作

schema 内可直接 dispatch（引擎未就绪或无 `conversationController` 时返回显式错误）：

| 动作                    | 参数                    | 说明             |
| ----------------------- | ----------------------- | ---------------- |
| `ai:send`               | `{ text }`              | 发送一条用户消息 |
| `ai:abort`              | -                       | 中止当前请求     |
| `ai:clear`              | -                       | 清空消息         |
| `ai:regenerate`         | `{ branchId? }`         | 重新生成         |
| `ai:createConversation` | `{ title?, metadata? }` | 新建会话         |
| `ai:switchConversation` | `{ id }`                | 切换会话         |
| `ai:deleteConversation` | `{ id }`                | 删除会话         |
| `ai:renameConversation` | `{ id, title }`         | 重命名会话       |

```json
{
  "type": "button",
  "label": "发送问候",
  "onClick": { "action": "ai:send", "args": { "text": "你好" } }
}
```

### 工具循环（agentic tools）

配置 `tools`（表达式 → `AiToolSchema[]`）与 `toolExecutor`（表达式 → `ToolExecutor`）后，引擎自动执行多轮 `tool_calls` 循环（上限 `maxToolRounds`，默认 8）。`ai-tool-call` 渲染器展示每次调用的状态/参数/结果；审批通道见下方「ai-tool-call」。

### 分支（branches）

引擎不存分支集：`branches`/`activeBranchId` 由宿主管理并投影给每个 `ai-bubble` 渲染 prev/next 选择器；`regenerate` 产生的助手消息带 `metadata.branchId`。切换分支用 `component:setMessages`（或 `ai` 命名空间外的宿主逻辑），`onBranchChange` 触发宿主加载。

## 消息列表与气泡

### ai-message-list

消息列表容器：自动滚动到底部（`useAutoScroll`）、空态插槽。可独立使用或被 `ai-chat` 内嵌（`ai-chat` 的 `showTimestamp`/`showAvatar` 透传给它）。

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

插槽：`emptyRegion`（value-or-region）——消息为空时的占位模板。

### ai-bubble

单条消息气泡：角色对齐、markdown 流式缓冲、工具调用块、分支切换、HITL 审批。`message` 以表达式从 scope 取（如 `${message}`）；典型用法是与 `ai-chat` 组合成自定义布局（程序化视图组件 `AiBubbleView` 可宿主直接组合）。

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

输入发送器：提交键模式、字数限制、草稿清空、富文本扩展。可与 `ai-chat` 组合成自定义布局；`loading` 缺省读引擎流式状态。

```json
{
  "type": "ai-sender",
  "placeholder": "输入消息…",
  "submitType": "enter",
  "clearOnSubmit": true,
  "showWordLimit": true,
  "onSubmit": { "action": "ai:send", "args": { "text": "${text}" } }
}
```

| 属性               | 类型                                                   | 默认值    | 说明                                                                                                       |
| ------------------ | ------------------------------------------------------ | --------- | ---------------------------------------------------------------------------------------------------------- |
| `placeholder`      | `string`                                               | -         | 占位文本                                                                                                   |
| `loading`          | 表达式 → `boolean`                                     | 引擎状态  | 流式进行中（禁用输入 + 停止按钮）；独立使用时可表达式指定                                                  |
| `maxLength`        | `number`                                               | -         | 草稿最大长度                                                                                               |
| `showWordLimit`    | `boolean`                                              | `false`   | 渲染 `n/maxLength` 计数器                                                                                  |
| `submitType`       | `'enter' \| 'ctrlEnter' \| 'shiftEnter'`               | `'enter'` | 提交键                                                                                                     |
| `clearOnSubmit`    | `boolean`                                              | `true`    | 提交成功后清空草稿                                                                                         |
| `senderExtensions` | 表达式 → `React.ComponentType<AiSenderExtensionProps>` | -         | 富文本扩展（Tiptap：`@nop-chaos/flux-renderers-ai/rich-text` 的 `${$ai.tiptapSender}`）；缺省内置 Textarea |

| 事件       | payload    | 说明                   |
| ---------- | ---------- | ---------------------- |
| `onSubmit` | `{ text }` | 提交（纯文本序列化后） |
| `onCancel` | `{}`       | 中止流式请求           |
| `onChange` | `{ text }` | 草稿变化               |

### ai-voice-input

语音输入按钮：直接调用 Web Speech API（用户手势触发的浏览器能力，不走 `RendererEnv`）。`onResult` 输出转写文本，宿主通常喂给 `ai-sender` 草稿或 `component:sendMessage`。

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

| 事件       | payload                                   | 说明                                             |
| ---------- | ----------------------------------------- | ------------------------------------------------ |
| `onResult` | `{ type: 'ai:voice-result', transcript }` | 识别结果（最终文本，interim 开启时含中间结果）   |
| `onError`  | `{ type: 'ai:voice-error', reason }`      | 失败（`reason: 'unsupported'` = 浏览器不支持等） |

## 会话与引导

### ai-conversations

会话侧栏：列表/重命名/删除/新建。数据（`conversations`/`activeId`）由宿主以表达式从 scope 提供，组件只派发意图事件。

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

### ai-welcome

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

提示词推荐卡片列表（静态 prompt），点击触发 `onSelect`。常用于 `ai-welcome` 底部或 `ai-chat` 的 `emptyState`。

```json
{
  "type": "ai-prompts",
  "items": [
    { "label": "写一封周报", "description": "根据本周任务生成", "icon": "lightbulb" },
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

消息底部动作条（copy/refresh/like/dislike/sources）。copy/refresh/like/dislike 有内建副作用（复制文本、经 `ai-chat` 引擎 regenerate、把点赞/点踩写入 `message.metadata.feedback`）；`sources` 打开 Popover 列出 `message.metadata.sources`。`onAction` 是通知事件，动作语义由渲染器执行。

```json
{
  "type": "ai-feedback",
  "message": "${message}",
  "onAction": { "action": "showToast", "args": { "message": "${action}" } }
}
```

| 属性      | 类型                                                                   | 默认值               | 说明                                |
| --------- | ---------------------------------------------------------------------- | -------------------- | ----------------------------------- |
| `message` | 表达式 → `ChatMessage`                                                 | -                    | 消息对象（copy/refresh 的内容来源） |
| `actions` | 表达式 → `('copy' \| 'refresh' \| 'like' \| 'dislike' \| 'sources')[]` | `['copy','refresh']` | 展示的动作子集（数组按序渲染）      |

| 事件       | payload                                           | 说明               |
| ---------- | ------------------------------------------------- | ------------------ |
| `onAction` | `{ type: 'ai:feedback-action', action, message }` | 任一动作点击后通知 |

### ai-suggestions

动态建议胶囊条：溢出收纳（scroll 横滚 / popover 折叠 +N）。

```json
{
  "type": "ai-suggestions",
  "items": [{ "text": "继续展开第 2 点" }, { "text": "换一种口吻" }],
  "overflowMode": "popover",
  "maxVisible": 3,
  "onSelect": { "action": "ai:send", "args": { "text": "${item.text}" } }
}
```

| 属性           | 类型                                                      | 默认值     | 说明                                                               |
| -------------- | --------------------------------------------------------- | ---------- | ------------------------------------------------------------------ |
| `items`        | 表达式 → `AiSuggestionItem[]`（`text` 必填；`icon` 可选） | -          | 建议列表                                                           |
| `overflowMode` | `'expand' \| 'scroll' \| 'popover'`                       | `'scroll'` | `expand` 全展示 / `scroll` 横向滚动 / `popover` 超出折叠进 Popover |
| `maxVisible`   | `number`                                                  | `3`        | popover 模式下溢出前可见数量                                       |

| 事件       | payload                                         | 说明         |
| ---------- | ----------------------------------------------- | ------------ |
| `onSelect` | `{ type: 'ai:suggestion-select', item, index }` | 点击建议胶囊 |

## 工具调用与内容组件

### ai-tool-call

单次工具调用卡片：状态图标/工具名/参数与结果展开/HITL 审批脚注。`toolCall`/`state` 以表达式从消息块或引擎状态取。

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

| 属性          | 类型                           | 默认值 | 说明                                         |
| ------------- | ------------------------------ | ------ | -------------------------------------------- |
| `toolCall`    | 表达式 → `ChatToolCall`        | -      | 工具调用对象                                 |
| `state`       | 表达式 → `ChatToolCallUIState` | -      | UI 状态（status / open / result / approval） |
| `defaultOpen` | `boolean`                      | -      | 参数面板默认展开                             |

插槽：`body`（value-or-region）——替换内建参数/结果展开区（行框仍保留）。

| 事件         | payload                                                           | 说明                                                                       |
| ------------ | ----------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `onApproval` | `{ type: 'ai:tool-call-approval', action, toolCall, toolCallId }` | 用户点击 approve/reject；引擎只持有 `state.approval`，工作流由宿主动作决定 |

### ai-attachments

附件选择/展示：图片缩略图或文件卡片行，支持拖拽与粘贴；`maxSize`/`maxFiles` 超限走 `onError` 并不收下文件。上传由宿主经 `onUpload` 接管（`status: uploading/success/error` 宿主驱动）。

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
| `onUpload` | `{ type: 'ai:attachments-upload', attachments }` | 点击上传（宿主执行实际上传）                   |

### ai-citations

引用标注：`inline` 模式解析 `message.content` 中的 `[N]` 角标渲染悬停卡；`list` 模式把来源渲染为底部参考文献列表。来源缺省读 `message.metadata.sources`，`sources` 显式覆盖。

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

Token 用量展示：读 `message.metadata.usage`（连接器填充的 OpenAI 风格用量）渲染环形（used / contextLimit）+ 文本计数；`contextLimit` 缺省时环省略、只显示文本。费用记账是宿主职责，组件只渲染 `usage.cost`。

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

| 事件      | payload                                   | 说明         |
| --------- | ----------------------------------------- | ------------ |
| `onClick` | `{ type: 'ai:token-usage-click', usage }` | 点击用量区域 |

## 消息引擎与宿主工具（宿主侧）

```ts
import {
  createMessageEngine,
  createThinkingPlugin,
  createToolPlugin,
  createLengthPlugin,
  createReactMessageAdapter,
  createNativeMessageAdapter,
  useConversation,
  useMessage,
  useEngineView,
  useAutoScroll,
} from '@nop-chaos/flux-renderers-ai';

const engine = createMessageEngine({
  adapter: createReactMessageAdapter(), // 或 createNativeMessageAdapter() 用于非 React
  plugins: [createThinkingPlugin(), createToolPlugin(), createLengthPlugin()],
});
engine.sendMessage('你好'); // 或 sendMessage([{ type: 'text', text }])
```

- `MessageEngine`：框架无关状态机（消息列表、流式增量、abort、regenerate、工具循环、分支 stamp），状态经 `MessageStateAdapter` 对外投影
- `createStreamBasedAiConnector`：基于 `env.stream` 的 OpenAI ChatCompletion chunk 流式连接器
- `useConversation`：多会话管理器（列表/增删改/持久化 `ConversationStorageStrategy`）；其活动引擎可注入 `ai-chat.engine` 共享
- `useMessage` / `useEngineView` / `useAutoScroll`：程序化组合用的 React 适配 hooks
- `AiChatProvider` / `useAiChatContext`：`ai-chat` 内部上下文（组合自定义布局、`ai-feedback` 的 regenerate 通道均经它）
- 富文本：`@nop-chaos/flux-renderers-ai/rich-text` 子路径提供 Tiptap 发送器扩展（`createTiptapSender`），经 `senderExtensions` 挂入 `ai-sender`/`ai-chat`

## 注意事项

- **引擎实例不进 reactive scope**：`connector`/`engine`/`tools` 等是表达式解析出的宿主对象（`${$ai.xxx}`），不是 scope 快照——不要把它们赋进普通 data 字段做响应式绑定
- **流式必配 `env.stream`**：`createStreamBasedAiConnector` 依赖 `env.stream`，缺省时连接器 `stream()` 直接抛错
- **流式中再发被丢弃**：`ai:send` / `component:sendMessage` / `component:regenerate` 在引擎流式中返回显式 busy 错误（不是静默 ok）
- **无网络渲染器**：`ai-voice-input` 直接用 Web Speech API，不走 `RendererEnv`；`ai-token-usage` 纯展示 `metadata.usage`
