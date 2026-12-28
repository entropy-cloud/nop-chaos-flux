---
status: active
mission: flux-runtime-performance
work-item: FW-10
verify: [verify]
---

# 2026-12-28-fw10-formula-signal-graph-plan FW-10：公式求值信号图轨（evaluateLeaf → computed 图式传播）

> Source: roadmap `docs/backlog/flux-runtime-performance-roadmap.md` FW-10（公式求值信号图轨：`evaluateLeaf` 逐次求值 → computed 图式传播；SMK WI11 Deferred 的另立计划项归并到本表）。**复验目标已签核（2026-12-28 用户，Human Gate 1 FW-10 半边解除）**：以 flux-slice 建模数字（公式重算 200,970 → 4,030，约 50x 重算削减；`docs/analysis/2026-12-21-signal-reactivity-migration-research.md` §6 落档口径，`docs/logs/2026/12-26.md:128,132` 活体复跑 ×3 计数逐字一致）作为复验基准口径绑定本 plan；若真实 workload 不可达该量级，按路线图 §递归循环规则如实修订并记录，不虚报（P8：无页面级宣称，逐指标口径）。
> Related: WI6 graph-track 先例（`docs/plans/state-management-kernel-followups/2026-12-26-2200-1-wi6-alien-signals-graph-track-plan.md`；其 Phase 4 活体复验已裁决「建模数字不可外推到 root-granular 键控的 M5 wake-ups」——本 plan 的重算计数口径与 wake-ups 口径独立，见 Current Baseline 诚实性注记）；WI7 DerivedCell 先例（`packages/flux-react/src/node-renderer-resolved.tsx:163` resolutionComputed）；FW-13③ 公式求值计数器（`packages/flux-runtime/src/state-kernel/kernel-diagnostics.ts`，本 plan 优化前后对比取数面）；FW-3 EvalContext 复用（`packages/flux-runtime/src/eval-context-cache.ts`）；**FW-7 plan（`docs/plans/2026-12-28-fw7-input-commit-reduction-plan.md`，同 worktree 在飞）执行串行——本 plan 起草可并行评审，执行须待 FW-7 收口后再启动，且不触碰 FW-7 的文件**。

## Current Baseline

**求值路径锚点（实测盘点，逐条 file:line）**

- 逐次求值主链：`packages/flux-formula/src/expression-compiler.ts:73` `evaluateWithState` → `packages/flux-formula/src/evaluate.ts:56` `evaluateNode` → `packages/flux-formula/src/evaluate.ts:81` **`evaluateLeaf`**（expression-node / template-node 两条分支，`evaluate.ts:71,73`）。
- `evaluateLeaf` 内部（`evaluate.ts:92-109`）：每次调用先 `createScopeDependencyCollector()` 装依赖收集器 → `node.compiled.exec(context, env)`（`evaluate.ts:97`）→ `finalize()` 落 `stateNode.dependencies`（:108，含 throw 路径也落依赖的 F1 行为，回归测试 `packages/flux-runtime/src/__tests__/formula-data-source-unpublished-scope.test.ts:70`）→ `Object.is(stateNode.lastValue, value)` 同值短路（:112）。
- **gap 本体**：依赖收集结果只写入 `stateNode.dependencies` 存储，**不参与是否执行 `exec` 的门控**——同 scope 每个 resolve pass 都无条件重跑 `exec` 再靠 `lastValue` 事后比对。即：依赖未变时求值照样发生，只是结果被丢弃。这正是「逐次调用 evaluateLeaf」形态与 computed 图式传播（依赖 dirty 才重算）的差。
- 消费点（谁在逐 pass 触发 evaluateLeaf）：`packages/flux-runtime/src/node-runtime.ts:286` `resolveNodeProps`（`expressionCompiler.evaluateWithState`，:303）+ `resolveNodeMeta` 四个 meta 叶（:270 附近，已做 back-to-back 复用削减）；上层 `packages/flux-react/src/node-renderer-resolved.tsx:163` WI7 `resolutionComputed` 已把**整节点 resolution** 包进 kernel `computed`（`shallowEqual` equals）——但 computed 内部每次失效仍是全量 re-exec 所有叶，叶级无图式传播。
- EvalContext 面：FW-3 已落 (scope, revision) 复用（`packages/flux-runtime/src/eval-context-cache.ts:30`）——context 分配已收敛，本 plan 不动。

**kernel computed 能力面（图式传播的既有机制）**

- `packages/flux-runtime/src/state-kernel/kernel.ts:407` `createComputed(fn, equals)`：tracker 依赖收集（`recomputeComputed`，:330-367）→ `ensureComputedEntry`（:309，订阅 entry + `armGraphEdge`）→ `invalidateComputed`（:388，依赖 flush 触发 dirty→recompute→`Object.is`/equals 变化才 `notifyComputed`）——**完整的「依赖脏传播 + 精确重算」机制已在 kernel 层在役**；scope 侧暴露 `kernel.ts:584`（WI7 DerivedCell 消费的 `scope.computed` 通道）。owned-computeds 嵌套依赖（computed 读 computed）由 `syncOwnedComputeds`（:370）支持。
- WI6 graph-track 先例：`armGraphEdge` 边脏门（判定成本 O(1)）已在役；WI6 Phase 4 负结果注记——图式轨在 root-granular 键控下 **wake-ups 通知面无缩减（99=99）**，收益面是判定成本；本 plan 的目标口径是**公式重算次数**（叶级），与 wake-ups 口径独立，但 WI6 的「建模数字不可外推」裁决构成本 plan 复验的诚实性前提（见 Goals）。

**现有计数器面（FW-13③，优化前后取数面）**

- kernel computed 级：`kernel.ts:339` `diagnostics.recordFormulaEval(state.id)`（每次 `recomputeComputed` 计一次）；模块级门 `kernel-diagnostics.ts:33-41`（`setKernelFormulaEvalCountersEnabled`，非 `import.meta.env`）；快照 `kernel-diagnostics.ts:227-235` `__formulaEvalStats__`；测试先例 `packages/flux-runtime/src/state-kernel/__tests__/fw13-diagnostics.test.ts:194`。
- **缺口**：该计数器只覆盖 **kernel computed 重算**，不覆盖 flux-formula 叶级 `evaluateLeaf` 执行次数——FW-10 的 before/after 主口径（叶求值次数）目前**无计数面**。按红线 1，新增计数指标须先入 §M5-prereq Benchmark Contract（Phase 1）。
- flux-slice 载体：`_tmp/signal-research/flux-slice.ts`（gitignored 临时建模脚本，alien-signals 3.2.1；**本 worktree 当前无 `_tmp/`——12-26 复跑后已清理，复跑须先自主 checkout `_tmp/signal-research/` 重新复制落位，WI6 12-26 log 有同工艺先例**）。数字落档：`docs/analysis/2026-12-21-signal-reactivity-migration-research.md` §6（现行 200,970 重算 / 9,570 节点 / 11.5ms；信号 4,030 / 967 / 4.2ms）；复跑记录 `docs/logs/2026/12-26.md:128,132`（计数三方逐字一致，耗时负载敏感不采信单次对比）。
- 页面基准面：FW-11 工具链 `scripts/bench/m5-bench-probe.mjs` / `m5-bench-batch.mjs`（min-of-3 + load<40 合同窗）；FW-12 `pnpm bench:kernel-dispatch`（kernel 层可复跑 bench 先例）。

**gap 汇总**：①叶级求值次数无计数面（红线 1 前置）；②`evaluateLeaf` 依赖结果不门控执行，逐 pass 重跑；③复验工具（flux-slice 载体）在 `_tmp` 不可复跑、不进回归。

## Goals

- Test Strategy tier: **Must automate**——① 合同面：叶级求值计数面字段的单元测试先红后绿；② 判别面：同序列负载 before/after 叶求值计数（before 计数 ≫ after 即红转绿的判别面）+ 依赖未变零重算断言；③ 行为面：求值输出逐字节等价（对齐 FW-12 differential 等价守卫先例）+ 依赖 throw 路径 F1 行为回归 + 全量门禁 `pnpm verify`（单 key）。
- **复验口径（签核值）**：以 flux-slice 建模对照（公式重算 200,970 → 4,030，约 50x）作为复验基准口径；kernel/产品侧取数 = 叶级求值计数（新增计数面，合同先行）+ FW-13③ computed 计数旁证。**诚实性前提（WI6 Phase 4 已裁决，继承进本 plan）**：建模数字是「键级精确键控 + 字段级 signal 切片」形态的收益，不自动外推到产品 runtime；若真实 workload 复测达不到该量级，按路线图 §递归循环规则如实修订目标并记录，不虚报、不做页面级宣称（P8）。
- 机制目标：公式叶求值从「每次 resolve pass 无条件 `exec` + 事后 `Object.is` 短路」迁到「依赖 dirty 才重算」的 computed 图式传播轨——复用 kernel `createComputed` 既有机制（`kernel.ts:407`），使依赖未变时 `exec` 完全不执行。
- 红线全程钉住：红线 3（聚合后 re-render 集合必须是原集合子集——叶级重算削减不得粗化任何订阅/重渲集合）；红线 4（wildcard/broadAccess 保守回退不削弱）；红线 5（flux-formula 为纯 TS 求值层，无 React 面；不加 compiler-hostile 模式）；红线 6（先红后绿判别测试 + 全量门禁零新增红）。

## Non-Goals

- FW-7（输入路径 commit 削减，同 worktree 在飞，执行串行）；FW-8（行级 memo，已 done）；FW-2（已裁决 covered-by close）。
- dependency-tracking 规范语义变更（provenance-aware 匹配 / T4-4 信号投影整体替换）——按路线图升级判据须另立后继 plan 报人工；本 plan 只在 kernel `createComputed` 既有语义内承载。
- 页面级 p95/commit 毫秒宣称（本 plan 只钉公式求值次数口径；页面毫秒独立报告不绑达标）。
- kernel 订阅索引 / flush 语义改动（FW-1 已收口）；WI7 DerivedCell 的节点级 resolution computed 结构不动（叶级图式传播是其内部优化，不改变其对外契约）。
- flux-slice 建模脚本本身的产品化（其数字为建模形态对照；kernel 侧复验走自建判别负载，见 Phase 2）。
- 表达式编译器 / AST 层优化（flux-formula 编译面不在射程）。

## Task Route

- Type: `architecture change`（公式求值执行模型：逐次求值 → 依赖门控图式传播；Protected Area：触及 `packages/flux-formula` / `packages/flux-runtime` → plan-first——**本 plan 即该 plan**）
- Owner Docs: `docs/architecture/performance-design-requirements.md`（§M5-prereq Benchmark Contract 指标增补，dated-note，红线 1）；`docs/architecture/flux-core.md`（求值模型节，若 evaluateLeaf 执行契约变化）；`docs/architecture/state-management-kernel.md`（若 computed 通道消费面新增语义）
- Skill Selection Basis: Skill: none（测量工艺复用 FW-11/FW-12 已固化面；无独立 skill 面）

## Infrastructure And Config Prereqs

- flux-slice 复跑需 `alien-signals`（3.2.1，已在 flux-runtime dependencies，WI11 引入）——复跑载体需执行期先自主 checkout `_tmp/signal-research/` 复制落位（gitignored，本 worktree 当前不在位）；执行期裁决：判别负载不依赖 flux-slice 载体存活（自建进程内负载，见 Phase 2），flux-slice 只作建模对照复跑面，载体无法复制时以 12-26 落档数字 + 自建判别负载为对照口径并如实披露。
- kernel 层判别负载为进程内 vitest（node environment），无浏览器/端口依赖；页面旁证（可选）需 playground dev server + FW-11 工具链。
- No data-migration / secrets / external services beyond existing baseline.

## Phase 1 — 基准合同增补 + 叶级求值计数面（红线 1：合同先于优化代码落字）

Targets: `docs/architecture/performance-design-requirements.md`（§M5-prereq），`packages/flux-formula/src/`（计数旁路面），`packages/flux-runtime/src/state-kernel/kernel-diagnostics.ts`（消费面），`packages/flux-formula/src/__tests__/`（判别测试）
Skill: none

- [x] Add: 合同节增补指标 **formula-leaf-eval-count**（口径：固定判别负载同序列下 flux-formula 叶级 `evaluateLeaf`/`exec` 执行次数，进程内 vitest 计数面 + flux-slice 建模复跑 ×3 对照；min-of-3 / load<40 合同窗适用于页面旁证面；P8 时口径标注：本指标计求值次数，与毫秒口径分列），before/after 口径绑定签核值「建模 200,970→4,030（~50x）为复验基准口径，真实 workload 按实测如实修订」。dated-note 指向本 plan。**此步先于 Phase 3 任何优化代码落字**（时间序 git/diff 可证：performance-design-requirements.md metric 5 先落，leaf 门控代码 0 行在案时即已落字——2026-12-28 执行，counter 面/gate 面文件创建时间序均晚于合同编辑）。
- [x] Add: 叶级求值计数面——flux-formula 侧注入计数旁路（形态对齐 FW-13③：显式模块级门 + 单 boolean check 零开销缺省，非 `import.meta.env`；计数从 kernel `kernel.ts:339` 的 computed 级下探到叶级），kernel-diagnostics 的 `__formulaEvalStats__` 快照扩叶级维度（或并列新 hook，executor 按包边界裁决落字）。**executor 裁决：并列新 hook**——计数器本体落 flux-formula `src/leaf-eval-diagnostics.ts`（模块级门 `setFormulaLeafEvalCountersEnabled` + 模块级累计 `leafExecs`/`leafThrows`/`leafGatedSkips`），kernel-diagnostics 增非枚举成员 `__formulaLeafEvalStats__` 作代理 hook（docstring ④ 记录包边界裁决：flux-formula 为 flux-runtime 下游依赖方向合法，且叶级计数天然属 flux-formula 求值层；模块级累计为 process-wide 口径、非 instance-cohesive，与 ③ 的 per-instance 口径差异已如实披露）。
- [x] Proof: 判别测试先行（红）——计数面用例（门关零计数零开销路径、门开逐叶累计、before 负载下计数 ≫1），计数面未实现时先失败，登记红证据（命令 + 失败输出）。**红证据**：`pnpm --filter @nop-chaos/flux-formula test -- --run formula-leaf-eval-count` → `Test Files 1 failed`（`Failed to resolve import "./leaf-eval-diagnostics.js"`，`packages/flux-formula/src/formula-leaf-eval-count.test.ts:4`；其余 18 files / 286 tests 既有绿不受扰；留痕 `_tmp/fw10-phase1-red.log`）。转绿：19 files / **290 passed**（4 新用例全绿）。

Exit Criteria:

- [x] 合同文字落地且先于优化代码；计数面红测转绿（`pnpm --filter @nop-chaos/flux-formula test` 19 files / 290 passed 全绿 + flux-runtime 新用例 `fw10-leaf-eval-diagnostics.test.ts` 2 passed 全绿）。
- [x] owner doc（performance-design-requirements.md §M5-prereq）更新（Metrics And Thresholds 增 metric 5 formula-leaf-eval-count + dated-note 指向本 plan）；`docs/logs/` 记一条合同增补决策（docs/logs/2026/12-28.md FW-10 条目）。

## Phase 2 — 求值路径 inventory + 传播机制裁决（测量面，不改行为）

Targets: 本文件落字（inventory 落本节），只读复用 FW-13③ 计数器 / flux-slice 载体
Skill: none

- [x] Proof: before 取数（红证据钉数）——① kernel 层自建判别负载（`createKernelScopeStore` + kernel-scope-store 背书 ScopeRef + 生产编译接线 `createExpressionCompiler(createFormulaCompiler(), { contextFactory: createRevisionScopedEvalContext })`（FW-3 复用形态，即 runtime-factory 生产形态）+ `evaluateWithState`（即 node-runtime `resolveNodeProps` `node-runtime.ts:303` 调用的同一求值入口；React/node-runtime 包装面在此口径之上，叶计数口径等价——如实披露：未走完整 resolveNodeProps，计的是叶求值口径本体）；固定序列 N=200 叶（叶 i 依赖独立根 `f{i}`）× M=100 写（只写 `f0..f9`，每写后一 resolve pass）×3 runs：before `leafExecs` = **20,200 / 20,200 / 20,200**（逐字一致，= N×(M+1) 理论满 exec 形态，依赖未变 pass 全量 exec；`leafThrows=0`、`leafGatedSkips=0`）。临时探针 `__tests__/tmp-fw10-before-probe.test.ts` 用数后已删除（\_tmp 工艺）。② flux-slice 活体复跑 ×3（载体自主复制落位自 master worktree `_tmp/signal-research/`——本 worktree git 历史无该 gitignored 载体，自主 checkout 不可得，按 plan 预设的复制落位工艺从同源 worktree 复制，esbuild 转译后 node 直跑，alien-signals 3.2.1 载体 node_modules 在位零漂移）：现行模型重算 **200,970** / 信号模型 **4,030**，×3 runs 计数逐字一致，与 12-21 归档及 12-26 复跑三方逐字一致（耗时 4.0–12.5ms 波动，负载敏感不采信）。
- [x] Decision: **传播机制裁决——选形态③：flux-formula 侧自建依赖 revision 门（evaluateLeaf 叶级，不走 kernel computed）**。Rationale：①每叶一 computed（`createComputed` per leaf）——落选：flux-formula 是 flux-runtime 下游（kernel computed 通道 `scope.computed` 只在 flux-runtime/react 层可见），包边界不可达；且每叶一 kernel SubscriberEntry = 新增订阅粒度 + 每写 flush 候选集按叶数增长（plan 红线「不新增订阅粒度」+ 红线 3 反向风险：加大每写 kernel 派发面）。②节点级 computed 内叶级依赖门控——落选：WI7 resolution computed 的 fn 仍是 `evaluateWithState` 整体调用，叶级门控信号最终仍需①式 per-leaf kernel 面承载，同样的订阅粒度增长；节点级 wholesale 重算无叶级精确性。③**选中**：`evaluateLeaf` 内叶级 revision 门 + `EvalContext` 可选 `peekChange()` 面（flux-formula `createEvalContext` 经 `scope.store.getLastChange()` 实现，缺省缺面时零门控 = 既有行为逐字节不变；gate 规则：仅当 (a) 记录 revision == 当前 revision（完全无写）或 (b) revision 差恰 1 且单一 last change 的 root 归一路径与叶已录依赖 root 集无交集时跳过 exec——wildcard/broadAccess 依赖、`*`/replace change、revision 差 ≥2（中间 change 不可观测，保守）、上次 exec throw 的叶（F1/重抛行为逐字节保持）一律照常 exec；跳过时返回 `{value: lastValue, changed:false, reusedReference:true}`——与既有 `Object.is` 同值短路返回形态逐字段相同）。约束核对：红线 3——跳过只可能把 `changed:true`（新引用）收窄为 `changed:false`，re-render 集合只能缩小为原子集子集，且跳过分支不触碰任何订阅/collector 面（`stateNode.dependencies` 在跳过分支原样保留，订阅照旧武装）；红线 4——依赖收集仍每 exec 走 `createScopeDependencyCollector`（`evaluate.ts:92` 语义零改动），wildcard/broadAccess 依赖不进门控（保守 exec），wildcard 订阅回退零改动；F1 throw——throw 叶标记 `lastEvalThrew`，门控对其永不生效（每次 pass 照常 exec 重抛 + 依赖照落，`formula-data-source-unpublished-scope.test.ts` 锁的行为不变）；owned-computeds 嵌套/循环检测——③不新增 kernel computed/entry，kernel `cycle guard`（`kernel.ts:332`）与嵌套图零触碰，兼容性为「不交互」。残余风险：revision 差 ≥2 的保守 exec 使同 tick 多写且未过 action-window 聚合的场景退回满 exec（正确性优先，接受）；`getLastChange` 单 change 可观测窗是 (b) 分支正确性前提（kernel-scope-store setSnapshot 每写 setLastChange，单步 revision +1，FW-7 Phase 2 已实测无级联写，直写探针实测本负载单步 +1）。
- [x] Decision: 诚实性预判——判别负载形态与 flux-slice 建模的可比性披露：本判别负载刻意取「叶 i 独立根」的键级精确键控形态（与 flux-slice 信号模型的字段级切片粒度同构，leaf:write 命中率 1/10），故建模量级（~50x）在该负载上**可指望逼近但不可预先宣称**；真实页面依赖为 root 归一化共享根（`items[i].price → items`），单字段写命中共享根全部叶，预期真实削减显著低于建模值，区间预判：同 revision 重复 pass（React 严格双跑/meta back-to-back 余量）→ 接近全额削减；root-miss 写 pass → 按 root 分布比例削减；root-hit 写 pass → 满 exec（与 before 相同）。建模 200,970→4,030 与产品侧数字分列，Phase 4 终裁决对照（不达标不虚报，P8）。

Exit Criteria:

- [x] before 数字（进程内 ×3：20,200/20,200/20,200，逐字一致）+ flux-slice 复跑数字（×3：200,970/9,570 → 4,030/967 三方逐字一致）落 plan 正文，可独立复核（复跑命令见 Phase 4 receipt 区）。
- [x] 机制裁决含 rationale（含①②落选理由）与红线 3/4 判别方案，无 chat-only 决策。
- [x] No owner-doc update required（纯测量）；`docs/logs/` 记一条拆解与预判结论（docs/logs/2026/12-28.md，含「真实页面量级预计低于建模值」的诚实分支走向）。

## Phase 3 — computed 图式传播落地（先红后绿）

Targets: `packages/flux-formula/src/evaluate.ts`（求值门控），`packages/flux-runtime/src/node-runtime.ts`（resolve 路径接线），`packages/flux-runtime/src/state-kernel/`（若 Phase 2 裁决需 computed 通道微扩），`packages/flux-formula/src/__tests__/`、`packages/flux-runtime/src/state-kernel/__tests__/`（判别测试）
Skill: none

- [x] Proof: 判别测试先行（红）——常驻测试：flux-formula `formula-leaf-eval-gate.test.ts` 6 例 + flux-runtime `state-kernel/__tests__/fw10-leaf-eval-gate.test.ts` 4 例（①核心判别「依赖未变 pass 零 exec」+ 判别负载 per-pass 恰 1 hit 叶 exec；②依赖变化后重算且值正确（hit 写新值生效 + 未命中叶保值）+ FW-13③ computed 级计数旁证（无关写零重算、计数恰 3）；③等价守卫（gated vs 非 gated 参考序列值逐字段相等，differential 形态）；④F1 throw 路径回归（throw 叶永不门控、依赖照落、发布后恢复）。**红证据**：gate 未实现时 flux-formula 3 failed / 6（`expected 3 to be 2`、`expected 100 to be 11`、F1 断言）+ flux-runtime 判别负载 `expected 20200 to be 300`（留痕 `_tmp/fw10-phase3-red.log` / `_tmp/fw10-phase3-red-final.log`）。
- [x] Fix/Add: 按 Phase 2 裁决③落地——`evaluate.ts` `evaluateLeaf` 叶级依赖 revision 门 + `scope.ts` `createEvalContext` 装 `peekChange()`/`recordDependency()` 面 + flux-core `EvalContext.peekChange?/recordDependency?`、`ScopeStore.peekLastChange?`、`LeafValueState.lastEvalRevision/lastEvalThrew` 类型扩展。门控规则（Phase 2 裁决 + 执行期按实测收窄）：门控仅在 `ScopeStore.lastChangeTracksWrites` store（kernel scope store：每写必产生一条 revision 严格递增的 change）上生效——delta 0（rev 未变 = 证明确无写）或 delta 1 且 root 归一 hit-test miss 才跳过；wildcard/broadAccess 依赖、`*`/replace change、delta≥2、throw 叶一律 exec；非 tracksWrites store（composite 子/父 revision 交错、form-signal adapter 可无 revision 递增提交——两个真实回归面）门控整体停用 = pre-gate 行为；跳过返回既有 `Object.is` 短路同形态 `{value:lastValue, changed:false, reusedReference:true}` 且 watermark 前进 + 外层 tracker 保全（kernel-backed 走一次 tracked snapshot 读）。**执行期发现并收口的两个接缝（如实登记）**：(a) tracked `getLastChange()`（kernel.get）会把 `lastChange` 记录键读进外层 kernel computed 的 tracker deps（该键永不出现在 flush change paths → computed 被静默解除武装）——修复：`ScopeStore.peekLastChange?()` 非跟踪读（kernel-scope-store 经新增非枚举 `__peekRecord__` 直读 storage；stage-A 测试 replica 后端无此 face 时回退 tracked 读）；(b) 跳过叶不重读 snapshot 会让外层 kernel computed 的 deps 塌缩（WI6 图轨边以记录键为键，业务 root 重录会武装死边 → flush 直接 continue 丢失效，WI7 parity 红实测归因）——修复：kernel-backed store 上 `recordDependency` 走一次 tracked snapshot 读（与 pre-gate 的 tracker dep 集 = {snapshot} 逐字节一致，通知面零变化 = 红线 3 最强形态）；非 kernel store 回退 collector 业务路径重录。**(c) 门控 license 收窄 `lastChangeIsSingleSource` → `lastChangeTracksWrites`（markdown-editor preview 红实测归因）**：composite store 子/父 revision 计数器独立交错（observed last change 只是写窗最后一条，delta-1 miss 不构成 no-hit 证明），且 form-signal adapter 通道存在无 revision 递增的 change 提交（delta-0「rev 未变 = 无写」推断同样失效）——非 tracksWrites store 门控整体停用回 pre-gate 行为，markdown-editor 全绿。**不新增订阅粒度、不粗化任何 re-render 集合（红线 3——跳过只收窄 changed:true→changed:false，通知/候选集合与 pre-gate 同集）、wildcard/broadAccess 回退零改动（红线 4——门控不可达）、无 compiler-hostile 模式（红线 5）**。
- [x] Proof: after 复测——① 判别负载叶求值计数 after：**300 / 300 / 300**（execs，逐字一致；gate skips 19,900/run；before 20,200 → after 300 = **67.3x** 判别负载削减，负载形态 = Phase 2 披露的键级精确键控建模同构形态）；② FW-13③ computed 级计数旁证：判别序列无关写零 computed 重算、计数恰 3（测试钉住）；③ flux-slice 建模对照口径复述：建模 200,970→4,030（复跑 ×3 与 12-21/12-26 三方逐字一致）与产品侧 20,200→300 分列（**P8 不合并宣称**：建模面是字段级切片形态，判别负载面是键级精确键控 in-process 形态，两者均非页面级宣称）；④ 诚实披露：判别负载按建模粒度构型，67.3x 仅代表该负载；真实页面 root 共享根下削减预计显著低于此值，页面级毫秒/重渲宣称不在本 plan 射程（Non-Goals），无 50x 达标宣称。

Exit Criteria:

- [x] 核心判别测试红转绿（红证据 `_tmp/fw10-phase3-red*.log` + after 全绿：formula 20 files / 296 passed（接缝 (c) 收口补入 composite seam 回归用例后终态 297 passed，closure audit 实测/`fw10-verify3.log` 一致），runtime 189 files / 1859 passed | 1 skipped）。
- [x] 等价守卫 + F1 回归 + 既有 runtime/formula/core/react 测试套件零回归（core 918 passed；formula 296 passed；runtime 1859 passed | 1 skipped；react 701 passed | 1 skipped——含 WI7 render-count parity harness，即接缝 (b) 的回归发现面，修复后零修改绿）。
- [x] `pnpm verify` exit=0（单 key；回执见 Verification 区）。
- [x] owner doc 更新：dependency-tracking.md §1.3 增 FW-10 dated-note（叶执行契约 = 依赖门控跳过 + 跟踪面保全）；**executor 裁决：flux-core.md 无求值模型节（grep 零锚点），owner 面落 dependency-tracking.md §1.3（`evaluateLeaf` 执行契约的既有 owner 节）**，plan Phase 3 Exit 的 owner-doc 落点按此如实修订；`docs/logs/` 更新（含 after 数字与诚实性结论）。

## Phase 4 — 复验收口：量级对照裁决 + 回归固化

Targets: 本文件 receipt 区，`docs/logs/2026/12-28.md`（或执行日 log）
Skill: none

- [x] Proof: 复验终裁——三面并读：**flux-slice 建模面**：200,970 → 4,030（重算），9,570 → 967（节点重解析），×3 复跑计数逐字一致（现行模型 200,970/9,570 ×3、信号模型 4,030/967 ×3；耗时 4.0–12.5ms 负载敏感不采信；载体 = master worktree 复制落位的 `_tmp/signal-research/`，esbuild 转译 node 直跑，alien-signals 3.2.1 零漂移）；**kernel 判别负载面**：before 20,200 → after 300（67.3x，×3 逐字一致）；**FW-13③ 计数旁证面**：computed 重算在无关写下零触发、hit 写恰 1 次（测试钉死）。**三态终裁：部分达标（按口径分列）**——签核建模口径（200,970→4,030，~50x）在 flux-slice 建模面复验**逐字达标**；产品 kernel 判别负载面 67.3x 达到建模同量级（负载构型取键级精确键控、与建模字段级切片同构，披露见 Phase 2 诚实性预判）；**真实页面 workload 未测**（页面级射程为 Non-Goal），建模/判别数字均不外推为页面宣称（P8；WI6 Phase 4 裁决继承）。无「为凑数削减必要重算」：hit 叶每次写后照常 exec（测试断言 per-pass 恰 1 hit exec），门控只滤依赖未变 pass。按签核口径的页面级复验不达，不虚报页面达标——如需页面级复验（FW-11 工具链 min-of-3 / load<40 合同窗）按 §递归循环规则另立后继方向。
- [x] Proof: 回归固化——叶级判别测试以默认门常驻：`packages/flux-formula/src/formula-leaf-eval-gate.test.ts`（7 例终态（Phase 3 红期 6 例 + 接缝 (c) 收口补入的 composite-like store 门控停用回归第 7 例）：同 revision 零 exec / revision+1 hit-miss 跳过 + hit 重算 / delta≥2 保守 + wildcard change 不门控 / wildcard-broadAccess 依赖不门控 / F1 throw 永不门控 / 等价守卫 differential / composite seam 不跳过）+ `packages/flux-formula/src/formula-leaf-eval-count.test.ts`（4 例计数面合同）+ `packages/flux-runtime/src/state-kernel/__tests__/fw10-leaf-eval-gate.test.ts`（4 例：判别负载 per-pass 恰 1 hit exec / 写后值正确 / FW-13③ 旁证 / runtime 级等价 differential）+ `fw10-leaf-eval-diagnostics.test.ts`（2 例 kernel hook）。flux-slice 复跑命令与落档口径：`_tmp/signal-research/`（gitignored 载体，自 master worktree 复制落位，不进默认门；复跑：esbuild bundle `flux-slice.ts --packages=external` 后 `node flux-slice.mjs`；数字口径 = 重算(公式)/节点重解析计数列，耗时列负载敏感不采信）。
- [x] Decision: record-note 评估——**不立 bug note、不立 lesson**（结论落 closure log）：执行期两个接缝（tracked getLastChange 污染 tracker deps、跳过叶 deps 塌缩/死边）均在判别测试与既有 parity 套件红转绿闭环内收口，属 plan 预设判据的接缝修复而非产品缺陷回归；「建模数字外推边界」裁决经验已由 WI6 Phase 4 落档，本 plan 无新增独立写作面（复验按分列口径如实报告即承载）。
- [x] Add: roadmap 勾选由 coordinator 负责（本 plan 不写 roadmap receipt、不 git commit——执行纪律）；FW-7 串行约束解除确认：**已解除**——HEAD 即 FW-7 收口提交 823d6a5b3（lead 指令确认 + git log 实证），本执行未触碰 FW-7 交付文件语义。

Exit Criteria:

- [x] 三面对照终裁落 plan 正文 + `docs/logs/`；`node tools/plan-status.mjs --check` clean（执行末复跑留痕）。
- [x] 判别测试常驻默认门可复跑（测试名落本节 receipt 区）。
- [x] Verification 区有 `pass verify` 行（见下，由执行 session 追加；payload 留 coordinator）。

## Execution

- Executor: fw10-executor

## Draft Review Record

- dispatch review #review-2026-12-28-fw10-formula-signal-graph-plan-1-f10e165a to fw10-reviewer
- 2026-12-28：iteration 1，共识 pass #review-2026-12-28-fw10-formula-signal-graph-plan-1-f10e165a
  - 独立 draft review（冷启动，与起草者无关）：锚点逐条实测核验（evaluate.ts:81/92/97/108/112、expression-compiler.ts:73、kernel.ts:309/330-367/332/339/370/388/407/584、node-runtime.ts:286/303、node-renderer-resolved.tsx:163、kernel-diagnostics.ts:33-41/227、eval-context-cache.ts:30、fw13-diagnostics.test.ts:194、formula-data-source-unpublished-scope.test.ts:70 均与真实代码一致）；修订 6 处：WI6 计划文件名 2000-1→2200-1、kernel.ts 行锚 4 处（321-355→330-367、307→309、391→388、357→370）、node-runtime.ts:296→303、kernel.ts:321→332（cycle guard）；诚实性修订 3 处：flux-slice 载体在本 worktree 当前不在位（\_tmp 已清理）改为「执行期自主 checkout 复制落位 + 无法复制时的对照口径披露」，Phase 2 复跑项同步标注。blocking 清单 6 项逐条核验：冷启动完备、红线 1 合同 Phase 1 先红后绿先于优化、零 exec 判别测试红先在位、F1 throw/嵌套/cycle/WI6 交互在 Phase 2 裁决约束、红线 3/4 判别钉住、建模与产品数字分列 + 三态终裁 + FW-7 串行解除 checkbox 在位。verdict pass。

## Verification

- pass verify fw10-exec-20261228 exit=0 payload=4de17c1aed1bf040980403ccb79bd51cd62e4a45dcf41e250449c208ddb4d4f7
- payload 4de17c1aed1bf040980403ccb79bd51cd62e4a45dcf41e250449c208ddb4d4f7 base=823d6a5b30f29d73e52954c2d153c658a822efe8 paths=["docs/architecture/dependency-tracking.md","docs/architecture/performance-design-requirements.md","docs/backlog/flux-runtime-performance-roadmap.md","docs/logs/2026/12-28.md","docs/plans/2026-12-28-fw10-formula-signal-graph-plan.md","packages/flux-core/src/types/compiled-value-types.ts","packages/flux-core/src/types/scope.ts","packages/flux-formula/src/evaluate.ts","packages/flux-formula/src/formula-leaf-eval-count.test.ts","packages/flux-formula/src/formula-leaf-eval-gate.test.ts","packages/flux-formula/src/index.ts","packages/flux-formula/src/leaf-eval-diagnostics.ts","packages/flux-formula/src/scope.ts","packages/flux-runtime/src/scope-composite.ts","packages/flux-runtime/src/state-kernel/__tests__/fw10-leaf-eval-diagnostics.test.ts","packages/flux-runtime/src/state-kernel/__tests__/fw10-leaf-eval-gate.test.ts","packages/flux-runtime/src/state-kernel/kernel-diagnostics.ts","packages/flux-runtime/src/state-kernel/kernel-scope-store.ts","packages/flux-runtime/src/state-kernel/kernel.ts","scripts/baselines/scanner-baselines.json"]

## Closure

- dispatch audit #audit-2026-12-28-fw10-formula-signal-graph-plan-1-7c2e4b9a to fw10-auditor
- accepted #audit-2026-12-28-fw10-formula-signal-graph-plan-1-7c2e4b9a: 独立 closure audit（冷启动，fresh context：plan + staged diff 19 files + verification 证据）通过——FW-10 交付在语义、行为、红线、诚实性四面与 plan 裁决一致，准予收口。 payload=4de17c1aed1bf040980403ccb79bd51cd62e4a45dcf41e250449c208ddb4d4f7 ownership=whole-files.
  - 先红后绿真实性：audit 以 `git checkout HEAD -- evaluate.ts` 单文件回退实测复红（formula leaf-eval 套件 gate 全判别面 + 计数面复红），测后已按暂存形态逐字节恢复（`git diff HEAD --cached` 复核 126+/2- 不变）；`_tmp/fw10-phase1-red.log`（22:53:05，1 failed = import 失败、其余 286 绿）与 `_tmp/fw10-phase3-red*.log`（3 failed/6 + runtime `expected 20200 to be 300`）与 plan 记载逐字一致。
  - whole-file ownership：19 文件全部在 FW-10 语义内（formula 门控/计数/测试、kernel `__peekRecord__`+诊断 hook、kernel-scope-store `peekLastChange`/`lastChangeTracksWrites`、scope-composite 门控停用、flux-core 类型扩展、两 owner doc + log + plan + scanner-baselines）；无 build 产物入 src；roadmap 未动（FW-10 仍 `todo`，勾选留 coordinator）。
  - 红线复核：红线1——metric 5 合同落 performance-design-requirements.md §M5-prereq 且 dated-note 指向本 plan，Phase 1 红证据（22:53 计数面 import 失败红）证明合同/测试先于门控实现在案；红线3——接缝 (b) 修复使 kernel-backed 跳过叶经 tracked snapshot 读保全外层 tracker dep 集 {snapshot record}（与 pre-gate 逐字节一致），WI7 parity harness（`node-renderer-resolved-render-parity`/`use-scope-selector-parity`）作为通知面等价守卫在 react 701 绿中复跑通过，跳过仅收窄 changed:true→false；红线4——wildcard/broadAccess 依赖、`*`/replace change、delta≥2、throw 叶保守 exec 各有常驻测试钉住；红线5——bail ledger 零新增（scanner-baselines 仅 +1/+1，单源 `evaluate.ts:208` throw 记账 catch、重抛原错误、A/B stash 归因可信、check 门在 verify3 全绿内通过）；P8——三态终裁「部分达标」分列措辞（建模面/判别负载面/真实页面未测），无页面越界宣称。
  - 复跑抽验：`pnpm --filter @nop-chaos/flux-formula test -- --run leaf-eval` = 20 files / 297 passed；`pnpm --filter @nop-chaos/flux-runtime test -- --run fw10` = 189 files / 1859 passed | 1 skipped；`node tools/plan-status.mjs --check` = PASS（receipt integrity PASS，未 delivery-ready 待 closure 提交符合预期）。
  - 已披露数字漂移（非阻断）：接缝 (c) 补入第 7 例 gate 用例后 formula 终态 297 passed / gate 7 例，plan 旧文 296/6 已按实测修订；`docs/logs/2026/12-28.md` FW-10 条目仍留 296/6 旧数（本次审计无权改 log，残差已在此披露，coordinator 收口时可顺手校正）。

## Deferred But Adjudicated
