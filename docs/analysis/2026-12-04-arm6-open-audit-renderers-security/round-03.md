# arm6 MA2.2 Open-Ended Adversarial Review — Round 3

- **Date**: 2026-12-04
- **Focus**: Workaround & Code-Smell Sibling Sweeps (`workaround-code-smell-audit-prompt.md` §2 & §5 — literal markers, `setTimeout` timing bribery, DOM raids, copy-paste drift, and patched-vs-unpatched sibling sweeps across all renderers and designers).

---

## Findings

### R3-01 (P1): [Class H Copy-Paste Drift + Class C] Debounced Inspector Draft Buffers Silently Drop Edits on Rapid Multi-Field / Multi-Element Switch (`flow-designer-renderers` & `flux-print-renderers`)

- **Location**:
  1. `packages/flow-designer-renderers/src/designer-inspector.tsx:83-124`
  2. `packages/flux-print-renderers/src/print-inspector.tsx:129-170`
- **Perspective**: Workaround / Copy-Paste Drift Audit (W1, W3, W5)
- **What**: Both inspectors copied the same 300ms `setTimeout(flushDraft, 300)` local-draft coalescing pattern, and both lose user edits whenever a second edit occurs within the 300ms window:
  1. **`designer-inspector.tsx:99-124`**: `editField(kind, targetId, key, value)` stores only a **single** `{ kind, targetId, key, value }` object and immediately calls `window.clearTimeout(fieldCommitTimerRef.current)` before overwriting `draft`.
     - Editing field A (`label`) then tabbing to field B (`description`) on the **same node** within 300ms silently drops field A's edit.
     - Line 121's selection-switch flush effect depends only on `[activeNodeId, flushDraft]`. When switching between two **edges** (`activeNodeId` stays `undefined`) or two **branches** on the same node (`activeNodeId` stays the same node id), the effect does not fire; editing the second target within 300ms silently drops the first target's edit.
  2. **`print-inspector.tsx:161-170`**: `patchElement` checks `prev && prev.targetId === selected.id`, and on mismatch overwrites `draft` with `{ targetId: selected.id, patch }` while calling `window.clearTimeout(draftTimerRef.current)` — **silently discarding Element A's pending draft** when Element B is edited within 300ms. This directly contradicts the inline comment on lines 129–131 ("the coalesce timer commits it to its own target element").
  3. Neither unmount cleanup (`designer-inspector.tsx:88-94`, `print-inspector.tsx:153-160`) clears the pending timeout.
- **Why it matters**: Fast keyboard users editing adjacent inspector fields (Tab + type) or clicking between elements silently lose committed-looking form edits with zero warning. Fix: flush any pending draft whose target (or field key in `designer-inspector`) differs before overwriting `draft`, key `designer-inspector`'s draft map by field or flush on `(kind, targetId, key)` change, and clear the timer on unmount.
- **Confidence**: Certain.

### R3-02 (P1): [Class C Timing Bribery + Class E DOM Raid] `signature-renderer` 400ms Global `document` Capture-Phase Click Swallower Kills Legitimate User Clicks & Leaks on Unmount

- **Location**: `packages/flux-renderers-form/src/renderers/signature-renderer.tsx:229-256`
- **Perspective**: Workaround Audit — Class C Timing Bribery / Class E DOM Raid (W1, W2, W5)
- **What**: After every signature stroke (`pointerup`, `pointercancel`, OR `pointerleave`), `finishStroke` attaches a global capture-phase click swallower to `document` and removes it with a hardcoded 400ms `setTimeout`:
  ```ts
  const swallow = (event: MouseEvent) => {
    event.stopPropagation();
    event.preventDefault();
  };
  document.addEventListener('click', swallow, { capture: true, once: true });
  window.setTimeout(() => document.removeEventListener('click', swallow, { capture: true }), 400);
  ```
- **Why it matters**:
  1. Because `onPointerDown` calls `event.preventDefault()` (line 211) and `finishStroke` also fires on `pointerleave` (line 248), the browser often emits **no synthesized `click`** at stroke end. The capture-phase listener therefore stays armed on `document` for 400ms — **intercepting and killing the user's very next legitimate click** (e.g., clicking Save, Submit, Clear, or Undo right after signing).
  2. Neither the `document` click listener nor the `setTimeout` handle is stored or cleaned up in the `useEffect` return (lines 249–255), leaking a global capture listener across component unmount.
  3. Classic symptom suppression (W1/W2/W5): if layout shift under the pointer is the real issue, the canvas container height should be stabilized rather than black-holing all document clicks for 400ms.
- **Confidence**: Certain.

### R3-03 (P1): [Sibling Sweep] Unescaped Data IDs in `querySelector` Across 6 Renderer Files Throw Uncaught `SyntaxError` + Colon-Delimiter Leak in Calendar DnD

- **Location**:
  1. `packages/flux-renderers-scheduling/src/kanban/kanban-board.tsx:361, 369` (`[data-card-id="${cardId}"]`, `[data-column-id="${columnId}"]`)
  2. `packages/flux-renderers-scheduling/src/kanban/kanban-column.tsx:227` (`[data-card-id="${rovingCardId}"]`)
  3. `packages/flux-renderers-scheduling/src/kanban/hooks/use-kanban-board-effects.ts:181` (`[data-card-id="${dragState.draggingCardId}"]`)
  4. `packages/flux-renderers-scheduling/src/gantt/hooks/use-gantt-keyboard.ts:33` (`[data-task-id="${String(taskId)}"]`)
  5. `packages/flux-renderers-scheduling/src/calendar/calendar.tsx:379-380, 389-391` (`[data-date="${pDate}"][data-resource="${pRes}"]`)
  6. `packages/flux-renderers-mobile/src/index-bar.tsx:46` (`document.querySelector(`${targetSelector} [data-index-anchor="${index}"]`)`)
- **Perspective**: Patched-vs-Unpatched Sibling Sweep (W3)
- **What**: Five other packages in the repo already guard attribute selectors with `CSS.escape(...)` (`flux-print-renderers/src/print-designer.tsx:102`, `flux-renderers-form-advanced/src/tree-option-list.tsx:276`, `page-designer-renderers/src/canvas-overlay.tsx:69,94`, `page-designer-renderers/src/canvas-bridge.tsx:153`, `nop-debugger/src/selector-suggest.ts:12,18`), while these 6 siblings interpolate raw data IDs directly into CSS attribute selectors.
  - Additionally, **`calendar.tsx:379, 389`** packs `prevTargetRef.current = "${targetDate}:${targetResource}"` and unpacks via `.split(':')`: any `resourceId` containing `:` (e.g., `urn:room:101`) truncates `pRes` to `"urn"`, causing `prevEl` lookup to fail and permanently leaking `data-drop-target`/`drag-ok`/`drag-conflict` DOM classes across cells during drag-swap!
  - Additionally, **`index-bar.tsx:46`** interpolates schema-supplied `targetSelector` directly into `document.querySelector` without `try/catch`, throwing `DOMException: SyntaxError` on malformed selectors despite line 50's explicit contract comment `// target-miss: no-op, no throw (Failure Path indexbar-target-miss)`.
- **Why it matters**: Any data-bound card/column/task/resource ID containing `"`, `\`, or control chars throws an uncaught `DOMException` inside React effects or keyboard handlers, breaking DnD, keyboard navigation, and focus management.
- **Confidence**: Certain.

### R3-04 (P2): [Class C Timing Bribery] `flow-designer-renderers` `designer-xyflow-canvas` Hardcoded 300ms `setTimeout` for Async ELK `fitView` Without Unmount Cleanup

- **Location**: `packages/flow-designer-renderers/src/designer-xyflow-canvas/designer-xyflow-canvas.tsx:450-457`
- **Perspective**: Workaround Audit — Class C Timing Bribery (W1, W2, W5)
- **What**: Inside ReactFlow's `onInit`, the canvas schedules an untracked `window.setTimeout(() => { void instance.fitView({ padding: 0.15, maxZoom: 1 }); }, 300)` to wait for async ELK layout completion.
- **Why it matters**:
  1. Magic 300ms delay races ELK layout: graphs taking >300ms still fitView against pre-layout bounds (reproducing the ~0.5x unreadable zoom bug); fast graphs where the user pans/zooms within 300ms get their viewport yanked back.
  2. The timer ID is never stored or cleared on unmount, invoking `instance.fitView` on an unmounted ReactFlow instance.
     Fix: trigger the one-shot `fitView` from the ELK layout completion callback/state transition (with an unmount guard and user-interaction cancel flag).
- **Confidence**: Certain.

---

## Positive Verification (Eliminated Candidates)

- `packages/flux-renderers-content/src/diff-view/components/diff-three-column-view.tsx:175-182`: `targetLine` is numeric and all `flashTimers` are cleared in the `useEffect` cleanup.
- `packages/flow-designer-renderers/src/dingflow/ding-flow-add-node-menu.tsx:43-53`: `focusTimeoutRef` is properly cleared on unmount (`closeMenu`'s `setTimeout(0)` returns focus after unmount by design when closing the menu).
- `packages/flux-renderers-industrial/src/`: All Chinese "临时"/"绕过" grep hits were architectural design comments explaining transient sky-layer overlays or deliberate `convert`-bypass on snapshot restore, not unexited workarounds.
