# arm10 审计范围与维度矩阵

> 最后更新：2026-12-08 · 来源：arm10 M0（`docs/backlog/audit-remediation-r10-roadmap.md`）
> 基线快照：arm9 收官提交 `43712d79f`（2026-12-07 full-green）之后的增量 + 46 页未走查复杂页面 + arm9 Deferred 存量。

## 一、本轮差异化范围（增量信号，不做全仓重复扫描）

| #   | 增量信号                                                                                                                                                                                                                                                          | 证据                                                                                                    | 承接工作项                             |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| 1   | arm9 收官后新合入未审计代码：`3a042c7bf`（perf-diagnostics dialog-edit-locality 场景 + performance-table 瘦身 + `flux-test-server/src/cli.ts` spec budget + `packages/ui/src/components/ui/calendar.tsx` 去 memo 化 + e2e-dom-assertion-baseline 1748→1749）      | `git log 43712d79f..HEAD`                                                                               | MA1.1                                  |
| 2   | 工作树在飞 WIP（dialog-edit-locality 后续演进，16 modified + 6 untracked 代码文件；untracked 总数 9 另含本三件套交付物，不计入）                                                                                                                                  | `git status`                                                                                            | 全程瞬态避让（横切纪律），不立项不吞并 |
| 3   | arm9 R1–R3 修复的独立复核（正确性/回归有效性/同族清扫完整性 + arm9 留痕 successor 注记核验）                                                                                                                                                                      | `docs/audits/arm9-index.md` R1–R3 行                                                                    | MA1.2                                  |
| 4   | arm9 Deferred 存量处置：三项 successor 候选（ComponentHandle 全族 drift-gate、MV-LIVE-003 ai carrier 契约 re-declare、MV-LIVE-001 overlay 焦点归还）+ MV-LIVE-004 CLI 单 spec 参数缺陷归属                                                                        | `docs/audits/arm9-index.md:38,46-71`（跨维度裁决表 + Deferred 区双锚）                                  | MA1.3                                  |
| 5   | 46 页 complex-pages 从未做 A–O 全维走查（arm8/arm9 仅覆盖 18 页）                                                                                                                                                                                                 | `apps/playground/src/complex-pages/complex-pages-entries.ts` vs `docs/audits/2026-12-06-arm8-MA3.1*.md` | MA3.1–MA3.6                            |
| 6   | 开放式对抗审计：镜头沿用 10x 规模/异常路径侦探/组合爆炸 + 新增死代码清道夫；**差异化锚点在对象域**（arm8 同名镜头审的是管线/增量面对象，本轮对象域 = 大数据量退化路径 + 失败态传播 + 特性组合互破 + 无消费死代码/导出面），去重通道扫 arm7/8/9 各 open-audit 目录 | 各轮 open-audit 目录                                                                                    | MA2.1/MA2.2                            |
| 7   | arm9 收官后门禁基线移动核验（58 个 `check:*` 脚本 key 实测，主门禁口径对照 MR0.1 报告）                                                                                                                                                                           | `_tmp/arm10/gate-summary.txt` 逐项实测                                                                  | MR0.1                                  |

不重复范围（显式避让）：arm8 Deferred 区条目维持"只登记不立项"（arm9 纪律延续，命中页顺带复评升降级除外）；GV-4b 后续拆分波归 architecture-governance 轨；e2e 70 failed red 台账归 E3/E4 轨（`docs/testing/e2e-baseline-ledger.md`）。

## 二、审计维度 × 包簇覆盖矩阵

维度沿用 `docs/skills/deep-audit-prompts.md` 23 维 + `open-ended-adversarial-review-prompt.md` + `ui-ux-audit-prompt.md` A–O。本轮触达的维度×对象标注如下（未标注 = 本轮不触达，由既有审计轮覆盖）：

| 维度簇          | 触达维度 | 对象（包簇/页面）                                                                       | 工作项      |
| --------------- | -------- | --------------------------------------------------------------------------------------- | ----------- |
| 深审 A 架构     | 01/02/03 | `3a042c7bf` 触达的 playground pages/performance-table、flux-test-server、ui/calendar 面 | MA1.1       |
| 深审 B 运行时   | 06/07/19 | 同上增量面（异步/生命周期/错误传播）                                                    | MA1.1       |
| 深审 G 复杂交互 | 21/22/23 | 同上增量面（显示定位/接线/测试有效性）                                                  | MA1.1       |
| 复核            | 21–23    | arm9 R1–R3 修复面（ai / mobile / compiler+crud）                                        | MA1.2       |
| 存量            | 裁决     | arm9-index Deferred successor 候选 ×3 + MV-LIVE-004                                     | MA1.3       |
| 开放对抗        | 视角 A   | 10x 规模运维者 + 异常路径侦探（全域信号驱动）                                           | MA2.1       |
| 开放对抗        | 视角 B   | 组合爆炸测试者 + 死代码清道夫（全域信号驱动）                                           | MA2.2       |
| UI/UX           | A–O 全维 | 46 页未走查 complex-pages（light/dark × 1280/800 视口）                                 | MA3.1–MA3.6 |

## 三、MA3 页面批次（以 live 枚举为准，各批 plan 拟制时重新对照 `complex-pages-entries.ts`）

| 批    | 域                     | 页面（hash 路由 `#/complex-pages/<id>`）                                                                                                           |
| ----- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| MA3.1 | CRUD/主子表            | crud-views-export, dynamic-tabs, tree-crud, inline-edit-table, advanced-query, master-detail, detail-subtables, business-document                  |
| MA3.2 | 表单流/仪表盘          | combo-editor, form-wizard, complex-form, dashboard, sundial-todo-dialog, antdpro-list, antdpro-form-basic, antdpro-form-grouped                    |
| MA3.3 | 表单详情/Linear 收件族 | antdpro-form-dialog, antdpro-detail-basic, antdpro-detail-advanced, antdpro-result, cal-confirm, cal-success, linear-inbox                         |
| MA3.4 | 流程/仓储/CRM          | linear-detail, linear-projects, linear-settings, content-landing, wms-pda-receiving, wms-stock-ledger, crm-opportunity-kanban, crm-sales-dashboard |
| MA3.5 | ITAM/AI/MES            | itam-asset-inventory, itam-depreciation-dashboard, ai-knowledge-chat, ai-ticket-console, ai-approval-trail, mes-work-reporting, mes-andon-material |
| MA3.6 | 商城/文档/IoT/sundial  | mall-sku-picker, mall-distribution, doc-hitl-inbox, iot-telemetry-device, iot-ota-rollout, sundial-analytics, sundial-detail, sundial-settings     |

（批次合计 4×8 + 2×7 = 46 页，与 64−18=46 严格一致。共识审查 Maj-1 勘误：`antdpro-form-step` 已由 arm8 MA3.1b 走查，从批次剔除。performance-table 页属 `#/lab` 族且在飞 WIP，本轮避让不审。）

## 四、M0 基线实测区（执行时回填）

| 命令                | 结果                                                                                                                                                                                                               | 证据                                                             |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| `pnpm typecheck`    | exit 0                                                                                                                                                                                                             | `_tmp/arm10-baseline-typecheck.log`                              |
| `pnpm build`        | exit 0                                                                                                                                                                                                             | `_tmp/arm10-baseline-build.log`                                  |
| `pnpm lint`         | exit 0                                                                                                                                                                                                             | `_tmp/arm10-baseline-lint.log`                                   |
| `pnpm test`         | exit 0（2026-12-08 基线，WIP 工作树口径）                                                                                                                                                                          | `_tmp/arm10-baseline-test.log`                                   |
| 58× `check:*` 逐项  | 57/58 exit 0；唯一 `check:duplicates:detail` exit=1 为已登记非门禁归因（jscpd dump 固有 exit 1，见 project-context DV 基线）。主门禁 57 项零红（较 r9 的 56 项主链多 1 个脚本 key，实为新增 key 口径差异，非新红） | `_tmp/arm10/gate-summary.txt` + 逐项 log `_tmp/arm10/gate-*.log` |
| `pnpm test:scripts` | （回填）                                                                                                                                                                                                           | MR0.1 报告                                                       |
