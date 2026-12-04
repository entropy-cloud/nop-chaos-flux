# Round 1 — Open-Ended Adversarial Review (`perf/flux-cli-v2` 基建: flux-test-server daemon / gateway / launcher / profile)

- **Date**: 2026-12-04
- **Work Item**: `MA2.1` (`docs/backlog/audit-remediation-r6-roadmap.md`)
- **Starting Perspectives**: 时序攻击者（daemon 并发 /run、健康探测竞态）+ 恶意输入者（本地 WS 无鉴权、跨 origin WebSocket）+ 生命周期追踪者（daemon 状态文件所有权、peer 连接替换）
- **Scope Explored**: `packages/flux-test-server/src/{daemon-server,daemon-client,daemon-protocol,gateway,cdp-client,runner,launcher,profile-manager,spec-context,spec-replay,artifacts}.ts`（去重背景：`docs/references/reopened-design-decisions-and-audit-adjudications.md` 全文、`docs/analysis/2026-12-03-arm5-open-audit-core/` 5 轮标题，与本轮无重叠）

---

## P0-MA2.1-R1-01 [P1] gateway `listen()`（daemon 主路径）完全没有 Origin 校验，与 console 路径的 `attachToServer` 防护不一致；本地任意进程/页面可无鉴权接入并劫持任意 targetId 的输入/探针通道

- **在哪里**:
  - `packages/flux-test-server/src/gateway.ts:107-119`（`listen()`：`new WebSocketServer({ port, host: '127.0.0.1' })`，无任何 upgrade/Origin 拦截）
  - 对照已有防护：`gateway.ts:71-94`（`attachToServer` 的 P1-MA1.5-003 Origin-host 检查只覆盖 console-server 路径）
  - 加重因素：`gateway.ts:129`（`this.peers.set(targetId, peer)` 无条件覆盖已存在 peer）
- **是什么**:
  daemon 模式（`daemon-server.ts:85-86`）走 `gateway.listen()` 独立监听，**没有任何鉴权 token、没有 Origin 检查**。WebSocket 握手不受浏览器同源策略约束：被测浏览器里加载的任何页面（flux 本身定位为可渲染不可信 schema）或本机任意低权限进程，只要知道端口即可 `new WebSocket('ws://127.0.0.1:<port>/gateway?targetId=<任意或真实 targetId>')` 成为 peer：
  1. 用真实 targetId 连接会**顶掉真实页面在 `peers` map 中的槽位**——此后 Node 侧 `getPeer(targetId)` 的所有 `sendRequest`（probe 采样、输入注入）都发给攻击者的 socket，测试页面的响应被窃取/篡改（跨 spec 数据外泄）。
  2. 攻击者可直接发送 `input.click` / `input.key` / `bridge.*`（`spec-context.ts:295-357`）向被测页注入真实 OS 级输入（CDP Input domain 是 trusted events）。
  3. `attachToServer` 路径已经裁定过同类风险（P1-MA1.5-003 Origin 校验），但 daemon 主路径漏掉了同一裁决的覆盖范围——属于"旧裁定旁边的新 residual"，不是重复报告。
- **亲自核证**: 代码路径直读：`gateway.listen()`（`gateway.ts:107-119`）只注册 `connection` handler，`handleUpgrade`/Origin 逻辑仅存在于 `attachToServer`（`:71-94`）；`daemon-server.ts:86` 使用 `gateway.listen()`；`registerConnection`（`:121-140`）对连接方零认证。
- **为什么值得关心**: 该 gateway 是 perf/flux-cli-v2 的核心复用通道，未来所有 daemon 化测试都经过它；一个"渲染不可信 schema"的项目，其测试基建反而给了不可信页面一条打进测试驱动层的信任通道。
- **信心水平**: 确定（同文件两个入口防护不对称是可直接比对的 live code 事实）。

---

## P0-MA2.1-R1-02 [P1] gateway peer 替换/重连竞态：同 targetId 二次连接覆盖旧 peer，而旧 socket 的 `close` handler 会删除**新** peer 的映射并广播假 detach

- **在哪里**: `packages/flux-test-server/src/gateway.ts:128-139`
- **是什么**:
  `registerConnection` 直接 `this.peers.set(targetId, peer)` 覆盖同名 targetId 的旧 peer，既不关闭旧 ws 也不迁移其 `pending`。旧连接的 `close` handler 写死 `this.peers.delete(targetId)`——删除的是 map 里当前值（新 peer），并 `events.emit('detach')`。
  时序：页面 reload/重连（runner 在 crash 重建浏览器后重新 attach、或 flaky retry 中页面重新 installFt）→ 新旧两个 socket 短暂并存 → 旧 socket 稍后关闭 → **新 peer 从 map 中被删除** → Node 侧所有 `getPeer(targetId)` 抛 `gateway-no-peer`、attach/detach 事件错发；反之新 socket 关闭时也只删 map，旧 peer 的 pending 已在覆盖时被永久遗忘（既不 reject 也不 clear timer，`setTimeout` 仍会 fire 一次无害 reject 已被 GC 的 entry——timer 泄漏到超时为止）。
- **为什么值得关心**: 重试/重载是 flaky 测试基建的最高频路径；这个竞态会把"页面正常刷新"放大成整条 spec 的 gateway 通道失联，且表现为随机、难复现。
- **信心水平**: 确定（逻辑直证；timer 泄漏部分为很可能）。

---

## P0-MA2.1-R1-03 [P1] `ensureDaemon` 对"忙碌/健康探测失败"的 daemon 会走向 **spawn 第二个同 profile daemon**：`stopDaemon` 收到 409 返回 false 后继续执行，且 `acquireDaemonLock` 超时返回 `null` 被无视

- **在哪里**:
  - `packages/flux-test-server/src/daemon-client.ts:154-177`（health 失败 → `stopDaemon`（409 时返回 `false`，不重试不中止）→ 无条件 `acquireDaemonLock` → re-check 再次失败 → 再次 `stopDaemon`（再次 false）→ `spawner(instanceKey)`）
  - `daemon-protocol.ts:181-211`（`acquireDaemonLock` 竞争超时返回 `null`）
  - `daemon-client.ts:164,196-198`（`lockPath` 为 `null` 时 `finally releaseDaemonLock(null)` 直接跳过——无锁保护地 spawn）
- **是什么**:
  场景 A（忙碌误杀链）：CLI B 在 CLI A 的 run 进行中启动；`probeDaemonHealth`（默认 500ms，`daemon-server.ts:115-123` 还要等 Chrome CDP `Browser.getVersion` 500ms，Chrome 繁忙时易超时/503）失败 → B 走 `stopDaemon` → daemon `/shutdown` 返回 409 → `stopDaemon` 返回 `false` → B 仍继续加锁、re-check（再次失败）、再次 stop（再次 false）→ **spawn 第二个 daemon**，第二个 daemon 用同一 instanceKey `writeDaemonState` 覆盖状态文件，并尝试在同一 Chrome profile 目录上启动浏览器（profile 锁冲突或第二实例）。
  场景 B（锁超时穿透）：两个 CLI 同时 spawn，`acquireDaemonLock` 10s 超时返回 `null`，`ensureDaemon` 不检查 `null` 直接 spawn——锁机制在最需要它的并发场景下静默失效。
- **为什么值得关心**: daemon 的全部价值就在并发复用；这条路径让"并发启动 + daemon 忙碌"这一必然场景退化为双 daemon、状态文件互踩、profile 冲突，正是 P4 multi-instance isolation 交付声称已关闭的问题面。
- **信心水平**: 确定（控制流直证；409→false→继续 的分支无任何护栏）。

---

## P0-MA2.1-R1-04 [P2] daemon `close()` 无条件 `removeDaemonState(instanceKey)`，可能删掉**继任 daemon**的状态文件；配合 R1-03 形成状态文件互踩循环

- **在哪里**: `packages/flux-test-server/src/daemon-server.ts:235`（`removeDaemonState(options.instanceKey, baseTmpDir)`，无所有权比对）
- **是什么**: 状态文件以 instanceKey 命名，不含 daemon 自身身份。R1-03 的双 daemon 场景下：旧 daemon 被 SIGKILL/SIGTERM/idle-close 时执行 `removeDaemonState`，删除的可能是新 daemon 刚写的 state（新 token/port）→ 下一个 CLI 看不到 state → 再 spawn 第三个 daemon…… 另一侧 `stopDaemon`（`daemon-client.ts:129`）也在 kill 后 `removeDaemonState`，同一把钥匙多人可删。正确形态应是删除前校验文件内容中的 `pid/port/token` 是否属于自己。
- **信心水平**: 确定（代码无任何身份校验；双 daemon 前置场景见 R1-03）。

---

## P0-MA2.1-R1-05 [P2] daemon `/run` 无超时且 `inFlight` 只减不清：一次挂死的 run 让 daemon 永久拒绝 `/shutdown`（409）、永不 idle 退出，客户端 fetch 也无超时 → 双侧永久挂起

- **在哪里**:
  - `packages/flux-test-server/src/daemon-server.ts:149-179`（`inFlight += 1` 后 `await runImpl(...)` 无超时包裹；`/shutdown` 在 `inFlight > 0` 时一律 409；idle timer 只在 `inFlight === 0` 时 arm）
  - `packages/flux-test-server/src/daemon-client.ts:207-215`（`runViaDaemon` 的 fetch 无 `AbortSignal.timeout`，依赖 dispatcher `headersTimeout: 0 / bodyTimeout: 0`）
- **是什么**: 浏览器 crash 检测（`slot.abortHandlers`）覆盖了大部分挂起，但 `runSpecs` 中 `finalizeSpecDiagnostics`、CDP `send` 默认 10s 超时重试、以及任何未设超时的 Node 侧 promise 挂起都会让该 run 永不结束。此后 daemon：idle 退出被抑制、`/shutdown` 409（`stopDaemon` 返回 false）、`ensureDaemon` 后续每次都会走 R1-03 的重复 spawn 路径。没有任何"强杀 inFlight run"或 run 级 watchdog。
- **信心水平**: 很可能（挂死源需要具体路径触发，但一旦发生没有任何恢复通道是确定的）。

---

## P0-MA2.1-R1-06 [P2] `runViaDaemon` 静默丢弃全部函数型 RunnerOptions：`onShareEvidence` 被剥离后 daemon 模式静默失去失败 evidence 回传，且无任何告警

- **在哪里**: `packages/flux-test-server/src/daemon-client.ts:206`（仅显式剥离 `onResult`/`overrides`，其余函数字段靠 `JSON.stringify` 隐式丢弃）
- **是什么**: `RunnerOptions.onShareEvidence`（`runner.ts:85`，TR6 失败回传）在 daemon 模式下被 `JSON.stringify` 静默吞掉——本地直跑与 daemon 跑行为分叉：同一失败 spec，直跑产出 share evidence，daemon 跑什么都不产。没有运行时检测"序列化后丢失了函数字段"的守卫。同类风险适用于未来新增的任何回调选项：新增即静默降级。
- **信心水平**: 确定（`JSON.stringify` 丢函数是语义事实；影响面为 evidence 功能降级而非崩溃）。

---

## P0-MA2.1-R1-07 [P3] `sweepOrphanProfiles` 依据 `meta.json` 的 PID 做 SIGKILL：共享 tmpdir 中 profile 目录可被预伪造，PID 复用可杀无辜进程

- **在哪里**: `packages/flux-test-server/src/profile-manager.ts:141-190`
- **是什么**: `flux-test-profiles/` 在共享 `tmpdir()` 下（`mkdirSync` 未设 `0o700`，`:50`），任意本地用户可预写 `meta.json`（ownerPid/chromePid 均为 attacker 指定）→ 下一个 `launchBrowser`（`:119` 每次启动前 sweep）会对攻击者指定的 `chromePid` 发 `SIGKILL`。同一用户场景下也有经典 pid-reuse：owner 死后 chromePid 被系统复用给无关进程即被误杀。目录权限与 meta 来源均无校验。
- **信心水平**: 确定（多用户主机上可利用；单用户 dev 机上为低概率 pid-reuse 隐患）。

---

## P0-MA2.1-R1-08 [P3] daemon `/run` 请求体无大小上限、`specPaths`/`reportPath`/`artifactsDir` 接受绝对路径：持 token 者可令 daemon 任意读写路径

- **在哪里**: `packages/flux-test-server/src/daemon-server.ts:69-76`（`readJsonBody` 无限累积 Buffer）、`:149-167`（`...body` 直接交给 `runSpecs`，`reportPath`/`artifactsDir`/`specPaths` 未白名单化）
- **是什么**: token 明文存于 tmpdir state 文件（0600，同用户可读），凡拿到 token 的本机代码即可让常驻 daemon 把任意路径写入 `reportPath`、把任意本地 `.ts` 作为 spec 打包进浏览器求值。同用户威胁模型下危害有限，但 daemon 是 detached 常驻进程，值得一个 `resolve` 白名单（限 repo/`_tmp` 下）。
- **信心水平**: 确定（能力存在）；严重度定为 P3（威胁模型限同用户）。

---

## 总评

本轮最值得关注的 3 个方向：

1. **gateway 的鉴权/连接生命周期**（R1-01 + R1-02 同根：`registerConnection` 把"连接"当作可信且独占的资源，既不认证也不处理重连）。
2. **daemon 所有权模型缺失**（R1-03 + R1-04 + R1-05：state 文件、profile、inFlight run 都没有"谁拥有、如何移交、如何强杀"的答案，全部靠 best-effort rm/409）。
3. **daemon 模式与直跑模式的语义漂移**（R1-06：函数字段静默剥离，没有 parity 守卫）。

## 盲区自评

- 本轮未深入 `console-server.ts`（536 行）与 `flake-stats/run-history/spec-discovery` 的持久化竞态。
- 未做动态复现（探针仅代码级直证）；R1-02/R1-05 值得下一轮用 `mock-cdp.ts` 做时序复现。
- `scripts/bench/*` 与 `check-flux-cli-perf-baseline.mjs` 完全未触碰——留给第 2 轮。
