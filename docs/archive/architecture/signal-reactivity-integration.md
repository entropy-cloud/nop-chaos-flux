<!-- archived: 2026-12-23 — 废弃设计（superseded）: 用户裁定 signal 改造切换成本过高，改为在 zustand 基础上做优化；本设计不再生效，仅作历史参考。原路径 docs/architecture/signal-reactivity-integration.md。 -->

# Flux Signal Reactivity 集成设计

> 状态：草案设计（2026-12-23）
> 依据：`docs/analysis/2026-12-21-signal-reactivity-migration-research.md`（调研与原型验证报告）、`docs/architecture/dependency-tracking.md`、`docs/architecture/frontend-programming-model.md`、`docs/architecture/renderer-runtime.md`
> 前置裁决：`docs/research/2026-11-22-flux-tiered-improvement-design.md` 拒绝项 11/15、`docs/experiments/flux-pragmatic-adoptable-runtime-upgrades.md` 反干净重写、`docs/plans/2026-11-28-mmr-m5-static-analysis-perf-plan.md` T4-4 信号投影 gate（Deferred，reopen 条件见 §10）
> **用户约束（2026-12-23）**：项目尚未实际使用，**旧 state 管理（zustand 系）最终退役、只保留信号实现，不做双写兼容**——旧层在新层可靠替换前不退役，替换以「行为等价证明」为切换判据，不保留长期兼容路径；不保留 `zustand` 依赖。

## 0. 结论先行

1. **信号层是替换目标实现，不是重写原语**：`flux-core` / `flux-formula` / `flux-action-core` / `flux-compiler` / `flux-runtime` 当前零 React 引用；需要被替换的是 `zustand` 的“快照 + root 归一化 path 过滤 + 全量重解析”求值链，**最终只保留信号实现、旧 store 退役**（§2.1）。
2. **集成 alien-signals（MIT）作为内核**：不新写算法内核。通过一层 `flux-signal` 适配层吸收三处语义缺口（equals、写侧驱动、signal→scope 路径映射）。
3. **`ScopeRef` 契约保持不变**：`scope.get / has / update / merge / replace / store` 全部保留（语义与签名）；`ScopeStore` 保留为接口，**实现换为信号图**（`createSignalScopeStore` 替代 `createScopeStore`，后者退役）。
4. **`Value` 求值迁到 `computed`**：表达式求值从“手写 collector + 词根过滤 + 全量重解析”变为“一次求值自动收集依赖，值不变不传播”，形式化对应 `dependency-tracking.md` 的“语义不变、机制升级”。
5. **React 渲染层最后动**：阶段 A/B 期间 `NodeRendererResolved`、hooks、renderer JSX 全不动；只在 `useScopeSelector` / 节点订阅点换数据来源。**旧 store 的退役同样在 B 之后**（`zustand` 从 `flux-runtime` 依赖中移除）。
6. **性能目标不能绕过现有 gate**：是否启用信号层以 T4-4 gate（bench page + performance.mark + T4 后基线 + 交互型 change 占 16ms 帧 >30% 且节点 ≥40%）与本次切片的实测数据共同裁定；未达 gate 不启动实现，避免“先写代码再找理由”。

## 1. 为什么这样做（与既有裁决的关系）

### 1.1 已有裁决

- `docs/experiments/flux-pragmatic-adoptable-runtime-upgrades.md`：反对 clean-slate 重写，要求渐进吸收；本设计只改“状态传播机制”，不动原语模型。
- `2026-11-22-flux-tiered-improvement-design.md` 拒绝项 11“迁移 Solid/preact-signals”：本设计与该项**不冲突**——它拒绝的是“迁到组件框架的 signal 体系（SolidJS 等）”，本设计只使用**框架无关的 alien-signals 内核**（`signal/computed/effect` 三个函数），不引入组件框架、不替换 React。
- 拒绝项 15 / 拒绝清单 19：“T4-3 前启动信号重写”“无 profile 数据前落地浅比较”：本设计的启动条件 = T4-4 gate 命中 + T4-3 已落地（M5 已交付 T4-1/T4-2/T4-3）。
- T4-4 信号投影：当前 `Deferred / watch-only`，reopen 条件 = 越线判据命中 + gate 四条件。本设计提供 reopen 后的**可执行蓝图**，不抢先实现。
- `docs/research/2026-11-22-flux-metamodel-refactor-roadmap.md` §7 拒绝清单 19 同约束。
- **用户口径（2026-12-23）**：项目未实际使用，旧 state 管理最终退役、只保留最完善实现，**不考虑兼容**。因此本设计不保留“双写兼容层”作为长期形态；迁移结论是 **替换**（阶段 A 内完成切换，阶段 B 后移除旧 store），但**切换判据**仍是行为等价（现有全量测试 + 差分），避免把“未使用”误解为“可以带 bug 上线”。

### 1.2 与 `frontend-programming-model.md` 的七原语关系

| 原语              | 信号层做什么                                                                             | 不做什么                                      |
| ----------------- | ---------------------------------------------------------------------------------------- | --------------------------------------------- |
| `Template`        | 不动（编译仍产出 `TemplateNode`）                                                        | 不引入模板编译器                              |
| `ScopeRef`        | 仅实现其 `ScopeStore` 后备；`get/has/update/merge/replace` 语义保持                      | 不新增公开 scope API                          |
| `Value`           | 求值结果缓存从 `LeafValueState` 迁移为 `computed`；依赖收集从手动 collector 变为自动追踪 | 不改 `Value` 的公开形状、不求值时机（仍按需） |
| `Resource`        | `data-source` 订阅从 `scope.store.subscribe` 改 subscribe 信号                           | 不改生命周期、不改 `statusPath`               |
| `Reaction`        | `watch` 求值可走 `computed`，触发仍走现有 `reaction-runtime`                             | 不改 `when/debounce/once` 语义                |
| `Capability`      | 不动                                                                                     | —                                             |
| `Host Projection` | 不动（只读零拷贝基线保持）                                                               | —                                             |

## 2. 现状：哪些地方会被替换（精确落点）

| 关注点          | 现状落点                                                                                                      | 迁移落点                                                                                                                               | 类型                 |
| --------------- | ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| scope 快照存储  | `packages/flux-runtime/src/scope-store.ts:91` `createScopeStore`（zustand vanilla，`snapshot + lastChange`）  | `ScopeStore` 接口保留，实现换为 `createSignalScopeStore`；`createScopeStore`（zustand 版）退役，zustand 依赖移除                       | 实现替换（退役）     |
| scope 写入      | `packages/flux-runtime/src/scope.ts:179-293` `update/merge/replace`（`Object.is` diff + `setSnapshot`）       | 同一入口；`setSnapshot` 内额外向信号图提交 path/value                                                                                  | 内部实现             |
| 组合 scope      | `packages/flux-runtime/src/scope-composite.ts:87-232` `createCompositeScopeStore`（父→子传播）                | 组合关系映射到信号层父子作用域（parent signal → child computed/effect）                                                                | 内部实现             |
| 依赖收集        | `packages/flux-formula/src/scope.ts:26-66` `createScopeDependencyCollector` + `evaluator.ts:349-393` 两发射点 | 求值包在 `computed` 内：`scope.get()` 内 `track_dep` 自动收集                                                                          | 内部实现             |
| 叶子求值        | `packages/flux-formula/src/evaluate.ts:75-120` `evaluateLeaf`（`LeafValueState` 缓存）                        | `computed` 替代 `LeafValueState` 的 `initialized/lastValue/dependencies`                                                               | 内部实现             |
| 依赖聚合        | `packages/flux-runtime/src/node-runtime.ts:26-56` `mergeDependencySets` + `collectRuntimeDependencies`        | 信号图天然给出依赖集（或保留作诊断/调试面）                                                                                            | 内部实现（诊断保留） |
| 失效判定        | `packages/flux-runtime/src/scope-change.ts:196` `scopeChangeHitsDependencies`                                 | 节点订阅层（`NodeRendererResolved`）改为按信号值变化订阅                                                                               | 机制替换             |
| 节点订阅        | `packages/flux-react/src/node-renderer-resolved.tsx:112-139` `subscribe` + `useSyncExternalStoreWithSelector` | `NodeRendererResolved` 内部改用节点 computed + `useSyncExternalStore`（`useSyncExternalStoreWithSelector` 自身退役或仅作内部实现细节） | 机制替换             |
| hooks 订阅      | `packages/flux-react/src/hooks.ts:96-138` `useScopeSelector` + `hook-subscriptions.ts`                        | `useScopeSelector` 签名不变；内部 selector 订阅改信号（订阅源为信号图，`hook-subscriptions` 的 store 订阅路径退役）                    | 接口不变、实现替换   |
| form 订阅       | `packages/flux-runtime/src/form-store.ts:147,354` `subscribeToPaths`                                          | `createFormStore` 实现换信号（`FormStoreApi` 接口保留）；`subscribeToPaths` 保留为接口方法，内部由信号派生；zustand 依赖移除           | 实现替换（退役）     |
| reaction/source | `async-data/reaction-runtime.ts:110`、`source-registry.ts:174-192`                                            | `scope.store.subscribe` 接口保留；内部由信号图驱动（异步治理层语义不动）                                                               | 实现替换             |
| 调试/依赖图     | `nop-debugger/src` `recordReadEdge`、`static-seeding.ts`                                                      | 信号 `get` 钩子可给出真实读边；依赖图可从信号图导出                                                                                    | 诊断增强             |

**不改**：`flux-core`（除类型注释）、`flux-compiler`（编译产物不变）、`flux-action-core`、`flux-react-bindings`（`RenderOutput` 形态不变）、renderer JSX 体、`ui` 包。

### 2.1 旧 state 层退役清单（最终只保留信号实现）

用户口径：项目未实际使用、**旧 state 管理退役、不留兼容**。按依赖可见性分三类：

**(a) flux 自己的 4 个 zustand store —— 全部退役（替换实现，接口保留）**

| store         | 文件                                                                                    | 退役动作                                                | 接口归属                                                               |
| ------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------- |
| Scope store   | `packages/flux-runtime/src/scope-store.ts:91` `createScopeStore` + `scope-composite.ts` | 换成 `createSignalScopeStore` + 信号化组合作用域        | `ScopeStore`（`packages/flux-core/src/types/scope.ts`）不变            |
| Form store    | `packages/flux-runtime/src/form-store.ts:47` `createFormStore`                          | 换成信号实现；`FieldState` 路径/错误订阅改信号派生      | `FormStoreApi`（`packages/flux-core/src/types/runtime.ts:134`）不变    |
| Page store    | `packages/flux-runtime/src/page-store.ts:5` `createPageStore`                           | 换成信号实现（`data`/`refreshTick` 信号）               | `PageStoreApi`（`packages/flux-core/src/types/runtime.ts:324`）不变    |
| Surface store | `packages/flux-runtime/src/surface-store.ts:5` `createSurfaceStore`                     | 换成信号实现（`entries` 列表信号 + 按 id 的坐标式访问） | `SurfaceStoreApi`（`packages/flux-core/src/types/runtime.ts:332`）不变 |

删除判据：4 个 `create*Store` 的 zustand 实现删除；`packages/flux-runtime/package.json` 的 `zustand` 依赖移除；`packages/flux-bundle/package.json` 的 `zustand` peer/依赖接应（`@nop-chaos/flux` 的 `use-sync-external-store-shim` 中 zustand 相关部分）一并清。

**(b) flux 外部/设计器侧的 zustand 使用者 —— 不在本次范围内，但需登记**

`packages/flux-renderers-scheduling/src/gantt/gantt-store.ts`、`packages/report-designer-core/src/core.ts`、`packages/spreadsheet-core/src/core.ts`、`packages/word-editor-core/*`、`packages/flux-xlang-debug/*`、`packages/page-designer-renderers/src/use-designer-session.ts`、`packages/flux-renderers-scheduling/src/barcode-input/utils/barcode-queue-utils.ts` 等（**共 10+ 文件**）是独立子系统自己的 store，不属于 Flux 状态核。它们不随本迁移动；若未来要统一信号，列为独立 work item（本 roadmap 不覆盖）。**注意**：这些包仍会 import zustand，所以 zustand 不会从根 workspace 消失——"退役"指的是 flux 状态核不再依赖它。

**(c) 公开 API 表面的旧概念（不删，但标为派生/诊断）**

- `ScopeChange` / `ScopeDependencySet` / `collectRuntimeDependencies` / `scopeChangeHitsDependencies`：保留（debugger、诊断、`useScopeSelector` 的 `paths` hint、静态投影对照需要）；标为“诊断/兼容面”，不再是失效判定主路径。
- `useSyncExternalStoreWithSelector` fork：若节点订阅改走 `useSyncExternalStore` 直接读 computed，则该 fork 可退役（先确认无其他调用点）。
- `dispatch`/`action`/`capability` 等与 state 无关的，不动。

**(d) 切换判据（不是双写兼容，而是替换前的等价证明）**

1. 同一 `scope` 操作序列 → 旧实现 vs 新实现的 `resolveNodeProps` 结果逐字节一致（差分测试）；
2. 现有全量 `pnpm test` / e2e 全绿（行为等价，不因“未使用”降低门槛）；
3. 切换方式：旧 store 代码在一个交付内删除（不留 `if (useSignal)` 开关、不留 fallback、不留 deprecation 期）。

## 3. 目标架构

### 3.1 新增包 / 模块

| 名称                                               | 归属                                                                                                     | 职责                                                                                                              | 依赖            |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | --------------- |
| `flux-signal`（新包或 `flux-runtime/src/signal/`） | `flux-runtime`（不走新包，减少包边界成本；或新包 `@nop-chaos/flux-signal` 若需被 `flux-react` 直接引用） | 封装 alien-signals：`signal/computed/effect/batch`、equals-aware computed、scope-path→signal 映射、引用计数与清理 | `alien-signals` |
| `flux-signal-adapter`（同包内模块）                | 同上                                                                                                     | `ScopeRef` `ScopeStore` 接口适配（`createSignalScopeStore`）                                                      | flux-core types |

**包边界建议**：放 `packages/flux-runtime/src/signal/`（内部模块），因为：

- `flux-runtime` 已拥有 `ScopeStore`/`ScopeRef` 实现（`scope.ts`, `scope-store.ts`）；
- `flux-react` 只通过 `@nop-chaos/flux-runtime` 公开导出访问，不需要新包；
- 新包需要 `vite.workspace-alias.ts`、root `tsconfig.json` 引用、`workspace-manifest-deps` 门禁同步——留到如果外部也需要直接使用信号原语时再拆。

### 3.2 信号图模型

```text
ScopeRef (词法作用域)          Signal Graph (响应式内核)
 ┌─────────────────┐           ┌──────────────────────────────────┐
 │ own store       │  snapshot  │ signal(path)                     │
 │  items[3].price ├──────────►│   → value                        │
 │  total          │  update   │ computed(fn)                     │
 │  user           │  path/v   │   → derived (自动依赖)            │
 └─────────────────┘           │ effect(fn)                       │
                               │   → 订阅者（节点/useScopeSelector）│
                               └──────────────────────────────────┘
```

**映射粒度 = 路径叶子**（`items.3.price`、`user.name`），不是整个 scope：

- **路径→signal 的注册表**：`ScopeSignalRegistry`
  - `getOrCreate(scopeId, path)`：首次读写时创建 `Signal<unknown>`；
  - `pathKey = scopeId + '\0' + normalizePath(path)`；
  - 写入 `scope.update(path, v)` → `registry.signalFor(scopeId, path).set(v)` + 沿父路径/祖先路径触发（如写 `items.3.price` 需让 `items.3`、`items` 的读取者感知）；
  - **祖先语义**：signal 层级 = 读路径**前缀**。父路径读（`items`）依赖其所有后代写入；实现选择（见下）。

### 3.3 祖先 / 后代依赖的实现选择

现有语义是 **root 归一化**（写 `user.name` 命中依赖 `user` 的读者；`user.name` 写不命中依赖 `user.profile` 的读者）。信号层要保留这个语义有两种做法：

| 方案                      | 做法                                                                                                                    | 优点                                 | 缺点                                                             |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | ---------------------------------------------------------------- |
| **A. 路径前缀链**（推荐） | 每个路径节点有 signal；读 `user` 时同时读 `user` 的“子树版本计数器”；写 `user.name` 递增 `user` 与 `user.name` 的计数器 | 精确、无广播；与 root 归一化语义一致 | 需要维护祖先链；写路径要更新所有前缀                             |
| B. 根信号 + 字段 signal   | 只按 root 建信号（`user`），写任何子路径写 `user` 整个对象                                                              | 实现最简，语义与现有一致             | 粒度仍是 root 级，失去“节点级精确”收益；与 P1 切片（路径级）不符 |

**推荐 A**：`PathSignalNode = { path, signal, subtreeVersion, children }`；`read(path)` 读 `signal(path)`（叶子值）+ `subtreeVersion(path)`；`write(path, v)` 更新 `signal(path)` 并向所有祖先 `subtreeVersion` 递增（祖先数量 = 路径深度，通常 1–5，O(depth)）。

> 重要：A 方案下 `scope.get('user')` 在 `computed` 内被调用时，读的是 `user` 的根 path signal；`scope.get('user.name')` 读的是 `user.name` signal + 其祖先 `subtreeVersion`。依赖集自动成为“写点 → 读点前缀”的精确集合，与 `scopeChangeHitsDependencies` 语义等价但更细。

### 3.4 值求值（`Value`）的迁移

现状：`evaluateLeaf` 每次执行 `compiled.exec` → 手动 `collector` → 保存 `LeafValueState{lastValue, dependencies}`。

目标：

```ts
// 每个 LeafValueState 对应一个 computed（惰性或按需）
const leafComputed = computed(equals, () => {
  const ctx = createEvalContext(scope); // 其 get() 内部做 track_dep
  return node.compiled.exec(ctx, env);
});
```

- **第一次读取**：执行 `exec`，自动收集 `scope.get/has/materialize` 读到的路径（`EvalContext` 方法内部调用 `trackDep(path)`，等价于原 `collector.recordPath`）；
- **依赖写入**：`scope.update` 写 path → 对应 signal 变化 → `computed` 标 dirty；
- **读取时**：`computed` 值未变（`equals`）→ 下游不重算（等值剪枝）；`LeafValueState.lastValue` 可退役或仅作诊断；
- **`dependencies`**：可继续生成（从信号图导出）用于 debugger/诊断；`ScopeDependencySet` 类型保留。

**求值时机**：`Value` 仍按需（节点解析时读），不改成 eager；`computed` 的 pull 语义天然匹配。

### 3.5 节点级订阅（`NodeRendererResolved`）

现状（`node-renderer-resolved.tsx:107-139`）：

```
subscribe = scope.store.subscribe(change => {
  if (scopeChangeHitsDependencies(change, node.metaDependencies) || ...propsDependencies) listener()
})
getSnapshot = () => scope.store.getLastChange()
useSyncExternalStoreWithSelector(subscribe, getSnapshot, getSnapshot, getNodeResolution, equality)
```

目标（阶段 B）：

```
nodeComputed = useMemo(() => computed(equals, () => ({
  meta: runtime.resolveNodeMeta(node, scope, nodeState),
  resolvedProps: runtime.resolveNodeProps(node, scope, nodeState),
})), ...)
useSignal(nodeComputed)  // 等价 useSyncExternalStore(getSubscriber(nodeComputed), () => nodeComputed())
```

- `resolveNodeProps` 内部 `evaluateCompiledValue` 走 `scope.get` → 自动进入当前 `computed` 的依赖收集（`activeSub`）；
- `useSignal` 仍用 `useSyncExternalStore`（React 19 要求）读取 `computed` 值；变化时 React 重渲染；
- `scopeChangeHitsDependencies` 可退役（或保留为诊断断言：节点依赖集 vs 信号图依赖集一致性测试）；
- **注意**：`nodeState` 的 `propsDependencies/metaDependencies` 仍存在（诊断/兼容），但不再用于失效判定。

### 3.6 组合作用域（`createCompositeScopeStore`）

现状：子 scope 订阅 own + parent 两个 store，parent 写时按“root 归一化”传播给子。

目标：把组合关系映射为信号图的父子关系：

- 子 scope 的 `get(path)` 在信号层解析：先查 own 的 `PathSignalNode`，若不存在再向 parent 查（与 `resolveScopePath` 相同）；
- `isolate` 时不查 parent；
- parent 的 signal 写入自然触发子 scope 上读取它的 `computed`（因为 `get` 内 `track` 的是实际被读的节点的 signal）；
- 不需要 `scope-composite.ts` 的 listener 扇出与 `parentChangeFullyShadowed` 特判（语义由路径解析 + `track_dep(nodeId)` 保证）。

### 3.7 hooks

- `useScopeSelector(selector, equality, options)`：**签名不变**。内部从“订阅 store 的 `ScopeChange`”改为“订阅 selector 的 `computed`”：
  - selector 第一次执行时记录读到的 signal（在 `computed` 内）；
  - 依赖变化时 `useSyncExternalStore` 的 `subscribe` 回调触发；
  - `options.paths` 保留为“预过滤 hints”——可转成“显式预订阅这些 path 的 signal”，减少首次求值前的订阅建立成本。
- `useRenderScope()`、`useCurrentForm()` 等不变。
- `useCurrentForm` 的表单 store 在阶段 A 已换信号实现（§2.1）；其 `subscribeToPath(s)` 方法保留为接口，内部由信号派生。

## 4. 关键设计决策与理由

### D1. 为什么用 alien-signals 而不是 Vue reactive / Solid signals / 自研

| 候选                    | 否决/采用理由                                                                                                        |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Vue `reactive`（Proxy） | 依赖 Proxy，MoonBit 不可移植；值与拓扑耦合；性能基准上 alien-signals 3.6 已取代                                      |
| Solid `createSignal`    | 与 JSX 编译深度耦合（`createMemo` 的 owner 体系），拆出来要重建 owner 模型                                           |
| 自研                    | 报告 §5.4 的 6 类陷阱 + 30 个语义用例证明了成本；alien-signals 是 MIT、小、Vue 3.6 内核、基准第一                    |
| preact signals          | 备选；`asyncComputed/createModel` 可选；但本设计不需要，且 API 绑定 `.value` 与 `get()/set()` 差异不大               |
| **alien-signals**       | **采用**：函数式 `signal/computed/effect` + `createReactiveSystem()` 允许薄封装；核心无 Array/Set/Map、可迭代化；MIT |

### D2. 路径→signal 注册表的生命周期

- **创建时机**：`scope` 创建时不为所有路径建 signal（数据未知）；**首次 `get` 或 `update`** 时 `getOrCreate(scopeId, path)`。
- **释放**：`scope.dispose()` 时遍历 `registry` 清理该 scope 的 signal 与 effect；子 scope dispose 只清 subtree。
- **共享**：`ScopeSignalRegistry` 挂在 `RendererRuntime` 上（runtime 级别）；多个 scope 共享 registry，按 `scopeId + path` 隔离。
- **内存**：每个 scope 的路径数量 = 实际被读/写的路径；无订阅者的 signal 可在 effect 清理时由引用计数回收（或保留至 scope dispose）。**先保留**（实现简单），记为 watch-only 的优化项。

### D3. 脏值 / 批量提交语义

- `scope.update()` 单路径写 → 一个 `signal.set`；`scope.merge()` 多路径 → `batch(() => signals.set(...))` 保证下游只跑一次；
- 现有 `setSnapshot` 的 `lastChange` / `commitId` / `revision` 保留：`ScopeChange` 仍产生（供 diagnostics/debugger/`useScopeSelector` 的 options.paths），但**不再作为失效判定输入**；
- `flush` 时机：`signal.set` 同步 flush（alien-signals 语义）→ 与现有 `setSnapshot` 同步通知一致；React 19 的自动批处理仍有效；
- `startTransition` / StrictMode 交互：需要验证（见风险）。

### D4. equals 语义

- `alien-signals` 的 `computed` 无 equals 选项 → 统一 `computed(fn, equals)` 包装，默认 `Object.is`；节点 `props` 稳定化用 `shallowEqual`（通过 `equals` 传入）；
- 数组/对象值：默认 `Object.is`（与现有 `LeafValueState` 的 `Object.is` 一致）；需要浅比较的消费者显式传 `equals`；
- 写入侧 `signal.set` 默认 `Object.is`：`scope.update` 已有 `Object.is` 检查（`scope.ts:183-186`），保持。

### D5. `ScopeRef` 接口不新增公开面

- 不新增 `scope.signal` / `scope.subscribePath` 等公开 API；信号是内部实现；
- 若要给 host/debugger 暴露，放 `RendererRuntime` 内部诊断接口，并遵守 `flux-core` 公开导出面 `ask-first` 规则；
- `ScopeStore` 的 `subscribe/getSnapshot` 保留（外部 debugger/host 依赖），底层由信号实现。

## 5. 影响面清单

| 文件/模块                                            | 改动                                                                                              | 阶段      |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------- | --------- |
| `packages/flux-runtime/src/scope-store.ts`           | 实现换 `createSignalScopeStore`；删除 zustand 版 `createScopeStore`                               | A         |
| `packages/flux-runtime/src/scope.ts`                 | `update/merge/replace` 写路径 → signal 提交；`get` → track                                        | A         |
| `packages/flux-runtime/src/scope-composite.ts`       | 组合作用域信号化                                                                                  | A         |
| `packages/flux-formula/src/scope.ts`                 | `EvalContext` 记录 → `track_dep`                                                                  | A         |
| `packages/flux-formula/src/evaluate.ts`              | `evaluateLeaf` → `computed`                                                                       | A         |
| `packages/flux-runtime/src/node-runtime.ts`          | `resolveNodeProps/Meta` 在 computed 内；依赖集诊断导出                                            | B         |
| `packages/flux-react/src/node-renderer-resolved.tsx` | 节点订阅 → `useSignal(computed)`                                                                  | B         |
| `packages/flux-react/src/hooks.ts`                   | `useScopeSelector` 实现替换（签名不变）                                                           | B         |
| `packages/flux-react/src/hook-subscriptions.ts`      | 保留或移除（`subscribe` 实现变化）                                                                | B         |
| `packages/flux-runtime/src/scope-change.ts`          | 保留（仅诊断面）；失效判定不再调用                                                                | B         |
| `packages/flux-runtime/src/async-data/*`             | source/reaction 订阅接信号（`scope.store.subscribe` 接口保留）                                    | C         |
| `packages/nop-debugger/*`                            | 可选：依赖边从信号图导出                                                                          | C（可选） |
| `packages/flux-runtime/src/form-store.ts`            | 实现换信号（`FormStoreApi` 接口保留、`subscribeToPaths` 保留签名、内部信号派生）；删除 zustand 版 | A         |
| `packages/flux-runtime/src/index.ts`                 | 导出是否变化？**无新增**（内部模块）；`createScopeStore` 若在 index 导出需确认无外部消费者后移除  | A         |

**不是改动的**：`flux-core`（无）、`flux-compiler`（无）、`flux-action-core`（无）、`flux-react-bindings`（无）、renderer 包（阶段 C 前无）、`ui`（无）。

## 6. 注意事项（风险与约束）

### 6.1 必须委托给适配层处理的行为

1. **effect 构造内自写不收敛**（真库实测，见报告 §5.2）：reaction 型的“写回再触发”链需要外部/批次驱动；`reaction-runtime` 若迁移到 effect，必须保持现有 `scheduleReaction` 的微任务批处理语义，不能依赖 effect 自驱动。
2. **equals 缺口**：所有需要 `shallowEqual` 的 computed 必须走 `computed(fn, equals)` 包装；禁止裸 `alien-signals.computed`（统一出口在 `flux-signal`）。
3. **版本锁定**：`alien-signals@3.x` 仍在活跃迭代（flags 语义随版本变）→ `package.json` 锁 `~3.2.x`，并保留 §5.2 行为对照测试作为升级门禁。
4. **循环检测**：`abort` 在 MoonBit 原型里是 fail-fast；JS 侧 `alien-signals` 用 `Recursed` 标志，不一定抛错。`flux-formula` 的循环表达式需要映射为可诊断错误（现有 `MAX_EVAL_DEPTH` / `reportRuntimeHostIssue` 保持）。
5. **无 `materialize()` 整 scope 读的语义**：现有 `materializeVisible()` 返回全量快照；信号层必须保留此 API（读全部 path，等价于“依赖所有当前已知 path + wildcard”）。不然 `useScopeSelector` 某类调用会行为变化。
6. **`ScopeChange` 诊断面**：`paths/sourceScopeId/kind/revision/commitId/origin` 仍要生成——debugger、`useScopeSelector` 的 `paths` 选项、`async-data` 的自写过滤都依赖它。信号化后由 `scope.update` 继续构造（不经过 `scopeChangeHitsDependencies`）。

### 6.2 React 19 / StrictMode / 测试环境

- `useSyncExternalStore` 的 `getSnapshot` 必须返回稳定引用（computed 值 + `equals` 包装；不要每次返回新对象）。
- StrictMode 双跑：`computed` 的 subscribe/unsubscribe 要幂等；`scope.dispose()` 的 defer（`renderer-runtime.md`：`useDeferredDispose`）不能破坏信号清理。
- `startTransition` 与信号同步 flush 的交错：先让 `useScopeSelector` / 节点订阅保持同步 flush（与现有 zustand 同步通知一致），避免引入异步调度（不在本设计范围）。
- 测试：现有 e2e/单测大量依赖 `scope.store.subscribe` 触发的同步通知；替换以现有测试为行为基线（差分测试：同操作序列新旧实现结果一致），**不是双写兼容**——旧实现只在切换前用于差分对照，切换后删除。

### 6.3 不能破坏的既有约束

- `docs/architecture/renderer-runtime.md`:「Render phase must stay side-effect free」——信号 `get()` 只读，不写。
- 「Runtime-owned React boundaries must allocate owner resources only after commit」——信号注册表的创建要在 `scope` 创建时/commit 后，不在 render 中惰性建（或惰性建但幂等、可预期）。
- 「Scope identity and lifecycle must stay stable」——`scope.id` 不变；信号 registry 随 scope dispose 清理。
- `flux-runtime-module-boundaries.md`: 「Runtime-facing reactive contracts must be subscription-first」——`ScopeStore.subscribe` 必须继续存在并工作。

### 6.4 验证 / 回归门禁

- 语义套件（调研原型中的 15 个语义用例，见调研报告 §5.1 与 `docs/analysis/2026-12-21-signal-reactivity-migration-research.md` 附件清单）提升为 `flux-signal` 的正式单测（packages 内，随阶段 A 交付）；
- 差分测试：同一 `scope` 操作序列下，旧 zustand 路径与新信号路径产生相同的 `resolveNodeProps` 结果、相同的订阅触发次数上限；
- 基准：`flux-slice.ts` 切片在真实页面复现（T4-4 gate 的输入数据）。

## 7. 分阶段迁移（与 roadmap 对齐）

| 阶段                                   | 范围                                                                                                                                                                                                              | 交付                                                                                      | 判据                                   |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | -------------------------------------- |
| **A. 内核与适配替换**                  | `flux-signal` 模块 + `ScopeSignalRegistry`；`ScopeStore` 实现换 `createSignalScopeStore`（旧 `createScopeStore` 删除）；`scope.update/get` 走信号；**4 个 zustand store 全换信号实现**（scope/form/page/surface） | 包内单测 + 语义套件；scope/form/page/surface 单测全绿；差分（新旧同序列）通过后删除旧实现 | 行为等价（差分）+ 全部测试绿；无兼容层 |
| **B. 求值与节点订阅切换**              | `evaluateLeaf` → computed；`NodeRendererResolved`/`useScopeSelector` 改信号；`useSyncExternalStoreWithSelector` 退役                                                                                              | 阶段 A 判据 + 现有 flux-formula/flux-react 测试全绿 + P1 切片指标在真实页面复现           | 节点更新精确、无 glitch、性能不回归    |
| **C. 外部订阅与诊断**                  | `async-data` 订阅、`nop-debugger` 读边；`ScopeChange`/`ScopeDependencySet` 保留为诊断面                                                                                                                           | 按需                                                                                      | 低风险增量                             |
| **D. MoonBit 内核（可选，与 C 并行）** | 按报告 §8 的 arena 模式 + 语义规格                                                                                                                                                                                | 独立仓库或包；语义套件全绿                                                                | 不阻塞 A/B                             |

**切换策略（替换而非双写）**：

1. 阶段 A 先落新实现 + 差分测试（用旧实现的结果做对照，**旧实现不进入生产运行路径**）；
2. 差分通过后，同一交付内删除旧 `create*Store` 实现与 `zustand` 依赖（不留开关、不留 fallback）；
3. 若差分暴露差异，修到等价再切，不靠“未使用所以跳过”；
4. 阶段 B 后再删 `useSyncExternalStoreWithSelector` fork 与 `hook-subscriptions` 的 store 订阅路径（如无其他调用者）。
5. 外部子系统自己的 zustand（gantt/spreadsheet/word/report 等，§2.1(b)）**不在本切换面**。

## 8. 待决问题（需在计划阶段裁定）

1. **祖先链方案的实现细节**：`subtreeVersion` 递增是否影响写路径性能？路径深度平均多少？（需在基准上测）
2. **`materializeVisible()` 的信号化**：全量读直接依赖所有 path（`*`）会失去精确性；是否改为“读时记录当前已注册的 path 集合 + 未注册 path 视为 wildcard”？
3. **`ScopeChange` 是否在阶段 B 后继续作为 `useScopeSelector(paths)` 的预过滤**？若信号本身足够快，`options.paths` 可保留但仅作“提前订阅”。
4. ~~form-store 是否在阶段 B 一并改~~ → **已定：阶段 A 换信号实现（§2.1）**；`subscribeToPaths` 方法保留签名。
5. **debugger 的 `recordReadEdge`**：信号 `get` 钩子可提供真实读边，需不需要在阶段 A 就接？

## 9. 与现有文档同步要求

- 本设计落地后，更新 `docs/architecture/dependency-tracking.md`（“当前架构”一节改为信号实现；`ScopeDependencySet` 仍保留为诊断面）。
- 更新 `docs/architecture/renderer-runtime.md` 的订阅描述（`useSyncExternalStoreWithSelector` 的 store 来源变化）。
- 更新 `docs/architecture/flux-runtime-module-boundaries.md` 的 `flux-runtime` 模块表（新增 `src/signal/`）。
- `docs/analysis/2026-12-21-signal-reactivity-migration-research.md` 的 §9 结论作为本设计的输入（不修改历史报告）。

## 9.5 备选路径对比：React 19 + alien-signals vs Preact + @preact/signals

> 本节为实测对比（esbuild 别名打包 + happy-dom + 真实 npm 包；原型工件在临时目录，不纳入长期引用）。

### 9.5.1 结论

| 维度            | React 19 + alien-signals                                                                                                                                                  | Preact 10 + @preact/signals                                                                                                                      |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 信号集成方式    | **显式桥**：signal→`useSyncExternalStore`→React 重渲染；或细粒度 `<Bind>` effect 直写 DOM                                                                                 | **内建**：Preact 的 compat 层与 `@preact/signals` 共享内部状态，组件读 `signal.value` 自动重渲染（实测：`count.value=5` → DOM 更新，无需任何桥） |
| 信号语义        | alien-signals push-pull（glitch-free、等值剪枝）                                                                                                                          | @preact/signals push-pull（同族；无 equals 选项，同 alien）                                                                                      |
| 第三方生态      | 原生（@base-ui/react、react-day-picker、cmdk、recharts、sonner、lucide-react、@tanstack/react-query、react-i18next、@xyflow/react、embla-carousel-react、zustand 全兼容） | **实测 11/11 库在 `preact/compat` 别名下渲染成功**（esbuild alias react→preact/compat；htmlLen 与 React 基线一致）                               |
| 性能            | React 19 ~45KB gz；并发特性（transitions/Suspense 可选）                                                                                                                  | Preact ~3.5KB gz；无并发特性                                                                                                                     |
| 迁移成本        | 零（现状）                                                                                                                                                                | **需切 React→Preact**：jsx import、alias、`@types/react`→`preact` 类型、React 19 专有 API 改写法、e2e 全量回归                                   |
| React 19 新 API | use/useOptimistic/Server Components 可用                                                                                                                                  | **不支持**（compat 层无对应）                                                                                                                    |
| 风险            | 信号需自写薄封装（equals、路径→signal）                                                                                                                                   | compat 兼容层边界外的库（未测：react-router-dom@7、react-markdown、tiptap、@xyflow/react）未知；`useSyncExternalStore` 在 compat 中为模拟实现    |

### 9.5.2 实测数据

**方法**：Node + happy-dom + 真实 npm 包（与 nop-chaos-next 同版本线）；基线 = React 19.2.4 + react-dom/client；实验 = esbuild 打包（alias react→preact/compat、react-dom→preact/compat、react-dom/client→preact/compat/client、react/jsx-runtime→preact/jsx-runtime）+ preact 10.29.8。

- **React 19 基线**：11/11 库渲染成功（`react-day-picker@9`、`react-resizable-panels@4.9`、`cmdk@1`、`embla-carousel-react@8.1`、`@base-ui/react@1.3`、`@tanstack/react-query@5.96`、`react-i18next@17`、`recharts@3.8`、`sonner@2`、`lucide-react@1.17`、`zustand@5`）。
- **preact/compat 别名**：**11/11 渲染成功**，htmlLen 与基线一致（原始记录见调研原型目录 `_tmp/signal-research/preact-test2/`，临时参考不纳入长期引用）。
- **@preact/signals in compat**：组件直接读 `count.value`，`count.value = 5` 后 DOM `v=5, d=10`（自动重渲染，无需 `useSyncExternalStore` 桥）。
- 测试前曾用 Vite resolve.alias 跑出“大批失败”，原因是 Vite 的 `resolve.alias` 不重写第三方库内部 `require('react')`，导致 hooks 双实例——**是测试方法问题，不是 Preact 不兼容**；改用 esbuild 全量打包别名后 11/11 通过。

### 9.5.3 对 nop-chaos-next 第三方库兼容性的判断

nop-chaos-next 实际依赖（`apps/main` + `flux-lib/ui` + `packages/core` 的 package.json）：

| 库                                            | Preact compat 实测 | 备注                                                                              |
| --------------------------------------------- | ------------------ | --------------------------------------------------------------------------------- |
| `@base-ui/react`                              | ✅                 | 依赖 @floating-ui/react-dom / use-sync-external-store / tabbable，均走 react 别名 |
| `react-day-picker`                            | ✅                 |                                                                                   |
| `react-resizable-panels`                      | ✅                 | 需要 DOMRect（happy-dom 有）                                                      |
| `embla-carousel-react`                        | ✅                 |                                                                                   |
| `cmdk`                                        | ✅                 |                                                                                   |
| `@tanstack/react-query`                       | ✅                 |                                                                                   |
| `react-i18next` / `i18next`                   | ✅                 | i18next 本身框架无关                                                              |
| `recharts`                                    | ✅                 |                                                                                   |
| `sonner`                                      | ✅                 |                                                                                   |
| `lucide-react`                                | ✅                 |                                                                                   |
| `zustand`                                     | ✅                 | 但 zustand 在 flux 侧将退役（§2.1）                                               |
| `react-router-dom@7`                          | 未测               | 需验证（next 的 main app 用）                                                     |
| `@xyflow/react@12`                            | 未测               | 需验证（next 的 main app 用）                                                     |
| `echarts`                                     | 框架无关           | 不受影响                                                                          |
| `react-markdown`/`@tiptap/react`（flux 侧用） | 未测               | 需验证                                                                            |

**结论**：nop-chaos-next 当前第三方 React 库**基本都能在 Preact compat 下工作**（12 个已实测 11 个通过，1 个 zustand 本就退役）；未测的 3 个（react-router-dom、xyflow、tiptap/react-markdown）需补测。

### 9.5.4 是否建议切到 Preact

**不推荐作为本迁移的一部分**，理由：

1. **收益不匹配**：本迁移的目标是「信号内核替换」（P1 切片 50 倍重算削减），这不需要换 React 框架；Preact 的收益（包体 ~40KB、signals 内建）是另一条独立主线，可另行评估。
2. **成本与风险**：切 Preact = 全仓 React→Preact 迁移（jsx import、类型、React 19 专有 API、e2e 全量回归、未测库验证），与信号迁移叠加会放大回归面。
3. **信号桥差异不大**：React 侧用 `useSyncExternalStore` 桥接已足够（P0/P1 已验证），Preact 的“signals 自动重渲染”省的是几十行桥接代码，不是核心收益。
4. **React 19 专有特性**：仓库已投入 React 19（Compiler、React 19 legacy API gate、e2e 台账），切换会丢失这些。

**建议**：若未来要做，作为独立 roadmap（`preact-migration-roadmap`）；当前信号迁移按本设计走 React 19 路线。

## 10. 退出 / 重开条件

本设计**不自行启动实现**，启动的 gate 沿用 T4-4：

- bench 页 + `performance.mark` + T4 后基线 + 交互型 change 占 16ms 帧 >30% 且节点 ≥40%；
- 或 human 明确裁决（如性能回归/新需求触发）。

若 gate 未命中：本设计保持为「蓝图」，roadmap 的 WI 置为 `deferred/watch-only`（见对应 roadmap），不进入实现队列。
