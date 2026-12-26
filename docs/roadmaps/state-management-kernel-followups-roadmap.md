---
audit-rounds: 0
---

# 状态管理内核后续完善 Roadmap（State Management Kernel Follow-ups）

> 目标：彻底清偿 `state-management-kernel-roadmap.md` 交付时具名路由的全部 Deferred / Follow-up 残留——把"记录在案"升级为"落地完成"，不留静默搁置项。
> 设计权威：`docs/architecture/state-management-kernel.md`（含 WI10 后的 §2.4/§6.5 修订版）；本 roadmap 每个 WI 的语义边界以该文档为准。
> 来源：`state-management-kernel-roadmap.md` 闭卷（2026-12-25，13/13 WI 交付，`docs/logs/2026/12-25.md` 完成总结）中具名路由的残留清单：WI5 LocalCell 生产激活、WI2 审计三条语义断言缺口、WI8 e2e 残余归档、WI11 InlineForm 二次 re-route、WI9/WI10 fork 退役裁决、WI11 flux-bundle 解绑 reopening、WI11 图式传播轨 Deferred、flux-slice 活体复验义务。
> 计划命名空间：`docs/plans/state-management-kernel-followups/`；一个 WI 对应一份 2–6 phase 执行计划。
> 启动 gate：无人工 gate——全部残留均为已交付计划具名路由的工程收尾项，不改变验收权威与业务范围。

## Work Item Status

### M1 — 语义面补齐与 e2e 残余归档

- [x] WI1 LocalCell 生产激活 + 内核语义显式断言补齐（Owner: `docs/architecture/state-management-kernel.md` §2.3; scope: 重放 `__registerLocalsCell__` 两处生产调用（`picker-state.ts`/`crud-renderer-ownership.ts` 的 ownerStatePath → kernel LocalCell，对外 `$_picker.selection`/`$_crud.<id>.*` 路径名逐字节不变、path 命中订阅桥保持），复跑 picker/crud 套件（WI5 Deferred 的 reopen 条件——WI7 已落地，触发成立）；顺带补齐 WI2 闭包审计三条显式断言缺口：subscribeDeps `[]`/`['*']` 直接单测、listener 错误隔离 / fn 内写入拦截显式断言、computed 首次 get 前不求值显式断言; Deliverable: LocalCell 生产激活 + 契约断言补齐 + 套件绿; deps: 无）。注：WI1 计划须在 Current Baseline 记录「flux-core 公开类型提升」为已裁定无残留（阶段 B 关闭未需要提升，维持内部契约），不作为本 WI 残留。
- [x] WI2 e2e 残余归档落地 + playground 既有红处置（Owner: `docs/testing/e2e-baseline-ledger.md`, `docs/testing/e2e-flake-ledger.md`; scope: WI8 验收 scoped 6 红的 ledger 登记三项落地（table-column-drag console-gate 假阳性族 A/B 证据入册、airtable case05 漂移 0.005059 入册或 `--visual write` 重录裁决、批次 61 红逐例对账框架填充为逐例结论）；playground `crud-selection-parity` list-mode 既有红（WI12 12-24 登记，WI9 复核同签名）做修复或正式台账登记二选一裁决；`monitor-channel` 瞬态与 `ai-chat-states` 批次 flake 复核归档; Deliverable: ledger 逐例结论填充 + 既有红归零或入册 + 复跑证据; deps: 无）。注：三项 ledger 登记与 61 红四族框架已由 WI10 落账（docs/logs/2026/12-25.md），本 WI 的真实 payload 是把框架填充为逐例结论 + playground 既有红处置——计划 Current Baseline 必须先对账 WI10 已落部分，避免重做。

### M2 — 结构收尾（InlineForm 归一 / flux-bundle 解绑 / fork 退役）

- [x] WI3 InlineForm FormRuntime 双代理归一（Owner: `docs/architecture/state-management-kernel.md` §3, `docs/architecture/flux-runtime-module-boundaries.md`; scope: `packages/flux-renderers-form-advanced/src/detail-view/projected-form-runtime.ts`（332 行）与 kernel 承载面的 store/runtime 双代理归一——4 个消费点（object-field.tsx:437、array-field-runtime.ts:60、condition-builder、variant-field）统一到单一投影构造；2 个锁定套件（composite-item-instance-path-drift、相关 object-field 套件）语义零修改为 parity 门；WI5 Deferred"语义自洽无行为债"的评估结论为本 WI 的起点而非终点; Deliverable: 单一投影实现 + 消费点归零双代理 + 套件零修改绿; deps: 无）
- [x] WI4 flux-bundle 解绑 xlang-debug + zustand peer 移除（Owner: `docs/architecture/flux-runtime-module-boundaries.md`; scope: 完成 state-management-kernel roadmap WI11 在 flux-bundle 侧不可满足的子句——把 flux-xlang-debug editor chunk 从 flux-bundle dist 解绑（独立 chunk / 独立入口 / host 按需加载三选一裁决），解绑后移除 flux-bundle 的 zustand peer + `check-flux-bundle-pack` fence 调整 + knip note reopening 关闭；A/B：解绑前后 e2e-legacy built-dist harness 构建绿; Deliverable: flux-bundle 零 zustand + 解绑方案落地 + harness 绿; deps: 无）
- [x] WI5 fork（useSyncExternalStoreWithSelector）退役裁决与迁移（Owner: `docs/architecture/renderer-runtime.md`; scope: 调用者清单迁移裁决与执行——现状非零（flux-react 内部 6 文件 + flow-designer-renderers + flux-bundle shim + 跨包 renderer 若干；WI9/WI10 记录的清单为准，执行时重测）；逐调用点迁移到 `useSyncExternalStore` 原生形态或 kernel `watch` 契约（ WI7 已建 watch 通道）；无法迁移的调用点逐个具名裁定永久保留；迁移后 fork 文件/shim 退役 + grep 零残留；flux-runtime `bug30-lastchange-freshness.test.ts` 等消费套件回归; Deliverable: fork 退役或逐点保留裁定清单 + 迁移回归绿; deps: 无）

### M3 — 图式传播轨与收口验收

- [x] WI6 alien-signals 图式传播轨（Owner: `docs/architecture/state-management-kernel.md` §2.1, §6.5; scope: WI11 Deferred 的正主——把 watch/computed 的依赖收集与失效从 kernel 收集器轨升级为 signal-graph 依赖边（alien-signals effect/computed 边），目标 wake-up 收益实证（WI11 基线 wake-ups 99 持平，图式轨预期下降；flux-slice 12-21 归档数字 200,970 重算/9,570 节点更新的改善形态为对照）；约束：§2.1 六语义与 S-01…S-15 双后端套件保持全绿、冻结契约不动、S-15 剪枝决策序列跨形态一致、登记序通知与级联批处理语义不变；flux-slice 活体复验在本 WI 内执行（alien-signals 已在 lockfile，WI11 未兑现的义务由本 WI 兑现）并消费 T4-4 判据; Deliverable: 图式轨实现 + 双形态基准对比 + flux-slice 活体数字落档; deps: 无）。注：本 WI 吸收 WI7 计划 Deferred「selector 逐字段自动收集（stage-A 精确化）」的机制面（reopen=WI11 ScopeSignalRegistry 已由本轨承接），计划 Current Baseline 须引用该吸收关系。
- [x] WI7 后续收口验收（Owner: `docs/architecture/state-management-kernel.md`; scope: 全量门禁一次跑通归因（typecheck/build/lint/test/check + e2e scoped/全量测量）、本 roadmap 各 WI 交付的 ledger/基线/owner-doc 收口对账、残留逐红归因清单、完成 bugs/lessons 总结落 `docs/logs/`; Deliverable: 收口报告 + 零未归属残留; deps: WI1, WI2, WI3, WI4, WI5, WI6）

## Dependency Graph

```mermaid
flowchart LR
  WI1[WI1 LocalCell 激活+断言补齐] --> WI7[WI7 收口验收]
  WI2[WI2 e2e 残余归档] --> WI7
  WI3[WI3 InlineForm 归一] --> WI7
  WI4[WI4 flux-bundle 解绑] --> WI7
  WI5[WI5 fork 退役裁决] --> WI7
  WI6[WI6 图式传播轨] --> WI7
```

## Cross-Cutting

- **契约不变量**：`StateKernel` 冻结公开契约（`subscribeDeps(deps, listener)` 签名、`LocalCell`/`Computed` 面）与全部既有公开导出面不变；`$_picker.selection`/`$_crud.<id>.*` 路径名、`$slot.{record,index}`/`$slot.{item,index,key}`、ERP 裸字段名红线继续有效。
- **测试口径**：结构归一类 WI（WI3/WI4/WI5/WI6）的 parity 门 = 既有 characterization/锁定套件**零修改绿**；新断言仅限 WI1 的显式缺口补齐与本 roadmap 新增回归钉。
- **无兼容层**：不新增 shim/开关/dual-write；退役对象随代码删除，验收证据按 WI9 D-1 先例以提交版本钉死。
- **单形态裁定**：WI12 D-3 先例（resolveChangeChannel 单形态、语义 backplane 原样）适用于本 roadmap 所有 store/channel 触碰面。
- **来源可溯**：每个 WI 的执行计划（docs/plans/state-management-kernel-followups/）其 Current Baseline 节必须引用来源计划/日志的具体 Deferred 条目与 reopen 触发条件；执行时若前提已变（如已被其它切片满足），按"范围裁定收编 Deferred"流程记录，不静默删除。
- **文档同步**：每次语义/机制变更同步 owner 文档（WI7 收口对账）；历史 audit/plan/log 不改。

## Rules

- 每个 WI 对应一份位于 `docs/plans/state-management-kernel-followups/` 的计划，计划遵循 `docs/age-guides/plan-authoring-and-execution.md`，由独立执行者实施、独立闭包审计关闭。
- 只有计划通过独立闭包审计后，才能把对应 WI 的复选框改为 `[x]`；本文件不添加状态列、日期或完成标记。
- roadmap 与 design 的任何修订经独立子 agent 共识审查（`docs/skills/roadmap-and-mission-authoring-with-consensus-review.md`）。
- 最后一个工作项勾选后，按 `docs/age-guides/roadmap-authoring.md` 完成总结节跑 bugs/lessons 收口并落日志。

## Deep Audit Record

（暂无记录；按 `docs/age-guides/roadmap-authoring.md` 追加。）
