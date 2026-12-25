---
status: active
mission: style-system-refactor
work-item: M2-WI19
verify:
  [plan-status, typecheck, build, lint, test-scripts, affected-tests, style-ratchet, visual-compare]
---

# M2-WI19 小型页面批次 skin 迁移（stripe / bisheng / cal / antdpro / playground shell）

> Source: `docs/roadmaps/style-system-refactor-roadmap.md` M2-WI19（M2 裁剪签字 2026-12-19 人类批准：page-skin 永久例外全部撤销、waiver 默认拒绝）
> Related: WI18 方法先例 `docs/plans/style-system-refactor/m2-wi18-nonpage-residual-clearance-plan.md` + 审计快照 `docs/audits/style-system-refactor/wi18-nonpage-residual-clearance.md`；WI3 层契约（`docs/architecture/styling-system.md` § Cascade Layer Contract）；WI14/WI15 page-skin 契约（`docs/architecture/theme-compatibility.md` § Replica Page Skin Contract）；WI17 残余台账结算

## Current Baseline

- WI18 关闭于 commit `72143a9db`；WI2 ratchet 实测/登记 `1456/19/34/1862/2565/0/0`（unlayeredCssRules/unlayeredCssFiles/importantDeclarations/arbitraryUtilityTokens/literalColorTokens/duplicateGlobalTokenNames/duplicateGlobalTokenExtraDefinitions）。
- 残余台账 `scripts/baselines/style-system-residual-baseline.json` 共 21 行 = 13 `page-skin-approved-waiver` + 8 `normative-approved`；由 `scripts/__tests__/check-style-system-ratchet.test.ts` 对 live `collectStyleMetrics().byFile` 做完整集合相等（行数硬断言 `toHaveLength(21)`、`totals.files: 21`）。
- 本 WI 的 5 个目标行（全部 `page-skin-approved-waiver`，零 `!important`，当前均为 unlayered 规则，无任何 `@layer` 块）：
  - `apps/playground/src/stripe-replica/stripe-replica.css` — 78
  - `apps/playground/src/bisheng-replica/bisheng-replica.css` — 61
  - `apps/playground/src/cal-replica/cal-replica.css` — 59
  - `apps/playground/src/antdpro-replica/antdpro-replica.css` — 50
  - `apps/playground/src/styles.css` — 31（app 壳层：含 WI15/WI16 移交的 7 条 zero-subject 壳层词汇规则与 `--dialog-overlay-bg` 真实 consumer `:178-183`）
- 四个 replica CSS 均由 `apps/playground/src/styles.css:22-31` 的 `@import` 拼入同一 Tailwind v4 编译输入；`packages/theme-tokens/src/layers.css` 单源层序 `properties < theme < base < components < skin < utilities`。**skin 层低于 utilities**：今天 unlayered 页面规则胜过一切 layer（含 schema/utility 类）；迁入 `@layer skin` 后 utilities 将反超——这是每个页面必须 probe 的行为翻转点，不是可忽略的实现细节。
- 合计待迁移 unlayered 规则 = 78+61+59+50+31 = 279；算术期望 `1456 → 1177 / files 19 → 14 / important 34 不变`（279 为逐文件台账原值，无漂移源；仍以关闭时 live `collectStyleMetrics()` 实测为准，见 Phase 4）。7 条 zero-subject 规则若裁决删除则额外 −7（Phase 3 裁决，metric 影响 phase 内记录）。

## Goals

- 5 个 waiver 行对应文件全部迁入 `@layer skin`（每文件单一 `M2-WI19` 头注 layer 块；选择器/声明值/顺序原样保留），visual comparison 等价或逐项批准。
- 逐文件解决 page-scope token 与 utilities 竞争问题：无 page-scope token 结构性变化的文件仅包裹；需要 token 提取的按 `theme-compatibility.md` § Replica Page Skin Contract（页面命名空间前缀、仅 page scope 声明、不新建全局 `:root`）。
- `styles.css` 壳层特殊项裁决：7 条 zero-subject 壳层词汇规则（`.field-source` / `.field-group` / `.inspector-field*` / `.inspector-empty`）删除或留任；`[data-slot='dialog-overlay']` / `[data-slot='drawer-overlay']` + `--dialog-overlay-bg` consumer 迁入 `@layer skin`（token 定义留在 theme-tokens，custom property 不受层影响）。
- 台账删除上述 5 行（21 → 16 行，类别仍为 13−5=8 waiver + 8 normative）；对账测试两处硬断言等义更新（`toHaveLength(16)`、`files: 16`）；WI2 ratchet 基线一次 `--update-baselines --note` 收紧。
- 每个 replica 页 utilities-competition probe：采样页面内 schema `className` utility 与 skin 规则同属性的竞争点，before/after computed 相等；存在翻转点的页面做策略处置（见 Phase 1 Decision）。

## Non-Goals

- 不迁移 WI20（notion 98 / landing 120 / airtable 119）、WI21（sundial / replication.css）、WI22（linear / deepseek）、WI23（pih）行——本 WI 只删自己 5 行。
- 不动 8 行 `normative-approved`；不把任何行从 ratchet 计数剔除（WI26 scope）。
- 不做 `literalColorTokens`/`arbitraryUtilityTokens` 收敛（WI24/WI25）；token 提取仅限迁移语义必需的 page-scope 结构。
- 不改 `check-style-system-ratchet.mjs` metric 定义与扫描范围；不重基线 PNG（预期纯等价迁移；回归须修复后重验，零已批准差异之外的重基线需独立人类批准）。
- 不改 e2e 阈值、不新增 React 控件、不迁移 schema。

## Task Route

- Type: `implementation-only change`（CSS 分层 + 基线/契约测试/文档同步）
- Owner Docs: `docs/architecture/styling-system.md`（Cascade Layer Contract、Guardrail Settlement 节）、`docs/architecture/theme-compatibility.md`（§ Replica Page Skin Contract、Host/page skin naming and scope）、`docs/architecture/renderer-markers-and-selectors.md`（层/waiver 文本同步句）、`scripts/baselines/style-system-residual-baseline.json`、`scripts/baselines/style-system-ratchet-baseline.json`
- Skill Selection Basis: `Skill: none`（迁移+probe 方法已由 WI13/WI14/WI15/WI18 审计先例固定）

## Infrastructure And Config Prereqs

- computed probe 需真实 Chrome（flux-test-server 驱动）+ fresh dev server（先例端口 43xx）；probe/临时脚本只写 `_tmp/wi19/`，不交付，关闭前删除。
- visual compare 命令（诊断指南先例，dist 过期先 `pnpm --filter @nop-chaos/flux-test-server build`）：
  `node packages/flux-test-server/dist/cli.js run --spec <spec> --timeout 180000 --visual compare`
- 回滚策略：纯 CSS 包裹 + 基线 JSON/测试/文档编辑；回滚 = 还原对应文件，无数据迁移。
- **并发工作树纪律（executor 必须遵守）**：`flux-guide/**`、`packages/flux-renderers-basic/src/definitions/logic.ts`、`.zcode/`、`packages/flux-test-server/.vitest/` 是并发会话内容，**禁止触碰**（含读取改写、格式化波及）；diff 审查时确认零波及。

## Phase 1 — stripe + bisheng 迁移与 utilities-competition 裁决

Targets: `apps/playground/src/stripe-replica/stripe-replica.css`、`apps/playground/src/bisheng-replica/bisheng-replica.css`
Skill: none

- [x] (Add) 每文件迁移前记录 before computed probe（真实 Chrome，runId + sourceHash 入审计快照）：对页面 root scope（stripe `.st-root`、bisheng `.bs-root`）抽样关键节点 `getComputedStyle` 属性矩阵，必须覆盖 utilities 竞争点——页面内 schema `className` 携带 Tailwind utility 且与 skin 规则同属性同元素的位置（如 spacing/typography/color 覆盖）。行为翻转语义：今天 unlayered skin 胜 utilities；迁入 `@layer skin` 后 utilities 胜。若 probe 出现 utilities 反超导致的值翻转，处置顺序：(1) 选择器特异性/作用域补偿（不重建结构）；(2) 仍不可表达 → 该页面记录逐点批准差异或该规则转回竞争点专项裁决（写入计划/审计，不得静默回退）；预期：replica 页工具类主要作用于 schema 节点，页面类名为页面命名空间，竞争面小，但此裁决必须逐页做出而非假设。
- [x] (Fix) `stripe-replica.css`：78 条 unlayered 规则整体移入单一 `@layer skin { ... }` 块（`M2-WI19` 头注），选择器/值/顺序原样；`.st-root` 16 条 shared-token pin（registry 登记）保持 page scope，不新建 `:root`；如存在裸 `:root` 页面 token 则提取为 page-scope token（命名空间遵循 theme-compatibility § Host/page skin naming）。
- [x] (Fix) `bisheng-replica.css`：61 条同法迁入 `@layer skin`；`.bs-root` 17 条 shared-token pin 不动；WI15 移交的 ungated `@media (prefers-color-scheme: dark)` 在 deepseek 行（不属本 WI），bisheng 若存在同类门控段随包裹进入 skin 层并在 probe 覆盖 dark 命中（`html[data-mode='dark']` 与 `prefers-color-scheme` 两机制分别采样）。
- [x] (Proof) after probe 逐属性对比 0 未批准差异；受影响 visual spec 全绿零 tag 变化：`stripe-replica-visual.flux-spec.ts`、`bisheng` 走 `landing-bisheng-replica.flux-spec.ts`且必须保持全绿：`stripe-replica-interactions.flux-spec.ts`（`cal-replica-interactions` 不属本阶段）；`style-system-baseline --visual compare` 的 `replica-antdpro`/`replica-cal` tag 不属本阶段但全 spec 需保持既有绿。命令见 Infrastructure Prereqs。
- [x] (Proof) `node scripts/check-style-system-ratchet.mjs --json` 显示 unlayered rules/files 相应下降（stripe −78、bisheng −61、files −2），其余 metric 不变。

Exit Criteria:

- [x] 两文件各单一 `@layer skin` 块、probe 0 未批准差异、visual compare 绿、utilities-competition 裁决有记录（即使结论为"无竞争点"）
- [x] No owner-doc update required（Phase 4 统一文档同步）

## Phase 2 — cal + antdpro 迁移

Targets: `apps/playground/src/cal-replica/cal-replica.css`、`apps/playground/src/antdpro-replica/antdpro-replica.css`
Skill: none

- [x] (Add) before computed probe（同 Phase 1 方法）：cal 为 light/dark 双态页面（`.cal-root` 14 light + 14 dark shared-token pin），probe 矩阵必须含 `html[data-mode='dark']` 命中；antdpro probe 覆盖其 utilities 竞争点采样。
- [x] (Fix) `cal-replica.css`：59 条迁入单一 `@layer skin` 块；light/dark token pin 保持 page scope 原位。
- [x] (Fix) `antdpro-replica.css`：50 条迁入单一 `@layer skin` 块。
- [x] (Proof) after probe 0 未批准差异（cal 含 dark 档）；`cal-replica-visual.flux-spec.ts`、`antdpro-replica-visual.flux-spec.ts` compare 绿零变化；ratchet `--json` 相应下降（cal −59、antdpro −50、files −2）。

Exit Criteria:

- [x] 两文件分层完成、probe/visual 绿、dark 机制不变
- [x] No owner-doc update required

## Phase 3 — playground `styles.css` 壳层特殊处置

Targets: `apps/playground/src/styles.css`
Skill: none

- [x] (Decision) 7 条 zero-subject 壳层词汇规则（`.field-source`、`.field-group`、`.inspector-field`、`.inspector-field label`、`.inspector-field input`、`.inspector-field input:focus`、`.inspector-empty`，:213-248 附近）：以全仓 grep（ts/tsx/json/schema 消费面 + e2e spec）确认零 live consumer 则**删除**（−7 rules，Phase 4 实测体现）；任何 consumer 存在则迁入 `@layer skin` 留任并在审计快照登记 consumer 清单。删除是默认路径，留任需 consumer 证据——WI15/WI16 移交时即为清理候选。
- [x] (Fix) 剩余壳层规则（`.nop-theme-root` token 块、base body/主题规则、hero/stage/debug-card 等壳层皮肤）迁入单一 `@layer skin` 块。`.nop-theme-root` token 块分层注意：custom property 声明不受层序影响，但同属性 shell 覆盖块（如 `:root[data-mode='dark']` 若仍在本文件）分层后与 theme-tokens 分层块的特异性胜负会重排——probe 必须按 classic/glass × light/dark 四象限采样 shell token（先例：WI18 Phase 2 theme-tokens probe）。
- [x] (Fix) `[data-slot='dialog-overlay'] { background-color: var(--dialog-overlay-bg) }` 与 `[data-slot='drawer-overlay']` 规则迁入 `@layer skin`：`--dialog-overlay-bg` token 定义留在 theme-tokens（`var()` 解析不受层影响）；**probe 必须覆盖 overlay 竞争**——UI carrier `@layer components` 的 overlay 默认 skin 在 skin 层之下（skin 仍胜，OK），但若 schema/host 在 overlay 上应用 utility 背景/透明度类，迁层后 utilities 反超，probe 需采样一个带 utility 的 overlay 消费点；`--dialog-overlay-bg` consumer 保留（WI17 裁决），删除留待 overlay consumer 退役（非本 WI）。
- [x] (Proof) after probe 0 未批准差异（含 overlay 消费点 + 四象限 token 采样）；受影响 visual 面：`style-system-baseline.flux-spec.ts` 全 spec compare 绿（shell 影响全部 33 route tag，任何 tag 差异即未批准回归）；若壳层词汇规则删除，受 e2e spec grep 确认无 spec 引用被删类名。

Exit Criteria:

- [x] styles.css unlayered 清零（31 → 0，或 31−删除数）；7 条规则裁决有消费者证据记录；overlay consumer 行为逐值等价
- [x] No log entry required（裁决并入计划与审计快照）

## Phase 4 — 台账收缩、ratchet 收紧、对账测试与验证收口

Targets: `scripts/baselines/style-system-residual-baseline.json`、`scripts/baselines/style-system-ratchet-baseline.json`、`scripts/__tests__/check-style-system-ratchet.test.ts`、`docs/architecture/styling-system.md`、`docs/architecture/theme-compatibility.md`、`docs/architecture/renderer-markers-and-selectors.md`、`docs/audits/style-system-refactor/`（wi19-small-page-batch-skin-migration.md 新审计快照）、`docs/logs/2026/`
Skill: none

- [x] (Fix) residual baseline 删除 5 行（stripe/bisheng/cal/antdpro/styles.css），终态 16 行 = 8 waiver + 8 normative；`_header` description/lastUpdated/scope 同步（scope 文案 21→16、13 waiver→8 waiver）；totals 以 live `collectStyleMetrics()` 实测重算。**期望值（关闭时实测为准）**：`unlayeredCssRules 1456 → 1177`（台账算术 −279；删除 7 条壳层词汇则再 −7）、`files 19 → 14`、`importantDeclarations 34 不变`、其余 metric 不变。
- [x] (Fix) `check-style-system-ratchet.test.ts` 硬断言等义更新：残余对账用例 `toHaveLength(21)` → `toHaveLength(16)`、`totals.files: 21` → `files: 16`（约 :520-530，注释 "M2-WI18 final state: 21 rows (13 page-skin waiver + 8 normative-approved)" 同步为 WI19 终态文案）；负例 fixtures 保持有效。
- [x] (Fix) WI2 ratchet 基线一次 `node scripts/check-style-system-ratchet.mjs --update-baselines --note`（UTC 日期 + 实测 `1456/19/34/…` → 实测新值 + M2-WI19 理由），保留 `reRegistrationNotes` 既有审计指针。
- [x] (Fix) owner docs 同步：`styling-system.md` Guardrail Settlement 节 waiver 行数/剩余页面清单（13→8，剩余 pih/deepseek/linear/replication/sundial/landing/airtable/notion 归 WI20–WI23）、Cascade Layer Contract 页面 skin 句；`theme-compatibility.md` § Replica Page Skin Contract WI15 八页表述收缩为剩余页；`renderer-markers-and-selectors.md` waiver 文本同步句——三处单源一致。
- [x] (Add) 审计快照 `docs/audits/style-system-refactor/wi19-small-page-batch-skin-migration.md`：逐文件策略、utilities-competition 裁决表、probe runId/hash、7 条壳层规则消费者证据、最终 metrics。
- [x] (Proof) 全量验证：`pnpm typecheck`、`pnpm build`、`pnpm lint`、`pnpm test:scripts`、受影响 app/包测试、`pnpm check`（零新增红）；`node tools/plan-status.mjs --check` 干净；`node scripts/check-style-system-ratchet.mjs` 输出与收紧后基线精确相等。
- [x] (Proof) record-note 评估：是否需要 `docs/bugs/` / `docs/lessons/` 条目（预期无——方法先例已覆盖），结论记入 closure 日志条目；`docs/logs/2026/` 聚合条目（M2-WI19 决策与验证计数）。

Exit Criteria:

- [x] 两 baseline + 对账测试 + ratchet 门禁一致且全绿；台账 16 行
- [x] owner docs 三处一致；审计快照与日志落盘；工作树零波及并发会话文件

## Test Strategy

- Tier: **Should have tests**（CSS 分层等价迁移，行为判据以既有护栏与 visual 基线为主；本 WI 改台账结构故必须同步更新对账测试断言）。
- Surfaces: (1) `scripts/__tests__/check-style-system-ratchet.test.ts` 残余台账对账 + WI2 ratchet live 树用例；`pnpm test:scripts`。(2) 真实 Chrome computed probe 矩阵（每页 before/after，utilities 竞争点显式采样；cal/shell 含 dark 档、shell 含四象限 token）。(3) `--visual compare`：`stripe-replica-visual`、`landing-bisheng-replica`（bisheng）、`cal-replica-visual`、`antdpro-replica-visual`、`style-system-baseline`（shell 全 33 tag）；diff = 未批准回归，除非逐项批准记录在案。截图永远不是判据，仅作视觉复核材料。

## Closure Process

- (Decision) 执行分工：本计划由**独立 executor subagent**执行（读计划 + owner docs，不携带起草对话）；关闭由**独立 closure auditor subagent**（≠ executor、≠ drafter）按 Fresh Context 三件套（计划 + diff 摘要 + 验证输出）审计并写 `## Closure` accepted receipt；coordinator 在 audit 通过后 tick roadmap WI19 复选框（唯一 roadmap 写入）。dispatch/receipt 行按 `docs/age-guides/plan-authoring-and-execution.md` receipt 语法落盘，`plan-status --check` 干净后才算收口。
- (Decision) Closure note（coordinator 执行）：若关闭时实测 unlayered 收缩与 WI20（notion/landing/airtable）或 WI23（pih + styles-theme-utilities）scope 行的计数文字出现漂移，coordinator 负责在 roadmap WI20/WI23 scope 文本做计数对齐（不改 scope 边界，只对齐数字）；M2 头部 "最后更新" 行与目标终态实测数同步。

## Draft Review Record

- dispatch review #review-20261220-m2-wi19-small-page-batch-skin-migration-plan-1-a1b2c3d4 to wi19-reviewer
- 2026-12-20：iteration 1，共识 pass #review-20261220-m2-wi19-small-page-batch-skin-migration-plan-1-a1b2c3d4

## Execution

- Executor: wi19-executor
- 2026-12-20: all four phases executed; probe evidence `_tmp/wi19/` (deleted at closure); deviation ledger: 21→20 rows (4 replica rows keep 1/5/2/1 adjudicated competition rules — plan disposal (2)); stripe-replica-visual/interactions remain at the registered 2026-12-19 pre-existing red signature (identical at HEAD, unchanged by this WI); audit snapshot `docs/audits/style-system-refactor/wi19-small-page-batch-skin-migration.md`.

## Verification

- pass plan-status plan-status-20261220-wi19 exit=0 payload=b896d4601303deed0bc6e15277cff81b82bcdec735a41e81db32cc933b64137d
- pass typecheck typecheck-20261220-wi19 exit=0 payload=b896d4601303deed0bc6e15277cff81b82bcdec735a41e81db32cc933b64137d
- pass build build-20261220-wi19 exit=0 payload=b896d4601303deed0bc6e15277cff81b82bcdec735a41e81db32cc933b64137d
- pass lint lint-20261220-wi19 exit=0 payload=b896d4601303deed0bc6e15277cff81b82bcdec735a41e81db32cc933b64137d
- pass test-scripts test-scripts-20261220-wi19 exit=0 payload=b896d4601303deed0bc6e15277cff81b82bcdec735a41e81db32cc933b64137d
- pass affected-tests playground-20261220-wi19 exit=0 payload=b896d4601303deed0bc6e15277cff81b82bcdec735a41e81db32cc933b64137d
- pass style-ratchet ratchet-20261220-wi19 exit=0 payload=b896d4601303deed0bc6e15277cff81b82bcdec735a41e81db32cc933b64137d
- pass visual-compare visual-20261220-wi19 exit=0 payload=b896d4601303deed0bc6e15277cff81b82bcdec735a41e81db32cc933b64137d
- pass check check-20261220-wi19 exit=0 payload=b896d4601303deed0bc6e15277cff81b82bcdec735a41e81db32cc933b64137d
- payload b896d4601303deed0bc6e15277cff81b82bcdec735a41e81db32cc933b64137d base=72143a9db983cbebc6b174fed5f2d251c6357db4 paths=["apps/playground/src/antdpro-replica/antdpro-replica.css","apps/playground/src/bisheng-replica/bisheng-replica.css","apps/playground/src/cal-replica/cal-replica.css","apps/playground/src/complex-pages/__tests__/replica-remaining-contract-registry.ts","apps/playground/src/stripe-replica/stripe-replica.css","apps/playground/src/styles.css","docs/architecture/renderer-markers-and-selectors.md","docs/architecture/styling-system.md","docs/architecture/theme-compatibility.md","docs/audits/style-system-refactor/wi19-small-page-batch-skin-migration.md","docs/logs/2026/12-20.md","docs/plans/style-system-refactor/m2-wi19-small-page-batch-skin-migration-plan.md","docs/roadmaps/style-system-refactor-roadmap.md","scripts/__tests__/check-style-system-ratchet.test.ts","scripts/baselines/style-system-ratchet-baseline.json","scripts/baselines/style-system-residual-baseline.json"]

## Closure

- dispatch audit #audit-wi19-closure-20261220-9d34e17a to wi19-auditor
- accepted #audit-wi19-closure-20261220-9d34e17a ownership=whole-files payload=b896d4601303deed0bc6e15277cff81b82bcdec735a41e81db32cc933b64137d: Independent closure audit PASS (2026-12-20, fresh-eyes re-verification of plan + live diff + self-run proof). All 5 CSS files carry a single `@layer skin` wrapper with no selector/value rewrites beyond the sanctioned 7 zero-subject shell-rule deletions and the 9 registered keep-unlayered utilities/vendor-competition adjudications (live `collectStyleMetrics().byFile` = stripe 1 / bisheng 5 / cal 2 / antdpro 1 / styles.css 0, matching ledger rows exactly); no `!important` added to skin; registry kept-list emptied may-only-shrink; ledger 20 rows (12 waiver + 8 normative, header arithmetic 18 rules-files + 2 important-only consistent, sums 1186/34). Proof re-run by auditor: ratchet exit 0 exact-equal 1186/18/34/1862/2561/0/0; `pnpm test:scripts` 378 passed; playground 799 passed (79 files); `plan-status --check` exit 0 with only pending closure acceptance; `_tmp/wi19` absent; probe evidence deleted, snapshot internally consistent (−270 = 77+56+57+49+31). stripe-replica-visual/interactions confirmed registered pre-existing red in `docs/logs/2026/12-19.md` (16-red list) with schema/compiler-level failure signature unchanged by this CSS-only diff. Scope clean: working tree unstaged, roadmap WI19 unticked, concurrent-session files untouched by this WI, owner docs + dev log `docs/logs/2026/12-20.md` synced with the audit snapshot. Deviations (20 rows / 1186 instead of 16 / 1177; literalColorTokens −4) are sanctioned by plan disposal (2) and recorded in audit §5.

## Deferred But Adjudicated

### utilities 反超不可补偿点（若有）

- Classification: `watch-only residual`
- Why Not Blocking Closure: 仅当某页 probe 出现 utilities 反超且补偿不可表达时，该点按 Phase 1 处置顺序 (2) 逐点批准/专项裁决登记于审计快照；预计不出现。
- Successor Required: `no`（出现时在审计快照登记 reopen trigger = 该页面下次视觉回归）
