# Round 2 — Open-Ended Adversarial Review (Lifecycle Ownership, Concurrency Boundaries & Scope/Subscription Edge Cases)

- **Date**: 2026-12-03
- **Work Item**: `MA2.1` (`docs/backlog/audit-remediation-r5-roadmap.md`)
- **Starting Perspectives**: 生命周期与并发破坏者（StrictMode / concurrent abort / async governance / teardown leaks）+ 响应式契约考古学家（scope chain `lastChange`, bracket-path dependency matching, readonly scope bindings）+ 跨层信使（compiler ↔ runtime data-source/reaction/source-prop pipelines）
- **Dedup Baseline**: Checked `round-01.md` and `docs/audits/2026-12-03-arm5-MA1.1-core-formula-compiler-deep.md` (all 21 findings) — zero overlap with MA1.1 or Round 1.
- **Scope Explored**: `packages/flux-runtime/src/{scope,scope-change,node-runtime,runtime-factory,page-runtime,store-backed-scope-adapter,status-owner,form-runtime,form-runtime-status,form-runtime-validation,form-runtime-owner,form-runtime-owner-lifecycle,form-runtime-field-ops,form-runtime-submit-flow,import-stack,imports,module-cache,component-handle-registry,renderer-reaction-handle,action-adapter,runtime-action-helpers,surface-runtime}.ts`, `packages/flux-runtime/src/async-data/{api-cache,api-data-source-controller-runtime,async-governance,formula-data-source-controller,reaction-runtime,request-in-flight-registry,request-runtime,source-observer,source-registry}.ts`, `packages/flux-react/src/{node-renderer-resolved,node-source-prop-controller,use-node-source-props,render-nodes,use-deferred-dispose,use-node-scopes,hook-subscriptions,reaction-handle-proxy,renderer-helpers,dialog-host}.ts(x)`, `packages/flux-compiler/src/{source-compiler,reaction-compiler}.ts`, `packages/flux-action-core/src/action-dispatcher/{action-execution,action-runners,built-in-actions}.ts`, `packages/flux-core/src/{utils/path,utils/object,utils/abort-signals,json-merge/merge-json}.ts`.

---

## R2-1 [P1] `scopeChangeHitsDependencies` 使用纯 `.` 分割匹配多段路径，导致所有方括号路径写入（`items[0].name`、`items[0]`）静默丢失响应式更新

- **发现来源视角**: 响应式契约考古学家 + 跨层信使
- **在哪里**:
  - `packages/flux-runtime/src/scope-change.ts:42-69, 187-218`（`hasMultiSegmentPath` / `pathPrefixes` / `pathsOverlap` / `scopeChangeHitsDependencies`）
  - 放大器（上游主动归一化为点式路径）：`packages/flux-react/src/hook-subscriptions.ts:60`（`parsePath(trimmed).join('.')`）与 `packages/flux-runtime/src/scope.ts:571-575`（`scope.update` 原样把 `path` 写入 `change.paths`）
- **是什么**:
  `flux-core` 的 `parsePath` / `setIn` / `getIn` 及 `scope.update` 均原生支持数组/键方括号路径（如 `items[0].name`、`items[0]`、`data['foo'].bar`）。但 `scopeChangeHitsDependencies` 仅在提取 root 时调用了 `normalizeRootPaths`；一旦 `change.paths` 或 `dependencies.paths` 中任意路径包含 `.`，代码就会绕过第 187-192 行的 root 快速路径，进入第 196-217 行的纯字符串 `.` 前缀索引匹配：
  1. `scope.update('items[0].name', 'Bob')` 产生 `change.paths = ['items[0].name']`，因包含 `.` 进入多段匹配；`pathPrefixes('items[0].name')` 仅按 `.` 拆出 `['items[0].name', 'items[0]']`。
  2. 无论订阅方依赖的是根路径 `['items']`（例如 `${ items.length }`），还是 `useScopeSelector` 经 `parsePath(trimmed).join('.')` 归一化后的 `['items.0.name']`，在 `dependencyIndex.exact` 与 `descendantsByPrefix` 中均**完全未命中**，函数返回 `false`！
  3. 同样地，`scope.update('items[0]', nextItem)` 面对多段依赖 `['items.0.name']` 也直接返回 `false`。
- **亲自核证（Node 探针直跑 `packages/flux-runtime/dist/index.js`）**:
  ```text
  change=items[0].name vs dep=items: false
  change=items[0].name vs dep=items.0.name: false
  change=items[0] vs dep=items.0.name: false
  ```
- **为什么值得关心**: `NodeRendererResolved`、`useScopeSelector`、`ReactionRuntime`、`SourceRegistry` 全部依赖 `scopeChangeHitsDependencies` 做增量重渲染与触发判定。任何表单数组项、表格行内编辑或 action 通过方括号路径更新 scope 时，订阅该数组或子字段的节点与 reaction 会彻底卡死在旧值。将参与多段索引的路径统一通过 `parsePath(p).join('.')` 归一化（并利用已有的 `parsePathCache`）即可彻底消除该类不匹配。
- **信心水平**: 确定（已探针复现）。

---

## R2-2 [P1] `materializeResolvedSources` 在第 2 个及后续嵌套 source 属性上复用旧的 `cleanedValue`，直接丢弃 `setIn` 结果并将其全部清空为 `undefined`

- **发现来源视角**: 跨层信使 + 组合爆炸测试者
- **在哪里**:
  - `packages/flux-react/src/node-source-prop-controller.ts:156-176`
- **是什么**:
  `materializeResolvedSources` 遍历所有已解析的 `entries` 将合成键 `__source:<path>` 写回目标路径 `entry.targetPath` 并删除合成键：
  ```ts
  for (const entry of entries) {
    if (entry.key in nextValue) {
      nextValue = setIn(nextValue, entry.targetPath, nextValue[entry.key]);
    }
    if (entry.key !== entry.targetPath && entry.key in nextValue) {
      const nextCleanedValue = cleanedValue ?? { ...nextValue };
      delete nextCleanedValue[entry.key];
      cleanedValue = nextCleanedValue;
      nextValue = nextCleanedValue;
    }
  }
  ```
  当节点存在 2 个及以上嵌套 source（如 `columns[0].options`、`columns[1].options`、`columns[2].options`）：
  1. 第 1 轮：`setIn` 返回含 `columns[0].options = "loaded:/a"` 的新对象 `V1`，`cleanedValue` 为 `undefined`，于是创建 `C1 = { ...V1 }` 并删除 `__source:columns.0`，设 `cleanedValue = C1; nextValue = C1`。
  2. 第 2 轮：`setIn(C1, 'columns.1.options', 'loaded:/b')` 不可变地返回含 `columns[1].options` 的**新对象 `V2`**（而 `C1` 中仍为 `undefined`）。紧接着第 168 行 `cleanedValue ?? { ...nextValue }` 命中非空的 `C1`，把 `nextValue` 重新覆盖回旧对象 `C1`，直接丢弃 `V2`！
  3. 后续所有嵌套 source（索引 1..N-1）全部被静默丢弃并保持 `undefined`。
- **亲自核证（Node 探针直跑 `packages/flux-react/dist/node-source-prop-controller.js`）**:
  ```text
  materialized columns: [{"options":"loaded:/a"},{},{}]
  ```
- **为什么值得关心**: 表格多列远程下拉源、多 tab / 多卡片嵌套 `type: "source"` 配置均会命中此缺陷，除第 1 个外所有嵌套数据源静默为空且无任何错误日志。修复只需对每次 `setIn` 产生的新 `nextValue` 直接克隆/删除合成键（或先完成全部 `setIn` 后一次性删除全部合成键）。
- **信心水平**: 确定（已探针复现）。

---

## R2-3 [P1] `createCompositeScopeStore` 仅急切追踪 `ownStore` 而漏掉 `parent.store`，且 `page-runtime` 直接写 `page.store` 时发射过期 `lastChange`（导致 `useSyncExternalStore` 永久锁死旧值）

- **发现来源视角**: 生命周期与并发破坏者 + 响应式契约考古学家
- **在哪里**:
  - `packages/flux-runtime/src/scope.ts:295-311`（`createCompositeScopeStore`）
  - `packages/flux-runtime/src/page-runtime.ts:39-54` 与 `packages/flux-runtime/src/store-backed-scope-adapter.ts:43-64`
- **是什么**:
  存在两处同源的 `getLastChange()` 撕裂缺陷，均直接破坏 `NodeRendererResolved` 中 `useSyncExternalStoreWithSelector(..., () => scope.store?.getLastChange())` 的一致性判定：
  1. **`createCompositeScopeStore` 漏追父作用域写入**：Plan 552（`scope.ts:295-305`）为防止「渲染期与 `subscribe()` 提交期之间的挂载写入导致节点锁死旧值」，对 `ownStore` 做了急切订阅以更新 `lastChange`，却完全遗漏了 `parent.store`。当子作用域（Form / Fragment / Repeat item / Surface）尚未有订阅者时，若父作用域发生更新（如早期兄弟节点挂载写入 `pageScope`），`childScope.store.getLastChange()` 仍返回初始的同一对象引用；待 React 提交 `useSyncExternalStore` 的 `subscribe` 时一致性检查 `Object.is(prev, next)` 为 `true`，子节点**永久锁死在旧的父作用域值**。修复无需对父作用域加易泄漏的急切订阅，只需在 `getLastChange()` 中比较 `parent.store?.getLastChange()` 是否变化并按需派生新引用即可。
  2. **`page-runtime` 直写 `pageStore` 发射过期 `lastChange`**：`createManagedPageRuntime` 的 `subscriptionGate` 在 `nextData !== previousData` 时返回 `'emit'`（而非 `'wildcard-replace-emit'`）。当宿主或外部代码直接调用 `page.store.setData(...)` / `page.store.updateData(...)`（未经过 `page.scope.update`）时，`store-backed-scope-adapter.ts:62` 原样发射**上一次 `scope.update` 留下的过期 `lastChange` 对象**（相同引用 + 旧 `paths`）。`useSyncExternalStore` 判定 snapshot 引用未变而跳过重渲染，且 `scopeChangeHitsDependencies` 按旧 `paths` 过滤掉本次更新。
- **亲自核证（Node 探针）**:
  ```text
  child.getLastChange unchanged after parent.update: true child.readVisible().title: v2
  after page.store.updateData(b, 99), emittedChange === lc1: true emittedChange.paths: [ 'a' ]
  ```
- **为什么值得关心**: 两者都会在零报错下导致界面长期显示陈旧数据（直到无关写入恰好触发新 `lastChange`）。
- **信心水平**: 确定（已探针复现）。

---

## R2-4 [P1] `prepareSchema` 与 `import-stack` 将首个调用方的私有 `AbortSignal` 绑死到共享 `moduleCache.pending` Promise，首调用方卸载/取消即误杀所有并发存活调用方

- **发现来源视角**: 生命周期与并发破坏者
- **在哪里**:
  - `packages/flux-runtime/src/runtime-factory.ts:254-273`（`prepareSchema`）
  - `packages/flux-runtime/src/import-stack.ts:115-137`（`loadModule`）
  - 对照正确实现：`packages/flux-runtime/src/async-data/request-in-flight-registry.ts:18-35`（使用 registry 自有 `AbortController` + 删除时比对 promise 身份）
- **是什么**:
  1. **私有 `AbortSignal` 毒化共享在飞加载**：调用方 A 发起 `prepareSchema(schemaA, { signal: acA.signal })`（或 `importStack.push`），将 `importLoader.load(spec, acA.signal)` 返回的 Promise 存入共享 `moduleCache.setPending(moduleKey, promise)`。并发调用方 B（拥有存活的 `acB.signal`）复用 `moduleCache.getPending(moduleKey)` 并 `await pending`。当调用方 A 卸载（React StrictMode 双挂载、标签页切换、快速切 schema）并触发 `acA.abort()` 时，共享加载直接以 `AbortError` reject，**把仍在运行的调用方 B 一并击溃**！
  2. **次生缺口**：
     - `runtime-factory.ts:260` 在 `await pending` 返回后未调用 `options?.signal?.throwIfAborted?.()`，导致调用方 B 自身若在等待期间被取消仍继续执行后续步骤。
     - `import-stack.ts:121` 在等待 `existing` 失败的 `catch` 中无条件执行 `input.moduleCache.removePending(key)`（未校验 `getPending(key) === existing`），可能误删后继调用方 C 刚写入的新 pending Promise。
- **亲自核证（Node 探针）**:
  ```text
  loadCalls: 1 caller1: rejected caller2 (NOT aborted!): rejected caller2 reason: Imported namespace libA failed to load: aborted
  ```
- **为什么值得关心**: 多区域/多卡片共享同一个 `xui:imports` 模块且共用 `moduleCache` 是典型场景；React 19 StrictMode 或局部卸载导致一个未取消页面直接 import 加载失败并落入错误占位，属于高发并发陷阱。应参考 `request-in-flight-registry.ts`：共享加载本身使用独立于单个调用方的信号（或引用计数信号，仅当所有等待者均取消时才 abort 底层 loader），每个调用方独立 `race` 自己的 `signal`。
- **信心水平**: 确定（已探针复现）。

---

## R2-5 [P1] `source-registry.ts` 将已编译的 `formula` 反向退化为源码字符串且仅识别单表达式/模板，导致对象/数组型公式数据源静默永远产出 `undefined` 并丢失 `symbolTable`

- **发现来源视角**: 跨层信使 + 补丁坏味追踪
- **在哪里**:
  - `packages/flux-runtime/src/async-data/source-registry.ts:116-135, 240`（`extractExpressionSource` / `extractFormulaValue`）
  - `packages/flux-runtime/src/async-data/formula-data-source-controller.ts:43`（二次 `compileValue(input.formula)`）
  - 上游已完整编译：`packages/flux-compiler/src/source-compiler.ts:153-158`
- **是什么**:
  `source-compiler.ts` 已在编译期使用当前节点的 `symbolTable`（含 `xui:imports` 绑定）将 `schema.formula` 完整编译为 `CompiledRuntimeValue`。但 `source-registry.ts:240` 在传给 `createFormulaDataSourceController` 前调用了 `extractFormulaValue(compiled.formula)`：
  ```ts
  if (node.kind === 'expression-node' || node.kind === 'template-node') {
    return node.source;
  }
  return undefined;
  ```
  导致双重破坏：
  1. **动态对象/数组公式数据源彻底失效**：当公式数据源为复合结构（如 `formula: { total: "${ price * qty }", items: ["${ a }"] }`）时，`compiled.formula.node.kind` 为 `'object-node'` 或 `'array-node'`，`extractFormulaValue` 直接返回 `undefined`，数据源永远向 scope 发布 `undefined` 且无任何报错！
  2. **丢失编译期 `symbolTable` 且重复编译**：即使对单表达式公式（如 `"${ $calc.sum(items) }"`），经反抽源码再在 `formula-data-source-controller.ts:43` 无 `options` 二次 `compileValue`，会丢弃 `xui:imports` 的 `'library'` 符号绑定并白白重复编译。直接让 `createFormulaDataSourceController` 接收 `compiledFormula?: CompiledRuntimeValue<unknown>` 即可彻底根除。
- **亲自核证（Node 探针）**:
  ```text
  compiledObjSource.formula.isStatic: false node.kind: object-node
  published summary in scope: undefined controller state: undefined
  ```
- **为什么值得关心**: 低代码页面常用公式数据源汇总派生对象（如聚合统计卡片 `{ total, avg, count }`）；编译期一切正常但运行时静默产出 `undefined`，极难排查。
- **信心水平**: 确定（已探针复现）。

---

## R2-6 [P1] `registerReaction` 存在三处并发与状态机漏洞：`force()` 绕过 `running` 互斥锁可击穿 `once: true`、同 tick 双写入泄漏 `asyncGovernance` 句柄、运行中到达的变更绕过 `debounce`

- **发现来源视角**: 生命周期与并发破坏者
- **在哪里**:
  - `packages/flux-runtime/src/async-data/reaction-runtime.ts:322-331, 335-385, 452-457`
- **是什么**:
  1. **`force()` 绕过 `running` 并发锁**：`scheduleReaction` 通过 `running` 标志保证同一 reaction 串行执行，但 `force(paths)`（`:452-457`）直接调用 `void runReaction(paths ?? [], true)`，不检查 `running`。当上一次异步 `runReaction` 仍在 `await dispatch(...)` 时调用 `force()`，两个 `runReaction` 会并发读写同一组闭包状态（`running`、`previousValue`、`fireCount`、`triggerQueued`）；先结束的一方会把 `running` 置为 `false` 导致并发重入，且对 `once: true` 的 reaction 会**多次触发 dispatch**（因 `fireCount += 1` 与 `dispose()` 在 `await` 之后）。
  2. **同 tick 两次同步 scope 更新泄漏未结清的 `pendingRun`**：第 1 次更新设 `triggerQueued = true` 并排入微任务 `invoke`；同 tick 第 2 次更新进入 `:336` 分支（因 `triggerQueued === true`），在 `:343` 执行 `pendingRun ??= createRunHandle(...)` 向 `asyncGovernance` 注册了一个 `runId: 1`；随后微任务 `invoke`（`:359-382`）调用 `runReaction(nextChangedPaths, nextForce)` 时**完全未消费 `pendingRun`**，导致 `runReaction` 又新建了 `runId: 2`，`runId: 1` 滞留在 `pendingRun` 中成为孤儿/被错误标记 `stale-dropped`。
  3. **运行中到达的变更绕过 `debounce`**：当 `debounceSource > 0` 且 reaction 正在执行（`running === true`）时，新变更进入 `triggerQueued = true`；当前运行在 `finally`（`:322-331`）见 `!debounceTimer` 直接立即递归 `runReaction`，完全跳过了 `debounceSource` 防抖窗口。
- **亲自核证（Node 探针）**:
  ```text
  after 2 sync updates, gov owner state before settle: { currentRun: { runId: 2, outcome: "running" }, recentRuns: [] }
  dispatchCount with once:true after force() during in-flight: 2
  after settle, recentRuns: [ { runId: 3, outcome: 'succeeded' }, { runId: 1, outcome: 'stale-dropped' }, { runId: 2, outcome: 'stale-dropped' } ]
  ```
- **为什么值得关心**: `registerReaction` 同时支撑 schema `reactions` 与 `createRendererReactionHandle`（CRUD 等复杂渲染器的 `loadAction` 反应通道）；并发竞态与 `once` 失守会引发重复提交/脏状态覆盖。
- **信心水平**: 确定（已探针复现）。

---

## R2-7 [P1] `createRendererReactionHandle` 对已被覆盖/已销毁的旧请求仍回调 `loadCallbacks.onSettle`，且 `catch` 分支剥离 `AbortError` 的 `cancelled: true` 标志

- **发现来源视角**: 生命周期与并发破坏者 + 跨层信使
- **在哪里**:
  - `packages/flux-runtime/src/renderer-reaction-handle.ts:215-253`
  - 下游受影响消费方：`packages/flux-renderers-data/src/crud-renderer-load.ts:292-335`
- **是什么**:
  `dispatchWithAbortChain` 在新一次 dispatch 启动时会中止上一次的 `inFlightController` 并替换为新的 `perFire`，但随后 `try / catch` 中的 `loadCallbacks?.onSettle?.(...)` 存在两处严重缺口：
  1. **未校验代际（`inFlightController === perFire`）与销毁态（`phase !== 'disposed'`）**：若旧请求（Run 1）被新请求（Run 2）覆盖，但底层 action 未响应 `signal`（如自定义/包装 action 或返回已决 Promise），Run 1 晚于 Run 2 resolve 时仍会调用 `loadCallbacks.onSettle({ ok: true, data: staleData })`，**用过期响应直接覆写 CRUD 的最新表格数据与 `total`**！同样地，组件卸载后 `dispose()` 已执行，晚归的请求仍触发 `onSettle` 写入已卸载组件状态。
  2. **`catch` 分支丢失 `cancelled: true`**：当被覆盖的 Run 1 抛出 `AbortError` 进入 `:243` 的 `catch` 时，代码构造 `{ ok: false, error }`（**未设置 `cancelled: true`**）交给 `loadCallbacks.onSettle`。CRUD 的 `onSettle`（`crud-renderer-load.ts:293`）仅靠 `if (result.cancelled)` 过滤被取代的取消请求，结果把正常切页/输入防抖触发的 `AbortError` 误判为**硬加载失败**（`setLoadState('error')` 并上报错误 toast/monitor）！
- **亲自核证（Node 探针）**:
  ```text
  settled callbacks: [
    { ok: false, cancelled: undefined, data: undefined, errName: 'AbortError' },
    { ok: true, cancelled: undefined, data: 'fresh', errName: undefined }
  ]
  stale resolve overwrote fresh: [ { ok: true, data: 'fresh2' }, { ok: true, data: 'stale-overwrite' } ]
  ```
- **为什么值得关心**: CRUD 列表搜索、快速翻页、筛选联动全部依赖 `ReactionHandle` + `loadCallbacks.onSettle` 的「新请求覆盖旧请求」契约；代际守卫缺失会直接导致列表闪报错或展示旧页数据。
- **信心水平**: 确定（已探针复现）。

---

## R2-8 [P2] `createReadonlyScopeBinding` 使用对象展开 `{ ...scope }` 冻结了 `scope.value` getter（仅在 `form-runtime-status.ts` 打了单点补丁），且 `extraBindings` 用 `in` 泄漏原型属性

- **发现来源视角**: 补丁坏味追踪 + 契约考古学家
- **在哪里**:
  - `packages/flux-runtime/src/status-owner.ts:210-212, 224-229, 248-253`
  - 单点补丁证据：`packages/flux-runtime/src/form-runtime-status.ts:78-84`
  - 受影响的未打补丁调用方：`packages/flux-renderers-data/src/crud-renderer.tsx:237`、`packages/flux-renderers-data/src/use-crud-query-form-scope.ts:28` 以及 `@nop-chaos/flux-runtime` / `@nop-chaos/flux-react` 的公开导出消费者
- **是什么**:
  1. `createReadonlyScopeBinding` 返回 `{ ...scope, store, get, has, readOwn, readVisible, materializeVisible }`。在 JS 中对象展开 `{ ...scope }` 会立刻求值 `scope` 上的可枚举 `get value()` getter，把创建那一刻的初始快照固化成静态数据属性——后续任何写入都不会反映到 `binding.value`，且 `binding.value` 中永远不包含 `$bindingKey`！此前 `form-runtime-status.ts:78-84` 用 `Object.defineProperty(formScopeWithBinding, 'value', { get() { return this.readVisible(); } })` 给 Form 打了局部补丁，却未修复源头 `createReadonlyScopeBinding`，导致 `crud-renderer` 及其他调用方全部留坑。
  2. 同文件 `:226` 与 `:250` 使用 `if (path in extra)` 而非 `Object.prototype.hasOwnProperty.call(extra, ...)`，导致提供 `getExtraBindings` 时 `binding.get('constructor')` / `binding.has('toString')` 沿原型链返回原生 `Object` / `true`，且不支持对 `extra` 内嵌对象按段读取（与上方 `bindingKey` 的 `parsePath` 逻辑不对称）。
- **亲自核证（Node 探针）**:
  ```text
  ro.value.x: 1 ro.readVisible().x: 999 has $test on ro.value: false same frozen ref: true
  ro.get(constructor) via extraBindings: function
  ```
- **为什么值得关心**: 直接在 `createReadonlyScopeBinding` 内部定义 `get value() { return this.readVisible(); }` 即可同时删除 `form-runtime-status.ts` 的点补丁并修复 CRUD 与全部公开消费者。
- **信心水平**: 确定（已探针复现）。

---

## R2-9 [P2] `runtime.dispose()` 未清理 `ownedScopeDisposers`，且 `ComponentHandleRegistry.dispose()` 遗漏清理 `handlesByScopeId`

- **发现来源视角**: 生命周期与并发破坏者
- **在哪里**:
  - `packages/flux-runtime/src/runtime-factory.ts:87, 360-362, 529-577`
  - `packages/flux-runtime/src/component-handle-registry.ts:27, 446-463`
- **是什么**:
  1. **`runtime.dispose()` 漏掉 `ownedScopeDisposers`**：每次 `runtime.createChildScope(...)` 都会把子作用域 disposer 注册进 `ownedScopeDisposers` 并在 `debug.registerScopeStore` 登记。`runtime.dispose()` 清理了 `ownedPages` / `ownedSurfaceRuntimes` / `ownedValidationScopes` / `ownedFormRuntimes` / `ownedActionScopes`，却完全没有遍历并调用 `ownedScopeDisposers`（也没有清理 `actionRootScope`），导致任意尚未随独立 `disposeScope` 释放的子作用域（例如直接通过 `runtime.createChildScope` 或卸载微任务尚未触发的作用域）在 `runtime.dispose()` 后仍保持存活与订阅挂载。
  2. **`ComponentHandleRegistry.dispose()` 漏清 `handlesByScopeId`**：`dispose()` 清空了 `handles` / `handlesByCid` / `debugDataByCid` / `handlesById` / `handlesByName` / `nameIndex` / `debugEnabledListeners`，唯独遗漏了第 27 行新增的 `handlesByScopeId` `Map`！不仅导致已销毁注册表持续持有全部 `ComponentHandle` 与 `ScopeRef` 引用，而且调用 `findFirstInScope(scope, ...)` 在 `dispose()` 之后仍然返回已销毁的句柄！
- **亲自核证（Node 探针）**:
  ```text
  liveScopeIds after rt3.dispose(): [ 'runtime-5b0yzr59:action-root', 's1:child:foz3tqdd' ] childS.readOwn(): { x: 1 }
  findFirstInScope after dispose: h1
  ```
- **为什么值得关心**: 在页面切换、多实例设计器预览或长期运行的 SPA 中会持续滞留 scope 订阅与组件句柄引用，并造成已销毁注册表仍命中 `findFirstInScope` 的幽灵句柄问题。
- **信心水平**: 确定（已探针复现）。

---

## R2-10 [P2] 异步数据源与节点解析的状态机残余：`_pendingPropsResult` 永不失效、`formula-data-source` `start()` 双重计错、`api-data-source` 取消路径漏设 `runSettled`

- **发现来源视角**: 状态机考古学家 + 异常路径侦探
- **在哪里**:
  - `packages/flux-runtime/src/node-runtime.ts:333-348, 412-423`
  - `packages/flux-runtime/src/async-data/formula-data-source-controller.ts:230-241, 273-289`
  - `packages/flux-runtime/src/async-data/api-data-source-controller-runtime.ts:360-372, 481-490`
- **是什么**:
  三处同族状态机收口疏漏：
  1. **`node-runtime.ts` `_pendingPropsResult` 过期锁存**：首次渲染若遇到 unpopulated-scope 错误，`:333-341` 将 `state._pendingPropsResult` 缓存为 `{ value: EMPTY_NODE_PROPS }`；后续数据就绪、正常解析出 `state.resolvedProps` 时从未清空 `state._pendingPropsResult`。此后一旦上游重载/重置回到未填充态，注释宣称的「Last successfully resolved props win」失效，反而回退成最初的空对象 `EMPTY_NODE_PROPS`。
  2. **`formula-data-source-controller.ts` `start()` 双重上报与双倍 `failureCount`**：`publish()` 的 `catch`（`:230-241`）已调用 `reportPublishFailure`、更新 `status: 'error'` 并将 `failureCount + 1`，随后 `throw error`；`start()` 的微任务 `.catch`（`:277-289`）再次捕获同一个错误并第二次调用 `reportPublishFailure` 且再把 `failureCount + 1`（单次启动失败直接记为 `failureCount === 2` 与 2 次 host error）。
  3. **`api-data-source-controller-runtime.ts` 遗漏 `runSettled = true`**：`:360-366` 处理 `await executeDataSourceAction` 之后的取消/停止分支时，调用了 `settleRun(run, { outcome: 'cancelled', cancelled: true })` 但遗漏设置 `runSettled = true`（对比 `:303` 与 `:426` 均有设置）。在 `parallel` 模式下若新请求已先 settle，`:481-490` 的 `finally` 会对同一个 `run` 再调用一次 `settleRun(run, { outcome: 'succeeded' })`，污染 `recentRuns` 审计记录。
- **亲自核证（Node 探针）**:
  ```text
  formula start() failureCount: 2
  ```
- **为什么值得关心**: 三者均为低成本单行级状态机修复，能消除 reload 闪烁、错误计数翻倍与 `asyncGovernance` 调试快照失真。
- **信心水平**: 确定（代码事实 + 探针复现）。
