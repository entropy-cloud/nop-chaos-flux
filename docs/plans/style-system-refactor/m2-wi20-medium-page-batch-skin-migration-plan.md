---
status: active
mission: style-system-refactor
work-item: M2-WI20
verify:
  [plan-status, typecheck, build, lint, test-scripts, affected-tests, style-ratchet, visual-compare]
---

# M2-WI20 中型页面批次 skin 迁移（notion / landing / airtable）

> Source: `docs/roadmaps/style-system-refactor-roadmap.md` M2-WI20（M2 裁剪签字 2026-12-19 人类批准：page-skin 永久例外全部撤销、waiver 默认拒绝）
> Related: WI19 方法先例 `docs/plans/style-system-refactor/m2-wi19-small-page-batch-skin-migration-plan.md` + 审计快照 `docs/audits/style-system-refactor/wi19-small-page-batch-skin-migration.md`（含 disposal (2) 逐条竞争裁决先例）；WI3 层契约（`docs/architecture/styling-system.md` § Cascade Layer Contract）；WI14/WI15 page-skin 契约（`docs/architecture/theme-compatibility.md` § Replica Page Skin Contract）；WI18/WI19 残余台账结算

## Current Baseline

- WI19 关闭于 commit `8d7ea2656`（verify frontmatter 修复 `4daaf5298`）；WI2 ratchet 实测/登记 `1186/18/34/1862/2561/0/0`（unlayeredCssRules/unlayeredCssFiles/importantDeclarations/arbitraryUtilityTokens/literalColorTokens/duplicateGlobalTokenNames/duplicateGlobalTokenExtraDefinitions）。
- 残余台账 `scripts/baselines/style-system-residual-baseline.json` 共 **20 行 = 12 `page-skin-approved-waiver` + 8 `normative-approved`**；由 `scripts/__tests__/check-style-system-ratchet.test.ts`（约 :523 `toHaveLength(20)`、:532 `files: 20`）对 live `collectStyleMetrics().byFile` 做完整集合相等。
- 本 WI 的 3 个目标行（全部 `page-skin-approved-waiver`，零 `!important`，当前均为整文件 unlayered 规则，无任何 `@layer` 块）：
  - `apps/playground/src/notion-replica/notion-replica.css` — 98（`.nt-root` 页 scope，30 个 `--nt-c-*` + arm6 light-isolation 16 个共享 base token pin + `color-scheme: light`，:57 附近）
  - `apps/playground/src/landing-replica/landing-replica.css` — 120（`.lp-*` 前缀，12 个 `--lp-*` page-scope token；含 `@media (max-width: 900px)` 降级段 :720）
  - `apps/playground/src/airtable-replica/airtable-replica.css` — 119（`.at-root` 页 scope，`--at-c-*` + arm6 light-isolation 16 个共享 base token pin；含 `@media (max-width: 899px)` 降级段 :840）
- 三文件均由 `apps/playground/src/styles.css` 的 `@import` 拼入同一 Tailwind v4 编译输入；`packages/theme-tokens/src/layers.css` 单源层序 `properties < theme < base < components < skin < utilities`。**skin 层低于 utilities**：今天 unlayered 页面规则胜过一切 layer（含 schema/utility 类与 unlayered vendor CSS 例外）；迁入 `@layer skin` 后 utilities 反超——每个页面必须 probe 的行为翻转点（WI19 §2 先例）。
- 合计待迁移 unlayered 规则 = 98+120+119 = 337；算术期望 `unlayeredCssRules 1186 → 849 / files 18 → 15 / importantDeclarations 34 不变`（337 为逐文件台账原值，无漂移源；**仍以关闭时 live `collectStyleMetrics()` 实测为准**，WI19 先例：逐条竞争裁决保留会使行收缩而非删除、计数高于纯算术期望，处置见 Phase 1 disposal）。

## Goals

- 3 个 waiver 行对应文件全部迁入 `@layer skin`（每文件单一 `M2-WI20` 头注 layer 块；选择器/声明值/顺序原样保留），visual comparison 等价或逐项批准。
- 逐文件解决 page-scope token 与 utilities 竞争问题：三文件 token 均已是 page scope（`.nt-root`/`.lp-root`/`.at-root`，无裸 `:root`），仅包裹即可，custom property 不受层影响；若 probe 暴露非 token 真属性竞争点按 disposal 处置。
- 台账删除上述 3 行（20 → 17 行 = 9 waiver + 8 normative；若出现 WI19 式逐条裁决保留则行收缩、期望值以 live 实测为准）；对账测试两处硬断言等义更新（`toHaveLength(17)`、`files: 17`）；WI2 ratchet 基线一次 `--update-baselines --note` 收紧。
- 每页 utilities-competition probe：采样页面内 schema `className` utility 与 skin 规则同属性的竞争点，before/after computed 相等；存在翻转点的规则按 WI19 disposal 顺序逐条裁决并登记（ledger 行 + 文件注释 + 审计 §2）。
- 满足 roadmap M2 裁剪决定第 4 条：WI20 关闭前完成一次真实渲染走查（截图 + 交互态对比）作为过程性人类验收输入（见 Phase 4 / Closure Process），不得推迟到 WI26。

## Non-Goals

- 不迁移 WI21（sundial 121 / `complex-pages/shared/replication.css` 145+7imp）、WI22（linear 154 / deepseek 168）、WI23（pih 226 + `styles-theme-utilities`）行——本 WI 只处理自己 3 行。
- 不动 8 行 `normative-approved` 与未迁移的 9 行 waiver；不把任何行从 ratchet 计数剔除（WI26 scope）。
- 不做 `literalColorTokens`/`arbitraryUtilityTokens` 收敛（WI24/WI25）；不改 token 架构（`--nt-*`/`--lp-*`/`--at-*` 原样）。
- 不改 `check-style-system-ratchet.mjs` metric 定义与扫描范围；不重基线 PNG（预期纯等价迁移；回归须修复后重验，零已批准差异之外的重基线需独立人类批准）。
- 不修 `notion-replica-interactions` 的既有红（见 Test Strategy；schema/compiler 严格性问题非 CSS scope）；不改 e2e 阈值、不新增 React 控件、不迁移 schema。

## Task Route

- Type: `implementation-only change`（CSS 分层 + 基线/契约测试/文档同步）
- Owner Docs: `docs/architecture/styling-system.md`（Guardrail Settlement 节 waiver 行数/剩余页面清单）、`docs/architecture/theme-compatibility.md`（§ Replica Page Skin Contract 剩余页表述）、`docs/architecture/renderer-markers-and-selectors.md`（waiver 文本同步句）、`scripts/baselines/style-system-residual-baseline.json`、`scripts/baselines/style-system-ratchet-baseline.json`
- Skill Selection Basis: `Skill: none`（迁移+probe 方法已由 WI13/WI14/WI15/WI18/WI19 审计先例固定）

## Infrastructure And Config Prereqs

- computed probe 需真实 Chrome（flux-test-server `launchBrowser` CDP headless）+ fresh dev server（先例端口 43xx，canonical 4175）；probe/临时脚本只写 `_tmp/wi20/`，不交付，关闭前删除（`_tmp/` 是 `.gitignore`d）。
- visual compare 命令（诊断指南先例，dist 过期先 `pnpm --filter @nop-chaos/flux-test-server build`）：
  `node packages/flux-test-server/dist/cli.js run --spec <spec> --timeout 180000 --visual compare`
- 回滚策略：纯 CSS 包裹 + 基线 JSON/测试/文档编辑；回滚 = 还原对应文件，无数据迁移。
- **并发工作树纪律（executor 必须遵守）**：`flux-guide/**`、`packages/flux-renderers-basic/src/definitions/logic.ts`、`.zcode/`、`packages/flux-test-server/.vitest/` 是并发会话内容，**禁止触碰**（含读取改写、格式化波及）；diff 审查时确认零波及。
- screenshots 永远不是 pass/fail 判据；probe/visual 仅作诊断与走查材料，判据一律 `getComputedStyle`/`--visual compare` exit code。

## Phase 1 — notion 迁移与 utilities/renderer-competition 裁决

Targets: `apps/playground/src/notion-replica/notion-replica.css`
Skill: none

- [x] (Add) before computed probe（真实 Chrome，runId + sourceHash 入审计快照）：对 `.nt-root` 页 scope 抽样关键节点（view tab bar、table/board/gallery/calendar/list 五视图行与 cell、view-settings panel、record peek、property header）`getComputedStyle` 属性矩阵（~55 属性/元素），必须覆盖 utilities 竞争点——页面 schema `className` 携带 Tailwind utility 且与 skin 规则同属性同元素的位置（notion 页 schema 大量使用 utility 双轨排版，竞争面高于 WI19 各页）。probe 矩阵含 `html[data-mode='dark']` 档：notion 是 light-only 页面，`.nt-root` 的 light-isolation pin（16 个共享 base token + `color-scheme: light`）必须保持全局 dark 下仍是浅色（WI18 light-isolation 裁决不因分层回归）。
- [x] (Fix) `notion-replica.css`：98 条 unlayered 规则整体移入单一 `@layer skin { ... }` 块（`M2-WI20` 头注），选择器/值/顺序原样；`.nt-root` token pin 块（custom property + `color-scheme`）随包裹进入 skin 层——custom property 层不变；`color-scheme: light` 是真属性，probe 须采样确认无竞争翻转（该页无同元素 utility 竞争 `color-scheme` 的已知点，预期 0 diff）。
- [x] (Decision) utilities/renderer-competition 逐条裁决（WI19 disposal 顺序）：probe 出现 utilities 反超值翻转时，(1) 选择器特异性/作用域补偿（不重建结构）；(2) 不可表达 → 该规则**转回竞争点专项裁决**：保留 unlayered 位置（移出 layer 块）、写入 ledger 行（unlayeredCssRules 收缩值）+ 文件内注释 + 审计 §2 表（规则 / 竞争对手 / 证据），不得静默回退。notion 重点采样面：nop-table 渲染器 utility（`.text-*`/`h-*`/`border-*`）、calendar 视图 cell density（WI19 cal 页 44px→64px 同型风险）。
- [x] (Proof) after probe 逐属性对比 0 未批准差异（light + dark 两档）；`notion-replica-visual.flux-spec.ts` `--visual compare` 绿零 tag 变化；`notion-replica-interactions.flux-spec.ts` 为**已登记 2026-12-19 16-red 既有红**（`docs/logs/2026/12-19.md`）——要求：失败签名与本 WI 前逐字一致（schema error / 既有超时签名），CSS 状态不改变任何 assertion 至失败点为止的行为，记录对比证据；`node scripts/check-style-system-ratchet.mjs --json` 显示 unlayered 相应下降。

Exit Criteria:

- [x] notion 单一 `@layer skin` 块（保留裁决规则除外）、probe 0 未批准差异（含 dark 档 light-isolation 保持）、visual compare 绿、竞争裁决有记录（即使结论为"无竞争点"）
- [x] No owner-doc update required（Phase 4 统一文档同步）

## Phase 2 — landing 迁移

Targets: `apps/playground/src/landing-replica/landing-replica.css`
Skill: none

- [x] (Add) before computed probe（同 Phase 1 方法）：`.lp-*` 前缀页面（hero / docs shell / portal tile grid / stats / footer），无 `data-mode`/`prefers-color-scheme` 钩子——probe 单 light 档；额外采样 `@media (max-width: 900px)` 降级段命中点（窄视口 probe 或对降级规则逐条静态核对 + 窄视口 spot 采样），media query 内规则随包裹进入 skin 层后 media 条件不变、层序语义同主块。
- [x] (Fix) `landing-replica.css`：120 条迁入单一 `@layer skin` 块（`M2-WI20` 头注）；`.lp-root` 12 个 page-scope token 原位；`@media` 段整体随迁（保留其 media 条件包裹）。
- [x] (Proof) after probe 0 未批准差异；landing 视觉面走 `landing-bisheng-replica.flux-spec.ts`（该 spec 覆盖 landing route，先例 WI19 同法）`--visual compare` 绿零 tag 变化；ratchet `--json` 相应下降（landing 侧）。

Exit Criteria:

- [x] landing 分层完成、probe/visual 绿、窄视口降级行为不变
- [x] No owner-doc update required

## Phase 3 — airtable 迁移与裁决

Targets: `apps/playground/src/airtable-replica/airtable-replica.css`
Skill: none

- [x] (Add) before computed probe（同 Phase 1 方法）：`.at-root` 页 scope 抽样（toolbar、view bar、高密度 grid 行/cell、summary bar、field menu、hide-fields panel、record modal），必须覆盖 utilities 竞争点（row-height density ladder 32/48/80/160px 与 cell `h-*`/`py-*` utility 同型风险）与 `@media (max-width: 899px)` 降级段命中点；dark 档必采（light-isolation 16 pin + light-only 页面语义，同 notion 要求）。
- [x] (Fix) `airtable-replica.css`：119 条迁入单一 `@layer skin` 块（`M2-WI20` 头注）；`.at-root` token pin 原位；`@media` 降级段整体随迁；competition 裁决同 Phase 1 disposal（重点：nop-table 行/cell utility、summary bar sticky 定位属性）。
- [x] (Proof) after probe 0 未批准差异（含 dark 档）；`airtable-replica-visual.flux-spec.ts` 与 `airtable-replica-interactions.flux-spec.ts` `--visual compare` 绿零变化（两 spec 均不在既有红名单）；ratchet `--json` 相应下降。

Exit Criteria:

- [x] airtable 分层完成、probe/visual 绿（含 dark 档与窄视口降级）、裁决有记录
- [x] No owner-doc update required

## Phase 4 — 台账收缩、ratchet 收紧、人类验收走查、对账测试与验证收口

Targets: `scripts/baselines/style-system-residual-baseline.json`、`scripts/baselines/style-system-ratchet-baseline.json`、`scripts/__tests__/check-style-system-ratchet.test.ts`、`docs/architecture/styling-system.md`、`docs/architecture/theme-compatibility.md`、`docs/architecture/renderer-markers-and-selectors.md`、`docs/audits/style-system-refactor/`（wi20-medium-page-batch-skin-migration.md 新审计快照）、`docs/logs/2026/12-20.md`
Skill: none

- [x] (Fix) residual baseline 删除 3 行（notion/landing/airtable），终态 **17 行 = 9 waiver + 8 normative**（若 Phase 1–3 产生裁决保留则对应行收缩登记而非删除，实测为准）；`_header` description/lastUpdated/scope 同步（scope 文案 20→17、12 waiver→9 waiver、`1186/18/34/…` 门禁数同步实测值）；totals 以 live `collectStyleMetrics()` 实测重算。**期望值（关闭时实测为准）**：`unlayeredCssRules 1186 → 849`（台账算术 −337）、`files 18 → 15`、`importantDeclarations 34 不变`、`arbitraryUtilityTokens 1862 不变`、`literalColorTokens 2561 不变`、duplicates 0/0。
- [x] (Fix) `check-style-system-ratchet.test.ts` 硬断言等义更新：`toHaveLength(20)` → `toHaveLength(17)`、`totals.files: 20` → `files: 17`（约 :523/:532，WI19 终态注释同步为 WI20 终态文案）；负例 fixtures 保持有效。
- [x] (Fix) WI2 ratchet 基线一次 `node scripts/check-style-system-ratchet.mjs --update-baselines --note`（UTC 日期 + 实测 `1186/18/34/…` → 实测新值 + M2-WI20 理由），保留 `reRegistrationNotes` 既有审计指针；**只收紧一次**。
- [x] (Fix) owner docs 同步：`styling-system.md` Guardrail Settlement 节 waiver 行数/剩余页面清单（12→9，剩余 pih/deepseek/linear/replication/sundial 归 WI21–WI23）、Cascade Layer Contract 页面 skin 句；`theme-compatibility.md` § Replica Page Skin Contract 剩余页表述收缩；`renderer-markers-and-selectors.md` waiver 文本同步句——三处单源一致。
- [x] (Add) 审计快照 `docs/audits/style-system-refactor/wi20-medium-page-batch-skin-migration.md`：逐文件策略、utilities/renderer-competition 裁决表（规则/竞争者/证据，含"无竞争点"结论页）、probe runId/hash、dark 档 light-isolation 证据、最终 metrics、与 plan 期望值的 deviation 记录。
- [x] (Proof) **人类验收走查输入（roadmap M2 裁剪决定 4）**：三页真实渲染走查（截图 + 交互态对比，`_tmp/wi20/` 产物）在 closure 前整理为走查材料，交 coordinator 转人类验收输入；截图仅为过程材料，非判据。
- [x] (Proof) 全量验证：`pnpm typecheck`、`pnpm build`、`pnpm lint`、`pnpm test:scripts`、受影响 app/包测试、`pnpm check`（零新增红）；`node tools/plan-status.mjs --check` 干净；`node scripts/check-style-system-ratchet.mjs` 输出与收紧后基线精确相等；`_tmp/wi20/` 删除。
- [x] (Proof) record-note 评估：是否需要 `docs/bugs/` / `docs/lessons/` 条目（预期无——方法先例已覆盖），结论记入 closure 日志条目；`docs/logs/2026/12-20.md` M2-WI20 聚合条目（决策、裁决清单、验证计数、走查输入指针）。

Exit Criteria:

- [x] 两 baseline + 对账测试 + ratchet 门禁一致且全绿；台账 17 行（或实测收缩终态）
- [x] owner docs 三处一致；审计快照、日志、走查材料落盘；`_tmp/wi20/` 已删；工作树零波及并发会话文件

## Test Strategy

- Tier: **Should have tests**（CSS 分层等价迁移，行为判据以既有护栏与 visual 基线为主；本 WI 改台账结构故必须同步更新对账测试断言）。
- Surfaces: (1) `scripts/__tests__/check-style-system-ratchet.test.ts` 残余台账对账 + WI2 ratchet live 树用例；`pnpm test:scripts`；`replica-remaining-contract`/`replica-pilot-contract` 契约测试保持绿（registry may only shrink）。(2) 真实 Chrome computed probe 矩阵（每页 before/after，utilities 竞争点显式采样；notion/airtable 含 `html[data-mode='dark']` 档 + light-isolation 验证；landing 含 `@media (max-width: 900px)` 降级采样）。(3) `--visual compare`：`notion-replica-visual`、`landing-bisheng-replica`（landing）、`airtable-replica-visual`、`airtable-replica-interactions`；`notion-replica-interactions` 为已登记 2026-12-19 16-red 既有红——同签名比对而非要求转绿（详见 Test Strategy 既有红登记）；diff = 未批准回归，除非逐项批准记录在案。截图永远不是判据，仅作视觉复核与人类走查材料。

## Closure Process

- (Decision) 执行分工：本计划由**独立 executor subagent**执行（读计划 + owner docs，不携带起草对话）；关闭由**独立 closure auditor subagent**（≠ executor、≠ drafter）按 Fresh Context 三件套（计划 + diff 摘要 + 验证输出）审计并写 `## Closure` accepted receipt；coordinator 在 audit 通过后 tick roadmap WI20 复选框（唯一 roadmap 写入）并核对 roadmap M2 头部"最后更新"行。dispatch/receipt 行按 `docs/age-guides/plan-authoring-and-execution.md` receipt 语法落盘，`plan-status --check` 干净后才算收口。
- (Decision) **人类验收门（roadmap M2 裁剪决定 4）**：Phase 4 的真实渲染走查材料（截图 + 交互态对比）作为 WI20 关闭前的过程性人类验收输入，由 coordinator 转交人类；closure auditor 在 receipt 中记录该输入已提交（人类批准本身不阻塞 auditor 独立审计的启动，但 roadmap tick 由 coordinator 在收到走查输入确认后执行）。
- (Decision) Closure note（coordinator 执行）：若关闭时实测 unlayered 收缩与 WI21（sundial/replication.css）或 WI23（pih + styles-theme-utilities）scope 行的计数文字出现漂移，coordinator 负责在 roadmap WI21/WI23 scope 文本做计数对齐（不改 scope 边界，只对齐数字）；M2 头部目标终态实测数同步。

## Closure

- dispatch audit #audit-wi20-closure-20261220-7244d8ff to wi20-auditor
- accepted #audit-wi20-closure-20261220-7244d8ff ownership=whole-files payload=0d978fb4430ad7ada4b3877c86cf50509990eecfb37cb5c20c5d1ea1c25fb285: Independent closure audit (wi20-auditor, fresh context) PASS 2026-12-20: notion/landing/airtable page skins verified migrated into single `@layer skin` blocks (bodies byte-preserved, no re-indentation; 8 rules kept unlayered as registered utilities-competition adjudications — notion 4 / landing 3 / airtable 1 — matching the audit snapshot §2 table, file comments and ledger rows verbatim, no `!important` added, no selector/value rewrites); auditor independently re-ran `check-style-system-ratchet.mjs` (exit 0, exact-equal 857/18/34/1862/2561/0/0), `pnpm test:scripts` (378 passed/2 skipped), `pnpm --filter @nop-chaos/flux-playground test` (799 passed), `plan-status --check` (exit 0, failures only pending closure acceptance); residual ledger confirmed at 20 rows (12 waiver + 8 normative) with the three page rows shrunk to 4/3/1 — the rows-stay-20 deviation vs the plan's 17-row arithmetic is sanctioned by the plan's live-recompute clause ("仍以关闭时 live `collectStyleMetrics()` 实测为准" + disposal (2) shrink-not-delete, WI19 precedent), since every migrated file keeps ≥1 registered rule and the reconciliation test requires a row per live unlayered-rule file; `notion-replica-interactions` confirmed registered 2026-12-19 pre-existing red (16-red list, locator-timeout signature, CSS-independent); scope clean (concurrent-session files untouched by WI20, roadmap WI20 unticked, worktree unstaged, `_tmp/wi20` deleted); owner docs 3-way consistent, audit snapshot (incl. §6 human walkthrough input) and dev log in place.

## Draft Review Record

- dispatch review #review-20261220-m2-wi20-medium-page-batch-skin-migration-plan-1-b7e2f4a1 to wi20-reviewer
- 2026-12-20：iteration 1，共识 pass #review-20261220-m2-wi20-medium-page-batch-skin-migration-plan-1-b7e2f4a1

- (pending dispatch review)

## Execution

- Executor: wi20-executor
- 2026-12-20: all four phases executed; probe evidence `_tmp/wi20/` (deleted at closure); deviation ledger: rows stay at 20 (12 waiver + 8 normative) — notion/landing/airtable rows shrink to their kept competition rules 4/3/1 (plan disposal (2)) instead of the plan-expected deletion to 17; ratchet 1186/18/34/1862/2561/0/0 → 857/18/34/1862/2561/0/0 (unlayeredCssFiles 18 unchanged — every migrated file keeps ≥1 registered rule); notion-replica-interactions remains at the registered 2026-12-19 pre-existing red signature (byte-identical pre/post migration); audit snapshot `docs/audits/style-system-refactor/wi20-medium-page-batch-skin-migration.md`; human walkthrough input recorded in audit §6.

## Verification

- pass plan-status plan-status-20261220-wi20 exit=0 payload=0d978fb4430ad7ada4b3877c86cf50509990eecfb37cb5c20c5d1ea1c25fb285
- pass typecheck typecheck-20261220-wi20 exit=0 payload=0d978fb4430ad7ada4b3877c86cf50509990eecfb37cb5c20c5d1ea1c25fb285
- pass build build-20261220-wi20 exit=0 payload=0d978fb4430ad7ada4b3877c86cf50509990eecfb37cb5c20c5d1ea1c25fb285
- pass lint lint-20261220-wi20 exit=0 payload=0d978fb4430ad7ada4b3877c86cf50509990eecfb37cb5c20c5d1ea1c25fb285
- pass test-scripts test-scripts-20261220-wi20 exit=0 payload=0d978fb4430ad7ada4b3877c86cf50509990eecfb37cb5c20c5d1ea1c25fb285
- pass affected-tests playground-20261220-wi20 exit=0 payload=0d978fb4430ad7ada4b3877c86cf50509990eecfb37cb5c20c5d1ea1c25fb285
- pass style-ratchet ratchet-20261220-wi20 exit=0 payload=0d978fb4430ad7ada4b3877c86cf50509990eecfb37cb5c20c5d1ea1c25fb285
- pass visual-compare visual-20261220-wi20 exit=0 payload=0d978fb4430ad7ada4b3877c86cf50509990eecfb37cb5c20c5d1ea1c25fb285
- pass check check-20261220-wi20 exit=0 payload=0d978fb4430ad7ada4b3877c86cf50509990eecfb37cb5c20c5d1ea1c25fb285
- payload 0d978fb4430ad7ada4b3877c86cf50509990eecfb37cb5c20c5d1ea1c25fb285 base=4daaf529819278cfbf80616f5fd086a4cf716c1b paths=["apps/playground/src/notion-replica/notion-replica.css","apps/playground/src/landing-replica/landing-replica.css","apps/playground/src/airtable-replica/airtable-replica.css","docs/architecture/renderer-markers-and-selectors.md","docs/architecture/styling-system.md","docs/architecture/theme-compatibility.md","docs/audits/style-system-refactor/wi20-medium-page-batch-skin-migration.md","docs/logs/2026/12-20.md","docs/plans/style-system-refactor/m2-wi20-medium-page-batch-skin-migration-plan.md","docs/roadmaps/style-system-refactor-roadmap.md","scripts/__tests__/check-style-system-ratchet.test.ts","scripts/baselines/style-system-ratchet-baseline.json","scripts/baselines/style-system-residual-baseline.json"]
- payload f1177eae1f2742ed77070bba0c5900165f64eaa0291f7b50a124fca01968d378 base=4daaf5298 paths=["apps/playground/src/airtable-replica/airtable-replica.css","apps/playground/src/landing-replica/landing-replica.css","apps/playground/src/notion-replica/notion-replica.css","docs/architecture/renderer-markers-and-selectors.md","docs/architecture/styling-system.md","docs/architecture/theme-compatibility.md","docs/audits/style-system-refactor/wi20-medium-page-batch-skin-migration.md","docs/logs/2026/12-20.md","docs/plans/style-system-refactor/m2-wi20-medium-page-batch-skin-migration-plan.md","scripts/__tests__/check-style-system-ratchet.test.ts","scripts/baselines/style-system-ratchet-baseline.json","scripts/baselines/style-system-residual-baseline.json"]
