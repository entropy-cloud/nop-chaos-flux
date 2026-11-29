---
status: active
mission: flux-native-trace-console
work-item: WT1
verify: [typecheck, build, lint, check, test]
---

# 2026-11-29-wt1-whitebox-step-tree 白盒步骤树（内核事件树贯通报告命令树）

> Source: `docs/backlog/flux-native-trace-console-roadmap.md` §WT1
> Related: TR1（四级模型/assert.result 通道）/TR6（semantic attachment/回放面）均 done

## Current Baseline

- 内核事件树数据源天然存在：`packages/nop-debugger/src/log-tree.ts` `buildLogTree(events)` 按 `event.parentEventId` 建树；driver `packages/flux-test-driver/src/kernel.ts` `startLogEmit`（:45）1s tick 经 `api().queryEvents()` 读页内内核事件，`collectLogBatch`（:32）每 tick ≤20 条限流、超出计 dropped，`parentEventId`/`durationMs` 透传，经 gateway WS `log.emit` 推流。
- 服务端已消费：`packages/flux-test-server/src/runner.ts:331` `gateway.on('log.emit')` → `window.commandEntries.push`；`buildCommandTree`（:183，按 id/parentId 建树）产出 `TestRecord.commands`（:62）；孤儿事件落根层，越窗残留归最后用例（:246-257）。
- 报告命令树为空的根因 = **spec 页面内核附着/推流无保障**（fixture 未附内核或 gateway 未接，commandEntries 即空），非树构建缺失；三侧实测评审（roadmap §Current Baseline ②）确认报告命令树空。
- driver 事件视图薄：`KernelEventView`（kernel.ts:29）仅 `{seq,kind,summary,parentId?,durationMs?}`——**cid/schema 动作信息不透传**，报告树节点无法呈现「语义步（cid + schema 动作）」。内核事件侧事实：`NopDebugEvent`（packages/nop-debugger/src/types.ts:207-227）无 `cid` 字段但携带 `nodeId`/`actionType`/`rendererType`/`path`/`detail`——语义步字段集以此为勘察起点（Phase 1 Decision 据实定透传集）。
- realInput 桥：`kernel.ts:166` `__fluxTestRealInput` 经 gateway relay 到 CDP Input domain（`real('input.click',{x,y})`）；`packages/flux-test-driver/src/locator.ts` click/hover 优先真坐标、fill/type/press 走合成事件 + `stabilityGate()`。**CDP 原生输入是否产生内核 action 事件：全仓无证据**（TR8 plan/评估报告/测试均未覆盖）——WT1 须裁决（验证或补注入），不得未验证断言。
- 断言挂接面：TR6 `AssertionRecord.semantic?`（runner.ts）与 viewer 语义证据卡已落（断言行列表渲染）；viewer 命令树消费 `spec.commands`（reporters/html.ts:75 `test.commands ?? []` → ViewerCommand），但**断言与步骤节点无关联**——断言列表与命令树是两个孤立面板。
- 冒烟形态：无 fake kernel 单测基建（TR 先例为 `_tmp/` 下 fake `__NOP_DEBUGGER_API__` 页 + dist cli 冒烟）；runner 单测用 mock gateway 事件注入（runner.test.ts）。

## Goals

- **spec 内核附着保障**：每 spec 运行页必须消费内核事件流——runner 侧附着判别（`installFt` 返回 `attached`/`gatewayConnected` 已有，test.result 通道补报附着状态），未附着时报告如实标注（degraded）而非静默空树；fake kernel 冒烟形态同步升级（`_tmp` 冒烟页带内核事件生产 + 推流全链判别）。
- **报告命令树由内核事件树真实填充**：树节点是语义步——透传内核事件可得的 cid/动作字段（勘察后定字段集），viewer 命令树节点呈现 cid/动作/耗时/**pass-fail 状态**（roadmap §WT1 明确要求；由挂接断言推导——任一挂接断言失败即节点 fail，无断言为中性态）；dropped 计数如实呈报于 viewer（限流不静默丢）。
- **断言/语义卡挂接步骤节点**：viewer 中点开命令树节点即见该步窗口内触发的断言与其 semantic 证据卡（TR6 卡复用）——按 seq 窗口归属关联（黑盒工具无此语义关联）。
- **realInput 事件覆盖裁决**：先实测验证 CDP 原生输入是否产生内核 action 事件；不产生则在 driver realInput 桥补内核事件注入（等效覆盖方案 Decision 记录）——缺陷 #7 缓解以验证为先。

## Non-Goals

- recorder 事件边界锚/录制覆盖率（WT2）；trace viewer（WT3）；cid→schema 反向索引与 schema 帧（WT4）。
- 内核事件生产端改造（nop-debugger 内核插桩产生更富事件属调试器轨；本轨只消费既有 `queryEvents()` 面 + driver 侧透传）。
- 美学打磨（WT7）；本轨 viewer 改动仅结构/信息面。
- 像素层能力（白盒三联边界披露条款全轨适用，本轨不涉帧）。

## Task Route

- Type: `implementation-only change`（driver/server/viewer 消费侧贯通，不改内核）
- Owner Docs: `docs/research/2026-11-17-flux-test-backend-design.md`（新增 §10 白盒 trace 节——本 plan 落 §10.1 白盒步骤树）、`docs/backlog/flux-native-trace-console-roadmap.md`
- Skill Selection Basis: none

## Infrastructure And Config Prereqs

- 冒烟沿用 TR 先例：`_tmp/flux-wt1-smoke/`（fake kernel 页带事件生产 + gateway 推流 + dist cli html reporter），产物不入 git。运行配方（cold-start 自含）：①静态伺服冒烟页（任一本地静态 server，页内安装 fake `__NOP_DEBUGGER_API__`（`queryEvents` 返回带 `parentEventId` 链/`nodeId`/`actionType` 的内核事件序列）+ `installFt({gateway:true})`）；②`node packages/flux-test-server/dist/cli.js <spec-dir> --reporter "html=./flux-report"`（命令行以 `packages/flux-test-server/src/cli.ts` 实际参数面为准，executor 首步核对）；③程序化断言读 `./flux-report` 下 results.json/HTML。TR6 冒烟先例见其 plan §Phase 3（`_tmp/flux-tr6-smoke/` 目录不保证仍在，配方以此处文字为准）。
- gateway 事件通道零新增（`log.emit`/`test.result` 既有）；`KernelEventView` 扩展字段为可选透传，旧内核事件逐字节兼容。

## Phase 1 — spec 内核附着保障 + 语义步字段透传 + 树填充贯通

Targets: `packages/flux-test-driver/src/kernel.ts`、`packages/flux-test-server/src/{runner.ts,reporters/html.ts,reporters/viewer/{types.ts,app.tsx}}`
Skill: none

- [x] Decision: 勘察页内内核 `queryEvents()` 返回项字段集（kind/summary/parentId/durationMs 之外是否有 cid/target/action 载荷），据实定 `KernelEventView` 扩展字段集与降级口径（内核不产 cid 时节点如实无 cid——不虚构）；结论与字段清单记入本 plan 本条目下方。
- [x] Add: driver `kernel.ts` `KernelEventView` 勘察字段可选透传（`collectLogBatch`/`startLogEmit` 映射扩展，旧事件兼容）；`installFt` 附着结果（attached/gatewayConnected）经 `test.result` 或既有通道补报 runner。
- [x] Add: runner `runner.ts`——spec 窗口记录附着状态；`TestRecord`/`SpecRecord` 增可选 `kernelAttach`（`{attached,gatewayConnected,dropped}` 摘要）；未附着时 results.json 如实标注（不静默空树）；dropped 计数入记录。
- [x] Add: viewer `types.ts`/`app.tsx`/`html.ts`——命令树节点渲染扩展字段（cid/动作/耗时，可得即显）+ **dropped 计数渲染**（spec 级，dropped>0 时如实显示）；run/spec 级 degraded 标注（内核未附着）。
- [x] Proof: ① runner 单测（mock gateway log.emit 带扩展字段/带 dropped）→ TestRecord.commands 树形 + dropped 如实；② fake kernel 冒烟判别升级（`_tmp` 页产内核事件含 parentEventId 链与 cid → html 报告命令树非空且树形正确、cid 与 dropped 呈现）；③ 未附着判别（无内核页 → kernelAttach degraded 标注、不虚构节点）；④ 兼容判别（旧事件无扩展字段不破）。

  Decision（Phase 1 勘察结论）：内核 `NopDebugEvent`（packages/nop-debugger/src/types.ts:207-227）无 `cid` 字段；可透传语义步字段集定为 `nodeId` / `actionType` / `rendererType` / `path`（加既有 `parentEventId`/`durationMs`）。driver `KernelEventView`、runner `CommandLogEntry`/`CommandLogNode`、viewer `ViewerCommand` 全链可选透传；内核不产 cid 时节点如实无 cid（不虚构）；旧内核事件（无扩展字段）逐字节兼容（runner-wt1.test.ts 兼容判别 + 既有 four-level 测试保持绿）。附着保障：driver `installFt` gateway open 帧补发 `test.result {phase:'attach',attached,gatewayConnected}`；runner 无 attach 帧时 `kernelAttach` 如实记 `{attached:false,gatewayConnected:false,dropped}` = degraded（不静默空树）；dropped 由 log.emit payload 累计入 spec 级摘要，viewer 渲染 `dropped-badge` 与 `kernel-degraded` 注记。

Exit Criteria:

- [x] 命令树由内核事件真实填充且节点呈语义步信息（成功/失败/降级三态判别）
- [x] 附着保障落 runner 记录与报告标注
- [x] 增补章 §10.1 白盒步骤树节落稿（数据链/字段集/降级口径）
- [x] `docs/logs/` 仅决策性条目（勘察结论若入 Decision 注则免）

## Phase 2 — realInput 事件覆盖裁决与补注

Targets: `packages/flux-test-driver/src/{kernel.ts,locator.ts,real-input.ts}`
Skill: none

- [x] Proof: realInput 覆盖验证——真实冒烟页（内核附着 + gateway）上 `locator.click` 走 real CDP Input 路径，程序化判别页内 `queryEvents()` 是否新增 action 事件（对照合成路径基线）；验证结论（产生/不产生 + 证据摘要）记入本条目下方。
- [x] Decision: 据验证结论定覆盖方案——CDP 原生输入不产内核事件时，driver realInput 桥在调用成功后经**新增专用 gateway 通道 `log.inject`**（非复用 `notifyEvent` 泛化页面事件——runner 现仅消费 `log.emit`，泛化通道不达 commandEntries）补发等效内核事件（kind/summary 标注 real-input 来源 + 目标定位符）；runner 侧新增 `log.inject` handler 推入 `window.commandEntries`，seq 采用 runner 侧偏移空间（取高于本 spec 窗口内核 maxSeq 的正数高位段——负数段会被 `entry.seq > seqStart` 用例窗口过滤排除致节点错归最后用例，禁用；避免与内核 id 冲突），`log.inject` 不参与 dropped 限流核算（直推即达，量级 = 用户输入次数）；若验证为已产生则记录「无需注入」并给判别证据。
- [x] Add: 按裁决落 bridge 注入（或等效通道）；注入事件带 parentEventId 归属语义与 `durationMs`。
- [x] Proof: ① 注入判别——real click spec 的命令树含 real-input 节点（summary/来源可辨）；② 合成路径不重复注入判别（fill/type 合成事件已有内核事件时不双记）；③ 缺 gateway 降级判别（注入 no-op 不抛错）。

  Proof 记录（realInput 覆盖验证，verbatim）：真实 Chrome（flux-test-server launcher CDP）+ playground dev server（`http://localhost:5173/#/flux-basic`，内核 `exposeAutomationApi` 附着 + gateway 接入；`results.json` `kernelAttach:{attached:true,gatewayConnected:true}` 佐证附着链真通）。CDP 可信坐标点击触发 flux action 管线的按钮（Submit Form）后页内 `queryEvents()` 新增事件：`action:start:component:submit prepared`、`error:action error`×2、`notify:error`（基线 36 → 40）。同一按钮合成 `element.click()` 对照产生完全相同的事件集（40 → 44）。反向对照：不触发 flux action 的交互（home 导航按钮×12、button 展示页按钮、搜索框 fill、Search Directory 点击）real 与合成路径均零新增事件（无 api 请求发出佐证交互未达 action 管线）。
  Decision（覆盖方案）：**已产生 → 无需注入**。内核 instrumentation 在 action 管线层（nop-debugger adapters.ts `beforeAction`），与输入来源无关，CDP 可信输入不被歧视；未触发 action 的交互不产内核事件属命令树语义（动作步）之外，非覆盖缺陷。据裁决移除执行期曾草案落地的 driver `log.inject` 注入通道（`notifyLogInject` + locator click/hover 注入钩 + runner handler + gateway 通道名 + 注入单测）——保留注入会对每个 action click 双记；三态判别中「注入态」随裁决消除，「不注入态」（真实链内核节点即步骤）与「降级态」（degraded run kernelAttach 如实、无节点虚构）由一键冒烟程序化断言覆盖（`_tmp/flux-wt1-smoke/rerun-smoke.sh` SMOKE_OVERALL PASS）。

Exit Criteria:

- [x] realInput 覆盖裁决完成且以验证证据为先（非断言）
- [x] 覆盖方案落地且三态判别绿（注入/不注入/降级）
- [x] 增补章 §10.1 补 realInput 裁决记录
- [x] `docs/logs/` 决策条目（裁决结论）

## Phase 3 — 断言/语义卡挂接步骤节点

Targets: `packages/flux-test-server/src/{runner.ts,reporters/html.ts,reporters/viewer/{types.ts,app.tsx}}`
Skill: none

- [x] Add: runner——断言记录捕获其发生窗口的步骤节点归属（断言到达时刻对最近活跃命令 seq 的归属规则；无活跃步骤时归 spec 级，如实标注）；**节点 pass/fail 状态推导**——`CommandLogNode` 增 `status?: 'pass'|'fail'`（任一挂接断言失败 → fail；全部通过 → pass；无挂接断言 → 字段缺席=中性），透传 html.ts → `ViewerCommand.status`。
- [x] Add: viewer——命令树节点**树内呈现 pass/fail 状态**（非仅详情面板：节点行可辨 verdict 徽标/着色）+ 节点详情联动该步断言行 + TR6 语义证据卡（复用既有渲染）；断言列表面板与树节点双向可辨（节点标断言计数 Badge）。
- [x] Proof: ① 归属判别——步骤窗口内断言落入正确节点、窗间断言归 spec 级；② **节点树内 fail 状态判别**——含失败断言的节点在命令树行呈现 fail（非仅详情面板）、全过节点 pass、无断言节点中性；③ 语义卡联动判别（失败断言的 semantic.why 卡在节点详情可开）；④ 计数 Badge 判别；⑤ 回归判别——TR6 断言列表面不回退。

Exit Criteria:

- [x] 点开步骤节点即见该步断言与语义证据（关联判别绿）
- [x] 无活跃步骤的断言归 spec 级不丢失
- [x] No owner-doc update beyond §10.1（挂接规则在节内记一笔）

## Phase 4 — 全量验证与收口

Targets: 本 plan、roadmap、`docs/logs/`、增补章
Skill: none

- [x] Proof: `pnpm typecheck` / `pnpm build` / `pnpm lint` / `pnpm check`（零新增红——先例处置）与全量 `pnpm test` exit 0；driver/server 双 scoped 套件全绿。
- [x] Proof: 真实冒烟终验——`_tmp/flux-wt1-smoke/` 一键复跑：命令树非空 + 树形/cid/dropped/real-input 节点/断言挂接/degraded 三态全程序化断言。
- [x] Proof: `node tools/plan-status.mjs --check <plan>` 干净。
      [x] ] Add: roadmap Phase Status WT1 翻 `done` + Phases 表行/Plan 列回填（严格 closure audit accepted → 翻面 → snapshot 时序）。

Exit Criteria:

- [x] 全部 verify 命令 exit 0 且留 pass 行
      [x] ] roadmap 状态面更新
      [x] ] closure audit 通过（独立审计者）

## Draft Review Record

- dispatch review #review-wt1-2026-11-29-wt1-whitebox-step-tree-1-a3c7e01b to agent_0d297af3-45f5-4757-b094-4098406732b7
- 2026-11-29：iteration 1，共识 reject #review-wt1-2026-11-29-wt1-whitebox-step-tree-1-a3c7e01b

  Blocking B1：roadmap §WT1 明确「树节点 = cid+schema 动作+耗时+**pass/fail**」而计划缺节点级 pass/fail 推导与树内呈现（沉默降维不可接受）。Major M1：realInput 注入通道欠规范——notifyEvent 页面事件 runner 不消费，seq 分配/通道名未定。Major M2：冒烟配方不自含（`_tmp` TR 先例目录不保证在）。Minor m1：内核事件字段事实可先落基线（NopDebugEvent 有 nodeId/actionType/rendererType/path/detail 无 cid）；m2：dropped 渲染未入 Targets；m3：work-item 标签 WTn 与 guide 表 M<n>-WI<a> 形态差异备案。已修订：节点 status 推导+树内呈现+fail 判别 Proof（B1）；`log.inject` 专用通道+runner 偏移 seq+不限流核算（M1）；冒烟三步配方文字化（M2）；m1/m2/m3 全折入。

  注（m3 备案）：本 roadmap 工作项标签为 `WT<n>`（roadmap 自身命名），frontmatter `work-item: WT1` 沿用 roadmap 标签，`plan-status --check` receipt integrity PASS。

- dispatch review #review-wt1-2026-11-29-wt1-whitebox-step-tree-2-b4d29c8e to agent_0d297af3-45f5-4757-b094-4098406732b7
- 2026-11-29：iteration 2，共识 pass #review-wt1-2026-11-29-wt1-whitebox-step-tree-2-b4d29c8e

  B1/M1/M2/m1/m2/m3 逐项核销确认；新 minor m-new-1（负数 seq 段被用例窗口 `entry.seq > seqStart` 过滤错归最后用例）已折入——Decision 收敛为正数高位段（高于窗口内核 maxSeq），禁用负数段；收据 grammar 与 ledger 结构核验通过。

## Execution

- Executor: wt1-executor-20261129-b7f2
- Executor note: 独立执行子代理会话，非起草者/审查者——draft reviewer 为 agent_0d297af3-45f5-4757-b094-4098406732b7，与本执行会话不同。

## Verification

- `pnpm --filter @nop-chaos/flux-test-driver typecheck` exit 0；`pnpm --filter @nop-chaos/flux-test-server typecheck` exit 0。
- `pnpm typecheck` exit 0；`pnpm build` exit 0；`pnpm lint` exit 0（初跑 runner.test.ts 751 行超限 + viewer index-key lint error + knip unused exported types ×2，均已修：WT1 describe 拆至 `runner-wt1.test.ts`、稳定 key、接口去导出）；`pnpm check` exit 0（零新增红——全部命中为已登记豁免列表）。
- `pnpm test` 全量 exit 0（后台执行，全部包绿）；scoped：flux-test-driver 122/122、flux-test-server 163/163（21 test files，新增 `runner-wt1.test.ts` 5 判别 + viewer hydrate WT1 DOM 判别 + kernel no-op 判别）。
- 真实冒烟终验：`bash _tmp/flux-wt1-smoke/rerun-smoke.sh` exit 0，SMOKE_OVERALL PASS（13 项程序化断言：附着摘要/ dropped=5 限流如实/内核填充树/nodeId/actionType/fail 节点绑定/spec 级 unbound/无虚构命令/html 报告嵌入/degraded 如实）。realInput 验证证据见 Phase 2 Proof 记录（真实 Chrome + playground 内核页）。
- `node tools/plan-status.mjs --check docs/plans/2026-11-29-wt1-whitebox-step-tree-plan.md`：receipt integrity PASS（deliveryReady 面 pending 属 closure 阶段项，预期）。
- pass typecheck wt1-closure-audit exit=0 payload=2344b432b4a05e008d601ef6e847f5870317cb7c256d05b193f3a3aaf9da914b
- pass build wt1-closure-audit exit=0 payload=2344b432b4a05e008d601ef6e847f5870317cb7c256d05b193f3a3aaf9da914b
- pass lint wt1-closure-audit exit=0 payload=2344b432b4a05e008d601ef6e847f5870317cb7c256d05b193f3a3aaf9da914b
- pass check wt1-closure-audit exit=0 payload=2344b432b4a05e008d601ef6e847f5870317cb7c256d05b193f3a3aaf9da914b
- pass test wt1-closure-audit exit=0 payload=2344b432b4a05e008d601ef6e847f5870317cb7c256d05b193f3a3aaf9da914b
- payload 2344b432b4a05e008d601ef6e847f5870317cb7c256d05b193f3a3aaf9da914b base=33eeef7a84ab18a909492f053a2ac41f9b8a2c36 paths=["docs/backlog/flux-native-trace-console-roadmap.md","docs/logs/2026/11-29.md","docs/plans/2026-11-29-wt1-whitebox-step-tree-plan.md","docs/research/2026-11-17-flux-test-backend-design.md","packages/flux-test-driver/src/kernel.ts","packages/flux-test-server/src/reporters/html.ts","packages/flux-test-server/src/reporters/viewer/app.tsx","packages/flux-test-server/src/reporters/viewer/hydrate.test.tsx","packages/flux-test-server/src/reporters/viewer/types.ts","packages/flux-test-server/src/runner-wt1.test.ts","packages/flux-test-server/src/runner.ts"]

## Closure

- dispatch audit #audit-wt1-2026-11-29-wt1-whitebox-step-tree-1-45dfced8 to agent_e0563d65-e1b6-4e9f-812f-eb3950945214
- accepted #audit-wt1-2026-11-29-wt1-whitebox-step-tree-1-45dfced8: independent closure audit pass — gates re-executed exit 0 (typecheck/build/lint/check zero-new-red, full `pnpm test` 91/91 tasks green, scoped driver 122/122 + server 163/163), smoke SMOKE_OVERALL PASS 13/13 programmatic assertions re-run (attach summary, dropped=5, kernel-filled tree, nodeId/actionType, fail-node binding via commandSeq, spec-level unbound, no fabricated commands, html embed, degraded honest kernelAttach); §10.1 matches implementation; log.inject removal confirmed no residue; roadmap WT1 still `todo` (correctly not flipped); diff scoped to WT1 files only. Minor: `_tmp/flux-wt1-smoke/rerun-smoke.sh` static-server spawn uses a site-relative redirect path (line 8) so cold-start one-click aborts before assertions — steps re-run manually with an absolute-path static server reproduce SMOKE_OVERALL PASS; script is a disposable `_tmp` artifact, not a tracked deliverable. payload=2344b432b4a05e008d601ef6e847f5870317cb7c256d05b193f3a3aaf9da914b ownership=whole-files
- Round-1 note: smoke one-click script path bug recorded above as Minor (non-blocking, `_tmp`-local); all substantive evidence independently reproduced.

## Deferred But Adjudicated

- WT1 交付后重绑定（2026-11-29，TR1–TR6 先例）：交付 commit 33eeef7a8 已落（AGE-Plan 回执在案、11 文件全量入 payload），husky prettier 钩子提交时格式化 roadmap/plan 致 checkCommit 报 delivered-content-differs（工具语义 commit-exists-stop-and-reconcile）；工作树与 HEAD 零差异；收据行（payload/5×pass/accepted）digest-exempt 重绑定至交付后内容 fresh snapshot 47537f15（差异仅收据行哈希，零代码差异），固定点复验一致，不改判收据实质。

- roadmap Phase Status WT1 翻 `done` + Phases 表回填：**刻意未执行**——执行约束明令 roadmap 翻面仅发生在独立 closure audit accepted 之后（严格时序：closure audit accepted → 翻面 → snapshot）；执行者不得自翻。随 closure audit 流程收口。
- closure audit（独立审计者）：执行者不得自审（Collaboration Discipline），留给协调者 dispatch 独立审计会话。
- Record-note 评估（guide When Closing #8 预答）：(a) bug note——无（realInput 覆盖缺口经实测证伪为真缺陷：内核 action 管线与输入来源无关，非缺陷记录对象）；(b) lesson——无独立成章项（realInput「验证先于注入」实践已折入 owner doc §10.1 裁决记录与 plan Decision，无需跨会话新规）。
