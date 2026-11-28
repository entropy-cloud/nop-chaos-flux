---
status: active
mission: flux-test-reporting
work-item: TR1
verify: [typecheck, build, lint, check, test]
---

# 2026-11-28-tr1-report-data-model 报告数据模型四级化

> Source: `docs/backlog/flux-test-reporting-roadmap.md` §TR1
> Related: `docs/research/2026-11-17-flux-test-backend-design.md`（TR1 增补章落此）

## Current Baseline

- 报告粒度 = spec 文件级。`reporter.ts:17-35` `reportToJson()` 仅输出 `{engine,total,passed,failed,exitCode,results:[{spec,status,durationMs,error}]}`；`SpecResult`（runner.ts:16-23）已声明 `assertions?: {passed, failed}` 但全仓无任何写入方（409 条历史记录该字段全空）。
- 断言上报两跳管道均已存在但两端悬空：
  - driver 侧 `ft.ts:236-243` `notifyAssertSafe(result: AssertCheck)` 读取 `globalThis.__fluxTestNotifyAssert` —— **没有任何代码安装该 globalThis 钩子**（全仓唯一出现处即此消费方）。
  - `kernel.ts:78-82` `notifyAssert()` 已实现 `{event:'assert.result', payload}` WS 发送面并从 index.ts 导出，但零调用方。
  - server 侧 `gateway.ts:9` 已声明 `assert.result` 页面事件（`gateway.on` :160 / `notifyConsole` :74），但 `console-server.ts` 仅订阅 `log.emit`（:194-197），无 `assert.result` 处理器。
- Command Log：driver `kernel.ts:45-62` `startLogEmit` 每秒读 `api().queryEvents()`（仅 `{id,kind,summary}`，父链结构被丢弃）推 console 流；console 内存 500 条封顶（console/app.tsx:69-78），**不落盘**。树形语义在 `packages/nop-debugger/src/log-tree.ts`（`buildLogTree` 经 `event.parentEventId` 建树，:45-52）。
- Console 失败抽屉崩溃：`console/app.tsx:157-171` 将 `result.error` 直接作为 React child 渲染；持久化 `RunHistoryRecord` 的 results 中 `error` 是 `{message, stack}` 对象 → React "Objects are not valid as a React child" 崩溃。`RunResult` 接口（:10-18）与持久化记录形状不匹配。
- `RunHistoryRecord`（run-history.ts:23-33）：8 个标量顶层字段 + results。
- 现有测试：flux-test-server 11 个 `*.test.ts`、flux-test-driver 7 个，vitest 共置。
- `AssertCheck`（driver `types.ts:51-58`）= `{passed, kind, actual, expected, because?, attempts?}`——**不含耗时、不含通道标识**；`channel` 只在 `expect.ts` / `expect-web.ts` 调用点可知，`specPath`/`testTitle` 在页内不可知（归属属 server 窗口职责）。
- Console 崩溃的运行态路径：`console.run.finished` WS payload 将 runner results 原样下发（`error` 已是 `{message, stack}` 对象），与持久化记录形状不匹配问题同源。
- `resolveRunArtifact`（run-history.ts:157）只服务单层文件名（`/^[A-Za-z0-9._-]+$/`，不含子目录）——嵌套 artifacts 子路径需改端点，内嵌 results 可避开。

## Goals

- 报告记录升级为四级模型 `run → spec → 用例（test）→ 断言/命令日志条目`：每用例有标题/状态/时长/错误对象（message+stack）；断言级含 `ft.expect.*` 与 `ft.expectWeb` 两通道的 pass/fail、实际值/期望值摘要、耗时。
- `assert.result` 两跳接线完成：`installFt` 安装 `globalThis.__fluxTestNotifyAssert` → `kernel.notifyAssert` 发送；server 端订阅 `assert.result` 并聚合。断言聚合数填充 `results[].assertions`。`ft.expect.*` 失败不抛错的现状保留。
- Command Log 随 spec 落盘到 run 目录：条目带 `parentId` 嵌套链，落盘保留树形（不拍平）；对标 Playwright 嵌套 step 层级。
- 同批修复 Console 失败抽屉崩溃。
- 向后兼容：`results.json` 旧字段保留。

## Non-Goals

- 失败截图/视频/网络监听采集（TR2）。
- 报告器套件 terminal/JSON v2/JUnit 升级（TR3；本轮 JSON 落盘为 `results.json` 数据模型升级，非报告器改造）。
- HTML 报告查看器（TR4）、历史/flake（TR5）、语义报告 attachment（TR6）。
- runner 重试/并行能力（后端轨）；flaky 相关字段本轮不引入。
- `nop-debugger/src/log-tree.ts` 本体改造（只消费其 `parentId` 语义；driver 侧 queryEvents 输出扩展为最小增量）。

## Task Route

- Type: `app-layer design change`
- Owner Docs: `docs/research/2026-11-17-flux-test-backend-design.md`（新增增补章）、`docs/backlog/flux-test-reporting-roadmap.md`
- Skill Selection Basis: none（无匹配可复用 skill；git skill 仅提交阶段由协调者使用）

## Infrastructure And Config Prereqs

- 无外部服务依赖；driver/server 打包走既有 esbuild（`bundleStandalone`/`build-console.mjs`）。
- 产物目录沿用 `packages/flux-test-server/_tmp/flux-runs/`（gitignore，不入 git）。

## Phase 1 — 断言上报两跳接线 + 断言级数据模型

Targets: `packages/flux-test-driver/src/{ft.ts,kernel.ts,index.ts,expect.ts,expect-web.ts,types.ts}`, `packages/flux-test-server/src/{console-server.ts,gateway.ts,runner.ts,run-history.ts}`
Skill: none

- [x] Add: `installFt` 无条件安装 `globalThis.__fluxTestNotifyAssert = notifyAssert`（`notifyAssert` 对关闭 socket 已有 no-op 守卫，安装无需条件分支），使 `ft.ts:236` 的 `notifyAssertSafe` 两跳闭环；`ft.expect.*` 失败不抛错现状不变。
- [x] Add: `expect.ts` / `expect-web.ts` 在创建 `AssertCheck` 处计时（判定前后 performance.now 差值），`AssertCheck` 扩展 `durationMs`；`channel: 'expect' | 'expectWeb'` 由两调用点各自标注进 AssertCheck——断言级「耗时」与通道标识为 TR1 必须项，不得缺省。
- [x] Add: `notifyAssert` payload = `{ channel, assertion, passed, expected?, actual?, durationMs?, message? }`；`specPath` / `testTitle` 不进 driver payload——由 server 端窗口归属填充（页内不可知）。
- [x] Add: server 端 `gateway.on('assert.result', …)` 订阅（console-server.ts:194 旁路），按当前 spec 窗口聚合：每用例断言条目 + `passed/failed` 计数；归属窗口在 spec 完成（成功或错误）时关闭，窗口关闭后的迟到 `assert.result` 事件丢弃，防跨 spec 错归。
- [x] Add: 四级模型落地 `RunHistoryRecord`：`results[].tests[]: { title, status, durationMs, error?: {message, stack}, assertions: AssertionRecord[], commands?: CommandLogNode[] }`；`results[].assertions = {passed, failed}` 聚合填充（SpecResult 既有声明位）。
- [x] Add: spec 执行的用例归属机制——最小实现：driver 侧 spec 以 `ft.test(name, fn)`（新增）或既有用例分组原语注册用例标题；若 spec 现状无用例分组（单文件单用例语义），以 spec basename 作为缺省单用例标题，不强制改造 249 个存量 spec。
- [x] Proof: 先红后绿判别用例：① `__fluxTestNotifyAssert` 安装前 `ft.expect` 判定不上报、安装后上报（driver 测试）；② server 聚合测试：注入 `assert.result` 事件流 → `RunHistoryRecord` 含断言条目与聚合计数；③ schema/形状校验测试覆盖四级模型（vitest，flux-test-server/driver 各自包内）。

> **Decision（Phase 1）**
>
> 1. `ft.test` 原语 **采纳并实现**（driver `FtGlobal.test`，经 `__fluxTestNotifyTestEvent` 钩子发 `test.result` start/end 帧），同时保留 basename 缺省单用例回退——两者并存：有 ft.test 分组按用例归属，无分组合成默认用例，不强制改造存量 spec。理由：仅取 basename 回退会让断言永远挂在一个合用例上，TR4/报告器消费无从区分；原语实现成本低（driver 20 行 + server 帧处理），且不破坏「失败不抛错」现状（fn throw 仍重抛）。
> 2. server 端聚合放 **runner.ts** 而非 console-server.ts（plan Targets 本含 runner.ts）：runner 持有 gateway 与活跃页（targetId 校验），CLI 直跑与 Console 两条路径都得到四级记录，避免在 console-server 重复订阅。窗口关闭语义不变（spec 落定即关，迟到帧丢弃）。
> 3. 未归属断言（ft.test 模式下无打开用例时到达）落入 `(unattributed)` 合成用例条目；未落在任何用例窗口的命令条目并入最后一个用例的命令树——保证断言/命令条目零丢失，归属诚实标注。

Exit Criteria:

- [x] 断言判定经两跳进入 run 记录，失败不抛错、不改变既有 spec 通过语义
- [x] `results.json` 新增字段向后兼容（旧字段全保留，旧消费方 reporter/console 不因新字段崩溃）
- [x] 设计增补章落 `docs/research/2026-11-17-flux-test-backend-design.md`（新增顶级节：报告数据模型四级契约）
- [x] `docs/logs/` 按需记录决策条目（无决策则"No log entry required"）→ 决策已按 Decision 注记落本 plan Phase 1/2 节内；无额外 dev log 决策条目 required

## Phase 2 — Command Log 树形落盘 + Console 抽屉崩溃修复

Targets: `packages/flux-test-driver/src/kernel.ts`, `packages/flux-test-server/src/{runner.ts,run-history.ts,console/app.tsx}`, `packages/nop-debugger/src/log-tree.ts`（只读参照）
Skill: none

- [x] Add: driver `startLogEmit` 事件映射扩展——`queryEvents` 输出携带 `parentEventId`（或 driver 侧本地补齐父子链），使 console 流与落盘条目保留树形；保持每秒 20 条限流语义。
- [x] Add: Command Log 随 spec 落盘 run 目录：`<runDir>/artifacts/command-log/<spec>.json`（或内嵌 results[].tests[].commands，取实现验证后更简单者，Decision 记录选择与理由；若取文件形态且需子目录，须同步扩展 `resolveRunArtifact` 的单层文件名校验，或改平铺文件名避开端点改动）；节点含 `id/parentId/kind/summary/durationMs?`，树形不拍平。
- [x] Fix: Console 失败抽屉崩溃——`console/app.tsx:157-171` 对 `error` 做对象/字符串双形态归一（message + stack 展示）；`RunResult` 接口对齐 `console.run.finished` WS payload 与持久化记录的实际形状（`error` 为 `{message, stack}` 对象）。回归用例 fixture 采用 WS payload 路径形状。验收：程序化断言「失败 spec 的抽屉可展开且含堆栈文本」（既有 console-server 测试基建上 DOM/渲染断言，或组件级 vitest 渲染测试）。
- [x] Proof: ① 落盘命令日志树形结构测试（parentId 链可重建树）；② 崩溃回归用例（渲染含 `{message, stack}` error 的结果不再抛 React child 异常且堆栈文本可见）。

> **Decision（Phase 2）**
> Command Log 落盘形态取 **内嵌 `results[].tests[].commands`**（非 `<runDir>/artifacts/command-log/<spec>.json` 文件）。理由：① 避开 `resolveRunArtifact` 单层文件名校验与 artifacts 端点子路径扩展（baseline 明示该端点只服务单层文件名）；② 四级模型中命令本就归属用例窗口，内嵌与断言同源同生命周期，Console/TR4 报告器消费无需二次请求；③ 文件形态的唯一优势（大日志旁路 results.json）在 TR1 量级（1s tick × 20 条限流）不成立。节点形状 `CommandLogNode = { id, parentId?, kind, summary, durationMs?, children[] }`，服务端按 parentId 重建嵌套树（orphan 留根层，同 `nop-debugger/log-tree.ts` 语义）。

Exit Criteria:

- [x] Command Log 随 run 持久化且保留树形
- [x] 失败抽屉可展开、含堆栈，程序化断言在案
- [x] Console bundle 重建（`build-console.mjs`）后 server 端点服务新 bundle
- [x] No owner-doc update required beyond Phase 1 增补章（命令日志节并入同一增补章）

## Phase 3 — 全量验证与收口

Targets: 本 plan、roadmap、`docs/logs/`
Skill: none

- [x] Proof: `pnpm --filter @nop-chaos/flux-test-driver test && pnpm --filter @nop-chaos/flux-test-server test` 全绿；`pnpm typecheck` / `pnpm build` / `pnpm lint` / `pnpm check` 通过（零新增红）。→ 终态五门禁全部 exit 0：driver 113/113、server 79/79（含 5 个四级聚合新用例 + 渲染回归）；typecheck/build/lint exit 0；`pnpm check` exit 0——过程红如实收敛：scanner-baselines 本 plan 自有增量（discover +6 / async +4，吞异常 catch intentional-shape 家族）hand-edit 登记，react19 +12 余额经 A/B 复核为并行 WIP 瞬态随 live 值登记；duplicates +2 首轮 scoped 归因有误（并行会话 A/B 归因正确：1 对落本 plan expect.ts why 判定计时改写）→ 以 whyCheck 共享 helper 真实去重修复（driver 113/113 复跑绿），duplicates 终态 568（=567+1 并行瞬态，构成披露在 duplicates-baseline note）；knip 4 个 unused exported type 以 de-export 修复（非再登记）。
- [x] Proof: 真实端到端冒烟——经 `pnpm test:flux`（或包内 cli）对一个含断言的既有 spec 执行一次，程序化核验 run 目录 `results.json` 含四级模型字段且命令日志文件落盘。→ 执行态：playground 全栈过重，按 AGENTS 产物政策改用 `_tmp/flux-tr1-smoke/` 手写静态页（fake `__NOP_DEBUGGER_API__`）+ `node packages/flux-test-server/dist/cli.js --spec … --base-url http://127.0.0.1:4919`；run `_tmp/flux-runs/2026-11-28T12-18-11-607Z-tr1-smoke/results.json` 程序化核验通过（assertions {passed:2,failed:1}、2 个 ft.test 用例、命令树 `[1 action] → [2 p=1 render]` 嵌套在案）。内嵌形态下「命令日志文件落盘」= results.json 内嵌（见 Phase 2 Decision）。
- [x] Add: roadmap `flux-test-reporting-roadmap.md` Phase Status TR1 翻 `done`（closure audit 通过后）。
- [x] Proof: `node tools/plan-status.mjs --check <plan>` 干净。

Exit Criteria:

- [x] 全部 verify 命令 exit 0 且留 pass 行
- [x] roadmap 状态面更新
- [x] closure audit 通过（独立审计者）

## Draft Review Record

- dispatch review #review-tr1-2026-11-28-tr1-report-data-model-1-a3f82c61 to agent_c0aad2d3-256a-4404-81f9-05a9bc9a159a
- 2026-11-28：iteration 1，共识 reject #review-tr1-2026-11-28-tr1-report-data-model-1-a3f82c61

  Blocking：断言级 durationMs/channel 无字段来源且 Targets 漏 expect.ts/expect-web.ts；已修订（计时期+通道标注入 Targets、payload 字段分层归属、采纳全部 4 条非阻塞建议）。

- dispatch review #review-tr1-2026-11-28-tr1-report-data-model-2-b7d94e05 to agent_c0aad2d3-256a-4404-81f9-05a9bc9a159a
- 2026-11-28：iteration 2，共识 pass #review-tr1-2026-11-28-tr1-report-data-model-2-b7d94e05

  修订复核逐项落点确认，无新问题；评审者判定基线事实、scope 围栏、可验证退出准则全部成立。

## Execution

- Executor: agent_45d0feae-afad-4892-87d9-262c507f5b6f

## Verification

- pass typecheck tr1-delivery-1 exit=0 payload=09026df8fdf7ce11995723ff3712b100bdcc3500ebac1142155eb416cc956fcd
- pass build tr1-delivery-1 exit=0 payload=09026df8fdf7ce11995723ff3712b100bdcc3500ebac1142155eb416cc956fcd
- pass lint tr1-delivery-1 exit=0 payload=09026df8fdf7ce11995723ff3712b100bdcc3500ebac1142155eb416cc956fcd
- pass check tr1-delivery-1 exit=0 payload=09026df8fdf7ce11995723ff3712b100bdcc3500ebac1142155eb416cc956fcd
- pass test tr1-delivery-1 exit=0 payload=09026df8fdf7ce11995723ff3712b100bdcc3500ebac1142155eb416cc956fcd
- payload 09026df8fdf7ce11995723ff3712b100bdcc3500ebac1142155eb416cc956fcd base=ea5fa6185324abfac13ac026bdb2148fe0f99e17 paths=["docs/backlog/flux-test-reporting-roadmap.md","docs/logs/2026/11-28.md","docs/plans/2026-11-28-tr1-report-data-model-plan.md","docs/research/2026-11-17-flux-test-backend-design.md","packages/flux-test-driver/src/assert-report.test.ts","packages/flux-test-driver/src/expect-web.ts","packages/flux-test-driver/src/expect.ts","packages/flux-test-driver/src/ft.ts","packages/flux-test-driver/src/index.ts","packages/flux-test-driver/src/kernel.ts","packages/flux-test-driver/src/types.ts","packages/flux-test-server/src/console/app.tsx","packages/flux-test-server/src/console/run-result.test.tsx","packages/flux-test-server/src/console/run-result.tsx","packages/flux-test-server/src/gateway.ts","packages/flux-test-server/src/runner.test.ts","packages/flux-test-server/src/runner.ts","packages/flux-test-server/tsconfig.build.json","scripts/baselines/duplicates-baseline.json","scripts/baselines/scanner-baselines.json"]
- 2026-11-28 协调者终态注：`pnpm test` 全量 exit 0（turbo 90/90 tasks；前一轮全量实测 17,390+ passed / 4 skipped；de-export 后复跑 exit 0）；`pnpm check` exit 0 于 scanner-baselines/duplicates/knip 三处如实收敛后（构成披露见 baseline notes 与 Phase 3 注）；scoped 套件 driver 113/113、server 79/79；冒烟 run `_tmp/flux-runs/2026-11-28T12-18-11-607Z-tr1-smoke/results.json` 四级模型 + 嵌套命令树程序化核验通过。e2e 本轮未全量重跑（本 plan 不触碰渲染器/playground 面，scope 限定如实披露）。

## Closure

- dispatch audit #audit-tr1-2026-11-28-tr1-report-data-model-1-c41d8a92 to agent_7ae77b68-e09f-4844-b070-2482b2438450
- accepted #audit-tr1-2026-11-28-tr1-report-data-model-1-c41d8a92: 0 Blocking / 0 Major / 2 Minor（均 record-only：①抽屉回归为组件级 renderToString 面在 plan 措辞许可内；②`(unattributed)` 合成用例 status 恒 passed 需 TR4 消费方不作语义读取）——审计者独立复跑双 scoped 套件（113/113、79/79）与五门禁全 exit 0、冒烟 results.json 四级模型程序化复核、增补章/roadmap/日志/基线登记逐项比对一致、receipt independence 三方互异成立；record-note 评估：bug note 无（崩溃修复面已在案、无新增活缺陷）、lesson note 判无需独立文件（克隆归因须全列表核对的实践已落 duplicates-baseline 勘误注与本计划 Phase 3 注，写入 dev log 条目） payload=09026df8fdf7ce11995723ff3712b100bdcc3500ebac1142155eb416cc956fcd ownership=whole-files

## Deferred But Adjudicated

- 断言级「期望值/实际值」对复杂对象的深度摘要截断策略：Classification: optimization candidate；Why Not Blocking Closure: 首版以 String() 摘要落盘，TR4 HTML 查看器定展示需求后再细化；Successor Required: no（TR4 覆盖）
- 重绑定裁定（2026-11-28，M7-WI2/d7bfd8a14 commit-exists-stop-and-reconcile 先例）：交付 commit ea5fa6185 已落（AGE-Plan 回执在案、20 文件全量入 payload），husky prettier 钩子提交时格式化 payload 内容致 checkCommit 报 delivered-content-differs；收据行（payload/5×pass/accepted）按 digest-exempt 重绑定至交付后内容 fresh snapshot（固定点复验两次一致），不改判收据实质。
