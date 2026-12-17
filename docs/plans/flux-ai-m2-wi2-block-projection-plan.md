---
status: active
mission: flux-ai-capability
work-item: M2-WI2
verify: [typecheck, build, lint, test]
---

# flux-ai-m2-wi2-block-projection-plan 块投影与内联渲染

> Source: `docs/backlog/flux-ai-capability-roadmap.md` M2-WI2
> Related: `docs/components/flux-ai-design/design.md`（§1，DSH 坑契约与设计裁决）

## Current Baseline

- M2-WI1 已闭环：stopped 元数据、preparing 态、排队钩子、parentToolCallId 字段（roadmap `done`）。
- 现状形状：`ChatMessage` 单 content 字符串 + 独立 `reasoning_content` + 消息级 `tool_calls`；`ai-bubble` 用 `resolveContentSlices` 切正文（`ai-bubble/index.tsx:127`），工具卡在消息级独立区（`ai-bubble/index.tsx:129-197`）——正文/思考/工具无法按发生序交错。

## Goals

- 新增 `packages/flux-renderers-ai/src/engine/blocks.ts`：从**已结算消息**（content、`reasoning_content`、`tool_calls`、parts 数组）推导有序 `AssistantBlock[]` 投影。**诚实契约（评审校准）**：settled 数据无到达历史，可恢复的块序为 `[reasoning?] → [text] → [tool-call×N]`；`data-*` parts 仅在 content 为数组形态时按数组序内联（唯一真交错缝）；append-only 可见性语义（首非空白可见、永不回撤）适用于投影内部裁剪。到达序全交错需流式观察或 host snapshot 纠正，本 plan 不做（登记 Deferred）。
- `ai-bubble` 改读投影：正文切片与消息级工具区统一为按块序内联渲染；`data-*` part 直通 `DataPartContentRenderer`（既有缝）。投影为纯函数视图（消息+tool 状态 → blocks），不引入新存储。
- 消费面零破坏：现有 `resolveContentSlices` 消费路径迁移或并存（择一，评审裁决），`data-streaming`/流式节流行为不变。

## Non-Goals

- 增量 markdown 双边界/shimmer/stopped 呈现（→ M2-WI3）；状态行族/body slot/question 卡（→ M2-WI4）；wire 契约变更（永 Non-Goal）。

## Task Route

- Type: `architecture change`（ai-bubble 渲染主路径重构）
- Owner Docs: `docs/components/flux-ai-design/design.md`
- Skill Selection Basis: none

## Infrastructure And Config Prereqs

- No infra prereqs beyond existing baseline。

## Phase 1 — 投影层

Targets: `packages/flux-renderers-ai/src/engine/blocks.ts`（新）, `packages/flux-renderers-ai/src/engine/__tests__/blocks.test.ts`（新）
Skill: none

- [x] Add: `projectAssistantBlocks(message, toolStates): AssistantBlock[]` 纯函数（类型 `AssistantBlock = {kind:'text'|'reasoning', text, streaming?} | {kind:'tool-call', callId} | {kind:'data', part}`）；append-only 可见性；块序=`[reasoning?] → [text] → [tool-call×N]`，数组形态 content 的 `data-*` parts 按数组序内联。（landed：`engine/blocks.ts`——text 段首非空白可见、tool-call 流式期仅具名（state 条目存在）可见、settled 全量；`toolStates` 缺省回退 `message.state?.toolCall`）
- [x] Proof: 单测覆盖上述块序契约、可见性、空消息、纯工具消息、数组 content 的 data-part 内联（先红后绿）。字符串 content 的 text→tool→text 交错**不在契约内**（不可恢复，见 Goals）。（landed：`engine/__tests__/blocks.test.ts` 11 用例；红→绿实测，1 用例期望修正后全绿）

Exit Criteria:

- [x] 投影为纯函数（无副作用/无存储），同输入同输出。（钉：same-input-same-output + 输入不变异）
- [x] No owner-doc update required（design.md §1 已含裁决）。
- [x] No log entry required。

## Phase 2 — ai-bubble 内联渲染迁移

Targets: `packages/flux-renderers-ai/src/renderers/ai-bubble/index.tsx`, `packages/flux-renderers-ai/src/renderers/ai-bubble/renderers/`（按需）, `packages/flux-renderers-ai/src/renderers/__tests__/`（按需）
Skill: none

- [x] Add: `ai-bubble` 主路径改读投影按块序内联（text/reasoning 沿用既有渲染器，tool-call 块以既有工具卡渲染器内联），消息级独立工具区在该路径下移除；`data-streaming` 与流式节流行为保持（回归钉：流式标记与光标不回归）。（landed：`ai-bubble/index.tsx` assistant settled 主路径走 `AssistantBlockList`；text/data 块 payload 经 `pickRenderer` 走 slice 级注册表保住 host `contentRenderers` override 缝（`markdown-and-data-part.test.tsx` 未扰动即过）；连续 tool-call 块合并进既有 `ai-bubble-tools` wrapper（DOM 形状连续）→ 三份点名 churn 钉零改动通过）
- [x] Proof: 渲染器单测——`reasoning→text→tool` DOM 顺序正确、数组 content 的 data-part 直通；**预期需更新的既有钉**（合法迁移扰动，非回退）：`renderers/__tests__/ai-tool-call-hitl.test.tsx`、`ai-tool-call-result.test.tsx`、`ai-bubble-hitl.test.tsx`（真实消息级工具区扰动候选，iter2 校准；dom-structure-contract/renderers.test 经核实不钉工具 DOM，不在清单）；`pnpm typecheck` / `pnpm build` / `pnpm lint` / `pnpm test`（全量）/ `pnpm check` 实测 exit 0。（实测：新增 `ai-bubble-block-projection.test.tsx` 4 用例钉块序/data 直通/流式标记光标/loading 门；三份点名 churn 钉与 dom-structure-contract/renderers.test 全部零改动通过——迁移面比预期更窄；五命令链 exit 0）

Exit Criteria:

- [x] 消息在 ai-bubble 呈现为 `reasoning→text→tool` 块序 + data-part 内联（settled-data 可达的设计语义子集；design.md §1 校准行同步落笔）。
- [x] 相关架构文档更新：design.md §1 增一行校准（settled-message 投影边界；流式到达序交错仅经 `data-*` parts / 未来 snapshot 纠正，Deferred）——已核实现存（§1 边界校准 bullet 在案，本执行未重复编辑）。
- [x] `docs/logs/` updated（closure 汇总条目）。

## Test Strategy

Tier: **Must automate**（渲染主路径重构）——投影层先红后绿；迁移带行为回归钉。

## Draft Review Record

- dispatch review #review-fp2-flux-ai-m2-wi2-block-projection-plan-1-88f10a27 to agent_4350975e-22fb-42f1-9d4f-5332a205bec3
- 2026-12-14：iteration 1，共识 reject #review-fp2-flux-ai-m2-wi2-block-projection-plan-1-88f10a27
  - 评审结论：1 blocking（Phase 2 Proof 承诺 text→reasoning→text→tool→text 交错——settled 数据不可恢复，Goals 与 Phase 1 自相矛盾）+ 2 should-fix（design.md §1 到达序表述需显式校准、预期迁移扰动测试清单点名）+ 1 minor（unknown 块类型缺生产者）。已全部回写：诚实契约 `[reasoning?]→[text]→[tool-call×N]`+data-part 数组序内联；§1 校准改无条件执行；迁移扰动测试点名；Deferred 登记。其余核实 ok（data-streaming/节流存活、data-part 缝真实、测试/脚本面齐）。

- dispatch review #review-fp2-flux-ai-m2-wi2-block-projection-plan-2-5d94c8b3 to agent_9663f500-9e06-4a58-adbc-525559e1a6df
- 2026-12-14：iteration 2，共识 pass #review-fp2-flux-ai-m2-wi2-block-projection-plan-2-5d94c8b3
  - 评审结论：诚实契约四处一致、design.md §1 校准行与交付契约吻合、无新 blocking；1 准确性 nit 已回写（churn 清单换入 ai-bubble-hitl.test.tsx，移除不钉工具 DOM 的两个文件）。

## Verification

- pass test:filter m2wi2-mv-20261214 exit=0
- pass typecheck m2wi2-mv-20261214 exit=0
- pass build m2wi2-mv-20261214 exit=0
- pass lint m2wi2-mv-20261214 exit=0
- pass test m2wi2-mv-20261214 exit=0
- pass check m2wi2-mv-20261214 exit=0
- 实测（2026-12-14）：`pnpm --filter @nop-chaos/flux-renderers-ai test` exit 0（110 files / 902 tests 全绿，新增 `engine/__tests__/blocks.test.ts` 11 用例 + `renderers/__tests__/ai-bubble-block-projection.test.tsx` 4 用例）；`pnpm typecheck` exit 0；`pnpm build` exit 0；`pnpm lint` exit 0；`pnpm test` 全量 exit 0（turbo 91/91 tasks，playground 726/726、flux-test 343 passed/2 skipped 等全绿）；`pnpm check` exit 0 零新红。

## Execution

- Executor: m2wi2-executor-20261214
  - 独立 executor 子代理，2026-12-14。先红后绿：blocks.test 首轮 1 用例红（测试自身期望笔误：map 取 callId 串）→ 修正后绿；Phase 2 新钉 1 用例红（streaming 模型误用 loading:true，落 loading 分支）→ 按 bug 166 接线模型修正后绿。
  - `resolveContentSlices` 迁移裁决（评审留给 executor）：**coexist**——assistant settled 主路径迁移到 `projectAssistantBlocks`；`resolveContentSlices` 保留并继续服务 loading 占位分支、user / role:'tool' 消息与 host 自定义 contentRenderers 在这些路径的行为（零回归面），types.ts 导出面不变。
  - 意外面收窄：三份点名的 churn 钉（ai-tool-call-hitl / ai-tool-call-result / ai-bubble-hitl）与 dom-structure-contract / renderers.test 全部零改动通过——消息级工具区 DOM 形状（`ai-bubble-tools` wrapper + 卡片 slots）在投影路径下保持一致；HITL onApproval 经 `ToolCallCard` 直通内联卡（ai-bubble-hitl 钉守住了该 threading）。
  - `ToolsContentRenderer` 重构：抽出 `ToolCallCard`（A-6 registry 解析 + HITL threading 不变），消息级 pass 与投影路径共用；消息级卡片渲染新增 `streaming` 透传（BubbleToolRendererProps 既有字段，此前未接）。

## Closure

- dispatch audit #audit-fp2-flux-ai-m2-wi2-block-projection-plan-2-9be04d17 to agent_0383dc0f-defc-47f6-94fc-50c4f39b645d
- rejected #audit-fp2-flux-ai-m2-wi2-block-projection-plan-2-9be04d17: M1/M3/M4 确认真实修复且变异可辨；M2 仅叶子贯通（`AiBubbleRenderer`/`ai-message-list` 未 populate、schema 无字段）→ 宿主无法到达，判为半修

- Closure audit follow-up（M1–M4 已修，2026-12-14）：
  - M1：`blocks.ts` 契约注释改为诚实表述（projection 被 `!isLoading` 门控，`loading===true` 分支仅纯函数/测试可达，非活跃渲染路径）+ 新增渲染路径钉。
  - M2（首轮修法仅覆盖叶子，re-audit B1 判为半修）：现补齐端到端——`AiBubbleSchema.toolRenderers` + `AiChatSchema.toolRenderers` + `SlotKey` slot 声明 + `AiBubbleRenderer` 转发 + `ai-chat` 投影进 `AiChatContextValue` + `ai-message-list` 透传；入口级钉 2 例（schema 供给则宿主卡生效、不给则回落），变异验证（拆 renderer 转发即红）。
  - M3：新增 3 条区分性钉（host tool card / reasoning 排除 / loading 路径归属），共 7 例。
  - M4：`design.md §1` 记录 matcher 身份排除的宿主缝漏洞并登记 Deferred。
  - 复验：package 907 tests（9 例投影文件）/ typecheck 48/48 / build / lint / `pnpm check` 全 exit 0。

- dispatch audit #audit-fp2-flux-ai-m2-wi2-block-projection-plan-3-c41d7e90 to agent_0383dc0f-defc-47f6-94fc-50c4f39b645d
- accepted #audit-fp2-flux-ai-m2-wi2-block-projection-plan-3-c41d7e90: B1 端到端解决（两条宿主入口均达 ToolCallCard、`SlotKey satisfies` 结构性防死 prop、chain-1 变异验证）；accepted with Major 1（`ai-message-list` 转发无守卫，删除后 907 测试全绿）
  - Major 1 已修（2026-12-14）：新增 chain-2 入口钉（`AiChatProvider` + `AiMessageListView`），变异 E（删 `toolRenderers={ctx?.toolRenderers}`）现精确变红；package 908 tests / typecheck / lint / `pnpm check` 复验 exit 0。
  - Minor 2/3 已回写 design.md：M2 贯通链描述扩到 schema/context 两条腿并注明供给途径（`xui:imports`/程序化，非纯 JSON）。

## Deferred But Adjudicated

### 到达序全交错与 unknown 块类型

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: settled 消息无到达历史（combineDeltaData 聚合为单字符串）；流式期真交错需观察 delta 或 host snapshot 纠正（design.md §1 预留的逃逸口）。`unknown` 块类型（design.md §1 列出）无现实生产者，随 data-part 兜底覆盖。
- Successor Required: yes（触发器：host 接入流式 block 词汇或 snapshot 纠正需求出现）
- dispatch review #review-fp2-flux-ai-m2-wi2-block-projection-plan-2-5d94c8b3 to agent_9663f500-9e06-4a58-adbc-525559e1a6df
- 2026-12-14：iteration 2，共识 pass #review-fp2-flux-ai-m2-wi2-block-projection-plan-2-5d94c8b3
  - 评审结论：诚实契约四处一致、design.md §1 校准行与交付契约吻合、无新 blocking；1 准确性 nit 已回写（churn 清单换入 ai-bubble-hitl.test.tsx，移除不钉工具 DOM 的两个文件）。

### assistant 块路径上的宿主消息级 tools/reasoning 覆盖

- Classification: `watch-only residual`
- Why Not Blocking Closure: 需重新设计模板匹配的身份约定（同身份替换 vs 新增并行），当前无宿主注册场景（仓内零 `toolRenderers`/自定义消息级 renderer 生产者）。
- Successor Required: yes（触发器：宿主需要在 assistant 块路径上自定义消息级 tools/reasoning 渲染）
