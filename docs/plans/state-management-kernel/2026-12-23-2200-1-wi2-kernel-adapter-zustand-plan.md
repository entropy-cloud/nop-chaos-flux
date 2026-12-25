---
status: active
mission: state-management-kernel
work-item: M2-WI2
verify: [typecheck, build, lint, test]
---

# 2026-12-23-2200-1 WI2 内核适配层（zustand 实现 StateKernel + ScopeStore 切换）

> Source: `docs/roadmaps/state-management-kernel-roadmap.md` WI2（M2）；设计权威 `docs/architecture/state-management-kernel.md`（§2.1–§2.6、§6.5 差分清单 S-01…S-15）。
> Related: WI1（契约冻结，已交付 `packages/flux-runtime/src/state-kernel/kernel-contract.ts`）；被依赖方 WI3/WI7/WI13；不做 Z1/Z3（归 WI13）。

## Current Baseline

- **Stage-A 启动 gate 已批准**（`docs/logs/2026/12-23.md` 末节）：2026-12-23 晚用户经 harness goal 下达「执行 state-management-kernel-roadmap.md 直到彻底完成」，构成设计文档 §5.1 阶段 A 人工批准 gate 的批准；WI11（阶段 B signal）gate 未获、不在范围。
- **WI1 已交付契约**：`packages/flux-runtime/src/state-kernel/kernel-contract.ts`（289 行，纯类型零运行时）——`StateKernel<K>`（get/has/set/update/batch/subscribeDeps/watch/computed/local，:49）、`LocalCell<T>`（:121）、`Computed<T>`（:137）、`Equal<T>`（:26）、`KernelKey`（:37）、`ScopeView` 内部扩展（:181）、`ProjectedScope`（:207）、`ItemScope`+`CreateItemScopeOptions`（:219/:220）、`ScopeLocals`（:265）、`SurfaceOptions`（:155）。该模块不进任何 barrel，仅为 flux-runtime 内部契约。
- **现网 zustand store 链路（旧实现，差分基准）**：
  - `packages/flux-runtime/src/scope-store.ts:103` `createScopeStore(initialData, {runtimeId})` — zustand vanilla `{snapshot, lastChange}` 双字段 store；`setSnapshot` 递增 revision、规范化 `ScopeChange`、调 `notifyStoreWriteObservers`（:66，host-global registry `STORE_WRITE_REGISTRY_KEY`）；`subscribe` 在 snapshot/lastChange 双引用不变时短路（:157）；`__scopeId__`/`__runtimeId__` 以 defineProperty 挂载（:172/:186）。`ScopeStore` 4 方法签名在 `packages/flux-core/src/types/scope.ts:25-29`（getSnapshot/getLastChange/setSnapshot/subscribe）。
  - `packages/flux-runtime/src/scope.ts:90` `createScopeRef(input)` — ScopeRef 实现：`resolveScopePath` 裸名→parent 链解析（:46）、`get`/`has`（isolate 时截断 parent，:83）、`readOwn`（:158）、`materializeVisible`（:172，`scope-composite.ts:110` `createVisibleViewHelpers`）、`update`（:179，dangerous-path 拦截 + `Object.is` 短路 + `setSnapshot(paths:[path||'*'], kind:'update')`）、`merge`（:208，sanitize + 逐 key `Object.is` 变更检测 + kind:'merge'）、`replace`（:247，新旧 key 并集 changedPaths + kind:'replace'）、`dispose`。`createCompositeScopeStore` 在 `scope-composite.ts:85`。
  - 消费点：`packages/flux-runtime/src/runtime-factory.ts:324` `createScopeStore(data, {runtimeId})`、:322 `createChildScope`（内部 `createScopeRef`，:328）、:174 actionRootScope。
- **依赖匹配与收集（roadmap Framework-Reuse 指定复用，不重写）**：`packages/flux-runtime/src/scope-change.ts:196` `scopeChangeHitsDependencies(change, deps)`（root 归一化 + WeakMap 缓存 + 单段快速路径 + wildcard 语义：`deps===undefined` → true）；`packages/flux-formula/src/scope.ts:33` `createScopeDependencyCollector()`（`recordPath`/`recordWildcard` → `finalize(): ScopeDependencySet`）；同文件 ：9 `createEvalContext(scope)`（resolve/has/materialize）。
- **差分观测点**：`packages/flux-runtime/src/node-runtime.ts:286` `resolveNodeProps(node, scope, state)`（`_lastPropsResult` shallowEqual 引用复用在 ：405-409；`propsDependencies` 合并在 :411）；订阅过滤现网调用 `packages/flux-react/src/node-renderer-resolved.tsx:113-114`（WI7 迁移，本计划不动）。
- **监听错误隔离现网机制**：`packages/flux-core/src/utils/runtime-host-reporting.ts:17` `reportRuntimeHostIssue({env, level, message|error, notify})` → `env.notify(level, message)`（notify 默认 true）；scope-store 侧既有先例 `notifyStoreWriteObservers` 内 try/catch + `console.error`（scope-store.ts:87）。kernel listener 抛错采用同形态：单 listener try/catch，错误经 host-reporting 通道上报，不中断其它 listener。
- **测试布局**：`packages/flux-runtime/src/__tests__/`（vitest colocated；`packages/flux-runtime/package.json` scripts: `test: vitest run`、`typecheck: tsc -p tsconfig.json`、`build: tsc -p tsconfig.build.json`、`lint: eslint src`）；语义套件与差分落 `src/state-kernel/__tests__/`（新目录，不进 `src/__tests__/` 以隔离 WI3-WI7 后续 kernel 文件）。
- **既有非阻塞红项（沿用既有口径，非本计划引入）**：playground TS5097（`docs/logs/2026/12-21.md` 登记）；`check-doc-references` 整体 exit 1 为既有历史基线（docs-only 提示类，2026-12-20/21/23 多日 log 记录）。验证用受影响包 scoped 命令，不声称全量绿。

## Goals

- 新增 `packages/flux-runtime/src/state-kernel/` zustand 版 `StateKernel` 实现：`get/has/set/update/batch/subscribeDeps/watch/computed` + `local`/`LocalCell`（供 `scope.local(initial)`），满足 §2.1 六条规范语义；依赖匹配复用 `scopeChangeHitsDependencies` + `createScopeDependencyCollector`，不重写、不造依赖图/拓扑。
- 语义套件 15 用例（S-01…S-15，design §6.5）**先写失败测试**再实现；差分测试：同一操作序列旧 zustand store 链路 vs kernel 实现，`resolveNodeProps` 输出序列逐项一致且 kernel 订阅触发次数不增。
- `ScopeStore` 切到 kernel 实现（保留 4 方法签名）；`scope.update/merge/replace` 路由走 kernel，行为与现网逐项对齐（revision/ScopeChange 形状/write-observer 通知/短路条件）。
- 禁止事项全守：不新增任何公开导出；不引 Proxy；阶段 A 不造依赖图；不留兼容层/开关；ERP 裸字段名红线与 `$slot` 契约不动。

## Non-Goals

- 不做 Z1/Z3 订阅索引优化（WI13）；不迁移订阅消费者（WI7/WI12；`node-renderer-resolved.tsx:113-114` 2 处手写过滤本计划不动）。
- 不做 ScopeView 归一（WI3）、ItemScope（WI4）、Locals 注入（WI5）、Surface 统一（WI6）——本计划只落 kernel 原语 + ScopeStore 切换。
- 不引 `alien-signals`；不做 signal 后端（WI11）。S-15 跨后端差分按 Decision 项口径收窄（见 Phase 1）。
- 不新增任何公开导出（`flux-core/src/index.ts`、`flux-runtime/src/index.ts` 均不动）；kernel 实现仅 flux-runtime 内部相对路径 import。
- 不删旧 zustand `createScopeStore` 实现本体（WI9 退役）；本计划只做内部实现替换。
- 不改 `ScopeRef`/`ScopeStore`/`FormStoreApi`/`PageStoreApi`/`SurfaceStoreApi` 既有接口与签名；不做 form/page/surface store 切换（roadmap WI2 scope 限 ScopeStore）。

## Test Strategy

- Tier: **Must automate**（公共 API 契约 + 核心回归路径）。Phase 1 先落失败测试（语义套件 + 差分 harness），Proof 项先于 Phase 2 的 Fix/Add 项；实现后同批测试转绿，构成行为证明。

## Task Route

- Type: `architecture change`（状态内核落地，行为等价重构）
- Owner Docs: `docs/architecture/state-management-kernel.md`（§2.1–§2.6、§6.5）；`docs/roadmaps/state-management-kernel-roadmap.md`（WI2 定义 + Cross-Cutting 禁止事项）
- Skill Selection Basis: `docs/age-guides/plan-authoring-and-execution.md`（格式权威）；`git` skill 于交付 commit 阶段适用；其余无适用 skill。

## Infrastructure And Config Prereqs

- No infra prereqs beyond existing baseline（vitest 已就绪：`packages/flux-runtime/vitest.config.ts`；zustand 依赖已在 flux-runtime devDependencies/peerDependencies）。
- verify key 绑定真实命令（均存在于 `packages/flux-runtime/package.json` scripts）：`typecheck` = `pnpm --filter @nop-chaos/flux-runtime typecheck`；`build` = `pnpm --filter @nop-chaos/flux-runtime build`；`lint` = `pnpm --filter @nop-chaos/flux-runtime lint`；`test` = `pnpm --filter @nop-chaos/flux-runtime test`。
- 既有非阻塞红项：playground TS5097、`check-doc-references` 整体 exit 1（历史基线，见 Current Baseline 末条）——验证用 scoped 命令，closure 不得声称全仓 full-green。

## Phase 1 — 失败测试先行：语义套件 S-01…S-15 + 差分 harness

Targets: `packages/flux-runtime/src/state-kernel/__tests__/kernel-semantics.test.ts`（新增）、`packages/flux-runtime/src/state-kernel/__tests__/kernel-differential.test.ts`（新增）
Skill: none

- [x] Add: 语义套件骨架：import 候选实现模块 `packages/flux-runtime/src/state-kernel/kernel.ts`（Phase 2 新增）+ 契约类型 `kernel-contract.ts`；测试文件本身完成编写并通过 vitest 收集（收集失败=红，属预期失败状态）。
- [x] Add: S-01（batch 内连续写互依赖双路径，batch 结束前零中间态通知，受影响 listener 恰好一次）、S-02（computed 链 A→B→C 级联写入单次读取 `C.get()` 一致终态不暴露中间值）、S-03（watch 重跑 `Object.is` 相等 listener 不触发，默认 equals）、S-04（computed 上游写入但重算值相等：下游零通知、引用稳定）、S-05（watch fn 条件分支切换后旧分支依赖写不触发、新分支触发）、S-06（依赖集重跑整体替换，订阅面与最新求值读取集严格一致）——逐用例对应 design §6.5 条目编号写 `it('S-0x …')`。
- [x] Add: S-07（batch 嵌套归并到最外层边界、每 listener 一次）、S-08（batch 内 listener 级联写排队到下一 batch 边界、登记序 BFS、无递归/栈溢出）、S-09（subscribeDeps 退订后同 key 写不再通知且不影响其它订阅者）、S-10（watch/computed.subscribe dispose 后切断依赖、后续写不触发其求值）、S-11（computed fn 重入自身 fail-fast 抛错、不死循环、kernel 状态一致）、S-12（fn 内 kernel 外部读取不进依赖集、其变化不触发）。
- [x] Add: S-13（`materializeVisible()` 全量读= wildcard 保守依赖、任意写触发）、S-14（显式 shallowEqual equals 下 props/meta 对象引用跨写保持稳定）、S-15（同一 `equals` 的剪枝决策跨 equals 实现一致性断言）。
- [x] Decision: S-15 跨后端差分收窄口径——阶段 A 无 signal 后端（阶段 B 归 WI11），本计划内 S-15 落为「同一 `equals`（`Object.is` 与 shallowEqual）在 kernel 实现与现网 zustand store 链路（subscribe+`scopeChangeHitsDependencies` 过滤形态）给出相同剪枝决策」；真跨后端（signal）断言在 WI11 计划升级该用例。备选「等待 WI11 再写 S-15」被否——违反先写失败测试纪律且本轮即可约束 equals 语义。残余风险：WI11 时用例需改写（已在 kernel-contract.ts TSDoc 与本条留痕）。
- [x] Add: 差分 harness（`kernel-differential.test.ts`）：同一操作序列驱动两端——旧端 = `createScopeStore`（scope-store.ts:103）+ `createScopeRef`（scope.ts:90）+ 真实 `createNodeRuntime`（node-runtime.ts）`resolveNodeProps`；新端 = kernel 实现经适配出同签名 ScopeStore + `resolveNodeProps`。断言：逐节点 props 输出序列逐项相等（含引用稳定性）、kernel 端订阅触发次数 ≤ 旧端。操作序列覆盖 design §6.5 差分方法四类：初始化 → 单写/update、merge、replace、batch → 订阅与 dispose。
- [x] Proof: `pnpm --filter @nop-chaos/flux-runtime test -- src/state-kernel` exit 非 0（全部用例红：实现缺失）——**先于 Phase 2 任何实现项**。
- [x] Proof: `pnpm --filter @nop-chaos/flux-runtime typecheck`（harness 中 kernel 实现以最小本地 stub 类型满足收集；或 typecheck 对测试文件宽松口径按仓库现行 vitest 配置实际结果记录）。

Exit Criteria:

- [x] 语义套件 15 用例 + 差分 harness 全部编写完成，vitest 可收集且全红（失败原因均为实现缺失，非测试自身错误）。
- [x] No owner-doc update required（测试先行不改设计语义；§6.5 清单已由 WI1 落文档）。
- [x] `docs/logs/` updated — 若无决策性事件则 No log entry required（Phase 1 的 Decision 已在计划留痕）。

## Phase 2 — kernel zustand 实现转绿

Targets: `packages/flux-runtime/src/state-kernel/kernel.ts`（新增）、`packages/flux-runtime/src/state-kernel/kernel-contract.ts`（如需补内部辅助类型，不加公开导出）
Skill: none

- [x] Add: `createStateKernel()` zustand 实现：单 vanilla store 承载键空间记录；`get`/`has` 非阻塞读；`set` 单点写（`Object.is` 相等不通知）；`update` shallow patch（= `set(key, {...current, ...patch})` 契约语义）。
- [x] Add: `batch(fn)`：嵌套归并最外层边界；边界内每受影响 listener 恰好一次；通知顺序 = 订阅登记序；batch 内 listener 级联写不递归通知，排队到下一 batch 边界按登记序 BFS 处理（S-01/S-07/S-08）。
- [x] Add: `subscribeDeps(deps, listener)`：三态 deps（undefined=保守全量 / `[]`=不匹配 / `['*']`=wildcard）——命中判定**复用** `scopeChangeHitsDependencies`（scope-change.ts:196），kernel 内部把键写包装成 `ScopeChange` 后调用；不重写匹配逻辑；返回退订函数，单订阅退订不影响他人（S-09）。
- [x] Add: `watch(fn, listener, equals=Object.is)`：首跑经 `createScopeDependencyCollector`（flux-formula/src/scope.ts:33）+ `createEvalContext` 形态的读包装收集依赖；依赖命中→重跑 fn→`equals(next, prev)` 为假才通知；依赖集动态整体替换（S-03/S-05/S-06）；dispose 切断依赖（S-10）；fn 内非 kernel 读取不进依赖集（S-12）。
- [x] Add: `computed(fn, equals)`：惰性 + 脏标记 + equals 剪枝；`dependencies` 诊断面（末次求值读取键）；evaluating 集合 cycle fail-fast（S-11）；相等重算不通知下游、引用稳定（S-02/S-04）；无拓扑图/无 Recursed 协议（禁止事项）。
- [x] Add: `local(initial)` → `LocalCell<T>`（get/set/subscribe，:121 契约）；不进业务快照、不参与 merge/replace 差分（§2.3 rule 2）。
- [x] Fix: listener 错误隔离：单 listener 执行包 try/catch；错误经 `reportRuntimeHostIssue`（flux-core/src/utils/runtime-host-reporting.ts:17，`env.notify` 通道）上报，kernel 无 env 时降级 `console.error`（与 scope-store.ts:87 `notifyStoreWriteObservers` 先例一致）；一个 listener 抛错不中断登记序后续通知。
- [x] Proof: `pnpm --filter @nop-chaos/flux-runtime test -- src/state-kernel` exit 0（S-01…S-15 + 差分全绿）。
- [x] Proof: `pnpm --filter @nop-chaos/flux-runtime typecheck` exit 0；`pnpm --filter @nop-chaos/flux-runtime lint` exit 0。

Exit Criteria:

- [x] kernel 全 API（get/has/set/update/batch/subscribeDeps/watch/computed/local）行为落地，15 用例 + 差分 harness 绿。
- [x] 无新增公开导出（`packages/flux-runtime/src/index.ts` diff 为空）；无 Proxy；无依赖图/拓扑结构（code review 断言）。
- [x] `docs/logs/` updated — kernel 原语落地属重大决策节，记 aggregate 条目（与 Phase 3 合并一条）。

## Phase 3 — ScopeStore 切换 kernel + 行为对齐 + 全量回归

Targets: `packages/flux-runtime/src/state-kernel/kernel-scope-store.ts`（新增）、`packages/flux-runtime/src/scope-store.ts`（内部实现替换）、`packages/flux-runtime/src/scope.ts`（update/merge/replace 路由）
Skill: git（交付 commit 阶段）

- [x] Add: `kernel-scope-store.ts`：`ScopeStore`（flux-core/src/types/scope.ts:25 4 方法签名）的 kernel 适配——`getSnapshot`/`getLastChange`/`setSnapshot(next, change)`/`subscribe(listener)`；内部经 kernel `set`/`batch` 承载 snapshot+lastChange；`__scopeId__`/`__runtimeId__` defineProperty 语义、revision 递增、`ScopeChange` 规范化形状（scope-store.ts:88-149 逐字段）、`notifyStoreWriteObservers` host-global registry 行为保持（复用现函数）。
- [x] Fix: `scope-store.ts:103` `createScopeStore` 改为返回 kernel 适配实现（对外签名/行为不变；zustand vanilla 不再直接承载 snapshot——zustand 依赖保留，kernel 内部可用）；`scope.ts` 的 re-export（:8）与调用方（runtime-factory.ts:324）零改动。
- [x] Fix: `scope.ts` `update`（:179）/`merge`（:208）/`replace`（:247）写路径改走 kernel（`kernel.set`/`batch` 包多写）：保持 dangerous-path 拦截、`Object.is` 短路条件、sanitize 时机、changedPaths 计算、`ScopeChange` kind/paths/origin 字段、write-observer 通知时机全部与现网一致；`batch` 用于 merge/replace 多写入口（design §2.5）。
- [x] Decision: `update/merge/replace` 与 kernel 通知的边界——kernel 侧按 `ScopeChange.paths` 命中分发（复用 `scopeChangeHitsDependencies`），ScopeStore.subscribe 消费者收到的仍是完整 `ScopeChange`（诊断面保留，design §2.5）；现网未走 kernel 的 store（form/page/surface）不动。备选「scope.ts 保持自有 snapshot、仅事件转发给 kernel」被否——产生双写，违反禁止事项（不留双写）。
- [x] Proof: 差分 harness 扩展/复跑：旧端=切换前 `createScopeStore` 行为（以 Phase 1 harness 快照或 git 存续实现为基准），同操作序列 `resolveNodeProps` 逐项一致、订阅触发次数不增——`pnpm --filter @nop-chaos/flux-runtime test -- src/state-kernel` exit 0。
- [x] Proof: flux-runtime 全量回归 `pnpm --filter @nop-chaos/flux-runtime test` exit 0（含既有 scope/node-resolver/characterization 套件——行为等价主证据）。
- [x] Proof: flux-react 回归（订阅过滤消费方，`node-renderer-resolved.tsx`）`pnpm --filter @nop-chaos/flux-react test` exit 0。
- [x] Proof: `pnpm --filter @nop-chaos/flux-runtime typecheck` exit 0；`pnpm --filter @nop-chaos/flux-runtime build` exit 0；`pnpm --filter @nop-chaos/flux-runtime lint` exit 0；`pnpm --filter @nop-chaos/flux-react typecheck` exit 0。
- [x] Proof: 全仓静态门禁零新增红：`pnpm check:src-artifacts` exit 0 且 `pnpm check:oversized-code-files` 无新增命中（新文件不超限）；flux-runtime `src/index.ts` 零 diff（无新增公开导出，grep 证据记入 Verification）。

Exit Criteria:

- [x] ScopeStore 4 方法签名不变、kernel 内部承载；scope.update/merge/replace 走 kernel；差分（resolveNodeProps 同序列一致 + 触发次数不增）与 flux-runtime/flux-react 回归绿。
- [x] owner 文档：`docs/architecture/state-management-kernel.md` 如实现与 §3/§6.5 有偏差则回写（无偏差则记录 "无偏差，无需更新"）；`docs/logs/2026/12-23.md` 追加 aggregate 交付条目（含 scoped 验证结果，不声称全仓 full-green）。
- [x] 未 commit（按 `roadmap-goal-execution.md` 交付纪律，交 accepted-plan delivery 通道）。

## Draft Review Record

- dispatch review #review-wi2-20261223-1-7b2d94e0 to smk-review-wi2
- 2026-12-23：iteration 1，共识 pass #review-wi2-20261223-1-7b2d94e0

## Execution

- Executor: smk-exec-wi2

## Verification

- pass typecheck wi2-20261223-2150 exit=0 payload=425b3bac3a18c5dc17f873d7772d44854f7e0b88fa7599226fceb57663e7a208
- pass build wi2-20261223-2150 exit=0 payload=425b3bac3a18c5dc17f873d7772d44854f7e0b88fa7599226fceb57663e7a208
- pass lint wi2-20261223-2150 exit=0 payload=425b3bac3a18c5dc17f873d7772d44854f7e0b88fa7599226fceb57663e7a208
- pass test wi2-20261223-2150 exit=0 payload=425b3bac3a18c5dc17f873d7772d44854f7e0b88fa7599226fceb57663e7a208
- payload 425b3bac3a18c5dc17f873d7772d44854f7e0b88fa7599226fceb57663e7a208 base=b7745a524070b65bde47f6f19a5188a9dabaaf9b paths=["docs/logs/2026/12-23.md","docs/plans/state-management-kernel/2026-12-23-2200-1-wi2-kernel-adapter-zustand-plan.md","docs/roadmaps/state-management-kernel-roadmap.md","packages/flux-runtime/src/scope-store.ts","packages/flux-runtime/src/state-kernel/__tests__/kernel-differential.test.ts","packages/flux-runtime/src/state-kernel/__tests__/kernel-semantics.test.ts","packages/flux-runtime/src/state-kernel/kernel-scope-store.ts","packages/flux-runtime/src/state-kernel/kernel.ts"]

## Closure

- dispatch audit #audit-wi2-20261223-1-a4f81c63 to smk-audit-wi2
- accepted #audit-wi2-20261223-1-a4f81c63: 独立闭包审计通过（fresh context，独立复跑 typecheck/build/lint/test 全 exit 0：1643 passed/1 skipped；flux-react 668/1 skipped）；六条规范语义逐条映射到真实行为测试（S-01…S-15）；差分真实（legacy 链 + 真 resolveNodeProps，同序列断言 + 触发数不增）；ScopeStore 换核保持 4 方法契约与 ScopeChange 诊断面；index.ts/scope.ts/node-renderer-resolved.tsx 零 diff；无 Proxy/依赖图/兼容开关；3 条偏差均已披露；record-note 判定无需 bug/lesson note payload=425b3bac3a18c5dc17f873d7772d44854f7e0b88fa7599226fceb57663e7a208 ownership=whole-files

## Deferred But Adjudicated

### subscribeDeps `[]`/`['*']` 直接单测用例

- Classification: `watch-only residual`
- Why Not Blocking Closure: 三态匹配逻辑复用 `scopeChangeHitsDependencies`（既有 scope-change.test.ts 锁定）+ S-13 flush 期 wildcard 命中间接覆盖；无新增逻辑。
- Successor Required: yes（WI8 验收或下一个触碰 kernel 的 WI 补直接用例）

### listener 错误隔离 / fn 内写入拦截的显式断言

- Classification: `optimization candidate`
- Why Not Blocking Closure: 行为已实现（runGuarded 逐 listener try/catch + evaluation 期写入拦截上报），仅缺显式测试断言；不影响本计划交付语义。
- Successor Required: yes（WI7/WI8 验收补显式用例）

### computed 惰性显式断言（首 get 前不求值）

- Classification: `watch-only residual`
- Why Not Blocking Closure: 惰性/标脏已由 S-02/S-10 间接覆盖；显式"未 get 不求值"断言待补。
- Successor Required: yes（WI8 验收补）
