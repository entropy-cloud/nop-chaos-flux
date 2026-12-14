---
status: active
mission: deepseek-harness-replica
work-item: M1-WI2
verify: [typecheck, build, lint, test]
---

# deepseek-harness-replica-m1-wi2-tool-windows-plan 嵌入式工具窗口与全消息类型

> Source: `docs/backlog/deepseek-harness-replica-roadmap.md` M1-WI2
> Related: `docs/components/deepseek-harness-replica/design.md`（§2.1 消息类型、§2.2 嵌入式窗口、§3 转换规则 3/4/5/8）

## Current Baseline

- WI1 已交付：`deepseek-harness-console` 三栏骨架 + 静态 user/assistant/reasoning 消息（`page-schemas/deepseek-harness-console.json`、`deepseek-replica.css`、10 项单测全绿、schema strict compile 零 diagnostics）。
- `flux-renderers-ai` 已绑定 `ai-tool-call`（`p0/p1-renderer-bindings.ts`）；`collapse`/`tabs`/`badge`/`progress` 可用；message engine（`packages/flux-renderers-ai/src/engine`）支持增量消息事件。
- 缺口：harness 的 tool-row 三态（preparing→start→result）、六类工具展开体（terminal/diff/read/search/web/code）、model-retry/turn-error/inherited-history/steering/context/command 行、回合折叠与 usage pills 均未落页面。

## Goals

- 页面消息区升级为全消息类型 + 全工具行形态的静态/伪流式渲染：每类 node 一行实例（mock 数据驱动），工具行可展开/收起并呈现 preparing/running/ok/error 四种状态样式（`data-state` 属性 + `--dsh-repl-*` token）。
- 六类展开体以 mock 内容呈现：终端输出+ExitCodeBadge、diff 着色行+N/−N 统计摘要、带行号文件读取、搜索匹配行、web 摘录、代码高亮块。
- 回合折叠演示：完成 turn 的 reasoning+tool 行折叠进 process disclosure，可 re-reveal；turn usage pills（token/耗时）静态呈现。

## Non-Goals

- composer 提交三分支/本地回显/HITL 接管（→ M1-WI3）；真实流式后端；右栏真实终端功能；visual e2e（→ M1-WI4）。

## Task Route

- Type: `implementation-only change`
- Owner Docs: `docs/components/deepseek-harness-replica/design.md`
- Skill Selection Basis: none

## Infrastructure And Config Prereqs

- No infra prereqs beyond existing baseline。

## Phase 1 — 工具行形态与六类展开体

Targets: `apps/playground/src/complex-pages/page-schemas/deepseek-harness-console.json`, `apps/playground/src/complex-pages/page-data-deepseek.ts`（新建，沿 `page-data-mes.ts` 先例分页拆出——page-data.ts 已 546 行接近 oversized 门槛）, `apps/playground/src/complex-pages/page-data.ts`, `apps/playground/src/complex-pages/deepseek-replica.css`
Skill: none

- [x] Add: tool-row 渲染形态（折叠摘要 = 工具名 + 状态点；展开体 = 六类之一）。状态映射：复用 `ai-tool-call` 原生 `running|success|failed|cancelled`（`data-tool-status` 钩子）；harness 的 preparing 态原生无对应，用 P2-5 `disabled` 门禁（toggle 禁用，契约测试 `p2-5-disabled-contract.test.tsx` 已有）+ 页面 CSS 呈现"不可展开"，error+退出码徽标 = `failed` + 页面 CSS。ok/error/running 以 mock 实例各呈现至少一条，状态样式走 `--dsh-repl-*` token；不足处以页面级 mock 组件承载（renderer 缺口登记为 Deferred 候选，不在本 plan 新建 renderer 包）。
- [x] Add: 六类展开体内容，按既有组件复用面落地：diff 用 `flux-renderers-content` 的 `diff-view` 渲染器（split/unified、行号、逐文件、N/−N 摘要自带）；code 高亮用 `markdown` 渲染器代码高亮路径（`markdown-code-highlight.tsx`）或 `json-view`；terminal/read/search/web 四类无专用渲染器，用页面级静态内容 + `deepseek-replica.css` token（terminal 块含 ExitCodeBadge 徽标）。
- [x] Proof: 单测覆盖六类展开体渲染与四状态（preparing 不可点击展开、error 显示退出码徽标）。

Exit Criteria:

- [x] 六类工具行在页面上可见且状态/摘要/展开体与 design.md §2.2 表一致。
- [x] No owner-doc update required。
- [x] No log entry required。

## Phase 2 — 全消息类型行与回合折叠

Targets: 同 Phase 1 Targets
Skill: none

- [x] Add: model-retry（倒计时静态呈现）、turn-error/max-tokens（StateDot+错误码 chip）、inherited-history 分隔行、steering 气泡（pending 态标记）、context 折叠行（instructions/notice 两种 form）、command 卡各至少一条 mock 实例。
- [x] Add: 回合折叠：一个完成 turn 的 reasoning+tool 行折叠进 process disclosure，re-reveal 可展开；turn usage pills 静态呈现。
- [x] Proof: 单测覆盖各类型行渲染 + 折叠/re-reveal 交互 + usage pills。

Exit Criteria:

- [x] design.md §2.1 表中 P0–P2 全部 node kind 在页面均有可见实例（P3 compaction/unknown 登记 Deferred）。
- [x] No owner-doc update required。
- [x] No log entry required。

## Phase 3 — 验证与收尾

Targets: `apps/playground/src/complex-pages/__tests__/`
Skill: none

- [x] Proof: 新增/更新单测全绿（含 `page-schemas-validation.test.ts` 零 diagnostics）；测试文件 <500 行。
- [x] Proof: `pnpm typecheck` / `pnpm build` / `pnpm lint` 全绿；`pnpm check` 无新增红。
- [x] Follow-up: M1-WI3 接手 composer 操作面与 HITL（promotion trigger: 本 plan closure 后 roadmap 取下一个 todo；后继归属见 roadmap M1-WI3）——已登记 roadmap M1-WI3（todo）。

Exit Criteria:

- [x] 验证命令实测 exit 0 并记录 `## Verification`。
- [x] No owner-doc update required（若新增 renderer 缺口裁决，回写 design.md §4 映射表）。
- [x] `docs/logs/` updated（closure 汇总条目）。

## Draft Review Record

- dispatch review #review-fp1-deepseek-harness-replica-m1-wi2-tool-windows-plan-1-4d8e1f02 to agent_aee66681-3e73-44ea-8be4-ae1ce7a120e7
- 2026-12-13：iteration 1，共识 pass #review-fp1-deepseek-harness-replica-m1-wi2-tool-windows-plan-1-4d8e1f02
  - 评审结论：无 blocking；3 条 should-fix 已回写（状态词表映射 preparing→disabled 门禁、diff-view/markdown-code-highlight/json-view 复用面点名、page-data 分页拆出先例）。评审者实测基线绿（74 files / 695 tests passed）。

## Verification

- pass typecheck wi2-mv-20261213 exit=0
- pass build wi2-mv-20261213 exit=0
- pass lint wi2-mv-20261213 exit=0
- pass test wi2-mv-20261213 exit=0
- targeted vitest（deepseek-harness-tool-rows / deepseek-harness-console / page-schemas-validation / page-data）wi2-mv-20261213 exit=0（91/91 tests，4 files）
- `pnpm check` wi2-mv-20261213 exit=0（oversized 10 文件均为已登记豁免，无新增红）

## Execution

- Executor: wi2-executor-20261213

## Closure

- dispatch audit #audit-fp1-deepseek-harness-replica-m1-wi2-tool-windows-plan-1-a3f7c2d1 to agent_63c65ff3-1ef9-4e68-947f-0f301264f51a
- accepted #audit-fp1-deepseek-harness-replica-m1-wi2-tool-windows-plan-1-a3f7c2d1: 全部 phase/exit 独立复验（独立复跑 90/90 + 5/5 绿、design.md §2.1 P0–P2 全覆盖、ledger PASS、Deferred 分类正确），仅 minor 报告级备注（diff 摘要测试计数 14→实际 18、entries.ts 归属备注），无 blocker/major

## Deferred But Adjudicated

- design.md §2.1 P3 `compaction` 检查点卡与 `unknown` JsonBlock 兜底未落页面实例 — classification: scope-deferral per plan Exit Criteria（Phase 2 明示 P3 登记 Deferred，非 renderer 能力缺口）；归 M1 后继 WI 视验收需要补。
- ai-tool-call 原生无自定义展开体槽（六类窗口 body 需 collapse/diff-view/markdown 等 sibling 节点承载）— classification: renderer-capability note（现有复用面已满足本 plan 静态复刻，不构成缺口；若 WI3+ 需要单节点内嵌自定义展开体，再走 renderer 缺口裁决流程）。
