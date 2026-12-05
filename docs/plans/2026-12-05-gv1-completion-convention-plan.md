---
status: active
mission: architecture-governance
work-item: GV-1
verify:
  [
    gv1-frontmatter-scan,
    gv1-status-list,
    gv1-unfinished-query,
    gv1-knip-gate,
    plan-status-smoke,
    full-check,
  ]
---

# 2026-12-05-gv1-completion-convention 完成态约定归一 + 编排簿记清理

> Source: `docs/backlog/architecture-governance-roadmap.md` GV-1（终态定义第 1 条 + Phase Details）；事实源 `docs/plans/2026-12-05-post-mmr-governance-cleanup-plan.md` 勘误节（三形态并存）
> Related: `docs/plans/2026-12-05-slots-declaration-table-split-plan.md`（声明表拆分先例，与本计划无耦合）

## Current Baseline

（2026-12-05 live 枚举，HEAD `bde48598b`；工具语义以本节实测为准，非照抄 roadmap 快照）

- **完成态三形态并存**：① legacy 计划无 frontmatter status（`--list` 以 `(legacy/none)` 口径容忍，~1000+ 份，为 pre-ledger 存档，不追溯改造）；② 4 份计划 frontmatter 写了 `status: completed`（非法值——`tools/plan-status.mjs` 可写值域 `draft|active|held|cancelled|superseded|deferred`，`completed` 为派生态不可写入）：
  - `docs/plans/2026-11-23-e3-batch-migration-wave12-plan.md` — probe 实测 `audit.accepted=true / review.accepted=true / integrity=true`，计数域 12/12 全勾（完成已可派生，仅 frontmatter 值非法）
  - `docs/plans/2026-11-24-e3-batch-migration-wave13-plan.md` — `audit.accepted=true / integrity=true` **但计数域 14/15（一项未勾）**，且 verify keys `flux-dir`/`full-check` 均无 pass 线；其 Closure prose 如实记录「flux-dir 三轮全绿未达成」——完成**不可**派生（guide 规则 11），属实质未收口 + frontmatter 非法的双重分歧
  - `docs/plans/flux-delivery-hardening/2026-12-01-flux-upgrade-impact-plan.md` — `audit.accepted=false`：`## Closure` 节为空，两轮 closure audit 裁决（2026-12-04 fail → pass-with-minors，minors 已闭合，脚本套件 20/20）只存在于正文 prose，未按收据语法落 `## Closure`
  - `docs/plans/2026-11-30-wt10-visual-parity-polish-plan.md` — `audit.accepted=false`：`## Closure` 节为空；status 值还内嵌中文注（`completed（程序化面；美学终裁待需求方实机复看/WT8 合闸）`）；程序化面已落地但美学终裁依赖外部人工输入
- **`--unfinished` 语义缺口**：`tools/plan-status.mjs` cmdList 的 unfinished 过滤仅排除 `ledger.deliveryReady || rawStatus ∈ [completed, terminal]`；一个 `raw=active` 且完成派生已成立但 deliveryReady=false 的计划会出现在在飞路由中（wave12 归一后即落入此形态 → 需过滤补齐）。R1 审查实测波及面：全仓 `audit.accepted=true ∧ deliveryReady=false` 共 11 份，其中 wave13（14/15）与 wave14（17/18）计数域未全勾——过滤判据必须取**派生完成**（`audit.accepted ∧ total===checked`），不得只用 `audit.accepted`，否则 wave14 这类真实未勾项会被静默隐藏。
- **knip.json 退役工作区残留**：`apps/mall-mobile` 已于 2026-10-30 退役（dc4d8bf97，`apps/` 下现仅 playground），`knip.json` workspaces 仍列 `apps/mall-mobile` 块（5 行）；`scripts/baselines/knip-baseline.json` 零 mall-mobile 引用，清行无门禁联动。

## Goals

- 完成态约定单一化落字（guide + 工具层）：**唯一合法完成态 = ledger 派生**——frontmatter status 取合法值域，完成由「Closure accepted 收据 + 计数域全勾 + verify pass 线」派生，`completed` 永不写入；pre-ledger 无 frontmatter 计划为只读存档（不追溯改造、不允许新增）。
- 4 份非法 `status: completed` 实例按语义归位到合法值域（见 Phase 2 处置矩阵），归一后全仓 `--list`/`--unfinished` 扫描零非法值实例。
- `--unfinished` 过滤补齐派生完成态排除（closure accepted 的计划不在在飞路由）。
- `knip.json` mall-mobile 退役工作区行清除，`check:knip-baseline` 门禁零新增红。

## Non-Goals

- 不追溯为 ~1000+ 份 legacy 无 frontmatter 计划补写 frontmatter（只读存档，形态冻结）。
- 不补记 wave12/13/upgrade-impact 历史收据的 payload 语法（deliveryReady 是交付面不是完成面，历史记录不自动入队——见 guide 冷启动纪律与 consumer-ledger 兼容注）。
- 不改动 plan-status 可写值域本身（不新增 `completed` 可写值——那正是要消灭的分歧方向）。
- 不触碰 e2e 基线、duplicates/scanner/oversized 三类登记面（GV-2/3/4 范围）。

## Task Route

- Type: `implementation-only change`（docs + 编排工具层，无产品行为面）
- Owner Docs: `docs/guides/plan-authoring-and-execution.md`（guide 落字点）· `docs/backlog/architecture-governance-roadmap.md`（GV-1 条目）· `docs/context/ai-autonomy-policy.md`
- Skill Selection Basis: `Skill: none`（编排簿记清理，无可复用技能面）

## Infrastructure And Config Prereqs

- No infra prereqs beyond existing baseline（纯文件编辑 + node/pnpm 既有工具链）。
- verify key → 命令绑定：`gv1-frontmatter-scan` = `grep -rn "^status: completed" docs/plans/`（期望零命中）· `gv1-status-list` = `node tools/plan-status.mjs --list`（期望零 `raw=completed` / `(invalid-yaml)`）· `gv1-unfinished-query` = `node tools/plan-status.mjs --unfinished`（期望 wave12/upgrade-impact 不在、wave13/wt10 带 hold 在）· `gv1-knip-gate` = `pnpm check:knip-baseline` · `plan-status-smoke` = `pnpm test:scripts` · `full-check` = `pnpm check`。

## Phase 1 — 完成态约定归一落字（guide + 工具层）

Targets: `docs/guides/plan-authoring-and-execution.md`, `tools/plan-status.mjs`
Skill: none

- [x] Add（Decision）：guide §Frontmatter Field Table `status` 行与 §Status Flow 各追加完成态归一裁决段——唯一合法完成态 = ledger 派生（active + Closure accepted 收据 + 计数域全勾 + verify pass 线）；frontmatter `completed` 永不写入；pre-ledger 无 frontmatter 计划为只读存档（不追溯改造、不允许新增）；发现非法 `status: completed` 实例即按语义归位（closure 已 accepted → `active`；实质闭口但收据语法缺记 → 补做独立 closure audit 后 `active`；等待外部人工输入 → `held` + hold 理由）。
- [x] Add：`tools/plan-status.mjs` `--unfinished` 过滤补齐——排除**派生完成**的计划（判据 = `ledger.audit.accepted && ledger.total === ledger.checked`，closure accepted + 计数域全勾；wave13/wave14 这类 audit accepted 但计数域未全勾的计划保持在飞路由可见）；`--list`/`--unfinished` 行尾追加 hold 理由展示（held 行可见其 pending 原因）。
- [x] Proof：`_tmp/gv1-<date>/` 下探针脚本冒烟：新过滤判据下 wave12（audit accepted + 全勾）从 `--unfinished` 消失、wave13（audit accepted + 14/15）与 wave14（17/18）保持可见、held 行尾 hold 理由展示正确；探针为临时产物，收尾删除。（`_tmp/gv1-2026-12-05/gv1-inspect.mjs` 7 项断言，除全量 completed 清零项待 Phase 2 upgrade-impact 归位后外全 PASS）
- [x] Proof：`pnpm test:scripts` 全绿（工具改动不破坏既有门禁脚本测试面）。

Exit Criteria:

- [x] guide 归一裁决段落字完成，语义与工具实现一致（guide 说「completion is derived」的口径覆盖本 Phase 三种归位路径）。
- [x] No owner-doc update required（guide 即 owner doc，Phase 内已落字）。
- [x] `docs/logs/` updated — Decision 条目（完成态归一裁决落字，guide 维护职权面，须指南维护者可见）。

## Phase 2 — 非法实例处置 + knip.json 簿记清理

Targets: `docs/plans/2026-11-23-e3-batch-migration-wave12-plan.md`, `docs/plans/2026-11-24-e3-batch-migration-wave13-plan.md`, `docs/plans/flux-delivery-hardening/2026-12-01-flux-upgrade-impact-plan.md`, `docs/plans/2026-11-30-wt10-visual-parity-polish-plan.md`, `knip.json`
Skill: none

处置矩阵（frontmatter 归一，2026-12-05 维护者指令「执行 architecture-governance-roadmap.md 直到彻底完成」为人工确认记录）：

- [x] Fix：wave12 → `status: active`（audit accepted + 计数域 12/12 全勾，完成派生成立）。
- [x] Fix：wave13 → `status: held` + `hold: "closure audit accepted 但计数域 14/15（flux-dir 全绿复跑项未勾，Closure prose 如实记录三轮未达成）——完成不可派生，待补齐复跑证据后处置"`（实质未收口须在飞路由可见，held 是等待补证的语义；不得以 audit accepted 为由误标 active）。
- [x] Fix：upgrade-impact → 补做独立 closure audit（fresh 子代理，核对其正文 prose 裁决 + 20/20 脚本证据 + Deferred 节），产出合法收据落 `## Closure` 后 → `status: active`；audit 结论非 accepted 则停在该计划自身生命周期处置，不强行归一（记录于本计划 Deferred）。（执行注：fresh 审计子代理经 headless 独立通道派发，session `5ff2d918-84bd-4881-a797-b316dd7973db`，实跑 flux-upgrade-impact.test.ts 20/20，裁决 `accepted`；收据对已落该计划 `## Closure`，findings 全文存 `_tmp/gv1-2026-12-05/closure-audit-clean.json`）
- [x] Fix：wt10 → `status: held` + `hold: "程序化面已落地；美学终裁待需求方实机复看（WT8 合闸）后补 closure audit"`（等待外部人工输入是 held 的语义定义；frontmatter 中文注移除，语义由 hold 承载）。
- [x] Add：knip.json 删除 `apps/mall-mobile` workspace 块。
- [x] Proof：`node tools/plan-status.mjs --check` × 4 份计划 receipt integrity 全 PASS。
- [x] Proof：`pnpm check:knip-baseline` exit 0（基线零 mall-mobile 引用，清行无门禁联动——Current Baseline 已勘明）。（执行注：executor 轮门禁报 1 条 `[unused exported types] nop-debugger/src/panel/event-groups.ts#ParallelRequestGroup`——stash 干净树复跑证实为预存红（HEAD cc2b14be9 引入、非本项联动）。协调会话收口修复：该类型仅被同文件 `aggregateParallelRequests` 内部使用、全仓零外部引用，去 `export` 即消除命中（packages/nop-debugger/src/panel/event-groups.ts de-export，nop-debugger typecheck 绿）；复跑 `check:knip-baseline` **exit 0**（「7 registered entries can be shrunk」为信息性 shrink-hint））

Exit Criteria:

- [x] 4 份计划 frontmatter 全部落入合法值域，处置与 Phase 1 裁决段语义一一对应。
- [x] `## Closure` 收据只增不改（upgrade-impact 为追加合法收据，非改写历史 prose；git diff 核验仅追加）。
- [x] `docs/logs/` updated — 与 Phase 1 合并为同一条 Decision 日志即可（同一收口日）。

## Phase 3 — 全量验证与收口

Targets: 全仓扫描口径
Skill: none

- [x] Proof：`grep -rn "^status: completed" docs/plans/` → 零命中（全量非法值清零）。
- [x] Proof：`node tools/plan-status.mjs --list` → 零 `raw=completed`、零 `(invalid-yaml)`；wave12/upgrade-impact 不在 `--unfinished` 输出（派生完成被排除）；wave13 与 wt10 在 `--unfinished` 中带 hold 理由可见。
- [x] Proof：`pnpm check` exit 0（零新增红）。（执行注：executor 轮链在预存红 `check:knip-baseline` 处中止，其后 14 个门禁逐个实跑零红；协调会话 de-export 修复（见 Phase 2 Proof 注）后**全链复跑 exit 0**（224s，`_tmp/gv1-2026-12-05/full-check-rerun.log`）——`full-check` verify key 以该复跑为准）
- [x] Proof：`pnpm test:scripts` 全绿（收口复跑）。（executor 轮 47/48（唯一红为 real-browser harness 全量负载 cdp-timeout flake，隔离复跑 5/5×2 全绿、零代码关联）；协调会话修复 knip 红后**全量复跑 exit 0：47 passed | 1 skipped（48 文件），342 passed | 2 skipped（344 用例）**，`_tmp/gv1-2026-12-05/test-scripts-rerun.log`）
- [x] Fix：清理 `_tmp/gv1-*` 探针产物（保留 `_tmp/` 目录本身）。（探针脚本与测试日志已删；仅保留 `closure-audit-clean.json` —— Closure 收据引用的审计 findings 原文）
- [x] Add：roadmap GV-1 工作项状态 `todo → done`（closure audit accepted 后由协调会话写入 Phase Status；本计划正文不得含 roadmap 状态编辑）。（协调会话已随 closure accepted 写入 roadmap Phase Status + Phases 表同步）

Exit Criteria:

- [x] 达成证据对照 roadmap GV-1：归一结论在 guide/工具层落字 ✓ + 全仓完成态表述单一化（list 族全量扫描无非法值实例）✓ + knip.json mall-mobile 行清除 ✓。
- [x] No owner-doc update required（guide 改动即 owner-doc 面，Phase 1 已落字）。
- [x] `docs/logs/` updated — 同 Phase 1/2 的 Decision 条目。

## Draft Review Record

第 1 轮审查（独立 fresh 审查员，2026-12-05）：verdict `fail`——1 Blocker（wave13 计数域 14/15 且 verify 无 pass 线，完成不可派生，不得归位 active）；1 Major（`--unfinished` 排除判据须取派生完成 `audit.accepted ∧ total===checked`，否则 wave14 17/18 等真实未勾项被静默隐藏）；1 Minor（verify key 未绑定命令）。修订后第 2 轮同一审查员 delta 复核，三项修复均判定 faithful，全项通过。

- dispatch review #review-gv1-2026-12-05-gv1-completion-convention-plan-1-3c7a91be to agent_20d0f3a1-1bdf-41b6-8a26-ddccac789e2c
- 2026-12-05：iteration 2，共识 pass #review-gv1-2026-12-05-gv1-completion-convention-plan-1-3c7a91be

## Execution

- Executor: gv1-executor-20261205-a1

## Verification

- pass gv1-frontmatter-scan gv1-coord-20261205-scan exit=0 payload=f5c76fbe125f49dfc764e63f0fb2916245f49ae7dd059bdb77628372ed7bfa9d
  - `grep -rn "^status: completed" docs/plans/` 零命中（executor 轮 + 协调复跑一致）
- pass gv1-status-list gv1-coord-20261205-list exit=0 payload=f5c76fbe125f49dfc764e63f0fb2916245f49ae7dd059bdb77628372ed7bfa9d
  - `--list`：65 plans，active=58 held=2 superseded=1 draft=4，零 `raw=completed`、零 `(invalid-yaml)`
- pass gv1-unfinished-query gv1-coord-20261205-uf exit=0 payload=f5c76fbe125f49dfc764e63f0fb2916245f49ae7dd059bdb77628372ed7bfa9d
  - `--unfinished`：wave12/upgrade-impact 不在（派生完成排除）、wave13/wt10 带 hold 理由可见、wave14（17/18）保持可见——派生完成判据正确
- pass gv1-knip-gate gv1-coord-20261205-knip exit=0 payload=f5c76fbe125f49dfc764e63f0fb2916245f49ae7dd059bdb77628372ed7bfa9d
  - 协调会话 de-export 修复（cc2b14be9 预存红）后 `check:knip-baseline` exit 0
- pass plan-status-smoke gv1-coord-20261205-ts exit=0 payload=f5c76fbe125f49dfc764e63f0fb2916245f49ae7dd059bdb77628372ed7bfa9d
  - `pnpm test:scripts` 全量复跑：47 passed | 1 skipped（48 文件），342 passed | 2 skipped（344 用例）
- pass full-check gv1-coord-20261205-check exit=0 payload=f5c76fbe125f49dfc764e63f0fb2916245f49ae7dd059bdb77628372ed7bfa9d
  - de-export 修复后全链复跑 exit 0（224s，`_tmp/gv1-2026-12-05/full-check-rerun.log`）；payload=交付快照（base bde48598b，11 文件）

- payload f5c76fbe125f49dfc764e63f0fb2916245f49ae7dd059bdb77628372ed7bfa9d base=bde48598be4293674b51633ed4c87b960da0011c paths=["docs/backlog/architecture-governance-roadmap.md","docs/guides/plan-authoring-and-execution.md","docs/logs/2026/12-05.md","docs/plans/2026-11-23-e3-batch-migration-wave12-plan.md","docs/plans/2026-11-24-e3-batch-migration-wave13-plan.md","docs/plans/2026-11-30-wt10-visual-parity-polish-plan.md","docs/plans/2026-12-05-gv1-completion-convention-plan.md","docs/plans/flux-delivery-hardening/2026-12-01-flux-upgrade-impact-plan.md","knip.json","packages/nop-debugger/src/panel/event-groups.ts","tools/plan-status.mjs"]

## Closure

- dispatch audit #audit-gv1-2026-12-05-gv1-completion-convention-plan-1-a4b8c2d6 to agent_aeea3aef-5a02-4f5c-8a13-74ee05eb5b65
- accepted #audit-gv1-2026-12-05-gv1-completion-convention-plan-1-a4b8c2d6: independent fresh-session closure audit verdict accepted（0 Blocker / 0 Major / 2 Minor——① Verification 的 --list 快照与收口时点 live 有良性漂移（65 plans 总量与零 completed/invalid-yaml 不变量保持；漂移源为同日后继 plan 建/激活，非本计划面）；② upgrade-impact 收据 id 的 gv1 前缀为命名美观问题。全项核验：guide 落字两处与工具实现语义一致、--unfinished 派生完成判据无 --list 回归、4 计划 diff 仅 frontmatter/追加收据、收据语法与独立性（审计会话 ≠ executor ≠ reviewer）成立、knip.json 清行 + de-export 修复行为安全（typecheck 绿）、--list/--unfinished/grep 三口径复跑一致、两份 rerun log exit=0 与 plan 记载逐位一致、唯一未勾项为协调会话持有的 roadmap flip 项） payload=f5c76fbe125f49dfc764e63f0fb2916245f49ae7dd059bdb77628372ed7bfa9d ownership=whole-files

## Deferred But Adjudicated

### upgrade-impact closure audit 非 accepted 分支

- Classification: `watch-only residual`
- Why Not Blocking Closure: 若独立 closure audit 结论非 accepted，则该计划归位走其自身生命周期（held/deferred 由裁决定），本计划仍以「非法值清零」达成（held/deferred 均为合法值域）；不影响 GV-1 终态第 1 条。
- Successor Required: `no`（audit 非 accepted 时在该计划内挂 Deferred 并注记，指针由 GV-5 触发器台账收录）
