---
status: active
mission: style-system-refactor
work-item: M2-WI23
verify:
  [plan-status, typecheck, build, lint, test-scripts, affected-tests, style-ratchet, visual-compare]
---

# M2-WI23 pih 页面 skin 迁移（pih-replica.css 226 unlayered，最大单页；styles-theme-utilities 段 MOOT）

> Source: `docs/roadmaps/style-system-refactor-roadmap.md` M2-WI23（scope 行 "pih 226（最大单页）+ `styles-theme-utilities` 若 WI19 未清部分"）
> **scope 更正（closure note，coordinator 执行）**："`styles-theme-utilities` 若 WI19 未清部分" 一段 **MOOT** —— WI18 已清算该文件：台账 `apps/playground/src/styles-theme-utilities.css` 行为 `normative-approved (b)`、`unlayeredCssRules: 0`（2 条 Complex Pages page/body fill 规则已并入既有 `@layer base` 块，WI18 审计快照 `docs/audits/style-system-refactor/wi18-nonpage-residual-clearance.md`）。本 WI scope 收缩为 **仅 pih 1 行**。coordinator 在 WI23 tick 时对齐 roadmap WI23 行 scope 文本（不改边界）。
> Related: WI19/WI20/WI21/WI22 方法先例 `docs/plans/style-system-refactor/m2-wi19-small-page-batch-skin-migration-plan.md`、`m2-wi20-medium-page-batch-skin-migration-plan.md`、`m2-wi21-sundial-replication-skin-migration-plan.md`、`m2-wi22-linear-deepseek-skin-migration-plan.md` + 审计快照 `docs/audits/style-system-refactor/wi19…wi22-*.md`（disposal (2) 逐条竞争裁决、truthful after-probe + 贪心反事实 solver、不重缩进、WI22 `:has()` interaction-only 面教训与 closure-fix hover 教训、§6 人类走查格式）；WI3 层契约（`docs/architecture/styling-system.md` § Cascade Layer Contract）；`docs/architecture/theme-compatibility.md` :250-251（`.pih-dialog` token 继承 + `.pih-root` 23 条 shared-token pin 登记）

## Current Baseline

- WI22 关闭于 commit `0d3cab7d8`；WI2 ratchet 实测/登记 **`341/18/31/1862/2561/0/0`**（unlayeredCssRules/unlayeredCssFiles/importantDeclarations/arbitraryUtilityTokens/literalColorTokens/duplicateGlobalTokenNames/duplicateGlobalTokenExtraDefinitions），live `collectStyleMetrics()` 精确相等。
- 残余台账 `scripts/baselines/style-system-residual-baseline.json` 共 **20 行 = 12 `page-skin-approved-waiver` + 8 `normative-approved`**；由 `scripts/__tests__/check-style-system-ratchet.test.ts`（`:525` `toHaveLength(20)`、`:537` 附近 `totals.files: 20`）对 live `byFile` 做完整集合相等。
- 本 WI 唯一目标行：`apps/playground/src/pih-replica/pih-replica.css` — **226 unlayered，1753 行，0 `!important`，无任何 `@layer` 块**。页面 root `.pih-root`；两个 `.pih-root` token 块（`:16-55` `--pih-*` namespace + `:58-103` shadcn/theme-token HSL 映射，M1-WI15 `.pih-dialog` 经 portal host 继承、WI15 登记 **23 条 shared-token pin** 进 `replica-remaining-contract-registry.ts` :141-145）随包裹进层，custom property 解析不变。
- **dark 钩子：零**（grep `data-mode`/`prefers-color-scheme` 全文件零命中——pih 是 light-only 复刻页，头部注释明示 "light theme — matches docs/经典主题/工作区.jpg"）。**本 WI 无 dark-gating sub-strategy**（WI22 的唯一 dark 面已收敛；theme-compatibility.md dark-trigger 契约无存量违例）。
- **`position: sticky`：零**（grep 零命中；全部定位为 relative/absolute）。**`:has()`/`::selection`：零**（grep 零命中——WI22 linear 的 selection-tint 教训面在本文件不存在对应物）。
- 竞争点清单（静态刻画，逐点 probe 裁决）：
  - ① **z-index 叠放面 7 处**：`:110` `.pih-traffic`（z1，titlebar 内）、`:175` `.pih-brand`（z1）、`:909` `.pih-search-panel`（z60，titlebar 下拉搜索浮层）、`:983` `.pih-dropdown-wrap`（z50）、`:1021` `.pih-dropdown-menu`（z50）、`:1077` `.pih-popover-menu`（z40）、`:1515` 浮层（z100）、`:1547`（z45）。schema `z-[` 任意值 utility grep **零命中**（`page-schemas/pih-workspace.json`）——预期无 utility z-index 竞争者（WI22 `.ln-bulk-bar` 同型：synthetic probe 证实即收敛）；但浮层元素常由 renderer 挂 portal（dropdown/popover 面），probe 须覆盖浮层实际挂载态。
  - ② **`@media (max-width: 960px)` 窄视口降级块（`:1705-1753`）——最高概率 keep-unlayered 裁决面**：`.pih-brand` `flex-direction: row`、`.pih-search` `width/min-width/flex/max-width`、`.pih-sidebar` `width: 165px; flex-shrink: 0`、`.pih-main` `min-width/overflow-x`、composer controls `flex-wrap/gap`、两处 `label.nop-field[data-testid=…]` `flex/width/min-width/max-width` 双类/属性特异性（0,2,0+）刻意压过单类 utility。**层序优先于特异性**：迁入 skin 层后 utilities 层（后层）单类 utility 反超——WI20 `.lp-hero`（`flex-row` 反超）、WI22 linear `:1242` 降级块（`w-60` 反超）两处 landing 同型先例，预期本块 flex/width 族 keep-unlayered（waiver-shrink 承载）。
  - ③ **`:hover` 交互面 ~40 条**（`.pih-rail-item`/`-icon-btn`/`-section-tab`/`-files-btn`/`-composer-btn`/`-model-pill`/`-ghost-btn`/`-status-btn`/`-traffic-dot`/`-search`/`-side-row`/`-dropdown-item`/`-popover-item`/`-file-row`/`-seg-item`/`-send-btn-small`/`-model-row`/`-caps-row`/`-project-row`(-child/-option)`/tabs-trigger`/ai-slot `:749/:785/:828-831/:1607`/bubble-actions 显隐 `:1688-1689`）。**WI22 双教训直接适用**：(a) hover 面对静态 probe 不可见，须真实 Chrome 指针 hover probe 逐面采样；(b) 迁移时 hover 规则**绝不可物理嵌套进相邻 unlayered 规则块**（CSS nesting 下永不匹配——WI22 closure-fix 缺陷）；`:1688-1689` bubble-actions hover 显隐是渲染器交互态联动面，静态/挂载态 probe 均须含 hover 触发。
  - ④ **ai-slot 覆盖族（`:749/:785/:828-831/:1607/:1688-1689`）**：`.pih-ai-chat [data-slot='ai-sender-submit']`、`.pih-ai-conversations [data-slot='ai-conversations-create']`、`[data-slot='ai-conversations-item']:hover`、`.pih-section-tabs [data-slot='tabs-trigger']:hover` 与 flux ai/renderer 组件库自身样式 + 同元素 schema utility 竞争（WI22 deepseek sidebar/tool/composer 族 utilities-winner 同型先例）——预期部分 keep-unlayered。
- **e2e 覆盖缺口（必须如实刻画）**：`grep -rl pih tests/e2e/` **零命中**——pih 无任何专属 e2e spec（无 `pih-*-visual`/`-interactions`）。cover 现状 = `apps/playground/src/complex-pages/__tests__/pih-workspace-schema-validation.test.ts`（compiler strict 校验 2 用例）+ `replica-remaining-contract`（23 pin）+ ratchet/台账测试。**`--visual compare` 对本文件无既有 spec 可跑**：verify 表 `visual-compare` 项以「真实 Chrome computed probe 全量矩阵（含 hover 交互态）+ 判据均为 `getComputedStyle`」替代裁决（adjudicated substitution，非豁免——诊断佐证截图仍按 §6 出走查材料）；不得为本 WI 新增 e2e spec（scope 纪律，e2e 清单变更走独立裁决）。**收据格式预声明**：`## Verification` 的 visual-compare 行收笔为 `pass visual-compare <probe-runId> exit=0 (adjudicated substitution, audit §4)`，以 probe runId 为 runId，不得在收口时临场发明其它形态。
- 文件拼入 playground Tailwind v4 编译输入；`packages/theme-tokens/src/layers.css` 单源层序 `properties < theme < base < components < skin < utilities`。unlayered→skin 翻转点只在与 utilities 或 unlayered vendor 样式竞争处；`container-type: inline-size`（`:68`）等容器查询属性随层不影响胜负。合计待迁移 = **226**；全迁纯算术期望 `unlayeredCssRules 341 → 115` 下界锚点（WI19 −270 vs −279、WI20 −329 vs −337、WI21 −245 vs −266、WI22 −271 vs −282：实测均因 keep-unlayered 高于算术），**live `collectStyleMetrics()` 实测为准**。pih 0 `!important` → `importantDeclarations 31` 预期不变（区间 31–35，若 ai-slot/dropdown 面裁出新 inline 竞争 live 为准）；`unlayeredCssFiles 18` 预期不变（媒体块/竞争族几乎必然保留 → 行收缩不删除）；duplicates/arbitrary/literal 预期不变。

## Goals

- pih 226 条 unlayered 规则迁入单一 `@layer skin` 块（`M2-WI22` 同型：单一 `M2-WI23` 头注 layer 块；选择器/声明值/顺序原样保留，**layer 块内不重缩进**——WI20 §5.3 先例）；visual/computed 等价或逐项批准。
- 两个 `.pih-root` token 块（`--pih-*` namespace + shadcn HSL 映射，含 23 条 registered shared-token pin）随包裹进层，文本不变；`replica-remaining-contract` 测试保持绿（pin 条目继续存在）。
- **keep-unlayered 裁决走 disposal (2)**：probe 出现 utilities/vendor 反超翻转时 (1) 先试 skin 层内特异性/作用域补偿（仅对 vs base/components 有效；**vs utilities 层不可用层内特异性翻越层序**——WI21 双类补偿先例在 utilities 竞争下失效的 landing 教训）；(2) 不可表达 → 该规则保留 unlayered 原位 + ledger 行收缩承载 + 文件内注释 `M2-WI23 adjudication: …, see audit §2` + 审计 §2 表（规则/竞争者/证据 runId），不得静默回退。**确定性类别收口规则（WI22 Goals 同一条，唯一规则，auditor 逐条核对）**：保留规则中凡反事实证实 winner 为 **unlayered vendor CSS / inline style** → 按 WI18 机制登记 **`normative-approved` branch (b)**（registry/行级 reason + 审计指针）；winner 为 **layered utilities**（预期面 = `:1705` 媒体块 + ai-slot 族）→ 台账 waiver 行收缩承载，无独立 branch (b) 行。
- 台账 pih 行按先例**收缩不删除**（保留竞争规则时；若实测清零则删行且 `toHaveLength(20)` 同步）；对账测试硬断言等义更新（`toHaveLength`/`totals.files`，实测为准）；WI2 ratchet 基线**一次** `--update-baselines --note` 收紧。
- 契约测试保持绿：`pih-workspace-schema-validation.test.ts`（包裹不触碰 schema/host，跑绿即可）、`replica-remaining-contract`（pih 23 pin 继续存在）、`replica-pilot-contract`（跑绿即可）、ratchet/台账对账测试。

## Non-Goals

- 不迁移其它任何行（styles-theme-utilities 已 WI18 清零，MOOT 已在 scope 更正记录）；不动 8 行 `normative-approved` 既有行与其余 waiver 行。
- 不做 `literalColorTokens`（2561）/`arbitraryUtilityTokens`（1862）收敛（WI24/WI25）；不改 token 架构（`--pih-*`/shadcn 映射原样，不新建全局 `:root`）。
- 不新增 e2e spec、不改 e2e 阈值、不迁移 schema、不新增 React 控件；不改 `check-style-system-ratchet.mjs` metric 定义。
- 不处理 WI26 终局事项（ratchet 阈值改写硬门禁 `unlayered=0 / 非规范认可 important=0`、waiver 类别退役——WI26 scope）；**但本 WI 后全部页面 waiver 行处理完毕**（剩余 waiver 行 = 各文件已裁决保留数），owner-doc 剩余页表述同步为零页待迁移。
- 不修既有红（16-red 名单 / replication-5 族 / linear-issues-fetch-failure 均与 pih 无关——pih 无 spec，红名单不涉及本文件）。

## Task Route

- Type: `implementation-only change`（CSS 分层 + 基线/契约测试/文档同步）
- Owner Docs: `docs/architecture/styling-system.md`（Guardrail Settlement 节 M2-WI23 段 + 剩余页面清单归零表述）、`docs/architecture/theme-compatibility.md`（§ Replica Page Skin Contract 剩余页表述收缩——页面 waiver 迁移全部完成）、`docs/architecture/renderer-markers-and-selectors.md`（waiver 文本同步句）、`scripts/baselines/style-system-residual-baseline.json`、`scripts/baselines/style-system-ratchet-baseline.json`
- Skill Selection Basis: `Skill: none`（迁移+probe 方法已由 WI13–WI22 审计先例固定）

## Infrastructure And Config Prereqs

- computed probe 需真实 Chrome（flux-test-server `launchBrowser` CDP headless）+ fresh dev server（先例端口 43xx/4175）；probe/临时脚本只写 `_tmp/wi23/`，不交付，关闭前删除（`_tmp/` 是 `.gitignore`d）。WI20 §3 stale-CSS dev-server 竞态先例：before run 被编译态污染须重录；WI22 §5.5 先例：naive CSSOM walk 会静默跳过 nested style rule，matched-rule 证据用显式 `selectorText` 检查。
- **hover probe 方法（WI22 closure-fix 教训）**：真实 Chrome CDP 指针 hover + 同 selector 链 synthetic mount 双通道（`wi22-fix-pre/post` 先例）；静态挂载态 probe 矩阵另对 `:1688-1689` bubble-actions 类联动面做 hover 前后 computed 采样。浮层面（z-index 组）probe 须覆盖实际 renderer 挂载（dropdown/popover portal）或 synthetic mount 注明证据类别。
- 回滚策略：纯 CSS 包裹 + 基线 JSON/测试/文档编辑；回滚 = 还原对应文件，无数据迁移。
- **并发工作树纪律（executor 必须遵守）**：`flux-guide/**`、`packages/flux-renderers-basic/src/definitions/logic.ts`、`.zcode/`、`packages/flux-test-server/.vitest/` 是并发会话内容，**禁止触碰**（含读取改写、格式化波及）；diff 审查时确认零波及。
- screenshots 永远不是 pass/fail 判据；probe/visual 仅作诊断与走查材料，判据一律 `getComputedStyle`/ratchet exit code。

## Phase 1 — before computed probe 矩阵与竞争点基线

Targets: `_tmp/wi23/`（probe 脚本 + runId 证据）
Skill: none

- [x] (Add) before computed probe（真实 Chrome，runId + sourceHash `git hash-object` 入审计快照）：pih-workspace 页全量元素枚举 computed 属性矩阵（WI20 ≈250 属性/元素全量枚举先例），wide（1440）+ narrow（`900`，落在 `:1705` `max-width: 960px` 档内）两视口；**hover 面逐点采样**（§竞争点 ③ 全部 ~40 条 hover 规则——真实指针 hover + synthetic mount 双通道）、`z-index` 组实际挂载态（dropdown/popover/search-panel 打开态）、ai-slot 面（sender-submit/conversations-create/tabs-trigger/bubble-actions hover 显隐）。
- [x] (Proof) before 双录稳定性检查（WI22 `before1/before2` 同 hash 先例）；probe JSON/日志落盘 `_tmp/wi23/`，runId 入审计。

Exit Criteria:

- [x] before 矩阵落盘（wide+narrow + hover 面 + z-index 挂载态），双录稳定，runId/sourceHash 记录在案

## Phase 2 — pih-replica.css 迁移与 competition 裁决（disposal 2 逐条反事实）

Targets: `apps/playground/src/pih-replica/pih-replica.css`
Skill: none

- [x] (Fix) 226 条 unlayered 规则整体移入单一 `@layer skin { … }` 块（`M2-WI23` 头注），选择器/值/顺序原样、**不重缩进**；两个 `.pih-root` token 块随包裹进层（custom property 解析不变；`.pih-dialog` portal 继承路径 M1-WI15 先例不受层影响，probe 复核）；`@media (max-width: 960px)` 段保留原条件随包裹（裁决保留的规则除外——先 truthful 全量迁层 probe，再对翻转规则做 keep-unlayered 提取）。
- [x] (Decision) **hover 规则迁移纪律（WI22 closure-fix 缺陷预防）**：每条 `:hover` 规则迁层后必须保持独立顶层规则（禁止嵌入任何 unlayered 或相邻规则块内形成 CSS nesting 永不匹配 descendant）；迁移后全文件 brace 平衡计数核对。
- [x] (Decision) utilities/renderer-competition 逐条裁决（WI19–WI22 disposal 顺序）：truthful layered after-probe 暴露翻转面（WI22 `wi22-after1` 方法）→ 贪心累积反事实 solver + ground-truth 全文件 probe 迭代（WI22 `wi22-solve`/`after9` 方法）→ (1) skin 层内补偿（仅 vs base/components 有效）；(2) 保留 unlayered 原位 + 按 Goals 确定性收口规则登记类别 + 文件内注释 + 审计 §2 表。每条裁决独立反事实证据（remove/relayer counterfactual，runId 入审计）；提取被拒候选（会窃取其它规则胜负）同样记录（WI22 `.ln-prio-bar` 先例）。
- [x] (Proof) after probe 逐属性对比 0 未批准差异（wide + narrow 两视口 + hover 面全量 + z-index 挂载态 + `:1688-1689` bubble-actions hover 显隐联动）；`_tmp/wi23/` 全部证据 runId 入审计 §2/§3。

Exit Criteria:

- [x] pih 单一 `@layer skin` 块（保留裁决规则除外）、after probe 0 未批准差异（含 hover/z-index/联动面）、竞争裁决有记录（即使结论为"无竞争点"）、brace 平衡核对通过
- [x] No owner-doc update required（Phase 3 统一文档同步）

## Phase 3 — 台账收缩、ratchet 收紧、对账测试、owner-doc 同步、审计快照与验证收口

Targets: `scripts/baselines/style-system-residual-baseline.json`、`scripts/baselines/style-system-ratchet-baseline.json`、`scripts/__tests__/check-style-system-ratchet.test.ts`、`docs/architecture/styling-system.md`、`docs/architecture/theme-compatibility.md`、`docs/architecture/renderer-markers-and-selectors.md`、`docs/audits/style-system-refactor/wi23-pih-skin-migration.md`（新审计快照）、`docs/logs/2026/12-20.md`
Skill: none

- [x] (Fix) residual baseline 收缩 pih 行（**收缩不删除**，除非实测清零）：`226` → 保留裁决规则数（预期以 `:1705` 媒体块 + ai-slot 族为主；live 为准）。`_header` description/lastUpdated 同步（M2-WI23 终态文案；**本 WI 后页面 waiver 迁移全部完成**——剩余 waiver 行均为已裁决保留数，statement 同步）；totals 以 live `collectStyleMetrics()` 实测重算。**期望值（关闭时实测为准）**：`unlayeredCssRules 341 → 115 下界锚点 + kept`；`importantDeclarations 31` 预期不变；`files 18` 不变（若 pih 清零删除行则 files 随 live）；duplicates/arbitrary/literal 不变。
- [x] (Fix) `check-style-system-ratchet.test.ts` 硬断言等义更新：`toHaveLength(20)` → 实测行数、`totals.files: 20` → 实测（`:525`/:537 附近；注释同步为 WI23 终态文案）；负例 fixtures 保持有效。
- [x] (Fix) WI2 ratchet 基线一次 `node scripts/check-style-system-ratchet.mjs --update-baselines --note`（UTC 日期 + 实测 `341/18/31/…` → 实测新值 + M2-WI23 理由），保留 `reRegistrationNotes` 既有审计指针；**只收紧一次**。
- [x] (Fix) owner docs 同步：`styling-system.md` Guardrail Settlement 增 M2-WI23 段 + "剩余全 unlayered 页面" 表述**归零**（页面 waiver 迁移全部完成，WI24/WI25 token 指标与 WI26 终局验收接力；WI26 硬门禁改写要点 "unlayered=0 / 非规范认可 important=0" 在收口日志中作为接力提示）；`theme-compatibility.md` § Replica Page Skin Contract 剩余页表述收缩归零 + pih 分层 bullet（23 pin 随层完好）；`renderer-markers-and-selectors.md` waiver 文本同步句——三处单源一致。
- [x] (Add) 审计快照 `docs/audits/style-system-refactor/wi23-pih-skin-migration.md`：逐策略、probe 矩阵（页×视口×hover 面×z-index 挂载态；runId/sourceHash）、竞争裁决表（§2，规则/竞争者/类别/证据）、keep-unlayered 反事实记录（§3）、`visual-compare` 替代裁决声明（§4：pih 无 e2e spec，computed probe + hover probe 为判据，**截图永不判据**）、与 plan 期望值 deviation（§5）、人类走查材料（§6，WI21/WI22 格式）。
- [x] (Proof) **人类验收走查输入（roadmap M2 裁剪决定 4）**：pih wide/narrow + hover 交互态 + dropdown/popover 浮层打开态真实渲染走查（截图 + 对比小结，`_tmp/wi23/` 产物）closure 前整理交 coordinator 转人类；截图仅为过程材料，非判据。
- [x] (Proof) 全量验证：`pnpm typecheck`、`pnpm build`、`pnpm lint`、`pnpm test:scripts`、受影响测试（`pih-workspace-schema-validation`、`replica-remaining-contract`、`replica-pilot-contract`、ratchet 对账；playground 相关单测）、`pnpm check`（零新增红）；`node tools/plan-status.mjs --check` 干净；`node scripts/check-style-system-ratchet.mjs` 输出与收紧后基线精确相等；`_tmp/wi23/` 删除。
- [x] (Proof) record-note 评估：是否需要 `docs/bugs/`/`docs/lessons/` 条目（预期无——WI22 已记录 hover-nesting 与 interaction-only 两教训；若 probe 出现新层序/竞争语义按 lessons 流程记录），结论记入 closure 日志条目；`docs/logs/2026/12-20.md` M2-WI23 聚合条目。

Exit Criteria:

- [x] 两 baseline + 对账测试 + ratchet 门禁一致且全绿；台账行收缩终态与 live 一致
- [x] owner docs 三处一致（剩余页归零表述）；审计快照、日志、走查材料落盘；`_tmp/wi23/` 已删；工作树零波及并发会话文件

## Test Strategy

- Tier: **Should have tests**（CSS 分层等价迁移，行为判据以既有护栏与全量 computed/hover probe 为主；本 WI 改台账结构故必须同步更新对账测试）。
- Surfaces: (1) `scripts/__tests__/check-style-system-ratchet.test.ts` 残余台账对账 + WI2 ratchet live 树用例；`pih-workspace-schema-validation.test.ts`、`replica-remaining-contract`（pih 23 pin 继续存在）、`replica-pilot-contract`；`pnpm test:scripts` + playground 单测。(2) 真实 Chrome computed probe 矩阵：pih wide+narrow 两视口 + ~40 条 hover 面（真实指针 hover + synthetic mount 双通道）+ z-index 浮层挂载态 + bubble-actions hover 联动；保留裁决规则的 relayer/remove 反事实（Phase 2）。(3) `--visual compare`：**替代裁决（§ Current Baseline e2e 缺口刻画）**——pih 无任何 e2e spec 可跑，判据由 (2) computed/hover probe 承担；不为本 WI 新增 spec。截图永远不是判据，仅作视觉复核与人类走查材料。

## Closure Process

- (Decision) 执行分工：本计划由**独立 executor subagent**执行（读计划 + owner docs，不携带起草对话）；关闭由**独立 closure auditor subagent**（≠ executor、≠ drafter）按 Fresh Context 三件套（计划 + diff 摘要 + 验证输出）审计并写 `## Closure` accepted receipt；coordinator 在 audit 通过后 tick roadmap WI23 复选框（唯一 roadmap 写入）并核对 roadmap M2 头部"最后更新"行。dispatch/receipt 行按 `docs/age-guides/plan-authoring-and-execution.md` receipt 语法落盘，`plan-status --check` 干净后才算收口。
- (Decision) **人类验收门（roadmap M2 裁剪决定 4）**：Phase 3 走查材料（pih wide/narrow + hover/浮层交互对比）作为 WI23 关闭前过程性人类验收输入，由 coordinator 转交人类；closure auditor 在 receipt 中记录该输入已提交（人类批准不阻塞 auditor 启动，roadmap tick 在收到确认后执行）。
- (Decision) Closure note（coordinator 执行）：(a) **roadmap WI23 行 scope 文本对齐**：删除 "`styles-theme-utilities` 若 WI19 未清部分" 段（WI18 已清零，台账 0 规则 normative-approved (b) 实证）——不改边界，仅文字收口；(b) WI24 行 `literalColorTokens 2561`、WI25 行 `arbitraryUtilityTokens 1862` 基数若与本 WI 关闭时实测漂移，coordinator 对齐 scope 数字（不改边界）；(c) M2 头部 "剩余 unlayered 页面 pih/styles-theme-utilities" 表述同步为归零终态；(d) WI22 报告的 `linear-issues-fetch-failure` 注册漂移候选在 WI23 tick 时一并处置（非本 WI 范围）。

## Draft Review Record

- dispatch review #review-20261220-m2-wi23-pih-skin-migration-plan-1-a8d3f2b6 to wi23-reviewer
- 2026-12-20：iteration 1，共识 pass #review-20261220-m2-wi23-pih-skin-migration-plan-1-a8d3f2b6
  附注（已采纳）：visual-compare 收据格式预声明（probe runId + adjudicated substitution 标注）；schema 路径缩写为表面修饰。

## Execution

- Executor: wi23-executor
- Dispatch: independent executor subagent (plan + owner docs, no drafting context), 2026-12-20.
- Phase 1 done: before computed probe matrix (real Chrome, flux-test-server CDP, fresh dev server :4310; nine interaction states × wide 1440 + narrow 900; real-pointer hover faces + synthetic floater/modal/project mounts; dual recording `wi23-before1`/`wi23-before2` DIFF-CLEAN both viewports; sourceHash pre `78be88670896433dd433c94f98552b675bfd14b7`).
- Phase 2 done: single `@layer skin` block (no body re-indentation, brace balance 0, all 41 `:hover` selector lines standalone top-level); truthful fully-layered probe `wi23-after1` exposed the competition faces; per-rule relayer counterfactual adjudication (`wi23-contested`, `wi23-keepset`, `wi23-shrink`, `wi23-shrink-narrow`) landed **21 keeps** (all layered-utilities winners → waiver-shrink only, no branch (b)); ground-truth `wi23-after3`/`wi23-after-fin` = 0 diffs both viewports; post sourceHash `dddfd3f16f1919f69a26d768e25b7275e73e2cb4`.
- Phase 3 done: residual ledger pih row shrink 226 → 21 (20 rows unchanged, totals synced to live 136/18/31); reconciliation test comment synced (length 20 / files 20 unchanged, live-equal); WI2 ratchet tightened once `--update-baselines --note` `341/18/31/1862/2561/0/0` → `136/18/31/1862/2561/0/0` (exact arithmetic lower bound); owner docs synced (styling-system Guardrail Settlement M2-WI23 section + remaining-pages-zero statement, theme-compatibility M2-WI23 bullet + page-waiver-complete statement, renderer-markers waiver sentence); audit snapshot `docs/audits/style-system-refactor/wi23-pih-skin-migration.md` (§2 adjudication table, §3 counterfactuals, §4 adjudicated-substitution declaration, §5 five deviations, §6 walkthrough material); dev log `docs/logs/2026/12-20.md` M2-WI23 entry; `_tmp/wi23/` deleted at closure.
- Deviations: see audit snapshot §5 (kept count 21 live-governed; dead-class faces synthetic-evidence-only; project-picker dialog real-click does not mount — synthetic channel; 4 pre-existing `deepseek-harness-console-css` reds at HEAD unrelated to and untouched by this WI, registry-drift candidate; probe shorthand-longhand method correction). Verification receipt grammar note: the plan's pre-declared visual-compare parenthetical `(adjudicated substitution, audit §4)` cannot ride on the strict `- pass` line (plan-status grammar rejects trailing prose) and is carried as the adjacent `- note visual-compare` line; the pass line's runId is the probe runId as pre-declared.
- Working tree discipline: zero touches to `flux-guide/**`, `packages/flux-renderers-basic/src/definitions/logic.ts`, `.zcode/`, `packages/flux-test-server/.vitest/`; nothing staged or committed; roadmap WI23 left unticked (coordinator-only write); `## Closure` untouched.

## Verification

- pass plan-status wi23-planstatus-1 exit=0 payload=0fd1f91bdcc769b77b834859fffee0052c3a00c4d4939ccc91a8b74ede7adba4
- pass typecheck wi23-typecheck-1 exit=0 payload=0fd1f91bdcc769b77b834859fffee0052c3a00c4d4939ccc91a8b74ede7adba4
- pass build wi23-build-1 exit=0 payload=0fd1f91bdcc769b77b834859fffee0052c3a00c4d4939ccc91a8b74ede7adba4
- pass lint wi23-lint-1 exit=0 payload=0fd1f91bdcc769b77b834859fffee0052c3a00c4d4939ccc91a8b74ede7adba4
- pass test-scripts wi23-testscripts-1 exit=0 payload=0fd1f91bdcc769b77b834859fffee0052c3a00c4d4939ccc91a8b74ede7adba4
- pass affected-tests wi23-playground-1 exit=0 payload=0fd1f91bdcc769b77b834859fffee0052c3a00c4d4939ccc91a8b74ede7adba4
- pass style-ratchet wi23-ratchet-1 exit=0 payload=0fd1f91bdcc769b77b834859fffee0052c3a00c4d4939ccc91a8b74ede7adba4
- pass visual-compare wi23-after-fin exit=0 payload=0fd1f91bdcc769b77b834859fffee0052c3a00c4d4939ccc91a8b74ede7adba4
- pass check wi23-check-1 exit=0 payload=0fd1f91bdcc769b77b834859fffee0052c3a00c4d4939ccc91a8b74ede7adba4
- payload 0fd1f91bdcc769b77b834859fffee0052c3a00c4d4939ccc91a8b74ede7adba4 base=0d3cab7d81516e42781c6e39cdd4acca0265b3d6 paths=["apps/playground/src/pih-replica/pih-replica.css","docs/architecture/renderer-markers-and-selectors.md","docs/architecture/styling-system.md","docs/architecture/theme-compatibility.md","docs/audits/style-system-refactor/wi23-pih-skin-migration.md","docs/logs/2026/12-20.md","docs/plans/style-system-refactor/m2-wi23-pih-skin-migration-plan.md","docs/roadmaps/style-system-refactor-roadmap.md","scripts/__tests__/check-style-system-ratchet.test.ts","scripts/baselines/style-system-ratchet-baseline.json","scripts/baselines/style-system-residual-baseline.json"]
- note test-scripts: 378 passed / 2 skipped; ratchet reconciliation 29/29
- note affected-tests: pih-workspace-schema-validation 2/2, replica-remaining-contract 12/12 (23 pih pins intact), replica-pilot-contract 21/21; 4 pre-existing deepseek-harness-console-css reds at HEAD are unrelated and untouched (audit §5.4)
- note style-ratchet: live exact-equal to the tightened baseline 136/18/31/1862/2561/0/0 (one `--update-baselines --note` tighten)
- note visual-compare: pih has no e2e spec — the criterion is the real-Chrome computed probe full matrix (nine states × wide 1440 + narrow 900) + real-pointer hover faces + synthetic floater/modal mounts, 0 unapproved diffs; runId = probe run `wi23-after-fin` (adjudicated substitution, audit §4; screenshots never proof)
- note check: zero new red beyond the registered pre-existing list

## Closure

- dispatch audit #audit-wi23-closure-20261220-dddfd3f1 to wi23-auditor
- accepted #audit-wi23-closure-20261220-dddfd3f1 ownership=whole-files payload=0fd1f91bdcc769b77b834859fffee0052c3a00c4d4939ccc91a8b74ede7adba4: Independent closure audit (fresh context: plan + live diff + self-run verification) PASS. pih-replica.css: single `@layer skin` block with a verbatim body (multiset compare old-vs-layer-body: 0 added/changed lines; only the kept rules' lines removed and re-homed), brace-balanced, no re-indentation, 0 `!important`; exactly 21 rules kept top-level unlayered matching audit §2 (media `.pih-brand` degradation rule keeps its `@media (max-width: 960px)` shell; ai-conversations family; bubble-actions `display:none` pair; composer `label.nop-field` media rules released back into the layer), all layered-utilities winners → zero `normative-approved` branch (b). Self-run proofs: ratchet exit 0 exact-equal `136/18/31/1862/2561/0/0` (= arithmetic lower bound 341−226+21); `pnpm test:scripts` 378 passed / 2 skipped; pih-workspace-schema 2/2, replica-remaining-contract 12/12, replica-pilot-contract 21/21; ledger pih row 21 with live-equal reconciliation (literals 20/20 unchanged, comment synced); `plan-status --check` exit 0 receipt PASS with only the closure-acceptance gate open; `_tmp/wi23` absent; nothing staged/committed; roadmap WI23 unticked; concurrent-session files unattributed/unclaimed. Adjudication on the coordinator item: the 4 `deepseek-harness-console-css.test.ts` failures at HEAD are real and unregistered, but pre-existing test debt owned by the deepseek line — all four are stale regex assertions against post-WI22 `deepseek-replica.css` formatting, and that file is byte-identical (`df79a63b`) to its last touch by WI22 commit `f98731119`, untouched by WI23. Coordinator registration on the red list (or an explicit note assigning the stale-regex debt to the deepseek line) is justified and should happen at tick time; it is not a WI23 defect. visual-compare receipt verified against the pre-declared grammar: `- pass visual-compare wi23-after-fin exit=0` with the adjacent `- note visual-compare` line carrying the adjudicated-substitution marker, as declared in the Execution section.
