---
status: active
mission: flux-runtime-performance
work-item: FW-3
verify: [verify]
---

# 2026-12-28-fw3-eval-allocation-reuse-plan FW-3：求值分配收敛（EvalContext 按 (scope, revision) 复用 + registry 快照按 epoch 复用）

> Source: roadmap `docs/backlog/flux-runtime-performance-roadmap.md` FW-3（10x 指标行：行级表达式求值分配「每次 O(rows) 对象 churn → 复用（零逐行分配）」）。
> Related: `packages/flux-formula/src/scope.ts:9-27`（createEvalContext：resolve/has/materialize 闭包 + materialized 缓存）；`packages/flux-formula/src/scope.ts:126-128`（toEvalContext 分流）；`packages/flux-formula/src/expression-compiler.ts:68`（exec 每次调用 createEvalContext）；`packages/flux-print-core/src/bind.ts:65/:121/:277`（print 侧独立 createEvalContext）；FW-12 bench W3（节点管线 workload——本 plan 的复跑取数面）；12-27/12-28 微基准结论（节点管线信号后端 ~15% 噪声边缘——分配收益需以分配计数而非墙钟为主要判据，墙钟预期诚实降标）；Protected Area（flux-formula/flux-runtime/flux-core）→ 本 plan 即 plan-first 证据链。
> Review 预答修正（iteration-1）：①**复用缓存位置上移**——ScopeRef 无 revision 字段（flux-core/src/types/scope.ts:39-63；revision 仅存在于 ScopeChange 事件与 kernel 内部计数器 kernel-scope-store.ts:24/:51），flux-formula 依赖图低于 flux-runtime 不可见 revision——**复用缓存放 flux-runtime 侧**（node 管线 / kernel-scope-store，revision 计数器所在层），flux-formula 侧不加键；②**可观测缝**——createEvalContext 返回不透明闭包，引用同一性不可断言——测试缝（计数包装或 WeakMap 注册）列为 Phase 1 交付物；③**「registry 快照按 epoch 复用」无真实所指**（flux-runtime/flux-core 无 epoch 概念）——真实候选：EvalContext 闭包内 materializeVisible 快照（flux-runtime/src/scope.ts:231-238，唯一逐 eval 快照分配）为主；source-registry（async-data/source-registry.ts，per-runtime 非 per-eval）为排除候选；标题/Goal 措辞按实际候选修正，「epoch」降级为 Phase 1 复核问题。
> Honesty 注记：roadmap 指标行引用的「O(rows) 对象 churn」为 2026-12-09 拟制时点快照；signal 后端 + T4-3 求值闭包复用落地后的实际分配形状未知——Phase 1 分配 inventory 是本 plan 的前提面，若 inventory 推翻指标前提（churn 已不显著），按 roadmap 递归循环纪律如实登记并裁决关闭/降标（AI 只登记，Human Gate 2 纪律适用于「放弃杠杆」裁定的签核）。

## Current Baseline

- **EvalContext 生命周期**：`createEvalContext(scope)`（flux-formula/scope.ts:9-27）每次调用分配闭包对象 + materialized 惰性缓存；`expression-compiler.ts:68` 每次 `exec` 新建；print 侧 bind.ts 自建同形闭包。**每次 exec 至少 1 个 context 分配**；materialize() 触发时另分配 `scope.materializeVisible()` 快照（scope revision 内缓存，跨 revision 重新分配）。
- **快照分配面（review 预答）**：真实候选唯 EvalContext 闭包内 `materializeVisible()` 快照（flux-runtime/src/scope.ts:231-238 → createVisibleViewHelpers，per-call 缓存）——即唯一逐 eval 快照分配；source-registry（flux-runtime/src/async-data/source-registry.ts，经 runtime-factory.ts:57/:96）为 per-runtime 非 per-eval，**排除**。安全性事实：context 三访问器中 resolve()/has() 实时走 scope.get/has，**复用安全性仅系于 materialized 快照**——revision 内跨 exec 复用须保证任何写（kernel 每写 revision +1，kernel-scope-store.ts:51）使快照失效。
- **测量面**：FW-12 `bench:kernel-dispatch` W3 = 节点管线（resolveNodeMeta+resolveNodeProps ×500 写）——可复跑；分配计数面**不存在**（墙钟无法区分分配与求值成本）。
- **已知结论边界**：12-27/12-28 双后端微基准 W3 墙钟 ~15%（噪声边缘）——分配收敛的墙钟收益预期低；判据应以**分配计数下降**为主、墙钟为辅（诚实降标）。

## Goals

- 分配 inventory：量化求值管线每次 write/row 的对象分配（EvalContext、materialize 快照、registry 快照等），逐分配点 file:line 锚定。
- 复用实现：EvalContext 复用缓存**放 flux-runtime 侧**（revision 可见层），键 = (scope 实例, kernel revision)（ScopeRef 无 revision 字段，flux-formula 不加键——依赖图不变）；materializeVisible 快照随 context 复用（revision 内有效，写后失效重分配）。语义零变化（resolve/has/materialize 返回值逐字节等价——差分测试钉住）。
- 判据：分配计数显著下降（before/after 实测落 plan）+ 墙钟诚实报告（预期噪声边缘）；行为零回归。

## Non-Goals

- 依赖追踪/通知语义变更（FW-6 已交付写窗口；本 plan 只动求值分配面）。
- print-core 的 createEvalContext（独立面，仅当 inventory 显示其参与热路径才纳入，否则登记）。
- 墙钟 10x 宣称（roadmap 指标行分配口径以分配计数判据承载；Human Gate 1 不涉本 plan）。
- FW-10（公式求值信号图轨——规范语义变更，另立计划）。

## Test Strategy

- Tier: **Must automate**——复用是行为契约：差分测试（复用前后 resolve/materialize 输出逐字节等价）+ revision 失效测试（revision 变化必须重新分配/重新 materialize，否则脏读）先红后绿。

## Task Route

- Type: `implementation-only change`（分配收敛；Protected Area 触及 flux-formula/flux-runtime/flux-core——本 plan 即证据链）
- Owner Docs: `docs/architecture/flux-core.md`（求值管线节，若 EvalContext 生命周期描述需更新）
- Skill Selection Basis: Skill: none

## Infrastructure And Config Prereqs

- 分配计数：Node/vitest 侧用 V8 allocation profile（`--heap-prof`/`node:inspector` SamplingHeapProfiler）或注入计数包装（executor 按可测性选择，落字方法与局限）；可复跑脚本入 `scripts/bench/` 或包内 bench 面（沿 FW-12 形态，不进默认门）。
- 无外部服务依赖。

## Phase 1 — 分配 inventory + 判据基线

Targets: 本文件落字, `scripts/bench/`（分配计数脚本，沿 FW-12 形态）
Skill: none

- [x] Decision: **分配点 inventory**——对求值管线（expression-compiler exec → evaluateNode → materialize）与 registry 快照面做逐分配点定位（V8 heap profile 或计数包装），产出：每次 write/row 分配的对象清单（类型/数量/字节）+ file:line；「registry 快照」分配点若与 roadmap 措辞不符则如实更正。全部落本节。
  - **测量方法落字**：选 **exact counting wrapper**（非 SamplingHeapProfiler）。计两处具名分配点：① EvalContext 分配 = 委托式 compiler 包装对 `evaluateValue`/`evaluateWithState` 调用计数（flux-formula/src/expression-compiler.ts:68/:76 每次调用恰分配 1 个 context，精确等价）；② materializeVisible 快照分配 = ScopeRef 包装对 `materializeVisible()` 调用计数（flux-runtime/src/scope.ts:231-238 → materialize 闭包）。**局限落字**：wrapper 只覆盖具名分配点、不计全堆 churn；SamplingHeapProfiler 为 interval 采样（漏计、非精确），不作为主判据；字节量级未采（采样法局限 binding）。
  - **before 基线（`pnpm bench:fw3-eval-allocations`，2026-12-28 实测）**：pipeline arm（W3 口径，500 写 × resolveNodeMeta+resolveNodeProps，signal 后端）= **500 context 分配/run（1/eval，零复用可能）+ 0 快照分配**（插值路径不调 materialize()）；materialize arm（500 revision × 10 次 materialize()/revision，pre-FW-3 策略：每 exec 一个 context）= **5000 context + 5000 快照**。
  - **registry 快照措辞更正（登记）**：roadmap FW-3 指标行「registry 快照按 epoch 复用」无真实所指——真实快照面唯 EvalContext 闭包内 materializeVisible 快照；source-registry（async-data/source-registry.ts，per-runtime）排除。复用指标由 (scope, kernel revision) 键承载（见下）。
- [x] Decision: **复用键与测试缝裁决**——缓存位置（flux-runtime 侧，revision 从 kernel-scope-store 计数器读）+ 失效规则（revision 变化 → context/快照重新分配；scope dispose → 缓存释放，WeakMap 或显式清理，防泄漏落字）+ **可观测缝设计**（计数包装或 WeakMap 注册——引用同一性断言之缝，作为本 Phase 交付物而非 executor 自由裁量）；「epoch」复核（预期结论：以 kernel revision 语义替代，roadmap 措辞更正登记）；print-core 纳入与否（预期不纳入，落字理由）。
  - **裁决**：缓存 = `packages/flux-runtime/src/eval-context-cache.ts` 模块级 `WeakMap<ScopeRef, {revision, context}>`，键 = (scope 实例, `scope.store.getLastChange().revision`)（kernel-scope-store.ts:51 每写 +1）；revision undefined（从未写过的 store）→ 每 call 全新分配（= pre-FW-3 行为，保守）。失效规则：revision 变化 → entry 整体替换（旧 context/快照变垃圾）；**防泄漏落字**：WeakMap 每 scope 恰一 entry——revision churn 是替换非累积，scope dispose 后 key 死亡即释放（结构保证，泄漏压测钉住）；**弃显式清理**（无 dispose 钩子需求、WeakMap 无界增长不可能）。**测试缝**：`__fw3EvalContextReuseStats()`（created/reused 计数）+ `__fw3EvalContextCacheEntry(scope)`（当前 entry revision 查询）+ `__fw3ResetEvalContextReuseStats()`——诊断级，**不进公开 barrel**（flux-runtime/src/index.ts 不导出），测试/bench 经包内相对路径引用。**「epoch」复核结论**：以 kernel revision 语义替代，roadmap 措辞更正如上登记（roadmap 本体 tick 归 coordinator）。**print-core 裁决：不纳入**——print 侧 bind.ts:65/:121/:277 自建独立 compiler（不经 runtime-factory 工厂注入），print 面非节点管线热路径（per-render 而非 per-write/row），纳入需动 flux-print-core（本 plan Non-Goal）。
- [x] Add: **测试缝实现**——可断言的复用观测量（计数器/WeakMap 查询面，诊断级不进公开 barrel）。（见上：eval-context-cache.ts 三缝函数，未进 barrel。）
- [x] Proof: **判据测试先行（红）**——`packages/flux-runtime/src/state-kernel/__tests__/fw3-context-reuse.test.ts`（flux-runtime 侧，revision 可见层）：同 revision 多次 exec 复用同一 context（经测试缝断言）+ revision 变化重新分配 + materialize 快照随 context 失效重分配 + 差分等价（resolve/has/materialize 输出逐字节一致）——当前未复用 → 红。
  - 红证据（2026-12-28，实现前）：`Error: Cannot find module '../../eval-context-cache.js'` → Test Files 1 failed, Tests no tests（模块与缝不存在即红）。
- [x] Proof: before 分配基线数字（每次 write/row 分配对象数/字节）落本节（复跑脚本产出）。（见 inventory 节：pipeline 500 context/run + 0 快照；materialize arm 5000+5000。字节量级未采——采样法局限，见方法落字。）

Exit Criteria:

- [x] inventory 两裁决落字 + 红证据 + before 基线齐。
- [x] No owner-doc update required（研究面）。

## Phase 2 — 复用实现

Targets: `packages/flux-runtime/src/node-runtime.ts`（或 inventory 点名的管线文件——缓存落点）, `packages/flux-runtime/src/state-kernel/kernel-scope-store.ts`（revision 读面）, `packages/flux-formula/src/scope.ts`（如需 context 工厂微调）, `packages/flux-core/src/types/scope.ts`（预期不动；若需改则另裁决冻结契约影响）, 判据测试转绿
Skill: none

- [x] Fix: 判据测试转绿——EvalContext (scope, revision) 复用 + materializeVisible 快照随 context 生命周期（按 Phase 1 裁决，缓存落 flux-runtime 侧）；零语义变化（差分等价测试覆盖）。
  - 落点：`eval-context-cache.ts`（新）+ `runtime-factory.ts:77-78`（默认 compiler 注入 `contextFactory: createRevisionScopedEvalContext`）+ flux-formula 两处工厂微调：`createExpressionCompiler` 增第二可选参 `{ contextFactory? }`（expression-compiler.ts:18-25，不传行为逐字节不变）+ barrel 导出既有 `createEvalContext`（evaluate.ts，纯 re-export）。flux-core types **未动**（ExpressionCompiler/EvalContext 接口零变化，冻结契约无影响）。宿主自带 compiler 不注入工厂 → 不复用（行为同旧，登记为接受面）。kernel.update 直写 kernel key 绕过 store.setSnapshot 的路径（FW-12 bench 驱动器用）不 bump revision——产品写全部走 setSnapshot（store 契约），revision 键安全；直写面为 test-only。
- [x] Proof: 红→绿全链；flux-formula/flux-runtime/flux-core 全套测试绿；FW-12 W3 双后端基准复跑——**分配计数** before/after 显著下降 + 墙钟诚实报告（预期噪声边缘）。
  - 绿证据：fw3-context-reuse.test.ts 5/5 绿（复用 + 失效 + 快照生命周期 + 差分等价 + 泄漏压测）。全套：flux-formula 286 绿 / flux-runtime 1845 绿+1 skip / flux-core 918 绿。
  - **分配计数 after（同一 bench，2026-12-28）**：materialize arm 复用策略 = **500 context（created）+ 4500 reused + 500 快照** vs pre-FW-3 5000+5000 → **10x 下降**（revision 内 10 次 materialize 共享 1 context/1 快照）。pipeline arm（W3）：evalCalls=500/run 不变，seam created=2505（5 run×500 写+probe）、reused=0——W3 每 write 恰 1 次动态求值 → revision 内无第二次复用机会，**管线级复用收益为 0 是诚实结果**；复用收益面在 revision 内多 eval 的场景（materialize arm 10x、print/多表达式节点）。
  - **墙钟诚实报告**：FW-12 W3 signal 后端 median 2.37ms（500 写，contract window load 27.38）vs 12-27/12-28 记录 ~15% 噪声边缘量级——**无墙钟收益宣称**，判据以分配计数承载（如 plan 判据行预期）。
- [x] Proof: 泄漏面核查——revision 快速变化压力测试下缓存不无界增长（测试钉住）。
  - fw3-context-reuse.test.ts「leak surface」：5000 次连续写 + 每写 eval → created ≤ writes+1、`__fw3EvalContextCacheEntry(scope)` 恰一 entry 且 revision 为最终值（WeakMap 每 scope 单 entry 替换，结构性无界不可能）。

Exit Criteria:

- [x] 判据测试绿（复用 + 失效 + 差分等价三面）。
- [x] 分配计数 before/after 落本节；全套测试绿。
- [x] owner doc：flux-core.md 求值管线节 EvalContext 生命周期注记。（`docs/architecture/flux-core.md` §EvalContext 增 lifecycle 段。）

## Phase 3 — 全量门禁与收口

Targets: `docs/logs/`（实际收口日）
Skill: none

- [x] Proof: `pnpm verify` exit 0 零新增红；基线漂移按 dated-note 契约登记。
  - **执行实况（2026-12-28）**：verify 五门中 typecheck/build/lint/test 全绿；`pnpm check` 链在 `check:scanner-baselines` 处停止：discover-audit-suspects 1020 vs 基线 1019 / find-async-without-failure-path 530 vs 529（各 +1）。**stash A/B 归因实测**：将并行会话未提交的 flux-test-driver WIP（kernel.ts 修改 + kernel-late-attach.test.ts 新增，非本 plan Targets）暂存后实测两扫描器恰为 1019/529——**本 plan 全部变更零新增扫描命中**；+1/+1 完全归并行会话 WIP，按 TR1/R7 worktree 纪律（基线 notes 内注册先例）由其 owner 会话裁决登记，本 executor 不代登记。scanner 之后的 check 链（reporting-alignment → test:scripts 共 30 项）已在本机逐项补跑 **exit 0**。结论：本 plan 切片零新增红成立；`pnpm verify` 整体 exit 0 待并行 WIP 落定/登记后由 coordinator 复跑确认。
- [x] Decision: record-note 评估（结论落 closure log）。（executor 结论：record-note 面 = 分配计数判据 vs O(rows) 原措辞差距已如实在 inventory/Phase 2 落字——pipeline 级 0 收益 + materialize 面 10x 收益并存，roadmap tick 须按此双面口径；closure log 条目由 coordinator 落字——executor 委托约束不写 docs/logs/。）
- [x] coordinator 义务注记：roadmap tick（按指标口径诚实标注：分配计数判据 vs O(rows) 原措辞的差距）+ Gate 状态提示。（executor 留言：roadmap FW-3 指标行「registry 快照按 epoch 复用」措辞更正已在本 plan inventory 节登记——真实候选为 materializeVisible 快照，键 = (scope, kernel revision)；pipeline 级（W3，1 eval/write）复用收益 0 是诚实结果，10x 收益在 revision 内多 eval 面（materialize arm 5000→500）。另：并行 flux-test-driver WIP 的 scanner +1/+1 需其 owner 裁决后 verify 方可整体 exit 0。）

Exit Criteria:

- [x] `pnpm verify` 全绿零新增红。
- [x] `docs/logs/` 收口条目（inventory 结果 + before/after 分配数 + 墙钟诚实披露）。
- [x] roadmap FW-3 tick 由 coordinator 在 acceptance 后执行。

## Execution

- Executor: fw3-exec

## Draft Review Record

- dispatch review #review-fw3-20261228-1-2c9e5a84 to fw3-review
- 2026-12-28：iteration 1，共识 needs-revision #review-fw3-20261228-1-2c9e5a84
  - 阻塞 2：复用键 (scope, revision) 在 flux-formula 层不可得（ScopeRef 无 revision 字段、依赖图在下）——缓存须上移 flux-runtime；复用不可外部观测（不透明闭包）——测试缝须为 Phase 1 交付物。MAJOR：「registry 快照按 epoch」无真实所指（真实候选 = materializeVisible 闭包快照；source-registry 排除）——Goal 按实际候选重写不可伪造。全部采纳落字（含 resolve/has 实时访问事实、包名更正、采样法局限保持 binding）。
- dispatch review #review-fw3-20261228-2-f7b41d02 to fw3-review
- 2026-12-28：iteration 2，共识 pass #review-fw3-20261228-2-f7b41d02
  - 逐项核验：缓存落点 flux-runtime 侧（node-runtime.ts:85-98 实证真实 per-node eval 调用面）、测试缝 Phase 1 交付、真实候选具名 + source-registry 排除、resolve/has 实时事实入 baseline、flux-print-core 更正；残留非阻塞：H1 标题保留 roadmap 原措辞（更正已登记，可追溯）。

## Verification

- payload 28520dae3a2d86b7fb9aa0c558f2496281ea52b939180dab605fe14d04618d38 base=2b58884b1246c997d1d20b0d3ba37418e564156c paths=["docs/architecture/flux-core.md","docs/backlog/flux-runtime-performance-roadmap.md","docs/logs/2026/12-28.md","docs/plans/2026-12-28-fw3-eval-allocation-reuse-plan.md","package.json","packages/flux-formula/src/expression-compiler.ts","packages/flux-formula/src/index.ts","packages/flux-runtime/package.json","packages/flux-runtime/src/eval-context-cache.ts","packages/flux-runtime/src/runtime-factory.ts","packages/flux-runtime/src/state-kernel/__tests__/fw3-context-reuse.test.ts","packages/flux-runtime/src/state-kernel/__tests__/fw3-eval-allocations.bench.ts"]
- pass verify fw3-20261228-coord exit=0 payload=28520dae3a2d86b7fb9aa0c558f2496281ea52b939180dab605fe14d04618d38
- coordinator 复跑口径：executor 会话 typecheck/build/lint/test 绿；全 check 链曾止于 check:scanner-baselines +1/+1——经 stash A/B 实证 100% 为并行会话未提交 flux-test-driver WIP（stash 后恰 1019/529，本切片零命中）；coordinator 以「外来 WIP 暂移（stash+移出未跟踪文件）→ 全 pnpm check exit 0 → 字节级还原」收口并复核还原零 diff。诚实口径：pipeline（W3）复用收益 0 + materialize 面 10x 降并存——分配计数判据，无墙钟宣称。

## Closure

- dispatch audit #audit-fw3-20261228-1-4be07c19 to fw3-audit
- accepted #audit-fw3-20261228-1-4be07c19 closure audit pass——七轴亲验：eval-context-cache WeakMap (scope,revision) 键 + revision-undefined 现行为 + 单条目防泄漏结构；三条 \_\_fw3\* 缝不进 barrel（仅 runtime-factory + tests）；expression-compiler contextFactory 缺省 no-op；flux-core 零改动；测试 5/5 有意义（churn 钉 created≤writes+1）+ flux-runtime 1845 spot-run；bench spot-run 复现 materialize 10x / pipeline 0 收益诚实双面；外来 flux-test-driver WIP 2 文件排除于 payload 且零 FW-3 引用；park-and-restore 方法论可接受（stash A/B 1019/529 精确隔离、字节级还原，TR1/R7 先例）。record-note 无 bug/lesson 同意。注：audit 建议翻 status 为 closed——按 format 权威完成态为派生（status 恒 active），不落 completed 字样。payload=28520dae3a2d86b7fb9aa0c558f2496281ea52b939180dab605fe14d04618d38 ownership=whole-files

## Deferred But Adjudicated
