# Security Design Requirements

## Purpose

Define mandatory security boundaries for Flux runtime and renderer-related packages.

This is a normative design requirements document.

## Source Basis

- `docs/articles/flux-design-introduction.md`
- `docs/architecture/flux-core.md`
- `docs/architecture/action-scope-and-imports.md`
- `docs/architecture/api-data-source.md`

## Security Boundary Principles

1. Layered responsibility is mandatory.

- Platform layer handles i18n, permission pruning, module composition.
- Renderer/runtime layer handles schema compilation, scope, action dispatch, rendering coordination.

2. Permission is not a renderer runtime responsibility.

- Runtime must not evaluate permission expressions.
- Runtime must not decide access control by local condition checks.
- Input schema is expected to be pre-pruned by upstream platform policy.

3. Dynamic code execution is forbidden in first-party source.

- Do not use `new Function`.
- Do not use `eval`.
- Do not rely on `with(scope)` style execution.

4. Expression execution must use approved compiler/evaluator paths.

- Only use formula compiler/evaluator abstractions already defined by architecture.
- Keep execution context explicit, narrow, and auditable.

5. Action namespace boundaries must remain explicit.

- Namespaced actions are resolved through action scope registration.
- Do not bypass scope resolution with global mutable registries.

6. Data flow must be explicit and minimally scoped.

- Prefer explicit includeScope/params/data shaping.
- Avoid implicit broad scope leakage to outbound requests.

## Mandatory Requirements

## R1. No runtime permission semantics

- Do not add new runtime fields that represent permission policy decisions.
- If legacy permission fields exist, treat migration/removal as prioritized architecture debt.

## R2. No dynamic code execution primitives

- Any introduction of `new Function` or `eval` in `packages/**/src` or `apps/**/src` is a design violation.

## R3. Fail-closed behavior for policy-like checks

- Where checks are unavoidable in runtime constraints, errors must not silently grant capability.
- Emit monitor diagnostics on validation/evaluation failure paths.

### R3 × `xui:roles` fail-open adjudication

This section adjudicates the existing optional compile-time UI pruning plugin against R3. It does not change any runtime behavior or add a hook.

- **Not in R3 scope.** R3 applies to checks that are unavoidable in runtime constraints (for example URL scheme allowlist, HTML sanitization, regex safety, dangerous-key guard). `xui:roles` pruning is optional compile-time UI pruning, not a runtime security gate; its default fail-open behavior does not violate R3. The default allow-all when `hasRole` is missing (`packages/flux-runtime/src/plugins/xui-roles-plugin.ts:96-115`) is a no-op meaning compile-time UI pruning is not enabled, not a security capability grant. It is an explicit opt-in plugin: the host must mount `createXuiRolesPlugin` with `hasRole`; omitting the provider is intentionally a no-op rather than hiding/guessing nodes (the alternative default fail-closed prune would break integrations that do not configure roles and could render blank pages). Residual risk: a consumer mistakes UI hiding for authorization; docs must state the boundary and server-side authorization remains mandatory.
- **Configured `hasRole` boundary.** With `hasRole` configured, a node with non-empty `xui:roles` survives when any role passes (`roles.some((role) => hasRole(role))`); otherwise the node and its whole subtree are pruned (fail-closed on that pruning decision) and the `xui:roles` key is stripped from survivors. A `hasRole` thrown error is not swallowed and does not silently allow the node; it propagates as a compile failure and the host is responsible for observability of that failure.
- **Role semantics and host mapping.** Flux role matching is `some` any-of over the node's role list; empty/invalid roles do not restrict, and flux has no built-in administrator bypass or hierarchy. Host reference `nop-chaos-next` `evaluatePermission` is also `some` any-of and allows empty `requiredRoles`, but adds a platform administrator bypass and is injected through host `pageTransformers` (a host pre-render JSON transform reference, not a flux concept/hook). When equivalent behavior is needed, the host implements it in the `hasRole` callback (for example returning `true` for administrators). Flux does not add permission fields or types (R1); the flux-side entry point is the existing global `RendererPlugin.beforeCompile` plugin chain.
- **Unchanged prohibitions.** R1 still forbids new runtime permission-policy fields. UI hiding (`xui:roles`) is not a security enforcement boundary (see Security Boundary Principles §1–2 and Prohibited Patterns "security-by-UI-hiding"); sensitive data must not be delivered merely because UI is hidden. Authorization and data execution authority stay in the platform and server.

## R4. Observable failure paths

- Do not swallow security-relevant initialization failures silently.
- At least monitor-level telemetry is required in development and diagnostics contexts.

## R5. Contract clarity

- Security-sensitive assumptions must be documented at architecture boundary points.
- Public config/schema contracts must not imply unsupported security responsibilities.

## R6. Dangerous-key guard for external data

- Any code that copies or merges keys from externally supplied data (server/model JSON, streamed deltas, schema-authored paths) into objects must skip `__proto__`, `constructor`, and `prototype`. `JSON.parse` produces `__proto__` as an own key, so a plain `Object.keys` loop writing `target[key]` reaches `Object.prototype`.
- Shared path utilities (`flux-core` `getIn`/`setIn`, `flux-runtime` scope sanitization) already enforce this; local helpers must apply the same guard rather than reimplementing an unguarded walk. Live sites: the AI streaming delta merge (`flux-renderers-ai/src/engine/utils.ts`), the condition-builder right-value paths (`flux-renderers-form-advanced/src/condition-builder/utils.ts`), and the JSON merge (`flux-core/src/json-merge/merge-json.ts` — base and delta keys, including forced-prefix keys after stripping; reuses `DANGEROUS_PATH_SEGMENTS` from `utils/path.ts`).

## R7. Schema- and user-supplied regular expressions

- Every sink that compiles a schema- or user-supplied pattern (validation `pattern`, barcode `pattern`, spreadsheet regex search, nop-debugger panel `/regex/` filter) must consult `isBacktrackingSafePattern` from `@nop-chaos/flux-core` before `new RegExp(...)`, including fallback paths that bypass compile-time precompilation.
- The gate rejects super-linear backtracking: quantified ambiguous groups (alternation or variable-width quantifiers inside a group under an unbounded or wide quantifier, at any depth) and polynomial forms (directly adjacent unbounded atoms, three or more unbounded `.` wildcards). Linear patterns such as quantified character classes separated by literals stay accepted — a blanket ban on quantified classes was rejected because it turns ordinary patterns (for example the email example in `flux-guide/06-form-validation.md`) into permanent configuration errors.
- A rejected pattern surfaces through the sink's existing configuration-error channel (validation configuration error, `flux.barcode.invalidPattern`, empty search result); it is never executed.

## R8. Layered HTML sanitization

- HTML rendering defaults to sanitize-on: `html` uses DOMPurify, and markdown `allowHtml` defaults to off.
- When raw HTML is rendered through `rehype-raw` (content markdown with `allowHtml`, AI bubble markdown), the DOMPurify string pass is followed by `rehypeStripUnsafeHtml` on the re-parsed tree, because the string sanitizer and `rehype-raw` use different parsers. The tree pass removes executable elements, `on*` properties, `srcdoc`, and URL properties that fail `isSafeNavigationUrl`.
- Inline SVG (M2-WI2, 2026-12-30 user ruling) is a safe-subset allowance, not a blanket one: `sanitizeHtml` gains `allowSvg` (DOMPurify `svg` + `svgFilters` profiles; script/`on*`/unsafe URIs inside svg stay stripped; `foreignObject` is already removed by the string pass in the current DOMPurify version) and `allowSvgStyleTag` + `forbidTags` for the trusted mermaid-output injection path only. `rehypeStripUnsafeHtml` keeps `foreignObject`/`use`/SMIL animation/`math` in its strip set — only the bare `svg` tag was unblocked — so a parser-differential reconstitution can never smuggle them into the final tree. The markdown source path never sets `allowSvgStyleTag` (untrusted `<style>` would restyle the page). The boundary is pinned by `flux-renderers-content/src/sanitize.test.ts` (allowSvg suite) and `flux-renderers-ai/.../markdown-rich-embed.test.tsx`.

## R9. Print iframes

- The hidden print frame (`flux-print-core` `mountPrintFrame`) is sandboxed `allow-same-origin allow-modals`: same-origin lets the host read the document and call `contentWindow.print()`, `allow-modals` keeps `print()` from being silently ignored, and scripts never run. The preview frame (`flux-print-renderers` `PrintPreview`) is sandboxed `allow-same-origin` only.
- PDF export renders pages into the top document for `html2canvas`; its safety rests on `render-html.ts` escaping every data-bound sink, and new sinks must keep that invariant.

## R10. Navigation URL scheme allowlist

- Every sink that navigates to or renders a link from schema/data-bound URLs — the content `link` renderer, the basic `button` `href`, the R8 tree pass (`rehypeStripUnsafeHtml`), and the `navigate` action (`flux-runtime/src/action-adapter.ts`, before `env.navigate`) — must pass the URL through `isSafeNavigationUrl` from `@nop-chaos/flux-core`.
- The scheme is decided by the WHATWG URL parser (`new URL(input, fixedBase).protocol`), exactly as the browser resolves it. A regex over the raw string is rejected as a design: the parser strips leading/trailing C0 controls and spaces and removes tab/LF/CR anywhere, so `" javascript:…"` or `"java\nscript:…"` would pass a raw-string check and still execute.
- Allowlist: `http:`, `https:`, `mailto:`, `tel:`, `data:` (download-link mechanism; opaque origin). `blob:` only for anchors carrying `download`. Scheme-less relative input (`/x`, `#a`, `?q`, `./y`, `plain`) and protocol-relative `//host/x` resolve against a fixed https base and are safe. Input the parser cannot resolve is rejected (R3 fail-closed).
- A rejected URL is never handed to the sink: link/button render without `href`, the tree pass drops the property, and `navigate` returns `ok: false` with an error instead of calling `env.navigate`.

## Domain Safety Capability Ownership Adjudication

> Status: docs-only adjudication material (control-contracts WI13, 2026-12-21). This section records ownership boundaries; it does not implement, register or approve any capability, type, schema field, adapter interface or runtime behavior. Auth/security boundaries are `ask-first`; any future implementation requires a separate human-approved plan.

### Live baseline (verified 2026-12-21)

- `DocumentViewer`, `MediaCapture`, `SensitiveValue`, `SecureInput` are **not present** in Flux: there is no registered `type`, renderer definition, source implementation, package or component `design.md` for any of them. They appear only as proposals in `docs/analysis/2026-12-20-widget-system/controls/dsp/DocumentViewer.md`, `docs/analysis/2026-12-20-widget-system/controls/med/MediaCapture.md`, `docs/analysis/2026-12-20-widget-system/controls/dsp/SensitiveValue.md` and `docs/analysis/2026-12-20-widget-system/controls/inp/SecureInput.md`. That analysis is evidence, not an owner doc and not an implementation claim.
- The verified comparison conclusions are recorded in `docs/analysis/2026-12-20-widget-system/flux-comparison-plan.md` §4.5 / §7 (lines 226-229, 255, 272): runtime permission semantics are intentionally absent (R1), the four capabilities are host/domain adapters, masking is presentation rather than a security boundary, and enforcement stays on the server. This section turns that evidence into the owner-doc boundary; it does not supersede it.
- Demand-gated PDF/Office preview remains at L7.4 and is not implemented: `docs/backlog/missing-components-and-designer-roadmap.md:177`.

### Unified principles

1. **None of the four capabilities is a Flux core/runtime security component.** Each is a host-owned/injected domain adapter capability or an independent domain component outside Flux core. They must not be added as core renderers and must not extend runtime security semantics.
2. **R1 stays in force.** Do not add runtime permission-policy fields or types for these capabilities: `permission`, `redaction`, `audit`, `policy` or equivalents are forbidden as Flux author schema fields, `RendererDefinition` fields, `RendererEnv` fields or runtime state. The proposal's `PermissionProps` (`permission`, `redaction`, `audit`, `policy`) is **rejected as author schema**. If a host adapter needs such configuration, it belongs to host capability/config (the adapter or host layer), not to Flux schema and not to the renderer registry.
3. **Enforcement is server/host-owned.** Authorization, plaintext release, download/print permission, evidence retention and audit are decided by the server and the host. R3 fail-closed behavior applies only to unavoidable runtime security gates (for example URL scheme allowlist, HTML sanitization, regular-expression safety, dangerous-key guard); it does not turn these domain capabilities into runtime security gates.
4. **Masking, watermarking and reveal are presentation UX, not a security boundary.** No render-and-hide: sensitive plaintext must not be delivered to the client merely because the UI masks or hides it; when the caller is not authorized, the server does not send the plaintext. Hiding UI is not authorization (Security Boundary Principles §1–2, Prohibited Patterns).
5. **All I/O flows through existing host mechanisms.** Host I/O must use the existing `RendererEnv`, action, import (`xui:import`) and data-source/upload channels. Flux core must not introduce a new direct browser path to sensitive data, credentials or directly stored evidence.
6. **No implementation in this work item.** No new types, packages, renderers, schema fields or adapter interfaces are created, and no component docs are added. `L7.4` PDF/Office preview remains demand-gated and unimplemented; an unapproved requirement is not a delivered capability.

### DocumentViewer

- **Decision (adjudication material):** Host-owned or injected domain adapter capability, demand-gated; not a Flux core renderer.
- **Ownership:** Host/domain adapter (or an independent domain package under a separate human-approved plan). PDF/Office viewing, pagination, search, annotation, watermarking, redaction and print/download permissions are domain concerns, not Flux runtime features.
- **Existing primitives to reuse / reference (do not rebuild):** `docs/components/print/design.md` and `packages/flux-print-core/src/schemas.ts` (print template watermark), `packages/flux-print-core/src/print.ts`, `packages/flux-print-core/src/render-html.ts`, `packages/flux-print-core/src/export-pdf.ts` (print and PDF export only, not document viewing); `docs/components/image-viewer/design.md` (controlled image preview only). None of these is a document viewer or a permission enforcement layer.
- **Forbidden in Flux core (R1/R3/prohibited):** a new core viewer type or renderer; runtime `permission`/`redaction`/`audit`/`policy` fields; client-side authorization decisions; render-and-hide; claiming print/PDF export or image preview already implements PDF/Office document viewing.
- **Host/server enforcement boundary:** the server authorizes access and generates/verifies pre-redacted content and watermarks; print/download permission is executed by the host and platform. The client does not make the final redaction or authorization decision.
- **Future implementation trigger & approval gate:** a concrete host/business demand plus an independent human-approved plan (`ask-first`, plan-first) that fixes the adapter contract. This WI does not implement it.

### MediaCapture

- **Decision (adjudication material):** Host-owned or injected domain adapter capability; not a Flux core renderer.
- **Ownership:** Host/domain adapter (or independent domain package under separate approval) for camera capture, recording, liveness and evidence retention.
- **Existing primitives to reuse / reference (do not rebuild):** `docs/components/barcode-input/design.md` (camera `getUserMedia` barcode scanning with permission-denied degradation at :120 and :311-314); `docs/components/input-file/design.md` and `docs/components/input-image/design.md` (file/image upload); `docs/components/flux-renderers-ai/design.md` and `docs/components/flux-renderers-ai/improvement-analysis.md` (`ai-voice-input`, Web Speech API voice input only); `docs/components/input-signature/design.md` (canvas handwritten signature and bitmap export, not identity, liveness or an evidence chain). These are adjacent primitives only and must not be merged, wrapped or relabelled as general media capture.
- **Forbidden in Flux core (R1/R3/prohibited):** a core capture renderer; runtime `permission`/`consent`/`audit`/`policy` schema fields; presenting barcode scanning, voice input or signature as a complete capture/evidence implementation; treating captured evidence as ordinary temporary files; render-and-hide permission states.
- **Host/server enforcement boundary:** camera/microphone permission, capture lifecycle, consent, storage and evidence retention/audit belong to the host, OS and server. The client UI state machine is not an enforcement authority.
- **Future implementation trigger & approval gate:** concrete host/business demand plus an independent human-approved plan (`ask-first`) defining the adapter contract. This WI does not implement it.

### SensitiveValue

- **Decision (adjudication material):** Host-owned or injected domain display adapter, or a host-injected presentation policy; not a Flux core renderer.
- **Ownership:** Host/domain adapter or independent presentation adapter; redaction/masking/reveal policy and audit are owned by the host policy layer, and whether plaintext is delivered is owned by the server.
- **Existing primitives to reuse / reference (do not rebuild):** `docs/components/input-password/design.md:22-26,61,77-80` (native password input, reveal toggle and strength meter are ordinary password UX only); `packages/nop-debugger/src/redaction.ts` (local debug-panel redaction only, not a general sensitive-value implementation); `docs/references/widget-vocabulary.md` (authored vocabulary has no permission/redaction/audit/policy terms).
- **Forbidden in Flux core (R1/R3/prohibited):** runtime `permission`/`redaction`/`audit`/`policy` fields; treating CSS `filter: blur()`, opacity or visual masking as security redaction; render-and-hide plaintext in the DOM; making a reveal action a permanent authorization grant.
- **Host/server enforcement boundary:** the server decides whether and how plaintext is sent; host policy decides masking, reveal, timeout, export redaction and audit. Masking/reveal in the UI is presentation state only and is never a security boundary.
- **Future implementation trigger & approval gate:** concrete host/business demand plus an independent human-approved plan (`ask-first`). This WI does not implement it.

### SecureInput

- **Decision (adjudication material):** Host-owned or injected domain adapter capability (banking/counter domains); not a Flux core renderer.
- **Ownership:** Host/domain adapter on top of the host/OS secure input surface (for example PIN pad, payment password, MFA code or key entry).
- **Existing primitives to reuse / reference (do not rebuild):** `docs/components/input-password/design.md:22-26,61,77-80` (ordinary password input, local reveal state and strength display only; it has no anti-screenshot, secure keyboard, randomization or device binding); `docs/components/barcode-input/design.md` and `docs/components/flux-renderers-ai/design.md` are unrelated camera/voice inputs and must not be packaged as secure input.
- **Forbidden in Flux core (R1/R3/prohibited):** claiming `input-password` is a secure input; adding a core secure-input type; runtime `permission`/`policy`/`audit` fields; promising anti-screenshot, secure keyboard or device-binding security from a client-only renderer; persisting credentials in DOM attributes, logs or serialized form snapshots; render-and-hide.
- **Host/server enforcement boundary:** the host/OS owns the secure input surface, anti-screenshot/keyboard randomization and credential handling; the domain server owns credential verification and storage policy. UI feedback is not enforcement.
- **Future implementation trigger & approval gate:** concrete host/business demand plus an independent human-approved plan (`ask-first`). This WI does not implement it.

## Prohibited Patterns

- Runtime permission expression evaluation in renderer/core.
- Inline JS execution for user-provided expressions.
- Silent catch that hides policy wiring failure.
- `new RegExp(...)` on a schema- or user-supplied pattern without `isBacktrackingSafePattern`.
- Key-copy loops over external data without the dangerous-key guard.
- Security-by-UI-hiding (render-and-hide) for sensitive nodes.

## Design Review Checklist

Before merge, answer all:

- Does this change introduce or preserve runtime permission decisions?
- Does this change introduce `new Function`, `eval`, or equivalent dynamic execution?
- Are expression paths using approved compiler/evaluator interfaces?
- Are failures observable through monitor/diagnostic hooks?
- Is optional `xui:roles` compile-time UI pruning kept outside runtime enforcement, without new runtime permission checks or fields, and not relied on as server-side authorization?
- Does docs/index and architecture docs remain consistent with the boundary?

## Documentation Sync Requirements

When this document changes or related constraints change, review:

- `docs/index.md`
- `docs/references/maintenance-checklist.md`
- relevant architecture docs for affected modules
