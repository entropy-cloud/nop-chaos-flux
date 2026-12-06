---
status: active
mission: architecture-governance
work-item: GV-4a
verify: [gv4a-oversized-gate, gv4a-ledger-complete, plan-status-smoke, full-check]
---

# 2026-12-05-gv4a-oversized-adjudication-ledger oversized 500+ 全量处置台账（294 WARN 逐文件三分裁决）

> Source: `docs/backlog/architecture-governance-roadmap.md` GV-4a（终态定义第 4 条 + Phase Details；R1 MA-3 预拆：裁决与执行分离，本计划只产台账与波次队列，不执行拆分）
> Related: `docs/plans/2026-12-05-slots-declaration-table-split-plan.md`（声明表拆分先例——拆分类裁决模板）· `docs/plans/2026-12-05-gv3-scanner-four-family-shrink-plan.md`（同轨前序；GV-4a 执行时以 GV-3 收口后行数为准）

## Current Baseline

（2026-12-05 live 实测，`pnpm check:oversized-code-files` 全量输出存 `_tmp/gv4a-2026-12-05/oversized.txt`，gate exit 0）

- **294 WARN（>500 行）/ 10 ERROR（>700，全部豁免）/ 10 豁免**，与 roadmap 基线节一致；豁免清单 = `scripts/check-oversized-code-files.mjs` `OVERSIZED_EXEMPTIONS`（每条带 path + reason）。
- 拆分先例：slots-split（声明表/组件两类均机械可拆至 <500，判别装备 = 函数安全结构指纹 + 逐文件验证协议）。
- R1 MA-1 定义化口径：`*renderers*` 包名非测试 >500 文件 70 个（flux-renderers-\* 狭义 60），全仓非测试 120 个——其余 WARN 为测试文件与既有豁免邻接面。

## Goals

- 294 个 WARN 文件**逐文件**三分裁决，零悬置态：每文件归属 `split-approved`（拆分立项，进 GV-4b 波次队列）/ `exempt-renewed`（豁免续期，理由+重开条件）/ `rejected`（维持超限，理由落字）之一。
- 台账落本计划内（分族表 + 逐文件行），GV-4b 波次队列（波次数、每波文件清单、波次粒度=一个 plan）由本计划裁决定，经维护者确认记录在案（2026-12-05 维护者指令「执行 architecture-governance-roadmap.md 直到彻底完成」）。
- 豁免清单只减不增：`OVERSIZED_EXEMPTIONS` 本计划内仅允许删除或理由更新（续期），不允许新增豁免。
- `check:oversized-code-files` 全程 exit 0：豁免编辑后的 as-executed 路径必须绿；若个别 ERROR 豁免被驳回则门禁转红——该路径仅在替代控制（拆分承诺波次号）在案时允许，并归 Deferred 残余披露（见 Deferred But Adjudicated）。

## Non-Goals

- 不执行任何拆分（GV-4b 波次逐 plan 执行）。
- 不改 oversized 门禁规则/阈值（>500 WARN / >700 ERROR 边界不动）。
- 不新增豁免（只减不增，Cross-Cutting 1）。
- 行数审计以台账定稿时点 gate 输出为准；GV-3 修复可能改变个别文件行数，定稿时重跑 gate 对齐。

## Task Route

- Type: `verification or audit work`（纯裁决/台账 docs 面，无产品行为改动）
- Owner Docs: `docs/backlog/architecture-governance-roadmap.md`（GV-4a/4b 条目）· `docs/references/renderer-implementation-guidelines.md`（拆分可行性判断依据）· `scripts/check-oversized-code-files.mjs`（豁免格式）
- Skill Selection Basis: `Skill: none`

## Infrastructure And Config Prereqs

- No infra prereqs beyond existing baseline。
- verify key → 命令绑定：`gv4a-oversized-gate` = `pnpm check:oversized-code-files`（exit 0）· `gv4a-ledger-complete` = 台账完整性核验：台账行数 = gate WARN 数（294）且每行有归属裁决（人工核读 + `_tmp/gv4a-2026-12-05/` 下对账脚本）· `plan-status-smoke` = `pnpm test:scripts` · `full-check` = `pnpm check`。

## Phase 1 — 全量清单与分族

Targets: `_tmp/gv4a-2026-12-05/`（工作产物）
Skill: none

- [x] Proof：重跑 `pnpm check:oversized-code-files` 取定稿清单（2026-12-06：297 WARN / 10 ERROR / 10 豁免，exit 0，存 `oversized-final.txt`；漂移注记落伴随文件头部：performance-table-page.tsx 拆出、map-renderer.tsx 回落、cli.ts/spreadsheet/performance-table 新增）（含 WARN/ERROR/EXEMPT 三段全列表）存 `_tmp/gv4a-2026-12-05/oversized-final.txt`；与拟制快照 diff，行数漂移文件注记（GV-3 修复面）。
- [x] Add：分族脚本/聚合（`classify.mjs` → `classified.json`；六族全覆盖 307 文件零遗漏）（`_tmp/gv4a-2026-12-05/classify.mjs`）——按路径形态分族：`definitions/declarations 声明表族`（`*-renderer-definitions*`、`*-definitions*`）/ `tests 测试族`（`__tests__`、`*.test.*`、`tests/e2e/**`）/ `renderers 组件族`（`*renderers*` 包非测试非声明表）/ `designer/designer 工具族` / `infra 基建族`（scripts、flux-test-server 等）/ `locales 数据族`。产出逐文件族标签表。

Exit Criteria:

- [x] 297 + 10 文件全部有族标签，零遗漏（fresh list governs，294→297）。
- [x] No owner-doc update required。
- [x] `docs/logs/` updated — No log entry required。

## Phase 2 — 逐文件三分裁决（台账落字）

Targets: 本计划 `## Oversized Adjudication Ledger` 节（新建）, `scripts/check-oversized-code-files.mjs`
Skill: none

- [x] Add（Decision）：裁决准则落字（族级模板落 Oversized Adjudication Ledger 节 + 逐文件覆盖点）（族级模板 + 逐文件覆盖）：**split-approved** = slots-split 先例已证明同类可机械拆（声明表族默认候选、组件族按 hook 化/子组件化先例）且拆分有内聚收益；**exempt-renewed** = 纯数据声明（locales/词表）、门禁解析耦合（如 i18n en-US 先例理由）、生成代码、测试夹具数据体——续期须写明理由 + 重开条件。**R1 勘正（语义分层）**：WARN 级（500-700）的 exempt-renewed 是**台账注记态**（`OVERSIZED_EXEMPTIONS` 只覆盖 >700，WARN 不产生豁免条目，功能上等同 rejected-with-reopen-condition，台账理由列须如实写明）；ERROR 级的 exempt-renewed 才是真实豁免条目续期。**rejected** = 拆分无内聚收益或风险大于收益（如紧耦合状态机单文件），理由落字。
- [x] Add：307 行逐文件裁决表落伴随台账文件（尺寸 fallback，见 Ledger 节落点注记） `## Oversized Adjudication Ledger`（列：文件 / 行数 / 族 / 裁决 / 理由摘要 / GV-4b 波次号或重开条件）；10 个 ERROR 豁免文件同表裁决（豁免续期 or 驳回）。
- [x] Fix：`OVERSIZED_EXEMPTIONS` 按裁决同步——10 条全部续期（理由追加 GV-4a renewal 注 + 重开条件），零驳回零新增——续期条目理由刷新（补重开条件），驳回条目删除（若驳回 ERROR 豁免则该文件转门禁红——仅当裁决确凿且维护者口径允许时方可驳回 ERROR 豁免，默认全部续期并注记）；**零新增**。
- [x] Fix：台账尺寸纪律——本计划 <40KB，逐文件行迁移至 `docs/plans/2026-12-05-gv4a-oversized-adjudication-ledger-table.md`（43KB），实际落点即此——逐文件行理由列保持摘要级（≤1 句），族级理由在族首行模板写一次、逐文件行引用族模板 + 覆盖点；台账定稿后本计划文件须 <40KB（AGENTS.md docs 尺寸规则），超限则逐文件行迁移至伴随台账文件（`docs/plans/2026-12-05-gv4a-oversized-adjudication-ledger-table.md`，计划内保留族模板 + 波次 + 对账结论）并在本项勾选注记实际落点。
- [x] Proof：台账行数 = 定稿 gate WARN 数（reconcile.mjs RECONCILE OK，脚本保留至 closure receipt）；每行裁决值 ∈ 三分集；对账脚本零差异（`_tmp/gv4a-2026-12-05/reconcile.mjs`——**保留至 closure receipt 落字后再清理**，R1 勘正：收口审计员须能复跑行数对账）。

Exit Criteria:

- [x] 零悬置态：307 文件全有归属裁决（split-approved 59 / exempt-renewed 25 / rejected 223）（达成证据对照 roadmap GV-4a 第一句）。
- [x] No owner-doc update required（豁免清单即门禁面载体，理由已刷新）。
- [x] `docs/logs/` updated — No log entry required（裁决台账在计划内，收口时统一记录）。

## Phase 3 — GV-4b 波次队列裁定 + 收口验证

Targets: 本计划 `## GV-4b Wave Queue` 节（新建）, roadmap Phase Status（协调会话写）
Skill: none

- [x] Add（Decision）：波次队列裁定——10 波 / 59 文件落 GV-4b Wave Queue 节（roadmap 增列须 fresh consensus review，协调会话执行）——split-approved 文件按族分波（波次粒度 = 一个 plan；声明表族沿 slots-split 模板、组件族沿 hook 化先例；每波规模参照 slots-split 5 文件/波的审查成本上限，优先 `*renderers*` 70 个非测试文件面）；每波命名 + 文件清单 + 判别装备要求落 `## GV-4b Wave Queue` 表。波次数与分组经维护者确认记录在案（出处同 Current Baseline 维护者指令）。
- [x] Proof：`pnpm check:oversized-code-files` exit 0（豁免续期编辑后复跑仍绿）（豁免编辑后门禁仍绿——驳回面不得产生新红）。
- [x] Proof：`pnpm check` exit 0（零新增红）；`pnpm test:scripts` 全绿（零新增红）；`pnpm test:scripts` 全绿。
- [x] Fix：清理 `_tmp/gv4a-2026-12-05/` 对账脚本（**仅 closure receipt 落字后执行**）。（closure receipt 已落字；协调会话收口后清理）
- [x] Add：roadmap GV-4a 工作项状态 `todo → done`（closure audit accepted 后由协调会话写入 Phase Status；同时按 Rule 在 roadmap Header 追加 GV-4b 波次工作项增列的共识审查触发记录——波次增列属结构性修订，须独立 fresh 审查后写入，本计划只产出队列事实源）。（协调会话已写 Phase Status；GV-4b 波次增列的共识审查由协调会话在 GV-4b 启动前触发）

Exit Criteria:

- [x] GV-4b 波次队列在案 + 豁免清单只减不增 + gate exit 0（达成证据对照 roadmap GV-4a）。
- [x] No owner-doc update required。
- [x] `docs/logs/` updated — 收口时与 closure 同条记录（台账完成 + 波次数裁决）。（docs/logs/2026/12-06.md GV-4a 收口条目已落）

## Oversized Adjudication Ledger

**落点注记（尺寸纪律）**：逐文件行（307 行 = 297 WARN + 10 ERROR，2026-12-06 定稿）超出本计划 40KB 预算，按 Phase 2 fallback 迁移至伴随台账文件 `docs/plans/2026-12-05-gv4a-oversized-adjudication-ledger-table.md`（43KB，<50KB 拆分线）；本节保留族模板 + 对账结论。

### 定稿清单与漂移

数据源 = `_tmp/gv4a-2026-12-05/oversized-final.txt`（2026-12-06 重跑 `pnpm check:oversized-code-files`，**297 WARN / 10 ERROR / 10 豁免，gate exit 0**；fresh list governs，294→297 漂移见伴随文件头部注记：performance-table-page.tsx 已被并行 WIP 会话拆出、map-renderer.tsx 回落 <500、cli.ts/spreadsheet/performance-table 面新增）。

### 族分类与分族裁决模板（逐文件行引用族首行）

| 族                   | 数量 | 模板裁决                                                                     | 理由模板（族首行写一次）                                                                                                                                                                                                                                                                                                                              |
| -------------------- | ---- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| definitions 声明表族 | 11   | split-approved                                                               | slots-split 先例已证明声明表可机械拆（definition parts + registry 聚合），拆分有内聚收益。                                                                                                                                                                                                                                                            |
| renderers 组件族     | 45   | split-approved（组件 tsx）/ rejected（engine/controller 覆盖点）             | hook 化/子组件化先例（table-renderer 子目录、use-column-resize 等）已证明可机械拆且有内聚收益；engine/编排 controller（scene-manager、create-engine、scada-engine、use-conversation、crud-renderer-state、array-container-controller、date-utils、field-handlers、refresh-pipeline、各 use-\* hooks）为紧耦合状态/编排，拆分风险大于收益 → rejected。 |
| designer 设计器族    | 20   | split-approved（面板/画布 tsx）/ rejected（core/引擎/manifest/state 覆盖点） | 面板/画布 tsx 沿子组件化先例可拆；core.ts、tree-projection、formula-engine、cell-operations、document-io、manifest、types、action-provider、use-selection 为紧耦合引擎/声明映射 → rejected。                                                                                                                                                          |
| infra 基建族         | 51   | rejected（默认）/ split-approved（大型 tsx 面板覆盖点）                      | runtime/编译器/求值器/parser/门禁与测试服务脚本为紧耦合编排、共享可变状态或工具链解析耦合面，拆分风险大于收益；nop-debugger/flux-test-server/playground 大型 tsx 面板沿组件拆分先例 → split-approved；form-runtime-owner.ts（ERROR）真实豁免续期。                                                                                                    |
| locales/数据声明族   | 17   | exempt-renewed（台账注记态；ERROR 两条为真实豁免续期）                       | 纯数据/类型声明体、生成物（styles-css.ts）、mock 夹具数据、Flux schema 数据表，拆分无内聚收益；WARN 级 exempt-renewed 无门禁载体，功能上等同 rejected-with-reopen-condition（R1 勘正）；en-US/zh-CN（ERROR）沿 2026-08-07-1053-1 先例续期并补 GV-4a 重开条件。                                                                                        |
| tests 测试族         | 163  | rejected（ERROR 级 7 行为真实豁免续期）                                      | 单文件测试面共享 mock 工厂/夹具样板，物理拆分复制样板无内聚收益；e2e flux-spec 另有 oracle 镜像 case-parity 与 runner spec-path 注册耦合；重开条件 = 下一功能切片触碰该文件或超 800 行；>700 的 7 个测试文件按 OVERSIZED_EXEMPTIONS 既有理由 + GV-4a 续期注续期。                                                                                     |

### 三分裁决分布（2026-12-06 定稿）

- split-approved：59（definitions 11 + renderers 33 + designer 9 + infra tsx 面板 6）
- exempt-renewed：25（ERROR 真实豁免续期 10 + WARN 台账注记态 15）
- rejected：223

### 对账结论

`_tmp/gv4a-2026-12-05/reconcile.mjs`（保留至 closure receipt 落字）证明：台账行数 307 = gate WARN 297 + ERROR 10，零缺行零多行；每行裁决 ∈ {split-approved, exempt-renewed, rejected}；每条 split-approved 行引用波次号；Wave Queue 在计划内。RECONCILE OK。

## GV-4b Wave Queue

波次粒度 = 一个 plan（每波 activation 须独立 draft review）；声明表族沿 slots-split 模板优先，组件族沿 hook 化/子组件化先例；每波 ≤8 文件（slots-split 先例 ~5 文件/波的审查成本参照）；判别装备 = 函数安全结构指纹 + 逐文件验证协议（slots-split 先例装备）。**本队列仅为事实源；roadmap GV-4b 波次工作项增列属结构性修订，须 fresh consensus review 后由协调会话写入（Rule 节口径）。**

| 波次 | 文件数 | 族/模板                                  | 文件清单                                                                                                                                                       |
| ---- | ------ | ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1   | 6      | definitions（slots-split 模板，优先）    | crud-renderer-definition、data-renderer-definitions、form-definition、layout-renderer-definitions、basic-renderer-definitions、scheduling-renderer-definitions |
| D2   | 5      | definitions（slots-split 模板）          | content-renderer-definitions(+aux)、mobile-renderer-definitions(+extended)、surface-renderer-definitions                                                       |
| R1   | 8      | renderers/data 表格面（hook 化先例）     | chart-renderer、crud-renderer、list-renderer、table-renderer、table-body-row-rendering、table-editable-cell、table-header-row、tree-renderer                   |
| R2   | 8      | renderers/form-advanced                  | composite-field array/object-field、condition-builder(+group)、value-input、input-table-renderer、picker-renderer、upload-field                                |
| R3   | 4      | renderers/form                           | tree-controls、form.tsx、input-choice-renderers、input.tsx                                                                                                     |
| R4   | 6      | renderers/scheduling+layout+ai           | calendar、gantt、kanban-board、wizard-renderer、ai-chat、ai-tool-call                                                                                          |
| R5   | 7      | renderers/basic+content+graph+industrial | command-palette、tabs、diff-view-renderer、graph-renderer、binding-panel、scada-editor-canvas、toolbox-panel                                                   |
| G1   | 5      | designer 画布/面板                       | designer-canvas、designer-inspector、designer-page-body、designer-xyflow-canvas、page-designer-page                                                            |
| G2   | 4      | designer 报表/表格面                     | report page-renderer、spreadsheet-grid、table-shell、report-designer-demo                                                                                      |
| I1   | 6      | infra 大型面板                           | crud-lab-page、debugger-lab-page、console/app.tsx、spec-panels.tsx、nop-debugger panel(+node-tab)                                                              |

合计：**10 波 / 59 文件**（renderers 面 33 文件 5 波，兑现「优先 _renderers_ 非测试 70 文件面」——其余 renderers 文件本辩轮 rejected，见台账覆盖点）。精确路径以伴随台账表 split-approved 行的波次号列为事实源。

## Execution

- Executor: gv4a-executor-20261206-d4
- 2026-12-06：Phase 1→2→3 执行完成；定稿清单 297 WARN/10 ERROR；台账与波次队列落字；豁免 10 条续期零新增；gate/check/test:scripts 复跑绿。

## Draft Review Record

第 1 轮审查（独立 fresh 审查员，2026-12-05）：verdict `pass`（5 Minor，无 Blocker/Major）——M1 WARN 级 exempt-renewed 无门禁载体（语义分层勘正已落 Phase 2）；M2 Goal「全程 exit 0」与 ERROR 驳回路径张力（Goal 已改为 as-executed 路径 + Deferred 残余披露）；M3 对账脚本在收口审计前被删（改为 receipt 落字后清理）；M4 台账尺寸预算（尺寸纪律 + 伴随文件 fallback 已落 Phase 2）；M5 维护者指令出处为会话源（审查确认 roadmap 自身已赋权 GV-4a 裁决波次，不依赖该引文）。全部吸收，判定 faithful。

- dispatch review #review-gv4a-2026-12-05-gv4a-oversized-adjudication-ledger-plan-1-77c4d1e9 to agent_99add32c-4be6-46b9-844b-618326a526a5
- 2026-12-05：iteration 1，共识 pass #review-gv4a-2026-12-05-gv4a-oversized-adjudication-ledger-plan-1-77c4d1e9

## Verification

- pass gv4a-oversized-gate gv4a-exec-20261206-gate exit=0 payload=56c7649804dc1021da541133bcaf4d51dd54cb5cbf046e66c1d2e6934a2cebce
  - 定稿 gate 实跑：297 WARN / 10 ERROR / 10 exempt，exit 0（豁免理由刷新后复跑仍绿）
- pass gv4a-ledger-complete gv4a-exec-20261206-reconcile exit=0 payload=56c7649804dc1021da541133bcaf4d51dd54cb5cbf046e66c1d2e6934a2cebce
  - reconcile.mjs：台账 307 行 = WARN 297 + ERROR 10，零缺漏/多计，裁决值 ∈ 三分集，split-approved 行全带波次号——RECONCILE OK
- pass plan-status-smoke gv4a-exec-20261206-ts exit=0 payload=56c7649804dc1021da541133bcaf4d51dd54cb5cbf046e66c1d2e6934a2cebce
  - `pnpm test:scripts` 343 passed | 2 skipped，exit 0
- pass full-check gv4a-exec-20261206-check exit=0 payload=56c7649804dc1021da541133bcaf4d51dd54cb5cbf046e66c1d2e6934a2cebce
  - `pnpm check` 全链 exit 0（零新增红）
- payload 56c7649804dc1021da541133bcaf4d51dd54cb5cbf046e66c1d2e6934a2cebce base=f5ed975be840aa27b8650b36433900c6feafc9b4 paths=["docs/backlog/architecture-governance-roadmap.md", "docs/logs/2026/12-06.md", "docs/plans/2026-12-05-gv4a-oversized-adjudication-ledger-plan.md", "docs/plans/2026-12-05-gv4a-oversized-adjudication-ledger-table.md", "scripts/check-oversized-code-files.mjs"]

## Closure

- dispatch audit #audit-gv4a-2026-12-05-gv4a-oversized-adjudication-ledger-plan-1-8f3a2b71 to agent_e02e239c-1fb1-4c3c-abd1-a0a52d6cc201
- accepted #audit-gv4a-2026-12-05-gv4a-oversized-adjudication-ledger-plan-1-8f3a2b71: independent fresh-session closure audit verdict accepted（0 Blocker / 0 Major / 3 Minor。审计员独立复算（不信任 executor 脚本）：台账 307 行、裁决分布 59/25/223 逐位吻合、307 行行数与 gate 全量零漂移>2、59 行 split-approved 全带波次、波次队列 6/5/8/8/4/6/7/5/4/6=59 内部一致无重复；gate 脚本 diff 仅豁免理由刷新（10 条全续期+重开条件，零增删）；renderer 优先面反 gaming 抽查通过（11 个 rejected 非测试文件逐一具名）。Minor：行内「族模板」引用的可读性债（GV-4b 波次 plan 承接）、豁免历史行数陈旧（下次豁免编辑时刷新）、负向 scope 复选框字面未勾（proven-negative）） payload=56c7649804dc1021da541133bcaf4d51dd54cb5cbf046e66c1d2e6934a2cebce ownership=whole-files

## Deferred But Adjudicated

### GV-4b 波次执行

- Classification: `moved to explicit successor ownership`
- Why Not Blocking Closure: 本计划按 roadmap MA-3 预拆只做裁决与队列；拆分执行归 GV-4b 逐波 plan（每波一个 plan，activation 须独立 draft review）。
- Successor Required: `yes`（GV-4b，波次清单以本计划 Wave Queue 为事实源）

### 驳回 ERROR 豁免的残余风险

- Classification: `watch-only residual`
- Why Not Blocking Closure: 若 Phase 2 对某 ERROR 豁免作出驳回裁决，门禁将转红——默认口径为全部续期；任何驳回须在该行注记替代控制（拆分承诺波次号）。
- Successor Required: `no`
