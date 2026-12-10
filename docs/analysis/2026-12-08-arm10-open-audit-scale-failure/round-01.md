# arm10 Round 01 — 大数据量/高频节点退化路径 + 失败态传播链

- 日期：2026-12-08
- 工作项：MA2.1（arm10）开放式对抗审查，第 1 轮
- 起步视角：10x 规模运维者 + 异常路径侦探（按任务指定）
- 探查范围：`packages/flux-runtime/src/async-data/`（request-runtime、api-cache、api-data-source-controller\*、async-governance、source-registry、reaction-runtime、scope-change）、`packages/flux-runtime/src/scope.ts` / `scope-store.ts` / `status-owner.ts`、`packages/flux-react/src/hook-subscriptions.ts` / `node-error-boundary.tsx` / `use-source-value.ts`、`packages/flux-runtime/src/form-runtime-submit-flow.ts`、`packages/flux-renderers-data/src/table-renderer/table-virtual-body.tsx`
- 去重声明：arm8-pipeline 的 AR8-09/10/11（readVisible 递归扫描、table row-scope 全量物料化、form store 整店订阅回落）已覆盖，本轮不重报；F5 与 AR8-09 有机制关联，但根因与触发面不同（见该条声明）。

---

## F1（P2 / 确定）：请求去重键使用会静默截断的 `stableStringify`，大数据量下去重键塌缩为同一值——`ignore-new` 会把 A 请求的在飞响应错还给 B，`cancel-previous` 会掐死无关请求

**位置**：`packages/flux-runtime/src/async-data/request-runtime.ts:179-194`（`createRequestKey`），对照 `packages/flux-runtime/src/async-data/api-cache.ts:100-110`（`stableStringifyForIdentity`）与 `api-cache.ts:16-18`（`MAX_STRINGIFY_NODES = 2000`）。

**是什么**：`createApiRequestExecutor`（`request-runtime.ts:502` 起，是 runtime 全局 fetch 执行器，被 `runtime-factory.ts` 装配，所有 api 动作与数据源请求都走它）用 `createRequestKey` 计算去重键：

```ts
return [
  owner,
  actionType,
  api.method ?? 'get',
  api.url,
  stableStringify(api.data),
  stableStringify(api.headers),
].join(':');
```

而 `stableStringify`（api-cache.ts:94-98）以 2000 节点为预算截断，超限时把剩余部分替换为字面量 `"[MaxNodesExceeded]"`。也就是说：两个内容完全不同的 payload，只要都超过 2000 节点（大表单提交、大数据集 includeScope、宽行数据集），去重键完全相同。10x 规模下这是常态而非边缘。

**后果链**（`request-runtime.ts:534-548`）：

- `dedup: 'ignore-new'`（默认档之一）：B 请求直接 `return previousPromise` —— 调用方拿到的是**另一个请求**的在飞响应，且 B 根本没发出去。错误数据静默落库/落页。
- `dedup: 'cancel-previous'`（默认值，见 `resolveRequestDedup`）：B 直接 abort A——A 的调用方收到 superseded AbortError，而 A 与 B 可能毫无关系（仅 owner/type/url 相同、data 不同）。

**为什么关心 / 根因**：同一文件族里 `generateCacheKey`（缓存身份）已经意识到了这个问题并用 `stableStringifyForIdentity` 的 bounded 后缀 fnv1a64 哈希修复了；但请求去重键这条路径用的是普通 `stableStringify`，是同一类修复的漏网兄弟。修复方向现成：换用 `stableStringifyForIdentity` 或对 bounded 结果直接放弃 dedup（回退 `parallel`）。

**附带成本**：每次请求派发都要对完整 `api.data` 做一次全树 key 排序 + 字符串拼接（最多 2000 节点），全部发生在主线程；10x 并发派发下这是每请求固定税。

**信心水平**：确定（机制可静态证明；触发条件是 payload > 2000 节点，10x 规模场景下高概率）。

---

## F2（P2 / 很可能）：data-source 的 asyncGovernance owner 记录在 dispose 时永不清理——运行期生命周期的 Map 无界增长，且 `recentRuns` 里长期持有 `error.stack` 字符串

**位置**：`packages/flux-runtime/src/async-data/source-registry.ts:327-341`（`entry.dispose`，注释明确 "Do NOT call clearOwner here"），对照 `packages/flux-runtime/src/async-data/async-governance.ts:39-70`（owners Map，runtime 级生命周期）、`reaction-runtime.ts:552` 与 `form-runtime-owner-lifecycle.ts:8,12`（两处都有 clearOwner）。

**是什么**：governance store 的 `owners` Map 随 runtime 存活整个页面生命周期。三类 owner 的清理姿态不一致：

- reaction：registry dispose 时 `clearOwner('reaction:...')`；
- validation：字段卸载时 `clearOwner('validation:...')`；
- data-source：dispose 时**刻意不调 clearOwner**（注释给出的理由是 React.StrictMode 双挂载下 in-flight settle 会踩空），之后也没有任何补偿性清扫（disposeScopeTree、定期 sweep、弱引用，都没有）。

**为什么关心**：StrictMode 论证只约束"dispose 时该 owner 可能仍被第二个挂载使用"，它排除的是"立即删除"，不排除"延迟/引用计数删除"。当前实现是纯放弃清理。在动态 loop 场景（虚拟化表格行卸载/重挂、条件区块反复进出，每次都生成新的 `data-source:{scopeId}:{id}`），每个卸载的 source 永久留下一份 owner 记录；失败路径还会把 `error.stack`（完整堆栈字符串）存进 `recentRuns`（retention 8）里。10x 节点 + 高频增删行 = Map 无界增长 + 堆栈字符串滞留，页面长会话内存只增不减。这是"为修 StrictMode 正确性引入的泄漏，且修复注释把临时姿态固化成了永久姿态"的典型形态。

**信心水平**：很可能（泄漏路径静态确凿；实际严重度取决于生产是否存在高频挂卸载动态 source 的用法——虚拟化表格/条件渲染下成立）。

---

## F3（P3 / 很可能）：reaction 的动作失败/异常只写进 governance 调试态——无 `reportRuntimeHostIssue`、无 onError 生命周期；无 governance 时完全不可观测

**位置**：`packages/flux-runtime/src/async-data/reaction-runtime.ts:260-267`（`!dispatchResult.ok` 分支）、`299-314`（catch 分支）。

**是什么**：reaction 派发的 action 返回 `ok:false` 或 dispatch 本身抛异常时，两条分支都只做 `asyncGovernance.settleRun(run, { outcome:'failed', error })`，然后 return。不调 `reportRuntimeHostIssue`（对照同文件内 cascade 超限与 fire-limit 两条路径都上报了），也没有像 data-source 那样的 `onError` 生命周期钩子。若调用方未装配 asyncGovernance（它是可选入参），错误去向为：无。

**为什么关心**：这是失败态传播链上的一个静默断点。数据源失败有 monitor 事件 + onError 动作 + 状态对象三路可见；reaction 失败（ watch 触发的动作链挂了）只有 debug 快照里有记录，运行态 UI 与 monitor 都无感。生产排障时"页面不更新但无任何错误日志"会直接指向这里。action 管线自身会把 throw 转成 `ok:false` 并走 diagnostics 通知（部分缓解），但 `helpers.dispatch` 外壳若在管线之外抛出（适配层、scope 已 disposed 等），连这条兜底也没有。

**信心水平**：很可能（未观测到 dispatch 外壳抛出的具体实例，属防御面缺口 + 可观测性不对称，非已坐实的现场事故）。

---

## F4（P3 / 很可能）：`stopWhen` 表达式抛错会永久停掉轮询数据源——一次瞬时求值异常终止整个轮询链，只有显式 refresh 才能复活

**位置**：`packages/flux-runtime/src/async-data/api-data-source-controller-state.ts:129-161`（`evaluateControllerStopCondition`），消费点 `api-data-source-controller-runtime.ts:210-213`（`options.stop()`）与 `api-data-source-controller.ts:62-79`（`schedulePoll` 的 finally 不重启 stopped 的源）。

**是什么**：`stopWhen` 求值时，除 `UnpopulatedScopeError`（降级为 false + 警告）外的任何异常都会：写入 stop-condition 错误状态 → `return true` → runner 调 `options.stop()` → `mutable.stopped = true` → `schedulePoll` 的 finally 永远不再排下一个 poll。轮询链就此死亡，直到外部有人显式调 `refresh()`（refresh 会走 `activateController` 复活）。

**为什么关心**：stopWhen 是个表达式，依赖 scope 数据形态。数据源失败恢复、部分响应、schema 改动都可能让表达式短暂抛错——一个瞬时异常的惩罚是"这个源永远不再自动轮询"，且只有一条 `reportRuntimeHostIssue` 日志，无状态机意义上的可恢复路径。对比同文件里 `sendOn` 门失败的策略是"记为 falsy 但轮询继续活着"（`api-data-source-controller-runtime.ts:58-80`）——两个相邻门对同类错误的恢复语义相反。10x 运维视角：轮询源"悄悄死掉"是典型的半夜告警形态。

**信心水平**：很可能（代码路径确凿；是否算缺陷取决于"stopWhen 抛错=用户明确想停"这一语义裁定，但当前实现把*求值失败*与*求值为真*等同处理，至少语义上应区分）。

---

## F5（P2 / 很可能）：数据源每个状态转换都向 scope 全量重写 status 对象——包括多处刻意的 no-op 重发布；10x 数据源 × 轮询 = 常态化后台写风暴，并放大已裁定的 AR8-09 成本

**位置**：`packages/flux-runtime/src/async-data/api-data-source-controller-state.ts:55-70`（`updateControllerState` → `publishControllerState` → `writeStatusToScope`）、`data-source-state.ts:5-30`、消费于 `api-data-source-controller-runtime.ts` 的 6 处 `updateControllerState(input, mutable, (current) => current)` 调用（297-310、319、353、370-371、416、431、442、453、473、489 等）。

**是什么**：`writeStatusToScope` 每次都构造全新 summary 对象，经 `publishOwnerStatus` → `scope.update(statusPath, summary)` 落 store。`scope.update` 的去重哨兵是 `Object.is(oldValue, value)`（scope.ts:195），对新对象恒为 false——所以**每次调用都是一次真写**，包括那些 `(current) => current` 的 no-op 重 derive 调用：状态毫无变化，仍产生一次 setSnapshot + `notifyStoreWriteObservers` 全 observer 扇出 + 该 scope store 所有订阅者（reaction、React `useSyncExternalStore`、写观察者）被唤醒。一次请求周期内至少 3-4 次 status 写。

**为什么关心**：

1. 单源 × 轮询间隔下是常数成本，但 10x 数据源并发轮询时，这是持续的每秒级写风暴，每次写都唤醒全部订阅者做依赖匹配；
2. 当 status 写在共享父 scope 上时，它精确命中 arm8 已裁定的 AR8-09 机制（每次父级写 → 每个非 isolate 子 scope 对整棵可见树做递归危险键扫描）——即本条是 AR8-09 的一个**高频触发源**，修 AR8-09 前它是把该成本从"用户写时"放大到"后台轮询常态"的泵；
3. no-op 写本可以用内容级比较（`createReadonlyScopeBinding` 里已经有现成的 versioned-summary 比较器，`status-owner.ts:50-77`，说明项目内已有正确工具）消除，却没有用在这里。

**信心水平**：很可能（写路径与扇出确凿；"风暴"量级取决于部署的轮询源数量与 statusPath 是否落在共享 scope，但 no-op 真写这一层是确定的）。

---

## 本轮核查排除（自我否定记录）

- **`NodeErrorBoundary` per-node 包裹的规模成本**（node-renderer.tsx:211）：确为每节点一个 class boundary，但 React 对未触发 boundary 的开销可忽略，不立案。
- **`collectChangedValuePaths` 无深度上限/无环保护**（form-store-value-diff.ts:22-55）：输入是 setIn 产生的不可变快照，环不可达；全量深 diff 的成本已被 AR8-10 覆盖（batch 写路径），不重报。
- **`detail-draft-controller.ts:65-76` 本地 `stableStringify` 无环保护**：值域为 scope 快照，环不可达；非规模路径，不立案。
- **虚拟化表格**（table-virtual-body.tsx）：estimate/measure/getItemKey 接线完整，未见新缺口。
- **`refreshNearest`**（refresh-nearest.ts）：parent 链 + registry 链双深度的最坏情形是 O(depth²)，depth 有界，不立案。

## 总评与下一轮切入

本轮最大的两个信号都指向同一模式：**为修复某个已知问题（缓存键截断、StrictMode 双挂载）引入的机制，在同一文件族/相邻生命周期里留下了不对称的兄弟缺口**（F1 的去重键、F2 的 owner 泄漏）。失败态传播链整体设计密度很高（governance/monitor/onError/状态对象四路），但 reaction 与 stopWhen 两处证明覆盖不均匀。

下一轮建议切入：① form/validation 侧的 10x 字段路径（validation-model memo、form-runtime-array 在万行数组下的 splice/insert 复杂度）；② flux-renderers-data 的 list/tree/scheduler 渲染器在窗口化阈值边界（arm8-pipeline 报过 drag 穿越窗口化阈值，可查 tree 展开态与筛选态的同类边界）；③ `store-write observer` 全局注册表（scope-store.ts:16-28）在多 runtime/多页面下的扇出与 dispose 纪律。
