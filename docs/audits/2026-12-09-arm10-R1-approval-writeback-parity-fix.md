# arm10 R1 — P1-MA3.6-001 审批假反馈断链修复（toast→数据源回写 parity）

> Source: `docs/backlog/audit-remediation-r10-roadmap.md` R1 行 · finding：`P1-MA3.6-001`（`docs/audits/2026-12-08-arm10-MA3.6-mall-doc-iot-uiux.md`）· 裁决：`docs/audits/2026-12-08-arm10-MR1.0-adjudication.md`

## 1. 缺陷与判级复述

doc-hitl-inbox（单审 + 批量审）与 mall-distribution（提现审核 + 批量结算）的审批/结算动作只发 toast，承诺的效果（行状态翻转、计数刷新、选择清理）在数据面不可见——假反馈断链，P1（审批主路径反馈语义失真）。

## 2. 先红证据（MA3.6 会话已落）

两个 spec 已由 MA3.6 后续会话先行写入 parity 断言（`tests/e2e/flux/replication-doc-hitl-inbox.flux-spec.ts`、`replication-mall-distribution.flux-spec.ts` + 新增 `tests/e2e/flux/sundial-overlay-dark.flux-spec.ts` 属 R2），修复前运行必红：mock backend 无 `settleBatch` 端点、`inboxPage` 行数据不含审批状态、batch 动作无 then 回写链（行不翻转、批量条不消失）。终态收尾已实跑留档（schema+mock 四文件临时还原 HEAD、parity 断言保留）：红态输出见 §5「先红归因」两份 `_tmp/r1-*-RED.log`。

## 3. 修复内容

### 3.1 crud handle 补 `setSelection` 能力（包能力，回写链的前置）

- `packages/flux-renderers-data/src/crud-definition/contracts.ts`：新增 `setSelection` CapabilityContract——**args `kind: 'unknown'`（与 table `definitions/table.ts` setSelection 契约同形）**：真机判别实验证明模板求值后的 payload 会以 preserve-literal 包络形态到达运行时校验层，精确 object shape 会误拒（首版红：`component<crud>:setSelection payload does not match the published host args contract`）。
- `crud-renderer-state.ts`：`useCrudHandle` 增 `setSelection?: (keys) => void`；methods 集按需追加（latest-mirror 模式，方法集变化才重注册）；invoke 侧按 table 先例做容错解包（裸数组 / `{selectedRowKeys}` / preserve-literal value 包络，均退化到清空）。
- `crud-renderer.tsx`：`handleSetSelection`（scope.update(selectionStatePath, keys.map(String))）接线。
- 与 table `setSelection` handle 对齐（`use-table-handle.ts` 先例）；schema 侧 `component:setSelection` action（linear-issues 先例）从此对 crud 可用。
- 单测：`crud-renderer-state.unit.test.tsx` 新增 setSelection 注册/invoke/退化钉；`data-renderer-contracts.test.ts` 合同序更新；`contract-honesty.test.ts` discoveryBaseline `capabilityHandles` 17→18。

**strict 编译通道判别（先红→修后绿）**：首版 e2e 红两处——①`then` 链内 `component:setSelection` 触发 `unvalidated-component-target`（dev server 模块缓存未含新契约，重启 playground dev server 后 strict 诊断消失，证明根因是陈旧编译面而非 schema 写法）；②HITL 弹层 `onApproval` then 链内 `component:refresh` 因弹层 body 是独立编译 fragment、跨 fragment 目标打字不可用而恒红——改用与同弹层 reject/bypass 路径同族的 `refreshNearest`（无 componentId，不走目标打字通道）。

### 3.2 doc-hitl-inbox 回写链

- `mock-backend-repl-doc.ts`：`InboxRow` 增 `approvalStatus: 'pending' | 'approved' | 'rejected'`；`inboxPage` 由 `decidedApprovalNos` 闭包派生行状态（approve/reject/batchApprove 已写该闭包）——跨 hash-route remount 持久（同一 mock session 闭包）。
- `doc-hitl-inbox.json`：新增 审批状态 status 列（pending/approved/rejected → 待审批/已批准/已驳回）；批量通过 `then` 补 `component:refresh` + `component:setSelection []`（行翻转 + 批量条消失）；HITL 卡 `onApproval` 批准分支 `then` 补 `refreshNearest`（同弹层 reject/bypass 同族通道，弹层后 crud 行 6 翻转）。

### 3.3 mall-distribution 回写链

- `mock-backend-repl-mall.ts`：新增 `POST /r/ReplMall__settleBatch`（`orderNos` 镜像 `lastSettleBatchBody`；空集拒绝 `REPL_MALL_SETTLE_EMPTY`；闭包 `settledOrderNos` 覆写行状态）；`commissionPage`/`commissionExport` 走 `currentCommissionRows()` 覆写视图；hooks 接口增 `lastSettleBatchBody`。
- `mall-distribution.json`：发起结算由纯 toast 改为 ajax `settleBatch` → toast（原文案保留，spec 文本断言兼容）→ `component:refresh` → `component:setSelection []`；补 `onError` toast。

## 4. 全仓同族清扫

审批/批量操作类 demo 页 toast-回写对账：`complex-pages/page-schemas/` 全量 grep `batch-bar`（4 页）逐页核对动作链：

| 页                   | 批量动作     | 回写 parity                                                |
| -------------------- | ------------ | ---------------------------------------------------------- |
| doc-hitl-inbox       | 批量通过     | 本轮修复（refresh + setSelection + 数据面 approvalStatus） |
| mall-distribution    | 发起结算     | 本轮修复（真端点 settleBatch + refresh + setSelection）    |
| antdpro-list         | 批量删除     | 已有（ajax + `component:refresh`，行真实删除）             |
| itam-asset-inventory | 批量打印标签 | N/A（打印为客户端动作，不承载数据回写承诺）                |

弹层内单行审批（doc-hitl 批准/驳回/越权兜底、mall 提现审核）live 复核：均已带 `refreshNearest`/`refreshSource` + 关闭链。**结论：本次修复后同族零剩余缺口。**

## 5. 验证记录（终态）

- 单元：flux-renderers-data 涉改三文件（contract-honesty / data-renderer-contracts / crud-renderer-state.unit）全绿；playground 70 文件 / 676 tests 全绿；涉包 typecheck 绿。
- e2e 真机（flux-test runner + playground dev server 4178）：
  - `replication-doc-hitl-inbox.flux-spec.ts` **passed**——R1 parity（批量后行翻转/批量条消失、HITL 后行 6 翻转、hash-route remount 持久性）全过 + Case 6 既有红经 en-route ①修复后通过。
  - `replication-mall-distribution.flux-spec.ts` **passed**——settleBatch payload 精确断言（ORD-2026-1003/1005）、行翻转、批量条隐藏、payoutAudit payload、三 rejection 用例按设计噪声豁免。
  - `sundial-overlay-dark.flux-spec.ts` **passed**（R2 报告）。
- 先红归因（收尾复跑，dev server 4179 + `flux-test run --base-url … --spec <file>`；schema+mock 四文件临时还原 HEAD、spec parity 断言保留，run 后已还原并复绿；vite 重启消缓存污染）：
  - `replication-doc-hitl-inbox` 红：`poll timeout (rows 1/2 flip to 已批准 after batch toast)`（`_tmp/r1-doc-RED.log`，0 passed / 1 failed）——批量 toast 后行徽标不翻转，回写链缺失实证。
  - `replication-mall-distribution` 红：`retry timeout (ReplMall__settleBatch >= 1): last 0`（`_tmp/r1-mall-RED.log`，0 passed / 1 failed）——发起结算无真实端点调用，纯 toast 断链实证。
- 收尾复绿复跑（修复态，同 runner）：doc `1 passed / 0 failed`（4.2s，`_tmp/r1-doc-green3.log`）；mall `1 passed / 0 failed`（25.3s，`_tmp/r1-mall-green3.log`）。typecheck 终态复跑：`pnpm --filter @nop-chaos/flux-playground typecheck`、`pnpm --filter @nop-chaos/flux-renderers-data typecheck` 均 exit 0；`pnpm --filter @nop-chaos/flux-renderers-data test` 196 文件 / 1202 tests 全绿（含 §3.1 新增钉）。

### 5.1 en-route 修复（R1 验证途中实证的既有缺陷，先红后绿，随本批交付）

| #    | 缺陷                                                                                                  | 根因                                                                                                                                                                             | 修复                                                                                                              | 回归                 |
| ---- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | -------------------- |
| ①    | doc-hitl spec Case 6 既有红（stash 归因实验实证 HEAD 同红）：被门禁拦截的空驳回提交打 `console.error` | render-host plan-551 静音护栏只认 `{ok:false,error[]}` 包络，而 action pipeline 对失败 action 上报裸 `result.error`（ValidationError[]）——护栏自 plan 551 落地起对本形态从未生效 | `render-host.tsx` 补裸 ValidationError[] 识别分支（同 inline-surfacing 意图）                                     | doc spec Case 6 全过 |
| ②    | mall spec focus ①/交互⑤ 审核 dialog 打不开（确定性）                                                  | 固定右列首个审核按钮 1280×800 位于 y=865 首屏下方；driver locator click 不自动滚动，`elementFromPoint` 实证点击落在页内主题切换 select                                           | 两处点击前补 `scrollIntoView({block:'center'})`（spec 既有稳健化形态）                                            | 两 case 过           |
| ③    | mall spec 三 rejection 用例的预期 action-error 噪声命中 spec 末尾浏览器错误总清点                     | spec 自身 case-order 注释已裁决该噪声（旧 allowConsoleErrors(1) 先例）但迁移未落 `ignoreConsoleErrors` 导出                                                                      | spec 补 `ignoreConsoleErrors` 导出（scope 限 `REPL_MALL_RULE_INVALID`/`REPL_MALL_PAYOUT_REJECTED_REQUIRED` 两码） | spec 末尾总清点过    |
| gate | ②新增 2 处 `ft.evaluate`                                                                              | —                                                                                                                                                                                | `e2e-dom-assertion-baseline` evaluate 1756→1758 再注册（附 DIAG 证据注记），gate exit 0                           | —                    |

## 6. non-goals / 移交

- mall `distPivot` 聚合仍按基础行集计算（settled 覆写不参与 pivot）——KPI 断言口径依赖基础行集，且 spec 时序上 pivot 用例先于结算用例；登记为口径注记非缺陷。
- 批量条动作后自动清选择为 schema 级 then 链显式行为，未改为 batch-bar 内建默认（渲染器行为面变更超出 R1 范围，如需推广另立 plan）。

## MV live-recheck follow-up（2026-12-09）

MV 真机复测（独立 fresh 代理）发现残留：**mall-distribution 单审 dialog 路径无写回**——批量路径已修，但 `mock-backend-repl-mall.ts` 的 `payoutAudit` 分支只返回 `{payoutId, status:'settled'}` 不写 `settledOrderNos`，审批 toast 承诺的行状态变化在 re-query 中不可见（复测 FAIL 留档于 MV live-recheck 记录）。

修复：payoutAudit 分支按 `payoutId → buildCommissionRows().find(...)` 映射行 orderNo 写入 `settledOrderNos`（auditResult 非 rejected 时）。红态证据 = MV live-recheck FAIL（含复现配方：审核 → 通过打款 → 刷新 → 行仍"待结算"）；绿态证据 = `replication-mall-distribution.flux-spec.ts` 交互⑤ 扩展单审 approve→refresh→行翻"已结算" parity 断言，flux-test 实跑 `_tmp/flux-runs/2026-12-09T01-07-11-091Z`（1 passed / 0 failed，25.8s）。playground typecheck exit 0。

## 7. 补遗（MV live-recheck 增量，同日并行交付面归并）

- mall 单行提现审核回写：`payoutAudit` 成功分支（非 rejected）也写入 `settledOrderNos`（`mock-backend-repl-mall.ts` payoutAudit 分支），使审核 toast 的状态变更承诺在重查可见；spec 交互⑤ 尾部补单审 parity 钉（approve 后 row 1 重查读 已结算，`replication-mall-distribution.flux-spec.ts:655-666`）。与批量路径同契约、同族收敛。
- cold closure audit（2026-12-09，独立 fresh 子代理）verdict **pass-with-minors**（零 Blocker/Major；3 Minor 为索引簿记，MG 收口已修）：`docs/audits/2026-12-09-arm10-closure-audit.md`。
