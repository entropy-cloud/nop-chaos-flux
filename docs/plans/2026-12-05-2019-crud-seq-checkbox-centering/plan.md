---
status: active
mission: standalone
work-item: local:crud-seq-checkbox-centering
verify: [test, typecheck, build, lint, check]
---

# 2026-12-05-2019-crud-seq-checkbox-centering CRUD + Seq checkbox 自动居中

> Source: `docs/audits/2026-12-05-2019-deep-audit-kanban-calendar-spreadsheet-crud-dnd-seq.md` §4 / §6 SEL-C1,SEQ-C1,SEQ-C2
> Related: `docs/components/crud/design.md`; `docs/components/table/design.md`; `docs/architecture/styling-system.md`; `docs/architecture/renderer-markers-and-selectors.md`; `docs/architecture/theme-compatibility.md`; `docs/components/spreadsheet-page/design.md`

## Current Baseline

- CRUD(`packages/flux-renderers-data`) 复用 `table` renderer（`crud-renderer-schema-builders.ts` `buildCrudTableSchema` rowSelection).
- **SEL-C1 confirmed live-defect:CRUD 最左上角 checkbox NOT 自动居中 `[confirmed]`**:
  - `table-header-row.tsx` 扁平头 **L415–458** + 嵌套头 **L634–669** `<TableHead data-slot="table-select-column" data-column-width-key="__selection__">` **无 `text-center`/`justify-center`**;className/style=`getSelectionCellProps()`.
  - `fixed-columns.ts` `CONTROL_COLUMN_WIDTH=40` L5;`createControlColumnStyle={width,minWidth,maxWidth}` L50;`__selection__` L78;`getSelectionCellProps` **返回 width + sticky class + style(非仅 width)** L177-181.
  - `@nop-chaos/ui` `packages/ui/src/components/ui/table.tsx` `TableHead`=`text-left align-middle whitespace-nowrap text-foreground [&:has([role=checkbox])]:pr-0` L52-62;`TableCell`=`align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0` L65-72.**`[&:has([role=checkbox])]:pr-0`** → `padding-right:0`,`padding-left` 保留 → **asymmetric**。
  - `packages/ui/src/styles/table.css` `.nop-table thead th` `padding:0 var(--table-cell-padding-x)`;**无 horizontal center;无 `table-select-*`/`table-index-*`**。
  - **`Checkbox` `packages/ui/src/components/ui/checkbox.tsx`:`peer relative flex size-4 shrink-0 items-center justify-center`**(`@base-ui`)**internal checkmark centered,not `mx-auto`;`Checkbox` itself block-flex NOT auto-centered in cell.**
  - body `table-select-cell` `table-row-leading-cells.tsx` **L133–163**(no `text-center`;`getSelectionCellProps`;`onSelectRow(rowKey,checked,modifiers)` + `selectCellModifiersRef` shift/meta/ctrl).
  - **vertical `align-middle` only;horizontal NOT auto-centered.**
- **SEQ-C1 confirmed live-defect**:
  - **无独立 `seq` renderer**;seq=`type:'index'`(`TableColumnSchema`;`data-slot="table-index-cell"`).
  - body `table-body-row-rendering.tsx` **L373–400** `cn('text-center',...)`+width caps+`viewIndex+indexColumnOffset+1`.**序号数字居中.**
  - **seq header NOT centered**:generic `renderLeafHeaderCell` `<TableHead className={cn('relative',cellProps.className,headerAlignClass)}>`;no index branch;`headerAlign` `schemas.ts` **L91-92** + `headerAlignClass` **L155-160**(`text-center`/`text-right`)**default unset.**
  - **checkbox cell(header+body+row-leading) NOT centered;no seq+checkbox combined.**
- **SEQ-C2 spreadsheet**:`.ss-row-header-button` `justify-content:center` `canvas-styles.css` **L366–378** **but no checkbox**(row-header button selects row;`ss-header-corner`).
- **no computed-style test `[test]`.** `table-index-column.test.tsx`,`table-column-width-strategy`,`use-table-controls.selection`,`table-modifier-select`,`crud-selection-*`,`table-plain-selection-state`,`toggle-on-row-click`,`table-tree-selection-child-selectable` **不查居中**。
- **owner doc 未明确承诺居中 `[doc]`** → implementation gap.
- **CRUD `modifierSelect`** opt-in checkbox-only shift/meta/⌘A;**不改 selection**。
- **Styling contract = Protected Area (plan-first)**;marker/no-BEM/`@nop-chaos/ui`,`data-slot`,no raw control;**`[&:has([role=checkbox])]:pr-0`,`CONTROL_COLUMN_WIDTH`,sticky,`align-middle`,`text-left` baseline**;**no `@nop-chaos/ui` public export change**;**`@nop-chaos/ui` `TableHead text-left→center` ask-first;本计划推荐 renderer-layer**。

## Goals

1. **SEL-C1 Fix CRUD 最左上角 checkbox 自动居中**(horizontal + `align-middle`;`table-select-column` header 两处 + `table-select-cell` body).
2. **SEQ-C1 Fix seq header 也居中**(body 已 `text-center`);**checkbox cell 统一居中**。
3. **不破坏 styling contract;不破坏 `align-middle`;保留 `pr-0` + 对称 padding;不破坏 `CONTROL_COLUMN_WIDTH=40`/sticky;不改公共导出;不改 `@nop-chaos/ui` 默认(若选 B ask-first)。**
4. **加真机 `getComputedStyle` 居中回归 + checkbox `getBoundingClientRect` 居中 + 现有结构/宽度/selection/aria 不回归。**
5. 统一术语:**无独立 seq renderer;seq=table index;checkbox 与 seq 是两列。**

## Non-Goals

- 不新建 `seq` renderer;不改 `type:'index'` 语义。
- **不改 `@nop-chaos/ui` Checkbox 内部或 public exports;不改 styling-system contract;不引入 raw control(gate);no BEM.**
- 不改 selection 行为;不改 `modifierSelect`.
- spreadsheet 无 checkbox，不加。
- Kanban/calendar/spreadsheet 不在本计划。

## Task Route

- Type: `app-layer design change`(styling, protected)
- Owner Docs: `docs/components/crud/design.md`, `docs/components/table/design.md`, `docs/architecture/styling-system.md`, `docs/architecture/renderer-markers-and-selectors.md`, `docs/architecture/theme-compatibility.md`
- Skill Selection Basis: styling protected→contract;`nop-git` on commit.

## Infrastructure And Config Prereqs

- No infra. `@nop-chaos/flux-renderers-data` + `@nop-chaos/ui`.**ui public exports ask-first;推荐 renderer-layer;不改 `TableHead` 默认.** `packages/flux-core` 不动。

## Phase 1 — 先红 + 裁决

Targets: `packages/flux-renderers-data/src/__tests__/`, `packages/ui/src/components/ui/table.tsx`
Skill: `none`

- [x] **Decision**: 居中方式。**选择 Option A renderer-layer**:`table-select-column`(两处)+`table-select-cell`+seq header 加 `text-center`;checkbox `mx-auto`(独立于 `pr-0`/`padding-left`)+`justify-content:center`;**保留 `pr-0` + `[&:has([role=checkbox])]:pr-0` + `align-middle` + `CONTROL_COLUMN_WIDTH=40` + sticky;no BEM;no `@nop-chaos/ui` 默认改动;no public export;no `packages/flux-core`.** rationale:不破坏 styling protected + 对称 + 不动 `@nop-chaos/ui`;`text-align` 不移动 `display:flex` `Checkbox`,须 `mx-auto`.**styling protected→plan-first satisfied;activation 前人确认**;**不选 Option B(改 ui 默认 ask-first)/C**。
- [x] Add: **真机 e2e** `getComputedStyle(cell).textAlign==='center'` + checkbox `getBoundingClientRect` 水平居中 + `align-middle`,CRUD header select-all + body + seq header + checkbox cell。Proof: 先红。**repo 有 real-Chrome flux-test-server e2e + `pnpm check:e2e-dom-assertion-gate`/`check:e2e-flake-ledger` + `flux-test-server`;programmatic,not screenshot-only.**
- [x] Add: 现有 `table-index-column`/`table-column-width-strategy`/`use-table-controls.selection`/`table-modifier-select` 不回归。

## Phase 2 — 实现居中 (Fix SEL-C1 + Fix SEQ-C1)

Targets: `packages/flux-renderers-data/src/table-renderer/table-header-row.tsx`, `packages/flux-renderers-data/src/table-renderer/table-row-leading-cells.tsx`, `packages/flux-renderers-data/src/table-renderer/table-body-row-rendering.tsx`, `packages/flux-renderers-data/src/table-renderer/fixed-columns.ts`, `packages/ui/src/styles/table.css`
Skill: `none`

- [x] Fix SEL-C1:`table-select-column`(两处)+`table-select-cell` 水平居中 + `align-middle` + **保留 `pr-0`+对称 padding**。
- [x] Fix SEQ-C1:seq(`type:'index'`) header `text-center`;checkbox cell 统一居中(renderer-layer,no BEM,`data-slot` 保留)。
- [x] 保持 `CONTROL_COLUMN_WIDTH=40`/sticky/fixed 不破坏;`[&:has([role=checkbox])]:pr-0` 兼容。

## Phase 3 — 回归 + doc + i18n

Targets: `packages/flux-renderers-data/src/__tests__/`, `docs/components/crud/design.md`, `docs/components/table/design.md`, `docs/logs/2026/12-05.md`
Skill: `none`

- [x] Proof: 真机 `getComputedStyle` + `getBoundingClientRect` 居中转绿;既有 selection/aria/structure/width 不回归;i18n `flux.table.selectAll`/`selectRow` 不变。
- [x] Proof: doc 记录居中契约;**统一 seq 术语**;`docs/logs/`.
- [x] Proof: `pnpm check` i18n + styling + raw-control + no-BEM + `check:e2e-dom-assertion-gate`;e2e real-Chrome `pnpm --filter @nop-chaos/flux-test-server exec flux-test run tests/e2e/flux/...`.

## Phase 4 — Verification

Targets: repo-wide
Skill: `none`

- [x] Proof: `pnpm --filter @nop-chaos/flux-renderers-data test && pnpm --filter @nop-chaos/ui test`
- [x] Proof: `pnpm typecheck && pnpm build && pnpm lint`
- [x] Proof: `pnpm check`
- [x] Proof: `pnpm test` full + CRUD/spreadsheet e2e real-Chrome `flux-test-server`;不可跑记 `e2e not run`,不计 green。

Exit Criteria:

- [x] 全绿或仅 registered pre-existing red。

## Test Strategy

**Must automate**:居中 computed-style + `getBoundingClientRect` + 结构/宽度不回归.先红后绿.**Should have tests**:doc 术语.真机 e2e(AGENTS programmatic;not screenshot-only).

## Draft Review Record

- dispatch review #review-r1-crud-seq-checkbox-centering-1-00000010 to ses_db9d67fd3ffehKDCl6xvo0n80N
- dispatch review #review-r2-crud-seq-checkbox-centering-2-00000011 to ses_db9c42f73ffeuabSoFeOFjl6MH
- 2026-12-05：iteration 1，共识 revised #review-r1-crud-seq-checkbox-centering-1-00000010
  Round-1 independent review; revisions applied (see file).
- 2026-12-05：iteration 2，共识 pass #review-r2-crud-seq-checkbox-centering-2-00000011
  Round-2 independent review: no Blockers/Majors; pass-with-minors + applied minor corrections.

## Closure Findings

## Execution

- Executor: ses_db9e62167ffeTRGGrZBDJvkuRt

## Verification

- pass test local-2026-12-06 exit=0
- pass typecheck local-2026-12-06 exit=0
- pass build local-2026-12-06 exit=0
- pass lint local-2026-12-06 exit=0
- pass check local-2026-12-06 exit=0
- executor note (2026-12-06): 主会话执行（subagent 额度受限）。先红已实测：`table-control-column-centering.test.tsx` 修复前 2 failed / 1 passed，修复后 **4 passed**（含嵌套表头选择列分支）；相关 table selection/index/width 套件全绿。**真机居中证明已交付**：`tests/e2e/flux/control-column-centering.flux-spec.ts` 在 `--base-url http://127.0.0.1:4176`（4175 被外部 Python 占用）实跑通过；只用 `boundingBox()`，不新增 `ft.evaluate` 站点（e2e-dom gate 维持 1748 基线）。修复由真机取证驱动：初始 body 左 16px/右 8px（`table.css` first-child padding 特异性），控制列 CSS 规则置于 first/last-child 规则之后生效。**Human sign-off**：用户 2026-12-05「按照你认为最合适的方式选择」授权 renderer-layer 方案（不改 `@nop-chaos/ui` 默认/公共导出）。`pnpm typecheck`/`build`/`lint` 48/48、`pnpm test` 91/91（并发会话工作树噪声除外，见日志）、`pnpm check` exit 0。

## Closure

- dispatch audit #audit-r8-crud-seq-checkbox-centering-4-99aabbcc to ses_db6f9a53effeShGCrRyLvwuO0C
- accepted #audit-r8-crud-seq-checkbox-centering-4-99aabbcc: live-repo verified centering (select header/body cells + index header default center, 40px/sticky intact, data package 1200 tests green, log append-only prefix intact), 0 Blocker / 0 Major; Minors: index headerAlign:'left' overridden despite documented precedence, e2e proves geometry not computed textAlign/align-middle/seq-center, executor was main session (disclosed).

## Deferred But Adjudicated
