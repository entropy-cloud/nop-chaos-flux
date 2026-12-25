---
status: active
mission: control-contracts
work-item: M3-WI11
verify: [anchors, guide, docs, format, focus]
---

# 2026-12-21 WI11 逐族可访问性契约文档计划

> Source: `docs/roadmaps/control-contracts-roadmap.md` M3-WI11
> Related: `docs/testing/wcag-2.1-aa-baseline.md`、`docs/testing/focus-management-ledger.md`、`docs/references/ui-interaction-review-checklist.md`、`docs/architecture/renderer-markers-and-selectors.md`

## Current Baseline

- **既有 a11y 基线已存在，不新建竞争基线**：
  - `docs/testing/wcag-2.1-aa-baseline.md` 是标准 + 机械保障 + gap registry + 新 renderer 验收要求；其 Registered gaps 第三行是 **“No cross-package consistency check for aria contracts (aria-usage density varies 12–72 files per package without a semantic audit)”**（owner doc 现状；本 WI 只补逐族契约文档，不建机器 aria 审计/不改 axe）。
  - `docs/testing/focus-management-ledger.md` 拥有 68 个 `packages/ui/components/ui` 原语文件机械 focus 分类（`check:focus-ledger` 生成表）；文档明确 renderer 族经 ui 原语继承、不单独枚举，现有已知差距 = focus-visible 缺失清单/use-surface-focus-wrap hook。
  - `docs/references/ui-interaction-review-checklist.md` 是通用交互评审清单（§6.5 跨端与可访问性已有简项，但无逐族 a11y 契约/角色/键盘/焦点/播报索引）。
  - 机械保障：jsx-a11y lint（`pnpm lint`）、canvas wrapper a11y scanner（`check:scanner-baselines` 中 `find-canvas-wrapper-a11y-gaps` 基线 0）、axe baseline（`tests/e2e/flux/a11y-axe-baseline.flux-spec.ts` + `tests/e2e/__fixtures__/axe-baseline.json` ratchet）、scheduling package AA plan、focus ledger check；本 WI 不改这些门禁。
- **已有 a11y 契约范例/证据来源**：
  - `docs/architecture/renderer-markers-and-selectors.md:77-84` 的 canvas/scene-graph wrapper 契约：`role="application"` + i18n `aria-label`，同族 runtime/editor 一致（`docs/bugs/78`、`docs/plans/2026-08-08-1527-2`）；flow-designer canvas roots `role="button"` 见 `docs/architecture/flow-designer/design.md`。
  - 4 个已有 a11y 节的组件文档：`docs/components/context-menu/design.md:45-51`（shell roving 方向键 + Enter、`role="menu"`/原生 button `role="menuitem"` 与 disabled）、`docs/components/carousel/design.md:49`（指示点 i18n `aria-label`）、`docs/components/scope-debug/design.md:72-75`（展开按钮 keyboard + `aria-expanded`，JSON 静态无焦点）、`docs/components/tree/design.md:261-272`（`role="tree"/"treeitem"`、roving tabIndex、Enter/Space 展开、`aria-expanded` 与焦点同一元素、`aria-multiselectable` 仅发布）。
  - 其余散点证据待 executor 核实并引用 owner 文档/code：`table/design.md`（row drag `role=button`+键盘 ArrowUp/Down、resize handle `role=separator`+`aria-orientation`/键盘步进、`aria-busy` loading、sort/filter/selection 行交互、row click Enter/Space），`select/design.md`（loading role=status/error role=alert、combobox 原语、`aria-expanded`），`input-tree/design.md`（`role=tree`+`aria-activedescendant`+roving）、`kanban/design.md`（resize handle `role=separator`/aria-valuenow/min/max/orientation/label）、`calendar/design.md`（exportError role=alert）、`alert`/`carousel` 等；mobile 控件（action-sheet/wheel-picker/floating-panel/notice-bar/image-viewer/number-keyboard）与 AI（message/streaming/tool-call/sender）需按 live source/design 提取，无证据处标为 gap 而非臆造。
- **范围排除**：不纳入 `dom-structure-audit-roadmap.md` W8 画布 a11y 既有债务与已完成计划范围；不重做 scheduling AA plan 已 remediation 清单；不改 UI 原语 focus ledger 生成表；不要求 repo-wide AA 声明。
- 当前工作树存在并发脏文件（如 flux-guide markdown 修改），本 WI 不触碰；docs-only。

## Goals

- 新建 `docs/testing/a11y-family-contracts.md`（挂在 `wcag-2.1-aa-baseline.md` 之下，不建竞争基线）：逐族定义 **role/名称、键盘交互、焦点归属、状态/播报（aria-live/status/alert）、证据 owner/tests、已登记 gap/豁免**；至少覆盖 11 族（按本仓 renderer 家族/交互模型，不按每 type 重复）：
  1. 结构/layout（page/container/flex/fragment/loop/recurse/grid/collapse 等非交互或轻交互容器；landmark/heading 语义、child passthrough）。
  2. 内容/反馈/展示（text/icon/badge/empty/progress/spinner/alert/card/image/video/audio/stat/result/JSON viewer 等；alt/status/alert/aria-hidden 装饰图标）。
  3. 动作与基本交互（button/toggle/button-group/dropdown/command/pagination/links；native button/keyboard triggers）。
  4. 浮层/surface 族（dialog/drawer/sheet/popover/tooltip/dropdown-menu/context-menu/hover-card；Base UI focus trap、role/menu/tooltip、Escape/outside/topmost、`useSurfaceFocusWrap`、关闭后返回焦点、`aria-expanded`）。
  5. 标量表单字段（input-\*/textarea/input-number/date 控件/date-range/period/input-color/slider/rating/switch/verification-code/cron-editor/code-editor/markdown-editor 等；label 关联、错误/提示 aria-describedby、aria-invalid/required/readonly/disabled、roving/native）。
  6. 选项/选择族（select/combobox、checkbox-group、radio-group、button-group-select、toggle-group；roles/aria-checked/selected、方向键、dict 状态 loading/error role）。
  7. 复合/高级字段（input-tree/tree-select/picker/transfer/condition-builder/upload/input-file/input-image/array-field/object-field/key-value/tag-list；tree roles/aria-activedescendant、dialog trigger、upload status/error feedback、重复行删除标签）。
  8. 数据展示与集合（table/crud/list/tree/chart/sparkline/stat-tile；table roles/sort/filter/selection/expand/row click keyboard、aria-sort/aria-busy、分页、图表替代文本/canvas 豁免、tree roving）。
  9. 调度/工业/画布工作台（gantt/kanban/calendar/barcode-input/scada/three/flow-designer/designer/report/spreadsheet/word editor；application wrapper、role separator handles、键盘替代、既有 exemptions）。
  10. 移动端族（action-sheet/wheel-picker/floating-panel/image-viewer/number-keyboard/notice-bar/pull-refresh/swipe-cell/infinite-scroll；touch target、keyboard/tab/aria、scroll lock、focus return）。
  11. AI 族（ai-message-list/ai-bubble/ai-sender/ai-conversations/tool calls/HITL/feedback；aria-live/streaming announcement、status rows、labels、focus/Enter-to-send、tool status）。
  - 每族必须给出 `当前 live 契约`（有 source/doc/test 证据并标路径/行号或文件）、`已登记 gap`（无证据/未实现/待复核）与 `验收检查点`，不得把未核实能力写成已实现；引用 owner 文档/测试/代码，不复制长段。
- 在 `docs/testing/wcag-2.1-aa-baseline.md` 更新 Registered gaps 第三行与 New renderer acceptance/相关索引：登记逐族契约文档已落位（WI11），同时诚实保留“无跨包语义一致性自动检查”这一机械 gap（不谎称已自动化），并把新页加入机制/基线引用。
- 在 `docs/testing/focus-management-ledger.md` 加“renderer family focus ownership”短节：ui 原语继承、custom surface focus wrap、roving focus 族（tree/input-tree/grid 等）指针到新族契约；**不修改生成表**、不改 `check:focus-ledger`。
- 在 `docs/references/ui-interaction-review-checklist.md` §6.5/相关位置增加逐族 a11y 评审入口与检查点指针（不重复族契约表）。
- 记录聚合日志并跑通文档校验；不改代码/门禁/计划外文档。

## Non-Goals

- 不修改任何 renderer/UI 代码、ARIA 属性、键盘行为、focus 样式、CSS；不新增/修复 axe 违规；不跑 axe e2e 变更。
- 不建新的 a11y 基线或替代 `wcag-2.1-aa-baseline.md`/`focus-management-ledger.md`；不重复生成 focus ledger 表。
- 不实现跨包 aria 语义自动检查/parity gate（保留为 baseline 已知 gap；本 WI 只提供逐族契约文档，便于未来机器化）。
- 不重开 `dom-structure-audit-roadmap.md` W8 画布债务、已完成 scheduling AA plan 或组件已裁定 a11y豁免。
- 不逐 169 type 写独立 design doc；按族契约，具体组件细节引用已有 owner docs。
- 不改 `docs/architecture/renderer-markers-and-selectors.md` 等既有架构文档（只引用）；不触碰并发脏 flux-guide 文件与 `docs/analysis/`。

## Test Strategy

- Tier: **Not applicable** — docs-only contract documentation; no runtime behavior or code change.
- Verification: `anchors`（`node scripts/check-active-doc-code-anchors.mjs`）、`guide`（`pnpm --dir flux-guide run audit`）、`docs`（`node scripts/check-docs-garbled.mjs`）、`format`（scoped prettier --check all changed files）、`focus`（`pnpm run check:focus-ledger`）；另人工 proof grep 核对每族表存在/证据引用/无臆造陈述。

## Task Route

- Type: `verification or audit work`（docs-only 逐族 a11y 契约文档化）
- Owner Docs: `docs/testing/wcag-2.1-aa-baseline.md`、`docs/testing/focus-management-ledger.md`、`docs/references/ui-interaction-review-checklist.md`、新建 `docs/testing/a11y-family-contracts.md`
- Skill Selection Basis: 无适用 skill；按 `docs/age-guides/plan-authoring-and-execution.md` 执行。

## Infrastructure And Config Prereqs

- 无 infra prereqs；无依赖变更。
- 验证命令（`verify` 键对应）：
  - `anchors`: `node scripts/check-active-doc-code-anchors.mjs`
  - `guide`: `pnpm --dir flux-guide run audit`
  - `docs`: `node scripts/check-docs-garbled.mjs`
  - `format`: `pnpm exec prettier --check docs/plans/control-contracts/2026-12-21-2200-1-wi11-a11y-family-contracts-plan.md docs/testing/a11y-family-contracts.md docs/testing/wcag-2.1-aa-baseline.md docs/testing/focus-management-ledger.md docs/references/ui-interaction-review-checklist.md docs/logs/2026/12-21.md`
  - `focus`: `pnpm run check:focus-ledger`
- 已知并发脏文件不纳入；全量 typecheck/build/check 不在 docs-only 范围，不声称 full-green。

## Phase 1 — 逐族 a11y 契约证据盘点与文档落位

Targets: `docs/testing/a11y-family-contracts.md`
Skill: none

- [x] Proof: 先盘点 live 证据：grep/阅读 `docs/components/*/design.md` 的 a11y/aria/role/键盘/焦点/播报章节（至少已有 a11y 节的 context-menu/carousel/scope-debug/tree + table/select/input-tree/kanban/calendar/alert/dialog/drawer/form/page/button 等），阅读 `packages/` 对应 source 的 role/aria-label/aria-\* / keyboard handlers / focus traps / aria-live；记录每族证据路径（用于契约表引用）与无证据 gap 清单。
- [x] Add: 新建 `docs/testing/a11y-family-contracts.md`（控制 <40KB；挂在 wcag baseline 下，明确非竞争基线、非 repo-wide AA 声明；结构：Purpose/Authority/Scope 矩阵/每族契约表/known gaps/exemptions/评审验收/related docs）。至少 11 族覆盖见 Goals；每族包含 role & name、keyboard、focus、status/announcement、evidence（file paths/tests）、registered gap/exemptions。
- [x] Decision: 对无 source/doc/test 证据的族/能力标注为 `unverified/gap`（不写成 live 实现）；canvas 豁免只引用既有 `renderer-markers-and-selectors.md:77-84`/W8 政策与已有证据，不扩写新豁免；scheduling 引用既有 AA plan 结果而不重复完整清单。
- [x] Proof: 逐族核对新文档证据引用真实存在（path grep）；运行 `node scripts/check-active-doc-code-anchors.mjs` 与 `node scripts/check-docs-garbled.mjs`。

Exit Criteria:

- [x] 新文档覆盖全部 11 族且每族有 role/keyboard/focus/announcement 与 live evidence/gap 标注。
- [x] 未把未验证事项写成已实现；未新建竞争 baseline/未修改代码。
- [x] 无日志条目（聚合在 Phase 3）。

## Phase 2 — 既有基线/台账/checklist 挂接

Targets: `docs/testing/wcag-2.1-aa-baseline.md`、`docs/testing/focus-management-ledger.md`、`docs/references/ui-interaction-review-checklist.md`
Skill: none

- [x] Fix: `docs/testing/wcag-2.1-aa-baseline.md`：Registered gaps 第三行更新为“逐族 a11y 契约文档已落地 `docs/testing/a11y-family-contracts.md`（WI11）；跨包 aria 语义自动一致性检查仍 open”，并在 Scope/Mechanical guarantees/New renderer acceptance 处加短指针；不改变既有 axe/focus/canvas/AA 结论与数值/命令。
- [x] Add: `docs/testing/focus-management-ledger.md` 增加 `## Renderer family focus ownership` 短节：ui 原语继承（generated ledger scope 不变）、custom surface focus wrap（use-surface-focus-wrap）、roving focus 族（tree/input-tree/grid/tabs 等）与指针 `docs/testing/a11y-family-contracts.md`；不修改 `<!-- BEGIN GENERATED:focus-ledger -->` 表。
- [x] Fix: `docs/references/ui-interaction-review-checklist.md` 在 §6.5 跨端与可访问性/Related Documents 增加逐族 a11y 检查入口与指针（role/name、键盘、focus、状态播报三项 checklist；不复制整张族表）。
- [x] Proof: 运行 anchors/docs/format；grep 三个 owner 文档均含新页面链接且无旧“无 a11y 契约文档”误导。

Exit Criteria:

- [x] 既有 baseline/ledger/checklist 成为逐族契约入口；不新建竞争基线；生成 focus ledger 表字节不变（git diff 确认该区段未改）。
- [x] Registered gaps 对机器一致性检查仍诚实 open，文档缺口明确关闭/指向。

## Phase 3 — 日志与最终验证

Targets: `docs/logs/2026/12-21.md`
Skill: none

- [x] Add: 在 `docs/logs/2026/12-21.md` 顶部追加 WI11 聚合收口记录（11 族契约文档、owner 挂接、gap 诚实状态、验证结论）。
- [x] Proof: 运行 `anchors`、`guide`、`docs`、`format`、`focus` 全部 exit 0，记录五条 pass 行（带 payload）；`git status` 核对仅交付路径改动、并发脏 flux-guide 未触碰；`node tools/plan-status.mjs --check docs/plans/control-contracts/2026-12-21-2200-1-wi11-a11y-family-contracts-plan.md` 通过。

Exit Criteria:

- [x] 日志更新；五项验证全 pass 并记录。
- [x] 仅 docs 变更，无代码/门禁变更，无 full-green 声明。

## Delivery Paths

- `docs/plans/control-contracts/2026-12-21-2200-1-wi11-a11y-family-contracts-plan.md`
- `docs/testing/a11y-family-contracts.md`
- `docs/testing/wcag-2.1-aa-baseline.md`
- `docs/testing/focus-management-ledger.md`
- `docs/references/ui-interaction-review-checklist.md`
- `docs/logs/2026/12-21.md`
- `docs/roadmaps/control-contracts-roadmap.md`（仅 WI11 复选框 tick；由协调者在 closure audit 通过后写入，tick 不参与 payload digest）

## Draft Review Record

- dispatch review #review-ccwi11-20261221-1-5d406f36 to wi11reviewer
- 2026-12-21：iteration 1，共识 accepted #review-ccwi11-20261221-1-5d406f36
  - 独立复审接受；执行注意 minor：focus ledger live count=69 非 68（勿在新文档写 68）；select/table 的 aria-expanded/aria-sort 等以 source 证据引用，无 owner doc 证据处标 gap；family 8/9 显式纳入 graph/map/pivot/dashboard/print renderers 或标明 subordinated。

## Closure Findings

## Verification

- payload 3ca2fc99c339fb9b847ad9b5e22a39d90fd8cc6dade1561d427d6da767207d58 base=0c9563d1514120c45f0eb3024379c5f2f25235fd paths=["docs/logs/2026/12-21.md","docs/plans/control-contracts/2026-12-21-2200-1-wi11-a11y-family-contracts-plan.md","docs/references/ui-interaction-review-checklist.md","docs/roadmaps/control-contracts-roadmap.md","docs/testing/a11y-family-contracts.md","docs/testing/focus-management-ledger.md","docs/testing/wcag-2.1-aa-baseline.md"]
- pass anchors ccwi11-20261221-anchors exit=0 payload=3ca2fc99c339fb9b847ad9b5e22a39d90fd8cc6dade1561d427d6da767207d58
- pass guide ccwi11-20261221-guide exit=0 payload=3ca2fc99c339fb9b847ad9b5e22a39d90fd8cc6dade1561d427d6da767207d58
- pass docs ccwi11-20261221-docs exit=0 payload=3ca2fc99c339fb9b847ad9b5e22a39d90fd8cc6dade1561d427d6da767207d58
- pass format ccwi11-20261221-format exit=0 payload=3ca2fc99c339fb9b847ad9b5e22a39d90fd8cc6dade1561d427d6da767207d58
- pass focus ccwi11-20261221-focus exit=0 payload=3ca2fc99c339fb9b847ad9b5e22a39d90fd8cc6dade1561d427d6da767207d58

## Execution

- Executor: wi11executor

## Closure

- dispatch audit #audit-ccwi11-20261221-1-a3ecdc17 to wi11auditor
- accepted #audit-ccwi11-20261221-1-a3ecdc17: 11-family a11y contracts, baseline/ledger/checklist pointers, honest open cross-package aria gap, docs-only; anchors/guide/docs/format/focus all pass payload=3ca2fc99c339fb9b847ad9b5e22a39d90fd8cc6dade1561d427d6da767207d58 ownership=whole-files

## Deferred But Adjudicated

### 跨包 aria 语义自动一致性检查

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: WI11 明确只补逐族 a11y 契约文档（挂既有 baseline）；机器级跨包 aria 语义一致性检查仍列在 `wcag-2.1-aa-baseline.md` Registered gaps，属未来独立门禁计划，本 WI 不建伪检查/不弱化既有 axe/focus 门禁。
- Successor Required: `yes` — 后续 a11y 门禁计划可基于本逐族契约设计自动化检查。
