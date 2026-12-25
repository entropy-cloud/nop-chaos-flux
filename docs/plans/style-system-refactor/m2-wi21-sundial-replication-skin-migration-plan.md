---
status: active
mission: style-system-refactor
work-item: M2-WI21
verify:
  [plan-status, typecheck, build, lint, test-scripts, affected-tests, style-ratchet, visual-compare]
---

# M2-WI21 sundial 与 complex-pages 共享 skin 迁移（sundial 121 / replication.css 145+7imp）

> Source: `docs/roadmaps/style-system-refactor-roadmap.md` M2-WI21（M2 裁剪签字 2026-12-19 人类批准：page-skin 永久例外全部撤销、waiver 默认拒绝）
> Related: WI19/WI20 方法先例 `docs/plans/style-system-refactor/m2-wi19-small-page-batch-skin-migration-plan.md`、`m2-wi20-medium-page-batch-skin-migration-plan.md` + 审计快照 `docs/audits/style-system-refactor/wi19-small-page-batch-skin-migration.md`、`wi20-medium-page-batch-skin-migration.md`（disposal (2) 逐条竞争裁决 + 不重缩进先例）；WI18 类别清算（`vendor-important` 已退役，`normative-approved` branch (b) 为其继位类别，`docs/audits/style-system-refactor/wi18-nonpage-residual-clearance.md`）；WI3 层契约（`docs/architecture/styling-system.md` § Cascade Layer Contract）；WI14/WI15 page-skin 契约与 WI15 7-flag 计算探针裁决（`docs/architecture/theme-compatibility.md`；registry `apps/playground/src/complex-pages/__tests__/replica-remaining-contract-registry.ts:175-181`）

## Current Baseline

- WI20 关闭于 commit `af6bed277`（verify frontmatter 修复 `cd3736088`）；WI2 ratchet 实测/登记 `857/18/34/1862/2561/0/0`（unlayeredCssRules/unlayeredCssFiles/importantDeclarations/arbitraryUtilityTokens/literalColorTokens/duplicateGlobalTokenNames/duplicateGlobalTokenExtraDefinitions）。
- 残余台账 `scripts/baselines/style-system-residual-baseline.json` 共 **20 行 = 12 `page-skin-approved-waiver` + 8 `normative-approved`**；由 `scripts/__tests__/check-style-system-ratchet.test.ts`（约 :523 `toHaveLength(20)`、:532 `totals.files: 20`）对 live `collectStyleMetrics().byFile` 做完整集合相等。
- 本 WI 的 2 个目标行（均 `page-skin-approved-waiver`，无任何 `@layer` 块）：
  - `apps/playground/src/sundial-replica/sundial-replica.css` — **121 unlayered，0 `!important`**（WI17 已因其 zero-hit 退役出 important allowlist）。token 块已 page scope（`.sd-root`，M1-WI6 ThemeScope；dialog portal 经 portal host 继承）；dark 钩子：`html[data-mode='dark'] .sd-dialog[data-slot='dialog-surface']` 面板真属性覆盖 + `html[data-mode='dark'] .sd-dialog` 内 in-dialog token 重声明（回归门 `sundial-overlay-dark.flux-spec.ts`）；竞争点：sticky 动作条 `position: sticky`/`z-index: 1`（:75-93）与 schema `sd-*`/Tailwind utility 双轨。
  - `apps/playground/src/complex-pages/shared/replication.css` — **145 unlayered + 7 `!important`**。共享页面族 skin（`.repl-*` 前缀），由 `apps/playground/src/styles.css:33` 全局 `@import`；token 块为**全局 `:root` / `:root[data-mode='dark']`**（:35/:45/:345/:355），集合被 `replica-remaining-contract.test.ts:94`（"global :root brand tokens … exactly the registered set"）registry 锁定。
- **replication.css 消费面（probe 矩阵必须逐页覆盖，不能只采样一页）**：schema 携带 `.repl-*` 类的 7 个页面 = `mall-sku-picker`（banner/goods/mall + host 注入 `.repl-mobile-canvas*`/`.repl-sticky-footer`）、`mall-distribution`（`.repl-mall-dist`/`.repl-price*`）、`wms-pda-receiving`（`.repl-wms-*` + host 手机框）、`mes-andon-material`（`.repl-andon-*`）、`ai-knowledge-chat`（`.repl-ai-*`）、`ai-ticket-console`（`.repl-k2-kanban`）、`doc-ocr-workbench`（`.repl-low-confidence`/`.repl-conf-*`）。两个 grep 误报非消费者：`iot-geofence-videowall`（命中 `/repl-assets/` 静态资源 URL）、`deepseek-harness-console`（命中 `--dsh-repl-*` token 名）。宿主 tsx：`apps/playground/src/complex-pages/replication/{mall-sku-picker,wms-pda-receiving,mes-andon-material,ai-knowledge-chat}-host.tsx`。
- 7 条 `!important` 精确清单（WI15 计算探针裁决后保留，registry `replica-remaining-contract-registry.ts:175-181` 一一对应）：
  1. `replication.css:119` `.repl-mall-panel-lift` `bottom: 64px !important` — 压制渲染器 **inline** `bottom: 0`（inline 样式只有 `!important` 声明能赢）。
  2. `replication.css:297` `.repl-banner [data-slot='progress-indicator'], .repl-banner .nop-progress-indicator` `background: var(--repl-mall-gold, #ffe9b8) !important` — 竞争者是 **layered utility**：`packages/ui/src/components/ui/progress.tsx:40` 的 `bg-primary`（`@layer utilities`；Base UI ProgressIndicator 只写 inline `insetInlineStart/height/width`，从不写 inline `background`——WI15 registry 里 "压制 Base UI inline 样式" 的 reason 文本本身是错的，Phase 3 一并修正）。今天 unlayered 普通声明本已胜 layered utility；迁层后 keep-unlayered 位置 + `!important` 按 branch (b) 再登记（branch (b) legend 明文覆盖 "layered utilities" 竞争）。另注：该 selector 的 `.nop-progress-indicator` 分支经全仓 grep（非 test 路径）**零 live 命中，是 dead selector**——cleanup 属 out-of-scope，仅在审计 §5 记一笔 cleanup 候选，本 WI 不改选择器。
  3. `replication.css:646` `.repl-andon-card` `gap: 6px !important` — WI15 反事实：去 flag 后 6px→4px（竞争者 stylesheet 规则/utility）。
  4. `replication.css:720` `.repl-andon-level-hot` `color: hsl(27 90% 45%) !important` — 同文件特异性竞争：hot 元素同时携带 `repl-andon-level` 与 `repl-andon-level-hot`（`mes-andon-material.json:168`），winner `.repl-andon-head .repl-andon-level`（0,2,0 > 0,1,0）就在本文件内，**非 vendor/inline winner**。
  5. `replication.css:728` `[data-mode='dark'] .repl-andon-level-hot` `color: hsl(27 95% 62%) !important` — 4 的 dark 档（同一同文件特异性竞争）。
  6. `replication.css:809` `.repl-andon-stat` `gap: 1px !important` — 反事实 1px→2px。
  7. `replication.css:959` `.repl-wms-record` `gap: 6px !important` — 反事实 6px→8px。
- 两文件均拼入同一 Tailwind v4 编译输入；`packages/theme-tokens/src/layers.css` 单源层序 `properties < theme < base < components < skin < utilities`。**skin 层低于 utilities 但高于 components/base**：unlayered→skin 迁移的行为翻转点只在与 utilities（schema `className` Tailwind 类）竞争处；对 UI carrier `@layer components` 默认 skin 的胜负不变。历史先例（WI20 实证竞争面）：nop-table `text-foreground`/`border*`/`flex` utility、sticky 定位属性。
- 合计待迁移 unlayered = 121+145 = 266；全迁纯算术期望 `unlayeredCssRules 857 → 591`。该算术值仅为下界锚点（WI19/WI20 实测均因逐条竞争裁决保留而高于纯算术：WI19 −270 vs 算术 −279、WI20 −329 vs 算术 −337），**仍以关闭时 live `collectStyleMetrics()` 实测为准**。7-flag 处置对 `importantDeclarations` 的影响见 Phase 3：**期望 34 → 29**（5 清除：3 条 gap flag #3/#6/#7 + 2 条 level-hot #4/#5 同文件去 flag；2 再登记：#1 inline + #2 layered-utility，branch (b)）；区间 27（全部反事实转可清）–32（反事实推翻部分清除判定），live 为准。文件数 `18 → 16` 仅当两文件全部规则迁层（replication 几乎必然保留竞争规则 → 大概率仍 18，live 为准）。

## Goals

- 2 个 waiver 行对应文件迁入 `@layer skin`（每文件单一 `M2-WI21` 头注 layer 块；选择器/声明值/顺序原样保留，**layer 块内不重缩进**——WI20 §5.3 先例：重缩进改变多行 custom property 序列化文本）；visual comparison 等价或逐项批准。
- sundial：`.sd-root` token 块已 page scope，仅包裹；dark 对话框块（真属性 background/border-color + token 重声明）随包裹进入 skin 层后对 `@layer components` dialog 默认 skin 的胜负不变（skin > components），probe 必须按 dark 档证实（`sundial-overlay-dark` 对比度门不回归）。
- replication：7 个消费页逐页 probe；`.repl-*` 全局 `:root`/`:root[data-mode='dark']` token 块**保持全局 scope 原样包裹**——本文件是共享页面族 skin，无单一 page root 可提取，且该集合被 `replica-remaining-contract` registry 锁定；`--repl-*` 命名空间唯一，与 theme-tokens 零重名，custom property 层内包裹后解析不变，probe 证实（这是对 WI19"裸 `:root` 提取 page-scope"规则的有据豁免，记录于审计 §5 deviation）。
- **7 条 `!important` 逐条处置（Phase 3 裁决表）**：#3–#7（3 条 gap + 2 条 level-hot）走清除路径——gap 三条竞争者为 stylesheet 规则，保留 unlayered 位置（普通声明胜一切 layer 内普通声明）并去 flag；level-hot 两条是**同文件 page-skin 特异性竞争**（winner 与 loser 同文件同迁，层内特异性关系保持），期望在 skin 层内干净去 flag（必要时按 disposal (1) 做特异性补偿，不重建结构）——branch (b) **不覆盖**同文件 page-skin 特异性（既非 unlayered vendor CSS 也非 layered utilities），故 #4/#5 不得转 branch (b)；#1（inline winner）与 #2（layered utility winner，`bg-primary`）给出逐条非它不可证据并**再登记**为 `normative-approved` branch (b)（WI18 已退役 `vendor-important`，legend branch (b) 明文覆盖 "unlayered vendor CSS 与 layered utilities" 竞争；roadmap WI21 行"转 vendor-important 复核"文字漂移由 coordinator 收口时对齐）。预期终态 `importantDeclarations 34 → 29`（5 清 + 2 再登记）；27–32 区间随反事实实测浮动（live 为准）。
- 台账 2 目标行按 WI19/WI20 先例**收缩不删除**（保留竞争规则时）；若某文件规则清零则该行删除（reconciliation 要求 live 行一一对应）；对账测试两处硬断言等义更新（`toHaveLength`/`totals.files`，实测为准）；WI2 ratchet 基线一次 `--update-baselines --note` 收紧。
- 契约测试保持绿：`replica-remaining-contract`（registry may only shrink；2 条再登记 flag 的 registry 条目保留并更新 reason/evidence 指针，5 条清除条目删除）、`replica-pilot-contract`（sundial css 在 helpers :40 清单内）、`replication-canvas-css.test.ts`（min-height 正则——包裹后文本仍在）、`arm8-r3-uiux-p1-fixes.test.tsx`（`:root[data-mode='dark']` 切片正则——包裹后仍匹配）。

## Non-Goals

- 不迁移 WI22（linear 154 / deepseek 168）、WI23（pih 226 + `styles-theme-utilities`）行——本 WI 只处理自己 2 行。
- 不动 8 行 `normative-approved` 既有行与未迁移的 7 行 waiver（pih/deepseek/linear/styles-theme-utilities 等）；不把任何行从 ratchet 计数剔除（WI26 scope）。
- 不做 `literalColorTokens`/`arbitraryUtilityTokens` 收敛（WI24/WI25）；不改 token 架构（`--sd-*`/`--repl-*`/`--andon-*`/`--wms-*` 原样，不新建全局 `:root` 定义）。
- 不改 `check-style-system-ratchet.mjs` metric 定义与扫描范围；不重基线 PNG（预期纯等价迁移；回归须修复后重验，零已批准差异之外的重基线需独立人类批准）。
- 不改 e2e 阈值、不新增 React 控件、不迁移 schema；不修 `sundial-replica-visual` 既有红（见 Test Strategy）。

## Task Route

- Type: `implementation-only change`（CSS 分层 + 基线/契约测试/文档同步）
- Owner Docs: `docs/architecture/styling-system.md`（Guardrail Settlement 节 waiver 行数/剩余页面清单）、`docs/architecture/theme-compatibility.md`（§ Replica Page Skin Contract 剩余页表述）、`docs/architecture/renderer-markers-and-selectors.md`（waiver 文本同步句）、`scripts/baselines/style-system-residual-baseline.json`、`scripts/baselines/style-system-ratchet-baseline.json`
- Skill Selection Basis: `Skill: none`（迁移+probe 方法已由 WI13/WI14/WI15/WI18/WI19/WI20 审计先例固定）

## Infrastructure And Config Prereqs

- computed probe 需真实 Chrome（flux-test-server `launchBrowser` CDP headless）+ fresh dev server（先例端口 43xx，canonical 4175）；probe/临时脚本只写 `_tmp/wi21/`，不交付，关闭前删除（`_tmp/` 是 `.gitignore`d）。注意 WI20 §3 先例的 stale-CSS dev-server 竞态：before run 若被编译态变化污染须重录 before2。
- visual compare 命令（诊断指南先例，dist 过期先 `pnpm --filter @nop-chaos/flux-test-server build`）：
  `node packages/flux-test-server/dist/cli.js run --spec <spec> --timeout 180000 --visual compare`
- 回滚策略：纯 CSS 包裹 + 基线 JSON/测试/文档编辑；回滚 = 还原对应文件，无数据迁移。
- **并发工作树纪律（executor 必须遵守）**：`flux-guide/**`、`packages/flux-renderers-basic/src/definitions/logic.ts`、`.zcode/`、`packages/flux-test-server/.vitest/` 是并发会话内容，**禁止触碰**（含读取改写、格式化波及）；diff 审查时确认零波及。
- screenshots 永远不是 pass/fail 判据；probe/visual 仅作诊断与走查材料，判据一律 `getComputedStyle`/`--visual compare` exit code。

## Phase 1 — sundial 迁移与 competition 裁决

Targets: `apps/playground/src/sundial-replica/sundial-replica.css`
Skill: none

- [x] (Add) before computed probe（真实 Chrome，runId + sourceHash 入审计快照）：`.sd-root` 页 scope 抽样关键节点（workbench 列表行、sticky 动作条、analytics/settings/detail 视图、todo dialog 与 dialog surface/overlay），probe 矩阵含 `html[data-mode='dark']` 档（dialog 面板/输入/文字对比度依赖的 dark 块是本页核心回归面）+ utilities 竞争点（schema `className` 携带 Tailwind utility 与 skin 规则同属性同元素的位置；重点 sticky 动作条 `position`/`z-index`、列表行 typography/color——WI20 nop-table `text-foreground` 同型风险，sundial 页含表格面须采样 table-head）。
- [x] (Fix) `sundial-replica.css`：121 条 unlayered 规则整体移入单一 `@layer skin { ... }` 块（`M2-WI21` 头注），选择器/值/顺序原样、**不重缩进**；`.sd-root` token 块与 `html[data-mode='dark'] .sd-dialog` token 重声明随包裹进入 skin 层（custom property 解析不变）；`html[data-mode='dark'] .sd-dialog[data-slot='dialog-surface']` 真属性覆盖预期无翻转（skin > components，dialog carrier 默认 skin 在 components 层）——probe dark 档证实。
- [x] (Decision) utilities/renderer-competition 逐条裁决（WI19/WI20 disposal 顺序）：出现 utilities 反超翻转时 (1) 特异性/作用域补偿（不重建结构）；(2) 不可表达 → 该规则保留 unlayered 位置、写入 ledger 行（收缩值）+ 文件内注释 + 审计 §2 表（规则/竞争者/证据），不得静默回退。
- [x] (Proof) after probe 逐属性对比 0 未批准差异（light + dark 两档）；`sundial-overlay-dark.flux-spec.ts` `--visual compare` 绿零 tag 变化（dark 对比度门）；`sundial-replica-visual.flux-spec.ts` 为**已登记 2026-12-19 16-red 既有红**（`docs/logs/2026/12-19.md`，case 08 settings connection-info visible）——要求失败签名与本 WI 前逐字一致，CSS 状态不改变任何 assertion 至失败点为止的行为，记录对比证据；`node scripts/check-style-system-ratchet.mjs --json` 显示 unlayered 相应下降。

Exit Criteria:

- [x] sundial 单一 `@layer skin` 块（保留裁决规则除外）、probe 0 未批准差异（含 dark 档 dialog 对比度语义）、`sundial-overlay-dark` 绿、竞争裁决有记录（即使结论为"无竞争点"）
- [x] No owner-doc update required（Phase 4 统一文档同步）

## Phase 2 — replication.css 迁移与 7 页多消费者 probe 矩阵

Targets: `apps/playground/src/complex-pages/shared/replication.css`
Skill: none

- [x] (Add) before computed probe——**多消费者矩阵，7 页逐一覆盖**（同页根全递归 walk + 全 computed 属性矩阵，WI20 §3 方法；每页 light 档必有，含 `data-mode`/`:root[data-mode='dark']` 钩子的页加 dark 档）：`mall-sku-picker`（banner progress、goods-card、mobile-canvas 375×667 手机框、sticky-footer 叠放）、`mall-distribution`（dist 段落/price 双档）、`wms-pda-receiving`（wms appbar/record/scan-row + 手机框，窄视口语义）、`mes-andon-material`（andon card/stat/level-hot/chip，dark 档必采——`.repl-andon-level-hot` 与 conf token 均有 `[data-mode='dark']` 档）、`ai-knowledge-chat`（ai-shell/header/conversations 桌面双栏）、`ai-ticket-console`（k2-kanban/sticky-footer）、`doc-ocr-workbench`（low-confidence/conf-_ token 消费面，dark 档必采——`:root[data-mode='dark']` token 对调）。utilities 竞争点逐页显式采样：schema `className` Tailwind utility 与 `.repl-_`规则同属性同元素处（mall/wms 页 gap/flex/padding 类密度高；banner progress-indicator 处`packages/ui`progress 渲染的`bg-primary` utility 为已知同属性竞争点，见 Current Baseline #2）。
- [x] (Fix) `replication.css`：145 条 unlayered 规则迁入单一 `@layer skin { ... }` 块（`M2-WI21` 头注），不重缩进；全局 `:root`/`:root[data-mode='dark']` token 块原样随包裹（Current Baseline 节的有据豁免）；`@media`/`env(safe-area-inset-bottom)` 段保留原条件包裹随迁。
- [x] (Decision) utilities/renderer-competition 逐页逐条裁决（disposal 顺序同 Phase 1）：probe 翻转 → (1) 补偿；(2) 不可表达 → 保留 unlayered + ledger 收缩 + 文件注释 + 审计 §2。预期翻转面：`.repl-sticky-footer`/`.repl-andon-scroll`/`.repl-wms-scroll` 的 `flex`/`min-height` 与 utility 竞争、andon/wms 卡片 gap（与 Phase 3 flag 裁决交界——flag 规则本身按 Phase 3 处置，其余属性按本 Phase）。
- [x] (Proof) after probe 7 页逐一 0 未批准差异（dark 档页含 dark）；`replication-mall-sku-picker`、`replication-mall-distribution`、`replication-wms-pda-receiving`、`replication-mes-andon-material`、`replication-ai-knowledge-chat`、`replication-ai-ticket-console`、`replication-doc-ocr-workbench` 七个 spec `--visual compare` 绿零 tag 变化；`complex-pages-replica-interaction-state.flux-spec.ts` 对照 `docs/logs/2026/12-19.md` 16-red 名单核对（名单登记名 "complex-pages-interaction-state"，executor 须先验证映射与当前签名，若绿则要求保持绿、若红则同签名比对）；ratchet `--json` 相应下降。

Exit Criteria:

- [x] replication 分层完成、7 页 probe/visual 全绿（含 dark 档页）、多消费者矩阵落盘、裁决有记录
- [x] No owner-doc update required

## Phase 3 — 7 条 `!important` 逐条反事实裁决与清除/再登记

Targets: `apps/playground/src/complex-pages/shared/replication.css`、`apps/playground/src/complex-pages/__tests__/replica-remaining-contract-registry.ts`
Skill: none

- [x] (Add) 迁移前反事实 probe（真实 Chrome，runId 入审计）：对 7 条 flag 逐条做 remove-flag counterfactual（WI15 先例方法，live 重证不沿用旧证据），记录去 flag 后实际 winner 与元素矩阵：#1 mall-panel-lift（sku-picker 页）、#2 banner progress（sku-picker 页）、#3 andon-card gap / #4 #5 level-hot 双档（mes-andon 页 light+dark）、#6 andon-stat gap、#7 wms-record gap。
- [x] (Decision) 逐条处置（裁决表入审计 §3）：
  - **#1 inline-winner**：winner 是渲染器 inline `bottom: 0` → 不可用特异性/层序/keep-unlayered 表达（普通声明必输给 inline），`@layer skin` 契约禁止 `!important`（WI20 §2 先例）→ **非它不可成立**：flag + 规则保留 unlayered 原位，ledger 行收缩登记，registry 条目更新 reason/evidence 指针（WI15 + WI21 审计 §3 反事实 runId），类别证据落点 = **`normative-approved` branch (b)**（行级类别维持 `page-skin-approved-waiver` 承载该文件 unlayered skin 主体，flag 的 normative 证据记于行 reason + registry + 审计，与 ledger legend 单源一致；若 executor/审计认为须拆行则按 important-only 行先例拆分——diff-view.css/ui base.css 先例——二选一在审计 §3 记录理由）。
  - **#2 layered-utility-winner**：winner 是 `progress.tsx:40` 的 `bg-primary`（`@layer utilities`），**不是** Base UI inline 样式（Base UI 只 inline `insetInlineStart/height/width`，从不写 inline `background`）。flag 的非它不可性 = vs layered utilities：迁层后 skin 内普通声明必输给 utility 层，故 flag + 规则保留 unlayered 原位并按 branch (b) 再登记（legend 明文覆盖 "layered utilities" 竞争）。**registry 的 WI15 reason 文本（"压制 base-ui progress 指示器的内联样式"）须一并修正为 utilities-competition 理由**（指明 `bg-primary` @ utilities 层 + 反事实 runId），并在审计 §5 记录该 WI15 文本纠错。
  - **#3–#7 stylesheet/同文件-winner（清除路径）**：#3/#6/#7 竞争者为 stylesheet 规则 → 规则保留 unlayered 原位（普通声明胜一切 layer 内普通声明，语义与 flag 等价）、去 flag；#4/#5 level-hot 双档是**同文件 page-skin 特异性竞争**（hot 元素同时携带两 class，winner `.repl-andon-head .repl-andon-level` 同文件）——期望处置为 **skin 层内干净去 flag**（winner/loser 同迁入层，层内特异性与源序关系保持；若去 flag 后值翻转，先按 disposal (1) 特异性/作用域补偿表达，不重建结构）。**同文件 page-skin 特异性既非 unlayered vendor CSS 也非 layered utilities，branch (b) 不覆盖——#4/#5 不得转 branch (b) 再登记**；若 live 反事实推翻"层内干净去 flag"预期且补偿不可表达，则按 disposal (2) keep-unlayered（waiver 行收缩承载）或逐点批准差异处置，并在审计 §3/§5 写明该同文件竞争超出 branch (b) legend 的显式 legend/audit note（不得静默再登记）。
- [x] (Fix) 按裁决终态调整 `replication.css`：清除条目去 flag，再登记条目保留 flag + 原位 + 注释（`M2-WI21 adjudication: inline/vendor winner, see audit §3` 式）。
- [x] (Proof) 处置后 7 页 probe 复跑 0 未批准差异（含 dark）；`replica-remaining-contract` 契约测试绿（registry 集合与 live 相等、只减不增；#2 条目为 reason 纠错更新非新增）；ratchet `--json` `importantDeclarations` 显示对应下降（期望 34 → 29；27–32 区间随反事实实测浮动，逐条入审计）。

Exit Criteria:

- [x] 7 条 flag 逐条有反事实证据与处置结论：期望 5 清除 + 2 再登记（#1/#2 branch (b) 证据指针齐全、#2 registry reason 纠错落盘、#4/#5 无 branch (b) 再登记），或实测偏差逐条记录
- [x] registry/ledger/审计/文件注释四处一致

## Phase 4 — 台账收缩、ratchet 收紧、对账测试、owner-doc 同步、审计快照与验证收口

Targets: `scripts/baselines/style-system-residual-baseline.json`、`scripts/baselines/style-system-ratchet-baseline.json`、`scripts/__tests__/check-style-system-ratchet.test.ts`、`docs/architecture/styling-system.md`、`docs/architecture/theme-compatibility.md`、`docs/architecture/renderer-markers-and-selectors.md`、`docs/audits/style-system-refactor/`（wi21-sundial-replication-skin-migration.md 新审计快照）、`docs/logs/2026/12-20.md`
Skill: none

- [x] (Fix) residual baseline 收缩 2 目标行（**收缩不删除**，除非某文件清零）：sundial 行 121 → 保留裁决规则数；replication 行 `145+7imp` → 保留竞争规则数 + 再登记 important 数（期望 2：#1/#2）。`_header` description/lastUpdated/scope 同步（`12 waiver`→`11 waiver` 若行数不变；门禁数同步实测值）；totals 以 live `collectStyleMetrics()` 实测重算。**期望值（关闭时实测为准）**：`unlayeredCssRules 857 → 591 下界锚点 + kept`（kept = sundial + replication 保留裁决规则总数；WI19/WI20 实测均高于纯算术）；`importantDeclarations 34 → 29` 期望（27–32 区间随反事实实测浮动）；`files 18 → 16` 仅当两文件清零；duplicates/arbitrary/literal 不变。
- [x] (Fix) `check-style-system-ratchet.test.ts` 硬断言等义更新：`toHaveLength(20)` → 实测行数、`totals.files: 20` → 实测（约 :523/:532；注释同步为 WI21 终态文案）；负例 fixtures 保持有效。
- [x] (Fix) WI2 ratchet 基线一次 `node scripts/check-style-system-ratchet.mjs --update-baselines --note`（UTC 日期 + 实测 `857/18/34/…` → 实测新值 + M2-WI21 理由），保留 `reRegistrationNotes` 既有审计指针；**只收紧一次**。
- [x] (Fix) owner docs 同步：`styling-system.md` Guardrail Settlement 节 waiver 行数/剩余页面清单（12→11 waiver，剩余 pih/deepseek/linear/styles-theme-utilities 归 WI22–WI23）、Cascade Layer Contract 页面 skin 句；`theme-compatibility.md` § Replica Page Skin Contract 剩余页表述收缩；`renderer-markers-and-selectors.md` waiver 文本同步句——三处单源一致。
- [x] (Add) 审计快照 `docs/audits/style-system-refactor/wi21-sundial-replication-skin-migration.md`：逐文件策略、7 页多消费者 probe 矩阵（页×模式×元素数）、utilities/renderer-competition 裁决表（§2）、7-flag 逐条反事实处置表（§3：flag/位置/竞争 winner 类型/证据 runId/处置）、probe runId/sourceHash、dark 档证据（sundial dialog 对比度、andon/doc-ocr dark token）、最终 metrics、与 plan 期望值的 deviation 记录（§5）、人类走查材料（§6）。
- [x] (Proof) **人类验收走查输入（roadmap M2 裁剪决定 4）**：sundial light/dark + replication 7 页真实渲染走查（截图 + 交互态对比，`_tmp/wi21/` 产物）在 closure 前整理为走查材料，交 coordinator 转人类验收输入；截图仅为过程材料，非判据。
- [x] (Proof) 全量验证：`pnpm typecheck`、`pnpm build`、`pnpm lint`、`pnpm test:scripts`、受影响 app/包测试（playground 单测含 `sundial-replica.test.tsx`/`sundial-detail-replica.test.tsx`/`complex-pages.test.tsx`）、`pnpm check`（零新增红）；`node tools/plan-status.mjs --check` 干净；`node scripts/check-style-system-ratchet.mjs` 输出与收紧后基线精确相等；`_tmp/wi21/` 删除。
- [x] (Proof) record-note 评估：是否需要 `docs/bugs/` / `docs/lessons/` 条目（预期无——方法先例已覆盖），结论记入 closure 日志条目；`docs/logs/2026/12-20.md` M2-WI21 聚合条目（决策、7-flag 处置清单、验证计数、走查输入指针）。

Exit Criteria:

- [x] 两 baseline + 对账测试 + ratchet 门禁一致且全绿；台账行收缩终态与 live 一致
- [x] owner docs 三处一致；审计快照、日志、走查材料落盘；`_tmp/wi21/` 已删；工作树零波及并发会话文件

## Test Strategy

- Tier: **Should have tests**（CSS 分层等价迁移，行为判据以既有护栏与 visual 基线为主；本 WI 改台账结构与 registry 故必须同步更新对账测试与契约 registry）。
- Surfaces: (1) `scripts/__tests__/check-style-system-ratchet.test.ts` 残余台账对账 + WI2 ratchet live 树用例；`replica-remaining-contract`（registry 7 条目收缩/更新）、`replica-pilot-contract`、`replication-canvas-css.test.ts`、`arm8-r3-uiux-p1-fixes.test.tsx`；`pnpm test:scripts` + playground 单测。(2) 真实 Chrome computed probe 矩阵：sundial light+dark（sticky/dialog 面）；replication **7 消费页逐一** light 档、andon/doc-ocr/wms 相关页加 dark 档（`:root[data-mode='dark']` token 对 + level-hot dark flag）；7-flag 反事实 probe（Phase 3）。(3) `--visual compare`：`sundial-overlay-dark`、`sundial-replica-visual`（**已登记 2026-12-19 16-red 既有红**——同签名比对而非要求转绿）、replication 7 spec、`complex-pages-replica-interaction-state`（先验证是否在 16-red 名单及签名映射）；diff = 未批准回归，除非逐项批准记录在案。截图永远不是判据，仅作视觉复核与人类走查材料。

## Closure Process

- (Decision) 执行分工：本计划由**独立 executor subagent**执行（读计划 + owner docs，不携带起草对话）；关闭由**独立 closure auditor subagent**（≠ executor、≠ drafter）按 Fresh Context 三件套（计划 + diff 摘要 + 验证输出）审计并写 `## Closure` accepted receipt；coordinator 在 audit 通过后 tick roadmap WI21 复选框（唯一 roadmap 写入）并核对 roadmap M2 头部"最后更新"行。dispatch/receipt 行按 `docs/age-guides/plan-authoring-and-execution.md` receipt 语法落盘，`plan-status --check` 干净后才算收口。
- (Decision) **人类验收门（roadmap M2 裁剪决定 4）**：Phase 4 的真实渲染走查材料（sundial + replication 7 页截图 + 交互态对比）作为 WI21 关闭前的过程性人类验收输入，由 coordinator 转交人类；closure auditor 在 receipt 中记录该输入已提交（人类批准本身不阻塞 auditor 独立审计的启动，但 roadmap tick 由 coordinator 在收到走查输入确认后执行）。
- (Decision) Closure note（coordinator 执行）：(a) 若关闭时实测收缩与 WI22（linear/deepseek）或 WI23（pih + styles-theme-utilities）scope 行的计数文字漂移，coordinator 对齐 roadmap WI22/WI23 scope 数字（不改边界）；(b) roadmap WI21 行"转 vendor-important 复核"文字已因 WI18 类别退役漂移——coordinator 在 WI21 收口时把该句对齐为"转 normative-approved branch (b) 再登记"（只改文字，不改 scope）；M2 头部目标终态实测数同步。

## Draft Review Record

- dispatch review #review-20261220-m2-wi21-sundial-replication-skin-migration-plan-1-c4d8a9e2 to wi21-reviewer
- 2026-12-20：iteration 1，共识 changes-required #review-20261220-m2-wi21-sundial-replication-skin-migration-plan-1-c4d8a9e2
- dispatch review #review-20261220-m2-wi21-sundial-replication-skin-migration-plan-2-f1a3b7c9 to wi21-reviewer
- 2026-12-20：iteration 2，共识 pass #review-20261220-m2-wi21-sundial-replication-skin-migration-plan-2-f1a3b7c9

## Execution

- dispatch execution #exec-20261220-m2-wi21-sundial-replication-skin-migration-plan-1-b2d4f6a8 to wi21-executor
- Executor: wi21-executor
- 2026-12-20：phases 1–4 executed by `wi21-executor`（independent executor subagent）；sundial.css 全文件迁入单一 `@layer skin`（保留 2 条 unlayered 竞争裁决 + 1 条 save-button padding 补偿），replication.css 全文件迁入单一 `@layer skin`（全局 `:root`/`:root[data-mode='dark']` `--repl-*` token 块随层保留；19 条竞争规则保留 unlayered 原位，其中 4 条 `!important` inline-winner 再登记 branch (b)、#2/#4/#5 清除）。7 页多消费者 computed probe（light + andon/doc-ocr dark）终态 0 未批准差异（唯一残余 flip 为 toast 入场动画采样瞬态，同树对照 run 证实）；7-flag 反事实裁决落盘审计 §3；台账两行收缩（sundial 121→2、replication 145+7imp→19+4）、WI2 ratchet 一次收紧 `857/18/34/1862/2561/0/0` → `612/18/31/1862/2561/0/0`、owner docs 三处同步、审计快照 `docs/audits/style-system-refactor/wi21-sundial-replication-skin-migration.md`、dev log 2026-12-20 条目落盘。

## Verification

- pass plan-status run-20261220-wi21-planstatus exit=0 payload=072e0804d8623273f12fc971075941f628acf3d669e0114b8289cbd2426db088
- pass typecheck run-20261220-wi21-typecheck exit=0 payload=072e0804d8623273f12fc971075941f628acf3d669e0114b8289cbd2426db088
- pass build run-20261220-wi21-build exit=0 payload=072e0804d8623273f12fc971075941f628acf3d669e0114b8289cbd2426db088
- pass lint run-20261220-wi21-lint exit=0 payload=072e0804d8623273f12fc971075941f628acf3d669e0114b8289cbd2426db088
- pass test-scripts run-20261220-wi21-testscripts exit=0 payload=072e0804d8623273f12fc971075941f628acf3d669e0114b8289cbd2426db088
- pass affected-tests run-20261220-wi21-playground exit=0 payload=072e0804d8623273f12fc971075941f628acf3d669e0114b8289cbd2426db088
- pass style-ratchet run-20261220-wi21-ratchet exit=0 payload=072e0804d8623273f12fc971075941f628acf3d669e0114b8289cbd2426db088
- pass visual-compare run-20261220-wi21-visual exit=0 payload=072e0804d8623273f12fc971075941f628acf3d669e0114b8289cbd2426db088
- payload 072e0804d8623273f12fc971075941f628acf3d669e0114b8289cbd2426db088 base=cd3736088cc52b168f7873b85c2e0b2f18c608b0 paths=["apps/playground/src/complex-pages/__tests__/replica-remaining-contract-registry.ts","apps/playground/src/complex-pages/shared/replication.css","apps/playground/src/sundial-replica/sundial-replica.css","docs/architecture/renderer-markers-and-selectors.md","docs/architecture/styling-system.md","docs/architecture/theme-compatibility.md","docs/audits/style-system-refactor/wi21-sundial-replication-skin-migration.md","docs/logs/2026/12-20.md","docs/plans/style-system-refactor/m2-wi21-sundial-replication-skin-migration-plan.md","docs/roadmaps/style-system-refactor-roadmap.md","scripts/baselines/style-system-ratchet-baseline.json","scripts/baselines/style-system-residual-baseline.json"]

## Closure

- dispatch audit #audit-wi21-closure-20261220-4e9c21ab to wi21-auditor
- accepted #audit-wi21-closure-20261220-4e9c21ab ownership=whole-files payload=072e0804d8623273f12fc971075941f628acf3d669e0114b8289cbd2426db088: Independent closure audit PASS (fresh context: plan + live diff + self-run verification). Ratchet gate re-run by auditor exit 0, exact-equal 612/18/31/1862/2561/0/0 (one `--update-baselines --note` tightening confirmed in baseline diff); residual ledger stays 20 rows with target rows shrunk (sundial 121→2, replication 145+7imp→19 rules/4 imp), reconciled to live byFile. Behavior diff verified: both files wrapped in a single `@layer skin` block with no re-indentation (all old lines preserved verbatim except the 6 adjudicated flag lines), global `:root`/`:root[data-mode='dark']` `--repl-*` token blocks kept global inside the layer, no `!important` added inside the layer, kept-unlayered rules match audit §2 tables, #4/#5 cleared inside the layer via doubled-class compensation (`.repl-andon-level.repl-andon-level-hot` / dark variant, later source order on the always-co-located class pair) with the plan-required legend/audit note present, sundial #2 kept-rule compensated by an unlayered padding declaration (selector budget unchanged, pilot contract green). Per-flag outcomes adjudicated as evidence-backed: #1/#3/#6/#7 kept flags + keep-unlayered after live counterfactuals (wi21-cf1/cf3/cf6/cf7) proved renderer inline winners (nop-floating-panel inline `bottom`; flex renderer writes schema `gap` inline) — an evidence-backed deviation from the plan's stylesheet-winner expectation, landing importantDeclarations at 31 (inside the sanctioned 27–32 range) instead of 29, re-registered branch (b) with WI15 reason texts corrected; #2 flag removed + registry entry deleted (only-shrink, IMPORTANT_REGISTRY 9→6) after wi21-cf2 proved 0 flips at the keep-unlayered position; registry/ledger/audit/file comments four-way consistent. Auditor self-run verification: plan-status exit 0 (only pending closure acceptance), pnpm test:scripts 376 passed — the 2 failures in `e2e-legacy-xlang-debug.harness.test.ts` are CDP Page.navigate/Page.enable timeouts matching the already-registered ATTRIBUTED(contention) family for that file in `docs/testing/e2e-flake-ledger.md` (self-spawned vite + real Chrome under parallel-session load; executor's clean run recorded 378 passed/2 skipped) — not WI21-attributable; playground tests 799 passed/79 files (contract tests green). Pre-existing reds adjudicated: `sundial-replica-visual` is on the registered 2026-12-19 16-red list with byte-identical signature pre/post; the 5-spec replication red family (mall-sku-picker, wms-pda-receiving, mes-andon-material, ai-ticket-console, doc-ocr-workbench) is justified for registration as an environmental pre-existing red family — audit §4 records identical interaction-stage failure signatures on the pre-migration CSS on both dev servers (fresh 4401 + canonical 4175), failing before any pixel compare and independent of the WI21 CSS state (ai-ticket-console's single flaky pass noted as flake). Scope verified clean: WI21 diff confined to the 2 CSS files, registry test, 2 baselines, 3 owner docs, audit snapshot, plan, dev log; concurrent-session files (flux-guide/\*\*, logic.ts, .zcode/, flux-test-server/.vitest/) show zero WI21 spillover; roadmap WI21 unticked; worktree unstaged; `_tmp/wi21/` deleted. Human acceptance walkthrough input recorded as submitted (audit §6).
