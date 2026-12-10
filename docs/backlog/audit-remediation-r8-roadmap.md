# 审计-修复路线图 R8（arm8）

> 最后更新：2026-12-06 · 来源：`docs/skills/audit-remediation-roadmap-authoring-prompt.md`（含保护区全量授权条款）· 按 `docs/skills/roadmap-and-mission-authoring-with-consensus-review.md` 产出（共识审查记录见文末）
> 前序：r1 `docs/backlog/audit-remediation-roadmap.md`（收官）→ r2（收官）→ r3（2026-12-01）→ r4（2026-12-03）→ r5（2026-12-03）→ r6（2026-12-04，5 P0 + 43 P1）→ r7 `docs/backlog/audit-remediation-r7-roadmap.md`（2026-12-05 收官，交付提交 `1cbc8e1e9` full-green：typecheck/build/lint 48/48、pnpm test 91/91 tasks ~18239 cases、56 静态门禁 PASS、test:scripts 342 绿）。
> 工作项状态的唯一权威 = 本文 Phase Status 表。

## 目的

遵循 `docs/backlog/00-roadmap-authoring-guide.md`，执行第八轮**差异化**审计-修复闭环（arm8）。r7 已全量收官；本轮不做全仓重复扫描，聚焦四类增量信号：

1. **静态门禁基线核验与治红（MR0.1）**：r7 收官后新合入增量（`e8083d11c` nop-debugger frozen protocol `record.resume` v1.1 plan 2606、`b7c6c8b88`/`cc2b14be9` plan 2608 FT5.2/FT1.2/FT5.1、`d289a9fa8` 5 个 slot-declaration 超限文件拆分并删除豁免、`d63677c5e` MMR 收官基线收缩、`c2db0fbce` GV-1 完成约定归一）可能移动 scanner-baselines/knip 基线；非短路逐项复跑主门禁 56 项（`check:*` 全量 57 个去除 `check:duplicates:detail` 子查询）+ `pnpm test:scripts`，任何非在飞变红门禁治红（不调高基线，除非有明确契约记录）。**注意**：当前工作树存在并行会话在飞 WIP（kanban/calendar/spreadsheet/table 修复面），基线实测须标注 WIP 状态，WIP 引起的瞬态计数不立项不治红。
2. **增量与复核深度审计（MA1）**：
   - MA1.1 — r7 基线（`1cbc8e1e9`）之后新合入且未经审计的代码：`nop-debugger` frozen protocol `record.resume`（FT4.4）+ 服务端归因组件/span 互跳/并行分支折叠（plan 2608 Phase 1–2）、5 个 slot-declaration 文件拆分回归面（`d289a9fa8`）。用 `deep-audit-prompts.md` 维度 06/07/19/21/22/23 深审。
   - MA1.2 — arm7 R1–R5 修复批次复核审计：19 项 P1 finding 中 done 的修复正确性、先红后绿回归测试有效性、**全仓同族类别清扫完整性**（是否漏修兄弟路径）、修复是否引入新缺陷；含 4 项"驳回"裁决的抽查复核（`P1-MA3.3b-002`、`MA31a-B5-004`、`MA31a-B1-007`、`MA31a-H-012`）。
   - MA1.3 — 高残留密度包簇 fresh 深挖：arm7 Deferred 区（P2×33 / P3×54）中密度最高的 `flux-test-server`/`flux-test-driver` 测试基建与 `nop-debugger*` 平台工具簇，使用 21–23 维 + 06/07/19 维，显式避让 `arm7-index.md` Deferred 区已登记条目（不重复报告）。
3. **开放式对抗审计（MA2）**：`open-ended-adversarial-review-prompt.md` 多轮信号驱动（独立目录 `docs/analysis/2026-12-06-arm8-open-audit-*/` 按轮落盘，直至零新高价值发现），视角与 arm7 两轮（infra-core 并发、security-smell）显式错开：MA2.1 采用**组合爆炸 + 10x 规模 + 契约考古**视角审产品渲染管线与 schema 编译面；MA2.2 采用**生命周期追踪者 + 异常路径侦探 + 时序攻击者**视角审 arm7 修复引入面与 2606/2608 增量的资源销毁/错误传播/事件时序。
4. **复杂页面 UI/UX 详细审计（MA3）**：`ui-ux-audit-prompt.md`（A–O 全维 + 四强制协议）真机程序化取证（desktop 1440×900 + narrow 800×900 / 移动 390×844，light/dark 双态显式回读），覆盖 `complex-pages-entries.ts` 64 页中**从未被逐页走查的最后 18 页**（arm3 清单级 sweep、arm4–arm6 逐页、arm7 46 页均未覆盖），按域分 2 子批（单批 ≤10 页）：
   - MA3.1a — 数据/办公/平台域（9）：`airtable-grid` / `notion-database` / `standard-crud` / `stripe-payments` / `bisheng-build` / `doc-ocr-workbench` / `pih-workspace` / `wms-wave-picking` / `mes-shopfloor-board`。
   - MA3.1b — SaaS/流程/看板域（9）：`antdpro-dashboard` / `antdpro-form-step` / `approval-tasks` / `cal-booking` / `crm-customer-360` / `iot-geofence-videowall` / `linear-board` / `linear-issues` / `sundial-workbench`。
   - 完成后 64 页全部实现逐页走查覆盖（本轮收官即达成全量覆盖里程碑）。
5. **P0/P1 彻底修复与验证闭环（MR1.0 → R1..Rn → MV → MG）**：P0 走即时通道当即修复；确认 P1 经跨维度去重裁决展开为 `R1..Rn` 先红后绿修复（强制全仓同族类别清扫）；MV 全量验证 + 非短路门禁 + 受修页面真机复测 + 独立 fresh 子代理 cold closure audit；MG 完成 bugs/lessons 评估、日志与收官。

范围纪律：**P0 必即时修复，确认 P1 全部修复（含 UI/UX A–O 级功能/可达/布局/对比度阻断）**；P2/P3 完整逐 ID 登记至 `docs/audits/arm8-index.md` Deferred 区不遗漏；arm7 Deferred 区条目本轮只登记不立项；arm6 及更早 Deferred 不重开。

## Phase Status

| Work Item | 名称                                                                                                                                                                                 | Status                                                                                                                                 |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| M0        | 审计编排基线（roadmap + 维度矩阵 + 主索引 + 门禁基线实测 + 独立 fresh 子代理共识审查）                                                                                               | `done`（2026-12-06，R1 严格口径 `needs-revision`〔M1 mission commitFormat + m1–m3 注记〕修订后 **`approved`**，见 §共识审查记录）      |
| MR0.1     | 非在飞变红静态门禁治红（主门禁 56 项 `check:*`〔57 去除 duplicates:detail 子查询〕+ `test:scripts` 基线核验；WIP 在飞瞬态标注不立项）                                                | `done`（2026-12-06，56/56 PASS + test:scripts 343 绿；duplicates:detail 非门禁归因维持，零治红项）                                     |
| MA1.1     | 深度审计—r7 后新合入未审计增量（nop-debugger 2606/2608、slot-declaration 拆分回归面）                                                                                                | `done`（2026-12-06，0 P0 / 1 P1 / 4 P2 / 4 P3；slot-declaration 拆分零发现）                                                           |
| MA1.2     | 复核审计—arm7 R1–R5 修复批次（19 P1：正确性 / 回归有效性 / 类别清扫完整性 / 驳回裁决抽查）                                                                                           | `done`（2026-12-06，15/15 修复 pass + 4 驳回全维持 + 1 P3）                                                                            |
| MA1.3     | 深度审计—高残留密度包簇 fresh 深挖（测试基建 / nop-debugger 平台工具；21–23+06/07/19 维；避让 arm7 Deferred）                                                                        | `done`（2026-12-06，每簇 2 轮收敛，0 P0 / 0 P1 / 2 P2 / 8 P3）                                                                         |
| MA2.1     | 开放式对抗审计—组合爆炸/10x 规模/契约考古视角（`docs/analysis/2026-12-06-arm8-open-audit-pipeline/` 多轮迭代直至零新高价值发现）                                                     | `done`（2026-12-06，4 轮收敛，0 P0 / 0 P1 / 5 P2 / 6 P3 + 1 观察）                                                                     |
| MA2.2     | 开放式对抗审计—生命周期/异常路径/时序视角审 arm7 修复面 + 2606/2608 增量（`docs/analysis/2026-12-06-arm8-open-audit-lifecycle/`）                                                    | `done`（2026-12-06，4 轮收敛，0 P0 / 2 P1 / 4 P2 / 6 P3）                                                                              |
| MA3.1a    | UI/UX A–O 详细审计—数据/办公/平台域 9 页（airtable/notion/crud/stripe/bisheng/ocr/pih/wms-wave/mes-shopfloor）                                                                       | `done`（2026-12-06，0 P0 / 2 P1 / 7 P2 / 19 P3）                                                                                       |
| MA3.1b    | UI/UX A–O 详细审计—SaaS/流程/看板域 9 页（antdpro-dash/step/approval/cal-booking/crm360/geofence/linear-board/issues/sundial-workbench）                                             | `done`（2026-12-06，0 P0 / 2 P1 / 5 P2 / 11 P3）                                                                                       |
| MR1.0     | 跨维度 P1 裁决与修复展开器（汇总 MA1–MA3 全部发现至 `arm8-index.md`、去重并案、对照 `reopened-design-decisions-and-audit-adjudications.md`、向 Phase Status 追加零重叠 `R1..Rn` 行） | `done`（2026-12-06，7 项确认 P1〔1 并案 + 1 升级〕，展开 R1–R4；arm7 Deferred 与已裁定项零重开）                                       |
| R1        | 修复冻结协议双声明漂移 2 项 P1（`P1-MA1.1-001`≡MA2.2 F-01 并案：TS 消费面 17→18 + 对账门禁；`P1-MA2.2-002` F-02：GRACE enum 状态机矛盾）                                             | `done`（2026-12-06，5 测试先红后绿，nop-debugger 399/399，typecheck 48/48；顺带收口 MA1.1r7-002/003/004）                              |
| R2        | 修复产品管线 1 项 P1（`P1-MA2.1-001↑` AR8-01 P2→P1 升级：createHostActionProvider payload `type` 判别键劫持 designer 命令路由）                                                      | `done`（2026-12-06，flux-core 872/872 + typecheck 48/48，先红后绿，同族清扫有据）                                                      |
| R3        | 修复数据/办公域页 2 项 P1（`P1-MA3.1a-001` airtable 窄口 summary bar 遮挡数据区；`P1-MA3.1a-023` doc-ocr dark 白字浅底不可读）                                                       | `done`（2026-12-06，3 红后 5 绿；真机复测 elementsFromPoint 达标 + cr 8.37；playground 671/672，唯一失败为 R4 在飞红测试）             |
| R4        | 修复 SaaS/流程域页 2 项 P1（`P1-MA3.1b-008` crm-360 活动日历重入竞态空态；`P1-MA3.1b-019` sundial-workbench 待办 checkbox 受控 setter 断裂）                                         | `done`（2026-12-06，两根因均经诊断改判后修复；真机探针达标；受影响 6 包全绿 + typecheck 48/48）                                        |
| MV        | 全量验证（`typecheck`/`build`/`lint`/`test` + `test:scripts` + 非短路门禁核验 + 受修复杂页真机复测 + 独立 fresh 子代理 cold closure audit）                                          | `done`（2026-12-06，typecheck/build/lint/91 tasks + 56 门禁全绿，净增量 0；报告 `2026-12-06-arm8-MV-full-verification.md`）            |
| MG        | Guard 沉淀与收官（bugs/lessons 评估与落盘 + `_tmp/arm8-*` 清理 + `docs/logs/2026/12-06.md` + 主索引 100% 追溯闭环）                                                                  | `done`（2026-12-06，bugs/100 新增 + \_tmp/arm8-\* 清理 + 本日志 + 索引 100% 追溯闭环；closure audit pass-with-minors 3 Minors 已处置） |

## Owner Docs 与 Skill 映射

| Work Item     | Owner Docs                                                                                                                                  | Dependencies         | Skills                                                                             |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- | ---------------------------------------------------------------------------------- |
| M0            | `docs/backlog/00-roadmap-authoring-guide.md`, `docs/skills/roadmap-and-mission-authoring-with-consensus-review.md`                          | —                    | `audit-remediation-roadmap-authoring-prompt.md`                                    |
| MR0.1         | `docs/architecture/flux-runtime-module-boundaries.md`, `docs/architecture/renderer-runtime.md`                                              | M0                   | `code-quality-audit-prompt.md`, `test-first-implementation-prompt.md`              |
| MA1.1         | `docs/architecture/renderer-env.md`, `docs/architecture/security-design-requirements.md`, `docs/architecture/flux-test-runner-v2-daemon.md` | M0                   | `deep-audit-prompts.md`, `code-quality-audit-prompt.md`                            |
| MA1.2         | `docs/audits/arm7-index.md`, `docs/architecture/renderer-runtime.md`                                                                        | M0                   | `deep-audit-prompts.md`（21–23 维）, `diff-standards-and-spec-review-prompt.md`    |
| MA1.3         | `docs/architecture/flux-test-runner-v2.md`, `docs/architecture/renderer-runtime.md`                                                         | M0                   | `deep-audit-prompts.md`, `unit-test-logic-and-contract-coverage-audit-prompt.md`   |
| MA2.1         | `docs/architecture/flux-core.md`, `docs/references/reopened-design-decisions-and-audit-adjudications.md`                                    | M0                   | `open-ended-adversarial-review-prompt.md`                                          |
| MA2.2         | `docs/architecture/security-design-requirements.md`, `docs/references/reopened-design-decisions-and-audit-adjudications.md`                 | M0                   | `open-ended-adversarial-review-prompt.md`, `workaround-code-smell-audit-prompt.md` |
| MA3.1a–MA3.1b | `docs/architecture/styling-system.md`, `docs/architecture/playground-experience.md`                                                         | M0                   | `ui-ux-audit-prompt.md`, `complex-component-display-operability-audit-prompt.md`   |
| MR1.0         | `docs/audits/arm8-index.md`, `docs/references/reopened-design-decisions-and-audit-adjudications.md`                                         | MA1.1–MA3.1b         | `implementation-contract-review-prompt.md`                                         |
| MV            | `docs/audits/arm8-index.md`, `docs/audits/00-audit-execution-guide.md`                                                                      | MR0.1, MR1.0, R1..Rn | `diff-standards-and-spec-review-prompt.md`                                         |
| MG            | `docs/guides/bug-fix-note.md`, `docs/logs/00-log-writing-guide.md`（产出 `docs/logs/2026/12-06.md`）                                        | MV                   | `doc-evaluation.md`                                                                |

## Work Item Details

- **M0**：产出三件套（本路线图、`arm8-scope-and-dimension-matrix.md`、`arm8-index.md` 骨架 + 基线区实测），经独立 fresh 子代理共识审查至 `approved`（见 §共识审查记录）。
- **MR0.1**：非短路逐项复跑 56 项 `check:*` + `pnpm test:scripts`；非在飞变红门禁治红（先红后绿），不调高基线；在飞 WIP 瞬态红逐项归因并登记，不立项。产出 `docs/audits/2026-12-06-arm8-MR0.1-*.md`。
- **MA1.1–MA1.3**：各产出 `docs/audits/2026-12-06-arm8-MA1.<x>-*.md`。遵循 `deep-audit-prompts.md` 共享前缀 + 迭代深挖 + 独立复核；所有 P0/P1 候选逐条核对 live code；显式核查 `docs/skills/README.md §已知失败模式` 10 条；MA1.2 必须逐条对照 arm7-index P1 索引验证闭环声明并对 4 项驳回裁决做抽查复核；MA1.3 必须先读 `arm7-index.md` Deferred 区并显式避让。发现 P0 走即时通道（就地修复或异步注入 plan）并补先红后绿回归测试。
- **MA2.1–MA2.2**：遵循 `open-ended-adversarial-review-prompt.md` 落盘规则：各自独立目录下按轮写 `round-01.md`…，信号驱动跨边界深挖，循环直至某轮零新高价值发现后汇总至 `docs/audits/2026-12-06-arm8-MA2.<x>-*.md`；先扫 `docs/analysis/` 既有对抗报告去重。发现 P0 走即时通道。
- **MA3.1a–MA3.1b**：启动 playground dev server，对所列页面逐页执行 `ui-ux-audit-prompt.md` A–O 全维 + 四强制协议（P-1 computed/DOM 取证、P-2 light/dark 显式回读、P-3/P-4 视触发执行），desktop 1440×900 + 相应窄视口（数据/办公/SaaS 页 800×900），产出 `docs/audits/2026-12-06-arm8-MA3.1<x>-*.md`；P0（白屏/崩溃/核心回路阻断）走即时通道；临时脚本与截图置 `_tmp/arm8-ma3*/` 并在复测后清理。
- **MR1.0**：汇总 MA1–MA3 全部发现至 `arm8-index.md`，跨维度去重并案，剔除误报与已裁定项，向 Phase Status 追加零重叠 `R1..Rn` 行；随后逐批先红后绿修复（强制全仓同类兄弟类别清扫）。
- **MV**：全量 `pnpm typecheck`/`build`/`lint`/`test`/`test:scripts` + 非短路 56 项门禁核验（对比 M0 基线，arm8 自有改动净增量 ≤ 0）；对受修 UI/UX 页面真机复测；派独立 fresh 子代理 cold closure audit 落盘 `docs/audits/2026-12-06-arm8-closure-audit.md`，遇 Blocking 修复复审直至 pass。
- **MG**：逐项 record-note 评估（`docs/bugs/` 与 `docs/lessons/`），清理 `_tmp/arm8-*`，写 `docs/logs/2026/12-06.md` 全量总结，核对 `arm8-index.md` 100% 追溯闭环。

## 依赖图

```mermaid
graph LR
    M0[M0 审计基线] --> MR01[MR0.1 门禁基线]
    M0 --> MA11[MA1.1 增量深审]
    M0 --> MA12[MA1.2 修复复核]
    M0 --> MA13[MA1.3 残留深挖]
    M0 --> MA21[MA2.1 对抗-管线]
    M0 --> MA22[MA2.2 对抗-生命周期]
    M0 --> MA31a[MA3.1a UI/UX 9页]
    M0 --> MA31b[MA3.1b UI/UX 9页]
    MA11 --> MR10[MR1.0 裁决展开]
    MA12 --> MR10
    MA13 --> MR10
    MA21 --> MR10
    MA22 --> MR10
    MA31a --> MR10
    MA31b --> MR10
    MR10 --> R1[R1 平台/基建]
    MR10 --> R2[R2 产品管线]
    MR10 --> R3[R3 数据/办公页]
    MR10 --> R4[R4 SaaS/流程页]
    MR01 --> MV[MV 全量验证]
    R1 --> MV
    R2 --> MV
    R3 --> MV
    R4 --> MV
    MV --> MG[MG 沉淀收官]
    P0[P0 即时通道] -.异步注入.-> MV
```

## 横切关注点

- **执行模式（串行）**：Roadmap closed loop 按文档顺序取第一个 todo；实际执行 M0→MR0.1→MA1.1–MA3.1b→MR1.0→R1..Rn→MV→MG 串行。审计工作项（MA1.x/MA2.x/MA3.1x）互相独立、可并行派发子代理；R 批次间串行。
- **R\*.0 展开机制**：本路线图已内置 MR1.0 展开器；R1..Rn 行由 MR1.0 追加，属预声明的合法追加（不违反"AI 不发明工作项"）。
- **保护区已授权**：本轮允许修改全部保护区（`flux-core/src/`、Schema/contract validation、`ui/src/index.ts`、Renderer 定义、样式契约），修改后必须 `pnpm typecheck && pnpm build` 验证。
- **P0 即时通道纪律**：审计中发现 P0 必须当即处理（就地修复或异步注入 plan `docs/plans/2026-12-06-*-arm8-fix-*.md`），不得留到批量修复。
- **报告归档纪律**：报告命名 `2026-12-06-arm8-<milestone>-<cluster>-<dimension>.md`；产出即更新 `arm8-index.md`；修复完成即回填索引；Finding ID 体例 `P<级别>-<工作项>-<序号>`。
- **WIP 工作树纪律**：基线实测与 MV 验证均须区分"在飞 WIP 瞬态"与"非在飞真红"；arm8 修复不得吞并或回滚并行会话的未提交修复面。
- **审计 plan 的 BUILD_VERIFY**：审计 plan 不改代码时跑全量 `pnpm test`；含就地 P0 修复的 plan 必须先红后绿。
- **绿色基线保持**：MV 全量 `pnpm typecheck && pnpm build && pnpm lint && pnpm test` 必须通过；`pnpm check` 对比 M0 基线净增量 ≤ 0。

## 共识审查记录

- Round 1：独立 fresh 子代理（general-purpose，2026-12-06）评审结论严格口径 `needs-revision`（Blocker 0 / Major 1 / Minor 4）。M1（mission `commitFormat` 缺 `full-green verification`）已修订；m1（56/57 门禁口径注记）、m2（行 3 时态）、m3（plan 2606/2608 取证锚注记）随本轮修订落地；m4（R1–R4 同形批次）按 arm7 先例保留不合并。修订后 **`approved`**，启动 MR0.1。

## 规则

- 按 `docs/backlog/00-roadmap-authoring-guide.md §Writing Rules`：里程碑无状态；Phase Status 是唯一动态状态块；工作项粒度 = 单次交付可完成；AI 不重新仲裁优先级（结构性调整标记供人工审查）。
- 报告归档与 Finding ID 规则见横切关注点；`docs/audits/` 下非 `arm8-` 前缀文件为历史审计，本轮不修改。
- 范围纪律：只处理 P0/P1；P2/P3 登记 Deferred；arm7 Deferred 只登记不立项；已裁定项不重开。
