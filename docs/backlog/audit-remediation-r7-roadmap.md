# 审计-修复路线图 R7（arm7）

> 最后更新：2026-12-05 · 来源：`docs/skills/audit-remediation-roadmap-authoring-prompt.md`（含保护区全量授权条款）· 按 `docs/skills/roadmap-and-mission-authoring-with-consensus-review.md` 产出（经独立子代理共识审查）
> 前序：r1 `docs/backlog/audit-remediation-roadmap.md`（收官）、r2（收官）、r3（2026-12-01 收官）、r4（2026-12-03 收官）、r5（2026-12-03 收官）、r6 `docs/backlog/audit-remediation-r6-roadmap.md`（2026-12-04 收官，5 P0 即时闭环 + 43 P1 修复，MV + closure audit `pass-with-minors`）。
> 工作项状态的唯一权威 = 本文 Phase Status 表。

## 目的

遵循 `docs/backlog/00-roadmap-authoring-guide.md`，执行第七轮**差异化**审计-修复闭环（arm7）。r6 已于 2026-12-04 全量收官；本轮不做全仓重复扫描，聚焦四类增量信号：

1. **静态门禁基线核验与治红（MR0.1）**：r6 收官后新合入 `nop-debugger` frozen protocol v1（提交 `986ca9b78`，plan 2598）与 `flux-guide` delivery compiler plugins（提交 `99906c073`）等增量，非短路逐项复跑 40 项 `check:*` 门禁 + `pnpm test:scripts`，任何非在飞变红门禁治红（不调高基线，除非有明确契约记录）。
2. **增量与复核深度审计（MA1）**：
   - MA1.1 — r6 基线（`90e392a9b`）之后新合入且未经审计的代码（`packages/nop-debugger*` frozen protocol `record.*`、`flux-guide/scripts/delivery/*` compiler plugin 锁定等）用 `deep-audit-prompts.md` 相关维度深审。
   - MA1.2 — arm6 R1–R6 六个修复批次（43 P1）复核审计：修复正确性、先红后绿回归测试有效性、**全仓同族类别清扫完整性**（是否漏修兄弟路径）、修复是否引入新缺陷。
   - MA1.3 — 高残留密度包簇 fresh 深挖（r6 P2/P3 残留密度最高三簇：`flux-test-server`/`flux-test-driver` 测试基建、`nop-debugger*`/print/xlang 平台工具、领域 viz/ai/mobile 渲染器），使用 21–23 维（显示定位/集成接线/测试假绿）+ 06/07/19 维，显式避让 `arm6-index.md` Deferred 区已登记条目（不重复报告）。
3. **开放式对抗审计（MA2）**：`open-ended-adversarial-review-prompt.md` 多轮信号驱动（独立目录 `docs/analysis/2026-12-05-arm7-open-audit-*/` 按轮落盘，直至零新高价值发现）：MA2.1 核心管线并发/取消语义与 daemon/CDP 隔离边界的 r6 修复后残差；MA2.2 安全（XSS/原型污染/动态执行）与 R1–R6 修复引入面的补丁坏味全仓兄弟追踪 + `workaround-code-smell-audit-prompt.md`。
4. **复杂页面 UI/UX 详细审计（MA3）**：`ui-ux-audit-prompt.md`（A–O 全维 + 四强制协议）真机程序化取证（desktop 1440×900 + narrow/移动视口，light/dark 双态显式回读），覆盖 `complex-pages-entries.ts` 64 页中**从未被逐页走查**的页面（arm3 仅做侧栏清单级 sweep，arm4–arm6 逐页走查均未覆盖），按域分 6 子批（单批 ≤10 页，共识审查 M1 修订）：
   - MA3.1a — 企业域剩余页（6）：`mes-andon-material` / `mes-work-reporting` / `wms-pda-receiving` / `wms-stock-ledger` / `iot-ota-rollout` / `iot-telemetry-device`。
   - MA3.1b — 企业域剩余页（6）：`itam-asset-inventory` / `itam-depreciation-dashboard` / `crm-opportunity-kanban` / `crm-sales-dashboard` / `mall-distribution` / `mall-sku-picker`。
   - MA3.2a — SaaS 复刻次级页（7）：`linear-detail` / `linear-inbox` / `linear-projects` / `linear-settings` / `cal-confirm` / `cal-success` + Sundial `sundial-analytics`。
   - MA3.2b — SaaS 复刻次级页（10）：`antdpro-detail-advanced` / `antdpro-detail-basic` / `antdpro-form-basic` / `antdpro-form-dialog` / `antdpro-form-grouped` / `antdpro-list` / `antdpro-result` / `sundial-detail` / `sundial-settings` / `sundial-todo-dialog`。
   - MA3.3a — AI / 内容族页（7）：`ai-knowledge-chat` / `ai-ticket-console` / `ai-approval-trail` / `doc-hitl-inbox` / `business-document` / `content-landing` / `dashboard`。
   - MA3.3b — 表单族页（10）：`advanced-query` / `combo-editor` / `complex-form` / `form-wizard` / `dynamic-tabs` / `inline-edit-table` / `detail-subtables` / `master-detail` / `tree-crud` / `crud-views-export`。
   - 单批页数上限 ≤ 10（共识审查 M1 修订）。
5. **P0/P1 彻底修复与验证闭环（MR1.0 → R1..Rn → MV → MG）**：P0 走即时通道当即修复；确认 P1 经跨维度去重裁决展开为 `R1..Rn` 先红后绿修复（强制全仓同族类别清扫）；MV 全量验证 + 非短路门禁 + 受修页面真机复测 + 独立 fresh 子代理 cold closure audit；MG 完成 bugs/lessons 评估、日志与收官。

范围纪律：**P0 必即时修复，确认 P1 全部修复（含 UI/UX A–O 级功能/可达/布局/对比度阻断）**；P2/P3 完整逐 ID 登记至 `docs/audits/arm7-index.md` Deferred 区不遗漏；arm6 Deferred 区条目本轮不重复立项。

## Phase Status

| Work Item | 名称                                                                                                                                                                                 | Status                                                                                                                                                                                                                                                                                                                                                           |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M0        | 审计编排基线（roadmap + 维度矩阵 + 主索引 + 门禁基线实测 + 独立 fresh 子代理共识审查）                                                                                               | `done`（2026-12-05，R1 `needs-revision`→M1/m1–m3 修订后 approved）                                                                                                                                                                                                                                                                                               |
| MR0.1     | 非在飞变红静态门禁治红（56 项 `check:*` + `test:scripts` 基线核验；scanner-baselines 契约化重登记）                                                                                  | `done`（2026-12-05，`docs/audits/2026-12-05-arm7-MR0.1-static-gates-baseline.md`：56 门禁全绿 + test:scripts 339 绿）                                                                                                                                                                                                                                            |
| MA1.1     | 深度审计—r6 后新合入未审计增量（`nop-debugger` frozen protocol `record.*`、`flux-guide/scripts/delivery/*`、`99906c073`/`986ca9b78` 涉及包）                                         | `todo`                                                                                                                                                                                                                                                                                                                                                           |
| MA1.2     | 复核审计—arm6 R1–R6 修复批次（43 P1：正确性 / 回归测试有效性 / 类别清扫完整性 / 修复引入面）                                                                                         | `done`（2026-12-05，48/48 核对 pass；0 P0 / 0 P1 / 1 P2 / 4 P3）                                                                                                                                                                                                                                                                                                 |
| MA1.3     | 深度审计—高残留密度包簇 fresh 深挖（测试基建 / 平台工具 / 领域 viz-ai-mobile；21–23+06/07/19 维；避让 arm6 Deferred）                                                                | `done`（2026-12-05，0 P0 / 0 P1 / 3 P2 / 11 P3，14 项全新发现零重复）                                                                                                                                                                                                                                                                                            |
| MA2.1     | 开放式对抗审计—核心管线并发/取消 + daemon/CDP 隔离边界残差（`docs/analysis/2026-12-05-arm7-open-audit-infra-core/` 多轮迭代直至零新高价值发现）                                      | `done`（2026-12-05，4 轮收敛，0 P0 / 1 P1 / 4 P2 / 4 P3）                                                                                                                                                                                                                                                                                                        |
| MA2.2     | 开放式对抗审计—安全/XSS/原型污染 + 修复引入面补丁坏味兄弟追踪（`docs/analysis/2026-12-05-arm7-open-audit-security-smell/` 多轮迭代）                                                 | `done`（2026-12-05，3 轮收敛，0 P0 / 0 P1 / 3 P2 / 3 P3；P2-003 org-data-protocol 原型污染独立缺口转 MR1.0 裁决）                                                                                                                                                                                                                                                |
| MA3.1a    | UI/UX A–O 详细审计—企业域剩余页 6 页（MES/WMS/IoT）                                                                                                                                  | `done`（2026-12-05，0 P0 / 5 P1〔含 2 系统性〕 / 3 P2 / 6 P3）                                                                                                                                                                                                                                                                                                   |
| MA3.1b    | UI/UX A–O 详细审计—企业域剩余页 6 页（ITAM/CRM/Mall）                                                                                                                                | `done`（2026-12-05，0 P0 / 2 P1 / 4 P2〔1 watch-only〕 / 5 P3）                                                                                                                                                                                                                                                                                                  |
| MA3.2a    | UI/UX A–O 详细审计—SaaS 复刻次级页 7 页（Linear/Cal/Sundial-analytics）                                                                                                              | `done`（2026-12-05，0 P0 / 5 P1 / 5 P2 / 5 P3）                                                                                                                                                                                                                                                                                                                  |
| MA3.2b    | UI/UX A–O 详细审计—SaaS 复刻次级页 10 页（AntdPro/Sundial 次级）                                                                                                                     | `done`（2026-12-05，0 P0 / 1 P1 / 3 P2 / 7 P3）                                                                                                                                                                                                                                                                                                                  |
| MA3.3a    | UI/UX A–O 详细审计—AI/内容族页 7 页                                                                                                                                                  | `done`（2026-12-05，0 P0 / 1 P1 / 4 P2 / 6 P3）                                                                                                                                                                                                                                                                                                                  |
| MA3.3b    | UI/UX A–O 详细审计—表单族页 10 页                                                                                                                                                    | `done`（2026-12-05，0 P0 / 2 P1 / 2 P2 / 2 P3）                                                                                                                                                                                                                                                                                                                  |
| MR1.0     | 跨维度 P1 裁决与修复展开器（汇总 MA1–MA3 全部发现至 `arm7-index.md`、去重并案、对照 `reopened-design-decisions-and-audit-adjudications.md`、向 Phase Status 追加零重叠 `R1..Rn` 行） | `done`（2026-12-05：12 报告汇总，19 P1 确认零重叠〔含 MA2.2 P2-003 升级〕，展开 R1–R5）                                                                                                                                                                                                                                                                          |
| R1        | 修复测试基建安全 2 项 P1（`P1-MA1.1-001` worker pluginLoads 缓存键、`P1-MA2.1R2-01` gateway WS 凭据维度）                                                                            | `done`（2026-12-05，先红后绿：server 408 + driver 148 + test:scripts 342 全绿；类别清扫无同族残留，console `__console__` 面转 P2/P3 台账）                                                                                                                                                                                                                       |
| R2        | 修复产品数据完整性/安全 3 项 P1（`P1-MA2.2-003↑` org-data-protocol 原型污染、`P1-MA3.3b-001` inline-edit 取消回退、`P1-MA3.3b-002` master-detail 保存落表）                          | `done`（2026-12-05：①③先红后绿修复〔data 1195 全绿 + form 新测试绿；`flux-core` 补导出 `DANGEROUS_PATH_SEGMENTS`〕；②master-detail 在 jsdom 全链路未复现，以 jsdom 行为回归 + 真机 e2e 双层锁定；MV 复跑真机 e2e `1 passed / 8s` 未复现，终裁「驳回-降级为回归网」，审计读数疑探针时序伪影）                                                                     |
| R3        | 修复 SaaS 复刻页 6 项 P1（`P1-MA3.2a-001..005`、`P1-MA3.2b-001`）                                                                                                                    | `done`（2026-12-05，6/6 真机探针红→绿；`P1-MA3.2a-003` 裁定为 002 控件出卡的伴随后果 + 无障碍隐藏 input，随 002 收口并加结构回归门；antdpro 残影根因裁定为隐藏视口 transition 起点滞留，transition-property 收窄修复覆盖 9 页族；playground 657 用例全绿 + 新增 13 用例）                                                                                        |
| R4        | 修复企业域页 7 项 P1（`SYS-A2-001`、`SYS-C2-002`、`MA31a-B5-004`、`MA31a-B1-007`、`MA31a-H-012`、`P1-MA3.1b-001`、`P1-MA3.1b-002`）                                                  | `done`（2026-12-05：修复 4 项〔壳层 focus-visible 兜底、移动画布高度族 3 host 收口、crm 下钻 symbol 目标、小目标族 tree/stepper/date/textarea 24×24 全仓清扫〕；驳回 3 项为探针伪影/不复现〔B5-004、H-012 动画时间线冻结致 opacity 读数假象，截图终态证伪；B1-007 dark 输入读数未再现〕，见 MA3.1a/1b 报告对账；playground/form/data 回归全绿 + 三审计门零新红） |
| R5        | 修复内容/dashboard 1 项 P1（`P1-MA3.3a-001` 溢出渗血）                                                                                                                               | `done`（2026-12-05，`ui/chart.tsx` aspect-video 条件化 + containerWidth/Height 直通 + chart-renderer 同步测量 + dashboard.json min-w-0；1440/800 双视口程序化红→绿，sw==cw 零渗血；ui 381 + data 1196 用例全绿）                                                                                                                                                 |
| MV        | 全量验证（`typecheck`/`build`/`lint`/`test` + `test:scripts` + 非短路门禁核验 + 受修复杂页真机复测 + 独立 fresh 子代理 cold closure audit）                                          | `done`（2026-12-05：typecheck/build/lint 48/48 全绿；`pnpm test` 91/91 tasks exit 0 ≈18,239 用例〔含 G2 旧断言同步新步进器几何〕；56 项 `check:*` 非短路全 PASS；`test:scripts` 342 绿；master-detail 真机 e2e 1 passed；closure audit Round 1 `fail`→收口→Round 2 `pass-with-minors` 0 Blocking，`docs/audits/2026-12-05-arm7-closure-audit.md`）               |
| MG        | Guard 沉淀与收官（bugs/lessons 评估与落盘 + `_tmp/arm7-*` 清理 + `docs/logs/2026/12-05.md` + 主索引 100% 追溯闭环）                                                                  | `done`（2026-12-05：Deferred P2 ×33 / P3 ×54 全量登记；新失败模式沉淀评估随收官条目；dev log 全轮 summary + R1/R3/R4/R5 专项条目；交付提交见 git log）                                                                                                                                                                                                           |

## 框架/平台复用

- **审计 Skill**：`docs/skills/deep-audit-prompts.md`、`open-ended-adversarial-review-prompt.md`、`ui-ux-audit-prompt.md`、`complex-component-display-operability-audit-prompt.md`、`code-quality-audit-prompt.md`、`react19-best-practices-review.md`、`unit-test-logic-and-contract-coverage-audit-prompt.md`、`workaround-code-smell-audit-prompt.md`、`architecture-deepening-review-prompt.md`
- **修复 Skill**：`docs/skills/test-first-implementation-prompt.md`、`docs/skills/bug-diagnosis-prompt.md`
- **裁决参考**：`docs/references/reopened-design-decisions-and-audit-adjudications.md`、`docs/references/deep-audit-calibration-patterns.md`、`docs/skills/README.md §已知失败模式`
- **历史基线**：`docs/audits/arm6-index.md`（r6 全量发现与 Deferred 区）、`docs/audits/audit-remediation-scope-and-dimension-matrix.md` 系
- **工具门禁**：`pnpm typecheck` / `build` / `lint` / `test` / `test:scripts` / `check`（非短路 40 项逐项）
- **浏览器取证**：playground dev server + Headless Chrome 程序化断言（`page.evaluate` / `getComputedStyle` / `getBoundingClientRect` / 多模态截图评审）

## 当前基线

- HEAD `986ca9b78`（M0 实测）；门禁基线由 MR0.1 非短路实测后回填至 `arm7-index.md` 基线区。
- r6 收官验证（2026-12-04，`docs/logs/2026/12-04.md` §MV）：typecheck/build/lint 48/48 全绿、全仓 test exit 0、40 门禁 39 PASS。
- r6 后增量：`47d5cbdde`（arm6 修复）、`9fc585948`（docs）、`99906c073`（delivery compiler plugins 锁定）、`986ca9b78`（nop-debugger frozen protocol `record.*`，plan 2598）。

## 审计维度矩阵

`docs/audits/arm7-scope-and-dimension-matrix.md`（差异覆盖表：r1–r6 已审面 × 本轮增量面 × 明确避让面）。

## Milestones & Work Item Index

| Work Item     | Owner Docs                                                                                                                                                  | Dependencies         | Primary Skill                                                                      |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- | ---------------------------------------------------------------------------------- |
| M0            | `docs/backlog/00-roadmap-authoring-guide.md`, `docs/skills/roadmap-and-mission-authoring-with-consensus-review.md`                                          | —                    | `audit-remediation-roadmap-authoring-prompt.md`                                    |
| MR0.1         | `docs/architecture/flux-runtime-module-boundaries.md`, `docs/architecture/renderer-runtime.md`                                                              | M0                   | `code-quality-audit-prompt.md`, `test-first-implementation-prompt.md`              |
| MA1.1         | `docs/architecture/renderer-env.md`, `docs/architecture/security-design-requirements.md`                                                                    | M0                   | `deep-audit-prompts.md`, `code-quality-audit-prompt.md`                            |
| MA1.2         | `docs/audits/arm6-index.md`, `docs/architecture/renderer-runtime.md`                                                                                        | M0                   | `deep-audit-prompts.md`（21–23 维）, `diff-standards-and-spec-review-prompt.md`    |
| MA1.3         | `docs/architecture/flux-test-runner-v2.md`, `docs/architecture/renderer-runtime.md`                                                                         | M0                   | `deep-audit-prompts.md`, `unit-test-logic-and-contract-coverage-audit-prompt.md`   |
| MA2.1         | `docs/architecture/flux-core.md`, `docs/architecture/flux-test-runner-v2-daemon.md`, `docs/references/reopened-design-decisions-and-audit-adjudications.md` | M0                   | `open-ended-adversarial-review-prompt.md`                                          |
| MA2.2         | `docs/architecture/security-design-requirements.md`, `docs/references/reopened-design-decisions-and-audit-adjudications.md`                                 | M0                   | `open-ended-adversarial-review-prompt.md`, `workaround-code-smell-audit-prompt.md` |
| MA3.1a–MA3.3b | `docs/architecture/styling-system.md`, `docs/architecture/playground-experience.md`                                                                         | M0                   | `ui-ux-audit-prompt.md`, `complex-component-display-operability-audit-prompt.md`   |
| MR1.0         | `docs/audits/arm7-index.md`, `docs/references/reopened-design-decisions-and-audit-adjudications.md`                                                         | MA1.1–MA3.3b         | `implementation-contract-review-prompt.md`                                         |
| MV            | `docs/audits/arm7-index.md`, `docs/audits/00-audit-execution-guide.md`                                                                                      | MR0.1, MR1.0, R1..Rn | `diff-standards-and-spec-review-prompt.md`                                         |
| MG            | `docs/guides/bug-fix-note.md`, `docs/logs/00-log-writing-guide.md`（产出 `docs/logs/2026/12-05.md`）                                                        | MV                   | `doc-evaluation.md`                                                                |

## Work Item Details

- **M0**：产出三件套（本路线图、`arm7-scope-and-dimension-matrix.md`、`arm7-index.md` 骨架 + 基线区实测），经独立 fresh 子代理共识审查至 `approved`（见 §共识审查记录）。
- **MR0.1**：非短路逐项复跑 40 项 `check:*` + `pnpm test:scripts`；非在飞变红门禁治红（先红后绿），不调高基线。产出 `docs/audits/2026-12-05-arm7-MR0.1-*.md`。
- **MA1.1–MA1.3**：各产出 `docs/audits/2026-12-05-arm7-MA1.<x>-*.md`。遵循 `deep-audit-prompts.md` 共享前缀 + 迭代深挖 + 独立复核；所有 P0/P1 候选逐条核对 live code；显式核查 `docs/skills/README.md §已知失败模式` 10 条；MA1.2 必须逐条对照 arm6-index P1 索引验证闭环声明；MA1.3 必须先读 `arm6-index.md` Deferred 区并显式避让。发现 P0 走即时通道（就地修复或异步注入 plan）并补先红后绿回归测试。
- **MA2.1–MA2.2**：遵循 `open-ended-adversarial-review-prompt.md` 落盘规则：各自独立目录下按轮写 `round-01.md`…，信号驱动跨边界深挖，循环直至某轮零新高价值发现后汇总至 `docs/audits/2026-12-05-arm7-MA2.<x>-*.md`。发现 P0 走即时通道。
- **MA3.1a–MA3.3b**：启动 playground dev server，对所列页面逐页执行 `ui-ux-audit-prompt.md` A–O 全维 + 四强制协议（P-1 computed/DOM 取证、P-2 light/dark 显式回读、P-3/P-4 视触发执行），desktop 1440×900 + 相应窄视口（企业/SaaS 页 800×900，移动族页 390×844），产出 `docs/audits/2026-12-05-arm7-MA3.<x>-*.md`；P0（白屏/崩溃/核心回路阻断）走即时通道；临时脚本与截图置 `_tmp/arm7-ma3*/` 并在复测后清理。
- **MR1.0**：汇总 MA1–MA3 全部发现至 `arm7-index.md`，跨维度去重并案，剔除误报与已裁定项，向 Phase Status 追加零重叠 `R1..Rn` 行；随后逐批先红后绿修复（强制全仓同类兄弟类别清扫）。
- **MV**：全量 `pnpm typecheck`/`build`/`lint`/`test`/`test:scripts` + 非短路 40 项门禁核验（对比 M0 基线，arm7 自有改动净增量 ≤ 0）；对受修 UI/UX 页面真机复测；派独立 fresh 子代理 cold closure audit 落盘 `docs/audits/2026-12-05-arm7-closure-audit.md`，遇 Blocking 修复复审直至 pass。
- **MG**：逐项 record-note 评估（`docs/bugs/` 与 `docs/lessons/`），清理 `_tmp/arm7-*`，写 `docs/logs/2026/12-05.md` 全量总结，核对 `arm7-index.md` 100% 追溯闭环。

## 依赖图

```mermaid
graph LR
    M0[M0 基线与共识审查] --> MR0_1[MR0.1 门禁治红]
    M0 --> MA1[MA1 深度/复核审计 x3]
    M0 --> MA2[MA2 开放式对抗审计 x2]
    M0 --> MA3[MA3 复杂页 UI/UX 审计 x6]
    MA1 --> MR1[MR1.0 裁决与展开]
    MA2 --> MR1
    MA3 --> MR1
    MR1 --> R[R1..Rn 批量修复]
    MR0_1 --> MV[MV 全量验证 + 独立审计]
    R --> MV
    MV --> MG[MG Guard 沉淀与收官]
    P0[P0 即时通道] -.即时修复.-> MV
```

## 横切关注点

1. **差异化范围纪律**：不重复 r1–r6 已收敛发现；`arm6-index.md` Deferred 区（P2/P3）本轮只登记不立项；命中 `reopened-design-decisions-and-audit-adjudications.md` 的候选先按裁定文档核对再报。
2. **执行顺序与预授权展开**：按文档顺序推进（只读审计工作项可并行派发子代理提速）；`MR1.0` 追加 `R1..Rn` 行已预声明，不违反「AI 不发明工作项」纪律。
3. **P0 即时通道**：发现 P0 当即修复（就地或异步注入 plan `docs/plans/YYYY-MM-DD-HHmm-arm7-fix-*.md`）+ 先红后绿回归测试，并在 `arm7-index.md` P0 区登记。
4. **类别清扫强制**：修复任一 P0/P1 必须全仓 `grep` 同类兄弟路径，禁止只修单点。
5. **保护区已授权**：遵循 `audit-remediation-roadmap-authoring-prompt.md` 授权条款，允许修改保护区代码修复 P0/P1（修改后必经 `pnpm typecheck && pnpm build`；`packages/ui/src/index.ts` 如无必要不改动）。
6. **非短路门禁纪律**：`MR0.1` 与 `MV` 非短路逐项运行全部门禁并对比基线。
7. **报告归档纪律**：报告命名 `docs/audits/2026-12-05-arm7-<工作项>-<主题>.md`；Finding ID = `P<级别>-<工作项>-<序号>`，全量（含 P2/P3）登记至 `arm7-index.md`，修复后回填闭环状态。
8. **提交纪律**：本轮为单一会话闭环执行；交付提交遵循 `AGENTS.md` full-green 记录要求（提交标题显式提及 full-green verification），不混入无关文件。

## 共识审查记录

| 轮次 | 审查者                         | Verdict                                                | 关键意见与修订                                                                                                                                                                                                         |
| ---- | ------------------------------ | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1   | 独立 fresh 子代理（read-only） | `needs-revision`（1 Major / 3 Minor，修订后 approved） | 38 路径引用、r6 收官态、r6 后 4 提交增量、64−16−2=46 页口径、结构与 mission json 全部核实无误。已吸纳 Major M1（MA3 三批各拆 a/b 子批，单批 ≤10 页）、Minor m1–m3（矩阵工作树措辞、MG 产出路径标注、基线区回填歧义）。 |

## 规则

- 工作项粒度：每项均可独立交付、独立验证、独立审计。
- Phase Status 是唯一动态状态表；里程碑无状态；每完成一项立即写回。
- 独立 closure audit 必须由独立 fresh 子代理完成，执行会话不得自审。
