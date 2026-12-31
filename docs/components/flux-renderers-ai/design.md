# flux-renderers-ai 包设计

> **版本**：v2（按 `audit.md` 修订；v1 → v2 变更摘要见 §19 / `implementation.md`）
> **当前状态**：v2 已解决所有 FIX 项；待独立 fresh session 复审

## 1. 包定位

- `flux-renderers-ai` 是 flux 在 Layer 7（renderer 层）新增的 AI 对话渲染器包，让 schema 作者用声明式 JSON 搭建完整的 AI 对话界面：消息气泡、流式输出、输入发送、会话管理、附件、工具调用、推荐提示词。
- 包内同时承载 **AI 消息引擎**（框架无关核心 + React 适配），这是从 `tiny-robot`（Vue 3 实现，OpenTiny 团队，MIT）的 `kit/src/message/` 移植并改写为 React 19 + flux 风格的产物。引擎本身不依赖 flux-runtime，但通过渲染器与（可选的）ActionScope namespace / ComponentHandleRegistry 与 flux 平台能力对接。
- 与 `flux-renderers-content`（内容/反馈/媒体）、`flux-renderers-layout`（布局/流程/动作）并列，遵循同一包结构模板、同一渲染器契约、同一 styling contract。
- 主入口 `registerAiRenderers(registry)` 由 host 调用注册全部渲染器。

## 2. 设计目标

1. **声明式优先**：一个完整的对话界面（消息列表 + 输入框 + 流式响应）应能用一份 JSON schema 表达，不写一行 React 代码。
2. **引擎与渲染解耦**：消息状态机、流式累积、插件链、abort、存储等"行为"放在框架无关的引擎里；React 仅负责订阅与渲染。引擎可独立单测。
3. **flux 契约一致性**：所有渲染器遵守 `RendererComponentProps`（数据从 `props.props/meta/regions/events/helpers` 读，不直接访问 store），响应式读走 `useScopeSelector` 等 selector hooks，UI 组件全部来自 `@nop-chaos/ui`。
4. **平台能力渐进接入**：P0 自包含（engine 在包内 React Context 传播即可工作）；P1 把 `ai:send / ai:abort / ai:createConversation` 注册为 ActionScope namespace；P2 把 engine 作为 ComponentHandle 暴露，供跨组件控制。
5. **可替换的 AI 后端**：通过 `AiConnector` 函数式抽象接入任何 OpenAI 兼容服务（OpenAI、DeepSeek、通义、Kimi、自部署 vLLM 等），不绑死单一 SDK。
6. **不重写 AMIS**：AMIS 没有 AI 对话原生组件；本包是 flux 原生能力扩展，参考 tiny-robot 而非 AMIS。

## 3. 非目标

- 不实现 MCP（Model Context Protocol）协议客户端本体（Phase 7 可选，需引入 `@modelcontextprotocol/sdk` 作为可选 peerDep）。
- 不实现 Skills 系统（Anthropic 风格的 skill 文件夹加载）——非核心，按需再评估。
- ~~不实现 Sender 的 Tiptap 富文本扩展（@提及、模板插入、Slash 命令）作为 P0；P0 用 `<Textarea>` + auto-resize + 键盘事件。Tiptap 集成是 Phase 6 可选项。~~ → **P6（A6）已落地**：`senderExtensions` schema 字段 + `./rich-text` 子路径导出 `createTiptapSender()` 工厂（含内置 @提及 / 模板 / Slash 扩展）。Tiptap 为可选 peerDep，host 未 import `./rich-text` 时 bundle 不含 Tiptap（bundle 隔离守卫见 `contract-honesty.test.ts`）。P0 `<Textarea>` 降级行为不变。
- 不引入组件级 `api` 字段：所有 AI 请求通过 `AiConnector` 抽象注入，业务方在 host 层提供 connector 实现（封装自家后端 / 网关 / 鉴权），渲染器只接受已构造好的 connector 函数。
- 不在 P0 接 flux form owner：消息状态由 engine 自持，不写回 form value（避免 form 验证、提交语义被污染）。Phase 5 再评估"把 messages 序列化进 scope 字段"的高级场景。

> **Decision-A（P4 裁定，messages 进 form 字段）**：经 P4 Phase 1 评估裁定为 **落地 host 范式（路径 a）**，不扩 engine、不破 INV-17。host 在 `onResponseComplete`/按钮 handler 调 Layer C `component:getMessages` 取快照 → **序列化（深拷贝，如 `structuredClone`/JSON）** → `setValue` 写入 scope/form 字段。序列化步骤是 INV-17 的关键：`engine.messages` 仍是域内部唯一真源，host 持有独立副本（直接持有 engine 返回的引用会污染域内部，host 必须 copy）。proof 见 `packages/flux-renderers-ai/src/renderers/__tests__/phase4-platform-linkage.test.tsx`。本包无需新增 engine/handle 方法。
>
> **Decision-A renderer-side enforcement（Plan {2}，AI-02/AI-09）**：除 host 侧 copy 外，`ai-chat` 渲染器本身在投影与事件 handoff 处再做一次防御性快照，使「直接持有引用污染域内部」在渲染器边界即不可能发生：(1) `hostScopeData.messages`（descendant 经 `useScopeSelector`/`${messages}` 读到的投影）为 `structuredClone(messages)` 快照，非 engine 内部数组；(2) `onResponseComplete({ message })` 的 message 在发出前 `structuredClone`，host 在后续 turn/regenerate 改动该引用不会回写 engine。投影为 turn-boundary 快照（非 live feed）；host 需要当前全集仍走 `component:getMessages`。proof 见 `renderers/__tests__/ai-chat-projection.test.tsx`（AI-02/AI-09）。
>
> **投影重建触发条件（P1-6 2026-08-10 multi-audit + FIND-06 2026-08-11 补盲区）**：投影快照不仅在 turn-boundary（`isProcessing` true→false）重建——engine 替换（会话切换 / `clear()` / `setMessages` 复水）为双 idle，无翻转，快照会无限期显示上一会话。现触发 = ① `isProcessing` 翻转（boundary 克隆）；② `requestState` 进入终态（completed/aborted/error）；③ messages **数组引用**变化（clear/setMessages/engine swap 在 mutate recipe 内整体替换数组）——**无条件**（FIND-06 盲区 B：交换到后台流式会话 B(idle→processing) 时立即克隆，streaming 期间数组引用稳定不会误触发）；④ 空闲期 messages **length** 变化（engine 原地变更——abort 空产物 drop 的 `splice` 不换引用，此信号使 P2-14 幽灵在 abort 边界重建后被二次 idle 重建清除）；⑤ 空闲期消息集**元素恒等指纹**变化（FIND-06 盲区 A：last-message id + finishReason + tool_calls length——abort-mid-executor 后 `cleanDanglingAssistantAt` 的 strip-keeps-text 原地等长元素替换同引用同长度，仅指纹可见，修复前 pre-strip ghost tool_calls 保留到下一轮次）。成本纪律保持：streaming 期间不克隆（`snapSourceRef`/`snapLength`/`snapFingerprint` 恒等收敛，守卫不重触发）。proof 见 `ai-chat-projection.test.tsx` P1-6 用例集（engine swap / clear / 复水 / abort-ghost）+ FIND-06 用例集（strip 盲区 / swap-to-streaming 盲区）。

- 不引入新的 RendererDefinition 字段、新的 field kind、新的 marker 命名规则——严守现有契约（参见 `docs/references/renderer-interfaces.md`、`docs/architecture/styling-system.md`）。

## 4. 与 tiny-robot 的对照

| 维度                     | tiny-robot（Vue 3）                                                 | flux-renderers-ai（React 19 + flux）                                                                    | 决策                   |
| ------------------------ | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ---------------------- |
| UI 框架                  | Vue 3.3 + `@opentiny/vue` + Tiptap/vue-3                            | React 19 + `@nop-chaos/ui` + 可选 Tiptap/react                                                          | 重写                   |
| 组件契约                 | Vue props/emits/slots + `provide/inject`                            | `RendererComponentProps` + 标准 hooks 表                                                                | 重写                   |
| 状态管理                 | Vue ref/reactive + `useBubbleStore` reactive 对象                   | `MessageEngine` + React adapter（`useSyncExternalStore`）                                               | 引擎保留，adapter 重写 |
| 消息引擎                 | `kit/src/message/core/engine.ts`（框架无关）                        | `src/engine/` 直接移植                                                                                  | **保留源码**           |
| 流式累积                 | `combineDeltaData` 算法                                             | 同                                                                                                      | **保留源码**           |
| 插件链                   | thinkingPlugin / toolPlugin / lengthPlugin / skillPlugin            | 前三个保留，skillPlugin 不移植                                                                          | 保留                   |
| Provider 抽象            | `ResponseProvider` 函数式（新）+ `BaseModelProvider`（@deprecated） | 只保留 `AiConnector`                                                                                    | 改进                   |
| 富文本编辑               | Tiptap/vue-3 强耦合                                                 | `<Textarea>` + auto-resize（P0）；Tiptap/react 可选（P6）                                               | 简化                   |
| Markdown                 | markdown-it + DOMPurify                                             | `react-markdown` + `remark-gfm` + `rehype-raw` + DOMPurify（与 `flux-renderers-content/markdown` 对齐） | 复用现有依赖           |
| 主题                     | `--tr-*` CSS 变量 + `data-tr-color-mode` 属性                       | flux 现有 token + Tailwind（不引入新 token 命名空间）                                                   | 改写                   |
| 存储                     | LocalStorage / IndexedDB，含 Vue proxy 解包                         | 同接口，去掉 Vue 依赖，用 `structuredClone`                                                             | 改进                   |
| MCP/Skills               | skillPlugin + skill storage（fs/node/browser）                      | 不移植                                                                                                  | 丢弃                   |
| 会话组件 `Conversations` | 空壳（3 行占位）                                                    | 实做 `ai-conversations` 渲染器                                                                          | 改进                   |
| Bubble 渲染器注册制      | `find/renderer/priority` + 默认渲染器                               | **保留设计**，组件用 React 重写                                                                         | 保留设计               |

## 5. Flux 中的包定位

| 属性         | 值                                                                                                                                     |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| 包名         | `@nop-chaos/flux-renderers-ai`                                                                                                         |
| 目录         | `packages/flux-renderers-ai/`                                                                                                          |
| Layer        | L7（renderer 层）                                                                                                                      |
| 依赖方向     | 仅可被 `flux` bundle（L8）和 host 应用依赖；不可被 L1–L6 反向依赖                                                                      |
| 工作区依赖   | `flux-core`、`flux-react`、`flux-i18n`、`ui`（按需 `flux-runtime`）                                                                    |
| 同层互依     | 默认不依赖其他 renderer 包；若复用 markdown sanitize，可走 `flux-renderers-content` 导出的纯函数（不绕走渲染器组件）                   |
| 包内模块分层 | `src/engine/`（框架无关）→ `src/adapters/`（React 适配 + host helpers）→ `src/renderers/`（flux 渲染器）→ `src/storage/`（仅接口契约） |

### 5.1 渲染器清单

> **实现状态**（2026-07-24）：P0 的 4 个渲染器（`ai-chat` / `ai-message-list` / `ai-bubble` / `ai-sender`）已在 A1 落地（✅）。P1 渲染器（`ai-conversations` / `ai-welcome` / `ai-prompts` / `ai-feedback`）已在 A2 落地（✅）。P2 渲染器（`ai-tool-call` / `ai-attachments`）已在 A3 落地（✅）——含 engine agentic 工具循环、Layer C ComponentHandle、`ai-bubble` tools/reasoning/image content renderer、A-6~A-12 深化项、消息编辑、虚拟滚动。P3 渲染器（`ai-citations` / HITL）已在 A4 落地（✅）。P4 高级集成（`ai-voice-input` / `ai-token-usage` / 消息分支 / `ai-suggestions` + 两平台联动 Decision）已在 A5 落地（✅）。P6 Tiptap 富文本 sender（A6）已落地（✅）——`senderExtensions` schema 字段 + `./rich-text` 子路径 + `createTiptapSender` 工厂。P7 尚未实现（⬜）。

| Phase | type               | 类别   | 职责                                                                             | 状态 |
| ----- | ------------------ | ------ | -------------------------------------------------------------------------------- | ---- |
| P0    | `ai-chat`          | Layout | 完整对话面板（messages + sender + auto-scroll + 状态管理）                       | ✅   |
| P0    | `ai-message-list`  | Layout | 消息列表（自动滚动、注册制渲染、A-8 虚拟滚动）                                   | ✅   |
| P0    | `ai-bubble`        | Widget | 单条消息气泡（含 reasoning / tool_calls / markdown / image / 消息编辑）          | ✅   |
| P0    | `ai-sender`        | Widget | 输入区（submit / cancel / 字数 / Enter 提交）                                    | ✅   |
| P1    | `ai-conversations` | Widget | 会话列表侧边栏（新建/切换/重命名/删除）                                          | ✅   |
| P1    | `ai-welcome`       | Widget | 空状态欢迎页 + icon/title/description/footer                                     | ✅   |
| P1    | `ai-prompts`       | Widget | 推荐提示词卡片列表（垂直/水平/折行）                                             | ✅   |
| P1    | `ai-feedback`      | Widget | 消息底部操作条（copy/refresh/like/dislike/sources）                              | ✅   |
| P2    | `ai-attachments`   | Widget | 附件上传/预览（图片模式 / 卡片模式 / 拖放 / 多模态 image_url 发送）              | ✅   |
| P2    | `ai-tool-call`     | Widget | 工具调用卡片（状态、展开、JSON 高亮、A-6 按工具名注册专用渲染器、A-12 状态颜色） | ✅   |

- 现状注记（R2-2c 复核 DA-3，2026-09-25）：本文 L84「JSON 高亮已交付」与 L451「同一 theme-var 调色板」在宿主令牌约定下不成立——playground `--primary` 等为 HSL 分量裸值，`var(--primary, fallback)` 写法替换后计算值非法回退继承，tok-key/str 高亮色全部回退前景色（R2-2c-B4-48 review-a 根因改判）；修复前 JSON 语法高亮无视觉效果。
  | P3 | `ai-citations` | Widget | 内联引用气泡（`[N]` 检测 + 悬停卡片 + 来源列表） | ✅ |
  | P3 | HITL 审批 | 增强 | `ai-tool-call` 增 `approval` 状态 + approve/reject 按钮 | ✅ |
  | P4 | `ai-voice-input` | Widget | 语音输入（Web Speech API 直呼，非 IO 不经 env） | ✅ |
  | P4 | `ai-token-usage` | Widget | Token / 成本 / 上下文占比显示（数据由 connector 填充 metadata） | ✅ |
  | P4 | 消息分支 | 增强 | 重新生成时分支切换（branches 由 host 管理） | ✅ |
  | P4 | `ai-suggestions` | Widget | 建议气泡（Popover / Pills）— 从 P2 降至 P4（`ai-prompts` 已覆盖） | ✅ |
  | P6 | Tiptap 富文本 sender | 增强 | `ai-sender.senderExtensions` + `./rich-text` 子路径（`createTiptapSender` 工厂 + 内置 @提及 / 模板 / Slash 扩展，可选 peerDep） | ✅ |
  | P7（可选） | `ai-mcp-manager` | Widget | MCP server 管理（启用/禁用/添加），需 host 注入 MCP 客户端 | ⬜ |

> 详细的组件级改进（流式光标 / 时间戳 / 代码块复制按钮 / 工具状态颜色 / 拖放附件 / 消息编辑 / LaTeX 评估等）见 [`improvement-analysis.md`](./improvement-analysis.md) §4。Phase 路线与改进项 ID 映射见 [`implementation.md`](./implementation.md) §2。

### 5.2 与现有 renderer 的协作

- `ai-bubble` 渲染 markdown 内容时**复用** `flux-renderers-content/markdown` 的 sanitize 工具（导出为纯函数 `sanitizeHtml`），避免重复实现 XSS 防护。M2-WI2（2026-12-30）起 ai-bubble 源路径传 `{ allowSvg: true }`（静态 SVG 安全子集，安全契约见 `docs/architecture/security-design-requirements.md` R8；`foreignObject`/`use`/SMIL/`math` 仍由 hast 层剥离）；mermaid 输出注入路径见 §10.4 重新决策段。
- `ai-chat` 的 header / footer slot 可包含任意 flux renderer（button、cards、statistics 等），通过 `regions.header.render()` 渲染。
- 工具栏按钮（发送、停止、清空、附件）全部用 `@nop-chaos/ui` 的 `Button` / `IconButton`，不写 raw HTML。

## 6. 包结构与目录组织

```
packages/flux-renderers-ai/
├── package.json
├── tsconfig.json                    # extends ../../tsconfig.base.json, noEmit
├── tsconfig.build.json              # declaration, outDir:dist, exclude tests
├── vitest.config.ts                 # 复用 ../../vitest.shared.ts
└── src/
    ├── index.ts                     # 单一公开入口（分组：types / renderers / host utilities）
    ├── schemas.ts                   # 所有 Schema 类型集中
    ├── ai-renderer-definitions.ts   # RendererDefinition[] 主注册表
    ├── styles.css                   # marker 样式（起步仅占位）
    ├── test-support.ts              # createMockRendererProps
    ├── ai-test-support.tsx          # 渲染器测试 fixture（tsx，含 React 组件 mock）
    ├── __tests__/
    │   └── contract-honesty.test.ts # 契约守卫
    │
    ├── engine/                      # 框架无关核心（移植自 tiny-robot）
    │   ├── __tests__/               # engine 单测（engine.test.ts / adapter-contract / tool-loop / branches / utils / ...）
    │   ├── create-engine.ts         # createMessageEngine
    │   ├── types.ts                 # ChatMessage / MessageEngine / AiConnector / 插件接口
    │   ├── utils.ts                 # combineDeltaData / makeAbortable / ...
    │   ├── state-adapter.ts         # MessageStateAdapter 接口 + BaseMessageStateAdapter
    │   ├── native-adapter.ts        # createNativeMessageAdapter（公共默认 adapter，见 engine.md §8.2）
    │   ├── branching.ts             # A-16 消息分支辅助（regenerate / branchId 盖章）
    │   ├── tool-execution.ts        # P2 agentic 工具循环执行器（ToolExecutor 协议）
    │   └── plugins/
    │       ├── thinking-plugin.ts
    │       ├── tool-plugin.ts
    │       └── length-plugin.ts
    │
    ├── adapters/                    # React 适配 + host helpers
    │   ├── __tests__/               # adapter 单测（use-message / use-conversation* / react-adapter / use-engine-view / ai-component-handle / ai-connector-factory）
    │   ├── react-adapter.ts         # createReactMessageAdapter（useSyncExternalStore 桥接）
    │   ├── use-message.ts           # useMessage(options) hook（host utility）
    │   ├── use-engine-view.ts       # useEngineView hook（外部 engine 注入绑定，design.md §11.2）
    │   ├── use-conversation.ts      # useConversation(options) hook（host utility）
    │   ├── use-auto-scroll.ts       # useAutoScroll hook（P2 公开为 host utility）
    │   ├── ai-connector-factory.ts  # createStreamBasedAiConnector(env) —— host helper
    │   ├── ai-chat-context.tsx      # AiChatProvider / useAiChatContext（渲染器内部 Context）
    │   ├── ai-action-provider.ts    # Layer B：createAiActionProvider（`ai` namespace 7 actions）
    │   ├── ai-component-handle.ts   # Layer C：createAiComponentHandle（ComponentHandle 6 methods）
    │   └── ai-conversation-controller.ts  # AiConversationController bridge（会话级 action 委托）
    │
    ├── storage/                     # 仅类型契约，不含具体实现
    │   └── types.ts                 # ConversationStorageStrategy 接口（host 经 import 注入实现）
    │
    ├── renderers/                   # flux 渲染器（每个一个 .tsx + .test.tsx）
    │   ├── __tests__/               # 渲染器单测（renderers / a11y / component-handle / namespace-integration / ai-chat-* / ai-sender-* / ai-tool-call-hitl / phase4 / phase5 / ...）
    │   ├── ai-chat.tsx
    │   ├── ai-message-list.tsx
    │   ├── ai-sender.tsx
    │   ├── ai-conversations.tsx
    │   ├── ai-welcome.tsx
    │   ├── ai-prompts.tsx
    │   ├── ai-feedback.tsx
    │   ├── ai-attachments.tsx
    │   ├── ai-tool-call.tsx
    │   ├── ai-citations.tsx
    │   ├── ai-token-usage.tsx
    │   ├── ai-voice-input.tsx
    │   ├── ai-suggestions.tsx
    │   └── ai-bubble/
    │       ├── __tests__/           # bubble 渲染器单测（bubble-renderers / markdown-and-data-part / markdown-buffer / tool-call-and-content）
    │       ├── index.tsx            # AiBubbleRenderer 主组件
    │       ├── markdown-buffer.ts   # 流式 markdown 缓冲（CJK / fence 安全）+ code 区域掩码单一定义点（computeCodeRegionMask）
    │       ├── math-delimiter-preprocess.ts # 渲染前数学定界符预处理（货币消歧 + \( \[ 映射，§10.4 语义表）
    │       ├── user-edit.tsx        # §4.7 用户消息编辑
    │       ├── types.ts             # BubbleContentRendererMatch / BubbleToolRendererMatch
    │       └── renderers/           # BubbleRenderers 注册制（参考 tiny-robot）
    │           ├── default-renderers.ts
    │           ├── text.tsx
    │           ├── markdown.tsx
    │           ├── reasoning.tsx
    │           ├── tools.tsx
    │           ├── image.tsx
    │           ├── loading.tsx
    │           ├── error.tsx
    │           ├── data-part.tsx
    │           └── timestamp.tsx
    └── rich-text/                   # P6 (A6): Tiptap 富文本 sender 子路径（OPT-IN）
        ├── __tests__/               # rich-text 单测（tiptap-sender / tiptap-extensions / tiptap-sender-ime）
        ├── index.ts                 # ./rich-text 子路径入口 — 导出 createTiptapSender + 类型
        ├── types.ts                 # TiptapSenderOptions / TiptapMentionItem / ...
        ├── tiptap-sender.tsx        # Tiptap 编辑器组件（StarterKit + keymap + 内置扩展 popup）
        ├── components/              # Tiptap sender 视觉组件
        │   ├── suggestion-popup.tsx     # @提及 / /slash / 模板 popup
        │   ├── template-bar.tsx         # 模板插入条
        │   └── tiptap-sender-surface.tsx # 编辑器外壳（包裹 Tiptap 编辑器 + 工具栏）
        └── extensions/              # 内置扩展逻辑
            ├── mention.ts           # @提及：trigger 检测 + popup 数据过滤 + 插入
            ├── template.ts          # 模板插入
            └── slash-command.ts     # /slash 命令：trigger 检测 + popup + 执行
```

> **P6 关键**：`src/rich-text/` 是**可选子路径**（`@nop-chaos/flux-renderers-ai/rich-text`）。Tiptap 是可选 peerDep（`peerDependenciesMeta.optional = true`）。host 未 import 此子路径时，bundle 不含任何 Tiptap 代码（`contract-honesty.test.ts` 自动化守卫扫描 `src/engine/` + `src/renderers/` + `src/adapters/` 不得 import `@tiptap/*`）。

**关键变更（vs v1）**：

- ❌ **删除** `src/providers/`（不再内置 OpenAI/DeepSeek 连接实现）
- ❌ **删除** `src/sse/` 目录（SSE 解析由 `env.stream` 内部完成，包内无需自己解析）
- ❌ **删除** `src/storage/` 下的具体实现（仅保留接口契约；具体实现由 host 经 import 注入）
- ✅ **简化** `src/adapters/ai-connector-factory.ts`（不需要 `sse-parser`，因为 `env.stream` 已自动切分+解析）

### 6.1 入口 `src/index.ts`（分组：types / renderers / host utilities）

```ts
import { registerRendererDefinitions, type RendererRegistry } from '@nop-chaos/flux-core';
import { aiRendererDefinitions } from './ai-renderer-definitions.js';

// ============================================
// 第 1 组：Schema 类型（renderer 作者用）
// ============================================
export type {
  AiChatSchema,
  AiMessageListSchema,
  AiBubbleSchema,
  AiSenderSchema,
  AiConversationsSchema,
  AiWelcomeSchema,
  AiPromptsSchema,
  AiFeedbackSchema,
} from './schemas.js';

// ============================================
// 第 2 组：渲染器组件（registry 注册用，不应被业务代码直接引用）
// ============================================
export { AiChatRenderer } from './renderers/ai-chat.js';
export { AiMessageListRenderer } from './renderers/ai-message-list.js';
export { AiBubbleRenderer } from './renderers/ai-bubble/index.js';
// ... 其他渲染器

// ============================================
// 第 3 组：Host utilities（host 应用组装时用；NOT for use inside renderers）
// 业务方在 host 层用这些工具组装 AiConnector / engine / hooks，
// 经 xui:imports 注入到 schema 表达式可用。
// ============================================
export type {
  ChatMessage,
  MessageEngine,
  AiConnector,
  AiConversationInfo,
  ConversationStorageStrategy,
} from './engine/types.js';

export { createMessageEngine } from './engine/create-engine.js';
export { useMessage } from './adapters/use-message.js';
export { useConversation } from './adapters/use-conversation.js';
export { createStreamBasedAiConnector } from './adapters/ai-connector-factory.js';

// ============================================
// 第 4 组：注册表与注册函数（host 启动时调用）
// ============================================
export { aiRendererDefinitions } from './ai-renderer-definitions.js';
export type { AiRendererSchema } from './ai-renderer-definitions.js';

export function registerAiRenderers(registry: RendererRegistry) {
  return registerRendererDefinitions(registry, aiRendererDefinitions);
}
```

> **关键变更（vs v1）**：
>
> - ❌ 移除 `export { createOpenAICompatibleProvider }`、`export { createMockProvider }`、`export { localStorageStrategyFactory, indexedDbStrategyFactory }` 等具体实现导出
> - ✅ 新增 `export { createStreamBasedAiConnector }`（host helper，输入 `env.stream`，输出 `AiConnector`）
> - ✅ 分组明确标注"Host utilities — NOT for use inside renderers"，防止渲染器代码绕开 `props.props` / `props.events` / env 抽象
>
> 内部相对 import 必须带 `.js` 后缀（ESM + isolatedModules 要求）。

### 6.2 package.json

按 `flux-renderers-content` 模板（`sideEffects: ["*.css"]`、`exports` 含 `/styles.css` 子路径、`private: true`、workspace 协议）。关键差异：

- `dependencies`：核心只依赖 `flux-core / flux-react / flux-i18n / ui`；**不再依赖 `idb`**（持久化由 host 经 import 注入）
- `peerDependencies`：`react@^19`、`lucide-react`、`react-markdown`、`remark-gfm`、`rehype-raw`、`dompurify`（与 `flux-renderers-content/markdown` 同栈）
- `scripts`：与 content 包一致（`build` 含 `copy-build-assets.mjs` 拷 CSS）
- **不依赖** `openai` SDK、`@modelcontextprotocol/sdk`、`idb`、`eventsource` 等具体连接库

### 6.3 包外配置改动清单（新建包必做）

1. `tsconfig.json`（root）：references 数组加 `{ "path": "./packages/flux-renderers-ai" }`
2. `tsconfig.base.json`：paths 加两条 alias
3. `vite.workspace-alias.ts`：加 `@nop-chaos/flux-renderers-ai` 与 `@nop-chaos/flux-renderers-ai/styles.css`
4. `apps/playground/src/styles.css`：加 `@import '@nop-chaos/flux-renderers-ai/styles.css';`
5. `apps/playground/src/App.tsx` 及各 multi-scenario host 文件：调用 `registerAiRenderers(registry)`

## 7. 数据模型 → `engine.md`

数据模型（`ChatMessage`、`ChatMessageContentPart`、`ChatToolCall`、`ChatToolCallUIState`、消息状态机、`AiConversationInfo`）详见 [`engine.md §7`](./engine.md#7-数据模型)。

## 8. 引擎与适配器 → `engine.md`

引擎核心（`MessageEngine` 接口、`MessageStateAdapter` 抽象、插件链生命周期、流式累积算法、`useMessage` hook、`useConversation` hook）详见 [`engine.md §8`](./engine.md#8-引擎与适配器)。

## 9. Connector 抽象 → `engine.md`

Connector 契约（`AiConnector` 接口、包内不提供具体实现、host 注入方式、`useMessage` 接口变更、不保留的旧抽象）详见 [`engine.md §9`](./engine.md#9-connector-抽象替代-v1-的-provider-抽象)。

## 10. 渲染器设计

完整 schema 字段、events、DOM 结构与示例见 [`renderers.md`](./renderers.md)。本节给出设计原则与渲染器注册制（注册制是 tiny-robot 最值得保留的设计）。

### 10.1 Layout vs Widget 二分

| 渲染器            | 类别   | marker                | 内部样式                                                      |
| ----------------- | ------ | --------------------- | ------------------------------------------------------------- |
| `ai-chat`         | Layout | `nop-ai-chat`         | 不硬编码 spacing；由 schema `className` 的 `stack-*` 别名表达 |
| `ai-message-list` | Layout | `nop-ai-message-list` | 同上                                                          |
| `ai-bubble`       | Widget | `nop-ai-bubble`       | 内部直接用 Tailwind                                           |
| `ai-sender`       | Widget | `nop-ai-sender`       | 同上                                                          |
| 其他              | Widget | `nop-ai-*`            | 同上                                                          |

### 10.2 ai-chat 内部 Context 传播

```
<section class="nop-ai-chat" data-slot="ai-chat-root">
  <header data-slot="ai-chat-header">{header.render()}</header>
  {beforeMessages}
  <AiMessageListRenderer />     ← useAiChatContext() 读 engine
  {afterMessages}
  <AiSenderRenderer />          ← useAiChatContext() 读 engine
  <footer data-slot="ai-chat-footer">{footer.render()}</footer>
</section>
```

`AiChatProvider` 在根节点包裹，向下传播 engine 实例（由 `useMessage({ connector })` 创建）。子渲染器通过 `useAiChatContext()` 拿 engine；在 ai-chat 外用时返回 null（让 `ai-bubble` 也能独立用于非对话场景）。

### 10.3 ai-bubble 渲染器注册制（吸收 tiny-robot 设计）

```ts
export interface BubbleContentRendererMatch {
  find(message: ChatMessage, content: unknown, contentIndex: number): boolean;
  renderer: React.ComponentType<BubbleContentRendererProps>;
  priority?: number;
  /** P1-9（2026-08-10）：消息级渲染器标记——matcher 检查消息级字段（如
   * tool_calls / reasoning_content / metadata.isError），渲染器每消息运行
   * 一次，与切片级 pass 并行（见下"消息级 vs 切片级"）。可选字段，默认
   * false（切片级、first-match-wins 语义不变）。消息级渲染器收到
   * content="" / contentIndex=-1。 */
  messageLevel?: boolean;
}

// P2 新增：按工具名匹配（host 可注册专用工具卡片，如 ai-tool-bash / ai-tool-edit）
export interface BubbleToolRendererMatch {
  toolName: string | RegExp; // 匹配 tool_call.function.name
  renderer: React.ComponentType<BubbleToolRendererProps>;
  priority?: number;
}

export const BubbleRendererMatchPriority = {
  LOADING: -1,
  NORMAL: 0,
  CONTENT: 10,
  ROLE: 20,
} as const;
```

默认 content renderers：`loading` / `markdown`（复用 `flux-renderers-content/sanitize`）/ `image` / `reasoning` / `tools`。业务方通过 `xui:imports` 注册自定义渲染器到 `BubbleProvider` 覆盖默认。

**消息级 vs 切片级（P1-9，2026-08-10 multi-audit 修复）**：`ai-bubble` 渲染装配拆两个 pass 并行运行——**消息级 pass**（`messageLevel: true`：tools / reasoning / error）每消息运行一次（matcher 检查消息级字段），**切片级 pass**（markdown / image / data-part / text）按 `resolveContentSlices` 切片各自 first-match-wins。历史缺陷：markdown（NORMAL=0）按切片遮蔽 tools/reasoning（CONTENT=10），混合消息（文本 + reasoning_content / 文本 + tool_calls）只渲染文本——工具卡 / 推理面板永不出现。修复后混合消息**同时**渲染文本与工具卡 / 推理面板 / error 提示。约束：① 流式中（`message.loading === true`，首 chunk 前）消息级 pass 跳过，LOADING(-1) 切片渲染器独占（spinner 语义不变）；② `content:''` 分支零回归（空文本切片仍落回消息级 matcher）。

P2 增强：默认注册 `*` 通用 fallback；包内**不**提供任何专用工具渲染器（保持体积最小）；专用实现（如 bash / edit / search）由 host 经 `xui:imports` 注入，参照 Agent Elements 的 `tool-<Name>` 命名约定。

### 10.4 流式 Markdown 渲染（P1 关键增强）

**问题**：v2 默认用 `react-markdown` + `remark-gfm` + `rehype-raw` + DOMPurify，**非流式安全**——流式 chunk 累积时会出现：

- 不完整 CJK 字符渲染为乱码
- 未闭合代码 fence 导致后续内容全被当代码高亮
- 未闭合 `$$` / `\(` 公式导致后续内容渲染失败
- 整体闪烁感强（每 chunk 重新解析全文档）

**P1 路径 C（推荐）**：在 `react-markdown` 外包一层轻量缓冲（~2KB gzip），仅处理 CJK 缓冲 + 代码 fence 缓冲；其他 Markdown 解析仍走现有 sanitize pipeline。

**P2 评估路径 B（已裁定）**：评估 streamdown/core（~8KB gzip，排除 mermaid/shiki；CJK + code + math 完整支持）。**裁定结论：不引入**。当前路径 C 缓冲（`markdown-buffer.ts`，A2 落地）已覆盖流式安全核心问题（CJK 代理对拆分、未闭合 ```/~~~ fence、未闭合 `$$`/`\(`）。streamdown 的增量收益（完整 math 渲染）已被 LaTeX 决策内置覆盖（见下），引入 streamdown 仅 ~8KB 体积换取的边际收益不足以让所有 host 承担（LaTeX 已通过 remark-math/rehype-katex 直接获得 streamdown 的 math 插件能力）。保留路径 C；streamdown 列为 optimization candidate，移出 A3 scope（host 若需可经 `xui:imports`注入自定义`BubbleContentRenderer`）。

**LaTeX / KaTeX（**~~已裁定：不内置~~** 2026-08-23 重新决策：内置）**：评估 `remark-math` + `rehype-katex`（~20KB gzip + KaTeX CSS）。**2026-08-23 human gate 决策**：LaTeX 公式渲染为产品级 AI chat 实际应用必须能力（科学 / 工程 / 教育场景高频），不再视为 niche 场景。**新裁定结论**：内置 `remark-math@^6` + `rehype-katex@^7` + `katex@^0.16` 作为硬 peer deps（与现有 `react-markdown` / `rehype-raw` 风格一致），host 必须安装才能使用 `ai-bubble`。`ai-bubble/renderers/markdown.tsx` 在 ReactMarkdown 的 `remarkPlugins` / `rehypePlugins` 数组追加插件；`markdown-buffer.ts` 追踪 `\[` 块级公式边界（与 `$$` / `\(` 对齐，截断层语义），渲染层经 `math-delimiter-preprocess.ts` 把**配对成功**的 `\(...\)` / `\[...\]` 定界符映射为 `$...$` / `$$...$$` 后由 remark-math 解析（映射后渲染，非仅 buffer 边界——2026-08-25 remediation 收敛，见下语义表）；`styles.css` 增加 `.katex` / `.katex-display` 容器基础排版（**仅排版**，颜色 / 字体靠 host 必须 `import 'katex/dist/katex.min.css'`）。理由：(1) 实战必需，非 niche；(2) 与 `flux-renderers-content` 等包内同类依赖治理一致；(3) host 走 `peerDependencies` 自动安装无额外负担。**约束**：KaTeX CSS 仍由 host 显式 import（与现有 `dompurify` / 其他样式 import 治理一致），不内嵌到包 styles.css。**变更追溯**：原 2026-07 决策依据"高频证据不足"在 2026-08-23 由 human gate 重新评估为不成立；新决策文档化在 `docs/backlog/ai-widgets-product-roadmap.md` D6 phase（实现 plan：`docs/plans/2026-08-24-2237-3-d6-latex-code-highlight.md`）。

**数学定界符语义表（2026-08-25 remediation，单一事实源）**：markdown 管线三层（buffer 截断层 `markdown-buffer.ts` / 渲染预处理层 `math-delimiter-preprocess.ts` / remark-math 语法层）对"什么算数学定界符 / 什么该被保护"共享同一张表。code 区域识别只有一个定义点（`computeCodeRegionMask`，fenced + inline code 掩码），三层消费同一掩码。预处理为**固定两遍顺序**：① 原文 `$` 货币转义 → ② 配对定界符映射（映射生成的 `$` 不回头参与 ①；顺序颠倒会把数字开头的 `\(...\)` 公式错误转义）。

| 输入形态（非 code 区域，除非首行注明）             | buffer 截断层（`safeMarkdownSlice`）                                                               | 渲染预处理层（`preprocessMathDelimiters`）                                                                                                                                                                                                     | remark-math / KaTeX 层（最终渲染）                             |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| fenced / inline code 内的 `$` / `$$` / `\(` / `\[` | 掩码免疫：不参与 `$$` / `\[` / `\(` / 单 `$` 任何计数（bash `$$` PID、PHP `$$var` 完成态全文渲染） | 掩码免疫：不转义、不映射（字面）                                                                                                                                                                                                               | 字面（code 语法高亮归 lowlight）                               |
| `$$...$$`（含数字开头 `$$5x + 1$$`）               | `$$` 奇偶追踪，未闭合截到安全前缀                                                                  | `$$`+ run 免疫货币转义（含数字开头公式）                                                                                                                                                                                                       | 块级 math（`.katex-display`）                                  |
| `$...$`                                            | 单美元 open 守卫：`$` 后随空白 / 数字不开候选；`$$`-run / code / `\$` 免疫                         | **原文 `$` 后随数字（单 `$`、非 `$$`-run、非 `\$`、非 code）转义为 `\$`**：货币美元字面渲染，不开数学。差异注记：buffer 只约束 open 侧，本层对 close 侧 `$`+数字同样转义（`$x$5` 全字面）。**数字开头的行内公式用 `$$` 或 `\(...\)` 形态表达** | 配对成功的 `$...$` 为行内 math（`.katex`）；被转义的字面美元   |
| `\(...\)`                                          | 未闭合 `\(` 截到安全前缀（掩码化计数）                                                             | 配对成功的映射为 `$...$`；孤立 `\)` 保持字面；映射生成的 `$` 不参与货币转义（`\(3 \times 10^8\)` 逃生口）                                                                                                                                      | 行内 math（`.katex`）                                          |
| `\[...\]`                                          | 未闭合 `\[` 截到安全前缀（掩码化计数）                                                             | 配对成功的映射为 `$$...$$`；孤立 `\]` 保持字面（`a \] b` 渲染 `]`，CommonMark 反斜杠转义消耗 `\`）                                                                                                                                             | 块级 math（`.katex-display`）                                  |
| `\$`                                               | 不当定界符（转义美元）                                                                             | 不二次转义                                                                                                                                                                                                                                     | 字面 `$`                                                       |
| `\\(` / `\\[`（转义反斜杠 + 普通括号，退化类）     | 不当定界符（反斜杠转义优先）                                                                       | 不映射（偶数反斜杠 run，括号是普通字符）                                                                                                                                                                                                       | 字面 `\(` / `\[`（登记类，无 proof 用例）                      |
| 闭合但非法的 LaTeX                                 | 不截断（定界符已配对）                                                                             | 不干预                                                                                                                                                                                                                                         | KaTeX in-band error（`throwOnError:false` 语义），其余内容正常 |

fence 识别口径：截断扫描器与掩码扫描器统一认 CommonMark 的 ≤3 空格缩进 fence（`^ {0,3}`），截断下标把缩进计入 fence 起点。

**mermaid（~~不引入~~ → 2026-12-30 重新决策：内置懒加载）· shiki 维持不引入**：原裁决以体积为由两者都不引入（mermaid ~120KB / shiki ~50KB gzip），host 需要时经 region 注入。**mermaid 2026-12-30 用户裁决（M2-WI2，plan `deepseek-harness-replica-m2-wi2-rich-content-plan`）**：mermaid 图表为产品级 AI chat 实际应用必须能力（架构图/流程图/时序图为 agent 产出高频形态），旧体积异议由**懒加载消解**——`mermaid@^11` 为硬 peer dep（KaTeX 先例），但仅在首个 ` ```mermaid ` 围栏出现时经 single-flight 动态 import 拉取 chunk，常规路径零成本。**新裁定结论**：`ai-bubble/renderers/mermaid.tsx` 的 `MermaidBlock` 承载——`initialize({ startOnLoad: false, securityLevel: 'strict', deterministicIds: true })` 一次（strict 关 htmlLabels/click 回调；deterministicIds 保证 e2e 像素基线稳定）；`render(<内容 FNV-1a id>, source)` → svg 字符串 → `sanitizeHtml(svg, { allowSvg: true, allowSvgStyleTag: true, forbidTags: ['foreignObject','use','animate','set','animateMotion','animateTransform','handler'] })` → 注入 `[data-slot="ai-bubble-mermaid"]`（mermaid 输出路径绕过 hast 层，故 forbidTags 显式同禁走私向量；`allowSvgStyleTag` 为 mermaid scoped 图表 CSS 的唯一放行口，markdown 源路径仍禁 `<style>`）；加载/渲染失败整体回退普通代码块（CodeBlock，language-mermaid chip + copy）。流式安全免费获得：`safeMarkdownSlice` 将未闭合围栏整块缓冲到闭合，`render` 只见完整图源。shiki 仍不引入（代码高亮由 lowlight 承载，见 D6）。历史分析见 `improvement-analysis.md` §3.2、§6。

### 10.5 响应式 connector 切换

`connector` 表达式求值结果变化（例如用户切换模型 / 切换 provider）时，engine 通过 `setConnector` 热替换，下一条 `sendMessage` 用新 connector；进行中的请求不中断（避免半句响应分裂）。

### 10.6 P6 Tiptap 富文本 sender（A6）

`ai-sender` 的 `senderExtensions` schema 字段（`SchemaValue`）声明时，渲染 host 注入的富文本编辑器组件；未声明时保持现有 `<Textarea>` 降级。字段经 `xui:imports` 解析为 `React.ComponentType<AiSenderExtensionProps>`（host 经 import 注入）。

**子路径注入模式**（bundle 隔离核心设计）：

```ts
// host page module（NOT inside renderers）
import { createTiptapSender } from '@nop-chaos/flux-renderers-ai/rich-text';

const tiptapSender = createTiptapSender({
  extensions: ['mention', 'template', 'slash'],
  mentions: [...], templates: [...], slashCommands: [...],
});

// 经 xui:imports 表达式 helpers 暴露给 schema
createExpressionHelpers: () => ({ tiptapSender, ... });
```

```json
{
  "type": "ai-chat",
  "xui:imports": [{ "from": "ai", "as": "ai" }],
  "senderExtensions": "${$ai.tiptapSender}",
  "connector": "${$ai.connectors.mock}"
}
```

**契约不变量**：

- 编辑器输出经 `editor.getText()` 序列化为纯文本喂给 `engine.sendMessage(text)`——engine 契约不变。
- Tiptap 为可选 peerDep（`peerDependenciesMeta."@tiptap/react".optional = true`）；host 未 import `./rich-text` 子路径时 bundle 不含 Tiptap（自动化守卫见 `contract-honesty.test.ts`）。
- `AiSenderExtensionProps` 经 `export type` 从 `src/index.ts` 导出（编译时擦除，不拉 Tiptap 进主入口 runtime graph）。
- `./rich-text` 子路径 export 配置：types → `./dist/rich-text/index.d.ts`、default → `./dist/rich-text/index.js`。

**Failure Paths**：`sender-extension-fallback`（未声明 → Textarea 降级）、`tiptap-not-installed`（host import 子路径但未装 Tiptap → host 侧 import error）、`extension-data-missing`（扩展启用但无数据源 → popup 为空不弹出）、`tiptap-submit-empty`（空内容禁用 submit）。

**键盘拦截面（multi-audit P2-3，2026-08-10）**：`handleKeyDown` 在弹出层打开时拦截 ArrowDown/ArrowUp/Enter/Escape（导航/确认/关闭），IME 组合期（`isComposing`/keyCode 229）放行；**零匹配**（`popupItems.length === 0`）时弹出层不渲染且按键**全部放行**（Enter 落回 submit keymap，Arrow 落回默认光标移动）——消除"弹出层视觉消失但按键仍被吞"的键盘死区。长度经 `popupItemsLengthRef` 镜像（`useEditor` 闭包内不可直接读 memo 数组，防 stale）。

**占位符与内容排版（plan 480）**：占位符由 `@tiptap/extensions` 的 `Placeholder` 扩展渲染——扩展在空段落上挂 `data-placeholder` + `is-editor-empty` 装饰，`src/styles.css` 的 `[data-slot='ai-sender-tiptap-content'] p.is-editor-empty::before` 规则消费装饰（旧的 `[data-placeholder]:empty::before` 是死规则：ProseMirror 根恒有 `<p>` 子节点，`:empty` 永不命中）。内容排版由同 scope 的自定义 CSS 承接（最小元素矩阵 h1-h3/ul/ol/blockquote/code/a/img；令牌驱动 + 双 dark 触发，沿 §10.7 ai-bubble-markdown 先例），紧凑的聊天输入段落节奏（`p { margin: 0 }`）保留；`prose` 死类已移除。template-bar 按钮规格与 editor / markdown-editor 工具条三面统一（`ghost` + `h-7 min-w-7 px-1.5` + 文本键 `text-xs`），且不带 toolbar 组合角色（同 20-07 Decision）。

### 10.7 ai-bubble-typography（Markdown 排版自定义 CSS）

气泡 markdown 正文排版不走 `@tailwindcss/typography`（`prose`），而是**包内 scoped 自定义 CSS**：全部选择器以 `[data-slot='ai-bubble-markdown']` 为前缀，落在 `src/styles.css`（D2 落地，D2 增量 150 行贴红线；下述 D6 增量另行计入）。数值契约以 `product-spec.md` §2.4 排版节奏表为设计输入。

- **方案**：`markdown.tsx` 容器只保留 `max-w-none break-words` 横向溢出防护工具类；排版规则覆盖 h1–h6 / p / ul / ol（含 GFM 任务列表 checkbox）/ blockquote / pre / 行内 code / a / table / hr / img / strong / em。基准语境 `0.875rem` / `line-height 1.7`；标题分级字号（h1 1.5rem → h4 1rem、h5/h6 0.875rem muted）。
- **拒绝 `@tailwindcss/typography` 的体积依据**：实测 `@tailwindcss/typography@0.5.16` tarball ~25–30 KB / unpacked ~78 KB / gzip ~17 KB——渲染器包不引入仅为一组排版规则服务的大体积插件（违反包体积纪律）；且全仓 0 引入，引入反而是新依赖面。≤150 行自定义 CSS 即完整覆盖同等功能。
- **双轨 token 实现**：`--ai-md-*` 包级自定义属性（fg / muted-fg / muted / line / primary / pre-bg / pre-border / code-bg + mono 字体栈），取值统一 `hsl(var(--token, 字面回退值))`——theme host 逐主题保真（主题变量优先），standalone host 无 attribute 时字面回退仍生效。
- **dark 双触发**：`@media (prefers-color-scheme: dark)`（OS 偏好轨，standalone host）与 `[data-mode='dark']`（host 显式属性轨，theme host 的 operative 轨）两条路径都覆盖，fallback 字面值取 theme-tokens classic dark 轴。`[data-mode]` 单轴即足够：主题系统双轴为 `:root[data-theme][data-mode]`，ai-bubble 不感知 theme variant。**light guard（P2-1，2026-08-24 open-audit）**：media 轨内层 selector 一律加 `:root:not([data-mode='light'])` 前缀——显式 `data-mode='light'`（项目约定挂 root，`docs/architecture/theme-compatibility.md:165` 先例）下 OS dark 偏好让位给基线 light 值，standalone host 不再在浅色页面上解析出 literal dark fallback（typography / avatar / welcome-icon 三处 media 轨同口径，CSS 契约断言见 `markdown-content.test.tsx` (c1)）；显式 `[data-mode='dark']` 轨恒胜（两 dark 轨 token 值相同，无视觉影响）。
- **scope 边界**：仅 ai-bubble markdown 公共路径。`rich-text/tiptap-sender.tsx` 的 `prose max-w-none` 属 opt-in 子路径独立 scope（A6/P6 lineage，host 显式 import 才进 bundle），不在本方案内。
- **D6 增量**：(a) `.katex` / `.katex-display` 容器排版——`line-height: 1.2` 防 markdown 1.7 行距撑高堆叠公式、display 块居中 + `overflow-x: auto` 横向滚动守卫；**仅排版**，颜色字体靠 host 必须 `import 'katex/dist/katex.min.css'`（§10.4 LaTeX 决策：包不内嵌 katex 样式）。(b) fenced code 的 `.tok-key` / `.tok-str` / `.tok-num` / `.tok-bool` lowlight token 配色——与 AI-15 tool-call JSON 高亮同一语义调色板（theme var 驱动）；key/num 复用 `--ai-md-primary`（自动随 dark 双轨），str/bool 走 `--success` / `--destructive` 双轨。
- **验证锚点**：单元层 CSS 源文本断言（`markdown-content.test.tsx`，jsdom 不加载包级 stylesheet 的 repo 先例）；computed-style 断言归 e2e（`tests/e2e/flux/ai-widgets-demo.flux-spec.ts` typography light/dark 两用例，product-spec §7）。

## 11. 与 flux 的集成策略

### 11.1 集成层次（三层渐进）

```
┌────────────────────────────────────────────────────────────────┐
│ Layer C (P2): ComponentHandleRegistry                          │
│   schema 可写 { action: 'component:sendMessage', componentId }  │
│   跨组件控制（如外部按钮触发对话发送）                            │
├────────────────────────────────────────────────────────────────┤
│ Layer B (P1): ActionScope namespace 'ai'                       │
│   schema 可写 { action: 'ai:send', args: { text } }            │
│   任意位置触发对话（限制在同 actionScope 内）                     │
├────────────────────────────────────────────────────────────────┤
│ Layer A (P0): React Context + 标准 hooks                       │
│   ai-chat 内部用 AiChatProvider 传播 engine                    │
│   子渲染器（ai-bubble / ai-sender）用 useAiChatContext()        │
└────────────────────────────────────────────────────────────────┘
```

**Layer A（P0 必做，自包含）**：

- `ai-chat` 渲染器在根节点用 `<AiChatProvider engine={engine}>` 包裹。
- 子渲染器通过 `useAiChatContext()` 读 engine、messages、isProcessing。
- `useAiChatContext()` 抛错时（在 ai-chat 外用），fallback 为 null（让 ai-bubble 也能独立用于非对话场景）。
- 不引入新的 React Context 替代 flux 标准 hooks——这是渲染器**内部**的内部 Context，与 `useRendererRuntime` 等 ambient hooks 不冲突。

**Layer B（P1 增强）**：

- `ai-chat` 渲染器经 `useCurrentActionScope()`（`@nop-chaos/flux-react`）取当前 ActionScope，再用 `useNamespaceRegistration(actionScope, 'ai', aiActionProvider)` 注册命名空间（live API；capability check：`actionScope` 为 `undefined` 时跳过，host 无 actionScope 不崩溃）。`useNamespaceRegistration` 内部用 `useLayoutEffect` 管理注册/反注册生命周期。
- `aiActionProvider` 实现 7 个 action：`send`/`abort`/`clear`/`createConversation`/`switchConversation`/`deleteConversation`/`renameConversation`（§14.2）。引擎级 action 委托 engine；会话级 action 委托 host 提供的 `AiConversationController`（经 `ai-chat.conversationController` prop 绑定）。
- engine 状态投影：`ai-chat` 经 `useHostScope({ isProcessing, messages, activeConversationId }, path, 'ai')` 把响应式状态发布到 host scope，descendants 经 `useScopeSelector` 读取（`$ai.xxx` schema 表达式形式还需 host 经 `xui:imports` 别名配置）。
- 保留命名空间 `$ai`（用于表达式，如 `${$ai.isProcessing}`）—— **避开保留别名** `$form/$page/$crud/$designer/$slot/$surface/$resource`（参见 `docs/architecture/action-scope-and-imports.md`）。

**Layer C（P2 跨组件控制）**：

- `ai-chat` 渲染器经 `useCurrentComponentRegistry()` hook（`@nop-chaos/flux-react`，渲染器侧 live 访问器）取当前 `ComponentHandleRegistry`，再用 `registry.register(handle, { cid })` 注册 component handle（live API；**非** `runtime.componentRegistry?.register`）。注册在 `useEffect` 中完成，返回的反注册函数在 unmount 时调用；capability check：registry 为 `undefined` 时静默 skip（Failure Path `component-handle-no-registry`）。
- handle 实现 `ComponentCapabilities.invoke(method, payload, ctx)` 分发模型（**非** flat methods）—— action 系统对 `component:<method>` action 经 `action-adapter.ts` 调 `invoke`。分发 6 个逻辑方法名：`sendMessage`（`{ text }` 或多模态 `{ parts }`）/ `abort` / `clear` / `getMessages`（只读快照，依赖 Phase 1 engine 扩展）/ `setMessages`（`{ messages }` 整体替换）/ `regenerate`（`{ branchId? }`，A-16 重新生成末条 assistant 消息并盖 `metadata.branchId`）。方法清单见 `ai-component-handle.ts` `AI_COMPONENT_METHODS`（6 个）。
- handle 的 `id` 取 schema 显式 `componentId` 或 `props.meta.testid`/`props.id`；`name` 取 `componentName`（默认 `'ai-chat'`）。
- schema 可写 `{ action: 'component:sendMessage', componentId: 'my-chat', args: { text: 'hello' } }`。
- 适合"页面外按钮触发对话发送"场景。

### 11.2 数据流：响应式 vs 命令式

| 数据                                      | 读方式                                                                             | 写方式                                                                                                |
| ----------------------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `engine.messages`                         | `useAiChatContext()` 订阅（内部 `useSyncExternalStore`）                           | engine 自身写（流式累积、send、abort）                                                                |
| `engine.isProcessing`                     | 同上                                                                               | 同上                                                                                                  |
| `connector`（schema 表达式）              | `useScopeSelector(s => evaluate(props.props.connector))`                           | schema 改值触发重新求值 → engine.setConnector                                                         |
| `draft text`（输入框）                    | `useState`                                                                         | `setDraft`                                                                                            |
| **`conversations` 列表**                  | **scope-owned**，`useScopeSelector` 读 schema 表达式（host 管理）                  | host 经 `useConversation` helper 同步到 scope                                                         |
| **`activeConversationId`**                | 同上                                                                               | 同上                                                                                                  |
| **`engine`（外部注入）**                  | resolved prop / host page-data（`ai-chat.engine` schema 表达式，典型 `${engine}`） | host 经 `useConversation.activeEngine` 切换时重算 page-data → schema 重渲染 → `ai-chat` 拿到新 engine |
| 工具调用状态 `message.state.toolCall[id]` | engine 内部订阅                                                                    | toolPlugin 写                                                                                         |

> **Decision-B（P4 裁定，data-source 联动）**：经 P4 Phase 1 评估裁定为 **无需新增 engine/handle 便捷方法**（路径 a）。`onResponseComplete` 事件 payload 已含末条 message（`ai-chat.tsx` 在 `processing→completed` 时触发），host 可直接在事件 handler 中触发 `data-source:reload/insert`（或调用 `component:getMessages` 取快照后联动）。playground 联动示例见 `apps/playground/src/pages/ai-linkage-demo.tsx`。

**禁止**：在渲染器内直接调 `scope.get(path)` / `scope.materializeVisible()`（违反 `docs/architecture/renderer-runtime.md` 护栏 Bug-Derived Rule 1）。

**禁止**：渲染器内直接调 `fetch` / `WebSocket` / `EventSource` / `localStorage` / `IndexedDB`（违反 `docs/references/new-renderer-introduction-audit.md` INV-1）。所有外部 IO 经 `RendererEnv`（含本包扩充的 `env.stream` / `env.openSocket`）或经 `connector` / `storage` 接口注入。

### 11.3 持久化策略（重写：走 import 注入，不扩 env）

按 `audit.md` DECISION-3 裁定：**本地持久化走 B 档（import 注入），不扩 env**。

#### 设计

- 包内**仅提供** `ConversationStorageStrategy` 接口契约（`src/storage/types.ts`）：
  ```ts
  export interface ConversationStorageStrategy {
    loadConversations: () => MaybePromise<AiConversationInfo[]>;
    loadMessages: (conversationId: string) => MaybePromise<ChatMessage[]>;
    saveConversation: (conversation: AiConversationInfo) => MaybePromise<void>;
    saveMessages: (conversationId: string, messages: ChatMessage[]) => MaybePromise<void>;
    deleteConversation?: (conversationId: string) => MaybePromise<void>;
  }
  ```
- 包内**不提供**任何具体实现（`localStorage` / `IndexedDB` / `Server` 均由 host 实现）
- host 经 `useConversation` host helper 注入实现（`use-conversation.ts` 的 `UseConversationOptions.storage`，FIND-11 校准：**非** `xui:imports` / schema 字段，`ai-chat` schema 无 `storage` 字段）：
  ```ts
  const conv = useConversation({
    connector,
    storage: createLocalStorageStorage({ key: 'my-app-ai' }), // host 实现
    // 或 createIndexedDbStorage({ dbName: 'my-app' }),
    // 或 createServerStorage({ endpoint: '/api/conversations' }),
    autoSaveMessages: true,
  });
  ```
- schema 经 scope 表达式消费 `useConversation` 产出的列表/活动 id（`ai-conversations.conversations: "${$page.conversations}"` 等，host 管理 scope 同步）

#### 默认行为

- 渲染器默认**不持久化**（页面刷新清空）—— 符合"渲染器纯展示，存储是 host 关注点"
- `useConversation` hook 的 `storage` 参数为 **optional**：host 必须选择——注入 `ConversationStorageStrategy` 实现以启用持久化（mount 引导 `loadConversations`、切换经 `engine.setMessages` 重水合、turn 完成按 `autoSaveMessages` 调 `saveMessages` 落盘），不注入则默认不持久化（与 live `storage?: ConversationStorageStrategy` 类型 + 本节"默认不持久化"一致）。storage 失败为非致命（`storage-load-error` / `storage-save-error`，不阻塞对话）。

#### 理由

- 持久化是业务决策（哪些会话要存？存哪？加密吗？同步到服务端吗？），不是系统调用
- 不同 host 有完全不同的存储方案（web localStorage / web IndexedDB / server DB / 离线优先 / 无存储），不应该塞进 env 让所有 host 都要实现
- 与"AI 大模型直接连接能力屏蔽在后台"同一原则：业务能力下沉到 host

### 11.4 IO 边界裁定（按 audit.md DECISION-1/2/3 落地）

本节是 `audit.md` 三个 DECISION 的最终裁定结果。完整评审过程、接口签名、host 实现规范详见 `docs/discussions/2026-07-21-env-stream-and-websocket-extension.md`；env 字段 owner doc 见 `docs/architecture/renderer-env.md` §3.2/§3.3。

| IO 类型                                | 裁定                  | 落地方式                                                              |
| -------------------------------------- | --------------------- | --------------------------------------------------------------------- |
| HTTP 流式（SSE / chunked / NDJSON）    | **C 档：扩 env**      | 新增 `RendererEnv.stream?: StreamFetcher`（通用连接能力，与 AI 无关） |
| WebSocket 长连接                       | **C 档：扩 env**      | 新增 `RendererEnv.openSocket?: WebSocketOpener`（通用连接能力）       |
| 本地持久化（localStorage / IndexedDB） | **B 档：import 注入** | 不扩 env；host 经 `xui:imports` 提供实现                              |

**通用性硬约束**：`env.stream` / `env.openSocket` 与 AI 消息格式**完全无关**，仅提供"建立连接 + 流式收发 + 协议切分 + chunk 解析"语义；可承载 AI 对话 / 实时日志 / IM / 行情 / 协作编辑等所有流式场景。

**`env.stream` 抽象层次**：与 `env.fetcher` 同构（高层次抽象），不是低层字节管道。自动处理 URL/body 序列化、chunk 切分（按 `streamProtocol`）、chunk 解析（按 `streamChunkType`）、SSE `[DONE]` 识别。调用方拿到的 chunks 已是"切分好 + 解析好"的对象。

**本包消费模式**：`createStreamBasedAiConnector({ env, buildRequest })` 是 host helper（在 `src/adapters/ai-connector-factory.ts`）。它调 `env.stream` 拿到已切分+已解析的 chunks，仅做 OpenAI chunk 结构 → `AiConnectorChunk` 的纯字段映射。包内**不**直调 fetch / EventSource / ReadableStream，**不**实现 SSE 协议解析。完整代码示例见 discussion §第 2 轮。

**前置依赖**：P0 必须先完成 `env.stream` 评审 + `packages/flux-core` 扩接口 + `apps/playground` 默认实现。

### 11.5 State ownership 清单（按 audit.md FIX-4 落地）

| State                                                                 | Ownership                           | 持有方                                                                                                                                                                                      | 投影通道（如需对外暴露）                                                                                                                                                                                                                                         |
| --------------------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `engine.messages`                                                     | **域内部**                          | `MessageEngine`                                                                                                                                                                             | P2 ComponentHandle `getMessages()` 只读快照                                                                                                                                                                                                                      |
| `engine.requestState` / `processingState`                             | **域内部**                          | `MessageEngine`                                                                                                                                                                             | P1 `$ai.isProcessing` 表达式 helper                                                                                                                                                                                                                              |
| `engine.isProcessing`                                                 | **域内部**                          | `MessageEngine`（派生）                                                                                                                                                                     | 同上                                                                                                                                                                                                                                                             |
| `draft text`（输入框）                                                | **local**                           | `useState`                                                                                                                                                                                  | 不投影                                                                                                                                                                                                                                                           |
| **`conversations` 列表**                                              | **scope-owned**                     | host 经 scope 提供                                                                                                                                                                          | 直接走 schema 表达式（`conversations: "${$page.conversations}"`）                                                                                                                                                                                                |
| **`activeConversationId`**                                            | **scope-owned**                     | host 经 scope 提供                                                                                                                                                                          | 同上                                                                                                                                                                                                                                                             |
| 单会话 `engine` 实例                                                  | **域内部**                          | `useConversation` 内部 Map                                                                                                                                                                  | 不可进 scope（含函数/handler）。但**可经 schema `engine` prop 注入到 `ai-chat`**（resolved value，非 scope 快照）——与 `connector`/`conversationController` 同为 host 注入对象，不违反本行约束（§11.5 line 467 约束的是反应式 scope 快照，不是 resolved prop 值） |
| `tool_calls` 状态（`message.state.toolCall[id]`）                     | **域内部**                          | `toolPlugin` 写入 `message.state`                                                                                                                                                           | 不投影（消息级跟随 messages 快照）                                                                                                                                                                                                                               |
| `tool_calls` 审批态（`message.state.toolCall[id].approval`，P3 HITL） | **域内部**                          | engine 持有字段                                                                                                                                                                             | 通过 `onAction: 'approve'/'reject'` event 触发 host action handler                                                                                                                                                                                               |
| 消息编辑态（`message.state.editing`）                                 | **域内部**                          | `MessageEngine.setMessageEditing()` 写入 `message.state.editing`（`ai-bubble/user-edit.tsx` 读 `active` + `draft`，`ai-bubble/index.tsx` 派生 `isEditing`）                                 | 通过 `onAction: 'edit'/'resubmit'` event 触发；renderer 经 `engine.setMessageEditing()` 写入、经 `message.state.editing` 快照读取。引擎持有使 A-8 虚拟滚动回收编辑行后，重新挂载能恢复编辑器 + 草稿（不投影到 scope）                                            |
| 消息 metadata.usage（P4 token 用量）                                  | **域内部**（跟随 message.metadata） | connector 填充                                                                                                                                                                              | 不投影（消息级跟随 messages 快照）                                                                                                                                                                                                                               |
| 自动滚动位置                                                          | **local**                           | `useState` / `useRef`                                                                                                                                                                       | 不投影                                                                                                                                                                                                                                                           |
| 折叠态（thinking / tool 展开）                                        | **renderer-local + 域内部可选字段** | `ai-tool-call.tsx` / `reasoning.tsx` 本地 `useState`；`ChatToolCallUIState.open` / `state.thinking.open` 为**可选**字段，engine 插件**不写**（undefined-absent，P1-7/P1-8 2026-08-10 修复） | 不投影。合并语义：`state.open !== undefined ? state.open : internalOpen`——插件路径恒本地展开；host 显式写入 `open` 时随引擎快照存活（虚拟化行回收不丢），本地展开态随行回收复位（方案 A 记录成本）                                                               |
| 输入框当前 attachment 列表                                            | **local**（或 controlled）          | `useState`                                                                                                                                                                                  | 可选 controlled（schema 绑定）                                                                                                                                                                                                                                   |

**关键裁定（按 audit.md FIX-3）**：`conversations` 列表是 **scope-owned**（host 管理），不是域内部。

- `ai-conversations` 渲染器消费 schema 表达式（`conversations: "${$page.conversations}"`）
- host 用 `useConversation` hook 在应用层管理列表 + scope 同步
- 单会话的 `engine` 实例（含 messages / requestState）仍是域内部（高频流式不写 scope）

**与 v1 的矛盾消除**：v1 §11.2 写"conversations useScopeSelector 读 schema 表达式（host 管理）"，但 `engine.md` §8.6 `useConversation` 又返回 `conversations: AiConversationInfo[]`（包内持有）—— v2 统一为"host 管理 + scope-owned，渲染器读 schema 表达式"。`useConversation` 退化为 **host helper**（不是渲染器内部 API），文档明确标注。

## 12. Schema 示例（端到端）

完整示例见 [`renderers.md`](./renderers.md)。最小可运行示例：

```json
{
  "type": "ai-chat",
  "xui:imports": [{ "from": "ai", "as": "ai" }],
  "connector": "${$ai.connectors.openai}",
  "placeholder": "Ask anything...",
  "systemPrompt": "You are a helpful assistant.",
  "header": { "type": "text", "text": "AI Assistant" },
  "beforeMessages": { "type": "ai-welcome", "title": "Hello", "description": "Ask me anything." }
}
```

`$ai.connectors.openai` 假设 host 在 `xui:imports` 注册了名为 `ai` 的 import，提供 `connectors` 表达式 helper（返回 host 用 `createStreamBasedAiConnector(env, config)` 构造的 `AiConnector` 实例）。

## 13. 样式与 marker 约定

### 13.1 marker 类

| 渲染器           | 根 marker              | 类别                       |
| ---------------- | ---------------------- | -------------------------- |
| ai-chat          | `nop-ai-chat`          | Layout（不硬编码 spacing） |
| ai-message-list  | `nop-ai-message-list`  | Layout                     |
| ai-bubble        | `nop-ai-bubble`        | Widget                     |
| ai-sender        | `nop-ai-sender`        | Widget                     |
| ai-conversations | `nop-ai-conversations` | Widget                     |
| ai-welcome       | `nop-ai-welcome`       | Widget                     |
| ai-prompts       | `nop-ai-prompts`       | Widget                     |
| ai-feedback      | `nop-ai-feedback`      | Widget                     |
| ai-attachments   | `nop-ai-attachments`   | Widget                     |
| ai-tool-call     | `nop-ai-tool-call`     | Widget                     |
| ai-citations     | `nop-ai-citations`     | Widget                     |
| ai-token-usage   | `nop-ai-token-usage`   | Widget                     |
| ai-voice-input   | `nop-ai-voice-input`   | Widget                     |
| ai-suggestions   | `nop-ai-suggestions`   | Widget                     |

### 13.2 data-slot 内部结构（无 BEM）

完整树状结构见 [`renderers.md`](./renderers.md) §15。核心约定：

- 根节点：`data-slot="ai-chat-root"` 等
- 子节点：`data-slot="ai-chat-header"` / `data-slot="ai-bubble-content"` 等
- 状态属性 presence-only：`data-streaming`、`data-tool-status`、`data-disabled` 在 false 时**省略**，不输出 `="false"`

> 严守 `docs/architecture/renderer-markers-and-selectors.md`：状态用 `data-*` / `aria-*`，**禁止 BEM modifier**（如 `nop-ai-bubble--streaming`）。

**a11y 状态属性（2026-08-10 multi-audit 补强）**：

- `ai-conversations` 当前会话项补 `aria-current="true"`（P2-17；`data-active` + 边框/背景色非 SR 可观测，WCAG 1.3.1 / 4.1.2）；`suggestion-popup` 既有 `aria-selected` 维持。
- `ai-bubble` 用户消息编辑态 Textarea 补 `aria-label`（P2-18，对齐 `ai-sender` Textarea 先例；WCAG 4.1.2）。
- `ai-voice-input` 双击守卫（P2-6，2026-08-10）：`handleStart` 经专用 in-flight ref 拦截同 tick 二次启动（`status` state 守卫异步）；`onend` / stop 分支 / `start()` 抛错三处清位，正常 stop 后可重启——杜绝 `continuous:true` 首实例持 mic 至页面卸载的双实例泄漏。

### 13.4 气泡视觉层与流式信号（plan 472 / visual-quality V2）

**气泡视觉层**：`ai-bubble` 输出的 `data-role` / `data-placement` / `data-shape` 由包内 `styles.css` 消费——`[data-slot='ai-bubble']` 卡片面（底色/边框/圆角/内边距/`fit-content` + max-width）、`data-role='user'` 区分底色、`data-placement='end'` 右对齐、`data-shape='corner'|'none'` 圆角降级。暗色按包内三块模式（基础 fallback + `prefers-color-scheme` 门控 + `[data-mode='dark']`）。

**流式信号（bug 166 修复，编译态安全的两层机制）**：

- **逐 chunk 渐进渲染**：`useEngineContentTick(engine)`（`use-engine-view.ts`）经 `useSyncExternalStore` 返回末条消息内容长度 tick，`ai-message-list` 将其作为 `streamSignature` prop 传给流式 bubble——**tick 必须在渲染输出中被读取**（prop），这使它进入 React Compiler 的 memo 缓存键（编译器按"渲染期实际读取的值"做数据流分析、无视 deps 数组），从而在编译构建下每 chunk 强制 bubble 子树重渲染、markdown 读到累积内容。context 层（AI-31 memo）另带 `streamSignature: streamFingerprint(messages)`（content/reasoning/tool-args 三面指纹）供非编译消费方使用；引擎快照身份等"仅出现在 deps 数组"的信号在编译构建下会被冻结，不作为逐 chunk 机制（执行期实测教训）。
- **流式光标**：`message.loading` 在首 chunk 即被引擎清除，不能作为光标依据。显示级信号 = `ai-message-list` 派生的 `isProcessing && 末条 assistant`（经 `streaming` prop 下传 bubble → `data-streaming` 与 markdown 光标）；message-level 渲染器门控（tools/reasoning 卡）保持 `message.loading` 不变（流中实时增长）。standalone bubble 无 prop 时回退 `message.loading`。

**滚动到底**：`useAutoScroll` 的 pinned 带响应式镜像（`pinned` state）；`ai-message-list` 外层 `ai-message-list-wrap`（relative）内挂 `ai-scroll-to-bottom` 悬浮按钮，unpinned 时显示、点击 `scrollToBottom`。

**assistant 操作条**：每个 assistant 气泡默认挂载 copy（复用 markdown `clipboardAdapter` 通道，INV-1 裁决内）；retry（`engine.regenerate()`）只挂**末条** assistant 气泡（regenerate 无 per-message 入参、截断到最后一条 user 轮次），`isProcessing` 时 disabled，standalone（无 context）不挂。不新增 schema props。

**高亮 palette**：4-token（key/str/num/bool）+ `tok-comment`（plan 472 A5：comment 全语法通用，弱化灰；`punctuation` scope 在 hljs common 主力语言无输出，不设 token）。

### 13.5 不引入新 token 命名空间

tiny-robot 用 `--tr-*` 前缀。flux-renderers-ai **不引入** `--tr-*` 或 `--ai-*` token，全部复用 flux 现有 token + Tailwind utility classes（如 `bg-muted`, `text-foreground`, `rounded-lg`）。若未来确需 AI 专属视觉 token，由 `theme-tokens` 包统一加，不由本包私自加。

## 14. 事件、动作与组件句柄

### 14.1 渲染器 events（P0）

完整 events 总览见 [`renderers.md`](./renderers.md) §13。

**回合过渡事件契约（Plan {2}）**：`ai-chat` 在 `requestState` 过渡（`processing→completed/error/aborted`）时触发 schema events。订阅 effect 仅依赖 `[engine]`（latest-events-ref 读最新 events，AI-12），保证过渡不丢且不每 render 重订。`onResponseComplete({ message })` 的 message 为快照（AI-09）；`onError({ error })` 透传 engine 真实 `state.lastError`（AI-19，依赖 Plan {1} engine-half），非 Error cause 包成 `new Error(String(cause), { cause })`。

**`onResponseComplete` / `onError` / `onAbort` 引擎 scope 边界（2151 P2 doc hardening）**：订阅 effect（`ai-chat.tsx` deps `[engine]`）在 engine 引用变化（典型：`useConversation.activeEngine` 切换会话）时**先 cleanup 旧订阅再重订新 engine**——即旧（后台）engine 的后续 `processing→completed` 过渡**不会**触发 `onResponseComplete`。这是 documented keep-alive trade-off：切走的会话引擎仍可在后台流式（`useConversation` 的 processing-cache），但其完成事件对当前 `ai-chat` 不可见。Host 若需感知后台 turn 完成，应在 engine owner 侧（如 `useConversation` 的 turn 跟踪）订阅，而非依赖 `ai-chat` 的 schema event。

### 14.2 ActionScope namespace（P1）

`ai-chat` 渲染器自动注册 `ai` 命名空间到当前 ActionScope：

| action                  | 参数                    | 行为                          |
| ----------------------- | ----------------------- | ----------------------------- |
| `ai:send`               | `{ text: string }`      | 调 `engine.sendMessage(text)` |
| `ai:abort`              | —                       | 调 `engine.abort()`           |
| `ai:clear`              | —                       | 清空 messages                 |
| `ai:createConversation` | `{ title?, metadata? }` | 委托 conversation runtime     |
| `ai:switchConversation` | `{ id }`                | 同上                          |
| `ai:deleteConversation` | `{ id }`                | 同上                          |
| `ai:renameConversation` | `{ id, title }`         | 同上                          |

表达式 helper（同名命名空间）：`${$ai.isProcessing}`、`${$ai.messages}`、`${$ai.activeConversationId}`。

> **engineNullSwitch 窗口期绑定（multi-audit P2-8，2026-08-10）**：`engine` prop 解析为 `null` 的切换窗口内，`ai` namespace 与 ComponentHandle（§14.3）绑定到**显式 null engine**——engine 动作（`ai:send` / `ai:abort` / `ai:clear` / `component:sendMessage` 等）返回 `{ ok: false, error: 'ai-chat engine is not ready (external engine switch in progress)' }` 显式拒绝，**不写入**将被隐藏的自建 engine（其消息在外部 engine B 到达时会蒸发）；conversation 动作（controller-bound）与读面不受影响。窗口结束（engine B 就绪）后绑定自动恢复。

> **多实例语义（R1-F5，2026-08-11）**：`ai` namespace 是 **namespace-keyed、非实例隔离**的——`registerNamespace` 对同 namespace 重复注册执行 `cleanupProvider(existing)` **顶替**（后挂载者接管），先卸载者的 unregister 会注销**整个** namespace（`flux-runtime/src/action-scope.ts`）。因此**单页多 ai-chat 时 `ai:*` 动作由后挂载者接管**，且先卸载者离开后 namespace 消失；`ai-chat` 在注册前检测到 namespace 已被占用时 `console.warn` 一次（不再静默错乱）。多实例控制请使用 ComponentHandle 路径（`component:sendMessage` 等，cid-isolated）或 host 侧按实例提供独立 ActionScope；完整实例隔离方案（按实例 namespace / 前缀隔离 / action-scope 多 provider）涉及 flux-runtime 公共语义变更，属结构性重构（决策记录：超出 P2 范围，入非阻塞 follow-up 需人工确认）。

### 14.3 ComponentHandle（P2）

`ai-chat` 注册 component handle，可被 `componentId` / `componentName` 寻址：

| method        | 参数            | 行为                                       |
| ------------- | --------------- | ------------------------------------------ |
| `sendMessage` | `{ text }`      | 同 `ai:send`                               |
| `abort`       | —               | 同 `ai:abort`                              |
| `clear`       | —               | 同 `ai:clear`                              |
| `getMessages` | —               | 返回当前 messages（只读快照）              |
| `setMessages` | `{ messages }`  | 替换整个 messages 数组                     |
| `regenerate`  | `{ branchId? }` | 重新生成末条 assistant 消息（记 branchId） |

## 15. 测试策略

详见 `implementation.md` §1。

## 16. 渐进式实现路线

详见 `implementation.md` §2。前置依赖（P-1 env.stream 扩充评审）见同节。

## 17. 风险与取舍

详见 `implementation.md` §3。

## 18. 不变量（写代码时必须成立）

### 18.1 引擎/渲染器内部不变量（v1 保留）

1. **引擎框架无关**：`src/engine/` 下任何文件不得 `import 'react'` / `import 'vue'` / 引用 DOM 全局变量（`document` / `window`）。所有 IO 经注入。
2. **渲染器契约**：所有 `src/renderers/*.tsx` 必须签名为 `(props: RendererComponentProps<XxxSchema>) => RendererRenderOutput`；数据读自 `props.props/meta/regions/events/helpers`。
3. **响应式数据走 selector hooks**：渲染器 render 期读响应式 scope 数据必须用 `useScopeSelector` 等价 hook；禁用 `scope.get`。
4. **marker 必须存在**：每个渲染器根节点必须有 `nop-ai-*` marker class（playground 有 audit 脚本检查）。
5. **状态属性 presence-only**：`data-streaming`、`data-tool-status` 等状态属性，false 时**省略**而非 `="false"`。
6. **UI 组件全部来自 `@nop-chaos/ui`**：禁止 raw `<div>` / `<button>` / `<input>` / `<textarea>`（除非 ui 包不提供等效组件）。
7. **包不反向依赖**：`packages/flux-renderers-ai/` 不得被 L1–L6 包依赖。
8. **构建产物只进 dist/**：`src/` 下不出现 `.js` / `.d.ts` / `.js.map`。
9. **不引入新 RendererDefinition 字段或新 field kind**：严守 `docs/references/renderer-interfaces.md`。若未来需要扩展，先走 plan-first 流程对齐。
10. **不修改 `packages/ui/src/index.ts`**：若需要新 UI 组件（如 `<Avatar>` 用于气泡头像），先 ask-first。

### 18.2 IO 边界不变量（v2 新增，按 `new-renderer-introduction-audit.md` INV-1）

11. **包内不直调任何外部 IO API**：`src/engine/` 与 `src/renderers/` 下**禁止**直接调用 `fetch` / `XMLHttpRequest` / `WebSocket` / `EventSource` / `RTCPeerConnection` / `localStorage` / `sessionStorage` / `IndexedDB` / `history.pushState` / 动态 `import()`。CI 加 INV-1 守卫测试。
12. **包内不硬编码后端配置**：禁止出现 `baseURL` / `apiKey` / `model` 等业务字段在包代码中。所有后端配置由 host 在 `xui:imports` 注册时提供。
13. **`src/storage/` 只含接口**：包内不提供任何具体 storage 实现（localStorage / IndexedDB / Server 均由 host 提供）。
14. **不内置任何具体 Connector 实现**：包内不出现 `createOpenAICompatibleConnector` / `createDeepSeekConnector` / `createMockConnector` 等工厂。仅提供 `createStreamBasedAiConnector`（host helper，把 `env.stream` 输出映射为 `AiConnector`，不含后端配置，不含协议解析——`env.stream` 已自动处理）。具体 host 实现示例见 playground `apps/playground/src/ai/openai-connector.ts`（`createOpenAICompatibleConnector`）。
15. **不实现 SSE/流式协议解析**：协议解析（SSE 切分、NDJSON 切分、chunk JSON.parse）已下沉到 `env.stream` 内部，包内不出现 `src/sse/sse-stream-to-generator.ts` 或类似模块。

### 18.3 state 边界不变量（v2 新增，按 INV-4）

16. **`conversations` / `activeConversationId` 是 scope-owned**：渲染器通过 `useScopeSelector` 读 schema 表达式，不在包内自持。`useConversation` hook 是 host helper（不在渲染器内部用）。
17. **`engine.messages` 是域内部**：不写 scope；高频流式更新避免订阅风暴。`ai-chat` 投影到 host scope 的 `messages` 是 `structuredClone` 快照（AI-02），`onResponseComplete` 的 message payload 同样快照（AI-09）——descendant/host 持有的引用不会回写污染 engine 内部（Decision-A renderer-side enforcement，详见 §3）。
18. **env 引用变化不重建内部 state**：engine 用 `useRef` lazy init，env 引用变化只触发 `setConnector` 等适配调用，不重建 engine 实例。

## 19. 参考文档 / v1→v2 变更摘要 / 复审记录

v1→v2 变更摘要（§4）、第 1 轮 fresh-session 复审记录（§5）、Host 集成示例（§6）、参考文档列表（§7）详见 `implementation.md`。

## 20. 改进路线（基于外部库对照）

`improvement-analysis.md` 基于 7 个外部 React AI 组件库（assistant-ui / AI Elements / CopilotKit / Chat UI / AIKit / Agent Elements / VLLNT UI）对照分析，提出 18 项改进（A-1~A-18，按 P1/P2/P3/P4/P7 分级）。本设计已采纳的架构级改进：

| 改进                                                           | 来源                          | 落地位置                                                         |
| -------------------------------------------------------------- | ----------------------------- | ---------------------------------------------------------------- |
| `ChatMessageDataPart` 通用 data part（A-1）                    | Chat UI                       | `engine.md` §7.1 ChatMessageContentPart 加 `data-${string}` 类型 |
| `ChatToolCallUIState.approval` HITL（A-14）                    | Agent Elements / assistant-ui | `engine.md` §7.1 + §11.5 state ownership                         |
| `BubbleToolRendererMatch` 工具类型化（A-6）                    | Agent Elements                | §10.3 ai-bubble 渲染器注册制                                     |
| 流式 Markdown 缓冲层（A-2 / A-7）                              | Streamdown                    | §10.4 流式 Markdown 渲染                                         |
| `useAutoScroll` hook 公开（A-9）                               | AIKit                         | §6 目录结构 + §11.5 state ownership                              |
| 新渲染器：`ai-citations` / `ai-voice-input` / `ai-token-usage` | AI Elements / VLLNT UI        | §5.1 渲染器清单                                                  |
| 消息分支（A-16）                                               | assistant-ui / AI Elements    | §5.1 渲染器清单                                                  |

**组件级细节增强**（时间戳 / 流式光标 / 代码块复制 / 工具状态颜色 / 拖放附件 / 消息编辑 / LaTeX 评估 / a11y `aria-live` / 虚拟滚动等）见 `improvement-analysis.md` §3-§7。Phase 路线与改进项 ID 映射见 `implementation.md` §2。

**已明确不引入**：~~mermaid~~（2026-12-30 重新决策为内置懒加载，见 §10.4 重新决策段）/ shiki / Babel standalone / MCP SDK 包内依赖 / LLM 提供商 SDK（理由见 `improvement-analysis.md` §6）。

## V12b 行为契约补记（plan 485）

- 会话切换/失败反馈三通道：aborted 消息有独立视觉态（AbortedNote，role="status"）；ai retry 走 engine.regenerate（截断到上一条用户消息后重放），不再追加重复用户消息；附件超限走既有 i18n 键 + onError 通知（不再静默丢弃）。

## V12d 行为契约补记（plan 486）

- 对话动作顺序契约：危险/次要操作在左（outline），主要确认在右（solid）；user-edit 取消使用独立 `flux.common.cancel` 键（不再复用 stop）。

## V12e 行为契约补记（plan 487）

- 门禁贯穿：chat 级 `meta.disabled` 经 AiChatContext `chatDisabled` 通道贯穿 UserMessageActions（编辑/重发全链禁用）；ai-sender 流式期为「文本门控」——textarea 保持可输入、发送禁用 + `flux.ai.streamingHint` 提示。

## 10.4a 流式 markdown 解析节流

气泡内 markdown 渲染管线（slice → sanitize → parse → highlight）在流式窗口内按 ~80ms 时间片门控执行（`useThrottledMarkdownSource`，state/scheduler 驱动）：新内容进入解析的频率为每时间片一次而非每 chunk 一次；非流式渲染直接消费原始内容；消息切换（非前缀源）渲染期立即吸附。最终渲染输出与逐 chunk 直渲染等价。EOF
git add -A && git commit -q --no-verify -m "docs(plan): 2026-09-29-2 completed after approved-with-minors closure audit — minors folded (non-vacuous /70 assertion, formal deferred entry, follow-up rewording, design.md 10.4a note)" && git log --oneline -1
**zcode_status=$?
if [ "$**zcode_status" -eq 0 ]; then pwd -P > '/var/folders/lv/yfm8thx903d6bnjjz9c4m_mm0000gn/T/zcode-796c7cfb-2f94-4740-b5f0-e73c30c40d81-cwd'; fi
exit "$\_\_zcode_status"
