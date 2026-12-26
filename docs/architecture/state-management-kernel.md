# 状态管理内核设计（State Management Kernel）

> 状态：草案设计（待共识审查）· Owner doc for the state-management kernel redesign
> 关系：`docs/architecture/frontend-programming-model.md`（顶层原语 precedence，`ScopeRef` 是词法数据环境）→ 本文档（状态内核 / scope / locals / computed 的契约与归属）→ `docs/architecture/dependency-tracking.md`（依赖语义）、`docs/architecture/table-row-identity-and-scope-performance.md`（行 scope 高频规则）、`docs/architecture/scope-ownership-and-isolation.md`（继承/隔离契约）、`docs/architecture/renderer-runtime.md`（React 集成）
> 依据（非 owner）：`docs/analysis/2026-12-23-state-store-usage-inventory-and-redesign-analysis.md`（全量盘点 + ERP 实测）、`docs/analysis/2026-12-23-state-store-usage-inventory-and-redesign-evidence.md`（证据附录）、`docs/analysis/2026-12-23-state-store-abstraction-analysis.md`（`subscribeDeps`/`watch` 抽象）、`docs/analysis/2026-12-23-zustand-baseline-optimization-analysis.md`（Z1–Z6）、`docs/analysis/2026-12-21-signal-reactivity-migration-research.md`
> 约束：用户口径（2026-12-23）——项目未实际使用，**旧 state 管理（zustand 系）最终退役、只保留信号实现，不做兼容**；阶段 A 语义等价的 zustand 实现 → 阶段 B 切 signal 实现，调用方零改动。

## 0. 结论先行

1. **一个最小状态内核（StateKernel）**：只有 5 个概念——`get/set`（或 `update/merge`）、`subscribeDeps`（依赖精确订阅）、`watch(fn)`（自动收集依赖）、`computed(fn, equals)`（派生 + 等值剪枝）、`batch`。zustand、signal 是它的两个**可替换实现**，上层只按契约编程。
2. **上层归三概念**：`Scope`（真实/子作用域）、`ProjectedScope`（把父作用域的某区域/值投影成 ScopeRef；含 readonly binding）、`ItemScope`（`createItemScope` 统一行/项作用域）——取代现状 12 类作用域 + 7 种 scope 包装。
3. **`$slot` 是 locals，不是数据**：`$slot.{record,index}`、`$form/$crud/$page/$picker`、loop/tabs 的 `$slot.{item,index,key}` 统一为 **locals（只读 computed 视图）**；`$_crud.*`/`$_picker.*` 等可变本地状态走 **`scope.local`**（不写进业务 snapshot）；`scope.readOwn()` 只含业务字段。
4. **隐式裸字段名不可破坏**（ERP 实测 95% 表达式的写法）：行/表单/页的字段必须以裸名解析；`row.isolate` 只断开父级可见链（显式 `isolate`），不改变裸名访问自身 record 字段。
5. **订阅统一到 `watch` 语义**：`NodeRendererResolved`、`useScopeSelector`、`source-registry`、`reaction-runtime`、`renderer-reaction-handle`、`hook-subscriptions` 全部改走 `watch`/`subscribeDeps`，删除 6 处手写 `scopeChangeHitsDependencies` 调用（WI7 迁 `node-renderer-resolved.tsx` 2 处、WI12 迁其余 4 处；函数保留为内部实现）。
6. **`page` 是 form store 的特例**（`scopeBinding:'none'` 的 form runtime，路径 `$page`）；内核统一后 `FormStoreApi`/`PageStoreApi`/`ScopeStore` 的接口保留，内部全部委托 kernel。
7. **不保留兼容层**：阶段 A 重构为语义等价的 zustand 实现（旧 `create*Store` zustand 版同交付删除），阶段 B 只换 kernel 实现（signal）；不写 "if" 开关/fallback/deprecation 期。

## 1. 现状（证据指针）

现状的全量盘点在证据附录；本文只列设计必须对抗的事实：

| 事实                                                                                                                                                                                                                                                                | 证据                                                                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 4 类 store 不同构（`ScopeStore` 4 方法 / `FormStoreApi` ~20 / `PageStoreApi` 5 / `SurfaceStoreApi` 7）                                                                                                                                                              | `docs/analysis/2026-12-23-state-store-usage-inventory-and-redesign-evidence.md` §2.1；`packages/flux-core/src/types/scope.ts:25`、`types/runtime.ts:134,324,332`                                          |
| 12 类作用域 + 7 种 scope 包装（projected/readonly/draft/form-owned/inline-form/projected-form/projected-validation）                                                                                                                                                | 证据附录 §2.2；WI3 前现状（已退役，见 `docs/plans/state-management-kernel/2026-12-23-2300-1-wi3-scopeview-normalization-plan.md`）；合并实现：`packages/flux-runtime/src/state-kernel/projected-scope.ts` |
| 6 种订阅机制并存；**6 处**手写 `scopeChangeHitsDependencies` 调用表达式（5 个文件：`node-renderer-resolved.tsx` ×2、`hook-subscriptions.ts`、`source-registry.ts`、`reaction-runtime.ts`、`renderer-reaction-handle.ts`）；`useScopeSelector` 53 处仅 22 带 `paths` | 证据附录 §2.3；`packages/flux-react/src/node-renderer-resolved.tsx:112-118`、`hook-subscriptions.ts:214`、`hooks.ts:96-138`                                                                               |
| 5 套临时变量（`$slot` payload / `$form,$crud,$page` 只读绑定 / `$_crud,$_picker` 数据路径 / loop fragment bindings / region params `$slot`）                                                                                                                        | 证据附录 §2.5                                                                                                                                                                                             |
| 没有统一 computed：`LeafValueState` 手写缓存、`_lastPropsResult` shallowEqual、selector 每次全跑                                                                                                                                                                    | 证据附录 §2.6；`packages/flux-formula/src/evaluate.ts:75-120`、`node-runtime.ts:405-409`                                                                                                                  |
| 6 种容器只有 table 是"真行 scope（isolate + rowKey 缓存）"；list/cards 真 scope 不缓存；loop/tabs 纯 `$slot` fragment；combo/array/input-table/object/variant 是 projected（无独立 store）                                                                          | 证据附录 §2.9；`use-table-row-scope-cache.ts:221-227`、`list-item-view.tsx:92`、`array-item-shared.tsx:34`                                                                                                |
| 18 处 ephemeral `helpers.createScope(patch)`（大多是一次性求值胶水）                                                                                                                                                                                                | 证据附录 §2.7                                                                                                                                                                                             |
| ERP 实测：95.0% 表达式 1 段裸名字段；`row.`/`record.`/`$slot.` 前缀 0 次；`columns` 子树占 89.4%；`args.data` 弹层传参 64 处；`${id}` 861 处依赖行 scope 继承                                                                                                       | 主报告 §1.1                                                                                                                                                                                               |

## 2. 目标架构

### 2.1 StateKernel（最小状态内核契约）

```ts
// 概念层，框架/React 无关；本类型为设计契约，最终以大写的公开类型落 flux-core
interface StateKernel<K extends string = string> {
  // 读：非订阅读（命令/事件路径）；响应式读必须用 watch/computed 或 subscribeDeps
  get<T>(key: K): T;
  has(key: K): boolean;
  // 写：单点与批量（batch 结束才通知）
  set<T>(key: K, value: T): void;
  update(key: K, patch: Record<string, unknown>): void;
  batch(fn: () => void): void;
  // 依赖精确订阅：deps 是路径集（root-normalized 或精确，由内核定粒度）
  subscribeDeps(deps: readonly K[] | undefined, listener: () => void): () => void;
  // 自动依赖收集：fn 求值时 get() 被记录；依赖变化触发 listener
  watch<T>(fn: () => T, listener: (next: T, prev: T) => void, equals?: Equal<T>): () => void;
  // 派生 + 等值剪枝
  computed<T>(fn: () => T, equals?: Equal<T>): Computed<T>;
  // 可写本地状态单元（不进业务 snapshot）
  local<T>(initial: T): LocalCell<T>;
}

interface LocalCell<T> {
  get(): T;
  set(value: T): void;
  subscribe(listener: () => void): () => void;
}

interface Computed<T> {
  get(): T;
  subscribe(listener: () => void): () => void;
  readonly dependencies: readonly string[]; // 诊断 / 测试
}
```

**规范语义（必须同时被 zustand 与 signal 实现满足）**：

1. `get/set` 同步；`batch` 期间不通知，`batch` 结束时只通知一次（每个受影响的订阅者一次）。
2. `subscribeDeps(deps, listener)`：只在该 deps 命中的写入后通知。`deps` 语义：`undefined` 表示"未知依赖"→ 保守全量订阅（与现状 `scopeChangeHitsDependencies(change, undefined) === true` 一致，`scope-change.ts:204-206`）；空数组 `[]` = 不匹配任何写入（无订阅）；wildcard 必须显式传 `['*']`。旧 `scopeChangeHitsDependencies` 保持现状行为（作为 kernel 内部实现 + 差异测试锁定）。
3. `watch(fn, listener)`：首次求值建立依赖；fn 读到的任意 `get()` 被记录；依赖变化后重跑 fn，若 `equals(next, prev)` 为 true 则**不**调用 listener（等值剪枝）；依赖集可动态变化（条件分支）。
4. `computed(fn, equals)`：惰性（首次 `get()`/`subscribe` 才求值）；上游写入标脏，下次读取重新求值；值相等不向下游传播；循环检测 fail-fast。**默认 `equals = Object.is`**（`watch` 同）；需要 `shallowEqual` 稳定 props/meta 的调用方显式传 `equals`（`NodeRendererResolved` 的 `_lastPropsResult` 语义由显式 `shallowEqual` equals 保持）；两个后端必须对同一 `equals` 给出相同剪枝结果。
5. **不得在 `watch`/`computed` 的 fn 内写状态**（写只允许在 listener/effect 里）；违反由内核开发模式断言。
6. `subscribeDeps`/`watch` 对同一写入的 listener 顺序：**按订阅登记序（稳定）**，保证 React 批处理行为与现状一致；**该顺序由 kernel 自己的订阅表保证（两个后端都维护有序订阅表，不依赖 signal effect 的自然顺序）**。listener 内写状态 → 级联写入在**下一个 batch 边界**排队（同一 flush 中按登记序 BFS 处理，不递归）；listener 抛错 → 该 listener 的错误被捕获并上报（`reportRuntimeHostIssue` 语义），不阻断其余 listener，kernel 状态保持一致。

**两个实现**：

|                 | 阶段 A：zustand 实现                                                                                                         | 阶段 B：signal 实现                               |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `get/set`       | `store.getState/setState` + 路径寻址                                                                                         | `signal()` + `get()/set()`                        |
| `subscribeDeps` | `store.subscribe` + `scopeChangeHitsDependencies`（可加 Z1 订阅者↔root 索引 / Z3 按 change 物化命中集，见 zustand 优化分析） | `computed/effect` 的依赖边                        |
| `watch`         | 一次 `createScopeDependencyCollector` 收集 + `subscribeDeps`                                                                 | 包成 `computed` + `effect`                        |
| `computed`      | 记录 deps + 缓存 + `equals`                                                                                                  | `computed()` + 自有 equals 包装                   |
| 键空间          | 路径 `key`（与现状 `scope` 路径一致）                                                                                        | 同一路径 → 一个 `signal`（`ScopeSignalRegistry`） |

> 阶段 A 的 zustand 实现**不得**提前造出依赖图/拓扑排序/剪枝（那是阶段 B 的 signal 实现要做的事）；阶段 A 只做"记录 deps + 命中过滤 + 相等比较"。两者在 `watch`/`computed` 契约下行为等价（见 §5.1 验收的差分测试）。

**6 条规范语义的双实现满足性审查（WI1 契约冻结结论，2026-12-23）**：

| #   | 语义                                                   | zustand 实现路径（阶段 A）                                                                                                    | signal 实现路径（阶段 B）                                                            | 结论                                             |
| --- | ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------ |
| 1   | batch 同步 / 通知一次                                  | 写入直接落 store；batch 用显式计数器抑制 `store.subscribe` 分发，结束时按订阅表 flush 一次                                    | 写入直接 `set` signal；batch 经 `batch(fn)` 包裹，effect 退出 batch 边界后统一 flush | 双方可满足，契约不强制内部机制                   |
| 2   | `subscribeDeps` undefined/[]/'\*' 三态                 | 复用 `scopeChangeHitsDependencies`（undefined → true 保守、[] → false、'\*' → wildcard）                                      | undefined/[]/'\*' 映射为依赖边构造的同一三态（无边/空边/通配）                       | 三态语义已由现状函数锁定，两后端一致             |
| 3   | watch 动态依赖 + equals 剪枝                           | 每次重跑用 `createScopeDependencyCollector` 重新收集，deps 集整体替换；重跑后 `equals(next, prev)` 为 true 不调 listener      | 重跑 computed 重建依赖边（条件分支自动反映）；equals 包装在 effect 回调里            | 双方可满足；动态重收集是双方必做项               |
| 4   | computed 惰性 + 标脏 + 循环 fail-fast + 默认 Object.is | 手写缓存 + dirty 标志 + evaluating 集合检测重入；equals 缺省 `Object.is`                                                      | signal computed 天然惰性/记忆化；库自带 cycle 检查；equals 走自有包装                | 双方可满足；默认 equals 必须同为 `Object.is`     |
| 5   | fn 内禁写                                              | 开发模式断言：evaluating 期间拦截 `set/update`（assert + `reportRuntimeHostIssue`）                                           | 同一断言包装在 kernel 层（signal 库本身不保证）                                      | 需 kernel 层统一断言，两后端一致                 |
| 6   | 登记序稳定 + 级联下批排队 + 错误隔离                   | kernel 自维护有序订阅表（不依赖 zustand 内部顺序）；listener 写入排入下一 batch 边界 BFS flush；listener try/catch 上报后继续 | 同一有序订阅表直接复用（signal effect 顺序不作为通知序）                             | 有序订阅表是 kernel 自有结构，两后端共用同一语义 |

补充约束：阶段 A zustand 版**不得**因满足语义 3/4 而引入拓扑图/剪枝（§6 不变量 11）；语义 6 的有序订阅表两个后端都必须自建。

**阶段 B 落地注记（WI11，2026-12-25）**：signal 实现已落地（`state-kernel/kernel-signal-backend.ts`，`alien-signals@~3.2`）并成为 `createStateKernel` 生产缺省（测试级 `options.backend` seam 可选 `'stage-a'` 副本，D1）。按 §2.1 语义 6 的双实现审查结论，**通知与失效机制在两个后端共用 kernel 自有有序订阅表**（登记序 / 级联下批 BFS / 错误隔离 / fn-内禁写断言 / `kernelFlushStats` 计数同语义）；signal 列的落地形态为：记录存储 = `ScopeSignalRegistry`（同一路径 → 一个 `signal()` 惰性 cell，`KernelKey` 键空间），`get/set/update/has` 走同步 `signal.get()/set()`；`watch`/`computed` 沿用 kernel collector 收集轨（**Decision**：不采用 alien-signals effect 依赖边——为保持 `Computed.dependencies: readonly string[]` 路径诊断面、登记序通知与两后端同剪枝决策 S-15；equals-aware 剪枝（缺省 `Object.is`）为两后端共用 kernel 层包装）。

**阶段 B 图式传播轨注记（WI6，2026-12-26）**：WI11 collector-轨 Decision **改判**——signal 后端的 `watch`/`computed` 失效判定现由 alien-signals 依赖边驱动：`ScopeSignalRegistry` 增设 per-root 聚合 cell，`storage.subscribeRoots(roots, notify)`（可选能力，stage-A 副本不提供）为每个 kernel 管理的 watch/computed entry 武装一个 `effect` 边；上游写入经边传播标脏 entry，kernel flush 对带边 entry 以「边脏」为失效判定门，`scopeChangeHitsDependencies` recheck 保留为锁定验证面（对 collector 产出的 root-normalized deps 与边判定同谓词，hit 集/通知序与 collector 轨逐字节一致）。**机制分工不变**：边只决定「谁失效」，通知序仍归 kernel 有序订阅表（登记序 / 级联下批 BFS / 错误隔离 / equals 剪枝 / fn-内禁写断言原样），`Computed.dependencies` 诊断面仍由并行 collector 读保持 `readonly string[]` 语义；`subscribeDeps` 原始多段路径 entries 不带边（recheck 精确命中语义不变），stage-A 后端行为零改动（差分锁行为不锁机制）。粒度裁定：边为 **root-normalized 粒度**——collector 依赖集本就是 root 归一化（保守），键级精确边会漏「子路径写 → root 读」通知，违反既有锁定失效语义，故不采用。wake-up 实证：M5 协议 3+3 runs 对比 **99=99 持平**（本轨的失效判定与 recheck 已等精确，通知面不缩减——具名裁决落 `docs/logs/2026/12-26.md`）；flux-slice 图形态收益（重算 200,970→4,030 / 节点 9,570→967）为切片建模形态收益，不外推到本键控粒度的 M5 页面态。

### 2.2 ScopeView：三概念取代 12 类作用域 + 7 种包装

| 概念                                                       | 语义                                                                                                                                                                                                                                    | 取代                                                                                                                                                                                     |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **ScopeView**（内部扩展契约，不是新的公开 `ScopeRef` API） | 以下三者的公共内部表面；`ScopeView = ScopeRef` 的公开方法 + 内部扩展 `local(initial): LocalCell`、`computed(fn, equals): Computed<T>`、`surface(kind, opts): ScopeRef`、`watch(fn, listener, equals)`                                   | 现状所有 scope 消费者                                                                                                                                                                    |
| **Scope**（真实作用域）                                    | 拥有自己的 kernel 数据（或存储视图）；`get/has/readOwn/readVisible/materializeVisible/update/merge/replace`；词法继承 `parent`；`isolate` 截断继承；`delegateWrites` 写转发                                                             | `createChildScope`、`scope-composite`、`createScopeRef` 的 12 类用法                                                                                                                     |
| **ProjectedScope**                                         | 把 `parent` 的一个路径区域/值投影成 `ScopeRef`：`readOwn()=projection()`、`update(path,v)→parent.update(mappedPath,v)`、`get(path)` 走 `getValue/getNestedValue/getAdditionalPath` 回调；可只读（`readOnly`）                           | `createProjectedScopeStore` + `createProjectedOwnerScope` + `createProjectedInlineForm` + `createReadonlyScopeBinding` + `createDraftScopeStore`（5 种包装 → 1 个参数化实现）            |
| **ItemScope**                                              | `createItemScope(ownerScope, {collectionPath, itemKey, index, record, isolated?, locals?})`：按 `itemKey` 缓存/复用、payload `{...record}`、`locals` 含 `{index, record}`（`$slot` 契约）；更新走 changed-roots merge；结构变化重算缓存 | table row scope（`use-table-row-scope-cache.ts`）、list/cards `createScope({item,index})`、loop/tabs fragment bindings、combo/array/input-table/object/variant 的 `createItemScope` 用法 |

> **`local`/`computed`/`surface`/`watch` 的归属**：它们是 **ScopeView 的内部扩展方法**（定义在 `flux-runtime` 的 `state-kernel/` 模块，attach 到 scope 对象上），**不加入** `flux-core` 的公开 `ScopeRef` 接口，也不新增公开导出（`packages/flux-core/src/index.ts`、`packages/flux-runtime/src/index.ts` 的导出面不变）。调用方（renderer/hook）经内部类型访问。若未来要进公开 `ScopeRef`，属 `ask-first` 公共导出变更。

**`createItemScope` 的适用范围（按实测决定"真 scope vs projected"）**：

- **table**：真 scope（isolate、rowKey 缓存、changed-roots merge）——现状即此形态，统一函数接管；
- **list / cards**：真 scope（可缓存，取代"每 mount 建/销毁"）；
- **loop / recurse / tabs**：不建真 store（保持 `$slot` slot-frame 的 fragment scope 形态），但 `bindings` 走同一 `locals` 结构；
- **combo / array-field / input-table / object-field / variant-field / condition-builder**：保持 **projected**（其值本就在父 form 的 `values[name][i]` 下，投影 = 0 存储），不要强行给它们建 store。`createItemScope` 统一的是**构造 API 与 locals 契约**，不是强制每个容器都建 store。

### 2.3 Locals 模型（统一 5 套临时变量）

```ts
interface ScopeLocals {
  readonly $slot: { record: unknown; index: number; [key: string]: unknown }; // 行/项局部绑定，只读
  readonly $form?: FormStatusSummary; // 只读 computed 视图
  readonly $crud?: CrudStatusSummary;
  readonly $page?: PageSummary;
  readonly $picker?: PickerState; // 取代 $_picker.* 的只读视图
  readonly $surface?: { params: Record<string, unknown>; dialogId?: string; drawerId?: string }; // 弹层 surface 入参 + 生命周期 id（只读 locals，§2.6）
}
```

规则：

1. **locals 是只读 computed 视图**：`scope.get('$slot')`/`scope.get('$form')` 等走 kernel `computed`；**不写进 `readOwn()` 的业务字段**。`readOwn()` 只含数据字段（`record` 的字段），`$slot` 通过 `get('$slot')` 拿到。
2. **可写本地状态 = `scope.local(initial)`**：返回一个 `LocalCell`（`get/set/subscribe`），不进业务 snapshot、不参与 `merge/replace` diff。`$_crud.<id>.query/pagination/sort/filters/selection`、`$_picker.selection/rows` 等归此（保留其既有 schema 可见路径名 —— `$_picker.selection` / `$_crud.<id>.*` 是 schema 契约，不能改）。
3. **`injectedLocals`**（`RendererDefinition` 字段）声明"该 renderer 提供给子树的 locals 名"；编译期符号表仍只做**存在性声明**（`paramsAmbient` 语义保留，编译期不强制 `$slot.` 写法）。
4. **`$slot` 是 locals 名，不是数据字段**：`node-renderer-resolved.tsx:295-308` 的 `buildSlotFrame` 与 table 行 payload 的 `$slot` 统一为这一 locals 项：`{ record, index, ...itemData 扁平 }`。
5. `loop/recurse` 的 `item/index/itemKey`：现状是 **`$slot.item/$slot.index/$slot.key`**（`structural-loop.tsx:87-123` + `slot-frame.ts`），不是 top-level。统一后保留该 `$slot` 语义（schema 侧 `$slot.item` 已是既有写法）。

**兼容性红线**（ERP 实测）：`$` 系统变量在 ERP schema 表达式里 0 次使用；`row.`/`record.`/`$slot.` 前缀 0 次；95% 是裸字段名。因此 locals 的引入**不影响** ERP 现有表达式；只有 `$slot.*` 的既有 schema（table 行内）需要保持同一 `$slot` 语义。

**实现注记（WI5 交付口径，2026-12-24）**：locals 通道是 ScopeView 的内部扩展（`state-kernel/locals.ts` 的 `__localsChannel__`，零公开导出）：`resolveScopePath`/`hasScopePath` 在 own 快照命中检查**之前**按首段查通道（命中即帧内下钻、不向 `readOwn()`/parent 透传）；`readVisible()`/`materializeVisible()`/exposed store snapshot 为 channel-aware 聚合（readonly 项为值注入，可写 LocalCell 根为整子树注入；空 cell 不遮蔽祖先发布值）。readonly locals 键写 throw（§6 风险 4）；`$slot.record.<path>` 帧级写走帧 override（业务 record 不动，legacy payload 写语义逐字保留）。

**生产激活注记（followups WI1，2026-12-25）**：生产激活已落地（followups WI1）：picker/crud 两处生产调用点经 `__registerLocalsCell__` 注册，WI5 Deferred 关闭（`$_picker` 于 `picker-renderer.tsx` popup surface scope、`$_crud.<id>` 于 `crud-renderer.tsx` owner scope；对外路径名逐字节不变）。激活实勘暴露并修复两处内核基础设施缺口：①`store-backed-scope-adapter`（form/page adapter store）的订阅门控以 store 信号为准，`__notifyLocalsWrite__` 的同快照 store change 被门控吞掉——现同快照 `setSnapshot`（携带显式 ScopeChange）直发当前订阅者；②`createProjectedScope` 包装不挂通道也不做通道感知聚合——现包装共享 base 的 `__localsChannel__`（`__notifyLocalsWrite__` 委托 base），`get`/`has` 首段查自身通道、`readVisible()`/`materializeVisible()`/`store.getSnapshot()` 为通道感知 overlay，包装态 scope 的 locals 读写面与直连 scope 等价（无 locals 注册时零行为变化）。

### 2.4 DerivedCell（`scope.computed`）

```ts
// 在 ScopeView 内部扩展上（见 §2.2 的 ScopeView；不新增公开导出）
const total = scope.computed(() => sum(getIn(scope.readOwn(), 'items')), equals);
total.get(); // 惰性求值
total.subscribe(() => { ... }); // 依赖精确：只读它读过的 path
```

- 用途：`NodeRendererResolved` 的 props/meta 解析 → `computed`；`useScopeSelector` → `watch` 自动收集 selector 读路径为兜底（WI7 D-3 口径：`paths` hint 降级为**预订阅通道**——阶段 A kernel 键控是 snapshot 级，hint 保持精确命中语义，watch 收集的依赖集是无 hint 时的兜底，并非"取代"关系；WI7 Deferred reopen 条件「per-path signal 键控 = `ScopeSignalRegistry`」已由 WI11 落地，WI6 图式轨落地后 watch/computed 失效判定归依赖边，本「hint 为唯一精确通道」的约束正式解除——hint 保留为订阅命中优化通道）；行内派生（`subtotal = price * qty`）→ item scope 上的 `computed`；`$form/$crud/$page/$slot` → locals computed。
- 阶段 A 语义：缓存 + 依赖集 + `equals` 剪枝（无拓扑图/无 Recursed 协议）；阶段 B 换 signal 实现时同一 `Computed<T>` 契约。
- 循环检测：`computed` 求值中重入自身 → fail-fast（阶段 A 用 evaluating 集合；阶段 B 用 signal 的 cycle 检查）。
- 节点 props/meta 稳定化：`_lastPropsResult`（`node-runtime.ts:405-409`）由 `computed` 的 `equals` 语义取代，不再单独保留。

**实现注记（WI5 D-2 裁定，2026-12-24）**：`$form`/`$crud` 的主发布面为通道注册的只读 locals 视图（`registerDeclaredLocals`/`__registerLocals__`，声明驱动，写键 throw）；WI3 `ReadonlyBindingOptions` binding flavor 保留为 **22-04 identity-stable queryForm 绑定的宿主适配**（引用钉扎是表单草稿存活的契约面，kernel computed 不表达 per-render 身份），两者并存、由基础 scope 通道承担拒写。`$page` 走 page store 特例不变（§3）。

### 2.5 写入与通知路径

```
scope.update(path, value)
  → kernel.set(path, value)
  → (batch 边界) 通知命中的 subscriber：subscribeDeps 命中者 / watch 依赖变化者 / computed 标脏
  → React 侧：useSyncExternalStore(subscribe, getSnapshot) 读取 computed 的最新值 → 重渲染
```

- `ScopeChange`（paths/sourceScopeId/kind/revision/commitId/origin）**继续产出**（debugger/`useScopeSelector` 的 `paths` hint/自写过滤/诊断需要）——但它不再是失效判定主路径；`scopeChangeHitsDependencies` 保留为 kernel zustand 实现的内部函数 + 诊断/差分断言。
- 订阅通知**保持同步**（与现状 zustand 一致；React 19 自动批处理仍生效）；`batch` 只在 `scope.merge`、`scope.replace`、`batchUpdate` 等多个写入口使用。**例外**：`reaction-runtime` 现有的微任务批处理（`scheduleReaction`/debounce）与 `source-registry` 的异步调度语义保留，不属于 kernel 订阅（WI12 只改其订阅入口，不改其调度）。
- 通知顺序：按订阅登记序（稳定）。

### 2.6 Surface 传参

- 统一 `scope.surface(kind: 'dialog' | 'drawer' | 'sheet', { params, data, isolate })`（取代 `createSurfaceScope` 的 opening + real 两次 `createChildScope`）：
  - `data` = 初始数据 patch（`scope.update` 初始）；
  - `params` = 只读 locals（`$surface.params`）；
  - `dialogId`/`drawerId` = surface 生命周期字段（归入 `$surface` locals，不进业务字段）；
  - `isolate` 保留（默认 false；`args.isolate` 时才 true）。
- 命令式（`action-adapter.ts` `openDialog/openDrawer`）与声明式（`use-surface-renderer.ts:141`）走同一 `scope.surface()`。
- **实现注记（WI6，2026-12-25）**：`scope.surface(kind, options)` 以 state-kernel 内部扩展 attach（`state-kernel/surface.ts`，WI3 `project()`/WI7 computed 同款机制，零公开导出）。一次打开只建**一个**子 scope（runtime-factory 的 opening+real 双 `createChildScope` 与双 dispose 补偿已删）；`params` 与生命周期 id 经 WI5 locals 通道发布为只读 `$surface` locals entry（`{ params, dialogId?, drawerId? }`，写 throw），**不再是业务字段**（`readOwn()` 不含 `dialogId`/`drawerId`）；`data` 为一次性 init patch；`isolate` 默认 false。
- 保留 ERP 实测的两条模式：`args.data → 内层 queryForm filter_<key>`（35 处）、`args.name: main` 的 `aside` form 指向 `crud-grid`（42 处）；`${id}` 继承链（861 处）依赖 surface scope 不 isolate（默认）。

## 3. 现有 store 的映射（保留接口，替换内部）

| 现有接口                                          | 保留方法签名                                                                                          | 内部实现                                                                                                                                                                                                                                                 | 退役物                                                   |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `ScopeStore`（`flux-core/src/types/scope.ts:25`） | `getSnapshot/getLastChange/setSnapshot/subscribe`                                                     | kernel 适配（`createKernelScopeStore`）                                                                                                                                                                                                                  | `createScopeStore`（zustand）——已退役（WI9，2026-12-25） |
| `FormStoreApi`（`types/runtime.ts:134`）          | 全部方法保留（`subscribeToPath(s)`、`batchUpdate` 等）                                                | kernel record 区承载（WI9：fieldStates/summary/values/submitting 落 `packages/flux-runtime/src/state-kernel/kernel-record-store.ts` 的 kernel record；identity 语义是 form-runtime gate 与 owned-store 组合契约面，非 per-path `local`/`computed` 单元） | `createFormStore`（zustand）——已退役（WI9，2026-12-25）  |
| `PageStoreApi`（`:324`）                          | `getState/subscribe/setData/updateData/refresh`                                                       | 内核视图（page = form store 的 `scopeBinding:'none'` 特例保留）                                                                                                                                                                                          | `createPageStore`——已退役（WI9，2026-12-25）             |
| `SurfaceStoreApi`（`:332`）                       | `getState/subscribe/push/upsert/remove/setUncontrolledOpen/getUncontrolledOpen/clearUncontrolledOpen` | kernel（`entries` signal/数组 + 按 id 视图）                                                                                                                                                                                                             | `createSurfaceStore`——已退役（WI9，2026-12-25）          |

- zustand 依赖面（followups WI4 更新，2026-12-26）：`packages/flux-runtime` 的 `zustand` 依赖已随阶段 B signal 切换**移除**（deps + peer + lockfile；signal 实现 = alien-signals）。`packages/flux-bundle` 的 zustand peer **已移除**（followups WI4 兑现 WI11 的解绑子句）：xlang-debug-editor 已从 flux-bundle dist 解绑（host 按需注册，ai/graph 同型），flux-renderers-scheduling 的 gantt/barcode vanilla store 改为包内最小 store 工厂——flux-bundle dist 零 zustand 运行时 import，peer/devDep/vite external 正则一并删除。根 workspace 其余 `zustand` 为子系统范围外残留（见下行范围外清单），不从根 workspace 消失。WI9 已删旧 zustand store 实现；阶段 A 期间 zustand 仅存于 kernel 适配层内部（`kernel.ts`），WI11 换 signal 实现后连依赖一并移除。**范围外**：`flux-renderers-graph`、`flux-renderers-scheduling`（gantt/barcode 的包内工厂为私有 store 原语，非 zustand）、`spreadsheet-core`、`report-designer-core`、`word-editor-core`、`flux-xlang-debug` 等子系统自有的 zustand 用法（`graph-store.ts`/`debug-store.ts` 等）不在本次退役范围，另行评估；因此 `zustand` 不会从根 workspace 消失。
- `create*Store`（scope/form/page/surface）调用点最终归零：`scope-store.ts`、`form-store.ts`、`page-store.ts`、`surface-store.ts` 的 zustand 版删除。
- `createOwnedFormStore`（`form-store-owned.ts`）：并入 kernel 的 `scope.local` 区域视图（owner 前缀 `ownerId::path` 语义保留）。
- `createProjectedScopeStore`/`createProjectedOwnerScope`/`createProjectedInlineForm`/`createReadonlyScopeBinding`/`createDraftScopeStore` → 合并为 1 个 ProjectedScope 实现 + 1 个 readonly 变体。

## 4. 场景矩阵（逐场景落点）

| 场景                                             | 作用域形态                                                  | locals                                              | 写入                                         |
| ------------------------------------------------ | ----------------------------------------------------------- | --------------------------------------------------- | -------------------------------------------- |
| page / root                                      | Scope（root；`$page`）                                      | `$page`                                             | `scope.update/merge` + page store            |
| form（顶层）                                     | form store + Scope（`$form`）                               | `$form`                                             | `setValue(s)/batchUpdate`                    |
| 字段                                             | 共享 form Scope（不建子 scope）                             | —                                                   | `setValue`                                   |
| table 行                                         | ItemScope（isolate、rowKey 缓存）                           | `$slot.{record,index}`                              | `scope.merge(changedRoots)`                  |
| list / cards item                                | ItemScope（可缓存）                                         | `$slot.{item,index}`（或按 `bindings` 名）          | merge                                        |
| loop / recurse / tabs                            | fragment Scope（`$slot` frame，不建 store）                 | `$slot.{item,index,key,itemData...}`                | fragment bindings                            |
| combo / array-field / input-table                | ProjectedScope（无 store，投影到父 form `values[name][i]`） | `index`/`record`（`extraPayload`）                  | `parentForm.setValue` / `parentScope.update` |
| object-field / variant-field / condition-builder | ProjectedScope（`value`/`readOnly`/`variant` extra）        | `value`/`readOnly`/`variant`                        | `parentScope.update(name)`                   |
| picker                                           | Picker 自身 Scope + 弹层 surface                            | `$_picker.selection/rows`（本地状态 `scope.local`） | `scope.local.set` / surface                  |
| dialog / drawer                                  | `scope.surface()`（data→初始、params→locals）               | `$surface.params`                                   | —                                            |
| data-source                                      | 共享 Scope（`targetPath`/`mergeToScope`）                   | —                                                   | `scope.update(targetPath)` / `scope.merge`   |
| reaction                                         | 共享 Scope（`dependsOn` 优先）                              | —                                                   | 触发 action                                  |
| debugger                                         | 读 `ScopeStore` 快照（保留）                                | —                                                   | 只读                                         |

（完整 24 场景表与证据见主报告 §3 与证据附录。）

## 5. 分阶段与验收

### 5.1 阶段 A（语义等价的 zustand 实现 + 统一抽象，行为不变）

- **启动 gate**：阶段 A 以**人类确认「批准启动」**为 gate（T4-4 未越线不阻塞阶段 A——它是语义等价重构 + 索引优化，不是 signal 切换）；未获批准前不启动实现。

- WI1 契约冻结（对应 roadmap WI1）：落类型（`StateKernel`/`ScopeView`/`ItemScope`/`Locals`/`Computed`）+ 语义规范 + 差分测试清单（只定义类型与清单，不改实现）。
- WI2 kernel 适配层（zustand 内部；roadmap WI2）：先写失败测试（语义套件 15 用例 + 差分）；`ScopeStore` 换 kernel 实现；`scope.update/merge/replace` 走 kernel；实现 `local/LocalCell` 与 `computed` 基础原语（供 WI3/WI5/WI7 使用）。**不做 Z1/Z3**（归 WI13）。
- WI3 ScopeView 归一（ProjectedScope/readonly 合并）；WI4 ItemScope 统一；WI5 Locals；WI6 Surface；WI7 DerivedCell（`scope.computed` + `useScopeSelector`/`NodeRendererResolved` 迁 watch）；**WI12** 订阅消费者统一（`source-registry`/`reaction-runtime`/`renderer-reaction-handle`/`hook-subscriptions`，删剩余的 4 处手写 `scopeChangeHitsDependencies` 调用）；**WI13** 订阅索引优化（Z1/Z3，定义见 `docs/analysis/2026-12-23-zustand-baseline-optimization-analysis.md`）。
- WI8 验收（全量回归 + 差分 + 基准）；WI9 旧 state 层退役（只删旧 store 实现，`zustand` 依赖保持）；WI10 owner 文档同步；WI11 阶段 B signal 内核切换（gate，**切换后移除 zustand 依赖**）。
- **验收**：现有全量 `pnpm test` 绿；语义套件（glitch-free/等值剪枝/动态依赖/batch/dispose/cycle 15 用例）绿；ERP 实测的 95% 裸字段名、`$slot.record`、`args.data` handoff、`${id}` 行继承、`$_picker.selection` 全部保持；差分：同一操作序列新旧实现 `resolveNodeProps` 结果一致。
- **性能**：Z1/Z3 索引把扇出从 O(N) 降到 O(命中)；`loadAction`/`pickerPopup` 等 ERP 主力场景按 M5 三指标测 before/after。

### 5.2 阶段 B（signal 实现，可选，需过 gate）

- **启动 gate**：**T4-4 gate 越线判据命中（bench 页 + `performance.mark` + T4 后基线 + 交互型 change 占 16ms 帧 >30% 且节点 ≥40%）或人工裁决**。

- 只换 kernel 实现（signal）；调用方零改动；过 T4-4 gate（bench 页 + `performance.mark` + T4 后基线 + 交互型 change 占 16ms 帧 >30% 且节点 ≥40%）；全量回归。

## 6. 风险与不变量

| #   | 风险/不变量                                                                                                                                              |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **隐式裸名不可破坏**：95% ERP 表达式用裸字段名（行/表单/页 scope）；不得改成必须 `row.x`/`record.x`                                                      |
| 2   | **`$slot` 移出数据 payload**：`scope.readOwn()` 不再含 `$slot`；`get('$slot')` 仍返回 `{record,index}`；`$slot.record.name` 编译期符号照常               |
| 3   | **`$_crud.*`/`$_picker.*` 路径名不能改**：这是 schema 可见契约（`$_picker.selection`、`$_crud.<id>.query/...`）；只改底层存储（`scope.local`）           |
| 4   | **`$form/$crud/$page` 只读视图**：写这些 key 必须报错或忽略（现状只读）                                                                                  |
| 5   | **行 scope 继承链**：`${id}` 在 dialog loadAction 里依赖父行 scope 继承（861 处）；表面 scope 默认 `isolate:false` 不可变；`args.isolate:true` 才切断    |
| 6   | **`args.data` handoff**：`data → 内层 queryForm filter_<key>`（35 处）；surface `data` 初始 patch 语义保留                                               |
| 7   | **嵌套 `each` 裸名 shadowing**：内层同名变量覆盖外层（1 例）；`createItemScope` 的 locals 合并顺序要显式定义（内层优先）                                 |
| 8   | **订阅顺序/同步性**：listener 按登记序；通知同步（React batching 依赖）；不得引入微任务延迟                                                              |
| 9   | **`materializeVisible()`**：全量读是 wildcard 依赖（保守），语义保持                                                                                     |
| 10  | **`computed` 循环/重入**：fail-fast；不得死循环                                                                                                          |
| 11  | **阶段 A 不造 signal 图**：只做 deps 记录 + 命中过滤 + 相等比较；拓扑/剪枝留阶段 B                                                                       |
| 12  | **不得保留兼容层/开关/fallback/deprecation 期**（用户口径）；旧 `create*Store` 在阶段 A 同交付删除                                                       |
| 13  | **ERP 之外场景回归**：`variant-field`/`object-field`/`array-field`/`combo`/`condition-builder` 在 ERP 0 次，但 playground/component-lab 有测试，必须回归 |

## 6.5 行为等价差分测试清单（WI1 冻结；实现与执行归 WI2，先写失败测试）

**状态注记（WI9，2026-12-25）**：阶段 A 差分为验收工件，其 legacy 侧（旧 zustand store 链路）已随 WI9 legacy 退役删除（kernel-differential 整套件 + S-15 legacy 半边），验收证据版本钉死 06f3f751c；跨后端（signal）真形态断言宿主为 WI11。

**状态注记（WI11，2026-12-25）**：跨后端差分真形态已落地——`kernel-cross-backend-differential.test.ts`（stage-A zustand 副本 vs signal 后端，同操作序列 `resolveNodeProps` 逐项一致 + 六语义触发序一致 + ERP 红线双后端一致）；stage-A 侧载体为测试本地副本 `__tests__/stage-a-kernel-replica.ts`（D1，派生钉 06f3f751c），生产 `src/` 零 stage-A 残留；S-15 跨后端半边在 `kernel-semantics.test.ts` 转真（同 equals 双后端同决策）。

**状态注记（WI6，2026-12-26）**：图式轨落地后差分/语义证据复核通过且零测试修改——S-01…S-15 双后端全绿（`kernel-semantics.test.ts` 未动）、跨后端差分绿（`kernel-cross-backend-differential.test.ts` 未动）、消费面 characterization（`wi12-kernel-flush-stats-characterization` / `kernel-subscription-index` / `wi7-migration-lock` 等）零修改绿；S-15 同 equals 双后端同剪枝决策在图式轨下保持（剪枝时机在 kernel 层包装，边不参与剪枝）；S-11 cycle fail-fast 仍由 kernel `evaluating` 断言承载（alien-signals 边只读 root cell，不进入 kernel 求值栈，无双层抛错分歧）。新增具名钉 `__tests__/wi6-signal-graph-track.test.ts`（触发序双后端对拍 / dependencies 诊断面 vs 边导出 / 登记序+级联 BFS 图式轨钉 / equals 剪枝钉）。

**差分方法**：同一操作序列（初始化 → 一组写/batch/订阅/销毁步骤）分别在旧实现与 kernel 实现上运行，逐节点对比 `resolveNodeProps` 输出序列——两个实现产出的 props/meta 序列必须逐项一致，且 kernel 实现的订阅触发次数**不增**（语义等价 + 订阅面不放大）。旧实现即现网 zustand store 链路；kernel 实现即 WI2 起的 kernel 适配层。

**语义套件 15 用例**（对应 §5.1 验收口径）：

- S-01（glitch-free ×1）：batch 内连续写两个互相依赖的路径，订阅者在 batch 结束前不收到任何中间态通知（每个受影响 listener 恰好一次）。
- S-02（glitch-free ×1）：computed 链 A→B→C 级联写入后单次读取 `C.get()` 得到一致终态，不暴露中间值。
- S-03（等值剪枝 ×1）：`watch` 重跑结果 `Object.is` 相等时 listener 不触发（默认 equals）。
- S-04（等值剪枝 ×1）：`computed` 上游写入但重算值相等时，下游订阅者不收到通知、引用保持稳定。
- S-05（动态依赖 ×1）：`watch` fn 条件分支切换后，旧分支依赖的写入不再触发、新分支依赖的写入触发。
- S-06（动态依赖 ×1）：依赖集在重跑时整体替换（新增+移除路径混合），订阅面与最新一次求值读取集严格一致。
- S-07（batch ×1）：`batch(fn)` 嵌套归并到最外层边界，结束时每个受影响 listener 只通知一次。
- S-08（batch ×1）：batch 内 listener 级联写入排队到下一个 batch 边界，按登记序 BFS 处理，不递归（无栈溢出/无重入通知）。
- S-09（dispose ×1）：`subscribeDeps` 退订后同 key 写入不再通知该 listener，且不影响其它订阅者。
- S-10（dispose ×1）：`watch`/`computed.subscribe` dispose 后对象被切断依赖（后续写入不触发其求值，可被回收）。
- S-11（cycle ×1）：`computed` fn 重入自身 → fail-fast 抛错，不死循环、kernel 状态保持一致。
- S-12（untracked ×1）：fn 内对 kernel 外部数据（非 `get()` 读取）的访问不进入依赖集，其变化不触发通知。
- S-13（untracked ×1）：`materializeVisible()` 全量读等价于 wildcard 依赖（保守），任意写入触发（§6 不变量 9）。
- S-14（自定义 equals ×1）：显式 `shallowEqual` equals 下 props/meta 对象引用跨渲染保持稳定（`_lastPropsResult` 语义迁移）。
- S-15（自定义 equals ×1）：同一 `equals` 在 zustand 与 signal 两后端给出相同剪枝决策（跨后端差分）。

**ERP 红线断言清单**（差分运行时附加断言，§6 不变量 1/2/3/5/6）：

1. 裸字段名解析 ≥95% 表达式等价（不得要求 `row.`/`record.` 前缀）；
2. `$slot.record` / `$slot.index` 读取路径逐项一致（`readOwn()` 不含 `$slot`）；
3. `args.data` handoff（`data → 内层 queryForm filter_<key>`，35 处）行为不变；
4. `${id}` 继承链（861 处，surface 默认不 isolate）行为不变；
5. `$_picker.selection` / `$_crud.<id>.*` schema 可见路径读写等价（仅底层存储改为 `scope.local`）。

## 7. 关联文档

- 上位：`docs/architecture/frontend-programming-model.md`（`ScopeRef` 词法数据环境、七原语）
- 同级：`docs/architecture/dependency-tracking.md`（依赖语义）、`docs/architecture/scope-ownership-and-isolation.md`（继承/隔离）、`docs/architecture/table-row-identity-and-scope-performance.md`（行 scope 性能）、`docs/architecture/renderer-runtime.md`（React 集成）
- 依据：`docs/analysis/2026-12-23-state-store-usage-inventory-and-redesign-analysis.md`、`docs/analysis/2026-12-23-state-store-usage-inventory-and-redesign-evidence.md`、`docs/analysis/2026-12-23-state-store-abstraction-analysis.md`、`docs/analysis/2026-12-23-zustand-baseline-optimization-analysis.md`
- 待同步更新（实现后）：`docs/architecture/dependency-tracking.md` §1、`docs/architecture/renderer-runtime.md` 订阅描述、`docs/architecture/flux-runtime-module-boundaries.md` 模块归属、`docs/handbook/quick-reference.md`
