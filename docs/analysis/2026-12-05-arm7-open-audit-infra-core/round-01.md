# ARM7 MA2.1 — Round 01：gateway 鉴权修复残差 / daemon 健康分类 / crash 风暴误伤

- **Date**: 2026-12-05
- **Work Item**: arm7 MA2.1（核心管线并发/取消语义 + daemon/CDP 隔离边界残差）
- **Method**: `docs/skills/open-ended-adversarial-review-prompt.md`，信号驱动
- **Round signals**: arm6 R1 刚修的 `gateway.ts`（Origin/posture）与 `daemon-client.ts`（busy 等待）；arm6 R2 刚修的 `debounce.ts` / `action-execution-pipeline.ts`
- **Dedup**: `docs/audits/2026-12-04-arm6-MA2.1-infra-core-adversarial.md` 全文对照；本文所有条目均为 arm6 16 项 Finding 之外的新根因/新实例/修复后残差
- **Read-only**: 未修改任何产品代码；探针脚本 `_tmp/arm7-ma21/ws-send-probe.mjs`（已用于排除一个候选：ws 对 CLOSED socket `send()` 不发 error 事件，gateway catch 路径不会崩进程——不报）

## Finding 列表

### [MA2.1R2-01] gateway WS 无凭据校验：loopback-origin 放行的恰是不可信被测页面自己，可顶替 kernel 伪造绿结果（P1-MA2.1-001 修复残差）

- **文件**: `packages/flux-test-server/src/gateway.ts:129-139`（`listen()` verifyClient）、`packages/flux-test-server/src/runner.ts:523`
- **证据片段**:
  ```ts
  // gateway.ts:129-139
  verifyClient: (info, callback) => {
    // P1-MA2.1-001: daemon main path must match attachToServer's
    // Origin posture — no Origin (Node peers) and loopback origins
    // pass; anything else gets a 403 before upgrade.
    const origin = info.origin || info.req.headers.origin;
    if (!origin || isLoopbackOrigin(String(origin))) {
      callback(true);
      return;
    }
    callback(false, 403, 'forbidden origin');
  },
  ```
  ```ts
  // runner.ts:523 — 网关端口与 targetId 直接注入被测页面
  await Promise.race([
    page.evaluate(
      `window.__FLUX_TEST_GATEWAY_PORT__ = ${gatewayPort}; window.__FLUX_TEST_TARGET_ID__ = ${JSON.stringify(page.targetId)}; true`,
    ),
    ...
  ]);
  ```
- **严重程度**: P1
- **现状**: R1 修复只挡了**非 loopback** Origin 的浏览器握手。但本项目威胁模型的核心正是"被测页面渲染不可信 schema"，而被测页面恰恰由本仓 bundle server 从 `127.0.0.1` 提供，其 Origin 天然通过 `isLoopbackOrigin`。页面 JS 还被直接告知 `__FLUX_TEST_GATEWAY_PORT__` 与 `__FLUX_TEST_TARGET_ID__`。WS 握手无任何 token（daemon HTTP 面有 Bearer token，gateway 面没有）。
- **风险**: 恶意 schema 页内一行 JS `new WebSocket('ws://127.0.0.1:'+__FLUX_TEST_GATEWAY_PORT__+'/gateway?targetId='+__FLUX_TEST_TARGET_ID__)` 即可与真 kernel 抢占同一 targetId 通道：`registerConnection`（gateway.ts:172-179）会按 P1-MA2.1-002 的修复逻辑**关闭真 kernel 的连接**并把映射交给攻击者 socket。此后 `assert.result` / `test.result` / `log.emit` 全部由攻击者伪造——失败用例可以上报 `phase:'end', status:'passed'` 伪装绿结果，或静默丢弃全部 assertion，破坏 e2e 通道的证明力。同一浏览器内其他并发 run 的通道虽不知道其 targetId，但 `probe.*` 无显式 targetId 时 `resolveProbeContext`（spec-context.ts:267-275）会落到"最近活跃 ctx + ambiguous"，攻击者仍可借自己通道投毒探测面。
- **建议**: daemon 启动时已有 per-daemon token（`daemon-server.ts:82`），把它带进 kernel 注入面（如 `__FLUX_TEST_GATEWAY_TOKEN__`，CDP evaluate 注入不落页面网络层），`registerConnection` 或 verifyClient 校验 `?token=`；同时 `__FLUX_TEST_TARGET_ID__` 改为 handshake 后由 Node 侧绑定（peer 的 targetId 以首个 `session.attach` payload 为准而非 URL 参数）。
- **误报排除**: 与 arm6 P1-MA2.1-001 同一文件但不同根因层——arm6 的问题是"无 Origin 校验"，本条是"Origin 校验对同 host 攻击者（恰为主威胁模型）无效 + 无凭据"。非 calibration/reopened 命中。
- **Confidence**: 确定（代码级直证；攻击链每一步均有 live code 对应）。

### [MA2.1R2-02] daemon 浏览器死亡 → /health 503 被当作"不可达"→ ensureDaemon 判 `blocked` 硬错，浏览器自愈路径永不可达

- **文件**: `packages/flux-test-server/src/daemon-client.ts:91-108,67-89`、`packages/flux-test-server/src/daemon-server.ts:150-166`、`packages/flux-test-server/src/runner.ts:249`
- **证据片段**:
  ```ts
  // daemon-client.ts:96-107
  const res = await fetch(`http://127.0.0.1:${state.port}/health`, {...});
  if (!res.ok) return null;            // 503 与连接拒绝都变成 null
  const body = (await res.json()) as DaemonHealthResponse;
  return body && body.ok === true ? body : null;
  ```
  ```ts
  // daemon-client.ts:79-88
  const deadline = Date.now() + (options.busyRecoveryTimeoutMs ?? 15_000);
  while (Date.now() < deadline) {
    if (!isProcessAlive(state.pid)) return 'stop';
    const retry = await probeDaemonHealth(state, healthTimeoutMs);
    if (retry) { ... }
    await sleep(50);
  }
  return 'blocked';   // ensureDaemon: throw 'refusing to spawn a duplicate daemon'
  ```
- **严重程度**: P2
- **现状**: `probeDaemonHealth` 把三种状态折叠成 `null`：进程死、端口不通、以及 **200/503 但 `ok:false`（daemon 活着、浏览器挂了）**。`resolveExistingDaemonVerdict` 对 null 一律按"可能只是忙"等待 15s，然后返回 `blocked`。`ensureHealthyBrowser`（唯一的浏览器重建入口）只在 `runner.ts:249` 的 runAttempt 内调用——而 runAttempt 依赖 `/run` 请求，`/run` 又依赖 `ensureDaemon` 成功。
- **风险**: daemon 的 Chrome 崩溃后进入不可恢复状态：`/health` 恒 503 → 每次新 CLI 调用 `ensureDaemon` 都硬抛 `cdp-launch-failed`，既不重建也不重启，只能等 daemon 自身 idle timeout 退出后才能重新 spawn。CI 中表现为连续整批失败叠加每批 15s 等待。
- **建议**: `probeDaemonHealth` 区分三态（网络错 / ok:false / ok），daemon 活着但 `ok:false` 的 verdict 应为 `stop`（走 shutdown+重启）而非 `blocked`；或让 `/health` 处理器在 `crashed` 时直接触发 `ensureHealthyBrowser`。
- **误报排除**: 不是 arm6 P2-MA2.1-004（那个是"忙碌被误判 dead → 重复 spawn"，R1 已改为等待后 `blocked`）；本条恰是 R1 修复引入的**反向**残留：把"坏了"也当成"忙"，从重复 spawn 摆到永不恢复。
- **Confidence**: 确定。

### [MA2.1R2-03] `Target.detachedFromTarget` 风暴分支：任何"未登记 target"的 detach 都会abort 全部并发 run 并置 `slot.crashed=true`

- **文件**: `packages/flux-test-server/src/spec-context.ts:465-483`
- **证据片段**:
  ```ts
  slot.offDetached = cdp.on('Target.detachedFromTarget', (event) => {
    if (slot.shuttingDown) return;
    const targetId = String(event.params.targetId ?? '');
    if (targetId && slot.closingTargets.has(targetId)) return;
    if (targetId && slot.abortHandlers.has(targetId)) {
      ... // 正确路径：仅 abort 该 target 的 run
    } else if (slot.abortHandlers.size > 0) {
      slot.crashed = true;
      for (const [, abort] of [...slot.abortHandlers]) {
        abort('browser-crashed: Target.detachedFromTarget storm');
      }
      slot.abortHandlers.clear();
    }
  });
  ```
- **严重程度**: P2
- **现状**: storm 分支的触发条件是"detach 的 targetId 不在 closingTargets 也不在 abortHandlers"。但共享浏览器里合法存在大量不在册 target：headed daemon 下用户手动打开的 tab、spec 页内 `window.open` 打开又被系统回收的弹窗、OOPIF/扩展 target、以及**任何先于 runSingleSpec 注册就关闭的页面**。这些 target 的 detach 都会落进 storm 分支。
- **风险**: 多 worker 共享浏览器（daemon `reuseBrowser:true` 主路径）下，一个无关 target 的生命周期事件会：(a) 把全部并发 run 误判为 browser-crashed（结果失真为 crash 而非真实结果）；(b) 置 `slot.crashed=true`，迫使下一批 run 走整套浏览器重建（性能与稳定性双重损失）。"风暴"本应指**自己的 target 被成批 detach**，现实现把"任何一个陌生 target"都升级为风暴。
- **建议**: storm 分支加条件——仅当 detach 的 targetId 曾属于本 slot 管理的页面（维护一个 `ownedTargets` 集合，runSingleSpec 进入时 add、退出时 remove），陌生 target 的 detach 记录日志即可。
- **误报排除**: 非 arm6 已登记项（arm6 MA2.1 未触及 crash listener 归类逻辑）；与 P2-MA2.1-006（/run 挂死）无交集。
- **Confidence**: 很可能（storm 触发面由 headed 模式/弹窗/OOPIF 的真实存在性支撑；风暴误报路径代码直证）。

### [MA2.1R2-04] runSingleSpec finally 中 `abortHandlers.delete` 与 `closingTargets.add` 之间的窗口：自身页面的 detach 也会命中风暴分支

- **文件**: `packages/flux-test-server/src/runner.ts:556-589`
- **证据片段**:
  ```ts
  } finally {
    if (specTimer) clearTimeout(specTimer);
    slot.abortHandlers.delete(page.targetId);        // ← 此刻失去登记
    options.capture.open = false;
    if (!abortedByCrash && !slot.crashed) {
      if (!succeeded && options.onShareEvidence) {
        const serialized = await collectSpecShare(page);       // ← await 窗口
        ...
      }
      await finalizeSpecDiagnostics({ ... });                  // ← await 窗口
    }
    disposeCapture?.();
    disposeSpecContext(ctx, ctxMap);
    slot.closingTargets.add(page.targetId);                    // ← 窗口到此才闭合
    try { ... await page.close() ... } finally { slot.closingTargets.delete(...); }
  }
  ```
- **严重程度**: P2
- **现状**: finally 一开始就 `abortHandlers.delete(page.targetId)`，但 `closingTargets.add` 要等到两个可能耗时的 `await`（evidence 收集、诊断收集，都会向已死/将死的页面发 evaluate）之后。若 spec 页在这段窗口内自行关闭（`window.close()`、tab 崩溃、用户手动关闭 headed 页面），CDP 发出的 `Target.detachedFromTarget` 会因两头都不在册而进入 storm 分支。
- **风险**: 与 03 叠加：单个 spec 的页面意外退出会连带 abort 同浏览器内所有并发 run，并把 `slot.crashed` 置真，造成"一个 flaky 页面毒化整批"的级联失败。且窗口内 `collectSpecShare`/`finalizeSpecDiagnostics` 对已 detach 页面的调用本身大概率抛错，被 finally 吞掉后诊断信息也丢失。
- **建议**: 把 `slot.closingTargets.add(page.targetId)` 提到 finally 首行（与 `abortHandlers.delete` 同步相邻），或让 detach handler 对"刚从 abortHandlers 删除的 targetId"保持短宽限期。
- **误报排除**: 不是 03 的重复——03 是陌生 target 误入风暴；本条是**自己 target 的登记窗口缺口**，修复位置不同（runner.ts 而非 spec-context.ts）。
- **Confidence**: 确定（窗口存在性直证；触发需要页面在窗口内 detach，概率低但后果级联）。

### [MA2.1R2-05] `listen()` 模式下 `targetId=__console__` 未保留：任意本地/页面 peer 可注册为 console peer 接收 `notifyConsole` 流量

- **文件**: `packages/flux-test-server/src/gateway.ts:161-191,113-119`、`packages/flux-test-server/src/console-server.ts:427-428`
- **证据片段**:
  ```ts
  // gateway.ts:161-167 — registerConnection 对 targetId 的唯一校验是"非空"
  const targetId = url.searchParams.get('targetId') ?? '';
  if (!targetId) {
    ws.close(4000, 'missing targetId');
    return;
  }
  const peer: PeerRecord = { targetId, ws, pending: new Map(), nextId: 1 };
  this.peers.set(targetId, peer); // __console__ 一样照收
  ```
- **严重程度**: P3
- **现状**: `CONSOLE_PEER_ID = '__console__'` 是保留 peer 名，`notifyConsole` 与 `console.command.*` 都以它寻址，但 `registerConnection` 不拒绝以它作为连接参数。console-server 路径有同源 Origin 校验兜底（console 页自身 origin 合法），但 daemon `listen()` 路径下任何 loopback peer（含 01 条的页内攻击者）都可抢占 `__console__` 槽位——按 P1-MA2.1-002 的替换逻辑还会把真 console 页的连接断掉。
- **风险**: console 观测面被静默顶替/断连；`console.command.*` 的 `targetId !== CONSOLE_PEER_ID` 校验反而让顶替者独占命令通道。当前 console 为本地观测工具、不承载判定，故 P3。
- **建议**: `registerConnection` 对 `CONSOLE_PEER_ID` 直接 `ws.close(4003)`。
- **误报排除**: 01 条覆盖"伪造 target 投毒结果面"；本条是保留标识符未设防的新实例，修复面不同。
- **Confidence**: 确定。

### [MA2.1R2-06] `scheduleDebounce` 的 `cancelPendingDebounce(pendingMap, key)` 默认把被超越的 validation debounce promise 以 `undefined as T` resolve

- **文件**: `packages/flux-core/src/utils/debounce.ts:39`、`packages/flux-runtime/src/form-runtime-validation.ts:170-176,345-349`
- **证据片段**:
  ```ts
  // debounce.ts:39 — 无 resolveWith，previous.resolve(undefined as T)
  cancelPendingDebounce(pendingMap, key);
  ```
  ```ts
  // form-runtime-validation.ts:173-175
  return scheduleDebounce(sharedState.pendingValidationDebounces, path, debounce, () => {
    return sharedState.validationRuns.get(path) === runId; // Promise<boolean>
  });
  // :347-349  唯一消费点靠 falsy 兜住 undefined
  if (!shouldRun) {
    throw VALIDATION_CANCELLED;
  }
  ```
- **严重程度**: P3
- **现状**: 同 path 的两次异步校验交错时，先到的 `waitForValidationDebounce` promise 被 `scheduleDebounce` 开头的超越逻辑以 `undefined`（而非 `false`）resolve。当前唯一消费点 `if (!shouldRun)` 靠 falsy 隐式兜住，行为恰好正确；但 `Promise<boolean>` 的类型契约已被破坏，任何未来新增的 `shouldRun === false` 显式比较或 `shouldRun ? A : B` 以外用法都会静默偏离。
- **风险**: 类型契约漂移型隐患；与 arm6 P2-MA2.1-011（`in` 判存语义分裂）同族——"内部原语对 T 的语义不诚实"，但当前无行为错误。
- **建议**: `scheduleDebounce` 内部超越时以 `undefined` resolve 改为必填 `resolveWith` 参数，或 validation 调用点传 `false`（对齐 action 管线 `cancelPendingDebounce(..., createCancelledResult())` 的做法）。
- **误报排除**: 行为今日正确，不按缺陷报；按 calibration "require-stronger-evidence" 口径仅登记类型契约漂移 + 未来回归面。
- **Confidence**: 确定。

## 本轮未报（已核查排除）

- gateway `handlePeerMessage` catch 路径对已关闭 socket `peer.ws.send(...)`：探针实证 ws 对 CLOSED socket 静默丢弃、不 emit error 事件，不会崩进程。
- `abortPromise`（runner.ts:473-477）永不 settle：函数返回后闭包不可达，GC 可回收，无泄漏。
- daemon `shutdownDaemon` 等待 3s 后的 `removeDaemonState`：带 owner（pid+token）身份校验，arm6 005 修复覆盖。
- R2 debounce 修复主体（signal 观测、dispose 先 settle 再 abort）：逐路径推演无新洞；`onAbort`/timer/cleanup 三条路径对 abort listener 的拆除互相覆盖。
- dispatch `finally mergedSignalCleanup()` 推迟问题：修复后 debounced promise 均被 dispatch await，finally 前条目必已终结，arm6 003 的延迟清理面不复存在。

## 总评与下一轮切入

1. 本轮最重的信号：**gateway 信任模型修复停在 Origin 层，而主威胁模型（不可信 schema 页）就在 Origin 白名单里**（01）。01+05 同根：握手层缺一个凭据维度。
2. daemon 自愈闭环断裂（02）：健康分类把"坏"折叠进"忙"，修复 R1-004 时只考虑了忙的一侧。
3. 下一轮切入：flux-formula / flux-compiler / flux-runtime 的并发与取消残留（compileCache 交错、form-store value diff 的 R2 修复后写脊柱、withTimeout/withRetry 交错），以及 CDP 帧隔离（trace/artifacts/spec-window 的并发窗口）。
