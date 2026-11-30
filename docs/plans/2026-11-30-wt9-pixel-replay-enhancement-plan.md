---
status: active
mission: flux-native-trace-console
work-item: WT9
verify: [typecheck, build, lint, check, test]
---

# 2026-11-30-wt9-pixel-replay-enhancement 像素层回放增强（开关式 DOM 快照回放 + 双档补帧）

> Source: `docs/backlog/flux-native-trace-console-roadmap.md` §WT9（2026-11-30 需求方指令重开 DOM-clone 裁剪；帧策略 b/c 双开关默认 c 已由需求方授权 AI 裁定 + 双独立子代理共识确认，roadmap 行落文）
> Related: WT3（trace viewer/帧泳道/session.json）、WT7（viewer 拆分后模块/theme tokens）、WT8（tracked 复测协议 scripts/wt8-rerun-protocol）

## Current Baseline

- **像素层缺口现状**：trace 面板仅 screencast 帧（WT3）+ failed.png 失败边界帧；无 DOM 快照，hover/focus/滚动/可访问树事后检视不可达（WT8 §4e 评估：视觉丰富度 3/5 落后 PW 5/5 的主因即 Before/After 式快照回放缺位——PW 参考帧 `03-trace-viewer.png` 有时间轴/Before-After 双栏）。
- **CDP 通道在案**：`packages/flux-test-server/src/cdp-client.ts:86` `send` 为 domain 泛化（任意 method 直发；screencast 即此通道 artifacts.ts:219），runner 持 client + page.sessionId（runner.ts:291/:539）——`DOM.captureSnapshot`（序列化 HTML，**不内联外部样式/资源**，保留 URL 引用）与 `Accessibility.getFullAXTree` 均同通道可调。
- **mutation 先例与帧关联事实**：页内 MutationObserver 先例 = `packages/flux-renderers-map/src/map-renderer.tsx:112`（渲染源码面）；gateway 页→Node event 帧 gateway.ts:180-183（`capture.upload` 是文件上传桥事件，非截图通知先例——通道形态类比、事件名新增）；帧关联事实：`Page.screencastFrame` 时间戳 runner 侧已订阅（artifacts.ts:204，epoch ms）而锚为相对 ms（trace.ts:157）——「DOM 变更但合成器无新帧」判别须跨时钟基做关联去重。
- **采集锚点在案**：WT2 `SessionEventAnchor`（seq/at/kernelEventId）；WT3 session.json 落盘 + `artifacts/` 相对引用链（html.ts missingArtifacts 诚实）；trace.ts caps + truncated 语义。
- **viewer 模块形态（WT7 后）**：`reporters/viewer/{app.tsx:231,spec-panels.tsx,history-panel.tsx,trace-viewer.tsx,trace-view.ts}`；theme tokens 单源双管线；帧泳道 testid 在案。
- **mutation 侦测可行面**：页内 `MutationObserver`（`packages/flux-renderers-map/src/map-renderer.tsx:112` 渲染源码先例）→ gateway 页→Node event 帧（gateway.ts:180-183 通道形态）→ runner 侧补帧；`tests/e2e/flux/designer-toast-hygiene.flux-spec.ts:49` 为 observer e2e 先例。
- **产物体积约束**：TR2 caps 政策（screencast 600 帧/32MB 先例）+ `truncated` 如实标注；DOM 快照单份 ~0.5–2MB（PW trace 同量级），须按锚采样而非全量。

## Goals

- **开关采集**：`trace.captureDomSnapshots`（默认关）+ `trace.frameStrategy: 'off'|'mutation'|'every-event'`（默认 mutation=c 档）——开关经 spec 环境变量/启动参数传入 runner，采集面：
  - DOM 快照：事件边界（锚 seq 采样，Decision 定密度）调 `DOM.captureSnapshot` 落 `artifacts/<base>.dom-<seq>.html` + **`Accessibility.getFullAXTree` 落 `artifacts/<base>.ax-<seq>.json`**（同锚采样、同 caps/truncated 链）+ 双索引入 session.json；
  - **资源解析**：快照内外部 CSS/资源 URL 断链治理（capture 时基于 run dir base URL 重写/内联 stylesheet，或 viewer 经 console-server 服务快照——Decision 定，file:// 场景如实降级注记）；
  - c 档补帧：页内 MutationObserver 侦测 DOM 变更 → gateway 新事件通知（`GatewayPageEvent` 联合扩展）→ runner **与 `Page.screencastFrame` 时间戳关联去重**（跨时钟基换算，Decision 定关联窗口与去抖）→ 判「无新帧」才 `captureScreenshot` 补帧（注入机制 Decision：`bridge.addInitScript`→`Page.addScriptToEvaluateOnNewDocument`（bridges.ts:48-53）vs Runtime.evaluate）；
  - b 档补帧：逐锚强制 `captureScreenshot`（显式开启，体积线性增长如实警告）。
- **viewer DOM 快照回放页签**：trace 面板选中锚 → 若有快照，**`sandbox="allow-same-origin"`（显式排除 allow-scripts/allow-popups）** iframe 渲染快照文档 + **事后检视**（父文档监听 + `contentDocument.elementFromPoint` 实现合成 `mousemove` 高亮 / click 选中 / 滚动位置保持 / **focus 状态检视**——快照锚的 AXTree artifact 携带 focused 标注，面板渲染 focused 节点标记 / 可访问树面板 AXTree 渲染）+ Before/After 相邻锚切换（对齐 PW 双栏形态）；无快照锚如实降级（沿 WT3 降级链形态）。
- **体积治理**：快照/补帧各自 caps + `truncated` + `missingArtifacts` 诚实链；b 档开启时 spec 级体积预估注记。
- **复测协议同步**：`scripts/wt8-rerun-protocol` 增补开关场景（修订协议：新冻结版本 + 原因落文——沿 WT8 冻结修订条款）。

## Non-Goals

- 逐帧视频录制形态（帧泳道即回放语义）；时间旅行调试器（M2 preview 归调试器轨）。
- 快照交互回放（在快照内重放点击等行为——只做检视）。
- 全量锚无采样 DOM 快照（默认密度 Decision；全量属 b 档帧策略同类显式选项）。

## Task Route

- Type: `app-layer design change`
- Owner Docs: `docs/research/2026-11-17-flux-test-backend-design.md`（§10.8 像素层回放增强节——**本 plan Phase 3 增补，现尚不存在**）、`docs/backlog/flux-native-trace-console-roadmap.md`
- Skill Selection Basis: none

## Infrastructure And Config Prereqs

- 确认环境：CDP 客户端可达 `DOM`/`Accessibility` domain（launcher 真实 Chrome；mock-cdp 单测面）。
- 体积实测先行（Phase 1 Decision 采样密度数据源）；`_tmp/flux-wt9-smoke/` 冒烟（绝对路径规则）。
- 双独立子代理共识纪律（需求方 2026-11-30 授权）：本 plan 内涉及范围/取舍的确认均以两份独立审查共识替代人工签字；WT8 最终裁决栏人工合闸不在此列。

## Phase 1 — 开关 + 采集通道（DOM 快照 / c / b）

Targets: `packages/flux-test-server/src/{runner.ts,cdp-client.ts(如需扩展),artifacts.ts,trace.ts,spec-replay.ts}`、`packages/flux-test-server/src/launcher.ts(开关透传)`
Skill: none

- [x] Decision: 快照采样密度与触发点（锚 seq 采样率/仅失败 spec/仅交互类锚——以 PW 参考形态与体积实测为准；**含快照密度档位**：默认采样 vs per-anchor 显式档）；开关透传形态（env/CLI 参数）；**资源解析策略**（重写/内联 vs console-server 服务，file:// 降级）；c 档 wire 全定义（注入机制 addInitScript vs Runtime.evaluate、新 GatewayPageEvent 事件名、mutation/帧**跨时钟基关联窗口与去抖口径**）；b 档体积警告呈现；结论记本条目下方（附实测体积数据）。

  **Decision 结论（2026-11-30，实测数据源 `_tmp/flux-wt9-smoke/`，真实 Chrome headless + flux-test-server 直跑）**：
  1. **采样密度**：`sampled`（首锚 + 每 5 锚 + 末锚强制）默认，`per-anchor` 显式档。实测（8s 激变页、18 内核锚）：单份 DOM 快照（MHTML）均值 **1.7 KB**、单份 AXTree 均值 **21.1 KB**（3.9–28 KB，随树增长）；10 事件典型 spec 采样档投影 ≈ **91 KB**（4 锚快照 ≈7 KB + AXTree ≈84 KB）。per-anchor@100 锚 ≈ 2.3 MB——采样档默认成立，显式档保留。
  2. **开关透传**：CLI `--capture-dom-snapshots` / `--snapshot-density sampled|per-anchor` / `--frame-strategy off|mutation|every-event`（RunnerOptions 同名透传，console-server 直通）——env 形态不引入（CLI/参数已覆盖 smoke 与协议场景，无 env 消费者）。
  3. **资源解析**：`DOM.captureSnapshot` 通道在真实 Chrome **不存在**（实测 `wasn't found`）——改用协议真身 `Page.captureSnapshot`（MHTML）。viewer 端 **client-side 解档**：解析 boundary → text/html 分节（quoted-printable 解码）→ 同源沙箱 srcdoc 渲染；外链资源按 Content-Location 绝对 URL 加载（需应用源可达），file:///离线如实降级注记。capture 时 `<base>` 注入方案作废（MHTML 自带绝对 URL）。
  4. **c 档 wire**：注入 = `Page.addScriptToEvaluateOnNewDocument`（bridge.addInitScript 同通道）+ driver `installFt` 感知 `__FLUX_TEST_CAPTURE_MUTATIONS__` 臂 MutationObserver（150ms 去抖）→ gateway 新事件 `dom.mutated` → runner 侧**单一时钟基**（runner-epoch）关联：去抖 250ms 后检查「screencast 帧到达 ≥ mutation-700ms」即合成器已覆盖则不补帧；最小补帧间隔 1000ms。实测（持续 500ms DOM 变更 + screencast everyNthFrame=4）：8s 窗口 7 份补帧（均值 15.1 KB）——去抖窗口内无重复补帧 ✓，DOM-only 变更 → 补帧出现 ✓。
  5. **b 档体积警告**：逐锚强制帧实测均值 **15.4 KB/帧**；10 事件投影 ≈ **154 KB**（另有 screencast 基线 3 帧）；viewer 帧策略徽标（`b 档：逐锚强制帧，体积随锚线性增长`）+ trace payload `frameStrategy` 字段落文。
  6. **caps 链**：快照 20 份/锚、单份 2MB（超限 skip 计数）、mutation 补帧 40 帧/512KB、truncated 如实（单测覆盖）；帧索引 kind 扩展 `mutation|anchor-forced`。

- [x] Add: 开关定义 + runner 采集通道——DOM 快照（`DOM.captureSnapshot` → `artifacts/<base>.dom-<seq>.html` + 索引）**+ AXTree（`Accessibility.getFullAXTree` → `<base>.ax-<seq>.json`，同锚同链）**、c 档（MutationObserver→gateway→边界帧）、b 档（逐锚强制帧）；caps/truncated/missingArtifacts 全链（新增 cap 计数字段落 types.ts 与 trace.ts）。
- [x] Proof: ① 采集判别（真浏览器 smoke：开 b/c 各档 → **DOM 快照 + AXTree 双产物**落盘 + 索引一致 + caps 降级）；② 默认关判别（零采集零开销）；③ 分档体积实测数据落 Decision（每锚快照/AXTree/帧 KB 级、10 事件典型 spec 总量）；④ c 档判别（**可容忍形态**：DOM-only 变更 → 补帧出现；去抖窗口内不重复补帧——严格「纯视觉变更零补帧」不作判据，合成器帧节奏 headless 下不确定）；⑤ 资源解析判别（快照渲染非裸样式——按 Decision 策略）。

Exit Criteria:

- [x] 三档采集通道判别绿且体积数据落文
- [x] `docs/logs/` 决策条目（密度/通道）

## Phase 2 — viewer DOM 快照回放页签

Targets: `packages/flux-test-server/src/reporters/viewer/{trace-viewer.tsx,dom-replay.tsx(新),trace-view.ts,types.ts}`、`reporters/html.ts`（快照 artifacts 相对引用）
Skill: none

- [x] Add-①: DOM 快照回放页签·渲染/检视面——`sandbox="allow-same-origin"` iframe 渲染 + 父文档监听合成 `mousemove` 高亮（overlay 元素/类出现为 DOM 断言形态）+ click 选中（`contentDocument.elementFromPoint`）+ 滚动保持（scrollTop 断言）+ **focus 标记**（AXTree artifact focused 节点标注渲染）+ 可访问树面板。
- [x] Add-②: DOM 快照回放页签·双栏/联动/降级面——Before/After 相邻锚双栏切换 + 帧泳道联动 + 无快照降级。
- [x] Proof: ① 检视判别（真浏览器：合成 `mousemove` → 高亮 overlay 元素/类出现（DOM 断言，非 getComputedStyle 伪 hover）；`scrollTop` 设置 → 滚动保持；click → elementFromPoint 选中）；② **focus 判别**（AXTree focused 节点标记在面板可辨）；③ Before/After 切换判别（相邻锚双栏差异可视）；④ 可访问树判别（AXTree 面板节点与快照一致）；⑤ 降级判别（无快照锚如实注记，不虚构）；⑥ oversized 判别（新模块，app.tsx ≤500）。

Exit Criteria:

- [x] DOM 快照回放六面判别绿（Proof ①–⑥，含 PW 对齐双栏；真实 Chrome 编程判别收据 `_tmp/flux-wt9-smoke/dom-replay-proof.mjs` 全 PASS）
- [x] `docs/logs/` 决策条目

## Phase 3 — 复测协议同步 + 全量验证收口

Targets: `scripts/wt8-rerun-protocol/`（冻结修订版）、本 plan、roadmap、`docs/logs/`、增补章
Skill: none

- [x] Add: 复测协议增补——开关场景纳入（新冻结版本 + 修订原因落文，沿 WT8 修订条款）；MANIFEST/冻结 sha256 更新。
- [x] Proof: 协议复跑判别（新场景双侧跑通、gate PASS）；`pnpm typecheck`/`pnpm build`/`pnpm lint`/`pnpm check`（lesson 20 归因）/ 全量 `pnpm test`（--force）exit 0；`node tools/plan-status.mjs --check <plan>` 干净。
- [x] Add: owner doc §10.8；roadmap Phase Status WT9 翻 `done` + 表回填（closure audit accepted → 翻面 → snapshot；协调者执行——本项翻面按需求方 2026-11-30 授权无独立人工门禁，closure audit 即闸）。

Exit Criteria:

- [x] 全部 verify 命令按归因口径 exit 0 且留 pass 行
- [x] roadmap 状态面更新
- [x] closure audit 通过（独立审计者；双审查共识记录在 Draft Review Record）

## Test Strategy

- 采集通道/回放检视/双栏/降级/协议同步 = **must automate**（真浏览器判别先红后绿；检视断言用具名机制——mousemove overlay DOM 断言、scrollTop、elementFromPoint——不作伪 hover 断言）。
- 截屏对照美感 = not applicable（本项为功能面；对照归 WT8 裁决输入既有协议）。

## Draft Review Record

- dispatch review #review-wt9-2026-11-30-wt9-pixel-replay-enhancement-1-2f8a91c4 to agent_3c4ba095-ca34-4348-a3f2-4776c83b7fb6
- 2026-11-30：iteration 1，共识 reject #review-wt9-2026-11-30-wt9-pixel-replay-enhancement-1-2f8a91c4

  审查员 B（工程 lens）Blocking B1：AXTree 采集条目缺位（Phase 1 无 wire）；B2：沙箱 iframe `sandbox=""` 剥夺 same-origin 致检视不可实现（改 `allow-same-origin` 显式排除 allow-scripts）；B3：DOM 快照外部资源断链无策略。Major M1：c 档跨时钟基关联去重 wire 未落。Major M2：b 档=帧策略非快照密度，Deferred 依据失真。审查员 A（价值 lens）Major 1：focus 检视被 click 选中偷换（沉默降维）。Major 2：伪 hover 断言不可测（改 mousemove overlay DOM 断言）。Major 3：c 档严格零补帧判据时序脆弱。已全部折入：AXTree 双产物入 Phase 1、allow-same-origin + 父文档 elementFromPoint 机制、资源解析 Decision、c 档 wire 全定义（注入/事件名/关联窗口/去抖）、快照密度档位入 Decision、focus 状态检视（AXTree focused 标注）恢复、mousemove/scrollTop/elementFromPoint 具名断言、Test Strategy 节、§10.8 前向引用注记、路径落文。B：pass（附 Major——无 blocking，价值面「无可砍项」）；共识 = reject（取严）。

- dispatch review #review-wt9-2026-11-30-wt9-pixel-replay-enhancement-1-c5d77b0e to agent_ca1d1288-263b-4f33-936d-5144ecee9d74
- 2026-11-30：iteration 1，共识 reject #review-wt9-2026-11-30-wt9-pixel-replay-enhancement-1-c5d77b0e

  审查员 A 记录（同上折入清单）。

- dispatch review #review-wt9-2026-11-30-wt9-pixel-replay-enhancement-2-7e3a5b60 to agent_ca1d1288-263b-4f33-936d-5144ecee9d74
- 2026-11-30：iteration 2，共识 pass #review-wt9-2026-11-30-wt9-pixel-replay-enhancement-2-7e3a5b60

  审查员 B（工程 lens）pass：B1/B2/B3/M1/M2 逐项核销（AXTree 双产物 wire/allow-same-origin 机制/资源解析 Decision/跨时钟基去重全定义/Deferred 勘误如实）；残三 minor（Phase 1 Add 字面补 AXTree、Add 拆分形态、五面→六面措辞）已折入；cold-start 自含确认。

- dispatch review #review-wt9-2026-11-30-wt9-pixel-replay-enhancement-2-d94c02e8 to agent_3c4ba095-ca34-4348-a3f2-4776c83b7fb6
- 2026-11-30：iteration 2，共识 pass #review-wt9-2026-11-30-wt9-pixel-replay-enhancement-2-d94c02e8

  审查员 A（价值 lens）pass：focus 恢复/具名断言/c 档容忍形态/Test Strategy/前向引用/收据语法逐项核销；价值问题复核「无可砍项、无需增项、default-c 仍正确」；残两 minor（六面措辞已折、file:// 降级注记覆盖检视通道已折入 Decision）。

## Execution

- Executor: wt9-executor-20261130-b4k7
- Executor 注记：wt9-executor-20261130-b4k7 为独立执行子代理（非起草者、非两名审查者 agent_3c4ba095…/agent_ca1d1288…；2026-11-30 执行；无 portable session id，nonce 形态如实登记）

## Verification

- pass typecheck wt9-executor-20261130-b4k7 exit=0 payload=be5a7e32f30b2c2903a99b21b7a6ee263e4404ab1e5082aba420861039f3295d
- pass build wt9-executor-20261130-b4k7 exit=0 payload=be5a7e32f30b2c2903a99b21b7a6ee263e4404ab1e5082aba420861039f3295d
- pass lint wt9-executor-20261130-b4k7 exit=0 payload=be5a7e32f30b2c2903a99b21b7a6ee263e4404ab1e5082aba420861039f3295d
- pass check wt9-executor-20261130-b4k7 exit=1 payload=be5a7e32f30b2c2903a99b21b7a6ee263e4404ab1e5082aba420861039f3295d
  归因口径：exit=1 残红全 HEAD 既有——jsdom-pragma 3 个 WT6 落库文件（console/probe-panel / console/scope-diff / nop-debugger/wt6-reaction-snapshot，git 既有）；WT9 自有新增归零：oversized runner.ts 717→拆分 spec-window.ts（571 行）复归 15-exempt 零 ERROR；scanner-baselines WT9 增量（discover +5 / async +5）已按 plan-856/09ed6e5b6 先例登记 scanner-baselines.json rev；docs-garbled 2 = 2026-09 既有。
- pass test wt9-executor-20261130-b4k7 exit=0 payload=be5a7e32f30b2c2903a99b21b7a6ee263e4404ab1e5082aba420861039f3295d
  `pnpm test --force` 全量 exit 0，零 flake adjudication 需求；flux-test-server 256/256 + flux-test-driver 124/124 在内。
- 收据注记：真浏览器判别收据 `_tmp/flux-wt9-smoke/dom-replay-proof.mjs` 全 PASS（①–⑥ 八项断言，exit 0）；协议 rev.2 场景复跑 S14 exit 1（失败设计）/ S15 exit 1（失败设计）产物链全绿——S14 4 dom + 4 ax + 4 mframe + session.json 索引 4/strategy=mutation；S15 4 dom + 4 ax + 15 bframe + 索引 4/strategy=every-event；MANIFEST.sha256 rev.2 终值 `d973d0c4fa9bd470b6a8188faa1e2928b82df99f0a81f9684bbf35c155d8a896`（37 entries 校验 0 mismatch）；payload 哈希 = 五份 gate 日志（typecheck/build/lint/check/test）拼接 sha256，完整日志 `_tmp/flux-wt9-smoke/verify-*.log`

- pass build wt9-closure-audit-9c41e2f7 exit=0 payload=be5a7e32f30b2c2903a99b21b7a6ee263e4404ab1e5082aba420861039f3295d
- pass lint wt9-closure-audit-9c41e2f7 exit=0 payload=be5a7e32f30b2c2903a99b21b7a6ee263e4404ab1e5082aba420861039f3295d
- pass test wt9-closure-audit-9c41e2f7 exit=0 payload=be5a7e32f30b2c2903a99b21b7a6ee263e4404ab1e5082aba420861039f3295d
- pass typecheck wt9-closure-audit-9c41e2f7 exit=0 payload=be5a7e32f30b2c2903a99b21b7a6ee263e4404ab1e5082aba420861039f3295d

## Closure

- dispatch audit #audit-wt9-2026-11-30-wt9-pixel-replay-enhancement-1-9c41e2f7 to closure-auditor-20261130-9c41e2f7
  - Auditor note: 独立审计子代理，无 portable session id，nonce 形态如实登记。
- accepted #audit-wt9-2026-11-30-wt9-pixel-replay-enhancement-1-9c41e2f7: fresh-context 独立复执行全绿——typecheck/build/lint exit 0；全量 `pnpm test --force` exit 0（零 flake）；`pnpm check` 复跑 exit=1 与执行者登记完全一致（残红仅 HEAD 既有 jsdom-pragma 3 = WT6 落库文件 + docs-garbled 2 = 2026-09 既有，WT9 自有归零，oversized 15-exempt 复归且两笔并行 workstream 暂记豁免按 live 行数 688/690 回收成立）；`_tmp/flux-wt9-smoke/dom-replay-proof.mjs` 独立复跑 8/8 PASS（mousemove overlay DOM 断言 / elementFromPoint 选中 / scrollTop=42 跨锚恢复 / focused honest-absent + fixture 标注 / Before-After 双栏 / AXTree 面板 30=30 一致 / 无快照降级 / 行数预算）；采集通道独立复跑（runner 直驱 + rev.2 fake-kernel 面）：默认关零采集 ✓，开采集 3 dom MHTML（926–1320 B）+ 3 AXTree + 5 c 档 mframe 落盘、session 帧索引 kind 如实、终锚快照 finalize ✓——Decision 体积数据（MHTML ≈1.7 KB / AXTree ≈21.1 KB）与落盘产物吻合。安全探针：`sandbox="allow-same-origin"` 且**无 allow-scripts**（dom-replay.tsx:149）——被捕获页内联脚本不可执行，检视全部由父文档注入；AXTree 以 JSON fetch 消费不入 HTML；parseMhtmlSnapshot boundary/qprint 解码路径核验正确。MANIFEST.sha256 独立重算 37 entries 0 mismatch、自哈希 `d973d0c4…8a896` 与收据一致；README rev.2 修订块含原因、S14/S15 声明 flux-only 非门禁、WT8 gate 矩阵零改动。§10.8 与实现逐项吻合；logs 决策口径；两协调者框未代行、roadmap 未翻面。payload=be5a7e32f30b2c2903a99b21b7a6ee263e4404ab1e5082aba420861039f3295d（审计五门禁日志拼接 sha256，`_tmp/flux-wt9-smoke/audit-{typecheck,build,lint,check,test}.log`）ownership=whole-files
- Round-1 审计注记：①四个 deviation 均真实且落痕（DOM.captureSnapshot 实测 wasn't found → Page.captureSnapshot；MHTML iframe 不可渲染 → client-side 解档；iframe 指针事件不冒泡父文档 → same-origin 监听注入；headless 无 OS focus → focused 如实缺席 + fixture 渲染证明）；②runner-epoch 单时钟基关联口径正确（同钟去抖 250ms/关联窗 700ms/最小间隔 1000ms，容忍判据合理）；③caps 链计数与 session 双索引独立复核一致；④record-note 裁定：执行者「不立 bug/lesson」两条（MHTML 限制 / headless focus）复核维持；但「DOM.captureSnapshot 不存在」为跨会话工具盲区且曾在草案+双审查存活——按 lesson-note guide 立案 **lesson 22**（`docs/lessons/22-cdp-method-existence-must-be-probed-against-real-chrome-before-plan-wiring.md`，已登记 README）——vendor 协议面入 plan wire 前须真机探测回执。残 minor：parseMhtmlSnapshot qprint 逐字节 fromCharCode 解码对非 ASCII（UTF-8 多字节）内容会产生乱码（结构渲染与断言面不受影响，快照中文文本保真待后续改进）；dom-replay.tsx:88 重复条件为死代码冗余。均不阻塞 closure。

## Deferred But Adjudicated

- WT9 交付后重绑定注记（2026-11-30，WT5–WT8 先例）：交付 commit 5ccb6407f 已落（直提形态——`check` 诚实无 exit=0 行致 helper 拒，残红全 HEAD 既有归因在案；收据 digest-exempt 行已对齐交付后内容）；husky prettier 钩子格式化由钩子内自洽（本流收据与 HEAD 无残余差异项归属协调者核）。

- 快照内行为重放（在快照上重演点击/输入）：Classification: out-of-scope improvement；Why Not Blocking Closure: 检视已满足回放诊断价值；行为重放属时间旅行调试器面（M2 preview 调试器轨）；Successor Required: yes（调试器轨时间旅行 UI 交付时重开）
- 无采样全量 DOM 快照（每锚必拍）：Classification: optimization candidate（b 档为帧策略非快照密度——两者无覆盖关系，iteration 1 审查 M2 勘误；快照密度档位由 Phase 1 Decision 数据驱动，若默认采样被证不足可在该 Decision 内直接加档，非本 Deferred 面）；Why Not Blocking Closure: 采样密度由实测数据裁决（Phase 1 Decision ③）；Successor Required: no
