# ARM8 MA2.1 — Round 03：10x 规模运维者（节点数/字段数/数据量 ×10 时什么先崩）

视角说明：本轮沿"写路径扇出"与"数据量 → 运行时物料"两条线核查：composite scope 视图重建成本、table row-scope cache 物料化范围、页面 scope 订阅扇出、form 错误订阅扇出、debug 数据通道。

## 发现列表

### [MA2.1-AR8-09] composite scope `readVisible` 重建 = 每个非 isolate 子 scope 对"整棵可见对象树"做一次递归危险键扫描，成本挂在每次父级写上（P2 / 确定）

- 位置：`packages/flux-runtime/src/scope-composite.ts:41`（`sanitizeSnapshot(Object.assign(safeCreate(parentVisible), ownSnapshot))`）；`packages/flux-runtime/src/scope-sanitize.ts:3-62,64-67`（`containsDangerousKey` 无任何记忆化，递归遍历全部嵌套对象/数组/Map/Set）；触发面 `packages/flux-runtime/src/scope.ts:107-118`（每个 `parent && !isolate` 的子 scope 都装配该 helper）
- 是什么：可见视图缓存只按 own/parent **快照身份**判断（composite.ts:31-37）。父快照身份一变（页面级任意一次 setData/merge），每个非 isolate 子 scope 的下一次 `readVisible()` 都会：整树 Object.assign 合并 + `containsDangerousKey` 全量深遍历。`readVisible` 位于表达式求值热路径（`renderer-helpers.ts:132` 的 `withEventBinding`、每次 `helpers.evaluate`），渲染期每个节点解析都经过它。
- 为什么值得关心：10x 数据（大数组 API 响应进入 page scope）× 10x 节点（大量非 isolate 子 scope）时，单次父级写 = O(scopes × 全树节点数) 的同步深遍历，全部发生在写调用栈内。安全扫描（防 `__proto__`）的正确性设计在规模维度上没有任何护栏——这正是"10x 时第一个崩的东西"：不是订阅精度（已有 deps 过滤+WeakMap 缓存，做得好），而是每写一次的全树安全扫描扇出。
- 信心水平：确定（机制与调用链核实；具体劣化倍数未压测）。
- 严重程度：P2。

### [MA2.1-AR8-10] table row-scope cache 对**整个数据集**（而非渲染窗口）逐行物料化子 scope：每行一次 `createScope` + 一次全树 `sanitizeSnapshot`，数据刷新时按"每行 × 每字段"批量 merge 写（P2 / 很可能）

- 位置：`packages/flux-renderers-data/src/table-renderer.tsx:420`（传入 `displayData` 全量，非窗口切片）；`packages/flux-renderers-data/src/table-renderer/use-table-row-scope-cache.ts:208-237`（layout effect 遍历全部 `processedData` 建/更新 scope）、`:25-27`（`buildRowScopePayload` 每行整 record 展开）、`:93-123`（record 身份变化时逐顶层字段 `scope.merge`）；单次建行成本 `packages/flux-runtime/src/scope.ts:105` + `scope-store.ts:114`（`sanitizeSnapshot(initialData)` 全树扫描）
- 是什么：virtualization（`table-renderer.tsx:458-461`，opt-in `virtualThreshold`）只压缩了 DOM 渲染窗口；row scope 层不感知窗口——10k 行数据 = 10k 个子 zustand store + 10 次/行全 record 拷贝，即数据集每刷新一次，每个 record 身份变化的行触发 O(fields) 次 `scope.merge`（每次都是 store setState + `notifyStoreWriteObservers` 广播，debugger 连接时再乘 observer 数）。
- 为什么值得关心：这是"数据量 ×10 先崩"的第二答案。行级 scope 对 quick-edit/expanded-row 状态持久化是合理需求，但成本轮廓（数据集规模而非视口规模）没有任何文档或阈值护栏；开不开 virtualization 只改变 DOM，不改变 scope 内存与写扇出。
- 信心水平：很可能（链路核实；"为何不按窗口建 scope"未找到 owner 文档说明，可能是有意的状态持久化取舍）。
- 严重程度：P2。

### [MA2.1-AR8-11] form 错误/字段状态订阅在 store 缺少 path 级订阅能力时回落到整店订阅，10x 字段 × 任意写 = O(fields) 次 selector 重算（P3 / 确定，回落路径）

- 位置：`packages/flux-react/src/hook-subscriptions.ts:106,155,179`（`store.subscribe(listener)` 回落）；`:96-99,133-136,146-149,180-183`（`subscribeToSubmitting` 让每字段的错误订阅都挂在 submitting 翻转上）
- 是什么：主 store（`form-store-owned`）已提供 `subscribeToPath/Paths`，回落路径仅在缺失该能力的 store 上触发（外部注入的 FormStoreApi、validation scope）。回落时每个字段各持整店订阅：任意一次表单写值唤醒全部字段的错误/字段状态订阅回调，各重跑一次 selector + shallow 比较。10k 字段表单一次击键 = 10k 次 selector 执行。
- 为什么值得关心：不崩在典型表单（几十字段），但契约上 `FormStoreApi` 的 path 订阅方法是 optional 的——任何宿主自带 store 实现只要漏实现这两个可选方法，就静默掉进 O(fields) 扇出，且没有任何 dev 警告提示"你正在用整店订阅模式"。
- 信心水平：确定（回落分支客观存在；典型路径不触发）。
- 严重程度：P3。

## 本轮未报（已核查排除）

- `scopeChangeHitsDependencies` 的依赖/变更双向 WeakMap 制品缓存（scope-change.ts:41-69）：每次写 × 每订阅者的匹配已是 O(paths) 级，设计到位。
- `useNodeDebugData`：debug 关闭时 publish 早退，effect 重挂成本低（仅计数器自增），不立案。
- `NodeRendererResolved` 的静态节点订阅短路（`isStatic ? noop : deps-filtered`）：编译期静态判断 + 依赖过滤双层护栏，正确。
- `use-list-windowing` 阈值机制：见 Round 02，正例。
- stability tracker 的 waiter/计时器清理：无泄漏路径。

## 下一轮切入

按协议进入收敛轮：复核前 3 轮发现是否同根因可合并、并做最后一轮自由扫（i18n sink / commit-state / contract-honesty 等小模块未覆盖）。
