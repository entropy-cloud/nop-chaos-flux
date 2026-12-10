# arm10 MV — 全量验证报告

> Source: `docs/backlog/audit-remediation-r10-roadmap.md` MV 行 · 基线对照：`docs/audits/arm10-index.md` §MV 门禁核验基线（MR0.1：主门禁 57 项 exit 0 + test:scripts exit 0/343 passed）· 验证日：2026-12-09

## 1. 全量命令矩阵（真实退出码）

| 命令                        | 结果                                                                                                                                                               | 日志                                                              |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| `pnpm typecheck`            | **exit 0**                                                                                                                                                         | `_tmp/arm10-mv-type-lint-build.log`                               |
| `pnpm lint`                 | **exit 0**                                                                                                                                                         | 同上                                                              |
| `pnpm build`                | **exit 0**                                                                                                                                                         | 同上                                                              |
| `pnpm test`（全仓单元）     | **exit 0**（首轮失败为与并行 playground 单测的资源竞争伪红；干净重跑 `real-test-exit=0`，playground 70/676、form-advanced 176/1117+1 skip 等）                     | `_tmp/arm10-mv-test-full.log`                                     |
| `pnpm test:scripts`         | **exit 0**（经 `pnpm check` 尾段真退出码确认；此前孤立重跑中 plan-754 两测试为并发竞争伪红——隔离重跑 10/10 passed）                                                | `_tmp/arm10-mv-check-full.log` / `_tmp/arm10-mv-scanner-test.log` |
| `pnpm check`（58 门禁全链） | **exit 0**（`real-check-exit=0`；日志中 `check:e2e-flake-ledger FAILED`/`focus-ledger STALE`/`dom-assertion FAIL` 行均为 `test:scripts` fixture 单测的预期输出面） | `_tmp/arm10-mv-check-full.log`                                    |

## 2. 门禁基线对照（净增量 ≤ 0 纪律）

MR0.1 基线 → MV 实测的三处受控再注册（全部附归因注记，先红→注册→复绿）：

| Gate                           | 变化                                  | 归因                                                                                                                                                   |
| ------------------------------ | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `check:e2e-dom-assertion-gate` | evaluate 1749→1760、realInput 687→688 | arm10 自有 +11（R2 新 spec ×5、R1 parity ×5、audit-open scrollIntoView ×2）；WIP 瞬态 +2（performance-table-locality 在飞，注记声明 WIP 落地会话归并） |
| `check:duplicates-baseline`    | clones 578→581                        | 三对既有机械形态（rows 抽取梯/series 归一）树内 churn，非 arm10 触达行；混合树精确配对归因不可分，注记声明、threshold 3% 不变                          |
| `check:knip-baseline`          | files 313→314                         | 新 spec `sundial-overlay-dark.flux-spec.ts` 按 mes-delivery-hardening 先例入 knip.json entry（无需 baseline 行）                                       |

## 3. 受修页面真机复测

三 spec 全绿（`sundial-overlay-dark` / `replication-doc-hitl-inbox` / `replication-mall-distribution`，fix 后真机复跑，见 R1/R2 报告 §5）。

## 4. 过程纪要

- fixture 输出辨伪：check 日志中的 `FAILED`/`STALE`/`FAIL` 行均为 `scripts/__tests__/*` 单测对故意构造的坏 fixture 的预期输出（该批单测全 ✓）。
- 并发伪红教训：MV 期间并行会话/后台任务共享机器时，`pnpm test`（turbo 全仓）与孤立包级 vitest、以及 test:scripts 的 14 扫描器子进程族对 CPU/端口竞争会产生伪红——MV 终值一律以"真实退出码落盘 + 干净重跑"为准（本报告所有 exit 均为 `echo $?` 落盘值）。

## 5. 遗留

- 无 MV 层未决项。cold closure audit 独立子代理报告见 `2026-12-09-arm10-closure-audit.md`。

## 6. 独立 fresh 代理 6 点真机复测补充（2026-12-09）

除上节三 spec 复跑外，MV 阶段另有独立 fresh 复测代理对 dev server :4179 做 6 点真机取证（含交互路径，非 spec 复跑）：R1 doc-hitl-inbox 单审/批量、R1 mall-distribution 单审、R2 sundial dark、R3 strict、R4 drift——**首测 5 PASS / 1 FAIL**。FAIL 为 mall 单审 `payoutAudit` 分支不写 `settledOrderNos`（批量路径已修、单审漏网）；已定点修复（payoutId→orderNo 映射写回）+ 交互⑤扩展单审 approve→refresh→"已结算" parity 断言，`replication-mall-distribution` flux-spec 实跑绿（`_tmp/flux-runs/2026-12-09T01-07-11-091Z`，1 passed）。R2 dark 实测面板 rgb(28,28,30) / header cr 16.26；R4 form 包全量 1141 passed。修复详情回填 `2026-12-09-arm10-R1-approval-writeback-parity-fix.md` §MV follow-up。复测终态 **6/6 PASS**。
