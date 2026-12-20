---
status: active
mission: style-system-refactor
work-item: M2-WI24
verify:
  [plan-status, typecheck, build, lint, test-scripts, affected-tests, style-ratchet, visual-compare]
---

# M2-WI24 字面色 token 逐家族收敛（消费位优先；规范认可常量登记；冻结新阈值）

> Source: `docs/roadmaps/style-system-refactor-roadmap.md` M2-WI24（scope: `literalColorTokens` 2561 逐家族收敛至 theme-tokens / page-scope token，页面迁移后残余的字面色优先; Deliverable: ratchet 阈值显著下降并在计划中冻结新阈值; deps WI20–WI23 全部已关闭）
> Related: WI18 零消费者词汇删除 Follow-up（trigger = 本 WI 起草，本计划承接）；WI19–WI23 迁移先例（`docs/plans/style-system-refactor/m2-wi19…wi23-*.md` + 审计快照）；M1-WI4 token 单一来源契约（`docs/architecture/theme-compatibility.md` § Theme Token Single Source）；M1-WI17/WI18 残余台账与 `normative-approved` 先例
> **re-adjudication（2026-12-20，coordinator 裁决，选项 (ii)）**：起草期冻结锚点 ≤ 2361 被 Phase 1 ground truth **推翻**（目标家族消费位实测 292 非 ~333；其中 ~75 为故意不声明公共 override token 的 live fallback——theme-compatibility plan-475 契约要求保留、~110 为单点规范认可 chrome；诚实可迁移净减上限 ≈ −75）。**不静默放宽**：本计划按诚实可迁移范围收敛（F1/F2/D + 零消费者词汇删除）+ 永久类登记；≤ 2361 志向**移交 WI26 终局裁决**（接受永久类为终态豁免，或另立 successor token work item）。receipt：审计快照 §3 + probe runId `20261220T041722Z`。

## Current Baseline

- WI23 关闭于 commit `0d3cab7d8`；WI2 ratchet 实测/登记 **`136/18/31/1862/2561/0/0`**，live `collectStyleMetrics()` 精确相等；残余台账 20 行（12 `page-skin-approved-waiver` = 已裁决 keep + 8 `normative-approved`）。页面 waiver 迁移全部完成。
- **metric 精确定义**（`scripts/style-system-ratchet/collect.mjs` + `source-scan.mjs` + `styling-system.md` :879-880）：扫 `packages/` + `apps/` 非测试文件（`.css/.ts/.tsx/.js/.jsx/.mjs/.json`）；CSS 侧在剥离注释与字符串后计数 hex `#[0-9a-fA-F]{3,8}\b` 与不含 `var(` 的 `rgb(a)|hsl(a)|oklch|oklab|lab|lch|color|hwb(...)` 平衡调用；**非 CSS 侧只数 TS parser 字符串字面量与 JSON 字符串值**。**不数具名颜色**（`white`/`red` 等不在定义内）；hex regex 保守启发式（可能命中 `url(#abc)` 等碎片），不在线"修"scanner。
- **逐家族实测 breakdown**（live `collectStyleMetrics().byFile`，按 literalColorTokens 降序；CSS 家族 1366 + 源/JSON 家族 1193 ≈ 2561）：
  - CSS：playground 775（replication 123、styles.css 112、linear 57、sundial 53、notion 52、airtable 49、antdpro 49、cal 46、flow-designer-nodes 39、pih 37、stripe 37、deepseek 35、landing 35、bisheng 28、theme-utilities 23、散页 62）、flux-renderers-content 158（diff-view.css 全部）、spreadsheet-renderers 92（canvas-styles.css）、flow-designer-renderers 91（designer-theme.css）、theme-tokens 71（styles.css，token 单源本体）、flux-renderers-industrial 59+21、flux-renderers-mobile 39、flux-code-editor 27、flux-renderers-ai 17、scheduling 11、report-designer-renderers 11、flux-print-renderers 8、零散（flux-react 2、page-designer 2、word-editor 2、map 1）。
  - 源/JSON：playground 858（sundial page-schemas JSON 371 = analytics 54 + detail 27 + settings 165 + todo-dialog 7 + workbench 118、three/leafer/scada/kanban/gallery demo tsx ~230、mock-backend-\* ~130、散页）、flux-renderers-industrial 154（symbols/visuals.ts 等画布符号视觉常量）、page-designer-renderers 39、flow-designer-renderers 27、nop-debugger 27、ui 16（color-picker demo 值等）、map 15、print-core 9（render-html.ts）、data 9（echarts-theme.ts）、其余零散。
- **声明位 vs 消费位分类（Phase 1 ground truth，推翻起草期启发式）**：CSS 侧字面色分两类——**声明位**（`--token: <字面色>`，即 page-scope/token 单源声明本身）与**消费位**（规则属性直接写字面色）。Phase 1 语句级重算（每 declaration 计一次；receipt probe runId `20261220T041722Z`，审计快照 §1/§3）：目标家族消费位合计 **292**（起草期启发式 24/31/18/~333 全部作废；per-file live：styles.css 12、designer-theme 19、code-editor 3、canvas-styles cons 0、diff-view cons 0）。292 的构成：**~75 条为故意不声明的公共 override token 的 live fallback**（mobile/industrial-editor/report/code-editor/spacing + flow-nodes `--fd-node-accent-*` 等；全仓 grep 证明零声明位——删除即 standalone-host 视觉破坏，组件 scope 补声明即 host-override API 破坏，theme-compatibility plan-475 契约要求保留 fallback）；**~110 条为单点规范认可 chrome**；**诚实可迁移 ≈107 gross**（F1 死全局 fallback −9、F2 同文件死 repl fallback −21、D 可去重 ~40）→ **诚实净减上限 ≈ −75 → 最优实测 ≈ 2486**。**关键 metric 语义**：消费位改写为既有语义 token（`var(--primary)` 等）−1/处；改写为新建 page-scope token 仅在多处去重时净减（N 消费 → 1 声明）；单点新建 token 是 metric 中性。
- `theme-card` / `nop-glass-card-glow` 零消费者 utilities 词汇仍在 `styles-theme-utilities.css`（WI18 Follow-up：保留因删除会改 `literalColorTokens`，reopen trigger = 本计划起草——**已触发**，本计划处置）。

## Goals

- **消费位字面色收敛（re-adjudicated 范围 = 诚实可迁移全集）**：执行 F1（死全局 fallback 删除，−9——全仓 grep 证明无消费者且无 host-override 面）、F2（replication.css 同文件死 repl fallback 删除，−21）、D（可去重多消费位字面色收敛至既有语义 token 或 page-scope 去重 token，~40 gross）；**删除零消费者** `theme-card` / `nop-glass-card-glow`。凡会破坏 host-override API（plan-475 fallback 契约）或视觉的字面色**一律不动**，转入永久类登记。
- **规范认可常量登记（WI26 交接物）**：在 wi24 审计快照 + `styling-system.md` Guardrail Settlement 节落地**字面色常设认可清单**（per-family 证据）：(a) canvas/绘图/图表调色板（industrial symbols、spreadsheet canvas、echarts-theme、three/leafer/scada demo、map）；(b) 语法高亮主题（code-editor、diff-view CodeMirror token 块）；(c) replica 页面 palette（page-skin CSS 声明位 + page-schemas JSON）；(d) mock-backend/demo schema 内容色；(e) ui color-picker 等控件的功能性 demo 枚举值；(f) token 单源定义位（theme-tokens）；**(g) live public-override token fallback（~75，新类——plan-475 契约要求的故意 fallback，删除即 standalone-host 视觉/host-API 破坏）**；**(h) 单点规范认可 chrome（~110）**。WI26 终局门禁据此知道哪些字面色**永久豁免** vs 债务。
- **删除零消费者词汇** `theme-card` / `nop-glass-card-glow`（WI18 Follow-up 承接），删除前后 computed probe 等价证明（预期零差异：无消费者）。
- **冻结新阈值（本计划显式冻结，Deliverable）**：Phase 6 以关闭时 live `collectStyleMetrics()` 实测值一次 `--update-baselines --note` 冻结——**冻结值 = 实测值，预期 ≈ 2486（区间 2476–2496，D 去重逐项实测为准），live 实测 governs**；诚实净减 ≈ −75（F1 −9 + F2 −21 处 + D 净 ~30 + 零消费者删除 −3 + misc −12；逐项 live 为准）。**起草期 ≤ 2361 锚点已被 Phase 1 ground truth 推翻（receipt：审计快照 §3；零视觉变更前提下算术不可达）——该志向不被静默放弃：WI26 终局门禁必须二选一——(1) 接受本计划登记的永久类（(a)–(h)）为终态门禁豁免（`unlayered=0` 条款不变；literalColor 终态数值 = 永久类实测值），或 (2) 另立 successor token work item 追剩余差值**。其余六个 metric 预期不变（unlayered 136/files 18/important 31/arbitrary 1862/duplicates 0/0；token 改写与死词删除不改规则数量与层归属——死 fallback 删除须逐条 probe 证明无消费者命中）。
- 每处改写视觉等价：computed probe（真实 Chrome `getComputedStyle`）或既有 visual spec + `pnpm check` 门禁绿；**颜色 token 改写是视觉变更面，probe/visual 为行为判据**。

## Non-Goals

- **不承接 WI25**：`arbitraryUtilityTokens` 1862（`stack-*`/`hstack-*`/任意值 utility）是独立 work item，本计划零改动。
- 不处理 WI26 终局事项（终态硬门禁改写、`page-skin-approved-waiver` 类别退役）；本计划产出的规范认可清单是 WI26 的**输入**，不是终态改写本身。
- 不改 `check-style-system-ratchet.mjs` metric 定义、扫描范围、排除规则；不把任何类别从计数中剔除。
- 不迁移 replica 页面 skin CSS 与 page-schemas JSON 中的 palette 字面色（规范认可 (c) 类——页面主题冻结契约）；不动 mock-backend/demo schema 内容色；(d) 类全保留。
- 不动画布/绘图内核代码（industrial symbols、spreadsheet canvas、echarts、three/leafer/scada/map 源码常量全保留，规范认可 (a) 类）；不新增 React 控件；不改 e2e 阈值、不重基线 PNG。
- 不做全局 `:root` 新增 token（M1-WI4 禁令）；不重定义 theme-tokens 已有名字；不改 `@theme` 39-key 映射。

## Task Route

- Type: `implementation-only change`（CSS/文档 token 改写 + 基线/测试/契约同步）
- Owner Docs: `docs/architecture/styling-system.md`（§ Cascade Layer Contract / Guardrail Settlement + 新增字面色认可清单节）、`docs/architecture/theme-compatibility.md`（§ Theme Token Single Source And Extension Contract——page-scope token 命名即本计划改写依据）
- Skill Selection Basis: `Skill: none`（token 改写方法由 M1-WI4 契约与 WI19–WI23 probe 先例固定）

## Infrastructure And Config Prereqs

- computed probe 需真实 Chrome（flux-test-server CDP headless）+ fresh dev server（先例端口 43xx）；probe/临时脚本只写 `_tmp/wi24/`（不交付，关闭前删除）。
- 回滚策略：纯 CSS/文档/基线 JSON 编辑；回滚 = 还原对应文件，无数据迁移。
- **并发工作树纪律（executor 必须遵守）**：`flux-guide/**`、`packages/flux-renderers-basic/src/definitions/logic.ts`、`.zcode/`、`packages/flux-test-server/.vitest/` 是并发会话内容，禁止触碰；收尾确认零波及。
- **零重排纪律**：token 值改写仅限字面色 → `var(--token)`/`hsl(var(--token))` 值替换与 page-scope token 声明新增；**禁止 re-indentation / 格式化 churn**（WI19–WI23 先例：层块内不重缩进；diff 必须可逐行 review）。
- screenshots 永不是 pass/fail 判据；判据一律 `getComputedStyle`/ratchet exit code。

## Phase 1 — 分类证据固化与规范认可清单契约

Targets: `docs/audits/style-system-refactor/wi24-literal-color-token-convergence.md`（新审计快照骨架）、`_tmp/wi24/`
Skill: none

- [x] (Add) 固化 per-family 分类表入审计快照 §1：每个家族标注 消费位/声明位/规范认可 类别 + 证据（本计划 Current Baseline 表为起点，executor 以 live 重跑确认数字后落盘）。
- [x] (Decision) 规范认可清单五类 (a)–(e) 定稿（Goal 2 的 family→类别映射逐条写入审计快照 + `styling-system.md` 新节；每类附代表性文件/符号证据）。备选"全部当债务追"已被否：canvas palette/syntax theme/页面冻结主题按 owner 契约本就是合法字面色（theme-compatibility.md Renderer Ownership Rules / replica 契约），追之即视觉回归。（执行注：五类定稿为 (a)–(f) 草案 + 新增 (g) live public-override fallback 类，见审计快照 §2；owner-doc 新节文案待 Phase 6 与阈值裁决一并落盘。）
- [x] (Fix) **live 消费位/声明位重算与逐条 reconcile**：以语句级分类（每条 declaration 计一次，非起草期行级启发式）重跑目标家族全部 step-level 数字（styles.css / designer-theme / code-editor / replication / mobile / ai / industrial / theme-tokens 等），Phase 1 审计快照 §1 表更新为 ground truth；**Phase 2 起以重算表为准，禁止把起草期 24/31/18 等数字当实况**。冻结阈值条款（≤ 2361）不受重算影响——该锚点基于 family 总量与 metric 总数，非逐文件启发式。（执行注：重算推翻锚点的可迁移前提，见审计快照 §3——≤ 2361 在零视觉变更前提下不可达，Phase 2+ 阻塞待裁决。）
- [x] (Decision) **re-adjudication（coordinator 裁决，2026-12-20）**：≤ 2361 锚点被 ground truth 推翻（消费位 292；~75 live override fallback + ~110 单点 chrome 不可迁移）——按选项 (ii) 改判：范围 = 诚实可迁移全集（F1/F2/D + 零消费者词汇删除），永久类 (g)/(h) 登记，冻结阈值改为 live 实测（预期 ≈ 2486），≤ 2361 志向移交 WI26（二选一条款见 Goals/Deferred）。本 Decision 即裁决记录完成。
- [x] (Proof) live `node scripts/check-style-system-ratchet.mjs --json` 输出 2561 精确相等（起跑锚点）；分类表数字与 live 一致。

Exit Criteria:

- [x] 分类表 + 认可清单落盘（审计快照 §1/§2——ground truth 292 + (a)–(g) 类定稿；(h) 单点类与 owner doc 新节文案在 Phase 5/6 落盘）
- [x] ratchet 门禁仍绿（Phase 1 零代码改动；`pass style-ratchet 20261220T041722Z exit=0`）
- [x] No log entry required（决策并入计划与 Phase 6 统一日志）

## Phase 2 — F1：死全局 fallback 删除（−9）

Targets: `packages/flux-renderers-mobile/src/styles.css`、`packages/flux-renderers-industrial/src/editor/styles.css`、`packages/flux-renderers-ai/src/styles.css`、`packages/report-designer-renderers/src/report-field-panel.css`、`packages/flux-react/src/default-spacing.css`、`packages/flow-designer-renderers/src/designer-theme.css`（审计快照 §1 F1 清单为准）
Skill: none

- [x] (Fix) 逐条删除 F1 清单中的死 fallback（`var(--token, <字面色>)` 形式）：每条删除前双证——(1) 全仓非测试 grep 证明该 override token **零声明位**（standalone host 从未定义它）；(2) 该 token 不在任何 host/page-scope override API 契约内（plan-475 fallback 契约族排除——与 (g) 类的边界逐条记录在审计 §3）。任一证据不成立即留在 (g) 类登记，不删。
- [x] (Proof) 删除面 computed probe（真实 Chrome，`_tmp/wi24/`，runId + sourceHash）：受影响渲染器挂载面 before/after 0 差异（零消费者 → 值恒等）；`node scripts/check-style-system-ratchet.mjs --json` literalColorTokens −9（实测为准）；受影响包测试绿。

Exit Criteria:

- [x] F1 清单逐条落地（删/留 (g) 二态各有 grep + 契约边界证据，零静默）
- [x] probe 0 差异；literalColorTokens −9（live 为准）；受影响包测试绿
- [x] No owner-doc update required（Phase 6 统一文档同步）

## Phase 3 — F2：replication.css 同文件死 fallback 删除（−21）+ 零消费者词汇删除

Targets: `apps/playground/src/complex-pages/shared/replication.css`、`apps/playground/src/styles-theme-utilities.css`
Skill: none

- [x] (Fix) `replication.css` F2（−21）：删除同文件内**死 fallback**——fallback 指向的 `--repl-*` token 在同文件已有 live 声明（fallback 永不可达）；逐条 probe（消费面 light/dark before/after `getComputedStyle` 相等）后删除。WI18 登记的 7 条 replication keep-unlayered/waiver 规则不触碰层归属；fallback 删除仅改值文本。
- [x] (Fix) `styles-theme-utilities.css`：**删除零消费者 `theme-card` / `nop-glass-card-glow` 词汇**（WI18 Follow-up 承接），删除前 grep 证明零消费（全仓非测试引用），删除后 playground 四象限（classic/glass × light/dark）computed probe 证明相关面零差异。
- [x] (Proof) before/after computed probe（runId + sourceHash）：replication 消费面 + playground 四象限 0 差异；literalColorTokens 累计 −30（F2 ~23 occurrences，live 为准）；`pnpm --filter @nop-chaos/flux-playground test` 绿。

Exit Criteria:

- [x] F2 死 fallback 逐条落地（probe 证明 fallback 永不可达）；零消费者词汇已删且 probe 等价
- [x] probe 0 差异；playground 测试绿
- [x] No owner-doc update required

## Phase 4 — D：可去重消费位收敛（~40 gross）

Targets: 审计快照 §1 D 清单（多消费位同值同视觉角色字面色所在文件——playground shell、designer-theme、mobile、ai、calendar、print-designer 等，Phase 1 表为准）
Skill: none

- [x] (Fix) D 清单逐组收敛：≥2 处同值同视觉角色的消费位——有 theme-tokens 语义等价者改 `var(--token)`（HSL-channel 用 `hsl(var(--token))`，full-color 用 `var(--token)`，M1-WI4 消费规则）；无语义等价者去重为页/包 scope token（页命名空间 `--<prefix>-*`，仅非全局 scope 声明，M1-WI4 契约）。**单点、live-override fallback、单色差微变体不进 D**（留 (g)/(h) 登记）。
- [x] (Decision) 每组"改写 vs 保留"裁决逐条记录（审计快照 §3 表：规则/色值/裁决/证据 runId）；每处改写 before/after computed probe 逐属性相等（改声明值 = 视觉变更面，probe 不等即回退走保留登记）。
- [x] (Proof) before/after computed probe（真实 Chrome，light/dark，hover 面按 WI22 教训采样）；literalColorTokens 按实测下降（D 净减 = gross − 新声明数，预期净 ~30，live 为准）；受影响包测试绿。

Exit Criteria:

- [x] D 清单逐组落地（改写/去重/保留三态各有记录，零静默）；probe 0 未批准差异
- [x] 受影响包测试全绿；ratchet literalColorTokens 按实际降幅下降
- [x] No owner-doc update required

## Phase 5 — 永久类登记定稿与剩余终表（WI26 交接物）

Targets: `docs/audits/style-system-refactor/wi24-literal-color-token-convergence.md`（§2/§3/§4 终稿）、`packages/theme-tokens/src/styles.css`（核验零改动预期）
Skill: none

- [x] (Decision) 永久类登记定稿（审计快照 §2/§3 终稿）：(a)–(f) 既有类 cons/decl 位置逐条核对；**(g) live public-override token fallback ~75 条逐条登记**（token 名/文件/plan-475 契约指针/零声明位 grep 证据）；**(h) 单点规范认可 chrome ~110 条按文件分组登记**（代表性证据即可，逐条清单入审计附件）。每类附"为何永久"一句（视觉/契约破坏论证）。
- [x] (Proof) 剩余终表（审计快照 §4）：本计划后 literalColorTokens 的 family × count × 类别（(a)–(h) + 声明位）分布终表 = **WI26 终局门禁的直接输入**（永久豁免 vs 债务）；theme-tokens `styles.css` 四象限 token 值 probe（WI18 先例方法，预期零改动零差异）+ `pnpm --filter @nop-chaos/theme-tokens test` 绿。

Exit Criteria:

- [x] (a)–(h) 八类登记定稿（(g)/(h) 为新类，逐条/分组证据落盘）；剩余终表落盘
- [x] theme-tokens 零改动核验 + probe 等价；测试绿
- [x] No owner-doc update required（Phase 6 统一同步）

## Phase 6 — 阈值冻结、台账/文档同步、审计与验证收口

Targets: `scripts/baselines/style-system-ratchet-baseline.json`、`scripts/__tests__/check-style-system-ratchet.test.ts`、`docs/architecture/styling-system.md`、`docs/architecture/theme-compatibility.md`、`docs/audits/style-system-refactor/wi24-literal-color-token-convergence.md`、`docs/logs/2026/`、`_tmp/wi24/`（删除）
Skill: none

- [x] (Fix) WI2 ratchet 基线**一次** `node scripts/check-style-system-ratchet.mjs --update-baselines --note`（UTC 日期 + 实测 `136/18/31/1862/2561/0/0 → <实测新值>/…` + M2-WI24 理由含 F1/F2/D 分类），保留 `reRegistrationNotes` 既有审计指针；**冻结值 = 关闭时 live 实测值（预期 ≈ 2486，区间 2476–2496；live governs，无硬性下限门——≤2361 起草锚点已按 re-adjudication 移交 WI26，见 Goals/Deferred）**；只收紧一次。
- [x] (Fix) `check-style-system-ratchet.test.ts` 若有 literalColorTokens 相关字面量断言等义更新（对账测试以 live 为准，负例 fixtures 保持有效）。
- [x] (Fix) owner docs 同步：`styling-system.md` Guardrail Settlement 节新增"字面色规范认可清单（M2-WI24）"小节（(a)–(h) 八类定义 + 剩余 family 终表指针 + WI26 二选一裁决条款）；`theme-compatibility.md` token 契约节补一句消费位改写先例与 (g) 类 fallback 契约指针（M1-WI4/plan-475 契约不变）。
- [x] (Add) 审计快照终稿：§1 分类表、§2 (a)–(h) 八类认可清单、§3 裁决表（含 ≤2361 falsification receipt）、§4 剩余终表、§5 与计划期望值 deviation、§6 人类走查材料（改写面 wide/narrow × light/dark 截图对比，非判据）。
- [x] (Proof) 全量验证：`pnpm typecheck`、`pnpm build`、`pnpm lint`、`pnpm test:scripts`、受影响包测试、`pnpm check`（零新增红）；`node tools/plan-status.mjs --check` 干净；`node scripts/check-style-system-ratchet.mjs` 输出与冻结基线精确相等；`style-system-baseline --visual compare` exit 0、零 tag 变化（预期纯等价改写，无重基线）；`_tmp/wi24/` 删除；工作树零波及并发会话文件。
- [x] (Proof) record-note 评估：是否需要 `docs/bugs/`/`docs/lessons/` 条目，结论记入 closure 日志条目；`docs/logs/` M2-WI24 聚合条目。

Exit Criteria:

- [x] 冻结阈值 = live 实测（预期 ≈ 2486）且基线/对账测试/门禁三者一致全绿
- [x] owner docs/审计快照/日志落盘；`_tmp/wi24/` 已删
- [x] 全量验证命令 exit 0；`plan-status --check` 干净

## Test Strategy

- Tier: **Should have tests**（CSS/文档 token 值改写，无新业务逻辑；行为判据以既有门禁 + computed probe 为主）。
- Surfaces: (1) `scripts/__tests__/check-style-system-ratchet.test.ts` live 树 + 对账用例（ratchet 基线冻结后 live 精确相等）；(2) 真实 Chrome computed probe：每 phase 目标面 before/after 全属性矩阵（light/dark，必要时 hover 采样——WI22 教训），0 未批准差异；(3) `theme-card`/`nop-glass-card-glow` 删除前后四象限 probe；(4) 受影响包单测 + `pnpm check`；`--visual compare` 作既有 spec 的等价复核（本 WI 不新增 spec）；截图永不是判据。

## Closure Process

- (Decision) 执行：独立 executor subagent 冷启动读本计划 + owner docs 实施，逐 phase 勾选，不自审自批。
- (Decision) 收口：独立 closure auditor subagent（≠ executor、≠ drafter）按 Fresh Context 三件套（计划 + diff 摘要 + 验证输出）审计至 pass，写 `## Closure` dispatch/accepted 收据；`node tools/plan-status.mjs --check` 干净后方可交付（`tools/commit-plan.mjs` 由 coordinator 显式触发）。
- (Decision) coordinator 收口注记：audit 通过后 tick roadmap WI24（唯一 roadmap 写入）；**对齐 WI25/WI26 行计数文本**（WI25 行 `arbitraryUtilityTokens 1862`、WI24 交付后 roadmap 头部 literalColorTokens 现值、M2 头部"最后更新"行按实测同步，不改边界）；WI26 起草输入 = 本计划审计快照 §2/§4（永久豁免 vs 债务终表）。
- (Decision) **roadmap 措辞对齐（re-adjudication closure note，coordinator 在 tick 时执行）**：roadmap WI24 行 "Deliverable: ratchet 阈值显著下降" 按裁决现实对齐——实测诚实净减 ≈ −75（2561 → 实测 ≈2486）vs 起草期错误锚点 2361，**两个数字都保留在本计划与审计快照 §3 中作为 trail**；roadmap 行仅文字对齐（不改边界、不放宽 deliverable 语义——"显著下降"以 −75/−75.9‰ 实测与永久类登记共同兑现）。

## Deferred But Adjudicated

### 起草期 ≤ 2361 阈值志向的剩余差值（2561 − 2486 ≈ 75 中 F1/F2/D 未覆盖的 live fallback/chrome 部分）

- Classification: `out-of-scope improvement`（永久类 (g) live override fallback ~75 + (h) 单点 chrome ~110 属契约/视觉既定事实，非本计划可迁移债务）
- Why Not Blocking Closure: Phase 1 ground truth（审计 §3）证明零视觉变更前提下不可达；强迁即 host-override API 破坏或视觉回归。本计划按 re-adjudication 选项 (ii) 承接诚实可迁移全集。
- Successor Required: `yes`（WI26 终局裁决二选一：接受 (a)–(h) 永久类为终态门禁豁免，或另立 successor token work item；reopen trigger = WI26 起草）

## Verification

- pass plan-status 20261220T041722Z exit=0 payload=8bfa83e88337dbfc2e8639d5d5c87a70723deff81cef9c4d5e89ecaa6f7f1755
- pass style-ratchet 20261220T050540Z exit=0 payload=8bfa83e88337dbfc2e8639d5d5c87a70723deff81cef9c4d5e89ecaa6f7f1755
- pass typecheck 20261220T050540Z exit=0 payload=8bfa83e88337dbfc2e8639d5d5c87a70723deff81cef9c4d5e89ecaa6f7f1755
- pass build 20261220T050540Z exit=0 payload=8bfa83e88337dbfc2e8639d5d5c87a70723deff81cef9c4d5e89ecaa6f7f1755
- pass lint 20261220T050540Z exit=0 payload=8bfa83e88337dbfc2e8639d5d5c87a70723deff81cef9c4d5e89ecaa6f7f1755
- pass test-scripts 20261220T050540Z exit=0 payload=8bfa83e88337dbfc2e8639d5d5c87a70723deff81cef9c4d5e89ecaa6f7f1755
- pass affected-tests 20261220T050540Z exit=0 payload=8bfa83e88337dbfc2e8639d5d5c87a70723deff81cef9c4d5e89ecaa6f7f1755
- pass visual-compare 20261220T050540Z exit=0 payload=8bfa83e88337dbfc2e8639d5d5c87a70723deff81cef9c4d5e89ecaa6f7f1755
- pass style-ratchet 20261220T041722Z exit=0 payload=8bfa83e88337dbfc2e8639d5d5c87a70723deff81cef9c4d5e89ecaa6f7f1755
- payload 8bfa83e88337dbfc2e8639d5d5c87a70723deff81cef9c4d5e89ecaa6f7f1755 base=4f2a80070fb9b1e3eb7f63b0a159511711b0d02c paths=["apps/playground/src/complex-pages/__tests__/replica-remaining-contract-registry.ts","apps/playground/src/complex-pages/shared/replication.css","apps/playground/src/flow-designer-nodes.css","apps/playground/src/styles-theme-utilities.css","apps/playground/src/styles.css","packages/flux-renderers-ai/src/styles.css","packages/flux-renderers-scheduling/src/calendar/calendar.css","docs/architecture/styling-system.md","docs/architecture/theme-compatibility.md","docs/audits/style-system-refactor/wi24-literal-color-token-convergence.md","docs/logs/2026/12-20.md","docs/plans/style-system-refactor/m2-wi24-literal-color-token-convergence-plan.md","docs/roadmaps/style-system-refactor-roadmap.md","scripts/baselines/style-system-ratchet-baseline.json"]

## Execution

- Executor: wi24-executor
- 2026-12-20: Phase 1 完成。live `collectStyleMetrics()` 起跑锚点 2561 精确相等；语句级重算（逐 declaration 分类，`_tmp/wi24/probe-classify.mjs`）落盘审计快照 §1 ground truth：目标家族消费位合计 **292**（非起草期 ~333；styles.css 12 / designer-theme 19 / code-editor 3 / canvas-styles 0 / diff-view 0-cons）。关键发现：cons 中 ~75 条为**故意不声明的公共 override token 的 live fallback**（mobile/industrial-editor/report/code-editor/spacing + flow-nodes fd fallback；全仓 grep 证明零声明位，删除即 standalone-host 视觉破坏、组件 scope 声明即 host-override API 破坏），~110 条为单点规范认可 chrome；诚实可迁移上限 ≈ −75 → 最优实测 ≈ 2486。**冻结门禁 ≤ 2361 在零视觉变更前提下算术不可达**（即使违约删 fd/override fallback 也仅 ≈ 2431）——按计划冻结条款本计划不得关闭、不得静默放宽阈值，未运行任何 `--update-baselines`。Phase 2–6 阻塞，待 coordinator 对阈值/范围裁决（审计快照 §3 三个选项）；无 `## Closure` 写入，roadmap WI24 未 tick，工作树零波及并发会话文件。
- 2026-12-20（续）: re-adjudication（选项 ii）下达后 Phase 2–6 执行完毕。**Phase 2 F1**：死全局 fallback 删除 8 处（theme-utilities `--surface-*`/`--border-surface` ×4、calendar `--surface-overlay` ×2 + `--shadow-md`、ai `--shadow-xs`）；Phase 2 目标清单中 mobile/industrial-editor/report/default-spacing/code-editor 全部 grep 证明 token 零声明位（live fallback）→ 按 Fix 条款留 (g) 类登记不删。**Phase 3 F2 + 词汇**：replication 同文件死 fallback 21 处删除；`theme-card`（含 hover + `@supports` 块）/`nop-glass-card-glow` 零消费者复核后删除，registry 移除 `theme-card`/`nop-glass-card-glow`/`shadow-none` 三条目（`shadow-none` 仅存在于被删复合选择器中，5 个 schema consumer 由 Tailwind core 同名 utility 覆盖）。**Phase 4 D**：replication 34 chrome 位 → 15 个 `--repl-chrome-*`（声明于 `.repl-*-shell` 页 scope）；`--page-node-shadow`（flow-nodes ×4 位）/`--page-dt-muted`（×2）/`--page-lift-shadow`（theme-utilities ×2）声明于 `.nop-theme-root` shell scope；`--ai-float-shadow-dark`/`--ai-bubble-shadow-dark`/`--calendar-panel-shadow` 组件 scope；print `#999` ×6 D 候选被否（无保证公共祖先 scope）→ (a)-print 登记；ai marquee `#000` mask 为单 declaration 双 property 不构成 D 组 → (h) 登记。**Phase 5**：(a)–(h) 八类登记 + family × count 终表落盘审计快照 §2/§4；theme-tokens 零改动核验 + 测试绿（43/43）。**Phase 6**：基线一次 `--update-baselines --note` 冻结 **`136/18/31/1862/2496/0/0`**（= 预期区间 2476–2496 上界；live exact-equal，后续门禁 exit 0）；对账测试为 fixture 级断言、无 live 值字面量需更新；owner docs（styling-system Guardrail Settlement 新增 M2-WI24 bullet + 字面色规范认可清单节、theme-compatibility token 契约节新增 M2-WI24 消费先例与 (g) fallback 契约指针）。**行为判据**：241 面 computed probe（真实 Chrome flux-test-server，base-url localhost:4321）before/after 0 CSS 因果差异——唯一 delta（scheduling-calendar `calendar-event` background amber→red）经反事实 stash 复测证明为时间驱动 demo 数据而非本计划改动；`style-system-baseline --visual compare` exit 0 零 tag 变化。**全量验证**：typecheck/build/lint/test:scripts/`pnpm check`（零新增红，仅既有注册豁免打印）/playground 测试（795 passed + 4 既有 deepseek-harness-console-css 红——stash 反事实验证为 worktree 既有红，与本计划无关）/ai 983/scheduling 1135/theme-tokens 43 全绿；`plan-status --check` 干净（receipt integrity PASS）。`_tmp/wi24/` 已删除；`flux-guide/**`、`logic.ts`、`.zcode/`、`.vitest/` 零波及；未 stage/commit；roadmap WI24 未 tick；`## Closure` 未写入。

## Closure

- dispatch audit #audit-wi24-closure-20261220-0f9cca0e to wi24-auditor
- accepted #audit-wi24-closure-20261220-0f9cca0e ownership=whole-files payload=8bfa83e88337dbfc2e8639d5d5c87a70723deff81cef9c4d5e89ecaa6f7f1755: Independent closure audit PASS. Auditor re-ran all gates on fresh context: `check-style-system-ratchet.mjs` exit 0 exact-equal `136/18/31/1862/2496/0/0` (frozen 2026-12-20, one `--update-baselines --note`); `pnpm test:scripts` 378 passed / 2 skipped; playground 795 passed + exactly the 4 registered deepseek-harness-console-css stale-regex reds; `plan-status --check` receipt integrity PASS with only the closure-acceptance gate open; `pnpm check` exit 0 (one transient concurrent-session ENOENT race during the first run, not reproducible). Arithmetic independently verified with the ratchet's own `countLiteralColors()`: per-file deltas +5/−10/−42/−10/−5/−3 = −65 (2561→2496), within the sanctioned 2476–2496 re-adjudication range; F1 −8 / F2 −21 / vocab −3 / D net ≈ −34 / new declarations +23 reconcile to it. 241-face real-Chrome computed probe: 0 CSS-caused diffs (calendar amber→red delta proven time-driven via stash counterfactual); `--visual compare` exit 0, zero tag changes. Diff review: deletions are dead fallbacks / zero-consumer vocabulary only (`theme-card`, `nop-glass-card-glow`, `shadow-none` registry entry with Tailwind-core coverage note); dedupe rewrites are `var(--token)` forms with non-global page/component-scope declarations; no re-indentation churn, no selector/layer changes. The (a)–(h) sanctioned-constants register (incl. (g) = plan-475 live public-override fallbacks, (h) single-point chrome) is finalized in audit §2 + styling-system.md new section and consistent with the theme-compatibility contract — WI26-ready as the terminal-gate exemption input. Minor non-blocking doc nits recorded in audit §5.5 wording (new-declaration count phrasing) and §3 calendar delta cell (family-vs-file before-value); governing numbers (2561→2496, −65, freeze, probes) are all truthful and live-verified. Scope clean: roadmap WI24 unticked, worktree unstaged, `_tmp/wi24/` absent, concurrent-session files untouched by WI24. Coordinator may now tick the roadmap and trigger delivery.

## Draft Review Record

- dispatch review #review-20261220-m2-wi24-literal-color-token-convergence-plan-1-d2e6b9c4 to wi24-reviewer
- 2026-12-20：iteration 1，共识 changes-required #review-20261220-m2-wi24-literal-color-token-convergence-plan-1-d2e6b9c4
  采纳：sundial JSON 364→371（补 todo-dialog 7）；per-file cons 24/31/18 降级为起草期启发式并新增 Phase 1 statement-level live 重算步骤（审计 §1 落 ground truth，≤2361 条款不受影响）；Prereqs 补零重排纪律。
- dispatch review #review-20261220-m2-wi24-literal-color-token-convergence-plan-2-e8a1c5f3 to wi24-reviewer
- 2026-12-20：iteration 2，共识 pass #review-20261220-m2-wi24-literal-color-token-convergence-plan-2-e8a1c5f3
  re-adjudication 修订（2026-12-20，coordinator 指示，drafter 执行）：executor Phase 1 ground truth（runId `20261220T041722Z`，审计快照 §3）证伪起草期 ≤2361 锚点 → 范围改判选项 (ii)：Current Baseline falsified 数字改写为 292 ground truth；Goals 改为 F1(−9)/F2(−21)/D(~40 gross) 全集 + 零消费者删除 + (g)/(h) 永久类登记；冻结条款改为 live 实测（预期 ≈2486，区间 2476–2496）+ WI26 二选一移交条款；Phase 2–5 重构为 F1/F2/D/登记四段（总数仍 6 phase）；新增 roadmap "阈值显著下降" 措辞对齐 closure note；Deferred 登记 ≤2361 志向（successor = WI26）。修订完成后回送 wi24-reviewer 复审。

- dispatch review #review-20261220-m2-wi24-literal-color-token-convergence-plan-2-7c4f0a1d to wi24-reviewer
- 2026-12-20：iteration 3，共识 pass #review-20261220-m2-wi24-literal-color-token-convergence-plan-2-7c4f0a1d
  两处 wording nit（D 净 ~45→~30 口径统一；F2 sites/occurrences 统一 ~23 occurrences）由 coordinator 直接修正。
