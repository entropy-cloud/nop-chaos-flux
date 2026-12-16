# flux-ai 能力对齐设计（对照 DeepSeek Harness 源码机制）

> Owner doc: `docs/components/flux-ai-design/design.md`
> 对照基线: `~/ai/deepseek-harness` @ `bb6cdc3826`（v0.3.0-rc.1）chat/streaming 核心
> Related: `docs/backlog/flux-ai-capability-roadmap.md`（M2 执行索引）· `docs/components/deepseek-harness-replica/design.md`（M1 UI 清单，样式适配层）

## 0. 定位与结论

用户裁决（2026-12-14）：dsh 复刻只是样式适配；**核心是 flux-ai 组件族自身能力对齐 DSH**，以系列 e2e 保证、开发验收需 AI 读截图目检。本文件是 M2 的唯一设计 owner doc：每项给出 DSH 机制契约（源码证据）、flux 现状、设计决策与 owning file。

现状基线（探查证据，file:line 见 §各节）：flux-renderers-ai 的流式底座已达 DSH 级——`data-streaming` 标记（`ai-bubble/index.tsx:168`）、markdown 流式 rAF 合并发布（M2-WI3 后无光标，`ai-bubble/renderers/markdown.tsx:44-77` + `ai-bubble/flush-scheduler.ts`）、reasoning 折叠行含计时（`reasoning.tsx:32-90,106-128` + `thinking-plugin.ts`）、abort 部分保留（`create-engine.ts:456-487` 带竞态守卫）、HITL 审批 footer（`ai-tool-call.tsx:74-170`）、引擎级流式单测与 ai-\* e2e 族。**M2 不重做底座，补齐呈现语义与形状缺口。**

## 1. 消息形状：块级投影（P0）

**DSH 契约**：wire 层为 `block-start{text-delta|reasoning-delta|tool-call-delta}|block-end` 词汇；`AssistantState.blocks` 按 wire index 稀疏积累（assistant.ts:29-169），可见性 append-only（首非空白 delta 即可见、永不回撤），tool-call delta 在 assistant 块只记 identity（argsRaw 归 tool 节点所有），`block-end` 以结算块替换。渲染时 text/reasoning/tool 按块序**交错内联**。

**flux 现状**：`ChatMessage` 仅 4 角色，reasoning 是单字符串字段，工具卡在消息级独立区渲染，正文按 `resolveContentSlices` 切 content 字符串（`ai-bubble/index.tsx:127`）——无法表达"正文→思考→正文→工具→正文"的时序交错。

**设计决策**：

- 引入投影层 `src/engine/blocks.ts`：从现有 chunk 流（`content` 增量 / `reasoning_content` 增量 / `tool_calls` delta，`engine/types.ts:183-204`）构建有序 `AssistantBlock[]` 视图（text/reasoning/tool-call/unknown），append-only 可见性语义照抄 DSH（首非空白可见、永不回撤）。**不改 wire 契约**（保持 OpenAI 兼容 chunk），块序由 delta 到达序 + reasoning/text 交替边界推导。
- `ai-bubble` 渲染改读块投影：正文切片与消息级工具区统一为按块序内联；`data-*` part（`types.ts:17-24` 既有 host 扩展缝）作为显式块类型直通（见 §4）。
- 决策理由：DSH 的 wire 词汇不可照搬（flux 面向多 provider），投影层是等效语义的最小改法。
- **宿主扩展缝现状（M2-WI2 closure audit M4）**：结算 assistant 走块投影时，消息级 pass 按 matcher 身份排除随附的 tools/reasoning 渲染器（`index.tsx:156-160`）。后果：宿主以**同一 matcher 身份**替换随附渲染器会被静默忽略；宿主新增**另一个**自定义消息级 tools 渲染器则会与块 pass 并行产出重复工具卡。该漏洞已登记 Deferred（触发器：宿主需要在 assistant 块路径上自定义消息级 tools/reasoning）。同审计 M2 已修：A-6 `toolRenderers` 现经 **schema（`AiBubbleSchema`/`AiChatSchema`）→ renderer 转发 / ai-chat context → `AiBubbleViewProps` → `ToolCallCard`** 全线贯通，两条宿主入口各有一枚入口级钉（schema 直连、ai-chat context）且均经变异验证。字段类型为 `SchemaValue`，供给途径与 `avatar`/`branches` 一致（`xui:imports` 或程序化注入，非纯 JSON 字面量）。
- 边界校准（M2-WI2 评审校准）：settled 消息无到达历史，投影契约收敛为 `[reasoning?] → [text] → [tool-call×N]` + 数组形态 content 的 `data-*` parts 数组序内联；流式期到达序真交错仅经 `data-*` parts 表达，snapshot 纠正机制 Deferred（触发器：host 接入流式 block 词汇）。

## 2. 中断冻结与 stopped 标记（P0）

**DSH 契约**：流断而无结算→以边界 seq 合成节点（interruptedAssistant offset -0.9）冻结部分块 + `interrupted: true`；有结算 durable 消息则带 interrupted 旗标；无中断证据不出节点（assistant.ts:190-201）。

**flux 现状**：`finalizeAbortedRound` 已保留部分内容（`commitOrDropResidue`，create-engine.ts:456-469），但**无 stopped 元数据**；呈现层只有 list 级 AbortedNote（`ai-message-list.tsx:61-71`）。

**设计决策**：abort 路径为部分 assistant 写 `metadata.finishReason='stopped'`（owning: `create-engine.ts` finalizeAbortedRound）；`ai-bubble` 读取后渲染 `data-stopped` + 冻结标记（stopped 徽标），list 级 AbortedNote 降级为兜底。镜像 DSH"无证据不出节点"：正常 finish 不写该元数据。

## 3. 工具行：preparing 态、body slot、子调用、折叠摘要契约（P0）

**DSH 契约**：三态 preparing→start→result；preparing 由首个**具名** delta 创建、args 走惰性 `PartialArguments` 扫描器（读时求值，`args.refresh()` 报告观察答案变化才重发布，tool.ts:92-118）；子调用 `DispatchTree` 非原地二次方（深度 256 上限+环检测，tool.ts:38-46）；中断的 running root 合成为 `isError:{name:'Interrupted'}` 结果（offset -0.8）；折叠摘要走固定 key 优先级的 `textPrefix` 截取（上限 160 graphemes，process-activity.ts:119）+ diff 统计/ExitCodeBadge。

**flux 现状（M2-WI4 实施后）**：preparing 已落（首个具名 delta 即 preparing，执行循环开始转 running）；共享行框架 `ToolCallRowFrame` 已抽出（`ai-tool-call-frame.tsx`，schema 路径与 bubble `*` fallback 同用）；per-tool 注册表仍为整卡替换，body slot 走 schema region；子调用 `parentToolCallId` 已为类型面（无生产者）；折叠摘要为单行截断 + 结构化 `resultSummary` 按 kind 分派。

**设计决策**：

- `ChatToolCallUIState.status` 增 `'preparing'`（owning: `engine/types.ts`、`plugins/tool-plugin.ts`）；preparing 渲染为不可展开 + 静态 CircleDashed（非 running Spinner）。
- **共享行框架（M2-WI4 裁决，取代"注册表 body 变体"原案）**：`AiToolCallView` 与 `FallbackToolCallCard` 统一渲染 `ToolCallRowFrame`（`ai-tool-call-frame.tsx`：状态图标/工具名/状态标签/折叠摘要/审批 footer + focus trap）；展开体为 slot——`AiToolCallSchema.body` region 经 `definitions/registry-renderer-bindings.ts` slot 声明（open 策略 + schema-prop-coverage 测试钉住），renderer 经 `props.regions.body.render()` 挂载，缺席回退内建 args+result `<pre>`。open 策略下静默死 prop 风险由 coverage 测试承担。`BubbleToolRendererMatch` 的 body 变体**未做**（host 整卡替换已覆盖该需求，登记 Deferred）。
- 结构化折叠摘要契约（M2-WI4 落地形态）：**新增** `ChatToolCallUIState.resultSummary?: ToolResultSummary`（`{kind:'exit-code',code}|{kind:'diff-totals',added,removed}|{kind:'text',line}`）——ADDITIVE 兄弟字段，`result: string` 不动（不悄然重解既有字符串载荷）。生产者链：`ToolExecutionResult.summary?` → `normalizeToolResult` 直通 → `tool-execution.ts` 与 result 并写；折叠行优先 `resultSummary` 按 kind 渲染（ExitCodeBadge/±N 统计/单行），未知 kind 回退 `result` 首行截断（owning: `engine/types.ts`、`tool-execution.ts`、`ai-tool-call-frame.tsx`）。
- 子调用：`ChatToolCall.parentToolCallId` + `ToolsContentRenderer` 递归渲染（深度上限 32，超限截断示警；owning: `types.ts:32`、`tools.tsx`）。中断合成语义随 §2 的 metadata 一并落（`tool-execution.ts`）。
- 不移植 `PartialArguments` 惰性扫描器（flux 的 delta 已是对象级 `arguments` 字符串拼接，量级不同）；以节流重发布等效。

## 4. 状态行族与 data-part 渲染（P1）

**DSH 契约**：node union（records.ts）逐类成行；retry 事件词汇 `retryState: scheduled/started/cancelled` + 250ms 自清 ticker（deadline 锚定 client 时钟，MessageItem.tsx:74-121）；turn-process 控制节点以合成 seq（-0.1/+0.05 格）浮定；steering 与 inbox 共享 messageId。

**flux 现状（M2-WI4 实施后）**：`ai-status-rows.tsx` 已落 turn-error / max-tokens 两行（`ai-message-list` 派发）；turn-error 数据源为 `AiChatContextValue.lastError`（引擎 `lastError` 归一化 `{message,code?}` 投影，随订阅重渲、turn 开始自清）；inherited-history 经 `data-inherited-history` part 在 data-part 渲染中落分隔行（所有角色可见——非 assistant 的 slice 路径同样经过该渲染）；steering/context/command/compaction/unknown 仍走 JSON 兜底。model-retry **无引擎词汇，整体外移**（见下）。

**设计决策**：

- 状态行**只落有数据源者**（M2-WI4 裁决）：turn-error（`lastError` 投影）、max-tokens（`finishReason==='length'` 字面量，注明 provider 归一化未做——Anthropic/Gemini 变体不产生该行）。model-retry 倒计时**外移**至后续 plan（触发器：引擎引入 retry 词表或宿主提供 retry 数据契约）；inherited-history 归属 `data-part` 匹配（不进 `ai-status-rows`）。
- `data-*` part 作为显式扩展缝（`ai-bubble/renderers/data-part.tsx:16` 既有）承载 context（instructions/notice 两 form 起步）/command/compaction/unknown（JSON 兜底已有）；steering 气泡为 `ai-bubble` 变体（`data-pending-steering`）。
- engine 侧最小扩展：运行中二次 send 从"静默忽略"（`create-engine.ts:166-168`）改为**排队事件**（排队→durable 化由 host 决定；插件词汇已有 `onTurnStart/onCompletionChunk/...` 挂点，新增 `onQueuedSubmit` 插件钩子而非硬编码）。retry 词汇本期不做 engine 级（provider 差异大），以 `onError`+页面驱动倒计时呈现，engine 级 retry 词表登记 Deferred。
- 合成 seq 格（DSH ±0.9/-0.8/-0.1/+0.05/+0.1 lattice）**不移植**——flux 无 session 事件日志，行序由消息数组序 + part 序表达；该 lattice 登记为"若未来引入事件日志再采纳"。

## 5. 流式观感：DSH 实测配方（P1）

**DSH 契约**：非逐字符打字机——3×rAF 三重帧发布节流（assembly.ts:249-276）+ **增量 markdown**：append-only 前缀检测（O(prefix) startsWith）、冻结区/尾区两边界（尾留 2 不稳定块）、渲染 key=绝对源偏移、开栏第二边界（已完结行提交、未完行逐 chunk 重解析，incremental.ts:176-359）。

**flux 现状**（M2-WI3 实施后）：发布由 `scheduleCoalescedFlush` 三重 rAF 合并驱动（无 rAF 环境回退 50ms 定时器），单一调度层；`▍` 光标已撤除；`TextShimmer` 已落到 `loading.tsx` / `reasoning.tsx` 流式标签 + 工具卡 running 标签（flux 补充项）；reasoning 折叠摘要在 settled 态取首行并以静态右缘 mask 渐隐；`data-stopped` 徽标与 list `AbortedNote` 互斥。增量解析（mdast 冻结/尾分区）仍为 Deferred。

**DSH 实测判定（2026-12-14，源码级）**：

| 要素              | DSH 实际                                                                    | 证据                                                                   |
| ----------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ---------- | ------------------ |
| 字符级 typewriter | **不存在**（无逐字符 reveal 循环）                                          | 全仓 `typewriter                                                       | charReveal | revealRate` 零命中 |
| 流式光标 `▍`      | **不存在**                                                                  | ui-chat/ui-primitives 零命中（仅终端 cursor）                          |
| 观感来源          | provider token 级小 delta 追加到累计串                                      | `assistant.ts:109-121`                                                 |
| 发布节奏          | 三重 rAF 合并（≈50ms），pending 帧守卫使窗口内 delta 并成一次               | `assembly.ts:249-262`                                                  |
| shimmer           | 遮罩渐变扫动（复制层 + 反向平移，1.5s steps(48)），驱动用 `active` prop     | `TextShimmer.module.css:34-77`                                         |
| shimmer 用例      | 运行态标签/步骤组标题/running disclosure 标题；**reasoning 摘要不 shimmer** | `RunningStatus.tsx:44`、`ChatGroupSeat.tsx:129`、`ReasoningRow.tsx:73` |
| reasoning 摘要    | 最后已完结段落首行（段落边界推进）+ 静态右缘渐隐                            | `ReasoningRow.tsx:17-35,64,71`                                         |
| 增量 markdown     | **仅成本优化**，非观感来源                                                  | `incremental.ts:39`、`MarkdownText.tsx:69-147`                         |

配方（flux 落地子集）：① 累计串整串渲染、不做字符插值；② 三重 rAF 合并发布；③ 保持 provider delta 粒度；④ 状态/标题 shimmer（`active` 布尔，非 streaming 标志）；⑤ 段落级摘要 + 右缘渐隐；⑥ **不加光标**。①③ 是观感必需，② 是平滑/成本，④⑤ 是可选润色，增量解析属成本优化。

**上游事实（M2-WI3 评审实测，2026-12-14）**：flux 流式 markdown 是 `react-markdown@10` 吃**累计整串**（`markdown.tsx:108-114`），内部 parse+runSync 产出单一 `post(tree)`，**不暴露 mdast 位置、不能分区喂块**；上游还有 `safeMarkdownSlice`（`ai-bubble/markdown-buffer.ts:36`）对未闭合围栏/math/孤代理对做**截断丢弃**（不是尾区重解析）。因此 DSH 式"冻结区+尾区+绝对偏移 key"**无法在现有管线内实现**——照搬会产出死代码。

**设计决策（终版，2026-12-14 二轮返工后）**：**不**做渲染期分区、**不**做前缀复用（前缀复用在开/闭关围栏时非单调，会跳过应渲染内容，已由评审否证并删除）。观感对齐落在**发布节奏**而非解析缓存：

- **发布节奏**：`scheduleCoalescedFlush` 三重 rAF 合并（pending 守卫把窗口内所有 delta 并作一次发布）**替换** `useThrottledMarkdownSource` 的 80ms 定时器——单一调度层，不叠加双窗口；保留 shrink/非前缀即时吸附与非流式直读；无 rAF 环境回退定时器。
- **shimmer**：`TextShimmer` 遮罩渐变扫动，`active` 布尔驱动。flux 真实落点只有两处：`loading.tsx` 加载态标签、`reasoning.tsx` 流式"思考中"标签；工具卡 running 标签为 flux 自有补充。DSH 的组标题/disclosure 标题在 flux **无对应渲染器**（分组已作为死契约移除），登记 Deferred。
- **reasoning 摘要**：流式中取最后已完结段落首行（`\n\n` 切分），settled 取首行；摘要单元带静态右缘 mask 渐隐（class + `styles.css` 规则，不用 computed maskImage 断言，happy-dom 不可靠）。**实施注记**：流式期折叠行本身就是 shimmer 的"思考中"标签，摘要只在 settled 态渲染——"最后已完结段落首行"由导出纯函数 `summarizeReasoning` 钉住（段落边界推进语义有单测），避免与 shimmer 争同一行位。
- **光标**：`▍` 按 DSH 实测撤除（DSH 无流式光标）。
- 明确不做（Deferred）：mdast 级冻结/尾分区与绝对偏移 key（需替换 `ReactMarkdown` 为自建管线 + 新依赖，属渲染栈更换；且 DSH 实测该能力仅降成本、非观感来源）；DSH 开栏 `committableLinePrefixLength`；footnote/引用流式。
- 约束照抄：**可见即不可回撤**；流式中不挂 footnote/引用（settled 全量解析接管）。

## 6. HITL：question 卡与接管生命周期（P1）

**DSH 契约**：composer 链是 takeover 槽序列，approval/question 同占 composer 位（ChatView.tsx:309）；`requestKey` 重置卡片；Enter/Esc 键位带 IME 安全守卫（composition 旗标 + keyCode 229，ApprovalCard.tsx:44-56）；remember-choice 令同一 waterfall 下一请求免提示；审批乐观态失败回滚。

**flux 现状**：approval footer 原生（含 focus trap/Esc/Esc 不派发 reject）；question 无渲染器支持；接管/remember/键位为页面级（M1-WI3 已验证形态）。

**设计决策（M2-WI4 落地）**：`ai-chat` 增 `questionCard` region（owning: `ai-chat.tsx` + `ai-question-card-slot.tsx`）。**激活契约（评审钉死）**：region 存在且渲染非 null ⇒ 替换 `AiSenderView`；region 缺席或渲染 null ⇒ 回落 `AiSenderView`（宿主空渲染不得剥掉 composer）。运行时 region render 恒返回真值元素（null 渲染也被包装），故"非 null"在 DOM 上度量（元素子节点或非空白文本），`requestKey` 变化时重臂。`requestKey` 为宿主内容参数（投影进 region scope，非 engine 驱动）。键位守卫（目标非输入类、无修饰键、IME `isComposing`+229）下沉为共享工具——**实施落点修正**：实现放 `flux-core/src/keymap-guard.ts`（flux-renderers-form 亦采纳且不依赖 renderers-ai 包），`flux-renderers-ai/src/renderers/keymap-guard.ts` 为 plan 钉定的 re-export 模块；既有三处内联实现（ai-sender / tiptap IME 守卫——ArrowUp/Down 弹层导航不在范围、form section keydown）已采纳，行为不变。remember-choice 保持页面/host 层（会话作用域语义属 host）。实施注记（M2-WI4）：questionCard 的"渲染非 null"检测须**post-commit DOM 测量**（runtime 的 region 渲染恒包裹为 truthy 元素，节点真值检查恒真）；已知限制：宿主卡异步填充（先空后有内容）会被测为空 → 永久回落 sender，空包裹元素也算激活；两者已在 `ai-question-card-slot.tsx` 注释与本节记录。

## 7. AI 截图验收通道（M2-WI5 已落地架构）

**架构（M2-WI5 评审裁决，2026-12-14）**：spec/driver 由 esbuild 以 browser IIFE 打包、经 `page.evaluate` 在 Chrome 内执行——**spec 侧没有 fs/env/run-dir**，落盘必须在 Node 侧完成。导出通道由三段组成（owning: `packages/flux-test-driver/src/ft.ts`、`packages/flux-test-server/src/{cli,runner,spec-context,bridges}.ts`）：

1. **开关链**：`FTS_EXPORT_SCREENSHOTS=1` → `cli.ts sharedRunOptions` 序列化 `exportScreenshots` 进 `RunnerOptions`（persistent daemon 冻结 `process.env`，开关必须走选项序列化；runner.ts 变更自动使 `computeDaemonVersionHash` 失效旧 daemon）→ `SpecExecutionContext.exportScreenshots` + `BridgeSpecContext.captureDir`（= `ctx.capture.dir`，run dir 或 `artifactsDir` 覆盖）→ runner 注入页面全局 `window.__FLUX_TEST_EXPORT_SCREENSHOTS__`。
2. **driver**：`ft.screenshot({ tag })` 捕获 wire 结果后，仅在 flag 为真**且**带 tag 时经既有 FTS 本地 `bridge.saveScreenshot { tag, id }` 通道通知 Node（flag 关闭零行为变化、零 round-trip）。**不新增独立 `ft.saveScreenshot`**——所有既有 visual spec（含 deepseek-harness-visual 的 shoot 调用点）零编辑自动获得导出。
3. **server**：`bridges.ts` `saveScreenshot` handler 用 `ctx.page.screenshot()`（**真 CDP PNG**，非 kernel foreignObject 克隆的 webp）写 `captureDir/<sanitized-tag>.png`；tag 消毒 `[^a-zA-Z0-9._-]+ → '_'`、剥前导点、空/纯点回落 capture id；写前 `mkdir -p`。

**历史裁决**：原 design 的 gateway `capture.upload` 聚合链方案**作废**（评审实测该流不存在：页面侧不发 upload、server 无 handler、e2e 页 gateway 未启用）；server 聚合导出登记 Deferred（触发器：需要 server 聚合多 spec 截图或远程目检时，见 plan flux-ai-m2-wi5 Deferred But Adjudicated）。

导出物只落 `.gitignore` 的 run dir / `_tmp/`（artifacts 纪律不变，永不 commit）。验收流程：spec 产 13+ tag 截图 → `FTS_EXPORT_SCREENSHOTS=1` 跑 `deepseek-harness-visual` + `ai-capability-m2` → 导出 → AI（多模态）逐张对照 DSH 参照截图目检 → 差异清单（P2/P3 级）回灌修复 plan。**AI 目检是补充证据，不替代程序化断言门禁。**

## 8. 非目标

- 不移植 DSH 的 session 事件日志/Assembler/定义式 Context 架构（flux 引擎的 generator+plugin 模型保留）；不移植合成 seq lattice；不做 engine 级 model-retry 词表；不做真实 LLM 接入（e2e 用 mock connector 流式）。
- 页面样式对齐继续走 `--dsh-repl-*` 层（M1 已建），渲染器默认皮肤不变。

## 9. M2 工作项映射

见 `docs/backlog/flux-ai-capability-roadmap.md`：WI1 引擎语义（§2/§3 preparing/子调用中断合成/§4 排队钩子）→ WI2 块投影+内联渲染（§1）→ WI3 增量 markdown+shimmer+stopped 呈现（§5/§2 呈现半）→ WI4 状态行族+question 卡+body slot+折叠摘要契约（§3/§4/§6）→ WI5 截图导出通道+AI 截图验收执行+e2e 保证套件收口。顺序依赖：WI1→WI2→{WI3,WI4 并行}→WI5。
