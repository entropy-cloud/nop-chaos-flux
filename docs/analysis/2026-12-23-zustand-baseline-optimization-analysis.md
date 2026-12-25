# zustand 基础上继续优化性能的可行空间分析

> 日期：2026-12-23
> 状态：analysis（调研结论；承接 signal 改造 design/roadmap 的废弃归档决定）
> 关联：`docs/archive/architecture/signal-reactivity-integration.md`（已废弃）、`docs/archive/roadmaps/signal-reactivity-roadmap.md`（已废弃）、`docs/analysis/2026-12-21-signal-reactivity-migration-research.md`（已归档头注）、`docs/analysis/2026-09-30-perf-ux-round3-deep-optimization-analysis.md`、`docs/architecture/performance-design-requirements.md`、`docs/architecture/dependency-tracking.md`

## 0. 结论先行

| #   | 问题                               | 结论                                                                                                                                                                                                                                                                                                                                                                        | 依据       |
| --- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1   | **还能在 zustand 上继续优化吗？**  | **能，但收益的上限明显低于信号化**：zustand 基础优化已在 2026-09-28/29/30 三轮（14+ plans）做过；剩余是「减少触发次数 / 减少快照分配 / 减少订阅者扫描」的量级优化，预期 10–30% 热路径改善，拿不到信号模型的量级（切片重算 50x、节点更新 10x）                                                                                                                               | §1、§2、§4 |
| 2   | **zentand 路线的最优形态是什么？** | **「zustand + 结构化 selector + 依赖过滤 + 快照身份稳定 + 批量提交」**——就是在现有机制上把失效通知做得更准、更少、更便宜；不引入新状态模型                                                                                                                                                                                                                                  | §3         |
| 3   | **值不值得做？**                   | **按 T4-4 gate 的现行判据，M5 的 after 数据未越线，说明当前 zustand 路径性能已达标**；做优化应**等实测越线或具体痛点**，不空转                                                                                                                                                                                                                                              | §4         |
| 4   | **哪些点是真空白（值得立项）**     | ① **`scopeChangeHitsDependencies` 的每订阅者全量调用**（可做「根已命中」的 O(1) 短路 + 订阅树索引）；② **`useScopeSelector` 无 `paths` hint 时全量重算**（可自动收集 selector 读路径）；③ **form store 的 `subscribeToPaths` 已存在但 `FormStoreValue` 快照仍是全量对象**；④ **`ScopeChange.paths` 的 data 形状成本**（每写构造 `paths` 数组 + `WeakMap` 缓存已做，可再省） | §3.1–§3.4  |
| 5   | **明确不值得做的**                 | 重写 zustand 替代品、给 zustand 套 Proxy/reactive（Vue 式）、为"signal 风格"而模仿 `computed`（收益源于依赖精度而非 API 形状）                                                                                                                                                                                                                                              | §5         |

**一句话**：zustand 路线还能做，但要做「**精度**」不做「**新内核**」——把"谁该重算"从 root 归一化的粗粒度往字段级推、把"谁被通知"从全订阅者扫描往索引推、把"快照对象"往身份稳定推；其天花板低于信号模型，但在 T4-4 gate 未越线（当前实测达标）的现状下，这是**成本最低、风险最低**的继续投入方向。

## 1. 当前 zustand 路线已做过什么（避免重复）

### 1.1 三轮性能优化已完成（2026-09-28/29/30）

| 轮次              | 计划                                   | 覆盖                                                                                                                                                                                                       |
| ----------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 第一轮            | `2026-09-28-*`（7 plans completed）    | 表达式编译缓存、表格/选择器热点、bundle、a11y、scheduling/AI 流式、form 热路径、核心管线残余                                                                                                               |
| 第二轮            | `2026-09-29-*`（7 plans completed）    | 表达式编译缓存、useScopeSelector 热点、表格行身份、form-store setValue spine diff（P19）、`use-node-source-props` DFS、date-utils 缓存、`getCompiledValidationField` memo                                  |
| 第三轮            | `2026-09-30-1`（R3-P1–P10，completed） | owned form store 快照身份、弹层验证计划重复编译、验证提交全量扫描、逐规则克隆、SchemaRenderer 根编译 deps、compileRuntimeValueTree 死代码、hidden 翻转批量、subtree 验证双扫描、validation-model 全量 keys |
| 第三轮其它        | `2026-09-30-2/3/4/5`（completed）      | designer 族（flow/print/spreadsheet/word/report）、renderer 残余、playground/ui-ux                                                                                                                         |
| M5（2026-11-29）  | T4-1/T4-2/T4-3                         | 静态依赖投影填实、缓存键语义化、`evaluateAst` 闭包复用                                                                                                                                                     |
| M4b（2026-11-28） | context 订阅收敛                       | page-stable ambient channels 聚合读取                                                                                                                                                                      |

### 1.2 已做的「机制级」优化（最关键的那几项）

- **依赖过滤订阅**：`scopeChangeHitsDependencies` 先用 `getDependencyArtifacts`/`getChangeArtifacts`（`WeakMap` 按对象身份缓存派生 roots + 索引），再匹配（`scope-change.ts:196`）。
- **单段快速路径**：当 change 与 dependency 都无多段路径时，直接 `Set.has(root)` 判断（`scope-change.ts:224-238`）。
- **节点解析引用稳定**：`resolveNodeMeta`/`resolveNodeProps` 用 `shallowEqual` 稳定 `_lastPropsResult`（`node-runtime.ts:272,405-409`）。
- **静态 fast path**：`isStatic` 节点完全跳过订阅（`node-renderer-resolved.tsx:93-101`）。
- **composite scope 阴影过滤**：父变更路径被自有 root 全遮蔽时跳过 rebuild + fanout（`scope-composite.ts:87-118`）。
- **form store per-path 订阅**：`subscribeToPaths`（`form-store.ts:147`）避免整 store 扇出。
- **batch**：`scope.merge/replace` 多路径一次 `setSnapshot`（`scope.ts:234-291`），React 19 自动批处理进一步合并。

**结论**：zustand 路线上"常规优化"已被扫过三轮。再优化要么更精、要么换思路。

## 2. 现状的剩余瓶颈（可在 zustand 上优化）

### 2.1 订阅扇出仍是 O(订阅者 × 变更根)

`scope.update` → store 通知所有订阅者 → 每个 `NodeRendererResolved` 的 `subscribe` 回调都调 `scopeChangeHitsDependencies(change, nodeState.propsDependencies)` / `metaDependencies`。

- 现状已有 `WeakMap` 缓存 + 单段快速路径，但**每次 `setSnapshot` 仍要对每个订阅者做一次函数调用 + 两次 hit 测试**（`node-renderer-resolved.tsx:112-118`）。
- 切片实测（`docs/analysis/2026-12-21-...` §6）：1000 次编辑 × 10 节点 ≈ 10,000 次订阅者回调 + 匹配；节点重解析 9,570 次（root 归一化命中率 100%）。
- **优化方向 A**：订阅者按依赖 root 建索引（`Map<root, Set<subscriber>>`），`scope.update` 时只遍历命中的订阅者——把 O(N) 扫描变成 O(命中数)。这是 zustand 上能拿到的最大单项收益（形态上接近信号图的"精确订阅"，但不改状态模型）。

### 2.2 节点级依赖过滤的粒度仍是 root（`dependency-tracking.md` §3）

- 现行 `normalizeRootPath` 把 `user.name` 折叠到 `user` → 写 `user.name` 会触发所有依赖 `user` 的读者。
- **优化方向 B**：在 `ScopeDependencySet` 里保留**未归一化的原路径**（或在 collector 里额外记录精确 path 集合），让 `scopeChangeHitsDependencies` 先试精确匹配、再退 root 归一化；命中时精确路径可减少无关重算。
- 注意：`docs/analysis/2026-12-21-...` §6 的 P1 切片已证明「精确 path 过滤在 1000×10 规模下反而更慢」（过滤成本 > 重算节省）——所以方向 B **只对特定形态**（深度大的 path、稀疏更新、读放大）有效，需基准验证，不是默认推广。

### 2.3 快照身份与 selector 重算

- `useScopeSelector` 无 `paths` hint 时，`createScopeSubscribe(scope)` 对每次 store 变更都触发 → `useSyncExternalStoreWithSelector` 跑 selector 比对。`options.paths` 是"人工 hint"，多数调用点没传。
- **优化方向 C**：`useScopeSelector` 首次执行 selector 时自动记录读到的 path（在 selector 里包一层 proxy-ish 的 `track`——**注意**：这不是状态层 Proxy，只是给 selector 的参数外层做读追踪的轻包装，可选）→ 自动生成订阅 path hint，替代人工 `paths`。**这里是"signal 思想"在 zustand 里的最小化复用**：不换内核，只借「自动依赖收集」的思想。
- 风险：selector 读的是整 scope 对象（`materializeVisible`）时无法收集——需要 fallback 到现有全量订阅。

### 2.4 快照分配 / 订阅者回调形态

- `ScopeStore.subscribe` 现为 zustand 原生订阅（每次 `setState` 通知全部 listener）。
- `setSnapshot` 每次 `store.setState({ snapshot: next, lastChange })` → 所有订阅者（包括 `lastChange` 跟踪者）收到通知。
- **优化方向 D**：把 `lastChange` 的跟踪与业务订阅分开（或用 `subscribeWithSelector`），减少无谓回调；`useSyncExternalStore` 的 `getSnapshot` 应尽量返回稳定引用（现已有 `lastChange` 稳定门）。

### 2.5 `ScopeChange` 构造成本

- 每次 `update`：`setIn(snapshot, path, value)`（结构复制）+ `{ paths: [path], sourceScopeId, kind, origin, ... }` 对象 + `WeakMap` 缓存条目。
- **优化方向 E**：`ScopeChange` 对象可复用/池化（同一 change 被 N 订阅者读，构造一次即可——已是对象）。`setIn` 的结构复制在大对象上是 O(depth) + 新对象链；`Object.is` diff 已做。

### 2.6 form-store / validation 的 path 级

- `form-store.subscribeToPaths` 已有；`form-state` 的 `useFormFieldState` 走 per-path。
- **优化方向 F**：`FormStoreApi` 的 selector 路径对"整对象快照"仍可能误触发；可选把 `getState()` 返回值在未变化时复用（部分已做）。

## 3. 推荐的 zustand 优化清单（按性价比）

| #   | 优化                                                                                | 预期收益                                                                     | 成本/风险                                                                                 | 依据 |
| --- | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ---- |
| Z1  | **订阅者 ↔ root 索引（O(命中) 代替 O(N) 扫描）**                                    | 大（热路径订阅扇出是主要成本）                                               | 中（需与 `scope-store` 生命周期绑定、`ScopeStore.subscribe` 返回 unsubscribe 需维护索引） | §2.1 |
| Z2  | **`useScopeSelector` 自动 path hint（借 selector 读追踪）**                         | 中（减少无关 selector 重算）                                                 | 中（selector 参数结构需包一层、fallback 全量）                                            | §2.3 |
| Z3  | **把 `scopeChangeHitsDependencies` 从"每次订阅者调用"改为"一次 change 分类命中集"** | 中（一次 change 只算一次 changeArtifacts，已做；命中集可缓存按 change 对象） | 低（已有 WeakMap 缓存，补"按 change 物化命中订阅者集合"）                                 | §2.1 |
| Z4  | **精确路径优先匹配（可选，需基准）**                                                | 视场景（P1 切片反证在 1000×10 下不划算）                                     | 低-中（只对深路径/稀疏更新）                                                              | §2.2 |
| Z5  | **`lastChange` 跟踪与业务订阅解耦**                                                 | 小-中                                                                        | 低                                                                                        | §2.4 |
| Z6  | **`FormStore` 快照身份复用**                                                        | 小                                                                           | 低                                                                                        | §2.6 |

**建议启动顺序**：Z1 → Z3（同源，一起做）→ Z2 →（按基准决定）Z4 → Z5/Z6。

## 4. 与"要不要回到 signal"的边界

- **T4-4 gate 未越线**（M5 after 数据：三指标均在 ×1.10 带内、fps 58.57 ≥ 40、wake 恒等 65）→ 按现行判据"不启动信号投影"仍然成立。
- **signal 改造已按用户裁定废弃归档**（切换成本过高）→ 本报告是 zustand 路线的继续。
- **区分**：
  - **zustand 优化**（本报告）：保留 store 模型、保留 `ScopeChange`、保留 `useSyncExternalStoreWithSelector`；改的是"命中/通知的精确度与成本"。
  - **signal 内核**（已废弃）：换状态模型为 push-pull signal 图、自动依赖收集、等值剪枝。其收益量级（P1 切片 50x）不在 zustand 优化可达范围。

## 5. 明确不值得做的

1. **给 zustand 套 Proxy/reactive**（Vue 式）：改变 API 形状、引入动态拦截成本，收益来自"依赖精度"而非 Proxy；在静态语言不可移植。
2. **为"signal 风格"造 `computed` API**：如 `scope.computed(fn)`——收益应来自"精确依赖订阅"（Z1/Z2/Z3 即可），不是 API 形状。
3. **重写状态内核**：已废弃的 signal 方案即此；不重启。
4. **无证据的微优化**：先跑 `flux-slice` 切片 + 真实页面 benchmark（M5 已有三指标基线），再决定做哪项。

## 6. 验证方法（对接现有机制）

- 基准：`docs/analysis/2026-12-21-...` §6 的 `flux-slice` 切片 + `performance-design-requirements.md` 三指标（p95 每节点刷新延迟 / 大表格滚动帧率 / 单次 scope 变更唤醒订阅者数）。
- 回归：现有 `scope-change` 单测 + `node-renderer-resolved` / `useScopeSelector` 测试；差分测试（同操作序列新旧命中结果一致）。
- 门禁：`pnpm check` 零新增红；`docs/architecture/dependency-tracking.md` 若改语义需同步。

## 7. 关联文档

- 废弃的 signal 设计：`docs/archive/architecture/signal-reactivity-integration.md`（archived 头注已加）
- 废弃的 signal roadmap：`docs/archive/roadmaps/signal-reactivity-roadmap.md`（archived 头注已加）
- 调研报告（保留为历史记录）：`docs/analysis/2026-12-21-signal-reactivity-migration-research.md`
- 三轮 perf 分析：`docs/analysis/2026-09-28-perf-ux-deep-optimization-analysis.md`、`2026-09-29-perf-ux-round2-deep-optimization-analysis.md`、`2026-09-30-perf-ux-round3-deep-optimization-analysis.md`
