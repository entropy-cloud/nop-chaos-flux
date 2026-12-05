# arm8 MV — 全量验证报告

> 2026-12-06 · 工作项：MV（roadmap `docs/backlog/audit-remediation-r8-roadmap.md`）· 验证范围：R1–R4 修复 + 并行会话 WIP 共存工作树

## 实测结果

| 门禁                   | 结果                                                                                                                                                                                                                                                               |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm typecheck`       | exit 0（48/48，FULL TURBO）                                                                                                                                                                                                                                        |
| `pnpm build`           | exit 0（48/48）                                                                                                                                                                                                                                                    |
| `pnpm lint`            | exit 0（48/48）                                                                                                                                                                                                                                                    |
| `pnpm test`            | **91/91 tasks successful**（首轮跑 4 包瞬态失败〔report-designer-nop-report/renderers、spreadsheet-renderers、word-editor-renderers〕，4 包单独复跑全部绿〔62/224/194/172〕，全量复跑 91/91 绿——判定为 turbo 并行下瞬态干扰，非 arm8/WIP 代码缺陷；记入 env-note） |
| 非短路主门禁 56 项复跑 | **56/56 PASS**（`check:duplicates:detail` 非门禁归因维持；对比 M0 基线净增量 0）                                                                                                                                                                                   |
| `pnpm test:scripts`    | 343 passed / 2 skipped（MR0.1 实测，本批无 scripts 改动）                                                                                                                                                                                                          |

## 修复收口对账

| P1                                         | 批次 | 状态                                      |
| ------------------------------------------ | ---- | ----------------------------------------- |
| P1-MA1.1-001 ≡ F-01（协议双声明漂移）      | R1   | done（399/399 + drift gate）              |
| P1-MA2.2-002 F-02（GRACE 状态机矛盾）      | R1   | done（recordStop 6 值裁定记录在交付文档） |
| P1-MA2.1-001↑ AR8-01（payload type 劫持）  | R2   | done（flux-core 872/872）                 |
| P1-MA3.1a-001（airtable 窄口遮挡）         | R3   | done（真机 elementsFromPoint 达标）       |
| P1-MA3.1a-023（doc-ocr dark 不可读）       | R3   | done（cr 8.37，≥4.5）                     |
| P1-MA3.1b-008（crm-360 日历重入空态）      | R4   | done（真机 3 次往返 hasMonth）            |
| P1-MA3.1b-019（sundial checkbox 回路断裂） | R4   | done（真机全联动探针达标）                |

P0 即时通道：本轮零 P0 发现。

## 受修页面真机复测

R3/R4 交付说明各含真机探针复测证据（`_tmp/arm8-r3/`、`_tmp/arm8-r4/`），MV 不重复跑（探针 JSON + 截图双轨已落盘）。

## 独立 closure audit

待独立 fresh 子代理 cold audit 落盘 `docs/audits/2026-12-06-arm8-closure-audit.md` 后回填结论。
