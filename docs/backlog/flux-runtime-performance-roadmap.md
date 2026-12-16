# flux 运行时性能全面提升路线图（10x 分解 · FW 系列）

> 最后更新：2026-12-09 · 来源：用户指令"实现 10 倍的性能改进，10 倍的优化设计，达到历史上最优的架构设计标准" → 2026-12-09 三路深度探索（性能治理文档 / 运行时热路径 / 构建包基线）+ 计划审批通过
> 性质：**Horizon-goal 路线图**（lesson 19 三硬规适用：目标词裁剪面需人工签核；逐轮 profile→热点→修→复测；放弃路径需人工签字）
> 基准口径：**P8 红线**——禁止跨环境宣称；所有 10x 目标逐指标定义在固定基准页（`#/performance-table` `?diagnostics=1`）+ 程序化固定交互脚本 + min-of-3 / sub-40 load 口径上，对照 `performance-design-requirements.md` §M5-prereq Benchmark Contract。

## 目的

把 mmr M5 收口后的**剩余**运行时热路径与交付面性能空间收敛为可执行编排。不重复已交付的 M5 三项静态优化（T4-1 静态依赖投影 / T4-2 编译缓存键 / T4-3 求值闭包复用，均已 landed）与 mmr M4b context 收敛；也不与 `docs/backlog/flux-cli-performance-roadmap.md`（CLI/e2e 执行器性能，独立 worktree 轨）重叠——本表只做**产品运行时 + 交付产物**的增量。

## 10x 指标分解（M5 基准合同同口径）

| 指标                                | before（M5 Closure Record，min of 3） | 10x 目标            | 承载项 |
| ----------------------------------- | ------------------------------------- | ------------------- | ------ |
| 单次 scope 变更唤醒订阅者数         | 65                                    | ≤ 6                 | FW-1   |
| filter-input p95 per-node commit    | 90.1ms                                | ≤ 9ms               | FW-2   |
| pagination-next p95 per-node commit | 87.1ms                                | ≤ 9ms               | FW-2   |
| bundle 主入口（mainEntryBytes）     | 5,479,361 B                           | < 1 MB              | FW-4   |
| 行级表达式求值分配                  | 每次 O(rows) 对象 churn               | 复用（零逐行分配）  | FW-3   |
| designer 流重编译                   | 全量 re-walk                          | 增量/结构 diff 分摊 | FW-5   |
| 多写序列通知次数                    | 每写一次通知                          | 合批单通知          | FW-6   |

诚实性注记：FW-2 的 ≤9ms 目标依赖 FW-1 + FW-2 叠加后的重算消除实测；若 after 复测证明该 bracket 的 commit 时间瓶颈不在重算（例如在子树 React commit 本身），按 §递归循环规则如实修订目标并记录——不达标不虚报。

## Phase Status

> 唯一动态状态区。`todo → planned`（draft review 过）`→ done`（closure audit 过）。

| Work Item | 名称                                                                                                                                                                                                                                                   | Status    |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------- |
| FW-1      | 订阅唤醒 O(1) 化：ScopeStore 按路径订阅索引（`subscribeToPaths` + prefix 索引，机制先例 FormStore `subscribeToPath` P7 契约）；全量订阅者（node-renderer-resolved / source-registry / reaction-runtime 等）迁移，wildcard/broadAccess 保守回退全量通道 | `planned` |
| FW-2      | 快照检查免重算：`node-renderer-resolved` getSnapshot 路径 revision 门控，依赖未命中直接返回缓存 resolvedMeta/resolvedProps                                                                                                                             | `planned` |
| FW-3      | 求值分配收敛：EvalContext 按 (scope, revision) 复用 + registry 快照按 epoch 复用                                                                                                                                                                       | `todo`    |
| FW-4      | bundle 主入口懒化：`flux-bundle` barrel 中 mobile/scheduling/3d 等 definition 层迁出主入口（createLazyRendererComponent 懒边界先例已在内）                                                                                                             | `todo`    |
| FW-5      | 增量编译/结构 diff：schema 身份变化时按子树 diff 复用 TemplateNode（designer/editor 流主收益）                                                                                                                                                         | `todo`    |
| FW-6      | store 写框架级合批：`createWriteDrain`（现仅 flux-renderers-ai 消费）推广到 action 驱动多写序列                                                                                                                                                        | `todo`    |

FW-1 + FW-2 由首个执行计划承载：`docs/plans/2026-12-09-fwp1-subscription-resolution-hotpath-plan.md`（status 见 plan frontmatter）。

## 框架/平台复用

- 基准 harness：`apps/playground/src/pages/performance-table/m5-bench.ts`（P95 commit 采样环 / rAF 滚动捕获 / 页 scope store 注册期 subscribe 包装唤醒计数，P9 DEV 门控）+ `_tmp/mmr-m5-bench-3runs.mjs` 采集驱动工艺
- 机制先例：FormStore `subscribeToPath`/`subscribeToPaths`（P7 per-path 契约，`docs/architecture/performance-design-requirements.md`）；`scope-change.ts` 依赖产物 WeakMap 缓存（P14）；`flux-core/src/utils/lifecycle/createWriteDrain`
- ratchet 门禁先例：`check:bundle-size`（FW-4 达标后收紧基线）；`check:flux-cli-perf-baseline`（离线校验 + 实测命令双件套模式）
- Protected Area 纪律：FW-1/FW-3 触及 `packages/flux-runtime`、`packages/flux-formula`、`packages/flux-core`——每项须 plan-first（owner doc + plan 证据链）

## 硬红线（沿 performance-design-requirements.md）

1. 基准合同（新增指标/阈值）先于优化代码落字（M5 同款红线）。
2. 时口径标签义务（P8）：`<Profiler>` actualDuration 是 commit 时，不是调度等待。
3. 不粗化任何子树的订阅/重渲集合（mmr M4b 判据网同款三重判别：聚合后 re-render 集合必须是原集合子集）。
4. wildcard/broadAccess 保守回退语义不得削弱（`scopeChangeHitsDependencies` 缺失即全通知的安全底线）。
5. React Compiler 基线：不加 compiler-hostile 模式；`'use no memo'` 台账只减不增（须判别网）。
6. 每项交付先红后绿判别测试 + 全量门禁（typecheck/build/lint/test/check 零新增红）。

## 递归优化循环

FW-1..FW-6 全部 done 后开 R 轮：profile（Chrome DevTools / m5-bench + convergence-profile 双通道）→ top 热点 → 修 → 复测，向本表追加 R.1…R.n 行。收敛判据：三指标全部进入 10x 目标带且连续两轮无新热点浮出；升级判据：需要动 dependency-tracking 规范语义（如 provenance-aware 匹配、T4-4 信号投影）时，另立后继 plan 并报人工。

## 横切关注点

1. **与在飞队列隔离**：dialog-edit-locality WIP（工作树在飞）不在本表范围；flux-cli roadmap 的 MG/P5 属 CLI 轨不并入。
2. **owner doc 同步义务**：FW-1 → `dependency-tracking.md` §1.5/§1.6 订阅通道改述 + `performance-design-requirements.md` P7 节推广注记；FW-2 → `renderer-runtime.md`「Static fast path」节；FW-4 → `flux-bundle` 相关 release/architecture 文档；FW-5 → `flux-core.md` 编译管线节。
3. **基线登记义务**：bundle-size-baseline、scanner-baselines、knip-baseline 等随实际漂移按 dated-note 契约登记。
4. **10x 措辞纪律**：对外表述一律「逐指标 10x 分解 + 实测数字」，禁止"整体快 10 倍"式宣称（P8）。
