# AI 对话中枢（`ai-chat`）

AI 对话渲染器家族：`ai-chat` 中枢组件 + 13 个卫星组件，配套框架无关的消息引擎（MessageEngine）、React 适配器与流式连接器。包：`@nop-chaos/flux-renderers-ai`，宿主启动时注册：

```ts
import { registerAiRenderers } from '@nop-chaos/flux-renderers-ai';
registerAiRenderers(registry); // 注册全部 ai-* type
```

13 个卫星组件（消息列表、气泡、发送器、会话侧栏、欢迎区、提示词、反馈、工具调用卡、附件、引用、语音输入、用量、建议）的参考见 [ai-components.md](ai-components.md)；本页只讲中枢、宿主接线与消息引擎。

## 组件总览

| type               | 角色         | 说明                                                 |
| ------------------ | ------------ | ---------------------------------------------------- |
| `ai-chat`          | 中枢容器     | 内嵌消息列表 + 气泡 + 发送器，持有 MessageEngine     |
| `ai-message-list`  | 消息列表     | 自动滚动到底部 + 空态插槽 + 虚拟滚动                 |
| `ai-bubble`        | 单条消息气泡 | 角色对齐、markdown 流式缓冲、分支切换、HITL 审批     |
| `ai-sender`        | 输入发送器   | 提交键模式、字数限制、富文本扩展                     |
| `ai-conversations` | 会话侧栏     | 会话列表 / 搜索 / 重命名 / 删除 / 新建               |
| `ai-welcome`       | 空会话欢迎区 | 标题/描述/图标/对齐/底部操作区                       |
| `ai-prompts`       | 提示词推荐   | 静态 prompt 卡片列表，点击触发 `onSelect`            |
| `ai-feedback`      | 消息反馈     | copy/refresh/like/dislike/sources 动作条，`onAction` |
| `ai-tool-call`     | 工具调用展示 | 状态/参数面板/审批（HITL），body 插槽                |
| `ai-attachments`   | 附件管理     | 图片/文件列表，拖拽粘贴，超限校验                    |
| `ai-citations`     | 引用标注     | 内联 `[N]` 角标或底部来源列表                        |
| `ai-voice-input`   | 语音输入按钮 | Web Speech API，`onResult` 输出转写文本              |
| `ai-token-usage`   | Token 用量   | 读 `message.metadata.usage`，环 + 文本计数           |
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

- **流式能力**：`RendererEnv` 必须提供 `stream`（SSE 流式 fetch，见 `docs/architecture/renderer-env.md`）；缺省时连接器 `stream()` 直接抛错。
- **连接器**：`createStreamBasedAiConnector({ env, buildRequest })` 把 `env.stream` 包装成 `AiConnector`；`buildRequest` 把 `AiConnectorRequest`（`messages` / `tools` / `signal` + 额外 OpenAI 参数）映射为 `StreamApiRequest`（`url` / `method` / `data`）。连接器经 `xui:imports` 命名空间暴露，schema 用表达式引用（如 `${$ai.connectors.mock}`）。
- **注册**：`registerAiRenderers(registry)`。

```ts
import { createStreamBasedAiConnector } from '@nop-chaos/flux-renderers-ai';

const connector = createStreamBasedAiConnector({
  env, // 必须含 env.stream
  buildRequest: (req) => ({
    url: 'https://api.example.com/v1/chat/completions',
    method: 'POST',
    data: { messages: req.messages, stream: true },
  }),
});
// 把 { connectors: { mock: connector } } 经 importLoader 挂入表达式求值环境
```

> 源码：`packages/flux-renderers-ai/src/adapters/ai-connector-factory.ts`

## ai-chat（中枢）

> 源码：`packages/flux-renderers-ai/src/renderers/ai-chat.tsx` · 契约：`packages/flux-renderers-ai/src/definitions/p0-renderer-bindings.ts`

一个组件内组装消息列表、气泡流式渲染与发送器；可选绑定宿主外部引擎实现多会话共享。边界：`engine` 注入非引擎值时告警并回退自建；注入 `null`（会话切换窗口）渲染 `emptyState`；无外部引擎且无 `connector` 时渲染错误态。

### Props

| 属性                            | 类型                                                   | 默认值                         | 说明                                                                                      |
| ------------------------------- | ------------------------------------------------------ | ------------------------------ | ----------------------------------------------------------------------------------------- |
| `connector`                     | 表达式 → `AiConnector`                                 | -                              | 流式连接器（宿主经 `xui:imports` 注入）；无外部引擎时必需                                 |
| `engine`                        | 表达式 → `MessageEngine`                               | 自建                           | 绑定外部引擎（如 `useConversation` 的 `activeEngine`），缺省自建引擎                      |
| `systemPrompt`                  | `string`                                               | -                              | 系统提示词                                                                                |
| `placeholder`                   | `string`                                               | -                              | 发送框占位                                                                                |
| `submitType`                    | `'enter' \| 'ctrlEnter' \| 'shiftEnter'`               | `'enter'`                      | 提交键                                                                                    |
| `maxLength` / `showWordLimit`   | `number` / `boolean`                                   | - / `false`                    | 字数限制与计数器（透传内嵌 sender）                                                       |
| `showTimestamp`                 | `boolean`                                              | `false`                        | 气泡渲染 `metadata.createdAt` 时间脚注                                                    |
| `showAvatar`                    | `boolean`                                              | `false`                        | 气泡渲染角色头像（lucide Bot/User）                                                       |
| `initialMessages`               | 表达式 → `ChatMessage[]`                               | -                              | 初始消息（历史会话恢复）                                                                  |
| `senderExtensions`              | 表达式 → `React.ComponentType<AiSenderExtensionProps>` | -                              | 富文本发送器扩展（如 `${$ai.tiptapSender}`，见 `@nop-chaos/flux-renderers-ai/rich-text`） |
| `tools` / `toolExecutor`        | 表达式                                                 | -                              | agentic 工具循环（见下方「工具循环」）                                                    |
| `maxToolRounds`                 | `number`                                               | `8`                            | 工具循环最大轮数                                                                          |
| `conversationController`        | 表达式 → `AiConversationController`                    | -                              | 会话控制器（宿主注入）；`ai:` 会话类动作依赖它                                            |
| `activeConversationId`          | 表达式 → `string`                                      | -                              | 当前会话 id（宿主管理）；变化触发 `onConversationChange`                                  |
| `branches` / `activeBranchId`   | 表达式                                                 | -                              | 消息分支集 + 激活分支（宿主管理，见「分支」）                                             |
| `toolRenderers`                 | 表达式 → `BubbleToolRendererMatch[]`                   | -                              | 每工具自定义卡片注册表；缺省用通用回退卡片                                                |
| `requestKey`                    | 表达式 → `string`                                      | -                              | `questionCard` 区域的宿主内容参数（区域模板读 `${requestKey}`）                           |
| `componentId` / `componentName` | `string`                                               | 节点 testid→`id` / `'ai-chat'` | `component:<method>` 的显式身份                                                           |

### 插槽（regions）

| 区域             | 说明                                                                                                                                            |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `header`         | 顶部区域                                                                                                                                        |
| `beforeMessages` | 消息列表上方                                                                                                                                    |
| `afterMessages`  | 消息列表下方                                                                                                                                    |
| `emptyState`     | 空消息列表占位（`engine` 注入 `null` 时也用它）                                                                                                 |
| `footer`         | 底部区域                                                                                                                                        |
| `questionCard`   | 接管发送器（takeover composer slot）：区域存在且渲染非 null 时替换内嵌发送器；缺省或渲染 null 时回退内嵌发送器。区域 scope 可读 `${requestKey}` |

区域 scope 投影（scope label `ai`）：`${isProcessing}`、`${messages}`（回合边界的快照）、`${activeConversationId}`、`${requestKey}`。`${$ai.xxx}` 形式需宿主经 `xui:imports` 配别名。

### 事件

| 事件                   | payload                                     | 说明                                                          |
| ---------------------- | ------------------------------------------- | ------------------------------------------------------------- |
| `onResponseComplete`   | `{ message }`                               | 一次回复完整结束；`message` 为末条消息的深拷贝快照            |
| `onError`              | `{ error }`                                 | 请求/流式错误；`error` 为 Error 实例（引擎 `lastError`）      |
| `onAbort`              | `{}`                                        | 用户中止                                                      |
| `onConversationChange` | `{ conversationId }`                        | `activeConversationId` 变化（首挂载不触发；清到 null 也触发） |
| `onBranchChange`       | `{ type: 'ai:branch-change', branchId }`    | 气泡分支切换（宿主据此 `component:setMessages` 加载）         |
| `onApproval`           | `{ type: 'ai:tool-call-approval', action }` | 气泡路径 HITL 审批（`action: 'approve' \| 'reject'`）         |

### 组件方法（`component:<id>`）

| 方法             | 参数                                     | 返回            | 说明                                               |
| ---------------- | ---------------------------------------- | --------------- | -------------------------------------------------- |
| `sendMessage`    | `{ text }` 或 `{ parts }`                | -               | 发送文本/多模态消息；流式中返回 busy 错误          |
| `abort`          | -                                        | -               | 中止当前请求                                       |
| `clear`          | -                                        | -               | 清空消息；流式中返回 busy 错误                     |
| `getMessages`    | -                                        | `ChatMessage[]` | 只读消息快照                                       |
| `setMessages`    | `{ messages }`                           | -               | 替换消息列表（分支加载）                           |
| `regenerate`     | `{ branchId? }`                          | -               | 重新生成最后一条助手回复；流式中返回 busy 错误     |
| `setSenderDraft` | `{ text, mode?: 'append' \| 'replace' }` | -               | 写发送器草稿（缺省 append；replace 空串=清空草稿） |

引擎切换窗口（`engine` 注入 `null`）期间所有方法显式拒绝，不写入隐藏的自建引擎。

### `ai` 命名空间动作

schema 内可直接 dispatch（引擎未就绪或无 `conversationController` 时返回显式错误；`ai:send` / `ai:clear` / `ai:regenerate` 流式中返回 busy 错误）：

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

命名空间不按实例隔离：同页两个 `ai-chat` 时 `ai:*` 路由到后挂载的实例（挂载时控制台告警），多实例页面改用 ComponentHandle 或 per-instance ActionScope。

### 工具循环（agentic tools）

配置 `tools`（表达式 → `AiToolSchema[]`，OpenAI function 形态 `{ type: 'function', function: { name, description?, parameters? } }`）与 `toolExecutor`（表达式 → `(input: { toolCall, signal }) => string \| ToolExecutionResult`，`ToolExecutionResult = { ok, result?, error? }`）后：

- 模型返回 `finishReason: 'tool_calls'` 时，引擎逐个执行 executor，结果写为 `role: 'tool'` 消息并自动发起后续请求，直到模型不再要工具或达到 `maxToolRounds`（默认 8）。
- 超限终止时在最后一条助手消息写 `metadata.toolLoopMaxReached`，消息列表渲染终止提示。
- 每次调用的 UI 状态投影在 `message.state.toolCall[id]`（`status: 'preparing' \| 'running' \| 'success' \| 'failed' \| 'cancelled'`、`result`、`approval`），由气泡内建工具卡或 `ai-tool-call` 渲染。

### 分支（branches）

引擎不存分支集：`branches`/`activeBranchId` 由宿主管理并投影给每个 `ai-bubble` 渲染 prev/next 选择器；`regenerate` 产生的助手消息带 `metadata.branchId`（省略时引擎自增）。切换分支触发 `onBranchChange`，宿主用 `component:setMessages` 加载该分支消息。

## 消息引擎与宿主工具（宿主侧）

> 源码：`packages/flux-renderers-ai/src/engine/create-engine.ts` · 适配器：`packages/flux-renderers-ai/src/adapters/`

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
  adapter: createReactMessageAdapter(), // 非 React 宿主用 createNativeMessageAdapter()
  plugins: [createThinkingPlugin(), createToolPlugin(), createLengthPlugin()],
});
engine.sendMessage('你好'); // 亦接受多模态 parts 数组
```

| 导出                                                               | 用途                                                                                                                                              |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createMessageEngine(options)`                                     | 框架无关状态机（消息列表、流式增量、abort、regenerate、工具循环）；状态经 `MessageStateAdapter` 投影                                              |
| `createReactMessageAdapter` / `createNativeMessageAdapter`         | React（`useSyncExternalStore`）与原生状态适配器                                                                                                   |
| `createThinkingPlugin` / `createToolPlugin` / `createLengthPlugin` | 推理面板 / 工具循环与 UI 状态投影 / 长度护栏插件                                                                                                  |
| `createStreamBasedAiConnector`                                     | 基于 `env.stream` 的 OpenAI ChatCompletion chunk 流式连接器（见「宿主接线」）                                                                     |
| `useConversation(options)`                                         | 多会话管理器（列表/增删改/持久化 `ConversationStorageStrategy`）；返回 `activeEngine` + `controller`，`activeEngine` 可注入 `ai-chat.engine` 共享 |
| `useMessage` / `useEngineView` / `useAutoScroll`                   | 程序化组合用的 React 适配 hooks                                                                                                                   |
| `AiChatProvider` / `useAiChatContext`                              | `ai-chat` 内部上下文（组合自定义布局、`ai-feedback` 的 regenerate 通道均经它）                                                                    |
| `@nop-chaos/flux-renderers-ai/rich-text`                           | `createTiptapSender` 富文本发送器扩展，经 `senderExtensions` 挂入 `ai-sender`/`ai-chat`                                                           |

## 注意事项

- **引擎实例不进 reactive scope**：`connector`/`engine`/`tools` 等是表达式解析出的宿主对象（`${$ai.xxx}`），不是 scope 快照——不要把它们赋进普通 data 字段做响应式绑定
- **流式必配 `env.stream`**：`createStreamBasedAiConnector` 依赖 `env.stream`，缺省时连接器 `stream()` 直接抛错
- **流式中再发被拒绝**：`ai:send` / `ai:clear` / `ai:regenerate` / `component:sendMessage` / `component:clear` / `component:regenerate` 在引擎流式中返回显式 busy 错误（不是静默 ok）
- **无网络渲染器**：`ai-voice-input` 直接用 Web Speech API，不走 `RendererEnv`；`ai-token-usage` 纯展示 `metadata.usage`
