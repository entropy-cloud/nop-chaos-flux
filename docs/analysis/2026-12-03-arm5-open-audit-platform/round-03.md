# arm5 MA2.2 Open-Ended Adversarial Review — Round 3

- **Date**: 2026-12-03
- **Focus**: `flux-xlang-debug` JSON-RPC client lifecycle, `page-designer-renderers` inspector transaction cleanup, and cross-package RPC transport parity.

---

## Findings

### R3-01 (P2): `flux-xlang-debug` `sendRequest()` Leaks 30s Timer & Pending Map Entry When `connection.send()` Throws

- **Location**: `packages/flux-xlang-debug/src/client/debug-client.ts:108-116`
- **Perspective**: Exception Path Detective / Cross-Package Sibling Parity
- **What**: `sendRequest()` creates a 30,000ms `setTimeout` and inserts `{ resolve, reject, timer }` into `pending` before calling `connection!.send(JSON.stringify(...))` without a `try/catch`.
- **Why it matters**: If `connection.send()` throws synchronously (e.g., socket already closing/closed or serialization error), the `Promise` executor rejects immediately, but `timer` is never cleared and `pending.delete(id)` is never called — leaking a 30s timer and stale map entry per failed send. Contrast with `packages/nop-debugger/src/gateway-client.ts:222-229`, which wraps `transport.send()` in `try/catch`, clears the timer, and deletes the pending entry.
- **Confidence**: Certain.

---

## Positive Verification (Eliminated Candidates)

- `packages/page-designer-renderers/src/page-designer-page.tsx:130-155,236,343,364`: `endInspectorTransaction()` is consistently called before selection changes, undo/redo, delete, paste, and mode switches, and `session` is owned by the page component.
