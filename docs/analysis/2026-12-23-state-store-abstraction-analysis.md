# 状态管理最小封装层可行性分析（zustand / signal 双底层）

> 日期：2026-12-23
> 状态：analysis（调研分析，非设计/非计划）
> 关联：`docs/analysis/2026-12-23-zustand-baseline-optimization-analysis.md`、`docs/archive/architecture/signal-reactivity-integration.md`（已废弃）、`docs/architecture/dependency-tracking.md`、`docs/architecture/renderer-runtime.md`、`docs/architecture/frontend-programming-model.md`

## 0. 结论先行

| #   | 问题                                                      | 结论                                                                                                                                                                                                                                                                                                                                       |
| --- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | **flux 现在有没有"依赖精确的监听"这个抽象？**             | **有，但是手工形态**：`scopeChangeHitsDependencies(change, dependencies)` 已经被 7 处手写消费者使用（`node-renderer-resolved.tsx:113-114`、`hook-subscriptions.ts:225`、`source-registry.ts:275`、`reaction-runtime.ts:442`、`renderer-reaction-handle.ts:185`）。它就是一个依赖精确的订阅谓词——只是没被收敛成 API。                       |
| 2   | **能不能把它变成一个统一抽象，重构各处对 store 的使用？** | **能，而且这是有价值的**：定义一个 `subscribeByDeps(scope, deps, listener)`（或 `createScopedSubscription`）把"订阅 + 依赖匹配 + 反订阅"收在一个入口；各处调用从"提示订阅 + 手写 if"改成一次声明。**这个抽象与底层实现无关**——zustand 下面就是 `store.subscribe + scopeChangeHitsDependencies`；signal 下面是 `computed/effect` 的依赖边。 |
| 3   | **这样是不是就让底层可换了？**                            | **是，分两阶段**：阶段 A 把各处重构到统一契约 + 语义等价的 zustand 实现（行为不变）；阶段 B 只换实现（signal 的 `signal/computed/effect` 依赖路由），**调用方零改动、立刻拿性能**。因为"依赖精确的监听"是**上层契约**（声明"我关心这些 path"），不是底层语义。                                                                             |
| 4   | **工作量与风险**                                          | 中低：契约定义 + 8–10 处调用点改造 + 测试；不需要改 store 实现本身。风险点见 §5（谓词依赖集从哪来、退订正确性、与 `useSyncExternalStore` 的衔接；阶段 A zustand 实现保持薄、不造图）。                                                                                                                                                     |
| 5   | 与 signal 迁移废弃的关系                                  | 本抽象**不是** signal 迁移的另一种写法；它是"**调用层契约 + 可替换实现**"：阶段 A 只把手工过滤变成声明式 API（语义等价 zustand 实现），阶段 B 的 signal 实现才是拿性能的落点（若做，需另立计划并走 T4-4 gate / 人工裁决）。                                                                                                                |

## 1. 现状：依赖精确的监听已经在，只是散着

### 1.1 现有形态

flux 的"依赖精确"目前是**每个消费者自己实现的**：

```ts
// packages/flux-react/src/node-renderer-resolved.tsx:112-118
props.scope.store?.subscribe((change) => {
  const metaHit = scopeChangeHitsDependencies(change, nodeState.metaDependencies);
  const propsHit = scopeChangeHitsDependencies(change, nodeState.propsDependencies);
  if (metaHit || propsHit) listener();
});
```

```ts
// packages/flux-react/src/hook-subscriptions.ts:225
return subscribe((change) => {
  if (dependencies && !scopeChangeHitsDependencies(change, dependencies)) return;
  listener();
});
```

```ts
// packages/flux-runtime/src/async-data/source-registry.ts:275
if (!scopeChangeHitsDependencies(observedChange, dependencies)) return;
```

`scopeChangeHitsDependencies` 本体（`scope-change.ts:196`）已经做了：

- `ScopeDependencySet` 的派生品缓存（`WeakMap`）
- root 归一化 + 多段路径索引 + 单段快速路径

**所以“依赖精确”的语义元素齐了，缺的是承载它的统一入口。**

### 1.2 调用点清单（约 7 个手写匹配点 + 若干 path 订阅点）

| 位置                                                  | 参与方                    | 现在怎么做的                                       |
| ----------------------------------------------------- | ------------------------- | -------------------------------------------------- |
| `node-renderer-resolved.tsx:112-118`                  | 节点 props/meta           | 自己 subscribe + hit 测试（meta/props 两个依赖集） |
| `hook-subscriptions.ts:225`（`createScopeSubscribe`） | `useScopeSelector(paths)` | 自己 subscribe + hit 测试                          |
| `source-registry.ts:253-275`                          | data-source               | 自己 subscribe + 自写过滤 + hit 测试               |
| `reaction-runtime.ts:434-442`                         | reaction                  | 自己 subscribe + hit 测试                          |
| `renderer-reaction-handle.ts:185`                     | reaction handle           | 自己 subscribe + hit 测试                          |
| `form-store.ts:354,357`                               | form 路径                 | `subscribeToPath(s)`（独立实现）                   |
| `use-form-hooks.ts` / `hook-subscriptions.ts:94-178`  | form hooks                | `subscribeToPath(s)` 包装                          |

### 1.3 另外一条已有的"按 path 订阅"（form 侧）

form-store 已有 `subscribeToPath(s)`（`form-store.ts:147`）——这是另一套独立实现的"按路径订阅"。**它与 scope 侧的 `scopeChangeHitsDependencies` 是两个平行实现**，正是"该收敛成一个抽象"的证据。

## 2. 目标抽象：一个"按依赖订阅"的契约

### 2.1 建议的最小 API

```ts
// 概念（放 flux-runtime；flux-core 只留类型）
type Deps = readonly string[] | ScopeDependencySet; // 或统一成"路径集"

interface ScopedSubscription {
  readonly deps: ScopeDependencySet;
  dispose(): void;
}

// 在 ScopeRef 上（或作为独立函数）
scope.subscribeDeps(deps: Deps, listener: () => void): ScopedSubscription;
```

或独立函数形式（更贴现有代码风格）：

```ts
function subscribeByDeps(
  source: { store?: ScopeStore; subscribe?: ... },
  deps: Deps,
  listener: () => void,
): () => void;
```

**核心点**：调用方只**声明**"我关心这些路径"，不写 `if (scopeChangeHitsDependencies(...)) return`。

### 2.1bis `watch(fn)` 形式：依赖由函数自动收集（用户补充）

上面 `subscribeDeps(deps, listener)` 的前提是调用方**已有** `ScopeDependencySet`（R1）。另一种更完整的形态是把**读**也放进函数：

```ts
// watch：传入一个函数，调用时自动收集它读了哪些 path，再订阅这些 path
const stop = scope.watch(
  () => scope.get('items.3.price') + scope.get('filters.min'),
  (changedPaths) => {
    /* 依赖变化时回调 */
  },
);

// 或"值变化"语义：返回值变了才回调
const stop2 = scope.watchValue(
  () => scope.get('items.3.price') * 2,
  (next, prev) => {
    /* 值变化时 */
  },
);
```

**为什么这个形态更好**：

| 维度                                    | `subscribeDeps(deps, listener)`                    | `watch(fn, listener)`  |
| --------------------------------------- | -------------------------------------------------- | ---------------------- |
| 依赖来源                                | 调用方预先算好（`nodeState.propsDependencies` 等） | **函数调用时自动收集** |
| 能否用 `useScopeSelector`（无 `paths`） | 不能（R1：没 deps）                                | **能**——读路径就是依赖 |
| 与 `ScopeDependencyCollector` 的关系    | 复用其产物                                         | **直接复用它**（见下） |

**基础设施已经存在**：`createEvalContext(scope)` + `collector.recordPath` 已能记录"一次求值读了哪些 path"（`packages/flux-formula/src/scope.ts:9,33`；`evaluateLeaf` 每叶子求值都装一个 collector）。watch 的实现就是：

```ts
function watch(scope, fn, listener) {
  const { collector, finalize } = createScopeDependencyCollector();
  const ctx = createEvalContext(scope); // ctx 的 get/has 会调 collector.recordPath
  let deps: ScopeDependencySet | undefined;
  const run = () => {
    /* 以 ctx 调 fn，收集依赖 → finalize() → deps */
  };
  run(); // 首次收集
  return scope.subscribeDeps(
    () => deps,
    () => {
      run();
      listener();
    },
  ); // 依赖变化 → 重跑
}
```

**注意它与 signal 的区别（阶段 A 的 watch 保持薄，不造图——见 §2.3）**：

- `watch(fn)` 是**"求值一次、拿到读路径、订阅这些路径"**的显式两步——不是 push-pull 依赖图、没有等值剪枝、没有拓扑排序；
- 每次依赖变化时**手动重跑** `run()` 重新收集（依赖可能变：动态分支），这正是"自动收集"的 zustand 式实现；
- 值比较（`watchValue`）可选用 `Object.is`——相比现状"全量 selector 每次都比"省的是"不会触发无关 selector"。

**与 `useScopeSelector` 的关系**：`useScopeSelector(selector)` 当前无 `paths` 时是全量订阅。若 selector 用 `watch` 式的收集：首次调用 selector → 自动得到读的 path → `subscribeDeps(那些path)` —— 这是 **Z2（自动 path hint）的正式形态**；两者可以合成一个。

### 2.2 两个实现的语义

| 底层        | 如何实现 `subscribeDeps`                                            | 语义是否满足         |
| ----------- | ------------------------------------------------------------------- | -------------------- |
| **zustand** | `store.subscribe(change => { if (hit(change, deps)) listener(); })` | 是（就是现状的封装） |
| **signal**  | `computed/effect`：读 `deps` 对应信号 → `listener()`                | 是（天然按依赖路由） |

**两个底层在同一个契约下可互换**——这是"可换底层"的正确定义：**上层只依赖契约，不依赖实现语义**。

### 2.3 分阶段路径（用户的设想）：抽象 → zustand 实现 → signal 实现

用户的设想是对的，也是这个抽象被提出的根本目的：

| 阶段                    | 做什么                                                                                                              | 拿到什么                                                                 |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| **A. 调用层抽象**       | 把各处手写的 `subscribe + if(hit)` 收敛到 `subscribeDeps` / `watch(fn)` 契约（zustand 实现 = 现状逻辑搬进一个入口） | 语义等价的统一层；行为不变；调用方不再各自实现过滤                       |
| **B. 切成 signal 实现** | 但**只换实现**（`ScopeStore` 的 subscribeDeps/watch 内部换成 signal 的 `signal/computed/effect` 依赖路由）          | **立刻拿到 signal 的性能优化**（精确依赖 + 剪枝 + 图路由）——调用方零改动 |

**这就是"抽象"的价值**：把"依赖精确的监听"做成调用方只依赖的契约，底层 zustand → signal 是可替换实现；阶段 B 是"换插头"而不是"重写调用方"。

**补一句澄清**：之前反复说"别滑回 signal"在此语境下是错的措辞——

- 我说的担心是"**在 zustand 实现阶段就把 signal 的依赖图（自动收集 + 拓扑 + 剪枝）造出来**"——那等于把 signal 内核重写一遍，而阶段 B 换成真 signal 实现时这些要重写/丢弃（白做工）；
- **不**是"终点不能是 signal"。恰恰相反，**阶段 B 就是 signal 实现**，抽象存在的意义就是让这个切换只换 implementation。
- 所以：**阶段 A 的 zustand 实现保持"薄"**（声明 → 匹配的封装），把"图/剪枝/依赖路由"留给阶段 B 的 signal 实现。若你愿意在阶段 A 自己造图，那就直接做阶段 B 好了，抽象层反而多余。

## 3. 重构范围：哪些地方要改

### 3.1 直接消费者（改成 `subscribeDeps`）

| 文件                                 | 现状                           | 改成                                                                                                                               |
| ------------------------------------ | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| `node-renderer-resolved.tsx:112-118` | 手写 subscribe + 2 次 hit 测试 | `scope.subscribeDeps(nodeState.propsDependencies, listener)` 等（两个依赖集合一个 `subscribeDeps` 或两次）                         |
| `hook-subscriptions.ts:214-236`      | 手写                           | 走 `subscribeDeps`（`createScopeSubscribe` 改为薄包装）                                                                            |
| `source-registry.ts:253-275`         | 手写                           | 走 `subscribeDeps`（保留自写过滤 `filterScopeChangeByIgnoredRoots` 的语义）                                                        |
| `reaction-runtime.ts:434-442`        | 手写                           | 走 `subscribeDeps`                                                                                                                 |
| `renderer-reaction-handle.ts:185`    | 手写                           | 走 `subscribeDeps`                                                                                                                 |
| form 侧 `subscribeToPath(s)`         | 独立实现                       | **可选**：让 form store 也实现同一契约（`FormStoreApi` 已 `extends` `PathSubscribable` 的等价物），或保留（form 有自己的依赖模型） |

### 3.2 不改的

- `ScopeDependencySet` 类型与 `scopeChangeHitsDependencies` 函数**保留**（新 API 内部用）。
- `useSyncExternalStore` 集成不变（`subscribeDeps` 仍是 `subscribe(listener)` 形状）。
- 各 store 的实现（`scope-store.ts`/`form-store.ts`/`page-store.ts`/`surface-store.ts`）不改——它们仍是 zustand。

## 4. 收益

1. **统一的"按依赖订阅"契约**：消费者不再各自写 `subscribe + if(hit)`；新增消费者不会忘。
2. **底层可换的真实接口（阶段 B 的入口）**：zustand/signal 都满足 `subscribeDeps`，将来 signal 接入时**调用方零改动**（只需换 `ScopeStore` 实现）——这是本抽象的核心目标：阶段 A 重构为语义等价的 zustand 实现，阶段 B 切 signal 实现立刻拿性能。
3. **可测试性**：mock 一个 `subscribeDeps` 比 mock 整个 `ScopeStore` 容易。
4. **可观测/调试**：订阅中心可统计"谁订阅了哪些 path"，与 debugger 的依赖图对齐。
5. **不增加风险**：实现就是现有逻辑搬到一处。

## 5. 风险 / 注意点

| #   | 风险                                                                                                                                                                                                                        | 说明                                                                                                                                                                                                                                                                                                                                                                     |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | **依赖集的来源**                                                                                                                                                                                                            | `subscribeDeps(deps)` 的前提是调用方**已有** `ScopeDependencySet`（`nodeState.propsDependencies` 等是现成的）。`useScopeSelector`（无 `paths`）目前没有 → 用 `watch(fn, listener)` 形态解决（§2.1bis：函数求值时自动收集读路径，复用 `ScopeDependencyCollector` + `createEvalContext`）；**没有依赖集时 fallback 到全量订阅**（`deps = undefined` → 全订阅，与现状同）。 |
| R1b | **`watch(fn)` 的依赖动态变化**                                                                                                                                                                                              | 依赖集可能变（动态分支）：每次依赖变化要**重跑 fn 重新收集**（不是只刷新 deps 快照）；这与 signal 的"自动依赖追踪"在形式上相似但**没有等值剪枝/图路由**——阶段 A 保留这个简单语义即可（图/剪枝留给阶段 B 的 signal 实现，见 §2.3 / R6）。                                                                                                                                 |
| R1c | **`watch` 收集的粒度**                                                                                                                                                                                                      | `ScopeDependencyCollector` 现在记录的是 **root 归一化** path（`normalizeRootPath`，`flux-formula/src/scope.ts:31`）——`watch` 收集到的 deps 与现有 `ScopeDependencySet` 同粒度（root），不是字段级；要字段级需另改 collector 的归一化（属 Z4 范畴，需基准）。                                                                                                             |
| R2  | **`scopeChangeHitsDependencies(undefined)` 是 true**（保守全量）——`subscribeDeps` 必须明确 `undefined/空集` 的语义：现状 `undefined` → 视为"未知依赖" → 保守全量。要保留。                                                  |
| R3  | **多依赖集（node 的 meta + props）**                                                                                                                                                                                        | 现在各自 hit，且 `metaHit                                                                                                                                                                                                                                                                                                                                                |     | propsHit`合并成一个`listener()`。`subscribeDeps` 要么接受多个 deps，要么两次订阅（两个 listener 会触发两次 → 必须合并）。设计要点：**多 deps 合并后只触发一次 listener**。 |
| R4  | **退订正确性**：现有各处的 `unsubscribe` 已经挂在 `subscribe` 返回的函数上；`subscribeDeps` 要返回同样的 `() => void`。                                                                                                     |
| R5  | **`source-registry` 的自写过滤**（`filterScopeChangeByIgnoredRoots`）发生在 hit 测试之前——`subscribeDeps` 若不支持"先过滤"，source 的语义会变（自己写的路径不触发自己）。**要支持 `ignore` 参数或保留 source 的手写步骤**。 |
| R6  | **阶段 A 的 zustand 实现保持"薄"，不要把 signal 图提前造出来**                                                                                                                                                              | 阶段 A 的 zustand 实现只做"声明 → 匹配"的封装，**不要**在里面实现依赖图/自动收集/拓扑/剪枝——那些在阶段 B 由 signal 实现提供。提前造图 = 阶段 B 要重写一遍（白做工），且状态模型又会变成自研 signal。                                                                                                                                                                     |

## 6. 工作量估算

| 项                                                            | 量                      |
| ------------------------------------------------------------- | ----------------------- |
| 契约定义（类型 + `subscribeDeps` 实现，zustand 版）           | ~1 个 plan 的 1–2 Phase |
| 6 个调用点改造                                                | 小（每处几行）          |
| 测试（现有 `scopeChangeHitsDependencies` 测试 + 新 API 行为） | 中                      |
| 文档（`dependency-tracking.md` 补"统一订阅契约"一节）         | 小                      |

**估**：1 个 2–6 phase 的 plan 可闭合，风险低。

## 7. 与既有裁决的关系

- **不违背** `2026-11-22` 拒绝项 11/15：本抽象不引入 signal 内核，不换状态模型。
- **不是** signal 迁移的简化版：没有依赖图、没有自动收集、没有等值剪枝（那是 signal 实现的事）。
- **与** `2026-12-23-zustand-baseline-optimization-analysis.md` 的 Z1/Z3 是互补：Z1/Z3 是"让过滤更快（索引）"，本抽象是"让过滤有统一入口"。

## 8. 推荐

1. **做**：定义 `subscribeDeps` 契约 + 改造 5–6 个手写消费者（node-renderer-resolved、hook-subscriptions、source-registry、reaction-runtime、renderer-reaction-handle）。这是**真正把"依赖精确的监听"变成平台能力**的路径。
2. **不宣称**：这不会让 zustand 变快（性能优化另走 Z1/Z3）；也不会让 signal 接入变无障碍（signal 仍要自己的实现 + 过 T4-4 gate）。
3. **可选项**：让 form 的 `subscribeToPath(s)` 也归到同一契约下（它是平行实现）。

## 9. 相关代码索引

| 关注点           | 位置                                                                                                                                                                  |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 依赖匹配函数     | `packages/flux-runtime/src/scope-change.ts:196`（`scopeChangeHitsDependencies`）                                                                                      |
| 依赖集构造       | `packages/flux-runtime/src/scope-change.ts:132`（`createRootDependencySet`）；`packages/flux-formula/src/scope.ts:40-66`（`createScopeDependencyCollector`）          |
| 手写消费者       | `node-renderer-resolved.tsx:112-118`、`hook-subscriptions.ts:214-236`、`source-registry.ts:253-275`、`reaction-runtime.ts:434-442`、`renderer-reaction-handle.ts:185` |
| form 侧独立实现  | `form-store.ts:147,354,357`（`subscribeToPath(s)`）、`hook-subscriptions.ts:94-178`                                                                                   |
| 订阅契约相关文档 | `docs/architecture/dependency-tracking.md`（§3.2 runtime lexical-root tracking、§4.2 root-level match）                                                               |
