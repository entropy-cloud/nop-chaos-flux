# 审计-修复报告索引（arm10）

> 本轮审计-修复全部报告的统一入口。每份报告产出后同步更新。
> 启动时间：2026-12-08 · roadmap：`docs/backlog/audit-remediation-r10-roadmap.md` · 维度矩阵：`docs/audits/arm10-scope-and-dimension-matrix.md`
> 前序轮次 Deferred 存量入口：`docs/audits/arm9-index.md`（P2×14/P3×16 + watch/观察×9，本轮只登记不立项，successor 候选经 MA1.3 裁决）、`docs/audits/arm8-index.md`（维持只登记）。

## 报告清单

| 报告                                                                                                                                  | 工作项 | 维度                               | 对象                                                     | P0 数 | P1 数                                               | P2/P3 数                                            | 状态                                                                                              |
| ------------------------------------------------------------------------------------------------------------------------------------- | ------ | ---------------------------------- | -------------------------------------------------------- | ----- | --------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `2026-12-08-arm10-M0-*.md`                                                                                                            | M0     | 编排基线                           | all                                                      | —     | —                                                   | —                                                   | done（roadmap+矩阵+骨架三件套过独立共识审查 R2 approved）                                         |
| `2026-12-09-arm10-R1-approval-writeback-parity-fix.md`                                                                                | R1     | P1 修复（回写 parity）             | doc-hitl-inbox + mall-distribution + flux-renderers-data | —     | 1（修 P1-MA3.6-001）                                | —                                                   | done                                                                                              |
| `2026-12-09-arm10-R2-sundial-overlay-dark-token-fix.md`                                                                               | R2     | P1 修复（dark token）              | sundial-todo-dialog                                      | —     | 1（修 P1-MA3.2-002）                                | —                                                   | done                                                                                              |
| `2026-12-08-arm10-MR0.1-gate-baseline-recheck.md`                                                                                     | MR0.1  | 静态门禁基线                       | all-clusters                                             | 0     | 0                                                   | 0                                                   | done                                                                                              |
| `2026-12-08-arm10-MA1.1-increment-deep-audit.md`                                                                                      | MA1.1  | 深审（01/02/03/06/07/19/21/22/23） | perf-diagnostics 增量面                                  | 0     | 0                                                   | 3/7（复核 10/10 保留）                              | done                                                                                              |
| `2026-12-08-arm10-MA1.2-arm9-fixes-review.md`                                                                                         | MA1.2  | 复核（21–23）                      | arm9 R1–R3                                               | 0     | 0                                                   | 1/4（R1/R2/R3 全 pass，套件独立重跑）               | done                                                                                              |
| `2026-12-08-arm10-MA1.3-deferred-adjudication.md`                                                                                     | MA1.3  | 存量裁决                           | arm9 Deferred                                            | 0     | 0                                                   | 0（2 立项候选待 MR1.0 / 1 待真机复核 / 1 归属登记） | done                                                                                              |
| `2026-12-08-arm10-MA2.1-open-audit-scale-failure.md`（+ `docs/analysis/2026-12-08-arm10-open-audit-scale-failure/round-01/02.md`）    | MA2.1  | 开放对抗 2 轮                      | 全域（runtime/数据源层）                                 | 0     | 0                                                   | 2/4                                                 | done                                                                                              |
| `2026-12-08-arm10-MA2.2-open-audit-combo-deadcode.md`（+ `docs/analysis/2026-12-08-arm10-open-audit-combo-deadcode/round-01..03.md`） | MA2.2  | 开放对抗 3 轮                      | 全域（弹层栈/table 特性组合/死代码面）                   | 0     | 0                                                   | 1/4                                                 | done                                                                                              |
| `2026-12-08-arm10-MA3.1-crud-masterdetail-uiux.md`                                                                                    | MA3.1  | UI/UX A–O                          | complex-pages 批1（8 页）                                | 0     | 0                                                   | 2/3 + watch×2                                       | done（含独立复核）                                                                                |
| `2026-12-08-arm10-MA3.2-formflow-dashboard-uiux.md`                                                                                   | MA3.2  | UI/UX A–O                          | complex-pages 批2（8 页）                                | 0     | 1（MA3.2-002 确认→R2；MA3.2-001 驳回转 watch-only） | 4/4 + MA3.2-003 驳回                                | done（含独立复核）                                                                                |
| `2026-12-08-arm10-MA3.3-formdetail-uiux.md`                                                                                           | MA3.3  | UI/UX A–O                          | complex-pages 批3（7 页）                                | 0     | 1（MA3.3-001 驳回转 watch-only）                    | 3/6 + watch                                         | done（含独立复核）                                                                                |
| `2026-12-08-arm10-MA3.4-flow-wms-crm-uiux.md`                                                                                         | MA3.4  | UI/UX A–O                          | complex-pages 批4（8 页）                                | 0     | 0（MA3.4-001 驳回转 watch-only）                    | 0/7 + watch                                         | done（含独立复核）                                                                                |
| `2026-12-08-arm10-MA3.5-itam-ai-mes-uiux.md`（含增量补跑节：P2×1/P3×5，W1/W2 复验关闭，覆盖缺口已消除）                               | MA3.5  | UI/UX A–O                          | complex-pages 批5（7 页）                                | 0     | 0                                                   | 4/11                                                | 初审+补跑 done；复核由 MV cold closure audit（2026-12-09 pass-with-minors）抽样承接，已闭         |
| `2026-12-08-arm10-MA3.6-mall-doc-iot-uiux.md`                                                                                         | MA3.6  | UI/UX A–O                          | complex-pages 批6（8 页）                                | 0     | 1（MA3.6-001 确认→R1；MA3.6-003 降级 P3）           | 4/6 + watch                                         | done（含独立复核）                                                                                |
| `2026-12-08-arm10-MR1.0-adjudication.md`                                                                                              | MR1.0  | 跨维度裁决                         | all                                                      | —     | —                                                   | —                                                   | done                                                                                              |
| `2026-12-09-arm10-MV-verification.md`                                                                                                 | MV     | 全量验证                           | all                                                      | —     | —                                                   | —                                                   | done（六项真实退出码全 0 + 门禁三处受控再注册，见报告 §2；closure audit pass-with-minors 已回填） |
| `2026-12-09-arm10-closure-audit.md`                                                                                                   | MV     | cold closure audit                 | all                                                      | —     | —                                                   | —                                                   | done（pass-with-minors，零 Blocker/Major；3 Minor 簿记已修）                                      |

## P0 发现追踪（即时通道）

| Finding ID            | 报告 | 描述 | 修复路径 | 修复 plan | 修复状态 |
| --------------------- | ---- | ---- | -------- | --------- | -------- |
| （无：本轮审计 0 P0） |      |      |          |           |          |

## R 批修复（MR1.0 立项 → R1..R4）

| Finding ID                                                                                         | 目标 R | 修复报告                                                                                                                                              | 修复状态 |
| -------------------------------------------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| P1-MA3.6-001（审批/结算假反馈断链：doc-hitl-inbox 单审+批量、mall-distribution 提现审核+批量结算） | R1     | `2026-12-09-arm10-R1-approval-writeback-parity-fix.md`（crud handle 补 `setSelection` 能力 + mock 回写面 + schema then 链；spec parity 断言先红后绿） | done     |
| P1-MA3.2-002（sundial-todo-dialog dark 弹层 token 混用）                                           | R2     | `2026-12-09-arm10-R2-sundial-overlay-dark-token-fix.md`（面板+sd 令牌随主题翻转；关联项 P2-MA3.3-004 评估登记 Deferred）                              | done     |
| P1-MA1.3-002（MV-LIVE-003 ai-chat `id:` 双写）                                                     | R3     | `2026-12-08-arm10-R3-ai-chat-setSenderDraft-fix.md`                                                                                                   | done     |
| P1-MA1.3-001（ComponentHandle 全族 drift-gate）                                                    | R4     | `2026-12-08-arm10-R4-component-handle-drift-gate.md`                                                                                                  | done     |

## P1 发现汇总（待 MR1.0 裁决 + R 批修复）

| Finding ID                         | 报告                                           | 描述                                                                                                                                                                | 目标 R | 修复状态 |
| ---------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | -------- |
| P1-MA1.3-001（候选，判级待 MR1.0） | arm10-MA1.3                                    | ComponentHandle 全族 drift-gate：cron/picker/barcode/surface 4+ 站点 methods 硬编码无对账钉（P2-MA2.2-005 successor）                                               | R 候选 | todo     |
| P1-MA1.3-002（候选，判级待 MR1.0） | arm10-MA1.3 + MA1.2（P2-MA1.2-005 同根因并案） | MV-LIVE-003：ai-chat 节点缺 `id:` 致 `component:setSenderDraft` 落 unvalidated-component-target（MA1.2 live 确认现症成立；修法 A authoring 一行优先，判别实验定 B） | R 候选 | todo     |

## Deferred 区（本轮 P2/P3 + 前序轮只登记项）

| Finding ID | 来源 | 级别 | 摘要 | 处置 |
| ---------- | ---- | ---- | ---- | ---- |
| （回填）   |      |      |      |      |

## Deferred 区明细（2026-12-08 MR1.0 汇总后登记；前序轮 arm8/arm9 Deferred 维持各自台账只登记不重开）

### MA1.1（perf-diagnostics 诊断证据面，复核 10/10 保留；WIP 在飞同页面避让，留 WIP 会话/successor 承接）

| ID           | 级别 | 摘要                                            | 位置                                       |
| ------------ | ---- | ----------------------------------------------- | ------------------------------------------ |
| P2-MA1.1-001 | P2   | array runner validationPathCheck 全链自证恒真   | use-locality-diagnostics.ts:315,375-380    |
| P2-MA1.1-002 | P2   | sessionId 过滤恒假，errorCount===0 门禁恒真     | runtime.tsx:294-296,333-337                |
| P2-MA1.1-003 | P2   | array runner 伪造 after 证据（双口径）          | use-locality-diagnostics.ts:320,330-388    |
| P3-MA1.1-004 | P3   | dialog edit 场景 readOnly 零真实键入固化        | schema.ts:535-538                          |
| P3-MA1.1-005 | P3   | Case 7 末尾 instancePath 死断言                 | performance-table.flux-spec.ts:556-561     |
| P3-MA1.1-006 | P3   | runner void fire-and-forget 无 catch 卡 running | performance-table-page.tsx:306-322         |
| P3-MA1.1-007 | P3   | runner 无重入保护                               | 同上                                       |
| P3-MA1.1-008 | P3   | updater 内捕获外层可变变量                      | use-locality-diagnostics.ts:193-204        |
| P3-MA1.1-009 | P3   | calendar 去 memo 合规但无 day-click 回归测试    | packages/ui/src/components/ui/calendar.tsx |
| P3-MA1.1-010 | P3   | remount 收紧触发器无 owner 路由                 | performance-table.flux-spec.ts:532-537     |

### MA1.2 / MA1.3（不立项处置）

| ID                  | 级别 | 摘要                                                                   | 处置                                                                       |
| ------------------- | ---- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| P3-MA1.2-001        | P3   | MV-LIVE-001 疑探针口径差（element.click 不迁焦点）                     | 真机指针路径复核后裁决；通过则 closed-invalid，失败则立项 trigger ref 回退 |
| P3-MA1.2-002        | P3   | overlay 门禁不扫 apps/ 面                                              | Deferred                                                                   |
| P3-MA1.2-003        | P3   | 门禁 regex 可被 spread/变量 role 绕过（与 MR0.1 稳定符号派生候选同族） | Deferred                                                                   |
| P3-MA1.2-004        | P3   | dashboard 漂移钉硬编码未交叉对账（R4 已承接全族 drift-gate）           | R4 顺带评估                                                                |
| MA1.3-③ MV-LIVE-001 | —    | 焦点归还 body                                                          | 不立项，同 P3-MA1.2-001 复核路径                                           |
| MA1.3-④ MV-LIVE-004 | P3   | flux-test CLI 单 spec 参数被忽略                                       | 归属 flux-cli-performance 轨（注意 cli.ts WIP 在飞）                       |

### MA2.1（10x 规模/异常路径）

| ID          | 级别 | 摘要                                                                                          |
| ----------- | ---- | --------------------------------------------------------------------------------------------- |
| P2-MA2.1-F1 | P2   | 请求去重键 stableStringify 2000 节点截断塌缩（request-runtime.ts:179-194）                    |
| P2-MA2.1-F2 | P2   | data-source asyncGovernance owner 记录 dispose 永不清理（source-registry.ts:327-341）         |
| P3-MA2.1-F3 | P3   | reaction 动作失败无 monitor/onError 上报（reaction-runtime.ts:260-314）                       |
| P3-MA2.1-F4 | P3   | stopWhen 表达式抛错=永久停轮询，语义反直觉（api-data-source-controller-state.ts:129-161）     |
| P2-MA2.1-F5 | P2   | 数据源每状态转换全量真写新 status 对象（写风暴）（api-data-source-controller-state.ts:55-70） |
| P3-MA2.1-G1 | P3   | 单行数组操作 7 路全表重映射 O(全字段)（form-runtime-array.ts:236-302）                        |

### MA2.2（组合爆炸/死代码）

| ID               | 级别 | 摘要                                                                                                                              |
| ---------------- | ---- | --------------------------------------------------------------------------------------------------------------------------------- |
| P2-MA2.2-AR10-01 | P2   | Dialog×Drawer 栈互破：drawer 不参与 topmost/shouldClose，dialog 上开 drawer 后 overlay/Esc 静默关掉底层 dialog（dialog-host.tsx） |
| P3-MA2.2-AR10-02 | P3   | table combineNum × virtualThreshold/分组静默关闭合并无诊断                                                                        |
| P3-MA2.2-AR10-03 | P3   | module 级 t() × portal：locale 热切换后已开 dialog 按钮旧语言                                                                     |
| P3-MA2.2-AR10-04 | P3   | virtualThreshold 无 scrollHeight/autoFillHeight 时虚拟化静默退化全量渲染                                                          |
| P3-MA2.2-AR10-05 | P3   | pull-refresh touch-action pan-x 禁触摸滚动 + 无 scrollTop 门控（mall-sku-picker 活实例；修 M8a 须同补）                           |

### MA3（复核后定级；watch-only 6 + 驳回 1 一并登记）

| ID                              | 级别 | 摘要                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------- | ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P2-MA3.1-001                    | P2   | business-document input-table 行删除静默无确认无 toast                                                                                                                                                                                                                                                                                                                            |
| P2-MA3.1-002                    | P2   | 系统性 5 页：nop-table 恒定 4px 横向溢出（共享组件根因候选）                                                                                                                                                                                                                                                                                                                      |
| P3-MA3.1-003..005               | P3   | 状态列 emoji 硬编码 / 分页条三形态 / 列宽手柄 7px                                                                                                                                                                                                                                                                                                                                 |
| P2-MA3.2-004                    | P2   | sundial Esc 焦点归还 body（MV-LIVE-001 族桌面例）                                                                                                                                                                                                                                                                                                                                 |
| P2-MA3.2-005                    | P2   | complex-form 双 listbox 叠加透印 73px                                                                                                                                                                                                                                                                                                                                             |
| P2-MA3.2-006                    | P2   | dashboard KPI 数值静默截断                                                                                                                                                                                                                                                                                                                                                        |
| P3-MA3.2-007..010               | P3   | checkbox name=agreed / toast 中英混排重复 / 表单列过窄 / 柱状图红色语义                                                                                                                                                                                                                                                                                                           |
| P2-MA3.3-002                    | P2   | antdpro-detail-basic 卡宽 310px vs 意图 896px                                                                                                                                                                                                                                                                                                                                     |
| P2-MA3.3-003                    | P2   | 「已完成」徽标 cr 2.21（adp-tag 族）                                                                                                                                                                                                                                                                                                                                              |
| P2-MA3.3-004                    | P2   | cal-confirm/cal-success dark 白 sheet——**R2 关联评估（2026-12-09）**：同根因族（复刻页根容器令牌恒 light），但修法 = cal-replica 全族 dark 令牌层（`cal-replica.css` 558 行 `--cal-*` light 硬编码，≥3 页共享），体量为整复刻族级，超出 R2 单弹层范围 → 按范围纪律登记 Deferred；修法配方 = sundial-replica.css §15b 同模式（html[data-mode='dark'] 令牌翻转层 + 语义文字工具类） |
| P3-MA3.3-005..010               | P3   | inbox 800px 折叠 / 行密度 / 行不可点 / 时间错位 / trash 无 aria / P2b 泄漏                                                                                                                                                                                                                                                                                                        |
| P3-MA3.4-002..008               | P3   | settings 开关行居中+尺寸 / wms 时间戳越界 / 重新对账静默 / kanban 移除静默+无单指针替代 / dialog 缺 aria-modal                                                                                                                                                                                                                                                                    |
| P2-MA3.5-001                    | P2   | 确认弹层无取消钮（2 处系统性）                                                                                                                                                                                                                                                                                                                                                    |
| P2-MA3.5-002                    | P2   | 报工弹层 560px 装不下 8 列                                                                                                                                                                                                                                                                                                                                                        |
| P2-MA3.5-003                    | P2   | 状态徽标 bg-_-50/text-_-700 无 dark 档（2 页系统性）                                                                                                                                                                                                                                                                                                                              |
| P2-MA3.5R-001                   | P2   | 处置弹层 800px 溢出（right=960>vw=800）                                                                                                                                                                                                                                                                                                                                           |
| P3-MA3.5-004..009 + MA3.5R P3×5 | P3   | checkbox 16px / 4px 溢出 / 引用上标缺失 / chips 越界 / G12 截断 / 行高离群 / W1 按钮错位 / W2 贴上缘 / 焦点落 body / 双失败 toast / 处置弹层无动作                                                                                                                                                                                                                                |
| P3-MA3.6-003（降级）            | P3   | mall 800px KPI 截断（表列可达性证伪）                                                                                                                                                                                                                                                                                                                                             |
| P2-MA3.6-004                    | P2   | iot-telemetry 宣称 5s 轮询实测零请求零更新                                                                                                                                                                                                                                                                                                                                        |
| P2-MA3.6-005                    | P2   | sundial-detail checkbox aria 翻转零视觉反馈                                                                                                                                                                                                                                                                                                                                       |
| P3-MA3.6-006..012               | P3   | OTA alert 不一致 / sundial 白卡 dark 断裂 / 低对比 / radio 语义缺失 / 初始缺货徽标 / 网格线过亮 [visual-only] / checkbox 16px                                                                                                                                                                                                                                                     |
| watch-only×6                    | —    | dashboard 滚动崩空（原 P1 驳回）/ detail-advanced dark tabs（原 P1 驳回，过渡帧伪影）/ content-landing 崩空（原 P1 驳回）/ linear-inbox 黑帧 / toast 越界 / sku CTA opacity 卡滞 + MA3.2-003 wizard 跳页 closed-invalid-for-now                                                                                                                                                   |

## MV 门禁核验基线（MR0.1）

主门禁 57 项 exit 0 + `test:scripts` exit 0（343 passed）。MV 对比净增量 ≤ 0。
