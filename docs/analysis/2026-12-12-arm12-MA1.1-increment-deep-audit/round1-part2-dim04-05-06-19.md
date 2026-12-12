# MA1.1 初始轮审计报告（第 2 部分）：维度 04 / 05 / 06 / 19

**审计对象**：commit `ab8fb14e6` 与 `3a042c7bf` 两笔已提交 diff 的代码文件；worktree 中 performance-table 相关文件的未提交 WIP 一律通过 `git show <commit>:<path>` 读取提交态，未纳入本次结论。

**前置动作**：已阅读 `docs/skills/react19-best-practices-review.md`、`docs/architecture/renderer-runtime.md`、`docs/architecture/debugger-runtime.md`；已运行 `pnpm check:audit-async-failure-paths` 与 `pnpm check:audit-reactive-render-reads`。两个脚本命中集中在 e2e spec 的裸 `catch`、graph-renderer、cards/list-renderer 的 broad-scope selector，均在本次审计对象之外；`stream-impl.ts:236`（连接级错误 catch 经 response 字段上报，非吞错）属已校准排除项（arm11 R1 明确设计语义：连接级错误不抛出）。

---

## 发现 1 —【维度 19】confirm 提交路径 fire-and-forget：`surface.onConfirm` 失败被静默丢弃且弹层照常关闭

- **文件**：`packages/flux-react/src/dialog-host.tsx:244-248`（ab8fb14e6 提交态）
- **证据**：
  ```ts
  confirmButtons = resolveConfirmButtons({
    confirm: ...,
    onCancel: handleClose,
    onConfirm: () => {
      void surface.onConfirm?.();
      handleClose();
    },
  });
  ```
- **严重级别**:P2
- **现状**：`surface.onConfirm`（async 动作）以裸 `void` 触发后立即 `handleClose()` 关闭 surface。promise 若 reject，既无 `.catch`、无结构化错误路由（notify / action-error 通道），也无注释说明为何可以丢弃。
- **风险**：(a) 确认动作失败时用户看不到任何反馈，弹层已经关闭，形成"看似成功"的静默失败；(b) 若 onConfirm 内部还在向已卸载 surface 的 scope 写回结果（如提交表单数据），写回发生在 unmount 之后。这正符合任务校准规则"void-promise 无结构化错误路由注释 = candidate"。arm11 R3 的 fault-injection 钉针对的是 close/unmount 泄漏，不覆盖 confirm 失败传播。
- **建议**：改为 `Promise.resolve(surface.onConfirm?.()).then(() => handleClose(), (err) => { /* 经 notify / onActionError 结构化上报，保持弹层开启 */ })`；或至少在失败分支调用 surfaceRuntime 的错误上报面并注释排除理由。
- **误报排除**：`handleClose` 内 `surfaceRuntime.close` 是同步幂等栈操作，双通道（声明式 openPath vs runtime.close）不构成竞态——两路互斥（有 `__handleOpenChange` 时走声明式），此处不另立项。

## 发现 2 —【维度 19】table/array 两个 runner 的探针回显等待结果被丢弃，回显失败仍可判 `completed`

- **文件**：`apps/playground/src/pages/performance-table/use-locality-diagnostics.ts:210, 327`（3a042c7bf 提交态）
- **证据**：
  ```ts
  await waitForProbeTrackedValue('table-target-row-probe', expectedTargetValue);
  await waitForMetricQuiescence({ getMetrics: () => metricsRef.current });
  ...
  status:
    previousId !== sessionId &&
    debuggerSummary.covered && ... ? 'completed' : 'failed',
  ```
  对比 dialog runner（:448-449、:504-511）显式 `insideReflected && subscriberReflected` 入 status 判定。
- **严重级别**：P2
- **现状**：`runSingleRowDiagnostic` 与 `runArrayItemDiagnostic` 中 `waitForProbeTrackedValue` 超时（返回 `false`）的结论没有被任何变量承接；session status 仅由 debugger 覆盖面 + failure/error 计数决定。探针本身可被 inspect（covered=true）但 `data-tracked-value` 从未更新（正是局部性 bug 的表型）时，session 仍判 `completed`。
- **风险**：诊断场景的"局部性失效"失败模式会以绿态通过，e2e Case 断言若只看 status 则失去防线价值；dialog 场景已修此问题，同文件内三 runner 判定契约不一致。
- **建议**：与 dialog runner 对齐，承接返回值（`targetReflected` / `siblingUnchanged`）并纳入 status 条件；顺带把 `previousId !== sessionId` 这一恒真子句（sessionId 刚由 `createSessionId` 生成）删除或改为真实意图。
- **误报排除**：dialog runner 不在本发现范围——它已正确回折；`readDebuggerSessionSummary` 的 `failures` limit=10 截断在单 session 窗口内可接受，不立项。

## 发现 3 —【维度 05】`setPerfRows` updater 内写外部变量 `nextRowsSnapshot`：updater 不纯 + transition 丢弃时产出错误 diff

- **文件**：`apps/playground/src/pages/performance-table/use-locality-diagnostics.ts:179-213`（3a042c7bf 提交态）
- **证据**：
  ```ts
  let nextRowsSnapshot = beforeRows;
  ...
  setPerfRows((currentRows) => {
    const nextRows = currentRows.slice();
    nextRows[targetIndex] = { ... };
    nextRowsSnapshot = nextRows;   // updater 内的副作用
    return nextRows;
  });
  ...
  const afterRows = nextRowsSnapshot;  // :213
  ```
- **严重级别**：P2
- **现状**：updater 在 `startTransition` 内调度，且 Promise 在调度后立即 resolve；`nextRowsSnapshot` 依赖 updater 真正执行过才指向新数组。
- **风险**：(a) React updater 必须是纯函数——StrictMode 双调用或并发渲染重放时该赋值被执行多次（此处恰好幂等，属侥幸）；(b) 若 transition 被中断/丢弃（诊断页还有其他并发更新时可能），updater 不执行，`afterRows === beforeRows`，`diffChangedRowKeys` 产出空 diff，session 证据静默失真（与发现 2 叠加会放大假绿）。
- **建议**：不要经 updater 传值——直接用 `beforeRows` 派生 `afterRows`（本函数已拥有 `targetIndex` 与目标字段，纯计算即可），删除外部变量写入。
- **误报排除**：不重复报 `react-hooks` 已覆盖的 updater 纯性机械项；此处报的是"外部快照依赖 updater 执行"的结构性竞态，lint 不覆盖。

## 发现 4 —【维度 05】`runArrayItemDiagnostic` 读陈旧闭包 `lastValidationPath`，本轮写入不参与校验

- **文件**：`apps/playground/src/pages/performance-table/use-locality-diagnostics.ts:315, 378-379`（3a042c7bf 提交态）
- **证据**：
  ```ts
  setLastValidationPath(targetPath);          // :315 本轮写入
  ...
  observedValidationPath: lastValidationPath || targetPath,   // :378 读闭包旧值
  usedItemKeyPath: Boolean((lastValidationPath || targetPath).includes(targetItemKey)),
  ```
- **严重级别**：P3
- **现状**：`useCallback` 依赖数组含 `lastValidationPath`，运行中的闭包捕获的是本轮 `setLastValidationPath` 之前的值；`:378` 处 `await` 多拍之后读取的仍是创建回调时的旧 state。
- **风险**：`validationPathCheck` 的三条字段声称"观测到的写入路径"，实际记录的是上一轮（或初始空串）的值——首次运行走 `|| targetPath` 兜底恰好正确，二次及以后运行记录的是陈旧值。作为"证据字段"其保真度是假的；属可诊断性失真，不影响产品功能。
- **建议**：既然本轮确定写 `targetPath`，`observedValidationPath` 应读 ref 化的当前值（如 `lineItems`-style ref）或直接记录 set 前快照并命名如 `previousValidationPath`，避免"observed"语义名不副实。
- **误报排除**：`exhaustive-deps` 无缺失（依赖数组齐全），不是 lint 层问题。

## 发现 5 —【维度 06】stream-impl abort 监听器在流自然结束 / 提前放弃消费时永不解除，reader 同步泄漏

- **文件**：`apps/playground/src/env/stream-impl.ts:282-306`（ab8fb14e6 提交态）
- **证据**：
  ```ts
  const abortListener = () => { reader.cancel().catch(() => {}); };
  if (ctx.signal) {
    if (ctx.signal.aborted) { reader.cancel().catch(() => {}); }
    else { ctx.signal.addEventListener('abort', abortListener, { once: true }); }
  }
  ...
  onAbort: () => {
    if (ctx.signal) ctx.signal.removeEventListener('abort', abortListener);
  },
  ```
- **严重级别**：P2
- **现状**：`removeEventListener` 只在 generator 顶部观察到 `signal.aborted` 时（`onAbort`）执行。两条路径不解除：(1) 流正常读尽，generator `return`（buffer 残留分支 :254-267 之后的 return），listener 留在 signal 上；(2) 消费方提前 `break` / 抛错放弃迭代，generator 挂起，reader 未 cancel、listener 留存——且 `StreamChunkParseError`（:104 抛出）恰好就是常见的提前放弃路径，解析失败抛错 → chunks 迭代中断 → reader + listener 全套泄漏。
- **风险**：`ctx.signal` 若是页面级 / 会话级长生命周期 signal（playground env 常见），每条失败或提前终止的流都累计一个 listener 与未关闭 reader；`once:true` 只防重复触发，不防滞留。abort 时 `reader.cancel()` 与 generator 内 `signal.aborted` 双通道互补的设计本身正确，问题只在清理闭环缺失。
- **建议**：把 `removeEventListener` 放进 generator 的 `finally`（覆盖正常结束、抛错、`.return()` 提前终止三条路径）；消费方提前放弃时 generator 被 `.return()` 会执行 finally，即可同时 `reader.cancel().catch(...)`。若认为 chunk-parse 抛错后消费方必须自行 `chunks.return()`，至少在契约注释中写明该义务。
- **误报排除**：`reader.cancel().catch(() => {})` 的内部 fail-safe catch 属已校准排除；连接级错误经 response 上报（:236）为 R1 裁定语义，不报。

## 发现 6 —【维度 06/19】stream-impl 中途（body 阶段）网络失败以裸错误抛出，契约只承诺连接级错误入 envelope

- **文件**：`apps/playground/src/env/stream-impl.ts:290-293` + 契约注释 :16-19（ab8fb14e6 提交态）
- **证据**：
  ```ts
  const readChunk = async (): Promise<Uint8Array | undefined> => {
    const { done, value } = await reader.read();
    return done ? undefined : value;
  };
  ```
  注释仅声明"连接级网络错误 → status:-1 … 连接期 abort → aborted"，未定义 body 中途断流的行为。
- **严重级别**：P3
- **现状**：`reader.read()` 在 body 传输中途失败（连接复位、代理断开）时错误从 `chunks` 迭代器裸抛。消费方面对的三种抛出：`StreamChunkParseError`（已类型化）、abort（generator 静默 return）、mid-stream 网络错误（未类型化、无 `chunkIndex` 等上下文）。
- **风险**：dim 19 保真度缺口——同一"流断了"的故障，按失败时点不同呈现三种可观测形态，AI 流式消费方无法统一判失败。与 R1"非 0 才是失败、错误经 response 上报"的统一语义存在边界缝。
- **建议**：在 `readChunk` 处 catch 并抛入一个与 `StreamChunkParseError` 平行的类型化 mid-stream 错误（或与消费方约定统一），补契约注释一段。
- **误报排除**：2xx 无 body（如 204）返回 `status:0` + 空 chunks（:271-277）是合法空流语义，非"静默空响应"残留，排除。

## 发现 7 —【维度 04】runner 等待循环与全局单例：卸载后继续轮询、模块级 runtime 指针跨挂载共享

- **文件**：`apps/playground/src/pages/performance-table/use-locality-diagnostics.ts:65-116`（rAF 轮询无取消）；`apps/playground/src/pages/performance-table/runtime.tsx` 模块级 `activeDiagnosticsFormRuntime / activeDiagnosticsPageRuntime`（3a042c7bf 提交态）
- **证据**：
  ```ts
  while (performance.now() - startedAt < timeoutMs) {
    if (readProbeTrackedValue(testId) === expectedValue) return true;
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve());
    });
  }
  ```
  runtime.tsx：`let activeDiagnosticsFormRuntime: FormRuntime | null = null;`（模块级，effect 卸载时仅在指针仍等同才置 null）。
- **严重级别**：P3
- **现状**：(a) 三个 `waitForProbe*` 循环无 AbortSignal / 卸载感知；runner 从按钮触发后即使组件卸载也会继续轮询至超时并对 `diagnosticsStoreRef.current`（可能是已被替换的旧 store 实例）写 `completeSession/failSession`——提交注释只对 `__NOP_PERF_LAST_RUN__` 印章解释了该权衡，runner 本身未声明。(b) 模块级双单例是页面级全局 state 所有权外逸，依赖"同一时刻只挂载一个诊断页"的隐含前提，清理守卫写对了但前提未文档化。
- **风险**：当前场景（单诊断页、e2e 专用）可接受；一旦诊断页被复用为嵌面板或多实例，单例串页、僵尸 runner 写旧 store 即成为真实 bug。属所有权边界债，非现行缺陷。
- **建议**：给 runner 加 `AbortSignal`（挂载 Effect 持有 controller，卸载即 abort），轮询循环检查 signal；或在 `use-locality-diagnostics.ts` 头部补一段与印章注释同等规格的所有权声明。
- **误报排除**：`window.__NOP_PERF_LAST_RUN__` 已有明确设计注释且服务于 e2e 失败取证，按校准规则排除。

---

## 已核查、确认无问题的项

- **calendar.tsx（ab8fb14e6 R7）**：手动 `useCallback/useMemo` 恢复附带 Compiler bail 依据注释（`String.raw` cooked!=raw CompileError），符合 skill 文档 failure mode #2 的"bail host 必须手写"规则；依赖数组（`[locale]` / `[]` / 全量 deps）正确，day-button 身份稳定修复成立。不立项。
- **dialog-host 订阅面（dim 05）**：`useSyncExternalStoreWithSelector` 的 `getSnapshot` 兜底 `?? []` 每次产生新数组引用，但 `sameSurfaces` 等值函数在长度 0 时返回 true，选择结果引用稳定，不会触发 getSnapshot 不一致循环；`subscribe` 兜底为干净解订阅。无问题。
- **mock stream `status: 200→0`（coverage-connectors/mock-ai-env/tool-mock）**：与 R1 统一语义对齐，改动一致无遗漏（grep 四处 mock 全部收敛）。无问题。
- **cli.ts specTimeouts 注册**：纯配置增量，与既有模式一致。无问题。
- **page-data / page-data-mes 组件 id 去重**：数据面改动，无状态/响应式含义。无问题。
- **stream-impl 连接级错误经 response 上报、不抛出**：R1 裁定语义 + 工具候选已核实为设计而非吞错，排除。

---

## 分维度小结

| 维度              | 发现数 | 最高严重级 | 编号           |
| ----------------- | ------ | ---------- | -------------- |
| 04 状态所有权     | 1      | P3         | 发现 7         |
| 05 响应式订阅精度 | 2      | P2         | 发现 3、发现 4 |
| 06 异步与取消安全 | 2      | P2         | 发现 5、发现 6 |
| 19 错误传播保真   | 2      | P2         | 发现 1、发现 2 |

总体判断：两笔提交的修复方向（R1 状态语义统一、R5 栈仲裁、R7 memo 恢复）均成立且证据充分；本轮新发现集中在**性能诊断专用页的 runner 判定保真**（发现 2/3/4，同根因：证据字段与 status 条件的接线不严）与 **stream-impl 资源清理闭环/中途错误类型化**（发现 5/6，契约边界缝）。无 P0/P1，不阻塞交付；建议 P2 四项进入 arm12 收口清单。

> 状态：初始轮（未复核）。复核结论将在 `docs/audits/2026-12-12-arm12-MA1.1-increment-deep-audit.md` 汇总后追加。
