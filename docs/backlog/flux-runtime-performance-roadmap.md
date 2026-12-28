# flux 运行时性能全面提升路线图（10x 分解 · FW 系列）

> 最后更新：2026-12-27 · 来源：用户指令"实现 10 倍的性能改进，10 倍的优化设计，达到历史上最优的架构设计标准" → 2026-12-09 三路深度探索（性能治理文档 / 运行时热路径 / 构建包基线）+ 计划审批通过；**2026-12-27 增量修订**——内核 signal 后端（SMK WI11/WI6/WI13）落地后的双后端微基准 + playground M5 同负载 A/B 实测（见下方基线增量节），据此新增 FW-7..FW-13（含基准工具链产品化 FW-11/FW-12、debugger 性能诊断增强包 FW-13）、FW-1/FW-2 重定靶注记。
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

## 2026-12-27 实测基线增量（signal 后端时代）

- **kernel 订阅派发微基准**（双后端同序列，`docs/logs/2026/12-27.md`）：精确路径订阅 × 2000 写 stage-A 61–126ms vs signal ~2ms（**30–62×**）；wildcard 20–60×；node-runtime 文本管线 ~15%（噪声边缘），resolve 输出逐字节等价。结论：**订阅派发成本已由 signal 后端数量级压低**——FW-1 原始靶（订阅唤醒 O(1)）在 kernel 层已被 SMK WI13 索引 + WI6 graph-track 大幅兑现；FW-1 残余 = `state-kernel/scope-subscribe-deps.ts` 层**业务路径索引**（2026-12-26 审计重锚方向不变，但收益上限因 signal 派发加速而显著缩小，需 plan 复核后再投入）。
- **FW-2 状态注记**：节点 props/meta 缓存 + equals 剪枝已由 SMK WI7 DerivedCell（computed `shallowEqual`）覆盖主半边；FW-2 残余（依赖粒度跳过）按 2026-12-26 审计归 followups-WI6（已落 graph-track）。FW-2 在下一轮 plan 复核时裁决「关闭」或「重定靶」，未裁决前保持 `planned` 不动。
- **playground M5 同负载 A/B**（`docs/logs/2026-12-27.md`；同 HEAD 翻转 DEFAULT_BACKEND，3+3 probes，load 25–32 披露）：filter/scope-write/pagination p95 与 scroll fps 双后端全在噪声内——**页面级瓶颈是 React commit/渲染，不是存储后端**。分解数据（filter 20 步）：20 步 → **81 commits（~4/击键）**、React 渲染总耗时 ≈ bracket 全耗时、平均单 commit 30.3ms。三个未覆盖的杠杆进入本表：**commit 数削减（FW-7）/ 行级 memo + compiler bail 热路径（FW-8）/ 公式求值信号图轨（FW-10）**；配套诊断缺口 **debugger 全家桶：commit-profile + why-rendered verdict（FW-9）+ 性能诊断增强包（信号依赖边导出 / 订阅扇出热点面板 / 公式求值计数器，FW-13）**；测量工艺缺口 **基准工具链产品化（FW-11）/ kernel 微基准转正（FW-12）**——本轮全部测量靠 `_tmp` 临时脚本与手工 A/B 交错完成，不可复跑、不可进回归，须先工具化再优化。
- **wake 口径变更**：WI5 fork `useSyncExternalStore` 退役后页级 wake 包装器计数面已变（本轮双后端 woken=0，registrations=196），与 WI11 时代 wakeMedian=99 不可跨代对照；FW-1 复测须以新口径重录 before（工具面：FW-11 采集器参数化 + FW-12 微基准转正为前置）。

## Phase Status

> 唯一动态状态区。`todo → planned`（draft review 过）`→ done`（closure audit 过）。

| Work Item | 名称                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Status                                                   |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| FW-1      | 订阅唤醒 O(1) 化：ScopeStore 按路径订阅索引（`subscribeToPaths` + prefix 索引，机制先例 FormStore `subscribeToPath` P7 契约）；全量订阅者（node-renderer-resolved / source-registry / reaction-runtime 等）迁移，wildcard/broadAccess 保守回退全量通道                                                                                                                                                                                                                                                                                                                                                                                           | `planned`                                                |
| FW-2      | 快照检查免重算：`node-renderer-resolved` getSnapshot 路径 revision 门控，依赖未命中直接返回缓存 resolvedMeta/resolvedProps                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `planned`                                                |
| FW-3      | 求值分配收敛：EvalContext 按 (scope, revision) 复用 + registry 快照按 epoch 复用 ✅ 2026-12-28 落地（`docs/plans/2026-12-28-fw3-eval-allocation-reuse-plan.md`；EvalContext (scope,revision) 复用缓存 flux-runtime 侧 + materialize 快照随 context 生命周期；分配计数口径：materialize 面 10x 降、pipeline 面诚实零收益（每 revision 单次求值）；「registry 快照按 epoch」措辞以 kernel revision 语义更正；墙钟无宣称）                                                                                                                                                                                                                          | `done`                                                   |
| FW-4      | bundle 主入口懒化：`flux-bundle` barrel 中 mobile/scheduling/3d 等 definition 层迁出主入口（createLazyRendererComponent 懒边界先例已在内）✅ 2026-12-28 mobile/scheduling 落地（`docs/plans/2026-12-28-fw4-bundle-main-entry-lazy-plan.md`；mainEntryBytes 5,663,178→5,492,825 基线收紧；附 resolve-time stamp 穿越 suspense 机制修复 + lesson 46）；**10x <1 MB 未达**——剩余 ≈4.5MB 在 basic/form/form-advanced/data/editor 族，归 R 轮候选                                                                                                                                                                                                     | `done`（本 WI 交付面；10x 渐进未竟）                     |
| FW-5      | 增量编译/结构 diff：schema 身份变化时按子树 diff 复用 TemplateNode（designer/editor 流主收益） ⏸ 2026-12-28 honest-defer（`docs/plans/2026-12-28-fw5-incremental-compile-diff-plan.md`；inventory/两裁决/skip 判据测试已落地——BLOCKER：编译 walk 单体+急切，真收益需 flux-compiler 公共面扩展（region-skip/子树供给入口）= 后继 slice；两裁决预录 restamp + keep-ids 直接可用）                                                                                                                                                                                                                                                                  | `deferred`（机制后继 slice：flux-compiler 编译入口扩展） |
| FW-14     | FW-5 后继 slice：flux-compiler 编译入口扩展（CompileSchemaOptions 增 region-skip/子树供给入口）+ 增量编译机制落地（两裁决预录于 `docs/plans/2026-12-28-fw5-incremental-compile-diff-plan.md` Deferred 节：restamp-inherit + keep-ids-and-continue；判据测试 it.skip 即直接消费品） ✅ 2026-12-28 落地（`docs/plans/2026-12-28-fw14-compiler-region-skip-plan.md`；subtree-supply 入口 + origin-map 键控，FW-5 判据 un-skip 转绿 7/7；单叶编辑 2101 节点访问/20.85ms → 3 访问/5.05ms；缺省零变化契约保持）                                                                                                                                        | `done`                                                   |
| FW-6      | store 写框架级合批：`createWriteDrain`（现仅 flux-renderers-ai 消费）推广到 action 驱动多写序列 ✅ 2026-12-28 落地（`docs/plans/2026-12-28-fw6-action-multi-write-batch-plan.md`；action 写窗口 writeBatch hook + macrotask-drain 穿 await 段；3 写→1 通知；production 通道缺陷由 closure audit 拦截修复——bug 100；write-drain 裁决不推广并澄清；时序变更文档化）                                                                                                                                                                                                                                                                                | `done`                                                   |
| FW-7      | 输入路径 commit 数削减：filter 输入 transition/防抖 + 订阅级联合并审计（locality probes 定位「一写多 commit」链）；目标 commits/击键 4 → ≤2（目标值待人工签核，见下）                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `todo`                                                   |
| FW-8      | 行级 memo 推广：PF-07 先例（React.memo + ref-stable handler）同构到 table/list 热路径行组件；`check:react-compiler-bail-ledger` 热路径 bail 削减（先红后绿） ✅ 2026-12-28 落地（`docs/plans/2026-12-28-fw8-row-memo-bail-hotpath-plan.md`；唯一目标 TableGroupHeaderRow memo 化 + 2 处 handler identity 修复，render 2→1；bail 5/5 保留零削减逐条复核；react19 基线 +1 裁决性上升 lesson 45 口径）                                                                                                                                                                                                                                              | `done`                                                   |
| FW-9      | debugger commit-profile：`<Profiler onRender>` 样本经诊断通道入 session events（`tag:"diag:commit"`，registerCdpChannel 先例）+ 面板 commit 时间线 ↔ kernel 写入时序对齐视图 + `why` 第五类目 `commit`（lastChange.paths × 订阅索引命中数/级联根） ✅ 2026-12-28 落地（`docs/plans/2026-12-28-fw9-commit-profile-why-verdict-plan.md`；`diag:commit` 帧通道 + kernel 写时间线 + why `commit` 类目 + bundle 对齐面；Gate 3 人工验收请求已登记）                                                                                                                                                                                                   | `done`                                                   |
| FW-10     | 公式求值信号图轨：`evaluateLeaf` → computed 图式传播（flux-slice 建模 200,970→4,030 重算的兑现复验；SMK WI11 Deferred 的另立计划项归并到本表）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `todo`                                                   |
| FW-11     | 基准工具链产品化：`_tmp/mmr-m5-bench-probe.mjs` + 安静窗采集器提升到 `scripts/bench/`（输出路径/端口参数化；修复 wi11-m5-collect.mjs 硬编码覆写 run 文件的缺陷；load <40 合同窗口守卫内置；**A/B interleave 模式**——同 HEAD 翻转 `DEFAULT_BACKEND` 交错采样 + 噪声判读，2026-12-27 手工工艺固化）+ `scripts/__tests__` 测试（flux-cli-perf-harness 先例）✅ 2026-12-27 落地（`docs/plans/2026-12-27-fw11-bench-toolchain-plan.md`；probe/batch/ab + lib 三件套 + 30 用例 + 真浏览器冒烟）                                                                                                                                                        | `done`                                                   |
| FW-12     | kernel 双后端派发微基准转正：2026-12-27 临时 vitest 基准（W1 精确订阅 ×2000 写 / W2 wildcard / W3 节点管线；双后端同序列 + 通知数等价校验）固化为可复跑 bench（如 `pnpm bench:kernel-dispatch`），FW-1 复测与 R 轮回归复用；基准脚本入 `scripts/bench/` 或包内 bench 面，不进 `pnpm test` 默认门 ✅ 2026-12-28 落地（`docs/plans/2026-12-28-fw12-kernel-dispatch-bench-plan.md`；包内 bench 面 `kernel-dispatch.bench.ts` + 等价守卫 + core 单测 11 例，首跑 W1 28.4x / W2 35.8x / W3 噪声边缘）                                                                                                                                                 | `done`                                                   |
| FW-13     | debugger 性能诊断增强包（三项，一个 plan）：① **信号依赖边导出**——面板依赖图从 signal graph-track 的真实读边导出（collector 轨 recordReadEdge 之外的真实边；SMK WI6 面与 2026-11-17 debugger roadmap WI12 形态先例）；② **订阅扇出热点面板**——`kernelFlushStats` + 订阅索引按路径命中统计 → 「哪些路径写入唤醒最多组件」排行（FW-7/8 优化的直接取数面）；③ **公式求值计数器**——per-node formula evaluate 次数入诊断包（FW-10 优化前后对比的取数面） ✅ 2026-12-28 落地（`docs/plans/2026-12-28-fw13-debugger-perf-diagnostics-plan.md`；`__kernelReadEdges__`/扇出统计/公式计数三面 + nop-debugger 消费面 + 活体验收；Gate 3 人工验收留待 FW-9） | `done`                                                   |

FW-1 + FW-2 原承载计划 `docs/plans/2026-12-09-fwp1-subscription-resolution-hotpath-plan.md` 已于 2026-12-28 经双 agent 共识裁决 superseded（锚点全失效 + FW-2 covered-by + FW-1 机制换靶）；FW-1 若裁定 rewrite 将以全新 FW-1-only plan 承载。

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

## Human Gates（horizon-goal lesson 19 硬规）

1. **目标数值签核（draft-time）**：FW-7 的「commits/击键 ≤2」与 FW-10 的复验目标为 AI 拟制值，进入对应 plan 前需人工确认或修订；未签核前相应 WI 只能做测量类交付（profile/审计），不得绑定优化目标宣称达标。
2. **裁剪签核**：任何「放弃某杠杆」的裁定（如认定行级 memo 在虚拟化场景无收益而砍 FW-8）需人工签字；AI 只能登记待裁剪项与证据。
3. **早期人工验收**：FW-9/FW-13 交付时以真实渲染会话（React DevTools Profiler + debugger 面板并读）做一次人工视角验收，作为后续优化轮的输入。

## 横切关注点

1. **与在飞队列隔离**：dialog-edit-locality WIP（工作树在飞）不在本表范围；flux-cli roadmap 的 MG/P5 属 CLI 轨不并入。
2. **owner doc 同步义务**：FW-1 → `dependency-tracking.md` §1.5/§1.6 订阅通道改述 + `performance-design-requirements.md` P7 节推广注记；FW-2 → `renderer-runtime.md`「Static fast path」节；FW-4 → `flux-bundle` 相关 release/architecture 文档；FW-5 → `flux-core.md` 编译管线节。
3. **基线登记义务**：bundle-size-baseline、scanner-baselines、knip-baseline 等随实际漂移按 dated-note 契约登记。
4. **10x 措辞纪律**：对外表述一律「逐指标 10x 分解 + 实测数字」，禁止"整体快 10 倍"式宣称（P8）。
