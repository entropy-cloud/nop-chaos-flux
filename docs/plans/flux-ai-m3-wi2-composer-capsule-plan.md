---
status: active
mission: dsh-visual-parity
work-item: M3-WI2
verify: [typecheck, build, lint, test, check]
---

# flux-ai-m3-wi2-composer-capsule-plan Composer 胶囊卡重构 + ContextMeter + 发送位三态 + HITL 卡 + Toast + shimmer 色

> Source: `docs/backlog/dsh-visual-parity-roadmap.md` M3-WI2；`docs/analysis/2026-12-14-dsh-parity-audit.md`（A 路 7 P2 + 7 P3、D 路 shimmer 2 P2）
> Related: `docs/components/deepseek-harness-replica/design.md`、WI1 plan（同验收链：导出 PNG → AI 目检 → 差异归零）

## Current Baseline

- audit A 路（Composer/HITL）：7 P2（胶囊卡、chips 常驻、ContextMeter 环、Stop 蓝圆、审批卡、Question 卡、Toast）+ 7 P3（steer tooltip、Continue 三角、焦点环、无标签 chip、快捷键提示、附件入"+"、占位）；D 路 shimmer 2 P2（D-1 色过重无暗色覆盖、D-3 聊天蓝 override 缺失）。
- **呈现层归属（WI1 同款勘误，落点须先核）**：
  - **渲染器持有**：`ai-sender.tsx:173-183` Stop 按钮 `variant="destructive"`（:176；A-4 需改蓝圆——**纯样式分支**：`running` 态按钮 variant/className，不改语义/回调）；**焦点环（A-P3）不在 sender 自有 class**——ring 样式来自 ui 基类 `packages/ui/src/components/ui/textarea.tsx:12`（`focus-visible:ring-3` 等），改法为 sender 传入 className 覆盖基类 ring（回归钉断言覆盖类，非 sender 自有 class）；shimmer 色值**全部**在 `packages/flux-renderers-ai/src/styles.css:896`（`hsl(--foreground)/0.9`，D-1 吻合）——`text-shimmer.tsx:32-43` 只输出 marker 零色值，dark 覆盖与聊天蓝 override 也全部落 CSS。
  - **App shell 持有（Toast 机制裁决）**：`<Toaster/>` 是 App 全局唯一持久挂载（`apps/playground/src/App.tsx:303-306`，契约：路由切换不得杀 in-flight toast，页面不得自挂）。本 plan 改法 = **route-scoped prop**：App.tsx 挂载点按 hash 路由判断（仅 `#/complex-pages/deepseek-harness-console` 时传 `position="top-center"`，sonner props 透传已核实 `packages/ui/src/components/ui/sonner.tsx:54-75`），其他页面零影响；深色横幅样式经 `[data-testid="dsh-toast-container"]` 后代选择器落 `deepseek-replica.css`（该 CSS 本就是全局 import，可命中 portal 内容）。App.tsx 显式入 Targets。
  - **页面持有**（`deepseek-harness-console.json` + `deepseek-replica.css`）：胶囊卡形态（A-1）、chips 菜单化（A-2）、ContextMeter 环（A-3，现为宽 progress 条 schema `type:"progress" dsh-context-meter` :758-763）、审批卡头/警告条/代码块（A-5，schema `dsh-hitl-approval-card` :967）、Question 卡编号选项/分页器/Skip/**Remember 入行内**（A-6 + roadmap WI2 明列项，schema `dsh-question-card` :1016）、模型/计划无标签 chip（A-P3）、附件入"+"（A-P3）、chips 现状为常驻 `dsh-command-card` :524-535（菜单原型已有 `ai-prompts dsh-command-menu` :768-777）。
- 验收链：`FTS_EXPORT_SCREENSHOTS=1` + `deepseek-harness-visual.flux-spec.ts`（regions 08/09a/09b/10/11/12 覆盖 composer/HITL/Toast）；DSH 真机对照 `_tmp/dsh-ref/`。
- DSH 源码证据以 audit A 每项 file:line 为准（closure 逐条对照 audit 原文；A-N 为主题引用标签，非严格行序）。

## Goals

计数口径：A 路 7 P2 + 7 P3 中可落地项（占位项除外）+ D 路 shimmer 2 P2 = **9 P2 + 6 P3**。

- **胶囊卡**（A-1）：composer 单卡 radius-panel + hairline + 软阴影，文本行 + 控制行两段式。
- **chips 菜单化**（A-2）：`/compact` `/plan` `/fork` 非常驻，由 `/` 或 "+" 触发菜单。
- **ContextMeter**（A-3）：卡片下方小环 + 百分比，点击弹面板（现有宽 progress 条替换）。
- **Stop 蓝圆**（A-4）：running 态发送位为蓝色圆形 + 圆角方块 glyph（renderer 纯样式分支）；**Continue 三角**（A-P3）与 **steer tooltip**（A-P3）同批。
- **审批卡**（A-5）：警告条 + StateDot + 「等待审批」头 + 15px/500 标题 + 13px 代码字体命令块。
- **Question 卡**（A-6）：编号选项 chip + 选中高亮 + 分页器 + Skip + 最小化/关闭 + Remember 入行内。
- **Toast**（A-7）：顶部居中深色横幅（composer 列锚定；机制见 Current Baseline「App shell 持有」裁决——App.tsx route-scoped `position` prop + replica.css portal 深色样式）。
- **焦点环**（A-P3）：运行期去除 sender 焦点环（蓝色 caret 保留为信号）。
- **快捷键提示 / 附件入"+" / 无标签 chip**（A-P3 ×3）。
- **shimmer 色**（D-1/D-3）：light 30% 黑 mix、dark 45% 白 mix（`prefers-color-scheme` 覆盖）；聊天作用域蓝 override（DSH ChatView 深潜蓝 mix）。

## Non-Goals

- 会话列表/面包屑/tabs/终端/token 语义色逐值/diff-totals（→ M3-WI3）。
- 不改渲染器契约/语义（sender 事件流、questionCard 激活协议、toast 管线均不动）；渲染器触及仅限 `ai-sender.tsx` 呈现分支与 `text-shimmer`/`styles.css` 色值，附回归钉。
- M2 能力语义（审批/questionCard/toast 的状态机零改动）。

## Task Route

- Type: `implementation-only change`（页面 CSS/schema 呈现形态 + 渲染器纯样式微调）
- Owner Docs: `docs/components/deepseek-harness-replica/design.md`（composer/HITL 章节同步）
- Skill Selection Basis: none

## Infrastructure And Config Prereqs

- No infra prereqs。验收导出走既有 `FTS_EXPORT_SCREENSHOTS=1` + dev server 127.0.0.1:4175（注意 WI1 发现的 vite `@import` 子 CSS 缓存坑：改 deepseek-replica.css 后须重启 dev server 才导出）。

## Phase 1 — Composer 胶囊卡 + 发送位三态 + ContextMeter

Targets: `apps/playground/src/complex-pages/deepseek-replica.css`, `apps/playground/src/complex-pages/page-schemas/deepseek-harness-console.json`, `packages/flux-renderers-ai/src/renderers/ai-sender.tsx`（A-4 + 焦点环 纯样式）, `packages/flux-renderers-ai/src/renderers/__tests__/`（sender 回归钉）, `apps/playground/src/complex-pages/__tests__/deepseek-harness-console-css.test.ts` + `deepseek-harness-composer-hitl.test.tsx`
Skill: none

- [x] Fix: 胶囊卡两段式单卡 + chips 菜单化 + 无标签 chip + 附件入"+"（页面层）。
- [x] Fix: ContextMeter 小环 + 百分比 + 点击面板（页面层替换宽 progress 条）。
- [x] Fix: sender Stop 蓝圆 glyph 分支 + Continue 三角 + steer tooltip + 运行期焦点环去除（renderer 纯样式，附回归钉：running/else 分支 class 断言）。
- [x] Proof: CSS-source 契约 + composer-hitl 测试同步；定向测试绿。

## Phase 2 — HITL 卡 + Toast + shimmer 色 + 验证

Targets: 同 Phase 1 + `apps/playground/src/App.tsx`（Toaster route-scoped position，见裁决）, `apps/playground/src/app.test.tsx`（App 级回归钉）, `packages/flux-renderers-ai/src/styles.css`, `packages/flux-renderers-ai/src/renderers/ai-bubble/__tests__/`（shimmer 钉按需同步）, `tests/e2e/flux/deepseek-harness-visual.flux-spec.ts`（如断言受影响）
Skill: none

- [x] Fix: 审批卡警告条/StateDot/头/标题/命令块（schema region 内容 + CSS）。
- [x] Fix: Question 卡编号选项/选中高亮/分页器/Skip/最小化 + Remember 入行内（schema region 内容 + CSS）。App 级回归钉落 `apps/playground/src/app.test.tsx`（既有 App shell 测试，新增 route-scoped position 断言）。
- [x] Fix: Toast 顶部居中深色横幅（App.tsx route-scoped position prop + `[data-testid=dsh-toast-container]` 深色横幅 CSS，附 App 级回归钉：仅 DSH 路由传 top-center，其他路由不传）。
- [x] Fix: shimmer alpha 0.3/0.45 + dark 覆盖 + 聊天蓝 override（全部落 `styles.css`；`text-shimmer.tsx` 无色值仅按需动 marker——零改动，色值全落 CSS，附 CSS-source 级回归钉，不断言 computed mask）。
- [x] Proof: `pnpm --filter @nop-chaos/flux-playground test` / `pnpm --filter @nop-chaos/flux-renderers-ai test` / `pnpm typecheck` / `pnpm build` / `pnpm lint` / `pnpm test`（全量）/ `pnpm check` 实测 exit 0；e2e visual spec 实跑绿；`FTS_EXPORT_SCREENSHOTS=1` 导出复跑（08/09a/09b/10/11/12 与受影响 region PNG 刷新且互异）。
- [x] Proof: coordinator AI 目检（与 `_tmp/dsh-ref/` 并排，PNG 落 `_tmp/`）——2026-12-15 终检通过（08 胶囊卡/小环、09a 蓝圆 stop 位、10 琥珀审批条+13px 代码块、11 编号选项/分页器/Skip/最小化、12 顶部居中深色横幅）。

Exit Criteria:

- [x] audit A + D-shimmer 各项逐条有落点（渲染器持有项以回归钉证明）。
- [x] 程序化断言零回退；`docs/logs/` updated。

## Test Strategy

Tier: **Must automate**（sender 分支/shimmer 色值 CSS-source 契约）+ AI 目检补充。程序化断言不降级。

## Draft Review Record

- dispatch review #review-fp3-flux-ai-m3-wi2-composer-capsule-plan-2-cc19d7f2 to agent_7a168215-81cf-4293-a1ee-e1963a5b3a46
- 2026-12-15：iteration 2，共识 pass #review-fp3-flux-ai-m3-wi2-composer-capsule-plan-2-cc19d7f2
  - 评审结论：B-1/S-1/S-2 全部确认消解（sonner 透传 :54-75、全局 import styles.css:32 + 无 portal、textarea 基类 :12-14、styles.css:896 逐一核实）；route-scoped 机制不破坏持久挂载契约（App 已有 RouteSpec 可用）；遗留 2 非阻断 should-fix——Goals A-6 漏「Remember 入行内」一行、App 级回归钉未点名测试文件——已回写（A-6 已含 Remember；钉落 apps/playground/src/app.test.tsx）。
- dispatch review #review-fp3-flux-ai-m3-wi2-composer-capsule-plan-1-4b8e21cd to agent_d188ca23-9043-4049-b9ff-92c1acf7a871
- 2026-12-15：iteration 1，共识 reject #review-fp3-flux-ai-m3-wi2-composer-capsule-plan-1-4b8e21cd
  - 评审结论：1 blocking（B-1 Toast 归属失实——`<Toaster/>` 为 App 全局唯一持久挂载 `App.tsx:303-306`，非页面配置，页面自挂被契约禁止；落点 App.tsx 未入 Targets）+ 3 should-fix（S-1 焦点环在 ui textarea 基类 `textarea.tsx:12` 非 sender 自有 class；S-2 shimmer 色值全在 `styles.css:896`，text-shimmer.tsx 零色值；S-3 roadmap 明列的「Remember 入行内」未入 Goals 亦未裁决）。已全部回写：Toast 机制裁决为 route-scoped `position` prop（sonner props 透传已核实）+ portal 深色 CSS，App.tsx 入 Targets 并附 App 级回归钉；焦点环/shimmer baseline 归属改正；Remember 入 A-6 Goals。

## Execution

- Executor: m3wi2-executor-20261215（独立执行会话）
- Scope: Phase 1 + Phase 2 全量——页面层（`deepseek-harness-console.json` + `deepseek-replica.css` + `page-data-deepseek.ts`）、渲染器纯样式（`ai-sender.tsx` running 分支蓝圆 seat + steer tooltip 切换 + 运行期焦点环覆盖；`styles.css` shimmer D-1/D-3 色值）、App shell（`App.tsx` route-scoped Toaster position，RouteSpec 判定）+ 回归钉（`ai-sender-stop-seat.test.tsx`、`markdown-content.test.tsx` shimmer 色钉 + dark census 12/18 同步、composer-hitl 测试同步、app.test.tsx App 级钉、`deepseek-harness-console-css.test.ts` CSS-source 钉 ×4 组）。e2e spec 同步（region 08 菜单非驻留断言、region 10 审批头断言）；`e2e-dom-assertion-baseline.json` evaluate 1789→1788 收紧登记。

Deviations（诚实记录）:

1. Continue 三角（A-P3）：落在页面 schema——`dsh-btn-continue` label 加 "▶" 前缀并保留 send-seat 覆层定位（渲染器无 recoverable 状态，不改契约）；非 ai-sender 分支。
2. 附件入"+"（A-P3）：`ai-attachments` 为自足 widget（pick 按钮渲染器内部），落点为 "+" 圆钮（开命令菜单）与附件 pick 按钮并排 ghost 化的近似呈现，未真合并进同一圆钮（需渲染器改动，Non-Goals 排除）。
3. Remember 入行内：落点为审批卡（DSH ApprovalCard actionRow 形态；question 卡无 remember 语义）——checkbox 绝对定位至卡内 action 行左下，非渲染器内部注入，呈现近似。
4. shimmer 聊天蓝 override（D-3）落 `.nop-ai-bubble` copy 带；standalone `.nop-ai-tool-call` 保持中性 30%/45% mix（DSH ChatView 作用域语义对齐）。`markdown-content.test.tsx` dark media census 10/16 → 12/18 属测试同步。
5. 快捷键提示（A-P3）：审批接管 hint 移除 "· Enter=Allow / Esc=Reject" 尾巴（schema 文案），键位行为零改动。

## Verification

- pass playground-test 2026-12-15T09-20 exit=0
- pass renderers-ai-test 2026-12-15T08-23 exit=0
- pass typecheck 2026-12-15T09-05 exit=0
- pass build 2026-12-15T09-07 exit=0
- pass lint 2026-12-15T09-09 exit=0
- pass test 2026-12-15T09-25 exit=0
- pass check 2026-12-15T09-16 exit=0
- pass e2e-visual 2026-12-15T09-26 exit=0

Verification notes (continuation prose, not receipt lines):

- playground-test：`pnpm --filter @nop-chaos/flux-playground test` 77 files / 746 tests passed。
- renderers-ai-test：`pnpm --filter @nop-chaos/flux-renderers-ai test` 118 files / 969 tests passed。
- typecheck / build / lint：turbo 49/49 tasks each。
- test：全量 `pnpm test` 93/93 turbo tasks successful。
- check：`pnpm check` exit 0 零新增命中；唯一基线变化 = e2e-dom-assertion-gate evaluate 1789→1788 收紧登记（region 08 菜单非驻留化后删除一个 ft.evaluate 计数站点，baseline reRegistrationNotes 已注记）。
- e2e-visual：`node packages/flux-test-server/dist/cli.js --spec tests/e2e/flux/deepseek-harness-visual.flux-spec.ts` 1 passed / 0 failed，两跑（普通 + `FTS_EXPORT_SCREENSHOTS=1` 导出）均绿；13 张 PNG 落 `_tmp/m3wi2-shots-20261215/`（run dir `_tmp/flux-runs/2026-12-15T01-26-09-920Z-deepseek-harness-visual`），13 cksum 全互异，08/09a/09b/10/11/12 六区域互异；executor 初检：08 胶囊卡两段式 + "+"钮 + 环形 62%、10 警告条「等待审批」+ 13px 代码块、12 顶部居中深色横幅均呈（正式 AI 目检归 coordinator）。

## Closure

- dispatch audit #audit-fp3-flux-ai-m3-wi2-composer-capsule-plan-1-3f95c1d6 to agent_a2a8fcbf-7785-483e-a9de-bafd93fb386a
- accepted #audit-fp3-flux-ai-m3-wi2-composer-capsule-plan-1-3f95c1d6: 独立复验通过——sender Stop 蓝圆/焦点环覆盖、shimmer 蓝混色、App route-scoped position（持久单挂载契约完好）、页面 schema/CSS 逐项核实；独立复跑 renderers-ai（118f/969t）/ playground（746t）/ typecheck exit 0；5 项 Deviations 均为诚实裁决非静默降级；baseline 变化为收紧（1789→1788）；screenshots 卫生干净。非阻断残留：交付 commit 须窄范围（同文件有 M2-WI4 未提交 WIP）、roadmap 文字须与 Remember 落点同步（已随手改）、终 commit 前做一次非缓存 typecheck。
- AI 目检证据：`_tmp/side-by-side-m3wi2/`（3 组并排）+ `_tmp/m3wi2-shots-20261215/`（10/11/12 终检）。

## Deferred But Adjudicated
