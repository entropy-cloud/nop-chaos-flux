# 22. CDP method existence must be probed against real Chrome before plan wiring

> Date: 2026-11-30
> Severity: design-evidence (a non-existent protocol face survived drafting + dual review into an accepted plan)

## Scenario

WT9 pixel-layer replay planning wired DOM snapshot capture on `DOM.captureSnapshot`（序列化 HTML）. The face was carried through plan drafting, two independent draft reviews, and into the accepted plan — none of the gates questioned whether the CDP method exists. The Phase 1 real-Chrome probe returned `wasn't found` and forced a mid-execution channel change to the protocol's actual serialized-document face, `Page.captureSnapshot` (format `mhtml`), plus a different viewer consumption shape (client-side MHTML part extraction instead of raw HTML).

## Root Cause

CDP domain/method names read plausibly from memory and from second-hand summaries (PW-adjacent tooling docs describe "DOM snapshot" capture generically). Chrome's real protocol has no `DOM.captureSnapshot`; the serialized-document face is `Page.captureSnapshot`/`Page.captureSnapshot`-family (`mhtml` format), and accessibility is `Accessibility.getFullAXTree`. A plan-level API citation that was never executed against a live target is indistinguishable from a correct one until run time.

## 正确做法

Any plan Decision that wires a specific CDP method must include, before acceptance, a one-line probe against real Chrome through the project's own `cdp-client` channel (`client.send('<Domain>.<method>', …)` → expect result or `wasn't found`). Record the probe output verbatim in the plan Decision. The same discipline applies to any vendor protocol face cited as an implementation anchor (CDP, LSP, Playwright API surface).

## 判定规则

Before a plan cites a CDP/vendor method as a wire anchor, the method must have been invoked at least once against the real target (probe receipt with verbatim output in the Decision), or the plan must explicitly mark the face as unverified with a fallback Decision pending. Docs-derived API names are not evidence; a returned result object is.
