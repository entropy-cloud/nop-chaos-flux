# 状态管理使用盘点与重构分析 —— 证据附录

> 日期：2026-12-23
> 状态：analysis（调研证据，与主报告配套）
> 主报告：`docs/analysis/2026-12-23-state-store-usage-inventory-and-redesign-analysis.md`

## 2. 现有状态管理全景

### 2.1 四类 store 与接口（并不同构）

| store   | 接口              | 关键方法                                                                                                                                         | 实现                                               |
| ------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------- |
| Scope   | `ScopeStore`      | `getSnapshot/getLastChange/setSnapshot/subscribe(change)`                                                                                        | `createScopeStore`（`scope-store.ts:91`，zustand） |
| Form    | `FormStoreApi`    | `getState/subscribe/subscribeToPath(s)/subscribeToSubmitting/getPathState/getFieldState/setFieldState/setValue(s)/setPathErrors/.../batchUpdate` | `createFormStore`（`form-store.ts:47`）            |
| Page    | `PageStoreApi`    | `getState/subscribe/setData/updateData/refresh`                                                                                                  | `createPageStore`（`page-store.ts:5`）             |
| Surface | `SurfaceStoreApi` | `getState/subscribe/push/upsert/remove/setUncontrolledOpen/getUncontrolledOpen/clearUncontrolledOpen`                                            | `createSurfaceStore`（`surface-store.ts:5`）       |

**不一致点**：Scope 用 `getSnapshot/getLastChange` + `ScopeChange` 变更负载；其余用 `getState` + 无参 `listener()`；Form 有 path 级订阅（`pathListeners` + `descendantPathListeners`），Scope 没有（它靠订阅者自匹配 `scopeChangeHitsDependencies`）。

### 2.2 作用域种类与创建点（12 类）

| #   | 作用域                                     | 创建点                                                                                                                                                                                                                                                                                                                                                                                                                     | 隔离/共享                            | 数据来源                                                                                                                       |
| --- | ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| 1   | root / action root scope                   | `runtime-factory.ts:174` `createScopeRef(...)`                                                                                                                                                                                                                                                                                                                                                                             | 根                                   | 页面初始数据                                                                                                                   |
| 2   | page scope（`path: '$page'`）              | **运行时路径**：`runtime-owned-factories.ts:184-233` `createPageRuntime` 先用 `createFormStore(initialData)` 建 validation 表单 store（`:187`），经 `createValidationScopeRuntime` → `createManagedFormRuntime(existingStore)` → `store-backed-scope-adapter` 把表单 values 当成 scope（`form-runtime.ts:139-172`）；`scopeBinding:'none'`（`:264`）；**standalone 路径**才用 `createPageStore`（`page-runtime.ts:11-98`） | 根                                   | form store 的 values（不是独立 page store）                                                                                    |
| 3   | form scope（`$form` 绑定）                 | `form-runtime.ts:176-184` `createFormScopeWithBinding`（`form-runtime-status.ts:69`）                                                                                                                                                                                                                                                                                                                                      | 继承 parent                          | form store 状态 → `$form` 只读                                                                                                 |
| 4   | child scope（通用 `createChildScope`）     | `runtime-factory.ts:322`                                                                                                                                                                                                                                                                                                                                                                                                   | `isolate?`、`delegateWrites?`        | `patch` 初始数据                                                                                                               |
| 5   | **table row scope**                        | `use-table-row-scope-cache.ts:222-227`                                                                                                                                                                                                                                                                                                                                                                                     | `isolate: true`、`source: 'row'`     | `{...record, $slot:{record,index}}`（`table-data.ts:205`：id `table:ownerKey:row:rowKey`，path `${path}.rowsByKey.${rowKey}`） |
| 6   | fragment scope（fragment bindings）        | `render-nodes.tsx:432` `createChildScope(fragmentScopeParent, fragmentBindings, {isolate, pathSuffix, scopeKey, source:'fragment'})`                                                                                                                                                                                                                                                                                       | 按需 `isolate`                       | `bindings` 对象                                                                                                                |
| 7   | surface scope（dialog/drawer）             | `runtime-factory.ts:593-601`（openingScope → scope）；`use-surface-renderer.ts:141`（声明式）                                                                                                                                                                                                                                                                                                                              | `isolate?`、`source: dialog\|drawer` | dialog `data` 参数 patch                                                                                                       |
| 8   | import-bindings scope                      | `node-renderer.tsx:182-190`                                                                                                                                                                                                                                                                                                                                                                                                | `delegateWrites: true`（写穿透父）   | `importBindings`                                                                                                               |
| 9   | host projection scope                      | `runtime-host-projection-scope.ts:96`                                                                                                                                                                                                                                                                                                                                                                                      | —                                    | 投影数据                                                                                                                       |
| 10  | projected owner scope（form-advanced）     | `object-field`（`object-field.tsx:103`）、`array-field` item（`array-field-runtime.ts:19`）、`variant-field`（`variant-field-runtime.ts:44`）、`condition-builder`（`condition-builder.tsx:234`）                                                                                                                                                                                                                          | 只读/可写投影                        | 投影自 parent path                                                                                                             |
| 11  | readonly binding scope（`$form`、`$crud`） | `status-owner.ts:50` `createReadonlyScopeBinding`                                                                                                                                                                                                                                                                                                                                                                          | 投影                                 | summary getter                                                                                                                 |
| 12  | draft scope（quick-edit / editable cell）  | `table-quick-edit-controller.ts:53` `createDraftScopeStore`                                                                                                                                                                                                                                                                                                                                                                | 无 store 写                          | `rowScope` 上覆盖 field + `$slot.record.${field}`                                                                              |

**旁边还有**：`createProjectedScopeStore`（`projected-scope-store.ts`）——所有 projected/readonly 的底层支撑；`createOwnedFormStore`（`form-store-owned.ts:149`，owner 用 `ownerId::path` 前缀隔离子表单字段状态）；`createProjectedFormRuntime`/`createProjectedInlineForm`（`projected-inline-form.ts`，combo/array item 的 form 投影）；`structural-loop-scratch.ts:54`（loop `itemData` 的临时 scratch scope）；`store-backed-scope-adapter.ts`（form store ↔ scope adapter）。

### 2.3 订阅机制（6 种）

| #   | 机制                                                                                  | 消费者                                                                                                                                                            | 说明                                                                                         |
| --- | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| 1   | `scope.store.subscribe(change)` + `scopeChangeHitsDependencies(change, deps)`（手写） | `node-renderer-resolved.tsx:112-118`、`hook-subscriptions.ts:225`、`source-registry.ts:253-275`、`reaction-runtime.ts:434-442`、`renderer-reaction-handle.ts:185` | 7 处手写、重复过滤                                                                           |
| 2   | `createScopeSubscribe(scope, paths)`（`hook-subscriptions.ts:214`）                   | `useScopeSelector`（`hooks.ts:96-138`）的 `paths` option                                                                                                          | 只有 22/53 个 `useScopeSelector` 传了 `paths`                                                |
| 3   | `createScopeOwnSubscribe` / `useOwnScopeSelector`                                     | `hooks.ts:145-155`                                                                                                                                                | 只看 own snapshot                                                                            |
| 4   | `form-store.subscribeToPath(s)`（`form-store.ts:147,354`）                            | form hooks（`hook-subscriptions.ts:94-178`）                                                                                                                      | 独立 path listener 索引（`pathListeners` + 前缀 `descendantPathListeners`），与 scope 侧平行 |
| 5   | `scope-composite` 父→子转发                                                           | `scope-composite.ts:137-171`                                                                                                                                      | `parentChangeFullyShadowed` 特判                                                             |
| 6   | `useSyncExternalStore(WithSelector)`                                                  | `hooks.ts`、`node-renderer-resolved.tsx:131` 等                                                                                                                   | React 订阅包装；selector 每次可能重跑                                                        |

### 2.4 写入机制

| 写入      | 入口                                                                             | 说明                                                                                                 |
| --------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| scope 写  | `scope.update/merge/replace`（`scope.ts:179-292`）                               | `getIn` diff → `setIn` 新快照 → `setSnapshot(next, ScopeChange{paths, kind, commitId...})`           |
| 批量写    | `scope.merge`（多 key → 单 `setSnapshot`）                                       | 表格行 `publishRowScopePayload` 用 `scope.merge(changedRoots)`（`use-table-row-scope-cache.ts:122`） |
| form 写   | `FormStoreApi.setValue/setValues/setFieldState/.../batchUpdate`                  | fieldStates（path→FieldState）、values、summary、diagnostics                                         |
| action 写 | `action-adapter.ts:98,135`（setValue 等）、`openDialog/openDrawer`（`:232,303`） | `dialogData`/`drawerData` 作为 `createSurfaceScope` 的 patch                                         |
| source 写 | `data-source-runtime-utils.ts:130-142`（`targetPath` 或 `mergeToScope`）         | data-source 发布写回 scope                                                                           |
| 直接 set  | `render-nodes.tsx:458`（fragment bindings merge）                                | 直接 `store.setSnapshot`（绕过写 sanitizer 的注释在案）                                              |

### 2.5 临时变量 / 系统变量（5 套并存）

| 套  | 名字                                                                                                       | 存放方式                                                                                                                                                                                                                     | 定义/写入点                                                                                                                                                                                                                          |
| --- | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A   | `$slot.record` / `$slot.index`                                                                             | **写进 row scope 数据**（`{...record, $slot:{record,index}}`）                                                                                                                                                               | `use-table-row-scope-cache.ts:38-40` `buildRowScopePayload`；`table-body-row-rendering.tsx` 消费                                                                                                                                     |
| B   | `$form` / `$crud` / `$page`                                                                                | **只读绑定 overlay**（`createReadonlyScopeBinding`）                                                                                                                                                                         | `form-runtime-status.ts:69`（$form）、`crud-renderer.tsx:241`（$crud）、`layout.ts:22`（$page）；`injectedLocals` 声明（`form-definition.ts:187`、`crud-definition/core.ts:23`、`layout.ts:22`）                                     |
| C   | `$_crud.<id>.{query,pagination,sort,filters,selection}`、`$_picker.{selection,rows}`                       | **写进 scope 数据路径**                                                                                                                                                                                                      | `crud-renderer-ownership.ts:58-65`、`picker-state.ts:15-16`；`useScopeSelector` 以 `paths` 订阅                                                                                                                                      |
| D   | loop/recurse 的 `item/index/itemKey` **实际挂在 `$slot` 下**（`$slot.item` / `$slot.index` / `$slot.key`） | region 渲染时 `buildSlotFrame(rawBindings, outerSlotFrame)` → `renderFragment(bindings: { $slot: slotFrame })`（`node-renderer-resolved.tsx:295-308`、`slot-frame.ts:15-33`）；fragment scope 由 `render-nodes.tsx:432` 创建 | `structural-loop.tsx:87-123` `buildSlotBindings` 产出 rawBindings；**只有 `itemData` 求值的 scratch scope** 才是 top-level `{[itemName]: item, [indexName]: index}`（`structural-loop-scratch.ts:54-62`，`scope.merge`，复用单实例） |
| E   | region params（`$slot` slot-frame）                                                                        | `buildSlotFrame` → `renderFragment(bindings: { $slot: slotFrame })`                                                                                                                                                          | `slot-frame.ts`、`node-renderer-resolved.tsx:289-310`                                                                                                                                                                                |

**同一"临时变量"概念的 5 种机制**：A 写数据、B 只读 overlay、C 写数据路径、D fragment scope（`$slot` 包装）、E slot frame。且命名不统一（`$` 前缀有 `$slot/$form/$crud/$page` 但 `$_crud/$_picker` 才是"临时状态"；**loop 的 bindings 也经 `$slot`（`$slot.item`/`$slot.index`）暴露，不是 top-level `item`/`index`**——`paramsAmbient` 只是编译期符号声明 `symbol-helpers.ts:184-192`，运行时没有扁平化；只有 `itemData` scratch scope 写 top-level `{[itemName]: item}`）。

**补充校正（Explore 全量清查）**：

- list/cards 的 `itemScope`（`helpers.createScope({item,index})`，`useState` 创建 + `useEffect` 里 `itemScope.merge({item,index})` 同步，**不 isolate、不缓存，随 mount 创建/dispose**）是 top-level `item`/`index`；与 loop 的 `$slot` 是两套命名。
- `variant-field` 的 projected owner scope 有 `{value, readOnly, variant}` 顶层 payload；`object-field` 有 `{value, readOnly}`；array/combo item 有 `{value, index, record}`——**各 projected scope 的 payload 形状也不同**。

### 2.6 派生 / 求值缓存（没有统一的 computed）

| 现有可能                                                 | 位置                                  | 形态                                                          |
| -------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------- |
| `LeafValueState`（`initialized/lastValue/dependencies`） | `flux-formula/src/evaluate.ts:75-120` | 叶子缓存，依赖集手记（`ScopeDependencyCollector`）            |
| 叶子依赖收集                                             | `flux-formula/src/scope.ts:9-66`      | `createEvalContext` + collector（`recordPath` 归一化到 root） |
| `_lastPropsResult` shallowEqual                          | `node-runtime.ts:405-409`             | 节点 props 引用稳定                                           |
| `useScopeSelector(selector, equalityFn)`                 | `flux-react/src/hooks.ts:96-138`      | selector 每次重跑，靠 equalityFn 停                           |
| `resolveNodeProps` / `resolveNodeMeta` 全量重算          | `node-runtime.ts:176-432`             | 命中依赖 → 重算全部 props/meta                                |
| `createReadonlyScopeBinding` 的 version 比较             | `status-owner.ts:60-120`              | summary/extras 的 shallow version 比较                        |
| `createOwnedFormStore` 的组合缓存                        | `form-store-owned.ts:155-197`         | 按 base state 引用缓存组合结果                                |

**结论**：没有"computed / 派生值缓存层"，只有零散的手写缓存；没有统一依赖图，依赖是 root 归一化。

### 2.7 补充：18 处临时（ephemeral）scope 创建点（Explore 全量清查）

除 §2.2 的 12 类作用域外，渲染器/运行时还会**临时** `helpers.createScope(patch)`（`runtime.createChildScope(parent, patch)`），用完即 `disposeScope`：

| 位置                                               | 临时 scope 内容                                                 | 生命周期           |
| -------------------------------------------------- | --------------------------------------------------------------- | ------------------ |
| `use-table-selection.ts:169-181`                   | `{...record, $slot:{record,index}}`（`checkableWhen` 无缓存时） | `finally` dispose  |
| `use-table-lazy-children.ts:67-92`                 | `{record, itemKey}`                                             | `finally` dispose  |
| `batch-bar.tsx:103-121`                            | `{count, selectedRowKeys}`（模板求值）                          | finally            |
| `picker-renderer.tsx:186-194, 259-271`             | `{row}`（label/autoFill 行求值）                                | 立即 dispose       |
| `tree-control-sources.ts:44-66`                    | 请求 patch                                                      | 立即               |
| `condition-builder.tsx:127-136`                    | `{sourceData}`                                                  | 立即               |
| `use-select-remote-search.ts:63`                   | `{searchQuery}`                                                 | 立即               |
| `org/use-org-source.ts:68-80`                      | 请求 scope                                                      | finally            |
| `upload-field.tsx:193-204, 401-438`                | `{__uploadFile, __uploadFileRef}` / `{__deleteFile}`            | 动作完成后 dispose |
| `kanban-filter-card.ts:30-36`                      | `{card, text}`                                                  | —                  |
| `variant-field-matching.ts:56-60`                  | `{value}`（表达式 match）                                       | finally            |
| `data-source-runtime-utils.ts:93-112`              | `{payload, result, response}`（结果映射）                       | finally            |
| `api-data-source-controller-runtime.ts:268-276`    | request scope（`pathSuffix:'data-source-request'`）             | settle dispose     |
| `input-table-renderer.tsx:278-292`                 | `{rows: items}`（aggregate 表达式）                             | finally            |
| `crud-renderer-load.ts:225-228`                    | CRUD load 投影 scope（`pathSuffix:'crud-load'`）                | 生命周期           |
| `structural-loop-scratch.ts:54-62`                 | loop `itemData` 求值 scratch（**复用**，merge 重发布）          | 组件 unmount       |
| `renderer-helpers.ts:297` 的 `helpers.createScope` | 上述所有调用方的统一入口                                        | —                  |
| `renderer-helpers.ts:299` `helpers.disposeScope`   | —                                                               | —                  |

**观察**：18 处里大部分是"**一次性求值用**"（`helpers.evaluate(expr, scope)` 的临时上下文，用完即弃）——它们**不是**状态容器，只是"把若干局部变量打包成 EvalContext 喂给公式"的胶水。这类可以统一成一个**轻量 `ScopeFrame`（无 store、无订阅，只实现 EvalContext 的 `resolve/has/materialize`）**，避免走 `createChildScope`（会分配 zustand store + 注册 debug liveScope + 加入 ownedScopeDisposers）。

### 2.8 form-store 的 path 订阅机制（Explore 核实）

- `form-store.ts:61-62` 两个 listener 表：`pathListeners: Map<path, Set<listener>>`、`descendantPathListeners: Map<prefix, Set<listener>>`。
- `subscribeToPaths(paths, listener)`（`:147-189`）：对每个 path 登记 `pathListeners[path]`，并把它**所有祖先前缀**登记进 `descendantPathListeners`（所以订阅 `items.0.name` 也收到 `items` 的变更）。
- 通知：值写入 `setValue` → `diffAndNotifyValuePathWrite` → `notifyValuePathListeners(changedPaths)`：对每个 changed path 沿 `pathPrefixes` 通知 `pathListeners`，再通知 `descendantPathListeners[changedPath]`（`:221-259`，按 listener 去重）。
- 字段状态写入 `updateFieldState(path, patch)` → `notifyPath(path)`：**只通知 `pathListeners[path]`**（不做前缀/后代展开，`:322-344`）。
- `subscribe(listener)`（`:351-353`）是 zustand 整店订阅——**每次任何 state 变更都触发**；hook 在无 `path` 时 fallback 用它（`hook-subscriptions.ts:152-156`）。
- **关键事实**：form store 的 path 订阅是**手写 fan-out，不是 derived from selector**；`values`/`fieldStates` 引用整体替换，所以 `getSnapshot()` 对所有订阅者都变（靠 `useSyncExternalStoreWithSelector` 的 selector+equality 兜底）。→ 与 scope 侧的 `scopeChangeHitsDependencies` 是**两套平行机制**。

### 2.9 combo / object / array / input-table 的共享模型（Explore 核实）

- **三者都没有独立 store**：全部**按路径前缀共享父 FormStore**（`values[name]` / `values[name][index]`），通过 `createProjectedInlineForm`（`projected-inline-form.ts` → `createProjectedFormStore`/`createProjectedFormRuntime`，`detail-view/projected-form-runtime.ts:58-133`）做"相对路径 ↔ 绝对路径"翻译。
- **combo/input-table** 共用 `useArrayItemContext`（`array-item-shared.tsx:34-137`）：`itemScope = createItemScope(...)`（projected owner scope，`array-field-runtime.ts:6-44`）、`itemForm = createItemFormProxy(...)`、`itemValidationOwner = createProjectedValidationRuntime(...)`、`itemComponentRegistry`（input-table 专属，微任务 dispose）。
- **object-field**：`childScope` 是 `createProjectedOwnerScope`（`object-field.tsx:96-137`），`childForm` 是 `createProjectedInlineForm`；`projectedValue` 是本地 React state（有 transformIn/Out 时），因此 `childScope` 的 `useMemo` 依赖 `projectedValue` → **每次值变化都重建 scope 对象**（对 projected 无 store 所以只是对象重建，但会触发 body 重渲染）。
- **array-field**：array 值 `useCurrentFormState` 逐元素相等比较 → item 级 memo；每 item 的 `itemScope`/`itemForm` 由 `useMemo` 按 `[parentScope, arrayPath, index, itemKind, readOnly, itemIdentity]` 建；`itemIdentity` 稳定来自 `buildStableObjectItemKeys`。
- **`removeWhen` 求值**会为每个 item 建 throwaway `createItemScope`（`array-container-controller.ts:278-298`、`array-field.tsx:378-386`）。

### 2.10 额外复核：`page` 与 `form` 的 scope 其实是同一个 store 的两种视图

- `runtime-owned-factories.ts:184-233` `createPageRuntime`：`validationStore = createFormStore(initialData)` → `createValidationScopeRuntime` → `createManagedFormRuntime(existingStore)` → `store-backed-scope-adapter`（`form-runtime.ts:139-172`，`id: 'page-root-validation'`, `path: '$page'`, `scopeBinding: 'none'`）。
- 即 **page 的数据 = 一个 FormStore 的 `values`**；`PageStoreApi.getState` 是 `{data: store.getState().values, refreshTick}` 的包装（`runtime-owned-factories.ts:197-224`）。
- 所以"page store / form store / scope"三者不是三个独立的存储——**page 是 form store 的特例**（`scopeBinding:'none'` 的 form runtime）。

## 8. 附录：证据索引

| 主题                                                 | 位置                                                                                                                                                                                             |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ScopeStore` / `ScopeDependencySet` / `ScopeChange`  | `packages/flux-core/src/types/scope.ts:25,14,4`                                                                                                                                                  |
| `FormStoreApi`/`PageStoreApi`/`SurfaceStoreApi`      | `packages/flux-core/src/types/runtime.ts:134,324,332`                                                                                                                                            |
| scope-store/form-store/page-store/surface-store 实现 | `packages/flux-runtime/src/scope-store.ts:91`、`form-store.ts:47`、`page-store.ts:5`、`surface-store.ts:5`                                                                                       |
| `createChildScope`                                   | `packages/flux-runtime/src/runtime-factory.ts:322-360`                                                                                                                                           |
| table row scope cache                                | `packages/flux-renderers-data/src/table-renderer/use-table-row-scope-cache.ts`（`createScopeRef.current(payload, {scopeKey, pathSuffix, isolate:true, source:'row'})` :222）                     |
| row scope id/path                                    | `packages/flux-renderers-data/src/table-renderer/table-data.ts:205-212`                                                                                                                          |
| row payload `$slot`                                  | `use-table-row-scope-cache.ts:38-40`、`table-body-row-rendering.tsx`、`table-editable-cell.tsx:80-120`                                                                                           |
| list/cards item scope                                | `packages/flux-renderers-data/src/list-item-view.tsx:92`、`packages/flux-renderers-content/src/cards-renderer.tsx:164`                                                                           |
| loop bindings                                        | `packages/flux-renderers-basic/src/structural-loop.tsx:82-118`、`structural-loop-scratch.ts:54`                                                                                                  |
| combo/array item context                             | `packages/flux-renderers-form-advanced/src/array-item-shared.tsx:34`、`array-field-runtime.ts:19`、`projected-inline-form.ts`                                                                    |
| object-field                                         | `packages/flux-renderers-form-advanced/src/composite-field/object-field.tsx:103`                                                                                                                 |
| variant-field                                        | `packages/flux-renderers-form-advanced/src/variant-field/variant-field-runtime.ts:44`                                                                                                            |
| condition-builder                                    | `packages/flux-renderers-form-advanced/src/condition-builder/condition-builder.tsx:234`                                                                                                          |
| projected scope                                      | `packages/flux-runtime/src/projected-scope-store.ts`、`packages/flux-renderers-form-advanced/src/projected-owner-scope.ts`                                                                       |
| readonly binding                                     | `packages/flux-runtime/src/status-owner.ts:50`                                                                                                                                                   |
| `$form`                                              | `packages/flux-runtime/src/form-runtime-status.ts:69`                                                                                                                                            |
| `$crud`                                              | `packages/flux-renderers-data/src/crud-renderer.tsx:241`、`use-crud-query-form-scope.ts:28`                                                                                                      |
| `$page`                                              | `packages/flux-runtime/src/page-runtime.ts:62`                                                                                                                                                   |
| `$_crud.*`                                           | `packages/flux-renderers-data/src/crud-renderer-ownership.ts:58-65`                                                                                                                              |
| `$_picker.*`                                         | `packages/flux-renderers-form-advanced/src/picker-state.ts:15-16`                                                                                                                                |
| injectedLocals                                       | `packages/flux-renderers-basic/src/definitions/layout.ts:22`、`packages/flux-renderers-data/src/crud-definition/core.ts:23`、`packages/flux-renderers-form/src/renderers/form-definition.ts:187` |
| surface scope                                        | `packages/flux-runtime/src/runtime-factory.ts:593-615`、`action-adapter.ts:232,303`、`use-surface-renderer.ts:141`                                                                               |
| fragment scope                                       | `packages/flux-react/src/render-nodes.tsx:432-458`                                                                                                                                               |
| imports scope                                        | `packages/flux-react/src/node-renderer.tsx:182-190`                                                                                                                                              |
| owned form store                                     | `packages/flux-runtime/src/form-store-owned.ts:149`                                                                                                                                              |
| draft scope                                          | `packages/flux-renderers-data/src/table-renderer/table-quick-edit-controller.ts:53`                                                                                                              |
| dependency matching                                  | `packages/flux-runtime/src/scope-change.ts:196`                                                                                                                                                  |
| scope subscriber (node)                              | `packages/flux-react/src/node-renderer-resolved.tsx:107-139`                                                                                                                                     |
| useScopeSelector                                     | `packages/flux-react/src/hooks.ts:96-138`                                                                                                                                                        |
| leaf evaluation                                      | `packages/flux-formula/src/evaluate.ts:75-120`、`scope.ts:9-66`                                                                                                                                  |
| table row identity doc                               | `docs/architecture/table-row-identity-and-scope-performance.md`                                                                                                                                  |
| dependency tracking doc                              | `docs/architecture/dependency-tracking.md`                                                                                                                                                       |

**ERP 统计复现命令**（示例）：

```bash
# 路径深度统计
python3 - <<'PY'  # 在 nop-app-erp/_dump/nop-app/erp 下
import re,glob,collections
seg=collections.Counter()
for f in glob.glob('**/*.page.yaml',recursive=True):
    for m in re.finditer(r'\$\{([^}]+)\}', open(f,encoding='utf-8',errors='ignore').read()):
        e=re.sub(r"'[^']*'|\"[^\"]*\"",' ',m.group(1))
        for c in re.findall(r'(?<![\w$.])([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)', e):
            seg[c.count('.')+1]+=1
print(dict(sorted(seg.items())))
PY
```
