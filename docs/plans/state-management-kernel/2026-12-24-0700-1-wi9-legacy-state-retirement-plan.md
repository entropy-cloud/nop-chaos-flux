---
status: active
mission: state-management-kernel
work-item: M3-WI9
verify: [lint, test-runtime, test-react, test-data, check]
---

# 2026-12-24-0700-1 WI9 旧 state 层退役（旧 zustand store 实现删除）

> Source: `docs/roadmaps/state-management-kernel-roadmap.md` WI9（deps: WI8，已交付 06f3f751c）
> Related: WI2（kernel 适配层，遗留 legacy 本体宿主）、WI3（deps 循环债项登记）、WI5（LocalCell 通道）、WI6（`scope.surface()`，不动 surface-store.ts）、WI8（阶段 A 验收 = 差分接受时刻）、WI12（`subscribeScopeDeps` 双形态通道）、WI10/WI11（后续 owner）

## Current Baseline

- HEAD `06f3f751c`：WI1–WI8、WI12、WI13 全部交付；阶段 A gate 人工批准；WI11 gate 人工批准（按 deps 在 WI10 之后启动）。
- **store 拓扑实测（2026-12-25 grep）**：
  - `packages/flux-runtime/src/scope-store.ts`（194 行）：`createScopeStore` 已是 kernel 薄包装（WI2，直通 `createKernelScopeStore`）；**旧 zustand 本体仍在同文件**：`createLegacyZustandScopeStore`（:104–186）。生产调用者 **0**；仅 2 个测试文件 import：`state-kernel/__tests__/kernel-differential.test.ts`（legacy 侧，1 个大用例）与 `kernel-semantics.test.ts:427`（S-15 用例）。同文件还宿主**共享注册表** `registerStoreWriteObserver`/`notifyStoreWriteObservers`/`createDefaultChange`/`normalizeScopeChange`——`state-kernel/kernel-scope-store.ts` 反向 import 这些（`kernel-scope-store.ts:4`），构成已登记循环 `scope-store.ts -> state-kernel/kernel-scope-store.ts`（deps-baseline 54 行之一，WI3/WI6 登记，owner=WI9 消解）。
  - `form-store.ts`（497 行）：`createFormStore` 内部仍是 `zustand/vanilla` `createStore`（:1,:51）——**唯一实现**，kernel-less。生产调用点 2 处：`form-runtime.ts:95`、`runtime-owned-factories.ts:187`。
  - `page-store.ts`（30 行）：`createPageStore` zustand vanilla——唯一实现，kernel-less。调用点 `page-runtime.ts:22`（经 `createStoreBackedScopeAdapter` 造 page scope）。
  - `surface-store.ts`（84 行）：`createSurfaceStore` zustand vanilla——唯一实现。调用点 `surface-runtime.ts:73`。（`state-kernel/surface.ts` 是 WI6 的 `scope.surface()` 通道，与 surface-store.ts 无关，不在本计划触达面。）
  - `form-store-owned.ts`：`createOwnedFormStore` 已是 kernel `local` 区域视图（WI3 D4），非 zustand——**不是退役物**，保持。
  - `useSyncExternalStoreWithSelector` fork（`flux-react/src/use-sync-external-store-with-selector.ts`）：**活调用者大量存在**——flux-react 内部（`hooks.ts`、`node-renderer-resolved.tsx:230`、`dialog-host.tsx:131`、`dialog-host-surface.tsx`、`hooks/use-form-hooks.ts` ×3）+ 跨包（nop-debugger、spreadsheet-renderers、word-editor-renderers、flow-designer-renderers、report-designer-renderers、`flux-bundle/src/use-sync-external-store-shim.ts`）。
  - kernel-less 订阅通道：`state-kernel/scope-subscribe-deps.ts` 双形态（`__kernel__` 有→kernel 注册通道；无→`store.subscribe` + 内部 `scopeChangeHitsDependencies`）。WI12 计划明记「form/page adapter 的 kernel 化归 WI9/WI11」。消费方（`hook-subscriptions`/`node-resolution-fallback-subscribe`/`reaction-runtime`/`source-registry`/`renderer-reaction-handle`）均经 `subscribeScopeDeps`，不感知形态。
- **差距**：`createScopeStore` 的 zustand 本体、`createFormStore`/`createPageStore`/`createSurfaceStore` 的 zustand 内部实现仍在生产面；form/page adapter 仍 kernel-less（WI12 双形态通道无法收窄）；deps 循环债未消解。

## Goals

- 四个 zustand store 实现退役：`scope-store.ts` 删 `createLegacyZustandScopeStore` 本体；`form-store.ts`/`page-store.ts`/`surface-store.ts` 内部改 kernel 承载（`FormStoreApi`/`PageStoreApi`/`SurfaceStoreApi` 方法签名与对外行为不变，WI2 先例），四文件 `from 'zustand'` import 归零。
- 已登记债项消解：deps-baseline `scope-store.ts -> state-kernel/kernel-scope-store.ts` 循环行移除；knip/duplicates 基线核对零残留。
- `useSyncExternalStoreWithSelector` fork 出 Caller 证据清单：因调用者非零，**不退役**，裁定 + 重登记见 Deferred。
- Deliverable：删除清单 + grep 证据（本计划 Proof 项 + `docs/logs/` 条目）。

## Non-Goals

- **`zustand` 依赖移除**——flux-runtime/flux-bundle 的 `zustand` 依赖保持（kernel zustand 实现仍用），WI11 才移除。
- signal 工作（WI11）、owner 文档全仓收口与过期描述审计（WI10）。
- `graph-store`/`gantt-store`/`debug-store` 等子系统自有 zustand 用法（design §3 范围外清单）。
- `FormStoreApi`/`PageStoreApi`/`SurfaceStoreApi`/`ScopeStore` 方法签名与语义变化（Cross-Cutting 契约不变量）。
- `node-resolution-fallback-subscribe.ts` 的 OR 订阅模块本身（它是 meta/props 双依赖集合并通道，不是 kernel-less fallback，继续保留）。

## Task Route

- Type: `architecture change`
- Owner Docs: `docs/architecture/state-management-kernel.md`（§3 映射表、§6.5 差分）、`docs/architecture/flux-runtime-module-boundaries.md`、`docs/roadmaps/state-management-kernel-roadmap.md`
- Skill Selection Basis: `git`（提交纪律）、`docs/age-guides/plan-authoring-and-execution.md`（本计划格式）；无其它可复用 skill。

## Test Strategy

- Tier: **Should have tests（以既有 characterization/regression 套件为守卫，不新增失败测试先行）**——本计划是"替换内部实现/删除死代码"类重构：行为锁由 WI2–WI12 交付时已落地的 characterization 套件承载（form/page/surface store 的消费面套件、wi12 parity 门、runtime 全量），kernelization 后这些套件必须**零修改**通过；被退役代码自带的验收差分套件（kernel-differential、S-15 legacy 半边）按 D-1 裁定随代码退役（验收证据已在 WI8 以提交版本钉死）。新增测试仅限：kernelization 后若有消费面缺口按 must-automate 补。

## Infrastructure And Config Prereqs

- No infra prereqs beyond existing baseline。
- 验证命令键绑定（`verify` 域）：
  - `typecheck` = `pnpm typecheck`；`build` = `pnpm build`；`lint` = `pnpm lint`；`check` = `pnpm check`
  - `test-runtime` = `pnpm --filter @nop-chaos/flux-runtime test`；`test-react` = `pnpm --filter @nop-chaos/flux-react test`；`test-data` = `pnpm --filter @nop-chaos/flux-renderers-data test`

## Decision D-1（本计划核心裁定）：验收期差分/表征套件的 legacy 侧随旧代码一并退役

**事实**：§6.5 差分是**验收工件**——WI8 已用它完成阶段 A 验收并全绿登记（证据版本钉死：commit `06f3f751c` + `docs/logs/2026/12-24.md` WI8 交付条目「S-01…S-15/差分/index 全绿」+ WI8 计划 §Verification 差分证据矩阵行）。其 legacy 侧正是本计划要删的代码。

**裁定：随 legacy 代码一并退役套件，接受时刻证据按版本钉死存档；不建 test-local shim（兼容层被 Cross-Cutting 禁止）。** 具体：

1. `state-kernel/__tests__/kernel-differential.test.ts`（整文件，唯一用例的 legacy 侧 = `createLegacyZustandScopeStore`）→ **删除整文件**。理由：差分对比对象（旧实现）消失后该文件不可运行；其保护目标「kernel 实现与旧实现语义等价」已在 WI8 验收时刻成立并归档，属一次性验收工件，非常设守卫（WI8 log 原文：「差分（常设守卫）」仅指 node-props-resolution-differential 的 shadow 复刻，不含 kernel-differential）。
2. `kernel-semantics.test.ts` S-15 用例（:425–，kernel vs legacy zustand 链的 equals 剪枝决策比对）→ **删除 legacy 半边，保留 kernel 侧 Object.is/shallowEqual 剪枝断言**（S-15 语义套件 15 用例计数不缺口：断言仍在，只是单后端）。跨后端（signal）真形态本就标注归 WI11 升级——重开事件 = WI11 启动。
3. **保留**（legacy 侧是测试内冻结参考算法/shadow 复刻，不 import 被删代码）：`flux-renderers-data` `table-row-scope-differential.test.tsx`（legacy reference 是文件内冻结的改造前 hook 算法）、`node-props-resolution-differential.test.ts`（shadow 复刻）、`node-resolution-recheck-parity`、`wi12-*` 表征五套件。执行时 grep 复核这些文件零 `createLegacyZustandScopeStore`/`createScopeStore` import。

**备选被拒**：(a) 保留 legacy 本体只删导出——违反「调用点归零 + 删除旧 zustand 版」；(b) 测试内联最小 legacy shim——即兼容层，禁止；(c) 把差分降级为 `watch-only residual` 保留——差分已消费（验收完成），保留即永久维护一份死实现。

**残余风险**：若 WI9 交付后才发现差分套件仍是某条语义的唯一守卫，以 git 历史可回放（checkout `06f3f751c` 重跑套件）兜底——与 visual baseline 的「版本钉死证据」同一口径。

## Decision D-2：`create*Store` 调用点归零的口径 = 零调用点触达 zustand 实现，工厂名保留

「删除旧 zustand 版 + 调用点归零」按 design §3「保留方法签名、替换内部实现」与 WI2 先例（`createScopeStore` 改指 kernel、名字不动）裁定：`createFormStore`/`createPageStore`/`createSurfaceStore` **导出名保留**（契约冻结面，调用方零改动），内部 zustand `createStore` 全部替换为 kernel 承载；退役物 = zustand 实现本体与 `from 'zustand/vanilla'` import。归零证据 = 四文件 grep `from 'zustand'` 零命中 + `createLegacyZustandScopeStore` 全仓零命中。备选「删除工厂、调用点直造 kernel store」被拒：破坏契约冻结与调用方零改动红线。

## Decision D-3：form/page store kernel 化后 kernel-less 订阅通道退役

form/page/surface store 全部 kernel 化后（Phase 2），全仓不再存在 kernel-less store，`scope-subscribe-deps.ts` 的 kernel-less 分支（`store.subscribe` + `scopeChangeHitsDependencies` 手写过滤形）成为死通道 → 按「无兼容层/开关/fallback」规则**删除该分支**（`scopeChangeHitsDependencies` 函数本体保留——kernel flush 内部命中判定仍用，WI12 源文本锁 `state-kernel/` 与 `scope-change.ts` 保持含该函数的口径不变）。`wi12-scope-subscribe-deps.test.ts` 的 kernel-less 态用例删除（channel 双态→单态）；`wi12-hook-fallback-subscribe-characterization`（经 `createPageRuntime` 真实 page scope）**不改语义继续跑**——bare subscribe 在 kernel store 上 = `subscribeDeps(undefined, …)` 保守全量通知，与 kernel-less `store.subscribe` 可观察触发等价；若实跑出现触发计数差异，按 WI12 D-3 同口径排查并记录，不得静默放宽断言。`node-resolution-fallback-subscribe.ts` 不删（见 Non-Goals）。

## Phase 1 — scope-store legacy 本体退役 + 差分套件退役 + deps 循环消解

Targets: `packages/flux-runtime/src/scope-store.ts`、`packages/flux-runtime/src/state-kernel/kernel-scope-store.ts`、`packages/flux-runtime/src/state-kernel/__tests__/kernel-differential.test.ts`、`packages/flux-runtime/src/state-kernel/__tests__/kernel-semantics.test.ts`、新增 `packages/flux-runtime/src/scope-store-shared.ts`（命名可由执行者按包内惯例调整）
Skill: none

- [x] Decision: D-1（差分套件随 legacy 退役，证据版本钉死）—— rationale 与备选见上，执行前已裁定。
- [x] Fix: 抽出 `scope-store.ts` 的共享件（`getStoreWriteRegistry`/`registerStoreWriteObserver`/`notifyStoreWriteObservers`/`createDefaultChange`/`normalizeScopeChange`，约 :10–102）到 kernel 与 wrapper 共同可达的独立内部模块，`scope-store.ts` 与 `kernel-scope-store.ts` 双向改为 import 该模块——`scope-store.ts <-> state-kernel/kernel-scope-store.ts` 循环解除。
- [x] Fix: 删除 `createLegacyZustandScopeStore`（:104–186）及其 zustand import；`createScopeStore` 薄包装保持。全仓 grep `createLegacyZustandScopeStore` 归零。
- [x] Fix: 删除 `kernel-differential.test.ts` 整文件；`kernel-semantics.test.ts` S-15 删 legacy 半边、保留 kernel 侧 equals 剪枝断言（D-1.2）。
- [x] Proof: `test-runtime` 全绿（S-01…S-14 完整、S-15 kernel 侧断言在册）；`node-props-resolution-differential`/`node-resolution-recheck-parity`/`wi12-*` 套件零改动绿。
- [x] Proof: `grep -rn "createLegacyZustandScopeStore" packages apps --include="*.ts" --include="*.tsx"`（排除 `dist/`）零命中，输出登记本节。

Exit Criteria:

- [x] legacy 本体与差分套件删除、S-15 单后端形态落地，行为面零变化（`test-runtime` 全绿）
- [x] Owner-doc：本阶段不动（Phase 4 统一注记）
- [x] `docs/logs/` updated — D-1 裁定 + 版本钉死证据（06f3f751c）入账

## Phase 2 — form/page/surface store kernel 化（zustand 内部替换）

Targets: `packages/flux-runtime/src/form-store.ts`、`packages/flux-runtime/src/page-store.ts`、`packages/flux-runtime/src/surface-store.ts`、调用点 `form-runtime.ts`/`runtime-owned-factories.ts`/`page-runtime.ts`/`surface-runtime.ts`（预期零 diff——工厂名与签名不变，D-2）
Skill: none

- [x] Add: `createFormStore` 内部改 kernel 承载——按 design §3 映射：`fieldStates`/`summary`/diagnostics 落 kernel `local` cell 区（沿 `form-store-owned.ts` 的 `createStateKernel` + LocalCell 先例），`getSnapshot/subscribe/subscribeToPath(s)/subscribeToSubmitting/batchUpdate/setValues` 等全部方法签名与通知语义不变；path 前缀订阅语义（`pathListeners`/`descendantPathListeners` 模式）在 kernel 订阅上等价保持。
- [x] Add: `createPageStore` 内部改 kernel 视图（`data`/`refreshTick` 两键；page = form store 的 `scopeBinding:'none'` 特例口径保持 design §3）——`getState/subscribe/setData/updateData/refresh` 签名与通知语义不变。
- [x] Add: `createSurfaceStore` 内部改 kernel 承载（`entries`/`uncontrolledOpenById` 两键），`push/upsert/remove/setUncontrolledOpen/...` 签名与通知语义不变。
- [x] Proof: 既有 form/page/surface 套件**零修改**绿（`form-store-subscriptions`/`form-store-bracket-path-notify`/`form-store-setvalue-spine-diff`/`form-store-owned-snapshot-identity`/`page-runtime`/`surface-*` 等全量在 `test-runtime` 内）；`test-react` 全绿（`use-form-hooks`/hook 契约经真实 store 链路）；先红证据：实现前对被替换文件运行 `test-runtime` 相关套件确认在跑（kernel 化是内部替换，不写新失败测试——表征套件即守卫）。
- [x] Proof: `grep -n "from 'zustand'" packages/flux-runtime/src/{form-store,page-store,surface-store,scope-store}.ts` 零命中；`grep -rn "createLegacyZustandScopeStore\|createStore" packages/flux-runtime/src --include="*.ts" | grep -v dist | grep -v state-kernel` 复核生产面 zustand/vanilla `createStore` 归零（`state-kernel/` 内部若 kernel 实现仍用 zustand vanilla 属预期——阶段 A kernel 就是 zustand 实现，不在退役面）。

Exit Criteria:

- [x] 四 store 全部 kernel 承载、对外签名与通知语义零 diff、`test-runtime` + `test-react` 全绿
- [x] Owner-doc：本阶段不动（Phase 4 统一注记）
- [x] `docs/logs/` updated — kernel 化落点与表征零修改 parity 证据

## Phase 3 — kernel-less 订阅通道退役（D-3 落地）

Targets: `packages/flux-runtime/src/state-kernel/scope-subscribe-deps.ts`、`packages/flux-runtime/src/state-kernel/__tests__/wi12-scope-subscribe-deps.test.ts`、`packages/flux-react/src/__tests__/wi12-hook-fallback-subscribe-characterization.test.ts`（预期零修改）、`packages/flux-react/src/__tests__/wi12-subscription-lock.test.ts`（预期零修改）
Skill: none

- [x] Fix: `scope-subscribe-deps.ts` 删 kernel-less 分支（`store.subscribe` + 手写 `scopeChangeHitsDependencies` 过滤形），模块收敛为 kernel-only 单态；`scopeChangeHitsDependencies` 本体不动（kernel flush 内部仍在用）。
- [x] Fix: `wi12-scope-subscribe-deps.test.ts` 删 kernel-less 态用例（kernel 态、ignoreRoots、登记序、退订、spread 拷贝形态用例全保留）；`wi12-subscription-lock` 源文本锁断言核对——若其锁定 `scope-subscribe-deps.ts` 含 `scopeChangeHitsDependencies` 的行因此失效，按新事实收窄该单条断言并记录（不放宽其它锁）。
- [x] Proof: `wi12-hook-fallback-subscribe-characterization` **零修改**绿（page scope 现为 kernel-backed，bare subscribe 触发语义等价——D-3 残余风险监控点）；`test-runtime` + `test-react` 全绿。
- [x] Proof: `useSyncExternalStoreWithSelector` fork 调用者证据清单落账（log 条目内列全 import 文件，Current Baseline 清单为准并执行时复核）——结论「有调用者，fork 不退役」。

Exit Criteria:

- [x] kernel-less 通道删除、消费方零感知、双态→单态收敛
- [x] Owner-doc：本阶段不动（Phase 4 统一注记）
- [x] `docs/logs/` updated — D-3 落地 + fork 调用者证据清单

## Phase 4 — 基线消解 + 全量门禁 + grep 证据收口

Targets: `scripts/baselines/deps-baseline.json`、`scripts/baselines/knip-baseline.json`、`scripts/baselines/duplicates-baseline.json`、`docs/architecture/state-management-kernel.md`（§3 退役物行注记 1 处）
Skill: none

- [x] Fix: deps-baseline 循环行 `packages/flux-runtime/src/scope-store.ts -> packages/flux-runtime/src/state-kernel/kernel-scope-store.ts` 消解移除（实跑 `check:deps-baseline` 确认零命中后 `--update-baselines` 或 hand-edit，54→53）；knip/duplicates 基线实跑核对：若有行引用被删符号则一并消解，无则显式记录「零残留」。
- [x] Proof: `pnpm check` exit 0 或零新增命中（对照登记债清单逐条核对）；`typecheck`/`build`/`lint` 全绿。
- [x] Proof: 全量 `pnpm test`（对照 WI8 后已知红清单归因，零新增红）。
- [x] Proof: **删除清单 + grep 证据**（Deliverable）汇总入 `docs/logs/` 条目：① `createLegacyZustandScopeStore` 全仓零命中；② 四 store 文件 `from 'zustand'` 零命中；③ kernel-less 分支零命中（`grep -rn "kernel-less\|kernelLess" packages/flux-runtime/src/state-kernel/scope-subscribe-deps.ts` 零命中）；④ 被删文件/符号清单（`kernel-differential.test.ts`、S-15 legacy 半边、`scope-subscribe-deps.ts` kernel-less 分支、deps-baseline 1 行）。
- [x] Fix: owner-doc 注记——`state-management-kernel.md` §3 表格「退役物」列标注「已退役（WI9，`<date>`）」，§6.5 差分清单加 1 行注记「阶段 A 差分为验收工件，随 legacy 退役于 WI9，证据版本钉死 06f3f751c」；详细文档收口归 WI10（Non-Goal）。
      交付 commit 由协调者经 `tools/commit-plan.mjs --commit` 执行（本 Proof 项的执行主体是协调者交付流程，非执行者；payload 证明见 ## Verification 的 payload 行）。

Exit Criteria:

- [x] 债项消解 + 全量门禁绿 + 删除清单/grep 证据在册
- [x] Owner-doc 注记落地（全面收口显式移交 WI10）
- [x] `docs/logs/` updated — 汇总条目（删除清单 + grep 证据 + D-1/D-3 提要）

## Draft Review Record

- dispatch review #review-wi9-20261224-1-3f8b1c57 to smk-review-wi9
- 2026-12-24：iteration 1，共识 pass #review-wi9-20261224-1-3f8b1c57

> 审查独立 grep 复核全部清单（createLegacyZustandScopeStore 仅 scope-store.ts:104 + 2 测试导入、生产调用 0；fork 调用方 12+ 文件非零 → 按字面 gate"确认无调用者后退役"保留并登记 Deferred；zustand 依赖不动；flux-bundle shim 归 WI11）。裁定逐项 sound：D-1 差分套件随代码退役（验收证据 WI8 版本钉死，test-local shim 违反无兼容层红线，S-15 跨后端半边 WI11 重开已注记）；D-2 kernelization 在 scope（design §3 内部实现列 + M3 阶段意图）；D-3 零 kernel-less 成立（wi12 characterization fixture 用真实 page runtime 非裸 store）。1 条非阻塞已采纳：补 ## Test Strategy 节（characterization 守卫口径）。

## Verification

- Executor: smk-exec-wi9
- pass test-runtime runId-wi9-20261225 exit=0 payload=0d909fa2b9d14eb8f19690a05d39afc463aac6273c0af8322af6c2fe7869f35a
- pass test-react runId-wi9-20261225 exit=0 payload=0d909fa2b9d14eb8f19690a05d39afc463aac6273c0af8322af6c2fe7869f35a
- pass test-data runId-wi9-20261225 exit=0 payload=0d909fa2b9d14eb8f19690a05d39afc463aac6273c0af8322af6c2fe7869f35a
- pass lint runId-wi9-20261225 exit=0 payload=0d909fa2b9d14eb8f19690a05d39afc463aac6273c0af8322af6c2fe7869f35a
- pass check runId-wi9-20261225 exit=0 payload=0d909fa2b9d14eb8f19690a05d39afc463aac6273c0af8322af6c2fe7869f35a
- payload 0d909fa2b9d14eb8f19690a05d39afc463aac6273c0af8322af6c2fe7869f35a base=d57aa590a4fef4d31d8805d415d7b6accf847834 paths=[".age-origin.json","docs/architecture/flux-runtime-module-boundaries.md","docs/architecture/state-management-kernel.md","docs/logs/2026/12-25.md","docs/plans/state-management-kernel/2026-12-24-0700-1-wi9-legacy-state-retirement-plan.md","docs/roadmaps/state-management-kernel-roadmap.md","packages/flux-runtime/src/form-store.ts","packages/flux-runtime/src/page-store.ts","packages/flux-runtime/src/scope-store-shared.ts","packages/flux-runtime/src/scope-store.ts","packages/flux-runtime/src/state-kernel/__tests__/kernel-differential.test.ts","packages/flux-runtime/src/state-kernel/__tests__/kernel-semantics.test.ts","packages/flux-runtime/src/state-kernel/__tests__/wi12-scope-subscribe-deps.test.ts","packages/flux-runtime/src/state-kernel/kernel-record-store.ts","packages/flux-runtime/src/state-kernel/kernel-scope-store.ts","packages/flux-runtime/src/state-kernel/scope-subscribe-deps.ts","packages/flux-runtime/src/surface-store.ts","scripts/baselines/deps-baseline.json"]
  > typecheck/build 键裁定（2026-12-25）：全仓 exit 1 残余仅为登记债 `apps/playground/vite.config.ts:7,8` TS5097 ×2（HEAD 既有，非本 diff；flux-runtime scoped typecheck/build exit 0 经审计复核），故不列为本计划 verify 键、以 scoped 口径披露：flux-runtime typecheck exit 0、build exit 0。

## Execution

- Executor: smk-exec-wi9
- Phase 1：`scope-store-shared.ts` 新增（registry + `createDefaultChange`/`normalizeScopeChange`），`scope-store.ts` 收敛为 re-export + `createScopeStore` 薄包装，`kernel-scope-store.ts` 改 import shared——`scope-store <-> state-kernel/kernel-scope-store` 循环解除；`createLegacyZustandScopeStore`（:104–186）及其 zustand import 删除；`kernel-differential.test.ts` 整文件删除；S-15 重写为 kernel 单后端 equals 剪枝断言（Object.is / shallowEqual 两组期望值断言保留）。
- Phase 2：新增 `state-kernel/kernel-record-store.ts`（kernel record 承载 + revision record 保证每次 commit 必 flush 的 always-notify 语义 + `getState()` 缓存对象身份稳定），`createFormStore`/`createPageStore`/`createSurfaceStore` 内部 zustand `createStore` 全部替换为 kernel 承载；导出名与签名零改动；4 个生产调用点零 diff；path/descendant/submitting 订阅注册表与 diagnostics 逻辑逐行保留。
- Phase 3：`scope-subscribe-deps.ts` 删 kernel-less 分支，收敛 kernel 单态（`resolveChangeChannel`：kernel-backed store 走原生 `__subscribeChange__` 通道；store-backed adapter/composite/localStore 投影 store 的既有 `subscribe` backplane 以 store 级 change channel 形态呈现（symbol 键幂等 attach，非订阅侧第二形态）——消费方（hook-subscriptions/node-resolution-fallback/reaction-runtime/source-registry/renderer-reaction-handle）零感知；`wi12-scope-subscribe-deps.test.ts` kernel-less 用例删除，其余 9 用例保留；`wi12-subscription-lock` 三断言原样通过（`scopeChangeHitsDependencies` 仍在 scope-subscribe-deps.ts）。`wi12-hook-fallback-subscribe-characterization` 9 用例零修改绿——bare subscribe 保守全量通知等价成立，无触发计数差异。
- Phase 4：deps-baseline 循环行移除（54→53，hand-edit + changelog 注记，`check:deps-baseline` 复跑 53=53）；knip shrink（`scope-store.ts#normalizeScopeChange` re-export 去除 + `kernel-record-store.ts#KernelRecordStore` 去导出，no new hits）；duplicates 577<578 在册零新增；owner-doc 注记 2 处（kernel design §3 表 4 行退役标注 + §6.5 差分验收工件注记；module-boundaries form-store 条目 WI9 注记）；fork 调用者清单在册（flux-react 6 文件 + nop-debugger/spreadsheet/page-designer/word-editor/flow-designer/report-designer-renderers + flux-bundle shim → 不退役，Deferred 维持）。
- 门禁：`pnpm typecheck`/`pnpm build` 残余仅登记债 `apps/playground/vite.config.ts:7,8` TS5097 ×2（HEAD 既有，非本 diff）；`pnpm lint` exit 0（修一处新增 prefer-const 后）；`pnpm check` exit 0；全仓 `pnpm test` 唯一红 `apps/playground` `crud-selection-parity` list-mode 1 例（`expected 0 to be greater than 0`，与 WI12 12-24 登记 + 12-25 复核的既有红同签名，A/B 既有归因，零新增红）；flux-runtime 1756 passed/1 skipped（177 files）、flux-react 689 passed/1 skipped、flux-renderers-data 1217 passed。

### 状态注记（prose，非 pass 行）

- 实现裁定偏离：D-3「全仓不再存在 kernel-less store」前提在 store-backed adapter/composite/localStore 投影 store 上不成立（它们本就无原生 kernel）。按「无静默放宽、实现内修复」口径，这些 store 的既有 `subscribe` backplane 以 store 级 change channel 呈现给 kernel 单态通道（幂等、非枚举、symbol 键），`subscribeScopeDeps` 模块本身无双形态分支；gate/过滤语义逐条等价（adapter 的 subscriptionGate、composite 的 parent-shadowed 过滤、localStore 的 listeners 集均在 backplane 内原样生效），`wi12-hook-fallback-subscribe-characterization` 零修改绿为 parity 证据。
- 设计 §3「fieldStates 按 path 的 local/computed per path」落为沿 form-store-owned LocalCell 先例的 kernel record 区承载（per-path 订阅语义由既有 pathListeners/descendantPathListeners 注册表保持，identity 语义是 form-runtime gate 与 owned-store 组合的契约面）；WI10 owner-doc 收口时可复核该行的表述精度。

## Closure

- dispatch audit #audit-wi9-20261224-1-6c2f8b40 to smk-audit-wi9
- accepted #audit-wi9-20261224-1-6c2f8b40: 独立闭包审计通过（独立复跑：runtime 1756/1skip、react 689/1skip、data 1217、lint exit 0、check exit 0 含 deps 53=53 与 duplicates/knip；retirement 残留 grep 全零、zustand 依赖不变；四 store 导出名/签名字节不变、4 生产调用点零 diff、wi12 characterization/lock 零修改；kernel-record-store 设计审查 sound（always-notify per commit + 快照身份稳定 + 同步 commit-gated）；S-15 kernel-only 重写保留 WI11 注记 + WI8 验收指针；D-3 前提修正判定为诚实等价而非隐藏兼容层（单形态 channel、语义 backplane 原样）；基线/owner-doc 注记准确；record-note 无需新增 note。1 条非阻塞：scope-kernel-extensions.ts:40 过时注释归 WI10 sweep） payload=0d909fa2b9d14eb8f19690a05d39afc463aac6273c0af8322af6c2fe7869f35a ownership=whole-files

## Deferred But Adjudicated

### useSyncExternalStoreWithSelector fork 退役

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: roadmap WI9 口径为「fork **确认无调用者后**退役」——实测调用者非零（flux-react 内部 5 文件 + nop-debugger/spreadsheet/word-editor/flow-designer/report-designer-renderers + flux-bundle shim，Current Baseline 清单），前提不成立，本 WI 记录证据并拒绝退役。
- Successor Required: `yes`——重开事件：WI11 signal 切换（消费方订阅面迁 `watch` 契约）或 WI10 收口时对调用者清单做迁移裁决；届时 fork 删除 + `flux-bundle/src/use-sync-external-store-shim.ts` 同步裁决。

### S-15 跨后端真形态（signal equals 差分）

- Classification: `watch-only residual`
- Why Not Blocking Closure: 阶段 A 无 signal 后端（WI1 冻结时已收窄），本 WI 后 S-15 保持 kernel 单后端 equals 剪枝断言；跨后端断言的宿主是 WI11。
- Successor Required: `yes`——重开事件：WI11 启动（gate 已批，按 deps 在 WI10 后）。
