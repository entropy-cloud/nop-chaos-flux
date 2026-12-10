# arm5 MA2.2 Open-Ended Adversarial Review — Round 1

- **Date**: 2026-12-03
- **Focus**: Malicious/untrusted schema & LLM output XSS sinks (`href`, `dangerouslySetInnerHTML`), URL protocol guard sibling gaps, and debugger/test-driver IO & protocol boundaries.
- **Dedup Baseline**: Checked `docs/references/reopened-design-decisions-and-audit-adjudications.md`, `docs/audits/arm4-index.md`, and `docs/audits/2026-12-03-arm5-MA1.3-platform-tools-print-deep.md`.

---

## Findings

### R1-01 (P1): Unsanitized `source.url` in `AiFeedbackRenderer` Enables `javascript:` XSS from Untrusted LLM/RAG Metadata

- **Location**: `packages/flux-renderers-ai/src/renderers/ai-feedback.tsx:45,171-178`
- **Perspective**: Malicious Input / Missed Sibling
- **What**: `normalizeFeedbackSources()` accepts any non-empty string as `source.url`, and `AiFeedbackRenderer` renders it directly into `<a href={source.url} target="_blank" rel="noreferrer noopener">`.
- **Why it matters**: In the same package, `ai-citations.tsx:205` explicitly sanitizes citation URLs into `safeUrl` before rendering `<a href={safeUrl}>`. `message.metadata.sources` originates from LLM/RAG/tool responses (untrusted data). A prompt-injected `javascript:alert(document.cookie)` URL in `message.metadata.sources` executes arbitrary JavaScript in the host origin when the user clicks the source link in the Sources popover.
- **Confidence**: Certain.

### R1-02 (P1): Unsanitized `item.href` in `PageBreadcrumbNav` Enables `javascript:` XSS from Data-Bound Breadcrumbs

- **Location**: `packages/flux-renderers-basic/src/page.tsx:57-60,79-82`
- **Perspective**: Malicious Input / Missed Sibling
- **What**: `normalizeBreadcrumbItems()` accepts any non-empty string for `item.href`, and `PageBreadcrumbNav` renders `<BreadcrumbLink href={item.href} title={item.label}>` without passing `item.href` through `isSafeNavigationUrl` from `@nop-chaos/flux-core`.
- **Why it matters**: Both `button.tsx:269` (in the same `flux-renderers-basic` package) and `link.tsx:49` (`flux-renderers-content`) enforce `isSafeNavigationUrl` on schema/data-bound `href` props. `PageBreadcrumbNav` is a missed sibling: any schema or data-bound breadcrumb item carrying `javascript:...` executes arbitrary script on click.
- **Confidence**: Certain.

### R1-03 (P2): `WebSocketTransport` Unbounded Queue on Closed Sockets & `GatewayClient.decodeFailures` Unbounded Growth

- **Location**: `packages/nop-debugger/src/gateway-client.ts:53-67,104,239,247`
- **Perspective**: 10x Scale / Adversarial Peer / Lifecycle
- **What**:
  1. `WebSocketTransport.send()` checks `readyState === WebSocket.OPEN` and otherwise unconditionally pushes to `this.queue` with no size cap and no check for `CLOSING`/`CLOSED`. After a socket closes (or before `close()` is called), `send()` accumulates messages in `this.queue` indefinitely, and they will never drain.
  2. `GatewayClient.decodeFailures` (line 104) appends every non-JSON or invalid-envelope frame (`lines 239, 247`) with no ring-buffer cap. A noisy or adversarial peer can grow `decodeFailures` without bound.
  3. `socket.onerror` and `socket.onclose` both invoke `this.closeHandler?.()`, causing double close notifications when an error transitions to close.
- **Why it matters**: Long-running debugger sessions with flaky or adversarial gateway connections leak memory unboundedly in both `queue` and `decodeFailures`.
- **Confidence**: Certain.

### R1-04 (P2): `getPathValue` Prototype Chain Traversal in `nop-debugger` (Sibling of `P2-MA1.3-007`)

- **Location**: `packages/nop-debugger/src/path-walk.ts:2-9`
- **Perspective**: Cross-Repo Sibling / Malicious Input
- **What**: `getPathValue(data, path)` walks `path.split('.')` via `(current as Record<string, unknown>)[segment]` without `Object.prototype.hasOwnProperty.call` or `__proto__`/`constructor`/`prototype` filtering.
- **Why it matters**: Exact sibling of `P2-MA1.3-007` (`flux-print-core/src/bind.ts`). Any caller resolving untrusted or user-supplied dot paths (e.g., debugger inspection/assertion paths) can traverse inherited prototype properties.
- **Confidence**: Certain.

### R1-05 (P3): Unvalidated `replayUrl` in `flux-test-server` Report Viewer & Console History Anchors

- **Location**: `packages/flux-test-server/src/reporters/viewer/spec-panels.tsx:391`, `packages/flux-test-server/src/console/history.tsx:273`
- **Perspective**: Defense-in-Depth Sibling
- **What**: Both `<a href={spec.replayUrl}>` and `<a href={spec.diagnostics.replayUrl}>` interpolate `replayUrl` directly from report/run-history JSON without scheme validation (`http:`/`https:`/relative).
- **Why it matters**: If a crafted test report JSON is opened in the viewer or console, a `javascript:` `replayUrl` executes script on click. Lower severity than R1-01/R1-02 because test reports are developer-local, but trivial to guard with `isSafeNavigationUrl`.
- **Confidence**: Certain.

---

## Positive Verification (Eliminated Candidates)

- `packages/flux-core/src/utils/url.ts` (`isSafeNavigationUrl`): Uses WHATWG `new URL(url, RELATIVE_URL_BASE).protocol` (immune to whitespace/C0/newline regex bypasses), fail-closed, `blob:` gated on `options.download === true`.
- `packages/flux-renderers-content/src/html.tsx` & `diff-line.tsx` & `diff-three-column-view.tsx`: Sanitized / HTML-escaped before `dangerouslySetInnerHTML`.
- `packages/flux-renderers-ai/src/renderers/ai-tool-call.tsx` (`highlightJson`): Escapes every token and inter-token segment via `escapeHtml`.
