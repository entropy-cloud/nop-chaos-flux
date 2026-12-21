# Browser evaluate: function-form pageFunction is broken in IAB backend (2026-12-16)

Diagnosed in session: `tab.playwright.evaluate()` (and `locator.evaluate()`, same `evaluateSource` path) with a **function form** — `"() => 42"`, `"function() { ... }"` — returns `{}` and **never invokes the function** (side effects absent, `arg` ignored). Client (browser-client.mjs `evaluateSource`) correctly tags `expressionKind: "function"`, but the ZCode IAB host backend ignores the kind: it evals the string as a bare expression, gets the function object itself, and JSON-serializes it to `{}`. Expression strings evaluate fine (errors propagate, values serialize).

## Workaround (use in all future browser work in this workspace)

Pass an **expression string with an IIFE** and JSON.stringify complex results:

```js
// broken: returns {} and does not run
await tab.playwright.evaluate("() => { /* ... */ return obj }");
// working:
const raw = await tab.playwright.evaluate("JSON.stringify((function(){ /* ... */ return obj })())");
const obj = JSON.parse(raw);
// args: inline them — "((a, b) => a + b)(21, 21)"
```

If ZCode updates the browser-use plugin/backend, re-test `evaluate("() => 42")` — if it returns 42, the workaround is no longer needed.
