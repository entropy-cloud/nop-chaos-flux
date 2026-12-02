# flux-test-runner v2 — 并发执行模型、参数面与双模契约

Status: normative owner doc for the flux-cli-performance-roadmap design batch (D1–D4). D1 authored §1–§4 and §9; §5–§8 are reserved slots filled by D2/D3/D4. Source plans live under `docs/plans/` (D1: `docs/plans/2026-12-02-fcd1-concurrency-execution-model-design-plan.md`); execution roadmap: `docs/backlog/flux-cli-performance-roadmap.md`.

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

## §5 Target/Context 隔离契约（占位 — 由 D2 填充）

D2 定义 per-worker `BrowserContext`、storage 分区、权限/下载/上传作用域与 `--no-multi-instance` 语义。本节由 D2 填充。

## §6 断言与事件快路径契约（占位 — 由 D3 填充）

D3 定义负向等待快路径（P2）与断言/事件通道的低开销协议面。本节由 D3 填充。

## §7 跨页模式完整契约（占位 — 由 D2/D4 后续批次填充）

跨页模式 `inPage(fn)` driver API、多 target 归档与导航语义在此节落地。本节由后续跨页实施 plan 填充。

## §8 daemon/profile 与 bundling 缓存契约（占位 — 由 D4 填充）

D4 定义 `--spec`/跨 CLI daemon 复用（P3）与 bundling/编译缓存策略。本节由 D4 填充。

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
