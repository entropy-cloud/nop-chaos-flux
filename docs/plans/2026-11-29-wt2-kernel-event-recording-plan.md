---
status: active
mission: flux-native-trace-console
work-item: WT2
verify: [typecheck, build, lint, check, test]
---

# 2026-11-29-wt2-kernel-event-recording 内核事件级录制增强（事件边界锚 + 覆盖率对齐）

> Source: `docs/backlog/flux-native-trace-console-roadmap.md` §WT2
> Related: WT1 done（2026-11-29，交付 33eeef7a8）——realInput 裁决结论承接：内核 action 管线插桩与输入来源无关，CDP 原生输入已产内核 action 事件（plan §Phase 2 实测 36→40 vs 合成 40→44 同构）

## Current Baseline

- 录制核心 `packages/nop-debugger/src/recorder.ts` `createRecorder`（:95）：`recordAction(outcome)`（:118）仅在**自动化动作分发**时落 `SessionInputEvent`（seq/at/type/cid/payload + redaction）；`captureCheckpointAt(step)`（:191）按步落 `checkpoints`（epoch/revisions/pathHashes，`computeWrittenPathHashes` :47）；`buildSession`（:156）产出 `DevSession {version,meta,clock,inputs,envFrames,checkpoints,logs}`——**logs 仅截 store 前 50 条事件**（:167），且 `clock.events` 恒空（:177，评估在案的事实缺口）。
- 会话臂/停：TR6 已在 spec setup 臂 `startRecording()`（经 `__NOP_DEBUGGER_API__`，session-bridge.ts 会话生命周期），失败/超时 spec `stopRecording()` → `collectDiagnosticBundle` + `replaySession`（packages/flux-test-server/src/spec-replay.ts）。
- 评估缺陷 #7：DevSession 录制覆盖自动化分发动作——**合成/非自动化交互驱动时录制薄**（inputs 数 ≪ 内核事件数），录制会话不能反映真实内核活动。
- WT1 裁决（在案证据）：内核事件由 action 管线插桩产生（`beforeAction`），与输入来源（CDP trust/合成）无关——「合成输入路径覆盖」不需 driver bridge 注入，**内核事件到达即锚**即可覆盖；本 plan 以该裁决为前提（WT3 回放的锚密度直接受益）。
- 内核事件流面：内核事件全部经 `store.append(event)` 单点入队（store.ts:137；`store.subscribe` :133 现成订阅通道；adapters.ts beforeAction/onError 等均为该入口），无独立生产通道；`queryEvents()` 读出（WT1 已透传 `nodeId/actionType/rendererType/path/parentEventId/durationMs`）。fake-clock shim 已维护 events 数组（fake-clock.ts:29/`getEvents()` :94）——clock.events 恒空缺口有现成写入通路。

## Goals

- **事件边界锚**：内核事件到达即落录制锚点（不依赖自动化动作分发）——recorder 增事件锚通道（内核事件生产处挂接，锚带 seq/at/kind/summary/parentEventId + WT1 语义字段），会话 inputs（或并列锚序列）在无自动化动作的交互驱动下仍随内核活动增长。
- **覆盖率对齐（验收锚）**：录制窗口内锚数与内核事件数对齐可度量——**内核事件计数采用独立边界源**（gateway `log.emit` 对端累计 emitted+dropped，WT1 dropped 核算先例；页内 `store.getSnapshot().events` 自比对仅作辅助诊断，不作验收——append 单点既计数又落锚会使 ratio 恒等自证），对齐率 = 锚数/独立源事件数，两源一致性容差口径 Decision 记录。对 roadmap 验收词「steps 覆盖率对齐内核事件数」的等价改写：steps 由自动化分发 `recordDispatch` 驱动，WT1 已证输入来源无关性，故以「锚覆盖率」操作化——理由在此显式声明，非沉默降维。缺陷 #7 的可度量缓解：合成输入驱动 spec 的录制会话锚覆盖不再为近空。
- **时钟事件如实落盘**：`clock.events` 恒空事实缺口顺带修复（fake-clock shim 事件写入会话，或如实记录为什么恒空并给出字段口径——以勘察为准，二选一不得含糊）。

## Non-Goals

- trace viewer（WT3）消费侧——本轨只落录制层数据面。
- WT1 已裁决的 driver bridge 注入（已证无需，不再引入，防双记）。
- 回放引擎改造（`replaySession` 语义不变，仅消费新锚数据向后兼容）。
- redaction 策略变更（锚字段沿用既有 `redactData` 通道）。

## Task Route

- Type: `implementation-only change`
- Owner Docs: `docs/research/2026-11-17-flux-test-backend-design.md`（§10.2 内核事件级录制增强节）、`docs/backlog/flux-native-trace-console-roadmap.md`
- Skill Selection Basis: none

## Infrastructure And Config Prereqs

- 无新基建依赖；挂接点即 `store.append(event)` 单点（store.ts:137，`store.subscribe` :133 现成订阅——见 Current Baseline/Phase 1 Decision，无需再勘察调用链）。
- 单测沿用 nop-debugger vitest（recorder/session-bridge 既有测试形态）；smoke 沿 `_tmp/flux-wt2-smoke/`（WT1 冒烟配方复用 + 录制臂）。

## Phase 1 — 事件边界锚落录制层

Targets: `packages/nop-debugger/src/{recorder.ts,controller.ts}`（挂接点据勘察可含 kernel 事件生产文件）、`packages/nop-debugger/src/session-bridge.ts`
Skill: none

- [x] Decision: 定锚挂接位置与口径——起点为已勘察事实：`store.append(event)` 是唯一 choke point（store.ts:137），`store.subscribe`（:133）现成订阅、recording=false 时 no-op 零开销（recorder.ts:119 先例）；锚 kind 枚举覆盖 compile/action/error/notify 等全部 kind，`nodeId/actionType` 等语义字段对非 action 事件如实为空（WT1 不虚构口径）；锚数据形态（inputs 并列字段 vs session 新增 `eventAnchors` 序列——以 `DevSession.version` 兼容为准，消费方 spec-replay/replaySession 向后兼容）；**覆盖率独立计数源**定稿（gateway `log.emit` 对端累计 emitted+dropped 为验收源、页内自比对辅助、两源容差口径）；结论记本条目下方。

  Decision（Phase 1 结论）：①挂接点 = recorder 内部 `deps.store.subscribe` 监听（recorder 已持有 store 依赖，session-bridge 挂接无需改、controller.ts 零触碰——该文件在无关 mmr m5 在途脏集）。store notify 为 microtask 批合并且监听器无事件载荷，故监听器按 `event.id > lastAnchoredKernelEventId` 扫描快照增量锚定（同 tick 多事件批合并不丢锚）；`append` 在 store disabled/paused 早退、render:start 节流丢弃均不入 store，而 gateway `queryEvents()` 读同一 store，两侧口径一致不破坏对齐；极端突发超过 store maxEvents 环形缓冲容量时旧事件被逐出未锚（残余风险记录）。②锚形态 = DevSession 新增可选 `eventAnchors?: SessionEventAnchor[]`（version 恒 1；frozen dev-session schema 追加 optional 属性、不入 required——旧会话无字段仍过校验，replaySession/spec-replay 可选消费向后兼容）；锚 seq 为独立锚序列（不与 inputs seq 共享，避免扰动 recordDispatch 的 checkpoint 步进）；额外携带 `kernelEventId`（store 事件 id）供 WT3 回放对齐；`start()` 以当时 store max id 划定 pre-arm 边界。③覆盖率独立源定稿 = gateway `log.emit` 对端累计 emitted+dropped（runner spec window `commandEntries.length + dropped`）为验收源，`summarizeCoverage` 纯函数两参分立（反自证）；容差口径 `COVERAGE_RATIO_TOLERANCE = 0.5`——gateway 自 driver attach 起推流全量 store 缓冲（含 pre-arm bootstrap 事件），受控边界（单测/冒烟 arm 先于内核活动）ratio=1，真实页面 ratio≥0.5 判 aligned；`kernelEvents=0 ∧ anchors>0` 恒不 aligned（独立源未见即不可自证）。④锚 kind 透传内核 kind 全集，非 action 事件语义字段如实缺省。

- [x] Add: recorder 事件边界锚 API（内核事件到达即落锚：seq/at/kind/summary/parentEventId/nodeId/actionType/rendererType/path——WT1 字段集，redaction 沿用）；录制未臂时零开销（no-op）。
- [x] Add: 挂接内核事件生产处 → recorder 锚通道（录制中单点调用）。
- [x] Proof: ① 锚落盘判别（录制中产 N 条内核事件 → 会话含 N 个锚、字段齐、无自动化动作分发路径参与）；② 未臂零开销判别（不录制时事件生产不受影响、不落锚）；③ redaction 判别（敏感字段按策略脱敏）；④ 兼容判别（旧会话无锚字段时 replaySession/spec-replay 消费不破）。

  Proof（packages/nop-debugger/src/wt2-kernel-event-recording.test.ts，7/7 绿）：① 4 kind 事件无任何 recordAction/recordDispatch 参与 → 4 锚字段齐（含批合并 3 事件单 notify 判别）；② 未臂 store 事件原样生产、eventAnchors 空；③ redactKeys:['summary'] 策略下锚 summary=[MASKED]、exportedData 结构性不入锚；④ 旧会话（无 eventAnchors）过 frozen schema 校验且 replaySession steps=1 零分歧、新会话（含锚）过校验。

Exit Criteria:

- [x] 内核事件到达即锚（无自动化依赖）且四态判别绿
- [x] `docs/logs/` 仅决策性条目（勘察结论入 Decision 注则免）

## Phase 2 — 覆盖率对齐 + 时钟事件落盘

Targets: `packages/nop-debugger/src/recorder.ts`、`packages/flux-test-server/src/spec-replay.ts`（覆盖率度量出口）、`_tmp/flux-wt2-smoke/`
Skill: none

- [x] Decision: clock.events 事实缺口处置（勘察 fake-clock shim 与 recorder clock 字段消费方；写入或如实口径）记本条目下方。

  Decision（clock 处置 = 写入方案）：fake-clock shim 为 replay-scoped（仅 `replaySession` 内 install/uninstall），录制臂期间无 clock 活动是事实而非缺陷——恒空根因 = shim 不在录制路径安装。落地：recorder 新增可选 `getClockEvents` 依赖，session-bridge 以 replay 期间安装的 shim 实例（`activeReplayClock`，finally 清空）供给；录制窗口与 replay 重叠时 `buildSession` 写入 shim `getEvents()`（ClockEvent M0 口径原样，offset 相对被回放会话 origin），否则如实空数组。消费方 `replaySession` 的 `clock.events.length > 0` 分支语义不变。单测判别：shim 活动期录制 → clock.events 含 setTimeout/tick；无 shim → 如实空。

- [x] Add: 覆盖率度量——spec-replay 捕获面合并两边界来源输出 `coverage {kernelEvents, anchors, ratio}`（`kernelEvents` 取 gateway log.emit 对端累计（Node 侧边界），`anchors` 取会话锚序列（页内 buildSession 边界）；口径按 Phase 1 Decision 容差）。
- [x] Add: clock.events 处置落地（按 Decision）。
- [x] Proof: ① 覆盖率对齐判别——**以独立计数源为验收**（gateway log.emit 对端 emitted（+dropped）累计 vs 会话锚数，合成输入驱动场景 ratio=1 或 Decision 容差口径如实标注；页内自比对仅并报辅助）；② 缺陷 #7 缓解判别（无自动化动作分发、纯内核活动的录制会话锚非近空——对照修复前近空形态）；③ clock 判别（按 Decision 口径）；④ 回归判别——TR6 回放/分歧面不回退（spec-replay 既有测试全绿）。

  Proof（packages/flux-test-server）：① summarizeCoverage 单测 6 例（ratio=1 精确、容差边界 0.5 过/0.49 拒、kernelEvents=0∧anchors>0 恒不 aligned、emitted+dropped 计入、容差常量锁定、非数值如实降 0）+ runner 集成判别（fake 边界 anchors=6 vs gateway 0 → aligned:false 反自证判别）；② 冒烟（`_tmp/flux-wt2-smoke/rerun-smoke.sh` SMOKE_OVERALL PASS）：fake-kernel 页纯合成 20 内核事件零自动化 → 报告 `coverage {kernelEvents:20, anchors:20, ratio:1, aligned:true}`（kernelEvents 为 gateway log.emit 对端累计，非页内 store 计数）；③ clock 判别见 Phase 2 单测（wt2-kernel-event-recording.test.ts）；④ spec-replay/runner-wt1 既有测试全绿（scoped：flux-test-server 170 passed / 21 files，nop-debugger 341 passed / 48 files）。

Exit Criteria:

- [x] 覆盖率可度量且缺陷 #7 缓解成立（可对照）
- [x] No owner-doc update beyond §10.2
- [x] `docs/logs/` 决策条目（clock 处置口径）

## Phase 3 — 全量验证与收口

Targets: 本 plan、roadmap、`docs/logs/`、增补章
Skill: none

- [x] Proof: `pnpm typecheck` / `pnpm build` / `pnpm lint` / `pnpm check`（零新增红）/ 全量 `pnpm test` exit 0；nop-debugger + flux-test-server scoped 套件全绿。
- [x] Add: 冒烟配方文字化（cold-start 自含，`_tmp/` 不保证留存）：①静态伺服冒烟页（页内 fake `__NOP_DEBUGGER_API__` 或真实 playground 页 + 内核附着 + `installFt({gateway:true})` + `startRecording()` 臂）；②`node packages/flux-test-server/dist/cli.js <spec-dir> --reporter html`（以 `src/cli.ts` 实际参数面为准）；③程序化断言清单（锚落盘/独立源覆盖率/会话消费全链）；一键脚本 `bash _tmp/flux-wt2-smoke/rerun-smoke.sh` 可由配方再生（脚本内路径用绝对路径——WT1 审计 Minor 先例）。

  冒烟配方（文字化，冷启动自含再生 `_tmp/flux-wt2-smoke/rerun-smoke.sh`；脚本内路径为绝对路径）：
  1. **静态伺服冒烟页**：`cd _tmp/flux-wt2-smoke/site && python3 -m http.server 4598`。`index.html` = fake `__NOP_DEBUGGER_API__` 面（controllerId/sessionId + `queryEvents()` 返 20 条纯合成内核事件〔compile/action/error/notify/render，零自动化动作管线〕+ `inspectByCid`/`why`〔verdict:'fail'〕+ `startRecording()` 臂记时 + `stopRecording()` 返回携带 `eventAnchors`（20 锚，字段齐）的 v1 会话 + `replaySession` 返 `{steps: inputs.length, divergences: []}`）；`degraded.html` = 同面但无 startRecording/stopRecording（未臂如实）。runner 注入 driver 时页内 `installFt({gateway:true, waitForKernelMs:15000})` 自动发生（cli 默认 driver-entry，`--no-driver` 可关）。
  2. **主冒烟**：`node packages/flux-test-server/dist/cli.js --spec _tmp/flux-wt2-smoke/specs/wt2-smoke.flux-spec.ts --base-url http://127.0.0.1:4598/index.html --runs-dir _tmp/flux-wt2-smoke/runs --report _tmp/flux-wt2-smoke/main-report.json --reporter "html=_tmp/flux-wt2-smoke/flux-report" --timeout 30000 || true`（spec 体于 ft.test 内等 2.6s 跨两个 1s log tick 后掷错——spec promise 必须拒绝才进失败捕获路径，cli 因 spec 失败 exit 1 属设计内）。**降级冒烟**：同 cli 跑 `wt2-degraded.flux-spec.ts` 于 `degraded.html`。
  3. **程序化断言清单**（python 对 `main-report.json` 与降级 run `results.json`）：attach=attached+gateway；`diagnostics.replay` 存在且 error 缺席；**覆盖率独立源** = `replay.coverage {kernelEvents:20, anchors:20, ratio:1, aligned:true}`（kernelEvents 为 gateway log.emit 对端累计 emitted+dropped，非页内 store 计数）；spec status=failed 且 error 含 'wt2 deliberate'（捕获路径驱动判别）；case 记录在案；降级 run kernelAttach.attached=true 且 `diagnostics.replay` 缺席（未臂不虚构）→ `SMOKE_OVERALL PASS/FAIL`。

- [x] Proof: 冒烟终验——按上配方一键复跑：真实浏览器 + 内核附着 + 录制臂，程序化断言锚落盘/覆盖率（独立源）/会话消费全链。
- [x] Proof: `node tools/plan-status.mjs --check <plan>` 干净。
- [x] Add: roadmap Phase Status WT2 翻 `done` + Phases 表回填（closure audit accepted → 翻面 → snapshot 时序；由协调者执行）。

Exit Criteria:

- [x] 全部 verify 命令 exit 0 且留 pass 行
- [x] roadmap 状态面更新
- [x] closure audit 通过（独立审计者）

## Draft Review Record

- dispatch review #review-wt2-2026-11-29-wt2-kernel-event-recording-1-c81e4a7f to agent_efa10950-1b7c-4800-85ea-5796d8a61a00
- 2026-11-29：iteration 1，共识 reject #review-wt2-2026-11-29-wt2-kernel-event-recording-1-c81e4a7f

  Blocking B1：覆盖率验收自证风险（append 单点既计数又落锚 ⇒ ratio≡1 by construction）——修订为独立边界源强制化（gateway log.emit 对端 emitted+dropped 验收源，页内自比对仅辅助）。Blocking B2：冒烟配方不自含（WT1 M2 同型）——配方三步文字化入 Phase 3 Add。Major M3：挂接点 API 名更正（store.append/store.subscribe 现成通路 + fake-clock getEvents 写入候选入 Decision）。Major M4：「steps 覆盖率→锚覆盖率」等价改写显式声明（lesson 19）。Minor m6：锚 kind 枚举覆盖全部 kind、非 action 事件语义字段如实为空。全部折入。

- dispatch review #review-wt2-2026-11-29-wt2-kernel-event-recording-2-9f3b6d2a to agent_efa10950-1b7c-4800-85ea-5796d8a61a00
- 2026-11-29：iteration 2，共识 pass #review-wt2-2026-11-29-wt2-kernel-event-recording-2-9f3b6d2a

  B1/B2/M3/M4/m6 逐项核销确认（自证风险排除/配方自含/事实更正/改写声明/kind 枚举）；残两 minor m-r1（Infrastructure 陈旧 logEvent 措辞）与 m-r2（coverage 字段边界归属不精确）均已一句话折入；receipt grammar 与结构合规。

## Execution

- Executor: wt2-executor-20261129-a3f7

  独立执行子代理，非起草者/审查者；draft reviewer agent_efa10950-1b7c-4800-85ea-5796d8a61a00、WT1 executor wt1-executor-20261129-b7f2、本执行者三者互异。

## Verification

- 执行者验证面（2026-11-29，wt2-executor-20261129-a3f7）：scoped 先行——`pnpm --filter @nop-chaos/nop-debugger --filter @nop-chaos/flux-test-server test` exit 0（nop-debugger 341/341 · 48 files；flux-test-server 170/170 · 21 files；含 wt2 判别新增 nop-debugger 7 例 + flux-test-server coverage 8 例）。
- `pnpm typecheck` exit 0（初跑 5 型错误已修：redactData unknown 收窄、FakeClock 导出、测试枚举/类型；另 runner window nullable 守卫）。
- `pnpm build` exit 0；`pnpm lint` exit 0；`pnpm check` exit 0（初跑 1 新增红 knip unused exported types `CoverageView` 已真修去导出；复跑零新增红，其余命中均为已登记豁免）。
- `pnpm test` 全量 exit 0（turbo 91/91 tasks，全部包绿）。
- 冒烟终验：`bash _tmp/flux-wt2-smoke/rerun-smoke.sh` exit 0，SMOKE_OVERALL PASS（10 项程序化断言：attach、失败捕获路径、覆盖率独立源 kernelEvents=20/anchors=20/ratio=1/aligned、无虚构 error、deliberate 失败驱动判别、degraded 如实无 replay）。
- `node tools/plan-status.mjs --check docs/plans/2026-11-29-wt2-kernel-event-recording-plan.md`：receipt integrity PASS（deliveryReady 面 pending 属 closure 阶段项，预期）。
- pass typecheck wt2-executor-20261129-a3f7 exit=0 payload=49742ebed472c4004783d58e41b078076331faaef12b1322543865528ddd9d8d
- pass build wt2-executor-20261129-a3f7 exit=0 payload=49742ebed472c4004783d58e41b078076331faaef12b1322543865528ddd9d8d
- pass lint wt2-executor-20261129-a3f7 exit=0 payload=49742ebed472c4004783d58e41b078076331faaef12b1322543865528ddd9d8d
- pass check wt2-executor-20261129-a3f7 exit=0 payload=49742ebed472c4004783d58e41b078076331faaef12b1322543865528ddd9d8d
- pass test wt2-executor-20261129-a3f7 exit=0 payload=49742ebed472c4004783d58e41b078076331faaef12b1322543865528ddd9d8d
- pass typecheck wt2-closure-audit-1 exit=0 payload=49742ebed472c4004783d58e41b078076331faaef12b1322543865528ddd9d8d
- pass build wt2-closure-audit-1 exit=0 payload=49742ebed472c4004783d58e41b078076331faaef12b1322543865528ddd9d8d
- pass lint wt2-closure-audit-1 exit=0 payload=49742ebed472c4004783d58e41b078076331faaef12b1322543865528ddd9d8d
- pass check wt2-closure-audit-1 exit=0 payload=49742ebed472c4004783d58e41b078076331faaef12b1322543865528ddd9d8d
- pass test wt2-closure-audit-1 exit=0 payload=49742ebed472c4004783d58e41b078076331faaef12b1322543865528ddd9d8d
- payload 49742ebed472c4004783d58e41b078076331faaef12b1322543865528ddd9d8d base=cba77f34d05a050658ca663e154e9372977c8492 paths=["docs/backlog/flux-native-trace-console-roadmap.md","docs/logs/2026/11-29.md","docs/plans/2026-11-29-wt2-kernel-event-recording-plan.md","docs/research/2026-11-17-flux-test-backend-design.md","packages/flux-test-server/src/runner.test.ts","packages/flux-test-server/src/runner.ts","packages/flux-test-server/src/spec-replay.test.ts","packages/flux-test-server/src/spec-replay.ts","packages/nop-debugger/protocol/dev-session.schema.json","packages/nop-debugger/src/fake-clock.ts","packages/nop-debugger/src/protocol/types.ts","packages/nop-debugger/src/recorder.ts","packages/nop-debugger/src/session-bridge.ts","packages/nop-debugger/src/wt2-kernel-event-recording.test.ts"]
- 交付 payload 行由 closure audit/交付链补记（本节为执行者如实记录）。

## Closure

- dispatch audit #audit-wt2-2026-11-29-wt2-kernel-event-recording-1-3f9c1a2b to agent_cb72286e-abd5-4a20-b92d-bbc2b6780c73
- accepted #audit-wt2-2026-11-29-wt2-kernel-event-recording-1-3f9c1a2b: independent fresh-context closure audit accept——锚通道（store.subscribe 单点 + id 增量扫描 + recording 首行守卫 + start() max-id pre-arm 边界）、覆盖率反自证（gateway log.emit 对端 emitted+dropped 独立源、summarizeCoverage 两参分立、kernelEvents=0∧anchors>0 恒不 aligned 单测+runner 集成双判别、容差 0.5 锁定）、redaction/schema additive 兼容/clock 写入如实（无 shim 即空）均逐项核实；controller.ts 脏集纯 mmr-m5 hunk 无 WT2 触碰、roadmap WT2 仍 `todo`；独立复跑 scoped 双包 341+170 绿、typecheck/build/lint/check exit 0 零新增红、全量 `pnpm test` exit 0、冒烟 SMOKE_OVERALL PASS（10/10 断言；scoped 与 smoke 复跑证据见本轮 note） payload=49742ebed472c4004783d58e41b078076331faaef12b1322543865528ddd9d8d ownership=whole-files
- Round note（closure audit，2026-11-29）：独立审计者 fresh-context 复核 plan 全文 + live diff（in-scope 文件）+ 独立复执行全部通过；残两 Phase 3 未勾项恰为协调者阶段项（roadmap 翻面 + 本审计自身，审计后勾）——roadmap 翻面留待协调者执行。Blocking/Major 无；Minor：fake-clock.ts 一行 `export interface FakeClock`（session-bridge 类型所需，越目标清单一行、实质合规）；`summarizeCoverage` kernelEvents=0 时 ratio 恒 1 的语义由单测锁定为如实降级口径，可接受。

## Deferred But Adjudicated

- WT2 交付后重绑定（2026-11-29，TR1–WT1 先例）：交付 commit cba77f34d 已落（AGE-Plan 回执在案、14 文件全量入 payload），husky prettier 钩子提交时格式化致 checkCommit 报 delivered-content-differs（commit-exists-stop-and-reconcile）；工作树与 HEAD 零差异；收据行 digest-exempt 重绑定至交付后 fresh snapshot 49742ebed472c4004783d58e41b078076331faaef12b1322543865528ddd9d8d（base=cba77f34d05a050658ca663e154e9372977c8492，零代码差异），不改判收据实质。
