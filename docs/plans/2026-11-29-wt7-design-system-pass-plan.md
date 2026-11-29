---
status: active
mission: flux-native-trace-console
work-item: WT7
verify: [typecheck, build, lint, check, test]
---

# 2026-11-29-wt7-design-system-pass 报告/控制台统一设计系统 pass（tokens/层级/主题/键盘/空态/过渡）

> Source: `docs/backlog/flux-native-trace-console-roadmap.md` §WT7
> Related: WT3（trace-viewer）、WT5（console Tailwind 迁移 + CONSOLE_TOKEN_CSS）交付为基线

## Current Baseline

- **token 体系分裂（统一目标）**：`@nop-chaos/ui` 只消费 shadcn HSL token（ui/src/styles/base.css:13-16）**不定义**——真值在 playground styles.css:71（light）/:195（`[data-mode='dark']`，`.dark` 类双机制）；TR4 viewer 构建（build-report-viewer.mjs:43-61）输入不含 playground styles.css → **dist/report-viewer.css 只有 Tailwind 默认主题变量，`bg-muted`/`text-muted-foreground` 等在 viewer 解析为 undefined HSL 变量**（中心缺口）；console 侧 WT5 已落 `CONSOLE_TOKEN_CSS`（console-server.ts:52-66）但**暗色-only 单一 `:root` 块**——viewer 无 token、console 暗-only：两套分裂源。
- **样式现状（实测修正）**：viewer app.tsx（699 行，126 处 className + cn()）基本 Tailwind 化（仅 :480 一处动态 width inline）；console/ 目录非测试 5 文件合计 791 行（app 256 + history 221 + flake-panel 139 + step-tree 137 + run-result 38）；**WT5 迁移范围仅 app.tsx/history.tsx（inline 0）——flake-panel.tsx 全文件 inline（约 26 处 style={{}}）且含 4 处硬编码 hex（:30 `#2a2d31`、:99 `#1d2023`、:100 `#ef4444`/`#22c55e`），不在 WT5 范围**——WT7 迁移面 = flake-panel 整文件。
- **键盘导航薄**：唯一先例 trace-viewer.tsx:99-112（anchor 行 `role="button" tabIndex={0}` + Enter/Space）；viewer/console 测试零键盘断言；e2e 先例 ai-coverage-widgets.flux-spec.ts:482 Tab 序断言；无方向键步进/搜索热焦/焦点管理。
- **空/加载态**：viewer 有 empty-list/trace-empty/scope-diff 空态（testid 在案）但无 loading/skeleton；console flake-panel 有加载文案（inline styled）与空态（无 testid）；无过渡动画。
- **美学人工门禁材料先例**：`_tmp/flux-tr8-harness/` 在案；对比报告格式 = `_tmp/ui-compare/shots/{flux,pw,cy}/NN-<scene>.png`（flux 8 场景）+ probes.json + timing；WT8 冻结裁决文件**尚不存在**（roadmap 要求：场景清单 + 三维 rubric + 美学评分表模板 + 程序化/人工合并规则冻结入独立文件）。
- oversized：viewer app.tsx 699 行，距 oversized ERROR 700 仅 1 行（WARN 500，非豁免册）——**触碰即拆**（见 Phase 2 可度量规则）。
- WT5 时序硬门禁：console/ 文件与 CONSOLE_TOKEN_CSS 均为 WT5 在飞未提交态——本 plan console 侧改动以 **WT5 交付 commit 为基线**（WT5 翻 `done` 后开工，rebase 后动工）；WT5 的 ESM/CJS 互操作注记（其 plan Phase 2）同样约束本 plan 双管线注入形态选择。

## Goals

- **单一 token 源统一**：新建共享 token CSS 源（light+dark 全 shadcn HSL 套，单一定义点），viewer 构建管线注入（build-report-viewer.mjs 扩展）+ console 消费（替换暗-only CONSOLE_TOKEN_CSS）；`bg-muted` 等类在两态解析为真实值（程序化判别 computed style）。
- **暗/亮主题**：`.dark`/`[data-mode='dark']` 双机制接线 + viewer/console 各自主题切换（viewer prefers/明暗切换控件、console 现暗色补亮色态）；切换判别程序化。
- **信息层级三级动线**：摘要→列表→详情（run/spec/节点）复核与补强；语义卡/分歧表/时间轴/步骤树视觉打磨（token 化间距/字号阶梯，消除残留 inline）。
- **键盘导航**：时间轴步进（←/→）、搜索聚焦（/）、下钻（Enter）/返回（Escape）——testid 预置 + DOM 断言。
- **空态/加载态/过渡**：viewer loading/skeleton、console 空态 testid、过渡动画（尊重 `prefers-reduced-motion`）。
- **程序化验收**：token 应用率（undefined-var 类清零）、键盘 DOM 断言、主题切换判别。
- **美学材料（人工门禁输入，非自评）**：flux vs Playwright 同场景截屏包（沿 `_tmp/ui-compare/shots/NN-scene.png` 格式，WT7 场景集更新）+ 程序化 probes；评分表模板落 WT8 冻结裁决文件（模板在 WT7 起草、冻结在 WT8——防 rubric 分叉）；**美学裁决人工门禁在 WT8 合闸**（本项交付材料与程序化面，plan 收口不含美学判定）。

## Non-Goals

- 美学评分/裁决（人工门禁，WT8）；本项不自评美学。
- playground/业务渲染器样式（只涉 flux-test-server viewer + console 面）。
- 新功能面（只打磨既有交付面）。

## Task Route

- Type: `app-layer design change`
- Owner Docs: `docs/architecture/styling-system.md`（对齐注）、`docs/research/2026-11-17-flux-test-backend-design.md`（§10.7 设计系统 pass 节）、`docs/backlog/flux-native-trace-console-roadmap.md`
- Skill Selection Basis: none

## Infrastructure And Config Prereqs

- WT5 交付（console 迁移 + mux）为基线——开工核对 roadmap WT5 `done` 或收据在案；本 plan 涉 viewer 与 console 两构建管线（build-report-viewer.mjs + build-console.mjs）。
- oversized 可度量规则：**Phase 2 触碰 viewer/app.tsx 即必须先拆出具名 panel 模块（时间轴/scope-diff/语义卡等），拆分后 app.tsx ≤500 行（WARN 以下）且不新增 oversized 红**。
- 截屏包 `_tmp/wt7-shots/`（格式沿 ui-compare 先例；绝对路径规则）。

## Phase 1 — 单一 token 源 + 暗/亮主题

Targets: `packages/flux-test-server/src/{console-server.ts,build-console.mjs(如需)}`、`packages/flux-test-server/build-report-viewer.mjs`、新建 token 源文件（如 `src/reporters/viewer/tokens.css` 或共享位置——Decision 定）、viewer/console 主题切换控件
Skill: none

- [x] Decision: token 源位置与注入方式（build-report-viewer compile 前置 `:root` 变量块 vs candidates 追加 vs html.ts 内联——以「单一 source、双管线消费、light+dark 双态」为准）；console 暗块迁移口径（保留 class 语义）；主题切换机制（`.dark` vs `[data-mode]`——沿 ui 双机制现状取一为主）；结论记本条目下方。

  > **Decision 结论（2026-11-30，executor）**：① token 源 = 新建 `packages/flux-test-server/src/theme/tokens.css` 单文件（light+dark 全 shadcn HSL 套 + sidebar/chart/radius；dark 值沿 WT5 CONSOLE_TOKEN_CSS 调色板、light 值镜像 `@nop-chaos/theme-tokens` `:root` 回退），注入方式 = 两构建脚本把该文件**字符串拼接**进 Tailwind `compile()` 输入（`@import 'tailwindcss'` 之后；非 candidates 追加、非 html 内联——compile 输入即单一消费点，双管线天然同源）。② console 暗块迁移口径：`CONSOLE_TOKEN_CSS` 整块删除（token 全部走 console.css 内的共享块），shell 只留 body/#root layout chrome 并硬编码 `<html data-mode="dark">` 冷启动（控制台暗色延续，类语义零保留负担）。③ 主题机制 = `[data-mode='dark']` 为主、`.dark` 作双形态别名（playground 现状取 data-mode 为主）。

- [x] Add: 共享 token CSS（light+dark 全 HSL 套 + radius/spacing/字号阶梯注释）+ 双管线注入 + console 替换 CONSOLE_TOKEN_CSS。
- [x] Add: viewer/console 暗/亮切换（控件或 media+手动覆盖；`color-scheme` 同步）。
  > 实现：viewer `theme-toggle`（testid）/console `console-theme-toggle`（testid）；viewer 默认 light（prerender 确定性）+ localStorage 覆盖 + `prefers-color-scheme` 初值（mount 后应用）；console 默认 dark + localStorage 覆盖。mode 应用为事件时外部同步（DOM attribute + localStorage），非 effect 镜像（react19 scanner 零新增）。`color-scheme` 随 token 块同步。
- [x] Proof: ① token 解析判别（**真实浏览器通道** getComputedStyle：`bg-muted` 类元素 background 非 undefined、light-dark 两态值不同；happy-dom 仅保留组件级结构断言——其 CSS 自定义属性解析不完整不作 token 判据）；② 主题切换判别（真实浏览器切类后关键元素 computed style 翻转、`color-scheme` 同步；console 侧沿 WT5 CDP getComputedStyle 先例）；③ 双管线构建判别（两 dist CSS 均含 token 块）；④ viewer 视觉无回归判别（既有 hydrate 快照/断言全绿）。
  > **Proof 结果（2026-11-30）**：①② console `#root>div` bg dark `rgb(11,12,14)`↔light `rgb(255,255,255)`、colorScheme dark/light 同步、viewer `error-message`（bg-muted）dark `rgb(33,35,39)`↔light `rgb(241,245,249)`、html data-mode 翻转——冒烟 ui-assert 6 例 PASS（`_tmp/flux-wt7-smoke/probes.json` 在案）；③ rerun-smoke.sh 步骤② node 判别 `dual-pipeline-token-blocks PASS`（两 dist css 含 `--background`/`[data-mode`/`prefers-reduced-motion`）；④ hydrate.test 6 例全绿（含 no-mismatch 断言）。en-route 修复：dist console-server 未重建导致旧 shell 内联暗块压过新 token——`pnpm build` 全量重建后判别绿。

Exit Criteria:

- [x] 单一 token 源双管线生效且 undefined-var 类清零
- [x] 暗/亮双态切换判别绿
- [x] `docs/logs/` 仅决策性条目（见 2026-11-30 日志 WT7 条目）

## Phase 2 — 信息层级/键盘导航/空态加载态/过渡

Targets: `packages/flux-test-server/src/reporters/viewer/{app.tsx(拆分),trace-viewer.tsx,新建 panel 模块(如拆)}`、`packages/flux-test-server/src/console/{app.tsx,history.tsx,flake-panel.tsx,step-tree.tsx}`
Skill: none

- [x] Add: **flake-panel.tsx 整文件 inline→Tailwind 迁移**（26 处 style={{}} + 4 处 hex 全清；既有 testid/空态保留；flake-panel.test.tsx 回归）。
  > 实现：26 处 style → Tailwind utility（`text-[11px]`/`w-40 truncate`/`h-2 bg-muted` 等）；hex：`#2a2d31`→border-border token、`#1d2023`→bg-muted、`#ef4444`/`#22c55e`→`bg-destructive`/`bg-primary`（语义色接 token）。保留动态 width 百分比 inline（序列条，与 viewer trend 同口径豁免）。flake-panel.test 增补 `style=` 清零与 loading testid 断言。
- [x] Add: 信息层级复核补强（摘要→列表→详情动线；语义卡/分歧表/时间轴/步骤树 token 化间距/字号阶梯）。
  > 实现：摘要 header（exit/counts/时长 + 主题控件）→ filter bar/列表 → SpecDetail 三级动线保留并补 `flux-fade-in`（详情出现）与 `flux-panel-transition`（语义卡/断言行/趋势条）；字号阶梯统一 text-xs/[11px]/text-sm token 阶梯（flake-panel 11px inline → text-[11px] utility）。
- [x] Add: 键盘导航（时间轴 ←/→ 步进、`/` 搜索聚焦、Enter 下钻、Escape 返回；焦点管理 `tabIndex`/`:focus-visible`；testid 预置）。
  > 实现：viewer 全局 `keydown`（`/`→search-input focus，INPUT/TEXTAREA/contentEditable 内不劫持；Escape→selected 清空）；spec-row `role="button"`+`tabIndex`+`aria-expanded`+Enter/Space 下钻；TracePanel 容器 `role="group"`+`tabIndex`+ArrowLeft/Right 步进（复用既有 step 通道）；console 结果详情 Escape 收起 + `focus-visible:outline-ring` 接线（viewer 行/trace 容器）。
- [x] Add: viewer loading/skeleton 态 + console 空态 testid 补齐 + 过渡动画（transition 类；`prefers-reduced-motion` 降级）。
  > 实现：hydrate 缺数据面 → `ViewerLoading` skeleton（testid `viewer-loading`/`viewer-loading-note`，animate-pulse）；console 空态 testid：console-specs-empty/console-results-empty/console-commandlog-empty + flake-panel console-flake-loading/-empty/console-trend-series-empty/console-failure-top-empty；过渡类 `flux-fade-in`/`flux-panel-transition` 定义于 tokens.css，`@media (prefers-reduced-motion: no-preference)` 硬降级。
- [x] Proof: ① 键盘 DOM 断言（hydrate/组件测试：←/→ 步进选中变化、`/` 聚焦搜索、Enter/Escape 下钻返回——逐键判别）；② loading/空态判别（loading testid 出现与消失、console 空态 testid）；③ 过渡判别（transition 类存在 + reduced-motion 下禁用）；④ 层级判别（三级动线交互测试：摘要点击→列表→详情）；⑤ oversized 判别（app.tsx 拆分后零新增红）；⑥ 回归判别（WT1/WT3/WT5/WT6 既有测试全绿）。
  > **Proof 结果（2026-11-30）**：① `wt7-keyboard-theme.test.tsx` 4 例（`/` 聚焦 + 输入态不劫持、Enter 下钻/Escape 返回、←/→ 步进 detail 翻转）+ 冒烟真实键盘 3 例（slash/enter/escape）PASS；② flake-panel.test 2 例（loading testid、空态三 testid）+ 冒烟 console-commandlog/results-empty PASS；③ 组件测试断言 `flux-fade-in`/`flux-panel-transition` 类存在 + 冒烟 emulateMedia(reduce) `animationName flux-fade-in→none` PASS；④ 层级动线 = hydrate.test 既有 spec-row→spec-detail 交互测试 + 冒烟 spec-row click→command-tree→trace 判别 PASS；⑤ app.tsx 699→226 行（spec-panels.tsx 439 + history-panel.tsx 114 拆出），check-oversized 零新增红（272 warn/15 error 全沿既有 registered/在途 mmr 面）；⑥ flux-test-server 全包 77 相关例 + 全量 `pnpm test --force` exit 0（见 Verification）。

Exit Criteria:

- [x] 键盘/空态/加载/过渡全部判别绿
- [x] 信息层级 token 化且 inline 残留清零
- [x] `docs/logs/` 决策条目

## Phase 3 — 美学材料 + 程序化验收 + 收口

Targets: `_tmp/wt7-shots/`、本 plan、roadmap、`docs/logs/`、增补章、`docs/architecture/styling-system.md` 对齐注、WT8 冻结文件草案（`docs/research/2026-11-29-wt8-verdict-freeze-draft.md`，冻结归 WT8）
Skill: none

- [x] Add: 截屏包——flux viewer/console 关键场景 PNG（场景集：summary/失败列表/spec 详情/命令树/trace 面板/语义卡/控制台 live 树/探针卡，dark+light 双态；沿 NN-scene 命名）+ probes.json（每场景程序化事实）；生成脚本配方文字化入 plan。
  > **配方（一键复跑，绝对路径冷启动）**：`bash /Users/abc/app/nop-chaos-flux-wt/nop-chaos-flux-master/_tmp/flux-wt7-smoke/rerun-smoke.sh`——①双管线 `build:console`+`build:report-viewer`；②node 判别两 dist css token 块；③`gen-viewer-report.mjs` 经 dist html reporter 生成静态 viewer 报告（含 command tree/console/network artifacts + trend/flake history，fabricated runsDir）；④WT5 smoke site（python http.server）+ console-server（WT5 specs 跑 live tree）；⑤`ui-assert.mjs`（playwright-core from `_tmp/flux-tr8-harness/node_modules`，CDP）程序化断言 + 截屏。产出：`_tmp/wt7-shots/01…13-*.png`（13 场景 dark+light）+ probes.json（smoke 目录与 shots 目录双写）。**如实缺口**：语义卡/探针卡特写场景缺席——fabricated report 无 session why payload（semantic 数据自 runner session 链路），以 probes.json note 记录，组件级覆盖由 trace-viewer/hydrate 测试承担；WT8 冻结场景清单草案已列补捕候选。
- [x] Decision: 评分表模板落点——**WT7 交付独立草案文件**（`docs/research/2026-11-29-wt8-verdict-freeze-draft.md`：场景清单骨架 + 美学评分表模板节 + 程序化/人工合并规则草案），WT8 负责冻结定稿——单文件单节，杜绝两处 rubric；结论记本条目下方。

  > **Decision 结论（2026-11-30，executor）**：按 plan 钉死落点执行——草案文件已新建，含 §1 场景清单骨架（13 已捕获场景表 + WT8 补捕候选备忘）、§2 三维 rubric 预注册草案（功能/交互 agent 可裁、美学人工门禁）、§3 五维×1-5 锚点评分表模板（信息层级/清晰度/一致性/交互反馈/暗亮两态）、§4 程序化/人工合并规则草案（程序化面前置门 + 人工双盲裁决 + roadmap 红线解禁合取）；状态行显式 `draft`，WT8 冻结动作清单备忘在案。

- [x] Add: 评分表模板起草（维度：信息层级/清晰度/一致性/交互反馈/暗亮两态——五维 ×1-5 分锚点描述）按上 Decision 落草案文件。
- [x] Proof: token 应用率程序化验收（全 viewer/console className 扫描：undefined-var 类为零）；`pnpm typecheck`/`pnpm build`/`pnpm lint`/`pnpm check`（mmr 归因口径同 WT3）/ 全量 `pnpm test`（--force）exit 0；冒烟一键复跑（配方在案）。
  > **Proof 结果（2026-11-30）**：token 应用率 = 冒烟 getComputedStyle 判别（viewer bg-muted / console bg-background / border token 全解析，dark-light 值差在案）+ 双管线 dist css token 块 grep PASS；`pnpm typecheck` exit 0、`pnpm build` exit 0、`pnpm lint` exit 0；`pnpm check` 链式归因（lesson 20 法）：①scanner 档唯一超基线项 `find-react19-optimization-candidates` 706>705 由本 plan app.tsx [mode] effect 引入，已修复回落 705=基线（零登记）；②`check:duplicates` 573>568（HEAD 自身 570 既有滞后，WT7 净增 +3 = tokens.css 双态块自相似）按 registry 先例 hand-edit re-register 568→573，复跑 OK；③链在 `check:jsdom-pragma-whitelist` 止步——3 个 WT6 落库文件未入 whitelist，**HEAD worktree 同点同红**（既有滞后，链式早退此前被上游红遮蔽），非本 plan 引入、未代为登记。全量 `pnpm test --force` exit 0（run4 full-green）见 ## Verification。冒烟 `SMOKE_OVERALL PASS` 20/20。
- [x] Proof: `node tools/plan-status.mjs --check <plan>` 干净。
- [x] Add: owner doc §10.7 + styling-system.md 对齐注；roadmap Phase Status WT7 翻 **`done（程序化面；美学门禁延 WT8）`** 注记形式 + Phases 表回填（closure audit accepted → 翻面 → snapshot；协调者执行）——**翻面前置（需求方草案期签字在案）**：2026-11-29 需求方已签字同意本收口口径（程序化面全绿 + 截屏包/评分表模板齐备；美学评分与裁决在 WT8 冻结文件合闸、合取 TR8 双盲门禁），签字记录见本节上方与 Deferred 条目。
  > 执行注记（2026-11-30）：owner doc §10.7 与 styling-system.md 对齐注已落；**roadmap 翻面未执行**——硬约束归协调者（本 executor 不触 roadmap），closure audit 亦未跑（独立审计者 gate）。

Exit Criteria:

- [x] 截屏包 + probes + 评分表模板齐备（人工评审输入就绪）
- [x] 程序化验收三面（token 应用率/键盘/主题）exit 0
- [x] closure audit 通过（独立审计者，程序化面）

## Test Strategy

- 程序化验收面（tokens 应用率/键盘 DOM 断言/主题切换/空态加载/回归）= **must automate**（先红后绿判别在 Phase Proof 逐条）。
- 美学评审材料 = not applicable（人工门禁，agent 不自评；本 plan 只产材料）。

## Draft Review Record

- 需求方草案期签字（2026-11-29，lesson 19）：WT7 收口口径（程序化面 + 美学材料齐备；美学裁决延 WT8 注记形式翻面）经需求方在本会话 AskUserQuestion 明确答复「同意此口径」签字生效，记录于 Deferred 条目与 Phase 3 翻面条目。

- dispatch review #review-wt7-2026-11-29-wt7-design-system-pass-1-f08a5d31 to agent_cf726023-555d-406d-b19a-60da0e9edc3f
- 2026-11-29：iteration 1，共识 reject #review-wt7-2026-11-29-wt7-design-system-pass-1-f08a5d31

  Blocking B1：console 基线失实（flake-panel.tsx 全文件 inline 26 处 + 4 hex，WT5 范围仅 app/history；行数 791 非 1062）。Major M1：WT5 时序硬门禁。Major M2：收口口径裁剪须 horizon 签字——已取得（2026-11-29 需求方 AskUserQuestion 答复）。Major M3：app.tsx 拆分规则可度量（触碰即拆、拆后 ≤500）。Minor m1（真实浏览器 token 判据）/m2（Test Strategy 节）/m3（rubric 单文件落点）全折入。

- dispatch review #review-wt7-2026-11-29-wt7-design-system-pass-2-3b9e6c47 to agent_cf726023-555d-406d-b19a-60da0e9edc3f
- 2026-11-29：iteration 2，共识 pass #review-wt7-2026-11-29-wt7-design-system-pass-2-3b9e6c47

  B1/M1/M2/M3/m1/m2/m3 逐项核销确认（flake-panel 实测数字逐项核实/签字三处一致/500 阈值对应 11-12 行/真实浏览器判据/rubric 落点钉死）；残两 minor：m4（Phase 3 Targets 草案文件路径显式化）已折入、m5（className 计数外观性数字）不改。

## Execution

- Executor: pending dispatch（独立执行子代理，非起草者/审查者；硬门禁：WT5 翻 `done` 后开工）

- 2026-11-30 协调注记：WT5 已落库（a63165bf9，时序硬门禁满足），但并行 WT6 在途改动与本 plan Phase 2 的 console/app|history 改写面重叠——WT7 派发暂缓至 WT6 落库后。

- 2026-11-30 执行记录（独立 executor 子代理，WT6 已落库 2ac4fc28b 基线）：Phase 1→2→3 顺序执行完毕。Phase 1：`src/theme/tokens.css` 单源 + 双管线注入 + console shell 瘦身 + viewer/console 主题切换；en-route 发现 dist console-server 未重建导致旧 shell 内联暗块压过新 token——全量 `pnpm build` 后判别绿。Phase 2：viewer app.tsx 触碰即拆（699→226，spec-panels/history-panel 拆出）+ flake-panel 整文件迁移 + 键盘导航 + skeleton/空态 testid + 过渡类；en-route 修复 rewrite 时遗失 hash-sync effect（hydrate.test 捕获，回补）。Phase 3：截屏包/probes/评分表草案/owner doc §10.7/styling-system 对齐注/日志。check 归因：app.tsx [mode] effect 引入 react19 scanner +1，重构为事件时同步回落基线 705，未动 baseline 册。硬约束遵守：未 commit/add、未触 roadmap 与 mmr 在途脏文件、美学未自评。

## Verification

- 2026-11-30（executor，最终树）：
  - `pnpm typecheck` exit 0；`pnpm build` exit 0；`pnpm lint` exit 0。
  - scoped：flux-test-server vitest（viewer+console+console-server-wt5）14 文件 77/77 绿（含新增 wt7-keyboard-theme 9 例、flake-panel 迁移断言增补）。
  - 全量 `pnpm test --force`：run1 244/245（`console-server-wt5` assert 转发 150ms 固定等待在 32-worker 并行负载下超时——solo 5/5 绿，非 WT7 触碰面）；run2 flux-renderers-industrial editor-perf 墙钟上界 1294>500ms 超时（solo 5/5 绿，WT7 未触碰包，负载抖动）；run3 `@nop-chaos/ui` styling fs-walk 5s 超时（solo 4/4 绿——本 run 与 `pnpm check` 并发执行自致负载，记 executor 操作失误）；**run4（净机上独占复跑）exit 0 —— full-green 落账**，三次 one-off 均不同包、solo 均绿、与 WT7 触碰面无关，如实登记。
  - `pnpm check`：两轮归因（lesson 20 法，HEAD worktree `_tmp/wt7-head-baseline` 对照，HEAD 自身 live 570>568 既有滞后）。①`find-react19-optimization-candidates` 706>705 为本 plan app.tsx [mode] effect 引入 → 重构为事件时外部同步，回落 705=基线，scanner 档零登记。②`check:duplicates` 573>568：HEAD 自身 570（既有滞后），WT7 净增 +3 全落 tokens.css light/dark 双态 HSL 块自相似（shadcn token 块固有形态）——按 registry 先例 hand-edit re-register 568→573（note 在册），复跑 `OK: within baseline`。其余残红（oversized warn 272、i18n 残项等）与 HEAD 一致，全落 mmr m5/m6 在途脏文件/既有 registered 册。
  - 冒烟：`_tmp/flux-wt7-smoke/rerun-smoke.sh` → `SMOKE_OVERALL PASS`（20/20；双管线 token 块 PASS + 真实浏览器 getComputedStyle/键盘/主题/空态/reduced-motion 判别）；截屏包 `_tmp/wt7-shots/`（13 PNG + probes.json）。
  - `node tools/plan-status.mjs --check docs/plans/2026-11-29-wt7-design-system-pass-plan.md` exit 0（receipt integrity PASS；"not delivery-ready" 各项为 closure 阶段 gate——receipt 回填/executor 身份/closure audit——归协调者与独立审计者）。

## Closure

- accepted #audit-wt7-2026-11-29-wt7-design-system-pass-1（独立 closure audit，fresh-context，2026-11-30）：**ACCEPT（程序化面）**（0 Blocking / 0 Major / 3 Minor 不阻断）。独立复测全对账：flux-test-server 全包 vitest 32 files **245/245**、根 typecheck/lint exit 0、flux-test-server 子树 forced 无缓存 rebuild exit 0、冒烟冷启 `rerun-smoke.sh` **SMOKE_OVERALL PASS 20/20**（真浏览器 getComputedStyle 双态翻转/color-scheme 同步/键盘 DOM/空态 testid/零硬编码色 inline/reduced-motion 降级）、plan-status receipt PASS。duplicates 重登记 568→573 经独立核实合法（live 573=registry、HEAD worktree 570、净 +3 落 tokens.css light/dark 自相似）；`pnpm check` 链唯一残红 jsdom-pragma-whitelist 确认为 HEAD 既有（3 个 WT6 已提交文件，check 脚本与 whitelist 均未改动）。代码断言抽查全绿（CONSOLE_TOKEN_CSS 移除/tokens.css 双管线单一源/flake-panel 0 hex/viewer app.tsx 231 / spec-panels 439 / history-panel 114 均 <500/testid 与 reduced-motion 在位）；mmr 在途集零回退、roadmap WT7 保持 `todo`（执行者纪律）、美学零自评（rubric 草案为纯模板）。Minor 三则：mmr 名下 check-oversized-code-files.mjs 改动随 mmr 会话落库不入本项提交；app.tsx 实测 231 vs 记录 226（husky/计数点漂移，对 ≤500 规则无实质）；registry 注记「全落 tokens.css」与 jscpd 配对漂移有出入（诚实噪声内）。

## Deferred But Adjudicated

- 美学人工评审裁决：Classification: 人工门禁（非 AI 可裁）；Why Not Blocking Closure: roadmap :114/:122 双条款张力下的口径裁剪**已经需求方草案期签字（2026-11-29，本会话 AskUserQuestion 答复在案）**——WT7 翻面 = 程序化面 + 材料齐备（roadmap 行以注记形式 `done（程序化面；美学门禁延 WT8）` 落账）；裁决在 WT8 冻结文件合闸（合取 TR8 双盲门禁）；Successor Required: yes（WT8 人工评审即触发）
- prefers-color-scheme 自动跟随（现取手动切换 + 类机制）：Classification: watch-only residual；Why Not Blocking Closure: ui 现状即类机制双形态，自动跟随未入 WT7 面；Successor Required: no
