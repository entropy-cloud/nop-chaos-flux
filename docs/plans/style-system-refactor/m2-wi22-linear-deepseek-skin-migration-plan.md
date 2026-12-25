---
status: active
mission: style-system-refactor
work-item: M2-WI22
verify:
  [plan-status, typecheck, build, lint, test-scripts, affected-tests, style-ratchet, visual-compare]
---

# M2-WI22 linear 与 deepseek 页面 skin 迁移（linear 154 / deepseek 168，含未门控 `@media` 段补门控）

> Source: `docs/roadmaps/style-system-refactor-roadmap.md` M2-WI22（M2 裁剪签字 2026-12-19 人类批准：page-skin 永久例外全部撤销、waiver 默认拒绝；WI23 pih 不在本 WI scope）
> Related: WI19/WI20/WI21 方法先例 `docs/plans/style-system-refactor/m2-wi19-small-page-batch-skin-migration-plan.md`、`m2-wi20-medium-page-batch-skin-migration-plan.md`、`m2-wi21-sundial-replication-skin-migration-plan.md` + 审计快照 `docs/audits/style-system-refactor/wi19-small-page-batch-skin-migration.md`、`wi20-medium-page-batch-skin-migration.md`、`wi21-sundial-replication-skin-migration.md`（disposal (2) 逐条竞争裁决、不重缩进先例、反事实 flag 方法、双类特异性补偿先例、§6 人类走查格式）；WI18 类别清算（`normative-approved` branch (b) legend 覆盖 "unlayered vendor CSS 与 layered utilities" 竞争）；WI3 层契约（`docs/architecture/styling-system.md` § Cascade Layer Contract）；dark 触发器契约（`docs/architecture/theme-compatibility.md` :254/:274-275/:287 — "`data-mode` remains the only dark trigger… Do not add … ungated `prefers-color-scheme` blocks"；WI16 移交记录见 residual 台账 deepseek 行 reason）

## Current Baseline

- WI21 关闭于 commit `4f188f774`（`6f1c82ae5` 主体）；WI2 ratchet 实测/登记 **`612/18/31/1862/2561/0/0`**（unlayeredCssRules/unlayeredCssFiles/importantDeclarations/arbitraryUtilityTokens/literalColorTokens/duplicateGlobalTokenNames/duplicateGlobalTokenExtraDefinitions），live `collectStyleMetrics()` 精确相等。
- 残余台账 `scripts/baselines/style-system-residual-baseline.json` 共 **20 行 = 12 `page-skin-approved-waiver` + 8 `normative-approved`**；由 `scripts/__tests__/check-style-system-ratchet.test.ts`（:524 `toHaveLength(20)`、:532 `totals.files: 20`）对 live `byFile` 做完整集合相等。
- 本 WI 的 2 个目标行（均 `page-skin-approved-waiver`，均 **0 `!important`**，均无任何 `@layer` 块）：
  - `apps/playground/src/linear-replica/linear-replica.css` — **154 unlayered，1272 行**。页面 root `.ln-root`；token 块为 page scope（`.ln-root`，WI15 登记 3 条 shared-token pin："dark table contrast"——`:105-110` 附近 `--table-header-bg: var(--ln-bg-panel, #0f1011)` 等，light-isolation 性质，原样包裹即可）；**无任何 dark 钩子**（grep `data-mode`/`prefers-color-scheme` 零命中——linear 是 mode-independent 的深色观感复刻页，dark 档 probe 无本文件翻转面，仍按先例采 light 档 + 页面自身视觉）。**本文件无 `position: sticky` 声明（grep 零命中）；唯一 z-index 是 `:637` 的 `z-index: 20`**（`.ln-bulk-bar` 浮动批量操作条，`animation: ln-bulk-in` + `--ln-bg-float`/`--ln-shadow-float`——浮层叠放面，若 schema/渲染器在同元素携带 utility z-index 则为竞争点，否则 probe 证实即收敛）。竞争点：① `:637` `.ln-bulk-bar` `z-index: 20` 叠放面（本文件唯一 stacking 面）；② **`.ln-prio` 族（`:429-471`：`.ln-prio`/`.ln-prio-bar` 及兄弟规则）**——`:431-433` 显式 `flex-direction: row` + 注释明示这是对 `@layer base` nop-container 注入 `flex-direction: column` 的回排，加 `flex-shrink: 0` 防压扁——base 层在 skin 之前，skin 层内普通声明仍胜 base，**预期无翻转**，probe 证实即可；③ **`:1242` `@media (max-width: 899px)` 窄视口降级块**——`.ln-root .ln-adaptive-*` 双类特异性（0,2,0）刻意压过单类 utility，但**层序优先于特异性**：迁入 skin 层后 utilities 层（后层）单类 utility 将无视特异性反超——landing 同型先例（WI20 `.lp-hero`/`.lp-docs-shell` `flex-direction: column` 输给 schema `flex-row`），本块是**最高概率 keep-unlayered 裁决面**（flex-direction/width/min-width/gap/height 族全量采样 700–899px 视口）。
  - `apps/playground/src/complex-pages/deepseek-replica.css` — **168 unlayered，1216 行**。页面 root `.dsh-root`；token 块为 page scope（`.dsh-root`，WI15 登记 2 条 semantic remap pin——`--destructive`/`--warning`，原样包裹）；**无其它 dark 钩子**（grep `data-mode` 零命中）。竞争点：① `:257-259` sticky + `z-index: 1`；② `:786` `z-index: 30`；③ `:1065` `z-index: 1`；④ **`:1180-1188` toast 基础规则 + `:1189-1195` 未门控 dark 块**（见下节——sonner 自身样式为 unlayered 注入 stylesheet/inline，toast 规则是**第二最高概率 vendor 竞争裁决面**）。
- **deepseek 未门控 `@media (prefers-color-scheme: dark)` 块（WI16 移交，`deepseek-replica.css:1189-1195`）精确刻画**：
  - 内容 = **1 条规则**：`[data-testid='dsh-toast-container'] [data-sonner-toaster][data-y-position='top'] [data-sonner-toast] { background: rgb(67, 69, 74); }`。
  - 它覆盖的是同文件 `:1180-1188` 的 toast 基础规则（同 selector，`background: rgb(53, 54, 56)` + 白字——deepseek 页面观感本身即暗色，基础规则无论系统/应用模式恒为深色 toast）。media 查询仅在**用户系统偏好 dark** 时把 toast 底色从 `rgb(53,54,56)` 提亮为 `rgb(67,69,74)`，**与应用的 `data-mode` 完全无关**——这违反 dark 触发器契约（theme-compatibility.md :254/:275 "`data-mode` remains the only dark trigger… ungated `prefers-color-scheme` blocks" 禁止新增，本块是 WI16 登记的存量移交 + 台账行 reason 中的 registered exception）。具体错位行为：应用 light + 系统 dark 的用户看到 `rgb(67,69,74)`（应用主题说 light，页面 skin 却走系统 dark）；应用 dark + 系统 light 的用户反而拿不到该提亮。
  - 契约测试锚点：`apps/playground/src/complex-pages/__tests__/deepseek-harness-console-css.test.ts` A-6 用例（约 :209-217）用正则抓取 **light 基础规则**断言 `rgb(53, 54, 56)`/`rgb(255, 255, 255)`——该断言匹配的是基础规则全文，门控改造不触碰基础规则文本则该正则继续匹配；但 A-6 名目含 "toast dark banner"，executor 须复核正则是否落点在基础规则（现读数：是），若对 dark 块文本另有锚点须同步更新。
  - 关联设施：`dsh-toast-container` 由 `apps/playground/src/App.tsx:314` 挂在 `.nop-theme-root` 之下（app shell 唯一持久 `<Toaster/>`，plan 512 L3.4 契约——**不在 `.dsh-root` 内**）；`packages/ui/src/components/ui/sonner.tsx` 已通过 MutationObserver 跟随 `documentElement[data-mode]` 切换 sonner 内部调色板（WI9 边界注释）→ **sonner 自身已按 `data-mode` 翻转**，页面 skin 的 dark 覆盖同样按 `data-mode` 门控后两者重新对齐。
- 两文件均拼入同一 Tailwind v4 编译输入；`packages/theme-tokens/src/layers.css` 单源层序 `properties < theme < base < components < skin < utilities`。**skin 层低于（早于）utilities 但高于 components/base**：unlayered→skin 迁移的行为翻转点只在与 utilities（schema `className` Tailwind 类）或 unlayered vendor 样式竞争处；对 `@layer base/components` 默认 skin 的胜负不变（WI19–WI21 反复实证）。
- 合计待迁移 unlayered = 154+168 = **322**；全迁纯算术期望 `unlayeredCssRules 612 → 290`。该算术值仅为下界锚点（WI19 −270 vs 算术 −279、WI20 −329 vs 算术 −337、WI21 −245 vs 算术 −266：实测均因逐条裁决保留而高于纯算术），**仍以关闭时 live `collectStyleMetrics()` 实测为准**。本 WI 两行均 0 `!important`，预期 `importantDeclarations 31` 不变（若 deepseek/linear probe 出现新 inline-winner 竞争不排除新增裁决，区间 31–35，live 为准）；`unlayeredCssFiles 18` 不变（两文件几乎必然保留竞争规则 → 台账行收缩不删除）；duplicates/arbitrary/literal 预期不变（门控改造是 selector 文本变化，不增删字面色）。

## Goals

- 2 个 waiver 行对应文件迁入 `@layer skin`（每文件单一 `M2-WI22` 头注 layer 块；选择器/声明值/顺序原样保留，**layer 块内不重缩进**——WI20 §5.3 先例：重缩进改变多行 custom property 序列化文本）；visual comparison 等价或逐项批准。
- **deepseek 未门控 dark 块补门控（CONTROLLED dark-mode 变更，roadmap 明文批准）**：roadmap WI22 行 "（含未门控 `@media` 段补门控）" + dark 触发器契约（theme-compatibility.md :254/:275/:287）是本变更的 sanction 来源；台账 deepseek 行 reason 的 "registered exception distinct from the waiver" 由本 WI 收敛。门控机制见 Phase 2 dedicated sub-strategy。
- linear：`.ln-root` token 块（含 3 条 shared-token pin）原样包裹；`:1242` 窄视口降级块按反事实裁决（预期多数规则 keep-unlayered，landing 同型先例）；`.ln-bulk-bar` z-index 叠放点与 `.ln-prio` 族逐点 probe。
- **keep-unlayered 裁决走 disposal (2)**：probe 出现 utilities/unlayered-vendor 反超翻转时 (1) 先试 skin 层内特异性/作用域补偿（不重建结构；WI21 双类补偿先例 `.repl-andon-level.repl-andon-level-hot`——但**双类补偿救不了 vs utilities 层的竞争**，层序不可被层内特异性翻越，landing 先例）；(2) 不可表达 → 该规则保留 unlayered 原位、写入 ledger 行（收缩值）+ 文件内注释 + 审计 §2 表（规则/竞争者/证据 runId），不得静默回退。**裁决类别的确定性收口规则（唯一规则，auditor 逐条核对）**：保留 unlayered 的规则中，凡反事实证实 winner 为 **unlayered vendor CSS**（本 WI 唯一预期面 = deepseek toast 两规则 vs sonner unlayered 注入样式）→ 按 WI18 机制登记 **`normative-approved` branch (b)**（registry/行级 reason + 审计指针，WI21 inline/layered-utility 再登记同型）；winner 为 **layered utilities**（linear `:1242` 降级块预期面）→ 台账 waiver 行收缩承载 + 文件注释 + 审计 §2（WI19–WI21 utilities-competition 先例，无独立 branch (b) 行）。waiver 行仍承载该文件 unlayered page-skin 主体；branch (b) 证据落在行 reason/registry/审计，M2 waiver 退役由 WI26 收口。
- 台账 2 目标行按 WI19–WI21 先例**收缩不删除**（保留竞争规则时）；对账测试两处硬断言等义更新（`toHaveLength`/`totals.files`，实测为准）；WI2 ratchet 基线一次 `--update-baselines --note` 收紧。
- 契约测试保持绿：`deepseek-harness-console-css.test.ts`（A-6 toast 断言落点复核 + 若有 dark 块锚点同步）、`replica-remaining-contract`（registry may only shrink；linear 3 pin / deepseek 2 pin 条目继续存在——包裹后 `.ln-root`/`.dsh-root` token 块文本未变）、`replica-pilot-contract`（sundial/replication 清单不含本 WI 文件，跑绿即可）、`deepseek-harness-composer-hitl.test.tsx`、linear 相关 playground 单测（grep `apps/playground/src/**/__tests__/*linear*` 确定清单）。

## Non-Goals

- 不迁移 WI23（pih 226 + `styles-theme-utilities` 若 WI19 未清部分）行——本 WI 只处理自己 2 行。
- 不动 8 行 `normative-approved` 既有行与未迁移 waiver 行（pih/styles-theme-utilities 等）；不把任何行从 ratchet 计数剔除（WI26 scope）。
- 不做 `literalColorTokens`/`arbitraryUtilityTokens` 收敛（WI24/WI25）；不改 token 架构（`--ln-*`/`--dsh-*` 原样，不新建全局 `:root` 定义）。
- 不改 sonner/`packages/ui` 任何文件（`sonner.tsx` 的 data-mode 跟随是既有行为，本 WI 只是消费它作为门控对齐依据）；不改 App.tsx toast 挂载结构。
- 不改 `check-style-system-ratchet.mjs` metric 定义与扫描范围；不重基线 PNG（除 deepseek 门控这一**已批准** dark-mode 变更外零预期差异；deepseek 门控若触发 `deepseek-harness-visual` 基线 tag 差异，按 Phase 2 受控处置，其余文件零已批准差异之外的重基线需独立人类批准）。
- 不改 e2e 阈值、不新增 React 控件、不迁移 schema；不修既有红（见 Test Strategy）。

## Task Route

- Type: `implementation-only change`（CSS 分层 + 1 处受控门控 + 基线/契约测试/文档同步）
- Owner Docs: `docs/architecture/styling-system.md`（Guardrail Settlement 节 waiver 行数/剩余页面清单）、`docs/architecture/theme-compatibility.md`（§ Replica Page Skin Contract 剩余页表述 + ** ungated prefers-color-scheme registered exception 的收敛记录**）、`docs/architecture/renderer-markers-and-selectors.md`（waiver 文本同步句）、`scripts/baselines/style-system-residual-baseline.json`、`scripts/baselines/style-system-ratchet-baseline.json`
- Skill Selection Basis: `Skill: none`（迁移+probe 方法已由 WI13–WI21 审计先例固定）

## Infrastructure And Config Prereqs

- computed probe 需真实 Chrome（flux-test-server `launchBrowser` CDP headless）+ fresh dev server（先例端口 43xx，canonical 4175）；probe/临时脚本只写 `_tmp/wi22/`，不交付，关闭前删除（`_tmp/` 是 `.gitignore`d）。注意 WI20 §3 先例的 stale-CSS dev-server 竞态：before run 若被编译态变化污染须重录 before2。
- **prefers-color-scheme 模拟**：CDP `Emulation.setEmulatedMedia([{name:'prefers-color-scheme', value:'dark'|'light'}])`（WI21 probe 脚本先例）；`data-mode` 档用 `document.documentElement.setAttribute('data-mode','dark'|'light')`（`apps/playground/src/theme.ts:38` 同一挂点）。probe 矩阵必须覆盖四象限组合（见 Phase 2）。
- visual compare 命令（诊断指南先例，dist 过期先 `pnpm --filter @nop-chaos/flux-test-server build`）：
  `node packages/flux-test-server/dist/cli.js run --spec <spec> --timeout 180000 --visual compare`
- 回滚策略：纯 CSS 包裹/门控 + 基线 JSON/测试/文档编辑；回滚 = 还原对应文件，无数据迁移。
- **并发工作树纪律（executor 必须遵守）**：`flux-guide/**`、`packages/flux-renderers-basic/src/definitions/logic.ts`、`.zcode/`、`packages/flux-test-server/.vitest/` 是并发会话内容，**禁止触碰**（含读取改写、格式化波及）；diff 审查时确认零波及。
- screenshots 永远不是 pass/fail 判据；probe/visual 仅作诊断与走查材料，判据一律 `getComputedStyle`/`--visual compare` exit code。

## Phase 1 — linear-replica.css 迁移与 competition 裁决

Targets: `apps/playground/src/linear-replica/linear-replica.css`
Skill: none

- [x] (Add) before computed probe（真实 Chrome，runId + sourceHash 入审计快照）：linear 六页（`linear-issues/board/inbox/detail/projects/settings`，与 `linear-replica-visual.flux-spec.ts` 六页清单一致）抽样关键节点；probe 矩阵含 wide（1440）+ narrow（`800`，落在 `:1242` `max-width: 899px` 档内）两视口（landing/airtable media 块先例）；重点采样 `.ln-bulk-bar` 浮动批量操作条（`z-index`/`box-shadow`/`background`，`:637` 叠放面）、`.ln-prio` 族（`:429-471`，flex-direction/height/flex-shrink vs base 层容器注入）、`.ln-adaptive-*` 窄视口降级面（flex-direction/width/min-width/padding/gap/tabs height）+ 同元素 schema `className` Tailwind utility 竞争点。
- [x] (Fix) `linear-replica.css`：154 条 unlayered 规则整体移入单一 `@layer skin { ... }` 块（`M2-WI22` 头注），选择器/值/顺序原样、**不重缩进**；`.ln-root` token 块（含 3 条 shared-token pin）随包裹进入 skin 层（custom property 解析不变）；`@media (max-width: 899px)` 段保留原条件随包裹（裁决保留的规则除外）。
- [x] (Decision) utilities/renderer-competition 逐条裁决（WI19–WI21 disposal 顺序）：probe 翻转 → (1) skin 层内补偿——仅对 vs base/components 的竞争有效；**vs utilities 层的竞争（预期 = `:1242` 降级块 flex-direction/width 族、可能波及 tabs height 规则）不可用层内特异性表达（层序优先），直接走 (2)**；(2) 该规则保留 unlayered 位置、按 Goals 节**确定性类别收口规则**登记（utilities-winner → waiver 行收缩承载；vendor-winner → `normative-approved` branch (b)）+ 文件内注释 + 审计 §2 表（规则/竞争者/证据），不得静默回退。每条裁决独立反事实证据（保留裁决规则的 remove/relayer counterfactual，runId 入审计）。
- [x] (Proof) after probe 逐属性对比 0 未批准差异（wide + narrow 两视口）；`linear-replica-visual.flux-spec.ts` `--visual compare` 绿零 tag 变化；`linear-replica-interactions.flux-spec.ts`/`linear-replica-keyboard.flux-spec.ts` 核对 `docs/logs/2026/12-19.md` 16-red 名单（名单登记名 "linear-replica-interactions"——executor 先验证映射与当前签名，若绿保持绿、若红同签名比对）；`linear-issues-fetch-failure.flux-spec.ts` 不受 CSS 影响、跑绿即可；ratchet `--json` 显示 unlayered 相应下降。

Exit Criteria:

- [x] linear 单一 `@layer skin` 块（保留裁决规则除外）、probe 0 未批准差异（wide+narrow）、visual 绿、竞争裁决有记录（即使结论为"无竞争点"）
- [x] No owner-doc update required（Phase 4 统一文档同步）

## Phase 2 — deepseek-replica.css 迁移 + 未门控 dark 块补门控（dedicated dark-gating sub-strategy）

Targets: `apps/playground/src/complex-pages/deepseek-replica.css`
Skill: none

- [x] (Add) before computed probe（真实 Chrome，runId + sourceHash 入审计）：deepseek-harness-console 页（`tests/e2e/flux/deepseek-harness-visual.flux-spec.ts` 的 12-region 清单映射）；**四象限 media×mode 矩阵**采样 toast（见 sub-strategy）+ sticky/z-index 叠放点 + `.dsh-root` token pin 面；触发 HITL/toast 交互态（deepseek-harness-visual ⑨–⑫ region 的触发链）使 toast 实际挂载后再读 computed。
- [x] (Decision+Fix) **dark-gating sub-strategy（本 Phase 核心）**：
  - **门控机制**：删除 `@media (prefers-color-scheme: dark) { … }` 外壳，规则本体迁入 `@layer skin` 并把 selector 前缀化为 **`[data-mode='dark']`** 门控：`[data-mode='dark'] [data-testid='dsh-toast-container'] [data-sonner-toaster][data-y-position='top'] [data-sonner-toast]`。选 `[data-mode='dark']` 而非 `[data-mode='dark'] .dsh-root …` 的理由：toast 容器在 `App.tsx:314` 挂于 `.nop-theme-root` 下、**不在 `.dsh-root` 内**，且 `data-mode` 挂在 `documentElement`（`theme.ts:38`），前置裸属性 selector 与 theme-compatibility.md :287 "dark visuals … through `[data-mode='dark']` descendant selectors" 契约一致；sonner 内部调色板已随同一 attribute 翻转（`sonner.tsx` MutationObserver），skin 覆盖与组件库行为对齐后不再分叉。
  - **expected visual outcome（新预期 dark 渲染）**：应用 `data-mode='dark'`（无论系统偏好）→ toast 底 `rgb(67, 69, 74)`；应用 `data-mode='light'`（无论系统偏好）→ toast 底 `rgb(53, 54, 56)`（基础规则）。行为变化仅发生在"系统 dark + 应用 light"组合（`rgb(67,69,74)` → `rgb(53,54,56)`，与 light 应用用户的 toast 一致）与"系统 light + 应用 dark"组合（`rgb(53,54,56)` → `rgb(67,69,74)`，补齐原本缺失的提亮）；两档均与 sonner 自身 data-mode 调色板翻转方向一致。
  - **probe 矩阵（四象限，CDP `Emulation.setEmulatedMedia` + `documentElement.setAttribute('data-mode', …)`）**：① system light + app light → `rgb(53,54,56)`（不变）；② **system dark + app light → `rgb(53,54,56)`（受控行为变化，before=67,69,74）**；③ **system light + app dark → `rgb(67,69,74)`（受控行为变化，before=53,54,56）**；④ system dark + app dark → `rgb(67,69,74)`（不变）。before 档在迁移前录制（media 只受系统模拟影响，data-mode 属性无关），after 档逐象限断言；runId 入审计。
  - **sanction 声明（必须落盘审计 + 计划此处）**：本门控是**已批准的 dark-mode 行为变更**，非等价迁移——sanction 链 = roadmap WI22 行 "含未门控 `@media` 段补门控"（M2 裁剪签字 2026-12-19 人类批准）+ theme-compatibility.md dark 触发器契约 + 台账 deepseek 行 successor "needs a controlled dark-mode change with visual baseline (registered exception, not covered by the waiver)"；其 visual baseline 证据即上述四象限 probe + `deepseek-harness-visual` `--visual compare` 的受控 tag 处置（预期该 spec 不读系统 media、runheadless 默认 light → 全部 tag 应零变化；若 runner 环境另有 media 注入导致 tag 差异，逐 tag 录 before/after 并在审计 §5 记为 roadmap-sanctioned 差异，不重基线 PNG——走 audit 逐项批准路径）。
  - **竞争裁决（vendor 面）**：sonner 样式为 unlayered 注入/inline——toast 基础规则（`:1180-1188`）与门控 dark 规则迁入 skin 后**可能输给 unlayered sonner winner**（WI18 (b) 机制先例）。反事实 probe：迁移后四象限复测，若任一象限底色翻转回 sonner palette → 两条 toast 规则（基础 + 门控 dark）保留 unlayered 原位（门控 selector 照常落地），**类别按 Goals 节确定性收口规则登记 `normative-approved` branch (b)**（registry/行级 reason + 反事实 runId + 审计指针——WI21 inline/layered-utility 再登记同型；waiver 行仅承载其余 unlayered page-skin 规则的收缩数），文件内注释 `M2-WI22 adjudication: unlayered sonner winner, see audit §2`；若 skin 层内仍胜（sonner 落点为 inline CSS variable/无 background 冲突）则随层保留、无 branch (b) 条目。裁决证据 runId 入审计 §2/§3。
- [x] (Fix) 其余 167 条 unlayered 规则迁入同一 `@layer skin` 块（`M2-WI22` 头注），不重缩进；`.dsh-root` token pin 块随包裹；sticky/z-index 点 probe 裁决（同 Phase 1 disposal 顺序）。
- [x] (Decision) utilities/renderer-competition 逐条裁决（同 Phase 1）。
- [x] (Proof) after probe 0 未批准差异（非门控面）+ 四象限门控断言全部符合 expected visual outcome；`deepseek-harness-visual.flux-spec.ts` `--visual compare` 按 sanction 段处置（预期绿零变化）；`deepseek-harness-console-css.test.ts` A-6 断言落点复核（基础规则正则不受影响；若有 dark 块锚点则更新为新门控 selector 形态）；`deepseek-harness-composer-hitl.test.tsx` 绿；ratchet `--json` 相应下降。

Exit Criteria:

- [x] deepseek 分层完成；未门控 media 块已按 `[data-mode='dark']` 门控迁层，四象限 probe 证据落盘（含 2 象限受控行为变化的 before/after）
- [x] sanction 链（roadmap + dark 触发器契约 + 台账 successor）三处在审计 §5 记录；toast vendor 竞争裁决有记录
- [x] No owner-doc update required（Phase 4 统一文档同步）

## Phase 3 — 台账收缩、ratchet 收紧、对账测试、owner-doc 同步、审计快照与验证收口

Targets: `scripts/baselines/style-system-residual-baseline.json`、`scripts/baselines/style-system-ratchet-baseline.json`、`scripts/__tests__/check-style-system-ratchet.test.ts`、`docs/architecture/styling-system.md`、`docs/architecture/theme-compatibility.md`、`docs/architecture/renderer-markers-and-selectors.md`、`docs/audits/style-system-refactor/`（wi22-linear-deepseek-skin-migration.md 新审计快照）、`docs/logs/2026/12-20.md`
Skill: none

- [x] (Fix) residual baseline 收缩 2 目标行（**收缩不删除**，除非某文件清零——两者均不太可能）：linear 行 `154` → 保留裁决规则数（预期以 `:1242` 降级块为主）；deepseek 行 `168` → 保留裁决规则数（预期以 toast vendor 竞争为主，若 toast 两规则迁层成功则该面可能为 0 保留）。deepseek 行 reason/successor 文本**同步收敛**：ungated `prefers-color-scheme` registered exception 已由 M2-WI22 门控收敛（删除该 successor 分句，保留 page-skin 主体语义）。`_header` description/lastUpdated/scope 同步（`12 waiver`→`10 waiver` 若行数不变；门禁数同步实测值）；totals 以 live `collectStyleMetrics()` 实测重算。**期望值（关闭时实测为准）**：`unlayeredCssRules 612 → 290 下界锚点 + kept`（kept = linear + deepseek 保留裁决规则总数；WI19–WI21 实测均高于纯算术）；`importantDeclarations 31` 预期不变；`files 18` 不变；duplicates/arbitrary/literal 不变。
- [x] (Fix) `check-style-system-ratchet.test.ts` 硬断言等义更新：`toHaveLength(20)` → 实测行数、`totals.files: 20` → 实测（:524/:532；注释同步为 WI22 终态文案）；负例 fixtures 保持有效。
- [x] (Fix) WI2 ratchet 基线一次 `node scripts/check-style-system-ratchet.mjs --update-baselines --note`（UTC 日期 + 实测 `612/18/31/1862/2561/0/0` → 实测新值 + M2-WI22 理由，含 dark-gating sanctioned 变更一句话），保留 `reRegistrationNotes` 既有审计指针；**只收紧一次**。
- [x] (Fix) owner docs 同步：`styling-system.md` Guardrail Settlement 节 waiver 行数/剩余页面清单（12→10 waiver，剩余 pih/styles-theme-utilities 归 WI23）、Cascade Layer Contract 页面 skin 句；`theme-compatibility.md` § Replica Page Skin Contract 剩余页表述收缩 + **M2-WI22 分层 bullet 记录 deepseek media 块门控收敛**（ ungated prefers-color-scheme registered exception 闭环，"no ungated prefers-color-scheme blocks" 契约自此无存量违例）；`renderer-markers-and-selectors.md` waiver 文本同步句——三处单源一致。
- [x] (Add) 审计快照 `docs/audits/style-system-refactor/wi22-linear-deepseek-skin-migration.md`：逐文件策略、probe 矩阵（页×视口×模式×元素数；deepseek 四象限表）、utilities/renderer-competition 裁决表（§2）、keep-unlayered 反事实证据（§3，runId）、dark-gating sanction 链与四象限 before/after（§4/§5）、probe runId/sourceHash、最终 metrics、与 plan 期望值的 deviation 记录（§5）、人类走查材料（§6，按 WI21 格式）。
- [x] (Proof) **人类验收走查输入（roadmap M2 裁剪决定 4）**：linear wide/narrow + deepseek 四象限（重点 toast 两档）真实渲染走查（截图 + 交互态对比，`_tmp/wi22/` 产物）在 closure 前整理为走查材料，交 coordinator 转人类验收输入；截图仅为过程材料，非判据。
- [x] (Proof) 全量验证：`pnpm typecheck`、`pnpm build`、`pnpm lint`、`pnpm test:scripts`、受影响 app/包测试（playground 单测含 deepseek/linear 相关）、`pnpm check`（零新增红）；`node tools/plan-status.mjs --check` 干净；`node scripts/check-style-system-ratchet.mjs` 输出与收紧后基线精确相等；`_tmp/wi22/` 删除。
- [x] (Proof) record-note 评估：是否需要 `docs/bugs/` / `docs/lessons/` 条目（预期无——方法先例已覆盖；若 probe 发现新的层序/竞争语义规则则按 lessons 流程记录），结论记入 closure 日志条目；`docs/logs/2026/12-20.md` M2-WI22 聚合条目（决策、dark-gating 处置、验证计数、走查输入指针）。

Exit Criteria:

- [x] 两 baseline + 对账测试 + ratchet 门禁一致且全绿；台账行收缩终态与 live 一致；deepseek 行 successor 已收敛
- [x] owner docs 三处一致；审计快照、日志、走查材料落盘；`_tmp/wi22/` 已删；工作树零波及并发会话文件

## Test Strategy

- Tier: **Should have tests**（CSS 分层等价迁移 + 1 处 roadmap-sanctioned 门控变更，行为判据以既有护栏、四象限 probe 与 visual 基线为主；本 WI 改台账结构故必须同步更新对账测试）。
- Surfaces: (1) `scripts/__tests__/check-style-system-ratchet.test.ts` 残余台账对账 + WI2 ratchet live 树用例；`deepseek-harness-console-css.test.ts`（A-6 落点复核/锚点同步）、`deepseek-harness-composer-hitl.test.tsx`、`replica-remaining-contract`（pin 条目继续存在）、`replica-pilot-contract`；`pnpm test:scripts` + playground 单测。(2) 真实 Chrome computed probe 矩阵：linear 六页 wide+narrow 两视口；deepseek 四象限 media×mode（toast 面）+ 交互态；保留裁决规则的 relayer/remove 反事实（Phase 1/2）。(3) `--visual compare`：`linear-replica-visual`、`deepseek-harness-visual`（门控受控 tag 处置见 Phase 2）、`linear-replica-interactions`/`linear-replica-keyboard`（**16-red 既有红登记面**——同签名比对而非要求转绿）；diff = 未批准回归，除非逐项批准记录在案。截图永远不是判据，仅作视觉复核与人类走查材料。

## Closure Process

- (Decision) 执行分工：本计划由**独立 executor subagent**执行（读计划 + owner docs，不携带起草对话）；关闭由**独立 closure auditor subagent**（≠ executor、≠ drafter）按 Fresh Context 三件套（计划 + diff 摘要 + 验证输出）审计并写 `## Closure` accepted receipt；coordinator 在 audit 通过后 tick roadmap WI22 复选框（唯一 roadmap 写入）并核对 roadmap M2 头部"最后更新"行。dispatch/receipt 行按 `docs/age-guides/plan-authoring-and-execution.md` receipt 语法落盘，`plan-status --check` 干净后才算收口。
- (Decision) **人类验收门（roadmap M2 裁剪决定 4）**：Phase 3 的真实渲染走查材料（linear 六页 wide/narrow + deepseek 四象限截图与交互对比，重点 toast 门控两档）作为 WI22 关闭前的过程性人类验收输入，由 coordinator 转交人类；closure auditor 在 receipt 中记录该输入已提交（人类批准本身不阻塞 auditor 独立审计的启动，但 roadmap tick 由 coordinator 在收到走查输入确认后执行）。
- (Decision) Closure note（coordinator 执行）：(a) 若关闭时实测收缩与 WI23（pih + styles-theme-utilities）或 WI24/WI25 scope 行的计数文字漂移（如 pih 226 之外 `styles-theme-utilities` 残余、literalColorTokens 2561 基数），coordinator 对齐 roadmap 对应行 scope 数字（不改边界）；(b) M2 头部目标终态实测数同步；(c) WI22 行内 "同 WI19" 的 Deliverable 文字若与实际 closure 形态漂移由 coordinator 对齐。

## Draft Review Record

- dispatch review #review-20261220-m2-wi22-linear-deepseek-skin-migration-plan-1-e5c2a8d4 to wi22-reviewer
- 2026-12-20：iteration 1，共识 changes-required #review-20261220-m2-wi22-linear-deepseek-skin-migration-plan-1-e5c2a8d4
- dispatch review #review-20261220-m2-wi22-linear-deepseek-skin-migration-plan-2-b9f1c4e7 to wi22-reviewer
- 2026-12-20：iteration 2，共识 pass #review-20261220-m2-wi22-linear-deepseek-skin-migration-plan-2-b9f1c4e7

## Execution

- Executor: wi22-executor
- 2026-12-20: Phase 1 linear 迁移与裁决完成（before `wi22-before1`/`before2` 双录同 hash；truthful layered after-probe `wi22-after1` 暴露全量 utilities 竞争面；贪心累积反事实 solver + ground-truth 全文件 probe 迭代至 `wi22-after9` 12/12 world 0 diff；keep-unlayered 39 source rules / 43 metric rules，含 `:1242` 降级块（utilities winner，waiver 承载）、`.ln-issues-table` row-state/`:has` family（interactions 首轮新签名失败后补裁）、ln-btn/transition/kanban/input/text-muted 族；`.ln-bulk-bar` z-index 点以 synthetic probe（`wi22-after8-synth`，schema 零 utility z-index）收敛、`.ln-prio-bar` 反事实提取被拒）。`linear-replica-visual`/`linear-replica-keyboard` 绿，`linear-replica-interactions` 与登记 16-red 同签名复现（:301 toBeHidden），`linear-issues-fetch-failure` pre/post 同签名环境红（注册漂移候选，报告 coordinator）。
- 2026-12-20: Phase 2 deepseek 迁移 + 未门控 dark 块补门控完成（`@media (prefers-color-scheme: dark)` 壳删除，规则以裸 `[data-mode='dark']` 前缀门控；四象限 probe `wi22-before1`→`wi22-after7d` 全部符合 expected visual outcome：①53 ④67 不变，②67→53 ③53→67 两处 sanctioned swap；toast 两规则 layered 反事实翻转为 sonner palette（`wi22-after1d`）→ 按 deterministic 收口规则登记 normative-approved branch (b) 并 keep-unlayered；6 条 sidebar/tool/composer utilities-winner 规则 keep-unlayered）。`deepseek-harness-visual --visual compare` 绿零 tag 变化；`deepseek-harness-console-css.test.ts` 29/29（A-6 锚点复核落点为 base rule，无需改）、composer-hitl 21/21。
- 2026-12-20: Phase 3 收口完成（residual 台账 2 行收缩 154→43 / 168→8，20 行不删；totals 341/18/31 对账；WI2 ratchet 一次 `--update-baselines --note` 收紧 612→341，exact-equal exit 0；owner docs 三处同步——styling-system Guardrail Settlement 新增 M2-WI22 段、theme-compatibility 新增 M2-WI22 分层+dark-gating 闭环 bullet（ungated prefers-color-scheme 存量违例清零）、renderer-markers waiver 句补 WI22 指针；审计快照 `docs/audits/style-system-refactor/wi22-linear-deepseek-skin-migration.md` 落盘；`docs/logs/2026/12-20.md` M2-WI22 条目；`_tmp/wi22/` 关闭前删除）。record-note 评估：方法先例（WI19–WI21）已覆盖本轮全部裁决语义，无新增层序/竞争规则，无需 docs/bugs 或 docs/lessons 条目。
- 2026-12-20（closure-fix）：closure audit FAIL 缺陷修复——stopped-badge hover 规则此前被误嵌进 unlayered `.dsh-sidebar [data-slot='ai-conversations-item'][data-active]` 块（CSS nesting 下永不匹配）。已恢复为 `@layer skin` 内独立规则（base rule 旁原位）、清除 splice 残留 stray brace（169/169 平衡）。hover 面 probe（`wi22-fix-pre`/`wi22-fix-post`，真实 Chrome CDP 指针 hover + 同 selector 链 synthetic mount）：rest 透明、hover rgb(241,243,247)=`--dsh-repl-gray-100` pre/post 相等；`deepseek-harness-visual --visual compare` 复跑 exit 0；complex-pages 517 tests、`pnpm test:scripts` 378、typecheck/lint exit 0；ratchet/台账不受影响（两种状态 collector 计数均 341，exact-equal 保持，未再 `--update-baselines`）；审计快照 §5 增 closure-fix 条目（runId、缺陷描述、修复与 probe 证据）。
- 禁触面零波及：`flux-guide/**`、`packages/flux-renderers-basic/src/definitions/logic.ts`、`.zcode/`、`packages/flux-test-server/.vitest/` 未触碰（git status 复核）；未 stage/commit；未 tick roadmap WI22；未改 `## Closure`。

## Verification

- pass plan-status wi22-planstatus-1 exit=0 payload=93a9f9b0c71951f2179a118af41bfc8b32e8444664ce86fc3eb138d8afdb4576
- pass typecheck wi22-typecheck-1 exit=0 payload=93a9f9b0c71951f2179a118af41bfc8b32e8444664ce86fc3eb138d8afdb4576
- pass build wi22-build-1 exit=0 payload=93a9f9b0c71951f2179a118af41bfc8b32e8444664ce86fc3eb138d8afdb4576
- pass lint wi22-lint-2 exit=0 payload=93a9f9b0c71951f2179a118af41bfc8b32e8444664ce86fc3eb138d8afdb4576
- pass test-scripts wi22-testscripts-1 exit=0 payload=93a9f9b0c71951f2179a118af41bfc8b32e8444664ce86fc3eb138d8afdb4576
- pass affected-tests wi22-playground-1 exit=0 payload=93a9f9b0c71951f2179a118af41bfc8b32e8444664ce86fc3eb138d8afdb4576
- pass style-ratchet wi22-ratchet-1 exit=0 payload=93a9f9b0c71951f2179a118af41bfc8b32e8444664ce86fc3eb138d8afdb4576
- pass visual-compare wi22-visual-1 exit=0 payload=93a9f9b0c71951f2179a118af41bfc8b32e8444664ce86fc3eb138d8afdb4576
- pass check wi22-check-1 exit=0 payload=93a9f9b0c71951f2179a118af41bfc8b32e8444664ce86fc3eb138d8afdb4576
- payload 93a9f9b0c71951f2179a118af41bfc8b32e8444664ce86fc3eb138d8afdb4576 base=4f188f77442219b0ef7cad43d14473e84312a3f8 paths=["apps/playground/src/complex-pages/deepseek-replica.css","apps/playground/src/linear-replica/linear-replica.css","docs/architecture/renderer-markers-and-selectors.md","docs/architecture/styling-system.md","docs/architecture/theme-compatibility.md","docs/audits/style-system-refactor/wi22-linear-deepseek-skin-migration.md","docs/logs/2026/12-20.md","docs/plans/style-system-refactor/m2-wi22-linear-deepseek-skin-migration-plan.md","docs/roadmaps/style-system-refactor-roadmap.md","scripts/__tests__/check-style-system-ratchet.test.ts","scripts/baselines/style-system-ratchet-baseline.json","scripts/baselines/style-system-residual-baseline.json"]

## Closure

- dispatch audit #audit-wi22-closure-20261220-d848b5df to wi22-auditor
- accepted #audit-wi22-closure-20261220-d848b5df ownership=whole-files payload=93a9f9b0c71951f2179a118af41bfc8b32e8444664ce86fc3eb138d8afdb4576: Independent closure audit (fresh context: plan + live diff + self-run verification) PASSED after one FAIL→fix round. Round-1 blocker — the stopped-badge `:hover` rule had been physically nested inside the unlayered `.dsh-sidebar [data-slot='ai-conversations-item'][data-active]` block (CSS nesting → never-matching descendant selector, dead hover fill, no §2 adjudication) — verified fixed: base + hover now standalone rules inside `@layer skin` at the pre-hoist position, layer closes cleanly, B-2 block restored, brace balance 169/169, hover probe `wi22-fix-pre`/`wi22-fix-post` equal (rest transparent → hover rgb(241,243,247)=`--dsh-repl-gray-100`), audit §5 item 6 records the closure-fix. Kept-count deviation adjudicated: linear 154→111 layered + 43 kept unlayered, deepseek 168→160 layered + 8 kept unlayered (2 dsh toast rules = `normative-approved` branch (b) vs unlayered sonner vendor winner; 6 utilities-competition rules = waiver-shrink carry; deepseek kept stays 8 with the hover rule layered again), ratchet exact-equal `341/18/31/1862/2561/0/0` re-run by auditor exit 0, ledger 20 rows reconciled, one `--update-baselines --note`. Dark-gating verified: ungated `@media (prefers-color-scheme: dark)` shell deleted, gated rule carries the bare `[data-mode='dark']` prefix (kept unlayered per sanctioned branch (b) disposal), audit §4 four-quadrant matrix with quadrants ①④ unchanged and ②③ sanctioned swaps, theme-compatibility.md records zero remaining ungated prefers-color-scheme violations. `linear-issues-fetch-failure` adjudication: identical signature pre/post (`unexpected browser errors (1)` showcase-action error), environmental family per WI21 §4 precedent, not on the registered 16-red list — coordinator registry-drift registration is JUSTIFIED as a candidate, not a WI22 regression; `linear-replica-interactions` reproduces the byte-identical registered 2026-12-19 red signature after the sanctioned `:has()`-tint extraction (deviation 2 legitimate). Scope clean: only WI22-attributable files, forbidden paths untouched, worktree unstaged, roadmap WI22 unticked (coordinator ticks after human walkthrough input per Closure Process).
