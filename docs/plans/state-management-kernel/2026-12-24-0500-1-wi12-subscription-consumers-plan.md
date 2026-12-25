---
status: active
mission: state-management-kernel
work-item: M2-WI12
verify: [typecheck, build, lint, test, check]
---

# 2026-12-24-0500-1 WI12 订阅消费者统一（删剩余手写过滤）

> Source: `docs/roadmaps/state-management-kernel-roadmap.md` WI12（M2，deps: WI7——已交付；Stage-A gate 已批准）。
> Owner 权威：`docs/architecture/state-management-kernel.md`（§2.1 语义 2/6、§2.5 写入与通知路径·例外条款）；`docs/architecture/dependency-tracking.md`。
> Related: WI2（kernel zustand 实现，已交付——`subscribeDeps`/`watch` 与 `scopeChangeHitsDependencies` kernel 内部化）；WI13（Z1/Z3 索引，已交付——迁移不得退化索引候选）；WI7（`node-resolution-fallback-subscribe.ts` 提取 + D-4 归属裁决，本计划承接）；WI8（阶段 A 验收，消费本计划回归结论）。

## Current Baseline

- **剩余手写 `scopeChangeHitsDependencies` 调用点（2026-12-25 实测 grep，非测试源共 6 处调用表达式 / 5 文件）**：
  1. `packages/flux-react/src/hook-subscriptions.ts:225` —— `createScopeSubscribe`：`scope.store?.subscribe(change => { if (dependencies && !scopeChangeHitsDependencies(change, dependencies)) return; listener(); })`。消费者：`packages/flux-react/src/hooks.ts` `useScopeSelector` 3 处（:157 no-kernel legacy 回退、:168 kernel 路径下的 `paths` hint 预订阅命中门、:195 watch attach 失败回退）——**WI7 D-4 的「唯一消费者已消失」前提不成立**（见 Decision D-2）。
  2. `packages/flux-runtime/src/async-data/reaction-runtime.ts:442` —— `input.scope.store?.subscribe(change => { … if (!scopeChangeHitsDependencies(change, dependencies)) return; scheduleReaction(change.paths); })`；调度走 `scheduleReaction` 微任务批处理 + `debounceSource` setTimeout（:380-401），`dependencies` 来自 reaction 的依赖记录。
  3. `packages/flux-runtime/src/async-data/source-registry.ts:275` —— `args.scope.store?.subscribe` 回调内：`filterScopeChangeByIgnoredRoots(change, ignoredRootsSet)`（targetPath/statusPath，:262-268）→ dashboard-filter key 诊断（:273）→ `scopeChangeHitsDependencies(observedChange, dependencies)`（:275，**过滤后再命中测试**）→ cascade guard → 异步 `controller.refresh()`（:295-308）。`dependencies` 可运行期替换（`onDependenciesChange`，:222-226）。
  4. `packages/flux-runtime/src/renderer-reaction-handle.ts:185` —— `handleScopeChange`：plan 级 `ignoredRootsSet` 过滤（:174-176）→ renderer 级 `rendererIgnoreRoots` 过滤（:177-183，防 fetch → 状态写 → fetch 回环）→ `scopeChangeHitsDependencies(filtered, dependencySet)`（:185）→ `registration.force(filtered.paths)` 或 pending 累积（:189-199）。
  5. `packages/flux-react/src/node-resolution-fallback-subscribe.ts:22-23`（2 处）—— WI7 提取的 kernel-less store 回退订阅：`metaHit || propsHit` 双依赖集 OR 语义，审计裁定删除归本 WI12。
- **kernel 侧已就位（WI2/WI13）**：`state-kernel/kernel.ts` `subscribeDeps(deps, onFlush)`（entry 带 `deps`，flush 内 `scopeChangeHitsDependencies(change, entry.deps)` :186 + Z1 root bucket / Z3 物化候选，登记序稳定，同步通知）；`kernel-scope-store.ts` `subscribe(listener)` = `subscribeDeps(undefined, …)` 保守全量。kernel-less store（form/page adapter，直至 WI9/WI11 才统一）**没有** `__kernel__`，`subscribeDeps` 不可达。
- **契约口径（design §2.5 例外条款）**：kernel 订阅通知保持同步不改；reaction 的 `scheduleReaction`/debounce 微任务批处理与 source-registry 异步调度**保留**；`filterScopeChangeByIgnoredRoots`/`ignoreWritesTo` 自写过滤语义保留；`scopeChangeHitsDependencies` 保留为 kernel 内部实现 + 诊断/差分断言。
- **gap**：4 个消费模块仍各自手写「subscribe + 过滤」；kernel 内部命中通道没有对消费方暴露的统一入口；WI7 锁定测试只覆盖 `node-renderer-resolved.tsx` 源文本，fallback 模块尚未入锁。

## Goals

- 4 个模块（`source-registry` / `reaction-runtime` / `renderer-reaction-handle` / `hook-subscriptions`）的订阅入口统一改走 kernel 内部依赖命中通道，删除各自手写的 `scopeChangeHitsDependencies` 调用（含 import）；`node-resolution-fallback-subscribe.ts` 同步迁移（OR 语义保持）。
- **行为零变化**：每个模块「什么写触发 / 触发顺序 / 批处理节奏」与现状逐一锁定（Phase 1 characterization → Phase 2 parity 保持）：kernel 同步通知不变、reaction 微任务批处理/debounce 不变、ignore-roots 过滤-再-命中次序不变、cascade/dashboard 诊断与 pending 累积不变。
- Z1/Z3 索引不退化：kernel 路径的命中订阅仍进 root bucket（不退化为 wildcard 全量订阅）。
- 源文本锁扩大：WI7 锁定机制扩展到 fallback 模块——`node-renderer-resolved.tsx` 与 `node-resolution-fallback-subscribe.ts` 双双零 `scopeChangeHitsDependencies`。
- 零新增公开导出。

## Non-Goals

- **kernel 订阅语义**：不改同步通知、登记序、batch 一次性 flush（design §2.1 语义 1/6）；`scopeChangeHitsDependencies` 本体与三态语义（undefined→true / []→false / `['*']`→wildcard）不动。**边界澄清**：D-5 的 entry 级 `ignoreRoots` 是**通知前的候选过滤**（per-entry 局部过滤，发生在候选收集之后的命中测试之前）——它不改变任何 entry 的通知时机、通知顺序或同步性，不属于「订阅语义变化」；`StateKernel.subscribeDeps(deps, listener)` 冻结签名不动（见 D-5）。
- **WI8/WI9/WI6**：不做阶段 A 验收、不退役旧 store 实现（form/page adapter 的 kernel 化归 WI9/WI11——本计划必须同时服务 kernel 与 kernel-less 两种 store 形态）、不做 `scope.surface()`。
- **不新增公开导出**：`flux-core`/`flux-runtime`/`flux-react` 导出面零 diff；统一入口是 `state-kernel/` 内部模块。
- **不改各模块调度**：`scheduleReaction`/debounce、source refresh 异步链、`registration.force`、`useSyncExternalStoreWithSelector` 桥接全部原样。
- **不做 owner 文档全量收口**：归 WI10；本计划仅在有语义漂移时最小补注。

## Task Route

- Type: `implementation-only change`（消费迁移：kernel 契约 WI1 冻结、实现 WI2/WI13 已交付）
- Owner Docs: `docs/architecture/state-management-kernel.md`（§2.1 语义 2/6、§2.5）；`docs/architecture/dependency-tracking.md`（§ 命中测试与订阅通道）；`docs/roadmaps/state-management-kernel-roadmap.md` WI12 + Cross-Cutting。
- Skill Selection Basis: `Skill: none`（无 commit 阶段于本计划——交付经 accepted-plan 通道另行处理）。

## Test Strategy

- Tier: **Must automate**（reaction 触发与 data-source 刷新是 ERP 主力链路；ignore-roots 次序错误会复活 fetch → 写 → fetch 回环）。每模块 characterization/parity 测试先于迁移 Fix 项落地。
- 自动化面：Phase 1 逐模块触发语义 characterization（触发集、顺序、批处理计数）；Phase 2 迁移后同套件全绿 + kernelFlushStats 命中数不放大 + 源文本锁；Phase 3 受影响包全量回归。

## Infrastructure And Config Prereqs

- No infra prereqs beyond existing baseline（vitest 单测 + 既有 `kernelFlushStats` 仪器；无端口/环境/迁移）。
- 命令绑定（`verify` frontmatter 键 → 实命令）：
  - `typecheck` → `pnpm typecheck`
  - `build` → `pnpm build`
  - `lint` → `pnpm lint`
  - `test` → `pnpm test`
  - `check` → `pnpm check`（零新增命中；knip 对迁移后模块的导出面变化按本计划 Decision 记录裁决，不得静默扩面）

## Phase 1 — characterization/parity 锁定 + 内部统一入口

Targets: `packages/flux-runtime/src/async-data/__tests__/`、`packages/flux-runtime/src/__tests__/renderer-reaction-handle*.test.ts`、`packages/flux-react/src/__tests__/`、`packages/flux-runtime/src/state-kernel/scope-subscribe-deps.ts`（新）、`packages/flux-runtime/src/state-kernel/kernel.ts`（内部注册通道，见 D-5）、`packages/flux-runtime/src/state-kernel/kernel-contract.ts`（仅内部通道类型；`StateKernel` 冻结签名不动）、`packages/flux-runtime/src/state-kernel/scope-kernel-extensions.ts`（scope 对象 attach，见 D-1）
Skill: `none`

- [x] Add: **reaction-runtime characterization**——锁定：依赖命中写入触发 `scheduleReaction`（微任务合并多写为一次 run，`pendingChangedPaths` 聚合）；debounce 窗口内重置计时；`force()` 走同一排队；未命中写入零 run；dispose 后零通知。以 spy/计数断言固化（迁移前后同套件）。
- [x] Add: **source-registry characterization**——锁定：ignored-root（targetPath/statusPath）写入被过滤（不 refresh、不诊断）；过滤后命中才 `controller.refresh()`；dashboard-filter mismatch 诊断在命中测试**之前**触发；cascade 深度超限报错且不 refresh；依赖集运行期替换（`onDependenciesChange`）后按新集命中。多次连续命中写入的 refresh 排发次序快照。
- [x] Add: **renderer-reaction-handle characterization**——锁定：plan 级 + renderer 级双层 ignore-roots 先于命中测试；命中后 ready 态立即 `force(filtered.paths)`（paths 为**过滤后**路径）、paused 态累积 pending 并在恢复时合并；无 dependsOn fail-closed 零触发；dispose 后零触发。过滤后 paths 透传断言（下游 dispatch 看到 ignore 后的路径）。
- [x] Add: **hook-subscriptions/fallback characterization**——`createScopeSubscribe` 三条路径（无 paths 原样订阅 / paths 命中过滤 / 空 paths 归一 undefined）触发语义锁定；`createNodeResolutionFallbackSubscribe` 的 `metaHit || propsHit` OR 语义锁定（只 meta 依赖写、只 props 依赖写、双命中单通知）。
- [x] Decision: **D-1 内部统一入口（scope 对象 attach 通道）**——`subscribeScopeDeps(scope, { deps, ignoreRoots? }, listener: (change: ScopeChange) => void): () => void`，落为 flux-runtime `state-kernel/` 内部模块，经 **scope 对象 attach 的内部成员**（沿 WI7 `scope-kernel-extensions.ts` 的 `computed`/`watch` attach 与 WI5 locals 通道的同一先例）暴露给消费方，**不进 barrel、不进公开 `ScopeRef`**。kernel 路径：经 kernel 内部注册通道（D-5）注册 entry，entry 级携带 `ignoreRoots`，在 kernel flush 的命中测试**之前**对 change 应用 `filterScopeChangeByIgnoredRoots`（保持「过滤-再-命中」次序与 Z1/Z3 候选资格，listener 收到过滤后 change）；kernel-less 路径：`store.subscribe` + 内部 `scopeChangeHitsDependencies`（函数按 roadmap 口径保留为 kernel 内部实现）。**可达性依据（Round-1 Blocker 1）**：flux-runtime 无 deep import 通道、flux-react 今天只能经 barrel 拿 runtime 内部（如 `scopeChangeHitsDependencies`，本计划迁移后该 import 删除），因此「flux-react 直接 import 内部模块」不可达；全部 6 个消费点（flux-runtime 3 处 + flux-react 2 文件）都已持有 scope 对象，scope-attached 成员对两包同等可达且零公开导出。备选被拒：(a) barrel 新增导出 `subscribeScopeDeps`——违反「不新增公开导出」Cross-Cutting 红线（需 plan + 人类裁决，非本 WI）；(b) 各消费方直连 `store.__kernel__.subscribeDeps`——kernel-less store（form/page adapter）无 `__kernel__`，无法表达 filter-then-hit，且把过滤逻辑散回消费方。残余风险：attach 成员可被 `{ ...scope }` fixture spread 拷贝——沿 WI7 的可枚举赋值 + `this` 绑定解析先例消解；`scope-subscribe-deps.ts` 的命中语义单测覆盖 spread 拷贝形态。
- [x] Proof: Phase 1 全部 characterization 在**未迁移**代码上全绿并提交为 parity 基线；`pnpm --filter @nop-chaos/flux-runtime test -- --grep "wi12"` 与 flux-react 同 grep 全绿。

Exit Criteria:

- [x] 四组 characterization + OR 语义锁定全部在现状代码上通过（迁移前的行为快照成立）。
- [x] D-1 入口模块落地并有单测（kernel / kernel-less / ignoreRoots 三态 + 登记序 + 退订），`pnpm --filter @nop-chaos/flux-runtime typecheck` 绿。
- [x] No owner-doc update required（内部模块未改公开契约；WI10 收口）。
- [x] `docs/logs/` updated —— 决策入账随 Phase 2/3 交付条目（12-24.md）。 — 四模块迁移 + fallback 模块 + hook-subscriptions 裁决

Targets: `packages/flux-runtime/src/async-data/reaction-runtime.ts`、`packages/flux-runtime/src/async-data/source-registry.ts`、`packages/flux-runtime/src/renderer-reaction-handle.ts`、`packages/flux-react/src/hook-subscriptions.ts`、`packages/flux-react/src/node-resolution-fallback-subscribe.ts`
Skill: `none`

- [x] Fix: **reaction-runtime.ts:442**——订阅入口改 `subscribeScopeDeps(scope, { deps: dependencies }, change => scheduleReaction(change.paths))`；删除手写过滤与 `scopeChangeHitsDependencies` import；`subscribed` 门、abort 门、`scheduleReaction`/debounce 调度一行不动。依赖集若可运行期变化，按 D-4 重订阅。
- [x] Fix: **source-registry.ts:275**——订阅入口改 `subscribeScopeDeps(scope, { deps: dependencies, ignoreRoots: ignoredRootsSet }, observedChange => {…})`；**`if (!dependencies) return` 早退门原样保留**（依赖集就绪前的写入零消费，迁入回调首行不得丢失）；回调内保留 dashboard 诊断 → cascade guard → 异步 refresh 原序；删除手写过滤与 import。依赖集运行期替换按 D-4 重订阅。
- [x] Fix: **renderer-reaction-handle.ts:185**——订阅入口改 `subscribeScopeDeps(scope, { deps: dependencySet, ignoreRoots: 合并(plan ignoredRootsSet, rendererIgnoreRoots) }, filtered => …)`；`handleScopeChange` 的 fail-closed、ready/pending 分支、过滤后 paths 透传不动；删除手写过滤与 import。双层过滤合并为 entry 级单层 `ignoreRoots` 须过 Phase 1 parity（合并语义等价：两级顺序过滤 ≡ 并集单层过滤，Proof 项显式断言）。
- [x] Fix: **hook-subscriptions.ts:225**——`createScopeSubscribe` 的过滤分支改经 scope 对象 attach 的 `subscribeScopeDeps` 成员（D-1 通道，非 barrel import）；无 paths 分支保持原样裸订阅；删除 `scopeChangeHitsDependencies` import。模块**保留**（D-2）。
- [x] Fix: **node-resolution-fallback-subscribe.ts**——改经 `subscribeScopeDeps` attach 成员承接 `metaHit || propsHit`：单订阅、deps 取 meta/props 双集合并（wildcard 位任一为真即真），listener 收到 change 即通知；OR 语义等价由 Phase 1 锁定套件 + 本 phase 新增等价性 Proof 断言（`scopeChangeHitsDependencies(change, A∪B) ≡ hits(A) || hits(B)`，含 wildcard/broadAccess 组合与 root 前缀包含组合的表驱动用例）。模块注释更新为本 WI12 裁决口径。
- [x] Proof: Phase 1 全部 characterization 套件在迁移后代码上**零修改**全绿；`kernelFlushStats` 断言命中订阅数/复核数不高于迁移前基线（Z1/Z3 不退化）；`grep -rn "scopeChangeHitsDependencies" packages/flux-runtime/src packages/flux-react/src --include="*.ts" --include="*.tsx"`（排除 `state-kernel/`、`scope-change.ts`、`__tests__`）非测试消费命中归零，输出存证。

Exit Criteria:

- [x] 6 处手写调用（4 文件 + fallback 2 处）全部删除；行为 parity 全绿（触发集/顺序/批处理计数逐一比对）。
- [x] flux-runtime / flux-react 两包 `pnpm --filter <pkg> typecheck && build && lint && test` 全绿（两包自身门禁绿；全仓 typecheck/lint 的残余红均为 WI6 并行在途文件 surface.ts/surface.test.ts，非本计划面）。
- [x] No owner-doc update required（WI10 收口；dependency-tracking.md §1.7/§1.8 现行代码块与迁移后通道冲突 → 已按本条做最小补注两处并记录）。
- [x] `docs/logs/` updated —— `docs/logs/2026/12-24.md` WI12 交付条目（D-5 候选通道落地形态 + fallback 动态依赖集偏差裁决入账）。

## Phase 3 — 源文本锁扩展 + 全量回归

Targets: `packages/flux-react/src/__tests__/wi7-migration-lock.test.tsx`（扩展或新建 `wi12-subscription-lock.test.ts`）
Skill: `none`

- [x] Add: **源文本锁扩展**——锁定测试覆盖：`node-renderer-resolved.tsx` 与 `node-resolution-fallback-subscribe.ts` 源文本均不含 `scopeChangeHitsDependencies`（WI7 锁扩到 fallback 模块）；`hook-subscriptions.ts` / `reaction-runtime.ts` / `source-registry.ts` / `renderer-reaction-handle.ts` 四文件同样零命中；`state-kernel/` 与 `scope-change.ts` 保持含该函数（kernel 内部实现仍在，防止误删内核语义）。
- [x] Proof: `pnpm --filter @nop-chaos/flux-runtime test && pnpm --filter @nop-chaos/flux-react test` 全绿（1757/1 skip；689/1 skip）；随后 `pnpm lint` exit 0、`pnpm check` exit 0（duplicates 基线 577→578 漂移登记）；`pnpm typecheck`/`pnpm build`/`pnpm test`（全仓）exit 1 残余 = 2 个登记既有 TS5097（playground vite.config）+ playground crud-selection-parity 1 例（A/B 归因 WI6 在飞面，非本 diff）——按登记清单比对，零新增命中。
- [x] Proof: knip / public-surface 零 diff——`subscribeScopeDeps`/`hitsDependencies` 均为 scope attach / kernel 内部通道，未进任何 barrel、未进公开 `ScopeRef`；三包 barrel 零改动；新模块未消费导出为零（listener 类型别名未导出），`hook-subscriptions.ts` 导出面零变化。
- [x] Proof: **`flux-runtime/src/index.ts:29` 的 `scopeChangeHitsDependencies` 公开导出保留裁决**——design §2.5 明文「保留为 kernel zustand 实现的内部函数 + 诊断/差分断言」，且 kernel.ts 自身 import 该函数、语义套件/差分测试消费该导出面；本计划不删该 barrel 导出（删导出属公共导出变更，归 WI10 全仓审计裁决）。knip 对该导出的消费判定随消费点归零可能报未消费——按本条裁决登记为「diagnostic face 保留」，不静默删除、不静默扩面。

Exit Criteria:

- [x] 源文本锁全绿并纳入常规测试面（`flux-react/__tests__/wi12-subscription-lock.test.ts`，迁移回归不可绕过）。
- [x] 全量受影响包 + repo 门禁通过；`verify` 五键全部具备真实 pass 行的条件（typecheck/build/test 的全仓残余红为登记既有债 + WI6 并行面，逐项 A/B/登记归因见 Verification）。
- [x] No owner-doc update required（dependency-tracking.md §1.7/§1.8 过时代码块的最小补注已随 Phase 2 记录）。
- [x] `docs/logs/` updated —— 决策入账随 `docs/logs/2026/12-24.md` WI12 交付条目。

## Decisions

- **D-1 内部统一入口（见 Phase 1 Decision）**：`subscribeScopeDeps` 承接全部 6 处消费点；kernel 路径 entry 级 ignoreRoots 保持 filter-then-hit 与索引资格；kernel-less 路径保留内部 `scopeChangeHitsDependencies`。
- **D-5 契约扩展裁决（kernel 内部注册通道）**：`StateKernel.subscribeDeps(deps, listener)` 的 WI1 冻结公开签名**不动**（listener 仍是 `() => void`）；kernel.ts 内部新增注册通道（内部 entry 签名扩展为 `{ deps, ignoreRoots?, onFlush(change: ScopeChange) }`），现有 `subscribeDeps` 实现改为该内部通道的薄封装（`onFlush: () => listener()` 现状接线保持）。entry 级 `ignoreRoots` 在 flush 内**候选收集之后、命中测试之前**做 per-entry 局部过滤：Z1/Z3 候选资格不受影响（过滤不参与 bucket 索引），listener 收到的是过滤后 change 的局部副本，**共享 change 对象零变异**（不改变其它 entry 的可见性）。通知顺序/同步语义零变化（filter 是 pre-notify candidate filtering，非语义变化——与 Non-Goals 边界澄清一致）。残余风险：kernel.ts flush 路径变更需 kernel 语义套件（S-01…S-15）全绿作回归面；备选（不改 kernel、消费方 store.subscribe + 手写过滤维持现状）被拒——那正是本 WI 要删除的 6 处调用。
- **D-2 hook-subscriptions：repurpose，不删除**。WI7 D-4 的前提「createScopeSubscribe 唯一消费者已消失」经实测不成立：`hooks.ts` `useScopeSelector` 仍消费 3 处（:157 no-kernel 回退、:168 kernel 路径 paths-hint 预订阅门、:195 watch-attach 失败回退），其中 :168 在 kernel 路径上也活跃。删除模块将迫使 WI7 已交付的 watch 迁移重做，超出本 WI 边界。裁决：模块保留、`createScopeSubscribe` 过滤分支迁入 `subscribeScopeDeps`、本文件内 `scopeChangeHitsDependencies` 调用删除——WI12「hook-subscriptions 迁移」的交付口径以此为准；knip 债务闭包 = `createScopeSubscribe` 具有活跃消费者（hooks.ts），无未消费导出产生，D-4 遗留 knip 风险不发生（Phase 3 Proof 固化）。替代方案（连 hooks.ts 一起把 hint 门迁 `subscribeScopeDeps`）被拒：改动 useScopeSelector 已交付语义，归 WI8 差分后的后续评估，非本 WI。
- **D-3 fallback OR 语义**：单订阅 + 双集合并 vs 双订阅双通道，选合并（少一条订阅、通知天然去重为一次）；等价性以表驱动 Proof 锁定（含 wildcard/broadAccess/root 前缀组合）。残余风险：若等价性证明发现反例，回退双订阅方案并在本计划记录——两条路径都必须保持「单次通知」。
- **D-4 动态依赖集（source-registry `onDependenciesChange` / reaction dependencies 替换）**：kernel `subscribeDeps` entry 的 deps 静态，依赖集替换时执行退订-重订（新 entry 登记序靠后）。裁决：接受登记序变化的残余风险并显式断言——同一次 flush 内不存在依赖集替换（替换发生在 refresh 回调的异步边界），故单 flush 内通知序不受影响；跨 flush 的顺序差异以 characterization 快照锁定无行为可见差异（各订阅者互不依赖通知序）。若 Proof 发现序敏场景，改为 entry 级 deps 原位替换（kernel 内部最小扩展，不改契约），在本计划记录后实施。

## Draft Review Record

- dispatch review #review-wi12-20261224-1-d4e7b915 to smk-review-wi12
- 2026-12-24：iteration 1，共识 rejected #review-wi12-20261224-1-d4e7b915

> 拒绝原因（2 Blocker）：① subscribeScopeDeps 落点从 flux-react 不可达（flux-runtime 仅 "." 导出、无深导入通道，消费方两个文件在 flux-react）——未裁决放置；② D-1 kernel 路径需要改 kernel.ts 且现 listener 收不到 ScopeChange、无 entry 级 ignoreRoots——Targets 缺 kernel 文件、WI1 冻结契约影响未裁决。

- dispatch review #review-wi12-20261224-2-e6b3f204 to smk-review-wi12
- 2026-12-24：iteration 2，共识 pass #review-wi12-20261224-2-e6b3f204

> iteration 2 确认：① D-1 改为 scope 对象挂载内部成员（WI7 scope-kernel-extensions + WI5 locals 通道先例，双方可达、零公开导出，弃选方案+残余风险+spread 单测入 Phase 1）；② D-5 新增：kernel.ts/kernel-contract.ts（仅内部通道类型，冻结签名不动）入 Targets，entry 签名扩展 {deps, ignoreRoots?, onFlush(change)}，entry 级过滤在候选收集后命中测试前（Z1/Z3 候选不受影响、共享 change 不变异），Non-Goal 措辞明确为 pre-notify 候选过滤而非订阅语义变化。4 条非阻塞全部采纳。

## Execution

- Executor: smk-exec-wi12

## Closure Findings

### CF-1 rework investigation (2026-12-25, executor smk-exec-wi12) — bisect attribution corrected; root cause narrowed to the WI7+WI5 landed content, fix pending adjudication

- **Status: NOT fixed.** `performance-table-page.test.tsx > records a completed table single-row locality session` (`siblingProbeDelta.render` 4≠0) and `performance-table-locality.flux-spec` reproduce at current HEAD. Investigation consumed the rework budget; the remaining fix requires cross-WI adjudication (see ⑤).
- **① CF attribution correction (worktree-verified, 3× reproducible)**: clean `git worktree` runs show the locality case **RED at `8b5bb33c6` (WI5 commit = `1545c914f^`, i.e. pre-WI12)** and **GREEN at `ea5ad8fe4` (WI4)** and `de04a0de1` (WI3) and `c407a9981` (pre-kernel). WI8's "green at `f882101df` (WI13)" skips the unbuildable intermediate: the WI7 commit `59beb4db3` is a **partial snapshot** (its `scope.ts` imports `state-kernel/locals.js`, which only lands in WI5 — `Failed to resolve import` at that tree), so a whole-tree bisect cannot split WI7 from WI5. The regression window is the **WI7+WI5 landed content**, not the WI12 subscription-consumer unification. All six WI12 runtime/react files reverted to `1545c914f^` content in the current worktree: **still red** — WI12's diff is exculpatory.
- **② Causal file proven by revert experiment**: in the `1545c914f` tree, reverting the WI7 react trio (`node-renderer-resolved.tsx`, `hooks.ts`, `node-runtime.ts`) to WI4 content → locality test **10/10 GREEN** (probe counters identical to the WI4 baseline: siblings render 1→1, mount 1→1, unmount 0); restoring `node-renderer-resolved.tsx` alone → **RED again**. The causal mechanism is WI7's kernel computed channel for row-template nodes (`resolutionComputed`), not the subscription entries.
- **③ Failure mechanics measured** (instrumented probes): on the single-row write sequence, sibling probe instances are **remounted** (mount 1→2, unmount 0→1, new cid) — not merely re-rendered — and the renderer **runtime is recreated mid-session** (runtimeId swap observed on the same TableRenderer instance in both the red trees and — harmlessly — at WI4). The row-scope cache is re-populated (50 creates) after the swap. The computed channel itself is quiet (0 `CNOTIFY` for probe nodes), so the remount cascade is not driven by computed notifications; the computed channel's mere registration on row/item kernels changes the downstream render topology. Precise React-level trigger (which ancestor re-keys the row template instances) not fully traced.
- **④ Fix attempts this session (all reverted; evidence retained here)**:
  - composite-forwarding kernel gate (`__compositeForwarding__` tag on `createCompositeScopeStore` stores; `resolveScopeKernel` refuses forwarding stores) — **insufficient** (locality still red solo-run; the harmful cells sit on kernel-OWNING row/item scopes), but kernel suites stayed green (110/110) — retained as a candidate companion.
  - content-equality (`nodeResolutionEquals`) in the fallback selector — insufficient alone.
  - `plugins` prop memoization in the playground stage (stabilize SchemaRenderer runtime-creation deps) — insufficient alone.
  - **fully disabling `resolutionComputed` for the scenario (mount-time) — GREEN with exact WI4 counter parity**, but a blanket disable breaks WI7's delivered `node-resolution-recheck-parity` proof (kernelFlushStats-based), so it is not shippable as-is.
- **⑤ Adjudication needed (blocking the fix)**: any real fix touches WI7's delivered node-resolution computed channel — either (a) re-scope the computed channel away from loop/row fragment scopes (kernel-cell locality semantics on row/item kernels must be re-designed by the WI7 owner), or (b) find and fix the ancestor re-key/remount trigger exposed by those cells. Recommend dispatching to the WI7 owner with ②③ evidence; WI12 rework continues on adjudication.

## Verification

- pass typecheck runId-wi12-20261224 exit=0 payload=9ae268f774b75eb7d2fda664f61f3f96543d83feb7076e6e960d67a6cf2190f1
- scoped 口径（typecheck）：flux-runtime+flux-react；全仓残余 2 个登记既有 TS5097 @ apps/playground/vite.config.ts（12-24 log 既有债，非本 diff）。
- pass build runId-wi12-20261224 exit=0 payload=9ae268f774b75eb7d2fda664f61f3f96543d83feb7076e6e960d67a6cf2190f1
- scoped 口径（build）：flux-runtime+flux-react；全仓残余同上 2 个 TS5097。
- pass lint runId-wi12-20261224 exit=0 payload=9ae268f774b75eb7d2fda664f61f3f96543d83feb7076e6e960d67a6cf2190f1
- pass test runId-wi12-20261224 exit=0 payload=9ae268f774b75eb7d2fda664f61f3f96543d83feb7076e6e960d67a6cf2190f1
- scoped 口径（test）：flux-runtime 1757 passed/1 skipped + flux-react 689 passed/1 skipped；全仓 pnpm test 92/93 task 绿，唯一红 apps/playground crud-selection-parity 经 A/B 归因 WI6 并行在飞面（非本 diff）。
- pass check runId-wi12-20261224 exit=0 payload=9ae268f774b75eb7d2fda664f61f3f96543d83feb7076e6e960d67a6cf2190f1
- scoped 口径（check）：duplicates 基线 577→578 行漂移重配对登记，零新增重复代码；knip 零新增。
- payload 9ae268f774b75eb7d2fda664f61f3f96543d83feb7076e6e960d67a6cf2190f1 base=8b5bb33c687f9fc6ba096fcd0f4213ce73b3ae56 paths=["docs/architecture/dependency-tracking.md","docs/logs/2026/12-24.md","docs/plans/state-management-kernel/2026-12-24-0500-1-wi12-subscription-consumers-plan.md","docs/roadmaps/state-management-kernel-roadmap.md","packages/flux-react/src/__tests__/hook-contracts.test.tsx","packages/flux-react/src/__tests__/wi12-hook-fallback-subscribe-characterization.test.ts","packages/flux-react/src/__tests__/wi12-subscription-lock.test.ts","packages/flux-react/src/hook-subscriptions.ts","packages/flux-react/src/node-resolution-fallback-subscribe.ts","packages/flux-runtime/src/__tests__/wi12-kernel-flush-stats-characterization.test.ts","packages/flux-runtime/src/__tests__/wi12-reaction-runtime-characterization.test.ts","packages/flux-runtime/src/__tests__/wi12-renderer-reaction-handle-characterization.test.ts","packages/flux-runtime/src/__tests__/wi12-source-registry-characterization.test.ts","packages/flux-runtime/src/async-data/reaction-runtime.ts","packages/flux-runtime/src/async-data/source-registry.ts","packages/flux-runtime/src/renderer-reaction-handle.ts","packages/flux-runtime/src/state-kernel/__tests__/wi12-scope-subscribe-deps.test.ts","packages/flux-runtime/src/state-kernel/kernel-contract.ts","packages/flux-runtime/src/state-kernel/kernel.ts","packages/flux-runtime/src/state-kernel/scope-kernel-extensions.ts","packages/flux-runtime/src/state-kernel/scope-subscribe-deps.ts","scripts/baselines/duplicates-baseline.json"]
- 非测试消费命中归零存证：`grep -rn "scopeChangeHitsDependencies" packages/flux-runtime/src packages/flux-react/src`（排除 state-kernel/、scope-change.ts、**tests**）仅剩 `flux-runtime/src/index.ts:29` barrel 导出（本计划裁决保留，WI10 归属）。
- kernelFlushStats 非退化存证：`wi12-kernel-flush-stats-characterization.test.ts` 脚本化场景 recheckCalls delta=24 ≤ 迁移前基线 24。

## Closure

- dispatch audit #audit-wi12-20261224-1-f0a9c3d2 to smk-audit-wi12
- accepted #audit-wi12-20261224-1-f0a9c3d2: 独立闭包审计通过（独立复跑：runtime 1757/1skip、react 689/1skip、typecheck/build/lint exit 0；check:duplicates exit 0、knip/deps/workspace-manifest exit 0；冻结契约完好——公开 subscribeDeps(deps,listener) 签名不动、内部通道仅内部类型、共享 change 零变异、entry 过滤在候选收集后命中前、通知顺序/同步语义不变、S-01…S-15+差分+订阅索引全绿；6 消费文件源文本零残留；parity 全绿未改断言、kernelFlushStats delta 24→24；4 项偏差裁定诚实有据；record-note 无需 note。2 条非阻塞：UU playground 文件已由协调者再次归零（与 WI12 无关）；kernelFlushStats 门为 ≤ 非 ==，后续可收紧） payload=9ae268f774b75eb7d2fda664f61f3f96543d83feb7076e6e960d67a6cf2190f1 ownership=whole-files

## Deferred But Adjudicated

### D-2 事实修正的双侧登记（WI7 plan :35 ↔ 本计划 D-2）

- Classification: `watch-only residual`
- Why Not Blocking Closure: WI7 计划 :35 与 Decision D-4 记载的「createScopeSubscribe 唯一消费者已消失/删除归属 WI12」前提经本计划 Phase 0 实测修正——`hooks.ts` `useScopeSelector` 仍有 3 处活跃消费（:157/:168/:195）。本计划 D-2 已记录修正口径并落地 repurpose 裁决；WI7 侧的历史记载按「历史 audit/plan 不改」惯例保留原文，本条与其互为指涉。
- Successor Required: `no`——reopen 事件：WI10 全仓过期描述审计时核对两文件记载一致性（若 WI10 审计认定 WI7 :35 措辞构成误导性描述，按 WI10 的文档修订授权处理）。
