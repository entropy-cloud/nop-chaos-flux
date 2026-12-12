# arm12 M0 — 编排基线（2026-12-12）

## 验证基线（含 WIP 工作树口径）

| 命令             | 退出码                   | 证据                                                                      | 备注       |
| ---------------- | ------------------------ | ------------------------------------------------------------------------- | ---------- |
| `pnpm typecheck` | 0                        | `_tmp/arm12-baseline-typecheck.log`                                       |            |
| `pnpm lint`      | 0                        | `_tmp/arm12-baseline-lint.log`                                            |            |
| `pnpm build`     | 0                        | `_tmp/arm12-baseline-build.log`                                           |            |
| `pnpm check`     | 0                        | `_tmp/arm12-baseline-check.log`（Duration 144.38s）                       | 门禁链全绿 |
| `pnpm test`      | 首轮 exit 1 → 隔离复跑 0 | `_tmp/arm12-baseline-test.log` + `_tmp/arm12-launcher-isolated-rerun.log` | 见归因     |

## 首轮 test 失败归因（lesson 30 同款纪律）

- 唯一失败：`@nop-chaos/flux-test-server src/launcher.test.ts > launchBrowser failure cleanup (P1-MA1.3-004) > removes userDataDir promptly...` —— `expected 1649 to be less than 1500`（墙钟计时阈值断言）。
- 隔离复跑（`pnpm --filter @nop-chaos/flux-test-server test`）：**exit 0，410/410 passed**，同断言绿。
- 裁决：全仓并行负载下的资源竞争伪红（arm10 MV 同款归因先例）；非 live 缺陷，基线按绿记录。该计时阈值断言的负载敏感性登记为 arm12 Deferred 观察（P3-MA1.3 级候选，交 MA1.3 归档）。

## 编排产物

- 路线图：`docs/backlog/audit-remediation-r12-roadmap.md`（共识审查 approved，2 轮记录在 §共识审查记录）。
- 主索引：`docs/audits/arm12-index.md`（本报告产出同步更新）。
- 维度矩阵：`docs/audits/arm12-scope-and-dimension-matrix.md`（增量对象 × 维度 + 显式排除）。

## 结论

M0 完成。基线绿（typecheck/lint/build/check exit 0；test 隔离归因绿）。进入 MR0.1。
