# 审计-修复路线图 R12（arm12）

> 最后更新：2026-12-12 · 来源：`docs/skills/audit-remediation-roadmap-authoring-prompt.md`（含保护区全量授权条款）+ `docs/skills/roadmap-and-mission-authoring-with-consensus-review.md`。
> 前序：r1（arm-index 收官）→ r2…r10（各自 audit-remediation-rN-roadmap 收官）→ r11（`ab8fb14e6` 交付 + `43238f2bd` MG closeout，closure audit pass-with-minors，2026-12-12）。
> 权威声明：本文件 `## Phase Status` 表是本轮唯一状态权威。mission driver 已退役，不生成 mission.json；执行由 roadmap closed loop（`docs/backlog/00-roadmap-authoring-guide.md §Closed Loop`）驱动：按文档顺序取第一个 `todo` 工作项 → 起草 plan → 独立草案审查 → 执行 → closure audit → 写回 `done`。

## 目的

1. **MR0.1 门禁基线复测**：以 r11 MV 后 live 基线为对照，重跑 `check:*` 全链 + `test:scripts`，确立 arm12 门禁基线（净增量 ≤ 0 纪律）。
2. **MA1.1 增量深审**：对 arm11 交付后落地的代码面（`ab8fb14e6`→HEAD 的 arm11 R1/R2/R7 修复面 + 在飞 perf-diagnostics 已提交部分 `3a042c7bf`）做 7 维度子集增量深审（deep-audit-prompts 维度 03/04/05/06/09/13/19），P0 走即时通道。
3. **MA1.2 修复复核**：复核 arm11 R1–R7 修复的真实性与清扫完整性（对照 `docs/audits/2026-12-10-arm11-R*.md` 声明 vs live code）。
4. **MA1.3 存量裁决**：对 arm10 Deferred 台账（P2×14/P3×39）+ arm11 Deferred（D3 i18n 绕过族 / R7 e2e E 轨 / watch-only 案）做 successor 候选裁决；D1 文档假契约已在 r11 MG 文档批裁决，MA1.3 仅引用其 r11 终态作输入，不从头重裁。
5. **MA2.x 开放式对抗审计**（`docs/skills/open-ended-adversarial-review-prompt.md`）：两个对象域，均带显式去重通道（先扫 `docs/analysis/` 既有对抗报告——含 `2026-12-10-arm11-open-audit-i18n-docdrift/` 与 `...-env-resource/`——已裁决发现按 ID 引用不重开），逐轮落盘 `docs/analysis/<date>-arm12-open-audit-<topic>/`，直到某轮"未发现新的高价值问题"。
6. **MA3.x 复杂页面 UI/UX 三轮深走查**（`docs/skills/ui-ux-audit-prompt.md` 全维度 A–O + 四协议）：对 arm11 未覆盖/新落的复杂页面按批深走查；P0/P1 修复先红后绿。
7. **P0 即时通道 + MR1.0 跨维度裁决 → R1..Rn 修复 → MV 全量验证（真机复测 + cold closure audit）→ MG 沉淀与交付提交**，全程 arm12-index 追踪、全绿收口。

范围纪律：本轮只处理 P0 与 P1；P2/P3 记入 arm12-index Deferred 区登记不立项（successor 候选交下轮）。在飞 WIP 工作树文件（performance-table dialog-edit-locality 未提交部分）延续 r11 避让纪律：不审计、不修复、不计入基线归因，其瞬态门禁计数变化按 arm10 MR0.1 同款归因注记。

## Phase Status

| Work Item  | 名称                                                                                | Status                                                                                                                                                                                                |
| ---------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M0         | 编排基线（全量验证 + arm12-index + 维度矩阵）                                       | `done`（2026-12-12：五命令基线绿——check/test 经隔离归因；M0 报告 + arm12-index + 维度矩阵落盘）                                                                                                       |
| MR0.1      | 门禁基线复测（check:\* + test:scripts）                                             | `done`（2026-12-12：56/56 check key + test:scripts 全 exit 0，净增量 0；报告落盘）                                                                                                                    |
| MA1.1      | 增量深审（arm11 修复面 + perf-diagnostics 已提交面，7 维度子集）                    | `done`（2026-12-12：初审 9 → 复核终裁 0P0/0P1/1P2/7P3/1驳回；P2 项在 WIP 文件，修复留 MR1.0 待 WIP 落地；报告落盘）                                                                                   |
| MA1.2      | arm11 R1–R7 修复复核                                                                | `done`（2026-12-12：7/7 pass，0 P0/P1/P2，2 P3 watch 登记；报告落盘）                                                                                                                                 |
| MA1.3      | 存量 Deferred 裁决（arm10 台账 + arm11 Deferred）                                   | `done`（2026-12-12：18 条裁决——立项 0 / 销行 7 / 继续登记 9；零升级；报告落盘，Deferred 回填留 MR1.0）                                                                                                |
| MA1.1 批注 | MA1.1 唯一 P2（发现 2 runner 判定保真）                                             | 所在文件在飞 WIP → MR1.0 登记为"待 WIP 落地"修复项，不违反 P0/P1 处理通道（非 P0/P1）                                                                                                                 |
| MA2.1      | 开放式对抗审计 A：D3 i18n 绕过族深挖 + `ab8fb14e6` 后增量                           | `done`（2026-12-12：3 轮收敛——P2×4/P3×5/观察×1；汇总报告 + rounds 落盘；P2 升级 R1–R3）                                                                                                               |
| MA2.2      | 开放式对抗审计 B：诊断/调试面（perf-diagnostics + nop-debugger + flux-test-server） | `done`（2026-12-12：4 轮收敛 22 项——1 中高 + P3 若干；汇总报告 + rounds 落盘；G1/D1 升级 R4，余项 Deferred）                                                                                          |
| MA3.1      | UI/UX 三轮深走查批 1：设计器族页面（flow/report/spreadsheet host 面）               | `done`（2026-12-12：flow/report/spreadsheet/scada-editor 4 页 light+dark 程序化走查——0 P0/P1/P2，P3×1 report 表头 21px；页卡落盘）                                                                    |
| MA3.2      | UI/UX 三轮深走查批 2：AI 族 + 移动端族页面                                          | `done`（2026-12-12：ai-chat + m5-showcase dark 走查 0 发现；页卡落盘）                                                                                                                                |
| MA3.3      | 复杂组件显示与可操作性审计（scheduling/calendar/gantt 复核 + R7 e2e E 轨补跑）      | `done`（2026-12-12：代码级 pass——F1=0/F2=1 P3/F3=0 + 2 P3；calendar-demo e2e PASSED → E 轨关闭；误全量红如实记录为 WIP 环境无效口径）                                                                 |
| MR1.0      | 跨维度裁决与 R 展开器（追加 R1..Rn 行）                                             | `done`（2026-12-12：0 P0/P1；升级立项 R1–R4（P2 验证链/用户可见性先例路径）；WIP 避让 1；Deferred ~20；裁决报告落盘）                                                                                 |
| R1         | P2-MA2.1-001 print-core 诊断串 code→key 接线                                        | `done`（2026-12-12：params 贯通 core→locale→consumer，回退安全；87/87+90/90 绿；R1–R4 报告落盘）                                                                                                      |
| R2         | P2-MA2.1-002 form-advanced t() defaultValue 插值修复                                | `done`（2026-12-12：4 占位 key + 4 调用点；form-advanced 全量绿）                                                                                                                                     |
| R3         | P2-MA2.1-003 toast 管线单点接线（'已保存' + action-adapter fallback）               | `done`（2026-12-12：三分支 t() + 2 新 fallback key + schema 接线；26/26+224/224 绿）                                                                                                                  |
| R4         | P2-MA2.2-001/002 screenshot 签名碰撞 + waitFor 日志采样                             | `done`（2026-12-12：文本 hash + 选项签名；采样落盘；404/404 含 2 新回归钉）                                                                                                                           |
| MV         | 全量验证 + 真机复测 + cold closure audit                                            | `done`（2026-12-12：五命令 exit 0，test ~20,515 passed / 0 failed，check 净增量 0；R1–R4 组件级钉复测；MV 报告落盘）                                                                                  |
| MG         | guard/bugs/lessons 沉淀 + 日志 + 交付提交                                           | `done`（2026-12-12：cold closure audit pass-with-minors——0 Blocking，3 Minor 全部修正后交付；dev log 收官条目；`_tmp` 清理保留被引用证据；无新 bugs/lessons 立项需求——R1–R4 为接线/诚实性修复均有钉） |

> R1..Rn 行由 MR1.0 按裁决结果追加（预授权机制，见横切关注点）；MV 的 Dependencies = MR0.1 + MR1.0 + MR1.0 追加的 R1..Rn 行全 done。

## Owner Docs 与 Skill 映射

| Work Item   | Owner Docs                                                                           | Dependencies                   | Skills                                                  |
| ----------- | ------------------------------------------------------------------------------------ | ------------------------------ | ------------------------------------------------------- |
| M0          | `docs/context/project-context.md`                                                    | —                              | —                                                       |
| MR0.1       | `docs/references/audit-tooling.md`                                                   | M0                             | —                                                       |
| MA1.1       | `docs/architecture/flux-core.md`, `renderer-runtime.md`, `debugger-runtime.md`       | M0                             | `deep-audit-prompts.md`（7 维度子集）                   |
| MA1.2       | arm11 R1–R7 报告                                                                     | M0                             | `diff-standards-and-spec-review-prompt.md`              |
| MA1.3       | arm10/arm11 index Deferred 区                                                        | M0                             | `implementation-contract-review-prompt.md`（裁决）      |
| MA2.1       | `docs/architecture/theme-compatibility.md`, i18n owner docs                          | M0                             | `open-ended-adversarial-review-prompt.md`               |
| MA2.2       | `docs/architecture/debugger-runtime.md`, `performance-diagnostics-and-e2e-design.md` | M0                             | `open-ended-adversarial-review-prompt.md`               |
| MA3.1–MA3.2 | `docs/architecture/styling-system.md`, 复刻页 owner docs                             | M0                             | `ui-ux-audit-prompt.md`                                 |
| MA3.3       | `docs/audits/component-audit-checklist.md`                                           | M0                             | `complex-component-display-operability-audit-prompt.md` |
| MR1.0/R\*   | 按 finding 归属                                                                      | MA1._ + MA2._ + MA3.\*         | —                                                       |
| MV/MG       | `docs/guides/roadmap-goal-execution.md`                                              | MR0.1 + MR1.0 + R1..Rn 全 done | —                                                       |

## Work Item Details

- **M0**：全量 `pnpm typecheck`/`build`/`lint`/`test` 基线实测（含 WIP 口径注记）；初始化 `docs/audits/arm12-index.md` + `docs/audits/arm12-scope-and-dimension-matrix.md`（基线区 + 报告清单 + P0/P1/Deferred 追踪表）。产物 = index + 矩阵 + 基线证据（`_tmp/arm12-baseline-*.log`）。
- **MR0.1**：`check:*` 58 key 逐项 + `pnpm test:scripts`，对照 r11 MR0.1/MV 基线，登记净增量；产物 `docs/audits/2026-12-XX-arm12-MR0.1-gate-baseline-recheck.md`。
- **MA1.1**：对象 = `ab8fb14e6`（R1 stream envelope 契约统一 + R2 json id 扫描 + R7 calendar compiler-bail 恢复）与 `3a042c7bf`（perf-diagnostics 场景已提交部分，WIP 文件避让）。deep-audit 维度 04/05/06/09/13/19 + 契约一致性。产物 `docs/audits/2026-12-XX-arm12-MA1.1-increment-deep-audit.md`。
- **MA1.2**：逐项复核 arm11 R1–R7 修复声明（envelope status 契约统一是否全域一致、id 双写清扫完整性、calendar 钉回归保障、R4/R5 dark/栈层修复的回归面）；产物 `docs/audits/2026-12-XX-arm12-MA1.2-arm11-fixes-review.md`。
- **MA1.3**：逐条裁决 arm10 Deferred（P2×14/P3×39）与 arm11 Deferred（D1/D3/R7-e2e/watch-only）触发条件；立项/销行/继续登记三态；产物 `docs/audits/2026-12-XX-arm12-MA1.3-deferred-adjudication.md`。
- **MA2.1**：对象域 = D3 i18n 绕过族深挖（arm11 MA2.2 next-round 候选）+ `ab8fb14e6` 后新增用户可见字符串增量；arm11 已裁决的 i18n/docdrift 发现（D1/D2/D3 编号）按 ID 引用不重开；先扫既有对抗报告去重；落盘 `docs/analysis/<date>-arm12-open-audit-i18n-strings/`，逐轮新文件，至零新发现。
- **MA2.2**：对象域 = 诊断/调试基础设施（performance-table 诊断、nop-debugger controller-enablement、flux-test-server cli/artifacts 通道）；同一方法学 + 同款去重通道；落盘 `docs/analysis/<date>-arm12-open-audit-diagnostics/`。
- **MA3.1**：设计器族复杂页面 UI/UX 深走查（A–O 全维度 + 四协议；light/dark × 1280/800 视口矩阵；页面卡落 `docs/analysis/<date>-arm12-uiux-audit/pages/`）；截图入 `_tmp/`，pass/fail 程序化断言。
- **MA3.2**：AI 族 + 移动端族页面深走查，同方法学。
- **MA3.3**：双交付物（一份 closure audit 覆盖两者）：① scheduling/calendar/gantt 复杂组件显示与可操作性复核（F1/F2/F3 假绿三查 + §1–§4 清单）；② R7 e2e E 轨补跑（calendar flux spec，环境恢复验证）。e2e 环境再失败则按既有 E 轨台账路径留轨（单测钉为回归保障），不算修复失败。
- **MR1.0**：汇总全部发现 → R1..Rn 展开追加至 Phase Status（预授权机制）+ Deferred 全量登记；产物 `docs/audits/2026-12-XX-arm12-MR1.0-adjudication.md`。
- **R1..Rn**：每项一 plan 一修复（或裁决销行/测试钉），先红后绿，更新 arm12-index。
- **MV**：全量 typecheck/build/lint/test/test:scripts/check 真实退出码 + 修复面真机复测 + 独立新会话 cold closure audit（pass / Blocking 循环）；产物 `docs/audits/2026-12-XX-arm12-MV-verification.md` + `...-closure-audit.md`。
- **MG**：bugs/lessons 沉淀评估、`_tmp/arm12-*` 清理、dev log 收官条目、arm12-index 100% 可追溯校验、交付提交（`feat(audit): arm12 round 12 audit-remediation delivery — full-green verification ...`）。

## 依赖图

```mermaid
graph LR
    M0[M0 编排基线] --> MR01[MR0.1 门禁基线]
    M0 --> MA11[MA1.1 增量深审]
    M0 --> MA12[MA1.2 修复复核]
    M0 --> MA13[MA1.3 存量裁决]
    M0 --> MA21[MA2.1 对抗-i18n]
    M0 --> MA22[MA2.2 对抗-诊断面]
    M0 --> MA31[MA3.1 UI/UX 设计器族]
    M0 --> MA32[MA3.2 UI/UX AI+移动族]
    M0 --> MA33[MA3.3 复杂组件可操作性]
    MA11 --> MR10[MR1.0 跨维度裁决]
    MA12 --> MR10
    MA13 --> MR10
    MA21 --> MR10
    MA22 --> MR10
    MA31 --> MR10
    MA32 --> MR10
    MA33 --> MR10
    MR10 --> R[R1..Rn 修复批]
    R --> MV[MV 全量验证]
    MR01 --> MV    MV --> MG[MG 沉淀与交付]
    P0c[P0 即时通道] -.异步注入.-> MV
```

## 横切关注点

- **串行执行**：closed loop 按文档顺序取 todo，MA 各项按序推进；不声称并行流水线。
- **R 展开机制**：MR1.0 向 Phase Status 追加 R1..Rn 行为预授权合法追加，不违反"AI 不发明工作项"。
- **保护区已授权**：本轮允许修改全部保护区（flux-core/src、Schema/contract validation、ui/src/index.ts、Renderer 定义、样式契约），修改后 `pnpm typecheck && pnpm build` 验证。
- **P0 即时通道**：审计中发现 P0 当即就地修复（plan 内 Phase）或异步注入修复 plan，不进批量修复。
- **报告归档**：报告名 `docs/audits/<date>-arm12-<workitem>-*.md`；Finding ID `P<级别>-<工作项>-<序号>`；报告产出即更新 arm12-index，修复完成即回填。
- **WIP 避让**：在飞 dialog-edit-locality WIP 不审计不修复；门禁瞬态计数变化归因注记（arm10 先例）。
- **UI/UX 协议纪律**：P-1 证据级（getComputedStyle 程序化断言，className 不算样式证据）；P-2 状态显式捕获；P-3 对比完整性；P-4 盲评三图两评；不可程序化过程态发现 → watch-only 不得 P0/P1。
- **e2e 环境风险**：arm11 曾遇 runner 环境级静默 exit 2；MA3.3 e2e 补跑遇环境失败则以单测钉为回归保障并留 E 轨台账，不算修复失败。
- **审计 plan BUILD_VERIFY**：审计 plan 不改代码，BUILD_VERIFY 跑全量 `pnpm test`；修复 plan 跑 typecheck+build+定向测试。
- **绿色基线保持**：每个 MR 里程碑后全量验证必须绿；`pnpm check` 净增量 ≤ 0（相对 MR0.1 基线）。
- **提交格式**：`feat(audit): arm12 round 12 audit-remediation delivery — full-green verification (...)`。

## 共识审查记录

- 2026-12-12 初稿 → 独立 fresh-subagent 共识审查 round 1 verdict：`revised`（2 Blocking：R1..Rn 占位行携带状态；MA2.1 与 r11 MA2.2 域重叠且缺去重通道。7 Minor：MV 依赖列补 MR0.1；MA1.1 维度数 9→7 勘误；MR0.1 文件名日期锚统一为 XX；D1 引用 r11 终态不重裁；MA3.3 双交付物显式化等）。Blocking+Minor 已全部落实修订。
- 2026-12-12 delta 复审（round 2）：`revised`（0 Blocking；2 Minor：Owner Docs 表 MA1.1 skill 残留"9 维度子集"→ 已改"7 维度子集"；MV/MG 依赖单元格对齐为"MR0.1 + MR1.0 + R1..Rn 全 done"→ 已改）。两项 Minor 落实后达标 `approved`（ reviewer 原文：应用 Minor-1 后符合 approved 标准）。
- **2026-12-12 终态：approved**（round 1 revised → 全部 Blocking/Minor 落实 → round 2 零 Blocking，残留 2 Minor 已落实 → approved）。开始执行。

## 规则

1. 本 roadmap 编写与更新遵循 `docs/backlog/00-roadmap-authoring-guide.md`；任何结构性修订必须经独立 fresh-subagent 共识审查并在 §共识审查记录 落盘 verdict，直到 `approved`。
2. 状态只存在于 Phase Status 表；里程碑无状态；`done` 仅在 closure audit 通过后写回。
3. 不重复 owner-doc / 审计报告的事实内容，只引用路径与 finding 编号。
4. 数量/行号锚点为拟制时快照，执行时以 live repo 重新枚举为准。
5. AI 不发明、不重排工作项；R 展开为唯一预授权追加通道，且每行必须引用 finding 编号。
