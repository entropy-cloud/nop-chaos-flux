---
status: active
mission: state-management-kernel-followups
work-item: M3-WI6
verify:
  [
    typecheck-runtime,
    build-runtime,
    lint,
    test-runtime,
    test-semantic-suites,
    test-react,
    check,
    plan-status,
  ]
---

# 2026-12-26-2200-1 WI6 alien-signals 图式传播轨（signal-graph dependency edges behind the frozen StateKernel contract）

> Source: `docs/roadmaps/state-management-kernel-followups-roadmap.md` M3 WI6（alien-signals 图式传播轨；Deliverable: 图式轨实现 + 双形态基准对比 + flux-slice 活体数字落档）
> Related: `docs/plans/state-management-kernel/2026-12-24-0900-1-wi11-signal-kernel-switch-plan.md`（来源计划：两条 closure-audit Deferred 条目的正主）、`docs/plans/state-management-kernel/2026-12-24-0300-1-wi7-derived-cell-migration-plan.md`（吸收 WI7 Deferred「selector 逐字段自动收集」机制面）、`docs/logs/2026/12-25.md`（WI11 交付 + reopen 触发记录）、`docs/architecture/performance-design-requirements.md`（wake-ups 指标定义与 T4-4 判据）

## Current Baseline

- **来源 Deferred 引用（逐字，两条 closure-audit 条目）**：
  1. **alien-signals 图式传播轨未实现**（`docs/plans/state-management-kernel/2026-12-24-0900-1-wi11-signal-kernel-switch-plan.md:219-223`，`## Deferred But Adjudicated`）：「Classification: `out-of-scope improvement`；Why Not Blocking Closure: WI11 交付形态为「signal 存储基座 + 语义等价 kernel 机制」——§2.1 语义 6 双后端均强制 kernel 有序订阅表通知（design 审查结论即如此），watch/computed 沿 collector 收集轨（Decision 落 log）；图式传播收益未实现（M5 wake-ups 99=99 持平观测即为该裁决的实证面），且 12-21 flux-slice 建模数字不可外推到本形态（见上一条）。Successor Required: `yes`（reopening = 追求 signal-graph 依赖边传播的独立计划）」——**本计划即该 reopening 事件成立的独立计划**。
  2. **flux-slice 实测复核未执行（closure audit 条件项）**（同文件 `:213-218`）：「Classification: `deferred evidence gap`；Why Not Blocking Closure: `_tmp/signal-research/flux-slice.ts` 原型已被清理（gitignored，安装依赖前即失载体）；归档 12-21 数字按计划 prereq fallback 原样消费，并已在 log / Verification 注记披露为「未复跑且不可外推」——仅叙事输入，非承重证据……Successor Required: `yes`（reopening = 未来任何把 flux-slice 式投影当作 gate 证据的消费）」——**本 WI 把 flux-slice 活体复验当作 gate 证据消费（roadmap 明文义务），reopening 触发成立**。
  3. **日志侧 reopen 记录**（`docs/logs/2026/12-25.md`）：WI11 T4-4 判据事后实证消费条目（§Phase 4）——「wake-ups **99=99 无下降观测**……T4-4「信号投影 wake-ups 显著下降」正向观测**未出现**……图式传播收益需另立计划（若要兑现 flux-slice 建模需重启 watch/computed 信号图轨）」；闭卷条目——「未决已归属：WI11 Deferred 两条（flux-slice 活体复验未执行、alien-signals 图式传播轨未实现，reopen 均具名）」。
- **WI7 Deferred 吸收关系（roadmap WI6 注记要求引用）**：`docs/plans/state-management-kernel/2026-12-24-0300-1-wi7-derived-cell-migration-plan.md:164-170` §「selector 读路径逐字段自动收集（stage-A 精确化）」原文要点：「stage-A kernel 键控是 snapshot 级单 key……当前 `paths` hint 预订阅已提供精确订阅通道，watch 收集在该粒度下仅作兜底……Successor Required: `yes`——reopening event：kernel 引入 per-path 键控/读代理通道（阶段 B signal 的 `ScopeSignalRegistry`，WI11）或 WI12 统一订阅入口时重评；届时删除「paths hint 作为唯一精确通道」的约束。」**reopen 条件（per-path signal 键控 = `ScopeSignalRegistry`）已由 WI11 落地**；本 WI 的图式依赖边是该吸收关系的机制面收口——图式轨落地后，watch/computed 的失效判定由 per-path signal 依赖边驱动，「paths hint 为唯一精确通道」的约束正式解除（owner doc §2.4 D-3 措辞随 Phase 4 文档同步复核）。
- **alien-signals 依赖现状**：`packages/flux-runtime/package.json:21` `"alien-signals": "~3.2"`；lockfile 在案（`pnpm-lock.yaml:4667` resolution + `:11209` snapshot，`alien-signals@3.2.1`，零传递依赖）；实际安装 API 面（`node_modules/.pnpm/alien-signals@3.2.1/.../types/index.d.ts`）：`signal` / `computed` / `effect` / `effectScope` / `trigger`（`effect` 即图式传播轨所需的依赖边原语；`computed` 为带记忆化的派生节点）。
- **当前 collector 收集轨实现点（2026-12-26 本起草会话实勘，file:line）**——图式轨的替换对象：
  - **依赖收集**：`packages/flux-runtime/src/state-kernel/kernel.ts:3`（`createScopeDependencyCollector` import 自 flux-formula，本体 `packages/flux-formula/src/scope.ts:33`）；`:62-65` `Tracker { collector, computedDeps }`；`:115-117` `createTracker()`；`:187-197` `recordRead()`（`get()` 读路径 → collector `recordPath/recordWildcard`，由 `:453-455` `kernel.get` 触发）；`:301-329` `recomputeComputed`（`:317` `tracker.collector.finalize()` 产出 deps）；`:487-546` `kernel.watch`（`:500-521` `evaluate()` 内收集，`:509` finalize；`:523-533` `rerun` + equals 剪枝）。
  - **失效判定**：写入 → `kernel.ts:199-212` `writeRecord` → `pendingKeys` → `:214-248` `flush()`：Z1/Z3 候选收集 `:250-267` `collectCandidates`（root 桶索引）→ `:238` `scopeChangeHitsDependencies(entryChange, entry.deps)`（`packages/flux-runtime/src/scope-change.ts:196`）逐 entry 命中测试。computed 链失效走 kernel 自有 `computedDeps`/`dependents` 集合（`kernel.ts:331-366`）。
  - **signal 后端 = 纯记录基座**（`packages/flux-runtime/src/state-kernel/kernel-signal-backend.ts:38-67`）：`ScopeSignalRegistry`（`KernelKey` → 惰性 `signal()` cell），只有 `read/has/write`；**alien-signals 传播未消费**——`:12-18` 文件头注释明确「Notification does NOT ride alien-signals propagation……alien-signals here is the record storage substrate」。这是 WI11 Decision（collector 轨，理由：路径诊断面 / 登记序 / S-15 双后端同决策三者要求）的落地形态，也是本 WI 要升级的靶面。
- **S-01…S-15 双后端套件位置与双后端切换机制**：`packages/flux-runtime/src/state-kernel/__tests__/kernel-semantics.test.ts`（`describeBothBackends` 把 S-01…S-15 全套件在两后端各跑一遍）；stage-A 侧载体 = `__tests__/stage-a-kernel-replica.ts`（WI11 D1，经 `kernel.ts:32-37` `registerKernelRecordBackendForTests` 注册，生产 `src/` 零 stage-A 残留）；生产缺省 `DEFAULT_BACKEND = 'signal'`（`kernel.ts:41`）；跨后端差分 = `__tests__/kernel-cross-backend-differential.test.ts`（同操作序列 `resolveNodeProps` 逐项一致 + 六语义触发序一致）；S-15（跨后端同 equals 同剪枝决策）在 kernel-semantics 内。消费侧 characterization：`wi12-kernel-flush-stats-characterization.test.ts`、`kernel-subscription-index.test.ts`、`wi7-migration-lock.test.ts` 等（零修改绿为 parity 门）。
- **归档 flux-slice 数字来源**：`docs/analysis/2026-12-21-signal-reactivity-migration-research.md` §6（`:145-150` 表）：现行模型（root 归一化过滤）公式重算 **200,970** / 节点重解析 **9,570** / 11.5ms（2.8x）；信号模型 **4,030** / **967** / 4.2ms（50×/10×/1.0x）；负载口径：100 items × (price,qty)，行小计×100、合计×1、折扣×1、可见性×100、渲染节点×10，1000 次随机编辑（有效变更 957，三模型同序列同 diff 剪枝）。原型脚本 `_tmp/signal-research/flux-slice.ts`（**gitignored**）——**本 worktree `_tmp/` 无此文件；主 checkout `/Volumes/data2/app/nop-chaos-flux-wt/nop-chaos-flux-master/_tmp/signal-research/flux-slice.ts`（9,327 字节，2026-12-21）现仍存在**。执行时若主 checkout 副本仍在则复制入本 worktree `_tmp/`；若已被清理，Phase 1 具名裁决（不伪造）。
- **wake-ups 指标定义（WI11 的 99 即此口径）**：`docs/architecture/performance-design-requirements.md:178-184` 指标 3「Subscriber wake-ups per single scope change」——listener invocations observed on the page scope store for one scripted scope update，counted via a DEV-gated registration-time wrapper installed by the bench module before passive-phase subscriptions（layout-effect arming；child-store fan-out counted as one）；observational，无硬 pass/fail 界，是 T4-4 gate 输入。采集协议：playground dev server `/?diagnostics=1#/performance-table`（port 4175 口径）+ CDP `window.__NOP_M5_BENCH__.runInteractionScript()`（harness **在仓**：`apps/playground/src/pages/performance-table/m5-bench.ts:91,484`；固定脚本 filter×20/scope×10/pagination×5 + scroll）+ 3 runs + **1 分钟 load < 40** 才是 contract number（`:166-168`）。WI11 基线：wake-ups median **99**（registrations 196；`docs/logs/2026/12-25.md` WI11 Phase 4 条）。采集驱动脚本 `_tmp/wi8-m5-bench-collect.mjs` 为 gitignored 侧工件（主 checkout 现存），本 worktree 需重写/复制（CDP launcher 来自 `packages/flux-test-server`，harness 页面在仓，可复现）。
- **T4-4 判据（flux-slice 活体复验消费口径）**：`docs/architecture/state-management-kernel.md:240` ——「bench 页 + `performance.mark` + T4 后基线 + 交互型 change 占 16ms 帧 >30% 且节点 ≥40%」；`docs/architecture/performance-design-requirements.md:185` 明确 wake-ups 基线即「the T4-4 signal-projection gate decision」的 consumed baseline。本 WI 对 T4-4 的消费 = **判据输入落档 + 事后实证判读**（WI11 先例口径，非二次审批）。
- **基线**：分支 `smk-followups`；本 roadmap WI1–WI5 计划已交付（`docs/plans/state-management-kernel-followups/` 现存 5 份计划）；冻结契约不动（`StateKernel` `subscribeDeps` 签名、`LocalCell`/`Computed` 面，roadmap Cross-Cutting）；不新增 shim/开关/dual-write；parity 门 = 既有 characterization/锁定套件**零修改绿**；登记序通知与级联批处理语义不变（§2.1 语义 6）；六语义（§2.1 规范语义 1–6）与 S-01…S-15 双后端全绿为硬约束。

## Goals

- 把 signal 后端的 watch/computed **失效判定与传播**从 kernel collector 收集轨升级为 alien-signals signal-graph 依赖边（`effect`/`computed` 边，消费 `ScopeSignalRegistry` per-path cells），**冻结公开契约零改动**：`Computed.dependencies: readonly string[]` 诊断面、登记序通知、级联下批 BFS、equals-aware 剪枝（缺省 `Object.is`）、六语义、S-15 双后端同决策全部保持。
- **wake-up 收益实证**：同一协议（指标 3 口径）下测得图式轨 wake-ups 相对 collector 轨基线的下降并落档对比（改善形态对照 12-21 flux-slice 归档数字：重算 200,970→4,030 / 节点 9,570→967 的量级形态）；若实测无下降，以数据落档具名裁决（不得静默交付持平轨）。
- **flux-slice 活体复验在本 WI 内执行**（WI11 未兑现义务兑现）：活体脚本跑通 + 数字落档，并按 T4-4 判据口径做事后实证消费结论。
- 吸收 WI7 Deferred「selector 逐字段自动收集（stage-A 精确化）」的机制面：per-path signal 依赖边成为 watch/computed 的失效判定主路径后，解除「paths hint 为唯一精确通道」约束，owner doc §2.4 措辞同步。
- 双后端 parity：S-01…S-15 双后端全绿 + 跨后端差分绿 + 既有 characterization 套件零修改绿（允许新增回归钉）。

## Non-Goals

- 不改 kernel 冻结契约与全部既有公开导出面（`kernel-contract.ts`、barrel 导出）；不新增公开导出。
- 不改 stage-A 副本存储本体（`stage-a-kernel-replica.ts` 保持 collector 轨——图式边是 signal 后端的失效机制；跨后端差分锁行为等价，不锁内部机制。若 Phase 1 裁决需要 stage-A 同装边轨，须给出显式 Decision + 理由，不得静默扩大）。
- 不改 `scopeChangeHitsDependencies` 既有行为（保留为 kernel 内部命中测试 + 差分锁定面；图式轨**取代其失效判定地位**时按 Decision 裁决其去留，不静默删除——差分断言与诊断面消费它）。
- 不动 zustand/flux-bundle 面（WI4 已收口）、不动 fork 退役（WI5 计划管辖）、不动 locals/ItemScope/Surface 语义（WI1/WI3 已收口）。
- 不做 M5 三指标（filter/scope-write/pagination p95 + scroll fps）的门禁复测义务——本 WI 基准靶面是 wake-ups（指标 3）+ flux-slice 切片数字；M5 三指标仅在 CI 全量回归中随套件绿兜底，若实现引入可疑回归再具名升级（Phase 4 具名判读）。
- 不引新依赖（alien-signals 已在 lockfile；版本不动）。

## Task Route

- Type: `architecture change`（reactivity-core 失效机制迁移，契约面零改动）
- Owner Docs: `docs/architecture/state-management-kernel.md`（§2.1 契约与六语义、§2.4 DerivedCell、§6.5 差分清单状态注记）、`docs/architecture/performance-design-requirements.md`（指标 3 / T4-4 口径）、`docs/architecture/dependency-tracking.md`（依赖语义描述，Phase 4 复核）
- Skill Selection Basis: `none`（无匹配可复用 skill；机制设计以 owner doc + WI11 先例为方法权威）

## Infrastructure And Config Prereqs

- **Verification Key Binding**（消费交付时每个 key 必须有 `## Verification` 内 `- pass <key> <runId> exit=0` 行）：

| Key                    | Command                                                                                                                                                                                                                                       |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `typecheck-runtime`    | `pnpm --filter @nop-chaos/flux-runtime typecheck`                                                                                                                                                                                             |
| `build-runtime`        | `pnpm --filter @nop-chaos/flux-runtime build`                                                                                                                                                                                                 |
| `lint`                 | `pnpm lint`                                                                                                                                                                                                                                   |
| `test-runtime`         | `pnpm --filter @nop-chaos/flux-runtime test`（含 S-01…S-15 双后端、跨后端差分、全部 characterization）                                                                                                                                        |
| `test-semantic-suites` | `pnpm --filter @nop-chaos/flux-runtime exec vitest run kernel-semantics kernel-cross-backend-differential kernel-contract-assertions kernel-subscription-index wi12-kernel-flush-stats-characterization`（语义/差分/索引/flush-stats 定向门） |
| `test-react`           | `pnpm --filter @nop-chaos/flux-react test`（订阅消费者侧 parity）                                                                                                                                                                             |
| `check`                | `pnpm check`（零新增红；登记债逐项归因）                                                                                                                                                                                                      |
| `plan-status`          | `node tools/plan-status.mjs --check docs/plans/state-management-kernel-followups/2026-12-26-2200-1-wi6-alien-signals-graph-track-plan.md`                                                                                                     |

- 基准采集（Proof 项承载，不进 frontmatter verify——非交付门禁）：M5 wake-ups 采集须 playground dev server 运行中（`pnpm dev` 或 `pnpm --filter playground dev`，`/?diagnostics=1#/performance-table`）+ Chrome CDP（`packages/flux-test-server` launcher）+ 1 分钟 load < 40 窗口；3 runs，min/median 口径，原始 JSON 落本 worktree `_tmp/wi6-*`。
- flux-slice 复验：脚本载体见 Current Baseline（主 checkout `_tmp/signal-research/`，含独立 `package.json`/`node_modules`）；复制入本 worktree `_tmp/signal-research/` 后可直接 `node --experimental-strip-types`/tsx 运行；alien-signals 版本须与 lockfile `3.2.1` 一致（若归档副本 node_modules 版本漂移，按 lockfile 版本重装并披露 diff）。
- 无 secrets / 外部服务；无数据迁移。

## Phase 1 — 基线实测 + 图式轨设计裁定

Targets: `packages/flux-runtime/src/state-kernel/kernel.ts`（只读勘验）、`_tmp/wi6-*`（基准产物）、`docs/plans/state-management-kernel-followups/2026-12-26-2200-1-wi6-alien-signals-graph-track-plan.md`（本计划裁定落账）
Skill: `none`

- [x] Add: **本 worktree 重测 collector 轨 wake-ups 基线**——M5 协议（指标 3 口径，Current Baseline 引用）3 runs，load < 40 窗口；原始 `_tmp/wi6-m5-bench-run{1,2,3}.json` + 汇总落档；与 WI11 archived 99（registrations 196）对账（同数字即确认协议可复现；不同数字披露差异原因——registrations 是页面态相关观测值）。
  - 实测：wake-ups median **99**（registrations 196），3 runs load 13.61/15.44/18.59（均 <40），与 WI11 archived 99=99 逐字一致——协议可复现确认。
- [x] Add: **flux-slice 载体落位**——从主 checkout `_tmp/signal-research/`（含 `flux-slice.ts` + `package.json`）复制入本 worktree `_tmp/signal-research/`；在**未改实现**的 HEAD 上先跑通一次作为「活体脚本可用性 + 当前形态对照数字」基线（这一跑同时是 WI11「未复跑」缺口对 collector 轨形态的补证）。
  - 实测：载体复制成功（alien-signals 3.2.1 与 lockfile 一致，零漂移）；HEAD 先跑：现行模型 200,970/9,570/15.4ms，信号模型 4,030/967/32.4ms——公式/节点计数与 12-21 归档逐字一致，耗时为机器负载敏感观测值。
- [x] Decision: **图式轨设计裁定（本计划核心 Decision，落 alternatives + residual risk）**——候选形态：
  - **A（预定采用形态）**：signal 后端为每个 `watch`/`computed` 建 alien-signals `effect`（读 `ScopeSignalRegistry` per-path cells），失效信号经**依赖边**传播（上游 cell 写入 → effect 标记 → kernel flush 候选集）；**通知仍走 kernel 自有有序订阅表**（登记序 / 级联下批 BFS / 错误隔离 / equals 剪枝全部原样），alien-signals 只承担「哪些 watcher/computed 需要失效」的图式判定，不承担通知序。`Computed.dependencies` 诊断面由并行 collector 读（或依赖边反向导出为路径集）保持。
  - **B**：collector 轨保留为候选生成、依赖边仅作 per-entry 二级精确过滤（减少 `scopeChangeHitsDependencies` recheck）——增量小但 wake-up 收益上限低（通知面不缩减，只是判定更便宜）。
  - **C**：完全 adopt alien-signals `effect` 通知序（kernel 表退役）——**预期否决**：违反 §2.1 语义 6 登记序 + 两后端同机制约束；如 Phase 1 实勘后发现必须部分采纳，须显式论证如何保登记序。
  - **裁定：采用形态 A，边粒度 = root-normalized（实勘改判）**。理由：collector 依赖集（`createScopeDependencyCollector.recordPath` → `normalizeRootPath`）本就是 root 归一化（保守：子路径写 → root 读必通知，锁定失效语义），键级精确边会漏通知、违反差分锁定；故边订阅 per-root 聚合 cell，与 recheck 对 collector 产出的 root deps 同谓词。**Alternatives**：B（边仅作二级过滤）被覆盖——形态 A 实现后边即判定门、recheck 保留为验证面，收益面即 B 的上限再叠加判定成本下降；C（adopt effect 通知序）按预期否决（违反 §2.1 语义 6 登记序 + 双后端同机制）。alien-signals 3.2.1 实测行为 probe（`_tmp/signal-research/alien-probe.mjs`）：`effect` eager 重跑、`startBatch/endBatch` 延迟传播到 endBatch、两 effect 登记序稳定、动态依赖每 run 重收集——四点均支持形态 A（无需 `pauseTracking/resumeTracking`：边体只读 root cell + 标脏，不进 kernel 求值栈）。**residual risk**：S-11 组合面经 Phase 3 判读无分歧（alien 边不参与 kernel 求值栈）；`dependencies` 诊断面差异钉已落（pin ②，collector 输出即边 roots 的超集规范化，逐字一致）。
- [x] Proof: Phase 1 基线数字（wake-ups 3 runs + flux-slice 对照）落计划本节 Execution Annotations；设计裁定写明采用形态与理由。
- [x] Proof: `test-semantic-suites` 在未改实现前先跑一次存基线（证明 Phase 2/3 的「零修改绿」前提是当前真实绿，非记忆绿）。
  - 实测：未改实现前 `test-semantic-suites` 5 files / **62 tests passed** exit 0。

Exit Criteria:

- [x] 基线可复现（命令、机器负载、3 runs 原始产物在 `_tmp/`），设计裁定落账（形态 + alternatives + residual risk）。
- [x] No owner-doc update required（Phase 4 统一收口）。
- [x] `docs/logs/` updated —— 本 phase 无需日志条目（裁定属计划内进度；落计划 Execution Annotations），除非 flux-slice 载体已被清理触发裁决，则该裁决落 log。（载体现存，未触发裁决 → 无 log 条目，Phase 4 交付条目统一收口。）

## Phase 2 — signal-graph 依赖边实现（冻结契约之后）

Targets: `packages/flux-runtime/src/state-kernel/kernel.ts`、`packages/flux-runtime/src/state-kernel/kernel-signal-backend.ts`（或新模块 `state-kernel/kernel-signal-graph.ts`）、`packages/flux-runtime/src/state-kernel/__tests__/`（新回归钉）
Skill: `none`

- [x] Add: **依赖边基座**——signal 后端提供失效边能力（record storage 抽象扩展或 kernel 内 signal-graph 模块）：`watch` 的 fn 求值包进 alien-signals `effect`（读 registry cells），上游 `signal.set()` → 边传播 → 该 watcher 进入 kernel flush 候选；`computed` 同型（alien-signals `computed` 或 `effect` 包裹 + kernel equals 包装）。**保持 §2.1 语义 6 机制分工**：边只决定「谁失效」，通知序 = kernel 有序订阅表（`entrySeq` 排序 flush 不变）；级联写入仍排队下一 batch 边界 BFS。
  - 落地形态：`kernel-signal-backend.ts` 增 per-root 聚合 cell + 可选 `subscribeRoots(roots, notify)` 能力（alien-signals `effect` 边，武装 run 不 notify）；`kernel.ts` `SubscriberEntry.graph` 边（`setEntryDeps`/`ensureComputedEntry` 武装、`removeEntry` 处置）+ flush 边脏判定门 + 内部非枚举 `__graphEdgeStats__` 诊断 hook。computed 用 `effect` 包裹型（registry cell 读取 + kernel equals 包装原样）。
- [x] Fix: **collector 轨在新形态下的角色收口**——`dependencies` 诊断面保持 `readonly string[]` 路径集（采用形态 A 时 collector 保留为并行记录器或边反向导出，Phase 1 裁定落实）；stage-A 副本不动；`scopeChangeHitsDependencies` 在图式轨下的消费点按裁定处理（保留为诊断/差分锁定面，或图式轨下候选已精确、该函数对 signal 后端条目退化为恒真快路径——**不得改变其对 stage-A/外部订阅者的行为**）。
  - 落地：collector 保留为并行记录器（`dependencies` 诊断面输出原样）；`scopeChangeHitsDependencies` 保留为锁定验证面（对带边条目与边判定同谓词，不删不改行为）；stage-A 副本零 diff；`subscribeDeps` 原始多段路径 entries 不带边（recheck 精确命中语义不变）。
- [x] Add: **新回归钉**（仅新增，不改既有断言）：①图式边失效 vs collector 轨失效的同触发序对拍钉（同一写序列两机制候选集一致）；②`dependencies` 诊断面与边导出一致性钉；③登记序/级联 BFS 在图式轨下的显式断言钉（§2.1 语义 6 的图式轨具名钉，WI11 时该语义由共享机制承载、无图式轨特化钉）。
  - 落地：`__tests__/wi6-signal-graph-track.test.ts` 6 条（①= pin1 两测试：信号/stage-A 双后端触发序对拍 + 边只对依赖写触发；②= pin2 两测试：computed 诊断面 vs 边 roots + 动态依赖重武装；③= pin3 两测试：登记序+级联 BFS + equals 剪枝）。
- [x] Proof: 先红后绿——新增钉在实现落地前红（signal 存储注入失效或边缺失 → 红），落地后绿。
  - 实测：实现前 4 red / 2 green（红 = `__graphEdgeStats__` hook 缺失，即「边缺失」；绿 2 条为共享机制 parity 守卫钉）；实现后 6/6 green。
- [x] Proof: `test-semantic-suites` 全绿（S-01…S-15 双后端 + 跨后端差分 + 索引/flush-stats characterization **零修改**）；`typecheck-runtime` + `build-runtime` exit 0。

Exit Criteria:

- [x] 图式边生效：signal 后端 watch/computed 失效判定由依赖边驱动（代码路径可指认），冻结契约面零 diff（`kernel-contract.ts`、barrel、`Computed.dependencies` 类型与语义）。
- [x] owner-doc 更新归 Phase 4。
- [x] `docs/logs/` updated —— 图式轨核心机制 Decision（含与 WI11 collector-轨 Decision 的承接/改判关系）落 log 一条。（`docs/logs/2026/12-26.md` WI6 执行条目 Phase 1 D1 + Phase 2 段。）

## Phase 3 — 双后端 parity + S-15 剪枝决策一致性

Targets: `packages/flux-runtime/src/state-kernel/__tests__/`、消费侧回归（flux-react）
Skill: `none`

- [x] Proof: **S-01…S-15 双后端全绿**（`kernel-semantics.test.ts` 零修改）；重点判读 S-15：同一 `equals` 双后端同剪枝决策——图式轨不得改变 signal 侧剪枝时机/结果；S-11 cycle fail-fast 在「alien-signals 图 + kernel evaluating 断言」双层下的行为钉（若双层抛错路径有分歧，本项内具名 Fix）。
  - 实测：S-01…S-15 双后端零修改绿（62 tests exit 0）；S-15 保持（剪枝在 kernel 层 equals 包装，边不参与剪枝时机）；S-11 单层承载无分歧（alien 边只读 root cell、不进 kernel 求值栈）→ 无需具名 Fix。
- [x] Proof: **跨后端差分绿**（`kernel-cross-backend-differential.test.ts` 零修改：`resolveNodeProps` 序列一致 + 六语义触发序一致 + ERP 红线双后端一致）——这是「行为等价、机制各异」的机器证明面。
- [x] Proof: **消费面零修改绿**：`test-runtime` 全量（含 `wi12-kernel-flush-stats-characterization`、`kernel-subscription-index`、`wi7-migration-lock`、locals/ItemScope/surface 全家）+ `test-react`；flux-renderers-data 套件若 `test-runtime` 之外有 kernel 消费则以全仓 `pnpm test` 兜底一次（Phase 4 gates 内）。
  - 实测：`test-runtime` 1806 passed|1 skipped exit 0；`test-react` 694 passed|1 skipped exit 0；全仓 `pnpm test` 兜底见 Phase 4 receipts。
- [x] Decision: **任何 parity 分歧的具名裁决**——若差分/语义套件暴露图式轨与 collector 轨行为分歧（如依赖边粒度 vs 路径归一化差异、wildcard/broadAccess 语义映射），分歧项转 `## Closure Findings` 逐项归因 + Fix，不得放宽断言。
  - 裁定：无 parity 分歧——wildcard/undefined-deps entries 不武装边（保守候选路径原样），边粒度即 root 归一化与 recheck 同谓词，差分/语义全绿零修改。
- [x] Proof: `lint` + `check` exit 0（零新增登记红；scanner/knip 基线对账——新模块若触发 knip 未消费导出告警，按 retention-with-evidence 先例注记）。
  - 实测：`pnpm lint` exit 0（既有 0-error warning 3 处为登记债，零新增）；`pnpm check` exit 0（43 gates，零新增登记红；knip 无新增告警）。

Exit Criteria:

- [x] 双后端语义/差分/消费面全绿且零测试修改（新增钉除外）；分歧（若有）全部归因闭环。
- [x] No owner-doc update required（Phase 4 统一收口）。
- [x] `docs/logs/` updated —— 无新决策则「No log entry required」；有 S-11 双层抛错等裁定则落一条。（无 S-11 裁定；Phase 4 交付条目统一收口。）

## Phase 4 — flux-slice 活体复验 + wake-up 对比 + 收口落档

Targets: `_tmp/wi6-*`（基准产物）、`docs/architecture/state-management-kernel.md`（§2.1 落地注记 + §6.5 状态注记）、`docs/architecture/dependency-tracking.md`（复核）、`docs/logs/`
Skill: `none`

- [x] Proof: **flux-slice 活体复验**——Phase 1 载体在图式轨实现后的 kernel 形态上复跑（同负载同统计口径），活体数字（重算/节点/耗时）落档；与 ①Phase 1 collector 轨活体对照跑、②12-21 归档数字（200,970/9,570/11.5ms vs 4,030/967/4.2ms）三方对读。WI11 的「未复跑且不可外推」缺口就此关闭。
  - 实测：图式轨后复跑 ×3——现行模型 200,970/9,570（13.7–126.0ms），信号模型 4,030/967（83.8–155.4ms）；公式/节点计数与 ①Phase 1 活体、②12-21 归档三方逐字一致；耗时随机器负载（活体期间 load 24–26+）大幅波动，不采信单次耗时对比。口径披露：flux-slice 为独立切片建模脚本（自带 signal 模型、不经 kernel），复跑在同一 worktree 图式轨形态上执行，承载建模形态对照，非 kernel 端到端测量。
- [x] Proof: **wake-up 基准对比落档**——图式轨 M5 协议 3 runs vs Phase 1 collector 轨基线：对比表（before/after wake-ups median + registrations + 负载窗口）落 log 与计划 Execution Annotations；**目标 = 实测下降**；若持平或上升，具名裁决（图式轨是否保留：收益面若仅体现在 flux-slice 切片负载形态而 M5 页面态无收益，按数据裁决并记录——roadmap 目标「收益实证」的实证也包括「实证该场景无收益」的负结果，但须连同归因）。
  - 实测：**before = after = 99**（registrations 196；before load 13.61/15.44/18.59，after load 24.55/26.01/26.51，均 <40）——持平。具名裁决（honest-failure 条款）：归因 = 本键控粒度（root 归一化依赖集）下 recheck 对 kernel 管理条目已与边判定同精确，图式轨收益面是「判定成本」（recheck → O(1) 边脏门）非通知面缩减；12-21 flux-slice 收益属键级精确键控建模形态，不可外推。**图式轨保留**（机制面归位 §2.1 语义 6 signal 列设计原意 + WI7 Deferred 约束解除 + 判定成本下降 + 零行为分歧），负结果连同归因落 log。
- [x] Proof: **T4-4 判据事后实证消费结论落档**（WI11 先例口径）：bench 页 + `performance.mark` + T4 后基线 + 交互型 change 占 16ms 帧 >30% 且节点 ≥40% 四条件对照活体数字判读；结论写入 log（gate 输入更新，非二次审批）。
  - 结论：指标 3 口径「signal 投影 wake-ups 显著下降」正向观测在本键控粒度下**不成立**（99=99；键级精确键控 reopen 前不会成立）；M5 三指标本轮不重复采集（Non-Goals 口径，CI 全量回归兜底绿）；gate 输入更新落 log。
- [x] Fix: **owner-doc 收口**——`state-management-kernel.md` §2.1「阶段 B 落地注记（WI11）」增补图式轨注记（WI11 collector-轨 Decision 的改判记录：图式轨落地后失效判定归依赖边、通知序仍归 kernel 有序订阅表）；§6.5 状态注记增补本 WI 差分/语义证据；§2.4 D-3「paths hint 降级为预订阅通道」措辞按 WI7 Deferred 吸收关系复核更新；`dependency-tracking.md` 依赖语义段复核（若描述与图式轨实现脱节则同步，无脱节则记录「复核无修订」）。
  - 落地：§2.1 图式轨注记 + §6.5 WI6 状态注记 + §2.4 D-3 约束解除措辞全部落档；`dependency-tracking.md` 复核无修订（collector root 归一化描述与图式轨一致，未脱节，结论落 log）。
- [x] Proof: 全量 gates——`pnpm typecheck` / `pnpm build` / `pnpm test` / `pnpm lint` / `pnpm check` exit 0（登记债口径逐项归因，零新增）；`test-semantic-suites` 定向门复跑留痕。
- [x] Proof: `plan-status` exit 0。

Exit Criteria:

- [x] flux-slice 活体数字 + wake-up 对比表 + T4-4 判读结论全部落档（log + 计划注记）；WI11 两条 Deferred 的 reopen 义务在本 WI 闭环的表述可从文件证据重建。
- [x] owner docs 同步完成（§2.1/§2.4/§6.5 + dependency-tracking 复核）。
- [x] `docs/logs/` updated —— 交付条目（基准对比、T4-4 判读、owner-doc 同步、roadmap WI6 勾选交协调者）。

## Execution

- Executor: wi6-executor
- 2026-12-26/27：Phase 1–4 全部执行完毕（wi6-executor，session 内实测 receipts 见 ## Verification）。偏差登记 1 项：全仓 `pnpm build` 在未改实现的 HEAD（stash 验证）即红——`flux-renderers-scheduling` TS4058（`shared/create-store.ts` 非导出 `VanillaStore` 接口不可命名，WI4 继承债；master 同文件为 zustand 版故不受影响），按最小修复 `export interface`（零行为改动，scheduling 1135 tests 全绿）收口并在 log 具名披露，属 payload 追加路径。
- Phase 1 Execution Annotations（基线实测落账）：wake-ups collector 轨基线 3 runs = 99/99/99（registrations 196，load 13.61/15.44/18.59 <40）；flux-slice HEAD 对照 200,970/9,570/15.4ms vs 4,030/967/32.4ms；test-semantic-suites 改前基线 62 passed exit 0。
- Phase 4 Execution Annotations（对比落账）：图式轨 after 3 runs = 99/99/99（registrations 196，load 24.55/26.01/26.51 <40）——**99=99 持平**，honest-failure 具名裁决（保留图式轨 + 归因落 log/§2.1 注记）；flux-slice 复跑 ×3 计数三方一致（200,970/9,570 vs 4,030/967），耗时不采信单次对比；T4-4 判读 = 正向观测在本键控粒度不成立。

## Draft Review Record

- dispatch review #review-20261226-wi6-alien-signals-graph-track-plan-1-b3e91c47 to wi6-reviewer
- 2026-12-26：iteration 1，共识 accepted #review-20261226-wi6-alien-signals-graph-track-plan-1-b3e91c47
  - 独立实勘复核全部通过：WI11 Deferred 两条（`:213-218` / `:219-223`）与 WI7 Deferred（`:164-170`）逐字属实且 reopen 条件成立；collector 收集轨 file:line 全部命中（kernel.ts collector/Tracker/recordRead/recomputeComputed/watch/kernel-signal-backend.ts:12-18 record-only 头注释、scope.ts:33）；`ScopeSignalRegistry` 已由 WI11 落地（ScopeSignalRegistry per-path cell 在 kernel-signal-backend.ts 在案）。
  - 形态 A 判定成立：alien-signals 边只承担失效判定、通知序归 kernel 有序订阅表，与 §2.1 语义 6 双后端审查结论及 WI11 落地注记一致；形态 C 否决理由（违反登记序 + 双后端同机制）与 owner doc 明文一致，sound。双后端差分锁行为不锁机制（stage-A 保持 collector 轨）在 Non-Goals/Phase 3 双处钉死。
  - 基准协议真实性核验：performance-design-requirements.md 指标 3（:178-184，observational、无硬界）与 load<40（:166-168）在案；`m5-bench.ts` `window.__NOP_M5_BENCH__.runInteractionScript`（:91/:484）在仓；主 checkout `_tmp/signal-research/flux-slice.ts`（9,327B，2026-12-21）与 `_tmp/wi8-m5-bench-collect.mjs` 现存，copy-and-run 协议可执行（package.json alien-signals ^3.2.1 与 lockfile 3.2.1 一致）；gitignored collector 驱动已如实披露，Phase 1 基线诚实。
  - Phase 2 红先钉覆盖四条语义不变量（触发序对拍 / dependencies 诊断面 / 登记序 + 级联 BFS / S-15 剪枝 + S-11 双层）；keys 全部绑定真实命令（vitest 定向文件过滤名与 **tests** 实体一一对应，含 src/**tests**/wi12-kernel-flush-stats-characterization.test.ts；plan-status 脚本在案，draft 态 receipt check PASS）；receipt 区齐备、anti-slacking（具名裁决不得静默交付持平轨）与 honest-failure（flux-slice 载体清理则 Phase 1 具名裁决不伪造）充分；Draft Review Record 原为空，本次为第一条。
  - 结论：接受，draft→active。

## Verification

- pass typecheck-runtime wi6-typecheck-runtime-1 exit=0 payload=3039672989a06ac3e158f52fe1d45270c3db3370eb5cd5931f3bf9e3d51f9712
- pass build-runtime wi6-build-runtime-1 exit=0 payload=3039672989a06ac3e158f52fe1d45270c3db3370eb5cd5931f3bf9e3d51f9712
- pass lint wi6-lint-2 exit=0 payload=3039672989a06ac3e158f52fe1d45270c3db3370eb5cd5931f3bf9e3d51f9712
- pass test-runtime wi6-test-runtime-1 exit=0 payload=3039672989a06ac3e158f52fe1d45270c3db3370eb5cd5931f3bf9e3d51f9712
- pass test-semantic-suites wi6-semantic-after-2 exit=0 payload=3039672989a06ac3e158f52fe1d45270c3db3370eb5cd5931f3bf9e3d51f9712
- pass test-react wi6-test-react-1 exit=0 payload=3039672989a06ac3e158f52fe1d45270c3db3370eb5cd5931f3bf9e3d51f9712
- pass check wi6-check-1 exit=0 payload=3039672989a06ac3e158f52fe1d45270c3db3370eb5cd5931f3bf9e3d51f9712
- pass plan-status wi6-plan-status-1 exit=0 payload=3039672989a06ac3e158f52fe1d45270c3db3370eb5cd5931f3bf9e3d51f9712
  - typecheck-runtime/build-runtime：`pnpm --filter @nop-chaos/flux-runtime`，改动后 exit 0。
  - lint：首轮 1 error（新增 `let stop` prefer-const）修复后复跑 exit 0（runId -2）；既有 0-error warning 3 处为登记债零新增。
  - test-runtime：181 files / 1806 passed|1 skipped exit 0（含 S-01…S-15 双后端、跨后端差分、全部 characterization 零修改）；改前定向基线 62 passed exit 0（wi6-semantic-before-1）。
  - test-semantic-suites：kernel-semantics + cross-backend-differential + contract-assertions + subscription-index + flush-stats，5 files / 62 passed exit 0，零测试修改（改后复跑 runId -2）。
  - test-react：102 files / 694 passed|1 skipped exit 0（订阅消费者侧 parity）。
  - check：43 gates 全绿 exit 0，零新增登记红（`_tmp/wi6-check.log`）；knip 无新增告警。
  - 全仓兜底（Phase 4）：`pnpm typecheck` exit 0、`pnpm build` exit 0（含 scheduling TS4058 修复后）、`pnpm test` exit 0（2557 个 ✓ 文件级计数，无 failed 套件；`_tmp/wi6-fulltest.log`）、`pnpm lint` 见上。
  - wake-up 基准（非 gate，Proof 项）：before `_tmp/wi6-m5-bench-run{1,2,3}.json` / after `_tmp/wi6-m5-after-run{1,2,3}.json`，99=99；flux-slice 载体 `_tmp/signal-research/`（gitignored，按计划披露）。

- payload 3039672989a06ac3e158f52fe1d45270c3db3370eb5cd5931f3bf9e3d51f9712 base=44fb94f182c370ff696d760c1a84aa800b21f646 paths=["docs/architecture/state-management-kernel.md","docs/logs/2026/12-26.md","docs/plans/state-management-kernel-followups/2026-12-26-2200-1-wi6-alien-signals-graph-track-plan.md","packages/flux-renderers-scheduling/src/shared/create-store.ts","packages/flux-runtime/src/state-kernel/__tests__/wi6-signal-graph-track.test.ts","packages/flux-runtime/src/state-kernel/kernel-signal-backend.ts","packages/flux-runtime/src/state-kernel/kernel.ts"]

## Closure

- dispatch audit #audit-20261226-wi6-alien-signals-graph-track-plan-1-30396729 to wi6-auditor
- accepted #audit-20261226-wi6-alien-signals-graph-track-plan-1-30396729 payload=3039672989a06ac3e158f52fe1d45270c3db3370eb5cd5931f3bf9e3d51f9712 ownership=whole-files

## Deferred But Adjudicated
