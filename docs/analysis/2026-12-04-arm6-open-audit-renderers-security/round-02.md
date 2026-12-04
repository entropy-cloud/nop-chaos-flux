# arm6 MA2.2 Open-Ended Adversarial Review — Round 2

- **Date**: 2026-12-04
- **Focus**: Complex renderer, designer, and office state machines (AI chat engine, table quick-edit & lazy tree, spreadsheet fill-handle, flow-designer transactions, report-designer undo/redo, print-designer pointer gestures).
- **Dedup Baseline**: Excluded arm5 Round 2/3 items (`spreadsheet-core` undo transaction guard, `spreadsheet-renderers` deleteSelectedRows/Cols, `flux-renderers-dashboard` EditorCanvas unmount, `flux-xlang-debug` sendRequest timer leak) and arm6 MA1.3/MA1.4 findings.

---

## Findings

### R2-01 (P1): `flux-renderers-data` `useRowQuickEditDraft` Never Clears `isRowDirty` After Save + Dead `saveGenerationRef` Guard in Both Row & Cell Quick-Edit Controllers

- **Location**:
  1. `packages/flux-renderers-data/src/table-renderer/use-row-quick-edit-draft.tsx:74, 164-172, 190-237`
  2. `packages/flux-renderers-data/src/table-renderer/table-quick-edit-controller.ts:135, 242-272, 326-378`
- **Perspective**: State Machine / Timing Attack / Copy-Paste Drift Sibling
- **What**:
  1. **Stuck `isRowDirty` after save (`use-row-quick-edit-draft.tsx:190-199, 225-227`)**: `isRowDirty` is memoized exclusively on `[draftVersion]`. When `runSave()` succeeds, lines 225–227 update `savedRecordRef.current` and `draftRecordRef.current` and call `draftScopeStore.publish(['$slot.record'])`, **but never call `setDraftVersion((v) => v + 1)`** (contrast with line 171's `FM-020` fix on external `record` refresh, and contrast with sibling `table-quick-edit-controller.ts:362-364`, which explicitly updates `savedValue`/`draftValue`/`bodyDirty`). If `saveAction` does not replace the outer `record` prop identity, `isRowDirty` remains `true` indefinitely and the row stays visibly dirty / re-submittable.
  2. **Mathematically unreachable `saveGenerationRef` in BOTH files**: `saveGenerationRef.current` is incremented **only** inside `runSave()` (line 210 / line 332), which is already mutex-guarded by `savingRef.current`. Neither the `record`-sync `useEffect`, nor `cancelEditing()` / `closeDialog()` / `restoreSavedValue()`, nor an unmount cleanup effect increments `saveGenerationRef.current`. Thus every `if (saveGenerationRef.current !== generation) return;` check is dead code.
- **Why it matters**: If a user cancels editing, switches pages/filters (changing `record`), or unmounts the table row while `saveAction` is awaiting an API call, the late resolution still executes `rowScope.merge(committedRecord)`, mutates the recycled/new row's scope, overwrites `savedRecordRef`/`draftRecordRef`, or fires `onSaveError` on an unmounted row.
- **Confidence**: Certain.

### R2-02 (P1): `flux-renderers-ai` `createMessageEngine` Abort/Send Race Holes Across `onBeforeRequest` → `connector.stream` → `activeGenerator` → `onAfterRequest` & `tool-no-executor`

- **Location**: `packages/flux-renderers-ai/src/engine/create-engine.ts:247-265, 421-428, 466-497, 509-513`
- **Perspective**: Timing Attacker / Async Cancellation Sibling Parity
- **What**:
  1. **No abort check after `plugin.onBeforeRequest` (lines 421–428 → 467)**: If `abort()` is called while an async `plugin.onBeforeRequest(ctx)` hook (e.g., RAG retrieval or token refresh) is suspended and resolves without throwing, `runOnce` still executes `await connector.stream(ctx.request)` — issuing a live outbound LLM request for an already-aborted turn (`isProcessing === false`).
  2. **Uncoordinated `activeGenerator` overwrite & late first-chunk pull (lines 467–481)**: If `abort()` fires while `await connector.stream(ctx.request)` is awaiting, `activeGenerator` was `undefined` during `abort()`. When `connector.stream` subsequently resolves, line 470 unconditionally assigns `activeGenerator = generator` (clobbering a newer Turn #2's generator in an abort→send race!) and line 475 enters `for await (const chunk of generator)` before checking `abortController.signal.aborted`, pulling at least one chunk from the stream.
  3. **`onAfterRequest` runs on aborted turns (lines 509–514)**: `plugin.onAfterRequest?.(ctx, assistant)` runs unconditionally before the `if (abortController.signal.aborted)` check at line 514.
  4. **Missing controller-identity guard in `tool-no-executor` (lines 252–257)**: Every other turn-settlement `adapter.mutate('requestState', ...)` checks `if (draft.abortController !== abortController) return;` (lines 298, 315, 348, 523, 547), but lines 252–257 omit it.
- **Why it matters**: Directly breaks the abort→send isolation invariants (`P1#1`, `K1`, `K2`) documented in the same file — firing phantom LLM API calls after Stop, clobbering a subsequent turn's `activeGenerator` so Stop fails on Turn #2, and invoking `onAfterRequest` plugins on aborted turns.
- **Confidence**: Certain.

### R2-03 (P1): `spreadsheet-renderers` `useFillHandle` `handleMouseUp` Async Rejection Permanently Traps Drag Mode & Allows Double-Dispatch

- **Location**: `packages/spreadsheet-renderers/src/spreadsheet-interactions/use-fill-handle.ts:165-204`
- **Perspective**: Exception Path Detective / Timing Attacker
- **What**: `handleMouseUp` is registered as an `async` `window` `mouseup` listener. It awaits `bridge.dispatch({ type: 'spreadsheet:fillSeries', ... })` (lines 180–184) **before** resetting `fillHandleState.isFilling = false` (lines 190–200) and without a `try/finally` block:
  ```ts
  const handleMouseUp = async () => {
    ...
    if (fillDirection && targetRange) {
      await bridge.dispatch({ type: 'spreadsheet:fillSeries', range: targetRange, direction: fillDirection });
      addLog(...);
    }
    const reset: FillHandleState = { isFilling: false, ... };
    fillHandleRef.current = reset;
    setFillHandleState(reset);
  };
  ```
- **Why it matters**:
  1. If `bridge.dispatch` throws or rejects (e.g., readonly sheet, validation error, async failure), `setFillHandleState(reset)` never executes — `fillHandleState.isFilling` stays `true` permanently, leaving global `window` `mousemove`/`mouseup` listeners attached and trapping the grid in fill-drag preview mode (plus producing an unhandled Promise rejection).
  2. While `await bridge.dispatch(...)` is pending, `isFilling` is still `true`, so any subsequent `mouseup` dispatches a duplicate `spreadsheet:fillSeries`.
     Resetting drag state synchronously before `dispatch` (or wrapping in `try/finally` + local guard) resolves both issues.
- **Confidence**: Certain.

### R2-04 (P1): `flow-designer-core` `pasteClipboard` Leaks Open Transaction on Throw, Permanently Locking Out `undo()` / `redo()`

- **Location**: `packages/flow-designer-core/src/core/shell-commands.ts:23-24, 35-47`
- **Perspective**: Exception Path Detective / Cross-Subsystem Sibling (of arm5 R2-02)
- **What**: `pasteClipboard()` opens a transaction via `input.beginTransaction('paste-selection')`, executes `shellControls.pasteClipboard(input.addNode)`, and calls `input.commitTransaction(transactionId)` with no `try/catch` calling `rollbackTransaction` (`rollbackTransaction` is not even passed in `ShellCommandsInput`):
  ```ts
  const transactionId = input.beginTransaction('paste-selection');
  shellControls.pasteClipboard(input.addNode);
  input.commitTransaction(transactionId);
  ```
- **Why it matters**: In `flow-designer-core`, `addNode` emits synchronous events to external listeners and hooks (`afterCommand`). If any listener or node creation step throws mid-paste, `transactionStack` stays non-empty forever. Because `flow-designer-core` hard-rejects `undo()` and `redo()` whenever `transactionStack.length > 0` (`P1-MA2.3-002`, `transactions.ts:129`) and suppresses `pushHistory()` (`if (transactionStack.length === 0)`), a single paste error permanently disables undo/redo for the entire designer session. Compare with `packages/flow-designer-renderers/src/designer-command-adapter.ts:62-74`, which properly wraps `beginTransaction` in `try { ... commitTransaction } catch { rollbackTransaction }`.
- **Confidence**: Certain.

### R2-05 (P1): `report-designer-core` `dispatchReportDesignerCommand` Pushes Duplicate Undo Entries & Wipes Redo Stack on No-Op Mutations

- **Location**: `packages/report-designer-core/src/core-dispatch.ts:94-101, 118-134, 147-150, 157-160`
- **Perspective**: Contract Archaeologist / Undo-Redo Invariant
- **What**: All four metadata/drop mutation handlers (`dropFieldToTarget` default & adapter, `updateMeta`, `replaceMeta`) obtain `{ changed, document }` from `applyFieldDrop` / `updateMetadata` and return `{ ok: true, changed: result.changed }`, yet unconditionally spread `...ctx.pushUndoEntry(s)` into `store.setState`:
  ```ts
  const result = updateMetadata(current.document, target, nextMeta);
  store.setState((s) => ({ ...s, ...ctx.pushUndoEntry(s), document: result.document }));
  return { ok: true, changed: result.changed };
  ```
- **Why it matters**: Whenever a user drops an already-bound field onto the same cell or blurs/saves an unchanged inspector form (`result.changed === false`), `pushUndoEntry` pushes a redundant identical document snapshot onto the undo stack **and clears the entire redo stack**. Contrast with `core.ts:340-350`, which properly guards `if (current.document === nextDocument) return current;`.
- **Confidence**: Certain.

### R2-06 (P2): `flux-renderers-data` `useTableLazyChildren` Missing Request Generation Guard Allows Stale Response to Overwrite Refreshed Node & Evict Active `inFlightRef`

- **Location**: `packages/flux-renderers-data/src/table-renderer/use-table-lazy-children.ts:59-111`
- **Perspective**: Timing Attacker / Stale Async Resolution
- **What**: `refreshNode(rowKey)` resets the node's state and deletes `rowKey` from `inFlightRef`, allowing a fresh `loadChildren(rowKey, record)` to start while Request #1 is still in flight. Because there is no per-row request generation counter:
  1. When Request #1 resolves late, it overwrites the node's refreshed/newer children in `lazyChildrenMap`.
  2. Request #1's `.finally()` unconditionally executes `inFlightRef.current.delete(rowKey)`, clearing Request #2's in-flight lock and allowing overlapping duplicate loads.
- **Confidence**: Certain.

### R2-07 (P2): `flux-print-renderers` `PrintDesignerCanvas` Missing `onPointerCancel` Leaks Open Drag Transaction (Sibling of `flux-renderers-dashboard` `EditorCanvas`)

- **Location**: `packages/flux-print-renderers/src/print-designer-canvas.tsx:272-275`
- **Perspective**: Cross-Package Sibling Parity
- **What**: `PrintDesignerCanvas` binds `onPointerMove`, `onPointerUp`, and `onPointerLeave`, but omits `onPointerCancel={handlePaperPointerUp}` (and does not call `setPointerCapture`). By contrast, its sibling `packages/flux-renderers-dashboard/src/editor/editor-canvas.tsx:139, 207` explicitly binds `onPointerCancel={handleCanvasPointerUp}` and closes any prior drag before starting a new one.
- **Why it matters**: If the browser fires `pointercancel` (touch scroll takeover, Alt+Tab, OS dialog) during a move/resize/rotate gesture, `dragRef.current` stays non-null and `editor-core`'s transaction (`txStart !== null`) remains open — blocking `undo()` and `redo()` until unmount or another pointerup/leave on the paper element.
- **Confidence**: Certain.

---

## Positive Verification (Eliminated Candidates)

- `packages/editor-core/src/editor-core.ts:241-307`: `undo()`/`redo()` properly guard `txStart !== null`, and `abortTransaction()`/`revert()` properly clear `txStart`.
- `packages/flux-print-renderers/src/editor/use-print-editor.ts:94-96, 164-173`: `updateElements` clones `[...working.elements]` before invoking `mutate`, so `paste()`'s `elements.push(element)` does NOT mutate `prev.elements` in place (eliminated false hypothesis).
- `packages/flux-renderers-ai/src/renderers/ai-attachments.tsx:75-84, 150-158`: `URL.createObjectURL` URLs are tracked in `localUrlsRef` and revoked on both item removal and unmount.
- `packages/flux-renderers-dashboard/src/editor/editor-canvas.tsx:72-80, 124-128, 207`: Arm5 R2-03 unmount cleanup + `onPointerCancel` + pre-drag cleanup are all live and complete.
- `packages/spreadsheet-renderers/src/spreadsheet-grid/use-context-menu-actions.ts:80-150`: Arm5 R2-02 `try/catch` + `rollbackTransaction` fix is live.
