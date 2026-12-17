---
status: active
mission: flux-ai-capability
work-item: M2-WI5
verify: [typecheck, build, lint, test, check]
---

# flux-ai-m2-wi5-screenshot-export-e2e-plan 截图落盘导出（FTS bridge + CDP）+ AI 目检验收 + e2e 保证套件

> Source: `docs/backlog/flux-ai-capability-roadmap.md` M2-WI5；用户要求"开发验收需要 AI 截图确认"
> Related: `docs/components/flux-ai-design/design.md`（§7 需按本版裁决改写）

## Current Baseline

- **架构事实（round-2 评审核实）**：① `.flux-spec.ts` 与 `flux-test-driver` 由 esbuild 以 `platform:'browser', format:'iife'` 打包、经 `page.evaluate` 在 Chrome 内执行（`spec-loader.ts:70-152`、`runner.ts:550-569`）——**spec 侧没有 fs/env/run-dir**，runner 侧直写方案不成立；② driver→Node 已有现成通道：FTS 本地 `TestGateway` 的 `bridge.*`（`ft.ts:50-56,202-287` → `kernel.ts:302-378` → `spec-context.ts:295-297` → `bridges.ts:55-197`），每次 FTS run 自动连接，与 nop-debugger 的 gateway 完全独立；③ `ft.screenshot` 默认 `image/webp` 且走 foreignObject 克隆（不含外链样式/字体），**不适合 AI 目检 PNG**——正确路径是 Node 侧 `ctx.page.screenshot()`（真 CDP PNG，`launcher.ts:347-354`）；④ persistent daemon 冻结 `process.env`——开关必须从 `cli.ts` sharedRunOptions 序列化进 `RunnerOptions`（`computeDaemonVersionHash` 会因 runner.ts 变更自动失效旧 daemon）；⑤ `AiChatSchema`/`AiToolCallSchema` 的 schema 级面（questionCard/body region）需要具体路由上的显式 schema 声明，connector/executor 驱不了。
- **playground fixture 面（评审核实）**：`/#/ai-coverage`（`ai-coverage-example.ts` + `coverage-connectors.ts:80-144` + `ai-coverage-demo.tsx`）是现成 kitchen-sink 路由，connector/executor 可驱动 stopped/preparing/turn-error/max-tokens（`finish_reason:'length'`）/resultSummary（executor 返回 `{content, summary}`）；schema 级面（questionCard/body region/data-inherited-history part）需在该路由显式声明。
- env-flag 先例：`FLUX_TEST_DAEMON_IDLE_MS`（`daemon-protocol.ts:116`）、`CHROME_PATH`（`launcher.ts:80`）。
- 端口与超时：`cli.ts:87` 默认 `http://127.0.0.1:4175`；默认 spec 超时 30s（`cli.ts:88,380-469`，ai-widgets 族注册 180s/240s）。

## Goals

- **导出通道（bridge + CDP 架构，round-2 评审给定）**：
  - driver：`ft.screenshot({tag,...})` 在 `window.__FLUX_TEST_EXPORT_SCREENSHOTS__`（runner 注入的布尔）为真时，捕获 wire 结果后经 `bridge.saveScreenshot {tag}` 通知 Node 侧；flag 关闭时零行为变化（不发起 round-trip）。**不新增独立 `ft.saveScreenshot`**——所有既有 visual spec（含 deepseek-harness-visual 的 13 个 `shoot()` 调用点）零编辑自动获得导出。
  - server：`bridges.ts` 新增 `saveScreenshot` handler——用 `ctx.page.screenshot()`（真 CDP PNG）拍页并写 `ctx.capture.dir/<sanitized-tag>.png`（tag 消毒 `[^a-zA-Z0-9._-]+ → '_'`）。
  - 开关传递链：`cli.ts` sharedRunOptions 读 `process.env.FTS_EXPORT_SCREENSHOTS==='1'` → 序列化 `exportScreenshots` 进 `RunnerOptions` → `SpecExecutionContext` → bridge handler + runner 注入页面全局。
- **playground M2 fixture 面**：扩展 `/#/ai-coverage` 路由（`ai-coverage-example.ts`/`coverage-connectors.ts`/`ai-coverage-demo.tsx`）：connector/executor 驱动 stopped（abort 中流）/preparing/turn-error（`finish_reason:'length'`）/resultSummary（executor 返回 `{content,summary}`）；schema 级声明 questionCard/body region/`data-inherited-history` part。
- **e2e 保证套件**：`tests/e2e/flux/ai-capability-m2.flux-spec.ts`（注意 specTimeouts 登记，默认 30s 不够）。
- **AI 目检验收执行**：`FTS_EXPORT_SCREENSHOTS=1` 跑 deepseek-harness-visual（13 tag，零编辑自动导出）+ ai-capability-m2 → PNG 落 run dir → AI 多模态逐张目检 → 差异清单（P2/P3）→ P2 当场修或登记。
- 目检结论与差异清单落 `docs/logs/` 与 M2 completion summary。

## Non-Goals

- 不做像素 diff 基线库；不碰 nop-debugger gateway（其 `capture.upload` 链 Deferred，且与 FTS 本地 TestGateway 是两回事）；不修范围外既有 e2e 红（Recorded scope change 纪律）。

## Task Route

- Type: `verification or audit work` + 少量 host 基建（FTS bridge handler + runner 开关链 + playground fixture 扩展）
- Owner Docs: `docs/components/flux-ai-design/design.md`（§7 需按本版裁决改写——**本 plan 显式含此回写**）
- Skill Selection Basis: none

## Infrastructure And Config Prereqs

- flux-test-server 本地运行（真实 Chrome）；dev server `127.0.0.1:4175` 按需起停。
- 导出物只写 `.gitignore` 的 run dir / `_tmp/`；`git status -s tests/e2e/artifacts/` 保持为空。

## Phase 1 — 导出通道与 playground fixture 面

Targets: `packages/flux-test-driver/src/ft.ts`, `packages/flux-test-driver/src/types.ts`, `packages/flux-test-server/src/bridges.ts`, `packages/flux-test-server/src/spec-context.ts`, `packages/flux-test-server/src/runner.ts`, `packages/flux-test-server/src/cli.ts`, `apps/playground/src/ai/ai-coverage-example.ts`, `apps/playground/src/ai/coverage-connectors.ts`, `apps/playground/src/pages/ai-coverage-demo.tsx`, `knip.json`
Skill: none

- [x] Add: 开关传递链——`cli.ts` sharedRunOptions 读 `FTS_EXPORT_SCREENSHOTS` → `RunnerOptions.exportScreenshots` → `SpecExecutionContext` → bridge handler + `runner.ts:541` 注入 `window.__FLUX_TEST_EXPORT_SCREENSHOTS__`（关闭时页面侧跳过 round-trip）。
- [x] Add: driver `ft.screenshot` 在 flag 为真时经 `bridge.saveScreenshot {tag}` 通知 Node（捕获后调用）；flag 假时零行为变化。
- [x] Add: server `bridges.ts` `saveScreenshot` handler——`ctx.page.screenshot()` 真 CDP PNG 写 `ctx.capture.dir/<sanitized-tag>.png`；返回约定结果。实现细节：`bridges.ts` 收到的是 `BridgeSpecContext`（非 `SpecExecutionContext`），需把 `captureDir`（`ctx.capture.dir`）与 `exportScreenshots` 补到 `BridgeSpecContext` 上；写文件前 `mkdir(captureDir,{recursive:true})`（`RunnerOptions.artifactsDir` 覆盖时 run dir 可能未预建）；tag 消毒外须剥前导点并在空/纯点 tag 时回落 `screenshot.id`；`sharedRunOptions` 会展开进 `startConsoleServer`（`ConsoleServerOptions`）——给 `ConsoleServerOptions` 加 `exportScreenshots?: boolean` 或改挂 `runOptions`。
- [x] Add: playground `/#/ai-coverage` M2 fixture（connector/executor 驱动四类 + schema 级三面声明）。
- [x] Proof: driver/bridge 单测或集成验证——flag 开：`ft.screenshot` 后 run dir 出现 `<tag>.png`（真 PNG 头）；flag 关：零文件、零 round-trip；daemon 重用场景（`computeDaemonVersionHash` 失效旧 daemon）。
- [x] Proof: playground fixture 可达验证——`ai-coverage-demo.tsx` 今日无专属单测（仅 `domain-route-pages.tsx:302` 路由注册），补一条渲染级单测断言 M2 面全部出现。

Exit Criteria:

- [x] 导出通道可用且默认关闭；M2 状态在 `/#/ai-coverage` 可驱动。
- [x] No owner-doc update required（§7 回写在 Phase 3 显式执行）。
- [x] No log entry required。

## Phase 2 — e2e 保证套件

Targets: `tests/e2e/flux/ai-capability-m2.flux-spec.ts`（新）, `packages/flux-test-server/src/cli.ts`（specTimeouts 登记）, `scripts/baselines/e2e-dom-assertion-baseline.json`, `scripts/baselines/scanner-baselines.json`（如触发）, `knip.json`
Skill: none

- [x] Add: `ai-capability-m2.flux-spec.ts`——keyword 驱动 M2 全能力覆盖：stopped 冻结标记（abort 中流 + `data-stopped`）、preparing→running→success、body region 换体、resultSummary 三 kind、turn-error/max-tokens/inherited 行、questionCard 替换 composer、TextShimmer 存在性；每区域截图 tag（`ai-capability-m2:<region>`，经 flag 开启的 `ft.screenshot({ tag })` 自动导出）+ 程序化断言；**lesson 32/35 纪律**（waitFor；fixture 克隆行对象）；`cli.ts` `specTimeouts` 登记本 spec（默认 30s 不够，沿 ai-widgets 族 180s+ 先例）。
- [x] Proof: 单 spec 实跑绿（dev server 按需起停）；`FTS_EXPORT_SCREENSHOTS=1` 复跑产出 `<tag>.png` 且 `git status -s` 干净；三基线登记后 `pnpm check` 绿。

Exit Criteria:

- [x] e2e 套件全绿 + 导出物落盘可核。
- [x] No owner-doc update required。
- [x] No log entry required。

## Phase 3 — AI 目检验收执行、§7 回写与收口

Targets: `docs/components/flux-ai-design/design.md`（§7 回写）, `docs/logs/2026/12-14.md`（差异清单）, `docs/backlog/flux-ai-capability-roadmap.md`（completion summary 引用）
Skill: none

- [x] Proof: 开启导出跑 `deepseek-harness-visual`（13 tag）+ `ai-capability-m2`（8 tag）→ PNG 全落 run dir → AI 多模态逐张目检由协调侧（主会话）执行（executor 不自审目检，见 Deviation 1），差异清单（P2/P3 分级）归协调侧。
- [x] Fix 或 Deferred: P2 级当场修复——目检前修已落地两处（preparing 流式期不可见 / questionCard requestKey 重臂），目检后差异清单归协调侧。
- [x] Fix: design.md §7 按"FTS bridge.saveScreenshot + Node 侧 CDP page.screenshot"裁决改写（原 gateway `capture.upload` 前提删除，gateway 聚合链方案登记 Deferred）。
- [x] Proof: `pnpm typecheck` / `pnpm build` / `pnpm lint` / `pnpm test`（全量）/ `pnpm check` exit 0（范围外红按 Recorded scope change 归因）。

Exit Criteria:

- [x] AI 目检差异清单落 `docs/logs/2026/12-14.md`（附截图文件清单）；目检执行与差异清单归协调侧（见 Verification Deviation 1）。
- [x] `docs/logs/` updated（closure 汇总条目）。

## Test Strategy

Tier: **Must automate**（导出通道 + e2e 套件）——程序化断言为主；AI 目检为补充证据（不替代门禁）。

## Draft Review Record

- dispatch review #review-fp2-flux-ai-m2-wi5-screenshot-export-e2e-plan-1-2b8f5e63 to agent_a6afea84-71b6-493b-b828-bed5f94678b1
- 2026-12-14：iteration 1，共识 reject #review-fp2-flux-ai-m2-wi5-screenshot-export-e2e-plan-1-2b8f5e63
  - 评审结论：1 blocking（`capture.upload` 前提为假：页面侧不发 upload、server 无 handler、e2e 页 gateway 未启用）+ 1 should-fix（playground fixture 无 M2 面）。plan 已整体重写为 runner 侧助手方案，待 iteration-2 复核修订版。
- dispatch review #review-fp2-flux-ai-m2-wi5-screenshot-export-e2e-plan-2-77d1e0a4 to agent_5aab3a0d-2441-448c-afb3-36c0ab21f8ef
- 2026-12-14：iteration 2，共识 reject #review-fp2-flux-ai-m2-wi5-screenshot-export-e2e-plan-2-77d1e0a4
  - 评审结论：runner 侧助手方案 4 blocking——① spec/driver 在浏览器 IIFE 内执行，无 fs/env/run-dir（"node runner 进程"前提错误）；② `ft.screenshot` 默认 webp 且 foreignObject 克隆无外链样式，不适合 AI 目检 PNG；③ persistent daemon 冻结 `process.env`，shell 环境变量会被静默丢弃；④ deepseek-harness-visual 用的是 `ft.screenshot` 而非新助手、且不在 Targets。评审并给出正确架构：FTS 本地 `bridge.*` 通道（与 nop-debugger gateway 无关、零 app 改动）+ Node 侧 CDP `page.screenshot` + 开关经 RunnerOptions 序列化。2 should-fix（playground 路由/schema 目标点名、tag 消毒/Targets/specTimeouts/记录去重）。已全部按给定架构回写。
- dispatch review #review-fp2-flux-ai-m2-wi5-screenshot-export-e2e-plan-3-40b2c8f1 to agent_5aab3a0d-2441-448c-afb3-36c0ab21f8ef
- 2026-12-14：iteration 3，共识 reject #review-fp2-flux-ai-m2-wi5-screenshot-export-e2e-plan-3-40b2c8f1
  - 评审结论：架构（bridge+CDP+RunnerOptions 链、option-a 零编辑自动导出、playground 目标、基线项）全部核实 ok；3 blocking 均为一致性残留（Phase 2 仍引用已删除的 `ft.saveScreenshot`；title/Task Route/Deferred/Phase 3 仍写 runner 侧助手；iter2 receipt 重复评审结论）+ 6 should-fix（基线合并 bullet、Phase 2 Targets 补 cli.ts、BridgeSpecContext/mkdir/tag 消毒边缘/ConsoleServerOptions、ai-coverage-demo 补渲染单测）。已全部回写。
- dispatch review #review-fp2-flux-ai-m2-wi5-screenshot-export-e2e-plan-4-a1e9d307 to agent_fe3ea892-68a1-4e26-adce-b1f6fbf81860
- 2026-12-14：iteration 4，共识 reject #review-fp2-flux-ai-m2-wi5-screenshot-export-e2e-plan-4-a1e9d307
  - 评审结论：2 blocking（Phase 3 仍写 runner 侧助手；receipt 乱序）+ 1 blocking（基线合并 bullet/重复端口行仍在）+ 1 should-fix（Test Strategy 仍写"导出助手"）。其余项 ok（ft.saveScreenshot 无残留、Phase 1 实现细节/Phase 2 Targets/Phase 3 Targets 均确认）。已全部回写。
- dispatch review #review-fp2-flux-ai-m2-wi5-screenshot-export-e2e-plan-5-d44a9c16 to agent_fe3ea892-68a1-4e26-adce-b1f6fbf81860
- 2026-12-14：iteration 5，共识 pass #review-fp2-flux-ai-m2-wi5-screenshot-export-e2e-plan-5-d44a9c16
  - 评审结论：receipt 严格时间序、每 iteration 单结论、重复块与空行已清；此前确认 ok 项抽查无漂移。

## Verification

- pass typecheck m2wi5-mv-20261214 exit=0
- pass build m2wi5-mv-20261214 exit=0
- pass lint m2wi5-mv-20261214 exit=0
- pass test m2wi5-mv-20261214 exit=0
- pass check m2wi5-mv-20261214 exit=0
- pass e2e:ai-capability-m2 m2wi5-mv-20261214 exit=0
- pass e2e:deepseek-harness-visual m2wi5-mv-20261214 exit=0
- pass e2e:ai-capability-m2-export m2wi5-mv-20261214 exit=0
- pass e2e:deepseek-harness-visual-export m2wi5-mv-20261214 exit=0
- Executor: m2wi5-executor-20261214

### Deviations

1. **AI 目检（Phase 3 逐张目检 + 差异清单）不由 executor 执行**：协作纪律（executor 不自审）+ 协调侧指示"Do NOT attempt the visual review yourself"——PNG 全部落盘、路径已报协调侧，目检差异清单由主会话多模态读取后落 `docs/logs/2026/12-14.md`。
2. **P2 修复超出原 Targets 两处（先修不登记）**：e2e 实跑暴露两个 P2 级渲染缺陷并当场修复——① tool 行 preparing 态在 ai-chat 流式期不可见（turn-gated 快照流式期不重渲 + `useEngineContentTick` 不计 tool_calls/argument 增量 → 流式期 list 恒冻结在旧快照）：修 `use-engine-view.ts` tick 计入 content/reasoning/tool 增量与 loading 清除位 + `ai-chat.tsx` 自建引擎默认装 `createToolPlugin`（原 tool 状态全靠宿主装插件，`resolved.tools` 无插件时静默无效——engine-tool-loop 单测覆盖不到 renderer 入口）；② questionCard `requestKey` 变化不重臂（slot 以节点身份判变更，同 render 提交下恒假 + ref-callback 测量先于 hostScope layout projection 写入）：slot 改 post-commit queueMicrotask DOM 测量 + `ai-chat` 以 `requestKey` 作 slot key。两处均带钉（`ai-chat-streaming-context.test.tsx` preparing 钉、`ai-chat-question-card.test.tsx` toggle 钉 5 例）。
3. **oversized 硬门禁触发先修**：新增 export 通道测试曾使 bridges.test.ts/runner.test.ts 超 700 行硬门——抽 `screenshot-export.test.ts`（-95/-91 行），源文件回落 636/626。
4. **scanner 基线 +2 注册**（advisory ratchet）：react19 620→621（ai-question-card-slot.tsx:21 post-commit DOM 测量 effect——激活契约语义本体）、performance 135→136（runner.ts:548 gateway 全局注入模板串行位位移重计）；见 scanner-baselines.json 2026-12-14 注记。dom-assertion 基线 visual 21→23 / evaluate 1779→1787（新 spec，同 deepseek-harness-visual 注册先例）。knip 根 workspace entry 登记 ai-capability-m2.flux-spec.ts（deepseek-harness-visual 先例）。

## Execution

- Executor: m2wi5-executor-20261214

## Closure

- dispatch audit #audit-fp2-flux-ai-m2-wi5-screenshot-export-e2e-plan-1-9c4e12a7 to agent_e106c1a0-09e8-4871-849e-3c40fd79a773
- accepted #audit-fp2-flux-ai-m2-wi5-screenshot-export-e2e-plan-1-9c4e12a7: 导出通道端到端验证（flag 链/driver 中继条件/handler 消毒回退）、21/21 真 PNG、P2 修复真实带钉、偏差如实登记；accept 条件三项已落实（P2-1 触发器绑定 M2 交付提交、日志 419→413 计数勘误、scrollIntoView 纪律行入 plan Closure）

- 目检补充纪律（落 e2e guide 候选）：region-tagged viewport 截图必须先 scrollIntoView 区域（或元素级截图）——折叠区视口截图与失败区域不可分辨。

### P2×3 修复记录（2026-12-14，独立 executor 会话；M2 交付提交绑定项闭环）

- P2-1（01–08 区域截图未滚动到消息流）：`deepseek-harness-visual.flux-spec.ts` 新增 `scrollRegionIntoView` helper，regions 03–08 截图前先对区域锚点 scrollIntoView（region 07 用 block:'start' 顶对齐；region 08 因 composer 在 07 的 max-scroll 取景中已可见、居中滚动 0px 会产生字节级相同 PNG，改为 flow 容器 scrollTop=0 取景分流）。复跑 `FTS_EXPORT_SCREENSHOTS=1` 导出 13 张 PNG，01–08 文件大小逐张互异（07/08 md5 不同）。
- P2-2（审批接管卡工具名重复 "run_commandrun_command"）：根因是 `TextShimmer` 装饰副本层的 CSS 只挂在 `.nop-ai-bubble` 根下——schema 驱动的独立 `ai-tool-call` 卡（DSH 审批接管）无 bubble 祖先，overlay 退化 position:static 把 aria-hidden 副本内联画在真名后面。修 `flux-renderers-ai/src/styles.css`：shimmer 全套选择器补 `.nop-ai-tool-call` scope。钉：`ai-tool-call-frame-body.test.tsx`（running 审批卡可见名恰一次 + CSS scope 文本钉）。
- P2-3（运行态左栏会话列表文字消失只剩图标）：根因是 `.dsh-main` 为 flex 行项且缺 `min-width:0`——composer 工具行的 min-content 宽度把 `.dsh-frame` 行撑到横向溢出（scrollWidth 1648 vs clientWidth 1088），overflow-hidden 页卡被焦点/点击滚动横向右移（scrollLeft=176），会话列表被裁到只剩尾部 pencil/x 图标。修 `deepseek-replica.css` `.dsh-main { min-width:0 }`。钉：`deepseek-harness-console-css.test.ts`（CSS 源文本 pin；jsdom 无布局）。
- 附带：`openPage` 首个 stability 门 10s→30s（高负载机器上 home 页模块图 10s 内无法 settle；同 cal/mes/wms 长预算先例）。基线：`e2e-dom-assertion-baseline.json` evaluate 1787→1789（scrollRegionIntoView + region 08 取景分流两处白名单探针）。
- 验证（真实 exit code）：flux-renderers-ai 960 tests / playground 728 tests 全绿；typecheck / build / lint exit 0；`pnpm check` 全链 gate 绿（dom-assertion gate 1789 ok；末位 test:scripts 步在高负载环境 vitest 池卡死、由 executor 终止 137 后 standalone 复跑 343 passed / 2 skipped exit 0，无内容关联失败）；deepseek-harness-visual 单 spec e2e passed（direct runSpecs + driverEntryPath，FTS_EXPORT_SCREENSHOTS=1，run dir `_tmp/flux-runs/2026-12-14T12-38-43-261Z-deepseek-harness-visual/`，13 张真 PNG，`tests/e2e/artifacts/` 干净）。未提交（交付 commit 归协调侧）。

## Deferred But Adjudicated

### gateway 聚合导出（design.md §7 原方案）

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: 评审实测该流不存在（页面侧不发 upload、server 无 handler、e2e 页 gateway 未启用）；实现需 nop-debugger 发射 + FTS handler + 页面接线三件，收益仅是 server 聚合导出——FTS bridge + CDP 方案已覆盖 AI 目检需求。
- Successor Required: yes（触发器：需要 server 聚合多 spec 截图或远程目检时）

### AI 目检差异清单（P2×3，2026-12-14 目检）

- Classification: `watch-only residual`（M1 页面缺陷，非本 plan 交付面回归；修复触发器=**M2 交付提交前（绑定）**——P2-1 未修前交付提交不得引用 01–08 PNG 作为区域证据）
- P2-1 deepseek-harness-visual 01–08 区域截图未滚动到消息流：01/02/03 视觉相同（首屏 EmptyHero），`ft.screenshot` 拍视口而区域内容在内层滚动容器下方；需 region 前 scrollIntoView 或元素级截图（09a 起交互态截图到位）。
- P2-2 审批接管卡工具名重复渲染 "run_commandrun_command"（10 号）。
- P2-3 运行态（09a/10）左栏会话列表文字消失只剩图标（01 正常）。
- P3×5（completion summary 记录）：ContextMeter 蓝条拉伸脱离标签行；"记住选择" checkbox 无文字标签；diff-totals 摘要呈原始首行而非 ±N 徽标（待确认 fixture 是否附 summary）；m2 fixture 会话名英文与整体中文界面不一致；showcase 包裹层嵌卡片形态（M1 即如此）。
- 正面确认：stopped 徽标、preparing/running/success 三态 + 退出码徽标、turn 折叠条、fork 分隔、steer/Stop/Continue、审批接管、toast 均真实呈现。
- Successor Required: yes
