# Round 3 — Open-Ended Adversarial Review（flux-action-core 调度状态机 + 评估绑定边界）

- **Date**: 2026-12-04
- **Work Item**: `MA2.1`
- **Starting Perspectives**: 时序攻击者（abort × debounce × retry 的交错）+ 组合爆炸测试者（evaluationBindings × 原型链）+ 异常路径侦探
- **Scope Explored**: `packages/flux-action-core/src/action-core.ts`、`operation-control.ts`、`action-dispatcher/{action-execution,action-execution-pipeline,program-utils,action-provenance,types}.ts`、`packages/flux-core/src/utils/debounce.ts`、`packages/flux-runtime/src/runtime-factory.ts`（dispatcher 生命周期段）、`packages/flux-react/src/schema-renderer.tsx`（abort 段）
- **与 arm5 去重**: arm5 R2-6/R2-7 覆盖的是 `registerReaction`/`renderer-reaction-handle` 的并发漏洞；本轮聚焦 **action dispatcher 主链**（未被 arm5 触及的文件）。R3-02 属于 arm5 R2-8 的同类新实例，按"新实例可报"规则单独列出并标注。

---

## P0-MA2.1-R3-01 [P1] debounce 窗口对 abort 信号完全无观测：被中止交互的防抖 action 仍会完整执行，且 dispatch 的信号监听器要等 debounce 自然到期才拆除

- **在哪里**:
  - `packages/flux-core/src/utils/debounce.ts:20-42`（`scheduleDebounce` 接口没有 signal 参数；timer 触发即无条件执行 `factory`）
  - `packages/flux-action-core/src/action-dispatcher/action-execution-pipeline.ts:245-267`（`runActionWithDebounce` 把 `stepCtx`（含 merged signal）传给 body，但从不把 signal 接入 `scheduleDebounce`）
  - `packages/flux-action-core/src/action-dispatcher/action-execution.ts:69-86`（`dispatch` 只在**每个 step 开始前**检查 `baseActionCtx.signal?.aborted`；step 内的 `await runActionWithDebounce(...)` 可以无限期悬在 debounce 窗口里）
  - `action-execution-pipeline.ts:127-137`（`executeSingleAction` 入口同样不检查 signal；只有 `runBuiltInAction` 收到 effectiveSignal、`withTimeout` 有 parentSignal 时才有观测点）
- **是什么**:
  时序：用户触发带 `control.debounce` 的非 request action（如 `setValue`/组件 action/命名 action）→ 交互在 debounce 窗口内被中止（节点卸载传入的 interaction signal abort、或上游 composeAbortSignals 触发）→
  1. debounce timer 照常到期，`runSingleActionWithRetry` → `executeSingleAction` 全链无任何 abort 检查（`shouldRunActionWhen` 也不看 signal）→ **已中止交互的副作用（写 scope、调 adapter、触发组件行为）仍然发生**。唯一能救场的是 runtime 级 `dispose()`（`action-execution.ts:280-295`），它只在整页 runtime 销毁时调用；节点级/交互级 abort 管不到 debounce 池。
  2. dispatch 的 `finally { mergedSignalCleanup(); }`（`action-execution.ts` dispatch 尾部）必须等 debounce body 跑完才执行——`composeAbortSignals(detachable)` 的手工监听器在整个 debounce 窗口内滞留，长 debounce（如 3s 输入防抖）× 高频交互 = 监听器堆积。
     对照：request-backed action 走 `runSingleActionWithTimeout` → `withTimeout(parentSignal)` 在 abort 时立即 reject，所以只有**非 request**的 debounce action 有此缺口——恰好是 `setValue` 这类最常配 debounce 的动作。
- **为什么值得关心**: 这是"防抖 + 取消"这两个官方特性的组合爆炸缺口；表单草稿在用户取消/节点销毁后仍被写入，且属于静默错序，不在任何诊断通道里（`emitQueuedOrSupersededDebounce` 只记录 supersede，不记录 abort）。
- **信心水平**: 确定（控制流直证：整个 debounce 路径无 signal 消费点）。

---

## P0-MA2.1-R3-02 [P2] `hasBindingValue` 用 `in` 走段：`constructor`/`toString` 等原型属性被判定为"绑定存在"，`has()` 与 `get()` 语义分裂（arm5 R2-8 同族新实例，不同文件不同根因）

- **在哪里**: `packages/flux-action-core/src/action-core.ts:121-131`（`!(segment in current)`）；对照同文件 `getBindingValue:90`（`hasOwnProperty` 正确）
- **是什么**: `ctx.evaluationBindings.value` 若是普通对象（如 `{}`），`has('value.constructor')` 返回 `true`（原型链命中），而 `get('value.constructor')` 走 `getIn`（需核对 getIn 的原型守卫，arm5 已知其行为）——`has()` 声称存在、`get()` 可能返回继承值或 undefined。表达式编译期的符号解析（`scope.has()` 常被用来判定依赖存在性）会把原型属性当真实绑定。这与 arm5 R2-8（`createReadonlyScopeBinding` 的 `extraBindings` 用 `in`）是**同一反模式在新文件的新实例**，不是同一处代码的重报。
- **信心水平**: 确定（`in` 语义事实；实际触发需要 bindings 值为可继承对象且表达式引用原型名，可达性为很可能）。

---

## P0-MA2.1-R3-03 [P2] `withEvaluationBindings.readVisible` / `materializeVisible` 用 `Object.assign`/spread 合并 bindings：键名为 `__proto__` 的 binding 会把求值视图的原型整个替换掉

- **在哪里**: `packages/flux-action-core/src/action-core.ts:168-174`（`Object.assign(Object.create(scope.readVisible()), bindings)`）、`:176-182`（`{ ...scope.materializeVisible(), ...bindings }`）
- **是什么**: `Object.assign` 与对象 spread 都走 `[[Set]]`：源对象自身可枚举的 `'__proto__'` 键触发 setter，把 `visibleView` 的原型从 `scope.readVisible()` 整体换成本次 binding 值——该视图后续所有未命中键的解析都落在攻击/脏数据控制的原型上。bindings 的来源链里有 schema/用户数据形态的键（`renderer-reaction-handle.ts:239` 的 `callbackBindings`、`reaction-runtime.ts:241` 的分页/查询键合并），一旦上游把动态数据键直接铺进 bindings，`{ __proto__: {...} }` 即原型注入。修复应为 `Object.defineProperty`/null-proto 中转。评估器侧的 `DANGEROUS_MEMBER_KEYS`（arm5 R1 系列的守卫层）管不到**视图构造**这层。
- **信心水平**: 确定（JS 语义）；实际可利用性取决于上游 bindings 键是否可达用户数据（很可能，未逐链核证到具体 schema 字段）。

---

## P0-MA2.1-R3-04 [P3] `beforeAction` 插件改写后 `normalizeCompiledActionProgram(...).nodes[0]!` 静默截断多节点程序

- **在哪里**: `packages/flux-action-core/src/action-dispatcher/action-execution-pipeline.ts:157-159`
- **是什么**: 插件契约允许返回新 `ActionSchema`；若插件返回数组形态（编译为多节点 program），这里只取 `nodes[0]`，其余节点无诊断、无报错地丢失。`normalizeCompiledActionProgram` 对数组输入完全合法（`program-utils.ts:15-33`），却在 plugin-rewrite 路径被单节点假设吞掉。低频路径（需插件返回数组），但属于"契约允许多节点、调用点假设单节点"的静默截断，值得一个显式守卫或断言。
- **信心水平**: 确定（代码路径直证；触发依赖插件返回形状）。

---

## 已查证、明确不报的点（负向证明）

1. `withTimeout` 超时后 `fn` 继续运行：已有 `lateResult: true` 的 provenance 事件对冲（`action-execution-pipeline.ts:449-457`），属已设计。
2. cancelled 结果进 failure-class 触发 onError/onSettled：H35 注释 + 两个测试锁定，裁定过，不重报。
3. parallel 分支 debounce key 后缀：P1-MA2.1-001 已修（注释在 `:57-63`）。
4. `dispatch` 的 onError 结果不会被 onSettled 覆盖（只在 failure 时附加 `settledError`）——核对无误。
5. `mergeAbortSignals` 的 `detachable: true` 手工清理：plan 583 已裁定，无新 residual。

## 总评

本轮最重要的单一方向：**action 链路的取消语义在 debounce 处断裂**（R3-01）。dispatcher 的取消模型是"边界检查 + request 信号"，而 debounce 是一个独立的、信号盲的时间维度——建议后续 plan 把 `pendingDebounces` 的每个条目挂上创建时的 signal（abort 即 `cancelPendingDebounce(key, createCancelledResult())`），一次收口 R3-01 的两个症状。

## 盲区自评

- 未审计 `built-in-actions.ts`（325 行）各内建 action 的独立取消/重入行为。
- 未审计 `action-provenance.ts` 的事件顺序在并发 dispatch 下的交错正确性。
- 未回到 flux-react 渲染层（arm5 R3 已覆盖 NodeRenderer 主体）。
