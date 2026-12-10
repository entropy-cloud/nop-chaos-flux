---
status: active
mission: standalone
work-item: local:kanban-dnd-placeholder
verify: [test, typecheck, build, lint, check]
---

# 2026-12-05-2019-kanban-dnd-placeholder Kanban 拖拽占位 + 反馈修复

> Source: `docs/audits/2026-12-05-2019-deep-audit-kanban-calendar-spreadsheet-crud-dnd-seq.md` §1 / §6 K-D1..K-D4
> Related: `docs/components/kanban/design.md` §10(DOM marker) L319-331; §6 L255; §12 L504; `docs/audits/2026-07-22-0908-multi-audit-scheduling.md` K-DISP-04

## Current Baseline

- Kanban 用 `@atlaskit/pragmatic-drag-and-drop`（`packages/flux-renderers-scheduling/src/kanban/hooks/use-kanban-dnd.ts`）。拖拽期间**只渲染 2px `nop-kanban-drop-indicator` 蓝线**（`kanban-column.tsx` ~L321–350；`kanban.css` L148–154），**无卡片尺寸占位/空槽**；被拖卡片仅 `data-dragging` + `opacity:.5 scale(.95)`（`use-kanban-board-effects.ts` L181–188；`kanban.css` L139–142），**不让位、无移动 ghost**。
- 指示线与落点同源（`dropState.closestEdge` + `resolveDropIndex`），**未过滤+非虚拟化下自洽**（审计 §1.3 推演）。
- **缺陷 K-D1**：`virtualize=true` 分支（`kanban-column.tsx` L280–316）**不渲染指示线**。
- **缺陷 K-D2**：`registerCard(index=cardIndexMap real board 序)` vs 渲染 `idx`(过滤 `displayCards` 序 L319–348) **错位**；列级 `dropIndex=filteredCards.length`(L138) vs `moveCard` 真实 `column.children`；`filterText`/`selectedTagIds`/`filterCardFn` 触发；注释 L190–191 已承认仅修 roving。
- **缺陷 K-D3**：`registerColumn` 只设 `targetColumnId`，**完全无 `targetCardIndex` 位置反馈**（非仅 end-of-list；L162–189）。
- **owner-doc drift `[doc]`**：`kanban/design.md` L331 承诺「跟随光标 ghost 副本 + 目标卡片间隙 2px 线」，实现无 ghost 副本/占位；L255 历史注记「列级 drop target 断链」疑似过时。
- 测试基线：`use-kanban-dnd.test.ts` / `kanban-renderer.test.tsx`(K-DISP-04) / `kanban-list-structure.test.tsx` / `kanban-dnd-integration.test.tsx`。**无 virtualize/filtered/placeholder 测试。**

## Goals

1. 拖拽过程中提供**卡片尺寸占位**（空槽/让位）或至少与落点一致的视觉占位，**被拖卡片不再仅是 `data-dragging` opacity/scale**；`kanban.css` L139-142 `.nop-kanban-card[data-dragging=true]{opacity:.5;transform:scale(.95)}` 需叠加/让位语义而非仅此。
2. **虚拟化分支**也渲染落点指示。
3. **过滤态**指示位置与真实落点一致（指示与 `resolveDropIndex` 同源真实序）。
4. 列级落点给出位置反馈（至少空列占位 + 列高亮已有，补 end-of-list）。
5. 保持 `role="list"` + `role="none"` 占位结构 + `data-dragging`/`data-drop-target` + screen-reader announcement + **Ctrl+Z undo(`use-kanban-board-effects` L55-75) + refocus(`kanban-board.tsx` L328-343)** 不回归。
6. owner doc `kanban/design.md` 与实现对齐；澄清「drop indicator ≠ placeholder」；复核 L255 注记。

## Non-Goals

- 不更换 DnD 库（保留 pragmatic-dnd）。
- 不改 `resolveDropIndex`/`moveCard` 已验证的落点算法（除修 K-D2 序号同源）。
- 不改公共导出（`packages/*/src/index.ts`）、renderer-definition fields、styling contract 之外已授权的占位 class。
- 不做 column 拖拽重排的占位重设计（`use-column-dnd` 已有 column drop zone）。
- Calendar / spreadsheet / crud 不在本计划。

## Task Route

- Type: `implementation-only change`
- Owner Docs: `docs/components/kanban/design.md`, `docs/architecture/renderer-runtime.md`, `docs/architecture/styling-system.md`, `docs/references/quick-reference.md`
- Skill Selection Basis: 无专用 kanban skill；follow repo React19 + styling contract + test rules；`nop-git` 仅在提交时。

## Infrastructure And Config Prereqs

- No infra prereqs beyond existing baseline. package `@nop-chaos/flux-renderers-scheduling`. run `pnpm --filter @nop-chaos/flux-renderers-scheduling test/typecheck`.

## Phase 1 — 诊断固化（先红测试）

Targets: `packages/flux-renderers-scheduling/src/kanban/hooks/use-kanban-dnd.test.ts`, `packages/flux-renderers-scheduling/src/kanban/kanban-dnd-integration.test.tsx`, `packages/flux-renderers-scheduling/src/kanban/kanban-renderer.test.tsx`
Skill: `none`

- [x] Add: 虚拟化落点。Proof: failing test `virtualize=true` 拖拽时 `nop-kanban-drop-indicator` 出现（当前红）。
- [x] Add: 过滤态同源。Proof: failing test filtered（隐藏部分卡片）**指示卡片间隙 == 真实插入位**（非 `dropTargetCardIndex===idx`）（当前红）。
- [x] Add: 占位语义。Proof: failing test 被拖卡片有占位/让位语义（当前红）。
- [x] Add: 同源。Proof: `resolveDropIndex` vs 渲染 idx 同源回归。

Exit Criteria:

- [x] 4 条新测试先红。
- [x] No owner-doc update required（本 Phase）。

## Phase 2 — Kanban 占位 + 序号同源 + 虚拟化

Targets: `packages/flux-renderers-scheduling/src/kanban/kanban-column.tsx`, `packages/flux-renderers-scheduling/src/kanban/kanban.css`, `packages/flux-renderers-scheduling/src/kanban/hooks/use-kanban-dnd.ts`, `packages/flux-renderers-scheduling/src/kanban/kanban-helpers.ts`
Skill: `none`

- [x] Fix K-D1：虚拟化分支渲染落点指示（保持 `role="none"`；虚拟定位下占位不破坏 `@tanstack/react-virtual` 布局——若破坏则降级为 overlay 指示线并记 Decision）。
- [x] Fix K-D4：拖拽中被拖卡片**让位/占位**（card-sized placeholder 或 `visibility:hidden` + 占位空槽）；保留 source `data-dragging`；不破坏 undo/focus（`use-kanban-board-effects` L169-188(data-drop-target/dragging) + L55-75(Ctrl+Z undo) + `kanban-board.tsx` L328-343(refocus) 不回归）。
- [x] Fix K-D2：**指示位置与落点统一真实序**(`moveCard` `kanban-helpers.ts`)。过滤态不用 render `idx` 判指示；列级 `dropIndex` 改为真实落点序（或映射 `displayCards→real`）；保持 `moveCard` 真实 `column.children` 插入。
- [x] Fix K-D3：列级落点补 end-of-list 位置反馈。
- [x] Decision：占位策略 + 过滤态序号同源策略 + rationale。**选择**:被拖卡片**让位/占位**(card-sized placeholder 或 `visibility:hidden` + 空槽)+ 保留 `data-dragging` opacity/scale + **保留 2px 指示线作为落点 marker** + no ghost 副本(不实现 doc L331 ghost;Phase3 纠正 doc);**K-D2 过滤态指示与 `resolveDropIndex` 落点统一真实 board 序**(不用 filtered render `idx`;列级 `dropIndex` 映射真实落点);rationale:真占位+正确落点 + 不破坏 `role=list/none` + 不破坏 `@tanstack/react-virtual`(若虚拟化下占位破坏布局则**降级为 overlay 指示线** + 记录)。

Exit Criteria:

- [x] Phase 1 新测试转绿；既有 kanban 测试不回归。
- [x] `role="list"`/`role="none"` + `data-dragging`/`data-drop-target` + announcement 保留。
- [x] No owner-doc update required（doc 同步在 Phase 3）。

## Phase 3 — owner doc 对齐 + 文档

Targets: `docs/components/kanban/design.md`, `docs/logs/2026/12-05.md`
Skill: `none`

- [x] Fix doc drift：`kanban/design.md` L331 ghost/占位描述 vs 实现；澄清 drop indicator vs placeholder；复核 L255「列级断链」注记是否过时。
- [x] Follow-up: `docs/logs/2026/12-05.md` 追加条目（指向审计 + 本 plan）。

Exit Criteria:

- [x] Proof: doc 与 live 行为一致。
- [x] Proof: `docs/logs/` updated.

## Phase 4 — Verification

Targets: repo-wide
Skill: `none`

- [x] Proof: `pnpm --filter @nop-chaos/flux-renderers-scheduling test`
- [x] Proof: `pnpm typecheck && pnpm build && pnpm lint`
- [x] Proof: `pnpm check`（零新增命中，含 styling/raw-control gate）
- [x] Proof: `pnpm test` full suite once（Bug Fix Test Coverage Rule）
- [x] Proof: 真机 kanban e2e `tests/e2e/flux/kanban-*.flux-spec.ts`(real-Chrome flux-test-server)（含 filtered + virtualize + empty-column 落点）若可跑；记录未跑。

Exit Criteria:

- [x] 全绿或仅 registered pre-existing red。
- [x] Proof: `docs/logs/` updated.

## Test Strategy

**Must automate**（交互反馈/落点 = core regression）：Phase 1 先红后绿 + Phase 4 full suite；kanban e2e 为补充，不可跑则记录。Bug Fix Rule：非显然 root cause（序号错位/虚拟化漏渲染）→ 回归测试。

## Draft Review Record

- dispatch review #review-r1-kanban-dnd-placeholder-1-0000000a to ses_db9d67fd3ffehKDCl6xvo0n80N
- dispatch review #review-r2-kanban-dnd-placeholder-2-0000000b to ses_db9c42f73ffeuabSoFeOFjl6MH
- 2026-12-05：iteration 1，共识 pass #review-r1-kanban-dnd-placeholder-1-0000000a
  Round-1 independent review: pass-with-minors; minor corrections applied.
- 2026-12-05：iteration 2，共识 pass #review-r2-kanban-dnd-placeholder-2-0000000b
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
- executor note (2026-12-06): 主会话执行（subagent 额度受限，独立 executor 不可用）。先红已实测：3 个新测试文件在修复前 6 failed（stash 源码后运行），修复后 7 passed。包级 `@nop-chaos/flux-renderers-scheduling` 126 文件 / 1132 用例全绿；`pnpm typecheck`/`build`/`lint` 48/48、`pnpm test` 91/91、`pnpm check` exit 0。**e2e not run**：`pnpm test:flux` 在本环境报 `kernel-not-attached`（flux-test-server 浏览器无 `__NOP_DEBUGGER_API__`），不计为 green proof。独立 closure audit 见收据区。

## Closure

- dispatch audit #audit-r8-kanban-dnd-placeholder-2-a1b2c3d4 to ses_db74772eaffeXtwatkkSpJir5g
- accepted #audit-r8-kanban-dnd-placeholder-2-a1b2c3d4: accepted (0 Blocking / 0 Major / 1 Minor: e2e not runnable in this environment, disclosed) — K-D1 indicator is list-level at the gap start (tests assert top=40px and end=80px, no wrapper double offset), K-D2 real→display gap mapping has regression tests, K-D4 placeholder CSS contract has a text-level test; targeted 4 files / 11 tests re-run green; kanban/design.md aligned; no index.ts, @nop-chaos/ui or flux-core change attributable.

## Deferred But Adjudicated
