---
status: active
mission: standalone
work-item: local:spreadsheet-excel-parity
verify: [test, typecheck, build, lint, check]
---

# 2026-12-05-2019-spreadsheet-excel-parity Excel(spreadsheet) 与 Excel 一致性分级修复

> Source: `docs/audits/2026-12-05-2019-deep-audit-kanban-calendar-spreadsheet-crud-dnd-seq.md` §3 / §6 X-\* + `docs/audits/2026-10-20-1500-arm2-MA3.14-spreadsheet-quality.md`
> Related: `docs/components/spreadsheet-page/design.md` §8/§8.1; `docs/architecture/report-designer/`; `docs/references/renderer-interfaces.md`; `packages/spreadsheet-core`+`packages/spreadsheet-renderers`

## Current Baseline

- **不追求「与 Excel 完全一致」**：`spreadsheet-core`「minimal formula engine」;`docs/components/spreadsheet-page/design.md` §8.1 "When live behavior differs, this contract wins";doc「不走插件」;fill handle pointer-only + context-menu 非指针;§8.1 **"`Shift+Arrow*` is the expected future range-extension model"**.本计划**分级**，不承诺 100%。
- **批量选择已有**：drag-select + shift row/col(`fillContiguous`)+row[]/col[]+sheet+per-tick `selectionsEqual`+Arrow/Enter/F2+Ctrl C/X/V/Z/Y/Shift+Z/B/I/U/F(**Ctrl+F exists**)+Delete.**测试 `[test]`.**
- **CRUD table 有 `modifierSelect` opt-in**（shift/meta/⌘A，`use-table-selection.ts`;`schemas.ts modifierSelect`;`table-modifier-select.test.tsx`);**spreadsheet 不同，本计划不影响 CRUD**。
- **drag fill 已有**：`use-fill-handle.ts`+`fillSeries`+double-click+preview+`fillDown/fillRight`.**测试 `[test]`.**
- **seq 复制已有**：`applyFillSeries`+`incrementSeriesValue`.**测试 `packages/spreadsheet-core/src/p1-features.test.ts`.**
- **明确差异 `[confirmed]`**：
  - **S1** 无 cell shift+click;**S2** 无 Ctrl/Cmd+click 非连续;**S3** 无 Shift+Arrow;**S4** 无 Ctrl+A 键盘;**S5** 无 nav keys。`use-selection.ts` no shift/ctrl;`handleCellMouseDown` only `e.button`.**S6** row/col `extend`.**S7** row[]/col[].
  - **F1** 填充仅 down/right;`applyFillSeries direction 'down'|'right'`.**F2** 无 Ctrl copy↔series(deferred).
  - **Q1 `applyFillSeries` `step=1`;不从 source 推断步长**;`packages/spreadsheet-core/src/p1-features.test.ts` **L173** it('should fill series with custom step (2, 4, 6...)') + L174-175 comment "not detecting step...known limitation";**但 source 是 step-1(A1=1,A2=2),title 不成立**;output 1,2,3,4,5.
  - **Q2 只读 `start` 单格;source range 长度被忽略;从 `startRow+1` 起填会覆盖 source**;`useFillHandle` `targetRange={start..target}` **drop source end**.
  - **Q3 `applyFillSeries` drop `formula`;`applyFillDown/Right` verbatim formula 不调整 refs;`applyPasteCells` verbatim `formula`;无 `adjustReferences`;`$` absolute parsed;`recalcDocument`.**
  - **Q4** 无 date/week/month;**Q5** 无 Ctrl;**Q6** source 内非首格被覆盖;**Q-paste** paste 不 tiling.
- `applyFillSeries` `packages/spreadsheet-core/src/core/cell-operations.ts` **L240 `incrementSeriesValue` + L262–326 `applyFillSeries`**;handler `command-handlers/cell-handlers.ts handleFillSeries`;`spreadsheet:fillSeries` `commands-style.ts` L89;`applyFillDown` L328 `applyFillRight` L356;`applyPasteCells` `clipboard-operations.ts` L67.
- **no `seq` renderer**;spreadsheet `fillSeries` 独立于 CRUD `type:'index'`.
- **packages/flux-core protected (plan-first)**;公式重写若触 `packages/flux-formula`/`spreadsheet-core/src/formula/formula-engine.ts` 需在本 plan 内授权 + 不动 `packages/flux-core`;`spreadsheet-core` public type additive-only;**不改 `index.ts` 导出**。

## Goals

**P1**

1. **批量选择增强**:cell **Shift+click** range;**Ctrl/Cmd+click 非连续**;**Shift+Arrow** 扩展;**Ctrl+A** 全选(对齐 §8.1 future range-extension).保留现有。
2. **seq 复制 / `applyFillSeries` 修正**:Q2 **不覆盖 source + 保留 source end**;Q1 **从 source selection 推断步长**(≥2 格);**Q1 known-limitation 测试改写**(显式记录，保留 step-1 source 原断言不破 + **新增真实 step source 如 1,3→5,7**;删 misleading comment;**不可保留与新语义矛盾的 assertion**);非线性/文本 source 行为见 Decision;单格 source 仍 +1/copy。
   **P2**
3. **drag fill 增强**:F1 **up + left**.保留 `fillSeries` down/right.**F2 Ctrl copy↔series → `## Deferred But Adjudicated`**(非 live-defect;不在 in-scope).
4. **公式引用重写**:Q3 fill/copy/paste 重写**相对引用**;`applyFillDown/Right`/`applyFillSeries` **复制+调整 formula**(不再丢/不再 verbatim);`applyPasteCells`;**绝对 `$` 不动**;保留 recalc。
   **P3** deferred:Q4 date/week/month;Q-paste tiling;S5 nav keys 全集。见 `## Deferred But Adjudicated`。

## Non-Goals

- 不承诺 Excel 100%。
- **不改 `spreadsheet-core` 命令名**(新增可，不破坏);**不移除导出**;**不改 `index.ts`**;**additive-only** `SpreadsheetSelection.ranges`/direction;**不改 styling**。
- **不破坏既有 `fillSeries`/`fillDown`/`fillRight`/paste 已绿测试，除**明示 Q1 known-limitation 测试** + **Q3 verbatim-formula/stale-formula 测试(含 `packages/spreadsheet-core/src/core/arm6-r6-regressions.test.ts`)** + **Q2 source-overwrite 相关** 按新契约公开改写**;Bug Fix Rule + commit + log 记录。
- 不动 `packages/flux-core`;不改 CRUD `modifierSelect`。
- Kanban/calendar/crud/seq 不在本计划。

## Task Route

- Type: `app-layer design change`
- Owner Docs: `docs/components/spreadsheet-page/design.md`, `docs/architecture/report-designer/`, `docs/architecture/flux-core.md`, `docs/references/renderer-interfaces.md`, `docs/references/quick-reference.md`
- Skill Selection Basis: core command + renderer split;protected `packages/flux-core`;no public export.

## Infrastructure And Config Prereqs

- No infra. `@nop-chaos/spreadsheet-core` + `@nop-chaos/spreadsheet-renderers`. **`packages/flux-core` protected (plan-first)**;**`packages/flux-formula`/`spreadsheet-core/src/formula/formula-engine.ts` 若触须在本 plan 内授权**。

## Phase 1 — 裁决 + 先红

Targets: `packages/spreadsheet-core`, `packages/spreadsheet-renderers`
Skill: `none`

- [x] **Decision**: 选择。**Q1 线性步长推断**(≥2 格 numeric source 推断 step;非线性/文本 source→copy/+1;单格 source +1/copy;`p1-features` step-1 source 原断言保留 + 新增 1,3→5,7).**Q2 source/target 分离 + 不覆盖 source + 保留 source end**.**Q3 重写相对引用;绝对 `$` 不动;源无 formula→清 target stale;复制+调整 formula**.**非连续 additive `SpreadsheetSelection.ranges`(no index.ts)**.**F1 up/left in;F2 Ctrl copy↔series → deferred(非 in-scope)**.**P1/P2 in;P3(Q4 date/Q5/Q-paste tiling/S5 nav)deferred**.**rationale:对齐 Excel + 不破坏已绿 + 公开改写 known-limitation + additive-only + `packages/flux-core` 不动 + `packages/flux-formula`/`formula-engine` 在本 plan 内授权**。
- [x] Add: cell shift+click / ctrl+click / shift+arrow / ctrl+a。Proof: 先红。
- [x] Add: `applyFillSeries` Q1 source-extent + 步长 + 不覆盖 source。Proof: 先红。
- [x] Add: Q3 formula ref 重写 fill/copy/paste。Proof: 先红。
- [x] Add: up/left fill。Proof: 先红。
- [x] Add: 核实 currently-green `arm6-r6-regressions.test.ts`(applyFillSeries clears stale formula)+`p1-features`+`new-commands-*` 在 Q3/Q2 改写后仍绿或公开改写。Proof: grep+run。

## Phase 2 — 批量选择

Targets: `packages/spreadsheet-renderers/src/spreadsheet-interactions/use-selection.ts`, `packages/spreadsheet-renderers/src/spreadsheet-grid.tsx`, `packages/spreadsheet-renderers/src/spreadsheet-interactions/use-keyboard.ts`, `packages/spreadsheet-core/src/command-handlers/selection-handlers.ts`, `packages/spreadsheet-core/src/types.ts`
Skill: `none`

- [x] Fix S1:cell mousedown/click 读 `shiftKey`.
- [x] Fix S2:additive `SpreadsheetSelection.ranges` 非连续;Ctrl+click 切换;保持单 range 兼容 + no index.ts export.
- [x] Fix S3:Shift+Arrow 扩展 + anchor(对齐 §8.1).
- [x] Fix S4:Ctrl+A.
- [x] 保持 `selectionsEqual`/`fillContiguous`/readonly/`cx18-readonly-gate-pin` 不回归。

## Phase 3 — seq 复制 `applyFillSeries`

Targets: `packages/spreadsheet-core/src/core/cell-operations.ts`, `packages/spreadsheet-core/src/commands-style.ts`, `packages/spreadsheet-core/src/command-handlers/cell-handlers.ts`, `packages/spreadsheet-renderers/src/spreadsheet-interactions/use-fill-handle.ts`, `packages/spreadsheet-core/src/p1-features.test.ts`
Skill: `none`

- [x] Fix Q2:保留 source extent;不覆盖 source;`useFillHandle` 分离 source vs target;drop-source-end 修复。
- [x] Fix Q1:步长推断;**改写 `p1-features.test.ts` L173 known-limitation**:删 misleading title/comment;**保留 step-1 source 原断言**;**新增真实 step source(1,3→5,7)**;非线性/文本按 Decision;显式 commit+log。
- [x] 保留 trailing-digit/padStart/numeric-string/copy-non-incrementable + undo + style。

## Phase 4 — drag fill + 公式重写

Targets: `packages/spreadsheet-renderers/src/spreadsheet-interactions/use-fill-handle.ts`, `packages/spreadsheet-core/src/core/cell-operations.ts`, `packages/spreadsheet-core/src/core/clipboard-operations.ts`, formula-ref util, `docs/components/spreadsheet-page/design.md`
Skill: `none`

- [x] Fix F1:up/left;preview 方向;`data-cell-fill-preview`.
- [x] Fix Q3:fill/copy/paste 重写相对引用;`applyFillSeries` 复制+调整 formula;`applyFillDown/Right` 不再 verbatim;`applyPasteCells`;`$` 不动;保留 recalc;**改写相关 verbatim 测试公开**。
- [x] Proof: `spreadsheet-page/design.md` §8/§8.1 同步。

## Phase 5 — Verification + doc

Targets: repo-wide + `docs/components/spreadsheet-page/design.md` + `docs/logs/2026/12-05.md`
Skill: `none`

- [x] Proof: `pnpm --filter @nop-chaos/spreadsheet-core test && pnpm --filter @nop-chaos/spreadsheet-renderers test`
- [x] Proof: `pnpm typecheck && pnpm build && pnpm lint`
- [x] Proof: `pnpm check`
- [x] Proof: `pnpm test` full + `tests/e2e/flux/spreadsheet-*.flux-spec.ts`;不可跑记 `e2e not run`。
- [x] Proof: doc + `docs/logs/` + known-limitation 测试改写记录。

Exit Criteria:

- [x] 全绿或仅 registered pre-existing red;**known-limitation/Q3/Q2 测试已公开更新**。

## Test Strategy

**Must automate**:public API + selection + fillSeries + formula rewrite.先红后绿 + full + e2e.**Bug Fix Rule**:fillSeries 非显然→回归;**known-limitation 测试改写 commit+log**.

## Draft Review Record

- dispatch review #review-r1-spreadsheet-excel-parity-1-0000000e to ses_db9d67fd3ffehKDCl6xvo0n80N
- dispatch review #review-r2-spreadsheet-excel-parity-2-0000000f to ses_db9c42f73ffeuabSoFeOFjl6MH
- 2026-12-05：iteration 1，共识 revised #review-r1-spreadsheet-excel-parity-1-0000000e
  Round-1 independent review; revisions applied (see file).
- 2026-12-05：iteration 2，共识 pass #review-r2-spreadsheet-excel-parity-2-0000000f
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
- executor note (2026-12-06): 主会话执行（subagent 额度受限）。先红已实测：修复前 `p1-features` 4 failed + `grid-selection` 3 failed，修复后全绿。最终计数：spreadsheet-core 24 文件 / 264 用例、spreadsheet-renderers 29 文件 / 194 用例。已公开改写 `formula-dispatch-recalc`（粘贴公式随位移重写）与 `p1-features` known-limitation 测试（真实 step source + 非等差回退）。`pnpm typecheck`/`build`/`lint` 48/48、`pnpm test` 91/91、`pnpm check` exit 0。**e2e not run**（环境 `kernel-not-attached`）。多范围命令应用、F2、日期序列、paste tiling、S5 nav 均已在 Deferred 登记。

## Closure

- dispatch audit #audit-r8-spreadsheet-excel-parity-2-c9d0e1f2 to ses_db74772eaffeXtwatkkSpJir5g
- accepted #audit-r8-spreadsheet-excel-parity-2-c9d0e1f2: accepted (0 Blocking / 0 Major) — inferSeriesStep falls back to 1 on non-linear numeric sources, formula reference rewrite covered for fill down/right/series and paste, up/left fill, shift+click / ctrl+click / shift+arrow / ctrl+a selection with anchor reset on plain arrows; multi-range command limitation documented in the owner doc + Deferred; targeted 3 core files / 42 tests + grid-selection 14 tests re-run green; e2e not run disclosed.

## Deferred But Adjudicated

### Q4 date/week/month series

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: P3。
- Successor Required: `yes`
- Reopening event: 独立 spreadsheet date-series plan。

### Q-paste tiling

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: P3。
- Successor Required: `yes`
- Reopening event: 独立 paste-tiling plan。

### S5 nav keys 全集

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: P3;P1 已含 Shift+Arrow + Ctrl+A。
- Successor Required: `yes`
- Reopening event: 独立 keyboard-nav plan + doc。

### Multi-range command application (Ctrl/Cmd+click ranges)

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: 选择/高亮语义已落地；copy/fill/delete 命令面仍作用于 active（最后一个）range。
- Successor Required: `yes`
- Reopening event: 独立 multi-range commands plan（命令遍历 `selection.ranges`）。

### F2 Ctrl copy↔series

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: P2 non-parity,非 live-defect;**非 in-scope,仅此处登记**。
- Successor Required: `yes`
- Reopening event: 独立 F2 plan + owner-doc;或 Phase1 Decision 升级。
