---
status: active
mission: flux-ai-capability
work-item: M2-WI4
verify: [typecheck, build, lint, test, check]
---

# flux-ai-m2-wi4-tool-body-status-rows-plan tool 行框架/body slot + 结构化折叠摘要 + 可落靠的状态行

> Source: `docs/backlog/flux-ai-capability-roadmap.md` M2-WI4
> Related: `docs/components/flux-ai-design/design.md`（§3 body slot/折叠摘要、§4 状态行族、§6 question 卡）
> 上一版草稿（`status-rows-tool-body`）经评审 reject，本版为按评审证据重写。

## Current Baseline

- `ai-tool-call.tsx`（583 行）为单一硬编码卡片：行框架（`:172-203`）、折叠摘要（`:204-216`）、args/result `<pre>`（`:217-233`）；**不读 `props.regions`**（`grep props.regions` 仅命中 ai-welcome/ai-message-list/ai-chat）。`FallbackToolCallCard`（`:385-394`）直接委托同一视图，今日**没有**共享行框架可"保持不变"。
- `ChatToolCallUIState.result?: string`（`engine/types.ts:70`）；写入者是 `tool-execution.ts:145` 的 `resultText`（`normalizeToolResult` `:174-179` 只产字符串）。`ai-tool-call.tsx:66-70` 的 `JSON.stringify` 分支是死代码。
- slot 声明的真实载体是 `definitions/registry-renderer-bindings.ts`（`SlotKey<Schema> satisfies`）——只在 `schemas.ts` 加字段**不会编译出 region**，且 `ai-tool-call` 无 `unknownPropPolicy: 'closed'`，也不会报诊断（静默死 prop）。
- 状态行数据源盘点：turn-error 数据在 `MessageEngineState.lastError`（`engine/types.ts:153`），**未投影进 `AiChatContextValue`**（`ai-chat-context.tsx:66-116`）；max-tokens 可由 `metadata.finishReason`（`create-engine.ts:563`）表达（字面量 `'length'`，未有归一化）；model-retry **无任何引擎词汇**（`MessagePlugin` 无 retry 钩子，WI1 Non-Goals 已 Deferred）；inherited-history 以 `data-inherited-history` part 为诚实载体（`ChatMessageContentPart` `types.ts:17-24` + `DataPartContentRenderer` `data-part.tsx:16-37`），但投影仅跑 `role==='assistant'`（`ai-bubble/index.tsx:145`）。
- 门禁：`check:schema-prop-coverage` 要求每个声明 slot key 有测试引用；`check-i18n-keys` 对未定义 `t('flux.*')` 直接红；`audit-ui-consistency` 禁裸 `<button|select|textarea|label>`；`check:oversized-code-files` WARN 500 / ERROR 700，`ai-tool-call.tsx` 583 行、`ai-chat.tsx` 589 行均需拆分才能容纳新增。

## Goals

- 抽出可共享的 `ToolCallRowFrame`（图标/名称/状态/摘要/审批 footer），`AiToolCallRenderer` 与 `FallbackToolCallCard` 共用同一框架；展开体增 `body` region（**经 `registry-renderer-bindings.ts` 声明 slot**，策略 open 下必须配 coverage 测试防静默死 prop），未提供时回退现 args+result JSX。
- 结构化折叠摘要：**新增** `ChatToolCallUIState.resultSummary?`（`{kind:'exit-code',code} | {kind:'diff-totals',added,removed} | {kind:'text',line}`），`result` 不动（避免悄然重解既有字符串载荷）；生产者落 `ToolExecutionResult.summary?` → `normalizeToolResult` 透传 → `tool-execution.ts:142-147` 写入；渲染优先 `resultSummary`（折叠行），`result` 保留展开体，未知 kind 退回截断。
- 状态行（仅落有数据源的）：turn-error（先把 `lastError` 归一化为 `{message,code?}` 投影进 `AiChatContextValue` 并补 `ai-chat.tsx:510` 字面量，行随订阅重渲）、max-tokens（匹 `finishReason==='length'`，注明 provider 差异）、inherited-history（`data-inherited-history` part，渲染归属 `ai-bubble` 的 data-part 匹配，不进 `ai-status-rows`）。
- `ai-chat.questionCard` region：**替换** `AiSenderView`（挂载点 `ai-chat.tsx:574-584` 之间），参数契约为宿主渲染内容 + `requestKey`（非 engine 驱动）；同步 `schemas.ts` + slots record + coverage 测试。
- `keymap-guard.ts` 新工具（目标非输入类、无修饰键、`isComposing`、`keyCode 229`），并**采纳**既有三处内联实现（`ai-sender.tsx:62-72`、`rich-text/tiptap-sender.tsx:250`、`flux-renderers-form/src/renderers/form.tsx:547-550`）。
- 拆分过门：`ai-tool-call.tsx` 抽出 `ai-tool-call-frame.tsx`；`ai-chat.tsx` 若增长则抽出问题卡渲染。

## Non-Goals

- **model-retry 行**：无引擎词汇，做它需要引擎 retry 词表（违反本 plan Non-Goals 与 design.md 裁决）→ 整体移交后续 plan（触发器：引擎引入 retry 词汇或 host 提供 retry 数据契约）。
- 子调用嵌套渲染（无生产者，WI1 Deferred）；ContextForm 支持宿主 schema 化（`BubbleContentRendererProps` 无 render handle，本期只做内建 JSX 两 form）；`compaction`/`command`/`unknown` 三类的独立 schema 化渲染（`data-*` part 默认 JSON 兜底已覆盖，专用渲染降级）。
- wire 契约、合成 seq lattice、DSH 渲染栈替换。

## Task Route

- Type: `app-layer design change`（schema region + 新渲染器 + engine 字段）
- Owner Docs: `docs/components/flux-ai-design/design.md`（§3/§4/§6 需按本版裁决更新：body slot 载体、resultSummary 落点、retry 行外移）
- Skill Selection Basis: none

## Infrastructure And Config Prereqs

- No infra prereqs beyond existing baseline。

## Phase 1 — tool 行框架、body slot、结构化摘要

Targets: `packages/flux-renderers-ai/src/renderers/ai-tool-call.tsx`（593 行，已过 WARN 500）, `packages/flux-renderers-ai/src/renderers/ai-tool-call-frame.tsx`（新，行框架抽取）, `packages/flux-renderers-ai/src/schemas.ts`, `packages/flux-renderers-ai/src/definitions/registry-renderer-bindings.ts`, `packages/flux-renderers-ai/src/engine/types.ts`, `packages/flux-renderers-ai/src/engine/tool-execution.ts`, `packages/flux-i18n/src/locales/{en-US,zh-CN}.ts`, `packages/flux-renderers-ai/src/renderers/__tests__/ai-tool-call-frame-body.test.tsx`（新）
Skill: none

- [x] Add: 行框架抽取——`ToolCallRowFrame` 共享（`AiToolCallRenderer` 与 `FallbackToolCallCard` 同用），`ai-tool-call.tsx` 行数降到 500 以下。
- [x] Add: `body` region 端到端——`AiToolCallSchema.body` + `registry-renderer-bindings.ts` slot 声明（`SlotKey` satisfies）+ `ai-renderer-definitions.ts` 字段登记 + `props.regions.body?.render()` 挂载点 + 缺省回退现 args/result；**coverage 测试引用该 slot key**（`check:schema-prop-coverage` 需绿）。
- [x] Add: `resultSummary` 端到端——`ChatToolCallUIState.resultSummary?` + `ToolExecutionResult.summary?` 透传 + `tool-execution.ts` 写入；折叠行优先 `resultSummary`，未知 kind 退回 `result` 截断。
- [x] Proof: 单测（先红后绿）——body region 换展开体而行框架不变（名称/状态/摘要/审批 footer 仍在）、无 body 时回退、三 kind 摘要渲染与未知 kind 回退、`result` 字符串消费零回归（`ai-tool-call-result.test.tsx` 不动仍绿）。

Exit Criteria:

- [x] 宿主可只换展开体而保留统一行框架；`pnpm check` 中 schema-prop-coverage / oversized / i18n 三关在 Phase 1 即绿。
- [x] Owner doc 更新：design.md §3 按本版裁决改写（slot 载体、resultSummary、无共享框架→抽取为前置）。
- [x] No log entry required。（Phase 2 出口含日志条目，实际已追加 docs/logs/2026/12-14.md，负向表述失效）

## Phase 2 — 状态行（有数据源者）与 questionCard

Targets: `packages/flux-renderers-ai/src/renderers/ai-status-rows.tsx`（新）, `packages/flux-renderers-ai/src/renderers/ai-message-list.tsx`, `packages/flux-renderers-ai/src/renderers/ai-chat.tsx`（593 行）, `packages/flux-renderers-ai/src/adapters/ai-chat-context.tsx`, `packages/flux-renderers-ai/src/renderers/keymap-guard.ts`（新）, `packages/flux-renderers-ai/src/schemas.ts`, `packages/flux-renderers-ai/src/definitions/p0-renderer-bindings.ts`, `packages/flux-i18n/src/locales/{en-US,zh-CN}.ts`, `packages/flux-renderers-ai/src/renderers/__tests__/`（按需）
Skill: none

- [x] Add: `lastError` 归一化投影（`{message, code?}`）进 `AiChatContextValue` + `ai-chat.tsx:510` 字面量；`ai-status-rows` turn-error 行消费之（随订阅重渲）。
- [x] Add: max-tokens 行（`finishReason==='length'`，注明 provider 差异）；inherited-history 由 `data-inherited-history` part 在 data-part 匹配中渲染（含 `role!=='assistant'` 场景说明）。
- [x] Add: `ai-chat.questionCard` region + slots 声明 + coverage 测试。**激活契约（评审钉死）**：region 存在且渲染非 null ⇒ 替换 `AiSenderView`（挂载点 `ai-chat.tsx` ~:574-585 between afterNode/footerNode）；region 缺席或渲染 null ⇒ 回落 `AiSenderView`（避免宿主空渲染导致聊天失去 composer）。`requestKey` 为宿主渲染内容的参数（非 engine 驱动）。问题卡用 `@nop-chaos/ui` 的 `Textarea`/`Button`（无 `StatusDot` 导出，状态点用局部 span）。
- [x] Add: `keymap-guard.ts` 并采纳既有三处内联实现（`ai-sender.tsx:62-72`、`tiptap-sender.tsx:250` 的 IME 守卫——注意该处另有 ArrowUp/Down 弹层导航逻辑**不在**本工具范围、`flux-renderers-form/form.tsx:547-550`）；三处采纳点行为不变。
- [x] Proof: 单测——turn-error 随 `lastError` 出现/清除、max-tokens 匹配、inherited part 渲染、questionCard 替换 composer + 回复回调、keymap 四类按键不触发 + 三处采纳点行为不变；`pnpm typecheck`/`build`/`lint`/`test`（全量）/`check` 实测 exit 0。

Exit Criteria:

- [x] design.md §4/§6 按本版裁决更新（retry 行外移、questionCard 契约、inherited 归属）。
- [x] i18n 双语键齐、`check:*` 全绿。
- [x] `docs/logs/` updated（closure 汇总条目——已追加执行条目，closure 汇总由本 plan 收口时补记）。

## Test Strategy

Tier: **Must automate**（schema slot + 新渲染器 + engine 字段）——先红后绿；`result` 既有字符串消费面零回归为硬约束。

## Draft Review Record

- dispatch review #review-fp2-flux-ai-m2-wi4-tool-body-status-rows-plan-1-4e91c7a2 to agent_ecf86a25-aeb7-4a48-bfbf-e8bca1db9f35
- 2026-12-14：iteration 1，共识 pass #review-fp2-flux-ai-m2-wi4-tool-body-status-rows-plan-1-4e91c7a2
  - 评审结论：上一版 3 blocking 全部确认消解（slot 载体/`result` 不加宽/状态行限有源三行）；body slot 机制核实为完整四件套（schema+slot+mount+coverage）；`resultSummary` 生产者链真实（`ToolExecutionResult.summary?` → `normalizeToolResult` 直通）；model-retry 外移正确。3 should-fix 已回写：`ai-renderer-definitions.ts` 为多余 Target 已移除、`ai-chat-context.tsx` 实际在 `adapters/` 下已修正、questionCard 补"region 非空才替换"激活契约、tiptap 处 ArrowUp/Down 不在 keymap 工具范围已注明；行数基线更新（两文件均 593）。

## Verification

- pass typecheck m2wi4-mv-20261214 exit=0
  - 备注：48/48 tasks
- pass build m2wi4-mv-20261214 exit=0
  - 备注：48/48 tasks
- pass lint m2wi4-mv-20261214 exit=0
  - 备注：48/48 tasks；questionCard slot 度量改 ref-callback 方案后 react-compiler/react-hooks 全绿
- pass test m2wi4-mv-20261214 exit=0
  - 备注：全量 91/91 tasks，~18,335 passed / 0 failed
- pass check m2wi4-mv-20261214 exit=0
  - 备注：首轮 knip 报 5 个 frame 文件新未用导出命中——收敛为模块内私有后复跑全绿；oversized WARN 面未新增 ERROR，ai-tool-call.tsx 111 行 / ai-chat.tsx 622 行 / frame 455 行均在门内
- pass targeted m2wi4-mv-20261214 exit=0
  - 备注：`pnpm --filter @nop-chaos/flux-renderers-ai test` 117 files / 956 tests（补充行，非 verify key）
  - 测试计数勘误（audit finding 2）：ai-tool-call-frame-body 9 例 / ai-status-rows 7 例 / ai-chat-question-card 4 例 / keymap-guard 11 例，合计 31 例（原报 37 为 pre-consolidation 钉计数）
- logs: `_tmp/m2wi4-fulltest-20261214.log`、`_tmp/m2wi4-check-20261214.log`

## Execution

- Executor: m2wi4-executor-20261214

## Closure

- dispatch audit #audit-fp2-flux-ai-m2-wi4-tool-body-status-rows-plan-1-9c41d2f7 to agent_e3c24c5b-e978-4d7b-a494-43fd042f0fda
- accepted #audit-fp2-flux-ai-m2-wi4-tool-body-status-rows-plan-1-9c41d2f7: 实现独立复验绿含一轮变异往返；accept 条件=ledger pass 行格式修正（finding 1，已改裸 key+备注续行）与 37→31 测试计数勘误（finding 2，已改）
  - Major 3/4 等 Minor 已按建议回写 design.md §6（measured-slot 两处限制）与 §3（shared-frame supersedes 已在）

## Deferred But Adjudicated

### model-retry 状态行

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: flux 引擎无 retry 词汇（`MessageEnginePlugin` 无 retry 钩子，WI1 已裁决 Deferred）；实现需新增引擎事件词表，超出本 plan 的 Non-Goals 且需独立 owner 决策。
- Successor Required: yes（触发器：引擎引入 retry 事件或宿主提供 retry 数据契约）

### ContextForm 宿主 schema 化 / compaction·command·unknown 专用渲染

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: `BubbleContentRendererProps` 无 render handle，宿主 schema 化不可行；三类 part 已有 JSON 兜底渲染，专用形态收益低于改造成本。
- Successor Required: yes（触发器：宿主需要自定义 context form 或专用卡形态）
