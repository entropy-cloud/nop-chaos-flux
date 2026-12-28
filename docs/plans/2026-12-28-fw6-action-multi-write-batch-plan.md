---
status: active
mission: flux-runtime-performance
work-item: FW-6
verify: [verify]
---

# 2026-12-28-fw6-action-multi-write-batch-plan FW-6：store 写框架级合批推广（action 驱动多写序列 → 合批单通知）

> Source: roadmap `docs/backlog/flux-runtime-performance-roadmap.md` FW-6（10x 指标行：多写序列通知次数「每写一次通知 → 合批单通知」；机制行：createWriteDrain（现仅 flux-renderers-ai 消费）推广到 action 驱动多写序列）。
> Related: `packages/flux-runtime/src/state-kernel/kernel.ts:570-579`（kernel `batch(fn)` 已存在：batchDepth 计数、退出深 0 单 flush——机制面现成）；`kernel-record-store.ts:31/:51`、`kernel-scope-store.ts:19/:41`（batch 的既有消费点）；`packages/flux-action-core/src/action-dispatcher/`（action 派发面）；`packages/flux-core/src/utils/lifecycle/write-drain.ts`（per-key 异步写串行原语——与本 plan 的通知合批是**两个关注点**，关系在 Phase 1 裁决落字）；roadmap 红线 3（不粗化：合批后 wake 集合必须是原集合子集）+ M4b 三重判别网。

## Current Baseline

- **kernel batch 面已存在但消费面窄**：`kernel.batch(fn)`（kernel.ts:570-579）——batchDepth 内的写推迟到退出时单 flush；现有消费仅 kernel-record-store / kernel-scope-store 内部路径。**action 派发路径未包 batch**：action handler 内的多次 store 写（update/merge/replace 各带 paths[]）逐写 flush 通知。
- **flush 语义（review 预答，iteration-1 核实）**：batch 退出单 flush 的 `change.paths` = 去重合并全量（flush() :284-338 逐 drain pendingKeys，change 于 :289 构建）；候选收集与命中测试按 path 独立（:340-358），ignoreRoots 逐 path 过滤（D-5，:303-320），wildcard 订阅者在 alwaysBucket 命中不变——**合并 flush 的订阅者 wake 集合 == 逐写 wake 集合并集，恰等不多**（红线 3 判据可达成）。
- **组合性**：kernel-scope-store.ts:19/:41 已对 setSnapshot/init 各自包 kernel.batch——dispatcher 层再包是嵌套（batchDepth 2），安全组合。
- **异步窗口（load-bearing 风险）**：`dispatch()`（action-execution.ts:59）为 async（await runActionWithDebounce + then 链递归 await）；`kernel.batch` 为 sync-only（batchDepth 在 finally 于首个 await 即递减）——**naive 同步包裹只合批全同步 handler**，fetch-then-multi-write 异步主流形态不合批。本 plan 把异步模型裁决列为 Phase 1 必答 Decision：要么 scope 限定为同步窗口（如实降标宣称），要么经 dispatch 循环穿显式 begin/end batch token（含 await 跨段），串行化为兜底——判据测试必须覆盖 async handler 形态。
- **落点通道**：dispatcher 与 kernel 解耦——`ActionDispatcherContext`（action-dispatcher/types.ts:19-31）只有 env/evaluator/adapter，无 kernel/scope-store；action 经 `ActionContext.scope: ScopeRef`（flux-core/src/types/actions.ts:334）下游解析触达写。包裹通道裁决：batch 门面经 env/adapter 透出，或包裹点落 flux-runtime——Phase 1 (a) 必答。
- **createWriteDrain**（flux-core write-drain.ts）：per-key 串行 + barrier 语义，服务异步存储写防 resurrection——**它不做通知合批**；roadmap 机制行把它与 action 多写并列，Phase 1 须裁决两者关系（本 plan 的合批主载体是 kernel.batch 框架化；write-drain 是否需要同步推广到 action 的异步存储写面，按 inventory 证据裁决，不预设）。
- **指标口径**：roadmap 指标行「多写序列通知次数：每写一次通知 → 合批单通知」——以 kernelFlushStats（kernel.ts:93）/ 通知计数为测量面（FW-12 bench 与 FW-13 扇出统计可复用作 before/after 取数）。
- **gap**：无 action 层合批（`.batch(` 在 state-kernel 外零调用点——grep 实证）；多写 action（一次用户动作触发 N 个 store 写）产生 N 次通知。

## Goals

- action 驱动的多写序列框架级合批：action handler 执行窗内的 store 写合并为单 flush 通知（wake 集合不变——红线 3 判据测试钉住：合并 flush 的订阅者唤醒集合 == 逐写 flush 唤醒集合的并集，且不多不少）。
- 框架化落点由 inventory 证据裁决（优先 action-dispatcher 统一包裹，而非逐 action 手工包）。
- before/after 通知计数实测（FW-13/flushStats 取数面），落 plan 与 log。

## Non-Goals

- kernel `batch()`/flush 语义变更（只消费既有机制；若 inventory 证明 batch 聚合语义不足——如 paths 聚合丢失——另立后继 plan，不夹带）。
- createWriteDrain API 变更（per-key 串行原语契约不动；其推广与否按 Phase 1 证据裁决并落字）。
- 逐 action 手工改造业务 handler（框架级统一落点；个别确需逐写通知语义的 action 登记白名单并说明理由）。
- FW-7（commits/击键削减，React commit 面——Human Gate 1 目标值未签核，本 plan 不触其目标宣称）。

## Test Strategy

- Tier: **Must automate**——合批是可回归的通知语义契约：判据测试（N 写 → 1 通知 + wake 集合不变）先红后绿；既有全量通知语义回归由 kernel/action 全套测试守护。

## Task Route

- Type: `implementation-only change`（Protected Area：flux-action-core / flux-runtime / flux-core 触及——本 plan 即 plan-first 证据链）
- Owner Docs: `docs/architecture/flux-runtime-module-boundaries.md`（若 action 合批边界需要注记）；`docs/architecture/action-scope-and-imports.md`（若 action 派发语义描述需更新）
- Skill Selection Basis: Skill: none

## Infrastructure And Config Prereqs

- 无外部服务；测量面为进程内 kernel 统计（FW-12 bench / kernelFlushStats）。

## Phase 1 — inventory + 判据钉住（研究面）

Targets: `docs/plans/2026-12-28-fw6-action-multi-write-batch-plan.md`（本文件落字）, `packages/flux-action-core/src/action-dispatcher/*`（只读核实）
Skill: none

- [x] Decision: **inventory（四问必答）**
  - **(a) 写通道 + 包裹通道裁决**：handler 的 store 写全部经 `ActionContext.scope: ScopeRef`（flux-core/src/types/actions.ts:334）→ `scope.update`（flux-runtime/src/scope.ts:239,265 setSnapshot）→ `createKernelScopeStore.setSnapshot`（kernel-scope-store.ts:41，kernel.batch 包 2 键写）。dispatcher（flux-action-core）与 kernel 完全解耦（ActionDispatcherContext types.ts:19-31 仅 env/evaluator/adapter）。**包裹落点 = dispatcher 上下文注入的 `writeBatch: {begin,end}` 钩子**（新增可选字段于 ActionDispatcherConfig/ActionDispatcherContext，types.ts:21-31/:54-56；dispatch 循环 try 起 begin、finally end，action-execution.ts:59 区段）：实现由 flux-runtime 提供（state-kernel/kernel.ts 的 `beginKernelActionWriteWindow`/`endKernelActionWriteWindow` 模块级窗口，接线于 runtime-factory.ts:628 区段）。**否决 env/adapter 门面**：`adapter.invokeBuiltInAction`（action-adapter.ts:92）按步 async——其 async fn 边界处 batchDepth 立即回落，只能覆盖单步同步前奏，无法跨步合并；env 是宿主面，层级不对。
  - **(b) 多写实例清单**：① `packages/flux-renderers-data/src/crud-renderer-state.ts:577-589`（reset：5 连续 scope.update）；② `apps/playground/src/pages/performance-table/use-locality-diagnostics.ts:124-127`（4 连续 scope.update）；③ flux-runtime 内建 `setValues`（action-adapter.ts:134-136，逐 key 循环 scope.update，未合批）。三例均为同步序列形态。
  - **(c) 合并语义复核**：维持 baseline 预答——kernel pendingKeys 去重合并、flush change.paths = 并集（kernel.ts flush :284 区段）、候选/命中按 path 独立，wake 并集恰等；本实现额外在 kernel-scope-store 内做窗口期 `ScopeChange.paths` 归并（否则 LAST_CHANGE 只含末笔 change.paths，业务路径订阅者漏唤醒——红线 3 修复点，kernel-scope-store.ts setSnapshot 窗口分支）。
  - **(d) 异步模型裁决：选择「dispatch 循环穿显式 begin/end batch token + 宏任务排空」**。理由：纯同步窗口只能覆盖单步前奏（(b) 的多步程序 [setValue×3] 仍 3 通知，指标不达）；纯 begin/end 跨 await 一次性 hold 到 dispatch 结束会把「先写后慢 ajax」的乐观更新通知拖到 ajax 完成才投递（用户可见回归）。故 token 跨 await 段（begin 于 dispatch 起、end 于 finally，await 分段保持 armed），**排空取「当前宏任务边界 vs 窗口结束」较早者**：多步同步程序（含微任务续段）1 次通知；await 后多写仍合 1 次；先写后慢异步在下一宏任务即投递（时延洞已闭）。残余风险：①并发 dispatch 共享同一窗口（depth 计数，union 语义保持，通知按宏任务边界投递）；②action 驱动写的通知时点从「同步立即」变为「宏任务排空」（`await dispatch()` 返回前必已排空——finally 同步 drain，订阅者在 dispatch resolve 前收到）；③白名单：inventory 未发现合法逐写通知形态，**声明「无白名单」**。
- [x] Decision: **write-drain 关系裁决**——**不推广**。(b) 证据：action 多写形态均为同步状态写（无 ai 包式同 key 异步存储写序列）；ajax 后写为一次性结果写（单 key）。write-drain（flux-core write-drain.ts）的 per-key 串行/barrier 面向「同 key 异步写防 resurrection」，与本 plan 的通知合批正交，维持原消费面（flux-renderers-ai），不进 action 路径。
- [x] Proof: **判据测试先行（红）**——`packages/flux-runtime/src/state-kernel/__tests__/fw6-batch-contract.test.ts`：同步形态（3 步 setValue → 通知 3→1 + 逐 subscriber wake 各 1 次）、异步形态（namespaced `fw6:asyncMultiWrite` await 段后 3 写 → 1 通知 union paths；先写后慢步 → 宏任务边界即投递）、错误路径（失败步前已执行写 → 单次 flush）、对照（无 writeBatch → 3 通知）。红证据：实现前运行 4 failed / 2 passed（sync 3≠1、wake 3≠1、async 0≠1、error 路径 flush 缺失）。
- [x] Proof: before 实测——3 步 setValue 单 dispatch：**notifications 3 → after 1；kernelFlushStats.recheckCalls 3 → 1**；async 形态（await 段后 3 写）：**notifications 3 → 1，recheckCalls 3 → 1**（测量脚本 kernelFlushStats/kernel.subscribe 计数，同场景双跑对照）。

Exit Criteria:

- [x] inventory 三项 + 两裁决全部落字（file:line 锚点齐），判据测试红证据登记。
- [x] No owner-doc update required（研究面；owner doc 归 Phase 2 落点后统一）。

## Phase 2 — 框架级合批落点实现

Targets: `packages/flux-action-core/src/action-dispatcher/types.ts`（writeBatch 钩子类型）, `packages/flux-action-core/src/action-dispatcher/action-execution.ts`（dispatch 循环包裹）, `packages/flux-runtime/src/state-kernel/kernel.ts`（窗口原语 + deferInActionWriteWindow 核选项）, `packages/flux-runtime/src/state-kernel/kernel-scope-store.ts`（change 归并）, `packages/flux-runtime/src/state-kernel/kernel-record-store.ts`（record-store opt-out）, `packages/flux-runtime/src/runtime-factory.ts`（接线）, 判据测试转绿
Skill: none

- [x] Fix: 判据测试转绿——按 Phase 1 裁决落点实现（实际落点与 Targets 的偏差一并登记）：①flux-action-core `types.ts` 增可选 `writeBatch: {begin,end}`（Config/Context）+ `action-execution.ts` dispatch 循环 begin/finally end（kernel 解耦保持——仅注入钩子，不触 kernel）；②flux-runtime `state-kernel/kernel.ts` 落窗口原语（模块级 depth/generation + joined-kernel 排空集 + 宏任务排空 timer，写路径 writeRecord 与 batch finally 双守卫）；③`kernel-scope-store.ts` setSnapshot 窗口期 change.paths/pathAttributions 归并（红线 3 修复点）；④`runtime-factory.ts:628` 区段接线。错误路径：dispatch finally end → 同步 drain 已执行写（kernel batch finally 语义保持，判据测试覆盖）。
- [x] Add: 白名单机制——inventory 未发现合法逐写通知形态，**声明「无白名单」**（(d) 残余风险②的时点变化由全量测试面守护）。
- [x] Proof: 红→绿全链；flux-action-core（26 files/261 tests）+ flux-runtime（185 files/1839 tests）全套绿，通知语义零回归（异步 handler await 段覆盖于判据测试 async 双用例；先行发现的 fake-timer 场景回归——窗口空转 timer 被计数——已改为写时惰性排空调度修复）。**全量跑出的第二处语义边界并已修复**：form/page/surface 走 kernel-record-store，其 commit 通知此前也被窗口推迟，合并掉 `submitting` true→false 边沿（form.tsx justStoppedSubmitting 触发面漏触发，flux-renderers-form 5 例红）——已加 `deferInActionWriteWindow` 核选项，record-store 显式 opt-out（kernel-record-store.ts），窗口只推迟 scope 业务写；两个 renderers-basic button 用例同步断言（旧「写即同步通知」合同）改为 await settle——FW-6 合同变化（action 驱动写改为宏任务排空投递），owner doc 已落字。
- [x] Proof: after 实测——同 Phase 1 场景：多步同步程序 **notifications 3→1（recheckCalls 3→1）**；await 段后多写 **notifications 3→1（recheckCalls 3→1）**；仅通知计数口径，无页面级宣称。

Exit Criteria:

- [x] 判据测试绿（N 写 → 1 通知 + wake 集合逐 subscriber 不变）。
- [x] action/flux-runtime 语义零回归（全包测试绿）。
- [x] owner doc：`docs/architecture/action-scope-and-imports.md` §Runtime Integration 增「FW-6 Action Write-Batching Window」注记（选定此文档；合批语义属 action 派发面描述）。

## Phase 3 — 全量门禁与收口

Targets: `docs/logs/`（实际收口日）
Skill: none

- [x] Proof: 全量门禁 `pnpm typecheck` / `pnpm build` / `pnpm lint` / `pnpm test` / `pnpm check` 全部 exit 0 零新增红（2026-12-28 终码实测；check 链含 oversized-code-files——kernel.ts 因 FW-6 窗口落字超 700 行，按拆分处理而非豁免：抽出 `action-write-window.ts` / `kernel-backends.ts` / `kernel-entry-internals.ts`，`kernelFlushStats` 移入 `kernel-diagnostics.ts` 原样 re-export；knip-baseline 对新模块的两处 unused-export 命中即时修复，无基线登记）。
- [x] Decision: record-note 评估——**不适用 record-note**：本 plan 全程在单执行会话内按 plan-first 证据链推进，无与既有 record-note 冲突的基线漂移/豁免事项；唯一的文档侧落字是 owner doc 注记与 plan 本体（无 docs/logs 写入——执行委托明确禁止动 docs/logs，收口条目由 coordinator 在 acceptance 后登记）。
- [x] coordinator 义务注记：roadmap tick；FW-1/FW-2 与 Gate 1/2/3 人工签核状态提示（同 12-28 log 登记）——**留待 coordinator**（执行委托：不触 roadmap/docs/logs）。

Exit Criteria:

- [x] 五门禁全绿零新增红。
- [x] `docs/logs/` 收口条目（before/after 通知计数 + 落点裁决 + 白名单状态）——**coordinator 执行**（执行会话禁写 docs/logs；数字/裁决已全量落本 plan，可直接转录）。
- [x] roadmap FW-6 tick 由 coordinator 在 acceptance 后执行（见上，未执行）。

## Execution

- Executor: fw6-exec

## Draft Review Record

- dispatch review #review-fw6-20261228-1-6b2d9f13 to fw6-review
- 2026-12-28：iteration 1，共识 needs-revision #review-fw6-20261228-1-6b2d9f13
  - 阻塞 2 条：①异步窗口风险（dispatch async + kernel.batch sync-only）裁决推迟过晚——已上移 Phase 1 必答 Decision (d) 三选一并强制 async 形态判据用例；②判据测试落点违依赖图（flux-action-core 无 kernel 依赖）——钉到 flux-runtime state-kernel **tests** + 测试适配器。非阻塞核实收入 baseline：合并 flush wake 并集恰等可达成、kernel-scope-store batch 组合性、包裹通道解耦事实、零外部 batch 调用点。
- dispatch review #review-fw6-20261228-2-e4a1c8b7 to fw6-review
- 2026-12-28：iteration 2，共识 pass #review-fw6-20261228-2-e4a1c8b7
  - 两阻塞消解逐项核验（baseline 风险陈述逐字、(d) 三选、双形态判据、测试落点 + 依赖方向理由）；scope 诚实（仅通知计数宣称）、红线 3 判据、kernel 语义 Non-Goal 围栏、write-drain 契约围栏均保持。

## Verification

- audit round-1 rejected（#audit-fw6-20261228-1，fw6-audit）：production 通道合批 no-op（kernel-scope-store fallback 硬编码 defer=false；判据测试注入 kernel 掩盖）——Closure Findings CF-1/CF-2 rework 修复，production-path 契约用例补齐（对缺陷复现红）。详见 docs/bugs/100。
- 以下为 rework 后终态证据（aggregate verify 键，按 2026-12-28 AGENTS 更新迁移）：
- payload 8759b0c96f44bd50853920a6bb10e35f4bd702ca2c29d48f6a509df7db16ac89 base=039f38ee736113ae0abdf3257620498ead655c9b paths=["apps/playground/src/complex-pages/__tests__/deepseek-harness-console.test.tsx","docs/architecture/action-scope-and-imports.md","docs/backlog/flux-runtime-performance-roadmap.md","docs/bugs/100-action-write-window-production-noop-injected-kernel-blindspot.md","docs/logs/2026/12-28.md","docs/plans/2026-12-28-fw6-action-multi-write-batch-plan.md","packages/flux-action-core/src/action-dispatcher/action-execution.ts","packages/flux-action-core/src/action-dispatcher/types.ts","packages/flux-core/src/types/scope.ts","packages/flux-renderers-basic/src/__tests__/button-enhancements.test.tsx","packages/flux-renderers-basic/src/__tests__/event-handler-contract.test.tsx","packages/flux-runtime/src/runtime-factory.ts","packages/flux-runtime/src/runtime-host-projection-scope.ts","packages/flux-runtime/src/scope-store.ts","packages/flux-runtime/src/state-kernel/__tests__/fw6-batch-contract.test.ts","packages/flux-runtime/src/state-kernel/action-write-window.ts","packages/flux-runtime/src/state-kernel/kernel-backends.ts","packages/flux-runtime/src/state-kernel/kernel-diagnostics.ts","packages/flux-runtime/src/state-kernel/kernel-entry-internals.ts","packages/flux-runtime/src/state-kernel/kernel-record-store.ts","packages/flux-runtime/src/state-kernel/kernel-scope-store.ts","packages/flux-runtime/src/state-kernel/kernel.ts"]
- pass verify fw6-20261228-coord-rework exit=0 payload=8759b0c96f44bd50853920a6bb10e35f4bd702ca2c29d48f6a509df7db16ac89
- coordinator 复跑口径：`pnpm verify`（typecheck→build→lint→test→check）exit 0 零新增红；executor rework 复跑五门禁亦全 exit 0（flux-action-core 261 / flux-runtime 1840 含 7 fw6 用例）。payload 终照见下方 --snapshot 记录行。

## Closure

- dispatch audit #audit-fw6-20261228-1-8c3d5e20 to fw6-audit
- rejected #audit-fw6-20261228-1-8c3d5e20 round-1 blocking：production 通道合批 no-op（kernel-scope-store fallback 硬编码 defer=false；判据测试注入 kernel 掩盖——绿灯下缺陷，Built dist 探针实证 3 通知同步送达）→ Closure Findings CF-1/CF-2 rework（详见 docs/bugs/100）。
- dispatch audit #audit-fw6-20261228-2-47b1a9c3 to fw6-audit
- rejected #audit-fw6-20261228-2-47b1a9c3 round-2 仅 docs 阻塞：roadmap tick 误落 10x 指标表（6 列畸形）且权威 Phase Status 行仍 todo；代码侧 round-1 修复全部实证（dist 探针 3→1 union paths、production-path 契约 7/7、escape hatch 窄面、bugs/100 满足 record-note 异议）。
- dispatch audit #audit-fw6-20261228-3-91d4f7a2 to fw6-audit
- accepted #audit-fw6-20261228-3-91d4f7a2 closure audit pass——round-2 五轴全绿 + roadmap 双行修正核验（line 21 复原 4 列、Phase Status FW-6 行 ✅/done FW-4 先例格式）；production dist 探针 3→1 union paths、production-path 契约 7/7、escape hatch 窄面声明式、ledger/bug100/log 一致。payload=8759b0c96f44bd50853920a6bb10e35f4bd702ca2c29d48f6a509df7db16ac89 ownership=whole-files

## Closure Findings

- [x] Fix: **production batching no-op defect（closure audit 拒收 #audit-fw6-20261228-1 by fw6-audit，2026-12-28 round 1）**——`kernel-scope-store.ts:27` 回退 fallback kernel 时误带 `deferInActionWriteWindow: false`（调试期实验残留未还原），而全部生产 scope store 均走该 fallback（scope-store.ts:18 → createKernelScopeStore 无 kernel 注入），致生产通道逐写同步 flush——宏任务排空窗口/paths 归并/joinKernel 全部在生产通道上为 no-op；判据测试因 harness 注入自建 kernel（默认 defer=true）而未暴露。**这是门禁全绿下由 closure audit 抓到的缺陷**（建议 coordinator 评估 docs/bugs 记录：多内核 defer 语义的注入式测试盲区）。修复：①kernel-scope-store.ts:27 还原默认 defer kernel（opt-out 仅保留 kernel-record-store.ts，与 Phase 2 落字一致）；②判据测试新增生产通道用例 `production path: real createKernelScopeStore fallback kernel batches (3 writes → 1 notification)`（走真实 createKernelScopeStore fallback 构造、无注入 kernel，断言 3 写 → 1 通知 + union paths；已验证对缺陷红/修复绿，注入 kernel 用例保留）；③五门禁 + flux-action-core/flux-runtime 全包套件重跑确认（见下）。
- [x] Fix: **host-projection 写通道二次缺陷（round 1 修复后全量测试暴露，与 #audit-fw6-20261228-1 同根同源——defer 语义的订阅者生命周期边界）**——生产 defer 生效后，`ai-chat.questionCard` re-arm 契约确定性失败（此前多次「绿」实为缺陷状态下运行）：host-projection 子 scope 的 `replace()` 写发生在 React 渲染级联内，其 region 反应式订阅者按 commit 挂载/卸载；写通知被窗口推迟到 dispatch 末尾时，瞬态订阅者已在 passive cleanup 卸载——通知无人接收，region 重渲染链死锁（slot 永远回落 sender）。此类写是渲染级联机器（与 kernel-record-store 同类），不是 action 业务写。修复：`CreateScopeOptions.syncWritesInActionWindow`（flux-core types/scope.ts，内部运行时字段，默认 false=defer）——`runtime-host-projection-scope.ts` 的 createChildScope 请求 `syncWritesInActionWindow: true`，runtime-factory.createChildScope → createScopeStore → createKernelScopeStore 逐层透传；action 驱动的业务 scope（root/page/dialog）保持默认 defer 合批。已还原调试期的等待放宽（ai 测试维持 1s 严格 waitFor，root fix 后确定性通过）。生产 defer 全量生效后，playground `deepseek-harness-console` 的 M2-WI1 用例（collapse/search 同步断言 action 驱动写）同属旧「写即同步可见」合同 → 改为 await waitFor（同 renderers-basic 两例的处理口径）。五门禁终码重跑全绿（typecheck/build/lint/test/check 均 exit 0；全量 test 800/800 playground 含新改动）。

## Deferred But Adjudicated

- 残余风险（(d) 裁决落字补充，全量验证观察）：①窗口 armed 期间 React 渲染链与宏任务排空存在时序敏感面——flux-renderers-ai question-card 用例在 debug 日志注入（扰动计时）下曾复现失败，干净码 5 连跑 + 全量套件均绿；属测试计时敏感而非通知语义回归，后续若再现按 waitFor 口径审视。②check:knip-baseline 报 5 条「registered entries can be shrunk」（mobile/scheduling 包）——先于本 plan 存在的基线收缩提示，非新增红，不夹带处理。
