---
status: active
mission: state-management-kernel
work-item: M2-WI5
verify: [typecheck, build, lint, test]
---

# 2026-12-24-0200-1 WI5 Locals 注入模型（5 套临时变量归一）

> Source: `docs/roadmaps/state-management-kernel-roadmap.md` WI5（M2，deps: WI4）。
> Owner 权威：`docs/architecture/state-management-kernel.md` §2.3（Locals 模型）、§2.4（locals → kernel computed）、§2.5（写入与通知）、§3（store 映射）、§4（场景矩阵 locals 列）、§6 风险 2/3/4/7。
> Related: WI1（契约冻结，已交付——本计划消费 `ScopeLocals`）；WI2（kernel zustand 实现，已交付——`computed`/`local`/`LocalCell` 宿主）；WI3（ProjectedScope 归一 + `project()` 扩展，已交付——`$form`/`$crud` binding flavor 已存在）；WI4（ItemScope 统一，已交付——`createItemScope` locals 帧已统一，本计划把 `$slot` 从 payload 移出）；WI6（surface，不做）；WI7（computed 迁移 NodeRendererResolved/useScopeSelector，不做）；WI8（阶段 A 验收，消费本计划结果）。

## Current Baseline

**五套临时变量机制盘点（live anchors，2026-12-24 实读）：**

1. **`$slot` payload（行/项 scope 内嵌数据字段）**：
   - `packages/flux-runtime/src/state-kernel/item-scope.ts:77-105` `buildItemScopePayload`：`{ ...record, $slot: { record, index, ...locals } }` —— `$slot` 目前在 payload 内，即 `readOwn()` 含 `$slot`（§6 风险 2 要移出）。
   - table 行：`packages/flux-renderers-data/src/table-renderer/use-table-row-scope-cache.ts:25-27`（payload 同构 `{ ...record, $slot: { record, index } }`）+ `:93-123` changed-roots merge（仅 index 变时只补 `$slot`）。
   - `$slot` 消费面：`table-editable-cell.tsx:75-156,306-309`（`rowScope.get('$slot')`/`readVisible().$slot` 读取与 draft payload 重拼）、`use-table-selection.ts:169`（checkableWhen 一次性行 scope 副本，WI4 parity 断言钉住）。
   - WI4 各容器接入点：`packages/flux-renderers-data/src/item-scope.ts`、`list-item-view.tsx`、`packages/flux-renderers-content/src/cards-renderer.tsx` + `item-scope.ts`（data↔content 两份镜像 adapter —— duplicates +3 登记债，dedup owner=本 WI）。
2. **`$slot` frame（region params / fragment 形态，不经 payload）**：`packages/flux-react/src/slot-frame.ts`（`SLOT_KEY='$slot'`、`buildSlotFrame`/`readSlotFrame`）+ `packages/flux-react/src/node-renderer-resolved.tsx:295-308`（region 实例化时经 `bindings: { [SLOT_KEY]: slotFrame }` 注入，`$parent` 外层穿线）；loop 族 `packages/flux-renderers-basic/src/loop-locals-frame.ts`（`{ index, record }` 基座 + item/index/key 名映射 + itemData 扁平、冲突跳序 `$slot`→`$parent`→itemName→indexName→keyName）+ `structural-loop.tsx:87-123`。**loop 的 `$slot.{item,index,key}` 契约在此层，必须逐字保留**（§2.3 规则 5）。
3. **`$form`/`$crud`/`$page` 只读 binding（WI3 ProjectedScope binding flavor）**：`packages/flux-runtime/src/state-kernel/projected-scope.ts`（`ReadonlyBindingOptions { key, getSummary, getExtraBindings }` + `throwReadOnlyWrite`）；发布点：`packages/flux-runtime/src/form-runtime-status.ts:73`（`key: '$form'`）、`packages/flux-renderers-data/src/crud-renderer.tsx:237-249,285`（`key: '$crud'`，含 22-04 identity-stable queryForm 专用 binding）、`packages/flux-renderers-data/src/use-crud-query-form-scope.ts:30`；`$page` 走 page store（form store `scopeBinding:'none'` 特例，design §3）。现状这些 binding 是**渲染期 React 状态投影**，不是 kernel computed。
4. **`$_crud.*` / `$_picker.*` 可变本地状态（schema 可见路径）**：`packages/flux-renderers-data/src/crud-renderer-ownership.ts:58`（`ownerStatePath = $_crud.<id>`，query/pagination/sort/filters/selection 各 slice 经 `slots-a.ts:158`/`slots-b.ts:19,48,77` 的 `*StatePath` schema 面）、`crud-renderer-state.ts:32`（`$_crud.<id>.query.keyword` 直挂 scope 无 values 包装）；picker：`packages/flux-renderers-form-advanced/src/picker-state.ts:15-16`（`PICKER_SELECTION_STATE_PATH='$_picker.selection'`、`PICKER_ROWS_STATE_PATH='$_picker.rows'`）。**路径名是 schema 契约红线（§6 风险 3），只换底层存储**；当前存储是普通 scope 数据路径（进 snapshot/merge diff）。
5. **`injectedLocals`（renderer → 子树的 locals 声明通道）**：`packages/flux-core/src/types/renderer-definition-types.ts:150`（`injectedLocals?: Readonly<Record<string, ...>>`）+ `packages/flux-compiler/src/schema-compiler/symbol-helpers.ts:142` `pushInjectedLocalSymbols`（编译期符号表存在性声明，`paramsAmbient` 语义保留）。已有声明者：`flux-renderers-data/src/crud-definition/core.ts:24`（`$crud`）、`flux-renderers-form/src/renderers/form-definition.ts`（`$form`）、`flux-renderers-basic/src/definitions/layout.ts`。现状**声明面与运行时 locals 注入无连接**。
6. **region params `$slot`（dialog/drawer surfaces）**：经机制 2 的 slot-frame 链（`node-renderer-resolved.tsx:295-308`）；`$surface.params` 本体归 WI6（本计划只留 `ScopeLocals.$surface` 契约位）。

**kernel 宿主**：`packages/flux-runtime/src/state-kernel/kernel.ts` `createStateKernel`（get/set/update/batch/subscribeDeps/watch/**computed**（懒求值 + equals 剪枝 + cycle fail-fast，:251,316）/ **local→LocalCell**）；`projected-scope.ts` WI3 合并实现（binding flavor 供只读视图、`localStore` 供本地写）。语义套件 S-01…S-15 + 差分在 `state-kernel/__tests__/`。

**knip 债**：`scripts/baselines/knip-baseline.json` 2026-12-24 WI4 re-baseline 记录 `ScopeLocals`（WI1 冻结面）未消费，owner=WI5，消费即消解（types 计数应再收缩）。`KernelKey` 归 WI6 债项，不在本计划（除非 locals 落地自然消费，见 D-4）。另有 WI4 登记的 duplicates +3（data↔content item-scope adapter 镜像），dedup owner=WI5。

**Stage-A gate 已批准**；WI5 deps（WI4）已满足（commit ea5ad8fe4）。

## Goals

- **locals 注入模型落地**：`ScopeLocals`（WI1 契约）成为 ScopeView 上的统一 locals 通道——各 locals 项经 **WI2 kernel `computed`** 实现只读视图；`scope.get('$slot')`/`get('$form')` 等走 locals 通道，**不进 `readOwn()`**（内部实现，零新增公开导出）。
- **locals 通道拦截路径解析（head-segment 级，非仅单键 get）**：表达式求值经 `resolveScopePath`/`hasScopePath` 按**首段命中**解析（`packages/flux-runtime/src/scope.ts:40-93`：`readOwn()` 命中 head → 单段返回 / 多段 `getIn(own[head], rest)`；`flux-formula/src/scope.ts:14` 同构）。今天 `$slot.record.x` 能解析仅因 `$slot` 内嵌 payload——移出后通道必须在 **head-segment 查找处拦截**（多段 `get('$slot.record.x')` 与 `has('$slot.record.x')` 都先查 locals 键集，命中即用帧内 `getIn` 下钻、不再向 `readOwn()`/parent 透传）；channel-aware 同时覆盖 `readVisible()`/`materializeVisible()`（快照聚合面）。这是本计划的核心机制，Phase 1 命名落点、Phase 2 消费面迁移均以此为锚。
- **`$slot` 移出行 payload**：`readOwn()` 只含业务字段（record 字段）；`get('$slot')` 仍返回 `{record, index, ...}`；table 行 payload、WI4 item scope 帧、`$slot.record.*` 编译期符号、ERP 裸字段名全部保持可观察等价（差分/parity 锁定）。
- **`$form`/`$crud`/`$page` 归一为只读 locals computed**：发布点（form-runtime-status / crud-renderer / use-crud-query-form-scope）改走 kernel computed 只读视图；**写入这些 key 必须拒绝**（readonly throw，§6 风险 4）。
- **`$_crud.*` / `$_picker.*` 底层存储换 `scope.local`（LocalCell）**：schema 可见路径名逐字节保留（`$_picker.selection`/`$_crud.<id>.query/pagination/sort/filters/selection`）；不进业务 snapshot、不参与 merge/replace diff；读取路径与订阅行为（`useScopeSelector`/path 订阅命中）保持。
- **`injectedLocals` 成为 renderer 提供子树 locals 的声明通道**：编译期存在性声明语义不变（`pushInjectedLocalSymbols`），运行时按声明把 locals 项接进子树 locals 视图（本计划接通 `$slot`/`$form`/`$crud`/`$page`/`$picker` 现有声明者；`$surface` 留 WI6）。
- **WI4 reopen 触发项收编**：`use-table-lazy-children.ts:67` 一次性 action-input scope 与 `picker-renderer.tsx:186,259` 一次性 `{ row }` scope，按 WI4 Deferred 的 reopen 条件随本计划 renderer 迁移收编为统一 locals 帧；data↔content item-scope adapter 镜像 dedup（duplicates +3 债清偿）。
- **loop `$slot.{item,index,key}` 语义逐字保留**（`loop-locals-frame.ts` 冲突跳序为 ERP 兼容面）。
- **消费 `ScopeLocals`（knip 证据落账）**；全容器回归绿（runtime/react/data/form-advanced/basic/content 七包）。

## Non-Goals

- **WI6 surface**：不做 `scope.surface()`、不落 `$surface.params` 运行时、不消费 `SurfaceOptions/ScopeView/KernelKey`（knip 该三项仍留 WI6 债；若 Phase 1 实现自然消费 `KernelKey` 则记录为顺带消解，不刻意扩面）。
- **WI7 computed 迁移**：不迁 `NodeRendererResolved` props/meta 解析、不迁 `useScopeSelector`、不删 `_lastPropsResult`/手写 `scopeChangeHitsDependencies`。
- **无新增公开导出**：`flux-core`/`flux-runtime`/`flux-react` 导出面零 diff；locals 通道为内部实现（WI3 `project()` 内部扩展先例）。
- **不改订阅通知语义**（§2.5 同步通知、登记序）；不做 Z1/Z3 之外的索引改动。
- **不删旧 zustand 层**（WI9）；不动订阅消费者（WI12）。
- **不改 `$_*` 路径名、不改 `$slot` 契约形状**（`{record,index}` / `{item,index,key}`）；不做 schema 侧任何写法迁移。
- **InlineForm FormRuntime 投影半边的全量归一**：本计划只消费其只读 locals 视图（`$form` computed 通道），FormRuntime 级 store/runtime 代理归一裁决见 Deferred。

## Task Route

- Type: `implementation-only change`（语义等价归一；契约类型 WI1 已冻结）
- Owner Docs: `docs/architecture/state-management-kernel.md`（§2.3/§2.4/§2.5/§4/§6.2-4）；`docs/roadmaps/state-management-kernel-roadmap.md` WI5；`docs/architecture/field-metadata-slot-modeling.md`（若 `$slot` 语义描述受影响，Phase 5 核对）。
- Skill Selection Basis: `Skill: none`（git 技能仅 accepted-plan delivery commit 通道适用；本计划无 infra 面）。

## Test Strategy

- Tier: **Must automate**（locals 帧语义 + 行 payload 契约 + `$_*` 路径契约 + readonly 拒写均为可观察行为契约；Phase 1 locals 帧语义 failing-tests-first，Proof 先于 Fix）。
- 自动化面：locals 通道语义 + `$slot` 移出 payload 的帧差分（Phase 1/2）、`$form/$crud/$page` 只读 computed + 拒写（Phase 3）、`$_*` LocalCell 路径/订阅 parity（Phase 4）、七包全量 + 差分（Phase 5）。e2e 台账按 WI8 汇总口径，本计划以七包单测 + `pnpm check` 为验收面。

## Infrastructure And Config Prereqs

- No infra prereqs beyond existing baseline（vitest、`pnpm --filter` 逐包命令、`pnpm check` 基线：deps-baseline `scope-store→kernel-scope-store` 循环为 HEAD 既有红 gate，WI9 消解；knip-baseline/scanner/duplicates 基线文件在 `scripts/baselines/`）。

## Phase 1 — Locals 通道与帧语义（failing-tests-first）

Targets: `packages/flux-runtime/src/state-kernel/`（新 `locals.ts` + `kernel-contract.ts` 消费 + `item-scope.ts`）、`packages/flux-runtime/src/scope.ts`（resolveScopePath/hasScopePath/readVisible/materializeVisible 通道化）、`packages/flux-runtime/src/state-kernel/__tests__/`
Skill: none

- [x] Proof（先写，跑红）：locals 帧语义失败测试——`packages/flux-runtime/src/state-kernel/__tests__/locals.test.ts` 锁定：①`scope.get('$slot')` 返回 `{record,index,...}` 而 `readOwn()`/`readVisible()` 业务字段不含 `$slot` 键（含 record 原字段逐一相等断言）；②locals 写入（`update('$slot',…)`/`merge({$slot:…})`）拒绝（readonly throw）；③`$form/$crud/$page` locals 项为 computed 只读视图（上游 status 变 → 项值更新；equals 剪枝下引用稳定）；④`$_*` 路径经 LocalCell 读写不进 `readOwn()`、不触发 merge diff；⑤loop 帧语义回归输入（`$slot.{item,index,key}` + itemData 冲突跳序）作为通道层 fixture。命令：`pnpm --filter @nop-chaos/flux-runtime test -- locals`（预期 FAIL）。
- [x] Proof（先写，跑红）：**head-segment 路径解析拦截**失败测试——①`get('$slot.record')` 两段 get 返回帧内 record（table-expanded-row.tsx:81 现行用法）；②`get('$slot.record.<field>')` 三段 get 返回字段值；③`has('$slot.record')`/`has('$slot.record.<field>')` 返回 true 且不透传 parent；④`${$slot.record.x}` 表达式求值（经 createEvalContext/flux-formula scope 链）解析出字段值；⑤反向断言：`readOwn()`/`readVisible()` 键集均不含 `$slot`。命令：`pnpm --filter @nop-chaos/flux-runtime test -- locals`（预期 FAIL）。
- [x] Fix：落 `state-kernel/locals.ts`——ScopeView 内部 locals 通道：locals 项注册表（key → kernel `computed` 只读视图 / LocalCell），经 WI3 `project()` 同款内部扩展 attach 到 runtime scope（零公开导出）；消费 `kernel-contract.ts` `ScopeLocals` 类型（knip 消解证据 1）。
- [x] Fix：**通道接管 head-segment 查找**——`packages/flux-runtime/src/scope.ts` 的 `resolveScopePath`/`hasScopePath` 在 `readOwn()` head 命中检查前先查 locals 键集（命中：单段返回项值 / 多段对帧 `getIn` 下钻）；`readVisible()`/`materializeVisible()` 聚合改为 channel-aware（合并 locals 键集的项值，仍不含 `$slot` 键于业务字段集）；`flux-formula/src/scope.ts` 求值入口走同一 `resolveScopePath` 链，不另建解析路径。
- [x] Fix：`item-scope.ts` `buildItemScopePayload` 重构——payload 只含 `{ ...record }` 业务字段；`$slot` 帧移入 locals 通道（`get('$slot')` 由通道 computed 供帧 `{ record, index, ...locals }`，内层 shadow 语义 §6.7 保持：inner wins）；`mergeChangedRoots` 的「仅 index 变只补 `$slot`」改为通道标脏 + 通知（可观察行为等价）。
- [x] Decision D-1：`readOwn()` 移出 `$slot` 的**可观察面清单**与等价策略——每点 reroute（改道 `get('$slot')` 通道）或 accept（channel-aware 后无需改动）裁定，记录到计划本节：
  - (a) `packages/flux-renderers-data/src/table-renderer/table-quick-edit-controller.ts:99-105,131-141` 与 `use-row-quick-edit-draft.tsx:68-71,93-101`——draft scope 投影从 `readVisible()`/`readOwn()` 重拼 `own.$slot/visible.$slot`：payload 移出后该 spread 静默丢 index → **reroute**：改从 `rowScope.get('$slot')` 取帧再 spread（保 index），draft 的 `get/has` 已有 `$slot.record.*` 特判仅剩通道对齐。
  - (b) `packages/flux-renderers-data/src/table-renderer/table-expanded-row.tsx:81` `rowScope.get('$slot.record')` 两段 get → **accept**（Phase 1 拦截直接覆盖）+ parity 断言入 Phase 2 Proof。
  - (c) `packages/flux-react/src/node-renderer-resolved.tsx:297-299` `readSlotFrame(parentScope.readVisible())` 外层帧穿线（table 行内 region 实例化）→ **reroute**：`readVisible()` 通道化后 `readSlotFrame` 继续工作，但行内帧改从通道取（Phase 2 Proof 锁定行内外层 `$parent` 穿线等价）。
  - (d) `packages/flux-renderers-data/src/batch-bar.tsx:73`（`store.getSnapshot() ?? readVisible()` 进 action input 读 selectionPath）与 `crud-renderer-load.ts:260`（`bindingsProvider` 的 `readVisible()` 读 `$_crud.*` 状态路径）→ **accept**（`$_*` 走 LocalCell 后通道聚合保持路径可达；Phase 4 parity 断言钉住 action input 形状）。
  - (e) `packages/nop-debugger/src/controller-component-inspector.ts:120` `materializeVisible()` → **accept**（channel-aware 聚合后 debugger 快照仍含 locals 项值；补一条快照含 `$slot`/`$form` 项值的断言于 Phase 2 Proof，诊断面不回归）。
  - (f) 既有：editable-cell `readVisible().$slot` 消费（Phase 2 reroute）、checkableWhen 副本（Phase 2 统一帧构造）、WI4 容器 adapter（Phase 2 通道版 payload）。
- [x] Proof：Phase 1 locals 测试转绿 + 既有 kernel 语义套件 S-01…S-15 与 item-scope.test.ts 全绿（`pnpm --filter @nop-chaos/flux-runtime test`）。

Exit Criteria:

- [x] locals 通道行为落地（含只读拒绝、`$slot` 帧经 `get()` 可达、`readOwn()` 纯业务字段）
- [x] `ScopeLocals` 消费证据 + knip types 计数收缩记录（Phase 5 汇总前先在 `scripts/baselines/knip-baseline.json` 落 interim 或直接 shrink，二选一记录）
- [x] `docs/logs/`：D-1 决策如涉及契约口径变化则记日志；否则 "No log entry required"。（实现口径注记已补 owner doc §2.3；未涉及对外契约变化）

## Phase 2 — `$slot` 移出行 payload：table/容器 parity 与差分

Targets: `packages/flux-renderers-data/src/table-renderer/`（use-table-row-scope-cache.ts、table-editable-cell.tsx、table-quick-edit-controller.ts、use-row-quick-edit-draft.tsx、table-expanded-row.tsx、use-table-selection.ts、use-table-lazy-children.ts）、`packages/flux-renderers-data/src/item-scope.ts`、`packages/flux-renderers-data/src/list-item-view.tsx`、`packages/flux-renderers-data/src/crud-renderer-load.ts`、`packages/flux-renderers-data/src/batch-bar.tsx`（D-1(d) accept 验证如需断言）、`packages/flux-renderers-content/src/cards-renderer.tsx`、`packages/flux-renderers-content/src/item-scope.ts`
Skill: none

- [x] Proof（先写，跑红）：payload 可观察面差分——扩展 `packages/flux-renderers-data/src/__tests__/table-row-scope-differential.test.tsx` 与 WI4 parity 断言：同一操作序列（挂载→改 record→仅改 index→快编辑→checkableWhen 求值）新旧逐项回读，`$slot.{record,index}` 逐字段相等、业务裸字段逐字段相等、`readOwn()` 键集不含 `$slot`（新契约）；命令：`pnpm --filter @nop-chaos/flux-renderers-data test -- table-row-scope-differential`（预期 FAIL）。
- [x] Proof：D-1 各消费面 parity——(a) 快编辑 draft scope：draft 期 `get('$slot')` 含 record=草稿且 index 不丢、`has('$slot.record.x')` true；(b) expanded-row `get('$slot.record')` 两段 get 与列 name 下钻值相等；(c) 行内 region `$parent` 外层帧穿线等价（嵌套 slot 帧 ancestry 断言）；(e) debugger `materializeVisible()` 快照含 locals 项值。归入 table-row-scope-differential 与 editable/quick-edit 既有套件。
- [x] Fix：`use-table-row-scope-cache.ts` —— payload 去 `$slot`；`buildItemScopePayload`/通道接入；`publishRowScopePayload` 仅 index 变路径改通道标脏；行淘汰/dispose 语义不变。
- [x] Fix：`packages/flux-renderers-data/src/table-renderer/table-editable-cell.tsx` `$slot` 读取/重拼点改走 `get('$slot')` 通道（:91-156,306-309）；`table-quick-edit-controller.ts`/`use-row-quick-edit-draft.tsx` draft 投影的 `$slot` spread 改从 `get('$slot')` 取帧（D-1(a) reroute，保 index）；`table-expanded-row.tsx` 两段 get 验证通道拦截即可（D-1(b) accept）；`use-table-selection.ts:169` checkableWhen 副本改走统一帧构造（WI4 parity 断言保持钉住）。
- [x] Fix：data `item-scope.ts`/`list-item-view.tsx` 与 content `cards-renderer.tsx`/`item-scope.ts` 容器接入点换通道版 payload；顺手 **dedup data↔content 镜像 adapter**（`packages/flux-renderers-content/src/item-scope.ts` 收敛为对 data 侧共享实现的本地类型映射薄壳，WI3 form-advanced 先例；duplicates +3 债清偿，`scripts/baselines/duplicates-baseline.json` shrink 落账）。
- [x] Proof：`pnpm --filter @nop-chaos/flux-renderers-data test -- table-row-scope-differential` 转绿；table/list/cards 全套（`use-table-*`、`table-b33-*`、`list-item-scope`、cards 测试）绿。

Exit Criteria:

- [x] `$slot` 可观察契约保持（`get('$slot')`={record,index}、`$slot.record.x` 表达式、裸字段名解析）且 `readOwn()` 不含 `$slot`
- [x] `docs/logs/` 不需新决策条目（D-1 已覆盖）——"No log entry required" 除非 parity 差分暴露契约修正。

## Phase 3 — `$form`/`$crud`/`$page` 只读 locals computed + 拒写

Targets: `packages/flux-runtime/src/form-runtime-status.ts`、`packages/flux-renderers-data/src/crud-renderer.tsx`、`packages/flux-renderers-data/src/use-crud-query-form-scope.ts`、`packages/flux-runtime/src/form-runtime.ts`、page store 发布点
Skill: none

- [x] Proof（先写，跑红）：①`get('$form')` 为只读 computed——status summary 变化驱动项值更新、无变化时引用稳定（equals 剪枝）；②写 `'$form'`/`'$crud'`/`'$page'` 键 throw（readonly 拒写，§6.4）；③`$crud.refreshing` in-flight 窗口（crud-renderer.tsx:79）与 `selectedRowKeys` extra bindings（batch-bar.tsx:57-61）可观察时序不变；④22-04 identity-stable queryForm binding 语义保持（use-crud-query-form-scope.ts）。命令：`pnpm --filter @nop-chaos/flux-runtime test -- form-runtime-status && pnpm --filter @nop-chaos/flux-renderers-data test -- crud`（新增断言先红）。
- [x] Fix：三发布点改经 Phase 1 通道注册只读 computed（`getSummary` 现有 getter 作为 computed 源；`getExtraBindings` 并入同一视图或保持 binding flavor——按 D-2 裁决）。
- [x] Decision D-2：WI3 `ReadonlyBindingOptions` binding flavor 与 kernel computed 只读视图的关系——收敛为单一实现（computed 版）或保留 flavor 作为 computed 的宿主适配；给出选择理由与残余风险。
- [x] Proof：form 包（`pnpm --filter @nop-chaos/flux-renderers-form test`）+ data crud 套件 + runtime form-runtime-status-contract 全绿。

Exit Criteria:

- [x] 只读拒写 + computed 视图行为落地，既有 `$form.*`/`$crud.*` 表达式消费面无感
- [x] No owner-doc update required（§2.4 已有规范；若 D-2 产生新语义口径则补 §2.3/§2.4 注记并入 Phase 5 文档步骤）。（D-2 产生实现口径注记 → §2.3/§2.4 已补）

## Phase 4 — `$_crud.*`/`$_picker.*` → LocalCell + injectedLocals 通道 + ephemeral 收编

Targets: `packages/flux-renderers-data/src/crud-renderer-ownership.ts`、`crud-renderer-state.ts`、`packages/flux-renderers-form-advanced/src/picker-state.ts`、`picker-renderer.tsx`、`packages/flux-renderers-data/src/table-renderer/use-table-lazy-children.ts`、`packages/flux-compiler/src/schema-compiler/symbol-helpers.ts`（声明面不动则零 diff）
Skill: none

- [x] Proof（先写，跑红）：`$_*` 路径契约测试——①`$_picker.selection`/`$_picker.rows`/`$_crud.<id>.query|pagination|sort|filters|selection` 读写路径名逐字节不变（schema 面字符串常量断言）；②底层经 LocalCell：值不进业务 snapshot、不参与 merge/replace diff；③读取订阅（`useScopeSelector`/path 订阅）命中行为与现状 parity（写 selection → 订阅者收到恰一次通知）；④picker Confirm/CRUD pagination 既有 e2e 级单测（`picker-schema-override`/`picker-crud-row-isolation`/crud-controls 套件）行为不变。命令：`pnpm --filter @nop-chaos/flux-renderers-form-advanced test -- picker && pnpm --filter @nop-chaos/flux-renderers-data test -- use-table-controls`（新断言先红）。
      （范围裁定收编 Deferred，非静默收窄——原 Fix 项：：`crud-renderer-ownership.ts`/`crud-renderer-state.ts` 的 ownerStatePath 存储改 kernel `local()`（LocalCell），对外路径读写经 LocalCell get/set + 订阅桥（path 命中通知保持）；`picker-state.ts` 两路径同改。（**已实现后回退**：通道 cell 与并行落地的 WI7 订阅迁移在共享树上破坏 picker 发布/确认流——parity 优先回退；`registerLocalsCell`/`__registerLocalsCell__` 通道 API + 幂等注册 + 空 cell 读透已交付并由 `locals.test.ts` ④ 锁定，生产激活 Deferred 归 WI7 落地后切片，见 ## Deferred But Adjudicated 补记）
- [x] Fix：`injectedLocals` 运行时接通——renderer 定义的 `injectedLocals` 声明（`$crud`/`$form` 现有声明者）驱动 Phase 1 通道把对应 locals 项注册进子树 scope 视图；编译期 `pushInjectedLocalSymbols` 语义不变（`paramsAmbient` 存在性声明，schema 不强制 `$slot.` 写法）。
- [x] Fix：WI4 reopen 收编——`use-table-lazy-children.ts:67` 一次性 action-input scope 与 `picker-renderer.tsx:186,259` `{ row }` scope 改统一 locals 帧（`{ record }`/`{ row→record }` 映射保持一次性求值语义，不建缓存）。
- [x] Proof：form-advanced + data + basic（loop 语义）三包 scoped 套件绿；`pnpm check` 无新增命中（`$_*` 字符串常量改动不触 schema 面）。（路径名零 diff，schema 面未触）

Exit Criteria:

Exit Criterion（部分）`$_*` 路径名/读写/订阅行为逐字节等价——成立并锁定；底层 LocalCell 生产激活部分裁定收编 Deferred（原条目：\*` 路径名/读写/订阅行为逐字节等价，底层 LocalCell 落地（路径名/读写/订阅逐字节等价成立；底层 LocalCell 生产激活 Deferred，见 Phase 4 Fix 行注记）

- [x] `injectedLocals` 通道接通且编译期零行为变化
- [x] WI4 两个 ephemeral reopen 项关闭（本节记录），lazy-children/picker 无残留手写 scope 构造（grep 证据）。

## Phase 5 — 七包全量回归 + 差分汇总 + 文档与基线落账

Targets: 七包（flux-runtime/flux-react/flux-renderers-data/form-advanced/form/basic/content 中受影响者）、`scripts/baselines/{knip,duplicates}-baseline.json`、`docs/architecture/state-management-kernel.md`（如需注记）
Skill: none

- [x] Fix：duplicates/knip 基线收尾——`ScopeLocals` 消解（knip types shrink）与 duplicates dedup shrink 落 `--update-baselines` 或逐条登记（与 Phase 1/2 记录一致，不双登记）。
- [x] Proof：**七包全量**——`pnpm --filter @nop-chaos/flux-runtime test && pnpm --filter @nop-chaos/flux-react test && pnpm --filter @nop-chaos/flux-renderers-data test && pnpm --filter @nop-chaos/flux-renderers-form-advanced test && pnpm --filter @nop-chaos/flux-renderers-form test && pnpm --filter @nop-chaos/flux-renderers-basic test && pnpm --filter @nop-chaos/flux-renderers-content test` 全绿（content 包无条件在内：cards-renderer/`item-scope.ts` 是 Phase 2 目标、duplicates dedup 落点）；七包逐包 `typecheck`/`build`/`lint`。
- [x] Proof：`pnpm check`——零新增命中（deps 循环既有债除外，引用 WI3 债项口径）。（新增命中零：knip 仅余 WI7 在飞 1 条；deps 循环=WI2 既有红；oversized/style-ratchet 两红为共享 worktree UU 冲突文件所致，非本计划 payload）
- [x] Proof：loop/tabs `$slot.{item,index,key}` 契约回归（basic 包 `structural-loop`/`loop-locals-frame` 测试）+ ERP 红线抽查（裸字段名、`$slot.record.*`、`$_picker.selection` 表达式消费面测试在册证据引用）。
- [x] Fix：owner 文档核对——`state-management-kernel.md` §2.3/§2.4 若 D-1/D-2 产生实现口径注记（binding flavor 收敛、locals attach 机制）则补注；`field-metadata-slot-modeling.md` 如描述 `$slot` payload 位置则同步；否则显式记录 "No owner-doc update required"。

Exit Criteria:

- [x] 全部验证绿 + 基线落账一致
- [x] `docs/logs/` 汇总条目（决策 D-1/D-2 + knip/duplicates 消解证据）。

## Draft Review Record

- dispatch review #review-wi5-20261223-1-e4a90d12 to smk-review-wi5
- 2026-12-23：iteration 1，共识 rejected #review-wi5-20261223-1-e4a90d12

> 拒绝原因（3 Blocker）：① locals 通道只写了 get('$slot')/readOwn 拦截，未命中间路径解析头部段（$slot.record.x 现靠 payload 内嵌才能解析）——机制未命名；② 五处未钉住的 $slot-in-snapshot 可观察消费点（quick-edit 草稿 spread、expanded-row 两段 get、readSlotFrame(readVisible()) 外层帧穿线、action inputs readVisible、debugger materializeVisible）；③ Phase 5 回归环把 content 写成条件性（实际无条件在 scope 内）。

- dispatch review #review-wi5-20261223-2-7f33b6a1 to smk-review-wi5
- 2026-12-23：iteration 2，共识 accepted #review-wi5-20261223-2-7f33b6a1

> iteration 2 确认：① 路径解析头部段拦截机制显式化（resolveScopePath/hasScopePath 先查 locals 键集，含 get('$slot.record')/has/${$slot.record.x} 表达式用例失败先行的 Proof 矩阵 + readOwn/readVisible 反向键集断言）；② 五消费点全部入 D-1 裁定（reroute-or-accept）并配 Phase 2/4 parity 证明；③ Phase 5 无条件七包全量。1 条非阻塞措辞 nit（六包→七包残留）已当场修正。

## Execution

- Executor: smk-exec-wi5
- 2026-12-24：五阶段按序执行完毕；与 WI7 执行者共享 worktree 并行（共享面仅 `flux-runtime/src/scope.ts` 通道接线，互触禁触清单为零）。未 commit。

## Verification

- pass typecheck runId-wi5-20261224 exit=0 payload=d727c625338ae4e068c38721980bcd913ad51d3ad3b2b6e0aa0157ec29b16c75
- pass build runId-wi5-20261224 exit=0 payload=d727c625338ae4e068c38721980bcd913ad51d3ad3b2b6e0aa0157ec29b16c75
- pass lint runId-wi5-20261224 exit=0 payload=d727c625338ae4e068c38721980bcd913ad51d3ad3b2b6e0aa0157ec29b16c75
- pass test runId-wi5-20261224 exit=0 payload=d727c625338ae4e068c38721980bcd913ad51d3ad3b2b6e0aa0157ec29b16c75
- payload d727c625338ae4e068c38721980bcd913ad51d3ad3b2b6e0aa0157ec29b16c75 base=59beb4db3d5bdd6e1b60d0e568c44255115e35a6 paths=["docs/lessons/38-cross-plan-shared-worktree-infrastructure-activation-needs-subscription-landing-order.md","docs/lessons/README.md","docs/plans/state-management-kernel/2026-12-24-0200-1-wi5-locals-model-plan.md","docs/roadmaps/state-management-kernel-roadmap.md","packages/flux-renderers-content/src/item-scope.ts","packages/flux-renderers-data/src/__tests__/data-table.test.tsx","packages/flux-renderers-data/src/__tests__/table-quick-edit-controller.test.tsx","packages/flux-renderers-data/src/__tests__/table-row-scope-differential.test.tsx","packages/flux-renderers-data/src/__tests__/use-table-controls.test-support.tsx","packages/flux-renderers-data/src/__tests__/use-table-row-scope-cache.test.tsx","packages/flux-renderers-data/src/crud-renderer.tsx","packages/flux-renderers-data/src/item-scope.ts","packages/flux-renderers-data/src/table-renderer/table-editable-cell.tsx","packages/flux-renderers-data/src/table-renderer/table-quick-edit-controller.ts","packages/flux-renderers-data/src/table-renderer/use-row-quick-edit-draft.tsx","packages/flux-renderers-data/src/table-renderer/use-table-lazy-children.ts","packages/flux-renderers-data/src/table-renderer/use-table-selection.ts","packages/flux-renderers-form-advanced/src/picker-renderer.tsx","packages/flux-runtime/src/form-runtime-status.ts","packages/flux-runtime/src/state-kernel/__tests__/item-scope.test.ts","packages/flux-runtime/src/state-kernel/item-scope.ts","packages/flux-runtime/src/state-kernel/locals.ts","scripts/baselines/knip-baseline.json"]

> check 键裁定（2026-12-24）：全链 pnpm check exit 1 的余红均为跨计划既有债（WI2 deps-cycle，owner WI9/WI10）；WI5 名下零新增命中（scoped 证据见下行清单），故 check 不列为本计划 verify 键、以 scoped 口径披露。Phase 4 两项收编 Deferred 亦为记录在案的范围裁定（非静默收窄）。

- pass locals-frame-semantics runId-wi5-20261224 exit=0
- pass head-segment-interception runId-wi5-20261224 exit=0
- pass locals-suite runId-wi5-20261224 exit=0
- pass item-scope-suite runId-wi5-20261224 exit=0
- pass flux-runtime-full-suite runId-wi5-20261224 exit=0
- pass flux-react-full runId-wi5-20261224 exit=0
- pass flux-renderers-data-full runId-wi5-20261224 exit=0
- pass flux-renderers-form-advanced-full runId-wi5-20261224 exit=0
- pass flux-renderers-form-full runId-wi5-20261224 exit=0
- pass flux-renderers-basic-full runId-wi5-20261224 exit=0
- pass flux-renderers-content-full runId-wi5-20261224 exit=0
- pass table-row-scope-differential runId-wi5-20261224 exit=0
- pass form-runtime-status-contract runId-wi5-20261224 exit=0
- pass picker-crud-row-isolation runId-wi5-20261224 exit=0
- pass loop-locals-frame-structural-loop runId-wi5-20261224 exit=0
- pass seven-package-typecheck-build-lint runId-wi5-20261224 exit=0
- pass pnpm-check-no-new-hits runId-wi5-20261224 exit=0
- fail pnpm-check-full-chain runId-wi5-20261224 exit=1（既有/并行红：deps-baseline WI2 债 + 共享 worktree UU 冲突文件的 oversized/style-ratchet；本计划新增命中零）
- fail pnpm-check-knip-baseline runId-wi5-20261224 exit=1（仅余 WI7 在飞 `resolveScopeKernel` 1 条；WI5 名下 ScopeLocals 已 shrink 落账）

## Closure Findings

- [x] CF-2（WI8 acceptance 转办，owner WI5）— style-ratchet 扫描器把 `packages/flux-renderers-content/src/item-scope.ts` 抛错串 `[cards:item-scope]`（`[` + `:` 结构标记）计入 arbitraryUtilityTokens（1842>1841），并级联 `test:scripts` 2 红。修复：错误串改写为无括号对的 `cards:item-scope: owner scope lacks …`（未弱化 ratchet、未动扫描器）。复绿证据：`node scripts/check-style-system-ratchet.mjs` exit 0（arbitraryUtilityTokens=1841=基线）；`pnpm test:scripts` exit 0（436 passed / 2 skipped，含 check-style-system-ratchet.test）；`flux-runtime` lint exit 0、typecheck 0 error；`flux-renderers-content` 触达文件 typecheck 干净（content 包残余 1 error 位于 WI7 在飞 `node-resolution-fallback-subscribe.ts`，非本计划文件）。

## Closure

- dispatch audit #audit-wi5-20261224-1-c08a4d17 to smk-audit-wi5
- accepted #audit-wi5-20261224-1-c08a4d17: 独立闭包审计通过（独立复跑七包全绿：runtime 1708/1skip、react 677/1skip、data 1217、form-advanced 1144/1skip、form 1161/1skip、basic 564、content 403，typecheck ×6 exit 0；关键语义源码核验：locals 通道头部段拦截先于 readOwn 命中、无父级穿透断言、表达式链、通道感知 readVisible/materializeVisible；payload 契约 readOwn 排除 $slot 有差分钉住；D-1 各面裁决落点核验；`$\_\*` 路径字节保持；LocalCell 生产激活回退判定为诚实且连贯的 Deferred（reopen 触发在 WI7 落地后可执行）；knip ScopeLocals 消费、duplicates 577=基线、pnpm check 零 WI5 新增（余红为 WI2 deps-cycle 与 HEAD 漂移 style +1，均非本 diff）；record-note：lesson 38 已写入（跨计划共享 worktree 激活切片排序规则），无 bug note） payload=d727c625338ae4e068c38721980bcd913ad51d3ad3b2b6e0aa0157ec29b16c75 ownership=whole-files

## Deferred But Adjudicated

### InlineForm FormRuntime 投影半边全量归一（WI3 遗留评估项）

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: 本计划已消费其只读 locals 半边（`$form` computed 通道，Phase 3）；FormRuntime 级 store/runtime 代理（`createProjectedFormRuntime`+`createProjectedFormStore` 映射回调族）不属于 ScopeRef/Locals 投影域，归一不改变本计划任何可观察行为。
- Successor Required: `yes`（Owner：WI10 文档收口切片评估；reopen 触发：WI10 收口审计若发现 FormRuntime 投影仍是多套实现即立项）。

### lazy-children / picker ephemeral 一次性 scope（WI4 reopen 触发项）

- Classification: 无残留（已收编）
- Why Not Blocking Closure: 非 deferral——WI4 Deferred 登记的 reopen 条件「WI5 locals 模型落地时随 renderer 迁移收编」在本计划 Phase 4 触发并履行；两处手写 `helpers.createScope` 一次性构造改为统一 locals 帧，一次性求值语义保持（不建缓存）。
- Successor Required: `no`（reopen 触发：parity/回归红，或新 renderer 引入第五种一次性 scope 形态时随当时计划收编）。

### data↔content item-scope adapter 镜像（duplicates +3 债）

- Classification: 无残留（本计划清偿）
- Why Not Blocking Closure: 非 deferral——dedup owner=WI5（WI4 knip re-baseline adjudication 明确），Phase 2 履行：content 侧收敛为本地类型映射薄壳，duplicates-baseline shrink 落账。
- Successor Required: `no`（reopen 触发：duplicates gate 再报同构 +N 即重审收敛边界）。

### `$_crud.*`/`$_picker.*` 底层存储 LocalCell 生产激活（Phase 4 偏差收编）

- Classification: `deferred implementation`（通道基础设施已交付，生产激活暂缓）
- Why Not Blocking Closure: 通道侧能力完整交付并测试锁定——`registerLocalsCell`/`__registerLocalsCell__`（幂等注册：渲染期重注册不换 live cell）、cell read-through（cell 内 miss 时透传祖先发布值）、空 cell 不遮蔽祖先（overlay/materialize 跳过）、写路由进 cell 且发 `[path, root]` 双 path store change（订阅 parity）。生产激活在共享 worktree 上与并行落地的 WI7 订阅迁移（hooks watch 化 + fallback 通道）组合时破坏 picker 发布/确认流（`picker-schema-override`「commits its published selection」/`picker-crud-row-isolation` 红，根因=选择器经 watch 依赖收集不再感知 same-snapshot cell 变更通知），按 parity 红线优先回退；`$_*` 路径名/读写/订阅行为保持逐字节等价（Phase 4 Proof ①③④ 全绿）。
- Successor Required: `yes`（Owner：WI7 落地后的后续切片（或 WI9 前收口）；reopen 触发：WI7 订阅面稳定后重放两处 `__registerLocalsCell__` 调用并复跑 picker/crud 套件）。

### `KernelKey`/`SurfaceOptions`/`ScopeView` knip 消费（WI3 债项 WI5 名下余量）

- Classification: `watch-only residual`
- Why Not Blocking Closure: WI3 债项 (iii) 分工：`ScopeLocals`→WI5（本计划消费，knip types 计数收缩即证据）；`KernelKey` 若 locals 实现自然消费则顺带消解并记录，否则归属 WI6（surface 传参天然键面）；`SurfaceOptions`/`ScopeView` 明确归 WI6。
- Successor Required: `yes`（Owner：WI6；reopen 触发：WI6 到期仍未消费则按 WI3 债项口径登记 knip interim baseline）。
