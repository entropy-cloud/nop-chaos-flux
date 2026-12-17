---
status: active
mission: dsh-visual-parity
work-item: M3-WI3
verify: [typecheck, build, lint, test, check]
---

# flux-ai-m3-wi3-session-list-tokens-plan 会话列表结构化 + 面包屑/tabs + token 语义色逐值 + P3 扫尾

> Source: `docs/backlog/dsh-visual-parity-roadmap.md` M3-WI3；`docs/analysis/2026-12-14-dsh-parity-audit.md`（B 路 9 P2 + 5 P3、D 路 P3 含 D-9——自 WI1 移入）
> Related: `docs/components/deepseek-harness-replica/design.md`；WI1/WI2 plan（同验收链）

## Current Baseline

- **呈现层归属（已核，executor 落点前复核行号）**：
  - **渲染器持有（结构性，需 additive 扩展）**：`ai-conversations.tsx` 现为扁平列表（搜索/新建/重命名/删除，`normalizeConversations`），**无** workspace 分组头（B-4）、leading 状态点（B-3）、10px 相对时间（B-3）、hover-only 操作图标（B-3）——需给 `AiConversationInfo`/schema 增加可选字段（如 `status`、`group`、`updatedLabel`）+ 渲染分支，**additive、默认关闭路径零影响**，附回归钉。无分组数据时渲染退化为现状。
  - **渲染器持有（纯样式/结构微调）**：D-9 diff-totals 内联 `+N -M`（`ai-tool-call-frame.tsx:278-283`，WI1 未触）；turn-error/max-tokens 两行式（`ai-status-rows.tsx`）；stopped 徽标为 `ai-bubble/index.tsx:286-291` 内联 markup（`Badge variant="outline"` + `data-slot="ai-bubble-stopped"`）——quiet tag 形态经 CSS override 该 data-slot 实现，hover-fill 需显式 `:hover` 规则。
  - **token 消费层（色值机制，已核）**：status 色现为 token 消费（`ai-status-rows.tsx:23,41,69` `text-destructive`/`bg-warning`；`styles.css:57,138,146,154,786` `hsl(var(--destructive…))`），包内**无** rgb(236,19,19)/amber-500 字面量——修法 = `deepseek-replica.css` 页面作用域 token remap（--destructive/--warning 局部覆盖），非改包级 token。
  - **页面持有**（`deepseek-harness-console.json` + `deepseek-replica.css`）：选中行 6% 灰 12px 圆角填充无描边（B-2；现样式为**渲染器自有 class** `ai-conversations.tsx:120` `border-primary bg-accent`，今日无页面 override——修法 = 页面 CSS 对 `[data-slot='ai-conversations-item'][data-active]` override）、"+新建会话"全宽 38px 条（B-5）、左栏 280px + 右栏 45%（B-6/7，宽度部分；**拖拽手柄**：`resizable` 渲染器已存在且注册（`flux-renderers-layout/src/resizable-renderer.tsx`，schemas:399-409，persistStatePath）——但 `.dsh-frame` flex→resizable 是**页面 schema 结构重排**非纯 CSS，本 WI 先落固定 280/45%，resizable 转换 → Deferred）、面包屑链（B-8）、视图 tabs 行（B-9）、右栏顶部全宽 strip tab（B-10）、终端白底 13px label-primary（B-11）、hairline/行高/头行（B-P3，WI1 已修 B-12/13/14/16，本 WI 复核残留）。
- DSH 源码证据以 audit B/D 每项 file:line 为准（A-N 同款主题引用标签规则）。
- 验收链：`FTS_EXPORT_SCREENSHOTS=1` + visual spec（regions 01/02/05/06/07 + 全 spec 回归）；DSH 真机对照 `_tmp/dsh-ref/`（含 dsh-06-hover-row 会话行 hover 态、dsh-07-header）。

## Goals

计数口径（iteration 1 评审校准）：audit B 为 11 P2 + 5 P3，WI1 已修 B-1 + B-12/13/14/16（4 P3）→ 本 WI B 残留 **10 P2 + 1 P3（B-15）**；D 路 P3 为 **7 项**（stopped/turn-error/max-tokens/error色/warning色/diff-totals/loading）——合计 **10 P2 + 8 P3**（roadmap M3-WI3 行的「9 P2+5 P3」为继承误计，closure 以 audit 原文逐条对照）。

- **会话行解剖**（B-2/3）：hover-only 操作图标、leading 状态点、10px 相对时间、选中 6% 灰圆角填充无描边。
- **workspace 分组头**（B-4）：additive 分组渲染（无分组数据时退化现状）。
- **新建条**（B-5）：全宽 38px 居中条（12px 圆角 hairline）。
- **栏宽**（B-6/7）：左 280（264–420 clamp）、右栏 45%（固定值，CSS）；resizable 拖拽转换 → Deferred（见 Deferred 节）。
- **B-15 搜索入 section header**：Deferred 裁决（见 Deferred 节——需渲染器 header 变体契约，本 WI 不做）。
- **面包屑链 + 视图 tabs + strip tab**（B-8/9/10）：页面 schema 结构。
- **终端**（B-11）：白底 13px label-primary。
- **token 语义色**（D-P3）：error rgb(236,19,19)、warning amber-500、stopped 无边框 hover-fill 11px quiet tag、turn-error 粗红两行、max-tokens 琥珀粗标题+hint、loading 时长时钟。
- **D-9**：diff-totals 内联 `+N -M`（ASCII 连字符、折叠态 inherit 色；`ai-tool-call-frame.tsx` 纯样式 + 回归钉）。

## Non-Goals

- 不改 M2 能力语义（conversations 事件流、审批/HITL 协议、toast 管线）；渲染器触及仅限 **additive 可选字段 + 纯样式分支**，默认路径零回归，附回归钉。
- Composer/HITL/消息流已由 WI1/WI2 闭环的项不再触碰。
- 拖拽手柄若页面布局渲染器不支持 → Deferred But Adjudicated（不硬造）。

## Task Route

- Type: `implementation-only change`（页面 CSS/schema + 渲染器 additive 扩展/纯样式微调）
- Owner Docs: `docs/components/deepseek-harness-replica/design.md`（会话列表/tabs 章节同步）
- Skill Selection Basis: none

## Infrastructure And Config Prereqs

- No infra prereqs。验收导出同前（vite `@import` 缓存坑：改 CSS 后重启 dev server 再导出）。

## Phase 1 — 会话列表结构化（渲染器 additive + 页面 CSS）

Targets: `packages/flux-renderers-ai/src/renderers/ai-conversations.tsx`, `packages/flux-renderers-ai/src/engine/types.ts` + `src/schemas.ts`（可选字段）, `packages/flux-renderers-ai/src/renderers/__tests__/`（回归钉）, `apps/playground/src/complex-pages/page-schemas/deepseek-harness-console.json`, `apps/playground/src/complex-pages/page-data-deepseek.ts`, `apps/playground/src/complex-pages/deepseek-replica.css`, `apps/playground/src/complex-pages/__tests__/deepseek-harness-console-css.test.ts`
Skill: none

- [ ] Add: `AiConversationInfo` 可选 `status`/`group`/`updatedLabel` 字段 + 渲染分支（状态点/相对时间/分组头），无数据路径零变化；回归钉两种路径。
- [ ] Fix: 选中行 6% 灰填充、hover-only 操作、新建全宽条、栏宽 280/45%（页面 CSS/schema）。
- [ ] Proof: renderer 双路径单测 + CSS-source 契约同步；定向测试绿。

## Phase 2 — 面包屑/tabs/终端 + token 语义色 + D-9 + 验证

Targets: 同 Phase 1 + `packages/flux-renderers-ai/src/renderers/ai-tool-call-frame.tsx`（D-9 纯样式）, `packages/flux-renderers-ai/src/renderers/ai-status-rows.tsx`（turn-error/max-tokens 两行式，纯呈现）, `packages/flux-renderers-ai/src/renderers/ai-bubble/renderers/loading.tsx`（时钟，纯呈现）, `packages/flux-renderers-ai/src/styles.css`（语义色）, `packages/flux-renderers-ai/src/renderers/ai-bubble/__tests__/`（loading 时钟钉）, 对应其他 `__tests__/`, `tests/e2e/flux/deepseek-harness-visual.flux-spec.ts`（如断言受影响）
Skill: none

- [ ] Fix: 面包屑链 + 视图 tabs 行 + 右栏顶部 strip tab（页面 schema）。
- [ ] Fix: 终端白底 13px label-primary（页面 CSS）。
- [ ] Fix: token 语义色逐值 + stopped quiet tag + turn-error/max-tokens 两行式 + loading 时长时钟（色值 CSS；两行式/时钟为纯呈现分支——**时钟落 `ai-bubble/renderers/loading.tsx`**：挂载起 client-side 计时，「用时 N 秒」随 loading 消失卸载，不触引擎契约，附 fake-timer 回归钉）。
- [ ] Fix: D-9 diff-totals 内联 `+N -M`（`ai-tool-call-frame.tsx` 纯样式 + 回归钉）。
- [ ] Proof: `pnpm --filter @nop-chaos/flux-renderers-ai test` / `pnpm --filter @nop-chaos/flux-playground test` / `pnpm typecheck` / `pnpm build` / `pnpm lint` / `pnpm test`（全量）/ `pnpm check` 实测 exit 0；e2e visual spec 实跑绿；`FTS_EXPORT_SCREENSHOTS=1` 导出复跑（PNG 刷新互异）。
- [ ] Proof: coordinator AI 目检（与 `_tmp/dsh-ref/` 并排，PNG 落 `_tmp/`）。

Exit Criteria:

- [ ] audit B/D 残留项逐条有落点（渲染器持有项以回归钉证明；Deferred 项有裁决记录）。
- [ ] 程序化断言零回退；`docs/logs/` updated。

## Test Strategy

Tier: **Must automate**（additive 字段双路径 + 纯样式分支回归钉 + CSS-source 契约）+ AI 目检补充。程序化断言不降级。

## Draft Review Record

## Execution

- Executor: m3wi3-executor-20261215
- Scope: Phase 1 + Phase 2 全量（会话列表 additive 字段/分组/状态点/相对时间、页面 CSS B-2/3/5/6/7、面包屑 + 视图 tabs + strip tab、终端 B-11、token remap、stopped quiet tag、turn-error/max-tokens 两行式、loading 时长时钟、D-9 diff-totals）+ 双路径/纯样式回归钉 + CSS-source 契约钉；B-15 与拖拽 resizable 转 Deferred 未实现（plan 已裁决）。
- Deviations / 落点说明：
  - `src/schemas.ts` 未改：`AiConversationsSchema.conversations` 为 `SchemaValue` 透传，可选字段全部落在 `AiConversationInfo`（engine/types.ts）即可，schema 层无字段可加。
  - `packages/flux-renderers-ai/src/styles.css` 未改：token 语义色按裁决走页面作用域 remap（`.dsh-root` 内 `--destructive: 0 85% 50%` / `--warning: 38 92% 50%`，hsl-channel 形式与 theme-tokens 一致），包内 token 零编辑。
  - hover-only 操作图标按裁决用页面 CSS opacity 交换（`[data-slot='ai-conversations-rename'/-delete']` 默认 opacity:0，行 hover opacity:1），渲染器按钮保持常驻（键盘可达性），无渲染器分支。
  - i18n 新增 keys：`statusTurnErrorTitle` / `statusMaxTokensTitle` / `statusMaxTokensHint` / `elapsedSeconds`（zh+en 同步）；`statusTurnError` / `statusMaxTokens` 旧 key 保留（向后兼容）。

## Verification

- pass flux-renderers-ai-test m3wi3 exit=0
  120 files / 980 tests passed（executor 阶段 + coordinator 目检修复后复跑）
- pass flux-playground-test m3wi3 exit=0
  77 files / 756 tests passed（同上复跑）
- pass typecheck m3wi3 exit=0
  49/49 tasks
- pass build m3wi3 exit=0
- pass lint m3wi3 exit=0
- pass check m3wi3 exit=0
  两处新形态按登记处置：find-react19 +1（loading.tsx setInterval 时钟，executor 已登记 621→622）；find-async +1（spec openCollapse retry-catch，512→513）；e2e-dom-assertion evaluate +2（openCollapse DOM-click 重写，1788→1790）；turn-error 裸 error.message 改走 i18n 插值通道（statusTurnErrorDetail）后 ui-consistency 0 新增
- pass e2e-deepseek-harness-visual m3wi3 exit=0
  1 passed / 0 failed（executor 撞限额未跑完，coordinator 补跑；首跑红为 openCollapse 坐标点击在 runner 下不可靠，已改 DOM click + 重试）
- pass e2e-export-screenshots m3wi3 exit=0
  FTS_EXPORT_SCREENSHOTS=1 复跑 1 passed；13 PNG 落 \_tmp/m3wi3-shots-20261215/（cksum 两两互异）
- pass test-full m3wi3 exit=0
  全 workspace exit 0（coordinator 补完段后复跑；后台任务 exec_07baf630 exit 0）
- pass layout-flexshrink-fix m3wi3 exit=0
  2026-12-16 用户实机反馈"消息流混乱"（工具行展开体互相叠压）：根因 = `.dsh-flow` 既是滚动容器又是 flex 列，容器被 header/composer 挤压后子项默认 `flex-shrink:1` 被压到 min-height，内容溢出可见但不产生滚动。修复 = `.dsh-flow > * { flex-shrink: 0 }`（replica.css）。复跑 playground 77f/756t、e2e visual 1/0、check exit 0；PNG 重导 13 张互异（region 08 改滚动 flow 取会话尾帧与 01 区分，evaluate 零净增）。
- pass coordinator-ai-visual-check m3wi3 exit=0
  全页截图目检：修复右栏 tabs 三等分铺满（ui TabsTrigger 默认 flex-1 → flex:0 0 auto 左聚拢）与面包屑折行（nowrap+ellipsis）；会话列表分组头/状态点/相对时间/hover 操作在位

## Closure

## Deferred But Adjudicated

### B-6/7 拖拽手柄（resizable 转换）

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: `resizable` 渲染器已注册可用，但 `.dsh-frame` flex→resizable 属页面 schema 结构重排（含 persistStatePath 决策），与本 WI 纯呈现批次性质不同；固定 280/45% 先落地。
- Successor Required: yes（触发器：产品要求栏宽拖拽）

### B-15 搜索入 section header

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: DSH 形态为「工作区」header 行内搜索/筛选/新建图标组（audit 真机核对节）；现渲染器 header 为 create+search 两行结构，改形需 additive header 变体契约，超出本 WI 纯呈现范围。
- Successor Required: yes（触发器：conversations 渲染器 header 重构）

### loading 时长时钟数据源升级

- Classification: `optimization candidate`
- Why Not Blocking Closure: 本 WI 用 client-side 挂载计时（纯呈现）；引擎级 elapsed 追踪属契约扩展，DSH 观感等价。
- Successor Required: yes（触发器：引擎暴露 turn elapsed 时切换数据源）
