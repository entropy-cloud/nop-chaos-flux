---
status: active
mission: state-management-kernel
work-item: M4-WI11
verify: [typecheck, build, lint, test-runtime, test, check]
---

# 2026-12-24-0900-1 WI11 signal 内核实现切换（阶段 B）

> Source: `docs/roadmaps/state-management-kernel-roadmap.md` WI11（M4-WI11 signal 内核实现切换 · gate）
> Related: WI1（契约冻结）、WI2/WI13（zustand 实现 + Z1/Z3 订阅索引）、WI8（验收 + flux-slice 残余路由）、WI9（legacy 退役 + 差分套件退役记录）、WI10（knip KernelKey / InlineForm 双代理 / fork / flux-slice 四项 re-route）

## Current Baseline

- HEAD `ef32c7e32`：WI1–WI10、WI12、WI13 全部交付并 commit。内核宿主 `packages/flux-runtime/src/state-kernel/`（kernel.ts 561 行 zustand 实现、kernel-contract.ts 冻结契约、kernel-record-store / kernel-scope-store / locals / item-scope / projected-scope / surface / scope-kernel-extensions / scope-subscribe-deps）。
- **gate 已过**：WI11（阶段 B signal）人工裁决批准启动记录在 `docs/logs/2026/12-23.md`（「裁决 2（WI11 gate）：用户人工裁决批准启动 WI11，越过 T4-4 越线判据要求」）。本计划即该裁决的执行载体。
- 内核实例化单缝：`createStateKernel(options?)`（`kernel.ts:47`）是唯一工厂；生产消费方 `kernel-record-store.ts` / `kernel-scope-store.ts` / `form-store-owned.ts` 全部经它取 kernel；测试直接调用 `createStateKernel`（`__tests__/kernel-semantics.test.ts`、`wi12-scope-subscribe-deps.test.ts`、`kernel-subscription-index.test.ts`）。zustand 仅剩一处源码引用：`kernel.ts:1` `import { createStore } from 'zustand/vanilla'`。
- `alien-signals` **不在 lockfile**（`pnpm-lock.yaml` 0 命中）；12-21 调研数字来自 `_tmp/signal-research/flux-slice.ts`（gitignored，当时临时安装）。WI8/WI10 已落档裁决：12-21 §6 数字（现行模型 200,970 重算 / 9,570 节点更新 / 11.5ms；信号模型 4,030 / 967 / 4.2ms）为 WI11 T4-4 gate 判据**输入**，**消费前必须补跑复核**。
- 差分现状：阶段 A 差分套件已随 WI9 legacy 退役删除（验收证据版本钉死 06f3f751c，`state-management-kernel.md` §6.5 状态注记）；S-15 为 kernel-only 单后端（`kernel-semantics.test.ts:421` 注记「跨后端真形态断言宿主为 WI11」）。
- zustand 依赖面：`packages/flux-runtime/package.json`（deps + peer，`^5.0.12`）、`packages/flux-bundle/package.json`（deps + peer）；`flux-bundle/src` **无 zustand 源码引用**（仅 `index.test.tsx:38` manifest 测试断言字段）。fork `useSyncExternalStoreWithSelector`（`flux-react/src/use-sync-external-store-with-selector.ts` + `flux-bundle/src/use-sync-external-store-shim.ts` 再导出）**在役、调用者非零**（flux-react 5 处 + 跨包 20+，WI9 清单），与 zustand 依赖**无实现关系**（self-contained React 19 实现 + flux-react 再导出）。
- WI10 四项 re-route 在册：knip `kernel-contract.ts#KernelKey` 契约面保留（successor=WI11，signal 实现消费 StateKernel 签名时消解）；InlineForm FormRuntime store/runtime 双代理归一（docs-only 评估完成：无行为债，代码归一 re-route WI11）；flux-slice 复核（本计划）；fork 退役裁决归 WI11（本计划）。

## Goals

- `StateKernel` 切换为 alien-signals（`~3.2`，MIT）后端，**同一冻结契约、调用方零改动**：S-01…S-15 全部语义用例在 signal 后端通过（同一套件、双后端 harness）。
- `ScopeSignalRegistry` 路径→signal 映射、equals-aware computed 包装、六条规范语义（`state-management-kernel.md` §2.1）在 signal 后端逐条满足。
- 跨后端差分（同操作序列 stage-A zustand vs signal）作为**测试工件**落地；S-15 跨后端半边转真。
- 基准复核：flux-slice 补跑（依赖已入 lockfile 后）+ M5 三指标安静窗口复测；T4-4 gate 判据消费落档。
- 依赖清理：移除 `flux-runtime` 与 `flux-bundle` 的 `zustand` 依赖（本 WI 是 flux 状态核唯一移除点）；knip KernelKey 行消解；InlineForm 双代理归一裁决；fork 退役裁决落账。

## Non-Goals

- 不新增公开导出（`flux-core/src/index.ts`、`flux-runtime/src/index.ts`）；不改任何消费方 API / `ScopeRef` / `ScopeStore` / `FormStoreApi` / `PageStoreApi` / `SurfaceStoreApi` 签名。
- 不引入 Proxy（`reactive`）；不写 zustand 兼容层 / 双写 / 运行时开关（设计 Cross-Cutting 禁止事项）；生产代码不留 stage-A 实现。
- 子系统自有 zustand 用法范围外：`flux-renderers-graph` / `flux-renderers-scheduling`（gantt/barcode）/ `spreadsheet-core` / `report-designer-core` / `word-editor-core` / `flux-xlang-debug`——`zustand` 不从根 workspace 消失。
- `useSyncExternalStoreWithSelector` fork **不在本计划退役**（Decision D3：调用者 20+ 非零、与 zustand 无关）；`useScopeSelector` / `NodeRendererResolved` 已走 `watch` 契约，无需改。
- ERP 隐式裸字段名红线不动摇：裸名解析行为由 S-01…S-15 + ERP 红线断言承载，零回归。

## Task Route

- Type: `architecture change`（内核后端替换，契约面冻结不变）
- Owner Docs: `docs/architecture/state-management-kernel.md`（§2.1 双实现表、§5.1 验收、§5.2 阶段 B、§6 风险、§6.5 差分清单）；`docs/architecture/performance-design-requirements.md`（M5-prereq Benchmark Contract 三指标）
- Skill Selection Basis: `git`（交付 commit 纪律）；无其它可复用 skill 适用于 signal 内核实现
- 命令键绑定（frontmatter `verify` 消费依据）：

| key            | command                                          |
| -------------- | ------------------------------------------------ |
| `typecheck`    | `pnpm typecheck`                                 |
| `build`        | `pnpm build`                                     |
| `lint`         | `pnpm lint`                                      |
| `test-runtime` | `pnpm --filter @nop-chaos/flux-runtime test`     |
| `test`         | `pnpm test`                                      |
| `check`        | `pnpm check`（零新增命中，既有登记债按台账归因） |

## Test Strategy

- Tier: **Must automate**——后端切换的语义面由失败优先双后端套件（S-01…S-15 × {stage-a, signal}）与 S-15 跨后端差分承载；调用方零改动由"characterization 套件零修改绿"承载；zustand 移除由 grep 零残留 gate 承载。

## Infrastructure And Config Prereqs

- **依赖引入授权**：`alien-signals@~3.2`（MIT）由 roadmap Cross-Cutting 显式 sanction（「signal 库（阶段 B 才引）」）——这是本计划唯一的 dependency CHANGE，且是 Phase 1 的第一项工作。`pnpm install` 需网络可达 npm registry；若 registry 不可达，Phase 1 阻塞并落 Deferred（不伪造 lockfile）。
- M5 采集依赖 playground dev server + CDP（`window.__NOP_M5_BENCH__.runInteractionScript()`，命令序列沿用 WI8 r2 口径）；安静窗口 = 系统 load ≈10–18（WI8 r2 实测区间），采集窗口 load 落 log 披露。
- flux-slice 复跑脚本在 `_tmp/signal-research/flux-slice.ts`（gitignored）；Phase 1 装依赖后即可复跑；若 `_tmp/` 产物已被清理，按 WI13 bench 先例以 kernel-subscription-index 微基准 + M5 为契约证据并披露。
- e2e 台账既有登记项（ai-hitl / kanban-keyboard-reorder / table-column-drag 假阳性族、airtable case05 视觉漂移 0.005059）按 `docs/testing/e2e-baseline-ledger.md` 归因，不计为本计划新增红。

## Phase 1 — 依赖引入：alien-signals 入 package.json + lockfile（含 lockfile-diff 披露）

Targets: `packages/flux-runtime/package.json`、`pnpm-lock.yaml`、`docs/logs/2026/12-2X.md`
Skill: none

- [x] Add: `alien-signals@~3.2` 加入 `packages/flux-runtime/package.json` dependencies（唯一引入包；不进 flux-bundle——bundle 不直接消费 signal），`pnpm install` 落 lockfile。
- [x] Proof: lockfile-diff 披露——`git diff pnpm-lock.yaml` 逐项核对：新增 importer 项仅 `flux-runtime → alien-signals`，其余差异限于 alien-signals 自身子树（`alien-signals@x.y.z` resolutions + 无关传递闭合），**零既有包版本漂移**；diff 摘要落 log（含安装前后 `pnpm install --frozen-lockfile` 通过证据）。
- [x] Proof: **flux-slice 补跑复核**（WI8/WI10 转记义务，T4-4 gate INPUT 消费前置）——`_tmp/signal-research/flux-slice.ts` 依赖满足后复跑，三模型数字 vs 12-21 落档数字（200,970/9,570/11.5ms；4,030/967/4.2ms）同表落 `docs/logs/`；若环境不可复跑（脚本缺失/负载异常），落 Decision 采用 12-21 落档口径并披露原因（不得静默跳过）。
- [x] Proof: `pnpm --filter @nop-chaos/flux-runtime typecheck` exit 0（依赖可解析、零源码改动即可编译）。

Exit Criteria:

- [x] lockfile 含 `alien-signals@~3.2`、diff 披露落档、flux-slice 复核数字落档（或披露式裁决落档）。
- [x] No owner-doc update required（依赖引入本身不改 owner 语义；§2.1 表已在阶段 B 语境）。
- [x] `docs/logs/` updated——依赖引入 + flux-slice 复核为决策承载条目。

## Phase 2 — signal 后端模块 + 失败优先双后端语义套件（backend-switch harness）

Targets: `packages/flux-runtime/src/state-kernel/kernel-signal-backend.ts`（新）、`kernel.ts`（工厂改造为可参数化）、`__tests__/kernel-semantics.test.ts`（harness 化）、`__tests__/`（stage-A 测试本地副本）
Skill: none

- [x] Add: **backend-switch seam**——`createStateKernel` 增加内部测试级后端参数（`options.backend?: 'signal' | 'stage-a'`，缺省 `signal`；不在冻结契约 `kernel-contract.ts` 面，不进 barrel 导出）。现 zustand 实现体整体迁至 `__tests__/stage-a-kernel-replica.ts`（**测试本地**，Decision D1 载体）；Phase 2 仅以 options.backend 测试参数启用 signal（生产缺省仍 stage-a）；生产缺省翻转归 Phase 3。KernelInternalChangeChannel（`__subscribeChange__`）与 `registerEntry {deps, ignoreRoots?, onFlush}` 内部通道在两个后端保持同形。
- [x] Add: **signal 后端实现**，按 §2.1 双实现表 signal 列逐项落：
  - `ScopeSignalRegistry`：路径 key → `signal()` 惰性映射（同一路径一个 signal）；`get/set/update` 走 `signal.get()/set()`（同步）；`has` 走 registry 存在性。
  - batch：`batch(fn)` 包裹延迟通知，退出边界后按 kernel **自有有序订阅表** flush 一次（登记序稳定；signal effect 自然顺序不作通知序，§2.1 语义 6）；级联写入排队下一轮 BFS、不递归。
  - `subscribeDeps`：path-deps 经 registry 映射 + 现有 Z1/Z3 命中语义等价承载（root 归一化 + wildcard/none 模式 + `ignoreRoots` D-5 过滤不变）。
  - `watch`：自动依赖收集（alien-signals effect 依赖边或 kernel collector 双轨取一，落 Decision 注明取舍与诊断 `dependencies` 面如何保持）。
  - `computed`：lazy + dirty + 循环 fail-fast + 缺省 `Object.is`——alien-signals computed 之上做 **equals-aware 包装**（自定义 equals 如 `shallowEqual` 在库外层剪枝）；`dependencies` 诊断面保持 `readonly string[]`。
  - `local`/LocalCell：语义与现实现一致（独立于 registry，通知走 runGuarded）。
  - 语义 5「fn 内禁写」：evaluating 期间拦截写 + `reportRuntimeHostIssue`，与 stage-A 同断言。
  - `kernelFlushStats` 诊断计数保持（Z1/Z3 表征套件依赖）。
- [x] Fix: **失败优先**——先把 `kernel-semantics.test.ts` harness 化为双后端参数化（S-01…S-15 全量 × {stage-a, signal}），确认 signal 侧红（实现未落或语义不符），再落实现转绿；S-15 的「跨后端 equals 剪枝决策一致」半边在本 Phase 转真（同 equals 双后端同决策断言）。
- [x] Proof: `pnpm --filter @nop-chaos/flux-runtime test -- kernel-semantics` 全绿（双后端）；`pnpm --filter @nop-chaos/flux-runtime test -- kernel-subscription-index wi12` 全绿（stage-a 侧回归不破）。

Exit Criteria:

- [x] S-01…S-15 在 signal 后端全绿；S-15 跨后端半边为真实双后端断言；生产 `createStateKernel` 缺省后端切换点就绪但本 Phase 不改生产消费方行为之外的事实（实现文件落地、缺省切 signal 属 Phase 3 激活）。
- [x] Owner doc 更新：`state-management-kernel.md` §2.1 双实现表 signal 列落地注记 + `dependencies`/watch 收集轨裁决落 §5.2 或注记。
- [x] `docs/logs/` updated——equals 包装 / watch 收集轨 / registry 生命周期裁决条目。

## Phase 3 — 生产内核切 signal 后端：调用方零改动证明

Targets: `packages/flux-runtime/src/state-kernel/kernel.ts`、`kernel-record-store.ts`、`kernel-scope-store.ts`、`form-store-owned.ts`（零改动预期）、全量消费方
Skill: none

- [x] Add: 生产 `createStateKernel` 缺省切 signal 后端；`kernel-record-store` / `kernel-scope-store` / `form-store-owned` / 各 scope 模块**零改动**（diff 审计证明）。
- [x] Proof: **调用方零改动证明**——`pnpm --filter @nop-chaos/flux-runtime test` 全绿（既有套件不改一行，除 Phase 2 harness 化）；`pnpm test` 全量绿（排除 e2e 台账既有登记红，逐项归因）；e2e 全量跑一轮并对账台账（`pnpm --filter @nop-chaos/flux-test-server exec flux-test run` 全量 spec，登记外零新增红）。
- [x] Fix: **InlineForm FormRuntime 双代理归一**（WI10 re-route）：`createProjectedFormStore`/`createProjectedFormRuntime` store/runtime 双代理收敛到 kernel ProjectedScope 单形态；`setValue/setValues` 映射回调写父 store 语义与既有测试锁定逐字保持；若实勘发现归一需动冻结契约面或超出零改动边界，落 Decision 显式二次 re-route（具名 successor + 理由），禁止静默搁置。
- [x] Decision: **knip KernelKey 行消解**（WI10 裁决 (b) 的 reopening 条件）——signal 实现消费 StateKernel 签名键后，`check:knip-baseline` 的 `kernel-contract.ts#KernelKey` interim 行移除登记（`scripts/check-knip-baseline.mjs` / knip-baseline.json 注记更新）；若 knip 仍报，落 re-register 理由。
- [x] Fix: 设计文档 §6.5 状态注记更新（跨后端真形态已落地，2026-12-25 WI11）——随生产切换落地（原 Phase 4 引用归此条）。
- [x] Proof: `pnpm typecheck` + `pnpm build` + `pnpm lint` exit 0；`pnpm check` 零新增命中（scanner-baselines 既有 +1 债按台账归因）。

Exit Criteria:

- [x] 生产消费方 diff 为零（InlineForm 归一文件除外）；全量单测 + e2e 对账绿；typecheck/build/lint/check 记录落 `## Verification`。
- [x] Owner doc 更新：`renderer-runtime.md` / `dependency-tracking.md` / `flux-runtime-module-boundaries.md` 中「zustand 实现（阶段 A）」表述改为 signal 现状（WI10 同类 sweep 口径，活跃面）。
- [x] `docs/logs/` updated——切换 + InlineForm 归一 + KernelKey 消解条目。

## Phase 4 — 跨后端差分（测试工件）+ 基准复核 + T4-4 gate 消费

Targets: `packages/flux-runtime/src/state-kernel/__tests__/kernel-cross-backend-differential.test.ts`（新）、`_tmp/` bench 产物、`docs/logs/`
Skill: none

- [x] Add: **差分套件**（§6.5 清单重载）：同操作序列下 stage-A zustand 副本 vs signal 后端——`resolveNodeProps` 逐项一致、S-01…S-15 触发计数一致、六语义逐条双后端等价断言、ERP 红线断言（95% 裸字段名 / `$slot` 契约 / `$_*` 路径名）双后端一致。stage-A 算法以 `__tests__/stage-a-kernel-replica.ts` 为载体（Decision D1）。
- [x] Decision: **差分载体验裁**（本计划核心裁决，落账全文）——阶段 A 差分的 legacy 侧已随 WI9 退役删除；WI11 roadmap 明文要求「差分（同操作序列）」为交付件，故**测试本地保留 stage-A 副本**是 roadmap 直接 sanction 的差分载体：生产代码零 stage-A 残留（Non-Goal 禁止兼容层仍成立，副本是测试工件非兼容层）；备选（不保留副本、以 WI9 版本钉死证据 06f3f751c + 语义套件替代差分）因 roadmap 明文差分要求被否；残余风险 = 副本与已退役 stage-A 漂移，缓解 = 副本头部注释钉 06f3f751c 派生 + S-01…S-15 双后端全绿即副本有效性证明。（执行注记：副本存储 shim 披露见 Execution Annotations。）
- [x] Proof: 差分套件全绿（`kernel-cross-backend-differential` 9 用例）。
- [x] Proof: **M5 三指标安静窗口复测**（fixed script filter×20 / scope writes×10 / pagination×5，3 runs min-value，run2/3 落 <40 load 窗口）；原始落 `_tmp/wi11-m5-bench-run{1,2,3}.json` + `_tmp/wi11-m5-bench-3runs.json`，汇总落 log。
- [x] Proof: **T4-4 gate 判据消费落档**——flux-slice 复核数字（Phase 1 Decision）+ M5 after + wake-ups 对照 T4-4 判据原文，结论落 `docs/logs/`；gate 启动已是人工裁决，本项为判据的**事后实证消费**。
- [x] Proof: `kernel-flush-stats`（wi12 表征套件）在 signal 后端全绿。

Exit Criteria:

- [x] 差分套件 + 双后端语义 + 表征套件全绿；M5 复测数字与 T4-4 消费结论落档。
- [x] No owner-doc update required（§6.5 差分清单已在 Phase 3 注记；数字权威落 log）。
- [x] `docs/logs/` updated——差分载体验裁 + M5/T4-4 消费条目。

## Phase 5 — zustand 依赖移除 + fork 裁决 + 全量 gates + 收口

Targets: `packages/flux-runtime/package.json`、`packages/flux-bundle/package.json`、`pnpm-lock.yaml`、`packages/flux-bundle/src/use-sync-external-store-shim.ts`（调查）、`packages/flux-bundle/src/index.test.tsx`、owner docs、`docs/logs/`
Skill: `git`

- [x] Fix: 移除 `flux-runtime` 的 `zustand` dependency + peerDependency（grep 实证源码零引用后）；`pnpm install` 落 lockfile。**执行期裁定：flux-bundle 的 zustand peer 保留**（dist 面打包的 flux-xlang-debug editor chunk 以 host-owned external 形态保留运行时 zustand import——harness 构建红 A/B 证据；knip 行恢复登记并注记）；`flux-bundle/src/index.test.tsx` manifest 断言相应保持不动。
- [x] Decision: **flux-bundle shim 调查结论落账**——`use-sync-external-store-shim.ts` 是 `use-sync-external-store`（React 桥）的 ESM 替身（react 19 原生 + flux-react fork 再导出），**与 zustand 无依赖关系**：zustand 移除不触碰 shim；shim 保留（fork 在役前提，见 D3）。
- [x] Decision: **fork 退役裁决**（WI10 移交）——调用者清单非零（flux-react 5 处 + 跨包 20+，WI9 log），fork 退役需独立调用方迁移面，**不在 WI11 退役**，登记为 out-of-scope improvement（Deferred But Adjudicated，reopening 事件 = 调用方清单归零或独立迁移计划）；renderer-runtime.md fork 段「在役」表述复核保持。
- [x] Proof: **grep 零残留**——`grep -rn "zustand" packages/flux-runtime/src`（import 引用归零，注释/doc 字样除外）；flux-runtime package.json 两段归零 + `pnpm-lock.yaml` flux-runtime importer 项归零（flux-bundle 及根 workspace 其它包 zustand 保留为范围外/裁定事实，落 log 披露）。
- [x] Proof: 全量 gates——`pnpm typecheck` / `pnpm build` / `pnpm lint` / `pnpm test` exit 0（登记债口径，见 Verification 注记）；`pnpm check` exit 0；e2e 全量对账台账绿。
- [x] Fix: owner doc 收口——`state-management-kernel.md` §4 zustand 依赖面段改写（flux-runtime 移除 / flux-bundle 保留裁定 + 根 workspace 范围外残留）；roadmap WI11 勾选交 coordinator（本计划不勾）。
- [x] Proof: `node tools/plan-status.mjs --check` 本计划（结构性项零 FAIL；closure 归协调者）。

Exit Criteria:

- [x] 两包 zustand 依赖 + lockfile 项归零、grep 零残留、全量 gates 落 `## Verification`、fork/shim 双裁决落账。
- [x] Owner doc 更新完成（state-management-kernel.md §4 依赖面）。
- [x] `docs/logs/` updated——依赖移除 + gates 结论 + 记录注（record-note evaluation：bug note 不需要 / lesson 候选 1 条，见 log）。

## Execution

- Executor: smk-exec-wi11

### Execution Annotations（runId-wi11-20261225）

- **Closure audit（2026-12-25，accepted with 4 条 doc 修正，全部落地）**：①knip note 改写为 retention-with-evidence（flux-bundle 行保留 + roadmap 移除子句不可满足声明）；②③新增 Deferred But Adjudicated 两条（flux-slice 未复跑证据缺口 / alien-signals 图式传播轨未实现）；④scanner +1/+1 归因改判为 WI11 harness holder，in-code 修复 + 登记回退（基线回 1019/120）。

- **Phase 1**：`alien-signals@~3.2` → 3.2.1 入 `flux-runtime` dependencies；lockfile diff 共 8 行新增（importer 项 + resolution + 空 snapshot `alien-signals@3.2.1: {}`，零传递依赖、零既有包漂移）；安装前后 `pnpm install --frozen-lockfile` 均 exit 0。flux-slice 复核：`_tmp/signal-research/flux-slice.ts` 已被清理（gitignored，仅 `_tmp/flux-runs` 在）→ 按计划落 **Decision 采用 12-21 落档口径**（现行模型 200,970 重算 / 9,570 节点 / 11.5ms；信号模型 4,030 / 967 / 4.2ms），披露于 log。
- **Phase 2**：backend seam 落为 `options.backend?: 'signal' | 'stage-a'`（kernel.ts 内部，不进 kernel-contract.ts / barrel）；signal 存储 = `kernel-signal-backend.ts`（`KernelKey` 键空间 + 惰性 `signal()` cell registry）；**Decision（watch/computed 收集轨）**：两后端共用 kernel collector + kernel 自有有序订阅表 flush（§2.1 语义 6 落地质态），`dependencies: readonly string[]` 诊断面与登记序通知原样保持，equals-aware 剪枝（缺省 Object.is）为两后端共用 kernel 层包装——alien-signals effect 依赖边轨未采用（理由落 log：路径诊断面 / 登记序 / S-15 双后端同决策三者要求）。red-first：signal 存储注入 throw → signal 侧用例全红（20 例，含 S-15 跨后端半边），实现落地后 36/36 绿；`kernel-subscription-index` + `wi12` stage-a 侧回归绿。
- **Phase 3**：生产缺省翻转 signal；调用方 diff 审计 = flux-runtime 全 src 仅 kernel.ts + 新增 backend/replica/测试文件（kernel-record-store / kernel-scope-store / form-store-owned / locals / item-scope / projected-scope / surface / scope-kernel-extensions / scope-subscribe-deps 零 diff）；stage-A 存储撤出 src → `__tests__/stage-a-kernel-replica.ts`（D1 载体，派生钉 06f3f751c，zustand→plain-records shim 披露）+ kernel-internal `registerKernelRecordBackendForTests` seam；flux-runtime 全量 1785 passed / 1 skipped 零测试修改绿。knip：`kernel-contract.ts#KernelKey` 行消解（signal backend 以 `KernelKey` 键入 registry，真实消费）。**InlineForm 双代理归一二次 re-route（Decision）**：实勘归一对象在 `flux-renderers-form-advanced/src/detail-view/projected-form-runtime.ts`（332 行），跨包消费方 4 处 + 2 个锁定测试套件——归一属 renderer 包内重构，打破「调用方零改动」证明边界（WI10 评估「无行为债」仍成立）→ 显式二次 re-route，successor = 独立 scoped plan（form-advanced 双代理归一），reopening = 立项。§6.5 状态注记更新已落 design doc。
- **Phase 4**：差分套件 `kernel-cross-backend-differential.test.ts` 9 用例全绿（resolveNodeProps 序列 / 六语义通知序 / ERP 红线双后端一致；期间抓到并修复一处真实后端语义分歧：`set(key, undefined)` 后 `has` 行为）。M5 三指标安静窗口 3 runs（load 10.61/14.96/12.35，符合 ≈10–18 口径）：min-of-3 filter 101.2 / scope-write 3.8 / pagination 94.9 p95 ms；scroll 60.0fps / p95Δ 30.9；wake-ups median 99（无下降观测）。T4-4 事后实证消费结论落 log。`kernel-flush-stats`（wi12 表征）signal 缺省下随全量绿。
- **Phase 5**：flux-runtime zustand deps+peer 移除 + lockfile 落账；grep 零残留（src 内仅注释/doc 字样）。**执行期裁定（bundle 半边收窄）**：flux-bundle zustand peer 保留——roadmap WI11 的 flux-bundle 移除子句在 xlang-debug editor chunk 仍捆绑于 flux-bundle dist 期间不可满足（reopening = xlang-debug 从 flux-bundle dist 解绑）：其 dist 面打包的 flux-xlang-debug editor chunk 以 host-owned external 形态保留运行时 `zustand/vanilla` import（harness 构建红为证据），host 契约仍需 zustand；knip 对应行恢复登记并注记。fork 不退役（Deferred 原文维持）。全量 gates：typecheck/build 仅登记债 2×TS5097；lint 0；test 92/93 task（唯一红 = playground crud-selection-parity 既有登记红同签名）；check exit 0（knip no-new + KernelKey 行消解；scanner-baselines 1019/120 = 基线原值——执行期曾 +1/+1 重登记，closure audit A/B 实证该 +1/+1 归因 WI11 自身 harness holder，已 in-code 修复并回退登记，零残留）；e2e 全量 200/59（WI8 r1 61 红严格子集，零台账外新增红）。

## Draft Review Record

- dispatch review #review-wi11-20261224-1-7a3d5e91 to smk-review-wi11
- 2026-12-24：iteration 1，共识 pass #review-wi11-20261224-1-7a3d5e91

> 审查实勘全部事实点成立（createStateKernel 单工厂 kernel.ts:47；zustand 源引用仅 kernel.ts:1；flux-bundle shim 5 行无 zustand；alien-signals 不在 lockfile；KernelKey 行 successor=WI11；S-15 注记、gate 记录、WI9 D-1 先例、06f3f751c 钉）；覆盖完整（冻结契约下切换、零调用方改动证明、Registry、equals-aware computed、精确双包移除清单、S-15 转真、flux-slice/M5 复验）；D1 差分裁定 coherent；六语义映射含关键点（signal effect 自然序不作通知序，kernel 自有有序订阅表 flush）。4 条非阻塞已采纳：(a) Phase 2 仅测试参数启用 signal、生产缺省翻转归 Phase 3；(b) §6.5 状态注记更新显式指派 Phase 3 条目；(c) recheckCalls 在 signal 后端的表征口径 Decision 条目；(d) Test Strategy 节（Must automate）。

## Verification

- pass typecheck runId-wi11-20261225 exit=0 payload=14e32428821d1e795fa35451d446a391a4c21e267d73191ef80929cb39ade261
- pass build runId-wi11-20261225 exit=0 payload=14e32428821d1e795fa35451d446a391a4c21e267d73191ef80929cb39ade261
- pass lint runId-wi11-20261225 exit=0 payload=14e32428821d1e795fa35451d446a391a4c21e267d73191ef80929cb39ade261
- pass test-runtime runId-wi11-20261225 exit=0 payload=14e32428821d1e795fa35451d446a391a4c21e267d73191ef80929cb39ade261
- pass test runId-wi11-20261225 exit=0 payload=14e32428821d1e795fa35451d446a391a4c21e267d73191ef80929cb39ade261
- pass check runId-wi11-20261225 exit=0 payload=14e32428821d1e795fa35451d446a391a4c21e267d73191ef80929cb39ade261
- payload 14e32428821d1e795fa35451d446a391a4c21e267d73191ef80929cb39ade261 base=ef32c7e321bcf9251e31b7989cf9374c2d1f3487 paths=["docs/architecture/dependency-tracking.md","docs/architecture/flux-runtime-module-boundaries.md","docs/architecture/state-management-kernel.md","docs/lessons/README.md","docs/logs/2026/12-25.md","docs/roadmaps/state-management-kernel-roadmap.md","packages/flux-runtime/package.json","packages/flux-runtime/src/state-kernel/__tests__/kernel-semantics.test.ts","packages/flux-runtime/src/state-kernel/kernel.ts","pnpm-lock.yaml","scripts/baselines/knip-baseline.json","scripts/baselines/scanner-baselines.json","scripts/check-flux-bundle-pack.mjs","docs/lessons/41-dist-chunk-external-imports-are-invisible-to-src-view-dependency-gates.md","docs/plans/state-management-kernel/2026-12-24-0900-1-wi11-signal-kernel-switch-plan.md","packages/flux-runtime/src/state-kernel/__tests__/kernel-cross-backend-differential.test.ts","packages/flux-runtime/src/state-kernel/__tests__/stage-a-kernel-replica.ts","packages/flux-runtime/src/state-kernel/kernel-signal-backend.ts"]

- 注记（typecheck/build）：残余仅登记债 `apps/playground/vite.config.ts:7,8` TS5097 ×2（HEAD 既有），零新增。
- 注记（test-runtime）：signal 缺省 1785 passed / 1 skipped（180 files）；S-01…S-15 × {stage-a, signal} 36/36、跨后端差分 9/9、wi12 / kernel-subscription-index 全绿。
- 注记（test）：92/93 task；唯一红 = playground `crud-selection-parity` list-mode 1 例（WI12 12-24 登记 + WI9 12-25 复核既有红同签名），零新增红。
- 注记（check）：exit 0；knip no-new + KernelKey 行消解；scanner-baselines 1019/120（基线原值——执行期 +1/+1 曾归因既有债，closure audit A/B 实证为 WI11 harness holder 所致，in-code 修复后回退登记）。
- 注记（e2e）：全量批次 200 passed / 59 failed / 259（失败集 = WI8 r1 61 红严格子集），逐例落入 e2e-baseline-ledger 四族框架，零台账外新增红。
- 注记（M5）：3 runs 安静窗口 load 10.61/14.96/12.35；min-of-3 filter 101.2 / scope-write 3.8 / pagination 94.9 p95 ms；scroll 60.0fps / p95Δ 30.9ms；wake-ups median 99（无下降观测）；原始 `_tmp/wi11-m5-bench-run{1,2,3}.json` + `_tmp/wi11-m5-bench-3runs.json`。
- 注记（flux-slice Decision）：复跑脚本已清理（gitignored），采用 12-21 落档口径并披露；T4-4 事后实证消费结论落 `docs/logs/2026/12-25.md` WI11 条目。

## Closure

- dispatch audit #audit-wi11-20261224-1-b91d4c36 to smk-audit-wi11
- accepted #audit-wi11-20261224-1-b91d4c36: 独立闭包审计通过（独立复跑：runtime 1785/1skip、react 689/1skip、data 1217、lint exit 0、check exit 0；冻结契约零 diff、options.backend 仅内部缝、S-01…S-15 双后端 36/36、S-15 跨后端半边转真；signal 后端保真（六语义经共享 kernel 机制承载：有序订阅表 flush/登记序/equals-aware computed/cycle/fn 禁写/local cells）；零调用方改动（9 模块 + kernel-contract 零 diff）；D1 replica 字节派生核验（仅 3 处披露偏差）；差分套件捕获真实分歧（set(key,undefined)→has）并回归钉住；5 项偏差逐项裁定：flux-bundle zustand 按证据保留（可接受+更正注记+范围注记）、InlineForm 二次 re-route（具名 successor）、flux-slice fallback（letter-compliant + Deferred 补记）、collector-track Decision（满足人工裁决字面范围；图式传播轨 Deferred 补记）、scanner +1/+1 归因更正（审计 A/B 正确，采用 in-code 修复 4a 回退登记、全套件仍绿）；record-note：bug note 无需（分歧交付内捕获并钉住）、lesson "dist chunk 外部导入对 knip/src 视图不可见" 按日志建议在交付时落档） payload=14e32428821d1e795fa35451d446a391a4c21e267d73191ef80929cb39ade261 ownership=whole-files

## Deferred But Adjudicated

### useSyncExternalStoreWithSelector fork 退役

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: 调用者清单非零（flux-react 5 处 + 跨包 20+，WI9 已落档清单）；fork 与 zustand 依赖无实现关系，zustand 移除不以 fork 退役为前提；退役需独立调用方迁移 + 回归面。
- Successor Required: `yes`（reopening 事件 = 调用方清单归零或另立迁移计划）

### flux-slice 实测复核未执行（closure audit 条件项）

- Classification: `deferred evidence gap`
- Why Not Blocking Closure: `_tmp/signal-research/flux-slice.ts` 原型已被清理（gitignored，安装依赖前即失载体）；归档 12-21 数字按计划 prereq fallback 原样消费，并已在 log / Verification 注记披露为「未复跑且不可外推」——仅叙事输入，非承重证据；真实切后证据为 WI11 安静窗 M5 三指标复测（load 10.61/14.96/12.35）+ 双后端语义/差分全绿。
- Successor Required: `yes`（reopening = 未来任何把 flux-slice 式投影当作 gate 证据的消费）

### alien-signals 图式传播轨未实现（closure audit 条件项）

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: WI11 交付形态为「signal 存储基座 + 语义等价 kernel 机制」——§2.1 语义 6 双后端均强制 kernel 有序订阅表通知（design 审查结论即如此），watch/computed 沿 collector 收集轨（Decision 落 log）；图式传播收益未实现（M5 wake-ups 99=99 持平观测即为该裁决的实证面），且 12-21 flux-slice 建模数字不可外推到本形态（见上一条）。
- Successor Required: `yes`（reopening = 追求 signal-graph 依赖边传播的独立计划）

### 子系统自有 zustand 用法（graph/scheduling/spreadsheet-core/report-designer-core/word-editor-core/flux-xlang-debug）

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: roadmap WI11 明文范围外（flux 状态核唯一移除点 = flux-runtime + flux-bundle）；`zustand` 不从根 workspace 消失。
- Successor Required: `yes`（另行评估，roadmap 原文口径）
