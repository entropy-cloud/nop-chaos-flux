# Flux 状态管理全量使用盘点与彻底重构分析

> 日期：2026-12-23
> 状态：analysis（调研分析，非设计/非计划）
> 目的：为「彻底重构整个状态管理」做前置盘点——列清 flux 现有状态管理的**全部使用场景**（含 crud、variant-field、combo、object-field、array-field、condition-builder、surface 传参、行 scope、临时变量等），在 **zustand / signal 双后端可替换** 的前提下给出统一抽象、行 scope 处理、subStore/computed 与临时变量注入的方案。
> 关联：`docs/analysis/2026-12-23-state-store-abstraction-analysis.md`（`subscribeDeps`/`watch(fn)` 抽象）、`docs/analysis/2026-12-23-zustand-baseline-optimization-analysis.md`（Z1–Z6）、`docs/analysis/2026-12-21-signal-reactivity-migration-research.md`（已归档）、`docs/architecture/dependency-tracking.md`、`docs/architecture/table-row-identity-and-scope-performance.md`、`docs/architecture/frontend-programming-model.md`

## 0. 结论先行

| #   | 问题                                                                                              | 结论                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| --- | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **ERP 实际使用中路径有几层？**                                                                    | **95% 是 1 段裸字段名**。856 个 `*.page.yaml`、~10.4k 真实 `${}` 表达式、~12.1k 标识符链：1 段 11,483（95.0%）、2 段 582（4.8%）、3 段 13（0.11%）、4 段 1（0.01%）。2 段几乎全是具名对象+字段（`voucher.isReversed`、`filterForm?.periodId`、`previewData.x`），不是深层 scope 路径；`known` 行上下文**零显式 `row.`/`record.`/`$slot.` 前缀**（全靠隐式裸字段名继承）；`name:` 位置的 1,525 个 2 段全是 record 内部展示字段（`org.name`）。**结论：路径设计按"两层封顶"优化**（见 §1.1）。 |
| 2   | **strip 到最底：flux 现在有几种"作用域/存储"形态？**                                              | **12 种 scope 创建点 + 7 种"类 scope"包装**（projected/readonly/draft/host）。（证据附录 §2.2）                                                                                                                                                                                                                                                                                                                                                                                              |
| 3   | **订阅机制有几种？**                                                                              | **6 种**并行：① `scope.store.subscribe(change)+scopeChangeHitsDependencies`（手写 7 处）② `createScopeSubscribe(paths)`（`useScopeSelector` 的 `paths`）③ `scope.store.subscribe` 无过滤 ④ `form-store.subscribeToPath(s)`（独立 path listener 索引）⑤ `scope-composite` 父→子转发 ⑥ `useSyncExternalStore` 包装。（证据附录 §2.3）                                                                                                                                                          |
| 4   | **临时/系统变量有几种？**                                                                         | **5 套并存**：`$slot`（表行 payload + slot-frame）、`$form/$crud/$page`（`injectedLocals` 绑定）、`$_crud.*` / `$_picker.*`（写进 scope 数据的路径）、loop 的 `item/index/itemKey`（fragment bindings）、region params `$slot`。（证据附录 §2.5）                                                                                                                                                                                                                                            |
| 5   | **有没有"派生/computed"能力？**                                                                   | **没有统一的**。有的是零散缓存：`LeafValueState`（formula 叶子缓存）、`_lastPropsResult`（shallowEqual）、`useScopeSelector`（selector 每次都跑）。（证据附录 §2.6）                                                                                                                                                                                                                                                                                                                         |
| 6   | **能不能统一成"一个最小状态内核 + zustand/signal 双后端 + 行 scope + subStore + 临时变量注入"？** | **能**（§5）。推荐三层：**StateKernel**（get/set/watch/computed/batch）→ **ScopeView**（child/projected/readonly 三态统一）→ **Locals 注入**（只读 computed 视图，不写数据路径）。关键是语义统一到 **watch(fn) 的依赖精确**，信号后端才能无缝接入。                                                                                                                                                                                                                                          |
| 7   | **重构范围/成本**                                                                                 | 大（跨 flux-runtime / flux-react / flux-renderers-form-advanced / flux-renderers-data / flux-renderers-basic）。**必须先冻结 §5.1 内核契约**，否则又是"改一半留一半"。分 5 个包，见 §6。                                                                                                                                                                                                                                                                                                     |

## 1. 调研方法与数据

### 1.1 ERP 真实 schema 实测（nop-app-erp，856 个 `*.page.yaml`）

> 口径：`yaml.BaseLoader` 解析全部 856 文件（488 `type: page` + 368 `type: picker`）；表达式解析剔除字符串字面量、`${'$'}` GraphQL 转义与调用后缀；独立复算（见 §8 复现命令）与 Explore 深查两次一致（±0.3%）。

| 指标                                                                | 数值                                                                   |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| 页面 schema 文件                                                    | 856（488 page + 368 picker）                                           |
| 含 `${...}` 的文件                                                  | 582                                                                    |
| `${...}` 表达式出现                                                 | 10,694（其中 315 是 `${'$'}` GraphQL 转义 → 真实 ~10,379）             |
| 不同表达式体                                                        | 2,078                                                                  |
| 标识符链总样本（去字符串/方法调用后缀后）                           | ~12.1k                                                                 |
| **1 段（`foo`）**                                                   | **11,483 — 95.0%**                                                     |
| **2 段（`foo.bar` / `foo?.bar`）**                                  | **582 — 4.8%**                                                         |
| 3 段                                                                | 13 — 0.11%                                                             |
| 4 段                                                                | 1 — 0.01%（`refCount.data.ErpMdMaterial__countReferences.length`）     |
| `name:` 位置的 2 段（`org.name`/`material.name`/…）                 | 1,525（12.4% of column names；全部是 record 内部字段，不是作用域路径） |
| `${}` 中 `row.` / `record.` / `$slot.` / `$record.` / `scope.` 前缀 | **0**（行上下文全靠**隐式裸字段名**）                                  |
| `$` 系统变量前缀（`$crud/$form/$slot/$page`）                       | **0**（ERP schema 不直接用系统变量，全由渲染器内部消费）               |
| 箭头函数局部变量（`.map(x => ...)` 等）                             | 32 处（`item` 12、`s` 11、`r` 10、`a` 3、`n` 3 …）                     |
| 可选链 `?.` 表达                                                    | 334                                                                    |

**2 段链的构成**（占比最高的一类）：`voucher.isReversed`(56)、`voucher.postingType`(28)、`filterForm?.startDate/endDate`(30+30)、`voucherLinkData?.total`(28)、`step1Form?.disposalAmount`(8)、`period.status`(8)、`previewData.x`、`dataObj.items` 等——**全是"具名对象 + 字段"**，不是深层 scope 路径。

**行上下文（关键发现）**：`columns` 子树里 89.4%（9,563/10,694）的表达式位于表格列内；列 `cell.text` 表达式 56.3% 引用**兄弟列的裸字段名**（`docStatus`、`status`、`status_label`...）；`tpl` 48.4%；列按钮子树 56.0%。95% 的表达式是**隐式裸字段名**，没有任何显式 `row`/`record`/`$slot` 前缀。

**ERP 页面的组件使用频次（top）**：`loadAction` 5487、`pickerSchema` 4167、`pickerPopup` 4159、`dialog` 4141、`dynamic-renderer` 3773、`fieldset` 3337、`includeScope` 3285、`hiddenFieldPolicy` 3058、`page` 1868、`form` 1426、`submitScope: surface` 1306、`openDialog` 1156、`crud` 915、`dependsOn` 847（**全部值 = `__crud_load__`**，非依赖语义）、`openDrawer` 206、`array-editor` 101、`table` 62、`tabs` 58、`each` 9、`input-table` 2、`list` 2、`drawer`/`loop`/`recurse`/`variant`/`combo`/`object-field`/`array-field`/`condition-builder` 均为 **0**。

**其他关键事实**：

- `visible:` 3,925 次（其中仅 367 是 `${}`）；`onEvent` 116（`change` 94、`click` 17、`blur` 5）；`visibleWhen`/`disabledWhen`/`when`/`reaction`/`onChange` = 0（**reactive 原语在 ERP 里几乎不用**）。
- `setValue` 通过 `onEvent.change.actions[].actionType: setValue` 出现 104 次（88 在 array-editor 行内，从裸兄弟字段算派生值）；`submitOnChange` 312。
- **弹层传参**：64 个 `open*` 带 `args.data`（35 个把 `data.<key>` 映射到内层 queryForm 的 `filter_<key>`；42 个 `name: main` 的嵌套 `aside` form 指向 `crud-grid`）；861 个 dialog `loadAction.url` 用 `${id}`（依赖**行 scope 继承**）；`args.data` 共 64 个；跨 scope 引用集中 `filterForm`(135 次/24 文件)、`step1Form`(16)、`actionForm`(6)。
- **diag**：`pickerPopup` 4,159 全是 `type: dialog`；`pickerSchema` 3,773 是 `dynamic-renderer` 加载外部 `picker.page.yaml`（URL 无表达式）。
- **嵌套**：82 `crud` 在 dialog/form 内、55 `table` 在 form 内、101 `array-editor` 在 form 内、14 `crud` 在 crud+form 内；嵌套 `each` 仅 1 例（`crm/ErpCrmActivity/calendar.page.yaml:59,69`，内外层都用裸字段名 → **有 shadowing 风险**）。

> **对路径设计的三条启示**：
>
> 1. **95% 是 1 段裸字段名** → 不要为深路径做过度优化；**两层封顶**足够（表单 1 层 / 行 1 层；`$slot` 属于 locals，不算路径层）。
> 2. **行 scope 是隐式继承的**（列 cell / 列按钮 / 从行按钮打开的 dialog 都直接读裸字段名；`${id}` 在 dialog loadAction 里靠继承）——任何重构都必须保持"行字段裸名可达"，不能要求显式 `row.x`。
> 3. **数据源 + 弹层传参 + scope 透传是绝对主力**（`loadAction`/`pickerPopup`/`openDialog`/`includeScope`/`submitScope: surface`/`args.data`）——重构必须优先保证它们；`dependsOn` 在 ERP 里只是 `__crud_load__` 标记（非依赖语义）。

### 1.2 flux 源码全量清查（命令与计数）

| 统计                                                    | 数值/位置                                                                                                                                                                           |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 4 类 store 接口                                         | `ScopeStore`（`packages/flux-core/src/types/scope.ts:25`，4 方法）、`FormStoreApi`（`types/runtime.ts:134`，~20 方法）、`PageStoreApi`（`:324`，5）、`SurfaceStoreApi`（`:332`，7） |
| `scope creation` 调用点                                 | ~38 处（`createChildScope(` 12 处、`createScopeRef(` 3 处、`helpers.createScope` 覆盖）                                                                                             |
| 类 scope 包装（projected/readonly/draft/host）          | ~22 处（`createProjectedScopeStore`、`createProjectedScopeHelpers`、`createProjectedOwnerScope`、`createReadonlyScopeBinding`、`createDraftScopeStore`）                            |
| `.subscribe(` 调用点（runtime+react+renderers，非测试） | 43 处                                                                                                                                                                               |
| `.createScope(` 临时作用域调用点                        | 15 处                                                                                                                                                                               |
| `scopeChangeHitsDependencies` 手写消费点                | 7 处（`node-renderer-resolved.tsx:113-114`、`hook-subscriptions.ts:225`、`source-registry.ts:275`、`reaction-runtime.ts:442`、`renderer-reaction-handle.ts:185`）                   |
| `useScopeSelector` 调用点                               | 53 处（仅 22 处带 `paths` hint）                                                                                                                                                    |
| form hooks 调用点                                       | 28 处                                                                                                                                                                               |
| zustand store 实现                                      | 4 个 `create*Store`（scope/form/page/surface，均为 zustand/vanilla）                                                                                                                |

## 2. 现有状态管理全景（证据附录）

> 现有 store / 作用域 / 订阅 / 临时变量 / 派生缓存的**完整盘点**（12 类作用域、7 种类 scope 包装、6 种订阅机制、5 套临时变量、18 处 ephemeral scope、form-store path 订阅、combo/object/array 共享模型、page=form store 特例）见配套证据附录：`docs/analysis/2026-12-23-state-store-usage-inventory-and-redesign-evidence.md`。
>
> 关键数字摘要：4 类 store 接口（`ScopeStore`/`FormStoreApi`/`PageStoreApi`/`SurfaceStoreApi`，形状不同构）· ~38 处 scope 创建点 · ~22 处 projected/readonly/draft 包装 · 43 处 `.subscribe(` · 7 处手写 `scopeChangeHitsDependencies` · 53 处 `useScopeSelector`（仅 22 带 `paths`）· 15 处 `helpers.createScope` 临时作用域。

## 3. 场景矩阵（全量盘点）

> 列含义：作用域形态 / store / 订阅 / 写入 / 临时变量 / 关键文件。

| 场景                                             | scope 形态                                                                    | store                         | 订阅                                                          | 写入                                                                 | 临时变量                              | 关键点                                                                               |
| ------------------------------------------------ | ----------------------------------------------------------------------------- | ----------------------------- | ------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------ |
| **root/page**                                    | root + page scope (`$page`)                                                   | page store + scope store      | `useScopeSelector` / node-resolver                            | 初始数据 + `refresh()`                                               | `$page`                               | `runtime-factory.ts:174`, `page-runtime.ts:62`                                       |
| **form（顶层）**                                 | form scope（`$form` binding）                                                 | form store + scope store      | form hooks `subscribeToPath(s)`                               | `setValue(s)` / `batchUpdate`                                        | `$form`                               | `form-runtime.ts:176`                                                                |
| **field（表单字段）**                            | 共享 form scope（不建子 scope）                                               | form store                    | `useCurrentFormFieldState`/`useFieldError`/`useScopeSelector` | `setValue`（`field-handlers.tsx`）                                   | —                                     | 28 处 form hook 调用                                                                 |
| **table row**                                    | row scope（isolate，`source:'row'`）                                          | scope store（每行一个）       | `useScopeSelector` / `helpers.evaluate`                       | `scope.merge(changedRoots)`                                          | `$slot.{record,index}`                | `use-table-row-scope-cache.ts`、`table-body-row-rendering.tsx`                       |
| **list / cards item**                            | item scope（`helpers.createScope({item,index})`，每 item 一个）               | scope store                   | 同上                                                          | `itemScope.merge({item,index})`（effect）                            | `item` / `index`                      | `list-item-view.tsx:92`、`cards-renderer.tsx:164`                                    |
| **loop / recurse**                               | fragment scope（bindings，可 isolate）                                        | scope store                   | 结构循环上下文                                                | bindings 变更                                                        | `item/index/itemKey`                  | `structural-loop.tsx`、`render-nodes.tsx:432`                                        |
| **tabs item**                                    | fragment scope（`bindings:{item,index,key}`，`pathSuffix: items.N`）          | scope store                   | —                                                             | bindings                                                             | `item/index/key`                      | `tabs-utils.tsx:76`                                                                  |
| **combo**                                        | projected item scope（`createItemScope`）+ projected form runtime             | form store（子）+ scope store | item 内 form hooks                                            | `parentScope.update(`${itemPrefix}.${key}`)`                         | `index`/`record`                      | `combo-renderer.tsx`、`array-item-shared.tsx:34`、`array-field-runtime.ts`           |
| **array-field / array-editor**                   | 同上（projected item scope）                                                  | 同上                          | 同上                                                          | 同上                                                                 | `index`/`record`                      | `array-item-shared.tsx`、`projected-owner-scope.ts`                                  |
| **input-table**                                  | projected item scope（同上）+ `helpers.createScope({rows})` for aggregate     | form store + scope            | form hooks                                                    | `parentForm.setValue`                                                | `rows`（aggregate scratch）           | `input-table-renderer.tsx:284`、`input-table-row.tsx:131`                            |
| **object-field**                                 | projected owner scope（`getValue/setValue/getNestedValue`）                   | —                             | `useScopeSelector`                                            | `parentScope.update(name)`                                           | `value`/`readOnly`                    | `object-field.tsx:103`                                                               |
| **variant-field**                                | projected owner scope（`variant` extra payload）+ projected form proxy        | 同上                          | `useScopeSelector`（2 处）                                    | `parentScope.update(name)`                                           | `value`/`variant`/`readOnly`          | `variant-field-runtime.ts:44`                                                        |
| **condition-builder**                            | projected owner scope（每个条件项的 value）                                   | —                             | —                                                             | `parentScope.update`                                                 | `field/op/disabled`                   | `condition-builder.tsx:234`                                                          |
| **key-value**                                    | 共享 form scope                                                               | form store                    | form hooks                                                    | `setValue`                                                           | —                                     | `key-value.tsx`                                                                      |
| **picker**                                       | picker 自身 scope（`$_picker.selection/rows`）+ popup surface scope           | scope store                   | `useScopeSelector`（`paths: ['$_picker.selection']`）         | `scope.update('$_picker.selection', ...)`                            | `$_picker.selection`、`$_picker.rows` | `picker-renderer.tsx:141,334`、`picker-state.ts`                                     |
| **dialog / drawer（surface）**                   | surface scope（`openingScope` → `scope`，isolate?，`source: dialog\|drawer`） | scope store                   | 节点/表单订阅                                                 | `createSurfaceScope('dialog', ctx, dialogData, isolate)`；`dialogId` | `dialogId`/`drawerId`                 | `action-adapter.ts:232,303`、`runtime-factory.ts:593`、`use-surface-renderer.ts:141` |
| **data-source**                                  | 共享 scope（`targetPath` 或 `mergeToScope`）                                  | scope store                   | `source.store.subscribe` + `scopeChangeHitsDependencies`      | `scope.update(targetPath)` / `scope.merge(data)`                     | `statusPath`                          | `source-registry.ts:253-275`、`data-source-runtime-utils.ts:130-142`                 |
| **reaction**                                     | 共享 scope                                                                    | scope store                   | 同上（`dependsOn` 优先）                                      | 触发 action                                                          | —                                     | `reaction-runtime.ts:434-442`                                                        |
| **fragment（fragmentBindings）**                 | child scope（`source:'fragment'`，可 isolate）                                | scope store                   | —                                                             | `setSnapshot`（merge bindings）                                      | bindings 键                           | `render-nodes.tsx:432-458`                                                           |
| **imports scope**                                | child scope（`scopeKey: node.id:imports`，`delegateWrites:true`）             | scope store                   | —                                                             | 写穿透父                                                             | 导入符号                              | `node-renderer.tsx:182`                                                              |
| **host projection**                              | child scope（`scopeLabel`，`pathSuffix`）                                     | scope store                   | `useHostScope`                                                | 只读                                                                 | —                                     | `runtime-host-projection-scope.ts:96`                                                |
| **form-owned（嵌套表单）**                       | `createOwnedFormStore`（`ownerId::path` 前缀）                                | base form store + overlay     | 同上                                                          | `setValue`（re-encoded path）                                        | —                                     | `form-store-owned.ts:149`                                                            |
| **projected inline form（combo/array/variant）** | `createProjectedFormRuntime`（`prefixPath`）                                  | 投影 form store               | 同上                                                          | `parentForm.setValue`                                                | scalar alias `value`                  | `projected-inline-form.ts`                                                           |
| **scope-composite**                              | 子 scope 订阅 own+parent                                                      | —                             | 父变更转发（含 shadow 特判）                                  | —                                                                    | —                                     | `scope-composite.ts:137-171`                                                         |
| **nop-debugger**                                 | 读 scope store 快照                                                           | —                             | `liveScopeStores` 注册表                                      | 只读                                                                 | —                                     | `debug-instrumentation.ts:15-49`                                                     |
| **draft scope（quick-edit/editable cell）**      | `createDraftScopeStore`（无写）                                               | —                             | `subscribe`                                                   | `publish(change)`                                                    | `$slot.record.${field}` override      | `table-quick-edit-controller.ts:53`                                                  |

## 4. 问题诊断（为什么必须重构，而不是继续打补丁）

1. **两套并行的依赖/通知模型**：scope 侧 `ScopeChange` + `scopeChangeHitsDependencies`（root 归一化、订阅者自匹配）与 form 侧 `subscribeToPath(s)`（前缀索引）完全独立；再叠加 7 处手写 `scopeChangeHitsDependencies` 调用。任何"依赖精确"的优化都要改 6 处，彼此可能漂移。
2. **7 种"类 scope"包装**：`createProjectedScopeStore`、`createProjectedOwnerScope`、`createReadonlyScopeBinding`、`createDraftScopeStore`、`createProjectedFormRuntime`、`createOwnedFormStore`、`createStoreBackedScopeAdapter`——各自实现"读 projection / 写转发 / snapshot 缓存"，语义细节不同（`readOwn` vs `readVisible`、是否可写、抛错语义）。**同一种能力（"把 parent 的某个子区域投影成一个 ScopeRef"）被写了 4 遍**。
3. **同一"临时变量"概念的 5 种机制**（证据附录 §2.5），命名分裂（`$slot`/`$form`/`$crud`/`$_crud`/`$_picker`/loop `item,index`）。
4. **项级 scope 的 4 套实现**：table row（cache by rowKey，isolate）、list/cards item（`helpers.createScope({item,index})` + effect merge）、loop（fragment bindings）、combo/array/input-table（projected owner scope + projected form）。同一诉求（"给一个 item 一个含 `$slot/{index,record}` 的作用域"）4 种写法。
5. **没有统一 computed**：`useScopeSelector` 每次 selector 全跑（53 处、仅 22 处带 path hint）；节点解析重算全部 props/meta；`LeafValueState` 手写依赖集；没有"读路径→重算→等值剪枝"的统一层。
6. **订阅扇出 O(N)**：每次 `scope.update` 通知全部订阅者（`NodeRendererResolved` × 节点数 + 各种订阅者），各自跑 `scopeChangeHitsDependencies`——`zustand-baseline-optimization-analysis` 的 Z1/Z3 还没做。
7. **路径粒度/语义不统一**：`normalizeRootPath`（root 归一化）、`parsePath`、`normalizePathsForMatch`、`normalizePathForMatch` 等 4 个归一化函数；`scope-change.ts` 已有 `WeakMap` 缓存 + 单段快速路径，但"精确 vs root"语义分散在 `dependency-tracking.md`。
8. **surface 传参靠"scope 初始 patch"**：`openDialog/openDrawer` 的 `data` 是一次性 `createSurfaceScope` patch；没有"响应式参数"通道（opening scope + scope 两层每次 open 都新建）；`submitScope: 'surface'`（ERP 1306 次）意味着 form 写 surface scope——耦合在 scope 初始值上。

## 5. 目标：统一状态管理内核（彻底重构）

> 核心主张：**先用一个最小状态内核把「读 / 写 / 依赖精确监听 / 派生 / 注入」四件事定死，再让 zustand 和 signal 都实现这个内核**——上层（scope、renderer、hooks）只按内核契约写。

### 5.1 最小内核契约（StateKernel）

```ts
// 概念层（脱离 React；可 zustand、可 signal）
interface StateKernel {
  // 读（值，非订阅）
  get<T>(key: StateKey): T;
  // 写（带批量边界）
  set<T>(key: StateKey, value: T): void;
  update(key: StateKey, patch: Partial<...>): void;
  batch(fn: () => void): void;
  // 依赖精确的订阅 —— 核心抽象（见 2026-12-23-state-store-abstraction-analysis.md）
  subscribeDeps(deps: readonly StateKey[], listener: () => void): () => void;
  // 自动收集依赖的 watch（fn 里调 get 时自动记录）
  watch<T>(fn: () => T, listener: (next: T, prev: T) => void, equals?: (a: T, b: T) => boolean): () => void;
  // 派生（subStore / computed）
  computed<T>(fn: () => T, equals?: (a: T, b: T) => boolean): Computed<T>; // Computed<T>.get()/subscribe()
}
```

**内核只 4 个概念**：`key`（最小可寻址单元，path string 或 field id）、`get/set`、`subscribeDeps/watch`（依赖精确）、`computed`。

- **zustand 后端**：`get/set` → `store.getState/setState`；`subscribeDeps` → 现有 `scopeChangeHitsDependencies`；`watch` → 一次求值用 `ScopeDependencyCollector` 收集读路径；`computed` → 按 deps 缓存 + `equals` 剪枝。
- **signal 后端**：`get/set` → `signal()`；`subscribeDeps`/`watch` → `computed/effect`；`computed` → `computed()`。**上层零改动**。

> 这是 `2026-12-23-state-store-abstraction-analysis.md` 的 `subscribeDeps`/`watch(fn)` 的完整形态；内核接口就是那次讨论的"调用层抽象"。

### 5.2 ScopeView：把 12 种作用域 + 7 种包装归一成 3 个概念

| 概念                    | 语义                                                                                                                                            | 取代                                                                                                                          |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| **Scope（真实/child）** | 拥有独立 store（或投影到 own 路径）；`get/has/readOwn/readVisible/update/merge/replace`；`parent` 回退、`isolate` 截断、`delegateWrites` 写转发 | `createChildScope`、`scope-composite`、`createDraftScopeStore`                                                                |
| **ProjectedScope**      | 把 parent 的某个**路径区域/值**投影成 ScopeRef：`readOwn=projection()`、`setValue→parent.write(path)`                                           | `createProjectedScopeStore` + `createProjectedOwnerScope` + `createProjectedFormRuntime`（**合并为 1 个**，用路径映射参数化） |
| **ReadonlyBinding**     | 只读 overlay（`$form/$crud/$page`、`$crud` query-form scope）                                                                                   | `createReadonlyScopeBinding`（归入 ProjectedScope 的只读特例）                                                                |

**统一后**：`object-field`/`array-item`/`combo`/`variant-field`/`condition-builder`/`form-owned`/`array-field` 都只是 **ProjectedScope（路径映射）**的不同参数，不再各写一份读投影/写转发的样板。

### 5.3 行/项 scope（item scope）统一 —— 回应"行 scope 怎么办"

**现状 4 套实现 → 统一为 `ItemScope` 配方**：

```ts
createItemScope(ownerScope, {
  collectionPath,      // e.g. 'tableData' / 'lines'
  itemKey,             // rowKey / item id / index fallback
  index,               // source index
  record,              // item value
  isolated?: true,     // 默认 true（行级隔离）
  locals?: { index, record } // 映射到 $slot 或配置名
}): ScopeRef
```

- **payload 固定**：`{ ...record, $slot: { record, index } }`（沿用 `table-row-identity-and-scope-performance.md` 的 `$slot` 契约；list/cards/loop 的 `item/index` 保留为 schema 兼容名，由 `locals` 映射决定）。
- **缓存与更新**：每个 owner（表/list/loop/array）一个 `Map<itemKey, ScopeRef>`，按 `itemKey` 复用；更新走 **差量 merge（`publishRowScopePayload` 的 changed-roots 逻辑）** 而不是重建；结构变化（增删/排序）只创建/销毁变化的行。
- **隔离**：默认 `isolate: true`（行不能读父字段，除非通过 `$slot`/显式 bindings）；是否允许 `delegateWrites` 由 owner 决定。
- **`instancePath`/`instanceKey`**：`rowKey` 保持稳定身份（`${rowRepeatedTemplateId}:${itemKey}`）；index 仅作位置（`sourceIndex`）。
- **table / list / cards / loop / combo / array-field 全部走这一个函数**（table 只是多了 column/visible-column 专属逻辑，scope 创建不再是它的私有代码）。
- **临时变量怎么注入**：`$slot.record/$slot.index` 作为 item scope 的**保留局部绑定**（`locals` 由 `createItemScope` 写入 payload），而不是业务字段；`item/index`（loop 默认）用同一 `locals` 机制（当 `itemName`/`indexName` 自定义时改键名）。

**为什么 `$slot` 归 locals 而不是数据字段**：`$slot` 现在混在 payload 里（`{...record, $slot}`）导致 `readOwn()` 返回的数据被污染，且 `scope.merge` 时 `changedRoots` 需特判 `$slot`。归为 **locals（只读 computed 视图）**后：`readOwn()` 只含业务字段；`$slot` 通过 `get('$slot')` 的局部视图读取（`computed` 缓存），`diff` 只比业务字段。

**现状对照（Explore 核实，供 W3 设计参考）**：

- **table**：唯一真正建 store 的行 scope（`isolate:true`、`source:'row'`、payload `{...record,$slot}`、**按 rowKey 缓存复用**、update 走 `scope.merge(changedRoots)`（只比 record 根 + index））→ 这是 W3 的目标形态，但**缓存/复用逻辑在 table 私有模块**（`use-table-row-scope-cache.ts` 模块级 `tableRowScopeCaches`）。
- **list/cards**：`helpers.createScope({item,index})`（`useState` 一次 + `useEffect` 里 `itemScope.merge({item,index})`）→ **不 isolate、不缓存**（每 item mount 建/dispose），top-level `item/index`。
- **loop/recurse**：**无 per-item scope** —— 用 `$slot.{item,index,key}`（`SlotFrame`）经 fragment scope 传递；`itemData` 求值用**复用单实例** scratch scope（`structural-loop-scratch.ts:54-62`，merge 重发布）。
- **combo/array/input-table**：**无独立 store** —— itemScope 是 `createItemScope` 的 **projected owner scope**（不建 store，读写直接转发 `parentScope`/`parentForm` 的 `${arrayPath}.${index}` 路径）；`itemForm` 是 `createItemFormProxy` 投影。
- **object-field / variant-field / condition-builder**：projected owner scope（payload `{value, readOnly}` / `{value, readOnly, variant}` / `{...}`）；`variant-field` 的 projected scope 在 `activeKey` 切换时重建（`useMemo` 依赖 activeKey）。
- **tabs**：不建 scope，`bindings:{item,index,key}` → `$slot` fragment。

**归纳**：6 种容器里只有 **table 是"真行 scope + isolate + 缓存"**，list/cards 是"真 scope 不缓存"，loop/tabs 是"纯 fragment bindings"，combo/array/input-table/object/variant 是"projected（无 store）"。**统一 `createItemScope` 的要点**：决定哪些容器值得真 scope（table 已证），哪些保持 projected（combo 等，因为它们的值本就在父 form 的 `values[name][i]` 里，projected 更省）；loop/tabs 的 `$slot` 与行 `$slot` 合并为同一 `SlotFrame`。

### 5.4 subStore / computed（派生值）—— 回应"类似 computed 的 subStore"

**新增 `DerivedCell`（computed 的载体）**：

```ts
const total = scope.computed(() => getIn(scope.readOwn(), 'items').reduce(...), equals);
total.get();            // 读值（首次/失效后重算）
total.subscribe(cb);    // 依赖精确：只有它读的 path 变了才 cb
```

- **实现**：`computed` 内部 `watch(fn)` 收集读到的 path（拉式：首次 `get()` 时求值并记依赖）；源写 → 失效 → 下次读重算 → `equals` 相等则**不通知下游**（等值剪枝）。
- **用途**：
  - 节点 props/meta 解析：`nodePropsComputed = scope.computed(() => resolveNodeProps(node, scope, state))`；
  - `useScopeSelector`：内部换成 `watch` 自动收集 selector 读路径（Z2 的正式形态），不再依赖人工 `paths`；
  - 行内计算：`subtotal = scope.computed(() => getIn(record,'price') * getIn(record,'qty'))` 挂到 **item scope**（行级 subStore）；
  - `$form/$crud/$page/$slot` 等 **locals 全部是 computed 视图**（Value 变化自动 ref 更新）。
- **不是 signal 依赖图**（阶段 A）：`computed` 只是"依赖集 + 缓存 + 等值比较"，依赖是路径（root 归一化或精确），没有拓扑排序/无环标记——拓扑与剪枝留给阶段 B 的 signal 后端（同一 `computed` 契约）。
- **命名**：`scope.computed` 或独立模块 `createComputed(scope, fn, equals)`；`subStore` 作为 computed 列表 + 可选本地状态（`scope.local({ count: 0 })`，行内 draft 的通用形态，替代 `createDraftScopeStore`）。

### 5.5 临时变量（locals）注入模型 —— 统一 5 套为 1 套

```ts
interface ScopeLocals {
  readonly $slot?: SlotFrame;       // $slot.record/index/...
  readonly $form?: FormSummary;     // 只读 View
  readonly $crud?: CrudSummary;     // 只读 View
  readonly $page?: PageSummary;
  readonly $picker?: PickerState;   // $_picker.* 改名为 $picker.*
  readonly $_pickerSelection?: ...; // 兼容别名（如保留）
  // 自定义：loop item/index/itemKey 通过 bindings 参数注入
}
```

统一规则：

1. **locals 是只读/可写视图，不是数据路径**：`.get('$crud')` / `.get('$form')` 等走 `computed` 视图；`readOwn()` 不含它们（或含，但隔离语义明确）。
2. **可变的本地状态（`$_picker.selection`、`$_crud.<id>.query`）是 `scope.local`（local state cell）**：它有自己的 `watch`/`set`，但**不写进业务 snapshot**——避免与业务字段混在一起、避免 `diff`/`merge` 全量遍历。
3. **`injectedLocals`（`RendererDefinition`）成为"该 renderer 提供给子树的 locals 声明"**（already partially exists: `$page`/`$crud`/`$form`）→ 编译期符号表检查仍通过；运行时由 scope 的 locals 层提供。
4. **命名规范**：系统/注入变量统一 `$` 前缀（`$form/$crud/$page/$slot/$picker`），本地状态用 `$_*` 作为 schema 兼容名（`$_picker.selection`），**禁止渲染器自定义新前缀**；loop 的 `item/index/itemKey` 是 bindings（不是 locals），保留。
5. **`slotFrame`（region params）与 `$slot`（行）合并为同一 `SlotFrame` 机制**：`buildSlotFrame` 已存在（`slot-frame.ts`）——统一用 `$slot` 的 `{ ...params, $parent }` 结构；行 payload 不再单独造 `$slot` 币。

### 5.6 surface 传参统一

- 现状：`openDialog/openDrawer` → `createSurfaceScope(kind, ctx, dialogData, isolate)`（两次 `createChildScope`：opening → scope）；`data` 是 initial patch；`submitScope: 'surface'` 让表单写 surface scope。
- 目标：`scope.surface(kind, { params, data, isolate })` 返回一个 surface scope；**params 变成只读 locals（`$surface.params`）**，`data` 变成可写初始数据；opening/closing 只用 scope 生命周期管理（不需要两层 scope）；`dialogId`/`drawerId` 归 locals（不写数据路径）。
- 声明式 surface（`use-surface-renderer.ts:141`）与命令式（`action-adapter.ts`）走同一 `createSurfaceScope` 函数；`openingData` 同 `data`。

### 5.7 订阅内核：从"广播 + 自匹配"到"依赖精确"

- 阶段 A（zustand 实现）：把 `subscribeDeps`/`watch` 做进 kernel，内部用已有 `scopeChangeHitsDependencies` + 路径索引；**先做 Z1/Z3（订阅者↔root 索引）**——把扇出从 O(N) 降到 O(命中)。
- 阶段 B（signal 实现）：同一 `subscribeDeps`/`watch` 内部换成 `signal/computed/effect`，**调用方零改动**。
- 各消费者统一改走 `watch`：`NodeRendererResolved`、`useScopeSelector`、`source-registry`、`reaction-runtime`、`renderer-reaction-handle`、`hook-subscriptions`——删除 7 处手写 `scopeChangeHitsDependencies`。

### 5.8 内核与现有 store 的映射（保留接口，替换内部）

- `ScopeStore` 保留方法签名（`getSnapshot/getLastChange/setSnapshot/subscribe`）→ 内部委托 kernel；
- `FormStoreApi` 保留方法签名 → 内部换成 kernel（`fieldStates` 值成为 `computed` / `local`）；
- `PageStoreApi` / `SurfaceStoreApi` 同理；
- **不保留 zustand 兼容层/双写/开关**（用户口径 2026-12-23）：阶段 A 重构为语义等价的 zustand 实现，阶段 B 切换 signal 实现。

## 6. 重构切分建议（工作包，非 roadmap）

| 包                            | 做什么                                                                                                                                       | 依赖   |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| **W0 契约冻结**               | 定 `StateKernel`/`ScopeView`/`Locals`/`DerivedCell` 契约（类型 + 文档），先不改行为；给出 `ScopeStore`/`FormStoreApi` → kernel 的映射        | 无     |
| **W1 kernel 实现（zustand）** | `scope.store` 内部改 kernel 适配；`subscribeDeps`/`watch` 落地；Z1/Z3 索引；`useScopeSelector` 用 `watch`                                    | W0     |
| **W2 ScopeView 归一**         | 把 7 种包装合并为 `Scope`/`ProjectedScope`/`ReadonlyBinding` 三个实现（改 object/array/variant/condition-builder/form-owned/projected-form） | W0     |
| **W3 ItemScope 统一**         | `createItemScope` 统一 table/list/cards/loop/combo/array/input-table 的行/item scope（保留 `$slot` 契约）                                    | W2     |
| **W4 Locals + 临时变量**      | `$form/$crud/$page/$slot/$picker` 全走 locals；`$_*` 本地状态迁 `scope.local`；`$slot` 从 payload 移出                                       | W1, W2 |
| **W5 Surface 传参**           | `scope.surface()` 统一命令式/声明式；params→locals、data→initial                                                                             | W1, W2 |
| **W6 DerivedCell**            | `scope.computed` 落地；节点 props/meta、行内 subtotal、`useScopeSelector` 全量迁 computed/watch                                              | W1     |
| **W7 切换 signal（可选）**    | 只换 kernel 实现；调用方零改动；过 T4-4 gate + 全量回归                                                                                      | W1–W6  |

## 7. 风险与开放问题

1. **`$slot` 从 payload 移出的兼容性**：现有 schema 用 `$slot.record.name`（编译期符号声明为 `$slot`），`readOwn()` 返回带 `$slot` 的 payload —— 迁移时需保留 `get('$slot')` 语义，同时保证 `readOwn()` 业务字段干净；测试覆盖。
2. **loop 的 `item/index` vs 行 `$slot`**：两套命名（loop 无 `$`、table `$slot`）——统一时**不改 schema 可见名**（`itemName`/`indexName` 可自定义），只改内部实现。
3. **form-owned（嵌套表单）**：`createOwnedFormStore` 的 `ownerId::path` 前缀 + `createProjectedFormRuntime` —— 归并到 ProjectedScope 时要保住"同一表单 store 上按 owner 隔离子状态"的语义（含 `batchUpdate`）。
4. **`materializeVisible()`**：全量读 = 依赖所有已知 path / wildcard；统一 kernel 后要明确其语义（读所有 locals + 所有数据 path），并保持 `useScopeSelector` 等调用方行为。
5. **订阅扇出优化与语义**：Z1/Z3 改索引后，"同一次 write 命中的多个 subscriber 的 listener 顺序"要与现状一致（React 18/19 batching 依赖）。
6. **computed 的循环/失效**：`computed` 内读 `computed` 需防环（`evaluating` set）；等值剪枝要以"下游只被通知一次"为验收。
7. **ERP 之外**：`variant-field`/`object-field`/`array-field`/`combo`/`condition-builder` 在 ERP 中 0 使用，但在 form-builder/playground 有测试——W2/W3 必须有这些场景的回归。
8. **`useScopeSelector` 的 `paths` hint 兼容**：22 处已有 `paths`，改用 `watch` 自动收集后，`paths` 可保留为"预订阅 hint"或删除；要逐一评估（尤其 `useDataSourceStatus` 用 `paths: [path]`）。
9. **隐式裸字段名不可破坏**（ERP 95% 证据）：需要保证"行/表单/页面 scope 的字段以裸名解析"继续成立——**不能**改成要求 `row.x` / `record.x`；`$slot.record` 只是补充访问方式。
10. **行 scope 继承链**：从行按钮打开的 dialog 的 `loadAction.url` 用 `${id}` 依赖**父行 scope 继承**（861 处）；dialog 若 `isolate:true` 会断开继承——`createSurfaceScope` 的 `isolate` 默认值、以及 `args.data` 的显式 handoff（64 处）在重构中要保住两种模式。
11. **嵌套容器 shadowing**：`each` 嵌套时两层都用裸名（`crm/ErpCrmActivity/calendar.page.yml:59,69`）——统一 `createItemScope` 时要定义同名遮蔽规则（内层覆盖外层）。
12. **`args.data` → 内层 queryForm `filter_<key>` 的 handoff（35 处）与 `aside` form 指向 `crud-grid`（42 处）**：surface 传参统一（§5.6）必须保这两条既有模式（`data` patch + 命名 surface `main`）。
