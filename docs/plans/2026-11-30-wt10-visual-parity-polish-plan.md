---
status: held
hold: '程序化面已落地；美学终裁待需求方实机复看（WT8 合闸）后补 closure audit'
mission: flux-native-trace-console
work-item: WT10
verify: [typecheck, build, lint, check, test]
---

# 2026-11-30-wt10-visual-parity-polish 报告/控制台美学对标精修（需求方实机裁定不达标后的系统性打磨）

> Source: `docs/backlog/flux-native-trace-console-roadmap.md` §WT10；需求方 2026-11-30 实机反馈（§4g）：「完全达不到 playwright report 和 cypress report 的美观程度」
> Related: WT7（token 体系已单源）、WT8（pw-cy-reference 参考帧）、WT9（DOM 回放页签）

## Current Baseline

- 需求方实机查看 `_tmp/flux-wt9-smoke/report-demo2`（8899 服务）后裁定美学不达标（§4g）；与 §4e AI 自评一致（视觉丰富度 3 vs PW 5；§4f：WT9 后能力缺位已消除，残余为打磨）。
- **对照物（在案参考帧）**：`_tmp/flux-wt8-rerun/shots/pw-cy-reference/`（PW trace viewer：时间轴刻度条/actions 树/Before-After 双栏/底部 Locator-Call-Log-Errors 页签条；CY runner；01-summary/02-failed-detail/05-timelines 等 10 帧）+ flux 现状帧 `_tmp/wt7-shots/`（05-summary/06-failed-list/07-spec-detail 等 13 scene）。
- **flux 现状视觉短板（对照帧逐项）**：①summary 头部为纯文字行，无 stat 卡片/通过率环形/趋势迷你图（PW/CY 均有统计卡与图）；②spec 列表为细线表格，无行密度层级/左缘状态色条/hover 层次；③详情区各页签内容排版松散（错误块/命令树/断言行缺乏代码样式与缩进层级）；④页签条/按钮无视觉层级（全部同权重 outline）；⑤历史/flake 图表朴素（TR5 有数据无视觉）；⑥console 相对较好但仍偏「终端感」。
- token 体系：WT7 单源 tokens.css（light+dark），本次只调值/组件类，不动架构。
- viewer 模块（WT7 拆分后）：`app.tsx:231`、`spec-panels.tsx`、`history-panel.tsx`、`trace-viewer.tsx`、`dom-replay.tsx:369`、`html.ts` 预渲染 CSS 管线；console 五文件（WT5/WT6 后）。

## Design Spec（从参考帧提取的具体规格——审查员 B1/B3 折入，executor 按此执行不得自由发挥）

- **页面容器**：内容列 `max-width: 1080px` 居中；summary/列表/详情统一收进分组卡片（`rounded-lg border bg-card`），卡片间距 16px、区块间距 24px、卡内 12px（4/8/12/16/24 节奏）。
- **排版字阶**（落 tokens.css 变量 + 类）：页标题 1.5rem semibold / 区块标题 1rem semibold / meta 0.75rem muted / 正文 0.875rem / 代码 0.8125rem mono——5 级；行高 1.5 正文 / 1.2 标题。
- **状态四色**（token 化，light+dark 双值）：pass=emerald-500 系 / fail=red-500 / timeout=amber-500 / flaky=violet-500；行左缘色条 3px；徽标=色底 12% 透明度 + 同色文字。
- **错误块**：等宽 mono + 行号（muted）+ 当前行 `>` 标记高亮；expected=绿内联 span / received=红内联 span / locator=红；call log 缩进列表（重复行淡显 60% + 「N ×」计数徽标，最终失败行红色）。
- **时长条**：步骤行右侧比例横条（4px 高，amber 色阶按相对时长）+ 右对齐 mono 时长。
- **hover**：行 hover = `bg-muted/50` + `transition-colors 120ms`。
- **动效**：折叠区/详情展开加 150ms ease 展开过渡（prefers-reduced-motion 硬降级，沿 WT7 口径）。
- **空态**：居中图标级留白（64px 高留白）+ 主说明 + 原因折叠详情。

## Goals

- **页面容器系统**：内容列居中 + 分组卡片化（B1，最大单一差距项）。
- **排版层级**：5 级字阶 + 双字族分工（B2，第一印象决定项）。
- **summary 头部统计卡行**：exit/通过率/总数/总时长 + failed 强调（stat 卡网格，对标 CY report 头部）。
- **spec 列表视觉系统**：收进圆角卡片 + 行密度紧凑 + 左缘状态色条 + 四色状态徽标（§Design Spec 色值）+ hover（bg-muted/50 + 120ms）+ 断言数/tag 徽标化。
- **详情区排版**：页签条分级（active 实底/其余 ghost）；**过滤器 chip 行并入同一分级**（active 实底/其余 ghost + 计数徽标化）；错误块按 §Design Spec（内联 expected/received 着色 + call log 淡显折叠 + code frame 行号/当前行）；命令树缩进层级 + **比例时长条** + ✓✕（绿/红 token、13px）；断言/语义卡 12px 间距节奏。
- **历史/flake 图表**：趋势迷你图（sparkline 级，纯 SVG/CSS 实现，不引图表库）+ flake 率色阶。
- **trace/console**：trace 时间轴/帧泳道按 §Design Spec 四色系调值；console 步骤树徽标色阶统一 + 时长条复用。**所有调值 light+dark 双侧过对照**。
- **验收**：程序化结构验收（容器 max-width/字阶类/色条元素/时长条宽度比例/hover 类断言）+ 前后截屏对照包更新 + **需求方实机复看**（美学终裁仍归需求方）。

## Non-Goals

- 不引第三方图表/图标库（纯 SVG/CSS）；不改信息架构/功能面（WT1–WT9 交付面不动）。
- 不动 tokens 架构（只调值）；不重做 PW 级时间轴刻度条（WT3 形态保留，仅配色）。

## Task Route

- Type: `app-layer design change`
- Owner Docs: `docs/architecture/styling-system.md`（对齐注补 WT10）、`docs/research/2026-11-17-flux-test-backend-design.md`（§10.9）
- Skill Selection Basis: none
- 样式规则适用性注记：viewer/console 为应用层 widget 面（非 flux 布局渲染器），marker-class-only 规则不适用；沿用 @nop-chaos/ui + cn() 现状——**任何新裸 <button>/<select> 会触发 check:audit-ui-consistency-gaps**（✓✕ 标记须置于 Badge/Button 内，不得裸 span 可点击）。
- lesson 19 注记：本 plan 的美学范围裁剪（Deferred 图标/图表库）以 §4g 需求方实机裁定为草案期人工输入在案（同 WT8/WT9 形态）。

## Infrastructure And Config Prereqs

- 对照帧在案；构建管线现成；`_tmp/wt10-shots/` 前后对照包（绝对路径规则）。
- oversized：改动集中既有模块内部样式，行数增量小；新增 sparkline 等小组件进既有 panel 模块或独立小文件。

## Phase 1 — summary 统计卡 + spec 列表视觉系统 + 页签分级

Targets: `packages/flux-test-server/src/reporters/viewer/{app.tsx,spec-panels.tsx,history-panel.tsx}`、`packages/flux-test-server/src/theme/tokens.css`（四色状态 token light+dark 双值；双管线 build-report-viewer/build-console 内联消费——改后须双构建）、`packages/flux-test-server/src/console/app.tsx`（页签/过滤器分级 console 面）
Skill: none

（html.ts 不在 Targets：stat 卡/sparkline 数据已齐——ViewerReport 四数 + trend.series + FlakeStat 均在预渲染 JSON 内；如 CSS 管线需调整方入。）

- [x] Add: 页面容器系统——内容列 `max-w-[1080px] mx-auto` + 分组卡片化（summary/列表/详情收进 `rounded-lg border bg-card` 卡片）。
- [x] Add: 排版字阶——tokens.css 增 5 级字阶变量 + 双字族应用（页标题/区块/meta/正文/代码）。
- [x] Add: summary 头部统计卡行（stat 卡网格：通过率/总数/时长/exit，failed 数强调色）。
- [x] Add: spec 列表行重构（收进卡片 + 左缘 3px 状态色条 + 四色徽标 + hover bg-muted/50/120ms + 断言/tag 徽标化 + 行密度紧凑）。
- [x] Add: 页签条 + 过滤器 chip 行分级样式（active 实底/其余 ghost + 计数徽标化，viewer 详情 + summary 过滤行 + console 通用类）。
- [x] Proof: ①结构 DOM 断言（容器 max-width 居中、卡片容器、stat 卡网格、状态徽标色阶类、行色条元素、hover 类）；②**具名回归看守**——hydrate.test.tsx:55-67/:145-152（spec-row 计数与 data-spec，行重构后 DOM 形态）、:227（semantic-verdict destructive 类，四色徽标重映射风险）、wt7-keyboard-theme.test.tsx:140-141（flux-fade-in/flux-panel-transition 类）；③**水合零 mismatch 子项**（行样式必须 prerender 可推导）；④ oversized/断点判别；⑤ light+dark 双侧。

Exit Criteria:

- [x] 容器/卡片系统 + 字阶 + 列表视觉系统 + 页签/过滤器分级落地且判别绿（closure audit 2026-11-30 独立确认：结构测试 wt10-visual-structure 15/15 + 具名看守全绿）
- [x] `docs/logs/` 决策条目（docs/logs/2026/11-30.md 实现面 11 项 + Proof 在案）

## Phase 2 — 详情排版深度（错误块/命令树/时长条；spec-panels 拆分预登记）

Targets: `packages/flux-test-server/src/reporters/viewer/{spec-panels.tsx（**CommandTree/AssertionRow 预登记抽取为独立模块**——现 442 行近 500 门）}`、`packages/flux-test-server/src/theme/tokens.css`
Skill: none

- [x] Add: 错误块深度重构（等宽+行号+当前行 `>` 高亮；expected 绿/received 红/locator 红内联着色；call log 缩进 + 重复行淡显 60% + 「N ×」计数 + 最终失败行红）。
- [x] Add: 命令树比例时长条（4px 高 amber 色阶）+ 时长右对齐 mono + ✓✕（pass/fail token 色、13px）+ 断言/语义卡 12px 节奏。
- [x] Proof: ①样式断言（内联着色 span、call log 淡显类与计数徽标、时长条宽度∝时长——宽度比例断言、✓✕ 色类）；②**具名回归看守**——hydrate.test.tsx:333-349（command-node/command-status/command-assertion-count 结构，时长条+✓✕ 插入风险）；③回归判别（WT3/WT5/WT6/WT9 既有测试全绿）；④ oversized 判别；⑤ light+dark 双侧样式断言。

Exit Criteria:

- [x] 错误块深度呈现 + 命令树时长条 + ✓✕ + 12px 节奏判别绿（closure audit 确认：hydrate.test.tsx :333-349 看守绿）
- [x] `docs/logs/` 决策条目

## Phase 3 — 图表 + trace/console 精修 + 空态

Targets: `packages/flux-test-server/src/reporters/viewer/{history-panel.tsx,trace-viewer.tsx,dom-replay.tsx(配色微调),sparkline.tsx(新独立模块)}`、`packages/flux-test-server/src/console/{flake-panel.tsx,step-tree.tsx,app.tsx}`
Skill: none

（html.ts 不入 Targets：CSS 管线应急由 Phase 1 tokens.css 双构建注记覆盖；stat 卡/sparkline 数据已齐——ViewerReport 四数 + trend.series + FlakeStat 均在预渲染 JSON 内。）

- [x] Add: sparkline 独立模块 `sparkline.tsx`（纯 SVG，消费 history.trend.series）+ flake 率色阶（flakeRate → 四档色类）落 history-panel/flake-panel。
- [x] Proof: sparkline SVG 渲染判别（数据点/路径存在）+ 四档色类断言。
- [x] Add: trace 时间轴/帧泳道/帧类型徽标应用 §Design Spec 四色类（具名可断言：lane/帧徽标类名落 DOM）+ console 步骤树徽标色阶统一 + 时长条复用（light+dark 双侧验证）。
- [x] Add: 空态结构化呈现（居中 64px 留白 + 主说明 + 原因折叠详情——trace/历史/快照缺席三处空态统一组件）。
- [x] Proof: `pnpm typecheck`/`pnpm build`/`pnpm lint`/`pnpm check`（归因口径）/ 全量 `pnpm test`（--force）exit 0；`node tools/plan-status.mjs --check <plan>` 干净。（check exit=1 残红全 HEAD 既有——jsdom-pragma 3 + docs-garbled 2，WT10 新增归零，归因注记落 ## Verification；plan-status --check exit 0 receipt PASS）
- [x] Add: 前后对照包（wt10-shots 13 scene 重拍 + pw-cy-reference 并置）提交需求方实机复看；roadmap WT10 翻 `done（程序化面；美学终裁待需求方复看）`（closure audit accepted → 翻面 → snapshot）。
- [x] Proof: closure audit 通过（独立审计者，2026-11-30 fresh-context：结论 **pass**——前次 reject 项 B1/B2/色条压字/空态/真并置逐条核销，receipt integrity PASS，诚实边界无隐藏）。

Exit Criteria:

- [x] 前后对照包 + 门禁 exit 0 + roadmap 注记落账（本提交完成翻面）
- [x] 需求方实机复看材料就绪（终裁留需求方）

## Test Strategy

- 程序化结构面（容器/字阶/色条/时长条比例/内联着色/call log/双侧）= **must automate**（新结构 DOM 断言先红后绿）。
- 既有测试面回归 = must（具名看守断言：hydrate.test.tsx:55-67/:145-152 spec-row 计数与 data-spec、:227 semantic-verdict destructive 类、wt7-keyboard-theme.test.tsx:140-141 flux-fade-in/flux-panel-transition 类——Phase 1/2 Proof 逐条点名）。
- **水合不变量**：预渲染（renderViewerMarkup + hydrateRoot）零 mismatch 为显式 Proof 子项——任何 hover/状态依赖行样式必须可由 prerender 时 props 推导（禁止 client-only 类与状态条件 DOM；CSS `:hover` 伪类可用）。
- 美学终裁 = not applicable（需求方实机复看）。

## Draft Review Record

- dispatch review #review-wt10-2026-11-30-wt10-visual-parity-polish-1-3a08c7d2 to agent_ccbf05e0-1a26-408b-8af6-10870ba9d20d
- 2026-11-30：iteration 1，共识 reject #review-wt10-2026-11-30-wt10-visual-parity-polish-1-3a08c7d2

  审查员 A（视觉 lens）Blocking B1：页面容器/卡片系统缺位（最大单一差距）。B2：排版字阶缺位。B3：无具体视觉规格（冷启动不可执行，上轮不达标正源于此）。Major M1：错误块深度远低于 PW（内联 expected/received 着色/call log 淡显折叠/code frame）。M2：比例时长条缺失。M3：过滤器 chip 行未入分级。M4：hover/间距/配色不可度量。Minor m1–m5（Exit Criteria 块/空态/✓✕ 规格/dark 双侧/sparkline 优先级）。已全部折入：新增 §Design Spec 具体规格节（容器 1080px/卡片/字阶 5 级/四色 token/错误块/hover/空态/节奏）、Goals 重构、Phase 1 增容器+字阶 Add、错误块拆深度 Add、时长条 Add、过滤器并入、Exit Criteria 块补齐、Proof 可度量断言（宽度比例/字阶类/双侧）。

- dispatch review #review-wt10-2026-11-30-wt10-visual-parity-polish-1-8e21b4c6 to agent_a9874ab6-e2ce-4b16-b22c-b24d00360040
- 2026-11-30：iteration 1，共识 reject #review-wt10-2026-11-30-wt10-visual-parity-polish-1-8e21b4c6

  审查员 B（工程 lens）Blocking B1：Test Strategy 节缺失。B2：tokens.css 缺于全部 Targets（四色须新 token 值，双管线消费）。Major M1：console/app.tsx 缺 Phase 1 Targets。M2：回归断言须具名（spec-row/semantic-verdict/flux-fade-in 四处）+ 水合零 mismatch 不变量。M3：Phase 2 过载（spec-panels 442 行近门）——拆两 Phase + CommandTree/AssertionRow 抽取预登记。M4：sparkline「如独立」模糊 + trace 精修无可断言交付。Minor：html.ts 移除、lesson 19 引用、widget 面分类与裸 button 警告。已全部折入；与 A 的折入（§Design Spec/容器/字阶/错误块深度/时长条）合并为本轮修订。

- dispatch review #review-wt10-2026-11-30-wt10-visual-parity-polish-2-4d91c3e8 to agent_ccbf05e0-1a26-408b-8af6-10870ba9d20d
- 2026-11-30：iteration 2，共识 pass #review-wt10-2026-11-30-wt10-visual-parity-polish-2-4d91c3e8

  审查员 A（视觉 lens）pass：B1/B2/B3/M1–M4/m1–m5 逐项核销（§Design Spec 具体规格/容器系统/字阶/错误块深度/时长条比例断言/过滤器分级/可度量化）；残点：trace 深度 vs PW 属路线图范围（WT10=打磨非功能，继任钩子在案）、动效 150ms 展开过渡已补 §Design Spec、sparkline 目标重复已清。

- dispatch review #review-wt10-2026-11-30-wt10-visual-parity-polish-2-b7e64a19 to agent_a9874ab6-e2ce-4b16-b22c-b24d00360040
- 2026-11-30：iteration 2，共识 pass #review-wt10-2026-11-30-wt10-visual-parity-polish-2-b7e64a19

  审查员 B（工程 lens）终确认 pass：B1（Phase 2/3 条目-Targets 错位）修正核销、具名看守 (:333-349) 保持、三处单行修正逐一在盘验证；无回归。

## Execution

- Post-execution 注记（2026-11-30 协调者补登，closure audit 建议）：执行后四轮修复证据链——`918623fba`（B1 Tailwind 候选正则两处根因：`:``/` 不再排除 + arbitrary value 括号组完整 + dist-css-selectors 守卫测试）、`afeb83b10`（双盲评审共识项 D1/D2：sparkline 中性系列 + 内部布尔泄露消除）、`78ec43ca8`（评审员共识最高价值项 D3：console 取证面）、`771182a31`（评审员 B 第 3 轮残留：console 时间轴防御排序/数字解剖/中性色轨）、`daf44fdfc`（需求方反馈黑线根因：bare border-b 走 preflight currentColor，分隔线 scoped 降 border-subtle 档）。详情见 `docs/audits/2026-11-30-wt10-report-ui-ux-audit.md` §10 与 `docs/logs/2026/11-30.md`。

- Executor: wt10-executor-20261130-e7f2
- 2026-11-30：Executor 身份注记：独立执行子代理，非两名审查者/起草者。
- 执行边界注记：前后对照包已产（`_tmp/wt10-shots/`，13 scene + pw-cy-reference 并置图），但该 Add 行含 roadmap 翻面（协调者阶段）故保持未勾；closure audit / roadmap 翻面 / 提交均未代行。
- 2026-11-30：Phase 1+2+3 实现面落地（执行会话记录：容器/字阶/stat 卡/列表视觉/页签分级/错误块深度/时长条/✓✕ CSS 标记/sparkline/flake 四档/空态统一组件/trace lane 四色/console 徽标色阶+时长条复用；tokens.css 四色+字阶双值；双管线重建 viewer 65,930B / console css 同源）。新结构判别 `wt10-visual-structure.test.tsx` 15 用例先红（模块缺席 import 失败在案）后绿；具名看守 hydrate.test.tsx / wt7-keyboard-theme.test.tsx 全绿；包内 viewer+console+theme 97/97 绿。

## Verification

- pass typecheck wt10-executor-20261130-e7f2 exit=0 payload=682f21adf3943a57849741006935bf28232656ee01ad7e5e25898b0e8814b6d6
- pass build wt10-executor-20261130-e7f2 exit=0 payload=682f21adf3943a57849741006935bf28232656ee01ad7e5e25898b0e8814b6d6
- pass lint wt10-executor-20261130-e7f2 exit=0 payload=682f21adf3943a57849741006935bf28232656ee01ad7e5e25898b0e8814b6d6
- pass check wt10-executor-20261130-e7f2 exit=1 payload=682f21adf3943a57849741006935bf28232656ee01ad7e5e25898b0e8814b6d6
  归因口径：exit=1 残红全 HEAD 既有——jsdom-pragma 3（console/probe-panel.test.tsx、console/scope-diff.test.tsx、nop-debugger/wt6-reaction-snapshot.test.ts）+ docs-garbled 2（2026-09 既有分析文档）；WT10 自有新增归零（oversized：spec-panels.tsx 因 CommandTree/AssertionRow 抽取反而减行；ui-consistency-gaps 零新裸控件；console-baseline no new hits）。
- pass test wt10-executor-20261130-e7f2 exit=0 payload=682f21adf3943a57849741006935bf28232656ee01ad7e5e25898b0e8814b6d6
  `pnpm test --force` 全量 exit 0（full-green verification：flux-renderers-data 1186/1186、flux-renderers-form-advanced 1106 passed/1 skipped、flux-renderers-ai 859/859、playground 643/643、flux-test-server viewer+console+theme 97/97 在内，零 flake adjudication）。
- 结构判别：wt10-visual-structure.test.tsx 15/15 绿（先红在案：首跑因 command-tree-panel 模块缺席 import 失败）；具名看守 hydrate.test.tsx（:55-67/:145-152/:227/:333-349）+ wt7-keyboard-theme.test.tsx（:140-141）全绿；双管线重建 receipt：report-viewer.css 65,930B / console css 同源 tokens。
- 前后对照包：`_tmp/wt10-shots/`（after/ 13 scene + 00-juxtaposition-pw-reference.png 与 pw-cy-reference 并置；gen-entry.tsx/shots.mjs 为复现配方）。美学终裁留需求方实机复看。

## Closure

## Deferred But Adjudicated

- 截图采集缺陷（2026-11-30 协调者核查发现并修复）：原 `shots.mjs` 用**累积切换** theme-toggle 采图，导致 light/dark 文件名与内容错位（07-light 实为暗、10-dark 实为亮）——已改为**逐图显式设置** `data-mode`+localStorage（`_tmp/wt10-shots/shots-cdp.mjs`，CDP 驱动，playwright 未装于工作区），重拍后逐张核验 data-mode 与文件名一致。教训：视觉证据采集脚本必须显式设定被测状态，不得依赖状态机累积。
- 次要 UI 瑕疵（未修复，记录在案）：外部设置 `data-mode` 时主题按钮文案不随之更新（仍显示「主题：亮」）——按钮 label 由组件自身 state 驱动；不影响主题本身生效。Classification: watch-only residual；Successor Required: no

- 引入图标库/图表库：Classification: out-of-scope improvement（字符级 ✓✕ 与纯 SVG 已达位）；Why Not Blocking Closure: 零依赖原则 + 包体积；Successor Required: yes（需求方复看仍觉不足时重开）
