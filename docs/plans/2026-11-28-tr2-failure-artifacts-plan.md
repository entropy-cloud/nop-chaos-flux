---
status: active
mission: flux-test-reporting
work-item: TR2
verify: [typecheck, build, lint, check, test]
---

# 2026-11-28-tr2-failure-artifacts 失败产物采集（截图 + Console/网络监听 + 运行视频）

> Source: `docs/backlog/flux-test-reporting-roadmap.md` §TR2
> Related: `docs/plans/2026-11-28-tr1-report-data-model-plan.md`（done，四级模型与 spec 窗口已落地）

## Current Baseline

- CDP 通道：`cdp-client.ts` 单 WS 多路复用（`send(method,params,sessionId)` :86-100，事件 `on(method,handler)` :102-105 全 session 广播、订阅方自按 `event.sessionId` 过滤——launcher navigate 先例 :206-211）；无域白名单，`Runtime.enable`/`Network.enable`/`Page.startScreencast` 均可直发。`Page.enable` 已在 navigate 发过（launcher.ts:213）；`Runtime.enable` 目前未发。
- `PageHandle.screenshot`（launcher.ts:228-231）= `Page.captureScreenshot {format:'png'}` → base64 Buffer，**无 fullPage/clip 参数**；runner 从不调用它。
- runner（post-TR1，455 行）：`SpecResult`（:47-55）无 artifacts 字段；spec 循环 :363-395，failure/timeout 捕获在 catch :379-389；`runSingleSpec` :426-455 的 finally 有 page 关闭前抓诊断的先例（diagnosticsRef :445-452）——截图挂接点即此形态（page.close 前）；`persistRunHistory` spread 直通新字段进 results.json（run-history.ts:104-108）；**runId 在 run 结束后才由 persistRunHistory 生成**（:87-112）——产物须 run 中途落盘，run 目录须提前创建。
- `resolveRunArtifact`（run-history.ts:156-161）单级文件名 regex `/^[A-Za-z0-9._-]+$/`，console-server 端点路由 `[^/]+` 同步单级；content-type :120-121 已含 png/webp/json，无 webm。当前无 `<runDir>/artifacts/` 子目录约定。
- 视频管线：`nop-debugger/src/capture/video.ts` `createVideoRecorder(fps=10)`（:23-83）为**浏览器内**组件——MediaRecorder 分支需 document，`addFrame(bytesBase64)` 只画 `data:image/webp`；CDP `Page.screencastFrame` 的 `params.data`（jpeg base64）与之 mime 不兼容且帧在 Node 侧。Node 侧无可用的 MediaRecorder；ffmpeg 转码 roadmap 已声明 out-of-scope。
- 测试基建：`mock-cdp.ts` MockCdpServer（`broadcast(event,params,sessionId)` :63-69 可注入 CDP 事件；`pageHandlers` 含 `Page.captureScreenshot → base64('png-bytes')` :96-97）；runner.test.ts 用 `fakeBrowser()`（:33-64，screenshot 返回空 Buffer）；真实冒烟先例 = TR1 `_tmp/flux-tr1-smoke/` 静态页 + dist cli。
- cli.ts：`parseArgs` else-if 链 :29-45 + `CliArgs` :10-21；非 `--open` 路径 :180-188 构造 runSpecs 参数；`--open` 路径 :56-62 构造 startConsoleServer options（ConsoleServerOptions.runsDir :17）。
- runner 无重试/并行能力；flaky 字段不引入（roadmap 口径）。截图回调钩子（`onBeforeScreenshot` 类用内扩展点）不实现——TR7 矩阵登记 declared。

## Goals

- 失败/超时 spec 自动截图：runner 经既有 CDP `Page.captureScreenshot`（真实合成器输出）落盘 run 目录，`results[].artifacts.screenshot` 引用；档位对齐 Cypress `screenshotOnRunFailure`/`screenshotsFolder` 语义——默认开、viewport/fullPage 两档、目录可配。
- 控制台与网络监听：runner 挂 `Runtime.consoleAPICalled`/`Runtime.exceptionThrown`/`Network.responseReceived`（spec 窗口内归属），失败 spec 的 console/network 记录落盘 artifacts；run 级未归属异常（spec 窗口外 exceptionThrown，如 bootstrap/间隔期崩溃）单列入 run 记录（对齐 Playwright 全局错误收集）。
- 运行视频：默认关、`--video` 开；帧源 CDP `Page.startScreencast` → Node 侧关键帧聚合落盘（复用 video.ts 关键帧模式的语义；MediaRecorder webm 编码与 ffmpeg 转码 out-of-scope，TR7 矩阵作为显式取舍登记：flux 视频默认关 + 关键帧形态）。

## Non-Goals

- 截图回调钩子（`onBeforeScreenshot`/`onAfterScreenshot`）——declared取舍，TR7 登记。
- ffmpeg 服务端转码、视频压缩码率策略（roadmap Cross-Cutting 明确不在本轨）。
- 内核页内截图保真度修复（调试器轨道 P0 前置，非本轨工作项；本轨全部走 CDP 真实截图）。
- TR4 查看器 UI（console 抽屉 artifact 链接、缩略图、history 页消费均归 TR4；本 plan 不改 console/app.tsx）。
- TR5 历史/flake、runner 重试/并行。
- 网络拦截（Fetch domain 阻断式拦截归测试后端轨道；本轮只被动监听 responseReceived）。

## Task Route

- Type: `app-layer design change`
- Owner Docs: `docs/research/2026-11-17-flux-test-backend-design.md`（增补章追加产物格式节）、`docs/backlog/flux-test-reporting-roadmap.md`
- Skill Selection Basis: none

## Infrastructure And Config Prereqs

- 真实浏览器截图/视频冒烟需本地 Chromium（`CHROME_PATH` 发现先例在案）；单测走 MockCdpServer/fakeBrowser 无浏览器依赖。
- 产物目录沿用 `_tmp` 政策（gitignore，不入 git；对外分享走 OSS/zip——AGENTS 红线）。

## Phase 1 — 失败自动截图 + artifacts 目录与 CLI 配置面

Targets: `packages/flux-test-server/src/{runner.ts,run-history.ts,launcher.ts,cli.ts,console-server.ts}`, `packages/flux-test-server/src/index.ts`
Skill: none

- [x] Add: run 目录提前创建且 runId 贯通——`RunSummary` 增 `runId` + `runsDir` 字段（runSpecs 开头经新 `createRunDir(runsDir?)` 生成并建目录）；两个 `persistRunHistory` 调用点（`cli.ts:190`、`console-server.ts:228` `startRun`）改为消费 `RunSummary.runId`/`runsDir` 沿用同目录（`persistRunHistory` 增可选 `runId`/`runsDir` 入参；不传时行为与现状逐字节一致，向后兼容判别用例覆盖）。**禁止**出现 runSpecs 建目录 A、persist 另建 runId 目录 B 的分裂态——`artifacts.screenshot` 必须经 `listRunHistory` 可见、端点可取。
- [x] Add: `PageHandle.screenshot` 扩展 `options?: { fullPage?: boolean }`（`captureBeyondViewport` 参数面），默认行为不变（现调用方零改动）。
- [x] Add: 截图挂接——`runSingleSpec` 失败/超时路径在 page.close 前调 `page.screenshot`（仿 diagnosticsRef finally 先例；`Page.captureScreenshot` 显式短超时，防 hung compositor 拖住失败路径），PNG 写入 `<runDir>/<sanitized-spec>.failed.png`（**平铺 run 根目录、单级文件名**——零 `resolveRunArtifact`/端点改动，Decision 记录与子目录方案取舍）；成功 spec 不截图；截图失败（页面已崩/CDP 断开）降级为警告不改变 spec 结果，`artifacts.screenshot` 缺省如实缺席。
- [x] Add: `SpecResult.artifacts?: { screenshot?: string; console?: string; network?: string; video?: string }`（run 相对文件名），`results[].artifacts` 经 spread 直通 results.json；RunnerOptions 增 `screenshot: 'off' | 'viewport' | 'fullPage'`（默认 `'viewport'`）与 `artifactsDir?: string`（覆盖产物目录，对应 `screenshotsFolder` 语义；缺省 = run 目录）。
- [x] Add: cli flags——`--screenshot <off|viewport|fullPage>`（默认 viewport）、`--no-screenshot`、`--artifacts-dir <dir>`；`--open` console 路径透传同一配置（ConsoleServerOptions → runOne）。
- [x] Proof: 先红后绿判别用例：① fakeBrowser 失败注入 → `artifacts.screenshot` 引用的文件存在且内容非空（**先扩 fakeBrowser 的 screenshot 返回非空可识别 bytes**，现为 `Buffer.from('')`，否则判别用例红因错误）、成功 spec 无截图；② MockCdpServer `Page.captureScreenshot` requests 断言含/不含 `captureBeyondViewport`（两档位）；③ `--no-screenshot` 零截图请求；④ persistRunHistory 外部 runId 兼容判别（不传时与现状同形）+ runSpecs↔persist 同目录贯通判别（`RunSummary.runId` 目录即 `results.json` 目录）。

> Decision（Phase 1）：
>
> - **平铺 run 根目录 vs `<runDir>/artifacts/` 子目录**：选平铺单级文件名——零 `resolveRunArtifact`/端点改动，理由与 TR1 §9.3 内嵌取舍同源（避免扩展单层文件名校验与端点子路径面）。
> - **RunSummary.runsDir 语义**：存 run 目录全路径（非 runs 父目录）；`persistRunHistory` 既有 `runsDir` 入参语义是 runs 父目录，两个调用点以 `path.dirname(summary.runsDir)` 适配——运行器建目录、持久化沿用同 runId，无双目录分裂态。
> - **screenshot 短超时取值**：2.5s（`SCREENSHOT_TIMEOUT_MS`）——真实冒烟实测 fullPage 截图 <100ms，2.5s 余量充足且远小于 spec 超时量级。
> - **fakeBrowser screenshot bytes**：`Buffer.from('failed-png-bytes')`（可识别非空 ASCII，判别用例断言内容含 `failed-png`）。

Exit Criteria:

- [x] 失败 spec 自动截图落盘且 `results[].artifacts.screenshot` 可经既有 artifacts 端点取回
- [x] 两档位/开关/目录可配生效，默认 viewport 开
- [x] 增补章追加产物格式节（截图命名/档位/目录语义）——`docs/research/2026-11-17-flux-test-backend-design.md` §9.7
- [x] `docs/logs/` 决策仅在未落 plan Decision 注时记条目（决策均已落 Decision 注则记 "No log entry required"）——No log entry required（决策均已落各 Phase Decision 注）

## Phase 2 — Console/网络监听 + run 级未归属异常

Targets: `packages/flux-test-server/src/{runner.ts,run-history.ts}`, `packages/flux-test-driver/src/kernel.ts`（如 driver 侧 console 通道需补）
Skill: none

- [x] Add: per-page `Runtime.enable` + `Network.enable`（spec 页创建后、spec 执行前）；订阅 `Runtime.consoleAPICalled`（type/args 文本摘要，sessionId 过滤归当前 spec 窗口）、`Runtime.exceptionThrown`、`Network.responseReceived`（method/url/status/mime），缓冲在 spec 窗口。**未归属异常的机制口径**：browser-level target 不接受无 page session 的 `Runtime.enable`——未归属异常现实来源 = per-page 订阅按窗口状态归属（窗口关闭后、page.close 前到达的事件），非 browser-level 通道。
- [x] Add: 共享 EventEmitter 卫生——每 spec 的 `client.on(...)` 订阅在 page 关闭时显式 `off()`（防跨 spec handler 累积与陈旧 sessionId 过滤开销）；per-page session 随 page 释放。
- [x] Add: 失败/超时 spec 的 console/network 记录落盘 `<runDir>/<sanitized-spec>.console.json` / `.network.json`（成功 spec 不落盘，窗口缓冲即弃）；`artifacts.console`/`artifacts.network` 引用；**两缓冲各有上限截断**（console 条数上限、network 条数上限，Decision 记录数值，超限落 `truncated: true` 标记）——`Network.responseReceived` 在资源页每 asset/xhr 触发，300s designer spec 无上限会无界膨胀。
- [x] Add: run 级未归属异常——窗口关闭后到达的 `Runtime.exceptionThrown`（per-page 订阅按窗口状态归属，见上）收集进 `RunHistoryRecord.unattributedExceptions?: { message?, stackDigest?, at }[]`（上限截断防膨胀，Decision 记录上限值）；向后兼容（新可选字段）。
- [x] Proof: ① MockCdpServer broadcast 注入 `Runtime.consoleAPICalled` ×N / `Network.responseReceived` / 窗口外 `exceptionThrown` → 断言 console 条数 ≥ 注入数、network 记录含 url/status、未归属异常入 run 记录；② 归属判别：window 关闭后注入的事件不入当前 spec 文件（迟到帧丢弃语义与 TR1 一致）；③ console-server 端点取回 `.console.json` content-type application/json 判别。

> Decision（Phase 2）：
>
> - **缓冲上限取值**：console 500 条 / network 500 条 / unattributedExceptions 50 条——500 对齐 console 端既有 500 条封顶先例（roadmap reuse 表 console/app.tsx:75）；50 对齐「全局错误收集」量级（Playwright 全局错误极少超个位数，50 为防膨胀护栏而非预期量）。
> - **未归属异常归属窗实现**：per-spec handler 保持挂接至 `page.close` 直前才 `off()`（窗口关闭即置 `capture.open=false`），窗口关闭后到达的 exceptionThrown 进 run 级数组；窗口内异常不重复入列（spec error 本体承载）。
> - **采集面降级立场**：Runtime/Network enable、截图、产物写盘全部 best-effort catch——采集绝不改变 spec 判定；该吞异常家族为 scanner-baselines 注册意图（见 TR1 先例与本轮 check 登记）。

Exit Criteria:

- [x] 失败 spec 的 console/network 产物落盘且端点可取
- [x] run 级未归属异常单列入 run 记录
- [x] 增补章产物格式节补 console/network/未归属异常形状——§9.8
- [x] No owner-doc update beyond 增补章

## Phase 3 — 运行视频（默认关，CDP screencast → Node 关键帧聚合）

Targets: `packages/flux-test-server/src/{runner.ts,run-history.ts,cli.ts,console-server.ts}`
Skill: none

- [x] Add: `--video` flag（RunnerOptions.video，默认 off）——开启时 per-spec `Page.startScreencast`（`everyNthFrame` 抽稀）+ `Page.screencastFrameAck` 回发；帧（base64）按到达顺序 + 时间戳聚合成关键帧记录，spec 结束 `Page.stopScreencast`，落盘 `<runDir>/<sanitized-spec>.video.json`（`{ mode:'keyframes', mime, frameCount, frames: [{bytesBase64, at}] }`，形状对齐 `VideoRecording` 关键帧模式语义——**Node 侧复用其关键帧形态，非浏览器内组件本体**，Decision 记录）；`artifacts.video` 引用；上限截断（帧数/字节）防大 spec 膨胀。
- [x] Add: console-server content-type 表补 `.webp` 已有、关键帧 json 走既有 application/json——零端点改动。
- [x] Proof: ① MockCdpServer 注入 `Page.screencastFrame` ×M（含 sessionId）→ 断言 ack 回发、`<spec>.video.json` 帧数/时间戳单调、抽稀参数在 requests；② `--video` 缺省零 startScreencast 请求；③ 真实冒烟：失败注入静态页（故意 throw + console.error ×K）跑 CLI，程序化断言 PNG 非空像素（文件头 + 尺寸非 0）、console 条数 ≥ K、（开启 --video 轮）video json 帧数 > 0。

> Decision（Phase 3）：
>
> - **视频上限取值**：600 帧 / 32MB 累计 base64 字节 / `everyNthFrame: 4`——600 帧 ≈ 抽稀后 10 分钟持续动画（真实 spec 远低于此）；32MB 防单帧 ×600 的病态膨胀。
> - **视频落盘范围**：`--video` 开启时对所有 spec 落盘（非仅失败 spec）——对齐 Cypress「开启即录」语义；帧数为 0（无重绘静态页）不落盘，`artifacts.video` 如实缺席。
> - **关键帧形态声明**：Node 侧聚合 `{ mode:'keyframes', mime:'image/jpeg', frameCount, frames:[{bytesBase64, at}], truncated }`，仅复用 `VideoRecording` 关键帧模式语义；MediaRecorder webm 分支 browser-only 不复用、ffmpeg 转码 out-of-scope（TR7 矩阵 declared）。

Exit Criteria:

- [x] `--video` 产出关键帧记录且默认关零开销
- [x] 真实冒烟三断言（截图/计数/视频）全过
- [x] 增补章产物格式节补视频关键帧形状与默认关取舍（TR7 declared：默认关 + 关键帧形态 + MediaRecorder/ffmpeg out-of-scope）——§9.9
- [x] `docs/logs/` 决策仅在未落 plan Decision 注时记条目（决策均已落 Decision 注则记 "No log entry required"）——No log entry required
- [x] Add: roadmap Framework/Platform Reuse 表「视频管线」行措辞对齐交付现实——「TR2 复用编码面」改为「复用关键帧形态（MediaRecorder webm 分支 browser-only，Node 侧不复用）」。

## Phase 4 — 全量验证与收口

Targets: 本 plan、roadmap、`docs/logs/`
Skill: none

- [x] Proof: 双 scoped 套件全绿；`pnpm typecheck` / `pnpm build` / `pnpm lint` / `pnpm check` 通过（零新增红——新增面若触发 scanner/duplicates/knip，按 AGENTS「拆分或登记」+ TR1 轮先例诚实处置）。→ 执行态五门禁全 exit 0（driver 113/113、server 92/92 ×3 稳定、全量 pnpm test 90/90 tasks）；check 全链 gate 阶段零新增红（scanner/duplicates/knip/deps 新增面按「真重构修复或登记」处置：duplicates→sharedRunOptions 真去重、deps 环→run-dir.ts 抽取、knip 12 项 de-export、scanner +1/+2/+1 登记含构成注）。执行期 test:scripts 末段曾因整机高负载 xlang real-browser harness page-load-timeout 两红（standalone 两复均绿、与 diff 零关联）；协调者收口轮完整单轮 `pnpm check` 复跑 **exit 0**（23:30，170s 全链）。
- [x] Proof: 全量 `pnpm test` exit 0（Tasks: 90 successful, 90 total）。
- [x] Proof: `node tools/plan-status.mjs --check <plan>` 干净（exit 0；delivery-ready 留待 receipt/closure，属收口面）。
- [x] Add: roadmap Phase Status TR2 翻 `done` + Plan 列回填（closure audit 通过后）。

Exit Criteria:

- [x] 全部 verify 命令 exit 0 且留 pass 行
- [x] roadmap 状态面更新
- [x] closure audit 通过（独立审计者）

## Draft Review Record

- dispatch review #review-tr2-2026-11-28-tr2-failure-artifacts-1-e91b4c37 to agent_d0bf0ef7-6ede-4266-9a1b-fb98d96a2ad2
- 2026-11-28：iteration 1，共识 reject #review-tr2-2026-11-28-tr2-failure-artifacts-1-e91b4c37

  Blocking：①run 目录早建但 runId 未贯通 RunSummary→cli/console-server 两调用点（目录分裂态风险）；②Non-Goals 声称 console 抽屉接线在 scope 却无执行路径；③console/network 缓冲无上限。已修订（RunSummary.runId/runsDir 贯通 + console-server 入 Targets、TR4 面移出、双缓冲上限截断），并采纳全部 6 条非阻塞建议。

- dispatch review #review-tr2-2026-11-28-tr2-failure-artifacts-2-f5a20d64 to agent_d0bf0ef7-6ede-4266-9a1b-fb98d96a2ad2
- 2026-11-28：iteration 2，共识 pass #review-tr2-2026-11-28-tr2-failure-artifacts-2-f5a20d64

  逐项落点复核确认，无新实质问题（1 条 cosmetic nit：roadmap 措辞补丁置于 Exit Criteria 块，机制合法非阻塞）。

## Execution

- Executor: agent_1994432f-1731-45fa-a201-adb596dd8352

## Verification

- pass typecheck tr2-delivery-1 exit=0 payload=a475e9d4c6a9c851082e74f0ff6e240e616274494a44635ab379f7f75fe67355
- pass build tr2-delivery-1 exit=0 payload=a475e9d4c6a9c851082e74f0ff6e240e616274494a44635ab379f7f75fe67355
- pass lint tr2-delivery-1 exit=0 payload=a475e9d4c6a9c851082e74f0ff6e240e616274494a44635ab379f7f75fe67355
- pass check tr2-delivery-1 exit=0 payload=a475e9d4c6a9c851082e74f0ff6e240e616274494a44635ab379f7f75fe67355
- pass test tr2-delivery-1 exit=0 payload=a475e9d4c6a9c851082e74f0ff6e240e616274494a44635ab379f7f75fe67355
- payload a475e9d4c6a9c851082e74f0ff6e240e616274494a44635ab379f7f75fe67355 base=5ff8371cfc31777bd3f1cdf11413fafaf1bf7e62 paths=["docs/backlog/flux-test-reporting-roadmap.md","docs/logs/2026/11-28.md","docs/plans/2026-11-28-tr2-failure-artifacts-plan.md","docs/research/2026-11-17-flux-test-backend-design.md","packages/flux-test-server/src/artifacts.test.ts","packages/flux-test-server/src/artifacts.ts","packages/flux-test-server/src/cli.ts","packages/flux-test-server/src/console-server.test.ts","packages/flux-test-server/src/console-server.ts","packages/flux-test-server/src/launcher.ts","packages/flux-test-server/src/run-dir.ts","packages/flux-test-server/src/run-history.test.ts","packages/flux-test-server/src/run-history.ts","packages/flux-test-server/src/runner.test.ts","packages/flux-test-server/src/runner.ts","scripts/baselines/scanner-baselines.json"]
- 2026-11-28 协调者终态注：全量 `pnpm test` exit 0（90/90 turbo tasks，执行者终态实跑）；协调者收口轮完整单轮 `pnpm check` exit 0 复验（执行期 test:scripts 负载瞬态已消）；scoped server 92/92 复跑绿；真实冒烟 `_tmp/flux-tr2-smoke/_tmp/flux-runs/2026-11-28T14-00-49-076Z-tr2-smoke/` 三断言程序化通过（冒烟以 cwd=\_tmp/flux-tr2-smoke 运行，相对 runsDir 嵌套于此，审计者已独立程序化复核）（PNG 6339B 合法头 756×469、console 3≥K=3、video keyframes frameCount=3 单调）。e2e 本轮未全量重跑（scope 限定如实披露，不触碰渲染器面）。

## Closure Findings

- [x] Fix: console-server `startRun` 重建 persist summary 丢弃 `unattributedExceptions`（审计 Minor #1）→ 已修：typed 摘要透传该字段（空数组省略语义与 run-history 一致），server 92/92 复跑绿。
- [x] Fix: Verification 冒烟路径注记不精确（审计 Minor #3）→ 已勘误（cwd 嵌套路径如实标注）。
- Decision: 审计 Minor #2（roadmap 翻面时序早于 closure audit——协调者在快照前已翻面）不作返工：审计已接受且 roadmap 门禁语义收敛；时序纪律教训记于本行，后续工作项严格「audit accepted → 翻面 → snapshot」。

## Closure

- dispatch audit #audit-tr2-2026-11-28-tr2-failure-artifacts-1-9c27e4b1 to agent_d06ece86-b142-47c8-944c-da2d2617db18
- accepted #audit-tr2-2026-11-28-tr2-failure-artifacts-1-9c27e4b1: 0 Blocking / 0 Major / 3 Minor（#1 console-server 丢 unattributedExceptions 透传与 #3 冒烟路径注记均已修复〔见 Closure Findings，server 92/92 复跑绿 + 五门禁复验 exit 0〕；#2 roadmap 翻面时序已裁定记录）——审计者独立复跑 server 92/92、driver 113/113、pnpm check exit 0、冒烟产物逐文件程序化复核、增补章/roadmap/日志/基线构成注一致、receipt 三方互异成立；record-note 评估：bug note 无（#1 属交付前实现疏漏且当场修复，非活缺陷）、lesson note 无需独立文件（时序纪律已落 Closure 裁定行） payload=a475e9d4c6a9c851082e74f0ff6e240e616274494a44635ab379f7f75fe67355 ownership=whole-files

## Deferred But Adjudicated

- 视频时间轴与 command log 联动回放（trace 形态）：Classification: out-of-scope improvement；Why Not Blocking Closure: TR4 stretch 项（trace 内嵌）管辖回放联动面，本 plan 只产关键帧数据源；Successor Required: yes（TR4 stretch 裁决时逐项 declared）
- 截图 before/after 双帧（失败时对比基线图）：Classification: out-of-scope improvement；Why Not Blocking Closure: TR4「失败截图 before/after 对比」消费面在查看器，采集侧单帧失败截图已满足 TR2 验收（对齐 Cypress 失败截图语义）；Successor Required: yes（TR4 若落地滑杆对比则回补采集侧双帧）
- 重绑定裁定（2026-11-28，M7-WI2/TR1 commit-exists-stop-and-reconcile 先例）：交付 commit 5ff8371cf 已落（AGE-Plan 回执在案、16 文件全量入 payload），husky prettier 钩子提交时格式化 plan 致 checkCommit 报 delivered-content-differs；收据行（payload/5×pass/accepted）digest-exempt 重绑定至交付后内容 fresh snapshot（固定点复验一致），不改判收据实质。
