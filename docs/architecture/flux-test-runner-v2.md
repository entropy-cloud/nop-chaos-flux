# flux-test-runner v2 — 并发执行模型、参数面与双模契约

Status: normative owner doc for the flux-cli-performance-roadmap design batch (D1–D4). D1 authored §1–§4 and §9; D2 authored §5; D3 authored §6; D4 authored §7–§8, which are held in a companion owner doc `flux-test-runner-v2-daemon.md`（40–50 KB 拆分规则）— this file carries only their summaries and navigation links. Source plans live under `docs/plans/` (D1: `docs/plans/2026-12-02-fcd1-concurrency-execution-model-design-plan.md`, D2: `docs/plans/2026-12-02-fcd2-multi-instance-isolation-design-plan.md`, D3: `docs/plans/2026-12-02-fcd3-assertion-fast-path-design-plan.md`); execution roadmap: `docs/backlog/flux-cli-performance-roadmap.md`.

## §1 总览与双模契约

v2 的目标执行模型：单个 Node 进程内一个常驻 `BrowserHandle` + 一个常驻 `TestGateway`，N 个 spec 在 N 个独立 Target（Tab/Context）上并发执行，事件按 `targetId` 路由归档，结果确定性排序。v1 的串行 `for` 循环（`packages/flux-test-server/src/runner.ts` `runSpecs()`）退化为 `workers = 1` 的特例。

**双模契约**（H1 人工签核裁决，2026-12-02）：

- **缺省/显式页内执行（`in-page`，缺省）**：每个 spec 仍如 v1 一样独占一个新开 Target，spec 体内所有 `ft.*` 交互都发生在该页的 in-page kernel（`window.__NOP_DEBUGGER_API__` + flux-test-driver）上下文中。「页内」是契约边界而非实现巧合：driver、断言、probe、bridge 全部以「当前 spec 的 target」为作用域，禁止隐式跨页读写。
- **可选跨页模式（`cross-page`，少量场景显式 opt-in）**：为多页协同场景（弹窗开新 Tab、`window.open`、跨页跳转断言）预留。跨页模式要求：
  - 重注边界：凡需在目标页新 document 生效的注入（driver 安装面、捕获开关）一律走 `Page.addScriptToEvaluateOnNewDocument`（v1 已有两处先例：launcher 的 storage-clear 注入与 WT9 的捕获 arm），禁止依赖「只 evaluate 一次」的易失全局。
  - 显式 `inPage(fn)` 边界：跨页 spec 中所有作用于「默认主页」的断言/交互必须包在 `inPage(fn)` 内；`fn` 外的 `ft.*` 调用语义未定义（P1 阶段直接抛错）。`inPage` 的 driver 侧导出**延后**到跨页模式实施 plan（见 §4 双包导出面声明），P1 不落。

## §2 进程内并发阻塞点清单与消除方案

对账 live 源码（2026-12-02，`perf/flux-cli-v2` HEAD）。每行给出阻塞机制与 v2 消除方案。

| #   | 阻塞点                                                                                                                                                                     | 机制                                                                                                                                                                                                                      | v2 方案                                                                                                                                                                                                              |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1  | `packages/flux-test-server/src/runner.ts:110` 模块级 `let activePage`                                                                                                      | real-input relay / `bridge.*` / `probe.*` 全部取「唯一活跃页」，并发时多 spec 互相打 到对方页上                                                                                                                           | 删除模块级单例；按 `targetId` 建 `Map<targetId, SpecExecutionContext>`（§3），request 路由以 gateway 回传的第 3 参 `targetId` 查表                                                                                   |
| B2  | `runner.ts:155,156,227` 单闭包态 `lastMouse` / `window` / `wt9Ref`                                                                                                         | 鼠标坐标、spec 事件窗口、WT9 捕获句柄都是 run 级单槽，并发互相覆写                                                                                                                                                        | 全部下沉进 `SpecExecutionContext`（per-target）：`lastMouse`、`window: SpecEventWindow`、`wt9Ref`、`collectProbeSeeds` 闭包各自独立                                                                                  |
| B3  | `runner.ts:255-261` `gateway.onRequest(async (method, params) => ...)` 丢弃第 3 参 `targetId`；`probe.*` 来自保留 peer `CONSOLE_PEER_ID`（`gateway.ts` 常量，非 spec Tab） | input/bridge/probe 无法区分来源 target                                                                                                                                                                                    | handler 签名补 `targetId`；spec 发起的 `input.*`/`bridge.*` 按 `targetId` 查表路由；`probe.*` 走 §3 的目标页解析策略（console peer 无 spec targetId，不进 Map）                                                      |
| B4  | `launcher.ts:177,196-198` `newPage()` 在默认 `BrowserContext` 建 Tab 并注入 `localStorage.clear(); sessionStorage.clear()`                                                 | 多 Tab 并发时 storage-clear 注入与跨 Tab 存储互相竞态；同一默认 Context 下权限/下载等 browser 级状态共享                                                                                                                  | 完整隔离契约（per-worker `BrowserContext`、storage 分区、`Browser.grantPermissions`/下载行为的作用域边界）**移交 §5/D2**；本节只裁决：v2 缺省 per-target 独立 Context，`--no-multi-instance` 退回单默认 Context 串行 |
| B5  | `bridges.ts:63,71,77,109`                                                                                                                                                  | `Browser.grantPermissions`（browser 级，无 target 作用域）、`Browser.setDownloadBehavior` + `downloadBehaviorSet` 单布尔（browser 级且一次性 arm）、同毫秒 `setInputFiles` 上传批目录 `${Date.now()}-${process.pid}` 碰撞 | 权限与下载行为改 per-Context/per-Session CDP 面（详见 §5/D2 契约，P1 先做最小修正：arm 状态进 `BridgeState` 的 per-target 子槽）；上传批目录加 per-target 前缀 + 计数器保证唯一                                      |
| B6  | `spec-loader.ts:32` `bundleSpec()`（`runner.ts` 内 per-spec 调用）串行 `esbuild.build()`                                                                                   | bundling 在 spec 关键路径上串行阻塞                                                                                                                                                                                       | bundling 前移：worker 派发前对全部 spec 并发预 bundle（`Promise.all`，esbuild 本身可并发），driver 代码维持单次 `bundleStandalone`；编译缓存策略归 §8/D4                                                             |

## §3 Worker 池调度、失败隔离、重试、分片与 fail-fast 模型

- **调度（LPT 长耗时优先）**：派发前按预估耗时（历史 run 的 spec duration，来自 run-history；首跑退化为 spec 文件大小/缺省同权）降序排序，逐个投给最先空闲的 worker（LPT greedy），降低尾延迟。排序仅影响派发序，不影响最终结果序。
- **执行上下文**：`Map<targetId, SpecExecutionContext>`，value 含 page handle、`SpecEventWindow`、`wt9Ref`、`lastMouse`、capture、probe seeds 闭包。gateway 事件（`assert.result`/`test.result`/`log.emit`/`dom.mutated`）按 `arg.targetId` 查表归档到对应窗口；窗口在 spec settle 时关闭，晚到帧丢弃（v1 语义保持）。`probe.*`（peer 为 `CONSOLE_PEER_ID`）目标页解析策略：优先取请求 `params.targetId`；缺省回退「唯一活跃」Context；多活跃时回退最近活跃 Context 并在应答中标注 `ambiguous`。
- **失败隔离**：单个 spec 失败/超时只关闭其 target 与窗口，不影响其余 worker。浏览器崩溃（`browserHandle` 失活/DetachedFromTarget 风暴）：标记该 worker 失效，重建 `BrowserHandle` 后该 worker 继续消费队列；已丢失的 in-flight spec 判 `failed`（错误信息含 `browser-crashed`），可被 retries 覆盖。
- **重试（`--retries N`）**：仅对 `failed`/`timeout` spec 重试，每次重试新开干净 Context（等价首跑隔离）；重试结果归并至 `SpecResult`（增加 `attempts` 与最终态为准；`expected-failure` 不重试）。
- **分片（`--shard i/n`）**：LPT 排序后按 round-robin 均衡切片（第 k 个 spec 给 worker `k mod n`，i 从 1 计），同输入 + 同分片参数 → 确定性子集。
- **确定性结果排序**：`RunSummary.results` 始终按原始 `specPaths` 输入序排序输出（完成序仅用于 `onResult` 流式回调）。
- **fail-fast（`--fail-fast`）**：首个非 `expected-failure` 失败即停止派发新 spec，等待在飞 spec 收尾后按既有汇总/退出码路径返回（exit 1）。

## §4 CLI 与 `RunnerOptions` 参数面定稿

新增 `RunnerOptions`/`CliArgs` 字段与 CLI flag 一一对应：

| Flag                                     | RunnerOptions               | 缺省                                                                                                          | 语义与非法值                                                      |
| ---------------------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | --- | ----- | --- | --------------- |
| `--workers N`                            | `workers`                   | `Math.min(4, Math.max(2, Math.floor(os.cpus().length / 4)))`，且不超过 `specPaths.length`；单 spec 自动退化 1 | 正整数；`<= 0` 或非整数 → exit 2                                  |
| `--serial`                               | （等价 `workers = 1` 显式） | 关                                                                                                            | v1 行为显式退出                                                   |
| `--retries N`                            | `retries`                   | `0`                                                                                                           | 非负整数；非法 → exit 2                                           |
| `--shard i/n`                            | `shard: { index, total }`   | 关（不分片）                                                                                                  | 1-based；`i < 1                                                   |     | i > n |     | n < 1` → exit 2 |
| `--reuse-browser` / `--no-reuse-browser` | `reuseBrowser`              | `true`（复用常驻 browser + gateway）                                                                          | `--no-reuse-browser` 显式覆盖缺省（每 spec 独立 boot，v1 兼容面） |
| `--no-multi-instance`                    | `multiInstance: false`      | 允许同进程多 Target/Context 并发                                                                              | 开启后退回单默认 Context 串行                                     |
| `--fail-fast`                            | `failFast`                  | `false`                                                                                                       | 首个非 expected-failure 失败停派发                                |

**冲突优先级**：`--serial` 与 `--no-multi-instance` 均强制有效 `workers = 1`，**显式声明高于 `--workers N`**；同时给出时以 `--serial` > `--no-multi-instance` > `--workers N` 生效，CLI 打印一行提示（`flux-test: --serial wins, workers forced to 1`），不报错。

**Decision（取舍 / 替代方案 / 残余风险）**：

- workers 缺省公式取保守下限（cpus/4，clamp 2–4）：替代方案「无上限」在单机 16 核 + 重型 designer spec 场景实测会导致内存与合成事件抖动；残余风险：低核机器缺省 2 仍可能过载，靠 `--serial`/`--workers 1` 显式降级。
- `--no-reuse-browser` 保留而非删除：替代方案「只留复用」会破坏 `--open` console 场景与 v1 测试桩（`overrides.browser`）兼容；残余风险：双路径长期维护成本，D4 daemon 落地后再评估收窄。
- `--serial`/`--no-multi-instance` 采用「静默覆盖 + 提示」而非报错：报错会破坏脚本组合性；残余风险：用户误配未被强提示，靠 CLI 输出可观测。
- `--fail-fast` 只停派发不杀在飞：杀在飞会丢失诊断工件；残余风险：最坏等待一个满超时 spec。

**双包导出面变更预告**：

- `packages/flux-test-server/src/index.ts` P1 增量：`RunnerOptions` 新增字段随既有 `type RunnerOptions` 再导出自动生效；新增再导出 `ShardOptions`、`ResolvedWorkerPlan`（调度器类型）与 `resolveWorkerPlan()`（缺省值/冲突解析纯函数，供 CLI 与测试共用）。
- `packages/flux-test-driver/src/index.ts` P1 **零变更**声明：`inPage` 等跨页 driver API 延后至跨页模式实施 plan，P1 不新增任何导出。

## §5 单窗口多实例与隔离契约

本节为 D2 规范性契约，作为 P4 隔离测试矩阵与 P5 in-page Spike 的唯一验收依据。

### §5.1 隔离底线裁决：Per-Spec `BrowserContext`

- **锁定决策**：N Target 并发一律采用 **per-spec `BrowserContext`**。派发前 `Target.createBrowserContext({ disposeOnDetach: true })` 建独立上下文，经 `Target.createTarget({ url: 'about:blank', browserContextId })` + `Target.attachToTarget({ targetId, flatten: true })` 开立 Tab，结束即 `Target.disposeBrowserContext({ browserContextId })` 整上下文回收。
- **弃用备选（「per-worker-slot 复用 + 显式擦除」）**：理由：① 须逐项手写擦除 cookie/WebStorage/IndexedDB/CacheStorage/SW/权限/下载，漏一项即跨 spec 污染；② 未决 IndexedDB 事务、`BroadcastChannel` 与已注 `Page.addScriptToEvaluateOnNewDocument` 难保零残留；③ 建毁独立 Context 仅毫秒级，远低于脏状态排查成本。残余风险：高并发下 Context 建毁带来轻微内存波动，由 §4 workers 上限与 §5.3 回收兜底。
- **`--no-multi-instance` 回退**：按 §4 强制 `workers = 1`，跳过 `Target.createBrowserContext`，退回默认 Context 串行并保留 `packages/flux-test-server/src/launcher.ts:196-198` storage-clear 注入作兼容兜底。

### §5.2 11 维隔离契约矩阵

| #   | 维度                                          | v1 基线缺口                                                                                                                                                                                           | v2 隔离契约与 CDP / 运行时原语                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | 归属  |
| --- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| ①   | Cookie                                        | `launcher.ts:176-198` 默认 Context 共享 cookie jar                                                                                                                                                    | `Target.createBrowserContext` 独立 cookie jar，dispose 清零                                                                                                                                                                                                                                                                                                                                                                                                                                                       | P1/P4 |
| ②   | `localStorage` / `sessionStorage`             | `launcher.ts:196-198` 清空默认 Context，并发写-清竞态                                                                                                                                                 | per-spec `BrowserContext` 天然分区；仅 `--no-multi-instance` 保留 clear 注入                                                                                                                                                                                                                                                                                                                                                                                                                                      | P1/P4 |
| ③   | IndexedDB / CacheStorage                      | 默认 Context 跨 Tab 共享且无清理                                                                                                                                                                      | per-spec `BrowserContext` 独立分区，dispose 连带销毁                                                                                                                                                                                                                                                                                                                                                                                                                                                              | P1/P4 |
| ④   | Route / 网络拦截                              | 未启用 CDP `Fetch.enable`；经 `packages/flux-test-driver/src/ft.ts:159-169` → `packages/flux-test-server/src/bridges.ts:53-58` 注 initScript，与共享 mock server 交互                                 | ① `bridge.addInitScript` 经 `Page.addScriptToEvaluateOnNewDocument` 绑定单 `page.sessionId`，多 Target 天然隔离；② 共享 dev/mock server 须无状态或按 spec/令牌分命名空间，禁跨 spec 可写单例；③ 未来网络拦截须按 `page.sessionId` 启用 CDP `Fetch.enable`，禁 browser 级全局拦截                                                                                                                                                                                                                                  | P4    |
| ⑤   | Fake Clock 与驱动原生时钟缓存                 | `packages/flux-test-server/src/clock-shim.ts:65` 偏移 `performance.now`（`fixed + (realPerfNow() - perfAnchor)`）并包 `Date`/`setTimeout`；驱动 5 处未缓存原生时钟                                    | ① 假时钟限定于单页 JS realm（per-`sessionId`）；② `flux-test-driver` 模块加载时（早于 `clockSetFixedTime`）必须缓存原生 `performance.now`/`setTimeout`/`clearTimeout`/`Date.now`，覆写 5 处：`packages/flux-test-driver/src/helpers.ts:24-30`（`monotonicNow`）、`packages/flux-test-driver/src/locator.ts:14,279-281`、`packages/flux-test-driver/src/expect-web.ts:123`、`packages/flux-test-driver/src/expect.ts:336`、`packages/flux-test-driver/src/kernel.ts:177-179,242,263,273`，消除假时钟下驱动超时漂移 | P4    |
| ⑥   | Console / PageError / `UnattributedException` | `packages/flux-test-server/src/runner.ts:156` 单闭包 `window`；`packages/flux-test-server/src/artifacts.ts:35-39,345-353` `UnattributedException` 无 `targetId`/`spec` 归属                           | ① `artifacts.ts:252-354` `wireSpecCapture` 按 `sessionId` 归界至 per-target `SpecExecutionContext` 独立 `SpecCapture`/`SpecEventWindow`（P1 消单 `window`）；② `UnattributedException` 补 `{ targetId?: string; spec?: string }`，关窗后 `Runtime.exceptionThrown` 回填来源 `targetId` 与 `spec`，零污染他页报告                                                                                                                                                                                                  | P1/P4 |
| ⑦   | Permissions 与 OS 剪贴板                      | `bridges.ts:63` `Browser.grantPermissions` 无 `browserContextId`；OS 系统剪贴板跨 Context 共享（`cal`/`notion`/`linear` replica spec 均读写剪贴板）                                                   | ① 改调 `Browser.grantPermissions({ permissions, browserContextId })`；② **OS 剪贴板裁决**：**推荐缺省 per-page 剪贴板虚拟化**（`Page.addScriptToEvaluateOnNewDocument` 注入内存 `navigator.clipboard` shim，消跨 Tab/OS 竞态、零串行瓶颈、兼容无头 CI）；**兜底为 runner 级 async mutex**，仅对显式声明走原生快捷键的极少数 spec 在 write→paste 临界区加锁（不作缺省，避免持锁放大尾延迟与改造 spec 锁边界）                                                                                                      | P4    |
| ⑧   | Download 与 `frameId` 路由                    | `bridges.ts:16-32,66-98` 单 `BridgeState` 存下载态；`Browser.setDownloadBehavior` 无 `browserContextId`；`Browser.downloadWillBegin` browser 级派发且仅含 `{ frameId, guid, url, suggestedFilename }` | ① 每 Context 独立 `downloadDir`，调 `Browser.setDownloadBehavior({ behavior: 'allow', downloadPath, browserContextId, eventsEnabled: true })`；② 建页/导航完成及 `armDownload` 时经 `Page.getFrameTree`（per-`sessionId`）维护 `Map<frameId, targetId>`（辅以 `Page.frameAttached`/`frameDetached` 同步），按 `frameId` 将 `Browser.downloadWillBegin` 路由至对应 Context 的 `downloadWaiters`/`capturedDownload`；孤立事件丢弃并告警                                                                             | P4    |
| ⑨   | Upload 目录与句柄                             | `bridges.ts:109` `${Date.now()}-${process.pid}` 同毫秒并发目录碰撞覆写同名文件                                                                                                                        | 每 Context 独立 `uploadDir`，每次 `setInputFiles` 以 `${targetId}-${++uploadSeq}-${nonce}`（单调递增序号 + 随机 nonce）生成 `batchDir`，保留 basename 供 `DOM.setFileInputFiles` 还原 `File.name`；teardown 清理                                                                                                                                                                                                                                                                                                  | P1/P4 |
| ⑩   | `axeInjected` 状态                            | `bridges.ts:25,140-145` 共享单一布尔，Tab A 注入后 Tab B 跳过注入报错                                                                                                                                 | 下沉为 `SpecExecutionContext` 独立布尔（主文档重导航归零）                                                                                                                                                                                                                                                                                                                                                                                                                                                        | P1/P4 |
| ⑪   | Viewport / Touch / Timezone / Emulation       | 走 `sessionSend`（`launcher.ts:237,270`、`bridges.ts:132`），`touchEnabled`/`mouseButtons` 在 `PageHandle` 闭包（`launcher.ts:219,221`），缺并发验证                                                  | 保持 `Emulation.setDeviceMetricsOverride` / `Emulation.setTouchEmulationEnabled` / `Emulation.setTimezoneOverride` 严格 per-`sessionId`；禁提升模拟态为共享态，纳入 P4 回归                                                                                                                                                                                                                                                                                                                                       | P4    |

### §5.3 `Target.disposeBrowserContext` 回收生命周期

- **正常结束（normal）**：settle → 置 `window.closed = true`、卸载 `wireSpecCapture` 与 `frameId` 映射 → 清理未决 `downloadWaiters` → 关 Target → `Target.disposeBrowserContext({ browserContextId })` → best-effort 删 per-context `downloadDir`/`uploadDir`。
- **Spec 抛错（error）**：Context 存活期内先抓失败工件（screenshot/console/network/DOM snapshot/probe），再走同 normal 回收序列；teardown 异常仅记日志，绝不覆写原 spec 错误。
- **Spec 超时（timeout）**：立即置 `window.closed = true` 阻断晚到帧，reject 在飞 `downloadWaiters`/real-input Promise，限时（2s）调 `Target.disposeBrowserContext({ browserContextId })` 强回收主 Tab/弹窗/Worker；超时则告警并交 §3 worker 重建路径恢复。
- **浏览器崩溃（browser crash）**：`CdpClient` 断连或 `Target.detachedFromTarget` 风暴时跳过远端 dispose，直接本地清扫全部在飞 Context（卸监听、reject waiters、清 `frameId` 表与临时目录），将丢失 spec 判 `failed`（含 `browser-crashed`，受 `--retries` 覆盖），由 §3 重建 `BrowserHandle`。

### §5.4 P4 隔离契约对抗测试矩阵（6 类，覆盖全 11 维）

均在 `--workers >= 2` 下并发跑 Tab A ∥ Tab B，全部程序化断言验真：

| 类  | 测试名称                                         | 维度 | 对抗场景与程序化通过判据                                                                                                                                                                                                                                                              |
| --- | ------------------------------------------------ | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | Storage & Cookie 交叉读写                        | ①②③  | Tab A 写 cookie/`localStorage`/`sessionStorage`/IndexedDB/CacheStorage，Tab B 同源并发反向写异键；断言初始 5 项全空且双向零可见；`--no-multi-instance` 对照等价                                                                                                                       |
| T2  | Route / InitScript 与 Mock 拦截                  | ④    | Tab A `ft.addInitScript` 劫持 `window.fetch` 并带专属令牌访 mock，Tab B 不注或注异 payload 同路径请求；断言响应体隔离、Tab B 未执行 Tab A 脚本                                                                                                                                        |
| T3  | Fake Clock + Timezone 交叉                       | ⑤⑪   | Tab A 设 `clockSetFixedTime(2000-01-01T00:00:00Z)` + `setTimezoneOverride('UTC')`，Tab B 真时钟 + `Asia/Shanghai`，双页执行带 `timeoutMs` 轮询；断言时钟/时区互不串扰且 Tab A 驱动超时按原生单调时钟准确触发                                                                          |
| T4  | 错误 / Console / `UnattributedException` 归属    | ⑥    | Tab A 窗内打 `console.error`、抛异常并于 settle 后延迟抛窗外异常，并发 Tab B 跑正常 spec；断言 Tab B `passed` 且零含 Tab A 特征串，Tab A 窗外异常在 `unattributed` 携带准确 `targetId` 与 `spec`                                                                                      |
| T5  | Permissions / Clipboard + Download + Upload 竞态 | ⑦⑧⑨  | ① Tab A/B 授权并并发读写 `'token-A'`/`'token-B'`（未授权 Tab C 拒访），各自读回本页令牌；② 同毫秒下 `a.txt`/`b.txt`，按 `frameId` 路由各自 `waitForDownload` 准确命中且落独立目录；③ 同毫秒上传同名异内容文件（均 `same.txt`，`'AAA'` vs `'BBB'`），断言 `File.name` 与内容严格不覆写 |
| T6  | Axe + Viewport + Touch 状态隔离                  | ⑩⑪   | Tab A 切 375×667 + `enableTouch` + `axeRun`，并发 Tab B 持 1280×800 无 touch 并随后首次 `axeRun`；断言 Tab B `innerWidth === 1280` 且独立完成 axe 注入返回本页结果（无 `axe is not defined`）                                                                                         |

### §5.5 P5 in-page 多实例可行性 Spike 判据与 Go/No-Go 决策表

P5 评估单 Tab 挂载多 Flux app 实例以进一步削减 Target 开销；本节仅锁硬判据，不预判结论。

**5 项硬判据**：

1. **C1（零模块级全局单例泄漏）**：同页多实例调 `createRendererRuntime`（`packages/flux-runtime/src/runtime-factory.ts`）、store、registry、plugin 与 `window.__NOP_DEBUGGER_API__` 并行挂载，状态/订阅/句柄注册表零串扰。
2. **C2（DOM / Portal / `z-index` / CSS 变量隔离）**：各实例绑独立根容器（或 Shadow DOM），`Dialog`/`Popover`/`Tooltip`/`Toaster` 等 Portal 可定向至各自根容器而非争抢 `document.body`，层叠上下文与 CSS 变量互不覆写。
3. **C3（Hash 路由与全局事件去冲突）**：具备内存路由取代直写 `window.location.hash`，并解决 `window` 级 `keydown`/`resize`/`error` 与 `ft.addInitScript` 页级注入冲突。
4. **C4（249 spec 与 `ft` API 改造成本上限）**：现有 249 个 spec 无需大规模重写（由 `ft` 透明作用域适配层限定到实例根容器；需手工改 >5% spec 或破坏 `ft` 语义即不通过）。
5. **C5（实测定量收益门禁）**：按 roadmap 横切 3 协议（负载门控 + warmup 1 + 3 轮 ABBA）实测，相对 P1+P4 多 Target `BrowserContext` 池，全量 wall 净收益 **≥15%** 且 §5.4 全部 6 类隔离测试零回退。

**Go / No-Go 裁决表**（绑定 `docs/backlog/flux-cli-performance-roadmap.md` 横切 7 与 横切 9-①）：

| 裁决      | 触发条件        | 强制后续动作                                                                                                                      |
| --------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| **Go**    | C1–C5 全 PASS   | 依 roadmap **横切 7** 预授权，附实测数据与 6 类隔离测试全绿证据向 roadmap `Phase Status` 追加 P5 正式落地行                       |
| **No-Go** | C1–C5 任一 FAIL | 依 roadmap **横切 9-①** 形成书面放弃结论并记入 P5 plan `## Human Sign-Off` 节待人工签字；**无人工签字即视为未裁剪、scope 仍开放** |

## §6 断言快路径与定位器加速契约

本节为 D3 规范性契约，作为 P2 实施的唯一验收依据（P2 验收：`input-suggest` ≥1.5× Playwright）。

### §6.1 外层唯一重试循环 + 内层即时探针不变量

**根因**：`packages/flux-test-driver/src/expect-web.ts:24-98` 外层自带 `while (monotonicNow() < deadline)` 轮询（`:35` 固定 `sleep(50)`），却把 `options` 透传给内含 `retry`（`packages/flux-test-driver/src/locator.ts:31-44`）的方法：`isVisible`（`:45,51`）、`isEnabled`（`:88,94`）、`text`（`:57,63`）、`attr`（`:69`）、`inputValue`（`:76`）（实现于 `locator.ts:155-198`）。对已隐藏/已卸载元素调 `toBeHidden({ timeoutMs: 5000 })` 或 `.not.toBeVisible()` 时，内层 `isVisible` 死等满额超时才返回 `false`，占 `input-suggest` dur 的 **80.4%**（全仓 199 处受影响）；`text`/`attr`/`inputValue` 缺元素时内层直接抛错击穿外层重试；`:29` 的 `while` 在 `timeoutMs === 0` 时跳过首探。

**不变量（P2 锁定）**：重试/超时仅在 `expect-web.ts` 外层存在，改 `do { ... } while (nativeNow() < deadline)`（保障 `timeoutMs: 0` 仍探 1 次）；9 类内层探针一律同步即时探测（`probeNow`，零嵌套 `retry`，可见性用 `locator.ts:55-63` `isElementVisible` 兼容 SVG），返回 `{ found, pass, actual }`，外层判据 `last.found && (last.pass !== inverted)`。9 类断言 × 正/反 × 缺失元素（`null`）真值矩阵（✓=首轮即过，✗=轮询至超时）：

| 断言              | 正向（在）   | `.not`（在） | `null` 正向    | `null` `.not`  |
| ----------------- | ------------ | ------------ | -------------- | -------------- |
| `toBeVisible`     | ✓ 可见       | ✓ 不可见     | ✗（`found:T`） | **✓**（即返）  |
| `toBeHidden`      | ✓ 不可见     | ✓ 可见       | **✓**（即返）  | ✗（`found:T`） |
| `toHaveCount`     | ✓ `cnt===n`  | ✓ `cnt!==n`  | ✓ `n===0`      | ✓ `n!==0`      |
| `toContainText`   | ✓ 含子串     | ✓ 不含子串   | ✗（`found:F`） | ✗（not found） |
| `toHaveText`      | ✓ `trim===e` | ✓ `trim!==e` | ✗（`found:F`） | ✗（not found） |
| `toHaveAttribute` | ✓ 存在/等值  | ✓ 缺失/不等  | ✗（`found:F`） | ✗（not found） |
| `toHaveValue`     | ✓ 值等       | ✓ 值不等     | ✗（`found:F`） | ✗（not found） |
| `toBeEnabled`     | ✓ 可用       | ✓ 禁用       | ✗（`found:F`） | ✗（not found） |
| `toBeDisabled`    | ✓ 禁用       | ✓ 可用       | ✗（`found:F`） | ✗（not found） |

可见性与计数把 `null` 视作有效域值（`found: true`，`toBeHidden`/`.not.toBeVisible` 微秒级首轮返回）；其余 6 类属性/状态断言在 `null` 时返回 `found: false`（不随 `.not` 反转，对齐 Playwright 严格存在性，杜绝未挂载/错选择器假过，并修复 v1 `toBeDisabled` 缺失误通）。

**原生时钟自保**：`packages/flux-test-server/src/clock-shim.ts:59-66` 偏移 `performance.now`（`:65`）并包装 `setTimeout`/`Date`。`flux-test-driver` 模块顶层加载时（早于 `clockSetFixedTime`）缓存原生 `performance.now`/`timeOrigin`/`setTimeout`/`clearTimeout`/`Date.now`，覆写 `packages/flux-test-driver/src/helpers.ts:24-30`、`locator.ts:14,279-281`、`expect-web.ts:122-124`、`expect.ts:332-341`、`kernel.ts:177-179,241-242,263,273`（同 §5.2 维⑤，P2 先落断言/定位器子集）。

### §6.2 高频交互与轮询微开销收敛

- **`centerOf()` 视口快路径**（`locator.ts:11-22`）：先取 `getBoundingClientRect()`；当 `rect.width > 0 && rect.height > 0` 且完全在 `[0, innerWidth] × [0, innerHeight]` 内时跳过 `scrollIntoView` 与 120ms 睡眠直返中心点；仅需滚动时等 1–2 个 `requestAnimationFrame` 替代 120ms。jsdom 零宽高自动回退原路径。
- **自适应退避轮询**：`expect-web.ts:35` 与 `locator.ts:33`（`intervalMs ?? 50`）缺省改 `10ms → 20ms → 50ms` 阶梯退避；显式 `intervalMs` 优先。
- **`stabilityGate` 收敛**（`locator.ts:46-53`）：入口即检 `tracker().stable`，已稳定零等待返回；未稳定时步长 50ms→10ms（2s deadline 不变）。

### §6.3 `getByText(text, { exact?: boolean })` 定位器语义

现 `packages/flux-test-driver/src/ft.ts:139-151` 缺文本定位器，致 `tests/e2e/flux/crud-demo.flux-spec.ts:49-68` 以 `ft.evaluate` 扫全页 `innerText`/`TreeWalker`。P2 新增 `ft.getByText(text: string | RegExp, options?: TextLocatorOptions): Locator`（`TextLocatorOptions = { exact?: boolean } & LocatorOptions`，经 `createLocator` `predicate` 复用 §6.1/§6.2）：

- **空白规范化**（对齐 Playwright）：`normalizeText(s) = s.replace(/\s+/g, ' ').trim()`，忽略 `script`/`style`/`noscript`/`template`，读 `innerText ?? textContent ?? ''`。
- **`exact: true`**：最深/叶子匹配元素（无子元素同匹配）做大小写敏感规范化全等，替代 `crud-demo.flux-spec.ts:56-68` `hasExactLeafText` 并防祖先容器抢占。
- **`exact: false`（缺省）**：最深匹配元素做大小写不敏感规范化子串匹配（`RegExp` 测试规范化文本）；多命中遵循 `Locator` 首元素/`nth`/`count` 通用语义。

### §6.4 批量断言协议（`ft.expectBatch` + 跨页单次 CDP 往返）

- **契约**：`BatchAssertionSpec = { selector: string; kind: BatchAssertionKind; expected?: unknown; attribute?: string; not?: boolean; timeoutMs?: number; label?: string }`（`kind` 为 §6.1 九类）；`BatchAssertionResult = { index: number; selector: string; kind: BatchAssertionKind; not?: boolean; passed: boolean; skipped?: boolean; actual: unknown; expected?: unknown; durationMs: number; message?: string }`；`ft.expectBatch(specs, options?: { mode?: 'all' | 'failFast'; throwOnFailure?: boolean }): Promise<BatchAssertionResult[]>`。
- **模式与保真**：`mode: 'all'`（缺省）全量独立求值；`'failFast'` 首败即停、余项标 `skipped: true`；`throwOnFailure` 缺省 `false`。每条已执行子断言须逐条经 `__fluxTestNotifyAssert`（`kernel.ts:151-153,186-199,227-228`）发 `assert.result`，逐条诊断零丢失、与单独 `expectWeb` 字节等价。
- **单次往返与边界**：页内为单函数循环；跨页经 `launcher.ts:183-191` 既有 `Runtime.evaluate`（`returnByValue: true, awaitPromise: true`）1 次往返求值 N 条断言（O(N)→O(1)，断连时 runner 回放至 `SpecEventWindow`，`runner.ts:157-166`）。**严格边界**：仅 §6.1 纯读断言可合批，任何写状态交互（`click`/`fill`/`press`/`dispatch` 等）严禁合批。

### §6.5 P2 导出面增量清单（横切 5）与量化拆解

- **导出面**：`packages/flux-test-driver/src/index.ts` 与 `packages/flux-test-driver/src/types.ts` 新增导出 `TextLocatorOptions`、`BatchAssertionKind`、`BatchAssertionSpec`、`BatchAssertionResult`，`FtGlobal` 增 `getByText`、`expectBatch`；`packages/flux-test-server/src/index.ts` **P2 零变更**。
- **量化拆解（≥1.5× 门禁）**：H1 `input-suggest` flux dur 16.36s（PW 10.47s，0.64×），`tests/e2e/flux/input-suggest.flux-spec.ts:57,78,110` 3 处 `toBeHidden`（3s+5s+5s=13.0s 满超时 + 尾差 ≈13.15s，占 80.4%）为主因。§6.1 消除死等省 ~13.1s，加 §6.2 4 处 `click()` 视口快路径（~0.48s）与 10ms 退避（~0.4–0.8s），预计 dur **1.8–2.6s**，对 PW 达 **4.0–5.8×**（远超 ≥1.5×），全仓 199 处同类调用同步加速。

## §7 跨 CLI 常驻 Daemon 与 Boot 复用协议（摘要 — 权威契约见 `flux-test-runner-v2-daemon.md` §7）

**Owner doc**：`flux-test-runner-v2-daemon.md` §7（D4，P3 实施唯一验收依据）。消除每次 `flux-test --spec` 冷启动 +1.74–4.62s（H1 实测；live 复用现状 `runner.ts:147-150,324,327-400`、无缓存 bundling `spec-loader.ts:15-57`）。要点：

1. **执行型 Daemon**：常驻单 `BrowserHandle` + `TestGateway` + 依赖感知 bundle 缓存，执行 `POST /run` 回传 `RunSummary`；多 CLI 并发共享浏览器，按 §5/D2 每 spec 独立 `BrowserContext`，并发受全局上限门控。
2. **传输**：loopback HTTP（`127.0.0.1:0`）+ 128-bit Bearer token + `0600` 状态文件 `<tmpdir>/flux-test-daemon/<instanceKey>.json`；Unix domain socket 为已否决替代方案（macOS `sun_path` 104 字节上限 + Windows 双栈成本）。
3. **`instanceKey`（executablePath + headless + sorted args）与 `versionHash` 分离**：漂移原位优雅重启；`esbuild metafile`（`mtimeMs + size`）传递依赖失效（对应 §9 O10）。
4. **生命周期**：目录原子 `mkdir` 锁防并发拉起；`GET /health`（token + CDP `Browser.getVersion`，500ms）失活重建；120s 空闲 TTL（`FLUX_TEST_DAEMON_IDLE_MS`）**严格受 `inFlight === 0` 门控**（保护 `cli.ts:245-325` 的 120–300s 长 spec）；`--no-reuse-browser` 零 daemon 旁路；`POST /shutdown` + `flux-test daemon status|stop`。

## §8 Profile / 临时目录生命周期与防泄漏不变量（摘要 — 权威契约见 `flux-test-runner-v2-daemon.md` §8）

**Owner doc**：`flux-test-runner-v2-daemon.md` §8。防 905 残留 profile（~115GB，2026-11-19 清理）复发；live 泄漏路径 `launcher.ts:96-153`（尤其 `:137` 早退与 `:143` `CdpClient.connect()` 失败未清理）。要点：

1. **统一归口**：`<tmpdir>/flux-test-profiles/<ownerPid>-<nonce>/` + `meta.json`（`ownerPid`/`chromePid`/`createdAt`）。
2. **启动前孤儿扫描**：规范化 realpath 前缀包含校验（绝不越界）；`process.kill(pid, 0)` 严格区分 `ESRCH`（死，回收）与 `EPERM`（他用户存活，**严禁删除**）；先 `SIGKILL` 存活 `chromePid` 再 `rmSync(recursive, force)`。
3. **泄漏修补与信号分工**：`:137`/`:143` 必须 try/finally 清理；`SIGINT`/`SIGTERM` 异步优雅关闭，`uncaughtException`/`exit` 同步杀 + best-effort 删 + 下次启动孤儿扫描兜底。
4. **P3 回归测试矩阵 L1–L5**（正常退出 / 启动失败回滚 / 死 PID 清扫 / `EPERM` 不误删 / daemon 优雅停止残留 = 0）与导出面增量（`flux-test-server/src/index.ts` 新增 daemon 导出；`flux-test-driver` P3 零变更）。

## §9 优化手段穷尽清单 v1

| #   | 手段                                                                           | 预期收益                                                  | 验证方法                                                     | 优先级  | 归属  |
| --- | ------------------------------------------------------------------------------ | --------------------------------------------------------- | ------------------------------------------------------------ | ------- | ----- |
| O1  | 进程内并发 + worker 池（§2/§3）                                                | 抹平 crud-demo wall 0.85× 塌陷；全量 249 spec 冲刺 G1 ≥2× | `--serial` 与并发全量结果等价（同绿同红集）+ bench 三轮 ABBA | P1 主体 | P1    |
| O2  | LPT 长耗时优先派发                                                             | 尾延迟下降（长 spec 不再压轴）                            | 派发序日志 + makespan 对比 FIFO                              | P1 内置 | P1    |
| O3  | bundling 前移并发预 bundle（B6）                                               | 每 spec 省 esbuild 关键路径耗时                           | per-spec dur 差值（首 spec 除外）                            | P1      | P1    |
| O4  | P2 负向等待快路径（input-suggest 3×15s 塌陷根因）                              | input-suggest dur 0.64×→≥1×                               | H1 口径三引擎复测                                            | P2      | P2    |
| O5  | 断言/事件协议瘦身（批量帧、去双写）                                            | dur 全局小幅普降                                          | kernel 事件计数与 dur 对比                                   | P2      | D3/P2 |
| O6  | 输入/轮询开销削减（`waitForHttpReady` canary、固定轮询间隔改事件推送）         | boot 与交互等待耗时下降                                   | `--timing` 分段计时                                          | P2/P3   | P2    |
| O7  | boot/daemon 复用（`--spec`/跨 CLI daemon，browser+gateway 常驻）               | 消除 1.7–4.6s 单次 boot                                   | 单 spec CLI wall 前后对比                                    | P3      | P3/D4 |
| O8  | per-target 隔离强化（Context 级 storage/权限/下载分区）                        | 解锁更高 workers 上限且零串扰                             | 交叉污染专项 spec（A 写 storage B 断言空）                   | P4      | P4/D2 |
| O9  | in-page 多实例 spike（单页多 kernel 实例，砍 Target 创建开销）                 | 每 spec 省 Target/page boot 开销                          | spike benchmark vs per-target                                | P4/P5   | P5    |
| O10 | bundling/编译缓存（spec 内容哈希缓存 bundle 产物）                             | 二次 run 省 esbuild 全部耗时                              | 冷/热 run wall 对比                                          | P3      | P3/D4 |
| O11 | `--shard` 横向扩展（多进程分片）                                               | CI 墙钟线性下降                                           | 分片并集 == 全量结果                                         | P1 附带 | P1    |
| O12 | probe/console 通道隔离（`probe.*` 目标解析 + `CONSOLE_PEER_ID` 不进 spec Map） | 消除并发下 probe 误路由                                   | console 交互 + 并发 run 同时在线冒烟                         | P1 内置 | P1    |
