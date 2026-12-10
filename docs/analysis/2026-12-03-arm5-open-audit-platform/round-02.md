# arm5 MA2.2 Open-Ended Adversarial Review — Round 2

- **Date**: 2026-12-03
- **Focus**: Cross-subsystem transaction & undo/redo state machines across designers and editors (tracing missed siblings of `P1-MA1.2-001` and `P1-MA2.2-003`).

---

## Findings

### R2-01 (P1): `spreadsheet-core` `handleUndo` / `handleRedo` Lack Active-Transaction Guard (Sibling of `P1-MA1.2-001`)

- **Location**: `packages/spreadsheet-core/src/command-handlers/history-handlers.ts:82-107`
- **Perspective**: Cross-Subsystem State Machine / Missed Sibling
- **What**: `handleUndo` and `handleRedo` do not check `current.transactionDoc` before popping from `current.undo` and replacing `document`.
- **Why it matters**: Exact sibling of `P1-MA1.2-001` (`flux-renderers-industrial`). If `spreadsheet:undo` or `spreadsheet:redo` executes while a transaction is open (`transactionDoc !== null`), it pops the undo stack and mutates `document` while `transactionDoc` remains open; when `spreadsheet:commitTransaction` subsequently runs, it pushes a corrupted undo entry pairing the pre-transaction `transactionDoc` with the undone `document`, permanently diverging the undo/redo stack.
- **Confidence**: Certain.

### R2-02 (P1): `spreadsheet-renderers` Non-Contiguous Row/Column Delete Leaks Open Transaction on Mid-Loop Failure

- **Location**: `packages/spreadsheet-renderers/src/spreadsheet-grid/use-context-menu-actions.ts:79-89, 112-122`
- **Perspective**: Exception Path Detective
- **What**: Both `deleteSelectedRows` (lines 79-88) and `deleteSelectedColumns` (lines 112-121) dispatch `spreadsheet:beginTransaction`, loop over `indexes` dispatching `spreadsheet:deleteRow` / `spreadsheet:deleteColumn`, and then dispatch `spreadsheet:commitTransaction` without a `try/catch` calling `spreadsheet:rollbackTransaction`.
- **Why it matters**: If any intermediate `bridge.dispatch` throws or rejects, `spreadsheet:commitTransaction` is never reached and `transactionDoc` remains permanently non-null in `spreadsheet-core`, silently suppressing undo recording for subsequent mutations.
- **Confidence**: Certain.

### R2-03 (P1): `flux-renderers-dashboard` `EditorCanvas` Does Not Close Active Drag Transaction on Unmount (Sibling of `P1-MA2.2-003`)

- **Location**: `packages/flux-renderers-dashboard/src/editor/editor-canvas.tsx:50-128`
- **Perspective**: Lifecycle Tracer / Missed Sibling
- **What**: `startDrag` (line 115) calls `core.beginTransaction()` and sets `dragRef.current`, relying solely on `handleCanvasPointerUp` (line 97) to call `core.endTransaction()`. `EditorCanvas` has no unmount cleanup effect (does not even import `useEffect`).
- **Why it matters**: Exact sibling of `P1-MA2.2-003` (`flux-print-renderers/src/print-designer-canvas.tsx`). If `EditorCanvas` unmounts during a drag or resize (e.g., switching preview/edit mode, conditional hide, route change), `editor-core` retains an open transaction (`txStart !== null`), blocking subsequent `undo()`/`redo()` or merging unrelated future edits into the abandoned drag transaction.
- **Confidence**: Certain.

---

## Positive Verification (Eliminated Candidates)

- `packages/flux-print-renderers/src/print-preview.tsx:54` and `packages/flux-test-server/src/reporters/viewer/dom-replay.tsx:158`: Both `<iframe srcDoc={...}>` use `sandbox="allow-same-origin"` without `allow-scripts`, blocking script execution inside the iframe.
- `packages/spreadsheet-renderers/src/spreadsheet-interactions/use-resize.ts:131-156`: Properly cancels pending `requestAnimationFrame` and removes the `window` `mousemove` listener on cleanup.
- `packages/flow-designer-renderers/src/designer-page-body.tsx:477-485`: Test-only `nop-designer:test-connect`/`test-reconnect` listeners are explicitly exempted per `editor-designer-standard.md §2.6` and properly removed on unmount.
