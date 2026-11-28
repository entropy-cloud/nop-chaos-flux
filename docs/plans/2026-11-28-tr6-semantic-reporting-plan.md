---
status: active
mission: flux-test-reporting
work-item: TR6
verify: [typecheck, build, lint, check, test]
---

# 2026-11-28-tr6-semantic-reporting 语义报告面（超越项）

> Source: `docs/backlog/flux-test-reporting-roadmap.md` §TR6
> Related: TR1（assert.result 通道）/TR2（artifacts+network 捕获）/TR4（viewer 断言面）均 done

## Current Baseline

- 语义断言面（driver）：`expect.cid`（expect.ts:27-110，72 个 spec 使用）、`expect.why`（:112-172，1 个 spec 使用）、`expect.scope`（:183-223）；`WhyReportView`（types.ts:23-29）= `{verdict, confidence, parts[{category,verdict}], evidence[{type,target,label}], screenshotTag?}`——**完整报告对象在 whyCheck（:122-141）本地可得但被丢弃**，仅 actual/message 字符串经 `toAssertResultPayload`（kernel.ts:98-109，纯字符串）出页；结构化证据从未离开页面。
- runner 聚合：`AssertionRecord`（runner.ts:28-36）`toAssertionRecord` :145-159 丢弃额外字段；`TestRecord.assertions` :54；spec 窗口 `assert.result` 处理 :286-293（归因机制可承载新增字段）；`notifyEvent(event,payload)`（kernel.ts:91-95）通用发送面在案。
- 回放面：`SpecDiagnostics {sessionId?, replayUrl?}`（runner.ts:19-25）——**replayUrl 从未赋值**（:22-24 注释「预留 M5 replay link」）；唯一 sessionId 来源 = runSingleSpec finally（:524-531）page.evaluate 读 `__NOP_DEBUGGER_API__.sessionId`。`collectDiagnosticBundle`（nop-debugger diagnostic-bundle.ts:22，DI 纯核，返回 keyframes/cdpFrames/degraded）与 `replaySession`（session-bridge.ts:70，返回 `{steps, divergences[{step,path,expected,actual}]}`——**分歧点直接定位步与路径**）**均仅页内可达**（`window.__NOP_DEBUGGER_API__`，automation.ts:108/111）；Node 侧无内核 store/collector，不可直调。
- `replayUrl` 方案全仓不存在（仅占位：runner.ts:24、history.tsx:159「M5 replayer URL scheme 定稿后接入」——history.tsx 已有指向 `diagnostics.replayUrl` 的实时 `<a href>`，填值即通）。
- 网络拦截：测试后端**无 intercept**（M6 intercept 属 nop-debugger 全栈网关，未与真实 Java 网关联调——评估 §9 🟡）；测试后端仅被动 TR2 `Network.responseReceived` 捕获（artifacts.ts:171-180，NetworkEntry 上限截断）。
- viewer：`ViewerAssertion`（types.ts:13-21）仅计数展示（app.tsx:175-176），无断言级列表；Network 面板 :152-158 扁平行（即现成请求泳道消费面）；`buildSpecView`（html.ts:133-154）内联通道在案。
- Why 归因深度现状：评估 §9 缺陷 #11——why 归因实践中仅达 meta（nop-debugger why-report.ts:42），verdict/part 断言的内核证据较薄；归因补齐（props/reaction/data）属调试器轨。

## Goals

- 语义断言入报告：`ft.expect.cid/why/scope` 判定经既有 `assert.result` 通道携带**结构化 semantic attachment**（`semantic?: { cid?, why?: WhyReportView 摘要, scopePath? }`——why 分支在 whyCheck 处就地捕获完整 report；判定失败不抛错与上报语义均不变），贯通 `AssertionRecord`（新增可选 `semantic`）→ `TestRecord.assertions` → results.json → viewer `ViewerAssertion.semantic` 渲染「为什么失败」证据卡（verdict/parts/evidence 列表；Cypress/Playwright 黑盒架构无法提供）。
- 失败 spec 回放入口：runSingleSpec finally（page 存活窗口）对失败/超时 spec 经 page.evaluate 调 `collectDiagnosticBundle` + `replaySession`，捕获 `{steps, divergences[{step,path,expected,actual}], bundle 摘要}` 附入 `SpecDiagnostics`；`replayUrl` 填充为 **flux-test console 诊断锚**（`<consoleBase>/__flux_test__#/runs/<runId>`，Decision 记录方案与 M5 原生 replayer scheme 的关系——原生 scheme 定稿后切换归 Deferred）；viewer/history 渲染分歧表（步/路径/期望/实际）与回放入口链接（history.tsx:159 占位填值即通）。
- 请求泳道：viewer Network 面板升级为泳道形态（方法/状态分组 + URL 列表 + 按 spec 内序号排序——消费 TR2 既有 responseReceived 数据）；测试后端 intercept 未交付，**拦截帧泳道 declared out-of-scope**（TR7 矩阵登记：条件子句未满足，M6 intercept 属调试器全栈网关且未联调）。

## Non-Goals

- Why 归因深度补齐（props/reaction/data，评估 §9 缺陷 #11）——调试器轨工作项；本轨只如实呈报内核现产证据（薄即如实薄）。
- M5 原生 replayer URL scheme 定稿与 debugger 内置回放 UI——Deferred（本轨先落 console 诊断锚方案，scheme 切换留接口）。
- 测试后端网络拦截实现（测试后端轨道）；本轨不实现 intercept。
- runner 语义断言能力扩展（新断言类型归 driver 内核轨）；`collectDiagnosticBundle` 的 Node 侧直调通路（需内核 store 外置，归调试器轨）。
- cdpFrames 强制接入（仅 CDP 钩子注册时存在于 bundle；本轨如实呈报 degraded/cdpFrames 字段，不要求宿主注册）。

## Task Route

- Type: `app-layer design change`
- Owner Docs: `docs/research/2026-11-17-flux-test-backend-design.md`（增补章追加语义报告节）、`docs/backlog/flux-test-reporting-roadmap.md`、`docs/architecture/nop-debugger-ai.md`（边界节——仅引用其 DI 边界，不改其裁决）
- Skill Selection Basis: none

## Infrastructure And Config Prereqs

- 语义证据链依赖页内 `__NOP_DEBUGGER_API__`（fake kernel 冒烟模式沿用 TR1 `_tmp` 先例）；真实内核语义深度受评估缺陷 #11 限制——验收以「结构化证据如实呈报」为准，不以证据厚度为准。
- 产物政策不变（bundle 摘要截断上限防膨胀，Decision 记录数值）。

## Phase 1 — 语义 attachment 管道（driver → runner → 报告 → viewer）

Targets: `packages/flux-test-driver/src/{expect.ts,types.ts,kernel.ts}`, `packages/flux-test-server/src/{runner.ts,reporters/html.ts,reporters/viewer/{types.ts,app.tsx}}`
Skill: none

- [x] Add: driver `expect.ts`——`whyCheck` 在拿到 `WhyReportView` 处将其摘要（verdict/confidence/parts/evidence/screenshotTag）挂入 AssertCheck 新可选字段 `semantic.why`；`cidExpectation` 挂 `semantic.cid`（cid + mounted/meta/props 摘要源引用）；`scopeExpectation` 挂 `semantic.scopePath`；`types.ts` `AssertCheck.semantic?` 与 `AssertResultPayload.semantic?` 两处类型定义（TR1 线路契约同为可选扩展）；`kernel.ts` `toAssertResultPayload` 透传 semantic（结构化对象，不走 String 摘要——channel/assertion 等既有字段摘要语义不变）。
- [x] Add: runner `toAssertionRecord` 透传 `semantic?` 进 `AssertionRecord`（可选字段，旧事件无 semantic 时逐字节兼容）；spec 窗口归因机制零改动（assert.result 既有通道）。
- [x] Add: viewer/报告（拆分①②两个子项）——① `ViewerAssertion` 增 `semantic?`；详情区断言计数升级为断言行列表（纯列表渲染）；② 语义证据卡（verdict Badge、parts 表、evidence 列表、失败高亮「为什么失败」）；`buildSpecView` 内联通道携带 semantic（截断上限见 Decision 数值）。
- [x] Proof: ① 先红后绿判别：fixture 内核（fake `__NOP_DEBUGGER_API__` 带 why/cid 通道）下 expect.why 断言 → assert.result payload 含 semantic.why 完整对象、无 semantic 的普通 expect 断言该字段缺席；② runner 归属判别（semantic 断言落入正确用例窗口、迟到帧丢弃语义沿用）；③ viewer 渲染判别（语义卡内容/失败高亮/截断标记）；④ 兼容判别（旧记录无 semantic 字段时 viewer 与 results.json 消费不破）。

> **Decision（截断上限缺省值）**：semantic.why parts/evidence 各 ≤20 条；replay steps ≤50、divergences ≤20；bundle 摘要仅计数（keyframes/degraded）不携 base64；超限落 `truncated: true`（沿 TR2 标记语义）。执行时可按 fixture 调校并在此更新终值。

Exit Criteria:

- [x] 语义证据结构化落报告（driver→runner→json→viewer 全链）
- [x] 失败不抛错与上报语义零变化
- [x] 增补章追加语义报告节（attachment schema/截断上限/查看器卡片）
- [x] `docs/logs/` 决策仅在未落 plan Decision 注时记条目

## Phase 2 — 失败 spec 回放入口 + 请求泳道升级

Targets: `packages/flux-test-server/src/{runner.ts,artifacts.ts,console-server.ts,spec-replay.ts}`、`packages/flux-test-server/src/console/app.tsx`, `packages/flux-test-server/src/reporters/viewer/{types.ts,app.tsx}`, `packages/flux-test-server/src/console/{history.tsx}`
Skill: none

- [x] Add: **DevSession 录制臂/停流**——spec setup 期（page 就绪后）`page.evaluate` 调 `__NOP_DEBUGGER_API__.startRecording()` 臂录制（成功路径 spec 结束前 stop 且零采集开销；内核无自动化动作的 spec 会话近空/空属如实呈报——缺陷 #7，见 Proof ⑤ 薄会话判别）；失败/超时 spec 的 runSingleSpec finally（page 存活窗口，sessionId 捕获同点扩展）`stopRecording()` → session 交接 → `collectDiagnosticBundle(session)` + `replaySession(session)`（DI 依赖注入与录制状态机见 session-bridge.ts/recorder.ts——**无臂录制直接调两者得空会话，先臂后停是证据链前提**）；内核未附着的页 try/catch 降级为 sessionId-only（与现行为一致）；捕获 `{steps, divergences[{step,path,expected,actual}], bundle 摘要（keyframes/degraded 计数，截断上限 Decision）}` 附入 `SpecDiagnostics.replay`；成功 spec 不采集（臂了即停，零产物）。
- [x] Add: `replayUrl` 填充——**console 侧新增 hash 路由**（现 console 无任何 hash 路由/openRun 纯 state，锚链接直接不可用）：`console/app.tsx` 增 `#/runs/<runId>` hashchange 引导（冷启动解析 hash → 打开对应 run detail），`consoleBase` 接线（runner 经 RunnerOptions 新可选 `consoleBaseUrl?` 由 cli/console-server 注入——CLI 直跑无 console 时 replayUrl 缺席并如实标注「无 console 服务运行」，Decision 记录降级口径）；失败 spec 的 `diagnostics.replayUrl = <consoleBaseUrl>/__flux_test__#/runs/<runId>`；history.tsx:159 占位链接即真通（锚 → run detail 行为级验证）；viewer 详情区渲染分歧表（步/路径/期望/实际）+ 回放入口。M5 原生 replayer scheme Deferred 留切换接口。
- [x] Add: viewer Network 面板泳道升级——方法/状态分组 + 状态码 Badge + 排序稳定化（消费 TR2 responseReceived 既有数据；不新增采集）。（runner.ts 已 537 行且不在 oversized 豁免册——回放/采集逻辑抽 `spec-replay.ts` helper 模块，防 `check:oversized-code-files` 新增命中，预登记提取而非靠 Phase 3 兜底）
- [x] Proof: ① 回放判别用例（fake kernel 页带 collectDiagnosticBundle/replaySession → 失败 spec 的 diagnostics.replay 含 steps/divergences、replayUrl 指向 console 锚；fake 缺 API → 降级 sessionId-only 判别）；② viewer 分歧表/泳道渲染判别 + **hash 锚行为级判别**（`#/runs/<runId>` 冷启动打开对应 run detail——「渲染出链接」≠「锚打开 run」）；③ 截断上限判别；④ bundle 摘要不含 base64 大负载判别（体积上限）；⑤ 薄/空会话判别（fake 内核无自动化动作 → steps=0/divergences 空如实呈报，不虚构）。

Exit Criteria:

- [x] 失败 spec 自动附回放证据（steps/divergences/入口链接），成功 spec 零开销
- [x] replayUrl 预留字段填充且 history 占位链接可用
- [x] Network 泳道升级完成（纯消费 TR2 数据）
- [x] No owner-doc update beyond 增补章（回放方案 Decision 在案）

## Phase 3 — 全量验证与收口

Targets: 本 plan、roadmap、`docs/logs/`
Skill: none

- [x] Proof: 双 scoped 套件全绿；`pnpm typecheck` / `pnpm build` / `pnpm lint` / `pnpm check` 通过（零新增红——先例处置）；全量 `pnpm test` exit 0。
- [x] Proof: 真实冒烟——`_tmp/flux-tr6-smoke/`（fake kernel 带 why 通道 + 故意失败断言）→ dist cli `--reporter "html=./flux-report"` → 程序化断言：semantic.why 证据卡在报告 JSON/HTML、失败 spec diagnostics.replay.divergences 非空且含 step/path、replayUrl 锚正确、Network 泳道分组存在、生成 ≤5s。
- [x] Proof: `node tools/plan-status.mjs --check <plan>` 干净。
- [x] Add: roadmap Phase Status TR6 + Phases 表行翻 `done`/Plan 列回填（严格「closure audit accepted → 翻面 → snapshot」时序；拦截帧泳道 out-of-scope 已预登记 declared tradeoff 附理由——TR7 矩阵核对口径）。

Exit Criteria:

- [x] 全部 verify 命令 exit 0 且留 pass 行
- [x] roadmap 状态面更新
- [x] closure audit 通过（独立审计者）

## Draft Review Record

- dispatch review #review-tr6-2026-11-28-tr6-semantic-reporting-1-f07a31d5 to agent_4001e277-15de-4f43-a4fd-aff7009e00f2
- 2026-11-28：iteration 1，共识 reject #review-tr6-2026-11-28-tr6-semantic-reporting-1-f07a31d5

  Blocking：①replayUrl console 锚方案在现 console（无 hash 路由/openRun 纯 state）不可用且 app.tsx/consoleBase 不在 Targets；②DevSession 录制臂/停流缺失——无臂直调 collectDiagnosticBundle+replaySession 得空会话，fake 判别会绿而真实行为空（guide「签名在≠行为完整」陷阱）。已修订：hash 路由引导 + consoleBase 接线 + 无 console 降级口径入 Targets/Proof；startRecording 臂/stopRecording 停流入 Phase 2（薄会话判别 Proof ⑤）；AssertResultPayload 显式扩展、截断 Decision 具体数值、spec-replay.ts 提取预登记、viewer 子项拆分、薄会话判别等 5 条建议全折入。

- dispatch review #review-tr6-2026-11-28-tr6-semantic-reporting-2-d61b8e42 to agent_4001e277-15de-4f43-a4fd-aff7009e00f2
- 2026-11-28：iteration 2，共识 pass #review-tr6-2026-11-28-tr6-semantic-reporting-2-d61b8e42

  两阻塞落点逐行确认（hash 路由+consoleBase+行为级锚判别；臂/停流因果链+薄会话判别），5 建议全折入确认；程序性注记（收据 grammar 的 dispatch 行顺序）已按规落账。

## Execution

- Executor: zcode-coordinator-tr6-20261129
- 2026-11-29 注：实现主体承接前一 executor 会话的进行中工作（kernel.ts semantic 注释与 spec-replay 等在案），本会话补齐 Proof 判别用例、设计增补章与门禁收口；draft review 与 closure audit 均为独立子代理会话，非本执行者。

## Verification

- pass typecheck tr6-delivery-1 exit=0 payload=160e4c606e02dd7c02bd3ff6b83ef0f351bcdc763a5378dda4c4442a51bf3d45
- pass build tr6-delivery-1 exit=0 payload=160e4c606e02dd7c02bd3ff6b83ef0f351bcdc763a5378dda4c4442a51bf3d45
- pass lint tr6-delivery-1 exit=0 payload=160e4c606e02dd7c02bd3ff6b83ef0f351bcdc763a5378dda4c4442a51bf3d45
- pass check tr6-delivery-1 exit=0 payload=160e4c606e02dd7c02bd3ff6b83ef0f351bcdc763a5378dda4c4442a51bf3d45
- pass test tr6-delivery-1 exit=0 payload=160e4c606e02dd7c02bd3ff6b83ef0f351bcdc763a5378dda4c4442a51bf3d45
- payload 160e4c606e02dd7c02bd3ff6b83ef0f351bcdc763a5378dda4c4442a51bf3d45 base=6a165ab40b8de09bcb06ad7f60f142c1bf057d70 paths=["docs/backlog/flux-test-reporting-roadmap.md","docs/logs/2026/11-29.md","docs/plans/2026-11-28-tr6-semantic-reporting-plan.md","docs/research/2026-11-17-flux-test-backend-design.md","packages/flux-test-driver/src/expect.test.ts","packages/flux-test-driver/src/expect.ts","packages/flux-test-driver/src/index.ts","packages/flux-test-driver/src/kernel.test.ts","packages/flux-test-driver/src/kernel.ts","packages/flux-test-driver/src/types.ts","packages/flux-test-server/package.json","packages/flux-test-server/src/artifacts.test.ts","packages/flux-test-server/src/console-server.ts","packages/flux-test-server/src/console/app.tsx","packages/flux-test-server/src/console/history.test.tsx","packages/flux-test-server/src/console/history.tsx","packages/flux-test-server/src/reporters/html.ts","packages/flux-test-server/src/reporters/viewer/app.tsx","packages/flux-test-server/src/reporters/viewer/hydrate.test.tsx","packages/flux-test-server/src/reporters/viewer/types.ts","packages/flux-test-server/src/runner.test.ts","packages/flux-test-server/src/runner.ts","packages/flux-test-server/src/semantic.ts","packages/flux-test-server/src/spec-replay.test.ts","packages/flux-test-server/src/spec-replay.ts","scripts/baselines/jsdom-pragma-whitelist.json","scripts/baselines/scanner-baselines.json"]
- 2026-11-29 协调者终态注：五门禁全 exit 0（typecheck/build/lint/check 独立单轮复跑；check 全绿以单轮为准——高负载并发下曾见瞬态超时假红，已如实记录 dev log 诚实边界）；driver 122/122、server 158/158、全量 pnpm test 91/91 tasks（--force 重跑）；真实 Chrome 冒烟 20/20 程序化断言 + replayUrl 锚逐字节判别（\_tmp/flux-tr6-smoke/）；closure audit round1 reject（jsdom pragma 未登记）→ 修复 + 连带 knip/api-envelope 真修 → round2 accept 0B/0M。

## Closure

- dispatch audit #audit-tr6-2026-11-28-tr6-semantic-reporting-1-9c41d2eb to agent_0b860b61-73cb-4100-a7b6-88a1ce2fec63
- 2026-11-29：round 1，verdict reject #audit-tr6-2026-11-28-tr6-semantic-reporting-1-9c41d2eb

  Blocking #1：`pnpm check` 存在未登记红——新文件 history.test.tsx 的 jsdom pragma 未入白名单（审计者独立复跑 exit 1 复现；executor 此前「check exit 0」判定不实，链内缓存/并发时序掩盖）。Minor #2：冒烟脚本 repo-root cwd 脆弱性（\_tmp 产物，record-only）。其余五项 checklist 全 PASS（plan-implementation 逐点、测试诚实性、roadmap 未提前翻面、declared tradeoffs、caps Decision）。

- dispatch audit #audit-tr6-2026-11-28-tr6-semantic-reporting-2-3f8a70c4 to agent_0b860b61-73cb-4100-a7b6-88a1ce2fec63
- accepted #audit-tr6-2026-11-28-tr6-semantic-reporting-2-3f8a70c4: 0 Blocking / 0 Major / 1 Minor record-only（冒烟脚本 cwd 口径）——白名单登记+check 独立复跑 exit 0+driver 122/122+server 158/158+typecheck 0+冒烟 20/20 审计者亲跑复验，连带修复无新基线增长，roadmap 未提前翻面确证，翻面解锁 payload=160e4c606e02dd7c02bd3ff6b83ef0f351bcdc763a5378dda4c4442a51bf3d45 ownership=whole-files
- 2026-11-29：round 2，verdict accept #audit-tr6-2026-11-28-tr6-semantic-reporting-2-3f8a70c4

  Blocking 修复核验：白名单登记在案（entries+files+adjudication 注记、先例家族口径）、审计者独立复跑 check exit 0（"no new entries"）；连带修复独立复验（driver 122/122、server 158/158、typecheck 0、冒烟 20/20 审计者亲跑）；无新基线增长；0B/0M/1 minor record-only（冒烟 cwd 口径）。审计者确认翻面解锁。

## Closure Findings

- [x] Fix: round 1 Blocking #1——jsdom-pragma-whitelist 登记 `packages/flux-test-server/src/console/history.test.tsx`（entries+files+count+adjudication 注记，hydrate.test.tsx deliberate-exception 家族先例）。
- [x] Fix: 连带门禁真修复（非登记）：knip 7 处 unused export de-export（expect.ts summarizeWhyReport、history.tsx RunHistoryEntryView、viewer types ViewerReplay/ViewerSemanticWhy 别名 re-export、runner AssertionSemantic re-export、spec-replay ReplayBundleSummary/ReplayDivergenceView）；history.test mock 改真 `Response` 对象（api-envelope CHK-1a「删除冗余 ok」）。

## Deferred But Adjudicated

- TR6 交付后重绑定（2026-11-29，TR1–TR5 先例）：交付 commit f353c2632 已落（AGE-Plan 回执在案、27 文件全量入 payload），husky prettier 钩子提交时格式化 plan 与源码文件致 checkCommit 报 delivered-content-differs（工具语义 commit-exists-stop-and-reconcile）；收据行（payload/5×pass/accepted）digest-exempt 重绑定至交付后内容 fresh snapshot 160e4c60（差异仅收据行哈希，零代码差异），固定点复验一致（160e4c60 复现），不改判收据实质；plan-status receipt integrity PASS。

- M5 原生 replayer URL scheme 接入（debugger 内置回放 UI 直链）：Classification: out-of-scope improvement；Why Not Blocking Closure: scheme 全仓未定稿（占位注释即证），本轨以 console 诊断锚填充预留字段并留切换接口；Successor Required: yes（M5 scheme 定稿即触发切换）
- 拦截帧/网关联测数据进报告请求泳道：Classification: out-of-scope improvement（TR7 预登记 declared tradeoff）；Why Not Blocking Closure: roadmap 为条件子句「若测试后端轨道已交付 intercept」——intercept 未交付于测试后端（M6 属调试器全栈网关且未与真实 Java 网关联调）；TR2 被动 responseReceived 泳道已交付；Successor Required: yes（测试后端 intercept 交付即触发）
- Why 归因深度补齐后语义证据增厚：Classification: out-of-scope improvement；Why Not Blocking Closure: 归缺陷 #11 调试器轨，本轨「如实呈报」口径不依赖证据厚度；Successor Required: yes（调试器轨归因补齐后本轨零改动自动增厚）
