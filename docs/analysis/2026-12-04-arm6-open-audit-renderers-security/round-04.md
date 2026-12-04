# arm6 MA2.2 Open-Ended Adversarial Review — Round 4

- **Date**: 2026-12-04
- **Focus**: Async state-machine re-entry & race conditions in layout/data renderers (`WizardRenderer`, `useUrlFilterSync`), 10x-scale algorithmic hot spots (`spreadsheet-core` search/replace), and cross-package contract honesty.

---

## Findings

### R4-01 (P1): `flux-renderers-layout` `WizardRenderer` Concurrent `goToStep` / `commitStep` Async Re-Entry Breaks `P1-03` Commit-Navigation Mutual Exclusion

- **Location**: `packages/flux-renderers-layout/src/wizard-renderer.tsx:298-373`
- **Perspective**: Timing Attacker / State-Machine Invariant Audit
- **What**:
  1. **`commitStep` lacks a synchronous re-entry guard (lines 354–372)**: `if (lifecycle.committing) return;` reads React state rather than a synchronous ref (`committingRef.current`). Two clicks (or Enter + click, or back-to-back handle calls) within the same render tick both observe `lifecycle.committing === false`, launching duplicate `formHandle.validate()`, duplicate `onStepCommit` submissions, and double step advances / duplicate `onComplete`.
  2. **`goToStep` has no in-flight transition lock or generation token (lines 298–339)**: While `await runStepTransitionGuards(targetIndex)` (`beforeLeave` / `beforeEnter` actions) is suspended:
     - Clicking Step 2 then Step 3 runs overlapping `goToStep` calls; if Step 2's guard resolves after Step 3's, the wizard jumps backwards to Step 2 and emits out-of-order `wizard:change`.
     - Even worse, while `goToStep` is awaiting its guard, `lifecycle.committing` is still `false`, so clicking Next/Finish starts `commitStep()` on step N — and when `goToStep`'s guard subsequently resolves, line 321 executes `setInteraction({ currentStepIndex: targetIndex })` **mid-commit**, directly violating the `P1-03` invariant documented at lines 302–304 ("navigation is locked while a step commit is in flight").
- **Why it matters**: In multi-step transactional forms (checkout, approval, onboarding), double-submit or step-switch-during-commit causes duplicate backend mutations and mismatched `wizard:change`/`wizard:complete` payloads.
- **Confidence**: Certain.

### R4-02 (P2): `spreadsheet-core` `findInDocument` & `replaceAllInDocument` Recompile `RegExp` (and Re-Run `isBacktrackingSafePattern`) Inside the Per-Cell Loop

- **Location**: `packages/spreadsheet-core/src/core/search-operations.ts:10-20, 42-54, 160-185`
- **Perspective**: 10x Scale Operator
- **What**:
  1. In `findInDocument`, `if (options.useRegex)` calls `createSearchRegex(query, options.matchCase)` **inside** `for (const [address, cell] of Object.entries(sheet.cells))` (line 49). Every single cell re-runs `isBacktrackingSafePattern(query)` and allocates a brand-new `RegExp`. Furthermore, if the regex is invalid or rejected as unsafe, the loop still scans every cell of every sheet doing `continue` instead of returning `null` immediately before the loop.
  2. In `replaceAllInDocument` (lines 182–184), `query.replace(...)` and `new RegExp(escapedQuery, flags)` are reconstructed for every matching cell instead of hoisted once before the loop.
- **Why it matters**: On large workbooks (e.g., 50k–100k cells), regex search performs O(cells) redundant backtracking-safety analyses and `RegExp` allocations instead of O(1).
- **Confidence**: Certain.

### R4-03 (P2): `flux-renderers-data` `useUrlFilterSync` Public Type Promises `Promise<boolean>` for `applyToForm` But Synchronously Evaluates `!applied` Without `await`

- **Location**: `packages/flux-renderers-data/src/use-url-filter-sync.ts:75, 125-131`
- **Perspective**: Contract Archaeologist
- **What**: Line 75 declares `applyToForm?: (values: Record<string, unknown>) => boolean | Promise<boolean>;`, yet line 126 runs `const applied = applyToForm(restored); if (!applied && attempts < 5)` synchronously without awaiting. Any caller implementing the `Promise<boolean>` half of the contract returns a truthy Promise object, permanently bypassing the 5-attempt retry loop even when it resolves to `false`, and silently leaking unhandled rejections. (Note: the current sole caller `use-crud-url-sync.ts:36-50` returns synchronous `boolean`, so this is a latent API contract violation rather than an active failure in CRUD today.)
- **Confidence**: Certain.

---

## Positive Verification (Eliminated Candidates)

- `packages/flux-renderers-data/src/use-url-filter-sync.ts:94-153`: Verified that React always executes the previous effect's cleanup (`claimedInstances.delete(instanceId)`) synchronously before the next effect body on re-runs and StrictMode double-mount, so same-instance re-runs do not self-collide; `scope.update` routes through `flux-core`'s `setIn` which blocks `__proto__`. Eliminated earlier false hypothesis.
- `packages/flux-print-core/src/print.ts:29-44`: Hidden print iframe is guaranteed removal via `finally { setTimeout(() => iframe.remove(), delay) }` (and removed immediately if `contentWindow.print` is missing).
- `packages/word-editor-renderers/src/hooks/use-word-editor-save.ts:40-45`: Unmount cleanup properly aborts `saveAbortRef` and clears `saveMessageTimerRef`.
- `packages/flux-renderers-form-advanced/src/condition-builder/utils.ts:113-150`: `readNestedPath`/`setNestedPath` enforce `DANGEROUS_PATH_SEGMENTS` (R6 compliant).
- `packages/spreadsheet-core/src/formula/formula-engine.ts:1-140`: Hand-rolled linear tokenizer + `MAX_FORMULA_RANGE_CELLS = 100_000` range cap; no dynamic code execution or ReDoS.
