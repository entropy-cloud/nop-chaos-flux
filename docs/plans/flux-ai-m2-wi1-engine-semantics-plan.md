---
status: active
mission: flux-ai-capability
work-item: M2-WI1
verify: [typecheck, build, lint, test]
---

# flux-ai-m2-wi1-engine-semantics-plan 引擎语义补齐（stopped/preparing/排队/子调用中断合成）

> Source: `docs/backlog/flux-ai-capability-roadmap.md` M2-WI1
> Related: `docs/components/flux-ai-design/design.md`（§2/§3/§4，DSH 机制契约与设计裁决）

## Current Baseline

- 引擎流式底座完备：`combineDeltaData`/`commitAssistant`（`packages/flux-renderers-ai/src/engine/create-engine.ts:436-519`）、abort `finalizeAbortedRound` 保留部分内容但**无 stopped 元数据**（`:456-487`）；tool 状态 `running|success|failed|cancelled`（`engine/types.ts:48`），首 delta 即 running（`plugins/tool-plugin.ts:48`）；运行中二次 send 静默忽略（`create-engine.ts:166-168`）；`ChatToolCall` 无 parent id（`types.ts:32-37`）。
- 引擎级单测族健在（`src/engine/__tests__/`：abort-lifecycle-race、engine-tool-loop 等），可先红后绿。

## Goals

- abort 路径写 `metadata.finishReason='stopped'`（部分内容保留语义不变）；正常 finish 不写。
- tool `preparing` UI 态：首个含 name 的 tool delta 置 preparing，执行循环启动转 running（unnamed leading delta 跳过，沿 DSH 语义）。
- 运行中二次 send 产生排队事件：新增 `onQueuedSubmit` 插件钩子（排队文本经钩子交 host 决定 durable 化；engine 本身不入消息流）。
- `ChatToolCall.parentToolCallId` 字段 + 子调用关联；中断时 running root 合成为 `isError:true, error:{name:'Interrupted', code:'interrupted'}` 结果（呈现消费在 WI4，本 plan 只落数据）。

## Non-Goals

- 块投影/内联渲染（WI2）、呈现层任何改动（WI3/WI4）、engine 级 retry 词表（Deferred）、真实 LLM。

## Task Route

- Type: `architecture change`（engine 公共契约扩展：metadata/status/插件钩子/类型字段）
- Owner Docs: `docs/components/flux-ai-design/design.md`
- Skill Selection Basis: none

## Infrastructure And Config Prereqs

- No infra prereqs beyond existing baseline。

## Phase 1 — stopped 元数据与 preparing 态

Targets: `packages/flux-renderers-ai/src/engine/create-engine.ts`, `packages/flux-renderers-ai/src/engine/types.ts`, `packages/flux-renderers-ai/src/engine/plugins/tool-plugin.ts`, `packages/flux-renderers-ai/src/engine/__tests__/`
Skill: none

- [x] Fix: abort 路径（`finalizeAbortedRound`/`commitOrDropResidue` 消费点）为保留的部分 assistant 写 `metadata.finishReason='stopped'`；正常 finishReason 不被覆盖。回归钉：abort 保留内容含 stopped 元数据、正常完成不含（先红后绿）。（landed：finalizeAbortedRound 在 commit/drop 决策前仅对非 vacuous 部分内容加戳，防止空残 resurrection）
- [x] Add: `ChatToolCallUIState.status` 增 `'preparing'`；`tool-plugin` 首个具名 tool delta 置 preparing、`tool-execution.ts` 启动执行转 running；unnamed leading delta 跳过。回归钉：preparing→running→success 迁移序、unnamed delta 不产生调用。（landed：engine/types.ts status 联合、tool-plugin 具名守卫（onCompletionChunk+onAfterRequest 同规则）、executeToolCalls 入口 preparing→running 批量翻转；消费面适配 ai-tool-call.tsx status icon/label/colorClass + flux-i18n `toolStatusPreparing` 双 locale）
- [x] Proof: `pnpm --filter @nop-chaos/flux-renderers-ai test` 全绿；既有 abort/tool 测试零回退。（887/887，108 files exit 0；plugins.test.ts 旧 running 钉按新语义改 preparing + 新增 unnamed-skip 钉）

Exit Criteria:

- [x] 类型变更不破坏既有消费面（`grep` 消费点核查，status 判等处适配 `'preparing'`）。
- [x] 相关架构文档更新：`docs/components/flux-ai-design/design.md` 无需改（已含裁决）；`flux-guide` 若有 tool 状态文档则同步，否则 "No owner-doc update required"。（flux-guide 无 tool 状态文档 → No owner-doc update required）
- [x] `docs/logs/` updated — decision-bearing entries only。

## Phase 2 — 排队钩子与子调用中断合成

Targets: `packages/flux-renderers-ai/src/engine/create-engine.ts`, `packages/flux-renderers-ai/src/engine/types.ts`, `packages/flux-renderers-ai/src/engine/__tests__/`
Skill: none

- [x] Add: 插件词汇增 `onQueuedSubmit(text)`（`types.ts:299-311` 既有钩子族旁）；运行中 send 触发该钩子而非静默忽略；无钩子消费时行为与现状一致（静默）。回归钉：运行中 send 触发钩子一次、空闲 send 不触发、无消费者时零行为变化。（landed：runTurnBody isProcessing 守卫处 fire-and-forget、每排队 send 每插件一次；text 取 user 消息 text 部件 join）
- [x] Add: `ChatToolCall.parentToolCallId?: string` 字段（optional；本 plan 只落字段与类型面——**合成逻辑与深度截断钉 Deferred**：flux 现无父子调用生产者，`executeToolCalls` 为单层平铺、`maxToolRounds` 是轮次链非嵌套，合成钉将测试虚构场景）。回归钉：字段可写、类型面通过。（landed：ChatToolCall + AiConnectorDeltaToolCall 字段，delta 合并自动透传，回归钉实测 delta → committed tool_calls 传播）
- [x] Decision: `tool-execution.ts:117` 无先验条目时的 fallback 保持 `'running'`（执行已启动，语义正确）， preparing→running 翻转点取 `executeToolCalls` 入口（`:47-55` processingState='calling-tools' 处）。
- [x] Proof: 引擎单测全绿（新增用例覆盖 stopped/preparing/排队钩子三类语义 + parentToolCallId 字段面；合成/截断已 Deferred）；`pnpm typecheck` / `pnpm build` / `pnpm lint` / `pnpm test`（全量）/ `pnpm check` 实测 exit 0。

Exit Criteria:

- [x] 新语义均带先红后绿回归钉；消费面（renderers/页面）零破坏。
- [x] No owner-doc update required（design.md §2/§3/§4 已含裁决）。
- [x] `docs/logs/` updated（closure 汇总条目）。

## Test Strategy

Tier: **Must automate**（engine 公共契约）—— Proof 项先于实现落（先红后绿），全部在 `src/engine/__tests__/`。

## Draft Review Record

- dispatch review #review-fp2-flux-ai-m2-wi1-engine-semantics-plan-1-71c30e58 to agent_9ec0f04a-db96-4c62-abc6-8a2a1e3a91b7
- 2026-12-14：iteration 1，共识 pass #review-fp2-flux-ai-m2-wi1-engine-semantics-plan-1-71c30e58
  - 评审结论：0 blocking；全部 file:line 锚点核实（stopped 无 finishReason 冲突、preparing 迁移点/消费面适配点、onQueuedSubmit 钩子可插、测试范式支持先红后绿）；1 should-fix（子调用合成无生产者→Deferred，已回写）+ 2 minor pin 精度注记（execution fallback 保持 running；合成落点随 Deferred 重开裁决），已回写。

## Verification

- pass test:filter m2wi1-mv-20261214 exit=0
- pass typecheck m2wi1-mv-20261214 exit=0
- pass build m2wi1-mv-20261214 exit=0
- pass lint m2wi1-mv-20261214 exit=0
- pass test m2wi1-mv-20261214 exit=0
- pass check m2wi1-mv-20261214 exit=0
- 实测（2026-12-14）：`pnpm --filter @nop-chaos/flux-renderers-ai test` exit 0（108 files / 887 tests 全绿，含新增 `engine-semantics-m2wi1.test.ts` 8 用例——先红后绿钉 4 枚验证通过）；`pnpm typecheck` exit 0（turbo 48/48）；`pnpm build` exit 0（48/48）；`pnpm lint` exit 0（48/48，修 1 处测试未用 import）；`pnpm test` 全量 exit 0（turbo 91/91 tasks，~18,266 passed / 0 failed，日志 `_tmp/m2wi1-fulltest-20261214.log`）；`pnpm check` exit 0 单轮完整链（`_tmp/m2wi1-check-20261214.log`，零新红）。首轮全量 run 与并行 WIP（performance-table\* dirty 树）并发争用出现一次 `flux-renderers-industrial` turbo output 争用红，solo 重跑 exit 0 全绿（日志留 `_tmp`）。

## Execution

- Executor: m2wi1-executor-20261214
  - 独立 executor 子代理，2026-12-14。先红后绿：`engine-semantics-m2wi1.test.ts` 4 钉红（stopped 缺失/preparing 未实现/onQueuedSubmit 不存在/unnamed 产生条目）→ 实现后全绿。
  - 消费面适配（最小面）：`ai-tool-call.tsx`（StatusIcon `CircleDashed` 静态 glyph / toolStatusLabel / statusColorClass 各加 `preparing` 分支）、`flux-i18n` en-US+zh-CN `toolStatusPreparing`；`ai-bubble/renderers/tools.tsx:68-71` 缺条目 fallback 保持 `'running'`（仅 absent-entry 兜底，preparing 条目本身必存在于 state map，经 AiToolCallView 正常分流）。
  - 既有钉改写 1 处：`plugins.test.ts` onCompletionChunk running→preparing（语义变更本体）+ 新增 unnamed-skip 钉。

## Closure

- dispatch audit #audit-fp2-flux-ai-m2-wi1-engine-semantics-plan-1-e2a74b09 to agent_c028b4c5-6aa7-49f4-881c-6e4788c747f0
- accepted #audit-fp2-flux-ai-m2-wi1-engine-semantics-plan-1-e2a74b09: 四语义均有真实代码+先红后绿钉、独立复跑 887/887 exit 0、scope/ledger 干净；accepted with minors（onQueuedSubmit 同步 throw 边缘逃逸——与既有插件钩子同暴露面，未来引擎插件环加固时收敛；flux-i18n 触及判定为最小必要接线）

## Deferred But Adjudicated

### 子调用中断合成与深度截断

- Classification: `out-of-scope improvement`（无生产者的前瞻能力）
- Why Not Blocking Closure: flux 引擎工具循环单层平铺，不存在父子调用生产者（review iteration 1 should-fix）；`parentToolCallId` 字段本 plan 落下。升级触发器：出现真实父子调用生产者或 WI4 消费需要——届时须同时裁决合成结果落点（`ChatToolCallUIState.result?: string` 之外是否需结构化字段，衔接 design.md §3 折叠摘要契约）。
- Successor Required: yes
