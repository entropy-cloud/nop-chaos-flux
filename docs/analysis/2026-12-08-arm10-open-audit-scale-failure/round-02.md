# arm10 Round 02 — 表单数组运行时在万级行下的退化 + 订阅层扫描

- 日期：2026-12-08
- 工作项：MA2.1（arm10），第 2 轮
- 切入方向：round-01 总评建议的 form/validation 10x 字段路径；另扫了 form-store 路径级订阅层、table 虚拟化门控、`use-node-scopes`、store-write observer 注册表。

---

## G1（P3 / 确定）：单行数组操作触发 6 路互不融合的全表重映射 + 一次全量深 diff——10k 行列表上一次 move/insert 是 O(全部字段路径) × 7 的复合成本

**位置**：`packages/flux-runtime/src/form-runtime-array.ts:236-302`（`executeArrayMutation`），及其调用的 `remapValidationRunState`（同文件 25-145，内部对 3 个 Map 各做一次全表扫描）、`remapInitialFieldState`（147-173）、`remapHiddenFields`（175-195）、`remapExternalErrors`（`form-runtime-owner-external-errors.ts`）、`remapArrayFieldStates`（197-205 → `remapFieldStates`，遍历全部 fieldStates）；随后 `store.batchUpdate`（`form-store.ts:430-479`）对整个 `values` 做全量深 diff（`collectChangedValuePaths`，`form-store-value-diff.ts:22-55`），对全部 fieldStates 做 `diffAndNotifyFieldStates` 逐项比较。

**是什么**：在受管数组（input-table / array-editor / combo 等）上做任何一行级变更（append/prepend/insert/remove/move/swap/replace），无论实际只影响 1 行，运行时都会：

1. `validationRuns`、`pendingValidationDebounces`、`validationAbortControllers` 三个 Map 各一次全表 `entries()` 扫描 + 每条 `transformArrayIndexedPath`（前缀匹配 + split + 正则数字段判定）；
2. `initialValues`、`dirty` 两个 record 重建（全表）；
3. `hiddenFields` Set 全表重建（先 clear 再重插）；
4. `externalErrors` Map 全表重映射；
5. `fieldStates` 全表 remap；
6. `batchUpdate` 内对**整个 values 树**（含未受影响的全部行）做递归深 diff，对**全部 fieldStates** 做 `fieldStateEqual` 逐项比较；
7. 深 diff 产出的 changedPaths（move 时是"被移动行 + 其后所有行整体位移"的全部索引路径）逐条走 `notifyValuePathListeners` 的前缀/后代双索引通知。

即：10k 行 × 每行 k 个字段的表单上，用户拖动一行 = 约 7 次独立的 O(10k·k) 扫描 + 一次 O(10k·k) 深 diff + 数千条索引路径的通知扇出，全部在主线程同步完成。append（最常见操作）同样不豁免——`remapValidationRunState` 等的扫描按"路径前缀命中"过滤，但扫描本身是全表线性的。

**为什么关心**：

- 这不是错误，是设计形态：路径键控的验证/隐藏/错误状态天然需要随索引位移重映射。问题在于 (a) 六路扫描各自独立遍历同一批路径集合，可融合为一次遍历分发到六个目标（现有 P1-MA2.1-022 的两阶段写修复已经把这些 Map 的操作收拢成 collect-then-apply 形态，融合的地基已经在了）；(b) `batchUpdate` 的深 diff 与前面 remap 得到的精确变更集互相不知道对方——executeArrayMutation 明确知道受影响的是 `arrayPath` 下的索引区间，却让 store 再做一次全局盲 diff。
- 10x 规模 + 连续行操作（批量粘贴、拖拽排序）下，这是可感知卡顿的直接来源。与 arm8 AR8-10（渲染器 row-scope 全量物料化）是同一场景家族的**不同层**（那个在渲染器 scope 物料化，这个在 runtime 验证状态层），两者叠加时同一行操作的常数因子再乘一遍。

**信心水平**：确定（成本结构静态可证；判 P3 而非 P2 是因为它是常数因子退化而非错误行为，且单次操作仍在几十毫秒量级直到行数很大）。

---

## 本轮核查排除（自我否定记录）

- **`subscribeToPaths` 的前缀后代注册**（form-store.ts:147-198）：为每个订阅路径在每个祖先前缀注册后代监听，看似 O(prefixes) 膨胀，但通知侧用 `notified` Set 去重且语义正确；数组级写唤醒全部行字段监听是正确语义（后代确实变了），React selector 层会兜住无效重渲。不立案。
- **`collectSubscribedChangedPaths` 兜底全订阅扫描**（form-store.ts:262-277）：仅在"深 diff 为空但对象引用不同"的边缘分支触发，候选集是已订阅路径而非全字段。不立案。
- **table 虚拟化门控**（table-body-rows.tsx:126-129）：virtualEnabled 布尔门控 + 空数据回落 NonVirtual，无阈值穿越类问题（list-renderer 的阈值问题 arm8-pipeline AR8-07 已报，不属本镜头）。不立案。
- **`use-node-scopes`**（use-node-scopes.ts）：action-scope/component-registry 按策略继承为主，`useDeferredDispose` 配对销毁，未见泄漏。不立案。
- **store-write observer 全局注册表**（scope-store.ts:16-43）：唯一生产注册方是 nop-debugger（开发工具面），返回 disposer，注册表本身不持有 scope 引用。不立案。
- **validation-model memo**（flux-core/validation-model.ts:63-84）：WeakMap per-generation memo + canary 测试钉住，未见缺口。

## 收敛判断

本轮只有一个新发现，且属已知场景家族（arm8 AR8-10）的新层实例，无独立的失败态传播链新问题——round-01 对失败链的扫描（submit flow、source-observer、error boundary）未再发现第二个断点。form/validation 域在 10x 字段下的订阅与 remap 结构整体是自觉设计过的（多处带 plan 编号注释），剩余空间集中在"多重扫描不融合"这类常数因子层，继续挖的边际收益低。按 skill 规则在此收敛，停止后续轮次。
