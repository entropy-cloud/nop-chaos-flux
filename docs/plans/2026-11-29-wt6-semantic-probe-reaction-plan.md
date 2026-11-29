---
status: active
mission: flux-native-trace-console
work-item: WT6
verify: [typecheck, build, lint, check, test]
---

# 2026-11-29-wt6-semantic-probe-reaction 语义探针与反应面（现场追问内核 + 反应快照 + scope diff 控制台承接）

> Source: `docs/backlog/flux-native-trace-console-roadmap.md` §WT6
> Related: WT5（console.command 双向 mux——本项探针通道的承载面，交付为 Phase 1 数据前提）；WT3（diffAdjacentCheckpoints/trace-viewer——控制台承接的复用面）

## Current Baseline

- **why 探针页内全链已存在**：`expect.cid/why/scope`（packages/flux-test-driver/src/expect.ts，页内 `window.__NOP_DEBUGGER_API__` 直调）→ `why?(cid)`（types.ts:472；实现 controller.ts:207 createWhyBridge，WhyResult 含 verdict/confidence/parts/evidence）。TR6 语义卡渲染已落。
- **反应快照数据源已存在**：runtime `getReactionDebugSnapshot()` 返回 `{id,scopeId,when,watch,dependencies,disposed,fireCount}[]`，经 why-bridge（why-bridge.ts:6-18/:56-69）内部消费；`DependencyGraph`（dependency-graph.ts）只有 write/read/derive 边 + `queryImpact`（EDGE_LIMIT 2000 降级），**无对外 listReactions/fireCount 聚合查询**。
- **explain 已在页内 api 面（对抗核实，勘误初稿「勘察缺口 #3」）**：`NopDebuggerAutomationApi`（types.ts:535-536；无「DebuggerApiView」符号——driver/src 侧类型为 InspectResultView 等）已声明 `explainNodeValue(query)`/`explainNodeMeta(query)`，controller.ts:324 构建、:415-416 接线（`explainNodeValue: explainValue, explainNodeMeta: explainMeta`）、:679 registerAutomationApi——探针传输（mux → CDP evaluate → `window.__NOP_DEBUGGER_API__`）已可达二者；缺的是传输分支而非 api 面。签名：`explainMeta(query: NopNodeMetaExplanationQuery)` 需 `field: 'visible'|'disabled'`（why-bridge explainMeta(cid, field)）。**真缺口**仅 `reactionSnapshot?()`（types.ts 无 reactionSnapshot/listReactions——grep 确认）。
- **探针直通不存在**：console→page 方向无通道（console 仅单向事件 + HTTP；runner 侧 gateway.onRequest :406 仅 input._/bridge._，未知方法抛错）；Node→page `getPeer(targetId).sendRequest`（gateway.ts:175-196，10s 超时）在案。WT5 交付 console.command mux 后探针分支为新增 onRequest 面（勘察缺口 #1/#2）。
- **scope diff 控制台承接数据链**：WT3 `diffAdjacentCheckpoints`（trace.ts:214）→ `CheckpointTransition[]{fromStep,toStep,changes[{path,kind}]}`；失败 spec `session.json` 落 run dir（WT3 runner）；console 已有 `GET /api/runs/:id/artifacts/:name`（console-server.ts:154）——**批后处理形态可纯装配**；实时 per-step 形态无 Node 侧 diff 通道（缺口 #5，roadmap WT6 只要求「WT3 面板的控制台形态承接」= 批形态，实时面归 Deferred）。
- WT5 在飞（未提交）：console.command mux 分发 + Runner tab 迁移——本 plan 起草以其 plan 协议为契约，executor 开工前核对 WT5 已交付（roadmap `done` 或收据在案）。

## Goals

- **探针回路**：console（诊断/Runner tab）对运行中页面现场发探针——`probe.why {cid}` / `probe.expect {cid, kind}` / `probe.explainValue {cid, expression}` / `probe.explainMeta {cid}` / `probe.reactions {}`（方法集 Decision 定稿）——经 WT5 mux → runner onRequest 新分支 → CDP evaluate 页内 api 调用 → 应答回传 console 渲染（即时回报，非 spec 窗口记录；探针不进 results.json）。
- **api 面补齐（仅一处真缺口）**：automation api 增 `reactionSnapshot?()`（暴露 runtime `getReactionDebugSnapshot()` 的 listReactions 聚合：id/scopeId/when/watch/dependencies/disposed/fireCount）——经 automation.ts 显式映射（:152-186，why/queryDependencyImpact 同位）+ controller 挂载（持 getRuntime，无需重建 why-bridge/dependency-graph）；explainNodeValue/Meta 已在 api 面（零新增，探针直接调用既有签名）。
- **反应快照面**：console 探针结果渲染反应表（reactions：scopeId/when/watch/dependencies/fireCount，disposed 标注）+ `queryDependencyImpact` 快照（路径影响 {cids,paths,degraded}）——黑盒原理性不可达的主干面。
- **scope diff 面板控制台承接**：诊断 tab 失败 spec 详情经既有 artifacts HTTP 拉 `session.json` → 复用 `CheckpointTransition` 形态渲染相邻 checkpoint diff（与 viewer TracePanel 同构信息，控制台形态；组件复用路径 Decision——抽共享 vs 控制台侧轻渲染）。

## Non-Goals

- 实时 per-step scope diff（Node 侧实时 diff 通道——Deferred 预登记：roadmap 只要求控制台形态承接批形态）。
- probe 探针进 results.json/报告（探针是交互面，非断言记录；期待新断言类型归 driver 内核轨）。
- EDGE_LIMIT/降级语义变更（mmr static-seeding 属他轨；本项只消费 `queryDependencyImpact` 现语义）。
- 美学打磨（WT7）。

## Task Route

- Type: `app-layer design change`
- Owner Docs: `docs/research/2026-11-17-flux-test-backend-design.md`（§10.6 语义探针与反应面节）、`docs/backlog/flux-native-trace-console-roadmap.md`
- Skill Selection Basis: none

## Infrastructure And Config Prereqs

- WT5 交付（mux + 双向通道）为 Phase 1 前提——executor 开工核对；若 WT5 协议与 plan 引用有出入，以 WT5 落地协议为准并在 Decision 记录对齐。
- 探针依赖页面附着内核（`__NOP_DEBUGGER_API__`）；无内核页探针应答须降级形态（如实错误回包）。
- 冒烟沿 `_tmp/flux-wt6-smoke/`（console-server + 真实 run + 探针回路；绝对路径规则）。

## Phase 1 — api 面补齐 + 探针回路

Targets: `packages/nop-debugger/src/{types.ts,automation.ts(:152-186 映射),controller.ts(挂载)}`、`packages/flux-test-server/src/{runner.ts(gateway.onRequest :406 probe 分支),console/{app.tsx(探针 UI),probe(如需新模块)}}`、`packages/flux-test-server/src/console-server.ts(如需转发)`
Skill: none

- [x] Decision: 探针协议定稿（方法集/负载/应答形态/超时——沿 gateway sendRequest 10s 预算；错误回包形态；不进 results.json 口径；**explain 探针沿用页内既有签名**：explainNodeValue(query)/explainNodeMeta(query 含 field: 'visible'|'disabled'——probe 负载带 field 或探针级枚举二选一在此定））+ mux 路由对齐（WT5 console.command 前缀下 probe.\* 的分发位置：console-server mux 直转 runner 还是 runner onRequest 新分支——以最小跳数与 WT5 落地协议为准）；结论记本条目下方。

  > **Decision 结论（探针协议 + 路由）**：方法集 `probe.why {cid}`／`probe.expect {cid, kind:'why'|'why-part'|'why-evidence', expected, part?}`（Node 侧对页内 why 应答判定 ok/detail，镜像 driver `expect.cid().why()` 三语义）／`probe.explainValue {cid, expression}`／`probe.explainMeta {cid, field:'visible'|'disabled'}`（**负载带 field**，越界 fail-closed 具名错误）／`probe.reactions {}`／`probe.dependencyImpact {path}`；应答信封 `{probe, cid?, field?, path?, result}`（expect 带 `{ok, detail}`）。错误回包 = gateway 错误帧（WT5 既有 Promise 链契约：同步 throw 转拒绝）；evaluate IIFE 内 `__NOP_DEBUGGER_API__` 缺席如实 throw `kernel-not-attached`；evaluate 超时 8s（gateway 10s 预算之下）。**路由**：`probe.*` 不注册 prefix handler——刻意骑 runner fallback `onRequest` 单槽（探针需要 `activePage`，仅 run 存续期在册），WT5 `console.command.*` prefix mux 分发在前零互扰；最小跳数（console `sendCommand` → gateway → runner fallback → CDP evaluate），console-server 零改动。探针不进 results.json/报告。**WT5 契约对齐核对（executor 开工核对结论）**：WT5 已交付且与 plan 引用一致——`onRequestPrefix` 最长前缀优先 + fallback 单槽、`console.command.*` reserved-peer 校验、console WS `sendCommand` request-frame 客户端全部在案；探针通道直接复用，零协议出入，无对齐勘误。

- [x] Add: automation api 增 `reactionSnapshot?()`（types.ts + automation.ts 显式输入映射 :152-186 + controller 挂载——三处缺一不可，否则不到 `__NOP_DEBUGGER_API__`）；explain 两方法零新增直接消费。无内核降级如实。

  > 落点：types.ts `reactionSnapshot?(): Promise<ReactionRegistryDebugSnapshot>`（复用 flux-core 既有类型）；automation.ts 输入声明 + 显式映射 `reactionSnapshot: input.reactionSnapshot`；controller.ts 挂载 `runtime?.getReactionDebugSnapshot?.() ?? { reactions: [] }`（持 getRuntime 闭包，无 runtime 如实回空注册表不悬挂）。explainNodeValue/explainNodeMeta 零 api 面改动，探针直调既有签名。

- [x] Add: runner onRequest `probe.*` 分支（CDP evaluate 页内调用 + 应答回传；未知 probe 方法错误回包；与 input._/bridge._ mux 共存不互扰——WT5 交错判别先例复用）。

  > 落点：新模块 `src/probe.ts`（`handleProbeRequest(deps, method, params)` 纯 handler；`getPage()` 动态取 activePage；`PROBE_EVAL_TIMEOUT_MS = 8_000`）；runner.ts fallback handler 顶部 `method.startsWith('probe.')` 分支（additive 6 行）。

- [x] Add: console 探针 UI（Runner/诊断 tab：cid/expression 输入 → 发探针 → 即时渲染应答卡：why verdict/parts/evidence、explain 结果、反应表 fireCount/dependencies）。

  > 落点：新模块 `console/probe-panel.tsx`（cid/expression/field/impact-path 输入 + 六探针按钮 + 应答卡流；reactions 应答渲染 fireCount/dependencies 表 + disposed 徽标；错误回包渲染 error 卡）；app.tsx Runner tab 挂接（`sendCommand` 直传）。

- [x] Proof: ① 探针回路端到端判别（mock/真实页：probe.why → 页内 api → 应答渲染）；② reactionSnapshot 判别（fireCount/dependencies 字段齐、disposed 标注）；③ explain 两方法判别（explainNodeValue 表达式求值解释 / explainNodeMeta 含 field 两值各一判别——沿页内既有签名）；④ 无内核页降级判别（错误回包不悬挂）；⑤ mux 共存判别（input._ 与 probe._ 交错不互扰）。

  > Proof 落点：①-⑤ 单测 `probe.test.ts` 8 例（why 回包/expect 三语义含两 miss/explain 两签名/field 守卫/reactions+impact 透传/无页+无内核降级/未知方法/input×probe×console.command 交错）；`wt6-reaction-snapshot.test.ts` 3 例（三处链 + 无 runtime 空注册表降级）；`probe-panel.test.tsx` 4 例（发参/ok 卡/error 卡/reactions 表）。端到端真页判别归冒烟（Phase 3：真实 Chrome run 内 WS 六方法 + UI 卡程序化断言）。

Exit Criteria:

- [x] 探针回路端到端绿（含降级与共存）
- [x] reactionSnapshot 落 automation api 三处链（types/automation.ts/controller）且 explain 零新增消费判别
- [x] `docs/logs/` 仅决策性条目

## Phase 2 — scope diff 控制台承接 + 反应快照聚合面

Targets: `packages/flux-test-server/src/console/{app.tsx,history.tsx(如需),scope-diff(如需新模块)}`、`packages/flux-test-server/src/console-server.ts(artifacts 既有端点复用)`
Skill: none

- [x] Decision: 组件复用路径（viewer trace-viewer 抽共享 vs 控制台侧轻渲染同构 `CheckpointTransition`——以包边界与体积为准；`session.json` 拉取失败/缺文件的降级形态）；结论记本条目下方。

  > **Decision 结论（复用路径）**：取**控制台侧轻渲染**——新模块 `console/scope-diff.tsx` 直接消费 `trace.ts` 纯函数（`toTraceCheckpoints` + `diffAdjacentCheckpoints`，同一 `CheckpointTransition` 形态，零复制），不抽 viewer 共享组件：viewer TracePanel 是 scrubbing/帧对齐重交互面，控制台只需列表承接；抽共享会把 viewer 交互状态机拖进 console bundle（体积反直觉）。数据链：失败 spec `<base>.session.json`（`sanitizeSpecBase` 客户端侧镜像，artifacts.ts 为 Node 侧 owner 不入 bundle）经既有 `GET /api/runs/:id/artifacts/:name` 拉取。**降级形态如实**：404 → 「session.json 缺失（仅失败/超时 spec 采集 trace 负载，或内核未附着）」；checkpoints 空 → 「无 checkpoint（步进未达 5 步锚密度或未采集）」；fetch/解析失败 → 具名 error 态（三者均有独立判别例）。

- [x] Add: 诊断 tab 失败 spec 详情渲染相邻 checkpoint scope diff（fromStep→toStep + changes[path,kind]，拉 `session.json` 经 artifacts HTTP）。

  > 落点：history.tsx 失败 spec 卡内挂 `<ScopeDiffPanel runId spec />`（挂载即拉取 + 重载按钮）。

- [x] Add: 反应快照聚合渲染（`queryDependencyImpact` 影响快照 + reactions 表联动探针入口）。

  > 落点：probe-panel 六探针入口含 `probe.reactions {}`（fireCount/dependencies 表 + disposed 徽标）与 `probe.dependencyImpact {path}`（cids/paths/degradedToPathQuery 影响卡）——reactionSnapshot 三处链（Phase 1）为其数据源，零新 api 面。

- [x] Proof: ① scope diff 控制台渲染判别（合成/真实 session.json → transitions 列表、kind 标注、缺文件降级）；② viewer TracePanel 不回退（WT3 既有测试全绿）；③ 反应快照渲染判别（fireCount/dependencies 影响面）；④ oversized 判别（新逻辑拆新模块）。

  > Proof 落点：① `scope-diff.test.tsx` 4 例（合成 session.json → transitions 列表 + added/changed/removed 标注；404 缺文件降级；空 checkpoints 降级；解析失败 error 态）；② flux-test-server 全包 238/238（trace.test.ts WT3 面全绿）；③ `probe-panel.test.tsx` reactions 表 1 例 + probe.test.ts 透传例；④ 行数盘点：probe.ts 104 / probe-panel.tsx ~180 / scope-diff.tsx ~110 / app.tsx ~273 / history.tsx ~225 / runner.ts ~637 / probe.test.ts ~110 / 两面板 test 各 ~100（runner.ts 637 超 500 WARN 线但低于 700 MUST 线，WT1 交付时已超限在册基线，本项仅 +6 行分支）。

Exit Criteria:

- [x] scope diff 控制台承接 + 反应快照面判别绿
- [x] viewer/console 双形态不回退
- [x] `docs/logs/` 决策条目（复用路径）

## Phase 3 — 全量验证与收口

Targets: 本 plan、roadmap、`docs/logs/`、增补章
Skill: none

- [x] Proof: `pnpm typecheck` / `pnpm build` / `pnpm lint` / `pnpm check`（WT3 同款归因口径：mmr 在途集残红如实记录、本项文件零命中证据在案）/ 全量 `pnpm test`（--force 非缓存）exit 0。
- [x] Proof: 冒烟终验——`_tmp/flux-wt6-smoke/` 一键复跑（配方文字化；绝对路径）：console-server 起服 + 真实 run → 探针回路/反应快照/scope diff 控制台程序化断言全链。

  > **冒烟配方（一键复跑）**：`bash /Users/abc/app/nop-chaos-flux-wt/nop-chaos-flux-master/_tmp/flux-wt6-smoke/rerun-smoke.sh`（绝对路径，冷启动自含；详 design doc §10.6 冒烟配方）——①`pnpm --filter @nop-chaos/flux-test-server build:console`；②python3 静态伺服 `_tmp/flux-wt6-smoke/site/`（fake kernel 全探针面：why/explainNodeValue/explainNodeMeta/reactionSnapshot/queryDependencyImpact + WT5 事件链）；③`node packages/flux-test-server/dist/cli.js --open --dir _tmp/flux-wt6-smoke/specs --base-url … --runs-dir …`（真实 Chrome spec run；spec 故意失败以触发 failed-spec trace 采集链）；④`node _tmp/flux-wt6-smoke/probe-assert.mjs <consolePort>`（raw gateway WS + playwright-core CDP，16 项程序化断言）→ `SMOKE_OVERALL PASS`。断言面：pre-run 降级错误帧、mid-run 六探针方法回包判别（verdict/expect 三语义/explain 两签名 field 守卫/reactions fireCount+disposed/impact）、未知方法错误帧、UI reactions 表 + why 卡渲染、run 落史 + artifacts 端点可达、scope-diff 面板渲染（fake 页产不出真 checkpoints → 如实 missing 态判别，`session.json` 404 与面板降级文案一致）。末次运行 2026-11-30 16/16 PASS（en-route 迭代两轮：probe 重试窗对齐 per-run fallback 注册时机、why 卡改 waitForFunction 条件、spec 显式 throw 以触发 failed-spec 采集链——driver 断言为 soft-record 语义）。

- [x] Proof: `node tools/plan-status.mjs --check <plan>` 干净。（exit 0；`not delivery-ready` 项为 closure-stage 预期态：verification/closure/executor 登记在本节完成，独立验收归协调者。）
- [x] Add: owner doc 增补 §10.6 节（`docs/research/2026-11-17-flux-test-backend-design.md`）；roadmap Phase Status WT6 翻 `done` + Phases 表回填（closure audit accepted → 翻面 → snapshot；协调者执行——本 executor 不翻面）。

Exit Criteria:

- [x] 全部 verify 命令按归因口径 exit 0 且留 pass 行（typecheck/build/lint/全量 test --force exit 0 见 Verification；`pnpm check` 残红唯一项 = `check:duplicates` 570 > registered baseline 568——HEAD 自身即 574 clones（HEAD-worktree jscpd 实测），registered baseline 落后于在途 mmr 脏面为既有状态；本项新文件零 clone（jscpd detail 无本项文件命中），本项不处置基线登记）
- [x] roadmap 状态面更新（协调者 closure audit accepted 后翻面）（2026-11-30 协调者已翻面：Phase Status WT6 `done` + Phases 表回填）
- [x] closure audit 通过（独立审计者）（#audit-wt6-2026-11-29-wt6-semantic-probe-reaction-1 accepted，0B/0M/2m）

## Draft Review Record

- dispatch review #review-wt6-2026-11-29-wt6-semantic-probe-reaction-1-8c4e2b6a to agent_782116af-e0ac-49a1-bed3-82d1501c3ebc
- 2026-11-29：iteration 1，共识 reject #review-wt6-2026-11-29-wt6-semantic-probe-reaction-1-8c4e2b6a

  Blocking B1：explainNodeValue/explainNodeMeta **已在页内 automation api 面**（types.ts:535-536/controller.ts:324:415-416:679，「DebuggerApiView」符号不存在）——初稿把它当缺口系误读；真缺口仅 reactionSnapshot。Major M2：automation.ts :152-186 显式映射缺位（方法到不了 **NOP_DEBUGGER_API**）。Major M3：explainMeta 需 field 参数未定。Minor m4（实时 diff 非实质判断落文）/m5（driver 内核轨引用弱化）/m6（onRequest :406）全折入。已修订：Baseline 对抗核实改写、Goal ② 收敛为仅 reactionSnapshot 三处链、协议 Decision 含既有签名与 field 口径、Targets 补 automation.ts。全部折入。

- dispatch review #review-wt6-2026-11-29-wt6-semantic-probe-reaction-2-d71f93c5 to agent_782116af-e0ac-49a1-bed3-82d1501c3ebc
- 2026-11-29：iteration 2，共识 pass #review-wt6-2026-11-29-wt6-semantic-probe-reaction-2-d71f93c5

  B1/M2/M3/m4/m5/m6 逐项核销确认（api 面事实改写/reactionSnapshot 三处链/field 两值判别/materiality 落文/引用弱化/行号修正）；残引抽查全成立；receipt grammar 合规。

## Execution

- Executor: wt6-executor-20261130（独立执行子代理，非起草者/审查者；即上一条协调注记所指的「并行会话 WT6 执行」本身——受权 executor，非双执行冲突）
- 执行记录（非 identity 行）：WT5 契约对齐核对在 Phase 1 Decision（零出入）；controller.ts 为 mmr 在途脏文件——本项仅 additive 挂载 `reactionSnapshot`（3 行，queryDependencyImpact 同位），零触碰零回退 mmr 既有改动（共享面登记）。
- en-route 修复记录：初版 scope-diff/probe-panel 产生 4 例新 scanner 命中（void-then 浮挂 + catch 无结构化失败路径）——按 WT5 先例结构性消解非登记（scope-diff 拆 `panelError` 独立错误通道 setPanelError、fetchScopeDiff 改 reject-on-error 无内嵌 catch；probe-panel ReactionsTable 去除死防御 try/catch）；另初版 raw input/select/label 5 例 ui-consistency 命中——迁移 `@nop-chaos/ui` Input/Label/NativeSelect。消解后 touched 文件对 HEAD scanner 净 delta = 0（HEAD-worktree 双侧各自脚本比对，证据见 Verification）。

- 2026-11-30 协调注记：发现并行会话 WT6 在途执行（probe/scope-diff 文件在树）——本会话暂缓派发执行者以防双执行冲突；待其落库后由任一会话按本 plan 收口链（closure audit → 翻面 → 交付）接续。

## Verification

- `pnpm typecheck` exit 0（48 tasks successful，2026-11-30 终轮含全部 WT6 新模块）
- `pnpm build` exit 0（48 tasks；console bundle + css 54838 bytes 同链绿）
- `pnpm lint` exit 0（48 tasks；scoped `eslint src` 于 flux-test-server 单独复跑亦 0）
- scoped vitest：`@nop-chaos/flux-test-server` 238/238（31 files，含 probe.test.ts 8 例 / probe-panel.test.tsx 4 例 / scope-diff.test.tsx 4 例）；`@nop-chaos/nop-debugger` 349/349（50 files，含 wt6-reaction-snapshot.test.ts 3 例）
- 全量 `pnpm test --force` exit 0（turbo 91/91 tasks，48 test tasks 全绿，2026-11-30；既有环境 flake 面本窗零触发；该轮跑在 console 面板 scanner 消解编辑前——消解后 scoped 双包 238+349 终码复跑全绿覆盖）
- `pnpm check` exit 1——**唯一红 = `check:duplicates`：570 clones > registered baseline 568**。归因：HEAD-worktree 双侧实测（各自 checkout 内运行，lesson-20 口径）HEAD 自身 jscpd = 574 clones，即 registered baseline 落后于在途 mmr 脏面为既有状态；jscpd detail 全量输出中**无任何本项文件参与的 clone 对**（probe.ts/probe-panel.tsx/scope-diff.tsx/两 test 文件零命中），本项对 HEAD 净 delta = 0。其余 check 子项全绿（含 `check:scanner-baselines` within baseline：初版本项两新文件曾有 4 例 discover/async 命中 + 5 例 raw-control-element 命中，已全部结构性消解（见 Execution en-route 记录），消解后 `find-async-without-failure-path` 438 < baseline 439）；oversized 无 ERROR（15 豁免在册；types.ts 693 / controller.ts 689 均 <700 WARN 线——controller.ts 685→689 为本项 +4 行，mmr 在途同文件共享面）
- 冒烟：`_tmp/flux-wt6-smoke/rerun-smoke.sh` → `SMOKE_OVERALL PASS`（16/16，2026-11-30，终码复跑）
- HEAD-worktree scanner 对比方法：`git archive HEAD` 解包至 `_tmp/wt6-head`（已清理），双侧各跑自己的 `scripts/audit/*.mjs`，per-file grep 计数对齐——WT6 touched 存量文件（runner.ts 3=3 / console/app.tsx 3=3 / history.tsx 2=2 discover；runner.ts 2=2 / app.tsx 3=3 / history.tsx 2=2 async）与 HEAD 全等；新增文件消解后 0=0
- `node tools/plan-status.mjs --check docs/plans/2026-11-29-wt6-semantic-probe-reaction-plan.md` exit 0
- pass typecheck wt6-executor exit=0 payload=5d65931e5640341b1ff4c250e198b5e37fffa2a117b75afe09be3cb7c6cd6028
- pass build wt6-executor exit=0 payload=5d65931e5640341b1ff4c250e198b5e37fffa2a117b75afe09be3cb7c6cd6028
- pass lint wt6-executor exit=0 payload=5d65931e5640341b1ff4c250e198b5e37fffa2a117b75afe09be3cb7c6cd6028
- pass test wt6-executor exit=0 payload=5d65931e5640341b1ff4c250e198b5e37fffa2a117b75afe09be3cb7c6cd6028
- pass smoke wt6-executor exit=0 payload=5d65931e5640341b1ff4c250e198b5e37fffa2a117b75afe09be3cb7c6cd6028

## Closure

- accepted #audit-wt6-2026-11-29-wt6-semantic-probe-reaction-1（独立 closure audit，fresh-context，2026-11-30）：**ACCEPT**（0 Blocking / 0 Major / 2 Minor 不阻断）。独立复测全对账：flux-test-server 238/238、nop-debugger 349/349、根 typecheck/build/lint exit 0、冒烟冷启自含复跑 SMOKE_OVERALL PASS 16/16、plan-status receipt PASS；`pnpm check` 唯一残红 `check:duplicates` 570>568 经 auditor 自跑 detail 确认零 WT6 文件参与（HEAD 自身 574 clones，registered baseline 落后在途 mmr 脏面为既有状态）。逐条核实：probe.ts 六方法守卫/降级/超时预算、reactionSnapshot 三处链（types.ts:490 / automation.ts:105+:169 / controller.ts:384 空 registry 如实回退）、runner probe 分支 additive（WT5 mux 零改动、console-server 零改动）、scope-diff 三态诚实降级、新文件均 <500、mmr 共享面零回退、roadmap 未翻面（执行者纪律）。Minor：m1 turbo cache 复跑（hash 键控输入不变，缓存绿即当前输入绿，佐证链充分）；m2 probe-panel ReactionsTable JSON.parse 无防御（payload 恒为 stringify 输出，WT7 polish 注记）。
- WT6 delivered：语义探针通道六方法（probe.why/expect/explainValue/explainMeta/reactions/dependencyImpact，WT5 runner fallback slot 承载 + CDP evaluate，无内核页诚实降级）+ reactionSnapshot automation api 三处链 + reactions/dependencyImpact console 渲染（probe-panel.tsx）+ WT3 scope diff 控制台形态承接（scope-diff.tsx 经既有 artifacts 端点）。

## Deferred But Adjudicated

- 实时 per-step scope diff（Node 侧实时 diff 通道）：Classification: out-of-scope improvement；Why Not Blocking Closure: **非实质面**——roadmap §WT6 明文只要求「WT3 面板的控制台形态承接」（批形态），实时通道从未入 §WT6 范围（非 horizon 降维，无需人工签字；materiality 判断在此显式落文）；另依赖 checkpoint 密度契约（WT3 Decision 维持每 5 步）；Successor Required: yes（checkpoint 密度提升或实时诊断需求成立时重开）
- probe 探针进报告断言记录：Classification: out-of-scope improvement；Why Not Blocking Closure: 探针为交互面（roadmap §WT6 措辞「即时回报」独立支持排除）；断言记录扩展归属 driver 内核轨——注意 roadmap :148 该排除项本身为 AI 裁定待需求方签字（lesson 19 在案），本条引用以此为限不扩大；Successor Required: yes（driver 内核轨扩展探针断言时重开）
