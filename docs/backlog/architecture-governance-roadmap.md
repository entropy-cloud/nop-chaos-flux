# 架构治理持续化路线图（Architecture Governance Roadmap）

> 最后更新：2026-12-05（拟制）
> 事实源：`docs/analysis/2026-12-05-post-metamodel-refactor-architecture-analysis.md`（§五 P1/P2 分级清单、§六 治理机制固有风险观察）+ 该分析触发的两份已闭环计划（`docs/plans/2026-12-05-post-mmr-governance-cleanup-plan.md` 的 Deferred But Adjudicated 节、`docs/plans/2026-12-05-slots-declaration-table-split-plan.md` 的 Non-Goals/执行轮注记〔R1 M10 勘正：后者无 Deferred 节〕）登记项 + `docs/research/2026-11-22-flux-metamodel-refactor-roadmap.md` `## 执行收口（2026-12-05）` 挂起指针清单
> 授权 provenance：2026-12-05 维护者显式指令「需要登记新工作的拟制新的roadmap登记，确保你认为必须修改的都在roadmap中登记」——本文件全部工作项（GV-1~GV-5）经该指令授权登记（guide §Roadmap Role「工作项增删先报人工确认」的确认即此指令）；本轨不设 mission.json（mission driver 已于 2026-11-22 退役，编排状态以本文件为唯一权威载体，见 Rule 7）
> 先例：`docs/backlog/renderer-metamodel-roadmap.md`（线性收口 + 共识审查链 + 收口宣告形态）、`docs/plans/2026-12-05-slots-declaration-table-split-plan.md`（声明表拆分先例——GV-4 的裁决模板）、`docs/analysis/2026-11-05-full-repo-deep-audit.md` F-A（基线失真模式先例——GV-5 的根因依据）
> 按 `docs/skills/roadmap-and-mission-authoring-with-consensus-review.md` 流程产出（skill 步骤 0 诊断 + 步骤 1a 线性选型）。
> 共识审查记录：R1 `revised`（独立 fresh 子代理，2026-12-05；0 Blocker / 5 Major / 10 Minor——MA-1 "77"不可复现→定义化勘正为 `*renderers*` 包 70/全仓 120；MA-2 duplicates 门禁实为双语义、计数棘轮活跃→GV-2 前提重构；MA-3 GV-4 超一个 plan 宽度→预拆 GV-4a 处置台账 + GV-4b 执行波次；MA-4 P2-5 包内 type-only 环漏登记→显式排除清单补录；M1~M10 全数吸收。修订后 R2 `approved`（同一独立 fresh 审查员 delta 复核，2026-12-05；14 项修订逐一对照 R1 实测数字核验 faithful——MA-1 三口径数字与其测量完全一致、MA-2 live 578/2.38% 逐位吻合；残留 2 Minor〔选型裁定"五链"措辞、依赖图缺 GV4b→GV5 边〕已随手修正。**共识达成，本文件可执行：GV-1 为首个 todo 工作项**；后续结构性修订〔如 GV-4a 收口时增列 GV-4b 波次工作项〕按 Rule 触发新一轮审查）。R3 `approved`（独立 fresh 审查员，2026-12-06；GV-4a 收口触发的结构性修订审查——GV-4b 单项展开为 10 个波次工作项 GV-4b-D1/D2/R1~R5/G1/G2/I1，逐项核对 Wave Queue 忠实性/波次规模 6+5+8+8+4+6+7+5+4+6=59/覆盖完备/GV-4b→GV-5 依赖保持，0 Blocker / 0 Major / 1 Minor〔聚合 Phases 表行状态改为派生标注〕）。

## 授权边界（本轨）

触及的保护区域：无代码保护区主线（GV-2/3/4a/4b 主要动 `scripts/` 门禁与基线、渲染器源码拆分沿 slots-split 先例走 plan-first）；GV-1 触 `docs/age-guides/` 与 `tools/plan-status.mjs` 相邻面（非保护区，改动须指南维护者可见）；GV-4b 拆分动作触 renderer definition fields / 组件源码——沿 slots-split 双门禁先例（独立 draft review + 维护者授权落字）。公开导出增删不在本轨范围。

## 选型裁定（skill 步骤 0/1）

- **诊断**：非「反复审/修仍复发」型。元模型冗余已机器化收口（RM/MMR 双波，残余扫描器零未裁决命中）；现存开口是**登记存量收缩、门禁灵敏度、簿记归一、周期纪律缺位**四类——根因类别为「覆盖面/存量型」（线性补查可解）+「流程对称性缺口」（11-05 深审计 A1~A3 已证：登记协议只有"加债要记"，"减面要缩"靠自觉，856 修过一轮但无常设机制）。
- **选型**：**线性 roadmap**（收口型）。不选持续闭环：防回退已由既有门禁棘轮承担（scanner-baselines / duplicates-baseline / knip-baseline / residue-whitelist / oversized-exemptions / deps-baseline 六链只减不增），本轨补的是**存量收缩与纪律机制化**，一轮有界推进可收口；门禁棘轮 Cross-Cutting 条款承接防回退。

## 目的

本文件是"元模型重构后治理持续化"轨道的阶段索引与状态面（guide §Structure）。AI 或维护者读完 Phase Status 即知各工作项 `todo`/`planned`/`done`。

终态定义（六条，全部达成即轨道收口）：

1. **完成态约定归一**：`docs/plans/` 完成态表述单一约定在案（guide 或工具层裁决落字），三种并存形态（legacy 无字段 / frontmatter `status: completed` / active+收据）不再新增分歧点；`knip.json` 已退役 mall-mobile 工作区行清除。
2. **duplicates 门禁语义有效**：比率阈值失活形态（8% vs live ~2.37%）经裁决改造（语义改造方案 plan 内定、人工确认后落），基线收缩至 live 分族裁决值（"declaration table inherent shape"等族逐一归因）。
3. **scanner 存量一轮收缩**：四大族（react19-optimization-candidates / discover-audit-suspects / find-async-without-failure-path / find-styling-suspects，2026-12-05 登记 705/1063/511/252）各完成一轮收缩轮（逐条处置：修复/登记裁决/维持+理由），族计数较起点净下降且归因注记在案。
4. **oversized 500+ 零悬置**：全仓 294 个超 WARN 文件逐一裁决三分——拆分立项（GV-4b 波次执行）/ 豁免续期（附理由+重开条件）/ 驳回（附理由），零"既无豁免更新也无裁决"的悬置态；新豁免只减不增；拆分类波次全部执行完毕（波次数由 GV-4a 裁决、人工确认记录在案〔R1 M5〕）。
5. **登记基线对称纪律机制化**：「退役/删除面必须收缩对应登记」成文为常设协议（guide 或 registry 协议层，形态 plan 内定、人工确认记录在案〔R1 M5〕），并配机器可执行的复查入口（清单化或门禁化）；11-05 A1~A3 失真模式不再依赖自觉。
6. **触发器型 deferral 台账化**：全仓 `Successor Required: yes` / Deferred-with-trigger 项集中登记为触发器台账（落点 plan guide 或独立 registry，形态 plan 内定、人工确认记录在案〔R1 M5〕），配周期复查纪律；现状 T4-4 / M4b×3 / M0（已裁决）等散落指针收敛到单一台账。

## Phase Status

> **这是全文件唯一的动态状态区。更新状态只改这里。** 状态流转：plan 通过独立 draft review → `todo` 改 `planned`；plan 通过 closure audit → `planned` 改 `done`（不得提前）。一个 plan 对应本文一个工作项；执行顺序 = 本列表顺序（AI 不得重排、不得跳项）。

- GV-1. 完成态约定归一 + 编排簿记清理（三形态归一裁决落字 + knip.json mall-mobile 行清除）: `done`（2026-12-05 closure audit accepted，plan `docs/plans/2026-12-05-gv1-completion-convention-plan.md`）
- GV-2. duplicates 门禁语义改造 + 存量分族裁决收缩: `done`（2026-12-05 closure audit accepted，plan `docs/plans/2026-12-05-gv2-duplicates-semantics-shrink-plan.md`）
- GV-3. scanner 四大族存量收缩轮: `done`（2026-12-06 closure audit accepted，plan `docs/plans/2026-12-05-gv3-scanner-four-family-shrink-plan.md`；async 族零净下降为显式裁决缺口）
- GV-4a. oversized 500+ 全量处置台账（294 WARN 逐文件三分裁决，零悬置）: `done`（2026-12-06 closure audit accepted，plan `docs/plans/2026-12-05-gv4a-oversized-adjudication-ledger-plan.md`；live 297 WARN/10 ERROR，307 行全裁决 59 split/25 exempt/223 rejected，10 波次队列在案）
- GV-4b-D1. 拆分波次 D1（声明表族 6 文件，slots-split 模板，队列事实源 = GV-4a plan Wave Queue）: `done`（2026-12-07 closure audit accepted，plan `docs/plans/2026-12-06-gv4b-d1-declarations-split-plan.md`；指纹逐位一致 + 五包单测 + 门禁全绿）
- GV-4b-D2. 拆分波次 D2（声明表族 5 文件，slots-split 模板）: `todo`
- GV-4b-R1. 拆分波次 R1（renderers/data 表格面 8 文件，hook 化先例）: `todo`
- GV-4b-R2. 拆分波次 R2（renderers/form-advanced 8 文件）: `todo`
- GV-4b-R3. 拆分波次 R3（renderers/form 4 文件）: `todo`
- GV-4b-R4. 拆分波次 R4（renderers/scheduling+layout+ai 6 文件）: `todo`
- GV-4b-R5. 拆分波次 R5（renderers/basic+content+graph+industrial 7 文件）: `todo`
- GV-4b-G1. 拆分波次 G1（designer 画布/面板 5 文件）: `todo`
- GV-4b-G2. 拆分波次 G2（designer 报表/表格面 4 文件）: `todo`
- GV-4b-I1. 拆分波次 I1（infra 大型面板 6 文件）: `todo`
- GV-5. 登记基线对称纪律 + 触发器台账机制化: `todo`

## 框架/平台复用

不重建以下既有能力，各 plan 直接引用：

- **六链棘轮门禁**：scanner-baselines / duplicates-baseline / knip-baseline / deps-baseline / residue-whitelist / oversized-exemptions——收缩动作的全部落点已门禁化，GV-2/3/4 只做收缩与裁决，不做新门禁基建。
- **slots-split 判别先例**：函数安全结构指纹（`_tmp/slots-split/snapshot-definitions.mts`）+ 逐文件验证协议——GV-4b 拆分类裁决的现成模板。
- **plan guide / closure audit / 共识审查纪律**：本轨全部工作项沿用既有 plan 生命周期，无需新流程。
- **2026-11-05 深审计 F-A 根因分析**：GV-5 的设计输入，不重复归因。
- **E3 e2e 迁移轨**：e2e known-good 基线由其承接（见显式排除清单），本轨不重复登记。

## 当前基线（2026-12-05 实测，live 树 = 提交 `dd7414823` 后）

- **完成态三形态并存**：legacy 计划无 status 字段（~1071 份）；4 份计划 frontmatter `status: completed`（e3 wave12/wave13、wt10、flux-delivery-hardening——非 `tools/plan-status.mjs` 合法值域 `draft|active|held|cancelled|superseded|deferred`，读取端容忍〔R1 M1 勘正：非 wave12 单例〕）；MMR/近期计划 `status: active` + 完整收据链 + 正文 `> Plan Status:` 行。`knip.json` 仍列已退役 mall-mobile 工作区（2026-10-30 退役）。
- **duplicates**：门禁为**双语义**（`scripts/check-duplicates.mjs:21-33`）——比率阈值 8% 兜底（失活：live ~2.38%）+ **绝对计数棘轮（活跃约束）**：live 578 clones / 2.38%（8561/359726 行，HEAD `cc2b14be9` 复测；拟制时点 576/2.37% 属快照漂移〔R1 M2〕），基线 585 / 2.45%（2026-12-01），余量仅 ~7；计数棘轮正是为"比率走平而计数 +31% 增长"补设（baseline `_note` 在案）。真正的开口=比率阈值是否收紧（8%→裁决值）+ 计数基线收缩至 live 并分族归因（M1b slots 迁移贡献 ~35 clones，"declaration table inherent shape"族）。
- **scanner 四大族**（scanner-baselines.json 登记=2026-12-05）：find-react19-optimization-candidates 705 / discover-audit-suspects 1063 / find-async-without-failure-path 511 / find-styling-suspects 252。
- **oversized**：294 WARN（>500）/ 10 ERROR（>700，均豁免）/ 10 豁免；>500 行非测试源文件定义化实测（2026-12-05，R1 MA-1 勘正——拟制时点"77"不可复现）：`*renderers*` 包名 **70** 个（flux-renderers-\* 狭义 60），全仓非测试 **120** 个（slots 拆分先例已证明声明表/组件两类均可机械拆分至 <500）。
- **登记对称性缺口**：基线协议只强制"加债要记"（registry reRegistrationNotes），"减面要缩"无常设检查点（11-05 A1~A3 实证 ~119 单位容忍已删面；856 收缩一轮后 12-05 本轨前序计划又手工收缩一轮——两轮均靠临场自觉）。
- **触发器台账现状**：T4-4（M5 plan）/ M4b×3（M4b plan Closure）/ M0 CRUD（已裁决 watch-only）散落各 plan；无集中台账、无周期复查机制（M0 触发器过窗未评估即实证）。

## Phases 表

| 工作项                         | 状态                                                                         | Owner 事实源                  | 依赖                                             | 复用                                 | Plan                                                             |
| ------------------------------ | ---------------------------------------------------------------------------- | ----------------------------- | ------------------------------------------------ | ------------------------------------ | ---------------------------------------------------------------- |
| GV-1 完成态归一+簿记清理       | `done`                                                                       | 分析报告勘误节 + 本文件基线节 | 无                                               | plan-status 工具语义                 | docs/plans/2026-12-05-gv1-completion-convention-plan.md          |
| GV-2 duplicates 语义+收缩      | `done`                                                                       | 分析报告 P2-2 + 11-05 A2      | 无                                               | duplicates-baseline 门禁             | docs/plans/2026-12-05-gv2-duplicates-semantics-shrink-plan.md    |
| GV-3 scanner 四族收缩          | `done`                                                                       | 分析报告 P2-3                 | 无（可与 GV-2 并行，执行顺序仍按列表）           | scanner-baselines 棘轮               | docs/plans/2026-12-05-gv3-scanner-four-family-shrink-plan.md     |
| GV-4a oversized 处置台账       | `done`                                                                       | 分析报告 P2（294 WARN 数据）  | 建议在 GV-3 后（scanner 收缩可能改变行数归属面） | slots-split 先例                     | docs/plans/2026-12-05-gv4a-oversized-adjudication-ledger-plan.md |
| GV-4b 拆分执行波次             | `todo（聚合行——状态见 GV-4b-D1..I1 波次项，随波次收口机械汇总，不独立更新）` | GV-4a 裁决产出                | GV-4a（波次范围由其裁定；每波一个 plan）         | slots-split 先例（指纹判别+hook 化） | —                                                                |
| GV-5 对称纪律+触发器台账机制化 | `todo`                                                                       | 11-05 F-A + 分析报告 §六      | GV-1~GV-4b（沉淀其执行经验）                     | 既有 registry 协议                   | —                                                                |

## Phase Details（交付范围，无实现步骤）

- **GV-1 完成态约定归一 + 编排簿记清理**：三形态归一的裁决与落字（归一方向 plan 内定、报维护者确认后执行——涉及 guide 维护职权）；`knip.json` mall-mobile 工作区行清除；`docs/plans/` 内 `status: completed` 非法值实例按归一结论处置。达成证据=归一结论在 guide/工具层落字 + 全仓完成态表述单一化（`--list`/`--unfinished` 全量扫描无非法值实例——`--check` 为单文件工具〔R1 M4 勘正〕，全量口径用 list 族）。
- **GV-2 duplicates 比率阈值裁决 + 计数基线收缩**：前提勘正（R1 MA-2）——门禁已双语义、计数棘轮为活跃约束；本项实际范围=①比率阈值 8% 兜底收紧/移除的裁决（方案 plan 内定、人工确认后落）；②计数基线 585→live（~578）收缩 + live clones 分族归因裁决（inherent-shape 族、可收缩族分类）。达成证据=裁决落字（方案人工确认记录在案〔R1 M5〕） + 基线=live + 分族归因注记在案。
- **GV-3 scanner 四大族收缩轮**：react19/discover/async/styling 四族各一轮逐条（或抽样+同族外推）处置——修复 / 登记裁决（白名单制沿用 residue 先例）/ 维持+理由注记；族计数净下降为达成证据。**批内部分批**（四族一个 plan 内四个 phase，防"同形机械兄弟拆 N 个工作项"反模式）。达成证据=四族计数净下降 + 归因注记 + 门禁零新增红。
- **GV-4a oversized 全量处置台账**（R1 MA-3 预拆：裁决与执行分离，台账=一个 plan）——294 WARN 文件逐文件三分裁决：**拆分立项**（进 GV-4b 波次队列；声明表类沿 slots-split 模板、组件类沿 hook 化先例；优先 `*renderers*` 包 70 个非测试 >500 文件）/ **豁免续期**（理由+重开条件，注记格式沿 OVERSIZED_EXEMPTIONS）/ **驳回**（理由落字）。达成证据=零悬置态（每文件有归属裁决）+ GV-4b 波次队列在案 + 豁免清单只减不增 + gate exit 0。
- **GV-4b 拆分执行波次**：按 GV-4a 立项队列逐波执行（**波次粒度=一个 plan**——slots-split 先例：5 文件即需专属判别装备+两轮审查+全链审计，70+ 拆分类必须分波）；每波达成证据=该波文件 <500 + 判别绿 + 豁免同步删除。波次数与分组由 GV-4a 裁决定，经人工确认后落。
- **GV-5 对称纪律 + 触发器台账机制化**：「退役/删除面→登记收缩」协议成文（落 guide 或 registry `_header` 协议层）+ 复查入口机制化（形态三选一：退役事件清单协议 / 周期性基线诚实性复查门禁 / registry notes 对称字段，plan 内定）；触发器台账落位（全仓 Deferred-with-trigger 项集中登记 + 周期复查纪律成文）。达成证据=协议与台账在案 + M0 过窗失察模式有机制性防复发路径。

## 依赖图

```mermaid
graph TD
    GV1[GV-1 完成态归一+簿记清理] --> GV5[GV-5 对称纪律+触发器台账]
    GV2[GV-2 duplicates 语义+收缩] --> GV5
    GV3[GV-3 scanner 四族收缩] --> GV4a[GV-4a oversized 处置台账]
    GV3 --> GV5
    GV4a --> GV4b[GV-4b 拆分执行波次]
    GV4a --> GV5
    GV4b --> GV5
```

执行顺序 = Phase Status 列表顺序（GV-1 → GV-5）；依赖图与列表冲突时以列表为准。

## Cross-Cutting（全程约束）

1. **棘轮只减不增**：六链基线/豁免在本轨内只允许收缩；任何增长须逐条归因并经人工确认（沿用既有门禁语义，零静默 `--update-baselines`）。
2. **裁决留痕**：GV-2/3/4 的每条"维持/驳回"裁决必须落字（文件+理由），不接受口头维持——本轨的核心产出是消灭悬置态。
3. **e2e 边界**：e2e 全量红漂移与 known-good 基线归 E3 迁移轨（`docs/plans/2026-11-24-e3-batch-migration-wave14-plan.md` 等），本轨不登记、不执行、只在验收时引用其结论。
4. **已裁决项不回锅**：variant-field 测试文件（watch-only 维持）、M0 CRUD deferral（watch-only 已裁决）、M3 retained 通道面（契约保留）——有归属的挂起项不在本轨重复裁决，GV-5 台账化时以指针收录。
5. **验证基线**：每个工作项收口 = 五门禁全绿 + 零新增红（登记制披露继承红）；纯 docs/registry 类工作项可按 plan guide 最小验证域执行。
6. **提交格式**：本轨提交前缀 `refactor(arch-governance): <description>` 或按改动面选用 `docs(...)/chore(...)`（本轨无 mission.json，无 mission 逐字符约束〔R1 M8 勘正〕）；e2e 未重跑须在提交信息披露、不声明 full-green。

## 显式排除清单（防"静默遗漏"误读）

- e2e 全量红漂移 / e2e known-good 基线（E3 轨在办，Cross-Cutting 3）。
- T4-4 signal projection、M4b context 聚合三项残余（profiler 触发器型，MMR 收口节台账收录，触发条件未满足不执行）。
- variant-field-owner-contract.test.tsx（watch-only 维持，豁免理由未被推翻）。
- 元模型残余/词汇债（RM/MMR 双波已机器化收口，`check:audit-renderer-metamodel-residue` 持续守卫；复发走其白名单协议，不入本轨）。
- 包内 type-only 依赖环 53 条（P2-5：deps-baseline 已诚实登记且 12-05 收缩至 live 63→53；workspace 协议环=0 为结构健康指标；后续收缩归各触碰对应文件的 plan，不入本轨单独立项）。
- 并行会话共享树的门禁归因成本（分析报告 §六 4：属常设披露纪律，由 gate notes/提交信息披露协议承接，非本轨工作项）。
- 行为级运行时正确性深审（arm 审计-修复轮常设机制承接，r7 已收官）。
- 分析报告 §五 P3 各项（已声明挂起/既定成本，非缺陷）。

## Rule

- 拟制与更新依 `docs/backlog/00-roadmap-authoring-guide.md`；本文件的任何修订（工作项增删/重排/范围变更）必须经独立 fresh 子 agent 共识审查至通过，审查记录追加至 Header。
- 状态只改 Phase Status；Phases 表状态列为 guide 规范模板列，随 Phase Status 同一编辑机械同步，不构成第二状态面；终态定义六条全达成时按 guide「Completion: Bugs And Lessons Summary」收口并在当日 log 记录结论。
- 事实论证不在本文重复——引用事实源（分析报告 §五/§六、11-05 深审计 F-A、两份前序计划）；任一事实源勘误时本文同步核对受影响工作项。
- 本文行号/计数锚点为拟制时点快照（2026-12-05，HEAD `dd7414823`），各工作项 plan 拟制时必须对 live code 重新枚举，不得照抄。
- AI 不得发明或重排工作项；工作项增删先报人工确认，随后按共识审查纪律审查至通过。
- 本轨无 mission.json（mission driver 已退役）：编排状态以本文件 Phase Status 为唯一权威载体，work-item 编号 `GV-<n>` 直接用于 plan frontmatter（`mission: architecture-governance`；本轨工作项与 plan 一一对应，无 WI 细分〔R1 M8 勘正〕）。
