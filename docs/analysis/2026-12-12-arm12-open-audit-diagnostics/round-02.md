# arm12 MA2.2 开放式对抗审计 — Round 2：诊断/调试基础设施（新实例/新根因）

- 日期：2026-12-12
- 对象域（本轮新覆盖）：`scripts/check-e2e-flake-ledger.mjs` + `docs/testing/e2e-flake-ledger.md`（flake 台账门禁）、`scripts/audit/build-focus-ledger.mjs`、`scripts/check-console-baseline.mjs`、`packages/nop-debugger/src/recorder.ts` / `session-bridge.ts` / `session-cache.ts`（session 生命周期与录制导出完整性）、`packages/flux-test-server/src/gateway.ts`（token 姿势对照）、`packages/flux-test-server/src/run-history.ts` / `artifacts.ts`（持久化原子性与保留）、`packages/flux-test-server/src/cli.ts` spec-timeout 注册表算术、HEAD 提交态 `tests/e2e/flux/performance-table.flux-spec.ts` 的 shared-fixture 交互。
- 方法：先实际运行各门禁脚本取证（`node scripts/check-e2e-flake-ledger.mjs`、`node scripts/audit/build-focus-ledger.mjs`），再做逐行状态机阅读。视角：「生命周期追踪者」（录制/缓存状态的重置完备性）与「契约考古学家」（门禁脚本的解析假设 vs 现实文件形态）。
- 去重：round-01 D1–D11 与 arm11 env-resource 结论均已核对，以下均为新实例/新根因/新影响面；与 D8（sessionId 毫秒精度）、D10（run 目录毫秒戳/spec slug 覆盖）同族的条目已明确标注差异点。
- 事实更正：任务前提中「`tests/e2e/flux/performance-table-shared.ts` committed state」不成立——`git status` 显示该文件是**未跟踪 WIP**（`??`），本轮按约束只审计了 HEAD 提交态的 `performance-table.flux-spec.ts` 本体。

---

## E1 — `check:e2e-flake-ledger` 门禁自 Playwright→flux 迁移后已是完全空转：扫描 0 个文件、0 个 @watch-only，台账协议的三块机器强制全部失效

- **在哪里**：`scripts/check-e2e-flake-ledger.mjs:27`（`listSpecs` 过滤 `entry.name.endsWith('.spec.ts')`）、`:31-41`（`collectTests` 依赖 `test(.only|.skip|.fixme)( 'title' )` 词法形态）、`:44-58`（`ENTRY_RE` 要求锚点为 `...\.spec\.ts`）；对照 `tests/e2e/flux/*.flux-spec.ts`（255 个 spec 全部为 `.flux-spec.ts`，且测试体是 `export default async function X(ft): Promise<{ cases: N }>`，**源码中根本不存在具名 test 声明**）。
- **是什么**：三层失效，逐层递进。
  1. **扩展名失配（已实测）**：`'.flux-spec.ts'.endsWith('.spec.ts') === false`。实跑 `node scripts/check-e2e-flake-ledger.mjs` 输出 **`0 tests scanned, 0 @watch-only, 12 ledger entries`，exit 0**。`pnpm check` 链中的这一环自 flux 迁移日起每次都在「成功」地扫描空集。而迁移前日志（`docs/logs/2026/10-30.md`「1583 tests/3 @watch-only 台账一致」）证明它曾经真的在工作——即这是一个**曾经活着、迁移时无人回头接线的门禁**。
  2. **锚定模型整体过时**：即使把扩展名改成 `.flux-spec.ts`，`collectTests` 的 `test('title')` 正则在 flux-spec 世界也找不到任何东西——flux spec 没有具名 test，只有 case 计数。台账的「`<spec path> > <leaf test title>`」锚点在新世界里没有指称对象；ledger 里全部 12 个带锚点条目都指向已不存在的 `.spec.ts` 路径。`@watch-only` 标签在 `tests/e2e/` 下当前 **0 处出现**，且 `E2E_EXCLUDE_WATCH_ONLY` 在 `packages/flux-test-server`、driver 中**无任何消费者**（只在历史文档里）——watch-only 闭环协议（`docs/testing/e2e-flake-ledger.md` States 一节明文要求）的两端都已断线。
  3. **门禁的自测同病**：`scripts/__tests__/check-e2e-flake-ledger.test.ts` 的 fixture 全部用 `.spec.ts` 文件名 + Playwright `test.describe/test` 语法——单测永远绿，恰好看不见真实仓库里 0 扫描的事实。这是 round-01 D4 记录的「Windows 入口守卫静默 no-op」同族模式的**第二个活的实例**，且这次不是假阴性风险而是**现行空转**。
- **为什么值得关心**：`pnpm check` 的对外承诺包含「e2e-flake-ledger」一环（AGENTS.md 验证清单），而它当前提供零保护；任何新 spec 上打 `@watch-only` 都不会被强制登记（标签本身也无人消费），CLOSED-fixed 幽灵条目检查也只对着空集跑。诊断排障时如果按 ledger 文档的 Playwright 时代协议（retries/repeat-each 口径、`E2E_EXCLUDE_WATCH_ONLY`）去归因 flake，操作步骤本身就是不可执行的。修复不只是改一个后缀——需要决策：flux-spec 世界里台账锚点改用什么（spec basename + case 序号？case 内显式 anchor 字符串？），以及 `@watch-only` 机制是否还打算保留（不保留就应按 deprecated-feature 流程下线台账 States 段落）。
- **信心**：确定（门禁空转为实测；历史对照与消费者缺失均为 grep/执行取证）。

## E2 — recorder 的 `lastResultByRequestId` 从不重置：第 N 次录制的 session 导出包含此前所有 session 的 API 帧，且每 URL 只留「整页生命周期内最后一次」

- **在哪里**：`packages/nop-debugger/src/recorder.ts:185`（`recordApiFrame` 写入）、`:142-151`（`start()` 的重置清单：inputs / envFrames / checkpoints / writtenPaths / eventAnchors——**不含** `lastResultByRequestId`）、`:190-194`（`buildSession()` 把整个 map 逐条推进 `envFrames`）、`:222-226`（`stop()` 仅翻 recording 标志后调 buildSession）。`session-bridge.ts:41-43` 是唯一生产接线。
- **是什么**：`start()` 重置了其余全部录制状态，唯独漏掉 `lastResultByRequestId`。后果链：
  1. **跨 session 证据污染**：同页面第二次 start→stop 得到的 DevSession，其 `envFrames` 混入了第一次（或更早）录制的 request/response 帧——replay/诊断回放时它们看起来就是本 session 的环境帧，形状上不可辨别（与 round-01 D6 的「陈旧证据无法从形状辨别」同一危险类别，但根因不同：那里是 controller 换靶不重置，这里是 recorder 状态重置不完整——是**新根因、新文件**）。
  2. **与 D7 复合出新的失真**：requestKey 恒为 `METHOD url | n/a | n/a`（D7），map 按 URL 折叠 → 同一 URL 被再次请求时旧帧被覆盖，`envFrames` 里的语义从「本 session 内每请求的最后响应」退化为「**页面加载以来**每 URL 的最后响应」，与 session 的 `meta.startedAt` 窗口毫无对应。
  3. **无界增长**：map 生命周期 = 页面生命周期，长会话多页导航下按出现的 URL 数量缓慢累积（与 D9 的 `lastRenderStartTimestamp` 泄漏同型，另一个只增不减的 Map）。
- **为什么值得关心**：record/replay 是 M5/M7 契约面；回放一个 session 时用它自己的 envFrames 做 fetcher stub，会把上一个 session 的响应喂给本 session 的请求——如果两 session schema 相同而数据不同（最常见的回归对比场景），回放结果错误且极难归因。修复是一行：`start()` 里 `state.lastResultByRequestId.clear()`（或 `stop()` 后清空）。
- **信心**：确定（代码路径逐行核实；危害在第二次录制起必然发生，只是被同 URL 覆盖部分掩盖）。

## E3 — `stopRecording` 用 `session-${meta.startedAt}`（毫秒时间戳）做 sessionCache 主键，完全绕开 `deps.sessionId`；未 start 即 stop 会把所有「零会话」都写进同一个 `session-0` 槽

- **在哪里**：`packages/nop-debugger/src/session-bridge.ts:62-66`（`stopRecording`：`sessionCache.put(\`session-${session.meta.startedAt}\`, session)`）；对照 `deps.sessionId`只在`collectDiagnosticBundle`（`:77`）使用；`recorder.ts:143`（`startedAt = Date.now()`）、`:102`（初始值 `startedAt: 0`）、`:223-226`（`stop()`无 recording 前置校验，未 start 时返回`startedAt: 0` 的空 session）。
- **是什么**：
  1. 缓存主键是毫秒时间戳而非 session 身份：同毫秒内两次 stop（或两次快速 start→stop 循环，HMR 场景）产生相同 key，`sessionCache.put`（IndexedDB `put` 语义 = 覆盖）静默丢掉前一个 session——回放按 key 取时拿到的是错误的会话内容，且毫无标记（与 D8 同根：毫秒精度身份，但 D8 报的是 `createSessionId` 事件归属面，这里是**另一个独立硬编码点**，修复 D8 不会触及它）。
  2. `stopRecording()` 在从未 start 时不但不报错，还会把 `startedAt: 0` 的空 session 以固定 key `session-0` 持久化——多次误调用互相覆盖，而该 key 一旦被 `get('session-0')` 的消费方读到，就是一份「合法形状的伪会话」。
  3. 与 E2 相邻：即使时间戳不撞，缓存的 session 内容本身已被上一轮的 API 帧污染（E2.1）。
- **为什么值得关心**：sessionCache 是 IndexedDB 持久层（重启浏览器后仍在），被污染/覆盖的条目会跨页面会话存留；`putRecord` 域（capture-upload 重试队列）与 session 域共享同一 LRU 配额（`session-cache.ts` 注释），被误写的伪会话还会挤占真实上传重试记录的配额。修一行：key 换 `deps.sessionId`（或 `${deps.sessionId}:${seq}`）。
- **信心**：确定（机制）；实际触发频率：同毫秒碰撞窄，`session-0` 误调用取决于 automation 消费方的使用模式。

## E4 — gateway token 强制只存在于 `listen()` 路径：`attachToServer()`（console-server 实际使用的接线）声称同一安全姿势却没有任何 token 校验，且无 Origin 的本机进程可携任意 targetId 挤掉运行中的 kernel peer

- **在哪里**：`packages/flux-test-server/src/gateway.ts:66-105`（`attachToServer` 的 upgrade 路由：仅 `originHost !== host` 检查，无 token）、`:147-163`（`listen()` verifyClient：loopback origin + `?token=` 必填）；对照 `daemon-server.ts:89-90`（daemon 主路径走 `listen({ token })`）与 `console-server.ts:455`（`gateway.attachToServer(server)`——**无 token 等价物**）；`:226-250`（`registerConnection` 的同 targetId 替换语义：新连接直接 `close(4002)` 挤掉旧 peer 并接管其映射）。
- **是什么**：P1-MA2.1R2-01 的修复注释宣称「daemon main path must match attachToServer's Origin posture」，但反过来不对称：token 这一层**只**在 `listen()` 实现。当前 console-server 场景下 Origin-host===Host-header 检查恰好挡住了其它本地端口页面（playground 端口 ≠ console 端口），所以今天是 latent 而非现行漏洞；但：
  1. 任何**不带 Origin 头**的本机客户端（任意本地进程、脚本、或能抹 Origin 的浏览器环境）都能连上 `/gateway` 并**自选 targetId**——`registerConnection` 的替换语义会立刻把运行中 spec 的真实 kernel peer 挤下线（runner 的 in-flight gateway 请求全部 `gateway-peer-lost`），或以伪 peer 接收 runner 请求、伪造 `test.result` 事件。本机信任边界内这是「任何能同机执行的代码都能打断/劫持一次 e2e run」，与 daemon HTTP 面的 Bearer-token 姿势（`isAuthorized`）形成同一产品里两种强度。
  2. 未来任何人把 console server 与页面内容同源部署（或经代理改写 Host），token 缺失立即从 latent 变 live，而注释给人的印象是「姿势已对齐」。
- **为什么值得关心**：这是 e2e 结果可信通道的认证面。E4 的修复很小：`attachToServer` 增加 options.token 并在 upgrade 路由做同样校验（console-server 生成随机 token 注入 kernel 的机制 runner 已有现成实现可抄）。
- **信心**：不对称与替换语义为确定（逐行核实）；实际利用场景为推断（同机攻击者模型在 CI 共享 runner 上并不牵强）。

## E5（次要）— console-baseline 门禁的三处解析盲点：可选链/别名/换行形态逃逸计数，注释中的调用计入基线

- **在哪里**：`scripts/check-console-baseline.mjs:8`（`/\bconsole\.(log|debug)\s*\(/g`）、`:15-27`（identity= file:line:text，fuzzy match=file+text）。
- **是什么**：与 round-01 D4（DOM 断言棘轮）同一「词法门禁」弱信任模型的**新实例**，但方向细节不同：`console?.log(`、`console['log'](`、`console.\n log(` 均不计入（新增调用可静默绕过「只减不增」基线，与 D4 的下降方向一致）；反向噪音是**注释和字符串字面量里的 `console.log(` 会被计数**，从而把无辜的文档性提及固化进 baseline（`--update-baselines` 要求每个活命中都有 reason，于是基线里可能存在「为注释条目写的 reason」，掩盖真实豁免清单）。另注意 `identity()` 含 line 而 fuzzyMatch 不含：同一调用文本在文件内出现两次时，两条 baseline 条目天然无法区分（file+text 相同），移动一行会同时制造一条「resolved」提示——无危害，仅提示语义漂移。
- **为什么值得关心**：低——现有 255 个文件的现实形态几乎不用可选链调用 console，当前基线即绿。单独立项价值有限，建议与 D4 的修复合并处理（给两个词法门禁统一加「可选链/别名形态告警」）。**confidence**：确定（机制）、低影响。

---

## 本轮核实为非问题的项（自我否定记录）

- **console-server `console.command.run` 的 `if (running) throw`**：看似 TOCTOU，实际 `startRun` 在同一同步帧内置位 `running=true`，单线程下无窗口——不立项。
- **daemon state 文件权限**：`writeDaemonState` 已 `mode 0o600` + `0o700` 目录 + 原子 rename—— posture 正确，不立项。
- **`readShareEvidence` 的 canonical-form 检查（`text !== JSON.stringify(value)`）**：会拒绝一切经美化的 share 文本，看似过严，实为防摘要篡改的合理设计且生产端总是 `JSON.stringify` 输出——不立项。
- **`finalizeSpecCapture` 非原子 `writeFileSync`（部分写风险）**：产物按 run 目录一次性生成、run 失败重跑即重建，且消费方（reporter/history）对缺文件已容错；results.json 的非原子写在并发场景会被 D10 的 run 目录碰撞吸收为同一问题，不单独立项。
- **spec-timeout 注册表（cli.ts:379-460，50 条 `if (name===…)` 链）**：脚本化交叉核对结果——50 个注册名全部存在对应 spec 文件、无死条目；`-perf` 约定覆盖 5 个文件；其余 200 个 spec 用 30s 默认。**今天无漂移**，但维护形态（per-name if-chain、无「注册名必须存在/超时必须有证据 run」反向校验）意味着漂移只会在未来静默发生；作为 D4 同族「无反向校验的注册表」记入总评方向，不算现行缺陷。
- **performance-table HEAD spec 的 `waitForFreshDiagnosticsSession`**：`browserBefore = Date.now()`（Node）vs `session.startedAt`（页面）同为系统墙钟、同机无偏移风险；`id !== previousId` + `startedAt >= startedAfter` + `status === 'completed'` 三重条件在 HEAD 语义下闭合——不立项（其计数器契约问题已由 D11 覆盖）。

## 总评（最值得关注的 1-3 个方向）

1. **「曾经活过、迁移后无人回头接线」的门禁尸体（E1，round-01 D4 的历史注记是第三个同族实例）**：Playwright→flux 迁移（E3/E4 track）批量改了文件形态，但以旧文件形态为解析前提的机器检查没有任何「扫描数应 > 0 / 每次运行输出应含非零统计并被对照」的自检。`pnpm check` 的全绿正在为多个空转门禁背书。建议一轮专项：审计全部 `scripts/check-*.mjs` 的「零命中即通过」路径，给每个加最小活性自检（scanned==0 即红），这比逐个修语法便宜且防复发。
2. **nop-debugger 录制/回放证据链的生命周期完整性（E2 + E3，round-01 D6 的同族新根因）**：controller 层的 `setRuntime` 修完后，recorder/session-cache 这一层还有两处「状态不重置 / 身份键错位」。共同危险不变：产出形状合法、出处错误的证据。三处都是一行级修复，建议合并成一个「evidence lifecycle reset」小 plan。
3. **gateway 认证姿势的两套实现（E4）**：`listen()` 有 token、`attachToServer` 没有——安全修复以「对齐注释」的形式落了半边。任何安全姿势 commentary 都应同时绑定两条代码路径，或收敛为单一实现。

## 盲区自评

- E1 的修复方案未深入：flux-spec 世界里台账锚点应该用什么形态（case 序号？显式 anchor API？）需要产品决策，本轮只判定「现状失效」，未设计替代协议。
- worker 并发计划（`worker-plan.ts`、runner 顶部分片）与 spec 排序/并行交互仍未审计——round-01 已列为盲区，本轮因 E1/E2 取证耗时再次未覆盖；若下一轮继续，这是第一优先（尤其 shard 模式下 specTimeouts 按 basename 键控是否可能命中同名 spec）。
- `packages/nop-debugger` 的 panel/、capture/（video/screenshot/cdp-channel）、share-gateway、isolated-replay 只在 E2/E3 牵连处读过；`isolated-replay.replay()` 对 envFrames 顺序/去重的消费端假设未验证（E2 的实际回放失真大小取决于它）。
- 本轮所有发现仍为静态阅读 + 门禁实跑；未实际构造「两次 startRecording」的运行时复现（E2）、也未实测无 Origin 客户端抢占 peer（E4）。
