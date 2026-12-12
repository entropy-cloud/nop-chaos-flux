# arm12 主索引（audit-remediation round 12）

> 本轮全部审计报告与发现追踪的统一入口。每份报告产出后同步更新；修复完成即回填状态。
> 启动：2026-12-12 · 路线图：`docs/backlog/audit-remediation-r12-roadmap.md` · 维度矩阵：`docs/audits/arm12-scope-and-dimension-matrix.md`
> 前序轮次 Deferred 存量入口：`docs/audits/arm10-index.md`（P2×14/P3×39）、`docs/audits/arm11-index.md`（D1 已裁 / D3 待深挖 / R7 e2e E 轨 / watch-only 案）。

## 基线区（M0 实测回填）

| 命令             | 退出码        | 备注                                                                                                                                                                           |
| ---------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm typecheck` | 0             | 含 WIP 工作树口径；证据 `_tmp/arm12-baseline-typecheck.log`                                                                                                                    |
| `pnpm lint`      | 0             | 证据 `_tmp/arm12-baseline-lint.log`                                                                                                                                            |
| `pnpm build`     | 0             | 证据 `_tmp/arm12-baseline-build.log`                                                                                                                                           |
| `pnpm check`     | 0             | 证据 `_tmp/arm12-baseline-check.log`                                                                                                                                           |
| `pnpm test`      | 0（隔离复跑） | 首轮全仓 exit 1：launcher 计时阈值伪红（1649ms vs <1500ms）；隔离复跑 410/410 绿。证据 `_tmp/arm12-baseline-test.log` + `_tmp/arm12-launcher-isolated-rerun.log`；详见 M0 报告 |

## 报告清单

| 报告                                                                          | 工作项    | 维度             | 对象                                               | P0  | P1  | P2/P3                                                                                        | 状态                                             |
| ----------------------------------------------------------------------------- | --------- | ---------------- | -------------------------------------------------- | --- | --- | -------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `2026-12-12-arm12-M0-orchestration-baseline.md`                               | M0        | 编排基线         | 全仓验证 + index/矩阵                              | —   | —   | P3×1（launcher 计时阈值负载敏感）                                                            | done                                             |
| `2026-12-12-arm12-MR0.1-gate-baseline-recheck.md`                             | MR0.1     | 门禁基线         | check:\* 56 key + test:scripts                     | —   | —   | —                                                                                            | done（56/56 + test:scripts 全 exit 0；净增量 0） |
| `2026-12-12-arm12-MA1.2-arm11-fixes-review.md`                                | MA1.2     | 修复复核         | arm11 R1–R7 vs HEAD                                | 0   | 0   | P3×2 watch（pairing-sweep 扫描域 / 被动 bail 门禁缺口）                                      | done                                             |
| `2026-12-12-arm12-MA1.1-increment-deep-audit.md`                              | MA1.1     | 增量深审         | `ab8fb14e6` + `3a042c7bf`（7 维度）                | 0   | 0   | 终裁 P2×1 / P3×7 / 驳回×1（复核闭环；P2 待 WIP 落地，MR1.0 登记）                            | done                                             |
| `2026-12-12-arm12-MA1.3-deferred-adjudication.md`                             | MA1.3     | 存量裁决         | arm10+arm11+arm12 三台账                           | 0   | 0   | 18 条：立项 0 / 销行 7 / 继续登记 9                                                          | done                                             |
| `docs/analysis/2026-12-12-arm12-open-audit-i18n-strings/`                     | MA2.1     | 对抗-i18n        | D3 绕过族深挖 + 增量                               | 0   | 0   | P2×4 / P3×5 / 观察×1（3 轮收敛；汇总报告落盘；P2×4 待 MR1.0 立项裁决）                       | done                                             |
| `docs/analysis/2026-12-12-arm12-open-audit-diagnostics/`                      | MA2.2     | 对抗-诊断面      | nop-debugger/flux-test-server/基线机械             | 0   | 0   | 22 项（4 轮收敛：1 中高 + P3 若干；汇总 `2026-12-12-arm12-MA2.2-open-audit-diagnostics.md`） | done                                             |
| `2026-12-12-arm12-MR1.0-adjudication.md`                                      | MR1.0     | 跨维度裁决       | 全部发现汇总                                       | 0   | 0   | R1–R4 展开 + Deferred ~20 登记                                                               | done                                             |
| `2026-12-12-arm12-R1-R4-fixes.md`                                             | R1–R4     | P2 立项修复      | print-core/form-advanced/flux-runtime/nop-debugger | 0   | 0   | 4 项全交付；各包定向绿 + 回归钉；MV 全量独立验证                                             | done                                             |
| `docs/analysis/2026-12-12-arm12-uiux-audit/pages/designer-ai-mobile-batch.md` | MA3.1/3.2 | UI/UX 走查       | 设计器族+AI/移动族 6 页                            | 0   | 0   | P3×1（report 表头 21px 目标）+ 方法学记录×1                                                  | done                                             |
| （同上报告 §MA3.3）                                                           | MA3.3     | 复杂组件可操作性 | calendar/gantt/kanban + R7 e2e                     | 0   | 0   | P3×2（gantt 指示线 / kanban F2 覆盖）；F1=0 F3=0；calendar-demo e2e PASSED → E 轨关闭        | done                                             |

## P0 发现追踪（即时通道）

| Finding ID | 报告 | 描述 | 修复路径 | 修复 plan | 修复状态 |
| ---------- | ---- | ---- | -------- | --------- | -------- |

## P1 发现汇总（MR1.0 裁决后）

| Finding ID | 报告 | 描述 | 目标 | 修复状态 |
| ---------- | ---- | ---- | ---- | -------- |

## Deferred 区

| 来源                  | 条目                                                                                                                                                                | 处置                                                                 |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| M0                    | launcher.test.ts 计时阈值断言（1500ms）全仓并行负载下伪红（隔离 410/410 绿）                                                                                        | watch（MA1.3 裁：触发条件 = 并行伪红 ≥2 次）                         |
| MA1.1                 | 发现 2 runner 判定保真（P2，`use-locality-diagnostics.ts` 提交态）                                                                                                  | **WIP 避让**——待 dialog-edit-locality WIP 落地后修复（下轮首轮候选） |
| MA1.1                 | 发现 3/4/5/6+F-MA11-03-02/7（P3×6）                                                                                                                                 | 登记（诊断证据字段失真族 / stream 契约缝 / 轮询取消债）              |
| MA1.2                 | F-1 pairing-sweep 扫描域 / F-2 被动 bail 门禁缺口                                                                                                                   | watch（前序已声明边界）                                              |
| MA2.1                 | R2-F3 authoring.description 通道 / R2-F4 数字 locale 三源 / R2-F5 aria-label×7 / F3 复数后缀 / F4 孤儿 key / R3-F1 '列''文本' / R3-F2 Sum/Count 等 / R3-F3 边界待裁 | 登记 P3（附修法，见 MA2.1 汇总报告）                                 |
| MA2.2                 | E1 e2e-flake-ledger 死门禁（需命名约定设计，E 轨）/ D2/D3 daemon 墙钟+互斥 / E2/E3/E4 / F1 ft.test 采纳工程 / F2 / G2/G3/G4 / D4 WIP 归因 / D5/D6/D7/D11            | 登记（E 轨或设计型，见 MA2.2 汇总报告）                              |
| MA3                   | report 表头 21px 目标 / gantt 指示线不随滚动 / kanban F2 覆盖缺口                                                                                                   | 登记 P3                                                              |
| MA1.3                 | arm10/arm11 台账继续登记 9 条                                                                                                                                       | 维持原台账（MA1.3 报告）                                             |
| MA2.2（closure 回填） | D8/D9/D10 毫秒身份族 + E5 console-baseline 解析盲点                                                                                                                 | Deferred P3（MR1.0 补充裁决表）                                      |
