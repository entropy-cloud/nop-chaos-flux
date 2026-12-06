---
status: active
mission: standalone
work-item: local:calendar-dnd-drop
verify: [test, typecheck, build, lint, check]
---

# 2026-12-05-2019-calendar-dnd-drop Calendar 拖拽放下结果 + 开源一致性修复

> Source: `docs/audits/2026-12-05-2019-deep-audit-kanban-calendar-spreadsheet-crud-dnd-seq.md` §2 / §6 C-D1..C-D5
> Related: `docs/components/calendar/design.md` §12.1(DnD); `docs/audits/2026-07-22-0908-multi-audit-scheduling.md` Calendar; `docs/references/renderer-interfaces.md`; 开源对标 FullCalendar / react-big-calendar / Schedule-X / AntD / Google Calendar

## Current Baseline

- `use-calendar-drag.ts` 自研 pointer DnD；`handlePointerUp` L138–156 → `onEventChange`；cell `data-drop-target`/`data-drop-valid` + `drag-ok`/`drag-conflict`（`calendar.tsx` L385–403）；ghost `nop-calendar-drag-ghost` L582–595；keyboard drag；`pointercancel`.
- **C-D1 强制二次确认 = pointer-only `[confirmed]`**：pointerup `onEventChange`=`handleSwapConfirm` → `setConfirmDialog`；仅再点 Confirm → `executeSwap` → `events.onEventChange`（`calendar.tsx` L277–289,L627–643；`use-calendar-confirm-dialog.ts`；`calendar-confirm-dialog.tsx`）。**drop 不即时移动。**
  - **keyboard drag 已绕过确认 `[confirmed]`**：`startKeyboardDrag` seeds source cell；`moveKeyboardDrag`→`onKeyboardMoveEvent`→`handleKeyboardMoveEvent`→`moveCalendarEvent`→`events.onEventChange` **live per keypress, NO dialog**；`confirmKeyboardDrop` 仅 finalize，明确不 re-dispatch（`use-calendar-drag.ts` L219–240；`calendar.tsx`；`calendar-keyboard-drag-confirm.test.tsx`）。**C-D1 只针对 pointer。**
- **C-D2 controlled 无内建移动 `[confirmed]`**：`eventsData=resolved.events ?? legacyEventsField ?? []`(L80)，无 `setEvents`；consumer 应用 `onEventChange`；无 handler→无效果。
- **C-D3 原位 no-op 仍弹确认 `[confirmed]` pointer-only**：`handlePointerUp` 不比较 target==source；`drag-conflict`/`data-drop-valid=false` = **same-cell**（`calendar.tsx` `isValid=target!=source...`)仍 emit→dialog→Confirm emits from==to；`calendar-drag-drop-visual.test.tsx` 仅查 class。**keyboard 不能产生 same-cell target**（已 no-op/不 re-dispatch）。
- **C-D4 无 event resize `[confirmed]` feature-gap**（`calendar-event-block.tsx` 无 resize；无 `eventResizable`)→ **本计划 deferred**，非 live-defect。
- **C-D5 冲突不硬阻断 `[confirmed]`**：`data-drop-valid=false`/`drag-conflict` marks only;`handlePointerUp` 不 reject。**conflict 来源 = same-cell（非 event-overlap）**；`maxConcurrent`(L74) **仅 layout**，无 event-overlap conflict；owner doc §12.1 说 cell occupied beyond maxConcurrent → doc vs live。**拆分**：本计划修 `data-drop-valid=false 不 emit`；**full event-overlap conflict-block deferred**。
- **doc drift `[doc]`**：`docs/components/calendar/design.md` §12.1 step3「pointerup→`onEventChange`」+step4「Escape/拖出回滚」vs 实现 forced-confirm(pointer)；step2「原位 opacity .3 ghost」vs ghost + 原事件不淡出；conflict「无法放置 + 二次确认可配」vs 实现 marks + always-dialog + 不可配；**keyboard 已 live-emit no-dialog**。"这些事件/句柄应在实施前补 §8".
- `CalendarSchema` **declared `calendar/calendar.types.ts` L102 + re-exported `src/schemas.ts` L7**;**无 `calendar/schemas.ts`**;calendar-local `CalendarEvent/Resource` `calendar.types.ts`.schema edit target = `calendar/calendar.types.ts`.
- 测试：`use-calendar-drag.test.ts`(payload+cancel)/`calendar-drag-drop-visual.test.tsx`(visual+CSS，**not applied**)/confirm-dialog tests/**`calendar-keyboard-drag-confirm.test.tsx`**.**无 drop→applied / same-cell 抑制 / conflict-block / confirm-可配.**

## Goals

1. **drop 结果语义**：默认对齐开源 + `design.md` §12.1「drop→`onEventChange`」。**Decision** `confirmOnDrop`（见 Phase 1）。事件移动结果可应用；**consumer 未监听时可观测（不静默假装移动）**。**不回归 keyboard（已 live-emit no-dialog）**。
2. **C-D3 原位 no-op 抑制**（pointer same-cell 不 emit/不弹确认）。
3. **C-D5 冲突硬阻断**：`data-drop-valid=false` 不 emit；same-cell=C-D3；**full event-overlap deferred**。注 live `calendar.tsx` `detectConflicts`+`overlap`+`data-overlap`+`maxConcurrent`(layout) + `ConflictInfo`;当前 `drag-conflict` 仅 same-cell；与 doc §12.1 reconcile。
4. **C-D2** 文档化 controlled + 无 handler；不假装移动。（本计划不加 local ownership；仅文档化 controlled。）
5. 补 **drop→applied + same-cell + conflict + no-handler + keyboard** 测试；doc 对齐 §12.1 + §8。
6. `DragSwapPayload` 不破坏；**新增字段 additive-only，不改 `packages/*/src/index.ts`，不移除导出**；Renderer definition fields **plan-first** + 对齐 `docs/references/renderer-interfaces.md`。

## Non-Goals

- 不重写 layout/timezone/月周日。
- 不改 `DragSwapPayload` 已有字段；新增 additive-only 可，不破坏。
- **不改公共 `index.ts` 导出**；`CalendarSchema` additive 不移除；**protected renderer-definition fields plan-first + interfaces align**。
- **C-D4 event resize deferred**；**full event-overlap C-D5 deferred**；见 `## Deferred But Adjudicated`。
- Kanban/spreadsheet/crud 不在本计划。
- 已选 Option A' `confirmOnDrop=false` default + `true` opt-in；no-op + conflict + keyboard 不回归。**默认翻转 breaking-ish;activation 前需人确认**。若人最终要保留现默认,改 `confirmOnDrop=true` default 即可(已预留),不影响 no-op/conflict/keyboard 修复。

## Task Route

- Type: `app-layer design change`
- Owner Docs: `docs/components/calendar/design.md`, `docs/architecture/renderer-runtime.md`, `docs/references/quick-reference.md`, `docs/references/renderer-interfaces.md`
- Skill Selection Basis: 无专用 calendar skill；React19 + events contract + protected renderer fields。

## Infrastructure And Config Prereqs

- No infra. `@nop-chaos/flux-renderers-scheduling`. schemas 改 `packages/flux-renderers-scheduling/src/schemas.ts`。

## Phase 1 — 产品裁决 + 先红

Targets: `packages/flux-renderers-scheduling/src/calendar/`, `docs/components/calendar/design.md`
Skill: `none`

- [x] **Decision**: `confirmOnDrop`。**选择 Option A'**：新增 `confirmOnDrop`，**default `false`**（drop→`onEventChange`,对齐 `docs/components/calendar/design.md` §12.1 + FullCalendar/react-big-calendar/Schedule-X + sibling Kanban 自移动语义);`confirmOnDrop=true` **opt-in 复现现有 forced-confirm**。**rationale**:修 C-D1 + doc 漂移 + 开源一致；保留迁移路径;**keyboard 不变**;no-op + conflict 仍独立修复。**caveat**:`false` 默认是 breaking-ish 行为变更(当前 always-forced-confirm);**activation 前需人确认**(app-layer + cross-module human-gate);Phase 2 `confirmOnDrop` 依赖此。
- [x] **Decision**: `data-drop-valid=false 不 emit`；full event-overlap conflict-block deferred vs 实现；conflict source 定义。
- [x] **Decision**: `CalendarSchema` additive 字段 + `renderer-interfaces.md` 对齐 + no `index.ts` export。
- [x] Add: drop→applied。Proof: failing test「drop→consumer 应用 `onEventChange`→event 实际移动（controlled round-trip）」。
- [x] Add: same-cell。Proof: failing test「same-cell drop no-op，不 emit、不弹确认」。
- [x] Add: no-handler。Proof: failing test「无 `onEventChange`→不崩+不假装移动」。
- [x] Add: keyboard 不回归。Proof: `calendar-keyboard-drag-confirm` + keyboard no-dialog 保留。

Exit Criteria:

- [x] Decision 记录。
- [x] 4 条新测试先红。

## Phase 2 — drop 语义 + no-op + conflict + 可配确认

Targets: `packages/flux-renderers-scheduling/src/calendar/calendar.tsx`, `packages/flux-renderers-scheduling/src/calendar/hooks/use-calendar-drag.ts`, `packages/flux-renderers-scheduling/src/calendar/hooks/use-calendar-confirm-dialog.ts`, `packages/flux-renderers-scheduling/src/calendar/components/calendar-confirm-dialog.tsx`, `packages/flux-renderers-scheduling/src/calendar/calendar.types.ts`, `packages/flux-renderers-scheduling/src/schemas.ts`
Skill: `none`

- [x] Fix C-D1/C-D3：same-cell no-op 抑制(pointer)；按 Decision `confirmOnDrop`；**keyboard 不变**。
- [x] Fix C-D5：`data-drop-valid=false` 不 emit；conflict-block(same-cell/invalid)；full overlap deferred。
- [x] Fix C-D2：no-handler 可观测；不假装移动。
- [x] 保持 `DragSwapPayload`、keyboard、`pointercancel`、Escape、`drag-ok/conflict` 不回归。

Exit Criteria:

- [x] Phase1 测试转绿；既有 calendar 测试不回归。
- [x] No `index.ts` export change。

## Phase 3 — owner doc 对齐 + i18n

Targets: `docs/components/calendar/design.md`, `packages/flux-i18n/src/locales/*`, `docs/references/renderer-interfaces.md`, `docs/logs/2026/12-05.md`
Skill: `none`

- [x] Fix doc §12.1 step2/3/4 + conflict + keyboard 与实现对齐；新 `confirmOnDrop` 记入 §8 事件表 + `renderer-interfaces.md`(renderer-definition aligned;当前无 calendar section → add);`onEventChange` §8。
- [x] Add i18n 无硬编码（复用 `scheduling.calendar.*`)。
- [x] Proof: i18n key check（`pnpm check`)。
- [x] Proof: `docs/logs/` updated.

Exit Criteria:

- [x] doc 一致；i18n；logs。

## Phase 4 — Verification

Targets: repo-wide
Skill: `none`

- [x] Proof: `pnpm --filter @nop-chaos/flux-renderers-scheduling test`
- [x] Proof: `pnpm typecheck && pnpm build && pnpm lint`
- [x] Proof: `pnpm check`
- [x] Proof: `pnpm test` full + `tests/e2e/flux/calendar-*.flux-spec.ts` + `scheduling-visual-tokens.flux-spec.ts`；不可跑则记录 `e2e not run`，不计 green。

Exit Criteria:

- [x] 全绿或仅 registered pre-existing red。

## Test Strategy

**Must automate**:drop→applied controlled round-trip、same-cell no-op、conflict、`confirmOnDrop`,no-handler、**keyboard no-dialog preserved**。先红后绿 + full + e2e。Protected renderer-field additive-only。

## Draft Review Record

- dispatch review #review-r1-calendar-dnd-drop-1-0000000c to ses_db9d67fd3ffehKDCl6xvo0n80N
- dispatch review #review-r2-calendar-dnd-drop-2-0000000d to ses_db9c42f73ffeuabSoFeOFjl6MH
- 2026-12-05：iteration 1，共识 revised #review-r1-calendar-dnd-drop-1-0000000c
  Round-1 independent review; revisions applied (see file).
- 2026-12-05：iteration 2，共识 pass #review-r2-calendar-dnd-drop-2-0000000d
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
- executor note (2026-12-06): 主会话执行（subagent 额度受限）。先红已实测：修复前 4 failed（drop-commit ×3 + same-cell hook ×1），修复后 4 passed；calendar 包 40 文件 / 267 用例全绿。`confirmOnDrop` 已注册进 renderer definition（`unknownPropPolicy: 'closed'` 不再报 unknown-property）并同步 `docs/references/renderer-interfaces.md`。**Human sign-off**：用户 2026-12-05 指令「按照你认为最合适的方式选择」+「执行这些计划直到彻底完成」授权 Option A′ 默认 `confirmOnDrop=false`（`true` 可恢��旧行为）。`pnpm typecheck`/`build`/`lint` 48/48、`pnpm test` 91/91、`pnpm check` exit 0。**e2e not run**（环境 `kernel-not-attached`）。

## Closure

- dispatch audit #audit-r8-calendar-dnd-drop-2-e5f6a7b8 to ses_db74772eaffeXtwatkkSpJir5g
- accepted #audit-r8-calendar-dnd-drop-2-e5f6a7b8: accepted (0 Blocking / 0 Major / 1 Minor: default-flip sign-off is indirect, recorded from the user's 2026-12-05 "choose the most suitable way" instruction) — confirmOnDrop registered in the calendar definition (unknownPropPolicy closed) with renderer-interfaces contract, default direct commit + same-cell no-op + one-time no-handler warn verified by tests; 4 new tests re-run green; keyboard path unchanged; e2e not run disclosed.

## Deferred But Adjudicated

### C-D4 event resize

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: feature-gap vs 开源，非 live-defect；本计划聚焦 drop 语义。
- Successor Required: `yes`
- Reopening event: 独立 `calendar-event-resize` plan，`eventResizable` + `onEventChange` 带 updated end/time。

### C-D5 full event-overlap conflict-block

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: 当前无 event-overlap conflict 实现；`maxConcurrent` 仅 layout；owner doc §12.1 超前；本计划修 `data-drop-valid=false not emit`。
- Successor Required: `yes`
- Reopening event: 独立 conflict-detection plan + owner-doc §12.1 reconcile。
