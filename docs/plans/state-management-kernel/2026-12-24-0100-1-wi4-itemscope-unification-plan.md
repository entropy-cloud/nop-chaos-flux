---
status: active
mission: state-management-kernel
work-item: M2-WI4
verify: [typecheck, build, lint, test]
---

# 2026-12-24-0100-1 WI4 ItemScope 统一（`createItemScope`）

> Source: `docs/roadmaps/state-management-kernel-roadmap.md` WI4（M2，deps: WI3）。
> Owner 权威：`docs/architecture/state-management-kernel.md` §2.2（ItemScope 行 + 适用范围矩阵）、`docs/architecture/table-row-identity-and-scope-performance.md`（rowKey 缓存 / changed-roots merge 标准）。
> Related: WI1（契约冻结，已交付——本计划消费 `ItemScope`/`CreateItemScopeOptions`）；WI2（kernel zustand 实现，已交付，宿主）；WI3（ProjectedScope 归一，已交付——projected 容器保持 WI3 形态）；WI13（订阅索引，已交付）；WI5（locals 模型，本计划只统一 locals **结构**，不做注入模型）。

## Current Baseline

- **WI1 契约已冻结**：`packages/flux-runtime/src/state-kernel/kernel-contract.ts:220-233` `CreateItemScopeOptions`（`collectionPath/itemKey/index/record/isolated?/locals?`）与 `:247-252` `ItemScope extends ScopeView`（`options` + `mergeChangedRoots(roots)`）。该两类型目前**零消费**——knip 报 kernel-contract 未消费导出类型（WI3 计划 Deferred But Adjudicated 债项 (iii) 明确 owner=WI4）。knip 债项其余成员（`ScopeLocals`→WI5、`SurfaceOptions/ScopeView/KernelKey`→WI6）不在本计划。
- **table 行 scope = 现状唯一真行 scope（isolate + rowKey 缓存 + changed-roots merge）**：
  - `packages/flux-renderers-data/src/table-renderer/use-table-row-scope-cache.ts`（277 行，`'use no memo'`，plan 2026-09-28-7 注记 React Compiler 排除原因）：模块级 `tableRowScopeCaches/Versions/Listeners`（:29-31）；payload = `{ ...record, $slot: { record, index } }`（:25-27）；建行 scope 走 `helpers.createScope(payload, { scopeKey: createRowScopeId(ownerKey, cacheEntryKey), pathSuffix: createRowScopePath(path, cacheEntryKey), isolate: true, source: 'row' })`（:222-227）；更新走 `publishRowScopePayload` 的 changed-roots merge（record 换 → 全字段重发；仅 index 变 → 只补 `$slot`；:93-123）；按 `visibleKeys` 淘汰 + 微任务延迟 dispose（:174-187, 239-248）；`cacheKey = ownerKey::path`、版本计数 + `useSyncExternalStore` 驱动快照身份（:153-156, 272-276，perf P3：成员不变时 Map 引用稳定）。
  - 唯一调用点：`packages/flux-renderers-data/src/table-renderer.tsx:420` `useTableRowScopeCache(displayData, ownerKey, helpers, props.path)`。
  - 行身份：`packages/flux-renderers-data/src/table-renderer/table-data.ts` `createRowScopeId`/`createRowScopePath`；重复 rowKey → owner-local 消歧 cache key（`entry.cacheKey ?? entry.rowKey`，use-table-row-scope-cache.ts:210、213-217），标准见 `table-row-identity-and-scope-performance.md` :299/:337。
- **list/cards = 每 mount 建/销毁、无缓存（两处独立 surface）**：① data 包 `packages/flux-renderers-data/src/list-item-view.tsx:92` `useState<ScopeRef>(() => helpers.createScope({ item, index }))` + `useEffect` 内 `itemScope.merge({ item, index })`（:97-99）+ 卸载 `helpers.disposeScope(itemScope.id)`（:101-105）；调用方 `list-renderer.tsx`（含其 cards 模式；grep `ListItemView|list-item-view` 于 data src 命中 2 文件）。② content 包 `packages/flux-renderers-content/src/cards-renderer.tsx:164` `CardItemView`——与 ① 逐字同构的 per-mount `helpers.createScope({ item, index })` + merge + dispose-on-unmount 模式（:164-175），cards 模式独立于 ListItemView（draft review round 1 BLOCKER 1 修正：此前"cards 全部经 ListItemView"的表述仅对 data 包成立）。
- **loop/recurse/tabs = `$slot` fragment 形态、无 store**：`packages/flux-renderers-basic/src/structural-loop.tsx:87-123` `buildSlotBindings`（`{ [itemName]: item, [indexName]: index, [keyName]: itemKey }` + itemData 扁平、剔除 `$slot/$parent` 冲突键）；`loop.tsx:48` 与 `recurse.tsx:68` 各经 `StructuralLoopScopeProvider`（→ flux-react `StructuralLoopProvider`）注入；fragment 侧 `$slot` frame 读取在 `packages/flux-react/src/slot-frame.ts`（`SLOT_KEY='$slot'`、`buildSlotFrame`/`readSlotFrame`）与 `packages/flux-react/src/node-renderer-resolved.tsx:295-308`。tabs 无独立行 scope（toolbar/slot 走 `resolveRendererSlotContent`，tabs.tsx:125；item 内容经同一 fragment/slot-frame 链）。
- **combo/array/input-table/object/variant = projected（WI3 形态，本计划不动其存储形态）**：form-advanced 本地 `createItemScope(parentScope, arrayPath, index, itemKind, readOnly, itemIdentity)`（`packages/flux-renderers-form-advanced/src/composite-field/array-field-runtime.ts:6-44`，owner 投影 = `projectOwnerScope` 0 存储）+ `createItemFormProxy`（:46-76）；调用点 `array-item-shared.tsx:68`（combo-renderer.tsx:86 与 input-table-row.tsx 经 `useArrayItemContext` 复用）、`composite-field/array-field.tsx:95,378`；object/variant/condition-builder 走 WI3 `owner` 回调族。**注意命名冲突**：form-advanced 本地 `createItemScope`（投影签名，位置参数）与 WI1 契约 `createItemScope`（options 对象）同名不同义——本计划落 runtime 统一实现后必须处理该名字冲突（见 Phase 2 Decision D-2）。
- **kernel 宿主已就位**：`packages/flux-runtime/src/state-kernel/kernel.ts`（WI2，`createStateKernel`：get/set/batch/subscribeDeps/watch/computed/local）+ `projected-scope.ts`（WI3 合并实现 + `attachProjectExtension` 的 `project()` 通道）；语义套件 S-01…S-15 + 差分在 `packages/flux-runtime/src/state-kernel/__tests__/`。包命令：`pnpm --filter @nop-chaos/flux-runtime {test|typecheck|build|lint}`（WI3 交付时 1675 passed/1 skipped）。
- **erp 红线现状**（roadmap Cross-Cutting）：95% 表达式为裸字段名（行/表单字段以裸名解析）、`$slot.{record,index}`（table 行）与 `$slot.{item,index,key}`（loop/tabs）契约必须逐字保留；**不新增公开导出**（WI3 已删 4 槽位，public-surface.test.ts 为负向断言）。
- **Stage-A gate 已批准**（`docs/logs/2026/12-23.md`）；WI4 deps（WI3）已满足。
- **缺口**：4 类容器（table/list-cards/fragment 族/projected 族）各用一套 item scope 构造与更新路径；`ItemScope` 契约类型无实现无消费；list/cards 无缓存（每 mount 建/销毁）；`buildRowScopePayload`/`publishRowScopePayload`/`helpers.createScope({item,index})`/`buildSlotBindings` 四套 locals 结构不统一。

## Goals

- **统一构造 API**：落 `createItemScope(ownerScope, { collectionPath, itemKey, index, record, isolated?, locals? })`（`packages/flux-runtime/src/state-kernel/item-scope.ts`，内部模块，**零新增公开导出**），返回 `ItemScope`（消费 WI1 契约 `ItemScope`/`CreateItemScopeOptions`，消解 knip 债项中 WI4 名下两项）。
- **table 行 = 标准实现**：isolate + 按 `itemKey` 缓存/复用 + changed-roots merge + 结构变化（成员增删/重复 rowKey 消歧变化）重算缓存——行为与现 `use-table-row-scope-cache.ts` **逐字节等价**（差分锁定，见 Phase 2）。
- **list/cards 接入**：`ListItemView` 改走统一 `createItemScope`（可缓存，取代每 mount 建/销毁）；`merge({item,index})` 更新路径改 `mergeChangedRoots`。
- **content cards 接入**：`cards-renderer.tsx` 的 `CardItemView` 同步改走统一 `createItemScope`（同 list/cards 缓存语义），与 data 包行为一致。
- **loop/recurse/tabs 保持 `$slot` fragment 形态（不建 store）**：仅统一 locals 结构——fragment 绑定的构造经同一 locals 帧（`{ index, record }` 基座 + `$slot` 契约），`$slot.{record,index}` 与 `$slot.{item,index,key}` 语义逐字保留。
- **projected 族不建 store**：combo/array/input-table/object/variant 保持 WI3 projected 形态；本计划不强制其经新 factory 建 store。
- **全容器回归**：table/list/cards/loop/combo/array/input-table/tabs 测试全绿（含 data/basic/form-advanced/react 四包）。

## Non-Goals

- **WI5 locals 注入模型**：不做 `$form/$crud/$page/$picker/$surface` locals、不把 `$slot` 从行 payload 移出（`$slot` 今天在哪就在哪）、不引入 `injectedLocals` 消费、不落 `ScopeLocals`（knip 该类型归 WI5）。本计划只统一 **locals 结构**（`{index, record}` 基座帧）。
- **WI6 surface**：不做 `scope.surface()`、不消费 `SurfaceOptions/ScopeView/KernelKey`。
- **WI7 computed**：不在 item scope 上落派生计算迁移。
- **不新增公开导出**：`item-scope.ts` 为 flux-runtime 内部模块；跨包触达沿用 WI3 机制（内部扩展/适配，必要时加 type-only 适配，不加运行时公开面）；`flux-core`/`flux-runtime`/`flux-react` 导出面零 diff。
- **knip 类型消费仅限 `ItemScope`/`CreateItemScopeOptions`**；若届时 knip 仍红（如 `Equal`/`KernelKey` 等），按 WI3 债项口径登记 interim baseline，不在本计划扩面。
- **projected 族存储形态不变**：不给 combo/array/input-table/object/variant 建 kernel store；form-advanced 本地 `createItemScope`/`createItemFormProxy` 的投影实现保留（仅处理命名冲突，见 D-2）。
- **不做 table-row-identity 文档定义之外的新缓存策略**：不引入跨 table 实例共享缓存、不做隐藏行保留（doc :497 baseline）、不改 rowKey 解析/重复消歧规则。
- **不删旧 zustand 层**（WI9）；不动订阅消费者（WI12）。

## Task Route

- Type: `implementation-only change`（语义等价统一 + 容器接入，契约类型 WI1 已冻结）
- Owner Docs: `docs/architecture/state-management-kernel.md`（§2.2 ItemScope 行 + 适用范围矩阵 + §2.3 规则 1/4/5）；`docs/architecture/table-row-identity-and-scope-performance.md`（rowKey 缓存/changed-roots/淘汰标准）；`docs/roadmaps/state-management-kernel-roadmap.md` WI4。
- Skill Selection Basis: `Skill: none`（git 技能仅 commit 阶段适用，交 accepted-plan delivery 通道；本计划无 infra 面）。

## Test Strategy

- Tier: **Must automate**（公开容器行为契约 + 语义等价重构：createItemScope 语义核心与 table 缓存 parity 差分均为 failing-tests-first，Proof 项先于 Fix 项）。
- 自动化面：语义核心七组单元（Phase 1）、table 双端差分 + `$slot`/`readOwn()` 逐步回读断言（Phase 2）、list/content-cards 缓存行为测试（Phase 3）、fragment `$slot` 双契约回归 + 八容器全量（Phase 4）。

## Infrastructure And Config Prereqs

- 无 infra prereq：vitest 已就位；改动集中在 `flux-runtime`/`flux-renderers-data`/`flux-renderers-basic`/（必要时）`flux-react`，无端口/环境/密钥。
- 无数据迁移；item scope 缓存为运行内存结构。回滚 = revert 对应 commit。
- 验证命令（verify 键绑定，均真实可跑）：
  - `typecheck` = `pnpm typecheck`（或收敛失败时逐包 `pnpm --filter @nop-chaos/flux-runtime typecheck` 等，receipt 注明实际口径）
  - `build` = `pnpm build`（同上逐包降级口径）
  - `lint` = `pnpm lint`（同上）
  - `test` = `pnpm test`（scoped 口径 = 受影响五包+react 六包 `pnpm --filter @nop-chaos/flux-runtime test && pnpm --filter @nop-chaos/flux-renderers-data test && pnpm --filter @nop-chaos/flux-renderers-basic test && pnpm --filter @nop-chaos/flux-renderers-form-advanced test && pnpm --filter @nop-chaos/flux-renderers-content test && pnpm --filter @nop-chaos/flux-react test`，receipt 逐包记录 pass/skip 计数；非全仓 full-green 时按规范注明 verification scope limited）

## Phase 1 — `createItemScope` 语义核心（失败测试先行）

Targets: `packages/flux-runtime/src/state-kernel/item-scope.ts`（新）、`packages/flux-runtime/src/state-kernel/__tests__/item-scope.test.ts`（新）、`packages/flux-runtime/src/state-kernel/kernel-contract.ts`（只消费不改）
Skill: none

- [x] Proof: **先写失败测试**——`item-scope.test.ts` 覆盖语义核心七组：① itemKey 缓存/复用（同 `itemKey` 重复创建返回同一 `ItemScope` 实例；不同 itemKey 各自独立）；② changed-roots merge（`mergeChangedRoots` 只发变化 root：record 引用换 → 业务字段全发 + `$slot` 重发；仅 index 变 → 只发 `$slot`；无变化 → 零写零通知）；③ isolate（`isolated: true` 截断父链可见域，行内裸字段不漏读父 scope 同名字段；默认 false 继承）；④ locals 帧（`get('$slot')` = `{ record, index }`，`locals` 选项合并覆盖默认帧；locals 不进 `readOwn()`）；⑤ `$slot` 契约（payload `{...record}` 浅拷贝、`$slot.record` 引用 = 传入 record、`readOwn()` 只含业务字段）；⑥ 裸字段名解析（`get('price')` 直接命中 record 字段，不需要 `record.` 前缀）；⑦ 结构变化（缓存成员淘汰 + 重建；dispose 后缓存条目移除、重复订阅/重复 dispose 幂等）。命令 `pnpm --filter @nop-chaos/flux-runtime test -- item-scope`（先红：cannot find module '../item-scope.js'，exit 1，先于任何实现）。
- [x] Add: 实现 `createItemScope(ownerScope: ScopeView, options: CreateItemScopeOptions): ItemScope`——真 scope 标准实现（isolate + 缓存 + changed-roots merge），内部复用 WI2 kernel（`scope.local`/`batch`/订阅）与 WI3 机制（`project()`/`attachProjectExtension` 通道按需）；`ItemScope.options` 与 `mergeChangedRoots` 按 `kernel-contract.ts:247-252` 契约逐字实现。缓存归属：模块级 keyed 缓存（owner 身份 + `collectionPath` 限定），**非新公开 registry**（对齐 table-row doc :368-374 "renderer-owned, not a generic runtime scope registry"——统一实现承接后 owner = item-scope 模块，淘汰/生命周期 API 仅供容器经内部面调用）。内部导出仅限 `flux-runtime` 包内（非 barrel）。
- [x] Decision D-1: **缓存键与生命周期归属**——统一实现用「ownerScope 身份（id）+ container segmentKey + collectionPath + itemKey」缓存键（segmentKey 为执行期精化：keyed StrictMode remount 缓存竞态的修复，见 `data-table-row-scope-identity.test.tsx` 与日志 §D-1 裁定）；重复 rowKey 消歧沿用调用方传入的 `itemKey`（table 侧继续传 `entry.cacheKey ?? entry.rowKey` 消歧值，统一层不做二次消歧）。备选：每容器自持 Map（现状 table 形态）。风险：容器卸载清理依赖显式 dispose；残余风险由 Phase 2/3 容器接管的既有 useEffect 清理路径承接。
- [x] Decision D-2: **form-advanced 本地 `createItemScope` 命名冲突处理**——form-advanced 投影版（`array-field-runtime.ts:6`）保持本地名不变（projected 族不改存储形态），或改名 `createProjectedItemScope` 以消除与统一 factory 的同名异义。**执行裁定（2026-12-24）：保持本地名不变（备选 A）**——form-advanced 投影版为包内私有、统一 factory 为 flux-runtime 内部模块不跨入 form-advanced，无实际符号冲突；改名触达 6 文件 + 约 20 处测试引用，收益为零。约束：不新增公开导出、不改调用方行为语义（保持）。备选风险：改名触达 4 调用点（array-item-shared.tsx:68、array-field.tsx:95,378 及其 import），纯机械替换。
- [x] Proof: `pnpm --filter @nop-chaos/flux-runtime test -- item-scope` 转绿；`pnpm --filter @nop-chaos/flux-runtime typecheck && pnpm --filter @nop-chaos/flux-runtime build && pnpm --filter @nop-chaos/flux-runtime lint` exit 0；`packages/flux-runtime/src/index.ts` 零 diff（grep 证据：`item-scope` 不出现在 barrel）。

Exit Criteria:

- [x] 语义核心七组测试全绿（失败测试先红后绿证据齐）；`ItemScope`/`CreateItemScopeOptions` 被 `item-scope.ts` 实际消费（knip WI4 名下两项消解，`pnpm --filter @nop-chaos/flux-runtime exec knip` 或 `pnpm check` knip 段证据落 receipt）
- [x] No owner-doc update required（实现与 `state-management-kernel.md` §2.2 ItemScope 行逐字一致；若 D-1/D-2 裁定偏离 §2.2 字面，则本条改为更新 §2.2 对应句）
- [x] `docs/logs/` 更新——Phase 1 落地含 D-1/D-2 裁定时记一条决策日志；否则 "No log entry required"

## Phase 2 — table 行 scope 接管统一核心（缓存行为差分，风险最高）

Targets: `packages/flux-renderers-data/src/table-renderer/use-table-row-scope-cache.ts`、`packages/flux-renderers-data/src/table-renderer/table-data.ts`、`packages/flux-renderers-data/src/__tests__/`（新差分测试）
Skill: none

- [x] Proof: **先落表征/差分失败测试**——对现 table 行 scope 先写 characterization（在统一实现接管前捕获现行为）：同操作序列（初始化 N 行 / record 替换 / 仅 index 变化 / 行增删 / 重复 rowKey 出现与消失 / cacheKey 切换 / 卸载清理）驱动「现 `useTableRowScopeCache` 链路」与「统一 `createItemScope` 链路」，断言每次 `scope.merge` 的 changed-roots 键集合与值逐项相等、scope 创建/复用/淘汰决策逐步相等、缓存 Map 成员与快照身份（version bump 次数）相等。命令 `pnpm --filter @nop-chaos/flux-renderers-data test -- table-row-scope-differential`（统一实现未接管前新端测试红或未命中 → 记录先红证据）。
- [x] Proof: **差分步可观察状态回读断言**——每差分步追加 `scope.get('$slot')` 与 `scope.readOwn()` 两端逐项相等断言，锁定步间可观察中间态而非只比写集。
- [x] Proof: **ownerScope 身份锁定**——table 传给统一 factory 的 `ownerScope` = table renderer 的 owner scope（`ownerKey` 限定的节点 scope）；其 id 跨重渲染稳定（`ownerKey` 由 runtimeId + schema 节点身份构成，cacheKey = `ownerKey::path` 既有语义），缓存键不随重渲染漂移；差分测试含「同一 owner scope 对象跨多次 render pass 重入，缓存命中不断链」用例。
- [x] Proof: **checkableWhen 副本 parity 钉死**——`packages/flux-renderers-data/src/table-renderer/use-table-selection.ts:169` 手写的第二份 `$slot.{record,index}` payload（`{ ...row.record, $slot: { record: row.record, index: row.sourceIndex } }`）加 parity 断言：Phase 2 接管后该临时 scope payload 与统一 locals 帧（`get('$slot')` + `readOwn()`）逐项相等（不迁移实现，仅契约钉死防两份契约漂移）。
- [x] Fix: `useTableRowScopeCache` 内部改为委托统一 `createItemScope`（payload/`scopeKey`/`pathSuffix`/`isolate: true`/`source: 'row'` 语义逐字迁移：`createRowScopeId`/`createRowScopePath` 继续作为 scope 身份来源；重复 rowKey 消歧值作为 `itemKey` 传入）；`buildRowScopePayload`/`publishRowScopePayload` 的职责移入 `mergeChangedRoots`/统一 locals 帧，模块级三 Map 中 scopes/snapshots 簿记由统一缓存承接，版本计数 + `useSyncExternalStore` 快照身份机制**保留在 hook 层**（perf P3 语义不变）。
- [x] Proof: 差分测试转绿（两端逐项相等）；`pnpm --filter @nop-chaos/flux-renderers-data test` 全量复现口径绿（WI3 基线 1208 tests / 198 files；已知环境 flake 见 `docs/logs/2026/12-23.md` 披露口径，单文件重跑即绿需在 receipt 注明）；`pnpm --filter @nop-chaos/flux-react test`（table 挂载链路回归）exit 0。
- [x] Proof: `'use no memo'` 与 React Compiler 排除约束复核——若委托后该文件不再持有模块级可变缓存 + post-render 填充，评估移除 `'use no memo'`；保留与否记录实际证据（改造后以排除/不排除两态各跑一次 table 相关测试为准），不改判定逻辑本身。

Exit Criteria:

- [x] table 行 scope 行为与基线逐字节等价（差分测试为证：changed-roots 键集与值、创建/复用/淘汰决策、version bump 次数三面全等）
- [x] No owner-doc update required（`table-row-identity-and-scope-performance.md` :368-374 缓存标准未变，仅实现归属换主；若 hook 文件结构与 doc :427 渲染期副作用条款产生新张力，本条改为 doc 微调）
- [x] `docs/logs/` 更新——Phase 2 落地一条（含差分结果摘要）；否则 "No log entry required"

## Phase 3 — list/cards 接入统一核心（可缓存）

Targets: `packages/flux-renderers-data/src/list-item-view.tsx`、`packages/flux-renderers-data/src/list-renderer.tsx`、`packages/flux-renderers-content/src/cards-renderer.tsx`、`packages/flux-renderers-data/src/__tests__/`、`packages/flux-renderers-content/src/__tests__/`（item scope 缓存测试）
Skill: none

- [x] Fix: `ListItemView` 改走统一 `createItemScope`（`{ collectionPath, itemKey, index, record }`；list 模式 `itemKey` 取既有 item 身份，cards 模式同源）；`useEffect` 的 `merge({item,index})` 改 `mergeChangedRoots`；卸载改统一缓存的淘汰路径（替代裸 `helpers.disposeScope(itemScope.id)`）。跨包触达不新增公开导出（经 flux-react 内部扩展或 data 包 type-only/内部适配通道，沿 WI3 机制）。
- [x] Fix: content 包 `CardItemView`（cards-renderer.tsx:164）同构迁移——同一统一 factory + `mergeChangedRoots` + 统一淘汰路径；data/content 两 surface 行为一致（同 itemKey 缓存复用、同 changed-roots 写集）。
- [x] Proof: 新增/更新 list item scope 测试——缓存复用（同 itemKey 重渲染不重建 scope）、更新走 changed-roots（record/index 变化的写集断言）、卸载淘汰、cards 模式与 list 模式行为一致。命令 `pnpm --filter @nop-chaos/flux-renderers-data test` exit 0。
- [x] Proof: `pnpm --filter @nop-chaos/flux-renderers-data test` 全量 + `pnpm --filter @nop-chaos/flux-renderers-data typecheck && lint` exit 0；`packages/flux-runtime/src/index.ts`、`packages/flux-react/src/index.tsx` 零 diff（grep 证据）。
- [x] Proof: content 包全量 `pnpm --filter @nop-chaos/flux-renderers-content test` + `typecheck && lint` exit 0（`CardItemView` 缓存复用/changed-roots/卸载淘汰行为与 data 包一致断言）。

Exit Criteria:

- [x] list/cards item scope 走统一构造 + 缓存复用，行为回归全绿；无公开导出面变化
- [x] No owner-doc update required（§2.2 "list / cards：真 scope（可缓存，取代每 mount 建/销毁）" 即本条实现；无偏差）
- [x] `docs/logs/` 更新——与 Phase 2 合并记一条即可；否则 "No log entry required"

## Phase 4 — loop/recurse/tabs locals 结构统一 + 全容器回归

Targets: `packages/flux-renderers-basic/src/structural-loop.tsx`、`packages/flux-renderers-basic/src/structural-loop-scope-provider.tsx`、`packages/flux-renderers-basic/src/loop.tsx`、`packages/flux-renderers-basic/src/recurse.tsx`、`packages/flux-react/src/slot-frame.ts`、`packages/flux-react/src/node-renderer-resolved.tsx`（如需）、各包 `__tests__`
Skill: none

- [x] Decision D-3: **fragment 族的"统一 locals 结构"落点**——`buildSlotBindings`（structural-loop.tsx:87-123）与 fragment `$slot` frame（slot-frame.ts / node-renderer-resolved.tsx:295-308）改为经统一的 locals 基座帧构造（`{ index, record }` + `$slot` 契约 + itemData 扁平 + item/index/key 名映射），**不建 store、不建 ItemScope 实例**；`$slot.{record,index}`（table 侧已在 Phase 1 锁定）与 `$slot.{item,index,key}`（loop/recurse/tabs 侧）语义逐字保留。备选：完全不动 fragment 侧（仅 table/list 统一）——否决，因 roadmap WI4 scope 明列 "loop/recurse/tabs 保持 `$slot` fragment 形态（仅统一 `locals` 结构）"。风险：`buildSlotBindings` 的键剔除顺序（`$slot/$parent/itemName/indexName/keyName` 冲突键）是 ERP 兼容面，统一帧必须逐字保留该剔除规则（回归锁定）。**执行裁定（2026-12-24）**：统一构造落点 = flux-renderers-basic 内共享模块 `loop-locals-frame.ts`（基座帧 `{index, record}` + 名映射 + itemData 扁平，buildSlotBindings 全链经它）；flux-react 侧 `buildSlotFrame` 保持为 fragment `$slot` 帧唯一构造器不变。偏差说明：跨包共享同一构造函数不可达——flux-react 不可反向依赖 basic（依赖方向），Non-Goals 禁止 flux-react 导出面新增；$slot 双契约由 table 差分（`$slot.{record,index}`）+ loop-locals-frame.test（`$slot.{item,index,key}`）双向锁定。
- [x] Fix: 按落点统一 locals 帧构造（抽取共享构造函数于 fragment 链内部，不新增公开导出），loop.tsx/recurse.tsx/tabs 链与 node-renderer-resolved slot frame 改走同一构造；tabs 无独立行 scope 的现状不变。
- [x] Proof: loop/recurse/tabs 回归——`pnpm --filter @nop-chaos/flux-renderers-basic test` 全量 exit 0；`pnpm --filter @nop-chaos/flux-react test`（slot frame / node-renderer-resolved 链路）exit 0。
- [x] Proof: **全容器回归**（WI4 Deliverable 清单：table/list/cards/loop/combo/array/input-table/tabs）——`pnpm --filter @nop-chaos/flux-renderers-data test && pnpm --filter @nop-chaos/flux-renderers-basic test && pnpm --filter @nop-chaos/flux-renderers-form-advanced test && pnpm --filter @nop-chaos/flux-react test && pnpm --filter @nop-chaos/flux-runtime test` 全绿（projected 族经 WI3 表征测试确认零行为漂移：combo/array/input-table/object/variant 测试不改即绿）。环境 flake 按 12-23 披露口径处置并在 receipt 注明复现口径。
- [x] Proof: content 包入全容器回归链——上条命令串含 `pnpm --filter @nop-chaos/flux-renderers-content test`（cards surface），receipt 逐包记录计数。
- [x] Proof: `pnpm typecheck && pnpm build && pnpm lint` exit 0（scoped 降级口径按 Infrastructure 节，receipt 记实际口径）；`pnpm check` 对照 WI3 登记的三项既有债基线（scanner-baselines +1/+1、deps-baseline 1 循环、knip 残余）——本计划新增命中必须为零或登记；knip 段确认 `ItemScope`/`CreateItemScopeOptions` 已从未消费清单消失、其余成员仍红（WI5/WI6 owner）。

Exit Criteria:

- [x] loop/recurse/tabs locals 结构统一且 `$slot` 契约逐字保留（`$slot.{record,index}` + `$slot.{item,index,key}` 双契约回归锁定）
- [x] 全容器回归绿（八容器清单逐包 receipt）；公开导出面零变化（`pnpm --filter @nop-chaos/flux-react exec` grep 负向断言或既有 public-surface.test.ts 绿）
- [x] `docs/logs/` 更新——Phase 4 收口一条（含全容器回归计数与 knip 消费证据）；否则 "No log entry required"

## Draft Review Record

- dispatch review #review-wi4-20261223-1-9a3c71bd to smk-review-wi4
- 2026-12-23：iteration 1，共识 rejected #review-wi4-20261223-1-9a3c71bd

> 拒绝原因（2 Blocker）：① 遗漏 flux-renderers-content/src/cards-renderer.tsx:164 CardItemView（与 list-item-view 逐字同构 anti-pattern），baseline"cards 全经 ListItemView"表述错误；② 三个未登记的 item 形态 ephemeral 点（use-table-selection.ts:169 第二份 $slot 副本、use-table-lazy-children.ts:67、picker-renderer.tsx:186,259）未裁决。

- dispatch review #review-wi4-20261223-2-4d17e5c8 to smk-review-wi4
- 2026-12-23：iteration 2，共识 pass #review-wi4-20261223-2-4d17e5c8

> iteration 2 确认：content cards 全面并入 Phase 3（Targets/Fix/Proof + 六包回归链）；三 ephemeral 点全部登记 Deferred（含 Phase 2 parity Proof 钉住第二份 $slot 副本）；非阻塞三项采纳（逐差分步回读断言、ownerScope 身份锁定 Proof、Test Strategy 节）。

## Execution

- Executor: smk-exec-wi4

## Verification

- pass typecheck runId-wi4-20261223 exit=0 payload=bcd89b96b87475fae4c36b3b87d093a05ee6b851022d0a261a8acb4ae4be24f6
- pass build runId-wi4-20261223 exit=0 payload=bcd89b96b87475fae4c36b3b87d093a05ee6b851022d0a261a8acb4ae4be24f6
- pass lint runId-wi4-20261223 exit=0 payload=bcd89b96b87475fae4c36b3b87d093a05ee6b851022d0a261a8acb4ae4be24f6
- pass test runId-wi4-20261223 exit=0 payload=bcd89b96b87475fae4c36b3b87d093a05ee6b851022d0a261a8acb4ae4be24f6
- payload bcd89b96b87475fae4c36b3b87d093a05ee6b851022d0a261a8acb4ae4be24f6 base=de04a0de112b7511fbbcef5f9b69b31ba9aad872 paths=["docs/logs/2026/12-24.md","docs/plans/state-management-kernel/2026-12-24-0100-1-wi4-itemscope-unification-plan.md","docs/roadmaps/state-management-kernel-roadmap.md","packages/flux-renderers-basic/src/__tests__/loop-locals-frame.test.ts","packages/flux-renderers-basic/src/loop-locals-frame.ts","packages/flux-renderers-basic/src/structural-loop.tsx","packages/flux-renderers-content/src/cards-item-scope.test.tsx","packages/flux-renderers-content/src/cards-renderer.tsx","packages/flux-renderers-content/src/item-scope.ts","packages/flux-renderers-data/src/__tests__/item-scope-fixture.ts","packages/flux-renderers-data/src/__tests__/list-item-scope.test.tsx","packages/flux-renderers-data/src/__tests__/scope-subscription-gating.test.tsx","packages/flux-renderers-data/src/__tests__/table-b33-advanced-boundary.test.tsx","packages/flux-renderers-data/src/__tests__/table-column-resize-keyboard.test.tsx","packages/flux-renderers-data/src/__tests__/table-column-width-strategy.test.tsx","packages/flux-renderers-data/src/__tests__/table-e1b-enhancements.test.tsx","packages/flux-renderers-data/src/__tests__/table-e1c-column-widths-persistence.test.tsx","packages/flux-renderers-data/src/__tests__/table-e1c-integration.test.tsx","packages/flux-renderers-data/src/__tests__/table-e1c-nested-headers.test.tsx","packages/flux-renderers-data/src/__tests__/table-e1c-row-drag-sort-keyboard-a11y.test.tsx","packages/flux-renderers-data/src/__tests__/table-e1c-row-drag-sort.test.tsx","packages/flux-renderers-data/src/__tests__/table-fm0-resize-session-contract.test.tsx","packages/flux-renderers-data/src/__tests__/table-p3-wave-drag-viewindex.test.tsx","packages/flux-renderers-data/src/__tests__/table-row-drag-sort-persist.test.tsx","packages/flux-renderers-data/src/__tests__/table-row-scope-differential.test.tsx","packages/flux-renderers-data/src/__tests__/table-selection-checkable-scope-dispose.test.tsx","packages/flux-renderers-data/src/__tests__/use-table-controls.pagination.test.tsx","packages/flux-renderers-data/src/__tests__/use-table-controls.selection.test.tsx","packages/flux-renderers-data/src/__tests__/use-table-controls.sort-filter-expand.test.tsx","packages/flux-renderers-data/src/__tests__/use-table-controls.test-support.tsx","packages/flux-renderers-data/src/__tests__/use-table-row-scope-cache.test.tsx","packages/flux-renderers-data/src/item-scope.ts","packages/flux-renderers-data/src/list-item-view.tsx","packages/flux-renderers-data/src/table-renderer.tsx","packages/flux-renderers-data/src/table-renderer/use-table-row-scope-cache.ts","packages/flux-runtime/src/scope.ts","packages/flux-runtime/src/state-kernel/__tests__/item-scope.test.ts","packages/flux-runtime/src/state-kernel/item-scope.ts","scripts/baselines/duplicates-baseline.json","scripts/baselines/knip-baseline.json","scripts/baselines/react-compiler-bail-ledger.json","scripts/baselines/scanner-baselines.json"]
  > Verify 口径 receipt（2026-12-24）：typecheck/build/lint = 六受影响包（flux-runtime、flux-renderers-data、flux-renderers-basic、flux-renderers-content、flux-react、flux-renderers-form-advanced）逐包 exit 0；test = 同六包 scoped 全量：1684+1216+564+1144+403+669 passed（runtime/form-advanced/flux-react 各 1 skipped），全绿。`pnpm check` exit 1 仅剩 1 个已知既有红 gate（deps-baseline 的 scope-store→kernel-scope-store 循环，WI2 债）；本 diff 新命中已全部登记或修复归绿（knip re-baseline 净收缩、scanner +1/+1/+2、duplicates +3、bail ledger 行漂移 re-register、scope⇄item-scope 循环以 type-only 注入修复）。未 commit。

## Closure

- dispatch audit #audit-wi4-20261224-1-8e2f3c96 to smk-audit-wi4
- accepted #audit-wi4-20261224-1-8e2f3c96: 独立闭包审计 round 1 rejected（1 blocker：pnpm-lock.yaml 被历史会话 pnpm install 污染——overrides 丢失 + \_tmp importer 混入）→ 修正（lockfile 回退 HEAD、\_tmp package.json 改 .bak 防再拾取、scoped 复验全绿、D-1 segmentKey 精化回写 Decision）后 accepted：六包验证独立复跑全绿（runtime 1684+1skip / data 1216 / basic 564 / form-advanced 1144+1skip / content 403 / react 669+1skip；typecheck/lint/build 六包 exit 0）；table 差分逐字冻结 legacy 算法、7 步序列断言 changed-roots 键集+值/创建淘汰决策/version bump/回读；use-table-selection.ts:169 parity 钉住；ItemScope/CreateItemScopeOptions 实际消费（knip 债消解）；$slot 契约逐字锁定；零公开导出；基线登记均为真实无新红；record-note 判定无需 bug note（StrictMode 缓存竞态已有回归测试 + 日志叙述） payload=bcd89b96b87475fae4c36b3b87d093a05ee6b851022d0a261a8acb4ae4be24f6 ownership=whole-files

## Deferred But Adjudicated

### use-table-lazy-children 临时行 scope（`createScope({ record, itemKey })`）

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: `packages/flux-renderers-data/src/table-renderer/use-table-lazy-children.ts:67` 的 `helpers.createScope({ record, itemKey: rowKey })` 是一次性 action-input 载体（dispatch 后即弃，无行内表达式渲染、无缓存语义），不属于 §2.2 适用范围矩阵的任一容器形态；迁移不改变本计划任何可观察行为。
- Successor Required: `no`（reopen 触发条件：WI5 locals 模型落地时若 lazy-children action-input 需统一 locals 帧，则随 WI5 各 renderer 迁移一并收编，届时以 WI5 计划记录）

### picker-renderer 临时行 scope（`createScope({ row })` × 2）

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: `packages/flux-renderers-form-advanced/src/picker-renderer.tsx:186,259` 的 `helpers.createScope({ row })` 为 picker 选择回调的一次性求值载体（单表达式 handoff，即建即弃），同上不属于 §2.2 矩阵容器形态；`{ row }` 键名是 picker 既有 schema 面，迁移涉及契约确认而非纯统一。
- Successor Required: `no`（reopen 触发条件同上：WI5 locals/`$picker` 模型落地时随 picker renderer 迁移收编，届时以 WI5 计划记录）

### checkableWhen 行 scope 副本（`use-table-selection.ts:169`）

- Classification: `watch-only residual`
- Why Not Blocking Closure: 不作实现迁移（一次性求值 scope，无缓存面），但其 `$slot.{record,index}` payload 是统一 locals 契约的第二份手写副本——已在 Phase 2 以 parity 断言钉死（payload 与统一帧逐项相等），漂移即测试红。
- Successor Required: `no`（reopen 触发条件：parity 断言红，或 WI5 locals 落地时随 table renderer 收编统一帧构造）
