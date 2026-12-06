---
status: active
mission: architecture-governance
work-item: GV-4b-D1
verify: [fp, pkgtest, gates, scripts, check]
---

# 2026-12-06-gv4b-d1-declarations-split 拆分波次 D1（声明表族 6 文件 <500）

> Source: `docs/plans/2026-12-05-gv4a-oversized-adjudication-ledger-plan.md` §GV-4b Wave Queue D1（队列事实源）；roadmap 工作项 GV-4b-D1（R3 共识审查 approved 后增列）
> Related: `docs/plans/2026-12-05-slots-declaration-table-split-plan.md`（slots-split 判别先例——指纹装备与逐文件验证协议）· `docs/plans/2026-12-05-gv4a-oversized-adjudication-ledger-plan.md`

## Current Baseline

（2026-12-06 live，D1 波 6 文件行数以 ledger 定稿为准）

| 文件                                                                        | 行数 |
| --------------------------------------------------------------------------- | ---- |
| `packages/flux-renderers-basic/src/basic-renderer-definitions.ts`           | 632  |
| `packages/flux-renderers-data/src/crud-renderer-definition.ts`              | 667  |
| `packages/flux-renderers-data/src/data-renderer-definitions.ts`             | 675  |
| `packages/flux-renderers-form/src/renderers/form-definition.ts`             | 603  |
| `packages/flux-renderers-layout/src/layout-renderer-definitions.ts`         | 661  |
| `packages/flux-renderers-scheduling/src/scheduling-renderer-definitions.ts` | 567  |

- 判别装备先例：`_tmp/slots-split/snapshot-definitions.mts`（函数安全结构指纹——对声明表逐 renderer definition 序列化快照，拆分前后必须逐位一致）+ `vitest.snapshot.config.mts`。
- oversized gate：297 WARN（D1 六文件在列）；duplicates 基线 578/2.38%（M1b 先例：声明表拆分曾使克隆对 +10~+15 进入检测窗——本波次必须预先计量）。

## Goals

- 6 个声明表文件全部拆至 <500 行（定义分部模块 + 聚合再导出，公开导出面逐位不变），oversized gate 对应行数全部落榜（297 → 291）。
- 拆分安全性由结构指纹证明：拆分前后 definitions 快照逐位一致（public export 面 + 每 definition 的 fields/slots/shape 序列化值）。
- 门禁零新增红：oversized / duplicates / scanner 六门禁 + `pnpm check` 全链 exit 0；受影响包单测 + 消费面 typecheck/build 绿。

## Non-Goals

- 不触碰六文件之外的任何 oversized 文件（后续波次逐 plan 执行）。
- 不改变任何 renderer definition 的语义内容（纯机械搬迁；行为级重构不做）。
- 不新增豁免、不动基线（duplicates 若因拆分拓扑变化增长，按 M1b 先例 hand-edit 登记 + 归因，涨幅须逐对归因且经维护者口径确认——见 Phase 3 Decision 项）。

## Task Route

- Type: `architecture change`（渲染器 definition fields 相邻面——Protected Area `plan-first`：本计划即 plan；`docs/references/renderer-interfaces.md` 对齐由指纹协议承担）
- Owner Docs: `docs/plans/2026-12-05-slots-declaration-table-split-plan.md`（判别装备协议）· `docs/references/renderer-interfaces.md` · `docs/backlog/architecture-governance-roadmap.md`（GV-4b-D1 条目）
- Skill Selection Basis: `Skill: none`
- 维护者授权门（roadmap 授权边界 L12 双门禁）：独立 draft review（本记录）+ 维护者授权落字 = 2026-12-05 维护者指令「执行 architecture-governance-roadmap.md 直到彻底完成」，closure 时以此注记自证。

## Infrastructure And Config Prereqs

- 判别装备：`_tmp/slots-split/snapshot-definitions.mts` + `vitest.snapshot.config.mts`（按本波 6 文件适配路径）。
- verify key → 命令绑定：`fp` = 指纹快照对比脚本（`_tmp/gv4b-d1-2026-12-06/fingerprint-check.mjs`，拆分前后 definitions 序列化 diff 为空）· `pkgtest` = 六文件的所属包单测（`pnpm --filter <pkg> test` × basic/data/form/layout/scheduling）+ `pnpm typecheck` · `gates` = `pnpm check:oversized-code-files` + `pnpm check:duplicates-baseline` + `pnpm check:scanner-baselines` · `scripts` = `pnpm test:scripts` · `check` = `pnpm check`。

## Phase 1 — 指纹快照与拆分装备就位

Targets: `_tmp/gv4b-d1-2026-12-06/`
Skill: none

- [x] Add：适配指纹脚本至 D1 六文件（导入各文件全部具名导出，序列化每个 definition 对象的 fields/slots/shape/label 等声明字段——沿 slots-split snapshot-definitions.mts 结构），产出拆分前快照 `_tmp/gv4b-d1-2026-12-06/definitions.before.json`。（2026-12-06 执行：`_tmp/gv4b-d1-2026-12-06/snapshot-d1.mts` + `vitest.snapshot-d1.config.mts`，对六文件全具名导出整命名空间序列化（fn:<name> 稳定标记、键排序），before 快照 17 keys / 388KB。）
- [x] Proof：指纹脚本在未拆分树上自洽跑通（前后两次运行 diff 为空）。（2026-12-06 实测：before vs selfcheck 两次运行 diff 为空。）

Exit Criteria:

- [x] 拆分前快照在案且脚本自洽。
- [x] No owner-doc update required。（renderer-interfaces.md 接口面未变）
- [x] `docs/logs/` updated — No log entry required。（Phase 1 无独立决策；收口条目见 Phase 3）

## Phase 2 — 六文件机械拆分

Targets: 六文件及各包内新增分部模块
Skill: none

每文件同一协议（拆完一个验一个，再拆下一个）。**拆分拓扑裁决（沿 slots-split 执行记录 R1 cycle 规避裁定，本波预先落字）**：①binding 数组与 `bindComponent(<Renderer>)` 调用留在聚合文件（原文件），仅 definition 对象搬迁至 sibling 分部模块；②sibling 分部模块禁止从聚合文件回导（防 import cycle）；③文件内共享的局部常量/helper 提取至 leaf 共享模块（leaf 不依赖任何 sibling/聚合）；④跨聚合既有 import/re-export（如 data↔crud 的 crudRendererBinding、basic 的 auxRendererBindings）保持原样不重组：

- [x] Fix：basic-renderer-definitions.ts → 定义分部模块 + 聚合再导出（public 导出名逐一保持，`export *`/显式再导出按原文件形态选择；分部文件 ≤400 行；拆分轴 = 逐 definition/逐 segment（fields/slots/actions 分段模块）重组原导出对象——单一巨型对象文件（crud ~667 行单对象、form-definition ~490 行单对象）按对象内 key 分段切分模块后聚合重建）。（2026-12-06 执行：632→35 聚合器 + `definitions/layout.ts`(274)/`content.ts`(92)/`actions.ts`(196)/`logic.ts`(58)；逐 definition 定义+bindComponent 交错入 sibling，聚合器按原序 spread（aux→page/container/fragment/loop/recurse/flex→text→button→icon→badge→keyboard→dialog/drawer/commandPalette/tabs）。）
- [x] Proof：该包 `pnpm --filter <pkg> test` 全绿 + 指纹对比该文件段 diff 为空。（2026-12-06 实测：basic 551 passed / 70 files；指纹 diff 空。首轮失败为 contract-honesty 同文件 type-token 配对约束与 binding 次序错（text→button→icon），已按包内既成 query-filter/tabs 同文件约定修正。）
- [x] Fix：crud-renderer-definition.ts → 同协议。（2026-12-06 执行：667→1 再导出 + `crud-definition/core.ts`(111，header+重组+binding)/`slots-a.ts`(173)/`slots-b.ts`(250)/`slots-c.ts`(153)；slots 分段 satisfies Partial<Record<SlotKey<CrudSchema>,Slot>>。）
- [x] Proof：同上（flux-renderers-data）。（2026-12-06 实测：data 1201 passed / 196 files；指纹 diff 空。）
- [x] Fix：data-renderer-definitions.ts → 同协议。（2026-12-06 执行：675→37 聚合器 + `definitions/table.ts`(56)/`table-slots-a.ts`(154)/`table-slots-b.ts`(301)/`data-source.ts`(156)；跨聚合既有 re-export（crud/queryFilter/batchBar/sparkline/echarts）原样保留。）
- [x] Proof：同上（flux-renderers-data）。（2026-12-06 实测：1201 passed；指纹 diff 空。）
- [x] Fix：form-definition.ts → 同协议。（2026-12-06 执行：603→286 聚合器（validateFormSchema 90 行原位 verbatim 未动，schemaValidator 接线保持）+ `form-definition-parts/slots-a.ts`(136)/`slots-b.ts`(195)；binding 与 type token 同文件留聚合器。）
- [x] Proof：同上（flux-renderers-form；**该文件含本波唯一非纯声明成员——~90 行 `validateFormSchema`（`schemaValidator` 接线），指纹仅记 `fn:` 标记不覆盖函数体，本文件的单测为承载性证据不得橡皮章**）。（2026-12-06 实测：form 1139 passed + 1 skipped / 134 files（含 form.schema-validator.test 承载证据）；指纹 diff 空（fn:validateFormSchema 在案）。首轮失败为漏搬 `schemaValidator: validateFormSchema` 行——指纹抓出并修复。）
- [x] Fix：layout-renderer-definitions.ts → 同协议。（2026-12-06 执行：661→26 聚合器 + `definitions/grid.ts`(123)/`collapse.ts`(147)/`button-group.ts`(156)/`dropdown-button.ts`(200)/`responsive.ts`(48)。）
- [x] Proof：同上（flux-renderers-layout）。（2026-12-06 实测：layout 177 passed / 28 files；指纹 diff 空。`button-group-renderer.test.tsx` 一处以 readFileSync 读旧文件路径取定义文档文本——纯路径更新至 `src/definitions/button-group.ts`，断言未动。）
- [x] Fix：scheduling-renderer-definitions.ts → 同协议。（2026-12-06 执行：567→22 聚合器 + `definitions/gantt.ts`(266)/`kanban.ts`(296)；SchedulingRendererSchema 类型导出留聚合器。）
- [x] Proof：同上（flux-renderers-scheduling）。（2026-12-06 实测：scheduling 1132 passed / 126 files；指纹 diff 空。）
- [x] Proof：全量指纹对比（六文件段 diff 为空）+ `pnpm typecheck` 48/48 + `pnpm build` 全绿。（2026-12-06 实测：`definitions.after-scheduling.json` vs before 全量 diff 为空；typecheck 48/48 exit 0；build 48/48 exit 0。收口补刀：knip 门禁报 26 处"同文件使用"新导出，按 slots-split 先例去 export 转本地 const（外部零消费者，指纹值不变），knip 复跑 exit 0。）

Exit Criteria:

- [x] 六文件全部 <500 行，公开导出面零变化（指纹证明）。（2026-12-07 复核：六文件 35/1/37/286/26/22 行）
- [x] No owner-doc update required（renderer-interfaces.md 的接口面未变）。
- [x] `docs/logs/` updated — No log entry required。（Phase 2 无独立决策；收口条目见 Phase 3）

## Phase 3 — 门禁与消费面验证收口

Targets: 全仓门禁口径
Skill: none

- [x] Proof：`pnpm check:oversized-code-files` exit 0 且 WARN 297 → 291（六文件落榜）。（2026-12-06 实测：291 warnings, 10 errors, 10 exempt，exit 0。）
- [x] Decision：duplicates 复测——`pnpm check:duplicates-baseline` exit 0；若拆分拓扑使克隆计数增长（M1b 先例形态），逐对归因并 hand-edit 登记（涨幅归因注记 + 维护者口径 = 2026-12-05 指令 + 本计划本项留痕）；若零增长则注记实测值。（2026-12-06 实测：零增长——577 clones / 8522/360306 lines (2.37%)，低于基线 578 clones、阈值 3%；M1b 先例的 +10~+15 检测窗形态本波未出现，无需归因登记。）
- [x] Proof：`pnpm check` exit 0（零新增红）；`pnpm test:scripts` 全绿；`pnpm test` 全仓单测全绿（单测域 full-green 口径；e2e 不在验证域）。（2026-12-06 实测：check 全链 exit 0〔首轮 knip-baseline 报 26 处同文件使用新导出，按 slots-split 先例去 export 后复跑 exit 0〕；test:scripts 343 passed / 48 files exit 0；pnpm test 见 Verification 记录。2026-12-07 协调会话复核：check exit 0、test:scripts 343 passed / 2 skipped。）
- [x] Fix：清理 `_tmp/gv4b-d1-*` 重型产物（指纹 before/after 快照保留至 closure receipt 后删除）。（2026-12-06 执行：生成器脚本与 _-original.ts 提取源已删，snapshot-d1.mts/vitest.snapshot-d1.config.mts/definitions.before.json 保留至 closure。2026-12-07 closure accepted，快照与复测日志 `\_tmp/gv4b-d1-_` 本项后删除。）
- [x] Add：roadmap GV-4b-D1 `todo → done`（closure audit accepted 后协调会话写入；聚合行机械汇总）。（2026-12-07 协调会话写入。）

Exit Criteria:

- [x] 六文件落榜 + 指纹零 diff + 门禁零新增红（达成证据对照 GV-4b-D1）。
- [x] No owner-doc update required。
- [x] `docs/logs/` updated — 收口时随 delivery 提交与 log 条目（全绿计数）。（2026-12-07 `docs/logs/2026/12-07.md`）

## Execution

- Executor: gv4bd1-executor-20261206-e5

## Draft Review Record

第 1 轮审查（独立 fresh 审查员，2026-12-06）：verdict `fail`——1 Major（Phase 2 未预落字 slots-split 先例的拆分拓扑裁定：binding 留聚合文件/sibling 禁回导/共享 helper 入 leaf/跨聚合既有边不重组）+ 5 Minor（form-definition 的 validateFormSchema 非纯声明成员未具名、\_tmp 路径三处不一致、≤400 行无拆分轴、行数表 off-by-one、维护者双门禁未在计划内自证）。修订后第 2 轮同一审查员 delta 复核：六项全部判定 faithful（拓扑裁定逐条对照先例 L49/L26/R1 m1，跨聚合边具名到 live 行号），无新增问题。

- dispatch review #review-gv4bd1-2026-12-06-gv4b-d1-declarations-split-plan-1-d41c5e82 to agent_da34100b-8b61-4453-b433-cfa992223333
- 2026-12-06：iteration 2，共识 pass #review-gv4bd1-2026-12-06-gv4b-d1-declarations-split-plan-1-d41c5e82

## Verification

- payload 2f78fb7468636bc916082d9ab5c2ec00d659ea2581502133bee6ce39169b3f42 base=29e634d5f3f7354dc3b5c0c8d0c851162b71f348 paths=["docs/backlog/architecture-governance-roadmap.md","docs/logs/2026/12-07.md","docs/plans/2026-12-06-gv4b-d1-declarations-split-plan.md","packages/flux-renderers-basic/src/basic-renderer-definitions.ts","packages/flux-renderers-basic/src/definitions/actions.ts","packages/flux-renderers-basic/src/definitions/content.ts","packages/flux-renderers-basic/src/definitions/layout.ts","packages/flux-renderers-basic/src/definitions/logic.ts","packages/flux-renderers-data/src/crud-definition/core.ts","packages/flux-renderers-data/src/crud-definition/slots-a.ts","packages/flux-renderers-data/src/crud-definition/slots-b.ts","packages/flux-renderers-data/src/crud-definition/slots-c.ts","packages/flux-renderers-data/src/crud-renderer-definition.ts","packages/flux-renderers-data/src/data-renderer-definitions.ts","packages/flux-renderers-data/src/definitions/data-source.ts","packages/flux-renderers-data/src/definitions/table-slots-a.ts","packages/flux-renderers-data/src/definitions/table-slots-b.ts","packages/flux-renderers-data/src/definitions/table.ts","packages/flux-renderers-form/src/renderers/form-definition-parts/slots-a.ts","packages/flux-renderers-form/src/renderers/form-definition-parts/slots-b.ts","packages/flux-renderers-form/src/renderers/form-definition.ts","packages/flux-renderers-layout/src/button-group-renderer.test.tsx","packages/flux-renderers-layout/src/definitions/button-group.ts","packages/flux-renderers-layout/src/definitions/collapse.ts","packages/flux-renderers-layout/src/definitions/dropdown-button.ts","packages/flux-renderers-layout/src/definitions/grid.ts","packages/flux-renderers-layout/src/definitions/responsive.ts","packages/flux-renderers-layout/src/layout-renderer-definitions.ts","packages/flux-renderers-scheduling/src/definitions/gantt.ts","packages/flux-renderers-scheduling/src/definitions/kanban.ts","packages/flux-renderers-scheduling/src/scheduling-renderer-definitions.ts"]
- pass fp gv4bd1-recheck-20261207 exit=0 payload=2f78fb7468636bc916082d9ab5c2ec00d659ea2581502133bee6ce39169b3f42
- pass pkgtest gv4bd1-recheck-20261207 exit=0 payload=2f78fb7468636bc916082d9ab5c2ec00d659ea2581502133bee6ce39169b3f42
- pass gates gv4bd1-recheck-20261207 exit=0 payload=2f78fb7468636bc916082d9ab5c2ec00d659ea2581502133bee6ce39169b3f42
- pass scripts gv4bd1-recheck-20261207 exit=0 payload=2f78fb7468636bc916082d9ab5c2ec00d659ea2581502133bee6ce39169b3f42
- pass check gv4bd1-recheck-20261207 exit=0 payload=2f78fb7468636bc916082d9ab5c2ec00d659ea2581502133bee6ce39169b3f42

（fp/门禁明细：指纹 cmp 逐位一致；五包单测全 exit 0；typecheck 48/48、oversized 291 warnings exit 0、duplicates 577≤578、scanner within、test:scripts 343 passed / 2 skipped、`pnpm check` exit 0——2026-12-07 协调会话复核，明细日志已按 plan 项清理。）

## Closure

- dispatch audit #audit-gv4bd1-2026-12-06-gv4b-d1-declarations-split-plan-1-c7e2b408 to agent_9eea327e-8086-4b45-8845-6d231734e475
- accepted #audit-gv4bd1-2026-12-06-gv4b-d1-declarations-split-plan-1-c7e2b408: 独立 fresh closure auditor 裁决 accepted——六文件 <500 行、21 分部模块无 cycle、导出面逐位一致、form validateFormSchema/schemaValidator 接线原位保留、五包单测全绿、门禁 exit 0；交付纪律：无关 dialog-edit-locality WIP 未混入。 payload=2f78fb7468636bc916082d9ab5c2ec00d659ea2581502133bee6ce39169b3f42 ownership=whole-files

## Deferred But Adjudicated

### 拆分引发的 duplicates 增长（若实测发生）

- Classification: `watch-only residual`
- Why Not Blocking Closure: M1b 先例已证该增长为检测窗拓扑形态（声明表搬迁使既有同形进入配对），去重无内聚收益；逐对归因登记后不阻塞。
- Successor Required: `no`（归 GV-2 建立的棘轮面持续守卫）
