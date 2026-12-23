---
status: active
mission: state-management-kernel
work-item: M2-WI13
verify: [typecheck, build, lint, test]
---

# 2026-12-24-0000-1 WI13 订阅索引优化（Z1 订阅者↔root 索引 + Z3 按 change 物化命中集）

> Source: `docs/roadmaps/state-management-kernel-roadmap.md` WI13（M2）；优化定义权威 `docs/analysis/2026-12-23-zustand-baseline-optimization-analysis.md`（Z1/Z3，§2.1/§3）；契约权威 `docs/architecture/state-management-kernel.md` §2.1 表（subscribeDeps zustand 行）+ §2.5。
> Related: WI1（契约，已交付）；WI2（kernel zustand 实现，已交付，本计划的直接宿主）；WI12（订阅消费者迁移，非本计划）；WI8（阶段 A 验收，消费本计划的 before/after 数据）。

## Current Baseline

- **WI2 已交付 kernel zustand 实现**：`packages/flux-runtime/src/state-kernel/kernel.ts`（402 行，commit 0fab9d0bc）。`flush()`（kernel.ts:98-116）在每次 `pendingKeys` 排空循环中对 `[...subscribers]` 全量迭代，逐 entry 调 `scopeChangeHitsDependencies(change, entry.deps)`（kernel.ts:120），未命中则 `continue` —— 这是 **O(订阅者数) 扫描 per change**。
- **`subscribers` 为扁平数组**（kernel.ts:23 `const subscribers: SubscriberEntry[] = []`），三类来源共享：`subscribeDeps`（kernel.ts:306-317）、computed 的 `ensureComputedEntry`（kernel.ts:142-154）、`watch` 的内部 entry（kernel.ts:319+）。`removeEntry`（kernel.ts:126-133）用 `indexOf` + `splice` 摘除。
- **命中判定复用现网函数**：`packages/flux-runtime/src/scope-change.ts:196` `scopeChangeHitsDependencies(change, deps)` —— 依赖侧 `DependencyMatchArtifacts`（roots + exact Set + descendantsByPrefix 前缀索引）与 change 侧 `ChangeArtifacts`（roots/rootSet/normalizedPaths/hasMultiSegment）均已有 WeakMap 按对象身份缓存（scope-change.ts:41-77）；单段快速路径（:224-238）与多段前缀匹配（:240-268）并存；`deps===undefined → true`、wildcard → true、空数组 → false 三态已锁定。
- **Z3 的既有基础**：changeArtifacts 已按 change 缓存（分析文档 Z3 行「一次 change 只算一次 changeArtifacts，已做」），缺的是「按 change 物化**命中订阅者集合**」——现在命中判定是 per（change × subscriber）对发生，同一 change 对 N 个订阅者重复做 N 次 deps 匹配。
- **kernel-scope-store 适配层不受影响**：`packages/flux-runtime/src/state-kernel/kernel-scope-store.ts` 走 `scopeChangeHitsDependencies` 同源函数，本计划不改其行为（若实现层共享索引可受益，但非本计划目标）。
- **既有测试**：`packages/flux-runtime/src/state-kernel/__tests__/kernel-semantics.test.ts`（S-01…S-15）+ `kernel-differential.test.ts`（旧 zustand 链路 vs kernel 差分）。包内命令：`pnpm --filter @nop-chaos/flux-runtime test` / `typecheck` / `build` / `lint`。
- **基准现状**：`scripts/bench/` 仅 `flux-cli-perf-harness.mjs`（flux-cli 专用，与 kernel 订阅扇出无关）；无现成 flux-slice 订阅扇出 harness 可复用 → 本计划采用 **vitest 微基准**（专用 bench 测试文件，受控规模 + 计数断言），数字记录在 plan/log，**作为证据不作为 gate**。
- **Stage-A gate 已批准**（`docs/logs/2026/12-23.md` 末节「追加：状态管理内核 WI1 契约冻结」）；WI13 依赖 WI2 已满足（roadmap deps: WI2）。

## Goals

- **Z1**：kernel `flush()` 中「全订阅者扫描 + per-subscriber 命中测试」改为「按写入 root 索引直接取命中订阅者」，扫描成本从 O(subscribers) 降为 O(命中数)；索引与 `subscribeDeps`/`watch`/computed entry 的注册/退订生命周期绑定。
- **Z3**：同一 `change` 对象的命中判定按 change 物化（每个订阅者 deps 仍按需匹配一次、命中者进入该 change 的命中集合），消除同一 flush 循环内重复匹配；通知顺序保持**订阅登记序**（契约 §2.1 语义 6，现网行为锁定）。
- **零语义变化**：命中集合与 O(N) 扫描逐字节等价（差分/property 测试锁定）；listener 触发顺序、级联写入（下个 batch 边界排队）、listener 抛错隔离、退订语义（S-09）全部不变。
- **证据**：微基准记录 before/after 的回调次数、扫描次数、耗时数字（hit-count / fan-out 对比），落 plan + `docs/logs/`。

## Non-Goals

- **不做 signal**：不引入依赖边图/拓扑排序/effect 调度；Z1/Z3 是**允许的索引结构**（Map/Set 查找表），不是阶段 B（WI11）的 signal 依赖图。
- **不改 `scopeChangeHitsDependencies` 公开行为**：函数保留为内部实现（契约 §2.1 注记），其三态语义、归一化、缓存策略不变；kernel-scope-store 与 flux-react 侧调用点（WI12 范围）不动。
- **不改依赖粒度**：不做精确 path 优先匹配（分析文档 Z4，需独立基准裁决）、不改 root 归一化语义。
- **不做消费方迁移**：NodeRendererResolved / useScopeSelector / form-store 等订阅侧改造归 WI7/WI12；本计划只动 kernel 内部 flush/订阅簿记。
- **不做快照身份/lastChange 解耦**（分析文档 Z5/Z6，归后续按基准裁决）。
- **不建独立基准 harness 基建**：仅 vitest 微基准脚本（见 Phase 2），不新增长期基准管线。

## Task Route

- Type: `implementation-only change`（语义等价重构 + 索引优化，非契约变更）
- Owner Docs: `docs/architecture/state-management-kernel.md`（§2.1 subscribeDeps 行、§2.5 订阅语义）；`docs/analysis/2026-12-23-zustand-baseline-optimization-analysis.md`（Z1/Z3 定义）；`docs/roadmaps/state-management-kernel-roadmap.md` WI13。
- Skill Selection Basis: `Skill: none`（git 技能仅在 commit 阶段适用，由协调层处置；本计划纯内部实现，无跨包契约）。

## Infrastructure And Config Prereqs

- 无 infra prereq：纯 `packages/flux-runtime` 内部改动，vitest 已就位，无端口/环境/密钥。
- 无数据迁移；索引为运行内存结构，无持久化回滚面。回滚 = revert 单 commit。

## Phase 1 — Z1 订阅者↔root 索引 + 等价性测试

Targets: `packages/flux-runtime/src/state-kernel/kernel.ts`、`packages/flux-runtime/src/state-kernel/__tests__/kernel-subscription-index.test.ts`（新）
Skill: none

- [x] Proof: **先写等价性失败测试**——property/差分测试：随机化写入序列（受控 key 池 × 随机写 key × 随机注册/退订 `subscribeDeps`/`watch`/computed 订阅者，含 `undefined`/`[]`/`['*']`/多段路径 deps），同一序列在「索引实现」与「暴力 O(N) 扫描参照实现」（测试内本地复刻当前 flush 逻辑，直接调 `scopeChangeHitsDependencies`）下，逐 change 的命中订阅者集合与通知顺序完全一致；命令 `pnpm --filter @nop-chaos/flux-runtime test -- kernel-subscription-index`（先红）。
- [x] Add: kernel 内建订阅索引——按 `ScopeDependencySet` 的 artifacts roots（复用 `getDependencyArtifacts` 的归一化产物或 kernel 侧等价归一化）维护 `Map<root, Set<SubscriberEntry>>`；`undefined` deps（保守全量）与 wildcard 订阅者进「永远命中」桶；`[]` 空依赖不进任何桶；多段路径 deps 按 root 归一化入桶（root 命中后仍走 `scopeChangeHitsDependencies` 精确复检，保证与暴力扫描等价）。注册（`subscribeDeps`/`ensureComputedEntry`/`watch` 首挂）与退订（`removeEntry`）同步维护索引。
- [x] Add: **deps 变更是索引维护点**——entry 的 deps 在注册后可变（`watch` 重跑、computed 重算），deps 集变化时必须同步重建该 entry 的桶归属（先按旧 deps 摘除、再按新 deps 挂入），否则 root 索引对动态依赖过期；等价测试的随机 watch/computed 重评估路径必须覆盖此点。
- [x] Add: **flush 期快照语义**——候选并集在通知开始前一次性物化（快照），flush 期间新注册的订阅者不接收当前 change 的通知（与现 `[...subscribers]` 每迭代快照行为字节等价）；通知时复检仍检查 `entry.active`。
- [x] Add: `flush()` 改为按 change roots 取命中桶 + 全量桶 + wildcard 桶的并集，仅对候选集调 `scopeChangeHitsDependencies` 复检后按**订阅登记序**通知（顺序用 entry 上的单调 seq 或有序簿记保证，与现 `[...subscribers]` 顺序一致）。
- [x] Proof: 既有套件全绿 + 等价测试转绿：`pnpm --filter @nop-chaos/flux-runtime test`、`pnpm --filter @nop-chaos/flux-runtime typecheck`、`pnpm --filter @nop-chaos/flux-runtime lint`。

Exit Criteria:

- [x] 随机化差分等价测试在≥1 个受控场景族（含退订中途、listener 内写触发级联、batch 多 key）下，索引实现与暴力参照的（命中集合 × 通知顺序）逐 change 一致；`S-01…S-15` 语义套件与既有差分测试不回归。
- [x] No owner-doc update required（实现细节级优化，契约 §2.1 subscribeDeps zustand 行已预留 Z1/Z3 措辞，无语义变化不触发文档改版）。
- [x] `docs/logs/` 更新——Phase 1+2 同日合并一条聚合条目（若跨日则分日）。

## Phase 2 — Z3 按 change 物化命中集 + 基准证据

Targets: `packages/flux-runtime/src/state-kernel/kernel.ts`、`packages/flux-runtime/src/state-kernel/__tests__/kernel-subscription-index.test.ts`（追加基准用例）
Skill: none

- [x] Add: 同一 flush 循环内按 change 物化命中订阅者集合——候选订阅者的 `scopeChangeHitsDependencies` 复检结果在单次 flush 内按 change 去重/物化（WeakMap-by-change 或循环局部集合），同一 entry 对同一 change 至多匹配一次；级联写入（listener 内 set）产生的新 change 是新对象、重新物化，语义不变。
- [x] Proof: **微基准 + hit-count 证据**——vitest 微基准用例（专用 describe，受控规模：N 订阅者 ∈ {100, 1000}、写入 1000 次、命中扇出 1%/10%），记录 before（git stash/参照实现路径）与 after 的：回调触发次数（应恒等）、扫描/复检调用次数（before=O(N×changes)，after=O(hit×changes)）、wall-clock 耗时；命令 `pnpm --filter @nop-chaos/flux-runtime test -- kernel-subscription-index`；数字写入 plan 本节 Verification 附注 + `docs/logs/` 聚合条目。基准为**证据不是 gate**（不设阈值断言，仅记录 + 触发次数恒等断言）。
- [x] Proof: 全量受影响包回归：`pnpm --filter @nop-chaos/flux-runtime test`、`pnpm --filter @nop-chaos/flux-runtime build`。
- [x] Proof: `pnpm check` exit 0 或新增命中按 Commands 口径拆分/注册（kernel.ts 增长后 oversized-code-files 状态须确认无新红）。

Exit Criteria:

- [x] 命中集物化后行为与 Phase 1 等价测试仍逐项一致；触发次数 before/after 恒等断言通过。
- [x] before/after hit-count/扫描次数/耗时数字已落 plan Verification 附注与 `docs/logs/`，WI8 可直接引用。
- [x] `docs/logs/` 聚合条目含基准数字（与 Phase 1 合并或分日，见 Phase 1 exit）。

## Draft Review Record

- dispatch review #review-wi13-20261223-1-c91d5e02 to smk-review-wi13
- 2026-12-23：iteration 1，共识 pass #review-wi13-20261223-1-c91d5e02

> 审查确认 Z1/Z3 与优化分析定义一致、零语义变化；等价测试策略覆盖顺序/生命周期/三态/级联；基准为证据非 gate。审查的 3 条非阻塞建议已采纳（Phase 1 两条 Add：deps 变更重索引、flush 快照语义；Phase 2 Proof 增加 `pnpm check`）；行锚点漂移为 cosmetic，执行时以实况为准。

## Verification

微基准证据（before = 测试内暴力 O(N) 参照实现，after = kernel 索引实现；1000 writes；证据非 gate）：N=100 fanout 1% callbacks 3000=3000, rechecks 103000→3000, wall 9.0ms→3.4ms；N=100 fanout 10% callbacks 12000=12000, rechecks 103000→12000, wall 10.7ms→5.0ms；N=1000 fanout 1% callbacks 12000=12000, rechecks 1003000→12000, wall 48.8ms→4.8ms；N=1000 fanout 10% callbacks 102000=102000, rechecks 1003000→102000, wall 104.7ms→21.6ms。`pnpm check` 至 `check:active-doc-code-anchors` 前全绿；该链段失败由并行执行会话删除 `projected-scope-store.ts` 的 docs 锚点失配引起（非本计划改动，见 `docs/logs/2026/12-23.md` 聚合条目）；`check:oversized-code-files` 297 warnings/11 errors/11 exempt 与注册基线持平（kernel.ts 499 行，无新红）。

- pass typecheck runId-wi13-20261223 exit=0 payload=d5cd96bfced06dc5795e4c0199178422aea282f523be9084b33b046c9a0bd2ad
- pass build runId-wi13-20261223 exit=0 payload=d5cd96bfced06dc5795e4c0199178422aea282f523be9084b33b046c9a0bd2ad
- pass lint runId-wi13-20261223 exit=0 payload=d5cd96bfced06dc5795e4c0199178422aea282f523be9084b33b046c9a0bd2ad
- pass test runId-wi13-20261223 exit=0 payload=d5cd96bfced06dc5795e4c0199178422aea282f523be9084b33b046c9a0bd2ad
- pass kernel-subscription-index runId-wi13-20261223 exit=0 payload=d5cd96bfced06dc5795e4c0199178422aea282f523be9084b33b046c9a0bd2ad
- payload d5cd96bfced06dc5795e4c0199178422aea282f523be9084b33b046c9a0bd2ad base=0fab9d0bcb36c264970efa7ad6f6401310af8cbe paths=["docs/logs/2026/12-23.md","docs/plans/state-management-kernel/2026-12-24-0000-1-wi13-subscription-index-plan.md","docs/roadmaps/state-management-kernel-roadmap.md","packages/flux-runtime/src/state-kernel/__tests__/kernel-subscription-index.test.ts","packages/flux-runtime/src/state-kernel/kernel.ts"]

## Execution

- Executor: smk-exec-wi13

## Closure

- dispatch audit #audit-wi13-20261223-1-b7e40d12 to smk-audit-wi13
- accepted #audit-wi13-20261223-1-b7e40d12: 独立闭包审计通过（round 1 rejected：日志把等价测试种子数写为 8、实为 1——已修正并复核转 accepted；其余全部独立复跑核实：typecheck/build/lint/test exit 0，1675 passed/1 skipped 与日志逐字一致；Z1/Z3 实现保真：root 桶 + 永远命中桶 + `[]` 无桶 + `scopeChangeHitsDependencies` 精确复检未改 + 注册/退订/deps 变更三处索引维护 + flush 先物化快照再通知 + 单调 seq 保序；等价测试真实严格（暴力参照、逐 change 命中集×顺序断言、三态/动态 deps/中途退订/级联/batch 覆盖）；基准回调数 before/after 恒等、复检次数 O(N×changes)→O(hit×changes)；scope-change.ts 零 diff；record-note 判定无需 note） payload=d5cd96bfced06dc5795e4c0199178422aea282f523be9084b33b046c9a0bd2ad ownership=whole-files

## Deferred But Adjudicated

### 等价测试多种子扩宽

- Classification: `watch-only residual`
- Why Not Blocking Closure: 测试已参数化种子、当前取 `[1]`；仅当疑似 flake 时才需扩宽。
- Successor Required: no（触发条件：等价测试出现 flake 或 WI8 验收时按需扩宽）

### 基准冷启动预热轮

- Classification: `optimization candidate`
- Why Not Blocking Closure: wall-clock 是证据非 gate；首迭代 JIT 噪声已如实披露。
- Successor Required: no（WI8 基准收口时按需加 warmup）
