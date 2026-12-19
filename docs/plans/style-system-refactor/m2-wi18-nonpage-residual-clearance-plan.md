---
status: active
mission: style-system-refactor
work-item: M2-WI18
verify: [plan-status, typecheck, build, lint, test-scripts, affected-tests, style-ratchet]
---

# M2-WI18 非页面残余基线裁决与清零

> Source: `docs/roadmaps/style-system-refactor-roadmap.md` M2-WI18（human-approved M2 裁剪签字 2026-12-19，记录于 roadmap M2 头部）
> Related: WI3 层契约、WI13 设计器/编辑器分层与 15 条 keep-unlayered-registered 先例、WI15 important 清理先例、WI17 残余基线结算（`docs/audits/style-system-refactor/wi17-residual-baseline.md`）

## Current Baseline

- WI17 已收口：WI2 ratchet 为永久门禁，实测/登记 `1562/23/34/1862/2565/0/0`；残余台账 `scripts/baselines/style-system-residual-baseline.json` 24 行（23 个 unlayered 文件 + `diff-view.css` important-only），由 `scripts/__tests__/check-style-system-ratchet.test.ts` 对 live `collectStyleMetrics().byFile` 做完整集合相等（行数硬断言 `toHaveLength(24)`）。
- 台账类别现役 7 个：`page-skin-approved-waiver`（13 行）、`renderer-framework-exception`（6 行：code-editor 9、theme-tokens 5、flow-designer 3+4imp、spreadsheet 2+2imp、flux-bundle 2、xlang-debug 1）、`test-viewer-theme`（tokens.css 95）、`print-media`（calendar-print 12+14imp）、`reduced-motion`（ui base.css 1+4imp）、`vendor-important`（diff-view 1imp）、`legacy-utilities`（styles-theme-utilities 2+2imp）。
- 层契约：唯一合法层序 `properties, theme, base, components, skin, utilities`（`packages/theme-tokens/src/layers.css`）；源 `@layer <name> { ... }` 块合法、裸层序声明非法；`@layer components`/`skin` 禁 `!important`；unlayered 为登记残余面而非新挂点。
- WI13 先例：包内 CSS 包裹 `@layer base` 时，unlayered vendor CSS（xyflow、CodeMirror）与层序反转使 15 条规则必须保留 unlayered 才能维持胜出；任何分层迁移必须以真实浏览器 computed probe 证明值等价，截图不作判据。
- M2 裁剪决定（human-approved）：print-media 与 reduced-motion 两行转为"规范认可"（normative-approved）永久非债务类别；其余非 page-skin 行全部清零；waiver 类别最终只含页面 skin。

## Goals

- 定义并落地新类别 **`normative-approved`（规范认可）**：媒体性/可访问性硬约束与"分层后必然 vendor-win 回归"且逐条有 computed 证据的规则，永久退出债务台账但仍在 no-growth 门禁覆盖内。更新 `categoryLegend`、`docs/architecture/styling-system.md`、`docs/architecture/renderer-markers-and-selectors.md`。
- 清零全部非 page-skin 残余行（9 个文件）：viewer theme 95 条、renderer-framework 6 文件（22 条 unlayered + 9 条 important）、legacy-utilities 2+2imp、vendor-important 1imp。
- print/reduced-motion 两行改类 `normative-approved`（零代码改动）；`renderer-framework-exception`/`test-viewer-theme`/`vendor-important`/`legacy-utilities` 类别从台账退役。
- 台账终态 = 13 page-skin waiver 行 + normative-approved 行（calendar-print、ui base.css，加 vendor-win (b) 逐条登记，全清路径期望 15 行）；waiver 类别只含页面 skin。
- WI2 ratchet 基线同步收紧（一次 `--update-baselines --note`）：预期 `1562/23/34/…` → **`1443/15/25/1862/2565/0/0`**（unlayered −119 = 95+9+5+3+2+2+1+2；files −8；important −9 = 4+2+2+1；arbitrary/literal/duplicate 不变）。**该组数字是全清路径的期望值，Phase 4 以落地时 live `collectStyleMetrics()` 实测重算为准**：vendor-win 规则（designer-theme 4 条 inverted-important、spreadsheet 2 条 important、playground xyflow 2 条 important、code-editor 可能保留的 keep-unlayered 规则）**预期落入 normative-approved 类别 (b) 逐条登记而非清零**（分层无法靠特异性胜过 unlayered vendor winner，WI13 已证明），对应行保留、计数按实测收紧。normative-approved 行（calendar-print 12+14、ui base.css 1+4 及新增 (b) 项）**继续计入** ratchet 总数；从计数中剔除属 WI26 门禁终态改写，本 WI 不做（见 Non-Goals）。
- 每个清零文件的视觉语义无变化，以 computed probe（WI13/WI15 先例）+ `style-system-baseline` / 相关 visual compare 绿为判据；无 pixel tag 的面允许 computed-only + WI16-style handoff。

## Non-Goals

- 不迁移任何 page-skin waiver 行（WI19–WI23 scope）；不撤销 waiver 机制。
- 不把 normative-approved 行从 ratchet 计数中剔除、不改 scanner 采集逻辑（WI26 终态硬门禁改写时处理）。
- 不删除零消费者 utilities 词汇（`theme-card`、`nop-glass-card-glow`）——删除会改 `literalColorTokens`，保留分层后随 WI24 token 收敛处置（Follow-up 已登记 trigger）。`nop-gradient-*`/`nop-glass-card` 的 2 个 schema 消费者不迁移 schema，采用原位分层保持行为。
- 不动画布/像素绘制内核、不新增 React 控件、不改 e2e 阈值、不重基线 PNG（除非 probe/compare 判定回归需修复后重验，且仍要求零已批准差异——本 WI 预期为纯无视觉变化迁移）。
- 不改 `check-style-system-ratchet.mjs` 的 metric 定义与扫描范围。

## Task Route

- Type: `implementation-only change`（CSS 分层 + 基线/契约测试/文档同步）
- Owner Docs: `docs/architecture/styling-system.md`（Cascade Layer Contract + Guardrail Settlement 节）、`docs/architecture/renderer-markers-and-selectors.md`（Cascade Layers And Marker Selectors 节）、`scripts/baselines/style-system-residual-baseline.json`、`scripts/baselines/style-system-ratchet-baseline.json`
- Skill Selection Basis: `Skill: none`（CSS 分层方法已由 WI3 契约与 WI13/WI15 审计先例固定，无独立技能）

## Infrastructure And Config Prereqs

- 无外部服务依赖。computed probe 需真实 Chrome（flux-test-server 驱动）与 fresh dev server（先例端口 43xx），探针/临时脚本只写 `_tmp/wi18/`（不交付，收尾删除）。
- 回滚策略：全部变更纯 CSS 包裹/基线 JSON/文档；回滚 = 还原对应文件即可，无数据迁移。

## Phase 1 — 规范认可类别契约与两行改类

Targets: `scripts/baselines/style-system-residual-baseline.json`、`docs/architecture/styling-system.md`、`docs/architecture/renderer-markers-and-selectors.md`、`scripts/__tests__/check-style-system-ratchet.test.ts`
Skill: none

- [x] (Decision) 在 residual baseline `_header.categoryLegend` 定义 `normative-approved`（规范认可）：(a) `@media print` / `prefers-reduced-motion` 等媒体/可访问性硬约束的保留规则与 sanctioned `!important`；(b) 分层/去 flag 后经真实浏览器 computed probe 证明必然 vendor-win 回归的逐条登记规则（每条附证据指针）。该类别为永久非债务登记，但仍在 ratchet no-growth 门禁与对账测试覆盖内，只减不增。同步退役 `print-media`、`reduced-motion`、`renderer-framework-exception`、`test-viewer-theme`、`vendor-important`、`legacy-utilities` 六个类别键（legend 内删除或标注 retired，二选一并保持 JSON 可解析、字段非空）。
- [x] (Fix) calendar-print.css 与 ui `base.css` 两行 `category` 改 `normative-approved`，`reason`/`successor` 文本同步（零代码改动）；对账测试此时仍须绿（对账只比 file/counts，本阶段 metrics 不变）。
- [x] (Fix) `styling-system.md`：Cascade Layer Contract 中 `!important` 政策句与 "Guardrail Settlement And Residual Baseline (M1-WI17)" 节改写为 M2-WI18 终态表述——类别只剩 `page-skin-approved-waiver`（页面 skin）与 `normative-approved`（规范认可，含 print/reduced-motion 与逐条证据 vendor 残余），其余类别退役。
- [x] (Fix) `renderer-markers-and-selectors.md` "Cascade Layers And Marker Selectors" 末条（unlayered 残余面描述）同步改写，保持与 styling-system.md 单源一致（该文件链接回 WI3 契约）。
- [x] (Proof) `pnpm test:scripts`（含 ratchet 对账/负例测试）与 `pnpm check:style-system-ratchet` 绿；metrics 仍 `1562/23/34/1862/2565/0/0`；`node scripts/check-style-system-ratchet.mjs --json` 与改前一致。

Exit Criteria:

- [x] legend/两 owner docs 三处对 `normative-approved` 定义一致，类别退役清单完整
- [x] 本阶段 metrics 与台账行数（24）不变，全部门禁绿
- [x] No log entry required（决策并入本计划与 docs，Phase 4 统一日志）

## Phase 2 — 包内 renderer/framework CSS 分层清零（7 文件）

Targets: `packages/flux-code-editor/src/code-editor-styles.css`、`packages/theme-tokens/src/styles.css`、`packages/flow-designer-renderers/src/designer-theme.css`、`packages/spreadsheet-renderers/src/canvas-styles.css`、`packages/flux-bundle/src/style.css`、`packages/flux-xlang-debug/src/xlang-debug.css`、`packages/flux-renderers-content/src/diff-view/diff-view.css`
Skill: none

- [x] (Fix) `code-editor-styles.css`（9 条 CodeMirror vendor overrides）：迁入该文件既有 `@layer base` 块；WI13 时它们因 CodeMirror vendor unlayered 胜出而 keep-unlayered。本阶段先做 before computed probe（CodeMirror 真实 mount，含 search panel），分层后 after probe 逐属性对比：若零差异或差异仅为 utility-win 设计目的 → 完成；若出现 vendor-win 回归 → 对受影响规则做 selector 特异性补偿（anchor 现有 marker，不重建内部结构）复验，仍不可表达者逐条转入 `normative-approved` 并附 probe 证据（类别定义 (b) 分支）。
- [x] (Fix) `theme-tokens/src/styles.css`（5 条）：该文件**没有既有 layer 块**——5 条 unlayered 规则正是 5 个 `:root` / `:root[data-theme][data-mode]` token 声明块。新建**单一 `@layer base` 块**包裹这 5 个 `:root` 块；顶层 `@theme static inline` 块保持不动（Tailwind v4 约束，不进 layer）。**风险与判据**：`apps/playground/src/styles.css:125` 附近存在 unlayered `:root[data-mode='dark']` shell 覆盖块，今天 theme-tokens 更高特异性的 `[data-theme][data-mode]` 块胜出；分层后 unlayered 胜过一切 layer，classic/glass × light/dark 的颜色变量可能翻转。因此 before/after probe 必须在 playground 上按 **classic/glass × light/dark 四象限**采样颜色 token（`--nop-app-bg`、classic/glass `:root` 色变量等）验证逐值相等；出现翻转即为未批准回归，必须回退或给出批准处置。
- [x] (Fix) `designer-theme.css`（3 unlayered + 4 inverted-important）：xyflow vendor 规则按 Phase 2 code-editor 同一流程处理（分层 + probe + 特异性补偿）；4 条 inverted-important 若 probe 证明层序不再需要 flag 则转普通声明，不可表达者逐条 `normative-approved` 登记。
- [x] (Fix) `canvas-styles.css`（2+2imp）：同上流程；画布像素绘制逻辑不动。
- [x] (Fix) `flux-bundle/src/style.css`（8 个 `@import` + 2 条裸 compat 规则，**无既有 layer 块**）：在 imports 之后新建 `@layer base` 块，把 2 条规则移入其中；probe 零差异。
- [x] (Fix) `xlang-debug.css`（1 条）：并入既有 `@layer base` 块（行内 successor 已注明此路径），probe 零差异。
- [x] (Fix) `diff-view.css`（1 条 `!important`，`@layer base` 内 ≤640px media 的 grid-template-columns）：仅以**特异性补偿**构造非 important winner（WI11 computed 证据文件为起点），窄视口 probe（≤640px 与 >640px 双档）证明逐值等价。不走"声明内联化"路线（那需要改 TSX inline style，超出本 CSS-only 范围）；不可表达即走 `normative-approved` 证据登记。
- [x] (Add) 任何走 `normative-approved` 分支的规则：在 residual baseline 保留对应行（category 改 `normative-approved`，reason 附 `_tmp` 外的持久证据指针——证据摘要写进本计划 Proof 行或审计文件，`_tmp` 证据在关闭前晋升为审计附件）。
- [x] (Proof) before/after computed probe（真实 Chrome，`_tmp/wi18/`，runId + sourceHash 记录）：0 未批准差异（formatting-equivalent 单列）；`pnpm check:style-system-ratchet --json` 显示 unlayeredCssRules/importantDeclarations 相应下降（预期本阶段 −22 rules / −9 important，含 diff-view；若分批落地以实际为准逐文件记录）；受影响包 `pnpm --filter @nop-chaos/flux-code-editor test`、`--filter @nop-chaos/theme-tokens test`、`--filter @nop-chaos/flow-designer-renderers test`、`--filter @nop-chaos/spreadsheet-renderers test`、`--filter @nop-chaos/flux-bundle test`、`--filter @nop-chaos/flux-xlang-debug test`、`--filter @nop-chaos/flux-renderers-content test` 绿；既有 WI13 分层契约测试（`designer-editor-css-layering-contract.test.ts` 等）按新实态等义更新。

Exit Criteria:

- [x] 7 文件 unlayered rules 与 important 按上表清零（或走证据分支的逐条 normative-approved 登记完成）
- [x] probe 0 未批准差异；受影响包测试绿；契约测试等义更新
- [x] No owner-doc update required（Phase 1 已统一定义；本阶段证据入审计附件）

## Phase 3 — Viewer theme 与 legacy utilities 清零

Targets: `packages/flux-test-server/src/theme/tokens.css`、`apps/playground/src/styles-theme-utilities.css`、workflow-designer/taskflow schema 消费面（只读核验）
Skill: none

- [x] (Fix) `tokens.css`（95 条 viewer/console theme）：整块迁入 cascade layer——viewer/console 主题是独立非产品面且经双管线（`build-console.mjs`/`build-report-viewer.mjs`）拼进 Tailwind `compile()` 输入，按其在 compile 输入中的层归属包进 `@layer theme/base`（token `:root`/`@theme`/`[data-mode='dark']` 声明块语义不变，仅包裹层块）；不允许裸层序声明。判定"appropriate layer"以 compile 后 computed 值矩阵（light/dark × viewer/console 关键控件 token 抽样，`getComputedStyle`）before/after 相等为准；**probe 必须同时覆盖非 token 规则**（`#root > div` min-width、`.flux-console-aside` media 宽度、`.flux-fade-in` 动画类——分层会改变它们相对 Tailwind utilities 的优先级）；WT7/WT10 单源与硬编码禁令不变。
- [x] (Fix) `styles-theme-utilities.css`（2 unlayered + 2 important）：2 条 unlayered 规则并入其既有 `@layer utilities`/`base` 块（legacy debt 只减不增原则不变）；2 条 xyflow-controls important 按 Phase 2 流程（probe + 特异性补偿）清除，不可表达者逐条 `normative-approved`。`nop-gradient-*`/`nop-glass-card` schema 消费者（workflow-designer/taskflow 各 2）不迁移 schema，utility 类名与解析行为经 compile 后 probe 相等证明。
- [x] (Decision) 零消费者词汇 `theme-card`/`nop-glass-card-glow`：保留（分层不删），`literalColorTokens` 变化留给 WI24；本 Decision 写入计划即裁决完成，reopen trigger = WI24 启动。
- [x] (Proof) flux-test-server viewer/console computed 矩阵 probe 相等；playground 相关 route 抽样 probe（gradient/glass-card 消费 schema 渲染点，classic/glass × light/dark）相等；`pnpm --filter @nop-chaos/flux-test-server test`、`pnpm --filter @nop-chaos/flux-playground test`（或对应 app 测试入口）绿；`style-system-baseline` 与含 viewer/设计器面的 visual spec `--visual compare` exit 0、零 tag 变化（预期纯等价迁移，无重基线）。

Exit Criteria:

- [x] `tokens.css` 95 条与 styles-theme-utilities 2+2 全部清零（或证据分支登记完成）
- [x] viewer/console token 单源与 dark 机制不变，probe/compare 零差异
- [x] No owner-doc update required（WT7/WT10 注记若受层归属影响，在本阶段同步一句）

## Phase 4 — 基线收紧、对账测试与验证收口

Targets: `scripts/baselines/style-system-residual-baseline.json`、`scripts/baselines/style-system-ratchet-baseline.json`、`scripts/__tests__/check-style-system-ratchet.test.ts`、`docs/roadmaps/style-system-refactor-roadmap.md`（closure 后 tick 由 coordinator 执行）、`docs/logs/`、`docs/audits/style-system-refactor/`（wi18 审计快照）
Skill: none

- [x] (Fix) residual baseline 终态以 Phase 2/3 落地后 live `collectStyleMetrics()` 实测重算（全清路径期望 `files: 15, unlayeredCssFiles: 15, unlayeredCssRules: 1443, importantDeclarations: 25`；若 vendor-win 规则按预期落入 normative-approved (b)，对应行/计数按实测调整，行数可能 >15）；`_header` description/lastUpdated/scope 同步。
- [x] (Fix) `check-style-system-ratchet.test.ts` 两处硬断言等义更新：残余对账用例的 `toHaveLength(24)` 与同一用例的 `expect(baseline.totals).toEqual({ files: 24, ... })`（约 :532，四个字段一并）；如有对类别/描述的隐含断言一并等义更新；负例 fixtures 保持有效。
- [x] (Fix) WI2 ratchet 基线一次 `--update-baselines --note`（UTC 日期 + `1562/23/34/1862/2565/0/0 → 1443/15/25/1862/2565/0/0` + M2-WI18 理由），保留 `reRegistrationNotes` 的 WI17 审计指针（有既有测试守卫）。
- [x] (Add) wi18 审计快照 `docs/audits/style-system-refactor/wi18-nonpage-residual-clearance.md`：逐文件策略、probe runId/hash、最终 metrics、normative-approved 证据登记表。
- [x] (Proof) 全量验证：`pnpm typecheck`、`pnpm build`、`pnpm lint`、`pnpm test:scripts`、受影响包 tests、`pnpm check`（style ratchet 门禁 + 其余 check 零新增红）；`node tools/plan-status.mjs --check` 干净；`pnpm check:style-system-ratchet` 输出与收紧后基线精确相等（全清路径期望 `1443/15/25/1862/2565/0/0`，以实测为准）。
- [x] (Proof) record-note 评估：本 WI 是否需要 `docs/bugs/` 或 `docs/lessons/` 条目（预期：无——分层方法已由 WI13/WI15 教训覆盖），结论记入 closure 日志条目。
- [x] (Follow-up) `theme-card`/`nop-glass-card-glow` 零消费者词汇删除 → WI24（literalColorTokens 收敛）承接；promotion trigger = WI24 计划起草。

Exit Criteria:

- [x] 两 baseline + 对账测试 + ratchet 门禁四者一致且全绿
- [x] 全量验证命令 exit 0；`plan-status --check` 干净
- [x] `docs/logs/` 聚合条目（M2-WI18 决策与验证计数）+ 审计快照落盘

## 执行与收口流程（声明）

- 执行：独立 executor subagent 冷启动读本计划 + owner docs 实施，逐 phase 勾选，禁止自审自批。
- 收口：独立 closure audit subagent（≠ executor、≠ drafter）按 task plan + diff summary + verification output 三件套审计至 pass，写 `## Closure` dispatch/accepted 收据；`node tools/plan-status.mjs --check` 通过后方可交付（`tools/commit-plan.mjs` 由 coordinator 显式触发）。
- 收口注记：coordinator 勾选 roadmap WI18 时，必须同步修订 **WI19 行的 scope 文本**——删除其中 `styles-theme-utilities 2+2imp`（本 WI 已清零），避免 successor 计划按过期范围重复承接。

## Test Strategy

- Tier: **Should have tests**（CSS 分层为主的行为面，无新业务逻辑；复用既有门禁/契约测试承载覆盖）。
- 测试面：(1) `scripts/__tests__/check-style-system-ratchet.test.ts` 残余对账测试的等义更新——`toHaveLength(24)` 与 `expect(baseline.totals).toEqual({files: 24, ...})` 两处字面量、负例 fixture（改一行/加一行/删一行）保持有效；(2) `packages/ui/src/__tests__/cascade-layer-contract.test.ts` 与 designer/editor 分层契约测试（`designer-editor-css-layering-contract.test.ts` 等）的 live layer 列表 / keep-unlayered allowlist 身份按新实态更新（新增 normative-approved (b) 登记项进入对应 allowlist 多重集）；(3) `test:scripts` 全量 + 受影响包测试 + `pnpm check`（含 style ratchet 门禁）作为回归面；computed probe 为行为判据（截图不作 pass/fail 证据）。

## Draft Review Record

- dispatch review #review-20261220-m2-wi18-nonpage-residual-clearance-plan-1-3d5c8e12 to wi18-reviewer
- 2026-12-20：iteration 1，共识 changes-required #review-20261220-m2-wi18-nonpage-residual-clearance-plan-1-3d5c8e12
  采纳：theme-tokens 项改写（无既有 @layer base，5 条 unlayered 即 5 个 :root token 块，新建单块包裹、@theme static inline 保持顶层、以 classic/glass × light/dark 四象限暗色级联探针替代抽样）；终值 1443/15/25 改为"全清路径期望值"，明确 vendor-win 规则预期落入 normative-approved (b) 而非清除；`@nop-chaos/playground` 改 `@nop-chaos/flux-playground`；flux-bundle 改"imports 后新建 @layer base"；补 `## Test Strategy` 节（Should have tests）；Phase 4 点名 `toHaveLength(24)` 与 `totals toEqual` 两处字面量；补"tick WI18 时同步修订 WI19 scope 文本"收口注记；diff-view 内联化选项删除；tokens.css 探针覆盖非 token 规则。
- dispatch review #review-20261220-m2-wi18-nonpage-residual-clearance-plan-2-9f41a6c7 to wi18-reviewer
- 2026-12-20：iteration 2，共识 pass #review-20261220-m2-wi18-nonpage-residual-clearance-plan-2-9f41a6c7

## Execution

- Executor: wi18-executor

- Phase 1 landed 2026-12-19: `normative-approved` legend (branch (a) media/accessibility hard constraints; branch (b) computed-probe-evidenced vendor-win residuals) defined in the residual ledger legend + `styling-system.md` + `renderer-markers-and-selectors.md`; six category keys retired; calendar-print and ui `base.css` rows reclassified to `normative-approved` (branch (a)); metrics stayed `1562/23/34/1862/2565/0/0`, `test:scripts` 378 passed, ratchet exit 0.
- Phase 2/3 landed 2026-12-19/20 (per-file outcome, computed probes in `docs/audits/style-system-refactor/wi18-nonpage-residual-clearance.md` §2–§4):
  - Cleared into layers: viewer `tokens.css` 95 rules → `@layer utilities` (deviation: plan suggested theme/base; utilities is the semantics-preserving choice — the file's own comments pin "scoped surface rule outranks the utility" contracts that base/theme would flip; 0-diff matrix probe light/dark × narrow-700 over 16 root tokens + 30 element samples), theme-tokens 5 `:root` blocks → single new `@layer base` (four-quadrant classic/glass × light/dark probe 0 diffs), flux-bundle 2 compat rules → new `@layer base` (esbuild bundle probe equal), theme-utilities 2 page-fill rules → existing `@layer base` (probe 0 diffs; gradient/glass schema consumers bidirectional probe 0 diffs).
  - Re-probed layer-safe and migrated against WI13 evidence: code-editor focus-within outline rule, designer minimap rule (WI13 exception allowlist 15 → 13 in `designer-editor-css-layering-contract.test.ts` helpers/test).
  - Kept unlayered as `normative-approved` (b) with fresh probe evidence of vendor-win regressions: code-editor 8 panel-family rules, designer 2 handle rules (4 imp), spreadsheet 2 rules (2 imp), xlang-debug 1 rule, theme-utilities `.react-flow__controls` 2 imp, diff-view 1 imp (narrow-viewport probe: flag removal flips `1fr` → three `grid-cols-3` tracks).
  - Phase 2/3 proofs: affected package tests all green (code-editor 127, theme-tokens 43, flow-designer 329, spreadsheet 194, flux bundle 15, xlang-debug 59, flux-renderers-content 398, flux-test-server 456, flux-playground 799); contract tests 35 passed; `style-system-baseline --visual compare` exit 0 twice (runIds `2026-12-19T16-34-05-681Z`, `2026-12-19T16-34-51-349Z`, base-url `http://127.0.0.1:4391`), zero tag changes, no re-baseline.
- Phase 4 landed 2026-12-20: residual ledger final state **21 rows** (13 page-skin waiver + 8 normative-approved; 18 rules-bearing files + 3 important-only), totals `21/19/1456/34`; reconciliation test updated (`toHaveLength(21)`, `files: 21`); WI2 ratchet tightened once with `--note`: **`1562/23/34/1862/2565/0/0` → `1456/19/34/1862/2565/0/0`** (measured live values; the full-clear expectation `1443/15/25` was not reached because 8+2+2+1 = 13 vendor-win rules and 9 `!important` declarations took the plan-sanctioned branch (b) instead of clearing); wi18 audit snapshot written; record-note evaluation: no `docs/bugs/` and no `docs/lessons/` entry warranted (layering method and vendor-win behavior are already covered by the WI13/WI15 lessons; no live defect, no new practice rule).
- Probe drivers and fixtures lived under `_tmp/wi18/` (probe scripts + before/after JSON + compiled CSS bundles) and are deleted before closure per the plan's infra prereqs; durable evidence lives in the audit snapshot.

## Verification

- pass plan-status wi18-exec-20261220-plan-status exit=0 payload=c4eb2c18d80c0829ea3b59e7bfe07af512be28aaac90104f1fc936dbef6afffa
- pass typecheck wi18-exec-20261220-typecheck exit=0 payload=c4eb2c18d80c0829ea3b59e7bfe07af512be28aaac90104f1fc936dbef6afffa
- pass build wi18-exec-20261220-build exit=0 payload=c4eb2c18d80c0829ea3b59e7bfe07af512be28aaac90104f1fc936dbef6afffa
- pass lint wi18-exec-20261220-lint exit=0 payload=c4eb2c18d80c0829ea3b59e7bfe07af512be28aaac90104f1fc936dbef6afffa
- pass test-scripts wi18-exec-20261220-test-scripts exit=0 payload=c4eb2c18d80c0829ea3b59e7bfe07af512be28aaac90104f1fc936dbef6afffa
- pass affected-tests wi18-exec-20261220-affected-tests exit=0 payload=c4eb2c18d80c0829ea3b59e7bfe07af512be28aaac90104f1fc936dbef6afffa
- pass style-ratchet wi18-exec-20261220-style-ratchet exit=0 payload=c4eb2c18d80c0829ea3b59e7bfe07af512be28aaac90104f1fc936dbef6afffa
- payload c4eb2c18d80c0829ea3b59e7bfe07af512be28aaac90104f1fc936dbef6afffa base=7771e7d502386d10373c80795a67df00743316b1 paths=["apps/playground/src/styles-theme-utilities.css","docs/architecture/renderer-markers-and-selectors.md","docs/architecture/styling-system.md","docs/audits/style-system-refactor/wi18-nonpage-residual-clearance.md","docs/logs/2026/12-19.md","docs/plans/style-system-refactor/m2-wi18-nonpage-residual-clearance-plan.md","docs/roadmaps/style-system-refactor-roadmap.md","packages/flow-designer-renderers/src/designer-theme.css","packages/flux-bundle/src/style.css","packages/flux-code-editor/src/code-editor-styles.css","packages/flux-test-server/src/theme/tokens.css","packages/theme-tokens/src/control-size-contract.test.ts","packages/theme-tokens/src/styles.css","packages/ui/src/__tests__/cascade-layer-contract-helpers.ts","packages/ui/src/__tests__/cascade-layer-contract.test.ts","packages/ui/src/__tests__/designer-editor-css-layering-contract-helpers.ts","packages/ui/src/__tests__/designer-editor-css-layering-contract.test.ts","scripts/__tests__/check-style-system-ratchet.test.ts","scripts/baselines/style-system-ratchet-baseline.json","scripts/baselines/style-system-residual-baseline.json"]

## Closure

- dispatch audit #audit-wi18-closure-20261220-179b90a0 to wi18-auditor
- accepted #audit-wi18-closure-20261220-179b90a0 ownership=whole-files payload=c4eb2c18d80c0829ea3b59e7bfe07af512be28aaac90104f1fc936dbef6afffa: independent closure audit by wi18-auditor (fresh-context: plan + live diff + self-run verification) verdict PASS. Re-verified live: `node scripts/check-style-system-ratchet.mjs` exit 0 with exact equality `1456/19/34/1862/2565/0/0`; `pnpm test:scripts` 378 passed / 2 skipped (reconciliation `toHaveLength(21)` + `files: 21` totals); `pnpm --filter @nop-chaos/flux-test-server test` 456 passed; `tools/plan-status.mjs --check` fails only on the draft-review acceptance + closure acceptance gates (expected pre-dispatch). CSS diffs inspected: migrated rules wrapped in `@layer base` / `@layer utilities` source blocks (no bare layer-order statements), no `!important` added anywhere (importantDeclarations unchanged at 34), components/skin layers untouched. Ledger verified: 21 rows = 13 `page-skin-approved-waiver` (all `apps/**` page skins) + 8 `normative-approved` with concrete evidence pointers; six retired category keys used by zero rows; legend consistent with `styling-system.md` + `renderer-markers-and-selectors.md`. `_tmp/wi18/` deleted; probe runIds + visual-compare runIds recorded in `docs/audits/style-system-refactor/wi18-nonpage-residual-clearance.md` (exists, matches live state, incl. 4 evidence-backed deviations — tokens.css → `@layer utilities`, branch-(b) vendor-win keeps, transient-state probe technique, WI13 allowlist 15→13). Scope: no WI18-attributable changes outside plan Targets; `docs/logs/2026/12-19.md` gained only the WI18 entry; flux-guide/\*\* / logic.ts modifications are unrelated concurrent-session content; roadmap WI18 still unticked; working tree unstaged/uncommitted. Coordinator may tick roadmap WI18 (and amend the WI19 scope text to drop `styles-theme-utilities 2+2imp`) and deliver via `tools/commit-plan.mjs --commit`.

## Deferred But Adjudicated

### normative-approved 行退出 ratchet 计数

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: WI26 终局"ratchet 阈值改写为终态硬门禁（unlayered=0 / 非规范认可 important=0）"显式拥有 scanner/阈值终态改写；本 WI 保持计数含 normative 行，门禁语义不回退。
- Successor Required: `yes`（WI26）
