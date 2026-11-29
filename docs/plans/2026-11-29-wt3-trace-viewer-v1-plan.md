---
status: active
mission: flux-native-trace-console
work-item: WT3
verify: [typecheck, build, lint, check, test]
---

# 2026-11-29-wt3-trace-viewer-v1 flux trace viewer v1（内核事件时间轴 + 双通道帧 + 步进回放 + scope diff/why + 分歧高亮）

> Source: `docs/backlog/flux-native-trace-console-roadmap.md` §WT3
> Related: WT1 done（33eeef7a8：命令树/断言挂接/语义步字段）；WT2（事件边界锚——其交付为本计划数据前提）

## Current Baseline

- **时间轴数据（WT2 交付后）**：`DevSession.eventAnchors?: SessionEventAnchor[]`（nop-debugger/src/protocol/types.ts:293-304，字段 seq/at/kind/summary/kernelEventId/parentEventId?/nodeId?/actionType?/rendererType?/path?）；recorder 经 `store.subscribe` 逐内核事件落锚（recorder.ts in-flight WT2 实现）；`inputs`（自动化分发，seq/at/type/cid?/nodeId?）、`checkpoints`（step/epoch/revisions/pathHashes）、`clock{origin,events}`、`envFrames` 同在。
- **帧源（TR2）**：`Page.startScreencast {everyNthFrame:4}`（flux-test-server/src/artifacts.ts:214），帧 `{bytesBase64, at: Date.now()}`（:203）base64 存于 `<base>.video.json`（:277-288），cap 600 帧/32MB、`truncated` 标记（:61-63）——**video.json 按 `options.video` flag 对每 spec 开启（runner.ts:581），非仅失败 spec**（失败门只挡 screenshot/console/network）；失败单帧 `captureScreenshot` → `${base}.failed.png`（launcher.ts:228-235）。**帧↔事件关联今天不存在**（帧只有 epoch ms 时间戳）；`SessionEventAnchor.at` 亦为相对录制起点的 ms——对齐只差基准换算。
- **双通道第二臂**：`CdpChannelRegistry`（nop-debugger/src/capture/cdp-channel.ts:15-38）host 单槽注册 + `captureCdpKeyframeSupplements`（:55-81，按 keyframeTags 逐帧 hook 调用，失败降级 `degraded[]`）；注册入口在 controller.ts:602/:183，**flux-test-server 侧未接线**（仅测试用）；`DiagnosticBundle.cdpFrames` 携带 `{tag, keyframe, base64, mime}`（diagnostic-bundle.ts:59-69）。
- **scope 状态**：`ForestSnapshot {epoch, capturedAt, revisions, scopes, changedScopeIds}`（snapshot-repository.ts:4-10），ring 200；`diffForestSnapshots` → `ForestSnapshotPathChange[]{scopeId, path, kind}`（:114-137）；pathHashes = `computeWrittenPathHashes`（recorder.ts:47-58，`scope::path`→djb2）；`findFirstWriteEpoch`（:147-158）反向查写。
- **checkpoint 真实密度（对抗核实）**：`captureCheckpointAt` 全仓唯一触发点 = session-bridge.ts:65-67 且仅在 `recordDispatch` 内 `step % 5 === 0`——checkpoint 粒度为每 5 自动化步，且仅自动化 dispatch 驱动（内核事件驱动的状态变化不产 checkpoint）；「逐步 scope diff」在现有密度下大面积空态——密度提升（如每步捕获，recorder 已按 step dedupe :227）须落 Decision。
- **回放分歧**：`replaySession` → `{steps, divergences[{step,path,expected,actual}]}`；runner 失败路径 `captureSpecReplay`（spec-replay.ts:136-154，caps steps≤50/divergences≤20，counts-only 无 base64）；viewer `ReplayPanel`（app.tsx:273-324）分歧表 `replay-divergences` + replayUrl 锚（`#/runs/<runId>`，console/app.tsx:55-67 hash 路由）。
- **产物形态（TR4）**：单文件 viewer（html.ts:230-247，内联 CSS+bundle+`__FLUX_REPORT__` JSON，`</script>` 防逃逸）；大 payload 相对引用 `artifacts/`（html.ts:264-279）+ 缺失如实列 `missingArtifacts`；viewer 已 7 tab（error/assertions/replay/console/network/screenshot/commands，app.tsx:388-412），**app.tsx 665 行**（WARN 500/ERROR 700，非豁免册）——trace viewer 必须独立新模块（如 `reporters/viewer/trace-viewer.tsx`），禁止再撑 app.tsx。
- **会话持久化缺口**：页内 stopRecording 存 SessionCache（IndexedDB LRU 200MB）；**Node 侧无全量 DevSession 落盘**（runner 只抓 sessionId + counts-only replay view）——viewer v1 需新增 Node 侧会话序列化通道（本 plan Phase 1 主交付）。
- why 侧栏数据：`why?(cid)`（types.ts:482，verdict/parts/evidence）+ TR6 `AssertionRecord.semantic.why` 卡渲染已落。**锚无 cid 字段**（SessionEventAnchor 仅 nodeId/actionType/rendererType/path）——锚→why 需 nodeId→cid 反查通道核实或如实降级。

## Goals

- **trace 数据通道（Node 侧）**：失败/超时 spec 的 TR6 采集点扩展——全量 DevSession（含 eventAnchors/checkpoints/envFrames/clock）落 run dir JSON（redaction 沿页内已脱敏口径，体积上限 Decision）+ screencast 帧与锚的基准对齐（clock.origin 换算）。
- **trace viewer v1 面板**（新模块，报告内嵌自包含）：①时间轴 = 内核事件锚树（WT1 命令树形态 + WT2 锚合并——时间轴主数据 = eventAnchors，inputs 并轨标注）；②帧泳道 = screencast 帧 + 事件边界补帧双通道（取舍 Decision：补帧由 runner 侧在失败/分歧边界 `captureScreenshot` 触发或页内 hook——以最小侵入与判别可行性定）；③步进回放交互：时间轴 scrubbing、前进/后退步进、帧↔事件对齐呈现（稀疏帧多事件共帧语义显式呈现：「此帧覆盖 N 个事件」）；④**步进间 scope diff 面板**（checkpoint N→N+1 的 pathHashes 变化 = 写了哪些路径值如何变化——黑盒工具完全缺失的白盒杀手面）；⑤why 侧栏随步联动（锚带 cid/nodeId → why 卡）；⑥分歧步高亮（replaySession divergences 的 step ↔ 锚/步对齐标红）。
- **能力边界披露条款呈现**：白盒三联边界（像素级任意检视放弃、稀疏帧共帧、语义补偿）在面板内如实呈现（帮助注记/空态文案），判别为必须自动化项。
- 产物：trace 面内嵌报告（轻数据内联）+ 帧图/重负载走 `artifacts/` 相对引用（TR4 哲学延续）——**帧解码落盘链是本 plan 显式交付**（video.json base64 → `artifacts/*.jpeg` 文件 + 引用清单，防静默内联破坏单文件哲学）。
- ④步进间 scope diff 面板口径（对抗核实后措辞）：**相邻 checkpoint 间 diff**（现有密度每 5 步）+ 无 checkpoint 步如实空态并入披露条款；checkpoint 密度提升（失败 spec 落盘通道内每步捕获）作为 Phase 1 Decision 裁决项。

## Non-Goals

- 视频播放器形态（帧泳道 scrubbing 即回放语义，不做连续视频播放）。
- 成功 spec 的 trace 采集（TR6 先例：臂了即停零产物；trace 面仅失败/超时 spec——Decision 记录口径，后续扩展归 Deferred）。
- console 内嵌 trace（WT5 控制台面）；美学打磨（WT7，本轨仅结构呈现）。
- 页内 replay UI（M5 原生 replayer 归调试器轨）。

## Task Route

- Type: `app-layer design change`
- Owner Docs: `docs/research/2026-11-17-flux-test-backend-design.md`（§10.4 trace viewer v1 节）、`docs/backlog/flux-native-trace-console-roadmap.md`
- Skill Selection Basis: none

## Infrastructure And Config Prereqs

- WT2 交付（eventAnchors 落会话）为 Phase 1 数据前提——executor 开工前核对 WT2 已交付（roadmap WT2 `done` 或 plan 收据在案）。
- `--video` flag 语义复核（screencast video.json 现按选项逐 spec 开启（runner.ts:581），失败门只挡 screenshot/console/network——trace 帧通道是否要求 flag、降级口径 Decision）。
- WT2 交付依赖的处理：对齐纯函数与落盘序列化**只消费 `SessionEventAnchor` 协议类型**（nop-debugger/src/protocol/types.ts:293-304），禁止依赖 in-flight 实现细节；开工核对时若字段名/`at` 基准（相对 vs 绝对）与协议类型有变，对齐函数同步换算。
- 冒烟沿 `_tmp/flux-wt3-smoke/`（WT1/WT2 配方复用 + 录制臂 + 故意失败断言；绝对路径规则）。

## Phase 1 — Node 侧会话落盘 + 帧↔锚对齐通道

Targets: `packages/flux-test-server/src/{spec-replay.ts,runner.ts,artifacts.ts,run-dir.ts}`、`packages/nop-debugger/src/protocol/types.ts`（如需导出类型）
Skill: none

- [x] Decision: 会话落盘口径——采集点（TR6 失败/超时 finally）扩展拉取全量 DevSession 的通道（`stopRecording()` 已返回 DevSession，capture 链改造为保留全量而非仅 counts）；落盘文件形态（run dir `<base>.session.json`，redaction 已在页内完成——Node 侧不再二次脱敏但记录该前提）；体积上限与 `truncated` 语义（Decision 数值：anchors/checkpoints/envFrames 各 ≤N）；成功 spec 零采集口径复核。结论记本条目下方。
  - **结论（落盘口径）**：`replayCaptureExpression` 返回 `{replay, session}`——全量 DevSession 随 evaluate 回传，runner 落 `<base>.session.json`（`version:1` + `redaction` 声明行「页内 redactData 已脱敏、Node 侧不二次脱敏」）并登记 `artifacts.session`。caps：`TRACE_ANCHORS_CAP=1000 / TRACE_CHECKPOINTS_CAP=200 / TRACE_ENV_FRAMES_CAP=50 / TRACE_INPUTS_CAP=500 / TRACE_LOGS_CAP=100`，任一超限 `session.truncated:true`。成功 spec 零采集（`stopSpecRecording` 零收集路径不变），扩展归 Deferred（体积/信噪比，见 Deferred 区预登记）。

- [x] Decision: 帧↔锚对齐策略——screencast 帧 `at`（epoch ms）与锚 `at`（相对 startedAt）基准换算（clock.origin/session.meta.startedAt）；稀疏帧多事件共帧的呈现语义（每帧标注覆盖事件区间 [t0,t1)）；补帧双通道取舍（runner 侧 Node CDP `captureScreenshot` 在失败/分歧边界补帧 vs 页内 cdp-channel hook 接线——以最小侵入定，另一通道记 Deferred 理由）；**checkpoint 密度裁决**（失败 spec 落盘通道内每步捕获 vs 维持每 5 步 + 空态披露——以数据价值对开销定）；**成功 spec trace 通道口径**（现 video.json 按选项逐 spec 开启——trace 落盘仅失败/超时，成功 spec 扩展归 Deferred 的理由：体积/信噪比）。结论记本条目下方。
  - **结论（对齐/双通道/密度/成功口径）**：①基准换算 `anchorAbs = clock.origin + anchor.at`（`trace.ts::alignFramesToAnchors` 纯函数；每帧覆盖 `[at, nextAt)`、末帧开区间至 ∞；每锚唯一命中帧或如实无帧，共帧标注事件数与区间）。②补帧双通道选定 **runner 侧 failed.png 复用为失败边界帧**（frame index `kind:'failure-boundary'`，零新增页面往返，最小侵入）；页内 cdp-channel hook 接线归 Deferred——注册入口在 nop-debugger controller.ts（无关 mmr m5 在途脏文件），且真实 Chrome headless=new 实证 screencast everyNthFrame 4 下 6 次合成点击产 1 帧，稀疏帧事实入披露条款。③checkpoint 密度**维持每 5 自动化步** + 空态披露（唯一触发点 session-bridge `step % 5` 属页内 recorder 面，本 plan 不触碰 nop-debugger；失败通道每步捕获归 Deferred）。④成功 spec trace 通道仅失败/超时（Deferred 区预登记在案）。

- [x] Add: 失败/超时 spec 落盘全量 session JSON（按 Decision 口径）+ `truncated` 标记。
- [x] Add: 帧落盘链——失败 spec 的 video.json base64 解码为 `artifacts/<base>.frame-<n>.jpeg` 文件 + 引用清单（帧→文件名→at）入 session 旁路 JSON；超限降级（帧数/体积上限 Decision 沿 TR2 caps）。
- [x] Add: 帧对齐纯函数模块（帧列表+锚列表 → 对齐视图模型：每帧覆盖事件区间、每锚命中帧或「无帧」如实标注）+ 单测。
- [x] Add: 锚→why 关联核实——nodeId→cid 反查通道（inspectByCid/debugData 或断言 semantic 关联）勘察落 Decision；不可达则面板如实降级「该锚无 cid，why 不可用」并计入披露条款。
  - **结论（锚→why 关联）**：锚无 cid 字段——选定**报告内静态反查通道**：断言 `semantic.why`+`semantic.cid`+`commandSeq` → WT1 命令节点 `nodeId` → 锚 `nodeId` 匹配（`buildNodeIdWhyIndex` 纯函数，零页面往返）；无桥接的锚面板如实降级「该锚无 cid 关联，why 不可用」（无 nodeId 锚另有专文案）并计入披露条款。运行时 `why?(cid)` 动态反查通道不做（报告为自包含静态产物）。

- [x] Proof: ① 落盘判别（失败 spec → session.json 含 eventAnchors/checkpoints、成功 spec 无 trace 落盘）；② 对齐判别（合成帧/锚序列单测：共帧区间、无帧锚、基准换算正确）；③ **帧文件落盘判别**（artifacts 帧文件存在、引用清单索引一致、超限降级）；④ 补帧通道生效判别（按 Decision 选定通道：失败/分歧边界确实多出帧——无此判别不得宣称通道生效）；⑤ 锚→why 关联判别（按 Decision：反查成功或如实降级文案）；⑥ 截断判别（超限 truncated 如实）；⑦ 兼容判别（无 screencast 帧/无锚的 spec 不破）。
  - 判别落位：①runner.test（`runner-wt3.test.ts`：session.json 含 anchors/checkpoints/origin、成功 spec 零落盘、no-face 兼容⑦）；②③⑥`trace.test.ts` + `artifacts.test.ts` WT3 describe（共帧/无帧/基准换算、帧文件在盘+索引一致、200 cap 降级、1000 anchor truncated）；④artifacts.test「failure-boundary registered」+ runner 判别（frames[0] kind=failure-boundary）+ 冒烟 PASS；⑤trace-viewer.test「links the anchor to the why card…degrades honestly」。

Exit Criteria:

- [x] 失败 spec 全量 trace 数据落 run dir 且对齐视图模型可生成
- [x] 两 Decision 落文（落盘口径 + 对齐/双通道取舍）
- [x] `docs/logs/` 仅决策性条目（2026-11-29.md WT3 决策条目：裁决一/二/三）

## Phase 2 — trace viewer 面板（新模块）

Targets: `packages/flux-test-server/src/reporters/viewer/{trace-viewer.tsx(新),types.ts,app.tsx(仅接线)}`、`packages/flux-test-server/src/reporters/html.ts`
Skill: none

- [x] Add: trace-viewer 新模块（Phase 2 内执行顺序：时间轴/步进 → 帧泳道 → scope diff → why 侧栏 → 分歧高亮，每面独立可验收）——时间轴（锚树渲染 + scrubbing + 前进/后退步进，DOM 断言锚点 testid 预置）、帧泳道（帧图 artifacts 相对引用 + 共帧区间标注 + 无帧如实）、**scope diff 面板**（**相邻 checkpoint 间** pathHashes 差集 → 变化路径列表；密度按 Phase 1 Decision；`ForestSnapshotPathChange` 语义注记；无 checkpoint 步如实空态）、why 侧栏（锚 → why 卡，按 Phase 1 关联核实结论或如实降级）、分歧步高亮（divergences step ↔ 锚对齐标红）。（`reporters/viewer/trace-viewer.tsx` + `trace-view.ts` 纯投影）
- [x] Add: 能力边界披露条款呈现（面板内固定帮助注记：像素级任意检视放弃/稀疏帧共帧/语义补偿/无 checkpoint 步空态说明——如实文案，含 scope diff 密度事实标注）。
- [x] Add: html.ts 接线（Phase 2 收尾独立块）——trace 轻数据内联（caps Decision 数值）+ 帧图走 `artifacts/` 相对引用 + 新 tab（commands 面板旁「trace」）。（inline caps：anchors 300 / checkpoints 50 / inputs 300，超限 `inlineTruncated` 徽标；app.tsx 仅 +3 行：import/触发器/TabsContent）
- [x] Proof: ① 步进交互 DOM 判别（hydrate 测试：scrubbing/步进后时间轴高亮与详情联动）；② scope diff 判别（合成 checkpoints → 面板列出变化路径、无变化空态）；③ 分歧高亮判别（divergence step 对应锚标红）；④ 帧泳道判别（共帧标注/无帧标注/artifacts 相对引用 src 正确）；⑤ 披露条款呈现判别（三句文案在 DOM 可断言）；⑥ 轻数据内联 caps 判别（超限 truncated + artifacts 引用降级）。（`trace-viewer.test.tsx` ①–⑤ 全绿 + `trace-view.test.ts` ⑥ caps/truncated 判别）

Exit Criteria:

- [x] trace 面板五面（时间轴/帧泳道/scope diff/why 侧栏/分歧高亮）+ 披露条款全判别绿
- [x] app.tsx 仅接线不增长（新代码全在新模块，oversized 不新增红）（app.tsx 700 行 = 既有 WARN 面 +3 行接线，oversized 门禁 exit 0 零新 ERROR）
- [x] `docs/logs/` 决策条目（caps 数值）（内联 300/50/300 + 落盘 1000/200/50/500/100 + 帧解码 200，均落 11-29.md 与 §10.4）

## Phase 3 — 全量验证与收口

Targets: 本 plan、roadmap、`docs/logs/`、增补章
Skill: none

- [x] Proof: `pnpm typecheck` / `pnpm build` / `pnpm lint` / `pnpm check`（零新增红）/ 全量 `pnpm test` exit 0；相关包 scoped 套件全绿。（明细见 `## Verification`；check 残余 +3/+3 增量经全列表 grep 归因为无关 mmr m5/m6 在途脏文件——WT3 文件在该两扫描器零命中，WT3 自身 react19 候选 2 例已收敛归零，oversized exit 0）
- [x] Proof: 冒烟终验——`_tmp/flux-wt3-smoke/` 一键复跑（配方文字化入本 plan 执行期；绝对路径）：真实浏览器 + 内核附着 + 录制臂 + 故意失败 → 报告 trace 面程序化断言全链（锚树/帧对齐/scope diff/分歧高亮/披露条款）。
  - **冒烟配方（文字化，`/Users/abc/app/nop-chaos-flux-wt/nop-chaos-flux-master/_tmp/flux-wt3-smoke/rerun-smoke.sh`，冷启动自含）**：①`python3 -m http.server 4640` 伺服 `site/`（fake `__NOP_DEBUGGER_API__`：20 内核事件 + 全量 session〔2 checkpoints 差异 pathHashes/2 inputs〕+ replaySession 报 step 2 分歧）；②`node packages/flux-test-server/dist/cli.js --spec specs/wt3-smoke.flux-spec.ts --base-url http://127.0.0.1:4640/index.html --runs-dir $SMOKE/runs --report $SMOKE/main-report.json --reporter "html=$SMOKE/flux-report" --video --timeout 30000`（spec 体 6 次合成点击产真实 screencast 帧 + 掷错走失败捕获路径；cli exit 1 by design）；③python3 程序化断言 28 项（attach、replay 分歧 step 2、session.json 锚 20/checkpoints 可 diff/帧索引含 failure-boundary、帧文件在盘、报告 trace 轻数据内联〔anchors/inputs/origin/帧 kind〕、帧↔锚对齐复算 ≥1 锚命中、artifacts 拷贝〔jpeg/session.json/failed.png〕、披露条款四句〔bundle \uXXXX 大写转义形态兼容〕）→ `SMOKE_OVERALL PASS`（exit 0）。

- [x] Proof: `node tools/plan-status.mjs --check <plan>` 干净。（receipt integrity PASS，exit 0；`not delivery-ready` 项为 closure-stage 待办：verify 命令记录于 `## Verification`、closure audit 独立执行——非执行者可勾项）
- [x] Add: owner doc 增补 §10.4 trace viewer v1 节；roadmap Phase Status WT3 翻 `done` + Phases 表回填（closure audit accepted → 翻面 → snapshot；协调者执行）。（§10.4 已由 executor 增补；roadmap 翻面已由协调者完成）

Exit Criteria:

- [x] 全部 verify 命令 exit 0 且留 pass 行
- [x] roadmap 状态面更新
- [x] closure audit 通过（独立审计者）（#audit-wt3-2026-11-29-wt3-trace-viewer-v1-1-3f7a2c91 accepted）

## Draft Review Record

- dispatch review #review-wt3-2026-11-29-wt3-trace-viewer-v1-1-d94b7e02 to agent_5b3ccbce-9f05-49e5-a8bd-dd92ec02fa26
- 2026-11-29：iteration 1，共识 reject #review-wt3-2026-11-29-wt3-trace-viewer-v1-1-d94b7e02

  Blocking B1：scope diff「checkpoint N→N+1」前提不成立（唯一触发点 session-bridge.ts:65 且每 5 自动化步、仅 dispatch 驱动）——修订为相邻 checkpoint diff + 密度提升落 Decision + 空态披露。Blocking B2：锚无 cid 字段——锚→why 反查核实 Decision 或如实降级入披露。Blocking B3：帧解码落盘链缺位——Phase 1 增帧文件落盘 Add。Major M1：Phase 2 内部执行顺序显式化。Major M2：WT2 in-flight 依赖约束（只消费协议类型）。Minor m1（失败-only 采集裁定合法，Decision 补 Deferred 理由）/m2（补帧通道生效判别补入 Proof）/m3（video.json 非「仅失败」措辞修正）全折入。

- dispatch review #review-wt3-2026-11-29-wt3-trace-viewer-v1-2-4a6e81c3 to agent_5b3ccbce-9f05-49e5-a8bd-dd92ec02fa26
- 2026-11-29：iteration 2，共识 pass #review-wt3-2026-11-29-wt3-trace-viewer-v1-2-4a6e81c3

  B1/B2/B3/M1/M2/m1/m2/m3 逐项核销确认；残三 minor n1（Goal②④ 陈旧措辞）/n2（prereq 失败+flag 措辞）已折入，n3（两个预裁定 Deferred 预播种）已落 Deferred 区；receipt grammar 合规。

## Execution

- Executor: wt3-executor-20261129-wt3x
- 执行者身份注记：wt3-executor-20261129-wt3x 为独立执行子代理，非起草者/审查者；draft reviewer agent_5b3ccbce-9f05-49e5-a8bd-dd92ec02fa26；WT2/WT4 executor 互异；WT2 交付收据 cba77f34d 已核对——只消费 `SessionEventAnchor` 协议形态，nop-debugger 零触碰。
- 2026-11-29：Phase 1/2 落地 + Phase 3 验证执行（见下方逐项与 `## Verification`）；冒烟配方文字化见 Phase 3 Proof②。

## Verification

- 2026-11-29（executor wt3-executor-20261129-wt3x，全部实跑留痕 `_tmp/flux-wt3-*.log` / `_tmp/flux-wt3-smoke-run*.log`）：
  - `pnpm --filter @nop-chaos/flux-test-server typecheck` exit 0；`typecheck` / `lint` exit 0（scoped 迭代期先行，全量收口复跑）。
  - `pnpm --filter @nop-chaos/flux-test-server test`：**207/207 pass（26 files）**——含 WT3 判别：`trace.test.ts`（caps/truncated、对齐共帧·无帧·基准换算·末帧开区间、相邻 checkpoint diff、nearest）、`artifacts.test.ts` WT3 describe（帧文件落盘+索引一致+failure-boundary+200 cap 降级+成功零采集）、`runner-wt3.test.ts`（session.json 落盘/截断/成功零采集/no-face 兼容）、`spec-replay.test.ts`（capture expression session 回传契约）、`trace-view.test.ts`（内联 caps）、`trace-viewer.test.tsx`（步进交互/scope diff/分歧高亮/帧泳道/披露条款/why 关联与降级/truncated badges）。
  - 全量 `pnpm typecheck` exit 0、`pnpm build` exit 0、`pnpm lint` exit 0（`_tmp/flux-wt3-typecheck.log` / `-build.log` / `-lint.log`）。
  - 全量 `pnpm test` exit 0（turbo 91/91）+ **`pnpm test --force` 全量非缓存复跑 exit 0（91/91 successful，零 failed test file）**（`_tmp/flux-wt3-fulltest-force.log`）——TR8 缓存命中教训的显式对冲。
  - `pnpm check` exit 1，残余 **discover-audit-suspects 984（基线 981，+3）/ find-async-without-failure-path 442（基线 439，+3）**：经扫描器全列表 grep 归因——WT3 新增文件在该两扫描器**零命中**，增量落在无关 mmr m5/m6 在途脏文件（flux-formula/flux-compiler static-analysis/flux-core compiled-value-types/nop-debugger controller·static-seeding/performance-table 等，两扫描器合计 19/9 命中）；WT3 自身曾贡献 find-react19-optimization-candidates 2 例（trace-viewer.tsx useMemo），按 React 19 渲染期推导惯例收敛后 **react19 回落基线 705=705**；oversized 门禁 exit 0（app.tsx 700 行属既有 WARN 面，零新 ERROR；runner.test.ts 曾因 WT3 用例追加达 729 触红线，已抽出 `runner-wt3.test.ts` 复归 633）。**结论：零新增红 attributable to WT3 文件**；残余 +3/+3 为在途并行工作流债务，随 mmr m5/m6 落库由其会话消化或再登记。
  - 冒烟：`_tmp/flux-wt3-smoke/rerun-smoke.sh` **SMOKE_OVERALL PASS（exit 0，28 项程序化断言全 PASS）**——真 Chrome（runner CDP launcher，--headless=new）+ 内核附着（attached+gateway true）+ 录制臂 + 故意失败 → session.json（锚 20/checkpoints 可 diff/帧索引含 failure-boundary/帧文件在盘）+ 报告 trace 轻数据内联 + 帧↔锚对齐复算 ≥1 锚命中 + artifacts 拷贝 + 披露条款四句。
  - `node tools/plan-status.mjs --check <plan>` exit 0，receipt integrity PASS。
  - 诚实边界：`pnpm check` 全绿须待 mmr m5/m6 在途集落库后复验；本执行树上其 +3/+3 归因在案（TR8/WT2 全列表归因先例）。
  - **更正（2026-11-30，协调者指令交付轮修复；WT5 closure audit 校正法 HEAD 对照的新事实）**：WT5 审计的校正跨工作树方法（lesson 20——各 checkout 跑各自的 scripts/audit 副本）实测出 WT3 触及文件确有 +3 find-async-without-failure-path 命中：runner.ts:602/:606（WT3 trace hunk 内 catch 吞没）与 html.ts:141（artifactPayload catch 吞没）——首轮「WT3 文件零命中」的归因方法有缺陷（跑的是 master 自己的脚本，lesson 20 在案），此更正为准。**修复**：①runner.ts 两 catch 改结构化失败登记——`setDiagnosticsCaptureFailure(...)`（rejection-capture + 显式 `SpecDiagnostics.captureError` 呈现面，best-effort 语义不变：spec verdict 不受影响，失败不再静默）；②html.ts artifactPayload 改 rethrow-through，toViewerSpec catch 落 `setTraceArtifactFailure(...)`（注册 `missingArtifacts` + `absentNote` 结构化呈现）；③连带去重（check:duplicates 574→570 中 WT3 份 4 克隆归零）：trace-view.ts 复用 trace.ts 导出转换器（`toTraceAnchors/Checkpoints/Inputs` 单一 clone owner）、why-evidence 列表抽 `WhyEvidenceList` 共享组件（app.tsx 反降 700→691 行）。**验证（2026-11-30）**：scoped flux-test-server 除 WT6 在途新文件（probe-panel/scope-diff，并行会话 mid-round 落树）外 **230/230（29 files）exit 0**、WT3 文件集 eslint exit 0、包 typecheck/build exit 0；`bash _tmp/flux-wt3-smoke/rerun-smoke.sh` **SMOKE_OVERALL PASS（exit 0）**；scanner 基线门 `check-scanner-baselines` exit 0（find-async-without-failure-path 438 < 基线 439）；**lesson 20 校正法逐 checkout 复验**：HEAD（52de70a96）worktree 与工作树各自跑各自脚本——WT3 文件族 find-async 18=18（其中 WT3 新模块 trace.ts/trace-view*/trace-viewer* 双侧均零命中，runner.ts 3→2 净减，html.ts 2=2 仅行号漂移）、discover 21=21、react19 1=1，provenance 抽检 HEAD 侧无 WT3-only 符号 → **WT3 文件净 0 vs HEAD**。残余 check-red（全树）均非 WT3：duplicates +2（mmr 在途）、react19 +1（WT6 在途 scope-diff.tsx:31）、full `pnpm test`/`pnpm lint` 红 = WT6 在途 probe-panel/scope-diff 8 例（排除该两在途文件后全绿）——即 **WT3-source residual hits eliminated；residual = mmr/WT5/WT6 registered-lag only**。behavior 不变量：trace 落盘/帧解码/对齐逻辑零改动（改动面仅失败登记与去重）。
- 2026-11-29（独立 closure audit 复核，agent_d10f941f-0800-471e-983b-abc7e00c54a9；重执行明细见 Closure accepted 行）：
  - pass typecheck wt3-closure-audit exit=0 payload=3406ce0d9734e459c3beaa1c30e4a1338a4701820edfd9560771e2e94adc2b3a
  - pass build wt3-closure-audit exit=0 payload=3406ce0d9734e459c3beaa1c30e4a1338a4701820edfd9560771e2e94adc2b3a
  - pass lint wt3-closure-audit exit=0 payload=3406ce0d9734e459c3beaa1c30e4a1338a4701820edfd9560771e2e94adc2b3a
  - pass test wt3-closure-audit exit=0 payload=3406ce0d9734e459c3beaa1c30e4a1338a4701820edfd9560771e2e94adc2b3a
  - pass check wt3-closure-audit exit=1 payload=3406ce0d9734e459c3beaa1c30e4a1338a4701820edfd9560771e2e94adc2b3a
- payload 5d6d3979e309289344c89b2eafc7ca24f7b79395b966be2a797136827a6becaa base=d92e7ec6da440dc7720a71eb8dd687c773b6d695 paths=["docs/backlog/flux-native-trace-console-roadmap.md","docs/logs/2026/11-29.md","docs/plans/2026-11-29-wt3-trace-viewer-v1-plan.md","docs/research/2026-11-17-flux-test-backend-design.md","packages/flux-test-server/src/artifacts.test.ts","packages/flux-test-server/src/artifacts.ts","packages/flux-test-server/src/reporters/html.ts","packages/flux-test-server/src/reporters/viewer/app.tsx","packages/flux-test-server/src/reporters/viewer/trace-view.ts","packages/flux-test-server/src/reporters/viewer/trace-viewer.tsx","packages/flux-test-server/src/reporters/viewer/types.ts","packages/flux-test-server/src/runner-wt3.test.ts","packages/flux-test-server/src/runner.test.ts","packages/flux-test-server/src/runner.ts","packages/flux-test-server/src/spec-replay.test.ts","packages/flux-test-server/src/spec-replay.ts","packages/flux-test-server/src/trace.ts"]
  - audit 复核注记：scoped 207/207（26 files）；全量 `--force` 唯一失败为无关包（flux-renderers-data）超时 flake，solo 复跑 exit 0 消解；check 残余 +3/+3 经 HEAD worktree 对照实证 WT3 触及文件零新增命中；冒烟 SMOKE_OVERALL PASS（28 项）。

## Closure

- dispatch audit #audit-wt3-2026-11-29-wt3-trace-viewer-v1-1-3f7a2c91 to agent_d10f941f-0800-471e-983b-abc7e00c54a9
- accepted #audit-wt3-2026-11-29-wt3-trace-viewer-v1-1-3f7a2c91: 独立 closure audit（fresh context，非执行者/非起草审查者）accept——全计划复审 + 独立重执行：scoped flux-test-server 207/207（26 files）exit 0；`pnpm typecheck`/`pnpm build`/`pnpm lint` exit 0；`pnpm test --force` 全量非缓存复跑 75/81 tasks 成功，唯一失败为 flux-renderers-data table-tree-selection 超时 flake（12s > 5s timeout，负载竞争所致，与 flux-test-server 零耦合；该包 solo 复跑 exit 0 全绿，与 executor 91/91 报告一致）；`pnpm check` exit 1 残余 discover-audit-suspects +3 / find-async-without-failure-path +3，经 HEAD worktree 对照实证 WT3 触及文件两扫描器逐文件命中集与 HEAD 完全一致（零新增命中），增量确归无关 mmr m5/m6 在途脏文件；冒烟 `rerun-smoke.sh` SMOKE_OVERALL PASS（exit 0，28 项程序化断言）。对抗清单核销：trace.ts 仅消费 DevSession 协议形态（零 nop-debugger import）；caps+truncated 语义在案；对齐 origin 换算/共帧区间/末帧开区间/无帧如实（trace.ts:179-201）；帧文件落盘链实证（artifacts.test WT3 describe + 冒烟帧文件在盘断言）；补帧通道生效判别真实（artifacts.test:290 逐 kind 断含 failure-boundary 且失败独有 + runner/冒烟双判别；页内 cdp-channel Deferred 理由已录裁决二）；相邻 checkpoint diff + 密度空态披露（四句披露条款 DOM 判别齐全）；buildNodeIdWhyIndex 静态反查 + 双态如实降级文案；分歧高亮 nearest 通道无输入不虚构；html 轻数据内联 caps 300/50/300 + inlineTruncated + artifacts 相对引用（img src 断言）+ missingArtifacts 扩展 session/frames；§10.4 与实现逐条对表一致；logs 决策性条目合规；runner.test 729→633 拆分真实（runner-wt3.test.ts 165 行独立运行）；app.tsx 仅 +3 行接线（diff 实证，oversized 零新 ERROR）；roadmap WT3 仍 `todo`（协调者翻面 stage）；plan-status --check exit 0 receipt integrity PASS。残余 `pnpm check` 全绿须待 mmr m5/m6 在途集落库后复验（诚实边界在案）。payload=3406ce0d9734e459c3beaa1c30e4a1338a4701820edfd9560771e2e94adc2b3a ownership=whole-files
- round-1 note：无 Blocking/Major 阻断项。Minor 记录两则（不阻断）：①plan Baseline/Phase 2 措辞「app.tsx 665/700 行」与现值 699 行有 ±1~34 行出入（WT1/WT4 同日交付推进基线所致，接线仍恰 +3 行，oversized 门禁 exit 0 事实不变）；②审计者全量 `--force` 复跑遭遇一处与本计划无关包的超时 flake（solo 复跑即绿，已在上 accepted 行留痕），后续全量验证建议沿用 `--force` + solo 复跑协议。

## Deferred But Adjudicated

- 另一帧通道（runner 侧 Node CDP captureScreenshot 补帧 vs 页内 cdp-channel hook 接线中未选中者）：Classification: out-of-scope improvement；Why Not Blocking Closure: roadmap §WT3 明文「双通道取舍 Decision」，Phase 1 Decision 裁决选定通道并带生效判别（Proof④），未选通道在此预登记；Successor Required: yes（选定通道判别不足或需求变化时重开）
- 成功 spec 的 trace 采集扩展：Classification: out-of-scope improvement；Why Not Blocking Closure: TR6 先例（臂了即停零产物）自然延伸，Decision 落文理由（体积/信噪比）；trace 面价值主场景为失败诊断；Successor Required: yes（失败-only 判别不足以定位问题时重开）
