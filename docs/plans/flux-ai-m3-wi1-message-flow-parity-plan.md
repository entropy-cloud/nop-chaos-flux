---
status: active
mission: dsh-visual-parity
work-item: M3-WI1
verify: [typecheck, build, lint, test, check]
---

# flux-ai-m3-wi1-message-flow-parity-plan 消息流去气泡化 + 层级色调 + 工具行/回合条去卡片化

> Source: `docs/backlog/dsh-visual-parity-roadmap.md` M3-WI1；`docs/analysis/2026-12-14-dsh-parity-audit.md`（C 7P2+8P3、B 色调 2P2、D 部分 P2/P3）
> Related: `docs/components/deepseek-harness-replica/design.md`

## Current Baseline

- 四路核对总清单（audit 文档）已定级：C 路消息流 7 P2+8 P3、B 路色调 2 P2；每项带 DSH file:line 证据与 `--dsh-repl-*` 现状。
- 页面呈现层：`apps/playground/src/complex-pages/page-schemas/deepseek-harness-console.json` + `deepseek-replica.css`。
- **范围勘误（评审 iteration 1）**：三处呈现元素由**渲染器**持有，不在页面 CSS/schema 内——① exit-code 摘要徽标 `ai-tool-call-frame.tsx:258-271`（`CollapsedSummaryLine`，`ok ? border-success : border-destructive` 分支 + Badge 标记）；② 工具行状态 glyph/摘要色 `ai-tool-call-frame.tsx:396,440`；③ diff-totals 摘要 `ai-tool-call-frame.tsx:272-277`。本 plan **显式包含**这处渲染器呈现微调（仅样式分支/标记，不改契约/语义，附回归钉），并在 Targets 点名 `ai-tool-call-frame.tsx`。
- **exit-0 断言联动**：`deepseek-harness-visual.flux-spec.ts:201-202`（`exitOk.includes('exit 0')`）与 `deepseek-harness-tool-rows.test.tsx:75`（`dsh-terminal-exit-ok`）钉住页面 schema 的 exit 0 徽标；若按 C-11「仅失败态」移除该徽标，两处断言须同步校准——已入 Targets。
- 页面自己的 exit badge（schema `dsh-exit-badge`，json:275-279/329-333）与渲染器摘要徽标是**两处**，本 plan 只改渲染器摘要徽标（D-2 语义），schema 徽标保留并同步校准。
- 验收链：`FTS_EXPORT_SCREENSHOTS=1` 导出 + `deepseek-harness-visual.flux-spec.ts`（M2-WI5 建）。

## Goals

按 audit C/B 清单逐项对齐。**计数口径（iteration 2 校准）**：本 plan 覆盖 audit C 路 7 P2 + 7 P3（audit C 标题写"8 P3"但枚举仅 7 项，标题计数为误差；closure 以 audit 枚举原文为准）+ B 路色调子集 1 P2（色调反转）+ 4 P3（hairline/frame-top 描边/行高/头行，即 B-12/13/14/16；B-15 搜索排除），合计 **8 P2 + 11 P3**；B 路其余项（列表/宽度/面包屑等）→ M3-WI3。audit 的 P3 为未编号分号串——本 plan 的 C-N/B-N 为**主题引用标签**（非严格行序，C-4 为例是 P3 帽宽而非 P2 推理），逐项映射以 Goals 各条内嵌的 audit 原文内容为准，closure 逐条对照 audit 文档。

- **assistant 去气泡**：全宽透明叙述文（14px/24px、16px 块距、无底/边/头像）——audit C-1（schema `showAvatar:false` + article 级 CSS 中和，现 CSS 只打 inner content div 打不到 article）。
- **user 气泡**：淡蓝 rgb(237,243,254)+深字、单表面 radius 20px、`min(82%,70.2%)` 帽、去双层卡——C-2/3/4；附件 240×64 文件卡——C-5(P3)。
- **reasoning 行**：24px 左对齐流行（think 图标+点分隔+截断摘要），去左边框改 22px 缩进、时长归回合行——C-6/7/8。
- **工具行**：24px 无边框流线（状态靠 glyph/摘要色）+ 展开体行下内联 IN/OUT 卡（4px 缩进、去嵌套 collapse）+ exit 徽标中性胶囊+红点内联、仅失败态——C-9/10/11。
- **回合条**：底 hairline 左对齐时长行（tabular 数字+旋转 chevron），非居中标题卡——C-12。
- **usage**：透明 ghost pill（图标+"consumed N"），时长归回合行、模型仅入弹窗——C-13。
- **层级色调**：左栏 bluish-50 灰底/中央白底反转修正、hairline rgba(0,0,0,0.12)、去 frame-top 描边、行高 32px、头行 30px——B-1/12/13/14/16。
- **inherited 行**：14px branch 图标/13px tertiary/gap 12px/底距 20px——C-14。
- **assistant 内距 16px**——C-15。

## Non-Goals

- Composer 胶囊卡/ContextMeter/Stop 按钮/审批卡/Question 卡/Toast（→ M3-WI2）；会话列表/面包屑/tabs/终端（→ M3-WI3）；**token 色逐值（rgb(236,19,19)/amber-500/shimmer alpha 等 → M3-WI3）**。
- 不改渲染器**契约/语义**（本 plan 的渲染器触及仅限 `ai-tool-call-frame.tsx` 的三处**纯样式**分支/标记，附回归钉）；不动 M2 能力语义。
- **D-9 diff-totals 内联 `+N -M`**：从本 plan Goals 移出至 WI3（与 token 色同批）——它属 `ai-tool-call-frame.tsx` 摘要渲染且与颜色语义绑定（折叠态 inherit 色）。

## Task Route

- Type: `implementation-only change`（页面 CSS + schema 呈现形态）
- Owner Docs: `docs/analysis/2026-12-14-dsh-parity-audit.md`（总清单）、`docs/components/deepseek-harness-replica/design.md`
- Skill Selection Basis: none

## Infrastructure And Config Prereqs

- No infra prereqs。验收导出走既有 `FTS_EXPORT_SCREENSHOTS=1` + dev server 127.0.0.1:4175。

## Phase 1 — 消息呈现形态（C 路）

Targets: `apps/playground/src/complex-pages/deepseek-replica.css`, `apps/playground/src/complex-pages/page-schemas/deepseek-harness-console.json`, `apps/playground/src/complex-pages/__tests__/deepseek-harness-console-css.test.ts`（CSS-source 钉按需同步）, `packages/flux-renderers-ai/src/renderers/ai-tool-call-frame.tsx`（三处纯样式微调）, `tests/e2e/flux/deepseek-harness-visual.flux-spec.ts` + `apps/playground/src/complex-pages/__tests__/deepseek-harness-tool-rows.test.tsx`（若 exit-0 徽标移除则校准断言）
Skill: none

- [x] Fix: assistant 去气泡化（全宽透明叙述文、无头像卡）+ user 气泡淡蓝/单表面/20px 半径/帽宽 + 附件文件卡——audit C-1/2/3/4/5。
- [x] Fix: reasoning 前导行形态（24px 左对齐+点分隔）、去左边框、时长归回合行——C-6/7/8。
- [x] Fix: 工具行无边框流线（展开体行下内联 IN/OUT 卡、去嵌套 collapse，schema 层）+ 渲染器 `ai-tool-call-frame.tsx` 三处纯样式微调（状态 glyph/摘要色分支 C-9；exit 摘要徽标中性胶囊红点仅失败态 C-11）+ 同步校准 exit-0 两处断言——C-9/10/11。渲染器微调须附**显式回归钉**（`ai-tool-call-frame` 既有测试文件内新增 class/分支断言，先红后绿或随改同步）。
- [x] Fix: 回合条底 hairline 时长行 + usage ghost pill + inherited 行图标/字号/间距——C-12/13/14/15。

Exit Criteria:

- [x] audit C/B 列出的消息流与色调项全部有 CSS/schema 落点（逐条对应，无遗漏）。
- [x] CSS-source 契约测试按新值同步（`deepseek-harness-console-css.test.ts`）。
- [x] `docs/logs/` updated — decision-bearing entries only。

## Phase 2 — 层级色调与导出口径 + 验证

Targets: 同 Phase 1 + `tests/e2e/flux/deepseek-harness-visual.flux-spec.ts`（如断言受影响）
Skill: none

- [x] Fix: 左栏灰底/中央白底反转、hairline rgba(0,0,0,0.12)、去 frame-top 描边、行高/头行高度——B-1/12/13/14/16。
- [x] Proof: `pnpm --filter @nop-chaos/flux-renderers-ai test` / `pnpm --filter @nop-chaos/flux-playground test` / `pnpm typecheck` / `pnpm build` / `pnpm lint` / `pnpm test`（全量）/ `pnpm check` 实测 exit 0；e2e 单 spec 实跑绿；`FTS_EXPORT_SCREENSHOTS=1` 导出复跑产出 PNG（01–08 互异）。
- [x] Proof: 交付给 coordinator 目检（PNG 落 run dir；executor 不目检）。

Exit Criteria:

- [x] audit 清单项逐条有落点；程序化断言零回退。
- [x] `docs/logs/` updated（closure 汇总条目）。

## Test Strategy

Tier: **Must automate**（CSS-source 契约 + 既有渲染器断言）+ AI 目检补充。程序化断言不降级。

## Execution

- Executor: m3wi1-executor-20261215
- Scope: message-flow de-bubble + hierarchy tones (deepseek-replica.css / deepseek-harness-console.json) + ai-tool-call-frame.tsx three pure-style tweaks (C-9 neutral frame border, C-11 failure-only exit capsule) + regression pins (ai-tool-call-frame-body.test.tsx) + assertion calibration (deepseek-harness-tool-rows.test.tsx, deepseek-harness-visual.flux-spec.ts, deepseek-harness-console-css.test.ts).
- 落点明细：C-1（showAvatar:false + article 级透明/无框/16px 内距 14/24）· C-2/3/4（rgb(237,243,254)/radius 20px/min(82%,70.2%) 帽）· C-5（attachments item 240×64）· C-6/7/8（reasoning 左对齐流线、title 改「思考 · …」、body 22px 缩进去左边框）· C-9（renderer NEUTRAL_FRAME_CLASS + 页面 .dsh-tool-row border:none 24px 流线）· C-10（terminal ok/error 两处嵌套 collapse 去除，IN/OUT body 常驻内联 4px 缩进）· C-11（exit-0 不渲染徽标；非零中性胶囊+红点）· C-12（turn bar 底 hairline + title「已完成 · 用时 12.8s」）· C-13（usage 单 ghost pill「consumed 4.3k tokens」；时长/模型移出）· C-14（⑂ 14px/13px/gap 12px/底距 20px）· C-15（assistant 内距 16px）· B-1/12/13/14/16（左灰右白反转、hairline rgba(0,0,0,0.12)、去 frame-top、会话行 32px、头行 30px/10px inset）。D-9 diff-totals 未触碰（WI3）。
- Deviations:
  - exit-0 两处断言（visual spec 201-202 / tool-rows:75）程序化值未变——它们钉的是页面 schema 的 `dsh-terminal-exit-ok` 徽标（按 plan line 19 保留），renderer 徽标变化由新回归钉覆盖；校准方式为补注释明确「page-schema badge」归属。
  - schema 文案/结构变化连带校准了三个既有断言块：turn title 正则（已折叠回合→已完成 · 用时 12.8s）、usage pills 断言（单 pill + 负断言）、terminal body 断言（去 openCollapse，body 常驻内联）。
  - 既有 dev server（PID 95911）vite JSON 模块缓存陈旧（stale schema 导致首跑红），重启同一端口 127.0.0.1:4175 后复跑绿。
  - 保留了 worktree 中既有未提交 WIP（deepseek-replica.css min-width:0 钉、visual spec scrollRegionIntoView 系列，2026-12-14 AI 目检 P2 修复），未回滚。
- 目检修复追加（2026-12-15，coordinator AI 目检 feedback on `_tmp/m3wi1-shots-20261215/`）：region 04 reasoning 前导行 / region 07 回合条仍呈带边框圆角胶囊卡——根因是 collapse 触发头自带 `rounded-lg border px-4 py-3 hover:bg-muted`（open 态 `bg-muted`）未被页面 CSS 中和。修复：`deepseek-replica.css` 新增 `.dsh-reasoning / .dsh-turn-process` 两类 collapse 触发头的 border/radius/bg/shadow/padding 中和 + open/hover 再中和（仅页面呈现层，渲染器契约不动）；CSS-source 钉同步新增 1 断言。过程坑：vite 对 `styles.css`（Tailwind 入口）内 `@import` 的 deepseek-replica.css 改动**不失效**编译缓存（touch 入口亦无效），需重启 dev server；程序化确认 computed style border-width 0/none、radius 0、padding 2px 后才重导 PNG。

## Verification

- pass flux-renderers-ai-test 2026-12-15T07:12 exit=0
  117 files / 963 tests passed
- pass flux-playground-test 2026-12-15T07:15 exit=0
  77 files / 736 tests passed（含 13 项 CSS-source 契约 + tool-rows 校准断言）
- pass typecheck 2026-12-15T07:19 exit=0
- pass build 2026-12-15T07:20 exit=0
- pass lint 2026-12-15T07:21 exit=0
- pass test-full 2026-12-15T07:49 exit=0
  全 workspace：约 18,510 passed / 0 failed
- pass check 2026-12-15T07:45 exit=0
  零新增红（registered baselines 之外无新命中）
- pass e2e-deepseek-harness-visual 2026-12-15T23:32Z exit=0
  `node packages/flux-test-server/dist/cli.js --spec tests/e2e/flux/deepseek-harness-visual.flux-spec.ts` — 1 passed / 0 failed（37.7s）
- pass e2e-export-screenshots 2026-12-15T23:35Z exit=0
  `FTS_EXPORT_SCREENSHOTS=1` 复跑 1 passed；PNG 落 `_tmp/flux-runs/2026-12-14T23-35-06-083Z-deepseek-harness-visual/` 并复制至 `_tmp/m3wi1-shots-20261215/`（13 张；01–08 全部在位，cksum 两两互异）。未写 tests/e2e/artifacts/，未 commit。
- pass flux-playground-targeted-retest 2026-12-15T07:47 exit=0
  目检修复后：css-contract（14 项）+ tool-rows 32 tests passed。
- pass flux-playground-test-full 2026-12-15T07:52 exit=0
  目检修复后全量：77 files / 737 tests passed。
- pass e2e-export-screenshots-postfix 2026-12-15T23:59Z exit=0
  `FTS_EXPORT_SCREENSHOTS=1` 复跑 1 passed / 0 failed；PNG 刷新 `_tmp/m3wi1-shots-20261215/`（13 张 cksum 互异；04=2111825204、07=1073916341，均较修复前字节相异）。程序化钉：reasoning/turn 触发头 computed style border-width 0 / style none / radius 0 / padding 2px。

## Draft Review Record

- dispatch review #review-fp3-flux-ai-m3-wi1-message-flow-parity-plan-2-9d41c3b7 to agent_de14ce5c-4ad5-4cb4-87fd-4d8018f9a179
- dispatch review #review-fp3-flux-ai-m3-wi1-message-flow-parity-plan-1-5c2a91e0 to agent_fa239138-820e-41ea-8cc3-6ad28fff91c1
- 2026-12-15：iteration 2，共识 pass #review-fp3-flux-ai-m3-wi1-message-flow-parity-plan-2-9d41c3b7
  - 评审结论：iteration-1 全部 2 blocking + 3 should-fix 确认消解（行号逐一核实：ai-tool-call-frame.tsx 三处、exit-0 两断言、showAvatar/article CSS 诊断）；遗留 2 should-fix（C-N 标注非严格行序应降级为主题标签；计数口径 8→7 P3、B 2P2+3P3→1P2+4P3）——均已回写（计数口径改为 8 P2 + 11 P3 + audit 标题误差说明；C-N 改主题引用标签）。非阻塞建议：executor 触碰 ai-tool-call-frame.tsx 时补一条显式回归钉（已写入 Phase 1）。
- 2026-12-15：iteration 1，共识 reject #review-fp3-flux-ai-m3-wi1-message-flow-parity-plan-1-5c2a91e0
  - 评审结论：2 blocking（"只动 CSS/schema"范围声明对 C-11 exit 徽标/C-9 状态 glyph/D-9 diff-totals 三处渲染器持有元素为假；D-9 同时出现在 Goals 与被 Non-Goals 推迟的矛盾）+ 4 should-fix（exit-0 断言联动未列 Targets；audit P3 无编号致"逐条对应"不可机械校验；P2/P3 计数口径不符；assistant 去气泡需 schema showAvatar + article 级 CSS）。已全部回写：范围勘误（显式纳入 ai-tool-call-frame.tsx 纯样式微调）、D-9 移出至 WI3、Targets 补两处断言文件与渲染器文件、计数口径与引用序说明、assistant 去气泡落点补全。

## Closure

- dispatch audit #audit-fp3-flux-ai-m3-wi1-message-flow-parity-plan-1-7e20a944 to agent_428cab4c-3029-421b-8e9d-ff7fc25fc4ba
- accepted #audit-fp3-flux-ai-m3-wi1-message-flow-parity-plan-1-7e20a944: 独立复验通过——audit C/B 全部范围内项有落点（CSS/schema/renderer 逐项核实）；C-11 exit-0 无摘要 + 非零中性胶囊红点、C-9 statusColorClass 移除、D-9 未触（WI3）；渲染器零契约变更；独立复跑 renderers-ai / playground（77f/737t）/ typecheck 均 exit 0；ledger 回执与 checkbox 真实性干净；screenshots 卫生干净（artifacts 空、PNG 全在 \_tmp/）；并行 WIP 未越界（Deviations 已登记）。残留 3 项均非阻断：worktree 未提交 WIP（交付 commit 须窄范围）、docs/logs/ 根部游离的 2026-12-14.md（既有，另行清理）、重复空 Verification 标题（本条随手修）。
- AI 目检证据：`_tmp/side-by-side-m3wi1/`（6 组 DSH 真机 vs replica 并排）；修复后终检通过（04/07 卡片 chrome 已消除）。

## Deferred But Adjudicated

### D-9 diff-totals 内联 `+N -M` 与 token 语义色逐值

- Classification: `deferred to successor work item`
- Why Not Blocking Closure: 与颜色语义绑定（折叠态 inherit 色），与 M3-WI3 token 逐值同批处理更连贯。
- Successor Required: yes（M3-WI3）
