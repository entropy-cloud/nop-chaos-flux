# arm12 MA2.2 开放式对抗审计 — Round 1：诊断/调试基础设施

- 日期：2026-12-12
- 对象域：`packages/nop-debugger`（store/wait-for/controller/adapters/automation/controller-helpers）、`packages/flux-test-server`（artifacts / daemon-server / daemon-client / runner / run-dir）、performance-table 诊断**架构**（`git show HEAD:` 提交态，WIP 文件按任务约束排除）、`scripts/check-e2e-dom-assertion-gate.mjs` + `scripts/baselines/`。
- 方法：异常驱动 + 跨模块跳跃。视角主要用了「时序攻击者」（事件/轮询以非预期顺序到达）与「10x 运维者」（并发 run / 长会话）。
- 去重：已核对 `docs/analysis/2026-12-12-arm12-MA1.1-increment-deep-audit/`（探针回显等待丢弃、不纯 setState updater、stale closure lastValidationPath、no-abort 轮询、module-level runtime singletons）与 arm11 MA2.1 env/resource 四轮（stream/fetcher envelope 等）——以下发现均不在其内。
- 自我否定记录：store.ts `updateEvent` 4ms trailing merge 的「旧 timer 提前应用新 pending」推演后为良性（合并补丁完整、仅提前数毫秒应用）——不立项。`api:end` level 映射（status!==0 → 'error'）属 envelope 业务码语义，与 arm11 R1 域重叠——不立项。

---

## D1 — waitFor 轮询重试日志以 ~31 事件/秒灌入 pinnedErrors 与时间线，5 槽 latest 错误缓冲被自动化自身噪音刷穿

- **在哪里**：`packages/nop-debugger/src/wait-for.ts:104-113`（`logRetry` 每次轮询失败即 append）+ `packages/nop-debugger/src/store.ts:81,100-108`（`isErrorLevel('warning') === true` → 进入 `updatePinnedErrors`，latest 缓冲默认 keepLatest=5，见 controller.ts:143）。
- **是什么**：`waitFor()` 默认 intervalMs=32、timeoutMs=4000。一次失败的等待最多产生 ~125 条 `kind:'assertion'`、`level:'warning'` 事件，每条都走 `store.append`。`isErrorLevel` 把 warning 一并 pin 进 `pinnedErrors.latest`，5 槽缓冲立刻被重试噪音占满；同一时间窗内任何真实的 warning/error 事件被逐出 latest 缓冲（earliest 缓冲不受影响）。ring buffer（默认 400）也会在单次失败等待内被 assertion 事件占掉近三分之一。
- **为什么值得关心**：
  1. `getPinnedErrors()` / `getLatestErrors()` 是 automation API 的公开面（controller.ts:323,243）——消费方（panel、AI 层、未来 gate）在该窗口内读到的是重试噪音而非真实错误，且毫无标记区分。
  2. 直接违反 `docs/architecture/debugger-runtime.md` §Sampling And UI Work Rules 的明文要求：「if future high-frequency event kinds are added, sampling or coalescing rules must be defined at the same time」——assertion retry 是事实上的高频事件源，无任何采样/合并规则。
  3. 精确边界（避免夸大）：`getRecentFailures` / `getLatestError` / `getLatestFailedRequest` 按 `group==='error'|'api'` 过滤（diagnostics-failures.ts:157-158），assertion 事件 group='assertion' **不会**污染这些面——现有 e2e「failures zero」门是安全的。受污染面是 pinnedErrors、`queryEvents()` 全量查询、panel Timeline、`buildOverview` 计数。
- **信心**：很可能（机制逐行核实；触发条件是任何一次自动化 waitFor 超时，属常态路径而非边界）。

## D2 — daemon `/run` 无整体 wall-clock 上限，post-spec 阶段无超时；一旦挂起即形成「健康假象」僵尸，/shutdown 永久 409

- **在哪里**：`packages/flux-test-server/src/daemon-server.ts:173-204`（/run 处理）、`:137-171`（/health busy 直报 ok，P1-MA1.1-001 修复引入）、`:206-214`（/shutdown busy 409）；`runner.ts:584-601`（`collectSpecShare` / `finalizeSpecDiagnostics` 在 finally 中，无显式超时）。
- **是什么**：`inFlight > 0` 时 /health 不探测浏览器、直接返回 `ok:true`（该修复针对的是「负载下 CDP 探测误判」——代价是 busy 期间健康完全自报）。runImpl 的各 spec 有 `spec-timeout` 竞速（runner.ts:571-577），但 spec 之后的 collectSpecShare / finalizeSpecDiagnostics / artifact 写盘没有等价守卫；若 CDP 连接半死（浏览器活着、renderer 卡死）这些 await 可无限挂起。挂起即：inFlight 永远 >0 → /health 永远 ok:true → idle timer 永不武装 → /shutdown 永远 409 → 下一个 `ensureDaemon` 判 'blocked' 抛错。唯一出路是人工杀进程；且 R7 曾记录「runner 环境级静默 exit 2」类症状，与此机制相邻。
- **为什么值得关心**：这是整个 e2e 舰队的单点。P1-MA1.1-001 的修复方向正确，但把「busy 即可信」与「busy 无硬界」组合出了一个新的不可检测失败模式：僵尸 daemon 以健康姿态永久拒绝新服务。缺一块：`/run` 级硬超时（超过 max(specTimeouts)×workers + 常数即强制 500 + 释放 inFlight），或 busy 健康里带 `inFlightSince` 让客户端判僵尸。
- **信心**：很可能（挂起触发路径未实测复现，但各环节无守卫是逐行核实的）。

## D3 — daemon `/run` 无互斥：并发客户端在同一 Chrome 里交错跑 spec，彼此的 spec-timeout 预算静默互相侵蚀

- **在哪里**：`packages/flux-test-server/src/daemon-server.ts:173-204`（每个 POST /run 直接 `void readJsonBody(...).then(runImpl)`，无队列、无 in-flight 互斥）；`:181`（强制 `reuseBrowser: true` 共享同一 browser slot）。
- **是什么**：两个 `flux-test run` 并发（两终端 / CI+本地 / 并行 agent 会话）→ 两个 runSpecs 同时在同一 Chrome 上各开 `concurrency` 个 page。runner 内部按 targetId 键控（ctxMap、abortHandlers、closingTargets）所以不会错乱，但：计时敏感的 locality spec（performance-table 五门）与邻居 run 的 heavy spec（full-stress）争抢 CPU/合成器，spec-timeout 预算与 quiescence 等待在没有通告的情况下失效方向是「假红/假超时」。gate 语义上 daemon 是共享资源，却没有「第二个 /run 立即 409 或排队」的最小防护。
- **为什么值得关心**：失败形态是 flaky（最贵的失败形态），且归因困难——报错指向 spec 本身而非并发冲突。arm11 簿记里 R7 的「环境级静默 exit 2」提示这类 daemon 层失败已经在真实消耗排障时间。
- **信心**：很可能（互斥缺失是确定的；影响大小取决于实际并发使用频率）。

## D4 — e2e-dom-assertion 门禁是纯词法计数：可被平凡改名「合规增长」，且基线被未落地 WIP 文件永久灌水

- **在哪里**：`scripts/check-e2e-dom-assertion-gate.mjs:16-27`（五个正则 `\bft\.evaluate\b` 等）、`:55-68`（`count > registered` 才红）；`scripts/baselines/e2e-dom-assertion-baseline.json` `reRegistrationNotes[0]`（2026-12-09「WIP 瞬态再注册」：evaluate 1758→1760，归因对象 `tests/e2e/flux/performance-table-locality.flux-spec.ts` 至今仍是**未跟踪** WIP 文件）。
- **是什么**：两层问题。
  1. 词法棘轮只认 `ft.evaluate` 字面：`ft?.evaluate`（可选链）、一次解构别名（`const ev = ft.evaluate`）、或换成 `ft['evaluate']` 都让计数下降——而「下降是允许的」，所以 DOM 断言面实际增长时门禁不仅不红，反而显示「改善」。这与本仓库其他 baseline 门（依赖 lint/type 的）相比是最弱的一种信任模型。
  2. 门禁扫描 worktree（`readdirSync(specsDir)`），把未提交 WIP spec 也计入，且 2026-12-09 已按 WIP 瞬态把基线 +2 固化注册。棘轮「只减不增」意味着：若 WIP 最终以更少站点落地或被撤回，没有任何机制迫使基线回落——注册注记里「WIP 落地会话须随其交付自行归并」依赖自律，而门禁本身对该方向是盲的。
- **为什么值得关心**：该门禁是 E4「DOM 断言只减不增」裁定的执行体。它的两个弱点方向相反但同根：**门禁度量的是文本而非语义，且棘轮单向**。历史上（2026-12-01 注记）这个门禁还发生过 Windows 入口守卫导致静默 no-op——说明「门禁看似在守、实则空转」是本仓库已发生过一次的模式。
- **信心**：确定（机制层面；实际滥用/灌水是治理风险而非现行违规）。

## D5 — `waitForEvent` 立即路径不做 sinceTimestamp 兜底：等待可被「几分钟前的旧事件」瞬间假阳性满足

- **在哪里**：`packages/nop-debugger/src/controller-helpers.ts:346-350`（`const immediate = getLatestEvent(waitOptions); if (immediate) return Promise.resolve(immediate);`）对比 `:354-357`（订阅路径显式 `sinceTimestamp: waitOptions?.sinceTimestamp ?? startedAt`）。
- **是什么**：调用方不传 `sinceTimestamp` 时，订阅路径会把基准锚定在等待开始时刻，但**立即检查路径没有这个兜底**——ring buffer 里任何历史匹配事件（如上一个 interaction 的 `api:end`）直接命中返回。等待「下一个 X 事件发生」的语义被静默弱化为「X 曾经发生过」。
- **为什么值得关心**：`waitForEvent` 是 automation/AI 契约面（`NopDebuggerAutomationApi.waitForEvent`，nop-debugger-ai 的 tool 白名单里有它）。当前 e2e 无直接调用者（latent），但 AI 工具一旦用它做「确认请求已完成」类判断，会在重复动作场景稳定假阳性——这类 bug 在 automation 契约上极难被消费者察觉，因为返回的事件本身是真实的。
- **信心**：很可能（代码路径确定；危害依赖未来消费方式）。

## D6 — runtime 交换/清空时证据面不重置：旧 runtime 的 snapshotCollector / provenance / preview 残留在同一 controller 命名空间下可查

- **在哪里**：`packages/nop-debugger/src/controller.ts:613-640`（`setRuntime`：dispose observer，但 `snapshotCollector`、`provenanceIndex`、`previewController`、`latestDomShadow` 全部保留旧实例内容）；`packages/nop-debugger/src/automation.ts:192-215`（hub 注册无 unregister，`__NOP_DEBUGGER_API__` last-writer-wins）。
- **是什么**：
  1. HMR 重挂 / 页面切换产生新 runtime 并 `setRuntime` 交换后，`getSnapshotAt(epoch)`、`queryExecutionProvenance()`、`enterPreview(epoch)` 返回的证据混合了已死 runtime 的数据——而文档契约（debugger-runtime.md Identity Contract）要求跨 runtime 序列化必须携带 `runtimeId` 区分。collector 构造时的 `runtimeId` 是旧 runtime 的，但 automation 查询侧没有任何「这些 epoch 属于哪个 runtime」的呈现，消费方无从区分。顺带是内存滞留（forest 快照树随 prune 只按新 live scopeIds 收缩，旧 scope 全量滞留直至覆盖）。
  2. hub 无注销：同页创建第二个 controller（或 dev 循环里重建）后 `window.__NOP_DEBUGGER_API__` 静默指向新 controller，所有只读 `__NOP_DEBUGGER_API__` 的既有脚本/AI 工具不感知换靶。hub.controllers 条目也只增不减。
- **为什么值得关心**：诊断基础设施的立身之本是「证据可信」。这两个路径都产生**无法从形状上辨别**的陈旧/换靶证据，比报错更危险。
- **信心**：很可能（retention/换靶机制确定；实际触发频率取决于 playground HMR 与多 controller 使用）。

## D7 — `createRequestKey` 签名宣告按 nodeId/path 键控，唯一调用点却丢弃了这两个参数

- **在哪里**：`packages/nop-debugger/src/controller-helpers.ts:142-144`（`createRequestKey(api, nodeId?, path?)`，key 含 `${nodeId ?? 'n/a'} | ${path ?? 'n/a'}`） vs `packages/nop-debugger/src/adapters.ts:196`（`const requestKey = createRequestKey(api);`）。
- **是什么**：requestKey 实际恒为 `METHOD url | n/a | n/a`。同一 URL 被不同节点/路径并发请求时 requestKey 完全相同；`queryEvents({ requestKey })`、`getLatestFailedRequest` 的 request 关联（diagnostics-failures.ts:36-42 以 requestKey/api 组关联）会把不同节点来源的请求混为一谈。签名是被设计过的（参数存在且参与格式化），调用点像是在某次重构中掉参——典型的「契约考古」型失配。
- **为什么值得关心**：interactionId 通常能区分，所以多数场景被掩盖；但当两次同 URL 请求共享/缺失 interactionId 时，失败归因会指错节点——调试工具指错方向比不给答案更糟。
- **信心**：很可能（失配确定；实际误归因频率为推断）。

## D8 — `createSessionId` 仅毫秒精度，无随机成分

- **在哪里**：`packages/nop-chaos-flux-wt` 仓库 `packages/nop-debugger/src/controller-helpers.ts:58-60`。
- **是什么**：`sessionId = id + ':' + Date.now().toString(36)`。同 id 的两个 controller 在同一毫秒创建（HMR 快速重挂、循环里批量建 controller）得到相同 sessionId。sessionId 是事件归属与导出/分享证据（share-evidence、session-bridge）的分组键——撞号会让两段会话的事件在导出里不可分。一行 `Math.random`/crypto 即可消除。
- **为什么值得关心**：低概率 × 高混淆成本；且 MA1.1 报告刚指出页面代码存在 `previousId !== sessionId` 恒真子句——session 身份语义在两层都偏松。
- **信心**：有趣的猜测（机制确定，触发窗口极窄）。

## D9 — store 内 `lastRenderStartTimestamp` 按 nodeId 无界累积；render:start 节流丢弃会造成孤儿 render:end

- **在哪里**：`packages/nop-debugger/src/store.ts:111,150-156`。
- **是什么**：Map 按出现过的 nodeId 只增不减（长会话多页导航下缓慢泄漏，量级小）；节流丢弃 `render:start` 时对应 `render:end` 照常入队，overview 的 start/end 计数（diagnostics-core.ts:208-209,283-284）从此失配。后者当前无实际影响（render 事件无 producer、churn hints 已文档化为 structurally zero），但这是未来重接 render producer 时会被踩中的暗雷：重接当天 hints 计数就会带上「start 被 100ms 节流吞掉、end 全额计数」的系统性偏差——正好违反「must not overclaim benchmark authority」要求，且那时没人会想到根因在 store 的节流。
- **信心**：有趣的猜测（现况无危害；前瞻风险）。

## D10 — run 目录毫秒时间戳 + spec 名 slug 化：并发/同名场景下静默共享或覆盖工件

- **在哪里**：`packages/flux-test-server/src/run-dir.ts:14-20`（runId = ISO 毫秒戳 + slug，无进程内防撞）；`packages/flux-test-server/src/artifacts.ts:175-177`（`sanitizeSpecBase` 把任意非 `[A-Za-z0-9._-]` 折叠为 `-`，两个不同 spec 名可折叠出同一 base）。
- **是什么**：同一毫秒内两个 run（daemon 并发场景，见 D3）跑同一 spec → runId 相同 → 共享 results.json 所在目录；不同 spec 名（如含空格 vs 连字符）在同一 run 目录内写同名 `<base>.failed.png` / `.console.json` → 后写覆盖先写。工件通道整体是 best-effort（覆盖不报错），所以证据丢失完全静默。
- **为什么值得关心**：诊断工件的唯一用途是失败后取证；取证材料「被静默覆盖」恰好只在最需要它的并发故障场景发生。
- **信心**：有趣的猜测（机制确定；触发概率低）。

## D11 — probe key 契约无任何机器强制：静默合并 + 页面生命周期内全局累积 + `getLatestSession()` 返回活引用

- **在哪里**：`apps/playground/src/pages/performance-table/diagnostics.ts`（HEAD 提交态，`recordProbeEvent` ~:231-244、`getProbeCounters`、`getLatestSession` :245-247）+ `schema.ts` HEAD 中 `probeKey` 为 schema 手写字符串。
- **是什么**：所谓「probe key registry」实际是约定俗成的字符串键：`recordProbeEvent` 对同 key 盲合并（两个意外同时挂载的同 key probe 计数融合，delta 静默失真，且方向恰好可以是「sibling delta=0」的假局部性证明——这正是门禁想抓的反面）；counters 在页面生命周期内跨 session 累积，正确性完全押在「每个 case 前 clear() / warm-cycle 基线快照」的自律上（visible-toggle runner 的 throwaway warm cycle 正是在补偿这一点）；`getLatestSession()` 返回内部活对象，`window.__NOP_PERF_DIAGNOSTICS__` 消费方一次误写即污染 store。
- **为什么值得关心**：局部性门禁是性能回归的权威防线（performance-diagnostics-and-e2e-design.md Acceptance Checklist 要求 row/item identity "stable and visible in the report"），但该防线信任的计数器面没有任何唯一性/注册/冻结校验。MA1.1 已覆盖 runner 逻辑缺陷，这里是**契约层**缺口：门禁证明强度 ≤ 最弱的未强制假设。
- **信心**：很可能（缺口确定；假证明需要 schema 失误才会实际触发）。

---

## 总评（最值得关注的 1-3 个方向）

1. **诊断基础设施的「自我污染/陈旧证据」族（D1 + D6 + D5 + D7）**：debugger 作为 automation substrate 的可信度正在被它自己的输出（waitFor 重试事件）和自己的生命周期（runtime 换靶、旧事件假阳性、requestKey 失配）侵蚀。这类问题的共同危险是证据形状完全正常、只有出处不对——消费方（AI 工具、未来 gate）无法防御。建议一轮集中治：waitFor 重试加采样/合并规则 + setRuntime 全量证据重置 + waitForEvent 立即路径补 sinceTimestamp 兜底，三处都是小改。
2. **flux-test-server daemon 的硬界缺失（D2 + D3 + D10）**：单点共享资源（一台 Chrome、一个 inFlight 计数、一个 /run 通道）没有任何 wall-clock 上限与互斥，失败形态全是 flaky/僵尸/静默覆盖。P1-MA1.1-001 的修复（busy 即报健康）应配套 `inFlightSince` 或 /run 硬超时一起落地。
3. **门禁信任模型（D4 + D11）**：两个关键门（DOM 断言棘轮、局部性 probe 计数）都建立在「文本/自报证据」上，且棘轮单向、无唯一性强制。这不是立刻红的问题，而是每次 WIP/重构都在无声松动。建议至少给 DOM 门禁补一个「别名/可选链形态」的扫描告警，给 probeKey 补一次挂载期唯一性断言。

## 盲区自评

- 本轮全部为静态阅读，未实际运行 daemon 并发双 run、未实测 waitFor 灌缓冲（D1 的 125 事件数是算术推导）；D2 的挂起路径未复现。
- `packages/nop-debugger` 的 panel/、capture/、gateway/、share-evidence.ts、snapshot-repository.ts、schema-patch 与 flux-test-server 的 spec-loader/reporter/flake-stats/runner 前 440 行（worker 并发计划）未读——worker-plan 与 runner 顶部的并发分片可能藏有与 D3 同族的问题。
- 按任务约束避开了全部 WIP performance-table 文件（git status 未跟踪/已修改面），因此对**正在成形**的新架构（diagnostics-schema.ts、use-structural-locality-diagnostics.ts）完全没有审计覆盖——下一轮若该 WIP 落地，它是第一优先对象。
- e2e spec 文件本体（`tests/e2e/flux/*.flux-spec.ts` 中消费这些 API 的 240+ 个文件）只抽查了 grep 级别，spec 层对 timeout budget 的滥用（如用 expect.poll 无上限兜底 spec-timeout）未审计。
