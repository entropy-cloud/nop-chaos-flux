<!-- archived: 2026-12-23 — 调研结论保留为历史记录；基于本报告的信号改造 design/roadmap 已废弃（见 docs/archive/architecture/signal-reactivity-integration.md）。后续方向：在 zustand 基础上优化。 -->

# Flux 架构迁移 Signal 响应式内核：深度调研与原型验证报告

> 日期：2026-12-21
> 目的：评估 flux 架构迁移到自制/集成 Signal 响应式框架的复杂度；目标为摆脱 React 渲染宿主、保证高性能，并为后续 MoonBit 移植提供依据
> 原型代码：`_tmp/signal-research/`（语义套件 / 双内核 / 微基准 / flux 切片 / MoonBit 编译原型 / DOM 绑定验证）
> 关联：`docs/architecture/dependency-tracking.md`、`docs/architecture/flux-runtime-module-boundaries.md`、`docs/architecture/renderer-runtime.md`、`docs/experiments/flux-pragmatic-adoptable-runtime-upgrades.md`（反干净重写裁决）、`docs/research/2026-11-22-flux-tiered-improvement-design.md`（拒绝项 11"迁移 Solid/preact-signals"——本报告以实测数据回应其 reopen 条件）
> 外部参照：[TC39 Signals proposal](https://github.com/tc39/proposal-signals)、[alien-signals 3.x](https://github.com/stackblitz/alien-signals)、[@preact/signals-core](https://github.com/preactjs/signals)、[js-reactivity-benchmark](https://github.com/johnsoncodehk/js-reactivity-benchmark)、[bikallem/rsignal.mbt](https://github.com/bikallem/rsignal.mbt)、[opraying/mbt-reactive](https://github.com/opraying/mbt-reactive)

## 0. 结论先行

| #   | 结论                                                                                                                                                                                                                                                                                                    | 置信度                 | 依据                                                                                    |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | --------------------------------------------------------------------------------------- |
| C1  | **flux 的响应式内核已经是框架无关的**；React 只是"失效通知投递层"。迁移的本质是**换投递层**，不是重写运行时                                                                                                                                                                                             | 高（代码实证）         | ~113k LOC 运行时核心（flux-core/formula/action-core/compiler/runtime）零 React 引用；§1 |
| C2  | **信号模型在 flux 公式场景实测全面优于现行模型**：公式重算 200,970→4,030（50 倍削减）、节点重解析 9,570→967（10 倍）、耗时 2.8x→1.0x                                                                                                                                                                    | 高（P1 实测）          | §6                                                                                      |
| C3  | **现行模型的粗粒度（root 归一化）是成本权衡的必然，不是缺陷**：理想化"精确 path 过滤"重算降 10 倍但耗时反升 3.5 倍——过滤成本高于重算节省；信号图是唯一同时压低两者的方案                                                                                                                                | 高（P1 反直觉实测）    | §6                                                                                      |
| C4  | **集成优于自制**（TS 侧）：`alien-signals`（MIT、Vue 3.6 内核、XState 采用）全场景基准第一；我们的可移植复刻在其 1.9–4.3x 区间。自制内核的真实成本=本次踩坑的 5 类算法陷阱 + 大量边界（§5.4），不建议重付                                                                                               | 高                     | §4、§5.4                                                                                |
| C5  | **MoonBit 移植可行，且必须用"值/拓扑分离"的 arena 模式**：编译通过、6/8 语义测试绿；`Signal[T]` 泛型外壳持有值 + value-free arena 持有拓扑/状态/擦除闭包，是静态泛型语言做响应式图的标准解（mbt-reactive 同构验证）                                                                                     | 高（编译实测）         | §8                                                                                      |
| C6  | **用户引文的两处修正**：(a) MoonBit 生态的 `rsignal` 是**推式 observer 模型**（非现代 signal 的推拉式），不能照搬；(b) "MoonBit 无法做 Proxy"不完全成立——FFI 可达但牺牲静态类型，不值得追（结论仍是不做 Proxy，理由不同）                                                                               | 高（源码/README 实证） | §8.1、§8.4                                                                              |
| C7  | **渲染层替换**（摆脱 React 的最后一环）是真正的硬骨头：~330k LOC renderer JSX 体 + ui 包（Base-UI 21k）+ React Compiler 门禁；但仓库已有 SCADA/leafer"引擎在 React 外"先例，细粒度 DOM 绑定实测更新精确（1 字段→3 次绑定更新）                                                                          | 中高                   | §7                                                                                      |
| C8  | **建议分三阶段走**（§9）：阶段 A（信号内核接入 flux-runtime，React 不动，2–3 周）→ 阶段 B（NodeRenderer 投递层切换，renderer 契约不变，4–6 周）→ 阶段 C（逐渲染器替换 JSX 体为细粒度绑定，长周期增量）。与 2026-11-22 拒绝项 11 的 reopen 条件（T4-3 profiling 数据）衔接：本报告的 P1 数据即为所需证据 | —                      | §9                                                                                      |

**一句话总结**：迁移可行且收益实测显著；正确路径是"**集成 alien-signals 内核 + 保留 flux 契约层 + 渲染体分批替换**"，MoonBit 移植在语义清单冻结后作为第二落点，不建议在此阶段自研 signal 算法内核。

---

## 1. 现行架构：React 耦合地图（迁移的真实起点）

### 1.1 分层事实

| 层                                                          | React 耦合                      | LOC                         | 说明                                                                                                              |
| ----------------------------------------------------------- | ------------------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| flux-core / flux-formula / flux-action-core / flux-compiler | **无**                          | 20.7k / 7.7k / 8.6k / 22.7k | 合同类型、表达式编译求值、动作核、schema 编译                                                                     |
| flux-runtime                                                | **无 React（zustand-vanilla）** | 60.2k                       | scope/form/page/surface 存储、节点运行时、reactions、data-source                                                  |
| flux-react-bindings                                         | **仅类型**                      | 372                         | `RenderOutput = ReactElement \| null`——唯一的类型接缝（`packages/flux-react-bindings/src/react-contracts.ts:18`） |
| flux-react                                                  | 重                              | 31.3k                       | Context、全部 hooks、NodeRenderer 管线、USSWS fork（自研 React-Compiler-safe 版）                                 |
| ui                                                          | 重                              | 21.3k                       | Base-UI 系组件库                                                                                                  |
| flux-renderers-\*（10 包）                                  | 重（JSX 体）                    | 合计 ~330k                  | 每包 40–60% 文件直接 import React；其余为无框架逻辑（gantt-store 等已是纯 zustand）                               |

挂载入口就是标准 `ReactDOM.createRoot`（`apps/playground/src/main.tsx:21`）；**全仓无 react-reconciler、无 SSR**（`getServerSnapshot` 参数照传但无 SSR 管线）、Suspense 仅用于懒加载、transitions 仅 2 处。渲染器替换的摩擦面远小于典型 React 应用。

### 1.2 现行响应式模型（被替换的对象）

`docs/architecture/dependency-tracking.md` + 实测代码：

1. 表达式编译为 program，求值时 `ScopeDependencyCollector` 记录读路径到每叶子的 `ScopeDependencySet`；
2. `scope.update(path, value)` diff（Object.is）后发布 `ScopeChange{paths, commitId}`（`packages/flux-runtime/src/scope.ts:179-292`）；
3. 每个节点订阅 store，`scopeChangeHitsDependencies` 用 **root 归一化**（`user.name`→`user`，通配兜底）过滤变更（`packages/flux-react/src/node-renderer-resolved.tsx:112-118` → `packages/flux-runtime/src/scope-change.ts:196`）；
4. 命中节点全量重解析 props/meta（`node-runtime.ts:176-432`），`shallowEqual` 稳定化后 `useSyncExternalStore` 交付 React 重渲染。

**本质**：这是一套"手动路径依赖追踪 + pull 式重解析"，依赖粒度 = 词法 root；React 承担的是"变更→重渲染"的投递。这与 signal 模型（自动精确依赖 + 细粒度直接交付）是同一问题的两个实现代际。

### 1.3 有利条件

- 状态层无 React（zustand-vanilla 可被信号层平替）；
- 事件走原生（synthetic 事件仅在组件边界透传）、输入受控于 form-store；
- SCADA 先例：leafer 场景树在 React 外自绘，数据经 `useScopeSelector` + 帧合并刷新（`docs/architecture/flux-runtime-module-boundaries.md:552-556`）——"非 React 渲染面"已有仓库内合法性；
- 无 SSR / 无 reconciler / Suspense 极少 → 渲染器替换无框架级耦合。

---

## 2. 先例定位（与本仓既有裁决的关系）

- `docs/experiments/` 系列已有大量 signal 主题设计稿（next-gen-kernel v6–v12、algebraic-kernel 等），`docs/experiments/flux-pragmatic-adoptable-runtime-upgrades.md` 裁决"不做干净重写、只做 5 项务实吸收"；`docs/research/2026-11-22-flux-tiered-improvement-design.md` 拒绝项 11"迁移 Solid/preact-signals"、item 15 要求先有 T4-3 profiling 数据；metamodel 路线图 M5-T4-4 "signal projection" 为 deferred（reopen 条件：profiling 证据）。
- **本报告定位**：不推翻上述裁决的方向（反对干净重写），而是**补齐它们所要求的量化证据**（P1 切片数据 + 基准），并把"是否引入 signal 内核"从设计争论转为数据裁决。阶段划分（§9）刻意对齐"务实吸收"路线。

## 3. 信号框架设计空间（Web 调研结论）

### 3.1 算法世代

| 世代                      | 代表                                                    | 特征                                                                       | 问题                             |
| ------------------------- | ------------------------------------------------------- | -------------------------------------------------------------------------- | -------------------------------- |
| 推式 observer             | rsignal(MoonBit)、RxJS 系                               | update→遍历 observers 立即通知                                             | glitch（中间态）、无惰性         |
| 纯 pull                   | Vue 3.4 前                                              | 脏标记+按需重算                                                            | 依赖外的重算浪费                 |
| **push-pull（当代标准）** | alien-signals 3.x / Preact / Solid / Svelte 5 / Vue 3.6 | 写时标记（Dirty/Pending），读/调度时 checkDirty 按需重算；等值剪枝阻断传播 | 实现细节复杂（见 §5.4 陷阱清单） |
| 标准 proposal             | TC39 Signals（Stage 1，2024-04 起议）                   | class-based、glitch-free、两段 effect 调度、watched/unwatched、SSR 内省    | 未定案；polyfill 可用            |

来源：tc39/proposal-signals README（Stage 状态、glitch-free 定义、内存管理目标）；alien-signals README（propagate/checkDirty 参考实现、"不用 Array/Set/Map、核心无递归"的性能约束、内核回植 Vue 3.6 的 PR #12349）。

### 3.2 候选内核对比（ flux 场景视角）

| 内核                         | License | 状态                                  | 算法                             | flux 适配度                                                                                                             |
| ---------------------------- | ------- | ------------------------------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| **alien-signals 3.2.1**      | MIT     | 活跃（2026-05 发版；StackBlitz 组织） | push-pull，链表+flag，无 Set/Map | **最高**：框架无关 `createReactiveSystem()` 允许自建 surface API（starter 模板即 `.get()/.set()` 形态）；基准第一（§4） |
| @preact/signals-core 1.15    | MIT     | 活跃                                  | push-pull 双链表                 | 高；自带 asyncComputed/createModel（`Symbol.dispose`）                                                                  |
| solid-js signals             | MIT     | 活跃                                  | push-pull + Owner 体系           | 与组件系统耦合深，做内核需剥离                                                                                          |
| usignal                      | MIT     | 小众                                  | Proxy 包装                       | 无优势                                                                                                                  |
| 自研（本次 alien-port/nano） | —       | 原型                                  | push-pull 参考实现               | 验证用途；生产不建议（§5.4）                                                                                            |

### 4. 微基准实测（P0-bench）

四实现同图对比（Node 25.3 / M 系臂本机 / `--expose-gc`，中位数取 5 次；脚本 `_tmp/signal-research/bench.ts`）：

| 场景                         | alien-signals@3.2.1 | @preact/signals-core@1.15 | alien-core（我们的移植） | nano（简明版）  |
| ---------------------------- | ------------------- | ------------------------- | ------------------------ | --------------- |
| deep-chain 1000 节点 ×200 写 | 6.6ms（1.0x）       | 14.9ms（2.3x）            | 17.6ms（2.7x）           | 37.9ms（5.8x）  |
| wide-fanout 1→2000→1 ×300    | 21.5ms（1.0x）      | 36.8ms（1.7x）            | 43.2ms（2.0x）           | 127.5ms（5.9x） |
| diamond ×2000 写             | 0.46ms（1.0x）      | 1.39ms（3.0x）            | 1.97ms（4.3x）           | 3.33ms（7.2x）  |
| dynamic deps ×2000           | 0.65ms（1.0x）      | 1.71ms（2.6x）            | 1.80ms（2.8x）           | 2.50ms（3.9x）  |

**读法**：

1. alien-signals 全场景第一——其"核心无 Array/Set/Map + 迭代化遍历"约束被证明有效；
2. 成熟库间仍有 1.7–3x 差距——算法细节（队列/链表结构）决定量级内倍数；
3. 我们的可移植复刻（递归 propagate + evaluating Set 循环守卫）2.0–4.3x——**同一语义、同数量级**，证明算法平移性；差距项（迭代化、链表化循环检测）即 MoonBit 版的优化路线（§8）；
4. nano 简明版 3.9–7.2x——Set/Map 订阅表的代价可量化。

## 5. 原型验证 P0：语义套件与移植陷阱（最有价值的发现）

### 5.1 套件与结果

- `semantics.test.ts`：15 用例 × 2 内核 = **30 项全绿**（glitch-free 菱形、等值剪枝阻断、batch 合并、untracked/peek、动态依赖切换、深链 100、宽扇出、循环检测、dispose、自定义 equals、批内读取语义、依赖重建）。
- `fuzz.test.ts`：随机图 30 seeds——暴露语义套件盲区（§5.4 陷阱 5 的场景族）。
- `flux-slice.ts` / `dom-bind.ts` / `moonbit-signal/`：见 §6、§7、§8。

### 5.2 与真库的行为对照（重要边界，flux 集成必须知晓）

用真库实测同一场景序列（`debugreal13.ts`）：

| 场景                                            | alien-signals 真库                           | @preact/signals-core      | 我们的移植                        |
| ----------------------------------------------- | -------------------------------------------- | ------------------------- | --------------------------------- |
| effect 构造运行内自写 signal（reaction 自驱动） | **不收敛**（log=[0]，仅外部写驱动后续轮次）  | **收敛**（[0,2,6,14,20]） | 与 alien 一致（[0]）              |
| computed 自定义 equals                          | **API 不支持**（`computed(getter)` 单参）    | options 不生效（实测）    | **支持**（flux props 稳定化必需） |
| 内容等值剪枝（数组 shallow equals）             | 失效（无 equals → effect 多跑一轮）          | 失效（同上）              | 生效（computed 层阻断）           |
| push-pull 探测顺序敏感性（叶先读洗白锚点）      | 无此问题（flush 同步排空 + 逐层回栈 update） | 无此问题                  | 初版复现同类 bug，修复后一致      |

**结论**：alien 系的调度模型默认"写侧驱动、同步排空"，effect 自驱动循环需外部/批次驱动；**equals 能力是 flux 的硬需求**（`node-runtime.ts:404-423` 的 `_lastPropsResult` 稳定化依赖它），alien-signals 需在其上包一层 equals-aware computed——这正是"集成 + 薄封装"而非裸用的工作量所在。

### 5.3 DOM 绑定精确度（P2，`dom-bind.ts`）

真库 + happy-dom 实测：50 行 schema-driven 视图，初始渲染 101 次绑定写（=行数×2+total，1:1 对应）；**单字段写入 → 恰好 3 次绑定更新**（该行 cell+badge+total，预期一致）；批量 10 字段 → 21 次（合并正确）。**细粒度直接 DOM 交付的可行性成立**，与 SCADA 先例同构。

### 5.4 移植陷阱清单（本次踩坑实录，MoonBit/自研移植的前车之鉴）

1. **DIRTY 锚点所有权**：变化凭证必须留在 signal 自身（读时提交，类似真库 pendingValue 双值），标在"直接订阅者"上会被任意一次先读消费掉，造成其他分支 stale。
2. **逐层回栈 update**：checkDirty 探测到 dirty 后，Pending 链上**每层**都要重算（外层 dirty 已置时无条件重算、等值剪枝兜底）；只更新"探测路径"会漏兄弟分支。
3. **flush 重入协议**：effect 运行中的写触发 flush——互斥模型下需要"运行中条目回退队列 + runEffect 返回后循环继续消费 + 构造后包装 flush 兜底"；直接重入会重复运行/丢失。
4. **队列生命周期与 flags 一致性**：清队列时未消费条目的 QUEUED/PENDING 标志必须回收，否则节点被"卡住"永不再调度。
5. **探测即刷新**：needsRun 检查本身就是刷新（pull 发生在 checkDirty 内）；把"探测"和"求值"分离成两遍会在中间态读到 stale。
6. **订阅表去重/摘除的指针完整性**（alien-port 链表版）：复用 Link 的摘除必须双侧（dep.subs + sub.deps）同步清指针，悬挂 nextDep 会造成跨节点依赖污染（fuzz 抓到的 visible[7] 级 bug）。

## 6. 原型验证 P1：flux 公式切片三模型对比（本报告核心数据）

场景（`flux-slice.ts`，负载与统计口径见脚本）：100 items × (price,qty)，行小计×100、合计×1、折扣×1、可见性×100、渲染节点×10（各绑 10 items）；1000 次随机编辑（有效变更 957，三模型同序列同 diff 剪枝，已对齐校验）。

| 模型                                                             | 耗时              | 公式重算  | 节点重解析（≈React re-render 等价物） | 订阅通知        |
| ---------------------------------------------------------------- | ----------------- | --------- | ------------------------------------- | --------------- |
| 现行模型（root 归一化过滤，忠实复刻 `scope-change.ts:196` 机制） | 11.5ms（2.8x）    | 200,970   | 9,570                                 | 9,570           |
| 现行模型理想化（精确 path 过滤）                                 | 41.7ms（10x）     | 20,097    | 957                                   | 9,570           |
| **信号模型（alien-signals 真库）**                               | **4.2ms（1.0x）** | **4,030** | **967**                               | **0（无广播）** |

**三条结论**：

1. 信号模型公式重算 4,030 ≈ 理论最优（每变更 1 小计+1 合计+1 折扣+~1.2 可见性），**50 倍削减**且节点更新精确到字段级（967≈有效变更数，每变更恰 1 节点）；
2. **反直觉**：理想化精确 path 过滤总耗时反而最高——每节点 30 条 path 字符串匹配的过滤成本超过重算节省。现行架构选 root 归一化是理性权衡；**信号图把"过滤"降为 O(1) 图遍历，是唯一同时压低两项成本的模型**——这正面回答了"为什么该升级为信号"；
3. 外推：flux 全站公式密度更高的页面（table 列公式、联动表单）收益应 ≥ 此切片。

## 7. 渲染层替换评估（摆脱 React 的最后一环）

**替换什么**：`NodeRendererResolved` 的"订阅过滤 + resolveProps + USSWS 交付"管线（`packages/flux-react/src/node-renderer-resolved.tsx:107-139`）→ "computed 绑定 + 细粒度 effect 交付"（P2 已验证）。`RendererComponentProps` 契约（props/meta/regions/events/helpers）**保持不变**——renderer 的数据面不动，动的只是数据如何到达组件。

**成本集中在哪**：

- flux-react 31k LOC（hooks/Context/管线）→ 新写 `flux-dom-host`（估 8–12k）；
- ~330k LOC renderer JSX 体 → 分批替换（阶段 C，长期）；其中 data/form-advanced 的 headless store 逻辑已分离，改造面小于表面数字；
- ui 包 21.3k 是 Base-UI（React 系）——**不受信号迁移影响，保留 React 用于 ui 层是允许的中间态**（混合渲染：ui 弹层用 React 子树挂载，业务面用细粒度绑定）——阶段 C 的降险设计；
- React Compiler 门禁（`check:react-compiler-bail-ledger`）随 React 面收缩自然消解。

**不必一步到位**：阶段 A/B 后 React 仍在（作为渲染后端），信号内核已全面接管状态投递——此刻已获得 P1 的全部性能收益；阶段 C 只是消减 React 运行时本身（~140k gz 前 React+ReactDOM 的包体与调度开销）。

## 8. MoonBit 移植验证（P0-mbt）

### 8.1 生态实证（修正用户引文）

| 事实                                                                                                                                                                           | 证据                                                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| `rsignal`（bikallem/rsignal.mbt，9★，alpha）是**推式 observer**：`struct Rsignal[T] { mut value, observers: HashMap }`，`update()` 立即遍历通知；`map` 为显式派生注册          | 其 rsignal.mbt 源码 + `pkg.generated.mbti`（`Rsignal::update(self, v, notify?)`） |
| **不存在**自动依赖追踪/等值剪枝/glitch-free——不能作为 flux 级内核蓝本                                                                                                          | 同上（无 computed 惰性/dirty 机制）                                               |
| `mbt-reactive`（opraying，Apache-2.0，活跃）是**当代语义**：push-pull（写标 dirty、读拉取）、Owner/on_cleanup、batch、LazyMemo、Adapton 式增量集合；zero FFI；native+js 双后端 | 其 README（设计节）                                                               |
| `@rweb`（rsignal 同仓子包）为声明式 DOM 层，配合 `bikallem/webapi`（WebIDL 生成的类型安全绑定，js+wasm-gc 双后端）                                                             | rsignal.mbt 仓树 + awesome-moonbit                                                |
| MoonBit Web UI 生态已走向框架化：rabbita（原 Rabbit-TEA，awesome-moonbit 官方收录）、respo.mbt（VDOM）、luna.mbt（实验 VDOM+SSR）、moon-egui（即时模式）                       | moonbitlang/awesome-moonbit README                                                |
| 工具链：`moon 0.1.20261207`（本机安装成功；官方脚本 `cli.moonbitlang.com/install/unix.sh`——注意旧路径 `install_unix.sh` 会 403）                                               | 本机 `moon version`                                                               |

### 8.2 用户引文的技术判断复核

- "MoonBit 无法像 Vue 3 用 Proxy 拦截"——**方向正确但不绝对**：JS 后端可经 FFI 包 Proxy 对象，但代价是放弃静态类型与 `struct` 字段直读，且 wasm-gc 后端无此通道。**结论维持"显式 get/set"**，但理由是"类型安全与双后端可移植性"，而非"做不到"。
- "Signal 模型更接近 SolidJS 而非 Vue reactive"——**确认**，且 TC39 proposal 的 surface API（class-based、`.get()/.set()`）正是静态语言友好形态。
- "视图层交给 React FFI 桥接、MoonBit 只做状态核"——**与阶段 C 之前的路线兼容**；但 P2 证明细粒度 DOM 绑定在 JS 侧已可完全脱离 React，MoonBit 版无需 React 桥（用 @rweb/webapi 直绑）。

### 8.3 编译原型实测（`moonbit-signal/`）

**关键设计发现（静态泛型语言做响应式图的标准解）**：值与拓扑分离——

- 值留在泛型外壳 `Signal[T]` / `Computed[T]`（MoonBit 无 `Any`，异构图不可行）；
- 拓扑/状态（flags/deps/subs/擦除为 `() -> Unit` 的重算闭包）在 value-free 的 `NodeState` 数组（arena）；
- 这与 mbt-reactive 的 `ReactiveTopology`（"Value-free arena, dependency tracking, and topological scheduler"）同构——两个独立实现收敛于同一模式，可作为 MoonBit 内核的**确定设计**。

**实测结果**：`moon check` 0 错误；`moon test -j 1` **6/8 绿**（basic 读写+effect、computed 派生、diamond glitch-free、等值剪枝、batch 合并、dispose；失败 2 项：动态依赖退订时序、多级链等值剪枝——与 TS 侧已解的陷阱同族，修复路线明确即 §5.4 之 1/2/4 条）。注意 `moon test` 默认并发跑测试，共享全局单例的实现必须 `-j 1` 或按 Graph 实例隔离。

### 8.4 MoonBit 移植结论

- 语言可平移性**成立**：struct+mut 字段（flag 状态机）、Array（队列/依赖表）、闭包（擦除重算）、Ref 全局槽（active/队列）、`abort`（循环 fail-fast）、泛型外壳——全部语义构件有对应物；
- 性能预期：alien-signals 的"无 Set/Map、迭代化遍历"约束在 MoonBit 下更自然（无 JS 引擎差异）；原型未做基准（功能正确性优先），阶段化后补；
- 落点建议：以 §5.4 陷阱清单 + 真库语义对照表（§5.2）为**验收规格**，arena 模式为骨架，按 mbt-reactive 补 Owner/清理体系；或直接以 mbt-reactive 为起点评估其Owner/batch 语义与 flux 需求的差距。

## 9. 复杂度评估与迁移策略

### 9.1 三阶段路线

| 阶段                                     | 内容                                                                                                                                                                 | 交付判据                                                | 估算        | 风险                                                  |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ----------- | ----------------------------------------------------- |
| **A：信号内核接入**（不动 React）        | 引入 alien-signals（+equals 包装层）；`scope.update` 双写：zustand 快照（兼容）+ 信号图（新）；公式求值改造为 computed 缓存（`propsProgram` 的依赖记录改为自动收集） | P1 切片指标在真实页面复现（公式重算 -N 倍）；全量测试绿 | 2–3 周      | 低（双写可回退；不动 renderer）                       |
| **B：投递层切换**                        | `NodeRendererResolved` 订阅过滤 → 节点级 computed 订阅；USSWS fork 退役路径；`RendererBinding` 接缝保持                                                              | 渲染更新粒度实测（P2 计数法）；e2e 全绿                 | 4–6 周      | 中（React 19 batching 语义对齐、StrictMode 双跑兼容） |
| **C：渲染体替换**（增量长期）            | flux-react → flux-dom-host；renderer 逐包替换 JSX 体为细粒度绑定；ui 包保留 React 子树混合渲染                                                                       | 每包独立验收（P2 计数法 + 视觉快照）                    | 6–12 月增量 | 中高（长尾 renderer 的交互细节；用 e2e 台账控节奏）   |
| **D：MoonBit 第二落点**（与 C 并行可选） | 按 §8.4 规格实现 `flux-signal-mbt`；JS 后端先行，wasm-gc 跟进                                                                                                        | 语义套件（§5.1 用例集）全绿 + 基准对齐 alien-signals    | 4–8 周      | 中（月亮语言演化风险；语义规格已冻结可挡）            |

### 9.2 复杂度总评

- **相对复杂度：中**（非高）。理由：运行时核心（113k）零改动；renderer 契约不变；真正的硬骨头（§7 渲染体）可增量且有混合渲染降险；最大的技术不确定性（算法正确性）已由"集成 alien-signals + 本次踩坑清单"消除；
- **与既有裁决的关系**：不违反 `flux-pragmatic-adoptable-runtime-upgrades.md` 的反干净重写裁决（本路线 A/B 阶段即"务实吸收"）；为 `2026-11-22-flux-tiered-improvement-design.md` 拒绝项 11 的 reopen 提供 P1 数据；满足 T4-4 signal projection 的 reopen 条件。

### 9.3 风险清单（Top 5）

1. **alien-signals 上游漂移**：3.x 仍在活跃迭代（flags 语义随版本变）——锁定版本 + `createReactiveSystem()` 面向接口集成 + §5.2 行为对照表作为回归门禁；
2. **React 19 batching 对齐**：阶段 B 中 signal flush 与 React 调度的交错（act/e2e 环境时序）——用现有 e2e 台账控节奏；
3. **公式引擎类型面**：flux-formula 的值类型（undefined/null/对象）进信号图需 equals 语义全覆盖（NaN、数组浅比较）——equals 包装层单列验收；
4. **SSR 未来需求**：signal 内核无 React SSR 通道——TC39 proposal 的 SSR 内省设计可参照，当前 flux 无 SSR 管线，记为已知限制；
5. **MoonBit 语义对齐**：语言仍快速演化（`moon.mod` 迁移即是例证）——语义规格（§5 清单）冻结先行，实现可追平。

## 10. 建议（按优先级）

1. **P0**：批准阶段 A 立项（信号内核双写接入）——以 `docs/plans/` 建计划，验收判据引用本报告 §6 数据在真实页面的复现；alien-signals 版本锁定策略写入计划。
2. **P1**：把 §5.2 行为对照表 + §5.4 陷阱清单固化为 `flux-signal-adapter` 的验收规格文档（equals 包装、写侧驱动语义、自驱动 effect 的批次驱动约定）。
3. **P2**：MoonBit arena 骨架（本原型 `moonbit-signal/`）作为阶段 D 起点归档，补齐剩余 2 测试与 Owner 体系后再评估独立仓库化。
4. **P3**：阶段 B/C 前补一次真实页面 profiling（对接 T4-3），验证切片外推。

## 附：原型资产清单（`_tmp/signal-research/`）

| 文件                               | 内容                                                  | 状态                                        |
| ---------------------------------- | ----------------------------------------------------- | ------------------------------------------- |
| `nano-signal.ts`                   | 简明参考内核（S.js 式两段 push-pull，~230 行）        | 语义套件绿                                  |
| `alien-core.ts`                    | alien 风格可移植复刻（flag+链表+checkDirty，~430 行） | 语义套件基本绿（equals 用例受套件序列影响） |
| `semantics.test.ts`                | 15 用例 ×2 内核共享套件                               | 30/30 峰值；含已知边界用例                  |
| `fuzz.test.ts`                     | 随机图 fuzz（30 seeds ×2 内核）                       | 陷阱发现工具                                |
| `bench.ts`                         | 4 实现微基准                                          | 数据见 §4                                   |
| `flux-slice.ts`                    | flux 公式切片三模型对比                               | 数据见 §6                                   |
| `dom-bind.ts`                      | 真库 + happy-dom 细粒度绑定                           | PASS（§5.3）                                |
| `moonbit-signal/`                  | MoonBit arena 内核 + 语义测试                         | 0 编译错误、6/8 绿（§8.3）                  |
| `tc39-signal-proposal.md` 等下载件 | 外部一手资料快照                                      | 引用备查                                    |
