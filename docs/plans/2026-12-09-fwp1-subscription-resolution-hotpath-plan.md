---
status: superseded
mission: flux-runtime-performance
work-item: FW-1
verify: [typecheck, build, lint, test, check]
---

# 2026-12-09-fwp1（superseded 2026-12-28：双独立 agent 共识裁决——锚点全失效（2026-12-26 re-anchor note）、FW-2 covered-by SMK WI6/WI7（node-renderer-resolved.tsx:163-205 computed cell + equals 剪枝）、FW-1 机制换靶（store-channel KernelInternalChangeChannel deps 索引，非 ScopeStore subscribeToPaths）且 FW-1 去留待人工在 defer/rewrite 间裁决；FW-1 若 rewrite 将以全新 FW-1-only plan 承载，本 plan 不改写复用）-subscription-resolution-hotpath-plan FW-1/FW-2：订阅唤醒 O(1) 化 + 快照检查免重算

> Source: 用户指令"实现 10 倍的性能改进"（2026-12-09）；roadmap `docs/backlog/flux-runtime-performance-roadmap.md` FW-1/FW-2
> Related: docs/plans/2026-11-28-mmr-m5-static-analysis-perf-plan.md（基准合同与 T4 工艺先例，已收口）；docs/plans/2026-11-28-mmr-m4b-context-convergence-plan.md（不粗化判据网先例）；docs/architecture/performance-design-requirements.md §M5-prereq Benchmark Contract（基准口径权威）
> **重锚注记（2026-12-26，code-health-wave-2 Phase 5 落）**：本 plan 拟制于 state-management-kernel WI1–WI13（2026-12-24/25）落地之前，经独立审计复核判定 **needs-revision**——Baseline 节（scope-store.ts:103-182 全量订阅等）与订阅者清单的 file:line 已全部失锚（scope-store 现为 20 行内核适配器；订阅形态经 WI7 computed 通道 / WI12 subscribeScopeDeps 迁移改写；wake 基线 65→99），FW-1 机制需重定靶到 `state-kernel/scope-subscribe-deps.ts` 层业务路径索引（内核根桶索引对 store 通道因 D-5 不可用），FW-2 深层目标（依赖粒度跳过）残余归 followups-WI6。逐项失锚清单与重锚方向见 `docs/audits/2026-12-26-1328-deep-audit-performance.md` §3（PERF 轮 fwp1 前提复核表）。重写义务归本 plan owner；Non-Goals（FW-3/FW-4/FW-6）与 Protected Area / m5-bench 工艺面前提复核仍有效。

## Current Baseline

（2026-12-09 起草会话三路探索 live 实测；开工前逐项重锚——行号为拟制时点快照。）

- **ScopeStore 仅全量订阅**（`packages/flux-runtime/src/scope-store.ts:103-182`）：state 为单 `{snapshot, lastChange}`；`subscribe(listener)` 无路径过滤——每次写（`scope.ts:198-206` update / `:234-245` merge / `:283-291` replace，均带 `paths[]`）通知全部订阅者，各订阅者自行跑 `scopeChangeHitsDependencies`（`packages/flux-runtime/src/scope-change.ts:196-256`，WeakMap 产物缓存 :36/:60 已优化但仍是 O(订阅者 × 路径) 每写）。**无按路径订阅索引**。对照：FormStore 已有 `subscribeToPath`/`subscribeToPaths`（P7 契约，1 000 字段表单单键 O(1) 唤醒先例）。
- **订阅者现状**（M5 Closure Record 实测 wake=65 直连监听器/单次页 scope 变更）：`node-renderer-resolved.tsx:107-121`（每动态节点一个 subscribe，按 `metaDependencies/propsDependencies` 过滤）、`async-data/source-registry.ts`（每 source 一个）、`async-data/reaction-runtime.ts`（每 reaction 一个）、child composite store 双订阅（自身 + 父）。
- **动态节点每次快照检查全量重算**（`packages/flux-react/src/node-renderer-resolved.tsx:103-139`）：`useSyncExternalStore` getSnapshot 每次 React render 与每次通过过滤的 scope 通知都重跑 `runtime.resolveNodeMeta` + `resolveNodeProps`（`packages/flux-runtime/src/node-runtime.ts:180-426`——逐叶重算全部表达式、`Object.assign({}, projectedProps, propsValue)` 新分配 :404，靠 shallowEqual 丢弃 :272-276/:406-410）。已有缓解：静态节点 bypass（:93-101）、meta/props shallowEqual 引用复用、meta-leaf 两 resolver 间复用（:359-363）。
- **基准承载面现成**：`apps/playground/src/pages/performance-table/m5-bench.ts`（P95 采样环 / rAF 滚动 / 注册期 subscribe 包装唤醒计数三件套，P9 DEV 门控）+ `_tmp/mmr-m5-bench-3runs.mjs` 采集驱动工艺。M5 before/after 实测：filter p95 93.6→90.1ms、scope-write 3.4→3.3ms、pagination 87.4→87.1ms、scroll 59.48/58.57 fps、wake 65→65（观测指标，M5 未动）。
- **前置事实**：T4-1 静态依赖投影已落地（`staticAnalysis.dependencies` 有真实产出），T4-2 编译缓存键语义化、T4-3 求值闭包 per-AST 复用均 landed——本 plan 不重做。
- **Protected Area**：`packages/flux-runtime`、`packages/flux-react`、`packages/flux-core` 触及面按 `docs/context/ai-autonomy-policy.md` 为 plan-first——本 plan 即证据链。

## Goals

- **FW-1**：ScopeStore 增按路径订阅通道 `subscribeToPaths(paths, listener)`（prefix 索引，写侧按 change.paths 直达命中订阅者）；主要全量订阅者迁移；**wake 65 → ≤6**（同一基准脚本、同一计数面）。
- **FW-2**：动态节点快照检查免重算——revision 门控：`lastChange` 与上次解析所见相同则直接返回缓存 resolvedMeta/resolvedProps，跳过 resolve；**filter/pagination p95 commit 90.1/87.1ms → ≤9ms 目标带**（诚实注记：若 after 实测证明瓶颈在子树 commit 本身，按 roadmap §递归循环规则如实修订目标并记录，不虚报）。
- **不粗化**：聚合后任何子树的 re-render 集合必须是原集合的子集（三重判别网承载，M4b 同款纪律）。
- before/after 双轮落 plan + owner doc + `docs/logs/`，全部判别测试先红后绿。

## Non-Goals

- T4-4 信号投影 / provenance-aware 依赖匹配（规范语义变更，另立后继 plan）。
- FormStore `subscribeToPath` 语义变更（P7 契约只复用不改）。
- schema 编译管线（FW-5）、bundle 懒化（FW-4）、求值分配（FW-3）、写合批（FW-6）——roadmap 后续项。
- projected item store / 表行 scope cache 语义（table-row-identity 契约不动）。
- `useScopeSelector` 公开 API 形态变更（内部实现可换按路径通道，签名不动）。

## Test Strategy

Tier: **Must automate**（核心热路径 + 公共契约）。① FW-1 判别网：按路径订阅命中/未命中判别 + wildcard/broadAccess 回退判别 + **不粗化三重判别**（先红后绿）；② FW-2 判别网：revision 未变跳过重算计数判别 + 依赖命中必须重算不变式判别（先红后绿）；③ before/after 基准三连跑（P8 口径标签 + load 快照）。Proof 项先于 Fix 项。

## Task Route

- Type: `architecture change`
- Owner Docs: `docs/architecture/performance-design-requirements.md`（FW 基准合同节）、`docs/architecture/dependency-tracking.md` §1.5/§1.6（订阅通道改述）、`docs/architecture/renderer-runtime.md`（Static fast path 节补 revision 门控）
- Skill Selection Basis: 无匹配 skill；M5/M4b 同型工艺（基准先行 + 判别网 + 先红后绿），不需要 grillme。

## Infrastructure And Config Prereqs

- 基准采集需 dev server（4175 口径同 e2e；端口被占时 `--base-url` 改道并如实记录）+ Chrome；load > 40 窗口不采数，数字附 load 快照。
- 数据迁移：无。

## Phase 1 — 基线冻结 + 判别测试（先红）

Targets: `apps/playground/src/pages/performance-table/`（Extend m5-bench 通道，不叠加第二 Profiler）、`packages/flux-runtime/src/__tests__/`（或同包既有测试位）、`_tmp/`、`docs/logs/`

Skill: none

- [ ] Proof: before 三连跑（同 M5 脚本：filter ×20 / scope writes ×10 / pagination ×5 + scroll bracket；sub-40 load、min 口径、P8 标签）落本 plan + `docs/logs/`；采集脚本可复跑。预期 before ≈ M5 Closure Record 值（wake≈65、filter p95≈90ms），漂移如实记录。
- [ ] Proof（先红）: FW-1 判别网——(a) 按路径订阅：订阅 `{a}` 者在写 `{b}` 时零回调、写 `{a.x}` 时命中（prefix 语义）；(b) wildcard/broadAccess 依赖集走全量通道恒通知；(c) 不粗化判别：迁移后订阅者回调集合 ⊆ 原回调集合（现状红 = 全量通道人人回调）。
- [ ] Proof（先红）: FW-2 判别网——resolve 计数器（构造注入或 DEV 计数面）：同一 revision 内多次 getSnapshot，现状重算 N>1 次（红），目标 =1 次；依赖命中路径必须重算的不变式判别同步在案。

Exit Criteria:

- [ ] before 数字落库；两套判别网红态在案（exit 非 0 输出留档 `_tmp/`）。
- [ ] `docs/logs/` 更新（Phase 1 条目）。

## Phase 2 — FW-1 订阅唤醒 O(1) 化

Targets: `packages/flux-core/src/types/scope.ts`（ScopeStore 接口扩面——plan-first 证据链本 plan）、`packages/flux-runtime/src/scope-store.ts`、`packages/flux-runtime/src/scope-composite.ts`（如有转发）、订阅者迁移面：`packages/flux-react/src/node-renderer-resolved.tsx`、`packages/flux-runtime/src/async-data/source-registry.ts`、`packages/flux-runtime/src/async-data/reaction-runtime.ts`、`packages/flux-react/src/hook-subscriptions.ts`

Skill: none

- [ ] Add: `subscribeToPaths(paths, listener)` 按 ScopeStore 通道——注册表以 change 路径 → 订阅者索引（prefix 命中语义复用 `scope-change.ts:36` 依赖产物缓存工艺）；wildcard/`['*']`/未知依赖集登记为全量通道保守回退；`ScopeStore` 公共类型扩面同步。
- [ ] Fix: 迁移主要全量订阅者——node-renderer-resolved（meta/props 依赖根已知时走按路径通道，broadAccess 保守留全量）、source-registry、reaction-runtime（dependsOn/收集根已知时）；child composite store 双订阅中的父订阅改按路径（父 change 路径过滤）。
- [ ] Proof: Phase 1 判别网全绿 + `hook-subscriptions.ts` 既有订阅语义回归（`paths` 选项行为不变）+ 全量单测绿。
- [ ] Proof: wake 计数冒烟（DEV 门控，允许非合同数窗口）——预期显著下降，合同数归 Phase 4。

Exit Criteria:

- [ ] 行为等价：scope 写语义、child/parent 传播、source/reaction 刷新触发与迁移前逐项一致（既有套件全绿承载）。
- [ ] `dependency-tracking.md` §1.5/§1.6 订阅通道改述落字；`performance-design-requirements.md` P7 节推广注记（ScopeStore 同款按路径通道）。
- [ ] `docs/logs/` 更新。

## Phase 3 — FW-2 快照检查免重算

Targets: `packages/flux-react/src/node-renderer-resolved.tsx`（getSnapshot 路径）、`packages/flux-runtime/src/node-runtime.ts`（若缓存放 runtime 侧）、判别测试

Skill: none

- [ ] Add: revision 门控——nodeState 记录上次解析消费的 `lastChange`（revision/identity）；getSnapshot 时未变直接返回缓存 resolvedMeta/resolvedProps；变更且依赖命中才重跑 resolve。静态节点既有 bypass 不动。
- [ ] Proof: Phase 1 FW-2 判别网全绿（重算计数 1 次/revision；依赖命中必重算不变式）。
- [ ] Proof: `resolvedProps`/`resolvedMeta` 引用稳定性判别——同一 revision 内返回引用恒等；跨 revision 未命中依赖时引用仍恒等（shallowEqual 复用路径不受影响）。
- [ ] Proof: wake 计数冒烟复测。

Exit Criteria:

- [ ] 不粗化三重判别在 FW-1+FW-2 叠加态复跑全绿。
- [ ] `renderer-runtime.md`「Static fast path and identity reuse are mandatory」节补 revision 门控注记。
- [ ] `docs/logs/` 更新。

## Phase 4 — after 复测 + 收口

Targets: `_tmp/` 采集脚本、owner docs、`docs/logs/`

Skill: none

- [ ] Proof: after 三连跑（同脚本、sub-40、min 口径）。达标线：wake ≤6；filter/pagination p95 ≤ 9ms 目标带（或按实测如实修订并记录修订理由）；scope-write ≤ before×1.10 无回归；scroll avgFps ≥40 / p95Δ ≤40ms。
- [ ] Proof: `pnpm typecheck` / `build` / `lint` / `test` 全绿；`pnpm check` 零新增红（漂移按 dated-note 契约登记）。
- [ ] Decision: 达标 → roadmap FW-1/FW-2 `todo→done` 写回 + 10x 指标表 before/after 数字回填；未达标 → 未达项如实保留并按递归循环规则追加 R 轮行。

Exit Criteria:

- [ ] before/after 对照表落 owner doc（FW 基准合同节）+ plan 双记录。
- [ ] roadmap 状态写回；`docs/logs/` 收口条目。

## Draft Review Record

## Verification

## Closure

## Deferred But Adjudicated

- FW-3..FW-6：roadmap 排队项，非本 plan 范围（各需独立 plan，FW-3 触及 flux-formula Protected Area）。
- T4-4 信号投影：维持 M5 裁定的 Deferred 状态；本 plan 的 after 数据是其 gate 输入（越线判据复核面）。
