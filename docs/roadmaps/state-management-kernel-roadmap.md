---
audit-rounds: 0
---

# 状态管理内核重构 Roadmap（State Management Kernel Roadmap）

> 目标：把 Flux 的散乱状态管理（12 类作用域 + 7 种 scope 包装 + 6 种订阅机制 + 5 套临时变量 + 4 套行/项 scope + 无统一 computed + 无统一 locals）重构为 **一个最小状态内核（StateKernel）+ 三概念 ScopeView（Scope / ProjectedScope / ItemScope）+ Locals + Computed**；在**行为不变**的前提下先落语义等价的 zustand 实现（阶段 A），之后可只换内核实现（signal，阶段 B，需过 gate）。
> 设计权威：`docs/architecture/state-management-kernel.md`（本文档的每个 WI 都以其为准）。
> 依据（非 owner）：`docs/analysis/2026-12-23-state-store-usage-inventory-and-redesign-analysis.md`（全量盘点 + ERP 实测）、`docs/analysis/2026-12-23-state-store-usage-inventory-and-redesign-evidence.md`（证据附录）、`docs/analysis/2026-12-23-state-store-abstraction-analysis.md`、`docs/analysis/2026-12-23-zustand-baseline-optimization-analysis.md`
> 用户口径（2026-12-23）：项目未实际使用；**旧 state 管理（zustand 系）最终退役、只保留信号实现，不做兼容**——阶段 A 重构为语义等价 zustand 实现（旧 `create*Store` 同交付删除），阶段 B 只换 kernel 实现，调用方零改动；不保留兼容层/开关/fallback。
> 计划命名空间：`docs/plans/state-management-kernel/`；一个 WI 对应一份 2–6 个 phase 的执行计划。
> **启动 gate**：阶段 A（WI1–WI10、WI12–WI13）以人类确认「批准启动」为 gate（T4-4 未越线不阻塞阶段 A——阶段 A 本身是语义等价重构 + 索引优化，不是 signal 切换）；阶段 B（WI11）沿用 T4-4 越线判据或人工裁决。未获 gate 前不勾选、不派 plan；仅设计文档入仓。

## Work Item Status

### M1 — 契约冻结

- [x] WI1 冻结内核契约与类型（Owner: `docs/architecture/state-management-kernel.md`; scope: 定义 `StateKernel`/`ScopeView`（`Scope`/`ProjectedScope`/`ItemScope`）/`Locals`/`Computed`/`LocalCell` 的最小契约与语义规范（§2.1–§2.6），落为 `flux-core` 类型（`types/state-kernel.ts` 草案）或 `flux-runtime` 内部契约；**只定义类型与验收测试清单，不改实现**；审查确认 6 条规范语义可被 zustand 与 signal 实现同时满足；产出「行为等价差分测试」清单; Deliverable: 契约类型草案 + 语义规范 + 差分测试清单; deps: 无）

### M2 — 内核与作用域（阶段 A：语义等价 zustand 实现）

- [x] WI2 内核适配层（zustand 实现）（Owner: `docs/architecture/state-management-kernel.md`; scope: 新增 `packages/flux-runtime/src/state-kernel/`（或 `kernel/`）实现 `StateKernel` 的 zustand 版：`get/set/batch/subscribeDeps/watch/computed` 与 **`local`/`LocalCell`**（`scope.local(initial)`）；`ScopeStore` 换 kernel 实现（保留 4 方法签名）；`scope.update/merge/replace` 走 kernel；**先落失败测试**：语义套件 15 用例（glitch-free/等值剪枝/动态依赖/batch/dispose/cycle/untracked/自定义 equals）+ 差分（同操作序列旧新 `resolveNodeProps` 一致）; Deliverable: kernel 模块（含 `local`/`computed`）+ 语义套件 + 差分; deps: WI1）
- [x] WI3 ScopeView 归一（Scope / ProjectedScope / ReadonlyBinding）（Owner: `docs/architecture/state-management-kernel.md`; scope: 把 `createProjectedScopeStore`/`createProjectedOwnerScope`/`createProjectedInlineForm`/`createReadonlyScopeBinding`/`createDraftScopeStore` 合并为 1 个参数化 `ProjectedScope` 实现 + 1 个 readonly 变体；改造 `object-field`/`variant-field`/`condition-builder`/`array-field`/`combo`/`input-table`/`form-owned`（`createOwnedFormStore` → kernel 的 `scope.local` 视图，保留 `ownerId::path` 语义）；**不新增公开导出**; Deliverable: 合并实现 + 各容器回归（form-advanced / data / form 包测试全绿）; deps: WI2）
- [x] WI4 ItemScope 统一（`createItemScope`）（Owner: `docs/architecture/state-management-kernel.md`, `docs/architecture/table-row-identity-and-scope-performance.md`; scope: 统一 `createItemScope(ownerScope, {collectionPath, itemKey, index, record, isolated?, locals?})`：table 行（isolate + rowKey 缓存 + changed-roots merge）为标准实现；list/cards 接入（可缓存）；loop/recurse/tabs 保持 `$slot` fragment 形态（仅统一 `locals` 结构）；combo/array/input-table/object/variant 保持 projected（**不建 store**）；保留 `$slot.{record,index}` 契约与 ERP 实测的隐式裸字段名; Deliverable: `createItemScope` 实现 + 全容器回归（table/list/cards/loop/combo/array/input-table/tabs）; deps: WI3）
- [x] WI5 Locals 注入模型（5 套临时变量归一）（Owner: `docs/architecture/state-management-kernel.md`; scope: `$slot`/`$form`/`$crud`/`$page`/`$picker`/`$surface.params` → 只读 `locals`（**用 WI2 的 kernel computed 实现**）；`$_crud.*`/`$_picker.*` 等可变本地状态 → `scope.local`（LocalCell，**保留既有 schema 路径名** `$_picker.selection` / `$_crud.<id>.*`）；`$slot` 从行 payload 移出（`readOwn()` 只含业务字段，`get('$slot')` 仍返回 `{record,index}`）；`injectedLocals` 作为"renderer 提供给子树的 locals 声明"；保留 loop 的 `$slot.{item,index,key}` 语义; Deliverable: locals 实现 + 各 renderer 迁移 + 回归; deps: WI4）
- [x] WI6 Surface 传参统一（`scope.surface()`）（Owner: `docs/architecture/state-management-kernel.md`, `docs/architecture/surface-owner.md`; scope: 命令式（`action-adapter.ts` `openDialog/openDrawer`）与声明式（`use-surface-renderer.ts`）统一到 `scope.surface(kind, {params, data, isolate})`；`params` → 只读 locals（`$surface.params`）、`data` → 初始数据 patch；消除 opening scope 的两次 `createChildScope`；保留 ERP 两条模式：`args.data → 内层 queryForm filter_<key>`（35 处）、`args.name: main` 的 `aside` form → `crud-grid`（42 处）、`${id}` 行 scope 继承（861 处，默认不 isolate）; Deliverable: `scope.surface` 实现 + surface 回归（dialog/drawer 命名/隔离/初始数据）; deps: WI5）
- [x] WI7 DerivedCell 与节点/选择器订阅迁移（Owner: `docs/architecture/state-management-kernel.md`, `docs/architecture/dependency-tracking.md`; scope: `scope.computed(fn, equals)` 落地（阶段 A：deps 记录 + 缓存 + `equals` 剪枝，**不做拓扑图**）；`NodeRendererResolved` 的 props/meta 解析 → computed（`_lastPropsResult` 由 `computed` 的显式 `shallowEqual` equals 取代；顺带删除该文件 2 处手写 `scopeChangeHitsDependencies` 调用）；`useScopeSelector` → `watch` 自动收集 selector 读路径（`paths` hint 保留为可选预订阅）; Deliverable: computed + 节点/selector 迁移 + 回归; deps: WI2, WI4）
- [x] WI12 订阅消费者统一（删剩余 4 处手写过滤）（Owner: `docs/architecture/state-management-kernel.md`, `docs/architecture/dependency-tracking.md`; scope: `source-registry`/`reaction-runtime`/`renderer-reaction-handle`/`hook-subscriptions` 改走 `watch`/`subscribeDeps`，删除**剩余 4 处**手写 `scopeChangeHitsDependencies` 调用（另 2 处在 `node-renderer-resolved.tsx`，由 WI7 迁移；全仓非测试源共 6 处调用表达式/5 文件；函数保留为 kernel 内部实现 + 诊断）；保持 reaction 既有微任务批处理（`scheduleReaction`/debounce）与自写过滤语义（`filterScopeChangeByIgnoredRoots`/`ignoreWritesTo`）——**不改 kernel 订阅同步通知**（见 design §2.5）; Deliverable: 4 模块迁移 + 依赖语义回归; deps: WI7）
- [x] WI13 订阅索引优化（Z1/Z3）（Owner: `docs/architecture/state-management-kernel.md`, `docs/analysis/2026-12-23-zustand-baseline-optimization-analysis.md`; scope: Z1 订阅者↔root 索引（O(命中) 代替 O(N) 扫描）+ Z3 按 change 物化命中集；绑定 kernel `subscribeDeps` 的 zustand 实现；**不做语义变化**（行为回归 + 差分）; Deliverable: 索引实现 + 回归 + 命中数证据; deps: WI2）
- [ ] WI8 阶段 A 验收：全量回归 + 差分 + 基准（Owner: `docs/architecture/state-management-kernel.md`, `docs/architecture/performance-design-requirements.md`; scope: 全量 `pnpm test` 绿；语义套件 + 差分（同一操作序列旧新 `resolveNodeProps` 一致、触发次数上限）；ERP 实测场景回归（95% 裸字段名/`$slot.record`/`args.data` handoff/`${id}` 继承/`$_picker.selection`）；`flux-slice` 切片与 M5 三指标 before/after（Z1/Z3 的扇出改善量化）；e2e 全绿; Deliverable: 差分报告 + 基准数字落 `docs/logs/`; deps: WI4, WI5, WI6, WI7, WI12, WI13）

### M3 — 退役与文档同步

- [ ] WI9 旧 state 层退役（旧 store 实现删除）（Owner: `docs/architecture/state-management-kernel.md`, `docs/architecture/flux-runtime-module-boundaries.md`; scope: 删除旧 zustand 版 `createScopeStore`/`createFormStore`/`createPageStore`/`createSurfaceStore` 与 `create*Store` 调用点归零；**`zustand` 依赖在阶段 A 保持（kernel zustand 实现仍用），不在本 WI 移除**；`useSyncExternalStoreWithSelector` fork 确认无调用者后退役；无兼容层/开关/fallback; Deliverable: 删除清单 + grep 证据; deps: WI8）
- [ ] WI10 owner 文档同步与收口（Owner: `docs/architecture/dependency-tracking.md`, `docs/architecture/renderer-runtime.md`, `docs/architecture/flux-runtime-module-boundaries.md`, `docs/architecture/scope-ownership-and-isolation.md`, `docs/references/quick-reference.md`; scope: `dependency-tracking.md` §1 改为 kernel 实现；`renderer-runtime.md` 订阅描述（`NodeRendererResolved` 用 `watch`）；`flux-runtime-module-boundaries.md` 增 `src/state-kernel/` 归属；`scope-ownership-and-isolation.md` 的 `ItemScope`/`locals` 规则；`quick-reference.md` 的 store 节；`docs/context/codebase-map.md` 热点行；全仓 grep 过期描述零残留; Deliverable: owner 文档修订 + 过期描述审计; deps: WI9）

### M4 — 阶段 B（可选，signal 实现，需 gate）

- [ ] WI11 signal 内核实现切换（Owner: `docs/architecture/state-management-kernel.md`; scope: 只换 `StateKernel` 实现（`signal/computed/effect` 依赖路由），调用方零改动；`ScopeSignalRegistry` 路径→signal 映射；equals-aware computed 包装；**切换后移除 `packages/flux-runtime` 与 `packages/flux-bundle` 的 `zustand` 依赖**（本 WI 是 flux 状态核唯一的 zustand 依赖移除点；其它子系统包如 graph/scheduling/spreadsheet-core/report-designer-core/word-editor-core/flux-xlang-debug 自有的 zustand 用法不在范围，另行评估）；通过 **T4-4 gate 越线判据或人工裁决** 才启动；`useScopeSelector`/`NodeRendererResolved` 已走 `watch` 契约无需改; Deliverable: signal 实现 + 差分 + 基准 + 依赖清理; deps: WI8, WI10）

## Framework / Platform Reuse

- **最小 kernel 的语义已在既有机制中证明**：`scopeChangeHitsDependencies`（root 归一化匹配 + WeakMap 缓存 + 单段快速路径，`packages/flux-runtime/src/scope-change.ts:196`）、`createScopeDependencyCollector`（依赖记录，`packages/flux-formula/src/scope.ts:33`）、`createEvalContext`（`scope.ts:9`）——阶段 A 的 kernel 直接复用这些函数，不重写依赖匹配。
- **`ScopeStore`/`FormStoreApi`/`PageStoreApi`/`SurfaceStoreApi` 接口已存在**（`packages/flux-core/src/types/scope.ts:25`、`packages/flux-core/src/types/runtime.ts:134,324,332`）——保留签名、替换内部实现，不改调用方签名。
- **`ScopeRef` 契约已存在**（`packages/flux-core/src/types/scope.ts`）——`get/has/readOwn/readVisible/materializeVisible/update/merge/replace` 语义保持（`scope-ownership-and-isolation.md` 的继承/隔离基线不变）。
- **`RendererDefinition.injectedLocals` 已存在**（`packages/flux-core/src/types/renderer-definition-types.ts:150`、`packages/flux-compiler/src/schema-compiler/symbol-helpers.ts:142`）——直接用作 locals 声明通道。
- **`createProjectedScopeStore`（`projected-scope-store.ts`）已存在**——ProjectedScope 合并的实现基础。
- **form-store 的 path 订阅（`pathListeners` + `descendantPathListeners`，`packages/flux-runtime/src/form-store.ts:61-62`，`subscribeToPaths` 在 `:147`）已存在**——kernel `subscribeDeps` 的 zustand 实现可参考其前缀索引模式。
- **React 19 `useSyncExternalStore`** 继续作为 React 桥，不换库；`useSyncExternalStoreWithSelector` fork 在 WI9 确认无调用者后退役。
- **测试基建**：vitest、flux-test-server e2e 台账、`check:docs-*` 文档检查；不新建框架。
- **signal 库**（阶段 B 才引）：`alien-signals@~3.2`（MIT）；阶段 A 不引。

## Current Baseline

- 现状（2026-12-23 调研实测，证据附录 §2）：4 类 store 不同构（zustand-vanilla）；12 类作用域 + 7 种 scope 包装；6 种订阅机制；5 套临时变量；18 处 ephemeral `helpers.createScope`；6 种容器只有 table 是真行 scope（isolate+cache），combo/array/input-table/object/variant 是 projected；page = form store 的 `scopeBinding:'none'` 特例。
- ERP 实测（nop-app-erp 856 个 `*.page.yaml`，10,694 处 `${}`）：95.0% 表达式 1 段裸字段名、4.8% 2 段（多为具名对象+字段）、`row.`/`record.`/`$slot.` 前缀 0 次；`columns` 子树占 89.4%；`args.data` 弹层传参 64 处；`${id}` 861 处依赖行 scope 继承。
- 关系：signal 改造 design/roadmap 已废弃归档（`docs/archive/architecture/signal-reactivity-integration.md`、`docs/archive/roadmaps/signal-reactivity-roadmap.md`）；本 roadmap 是 **状态管理重构**（语义等价 + 内核可换），不等同 signal 迁移；阶段 B 才是 signal 实现。
- 既有 gate：T4-4 信号投影 `Deferred / watch-only`（M5 裁定未越线）；阶段 A 以人工确认启动，阶段 B 需 T4-4 越线或人工裁决。

## Dependency Graph

```mermaid
flowchart LR
  WI1[WI1 契约冻结] --> WI2[WI2 kernel 适配层 zustand]
  WI2 --> WI3[WI3 ScopeView 归一]
  WI3 --> WI4[WI4 ItemScope 统一]
  WI2 --> WI13[WI13 订阅索引 Z1/Z3]
  WI2 --> WI7[WI7 DerivedCell + 节点/selector 迁移]
  WI4 --> WI7
  WI4 --> WI5[WI5 Locals 模型]
  WI5 --> WI6[WI6 Surface 传参统一]
  WI7 --> WI12[WI12 订阅消费者统一]
  WI4 --> WI8[WI8 阶段A验收]
  WI5 --> WI8
  WI6 --> WI8
  WI7 --> WI8
  WI12 --> WI8
  WI13 --> WI8
  WI8 --> WI9[WI9 旧 state 层退役]
  WI9 --> WI10[WI10 owner 文档同步与收口]
  WI8 --> WI11[WI11 signal 内核切换 · gate]
  WI10 --> WI11
```

## Cross-Cutting

- **契约不变量**：`ScopeRef` 接口（get/has/readOwn/readVisible/materializeVisible/update/merge/replace）不变；`ScopeStore`/`FormStoreApi`/`PageStoreApi`/`SurfaceStoreApi` 方法签名不变；`ScopeChange`/`ScopeDependencySet` 保留为诊断面；`injectedLocals` 语义兼容。
- **禁止事项**：不新增公开导出（`flux-core/src/index.ts`、`flux-runtime/src/index.ts`）除非有 plan + 人类裁决；不引入 Proxy（`reactive`）——显式 `get/set`；不改 `frontend-programming-model.md` 七原语；阶段 A 不造依赖图/拓扑（留给阶段 B signal）；**不留 zustand 兼容层/双写/开关**（阶段 A 完成后删除）。
- **ERP 隐式裸名红线**：95% 表达式是裸字段名，重构后行/表单/页字段必须继续以裸名解析；不得要求显式 `row.`/`record.` 前缀。
- **`$slot` 契约**：`table` 行 `$slot.{record,index}` 与 loop/tabs 的 `$slot.{item,index,key}` 保持；`$slot` 属于 locals（不是业务字段）。
- **`$_*` schema 可见路径名**：`$_picker.selection`、`$_crud.<id>.query/pagination/sort/filters/selection` 保留为 `scope.local` 的对外路径（不改名）。
- **测试口径**：语义套件（15 用例：glitch-free/等值剪枝/动态依赖/batch/dispose/cycle/untracked/自定义 equals）+ 差分（同操作序列旧新 `resolveNodeProps` 一致）+ 全量回归；e2e 台账。
- **性能口径**：沿用 `performance-design-requirements.md` 三指标；`flux-slice` 切片 + M5 after 基线做 before/after。
- **文档同步**：每次语义/机制变更同步 owner 文档（WI10 收口）；历史 audit/plan/log 不改。
- **授权边界**：WI1 契约冻结属设计裁定，AI 可产出草案但需人类确认启动；WI1–WI10、WI12–WI13 在批准后按 `docs/age-guides/plan-authoring-and-execution.md` 执行（独立执行者 + 独立 closure audit）；WI11 需 T4-4 gate 或人工裁决；任何打破既有 `ScopeRef` 语义或公共接口的变更属 ask-first。

## Rules

- 每个 WI 对应一份位于 `docs/plans/state-management-kernel/` 的计划，计划遵循 `docs/age-guides/plan-authoring-and-execution.md`，由独立执行者实施、不同独立审计者关闭。
- 只有计划通过独立关闭审计后，才能把对应 WI 的复选框改为 `[x]`；本文件不添加状态列、日期或完成标记。
- 每个 WI 关闭时同步受影响 owner 文档；WI10 做全仓过期描述审计（grep 证据）。
- 如后续需要拆分 WI，保持本文件编号稳定，先明确新 WI 的 owner、依赖和验收交付物再加入；工作项增删先报人工确认。
- roadmap 与 design 的任何修订都要经独立子 agent 共识审查（`docs/skills/roadmap-and-mission-authoring-with-consensus-review.md` 步骤 4）。

## Deep Audit Record

（暂无记录；按 `docs/age-guides/roadmap-authoring.md` 追加。）
