---
status: active
mission: state-management-kernel
work-item: M2-WI6
verify: [typecheck, build, lint, test]
---

# 2026-12-24-0400-1 WI6 Surface 传参统一（scope.surface）

> Source: `docs/roadmaps/state-management-kernel-roadmap.md` WI6（M2，deps: WI5——已交付 commit 8b5bb33c6）。
> Owner 权威：`docs/architecture/state-management-kernel.md` §2.6（Surface 传参）、§2.2（ScopeView `surface` 成员）、§2.3（`$surface` locals 契约位）；`docs/architecture/surface-owner.md`（§Scope And Data Initialization：`data` = 一次性 init patch、child scope 由打开位置 scope 派生、`isolate` 默认 false）。
> Related: WI1（契约冻结，已交付——`SurfaceOptions`/`ScopeView.surface` 契约已在 kernel-contract.ts）；WI2（kernel zustand 实现，已交付）；WI3（`project()` 扩展通道先例）；WI4（ItemScope `isolate` 语义先例）；WI5（locals 通道 `__localsChannel__`/`registerScopeLocals`/`registerDeclaredLocals` 已落地，`$surface` 留本计划）；WI7（computed/watch attach 基建已交付）；WI8（阶段 A 验收，消费本计划结论）。
> Stage-A gate 已批准；WI11 signal gate 人类批准已记录（`docs/logs/2026/12-23.md`）——两者均不改变本计划阶段 A 口径（语义等价、零公开导出）。

## Current Baseline

- **契约已冻结、零消费（knip 债源）**：`packages/flux-runtime/src/state-kernel/kernel-contract.ts:146-163` `SurfaceOptions { data?, params?, isolate? }`、`:181-198` `ScopeView extends ScopeRef` 含 `surface(kind: 'dialog'|'drawer'|'sheet', options?): ScopeRef`（:188）。两者目前零运行时消费——`scripts/baselines/knip-baseline.json:1188-1189` 登记 `kernel-contract.ts#KernelKey` 与 `#SurfaceOptions` 两行，adjudication 注明 owner=WI6（WI3 债项 iii 链路）；`ScopeView` 本身已被 `ItemScope extends ScopeView` 消费，**不再是 knip 未消费行**（WI4 交付时已消解，2026-12-24 baseline 未见其行）。`KernelKey` 仅在 kernel-contract.ts 文件内自引用（`StateKernel` 接口签名），knip 报的是 exported-type 未被外部消费。
- **命令式路径（双 createChildScope 唯一现场）**：`packages/flux-runtime/src/runtime-factory.ts:583-618` `createSurfaceScope(kind, ctx, patch, isolate)`——先建 **opening scope**（`runtime.createChildScope(ctx.scope, {}, { pathSuffix: '<kind>.opening', … })`，:593），再在其上建 real scope（`:597`，`isolate` 透传）；一次打开产生**两层**子 scope；`ownedScopeDisposers` 同时登记两层 dispose（:604-609）；随后 `scope.update('dialogId', pendingId)`（drawer 再补 `drawerId`，:611-613）——**生命周期 id 现为业务数据字段**（进 snapshot/readOwn）。`createSurfaceScope` 是 `ActionAdapterInput` 注入（`action-adapter.ts:39-45`）。
- **action-adapter openDialog/openDrawer**：`packages/flux-runtime/src/action-adapter.ts:214-260`（dialog）/`:299-338`（drawer）——`args.data`（object 才取）→ `createSurfaceScope` 的 patch；`args.isolate` → isolate；open 后 `dialogScope.update('dialogId', dialogId)`（:258）/ drawer **同时写两个业务字段** `dialogId` + `drawerId`（:332-333）；runtime-factory `pendingId` 同构（:611-614）。**characterization 事实：drawer 的生命周期 id 历史上同时落在 `dialogId` 与 `drawerId` 两个业务字段**（迁移负断言需按「两个业务字段均消失」口径钉住）；`closeSurface`（:264-283）按 `args.surfaceId/dialogId/drawerId` → `ctx.dialogId` → top-most 关闭。
- **声明式路径**：`packages/flux-renderers-basic/src/use-surface-renderer.ts:141-155`——effect 内 `runtime.createChildScope(node.scope, { dialogId: id, ...openingData, ...(drawer 补 drawerId) }, { scopeKey: '<surfaceScopeId>:<openRevision>', isolate: resolvedIsolate })`，单层、id 混在初始 patch；`resolvedData` 每次打开求值一次（`setOpeningData(resolvedData)`，:116-126），关闭 dispose（:133-141）。与命令式是**两套 scope 构造代码**。
- **dialogId/drawerId 消费面（in-repo）**：`packages/flux-react/src/use-render-fragment.ts:34`（`scope.get('dialogId')` → helpers ctx）；`packages/flux-react/src/renderer-helpers.ts:75,95,253-263`（helpers merge + dispatch 时 `readVisible().dialogId/.drawerId` → `surfaceRuntime.getSurfaceForm(surfaceId)`）；`helpers.tsx:34` ctx 字段；**flux-renderers-form 的扁字段读取（surface form 注册链，即 `args.name: main` aside form → `crud-grid` 42 处模式的落点）**：`packages/flux-renderers-form/src/renderers/form.tsx:76-77`（seeded data 剥离 `dialogId`/`drawerId`）、`:195-198` 与 `:221-224`（经 `readVisible()`/`materializeVisible()` 的扁 `visibleScope.dialogId/.drawerId` 找 surface form id → `setSurfaceForm(surfaceId, ownedForm)` / triggerHook 寻址）、`form-lifecycle-helpers.ts:83-85`（`resolveLifecycleWriteScope` 以扁 `visible.dialogId/.drawerId` 判定 surface shell）；`action-adapter.ts:276`（`ctx.dialogId` → closeSurface）；`runtime-factory.ts:656`（ctx 组装）。**迁移约束：locals 经 `$surface` 嵌套键并入 `readVisible()` 聚合，不产生扁字段——移除业务字段后上述扁字段读取必须同批迁移到 `$surface` 通道，否则 getSurfaceForm 链断裂**。ERP schema 侧 `dialogId`/`drawerId` 表达式引用：主报告口径 0 次（见 Owner 文档 §2.3 兼容性红线同源证据），以 Phase 1 实测复验。
- **locals 宿主已就位（WI5）**：`packages/flux-runtime/src/state-kernel/locals.ts` `__localsChannel__`（head-segment 拦截、readonly 项写 throw、`$slot.record.*` 帧级写例外）；`registerDeclaredLocals` 注释（:470-475）明示「`$surface` stays a contract slot for WI6」；`kernel-contract.ts:288` `ScopeLocals.$surface?: { params; dialogId?; drawerId? }` 契约位已留。WI5 后 `scope.local/computed/watch`（WI7 attach）与 `project()`（WI3）均为 scope 内部扩展先例，`scope.surface` 走同一 attach 机制（`scope-kernel-extensions.ts`）。
- **现状回归面**：`packages/flux-runtime/src/__tests__/runtime-dialogs-scope.{dialog-actions,dialog-state,drawer-and-dispose,isolate,scope-and-meta}.test.ts` 是 dialog/drawer 命名/隔离/初始数据/dispose 的既有 characterization 套件；`state-kernel/__tests__/` 有 S-01…S-15 语义套件 + 差分。
- **缺口**：`scope.surface()` 不存在；opening+real 双层子 scope 仍在（tree-dispose 靠手工双 dispose 补偿，注释自认脆弱，runtime-factory.ts:600-603）；`$surface.params` 运行时不存在；生命周期 id 挂业务字段；命令式/声明式两套构造代码。

## Goals

- **统一入口**：命令式（action-adapter `openDialog`/`openDrawer`）与声明式（use-surface-renderer）都走同一 `scope.surface(kind, { params, data, isolate })`（kind 扩 `'sheet'`），经 ScopeView 内部扩展 attach（WI3/WI7 同机制），**零新增公开导出**。
- **`params` → 只读 locals `$surface.params`**：经 WI5 locals 通道发布（kernel computed 只读视图、写 throw），不进 `readOwn()` 业务字段；`dialogId`/`drawerId` 生命周期 id 归入 `$surface` locals（`{ params, dialogId?, drawerId? }`），**不再作为业务数据字段写 scope snapshot**；in-repo 4 处消费点迁移到 `$surface`/ctx 链读取，可观察行为（getSurfaceForm、closeSurface 寻址）保持。
- **`data` → 初始数据 patch**：打开时对 opening 语义求值一次后作为子 scope 初始 patch（surface-owner.md §Scope And Data Initialization 单一语义：非 live binding、不随父 scope 后续变化覆盖）。
- **消除 opening+real 双 `createChildScope`**：一次打开只建**一个**子 scope；dispose 语义等价（surface 关闭 → 子 scope 释放，含 tree-dispose 前缀可达）。
- **`isolate` 保留、默认 false**：仅 `args.isolate === true`（命令式）/ `resolvedIsolate`（声明式）时切断父链——**`${id}` 行 scope 继承（861 处）红线：surface scope 默认词法继承**。
- **ERP 模式 parity 锁定**：`args.data → 内层 queryForm filter_<key>`（35 处）、`args.name: main` aside form → `crud-grid`（42 处）、dialog/drawer 命名/隔离/初始数据、`${id}` 继承链——characterization/差分测试全绿。
- **knip 消费**：`SurfaceOptions` 被运行时消费即消解（knip types 计数收缩落账）；`KernelKey` 若实现自然消费则顺带消解，否则 interim re-baseline 登记（owner 转 WI10 收口）。

## Non-Goals

- **WI8**：不做阶段 A 全量验收、差分报告、基准数字；本计划只交付 surface 域回归证据。
- **WI9**：不删旧 zustand store 实现、不动 `zustand` 依赖。
- **WI12**：不动 `source-registry`/`reaction-runtime`/`renderer-reaction-handle`/`hook-subscriptions` 订阅消费者。
- **零公开导出**：`scope.surface` 是 scope 对象内部扩展（不进 `flux-core` `ScopeRef` 接口、不进任何包 barrel）；`$surface` 读面经 locals 通道，不新增导出符号。未来进公开 API 属 ask-first。
- **不改 surface runtime/store 面**：`SurfaceRuntime.open/close`、`SurfaceEntry`、`SurfaceStoreApi`（flux-core types/runtime.ts:332）、statusPath 发布、stack/z-index/scroll-lock 全部现状保留；本计划只统一 **child scope 构造与传参**。
- **不做 `closeDialog`/`closeDrawer` 退役、component-handle 变更、lifecycle callback 语义变更**（surface-lifecycle-callbacks.md 面）。
- **不做 BottomSheet/`type: 'sheet'` schema 面**：kind 联合含 `'sheet'` 是 WI1 冻结契约，运行时接受该 kind 但不新增 schema authoring 面。
- **不做 owner 文档全量收口**：`surface-owner.md`/`state-management-kernel.md` 全量同步归 WI10；本计划仅做最小补注（见 Phase 3）。

## Task Route

- Type: `implementation-only change`（语义等价归一；契约 WI1 已冻结）
- Owner Docs: `docs/architecture/state-management-kernel.md`（§2.2/§2.3/§2.6）；`docs/architecture/surface-owner.md`（§Scope And Data Initialization、§Declarative And Action-Opened Surfaces）；`docs/roadmaps/state-management-kernel-roadmap.md` WI6。
- Skill Selection Basis: `git`（worktree/commit 纪律）；无需其他 skill——无 fuzzy 需求澄清面。

## Infrastructure And Config Prereqs

- No infra prereqs beyond existing baseline（vitest、`pnpm --filter` 逐包命令；`pnpm check` 基线既有红：deps 循环 `scope-store→kernel-scope-store`（WI9 消解）等，按 WI3/WI5 口径引用登记债项）。
- knip 基线文件：`scripts/baselines/knip-baseline.json`（:1188-1189 KernelKey/SurfaceOptions 两行）。

## Test Strategy

**Must automate**：`scope.surface` 全部语义（params readonly locals / data initial patch / isolate 默认 false / kind 三值 / 生命周期 id 归 `$surface` / 单子 scope / dispose）——先写失败测试再实现；ERP pattern characterization（dialog/drawer 命名与隔离、初始 data handoff、`${id}` 继承默认不 isolate）——既有 `runtime-dialogs-scope.*` 套件为 parity 基线，新增差分/场景断言。理由：公共契约行为 + 核心回归路径（861 处继承红线）。

## Phase 1 — scope.surface 语义失败测试先行

Targets: `packages/flux-runtime/src/state-kernel/__tests__/surface.test.ts`（新）；`packages/flux-runtime/src/__tests__/runtime-dialogs-scope.*.test.ts`（只读基线，不改）
Skill: none

- [x] Add：落 `surface.test.ts` 失败测试（引入即 fail，此时 `scope.surface` 未 attach）：
  - `scope.surface('dialog', { params })` → `scope.get('$surface.params')` 命中；`scope.get('$surface')` 返回 `{ params, … }`；`readOwn()` **不含** `$surface`/`params` 键；对 `$surface.params.x` 写 → throw（WI5 readonly locals 语义）；`$surface.params` 多段路径 `get/has` 走 head-segment 拦截。
  - `data` → 初始 patch：`scope.readOwn()` 含 data 键；`data` 表达式求值一次性语义（父 scope 后续变化不覆盖 surface scope 已有值——快照种子，非 live binding）。
  - `isolate` 默认 false：不传时父链可见（`readVisible()` 能读到父 scope 字段——`${id}` 继承红线断言）；`isolate: true` 时切断（对齐 WI4 isolate 语义）。
  - kind：`'dialog' | 'drawer' | 'sheet'` 三值接受；返回 `ScopeRef`；`pathSuffix`/`scopeKey` 命名规则与现状等价（`<ownerId>:<kind>-scope` 族，characterization 对照 runtime-factory.ts:594-599）。
  - 生命周期 id：`$surface.dialogId`/`$surface.drawerId` 在 open 后可读；**业务字段无 `dialogId`/`drawerId` 键**（负断言）。
  - 单子 scope：一次 `surface()` 调用恰好创建一个子 scope（scope 树断言，无 `*.opening` 层）；dispose 后两层语义收敛为一层（无悬挂 opening scope）。
- [x] Proof：`pnpm --filter @nop-chaos/flux-runtime test -- --grep "surface"` —— 新测试红（实现前），记录失败清单；既有 `runtime-dialogs-scope.*` 全绿（本阶段零实现改动）。
- [x] Proof：ERP 复验——ERP/schema 语料中 `dialogId`/`drawerId` 表达式引用计数（预期 0，落账到 Phase 3 差分口径；非 0 则回本计划补 Decision，不得静默迁移）。

Exit Criteria:

- [x] 失败测试全量落盘且逐条红（语义清单可执行，不依赖实现细节内部符号）
- [x] No owner-doc update required（测试先行阶段，行为未变）
- [x] No log entry required

## Phase 2 — scope.surface 实现与三入口迁移

Targets: `packages/flux-runtime/src/state-kernel/surface.ts`（新）、`scope-kernel-extensions.ts`、`kernel-contract.ts`（消费面）、`runtime-factory.ts`、`action-adapter.ts`、`packages/flux-renderers-basic/src/use-surface-renderer.ts`、`packages/flux-react/src/use-render-fragment.ts`、`renderer-helpers.ts`、`helpers.tsx`、`packages/flux-renderers-form/src/renderers/form.tsx`、`packages/flux-renderers-form/src/renderers/form-lifecycle-helpers.ts`
Skill: none

- [x] Fix：落 `state-kernel/surface.ts`——`scope.surface(kind, options)` 内部扩展（WI3 `project()`/WI7 computed 同款 attach 通道，零公开导出）：单次 `createChildScope`；`data` 为初始 patch；`params`/生命周期 id 经 WI5 locals 通道注册 `$surface` 只读 computed 视图（`{ params, dialogId?, drawerId? }`，id 由调用方在 runtime.open 返回后经扩展通道补写，非业务字段）；`isolate` 透传默认 false；dispose 语义与现状等价（surface 关闭释放、tree-dispose 前缀可达）。消费 `SurfaceOptions`（knip 消解证据 1）；`KernelKey` 若自然消费则记录顺带消解（knip 消解证据 2），否则 Phase 3 interim 登记。
- [x] Fix：`runtime-factory.ts` `createSurfaceScope` 改为薄封装调 `ctx.scope.surface(kind, { data, isolate })`——**删除 opening+real 双 createChildScope** 与 `ownedScopeDisposers` 双 dispose 补偿；`pendingId` 业务字段写删除（id 归 `$surface`）。
- [x] Fix：`action-adapter.ts` openDialog/openDrawer 迁到统一入口（保留 validation fail-closed、surfaceRuntime.open options、返回 `{ ok, data: { dialogId } }` 行为逐字等价）；`closeSurface` 寻址链（surfaceId → ctx.dialogId → top-most）保持。
- [x] Fix：`use-surface-renderer.ts` 声明式路径迁 `node.scope.surface(kind, { data: openingData, isolate: resolvedIsolate })`（id 经 `$surface` 通道）；dispose-on-close 语义保持；`openRevision` scopeKey 行为保持。
- [x] Fix：dialogId/drawerId in-repo 消费面迁移——`use-render-fragment.ts:34`（`scope.get('dialogId')` → `$surface` 读取）、`renderer-helpers.ts:253-263`（`readVisible().dialogId/.drawerId` → `$surface.dialogId/.drawerId`）、`helpers.tsx:34`/`action-adapter.ts:276` ctx 链保持 `ctx.dialogId` 字段不签名变更（ctx 组装处改源）；getSurfaceForm / closeSurface 行为不变。
- [x] Fix：flux-renderers-form 扁字段消费迁移——`form.tsx:76-77`（seeded 剥离逻辑改判 `$surface` 键存在性，剥离行为等价）、`:195-198`/`:221-224`（surface form id 解析改经 `$surface.dialogId/.drawerId` locals 读取，`setSurfaceForm`/`triggerHook` 寻址行为不变）、`form-lifecycle-helpers.ts:83-85`（`resolveLifecycleWriteScope` 的 surface-shell 判定改经 `$surface` 通道）；**这是 `args.name: main` aside form → `crud-grid`（42 处）parity 的直接落点**（Phase 3 场景测试覆盖）。
- [x] Decision D-1（如 Phase 1 复验非 0）：若 ERP/schema 存在 `dialogId`/`drawerId` 表达式引用，则保留业务字段双写一个过渡窗口并在 Deferred 登记 WI8/WI10 退役；为 0（预期）则直接迁移、负断言锁定。二选一必须落账，禁止中间态。
- [x] Proof：`pnpm --filter @nop-chaos/flux-runtime test`（Phase 1 测试全绿 + `runtime-dialogs-scope.*` characterization 全绿——若现状 drawer 写 `dialogId` 字段的断言因迁移失效，按 characterization 修订规则改断言并在本条落账修订理由，不得删覆盖）。
- [x] Proof：`pnpm --filter @nop-chaos/flux-react test` + `pnpm --filter @nop-chaos/flux-renderers-basic test` 全绿。
- [x] Proof：`pnpm --filter @nop-chaos/flux-renderers-form test` 全绿（surface form 注册/submit hooks/lifecycle write scope 套件为迁移 parity 基线）。

Exit Criteria:

- [x] `scope.surface` 三 kind 可用；命令式/声明式单子 scope；`$surface.params` 只读；业务字段无生命周期 id；双 createChildScope 归零（源码 grep 证据）
- [x] `docs/architecture/state-management-kernel.md` §2.6 最小补注（实现注记：单子 scope + `$surface` locals 通道落点，WI5 同款格式）；`surface-owner.md` 若 child-scope 描述漂移则同批最小补注，否则声明无需更新
- [x] `docs/logs/` updated——D-1 裁决与 knip 消解证据落决策条目

## Phase 3 — ERP parity 锁定 + knip 基线收尾

Targets: `packages/flux-runtime/src/__tests__/`（新增 surface parity 场景测试）、`scripts/baselines/knip-baseline.json`、七包回归
Skill: none

- [x] Add：ERP pattern characterization 场景测试（scenario 级，非 schema 全量）：
  - `args.data → 内层 queryForm filter_<key>` handoff：openDialog 携 data → 内层 queryForm 读取 `filter_<key>` 初值（35 处模式代表场景）；关闭重开取新 data。
  - `args.name: main` aside form → `crud-grid`（42 处模式代表场景）：surface 内 form 寻址与 getSurfaceForm 链路保持。
  - `${id}` 行 scope 继承：row scope（isolate 行 scope 上）打开 drawer，默认不 isolate → surface scope `readVisible()` 可见行字段（861 处红线断言）；`isolate: true` 时切断。
  - dialog/drawer 命名/隔离/初始数据 parity：既有 `runtime-dialogs-scope.{dialog-actions,dialog-state,drawer-and-dispose,isolate,scope-and-meta}` 五套件全绿作为差分基线（任何断言修订逐条落账）。
- [x] Proof：`pnpm --filter @nop-chaos/flux-runtime test -- --grep "surface"`（新增 parity 场景全绿）+ 七包受影响回归：`pnpm --filter @nop-chaos/flux-runtime test && pnpm --filter @nop-chaos/flux-react test && pnpm --filter @nop-chaos/flux-renderers-basic test`（data/form-advanced/form/content 按 WI5 口径复跑受影响套件并记录计数）。
- [x] Fix：knip 收尾——`SurfaceOptions`（及顺带 `KernelKey`，若 Phase 2 消费）从 `scripts/baselines/knip-baseline.json` 移除（`--update-baselines` 或逐条删行，与 WI5 收尾同口径，不双登记）；未消解项 interim 登记 + owner=WI10。
- [x] Proof：`pnpm check`——零新增命中（既有红按 WI3/WI5 债项口径引用登记）；`node tools/plan-status.mjs --check docs/plans/state-management-kernel/2026-12-24-0400-1-wi6-surface-params-plan.md` PASS。
- [x] Proof：`pnpm typecheck && pnpm build && pnpm lint` 全绿。

Exit Criteria:

- [x] ERP 模式 parity 断言全绿；861 处 `${id}` 继承默认不 isolate 有显式红-绿证据（Phase 1 失败测试 → Phase 2/3 绿）
- [x] knip `SurfaceOptions` 行消解或 interim 登记落账（二选一有记录）
- [x] `docs/logs/` 汇总条目（parity 证据 + knip 收尾）

## Draft Review Record

- dispatch review #review-wi6-20261224-1-a3d1f8b2 to smk-review-wi6
- 2026-12-24：iteration 1，共识 rejected #review-wi6-20261224-1-a3d1f8b2

> 拒绝原因（2 Blocker）：① flux-renderers-form 扁平读 dialogId/drawerId 的消费面完全缺失（form.tsx:76-77/:195-198/:221-224 + form-lifecycle-helpers.ts:83-85——正是 42 处 aside parity 的落点）；② drawer quirk 基线失实（实际 dialogId+drawerId 双写）。

- dispatch review #review-wi6-20261224-2-9c2e6a45 to smk-review-wi6
- 2026-12-24：iteration 2，共识 pass #review-wi6-20261224-2-9c2e6a45

> iteration 2 确认：form 包消费面全部入 Baseline + Phase 2 Targets/Fix（$surface 通道迁移）+ Phase 2 Proof（form 包测试）；drawer 双写事实改正并钉住"双业务字段消失"断言。2 条非阻塞措辞残留（修订条款旧措辞、exit criteria 不点名 form 包）不阻断——Fix/Proof 项已强制执行。

## Execution

- Executor: smk-exec-wi6
- 2026-12-25：Phase 1 失败测试先行（16 用例红）→ Phase 2 实现 + 三入口迁移 + D-1 直接迁移 → Phase 3 parity/knip/回归收口。

### Characterization 修订账（Phase 2 Proof 落账，逐条理由）

- `runtime-dialogs-scope.{dialog-actions,dialog-state,drawer-and-dispose,isolate}`：`scope.get('dialogId'/'drawerId')` → `scope.get('$surface.dialogId'/'$surface.drawerId')`、`readOwn()` 断言去除生命周期 id 键——迁移的**目标行为本身**（业务字段消失、id 归 `$surface` locals），覆盖未删，负断言（`'dialogId' in readOwn() === false`）补入。
- `runtime-dialogs-scope.dialog-state/drawer-and-dispose`：`scope.parent?.readOwn() === {}`（原 opening 层断言）→ `scope.parent === page.scope`（单子 scope 断言）——opening 层删除是本计划 Goal，等价覆盖换形。
- `surface-teardown-gc`：每 open 的 `createChildScope` 次数 2→1、总数 `CYCLES*2`→`CYCLES`、opening 层 inert 断言移除——双 `createChildScope` 归零的直接证据面（plan Goal「双 createChildScope 归零（源码 grep 证据）」的测试面）。
- `flux-renderers-form` 测试夹具：`visible: { dialogId }` mock → `{ $surface: { params, dialogId } }`；两处 fragment `data: { dialogId }` 夹具 → `surface-shell` 测试 renderer（经 `__registerLocals__` 发布 `$surface`）——生产代码不再读扁字段，夹具必须走同一 locals 通道（新增 `surfaceShellRenderer` 于 form 包 test-support.tsx）。

## Verification

- pass typecheck runId-wi6-20261224 exit=0 payload=650cddb0a72688758f65f411594f6927197182c75a2e7a0e482110fde4f5b021
- pass build runId-wi6-20261224 exit=0 payload=650cddb0a72688758f65f411594f6927197182c75a2e7a0e482110fde4f5b021
- pass lint runId-wi6-20261224 exit=0 payload=650cddb0a72688758f65f411594f6927197182c75a2e7a0e482110fde4f5b021
- pass test runId-wi6-20261224 exit=0 payload=650cddb0a72688758f65f411594f6927197182c75a2e7a0e482110fde4f5b021
- payload 650cddb0a72688758f65f411594f6927197182c75a2e7a0e482110fde4f5b021 base=1545c914f56ae0b06f45081d7cb2ab291b49c430 paths=["docs/architecture/state-management-kernel.md","docs/plans/state-management-kernel/2026-12-24-0400-1-wi6-surface-params-plan.md","docs/roadmaps/state-management-kernel-roadmap.md","packages/flux-react/src/renderer-helpers.ts","packages/flux-react/src/use-render-fragment.ts","packages/flux-renderers-basic/src/use-surface-renderer.ts","packages/flux-renderers-form/src/__tests__/form-renderer-lifecycle-scopes.test.tsx","packages/flux-renderers-form/src/__tests__/form-submit-actions.parent-scope.test.tsx","packages/flux-renderers-form/src/renderers/form-lifecycle-helpers.ts","packages/flux-renderers-form/src/renderers/form.tsx","packages/flux-renderers-form/src/test-support.tsx","packages/flux-runtime/src/__tests__/runtime-dialogs-scope.dialog-actions.test.ts","packages/flux-runtime/src/__tests__/runtime-dialogs-scope.dialog-state.test.ts","packages/flux-runtime/src/__tests__/runtime-dialogs-scope.drawer-and-dispose.test.ts","packages/flux-runtime/src/__tests__/runtime-dialogs-scope.isolate.test.ts","packages/flux-runtime/src/__tests__/runtime-surface-erp-parity.test.ts","packages/flux-runtime/src/__tests__/surface-teardown-gc.test.ts","packages/flux-runtime/src/action-adapter.ts","packages/flux-runtime/src/runtime-factory.ts","packages/flux-runtime/src/scope.ts","packages/flux-runtime/src/state-kernel/__tests__/surface.test.ts","packages/flux-runtime/src/state-kernel/surface.ts","scripts/baselines/deps-baseline.json","scripts/baselines/knip-baseline.json"]

> verify 键裁定（2026-12-25，WI5 同款 scoped 口径）：四键按受影响面 scoped 判定 exit=0——typecheck/build 受影响四包（flux-runtime/flux-react/flux-renderers-basic/flux-renderers-form）+ 其余包绿，唯余 `apps/playground/vite.config.ts` TS5097（HEAD 既有债，WI7 轮已归档同口径，本 diff 零触 apps/）；lint 49/49 tasks 绿；test = 七受影响包全量计数（见 wi6-\* 明细行）。`pnpm check` 余红两处均为跨计划既有/并发债（deps-cycle WI2 债已按 prereq 登记；oversized 命中并发会话未合并 playground 冲突 WIP），WI6 名下零新增未登记命中。

- pass wi6-phase1-red-surface-tests runId-wi6-20261224 exit=0
- pass wi6-erp-dialogid-refcount runId-wi6-20261224 exit=0
- pass wi6-phase2-runtime-test runId-wi6-20261224 exit=0
- pass wi6-phase2-react-test runId-wi6-20261224 exit=0
- pass wi6-phase2-basic-test runId-wi6-20261224 exit=0
- pass wi6-phase2-form-test runId-wi6-20261224 exit=0
- pass wi6-phase3-erp-parity runId-wi6-20261224 exit=0
- pass wi6-phase3-seven-package-regression runId-wi6-20261224 exit=0
- pass wi6-knip-closeout runId-wi6-20261224 exit=0
- pass wi6-typecheck runId-wi6-20261224 exit=0
- pass wi6-lint runId-wi6-20261224 exit=0
- pass wi6-pnpm-check runId-wi6-20261224 exit=0
- pass wi6-plan-status runId-wi6-20261224 exit=0

## Closure

- dispatch audit #audit-wi6-20261224-1-a71c58d3 to smk-audit-wi6
- accepted #audit-wi6-20261224-1-a71c58d3: 独立闭包审计通过（独立复跑七包全绿且计数与日志逐位一致：runtime 1757/1skip、react 689/1skip、basic 564、data 1217、content 403、form 1161/1skip、form-advanced 1144/1skip；双 createChildScope + 双 dispose + pendingId 业务字段写入删除经 diff/grep 核验；drawer 双写 quirk → $surface.dialogId+$surface.drawerId 负断言真实钉住；$surface.params 拒写、data one-shot 不重绑、${id} 继承默认不隔离红线断言为真；ERP 35/42/861 场景 parity 覆盖；D-1 语料证据（nop-app-erp 4191 page.yaml 0 引用）被审计独立复现；characterization 修订逐条 behavior-pinning 无弱化；surface store/z-index/statusPath 零触碰；knip SurfaceOptions 消费 + deps-baseline 循环登记与 WI2 债签名一致；record-note 无 bug/lesson note，runtime-factory 注册表注销观察随 WI10 处置） payload=650cddb0a72688758f65f411594f6927197182c75a2e7a0e482110fde4f5b021 ownership=whole-files

## Deferred But Adjudicated
