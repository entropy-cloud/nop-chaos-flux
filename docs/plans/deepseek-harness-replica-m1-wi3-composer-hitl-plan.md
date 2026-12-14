---
status: active
mission: deepseek-harness-replica
work-item: M1-WI3
verify: [typecheck, build, lint, test]
---

# deepseek-harness-replica-m1-wi3-composer-hitl-plan Composer 操作面与 HITL 交互

> Source: `docs/backlog/deepseek-harness-replica-roadmap.md` M1-WI3
> Related: `docs/components/deepseek-harness-replica/design.md`（§2.3 按钮、§3 转换规则 1/2/5/9）

## Current Baseline

- WI1/WI2 已交付：三栏骨架、全消息类型行、四状态工具行、六类展开体、回合折叠（`page-schemas/deepseek-harness-console.json` + `page-data-deepseek.ts` + 24 项页面单测，全量验证链 exit 0）。
- WI1 页面已有 `ai-sender`（静态 composer 形态）。`ai-sender` 原生支持 send↔stop 切换（`loading` prop，`ai-sender.tsx:169-196`）；页面无 `ai-chat` 子树时 `useAiChatContext()` 返回 null（`ai-chat-context.tsx:127-129`），`ai-sender` 提交走 schema `onSubmit`，页面级 mock 可行。消息流当前是静态节点绑定（非数据驱动列表）；`loop` 渲染器（`flux-renderers-basic/src/loop.tsx`）可承载数据驱动行。HITL 审批的既有形态是 `ai-tool-call` pending-approval footer（`onApproval: approve|reject`、focus trap、Esc 处理，`ai-tool-call.tsx:24-156`；schema `onApproval` 见 `schemas.ts:301-315`）。
- 缺口：composer 操作面（多态主按钮、模型选择、计划开关、命令菜单、附件、ContextMeter）与审批/问询接管交互未在页面组装。

## Goals

- composer 区升级为 harness §2.3 全控件。主按钮四态映射：idle=Send 与 running+empty=Stop 由 `ai-sender` 原生 `loading` 绑定切换；running+draft=Send(steer) 与 recoverable=Continue 为页面级兄弟覆盖（不得强塞 `ai-sender` 单组件）。`ai-sender` 无 model-select/plan-toggle/attachment/meter 钩子（唯一扩展点是 `senderExtensions` 富文本），这些控件全部为兄弟组合：模型选择/计划开关用 `@nop-chaos/ui` `Select`/`Switch`+`Tooltip`，命令菜单用 `ai-prompts`，附件入口用 `ai-attachments`（standalone 可用，`ai-attachments.tsx:42-44`），ContextMeter 用 `Progress`。
- 提交三分支可交互演示（页面内 mock 状态机 + schema action）：把回显路径改为**数据驱动**——composer 回显消息走 `loop` 渲染器绑定的消息数组，发送动作 `setValue` 追加数组元素（静态节点保持不动，仅回显路径循环化）；空闲发送 → user 气泡回显；运行中发送 → steering pending 气泡；Stop → assistant "stopped" 标记 + INTERRUPTED 行；Continue 重置为可发送。明确假设：页面不处于 `ai-chat` 子树（`useAiChatContext()` 为 null），提交全部由页面 action mock 承接。
- HITL 接管：审批卡（Allow/Reject/记住选择 checkbox，Enter=Allow/Esc=Reject）与问询卡（选项回复）在触发后替换 composer 区，应答后恢复；`requestKey` 变化重置卡片。
- 错误面：composer 上方 Toast 态（mock 触发一次）。

## Non-Goals

- 真实 LLM/流式引擎接入（发送后消息追加由 mock action 完成）；右栏真实功能；visual e2e（→ M1-WI4）；Lexical 富编辑器。

## Task Route

- Type: `implementation-only change`
- Owner Docs: `docs/components/deepseek-harness-replica/design.md`
- Skill Selection Basis: none

## Infrastructure And Config Prereqs

- No infra prereqs beyond existing baseline。

## Phase 1 — Composer 控件面与提交三分支

Targets: `apps/playground/src/complex-pages/page-schemas/deepseek-harness-console.json`, `apps/playground/src/complex-pages/page-data-deepseek.ts`, `apps/playground/src/complex-pages/deepseek-replica.css`
Skill: none

- [x] Add: composer 全控件（多态主按钮、模型选择、计划开关、命令菜单、附件入口、ContextMeter），优先复用 `ai-sender`/`ai-prompts`/`ai-attachments` + `@nop-chaos/ui`（Select/Toggle/Tooltip）；页面状态机用 schema `state` + 本地 action（mock），不新建 renderer 包。
- [x] Add: 提交三分支交互（Send 回显 user 气泡 / steering pending / Stop→stopped+INTERRUPTED / Continue 复位），遵循 design.md §3 规则 1/2。
- [x] Proof: 单测覆盖三分支路径与按钮多态切换（含 running 态 Stop、recoverable 态 Continue）。

Exit Criteria:

- [x] design.md §3 规则 1/2/6（Stop 分支）可达且行为一致。
- [x] No owner-doc update required。
- [x] No log entry required。

## Phase 2 — HITL 接管与错误面

Targets: 同 Phase 1 Targets
Skill: none

- [x] Add: 审批/问询接管形态，复用 `ai-tool-call` pending-approval footer（`onApproval approve|reject`，schema `onApproval` 派发；注意原生 Esc 仅关闭 focus trap 恢复焦点，**不派发 reject**——Esc=Reject 须页面级 keymap 实现）——**`ai-feedback` 不是 HITL 组件**（仅消息页脚 copy/refresh/like/dislike 动作条），禁止误用；"记住选择" checkbox 与 Enter=Allow 键位为页面级组合（`Checkbox` + keymap），answered 后 aria-busy→恢复 composer；问询卡（选项回复）用 `Card`+`RadioGroup` 组合；`requestKey` 变化重置卡片以页面状态表达。接管=条件渲染替换 composer 区（该生命周期为本 plan 新建页面级工作，无现成渲染器形态）。
- [x] Add: composer 上方 Toast 错误面 mock 触发一次（`@nop-chaos/ui` Toaster）。
- [x] Proof: 单测覆盖审批 allow/reject/remember、问询回复、接管→恢复生命周期、`requestKey` 重置。

Exit Criteria:

- [x] design.md §3 规则 5/9 可达且行为一致。
- [x] No owner-doc update required。
- [x] No log entry required。

## Phase 3 — 验证与收尾

Targets: `apps/playground/src/complex-pages/__tests__/`
Skill: none

- [x] Proof: 新增/更新单测全绿（含 `page-schemas-validation.test.ts` 零 diagnostics）；测试文件 <500 行（新文件 404 行）。
- [x] Proof: `pnpm typecheck` / `pnpm build` / `pnpm lint` 全绿；`pnpm check` 无新增红（exit 0）。
- [x] Follow-up: M1-WI4 独立界面验收任务（promotion trigger: 本 plan closure 后 roadmap 取最后一个 todo；后继归属见 roadmap M1-WI4）。（note: roadmap M1-WI4 registration 已存在，2026-12-13；executor wi3-executor-20261213）

Exit Criteria:

- [x] 验证命令实测 exit 0 并记录 `## Verification`。
- [x] No owner-doc update required（`ai-sender` 兄弟控件组合、`ai-feedback` 不用于 HITL 与按钮 aria-busy 缺口以 Deferred 裁决记录于本 plan，design.md §4 映射行已由 review 回写、无需再改）。
- [x] `docs/logs/` updated（execution 条目追加于 `docs/logs/2026/12-13.md`）。

## Draft Review Record

- dispatch review #review-fp1-deepseek-harness-replica-m1-wi3-composer-hitl-plan-1-6a3b90fe to agent_b8856faf-4176-4e8b-b721-9b9af4ee07b2
- dispatch review #review-fp1-deepseek-harness-replica-m1-wi3-composer-hitl-plan-2-c5e27d41 to agent_e130d83a-b80e-474b-adcd-52e4c8c25741
- 2026-12-13：iteration 1，共识 reject #review-fp1-deepseek-harness-replica-m1-wi3-composer-hitl-plan-1-6a3b90fe
- 2026-12-13：iteration 2，共识 pass #review-fp1-deepseek-harness-replica-m1-wi3-composer-hitl-plan-2-c5e27d41
  - 评审结论：iteration-1 两 blocking 实质消解（源码级核实）；2 条 textual should-fix 已回写（Esc 原生仅关 focus trap 不派发 reject、design.md §4 HITL 映射行同步修正）；其余 regression ok。
  - 评审结论：2 blocking（`ai-feedback` 非 HITL 组件误用；静态消息流无回显追加机制未声明）+ 3 should-fix（ai-hitl-demo 先例表述失实、四态按钮映射需区分原生 loading 与页面覆盖、Switch 习语），已全部回写；@nop-chaos/ui 导出面、测试范式、size 门槛核实 ok（评审者实测基线 75 files / 713 tests 绿）。

## Verification

- pass targeted-vitest wi3-mv-20261213 exit=0
  - 备注：5 files / 107 tests（composer-hitl 13 + console 6 + tool-rows 18 + console-css 4 + page-schemas-validation 66）
- pass typecheck wi3-mv-20261213 exit=0
- pass build wi3-mv-20261213 exit=0
- pass lint wi3-mv-20261213 exit=0
- pass test wi3-mv-20261213 exit=0
  - 备注：turbo 91/91 tasks；playground 76 files / 726 tests 全绿
- pass check wi3-mv-20261213 exit=0

## Execution

- Executor: wi3-executor-20261213

## Closure

- dispatch audit #audit-fp1-deepseek-harness-replica-m1-wi3-composer-hitl-plan-1-7c4e91b3 to agent_f808c02f-6f71-4eec-a314-fc0e8ea4bced
- accepted #audit-fp1-deepseek-harness-replica-m1-wi3-composer-hitl-plan-1-7c4e91b3: 独立复跑 85/85 绿（含 13 项 composer/HITL 覆盖点），§3 规则 1/2/5/9 schema+行为双核实；App.tsx testid wrapper 判定为已披露的最小接线（非 scope 违规）、sanitize:false 为纯静态可信内容；accepted with minors（§3 规则号引用漂移；async action-chain 沉淀 lesson 32）

## Deferred But Adjudicated

- `ai-sender` 无 model-select / plan-toggle / attachments / context-meter 槽位（唯一扩展点 `senderExtensions` 富文本）→ composer 控件全部为页面级兄弟组合（`select`/`switch`+tooltip 按钮/`ai-attachments`/`progress`）。分类：renderer-capability-gap，按设计兄弟组合裁决，无渲染器改动。
- `ai-feedback` 非 HITL 组件（消息页脚动作条）→ 未使用；HITL 走 `ai-tool-call` pending-approval footer + 页面级 keymap/Checkbox。分类：misuse-guard，已按 review 裁决执行。
- flux `button` 渲染器不把 `loading` 透传为 ui Button 的 `aria-busy`（仅自绘 spinner + `effectiveDisabled`）→ answered 态 aria-busy 条改用 `html` 渲染器静态受信内容（`sanitize: false`，纯静态字符串、无用户数据）。分类：renderer-a11y-gap，若后续要收敛应给 flux button 补 aria-busy 透传（渲染器改动，非本 plan 范围）。
- 非 button 节点无 schema 级 tooltip 槽位 → 计划开关的键位提示用相邻 icon button 的 `tooltip` 承载（`dsh-plan-toggle-tip`）。分类：renderer-capability-gap。
- jsdom 下 DOMPurify `isSupported=false` 走 fail-closed 全剥标签 → `html` 受信路径是本页 aria-busy 的唯一可行通道（与上一条同因）。分类：test-env-note。
