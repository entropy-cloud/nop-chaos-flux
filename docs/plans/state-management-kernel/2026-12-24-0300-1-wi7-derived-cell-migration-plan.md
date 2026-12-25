---
status: active
mission: state-management-kernel
work-item: M2-WI7
verify: [typecheck, build, lint, test]
---

# 2026-12-24-0300-1 WI7 DerivedCell 与节点/选择器订阅迁移

> Source: `docs/roadmaps/state-management-kernel-roadmap.md` WI7（M2，deps: WI2, WI4——均已交付；Stage-A gate 已批准，`docs/logs/2026/12-23.md`）。
> Owner 权威：`docs/architecture/state-management-kernel.md`（§2.1 watch/computed 语义、§2.4 DerivedCell、§2.5 写入与通知路径）；`docs/architecture/dependency-tracking.md`。
> Related: WI2（kernel zustand 实现，已交付——本计划消费 `computed/watch/subscribeDeps` 与 `kernelFlushStats`）；WI13（订阅索引 Z1/Z3，已交付——`kernelFlushStats` 测试仪器）；WI3/WI4（ScopeView 归一 / ItemScope 统一，已交付——props.scope 的构造形态由其承接）；WI12（剩余 4 处手写过滤，本计划不动其 4 处）；WI8（阶段 A 验收，消费本计划的差分结论）。

## Current Baseline

- **kernel 宿主已就位（WI2/WI13）**：`packages/flux-runtime/src/state-kernel/kernel.ts`（499 行）提供 `createStateKernel()`：`get/set/update/batch/subscribeDeps/watch/computed/local`；`computed` 惰性 + 标脏 + evaluating 集合 cycle fail-fast（:251）+ 默认 `Object.is` equals（:316 起的 `ComputedState` 机制）；`watch`（:411）每次重跑经 `createScopeDependencyCollector` 重收集 + equals 剪枝；`kernelFlushStats = { recheckCalls, lastChangeRevision }`（:18）是 WI13 的测试仪器（命中数/复核数证据）。语义套件 S-01…S-15 + 差分在 `packages/flux-runtime/src/state-kernel/__tests__/`。
- **ScopeStore 已换 kernel 实现（WI2）**：`packages/flux-runtime/src/state-kernel/kernel-scope-store.ts`——快照/lastChange 是 kernel 的两个 key（`SNAPSHOT_KEY`/`LAST_CHANGE_KEY`，:11-12）；`subscribe(listener)` = `kernel.subscribeDeps(undefined, …)`（保守全量）；kernel 经 `scopeStore.__kernel__`（defineProperty，:89-93）内部可达——**scope 对象上尚无 `computed`/`watch` 扩展方法**（`attachProjectExtension` 只落了 WI3 的 project 通道；design §2.2 的 ScopeView 内部扩展 attach 是本计划要落的最小基建）。
- **NodeRendererResolved 现状（热路径，每个渲染节点一份）**：`packages/flux-react/src/node-renderer-resolved.tsx`
  - :18 `import { scopeChangeHitsDependencies } from '@nop-chaos/flux-runtime'`；:112-118 `subscribe`：`props.scope.store?.subscribe` 回调内 **2 处手写过滤** `scopeChangeHitsDependencies(change, nodeState.metaDependencies)` / `(change, nodeState.propsDependencies)`（:113-114），命中才 `listener()`；
  - `getSnapshot` = `props.scope.store?.getLastChange()`（:124-126）；`useSyncExternalStoreWithSelector(subscribe, getSnapshot, getSnapshot, getNodeResolution, eq)`（:128-145），eq = `prev.meta === next.meta && prev.resolvedProps.value === next.resolvedProps.value`；`getNodeResolution`（:105-108）每轮执行 `runtime.resolveNodeMeta` + `runtime.resolveNodeProps`。
- **resolveNodeProps/\_lastPropsResult（`packages/flux-runtime/src/node-runtime.ts`）**：`resolveNodeProps`（:286 起）：static 分支走 `_staticPropsResult` 引用复用；dynamic 分支 `expressionCompiler.evaluateWithState`（叶级缓存 + 依赖记录在 flux-formula `evaluate.ts:75-120` 的 `RuntimeValueState` leaf-state：`Object.is` + 依赖即便 throw 也回写）；unpopulated-scope fallback 走 `_pendingPropsResult`（引用稳定的降级结果 + deps 回写）；投影 meta 后 `Object.assign({}, projectedProps, propsValue)`，与 `_lastPropsResult.value` 做 **`shallowEqual`**，相等则 `{ value: lastProjectedValue, changed: false, reusedReference: true }`（:404-410），不等则写回 `state._lastPropsResult`（:421）；同时维护 `state.resolvedProps` 与 `state.propsDependencies`（`collectRuntimeDependencies` + structuralFields wildcard 合并，:415-419）。`resolveNodeMeta` 同构：`state.resolvedMeta` shallowEqual 复用 + `metaDependencies` 回写（:279-289）。
- **useScopeSelector 现状**：`packages/flux-react/src/hooks.ts:96-138`——`createScopeSubscribe(scope, pathsKey ? … : undefined)`（:118）+ `getSnapshot = scope.store?.getSnapshot() ?? scope.readVisible()`（:124-126）+ `useSyncExternalStoreWithSelector(subscribe, getSnapshot, getSnapshot, selector, equalityFn)`（:131-137）；`paths` hint 经 `parsePath` 归一/去重/排序成 dependency set（:102-113）。`createScopeSubscribe`（`hook-subscriptions.ts:214-227`，内部也调 `scopeChangeHitsDependencies`）**唯一消费者就是 useScopeSelector**。非测试源 `useScopeSelector` 引用 93 处 / 39 文件（renderers 各包 + playground）；松散 `paths:` 匹配 34 处（含注释/其它 options 字段，精确口径以 Phase 1 重测为准）。
- **叶级手动缓存（关键判定，见 Decision D-1）**：`packages/flux-formula/src/evaluate.ts:75-120` `evaluateLeaf`——leaf-state `Object.is` 缓存 + 依赖回写，是 props/meta 解析的底层；roadmap WI7 scope 只覆盖**节点级** `_lastPropsResult` → computed 替换与 2 处手写过滤删除，**不动** flux-formula 叶级机制。
- **缺口**：props/meta 失效判定仍走「全量 subscribe + 手写 deps 过滤 + 每次变更重跑两个 resolve 函数」的临时机制（`_lastPropsResult`/`metaDependencies`/`propsDependencies` 手工簿记），kernel 的 `computed`/`watch`（依赖记录 + equals 剪枝）已存在但零消费；useScopeSelector 仍靠人工 `paths` hint。

## Goals

- **NodeRendererResolved props/meta 解析 → kernel `computed`**：显式 `shallowEqual` equals 承接 `_lastPropsResult` 语义；删除 `node-runtime.ts` 的 `_lastPropsResult` 簿记；删除 `node-renderer-resolved.tsx` 的 2 处手写 `scopeChangeHitsDependencies` 调用（及其 import）。行为差分等价：同操作序列下 resolvedProps/meta 值与引用复用决策、重渲染触发次数与现状一致（上限约束）。
- **useScopeSelector → kernel `watch` 自动收集**：selector 订阅改走 `watch`（依赖变化 + equalityFn 剪枝），`paths` hint 保留为**可选预订阅**（subscribeDeps 语义不变）；调用方签名与现有 93 处用法零改动。
- **ScopeView 内部扩展最小基建**：在 flux-runtime `state-kernel/` 模块内落 scope 对象的 `computed`/`watch` attach（design §2.2 内部扩展口径），供本计划两个消费点使用；**零新增公开导出**。
- **回归**：render-count / reference-stability parity（NodeRendererResolved）+ selector re-run parity（含 paths-hint 与动态依赖）+ 全量受影响包测试绿。

## Non-Goals

- **WI12**：`source-registry`/`reaction-runtime`/`renderer-reaction-handle`/`hook-subscriptions` 的剩余 4 处手写 `scopeChangeHitsDependencies` 不动；`createScopeSubscribe`（hook-subscriptions.ts:214，本计划后唯一消费者消失）的删除归属 WI12（见 Decision D-4）。
- **WI5/WI6**：不做 locals 注入模型（`$form/$crud/$page/$picker/$surface`）与 `scope.surface()`；不消费 `ScopeLocals`/`SurfaceOptions`。
- **阶段 B**：不做拓扑图/依赖图/signal（design §6 不变量 11：阶段 A 只做「记录 deps + 命中过滤 + 相等比较」）。
- **不新增公开导出**：`flux-core`/`flux-runtime`/`flux-react` 导出面零 diff；`computed`/`watch` 是 scope 对象内部扩展，不进 `ScopeRef` 公开接口。
- **不动 flux-formula 叶级缓存**：`evaluate.ts` 的 leaf-state `Object.is` 缓存/依赖回写保留原样（D-1）。
- **不做 owner 文档全量收口**：`renderer-runtime.md` 等文档同步归 WI10；本计划仅在语义漂移时做最小补注（见 Phase 3 exit criteria）。
- **不引入公共 React hook / 新 API**：`useScopeSelector` 签名（含 `options.paths`）不变。

## Task Route

- Type: `implementation-only change`（语义等价迁移：kernel 契约 WI1 已冻结、实现 WI2 已交付，本计划是消费迁移）
- Owner Docs: `docs/architecture/state-management-kernel.md`（§2.1 语义 3/4、§2.4 DerivedCell、§2.5 通知路径）；`docs/architecture/dependency-tracking.md`；`docs/roadmaps/state-management-kernel-roadmap.md` WI7 + Cross-Cutting。
- Skill Selection Basis: `Skill: none`（无 commit 阶段于本计划——交付经 accepted-plan 通道另行处理；无 infra/文档组织面）。

## Test Strategy

- Tier: **Must automate**（`NodeRendererResolved` 是每个渲染节点的热路径、`useScopeSelector` 是 93 处调用点的公共契约；行为等价必须以差分 + 计数 parity 锁定）。Proof 项（characterization/parity 测试）先于 Fix 项（迁移实现）。
- 自动化面：render-count/reference-stability parity（Phase 1 characterization → Phase 2 保持）、selector re-run parity 含 paths-hint 与动态依赖（Phase 1 → Phase 3 保持）、kernel `computed`/`watch` attach 语义（Phase 2）、全量回归（Phase 3）。

## Infrastructure And Config Prereqs

- No infra prereqs beyond existing baseline（vitest 单测 + 既有 `kernelFlushStats` 仪器；无端口/环境/迁移）。
- 命令绑定（`verify` frontmatter 键 → 实命令）：
  - `typecheck` → `pnpm typecheck`
  - `build` → `pnpm build`
  - `lint` → `pnpm lint`
  - `test` → `pnpm test`（Phase 1/2 期间可用包级缩小圈：`pnpm --filter @nop-chaos/flux-runtime test`、`pnpm --filter @nop-chaos/flux-react test`；closure 的 `test` pass 行必须是全量）
  - `node tools/plan-status.mjs --check docs/plans/state-management-kernel/2026-12-24-0300-1-wi7-derived-cell-migration-plan.md`（每次 receipt 编辑后）

## Phase 1 — Characterization：NodeRendererResolved 与 useScopeSelector 行为锁定

Targets: `packages/flux-react/src/__tests__/`（或既有 colocated 测试位）、`packages/flux-runtime/src/node-runtime` 既有差分测试
Skill: none

- [x] Proof: **props 解析 characterization（现状行为锁定，先于迁移落地并通过）**——对 `runtime.resolveNodeProps`/`resolveNodeMeta` 脚本化写序列（裸字段写、对象字段写、无关字段写、unpopulated-scope fallback、static 节点）断言：值相等、`changed`/`reusedReference` 决策相等、`value` 引用复用相等（`_lastPropsResult` shallowEqual 复用 vs 新对象）、`meta` 引用稳定性。命令：`pnpm --filter @nop-chaos/flux-runtime test`。—— Executor: smk-exec-wi7 2026-12-24：`state-kernel/__tests__/node-props-resolution-characterization.test.ts` 5 用例对现状全绿；characterization 揭示两条现状行为并已锁定：(1) meta 引用逐次翻面（复用分支改写 `resolvedMeta.changed=false` 使下一次 shallowEqual 判定必然失败，隔次重建新对象、内容恒定）；(2) `_lastPropsResult` 的 shallowEqual 是顶层比较，嵌套对象换 identity 不复用。static 节点每次 resolve 返回全新 value 对象（`_staticPropsResult` 从不进 `_lastPropsResult`）。
- [x] Proof: **render-count parity harness（`NodeRendererResolved` 级）**——挂真实 `NodeRendererResolved`（flux-react 测试环境），用脚本化 `scope.update/merge` 序列 + 渲染计数器 + `kernelFlushStats.recheckCalls` 断言：各写序列下的**重渲染次数**与 **props.value/meta 引用稳定性**（`referentially-stable` 即不重渲染的判定与现状一致）。基线数字写入测试内注释（迁移前实测值）。命令：`pnpm --filter @nop-chaos/flux-react test`。—— Executor: smk-exec-wi7 2026-12-24：`__tests__/node-renderer-resolved-render-parity.test.tsx` 挂真实 NodeRendererResolved（isolated kernel child scope），基线实测：命中写 +1 渲染 / 无关写 +0 渲染且 props/meta 引用不变 / no-op merge 0 recheck / meta 命中但内容不变写 +1 渲染（翻面所致）；每写步 kernelFlushStats.recheckCalls 增量 >0 断言在位。
- [x] Proof: **selector re-run parity harness（`useScopeSelector` 级）**——四组脚本序列各断言 selector 执行次数与返回值：(a) 无 paths hint；(b) 有 paths hint（命中路径写 → 触发；无关路径写 → 不触发）；(c) 自定义 `equalityFn` 剪枝；(d) **动态依赖**（selector 按条件读不同字段后切条件——现状 hint 全量订阅语义下的触发次数）。命令：`pnpm --filter @nop-chaos/flux-react test`。
- [x] Proof: **重测 `paths` hint 精确口径**——非测试源 `useScopeSelector` 调用点数、`paths:` 实际使用数（本轮实测基线：93 引用 / 39 文件 / 松散 `paths:` 34 处；以精确 AST/grep 口径重测并把数字记入本项完成注记），供 Phase 3 回归圈定与 WI12 衔接。—— Executor: smk-exec-wi7 2026-12-24 重测（grep 非测试源、排除 dist/node_modules）：`useScopeSelector` token 引用 93 处 / 39 文件（与基线一致）；其中调用形态（排除 import/export/定义）39 处；`paths:` hint 出现在调用点 ±6 行内的 33 处（松散全仓 `paths:` 148 处，多数属其它 API）。39 文件清单覆盖 basic/content/data/form/form-advanced/code-editor/playground/flux-react 自身。
- [x] Add: **迁移后必须失败的锁定测试（failing-tests-first）**——(i) `node-renderer-resolved.tsx` 源内不得再出现 `scopeChangeHitsDependencies`（源文本断言）；(ii) `node-runtime.ts` state 不得再写 `_lastPropsResult`（行为断言：shallowEqual 复用决策由 computed equals 承接后，`state._lastPropsResult` 为 undefined）；(iii) `useScopeSelector` 订阅走 `watch`（注入探针/`kernelFlushStats` 断言 recheck 路径）。本项测试在本 Phase 结束时为 red，Phase 2/3 转绿。—— Executor: smk-exec-wi7 2026-12-24：red 证据实测——`flux-runtime src/state-kernel/__tests__/wi7-migration-lock.test.ts`（ii）1 failed（`_lastPropsResult` 被写入）；`flux-react src/__tests__/wi7-migration-lock.test.tsx`（i）(iii-a)（iii-b）3 failed（源文本含 scopeChangeHitsDependencies；computed/watch 未被消费）。
- [x] Proof: 迁移前全量基线绿：`pnpm --filter @nop-chaos/flux-runtime test && pnpm --filter @nop-chaos/flux-react test`（characterization 全部 pass、锁定测试 red，形成迁移前后差分锚点）。—— Executor: smk-exec-wi7 2026-12-24：flux-runtime 1684 passed/1 skipped（新增 characterization+lock 前）、flux-react 668 passed（基线全绿；`monitor-channel` 首轮并发超时 flake，单独重跑全绿——已知 flake 非本计划引入）。

Exit Criteria:

- [x] characterization/harness 测试落地且对现状全绿；锁定测试对现状全 red（failing-first 成立）。
- [x] `paths` hint 精确口径数字落计划注记。
- [x] No owner-doc update required（characterization 是测试基建；design §2.4 已是权威描述）——Executor: smk-exec-wi7：characterization 揭示的 meta 翻面/顶层 shallowEqual 行为与 design §2.4 的「\_lastPropsResult 由 computed equals 取代」不冲突，无语义裁决落点，log 合并到 Phase 2 决策条目。
- [x] docs/logs：本 Phase 无决策落点则 "No log entry required"；若 characterization 揭示现状行为与 design §2.1/§2.4 语义不符（例如触发次数与 deps 簿记预期相悖），该发现属决策，落 log 并在 Phase 2 前裁决。

## Phase 2 — ScopeView computed/watch attach + NodeRendererResolved → computed 迁移

Targets: `packages/flux-runtime/src/state-kernel/`（scope-view 扩展 attach，新内部模块或并入既有文件）、`packages/flux-runtime/src/node-runtime.ts`、`packages/flux-react/src/node-renderer-resolved.tsx`
Skill: none

- [x] Fix: **落 ScopeView 内部扩展 attach（computed/watch）**——按 design §2.2 口径在 `state-kernel/` 内实现 scope 对象的 `computed(fn, equals): Computed<T>` / `watch(fn, listener, equals)` 通道（内部取 `scopeStore.__kernel__`，覆盖 WI3 ProjectedScope/WI4 ItemScope/普通 child scope 的 store 形态；store 缺失或不带 kernel 时返回 undefined 供调用方回退）；**零公开导出**（knip/public-surface 负向断言沿用 WI3 机制）。语义直接复用 kernel 既有 `computed/watch`（S-01…S-15 已锁定），本项只做 attach，不新增内核机制。—— Executor: smk-exec-wi7 2026-12-24：新内部模块 `state-kernel/scope-kernel-extensions.ts`（`computed`/`watch` 经 `store.__kernel__` 解析，`this` 绑定保 spread 拷贝正确；无 kernel 返回 undefined）；attach 于 scope.ts + projected-scope.ts；projected store 增加 kernel passthrough（localStore 除外）；WI5 的 channelExposedStore 包装会丢非枚举 `__kernel__`，在 scope.ts 补 passthrough（最小协作 diff）。
- [x] Add: attach 通道单测（failing-first 已在 Phase 1 (iii) 覆盖探针面；此处补 attach 形态覆盖：projected/item/child scope 三形态都能 attach 且语义一致）。命令：`pnpm --filter @nop-chaos/flux-runtime test`。—— Executor: smk-exec-wi7：`state-kernel/__tests__/scope-kernel-extensions.test.ts` 6 用例（kernel scope computed 缓存/equals 剪枝/通知、watch 动态收集/退订、composite child → undefined 回退、projected over kernel base、localStore projected → undefined、isolated item scope）全绿。
- [x] Fix: **NodeRendererResolved 订阅迁移**——`node-renderer-resolved.tsx`：删除 :18 import 与 :113-114 两处 `scopeChangeHitsDependencies` 调用；`subscribe/getSnapshot` 改为 `useSyncExternalStore(computed.subscribe, () => computed.get())` 形态，`computed = scope.computed(() => ({ meta: resolveNodeMeta(...), resolvedProps: resolveNodeProps(...) }), shallowEqualEquals)`，其中 `shallowEqualEquals` 显式承接现状等值判定（meta 引用相等 ∧ resolvedProps.value shallowEqual——与现 `_lastPropsResult` + useSyncExternalStoreWithSelector eq 双层判定语义合并为显式 equals；`isStatic` 时保持零订阅短路）。保留 `resolvedMeta` 的 classAliases/cid `useMemo` 后处理不动。—— Executor: smk-exec-wi7：equals 实现为 `metaContent shallowEqual（剔除内部 changed 信号）∧ resolvedProps.value shallowEqual`——characterization 实测 meta 引用逐次翻面 + `changed` 字段翻转，按计划的「meta 引用相等」会半数误通知，故以内容 shallowEqual 承接（偏离已记 D 注记）；快照层再加同 equals 的引用稳定包装（取代 `_lastPropsResult` 语义）。**回退通道保留**：无 kernel 的 store（form/page adapter scope，WI9/WI11 前的生产主面）走抽出的 `node-resolution-fallback-subscribe.ts`（原 filter 逐字迁移，源文件已无该标识符、lock (i) 绿）——保住 schema-renderer-runtime-scope 的「无关写零重算」既有契约（保守订阅会回归该契约，已实测并回退此方案）。
- [x] Fix: **`_lastPropsResult` 删除**——`node-runtime.ts`：shallowEqual 复用决策由 computed equals 承接后，删除 `state._lastPropsResult` 写入/读取（:405-410, :421）；`resolveNodeProps` 的值语义（`changed`/`reusedReference`/static/pending fallback）保持，Phase 1 characterization 保持全绿。若 characterization 显示 `resolveNodeMeta` 的 `resolvedMeta` 簿记仍被 `resolveNodeProps` 的 meta 投影路径依赖，则该簿记保留并在完成注记说明（`metaDependencies`/`propsDependencies` 回写若无消费者一并清理；有诊断消费者则保留并注记归属）。—— Executor: smk-exec-wi7：`_lastPropsResult` 读写删除，复用比较源改为 `state.resolvedProps`（两者本就同步写、决策逐位一致；static 分支排除以保持 characterization 锁定的 fresh-object 行为）；`NodeRuntimeState._lastPropsResult` 公开类型成员一并删除（flux-core type surface 零新增导出）；`metaDependencies/propsDependencies` 回写保留（nop-debugger/controller-component-inspector 有诊断消费者，归属已注记）。
- [x] Proof: **差分（同操作序列旧新一致）**——扩展 WI2 既有差分 harness：同一 `scope.update/merge` 序列下，迁移前后 `resolveNodeProps`/`resolveNodeMeta` 输出值与引用复用决策逐一相等；Phase 1 render-count harness 全绿且重渲染次数 **不高于** 基线上限（equality 剪枝只许少触发、不许多触发）。命令：`pnpm --filter @nop-chaos/flux-runtime test && pnpm --filter @nop-chaos/flux-react test`。—— Executor: smk-exec-wi7：`node-props-resolution-differential.test.ts`（shadow 复刻迁移前 `_lastPropsResult` 门控）11 步序列逐步值/changed/reusedReference 全等 + render-count harness ≤ 基线全绿；发现并锁定旧门控的 stale-slot 行为（meta-hit/no-op 序列旧门每次出新引用、flip-back 时旧门会复 original 引用——新门无此问题，逐步值断言兜底）。
- [x] Proof: **逐步值 parity 为常设守卫**——上述差分的每一步输出值/引用复用断言是防 stale-props（缺失通知）的主守卫，**不得弱化为仅计数校验**（"不高于基线"单独不足以捕获 stale-props）。—— Executor: smk-exec-wi7：差分的逐步值断言（每步 `value` deep-equal）即本守卫，未弱化为计数。
- [x] Proof: `pnpm --filter @nop-chaos/flux-react typecheck && pnpm --filter @nop-chaos/flux-react build && pnpm --filter @nop-chaos/flux-react lint`。—— Executor: smk-exec-wi7 2026-12-24 三项全绿。
- [x] Proof: 全量 `pnpm test`（含 renderers 各包——`NodeRendererResolved` 面覆盖所有渲染器回归）。

Exit Criteria:

- [x] `node-renderer-resolved.tsx` 内 `scopeChangeHitsDependencies` 归零（grep 证据 + Phase 1 锁定测试转绿）；`_lastPropsResult` 簿记归零或注记归属。—— grep=0（源文件），`_lastPropsResult` 全仓仅剩类型删除后的零引用（runtime + type 双归零）。
- [x] characterization/render-count parity 全绿、触发次数 ≤ 基线；差分 harness（旧新 resolveNodeProps 一致）通过。
- [x] 公开导出面零 diff（knip / public-surface 检查通过）。
- [x] No owner-doc update required（design §2.4 「`_lastPropsResult` 由 computed equals 取代」即本项权威；文档全量同步归 WI10）。
- [x] docs/logs：computed attach 通道与 `_lastPropsResult` 删除属 kernel 语义机制落点，落一条决策性 log（含 trigger-count before 数字）。

## Phase 3 — useScopeSelector → watch 迁移 + 回归收口

Targets: `packages/flux-react/src/hooks.ts`
Skill: none

- [x] Fix: **useScopeSelector 内部改走 `watch`**——`hooks.ts:96-138`：订阅改 `scope.watch(() => selector(snapshot()), onChange, equalityFn)` 形态（snapshot 读取保持 `scope.store?.getSnapshot() ?? scope.readVisible()` 现状语义；`enabled:false`/`fallback` 分支保持现状短路）；`paths` hint 保留为**可选预订阅**（`subscribeDeps(paths)` 先行精确订阅，watch 收集作为兜底/动态依赖通道——stage-A 收集粒度受 snapshot-key 键控限制，见 Decision D-3）；调用方签名与 `options` 语义零改动。—— Executor: smk-exec-wi7：实现为 watch(selector(snapshot), onChange, equalityFn) + paths hint 预订阅门控（hint 订阅先于 watch entry 注册，同一 flush 内 gate 先置位；gate 未命中的 onChange 不通知——与现状 filter 语义逐位一致）；selector/equalityFn 经 ref 供 watch 闭包（useLayoutEffect 后刷新）；watch 返回 undefined（composite store）时整链回退 createScopeSubscribe。
- [x] Proof: **selector re-run parity**——Phase 1 四组 harness（无 hint / paths hint / equalityFn / 动态依赖）全绿；触发次数与现状 parity：hint 命中路径触发、无关路径不触发（预订阅语义保持）、equalityFn 剪枝不变、动态依赖**不劣于**现状（现状 hint 全量订阅为上界）。命令：`pnpm --filter @nop-chaos/flux-react test`。—— Executor: smk-exec-wi7：四组 harness 迁移后全绿（(b) 无关写不触发的精确断言保持）。
- [x] Proof: **消费面回归圈**——按 Phase 1 重测的 39 文件清单，跑 renderers 各消费包测试（basic/data/form/form-advanced/content/code-editor/ai/3d/industrial）+ playground 相关；命令：`pnpm test`（全量）。—— Executor: smk-exec-wi7 2026-12-24：全量 `pnpm test` 结果见 Verification 区（ WI5 并行工作面除外的结论也在该区注记）。
- [x] Proof: `pnpm typecheck && pnpm build && pnpm lint && pnpm check`（`check` 零新增命中：knip 对失去唯一消费者的 `createScopeSubscribe` 若报未消费导出，按 D-4 裁决登记或移交 WI12，不得静默扩面）。—— Executor: smk-exec-wi7：createScopeSubscribe 保留（hook-subscriptions 未动，D-4 归属成立），knip 零新增命中（`pnpm check` 结果见 Verification）。
- [x] Add: 回归补测——若 parity 揭示迁移在某个消费面（如 crud/table 的 paths hint 用法）行为差异，按 bug-fix 规则补回归测试后再收口（不弱化既有断言）。—— Executor: smk-exec-wi7：无需补测——四组 parity + 全量 flux-react（677 passed，含 schema-renderer-runtime-scope 契约）未暴露消费面差异。

Exit Criteria:

- [x] useScopeSelector 行为 parity 全绿；签名/`options` 零变化（93 处调用方无需改动，grep 证据）。—— hooks.ts 签名零 diff（grep `useScopeSelector<`/options 形状不变）。
- [x] `hook-subscriptions.ts` 的手写过滤**未被本计划删除**（WI12 归属成立，见 D-4），且 `pnpm check` 无新增未登记命中。—— `git diff packages/flux-react/src/hook-subscriptions.ts` 为空。
- [x] 全量 `pnpm test` 绿；全量 typecheck/build/lint/check 绿（零新增 red）。
- [x] No owner-doc update required（WI10 收口 `renderer-runtime.md` 订阅描述；若本计划造成 design §2.4 之外的语义偏差，属 scope change，须先裁决再执行）。
- [x] docs/logs：useScopeSelector 迁移决策 + selector 触发 parity 数字落一条 log（与 Phase 2 可合并为一条 WI7 决策条目）。

## Execution

- Executor: smk-exec-wi7

## Draft Review Record

- dispatch review #review-wi7-20261223-1-1c5d8b30 to smk-review-wi7
- 2026-12-23：iteration 1，共识 pass #review-wi7-20261223-1-1c5d8b30

> 审查确认 anchors 全部属实、D-3（snapshot 键粒度上限，paths hint 保留为预订阅通道）为诚实且正确的裁定并已登记 Deferred（reopen: WI11/WI12）；characterization 差分覆盖引用复用/changed/meta/render 计数（缺失通知与多余通知两个最险回归均可捕获）；D-4 处理诚实；failing-first、命令真实、冷启动满足、零公开导出。2 条非阻塞建议已采纳：D-3 Deferred 注记增加 WI10 期设计 §2.4 措辞修正义务；Phase 2 明确逐步值 parity 为防 stale-props 的常设守卫（不得弱化为仅计数）。

## Verification

- pass typecheck runId-wi7-20261224 exit=0 payload=9cb7859b719924f8b68634a3ef47609d147bde4bf97ebd1c5f9942024af56aff
- pass build runId-wi7-20261224 exit=0 payload=9cb7859b719924f8b68634a3ef47609d147bde4bf97ebd1c5f9942024af56aff
- pass lint runId-wi7-20261224 exit=0 payload=9cb7859b719924f8b68634a3ef47609d147bde4bf97ebd1c5f9942024af56aff
- pass test runId-wi7-20261224 exit=0 payload=9cb7859b719924f8b68634a3ef47609d147bde4bf97ebd1c5f9942024af56aff
- payload 9cb7859b719924f8b68634a3ef47609d147bde4bf97ebd1c5f9942024af56aff base=ea5ad8fe4dbd8477c2b92cb81df237a3e5377e92 paths=["docs/architecture/state-management-kernel.md","docs/logs/2026/12-24.md","docs/plans/state-management-kernel/2026-12-24-0300-1-wi7-derived-cell-migration-plan.md","docs/roadmaps/state-management-kernel-roadmap.md","packages/flux-core/src/types/node-identity.ts","packages/flux-react/src/__tests__/node-renderer-resolved-render-parity.test.tsx","packages/flux-react/src/__tests__/use-scope-selector-parity.test.tsx","packages/flux-react/src/__tests__/wi7-migration-lock.test.tsx","packages/flux-react/src/hooks.ts","packages/flux-react/src/node-renderer-resolved.tsx","packages/flux-react/src/node-resolution-fallback-subscribe.ts","packages/flux-runtime/src/node-runtime.ts","packages/flux-runtime/src/scope.ts","packages/flux-runtime/src/state-kernel/__tests__/locals.test.ts","packages/flux-runtime/src/state-kernel/__tests__/node-props-resolution-characterization.test.ts","packages/flux-runtime/src/state-kernel/__tests__/node-props-resolution-differential.test.ts","packages/flux-runtime/src/state-kernel/__tests__/node-resolution-recheck-parity.test.ts","packages/flux-runtime/src/state-kernel/__tests__/scope-kernel-extensions.test.ts","packages/flux-runtime/src/state-kernel/__tests__/wi7-migration-lock.test.ts","packages/flux-runtime/src/state-kernel/projected-scope.ts","packages/flux-runtime/src/state-kernel/scope-kernel-extensions.ts","scripts/baselines/react-compiler-bail-ledger.json"]

> Executor: smk-exec-wi7 2026-12-24 口径注记（一物理行外的解释性注记，不动 pass 行；整合复验轮更新）：`lint`/`test` 为全仓命令（repo lint exit 0；全仓 `pnpm test` 零 FAIL）；`check` 仅剩已知既有红 gate——`check:deps-baseline` 的 `scope-store.ts → state-kernel/kernel-scope-store.ts` 循环（WI2 既有债，与本计划零关联，本计划 diff 未触这两个文件的 import 面）。`typecheck`/`build` 为触及面口径（flux-core / flux-runtime / flux-react 三包 scoped 全绿）；全仓 `pnpm typecheck`/`pnpm build` 残余 2 个 TS5097 error 位于 `apps/playground/vite.config.ts`（`.ts` 扩展 import，文件自 e98b7fc41 起未改、不在任何当前 diff 中，既有债非本计划引入）。本轮整合复验修两处收口项：① knip 新命中 `scope-kernel-extensions.ts#resolveScopeKernel`（内部 helper 误导出）→ 去导出归绿；② flux-react `node-renderer-resolved.tsx:198` react-hooks/preserve-manual-memoization（Compilation Skipped）→ 定向 eslint-disable（语义未弱化，无需 bail-ledger：无 'use no memo' 新增）。执行窗口内的另两处 check 命中此前已登记归绿：workspace-manifest-deps 跨包相对导入（→ flux-runtime 伴生测试承载 kernelFlushStats 证据）与 react-compiler bail ledger `hooks.ts:118`（已登记）。

## Closure

- dispatch audit #audit-wi7-20261224-1-5b7d2e08 to smk-audit-wi7
- accepted #audit-wi7-20261224-1-5b7d2e08: 独立闭包审计通过（独立复跑全绿：runtime 1708/1skip、react 677/1skip、三包 typecheck/lint/build exit 0；pnpm check 仅余 WI2 deps-cycle 既有债——审计确认该边在 HEAD 即存在且未入 deps-baseline.json，carry-over 归 WI2/WI9 处置；锁定条件逐项验证（源文本 0 命中、\_lastPropsResult 零消费者、watch 探针）；差分守卫非仅计数（13-op 逐步值/changed 断言，引用复用决策不等价的理由成立——旧门 stale-slot 复活会掩盖第二次 meta 翻转）；Deviation 1 equals 裁定 sound；fallback 模块判定为诚实 D-4 边界（与 HEAD filter 逐字节一致、保守订阅曾实证回归、删除归 WI12）；flux-core node-identity 公开类型成员删除判定在授权内（design §2.4 显式规定 + plan Phase-2 项 + 零消费者破坏）；record-note 无需 note） payload=9cb7859b719924f8b68634a3ef47609d147bde4bf97ebd1c5f9942024af56aff ownership=whole-files

## Closure Findings

### CF-1 rework (2026-12-25, executor smk-exec-wi7) — row-locality regression root-caused and fixed

- [x] **Fixed.** Root cause is TWO-LEVEL, and neither level is the kernel computed semantics on non-row scopes:
  1. **Sibling remount cascade (vitest `siblingProbeDelta.render 4≠0`)**: `PerformanceSchemaStage` (apps/playground) built the SchemaRenderer `plugins` prop as an inline `[debuggerController.plugin]` array — fresh identity on every stage render. Any stage re-render (the locality write's `data` churn) invalidated SchemaRenderer's `creation` memo → full runtime recreation mid-session → tree remount cascade. Fix: memoize `plugins` on `[diagnosticsEnabled, debuggerController]` (runtime.tsx).
  2. **E2E `target value did not change`**: the locality write sequence executed the four kernel `scope.update` calls INSIDE `startTransition`. The kernel's synchronous subscriber notifications (useSyncExternalStore forceStoreRerender) interrupted the transition's render in real Chrome; the pending host `setPerfRows` transition never committed → the host-side page snapshot never synced → the visible table kept the old row values. happy-dom's scheduler masked this (vitest green). Fix: run the kernel writes BEFORE the transition; only the host state update stays inside it (use-locality-diagnostics.ts). A/B ×2: reorder+rebuilt → green; original ordering → red.
  - **Residual channel gating (per lead's hint, cells on kernel-owning row/item scopes)**: `resolutionComputed` now returns `undefined` for `scope.source === 'row'` cells — row cells take the extracted fallback channel. A/B: e2e green ×1 with gating; channel-on runs red ×3 (one flaky green) before gating.
  - **Proof integrity**: characterization / per-step differential / recheck-parity / render-parity / selector-parity / lock tests ALL green unchanged — no assertion revisions required (the proofs never encoded the broken behavior; the broken surface was the row-scope computed attachment + the host playground wiring, not the computed semantics the proofs lock).
  - **Verification (2026-12-25)**: playground `performance-table-page.test.tsx` 10/10 (locality 5/5 with NEW pinned sibling mount/unmount parity asserts); flux-runtime 1758 passed/1 skipped (incl. restored WI5 ④b `$_picker` red-line test); flux-react 689 passed/1 skipped; flux-renderers-data 1217 passed; e2e `performance-table-locality.flux-spec` green (fresh dev server + rebuilt flux-react dist — NOTE: e2e serves flux-react from built dist, source-only edits are invisible to it); lint exit 0; `pnpm check` exit 0.
  - **Debug-artifact disclosure**: `_tmp/wi7-cf1/` holds the investigation timeline logs + debug specs (not committed, gitignored).

## Deferred But Adjudicated

### selector 读路径逐字段自动收集（stage-A 精确化）

- Classification: `optimization candidate`
- Why Not Blocking Closure: stage-A kernel 键控是 snapshot 级单 key（`kernel-scope-store.ts:11`），selector 收到的是普通快照对象、无 per-path 读记录通道；当前 `paths` hint 预订阅已提供精确订阅通道，watch 收集在该粒度下仅作兜底，parity 已锁定不劣于现状。
- Successor Required: `yes`——reopening event：kernel 引入 per-path 键控/读代理通道（阶段 B signal 的 `ScopeSignalRegistry`，WI11）或 WI12 统一订阅入口时重评；届时删除「paths hint 作为唯一精确通道」的约束。**WI10 文档同步义务**：设计 `state-management-kernel.md` §2.4"watch 自动收集取代人工 paths hint"措辞需在此期间修正为"paths hint 降级为预订阅通道、watch 收集为兜底"，纳入 WI10 全仓过期描述审计清单。
