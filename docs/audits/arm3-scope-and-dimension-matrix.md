# arm3 审计范围与维度矩阵（Audit Remediation Round 3）

> Status: final（M0 产物，2026-12-01）
> 前序：r1 `docs/audits/arm-index.md`（2026-08 收官）→ r2 `docs/audits/arm2-index.md`（2026-10-24 收官，MV/MG 未执行）→ 中间三轮全仓 deep audit（2026-10-31 / 11-01 / 11-02，plans 820-841 已收口）→ 11 月业务落地（plans 842-864、WT 系列、replication-ux、metamodel M1-M6）。
> 本轮定位：**漂移审计 + 新增面审计 + UI/UX 新提示词首轮全量应用**，不重复 r2 已闭包覆盖面；全新视角原则（审计照常独立执行）。

## 1. 包簇复杂度快照（2026-12-01 实测，非测试源文件数）

| 簇              | 包（src 非测试文件数）                                                                                                                                                                                                                          | 合计 | 级别                                          |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | --------------------------------------------- |
| C1 core         | flux-core(89) flux-formula(21) flux-compiler(38) flux-action-core(12)                                                                                                                                                                           | 160  | S                                             |
| C2 runtime      | flux-runtime(94) flux-react(72) flux-bundle(3)                                                                                                                                                                                                  | 169  | S                                             |
| C3 basic 渲染器 | basic(36) form(98) form-advanced(74) data(126)                                                                                                                                                                                                  | 334  | S                                             |
| C4 content 族   | content(46) layout(21) dashboard(15) pivot(8) mobile(36)                                                                                                                                                                                        | 126  | A                                             |
| C5 domain 族    | industrial(164) 3d(24) graph(10) map(9)                                                                                                                                                                                                         | 207  | S                                             |
| C6 scheduling   | scheduling(94)                                                                                                                                                                                                                                  | 94   | A                                             |
| C7 ai           | ai(72)                                                                                                                                                                                                                                          | 72   | A                                             |
| C8 designer     | flow-designer-core(30) flow-designer-renderers(57) page-designer-core(13) page-designer-renderers(26) editor-core(6)                                                                                                                            | 132  | S                                             |
| C9 office       | spreadsheet-core(29) spreadsheet-renderers(49) word-editor-core(15) word-editor-renderers(30) report-designer-core(14) report-designer-renderers(21) report-designer-nop-report(15)                                                             | 173  | S                                             |
| C10 platform    | ui(87) tailwind-preset(1) theme-tokens(1) flux-i18n(6) flux-code-editor(26) nop-debugger(67) nop-debugger-ai(13) flux-print-core(10) flux-print-renderers(11) flux-xlang-debug(18) flux-xlang-lang(4) flux-test-driver(12) flux-test-server(60) | 316  | S（debugger/test-server 为 11 月新增/重改面） |

## 2. 覆盖矩阵（维度 × 簇）

图例：✅ r2/深审计已闭包 · ⚠️ 有未闭包 finding · 🆕 10-24 后新落地/重改面（本轮主目标）· ❓ 本轮审计 · N/A

| 维度（skill）                                                        | C1   | C2   | C3   | C4   | C5   | C6   | C7   | C8   | C9   | C10  |
| -------------------------------------------------------------------- | ---- | ---- | ---- | ---- | ---- | ---- | ---- | ---- | ---- | ---- |
| 深度审计多维（deep-audit-prompts）                                   | 🆕❓ | 🆕❓ | 🆕❓ | 🆕❓ | 🆕❓ | 🆕❓ | 🆕❓ | 🆕❓ | 🆕❓ | 🆕❓ |
| 开放式对抗审计（open-ended-adversarial）                             | ❓   | ❓   | ❓   | ❓   | ❓   | ❓   | ❓   | ❓   | ❓   | ❓   |
| UI/UX A-O（ui-ux-audit-prompt，2026-11-30 合并版，**首轮全量应用**） | N/A  | ⚠️❓ | ❓   | ❓   | ❓   | ❓   | ❓   | ❓   | ❓   | ❓   |
| 结构/边界（r2 MA1 已闭包，仅漂移抽查）                               | 🆕   | 🆕   | 🆕   | 🆕   | 🆕   | —    | 🆕   | 🆕   | 🆕   | 🆕   |
| 运行时正确性（r2 MA2 已闭包，仅漂移抽查）                            | 🆕   | 🆕   | 🆕   | 🆕   | —    | 🆕   | 🆕   | —    | —    | 🆕   |
| 测试契约覆盖（r2 MA4 已闭包，仅新增面）                              | 🆕   | 🆕   | 🆕   | 🆕   | 🆕   | 🆕   | 🆕   | 🆕   | 🆕   | 🆕   |
| 文档契约（r2 MA8 已闭包，仅 11 月新/改文档）                         | ❓   | ❓   | —    | —    | —    | —    | ❓   | ❓   | ❓   | ❓   |
| 安全/性能/样式（r2 MA7 已闭包，仅漂移）                              | —    | 🆕   | —    | 🆕   | 🆕   | —    | —    | 🆕   | 🆕   | 🆕   |

## 3. 带入项（未闭包发现，修复工作项直接输入）

| ID / 项                                                                                        | 来源             | 级别       | 状态  | 去向                             |
| ---------------------------------------------------------------------------------------------- | ---------------- | ---------- | ----- | -------------------------------- |
| P1-MA2.3-001 barcode-input 媒体 IO 治理（INV-2 camera 通道提案待人审闭环）                     | arm2             | P1         | open  | MR0-C                            |
| P1-MA4.2-002                                                                                   | arm2             | P1         | open  | MR0-C（复核现状后修复或裁决）    |
| P1-MA9.2-001                                                                                   | arm2             | P1         | open  | MR0-C（同上）                    |
| arm2 roadmap 状态表回写缺口（R3.2–R3.10 计划已 completed 但表仍 `todo`；MV/MG 两行未执行）     | arm2 治理        | P1（治理） | open  | MR0-A（文档收口 + 独立 MV 补审） |
| arm2 MV/MG 未执行（40+ 报告的修复状态索引完整性从未独立校验）                                  | arm2 治理        | P1（治理） | open  | MR0-A                            |
| arm2 P1 索引区 open 状态与 plans 738-747 收口记录对账（3 条 open 是否已被后续 plan 静默修复）  | arm2 治理        | P2         | open  | MR0-B（对账即闭）                |
| GV2 plan 816 header `draft` vs 四要件满足（81x 领地，仅报告不代改——现 81x 会话已收官，可代改） | deep-audit-11-02 | Low        | open  | MR0-B                            |
| e2e 台账 watch-only/console-gate 残留（PH-9）                                                  | 已裁决在案       | 观察       | watch | 不立项，MV 抽查                  |

## 4. 本轮新覆盖面（10-24 后落地，r2/深审计未覆盖）

- replication-ux 族（plans 842-864，business-replication 页面族 + U6/U8/U9 修复）
- WT 系列控制台（flux-console 运行器管理面、launchpad、CodeFrame）
- metamodel M1-M6（flux-compiler static-analysis、flux-formula dependency-projection/evaluator-closure-reuse、nop-debugger static-seeding——**当前在飞 WIP，审计时避让在飞领地、只报告不接管**）
- flux-renderers-ai 11 月增量（rich-text sender、persistence）
- nop-debugger / flux-test-server / flux-xlang-debug 11 月增量
- playground complex-pages 族（business replication replicas + sundial 等）
