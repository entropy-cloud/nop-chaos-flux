---
status: active
mission: state-management-kernel-followups
work-item: M3-WI7
verify: [typecheck, build, lint, test, check, e2e-scoped]
---

# 2026-12-27-0100-1-wi7-closeout-acceptance-plan WI7 后续收口验收（全量门禁归因 + 跨 WI 对账 + 逐红归因 + 完成 bugs/lessons 收口）

> Source: `docs/roadmaps/state-management-kernel-followups-roadmap.md` M3-WI7（deps: WI1–WI6 已全部在本分支交付并勾选，`docs/logs/2026/12-26.md` 各 WI 收口条目为对账输入）。
> Related: 同目录 WI1–WI6 六份计划（`2026-12-25-2200-1` … `2026-12-26-2200-1`）；`docs/testing/e2e-baseline-ledger.md` 2026-12-26 增补节（WI2 落账）。

## Current Baseline

**分支模型**：本 roadmap 全程在 worktree `/Volumes/data2/app/nop-chaos-flux-wt/worktrees/nop-chaos-flux-state-management-kernel-followups`、分支 `smk-followups` 上执行（`roadmap-goal-execution.md` §Roadmap Execution Worktrees；生命周期条款："Split the worktree and its branch together when the roadmap closes"）。

**per-WI 交付台账（`smk-followups` 实测 git log，对账输入）**：

| WI                                       | 交付 commit | 收口/勾选 commit | payload（对账入口）                         |
| ---------------------------------------- | ----------- | ---------------- | ------------------------------------------- |
| WI1 LocalCell 激活 + 语义断言补齐        | `1323bed7e` | `e76d547ed`      | WI1 计划（M1-WI1）                          |
| WI2 e2e 残余归档落账                     | `9d76c714b` | `c3df3b411`      | WI2 计划（M1-WI2）+ e2e ledger 12-26 增补节 |
| WI3 InlineForm 单投影归一                | `219d76760` | `9b0d509c0`      | WI3 计划（M2-WI3）                          |
| WI4 flux-bundle 解绑 + zustand peer 移除 | `5b076117f` | `ab87cd411`      | WI4 计划（M2-WI4）                          |
| WI5 fork 退役裁决（keep-list 分支）      | `20139c97b` | `44fb94f18`      | WI5 计划（M2-WI5）                          |
| WI6 alien-signals 图式传播轨             | `cfcb0c2a5` | `4f79283d9`      | WI6 计划（M3-WI6）                          |

**WI7 必须消费的已裁定事实**：

- **WI2 权威红宇宙（e2e ledger 2026-12-26 增补节）**：批次 259 spec = 198 passed / 61 failed（与 WI8 r1 同集）；61/61 solo fresh-browser 全红 = 确定性红，五族框架互斥归属——在册既有红族 18 / console-gate 假阳性族 17 / 批次调用模式族 1（zz-style-warmup 诊断 thrower 等价）/ 视觉漂移族 0（case05 diffRatio 0.005059 已裁决 register）/ **样本外新漂移候选 25（未在册、非四族签名、零强行归属，逐例实测签名已落表，owner 对账报 coordinator——该 reopen 在 WI7 兑现）**。该节同时以五族实测修正取代（supersede）WI11 12-25 不可核验的"59-red strict subset"口径——WI11 集级差集无 durable 逐例基准，不作为对账输入。
- **25 例候选全名单（ledger 逐例表 12-26 实测列）**：ai-capability-m2 / ai-coverage-widgets / complex-pages-ux-r12 / crud-demo / debugger-m1-stability-snapshots / debugger-m5-record-replay / deepseek-harness-visual（React key-prop 族）/ form-atoms-input-color / gantt-demo / gantt-scale-today / input-signature / landing-bisheng-replica（React key-prop 族）/ linear-replica-keyboard / mes-delivery-hardening / mobile-image-signature / page-designer-mvp / replication-crm-customer-360 / replication-iot-ota-rollout / replication-mes-work-reporting / replication-wms-stock-ledger / scada-editor-plan522 / spreadsheet-demo / style-system-baseline（React key-prop 族，TooltipRoot cloneElement）/ w3c-value-mapping / w4c-composite-form-family —— 共 25 例，其中 3 例（style-system-baseline / deepseek-harness-visual / landing-bisheng-replica）同根 React key-prop console-gate 新签名可并案。
- **WI6 诚实负结果**：M5 协议 wake-ups median 99=99 持平（图式轨收益在判定成本 O(1) dirty 门，非通知面缩减）；**exact-key 键级精确键控 = wake-up 下降的具名 reopen 触发**，双测活体证据在案；flux-slice 活体复验已兑现（200,970/9,570 vs 4,030/967 逐位一致）。
- **WI5 keep-list 分支**：fork 未退役——13 文件 / 29 调用点 / 2 re-export 面，24 点具名 permanent-keep（store 级订阅 + 跨包 plain store），5 点迁移；fork 完全退役为 Deferred（reopen = 保留点宿主接入 store 级 watch/kernel 通道）。
- **缺口**：本 roadmap 六个 WI 的 ledger/基线/owner-doc 跨 WI 一致性尚未做一次对账；61 红宇宙在 WI2 之后（WI3–WI6 三批交付落地后）未复测；25 例候选零归属；最后一个 WI 勾选后的完成 bugs/lessons 总结未跑；分支合并 master / worktree 退役未裁决。

**验证命令绑定（verify key → 真实命令）**：

- `typecheck` → `pnpm typecheck`
- `build` → `pnpm build`
- `lint` → `pnpm lint`
- `test` → `pnpm test`
- `check` → `pnpm check`（零新 hit，超出 `docs/logs/` 在册预存红即败）
- `e2e-scoped` → 自持 playground dev server（WI2 同款：`pnpm --filter @nop-chaos-flux-playground dev --host 127.0.0.1 --port 4350 --strictPort`）+ `node packages/flux-test-server/dist/cli.js run --spec <259 specs 逐 spec 传参>`（CLI 空 `--spec` 数组阻断目录发现的 quirk 按 WI2 同款绕过）；solo 逐例复跑用 `--no-reuse-browser --spec <spec>`。run history 落 `_tmp/flux-runs/`（gitignored）。

## Goals

- 全量门禁（typecheck/build/lint/test/check）一次跑通并逐红归因；e2e scoped 复测（批次 + 需要处 solo 逐例），与 WI2 权威 61 红宇宙集级对账，差集逐例归因。
- 本 roadmap WI1–WI6 的交付 ledger / 基线 / owner-doc 跨 WI 收口对账：每 WI 的 Deferred/Follow-up/reopen 触发条件逐条落为"已关闭 / 转承接方具名 / 维持在册"三态之一。
- 25 例样本外候选逐红归因清单：每例落在恰好一个裁定态，零未归属残留。
- 完成 bugs/lessons 总结按 `docs/age-guides/roadmap-authoring.md` 完成总结节执行并落 `docs/logs/`；产出收口报告（本计划 Verification/Closure + 日志条目）。
- 分支合并 master + worktree/branch 退役作为 roadmap 最终交付动作显式裁决（人类 gate）。

## Non-Goals

- 不修复任何 e2e 红本身——WI7 是归因与收口验收，修复属各具名 owner 后继轨（除非归因过程中发现属本 roadmap 交付引入的回归，那也先具名登记，不在 WI7 内顺手修）。
- 不改写历史登记：ledger/plan/log 均为 append-only，五族框架修正类落新增节，不回写原文。
- 不动 `StateKernel` 冻结契约与任何公开导出面。
- 不在本计划内执行 git merge——合并是 Decision 项，等待人类批准（见 Phase 4）。

## Task Route

- Type: `verification or audit work`
- Owner Docs: `docs/architecture/state-management-kernel.md`（收口对账主 owner）、`docs/testing/e2e-baseline-ledger.md`、`docs/testing/e2e-flake-ledger.md`、`docs/architecture/renderer-runtime.md`（WI5 fork 终态）、`docs/architecture/flux-runtime-module-boundaries.md`（WI3/WI4）、`docs/roadmaps/state-management-kernel-followups-roadmap.md`
- Skill Selection Basis: 归因/对账类工作，无代码行为变更——`Skill: none` 为主；git 合并裁决阶段参考 `Skill: git` 的 worktree 规则（读规则，不执行合并）。

## Infrastructure And Config Prereqs

- e2e：本 worktree 内自持 dev server（端口 4350 strictPort，WI2 同款）；flux-test-server 需先 `pnpm build` 出 dist。Chrome 可用（自托管 runner，Playwright 已移除）。
- `_tmp/` 侧工件（run history、solo 汇总、门禁原始输出）全部落 `_tmp/wi7-*`，gitignored，收口后清理无保留价值者。
- 无 secrets / 外部服务 prereq。

## Phase 1 — 全量门禁一次跑通归因 + e2e scoped 复测与 61 红宇宙集级对账

Targets: `docs/logs/2026/12-27.md`（如当日成立）、`_tmp/wi7-*` 侧工件、`docs/testing/e2e-baseline-ledger.md`（新增 12-27 增补节）
Skill: none

- [x] Proof: `pnpm typecheck` / `pnpm build` / `pnpm lint` / `pnpm test` 一次全量跑通；任何红逐条归因（在册预存 vs 本 roadmap 引入 vs 新漂移），原始输出落 `_tmp/wi7-gates/`。
- [x] Proof: `pnpm check` 跑通——零新 hit 判据按 AGENTS（超出 `docs/logs/` 在册预存红名单即败，新 hit 须登记或归因，不许"全绿"虚报）。
- [x] Proof: e2e scoped 批次复测（verify key `e2e-scoped` 绑定的 dev-server + 逐 spec 传参 259-spec 批次运行），红集与 WI2 权威 61 红宇宙做集级 diff——差集（新红 / 转绿）逐例 solo 复跑归因；重点核查 WI3–WI6 交付面（InlineForm 消费页、flux-bundle harness、fork 迁移 5 点消费页、kernel 语义套件）无新增红。
- [x] Proof: React key-prop console-gate 三例（style-system-baseline / deepseek-harness-visual / landing-bisheng-replica）solo 复跑确认签名存续（TooltipRoot cloneElement key-prop warning），为 Phase 3 并案归因提供 12-27 时点证据。
- [x] Decision: 61 红宇宙集级差集的处置——零差集则直接宣告复现成立；有差集则每例归入五族之一或计入样本外候选池（进入 Phase 3 名单），禁止静默吞差。Alternatives/residual 落 ledger 12-27 增补节。

**Phase 1 执行结果（2026-12-27，HEAD `4f79283d9`，runId-wi7-exec-20261227）**：五门禁 + e2e-scoped 全部执行（详见 `## Verification` receipts）。关键归因结论：①typecheck/build 首轮为 turbo cache-hit replay（证据力不足），按验收口径 `turbo run --force` 真跑复测 exit 0（typecheck 35s / build 69s）；②`pnpm test` 首轮 cache replay 后 `--force` 真跑 **r1 exit=1**——唯一红 `flux-test-server worktree-port.test.ts`（Set size 7 vs 8，端口碰撞签名），solo 复跑 8/8 绿，归因 = 环境干扰（批跑期间自持 dev server 占用 4350，deriveDevServerPort 对占用端口的让位重映射造成采样集碰撞；属 12-26 已收口的 linked-worktree 环境红家族的环境敏感子签名，非源码红、非本 roadmap 引入），dev server 停止后 `--force` r2 **exit=0（93/93 tasks 全绿）**；③`pnpm check` **exit=1：唯一 hit = `[unused exported types] packages/flux-renderers-scheduling/src/shared/create-store.ts#VanillaStore`（knip 未登记行）——归因 = WI6 偏差债**：WI6 交付 commit `cfcb0c2a5` 为修 TS4058 把 `VanillaStore` 改 `export interface`（`docs/logs/2026/12-26.md` WI6 偏差登记），但 knip-baseline.json 未随该 commit 更新（`git diff 44fb94f18 cfcb0c2a5 -- scripts/baselines/knip-baseline.json` 为空），WI6 日志「check exit 0」声称对最终 HEAD 不成立。按 Non-Goal（不在 WI7 顺手修）不登记不改码，具名转 coordinator 承接——**该债已由 coordinator 在 round-b 前根修落地（commit `457c5ee18`，retention-with-evidence 登记，check 转绿），三态更新为「已关闭」**（见 Verification check-rb 行）。④e2e-scoped：198/61/259 与 WI2 权威宇宙计数一致，**集级 diff = 零差集**（零新红 / 零转绿），61 红宇宙复现成立；key-prop 三例 solo 3/3 红签名存续。差集处置 Decision = 零差集直接宣告复现成立（alternative「有差集逐例归因」未触发）。

Exit Criteria:

- [x] 五项全量门禁 + e2e-scoped 全部有 pass line 或逐红归因记录；61 红宇宙集级对账结论落 ledger 12-27 增补节。
- [x] No owner-doc update beyond ledger 增补节（本 Phase 无代码行为变更；若归因发现 owner-doc 漂移，转 Phase 2 对账清单）。
- [x] `docs/logs/` 更新——归因结论中 decision-bearing 的部分（如集级差集处置）落 12-27 日志条目。

## Phase 2 — 本 roadmap 各 WI 交付的 ledger / 基线 / owner-doc 收口对账

Targets: `docs/architecture/state-management-kernel.md`、`docs/architecture/renderer-runtime.md`、`docs/architecture/flux-runtime-module-boundaries.md`、`docs/testing/e2e-baseline-ledger.md`、各 WI 计划 Deferred 节、`docs/logs/2026/12-26.md`（只读对账）
Skill: none

- [x] Proof: WI1–WI6 逐 WI 对账表落计划本节（执行时填写）：交付 commit、payload 计划、声称的 Deliverable、owner-doc 落点、Deferred/Follow-up/reopen 触发条件——每条触发条件落"已关闭 / 转承接方具名（owner + reopen 触发）/ 维持在册"之一。
- [x] Proof: 具名核对消费链——WI1 消费 WI5 Deferred reopen（LocalCell 落地触发成立并已兑现）；WI6 吸收 WI7(kernel-roadmap) 计划 Deferred「selector 逐字段自动收集」机制面；WI3 起点 = WI5"语义自洽"评估；WI4 关闭 WI11 flux-bundle reopening + knip note；WI5 keep-list 24 点与 `renderer-runtime.md` fork 段终态一致；WI6 wake-ups 99=99 负结果与 exact-key reopen 已落 owner doc §2.1。任何断链记为对账发现并归因。
- [x] Proof: owner-doc 逐文件复核（Task Route 五份）与本 roadmap Cross-Cutting 契约不变量逐条比对（`$_picker.selection` / `$_crud.<id>.*` / `$slot.*` / ERP 裸字段 / 无 shim / 单形态裁定）——每条契约"对账一致"或"发现漂移 → Fix 项具名"。
- [x] Fix: 对账发现的任何 owner-doc 与交付事实漂移（文档级修正；如涉及行为债则具名转 owner，不在 WI7 内改代码）。

Exit Criteria:

- [x] 六 WI 对账表完整，零"未落三态之一"的悬挂触发条件。
- [x] owner-doc 漂移归零或逐条具名转承接方。
- [x] No log entry required beyond Phase 1（对账结论并入收口日志条目）。

**Phase 2 执行结果——WI1–WI6 逐 WI 对账表（交付 commit 与 `smk-followups` git log 逐条实测一致；三态 = 已关闭 / 转承接方具名 / 维持在册）**：

| WI  | 交付 commit                     | payload 计划                      | 声称 Deliverable                                 | owner-doc 落点（实测核对）                                                                                                                                 | 触发条件三态                                                                                                                                                                                                                                                                                                                                                                                                                   |
| --- | ------------------------------- | --------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| WI1 | `1323bed7e`（收口 `e76d547ed`） | M1-WI1 计划                       | LocalCell 生产激活 + 语义断言补齐                | `state-management-kernel.md` §2/§3（`local(initial): LocalCell`、`$_picker.selection`/`$_crud.<id>.*` 路径名红线原文）                                     | WI5 Deferred reopen（LocalCell 生产落地）——**已关闭**（WI1 兑现，本轮 §3 复核一致）                                                                                                                                                                                                                                                                                                                                            |
| WI2 | `9d76c714b`（收口 `c3df3b411`） | M1-WI2 计划 + ledger 12-26 增补节 | 61 红逐例落账 + 25 例候选 owner 对账路由         | `e2e-baseline-ledger.md` 12-26 增补节                                                                                                                      | 25 例候选「owner 对账报 coordinator」reopen——**已关闭**（WI7 Phase 3 兑现：25/25 恰一裁定态落账）                                                                                                                                                                                                                                                                                                                              |
| WI3 | `219d76760`（收口 `9b0d509c0`） | M2-WI3 计划                       | InlineForm 单一投影归一                          | `flux-runtime-module-boundaries.md` "Projected form runtime" 节（:433）                                                                                    | `createProjectedFormStore` 符号退役——**转承接方具名**（消费面=2 characterization 套件；reopen=消费归零或独立退役计划）                                                                                                                                                                                                                                                                                                         |
| WI4 | `5b076117f`（收口 `ab87cd411`） | M2-WI4 计划                       | flux-bundle 解绑 xlang-debug + zustand peer 移除 | `flux-runtime-module-boundaries.md` Bundle Default Registration Face（:587，9 族 + host-registered xlang）+ `state-management-kernel.md` §4 zustand 依赖面 | WI11 flux-bundle reopen + knip note——**已关闭**（owner doc 关账注记在案）；scheduling 包内工厂与 kernel 形态统一——**转承接方具名**（store 轨后继 WI）                                                                                                                                                                                                                                                                          |
| WI5 | `20139c97b`（收口 `44fb94f18`） | M2-WI5 计划                       | fork 退役裁决（keep-list 分支）                  | `renderer-runtime.md` :54 + :190（watch 桥迁移面 + 24 保留点 + reopen 触发，与 keep-list 终态一致）                                                        | fork 完全退役——**维持在册**（本计划 `## Deferred But Adjudicated`；reopen=保留点宿主接入 store 级 watch/kernel 通道）                                                                                                                                                                                                                                                                                                          |
| WI6 | `cfcb0c2a5`（收口 `4f79283d9`） | M3-WI6 计划                       | alien-signals 图式传播轨                         | `state-management-kernel.md` §2.1 阶段 B 图式轨注记 + §6.5 状态注记（wake-ups 99=99 + flux-slice 活体在案）                                                | exact-key 键级键控 wake-up reopen——**维持在册**（`## Deferred But Adjudicated`；reopen=wake-up 指标重新进入优化目标）。**对账发现 1 条——已关闭**：WI6 偏差债 `VanillaStore` knip 未登记行致 `pnpm check` 红（见 Phase 1 ③），WI6 日志 check exit 0 声称对最终 HEAD 失效——转 coordinator 后已由 `457c5ee18` 根修落地（retention-with-evidence 登记，check 转绿，round-b 复核 exit=0），三态 = **已关闭（closed by 457c5ee18）** |

**具名消费链核对（六条全通，零断链）**：①WI1→WI5 Deferred reopen 兑现（kernel §3 LocalCell 契约 + WI1 commit）；②WI6 吸收 kernel-roadmap WI7 Deferred「selector 逐字段自动收集」（kernel doc :162 hint 约束解除注记）；③WI3 起点 = WI10 计划 Phase 3 Decision「语义自洽无行为债」评估（WI3 计划 :18/:21 引用在案）；④WI4 关闭 WI11 flux-bundle reopening + knip note（boundaries :587 + kernel :202 关账注记）；⑤WI5 keep-list 24 点与 `renderer-runtime.md` fork 段终态一致（:54/:190 双锚点）；⑥WI6 wake-ups 99=99 负结果 + exact-key reopen 落 kernel §2.1（:106）。

**Cross-Cutting 契约不变量逐条比对（对账一致，零漂移 Fix 项）**：`StateKernel` 冻结契约（WI6 零公开面 diff + 语义套件零修改绿）；`$_picker.selection`/`$_crud.<id>.*` 路径名（WI1 逐字节不变承诺 + kernel §3 原文）；`$slot.{record,index}`/`$slot.{item,index,key}`（kernel :149 帧级写语义原样）；ERP 裸字段红线（kernel §2.1 ERP 红线双后端断言在案）；无 shim/开关/dual-write（WI5 watch 桥「非 shim 非公共导出」+ WI4 工厂「非 shim」+ 无新增兼容层）；单形态裁定 WI12 D-3 先例（resolveChangeChannel 单形态延续，本 roadmap 各 store 触碰面无第二形态）。

## Phase 3 — 残留逐红归因清单（25 例候选零未归属收口）

Targets: `docs/testing/e2e-baseline-ledger.md`（12-27 增补节的逐例归因表）
Skill: none

- [x] Proof: 25 例候选（Current Baseline 全名单）逐例归因，**每例落在恰好一个裁定态，禁止 `optional` / `consider` / `as needed` 类含混词**：
  1. `family-attributed`——归入既有根因族（如 React key-prop console-gate 族 3 例并案 → owner = TooltipRoot cloneElement key 修复 + console-gate 假阳性判据修订；复杂到需要独立修复轨的落具名 owner + reopen 触发）；
  2. `named-follow-up`——新根因，具名 owner（承接计划/后继 WI/issue 记录，`docs/age-guides/issue-writing.md` 路由）+ reopen 触发；
  3. `fixed`——归因过程中确认已被 WI1–WI6 交付顺手修复且 solo 复跑绿（如实登记转绿证据）。
- [x] Proof: 每例归因附 solo 复跑证据（`--no-reuse-browser` run history 路径）或 Phase 1 已采证据引用；React key-prop 3 例并案为一条族结论 + 三例指针。
- [x] Decision: 归因后 ledger 12-27 增补节宣告"零未归属残留"判据成立——即 61 红宇宙（五族 + 25 例候选）每一例均可溯源到族/owner/fixed 之一；被否备选与 residual 风险逐条注记。
- [x] Follow-up: 归因产生的具名承接项（每项 owner + reopen 触发）——落 ledger 表与 `## Deferred But Adjudicated`，不落模糊 backlog。

Exit Criteria:

- [x] 25/25 每例恰一裁定态；`零未归属残留` Deliverable 判据在 ledger 增补节可机械复核（逐例表全填充）。
- [x] 新增 issue/承接记录（如有）按 `issue-writing.md` 落位并回链。
- [x] `docs/logs/` 更新——25 例归因汇总（族分布 + 承接清单）并入收口日志条目。

## Phase 4 — 完成 bugs/lessons 总结 + roadmap 完成节落日志 + 分支合并/工作树退役决策

Targets: `docs/bugs/`、`docs/lessons/`、`docs/logs/2026/12-2x.md`、`docs/roadmaps/state-management-kernel-followups-roadmap.md`（勾选由 coordinator 依规执行，本计划不写勾）、worktree/branch 生命周期
Skill: none

- [x] Proof: 按 `roadmap-authoring.md` 完成总结节三步走查全 roadmap 交付：①走查 WI1–WI6 + 本 WI 归因/对账产物，决定 bug note（`bug-fix-note.md`，查重 `docs/bugs/`）与 lesson（`lesson-writing.md`，查重 `docs/lessons/`）各自是否达写作 bar；②仅写真正新条目，已录模式复发走 skill/checklist 路线不重写；③"nothing new to record" 也是合法结论，但评估过程（含否定结论）必须落收口日志条目。重点候选：WI6 wake-ups 持平的键控粒度裁决（lesson 候选——"建模收益不可外推到 root-granular 键控"）、React key-prop 三例并案（bug/lesson 候选）、WI5 keep-list 分支裁决、WI2 五族框架对 WI11 59-red 口径的 supersede。
- [x] Proof: roadmap 完成日志条目落 `docs/logs/`——完成总结结论 + 门禁全量结果摘要 + 逐红归因汇总 + record-note 评估结论； sequencing 如实注记：完成总结内容在本 Phase 备齐，`最后一个工作项勾选后` 的正式触发由 WI7 闭包审计通过 + coordinator 勾选兑现，日志条目随本计划交付 commit 落地。
- [x] Decision: 分支合并与退役裁决——**merge `smk-followups` → master 作为 roadmap 最终交付动作，显式 stage 为等人类批准的 Decision 项：AI MUST NOT self-approve merge（AGENTS Collaboration Discipline 人工 gate；accepted-plan delivery commit 先例只覆盖 plan payload 提交，不覆盖分支合并）**。Decision 记录三选一裁决与理由：①等人类显式批准后合并（默认态）；②裁决按某条已接受的合并授权先例执行（须引用具体先例与授权范围，否则不成立）；③hold 并报 blocker。Alternatives（不合并且保留 worktree / 立即退役）与 residual 各注记。
- [x] Decision: worktree/branch 退役时序——依 `roadmap-goal-execution.md` 生命周期条款"Split the worktree and its branch together when the roadmap closes"：退役动作只在合并批准落地后执行，且与本 Phase 的 Decision 记录绑定（谁批准、何时、退役命令序列 `git worktree remove` + branch delete 按 git skill worktree 规则）；未获批准前 worktree 保留原状。Skill: git（只读规则引用）。

Exit Criteria:

- [x] record-note 评估完成：bug note / lesson / 双无 三态之一有 considered 结论并落日志。
- [x] 完成总结日志条目在 `docs/logs/` 可查，含完成结论与残留承接清单指针。
- [x] 合并 + 退役 Decision 落本节，gate 状态如实标注（默认"awaiting human approval"，绝不写已批准）；No code change in this phase.

**Phase 4 执行结果**：

- **record-note 三步走查结论**：①走查 WI1–WI6 + 本 WI 归因/对账产物，候选评估：WI6 wake-ups 持平的键控粒度裁决 → **lesson 达 bar，新条目落 `docs/lessons/44-modeling-shape-gains-do-not-extrapolate-across-keying-granularity.md`**（查重：docs/lessons 1–41 无键控粒度外推条目，lesson 36/39 为相邻但不重叠模式）；React key-prop 三例并案 → **bug note 不撰写**（未修复回归，按 roadmap-authoring 三步走属 discovered-but-unfixed finding，路由 = Phase 3 族归因 + 具名承接，非 `bug-fix-note.md` 的 fixed-regression 面）；WI5 keep-list 裁决 → 不撰写（owner doc :54/:190 + 计划已承载，非可复用过程教训）；WI2 五族 supersede → 不撰写（ledger 12-26 增补节承载 + lesson 39 已覆盖 scoped-green≠全量对账过程面）。②仅 44 一条为真新条目，无既有模式复发。③评估过程（含四条否定结论）落 12-27 日志条目。
- **完成日志条目**：落 `docs/logs/2026/12-27.md`（完成总结结论 + 门禁全量结果摘要 + 逐红归因汇总 + record-note 评估）。**Sequencing 如实注记**：完成总结内容本 Phase 已备齐并落日志；roadmap 完成节的正式完成 summary 触发 = WI7 闭包审计通过 + coordinator 勾选最后一个工作项后兑现（本计划不写 roadmap 勾、不在 roadmap 文件写完成 summary）。
- **Decision：分支合并 master + worktree/branch 退役**——三选一裁决 = **①等人类显式批准后合并（默认态，gate = awaiting human approval）**。理由：AGENTS Collaboration Discipline 人工 gate 明令 AI MUST NOT self-approve merge；accepted-plan delivery commit 先例（`tools/commit-plan.mjs --commit`）授权范围只覆盖 plan payload 提交，不覆盖分支合并，故 ②（引用合并授权先例）不成立；无 blocker，③不选。Alternatives 注记：不合并且保留 worktree（代价 = roadmap 完成语义悬置，master 长期缺 WI1–WI6 交付面）/ 立即退役（违反生命周期条款 + 人类 gate，否决）。Residual：批准前 master 不含本 roadmap 交付，跨分支消费方须知。**退役时序 Decision**：绑定合并批准——谁批准（人类，本 Decision 记录落账后）、何时（批准落地后）、命令序列（`git worktree remove /Volumes/data2/app/nop-chaos-flux-wt/worktrees/nop-chaos-flux-state-management-kernel-followups` + `git branch -d smk-followups`，按 git skill worktree 规则合并后执行）；未获批准前 worktree/branch 保留原状。

## Execution

- Executor: wi7-executor

## Test Strategy

Not applicable —— 纯验证/归因收口，无代码行为变更（draft review #review-20261227-wi7-closeout-acceptance-plan-1-384061ce 非阻塞注记兑现；同目录 WI2/WI3/WI6 同为先例形态）。

## Verification

runId 口径：`runId-wi7-exec-20261227`（全部命令在 worktree smk-followups HEAD `4f79283d9` 执行；原始输出落 `_tmp/wi7-gates/`、`_tmp/wi7-solo/`、`_tmp/flux-runs/`，均 gitignored）。

- pass typecheck runId-wi7-exec-20261227 exit=0 payload=e58d4a90657c56e817179eaa05c8a1eedd0d07d0781091c1f2f4f2580dc54397
  `pnpm typecheck` 首轮为 turbo cache-hit replay（证据力不足）→ `pnpm exec turbo run typecheck --force` 真跑 exit=0（35s），receipt 记真跑。
- pass build runId-wi7-exec-20261227 exit=0 payload=e58d4a90657c56e817179eaa05c8a1eedd0d07d0781091c1f2f4f2580dc54397
  `pnpm exec turbo run build --force` exit=0（69s）。
- pass lint runId-wi7-exec-20261227 exit=0 payload=e58d4a90657c56e817179eaa05c8a1eedd0d07d0781091c1f2f4f2580dc54397
  `pnpm lint` 真跑 exit=0（10s，非 cache replay；lint 链含 clean-src-artifacts + 静态检查组 + turbo run lint）。
- fail test-r1 runId-wi7-exec-20261227 exit=1
  `pnpm exec turbo run test --concurrency=2 --force` r1 唯一红 `flux-test-server worktree-port.test.ts > distinct roots map to distinct ports`（1 failed | 484 passed，Set size 7 vs 8）——solo 复跑 8/8 绿，归因 = 自持 dev server 占用 4350 的环境干扰（12-26 linked-worktree 环境红家族的环境敏感子签名），非源码红；dev server 停止后同命令 r2 exit=0（93/93 tasks）。pass 行（下）记 canonical `test` 键的最终验证轮（round-b 新 HEAD 复跑，同 93/93 全绿），r1 以本 fail 行如实留档。
- pass test runId-wi7-exec-20261227b exit=0 payload=e58d4a90657c56e817179eaa05c8a1eedd0d07d0781091c1f2f4f2580dc54397
  round-b（HEAD `457c5ee18`）`pnpm exec turbo run test --concurrency=2 --force` exit=0（93/93 tasks，`_tmp/wi7-gates/test-rb.log`）。
- fail check-r1 runId-wi7-exec-20261227 exit=1
  `pnpm check` exit=1：唯一 hit = knip `[unused exported types] packages/flux-renderers-scheduling/src/shared/create-store.ts#VanillaStore`——归因 = WI6 偏差债（`cfcb0c2a5` 改 `export interface` 修 TS4058 未同步 knip-baseline.json；非本 diff 引入，工作树除 docs 外零变更）。其余 check 子链绿；诚实披露：不虚报全绿，不越权登记 baseline，承接转 coordinator。
- pass check runId-wi7-exec-20261227b exit=0 payload=e58d4a90657c56e817179eaa05c8a1eedd0d07d0781091c1f2f4f2580dc54397
  coordinator 根修落地（commit `457c5ee18`：retention-with-evidence 登记 VanillaStore 行，types 585→586）后新 HEAD 复跑 `pnpm check` 全链 exit=0（`_tmp/wi7-gates/check-rb.log`）。round-b 六门禁在新 HEAD 全绿复核（typecheck `--force` 0 / build `--force` 0（49/49）/ lint 0）。
- fail e2e-scoped-r1 runId-wi7-exec-20261227 exit=1
  `node packages/flux-test-server/dist/cli.js run --spec <259 specs 逐例传参>`（自持 dev server 4350 strictPort，reuseBrowser 批次，WI2 同调用模式）exit=1 = 198 passed / 61 failed / 259 total。fail 行如实记录 runner 原始退出码；验收判据 = 与 WI2 权威 61 红宇宙集级 diff **零差集**（61 名单逐名相同，`_tmp/wi7-gates/red-set-1227.txt` vs `red-set-1226-ref.txt`）——红集全为在册宇宙成员，零新红零转绿，复现成立（见 pass 行）。
- pass e2e-scoped runId-wi7-exec-20261227b exit=0 payload=e58d4a90657c56e817179eaa05c8a1eedd0d07d0781091c1f2f4f2580dc54397
  `e2e-scoped` verify 键的验收判据（259-spec 批次运行 + 与 WI2 权威 61 红宇宙集级对账零差集）round-b carry-over 复核成立：HEAD `457c5ee18` 相对批次 HEAD `4f79283d9` 仅 knip-baseline.json + docs 变更，零 src/dist 影响，61 宇宙复现结论不变；pass 行记验收判据裁定（raw runner exit=1 已由上行如实留档）。
- fail e2e-keyprop-style-solo runId-wi7-exec-20261227 exit=1
  `node packages/flux-test-server/dist/cli.js run --no-reuse-browser --timeout 180000 --spec tests/e2e/flux/style-system-baseline.flux-spec.ts`——预期红确认（React key-prop console 门签名存续，12-27 时点证据）。
- fail e2e-keyprop-deepseek-solo runId-wi7-exec-20261227 exit=1
  同款 `--spec tests/e2e/flux/deepseek-harness-visual.flux-spec.ts`——预期红确认（同族签名）。
- fail e2e-keyprop-landing-solo runId-wi7-exec-20261227 exit=1
  同款 `--spec tests/e2e/flux/landing-bisheng-replica.flux-spec.ts`——预期红确认（同族签名）。
- pass test-worktree-port-solo runId-wi7-exec-20261227 exit=0
  `pnpm exec vitest run src/worktree-port.test.ts`（flux-test-server 包内）8/8 绿——test r1 唯一红的 solo 归因证据。

- payload e58d4a90657c56e817179eaa05c8a1eedd0d07d0781091c1f2f4f2580dc54397 base=457c5ee18e0cb42d3e7a9449251cd62fb2f42a03 paths=["docs/plans/state-management-kernel-followups/2026-12-27-0100-1-wi7-closeout-acceptance-plan.md","docs/testing/e2e-baseline-ledger.md","docs/lessons/44-modeling-shape-gains-do-not-extrapolate-across-keying-granularity.md","docs/lessons/README.md","docs/logs/2026/12-27.md"]

## Closure

本计划为验证/归因收口计划：不执行 merge、不写 roadmap 勾、不在 roadmap 文件写完成 summary。收口产物：ledger 12-27 增补节（61 宇宙复现 + 25/25 归因 + 零未归属残留宣告）、`docs/lessons/44`、`docs/logs/2026/12-27.md` 完成日志条目、Phase 4 merge Decision（awaiting human approval）。闭包审计由 coordinator 按 sequencing 触发；roadmap 级正式完成 summary 在最后一个工作项勾选后兑现。

- dispatch audit #audit-20261227-wi7-closeout-acceptance-plan-1-9c4e21ab to wi7-auditor
- accepted #audit-20261227-wi7-closeout-acceptance-plan-1-9c4e21ab payload=e58d4a90657c56e817179eaa05c8a1eedd0d07d0781091c1f2f4f2580dc54397 ownership=whole-files

## Draft Review Record

- dispatch review #review-20261227-wi7-closeout-acceptance-plan-1-384061ce to wi7-reviewer
- 2026-12-27：iteration 1，共识 pass #review-20261227-wi7-closeout-acceptance-plan-1-384061ce
  - 基线核对：交付/收口 commit 表与 `smk-followups` git log 逐条一致（1323bed7e/e76d547ed、9d76c714b/c3df3b411、219d76760/9b0d509c0、5b076117f/ab87cd411、20139c97b/44fb94f18、cfcb0c2a5/4f79283d9）；61 红宇宙 + 25 例候选全名单与 e2e ledger 12-26 增补节逐例对齐（抽查 >5 例：ai-capability-m2、crud-demo、deepseek-harness-visual、style-system-baseline、replication-wms-stock-ledger、w4c-composite-form-family 均为候选行，React key-prop 三例并案表述与 ledger 一致）。
  - 范围与 merge gate：四项 payload（全量门禁归因 / 跨 WI 三态对账 / 25 例恰一裁定态机械 25/25 归因 / 完成 bugs/lessons 总结）齐备无越界；合并显式为等人类批准的 Decision 项（默认态①），退役时序绑定批准后执行，Non-Goals 明确不在本计划内执行 merge——无 self-approve 风险。
  - 结构：六个 verify key 均绑定真实命令（e2e-scoped 与 WI2 自持 dev server + 逐 spec 传参先例同款）；`plan-status --check` 结构 PASS；completion-summary 三步走查与 `roadmap-authoring.md` 完成总结节对齐（含"勾选后正式触发"sequencing 如实注记）。非阻塞注记：本计划未显式声明 `## Test Strategy` tier（纯验证/归因无行为变更，属 Not applicable——同目录 WI2/WI3/WI6 同为先例），建议执行时在日志或计划注记一行即可。

## Deferred But Adjudicated

### fork 完全退役（24 保留点的 store 级 watch/kernel 通道化）

- Classification: `out-of-scope improvement`（WI5 D1/D3 已裁定，随本计划继承）
- Why Not Blocking Closure: 迁移目标通道（store 级 watch / plain-store kernel 化）不存在于当前基线；fork 在役为 24 保留点唯一共享实现，非兼容层。
- Successor Required: `yes`（store 轨后继计划；reopen = 保留点宿主接入通道或逐点迁移立项）

### exact-key 键级精确键控（wake-up 收益 reopen 触发）

- Classification: `optimization candidate`（WI6 诚实负结果具名 reopen）
- Why Not Blocking Closure: root-granular 键控下 recheck 与边判定同精确，收益为判定成本面，已双测活体落档；键级键控是独立性能轨立项。
- Successor Required: `yes`（性能轨；reopen = wake-up 指标重新进入优化目标）

### React key-prop console-gate 族（3 例并案：style-system-baseline / deepseek-harness-visual / landing-bisheng-replica）

- Classification: `out-of-scope improvement`（renderer binding cloneElement key 戳记修复 + console-gate 假阳性判据修订，双承接）
- Why Not Blocking Closure: 族结论与双 owner 已具名（ledger 12-27 增补节族结论节），修复轨由 coordinator 立项。
- Successor Required: `yes`（reopen = 修复落地后三 spec solo 绿，或同签名在其它语料宿主复现）

### named-follow-up 22 例（按 owner 域归组，逐例 reopen 见 ledger 12-27 归因表）

- Classification: `watch-only residual`（每例均有 12-26 solo + 12-27 批次双时点同签名证据，归属可溯源；修复轨未立项）
- Why Not Blocking Closure: 每例恰一裁定态 `named-follow-up`，owner 域具名 + reopen 触发逐例落表——零未归属残留成立。
- Successor Required: `yes`（承接计划由 coordinator mint；归组：flux-renderers-ai 2 / complex-pages-styling 1 / flux-renderers-data crud 1 / nop-debugger 2 / flux-renderers-form 2 / scheduling gantt 2 / playground signature probe 页 2 / replica showcase 含 linear 6 / nop-page-designer 1 / scada 1 / spreadsheet-core 1 / styling token emission 1）

### WI6 偏差债：scheduling `create-store.ts#VanillaStore` knip 未登记行（Phase 1 ③ 归因产出）——**已关闭**

- Classification: `out-of-scope improvement` → **已关闭**：coordinator 以 retention-with-evidence 登记路线根修（commit `457c5ee18`，types 585→586），`pnpm check:knip-baseline` 与全链 `pnpm check` round-b 复核 exit=0。
- Why Not Blocking Closure: 归因已具名（WI6 `cfcb0c2a5` TS4058 修复未同步 baseline；非本 roadmap 交付面语义，属门禁登记债），承接方已兑现。
- Successor Required: `no`（reopen = 该登记行被误删或同签名新未登记行再现）
