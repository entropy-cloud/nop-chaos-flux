---
status: active
mission: flux-runtime-performance
work-item: FW-1
verify: [verify]
---

# 2026-12-28-fw1-store-channel-deps-index-plan FW-1（rewrite）：store 通道订阅结构统一到 deps 感知索引（用户裁定「现在就修复，结构先统一到最优形式」）

> Source: 2026-12-28 双 agent 共识裁决分歧（A=defer / B=rewrite）→ **用户裁定 rewrite 且结构先统一最优形式**；FW-5 后继教训：结构性统一优先于逐点优化。
> Related: 残留锚点 `packages/flux-runtime/src/state-kernel/kernel.ts`（`__subscribeChange__` deps:undefined 硬编码，:608-656 段；alwaysBucket :61/:102；逐写候选重检 :275/:256）；deps 感知先例 `scope-subscribe-deps.ts:132-151`（WI12）；消费者 `renderer-reaction-handle.ts:292`、`source-registry.ts:314`、`reaction-runtime.ts:136`、`hook-subscriptions.ts:217`（静态 deps 可索引）、`node-resolution-fallback-subscribe.ts:51`（wildcard by design 留全通道）；FW-13② `__fanoutStats__`（kernel-diagnostics.ts）= 测量面；FW-12 bench（扩展 workload 承载）；kernel-contract.ts:47 `subscribeDeps` 冻结签名不动。
> 口径纪律：**仅 kernel/store-channel 计数（candidates/rechecks/hits）判据，无页面 p95 宣称**（12-27 A/B：页面瓶颈 = React commit）；红线 3（不粗化）+ 红线 4（wildcard/broadAccess 保守回退不得削弱）全程钉住。

## Current Baseline

- store 通道订阅全量落 alwaysBucket（deps 被通道丢弃、仅在 wrapper 回调内自过滤）；deps 感知路径（scope-subscribe-deps/WI12）只覆盖 `subscribeScopeDeps` 形态，不覆盖裸 `__subscribeChange__`。
- 消费者分类（FW-1 分歧轮 B 代理核实）：hook-subscriptions 静态 deps 注册（可索引）；renderer-reaction-handle/reaction-runtime/source-registry 需逐个盘点 deps 可知性；node-resolution-fallback 动态 deps（wildcard 语义，留全通道）。
- 测量面现成：FW-13② 扇出统计 + FW-12 bench（新增 store-channel workload 即可）。

## Goals

- **结构统一（用户指令优先项）**：store 通道订阅收敛到单一 deps 感知最优形式——`KernelInternalChangeChannel` 携静态 deps → rootBuckets 索引直达；动态/unknown deps 保留 alwaysBucket 保守回退（红线 4）。统一后不再存在「通道丢 deps + 回调自过滤」的双轨形态。
- 行级判别：不粗化（合并后 wake 集合 == 原 wake 集合）；wildcard 回退不削弱。
- measurement-gated 判据：扩展 FW-12 bench store-channel workload（deps 携带 × N 订阅者）before/after candidates/rechecks/hits 计数；Phase 1 先以 FW-13② 扇出基线确立量级（量级不显著仍完成结构统一——用户指令；但如实报告收益预期）。

## Non-Goals

- 页面 p95 宣称；FW-10 信号图轨；kernel-contract `subscribeDeps` 公开签名变更；FW-13② 面语义变更。

## Test Strategy

- Tier: **Must automate**——结构统一判别（静态 deps 订阅不再落 alwaysBucket / 索引直达命中 / wildcard 仍全通道）+ wake 集合不粗化判别 + 既有全量回归，先红后绿。

## Task Route

- Type: `architecture change`（kernel 订阅通道结构统一；Protected Area——本 plan 即证据链，独立 review/audit 为关卡）
- Owner Docs: `docs/architecture/flux-runtime-module-boundaries.md` + `dependency-tracking.md`（§1.5/§1.6 订阅通道改述——roadmap 横切义务）
- Skill Selection Basis: Skill: none

## Infrastructure And Config Prereqs

- 无外部依赖；测量面 = FW-12 bench 扩展 + FW-13② 统计。

## Phase 1 — 扇出基线 + 消费者 deps 可知性盘点（LANDED 2026-12-28）

Targets: 本文件落字, `scripts/bench/`（store-channel workload 扩展）
Skill: none

- [x] Decision: **消费者 deps 可知性盘点**（判据 = 静态 deps 可知 **且** 无 pre-hit-test 时序义务）——五类消费方逐一判定，落字如下：
  - **可索引（静态 deps，无 pre-hit-test 义务）**：
    - `packages/flux-react/src/hook-subscriptions.ts:217`（`createScopeSubscribe`，paths → 一次性构建的静态 `ScopeDependencySet`，回调内无 pre-hit-test 义务）→ 走 scope 附属 `subscribeDeps` 通道，FW-1 后自动索引直达。
    - `packages/flux-runtime/src/renderer-reaction-handle.ts:292-294`（静态 `dependencySet`（:85 `createRootDependencySet(dependsOnRoots)`），mergedIgnoreRoots 仅参与过滤、位于 hit test 之前无时序义务）→ 索引直达。
    - `packages/flux-runtime/src/async-data/reaction-runtime.ts:136-138`——**修订预标**：iteration-1 预标「留全通道」，复核证据：deps 每次评估后 identity 变更**必然重注册**（:170-175 `ensureScopeSubscription` 以 `activeDepsSubscription === dependencies` 判等重注册），deps:undefined 窗口由通道保守落 alwaysBucket、deps:defined 窗口索引直达——满足收紧判据（静态 per-entry + 无 pre-hit-test 义务；回调仅 abort/subscribed 守卫后 `scheduleReaction(change.paths)`），判定**条件可索引**（undefined 动态窗口留全通道）。
  - **留全通道（wildcard by design / pre-hit-test 时序义务 load-bearing）**：
    - `packages/flux-runtime/src/async-data/source-registry.ts:314-317`——dashboard-filter 诊断必须先于依赖命中执行（回调内 OR gate + deps 每变化新鲜读取），deps:undefined wildcard entry 保守 alwaysBucket，回调内 hit gate 经 kernel-internal hit channel 不变。
    - `packages/flux-react/src/node-resolution-fallback-subscribe.ts:51`——meta/props 依赖集每次 resolution 重采集（动态 OR gate 在回调），deps:undefined wildcard 留全通道。
- [x] Add: FW-12 bench 增 store-channel workload——`packages/flux-runtime/src/state-kernel/__tests__/kernel-dispatch.bench.ts` W4（`buildStoreChannelWorkload`：400 业务键 × 200 静态 deps 订阅者 × 500 写 × 双通道 indexed/wildcard 臂 × 双后端，逐写唤醒数判据 = indexed 臂严格等于订阅者命中集、wildcard 臂恒 200/写）；bench 后缀不入默认 test 门，`pnpm bench:kernel-dispatch` 复跑。core 契约测试 4→5 例绿。
- [x] Proof: **before 基线**（FW-13② 扇出面，kernel-dispatch bench W4 记录面；**load 47.36 非合同窗口，如实标注**；数字仅用于同写模式 after 对照）：统一前两臂行为相同（deps 被通道丢弃、全落 alwaysBucket）——signal 后端每臂 candidates=rechecks=hits=1,200,000（warmup+5 samples × 500 写 × 2 path 归并 × 200 候选；**每写 per path 候选/重检 = 200、双 path 归并 400**）；wildcard 臂 after 对照读数 1,203,000（含 indexed 臂先行贡献的 3,000，单臂口径仍 400/写）。
- [x] Proof: 判据测试先行（红）——`packages/flux-runtime/src/state-kernel/__tests__/fw1-store-channel.test.ts` 7 例：红证据 = `fw1 static-deps subscription is root-bucket indexed...` 一例 `expected 2 to be +0`（:63，无关写 `scope.update('other',1)` 后 fanout candidates=2 > 0，证明静态 deps 订阅落 alwaysBucket 被逐写物化为候选）；其余 6 例为 wake 集合/时序/wildcard 回退保持锁（统一前即绿，红只锚定索引判据）。实跑：1 failed / 1851 passed（2026-12-28 19:04）。

Exit Criteria:

- [x] 盘点落字 + workload + before 基线 + 红证据齐。

## Phase 2 — 结构统一实现（LANDED 2026-12-28）

Targets: `packages/flux-runtime/src/state-kernel/kernel.ts`, `packages/flux-runtime/src/state-kernel/scope-subscribe-deps.ts`, `packages/flux-runtime/src/state-kernel/__tests__/fw1-store-channel.test.ts` 转绿
Skill: none

- [x] Decision: **D-5 重裁决 + 命中测试 change 裁决**——显式 supersede WI12 D-5「条目注册为 wildcard 候选、业务路径命中测试留在订阅模块」条款（kernel-contract.ts KernelInternalChangeChannel 注记已改述）：**per-store-class 裁决 = kernel scope store 类的 entry 级谓词用 flush change**。机制：`kernel-scope-store.ts` 落 `__writeRecord__` 注解写——LAST_CHANGE_KEY 记录仍存于自身键下，但 flush change 的 `pendingKeys` 登记业务 change paths（`normalizedChange.paths`；snapshot 键保持自身键），故该 store 类 flush change 与 `getLastChange()` 谓词**重合**（FW-13② fanout 面因此获得业务路径粒度——副产品收益）。wildcard 残留类（deps:undefined / backplane 通道）谓词仍在订阅模块对 `getLastChange() ?? flushChange` 不变。已知收窄（落字为裁决一部分）：`__scopeId__` setter 直写 LAST_CHANGE_KEY（旧 paths=`['lastChange']`）场景下，旧 alwaysBucket 形态会以**过期** getLastChange 命中产生虚假通知——新形态不再候选化，属缺陷修复级收窄；characterization 全绿证明无消费方依赖该虚假唤醒。
- [x] Fix: `__subscribeChange__` 通道携静态 deps → rootBuckets 索引直达（kernel.ts spec.deps 透传 registerEntry；indexEntry wildcard→always / `[]`→none / roots→buckets 既有机制复用）；deps:undefined/动态/broadAccess 保守留 alwaysBucket（红线 4）；backplane 通道（store-backed adapter / composite / local projection）无 kernel 参与不索引、订阅模块过滤+命中路径逐字保留（channel kind 区分）。`renderer-reaction-handle.ts` 路径已补全为 `packages/flux-runtime/src/renderer-reaction-handle.ts:292`。stage-a 副本（`__tests__/stage-a-kernel-replica.ts`）同步镜像三面（writeRecord 注解参 / `__writeRecord__` / channel deps 透传）以保 differential 等价锁定。
- [x] Fix: 消费者迁移到统一形式——hook-subscriptions（flux-react）与 renderer-reaction-handle 静态 deps 经 `subscribeScopeDeps` 自动索引直达（零消费者代码改动，通道层统一承载）；wildcard 消费方（source-registry / node-resolution-fallback / reaction-runtime undefined 窗口）显式登记留全通道理由见 Phase 1 盘点。
- [x] Proof: 判据测试绿（索引直达 + 不粗化 + 回退不变，7/7）；kernel/flux-runtime 全套绿（**188 files：1853 passed / 1 skipped，含 wi12/wi11 differential/characterization 锁全绿**）；bench after 计数对照（同写模式，signal 后端，合同窗口 load 24.85–35.01）：indexed 臂 candidates=rechecks=hits=**3,000**（3,000 flush × 平均 1 候选；wildcard 臂单臂口径 400/写）——**每写 kernel 候选/重检 400 → 1（ subscriber-dense scope，200 静态 deps 订阅者）**；wall median 14.7→11.7ms（~20%，如实标注仅 kernel 层、无页面宣称）。stage-a 扇出面无 fanout 记录（replica 无 FW-13② 面），仅 timing。

Exit Criteria:

- [x] 双轨形态消除（结构统一：deps 静态 → 索引直达，deps 未知 → 保守 alwaysBucket，同一通道单一判别面）；判据绿；回归全绿。
- [x] owner doc：boundaries + dependency-tracking.md 通道改述（§1.5 FW-1 索引段 + §1.6 双位谓词注记 + §1.8 reaction 条件索引注记；boundaries state-kernel 清单 `scope-subscribe-deps.ts` 条目改述）。

## Phase 3 — 门禁与收口

Targets: `docs/logs/`
Skill: none

- [x] Proof: `pnpm verify` exit 0 零新增红。（见 Verification；2026-12-28 coordinator 复跑：93/93 turbo tasks，首跑 scheduling 包测试瞬时抖动单独复跑 1138/1138 绿后全量复跑 exit 0）
- [x] coordinator 义务注记：roadmap FW-1 tick + Gate 1/3 状态提示（Gate 1（FW-7/10）、Gate 3（FW-9+FW-13 人工验收）维持待需求方，见 docs/logs 收口条目）。

Exit Criteria:

- [x] verify 全绿；docs/logs 收口条目；roadmap tick 归 coordinator。

## Execution

- Executor: fw1-exec
  - 2026-12-28 dispatch；三阶段全链执行；Phase 3 收口由 coordinator 会话接续（verify 复跑 + receipt 落字 + 交付）

## Draft Review Record

- dispatch review #review-fw1-20261228-1-4e77b908 to fw1-review
- 2026-12-28：iteration 1，共识 needs-revision #review-fw1-20261228-1-4e77b908
  - 阻塞 2：①D-5 重裁决缺失（命中测试移入 kernel flush 循环测的是 flush change 非 getLastChange——wake 集合等价不可证）；②消费者盘点判据过弱（reaction-runtime 的 pre-hit-test 时序义务为 load-bearing，仅「deps 可知」不足以判定可索引）。全部采纳落字；非阻塞：renderer-reaction-handle 路径补全包路径；before/after 计数须同写模式对照（executor 纪律承载）。
- dispatch review #review-fw1-20261228-2-8f3a1c46 to fw1-review
- 2026-12-28：iteration 2，共识 pass #review-fw1-20261228-2-8f3a1c46
  - 两阻塞消解逐项核验（D-5 supersession + per-store-class 命中测试裁决入 Phase 2；盘点判据收紧且两处 stay-in-full-channel 预标）；机制可行性（registerEntry :61-108 已支持 deps→rootBuckets、冻结 subscribeDeps 不动、红线 3/4/6 钉住）、measurement 诚实（无页面宣称）、冷启动可执行——维持。

## Verification

- payload d1ac85f361569497da5a82c78a2fb9abfacedeb28cd781d968cdeef1d47a7d8c base=9aca9c2ae13d9ceaad7d515e0d8685a7262735be paths=["docs/architecture/dependency-tracking.md","docs/architecture/flux-runtime-module-boundaries.md","docs/architecture/performance-design-requirements.md","docs/backlog/flux-runtime-performance-roadmap.md","docs/logs/2026/12-28.md","docs/plans/2026-12-28-fw1-store-channel-deps-index-plan.md","packages/flux-runtime/src/state-kernel/__tests__/fw1-store-channel.test.ts","packages/flux-runtime/src/state-kernel/__tests__/kernel-dispatch-bench-core.test.ts","packages/flux-runtime/src/state-kernel/__tests__/kernel-dispatch-bench-core.ts","packages/flux-runtime/src/state-kernel/__tests__/kernel-dispatch.bench.ts","packages/flux-runtime/src/state-kernel/__tests__/stage-a-kernel-replica.ts","packages/flux-runtime/src/state-kernel/kernel-contract.ts","packages/flux-runtime/src/state-kernel/kernel-scope-store.ts","packages/flux-runtime/src/state-kernel/kernel.ts","packages/flux-runtime/src/state-kernel/scope-subscribe-deps.ts"]
- pass verify fw1-20261228-coord exit=0 payload=d1ac85f361569497da5a82c78a2fb9abfacedeb28cd781d968cdeef1d47a7d8c
- coordinator 复跑口径：executor 阶段 kernel/flux-runtime 全套绿（188 files 1853 passed / 1 skipped）；coordinator `pnpm verify` exit 0（93/93 turbo tasks；首跑 scheduling 包瞬时抖动单独复跑 1138/1138 绿后全量复跑通过）。

## Closure

- dispatch audit #audit-fw1-20261228-1-a2cefe74 to fw1-audit
  - coordinator 会话派发独立 closure auditor（fresh session，与 drafter/executor 无关）
- accepted #audit-fw1-20261228-1-a2cefe74 closure audit pass——亲验：fw1 判据 7/7 绿（vitest 单文件复跑）+ flux-runtime 全套 188 files 1853 passed/1 skipped 复跑吻合 executor 口径；kernel.ts `__subscribeChange__` spec.deps 透传 registerEntry（旧 deps:undefined 硬编码移除），indexEntry `!deps||wildcard`→alwaysBucket（红线 4 在位）、`[]`→none、静态 roots→rootBuckets，flush 循环候选收集后 ignoreRoots 先于内核侧命中测试；kernel-scope-store `__writeRecord__` LAST_CHANGE_KEY 记录仍存自身键、flush pendingKeys 登记业务 paths（SNAPSHOT_KEY 保持自身键）；kernel-contract `subscribeDeps` 冻结签名未动 + D-5 supersession 注记在位、wi12 源文本锁绿（indexed 分支不新增 hit 函数引用）；stage-a 镜像三面（writeRecord changePaths 参/deps 透传/**writeRecord** face）与主实现同构，cross-backend differential（six-semantics/ERP/snapshot-plumbing 经新 **writeRecord** 面双后端）绿；scope-subscribe-deps backplane 分支代码逐字未动（deps 仅 kind==='kernel' 透传，delivered 形态与 wildcard 路径同构）；W4 bench 双臂 wake 模型断言（indexed=命中集、wildcard 恒 200）+ core 契约 4→5 例；owner doc 四件（dependency-tracking §1.5/§1.6/§1.8、boundaries scope-subscribe-deps 条目、P7 推广注记、roadmap done tick + logs 收口条）与实现一致、口径仅 kernel 计数无页面宣称；15 payload 路径逐 diff 审阅无 FW-1 语义外夹带。已知 Minor（不阻塞，建议后继注记收编）：①D-5「谓词重合」在两角不成立未落字——deps root 撞记录键名 'snapshot'（每业务写超集唤醒）与 action-window 多写合并 flush（flush=union paths vs getLastChange=last，方向为修复旧形态漏通知，post⊇pre 无漏报，dependency-tracking §1.6 "byte-identical" 系单写口径过强声称）；②backplane composite 可达面 subscribeScopeDeps 零直测（继承 WI9 退役 kernel-less 用例后缺口，FW-1 未削弱、由逐字未动 diff 构造性承绿）。交互覆盖：静态 deps 订阅=fw1 例1-4+wi12-scope-subscribe-deps 各例+wi12-hook-fallback 与 renderer-reaction-handle characterization（消费面）；wildcard 订阅=fw1 例5/例7（['*'] change）+wi12 undefined-deps 例（W4 wildcard 臂仅 bench 门非默认 test 门）；动态 deps 重注册=reaction-runtime.test+wi12-reaction-runtime-characterization+reaction-runtime-array-watch（行为锁全绿，无 fanout 级索引断言——由通道层 fw1 测试+同一 subscribeScopeDeps 代码路径替代承绿）；backplane 通道=零直测（替代=逐字未动 diff+composite 行为测试 scope-composite-chain/bug30-lastchange-freshness 间接）；stage-a 差分等价=kernel-cross-backend-differential 三 describe+W4 stage-a 臂（bench 门）。payload=d1ac85f361569497da5a82c78a2fb9abfacedeb28cd781d968cdeef1d47a7d8c ownership=whole-files

## Deferred But Adjudicated
