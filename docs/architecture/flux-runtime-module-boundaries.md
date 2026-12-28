# Flux Runtime Module Boundaries

## Purpose

This note records current module ownership at the `flux-runtime` boundary.

Use it when deciding where new runtime behavior belongs.

This document is about code placement and ownership.

For validation behavior and form semantics, use `docs/architecture/form-validation.md` as the primary document.

## Current Code Anchors

When this document needs to be checked against code, start with:

- `packages/flux-runtime/src/index.ts` for package export surface only
- `packages/flux-runtime/src/runtime-factory.ts` for runtime assembly boundaries
- `packages/flux-action-core/src/index.ts` and `packages/flux-action-core/src/action-dispatcher.ts` for action execution ownership
- `packages/flux-compiler/src/index.ts` and `packages/flux-compiler/src/schema-compiler.ts` for compiler ownership
- `packages/flux-runtime/src/validation/` for reusable validation helpers
- `packages/flux-runtime/src/form-runtime.ts` and related `form-runtime-*` files for form flow ownership
- `packages/flux-runtime/src/action-adapter.ts`, `packages/flux-runtime/src/async-data/request-runtime.ts`, and `packages/flux-runtime/src/scope.ts` for runtime subsystem placement
- `packages/flux-runtime/src/imports.ts`, `packages/flux-runtime/src/action-scope.ts`, and `packages/flux-runtime/src/component-handle-registry.ts` for action/capability/import/runtime-host boundaries

## Main Rule

`packages/flux-runtime/src/runtime-factory.ts` is the main assembly layer, while `packages/flux-runtime/src/index.ts` stays a thin package entry.

It should stay limited to:

- wiring runtime dependencies together
- creating top-level runtime factories
- exporting stable package entry points

If new logic is not trivial assembly code, it should move to a focused runtime module.

## Architecture Guardrails (Bug-Derived)

This document remains a placement guide, but the following boundaries are mandatory:

- Mutating async runtime methods must define explicit concurrency behavior (reject, dedupe, or queue) and return consistent cancellation semantics for intentionally skipped operations.
- Runtime-facing reactive contracts must be subscription-first. Non-reactive reads are allowed for command/event paths, but not as reactive render dependencies.
- Runtime state transitions should avoid silent race patterns where one in-flight call can clear state for another in-flight call.

Use `docs/references/architecture-guardrails-from-bugs.md` for detailed bug-to-guardrail mapping and verification patterns.

## Current Runtime Ownership

### Entry and assembly

- `packages/flux-runtime/src/index.ts`
  - package export surface
- `packages/flux-runtime/src/runtime-factory.ts`
  - runtime assembly
  - top-level factory composition
  - owned runtime factory wiring
- `packages/flux-runtime/src/runtime-eval-helpers.ts`
  - scope evaluation helpers extracted from the entry file
  - expression evaluation utilities used during runtime assembly
- `packages/flux-runtime/src/runtime-action-helpers.ts`
  - action-related helpers extracted from the entry file
  - action dispatch wiring utilities

### Compiler boundary

- `packages/flux-compiler/src/schema-compiler.ts`
  - top-level compiler entry and orchestration
- `packages/flux-compiler/src/schema-compiler/fields.ts`
  - renderer field classification helpers and meta-program compilation
- `packages/flux-compiler/src/schema-compiler/node-compiler.ts`
  - compiled node assembly and nested region extraction consumption
- `packages/flux-compiler/src/schema-compiler/node-compiler-helpers.ts`
  - schema-definition classification pipeline (region extraction / literal envelope / action template preservation) and compile failure nodes
- `packages/flux-compiler/src/schema-compiler/validation-collection.ts`
  - compiled validation model collection during compilation
- `packages/flux-compiler/src/schema-compiler/diagnostics.ts`
  - compiler diagnostic collection helpers
- `packages/flux-compiler/src/schema-compiler/shape-validation.ts`
  - schema-shape validation helpers used during compilation
- `packages/flux-compiler/src/schema-compiler/host-action-validation.ts`
  - host action validation and capability checks during compile
- `packages/flux-compiler/src/schema-compiler/target-enrichment.ts`
  - target enrichment helpers for compiled nodes
- `packages/flux-compiler/src/schema-compiler/symbol-helpers.ts`
  - symbol table collection helpers for schema imports (xui:imports)
- `packages/flux-compiler/src/schema-compiler/static-analysis.ts`
  - static analysis for compiled nodes (dependency collection, purity checks)
- `packages/flux-compiler/src/schema-compiler/shape-validation-utils.ts`
  - utility functions for schema shape validation
- `packages/flux-compiler/src/schema-compiler/shape-validation-rules.ts`
  - re-export hub for schema shape validation rule implementations (single-line re-exports)
- `packages/flux-compiler/src/schema-compiler/shape-validation-rules-structural.ts`
  - structural path / depends-on-root shape validation rules
- `packages/flux-compiler/src/schema-compiler/shape-validation-rules-api-schema.ts`
  - api-schema shape validation rules
- `packages/flux-compiler/src/schema-compiler/shape-validation-rules-action.ts`
  - action shape validation rules (analyzeSchemaInput recursion path)
- `packages/flux-compiler/src/schema-compiler/shape-validation-rules-source.ts`
  - source shape validation rules
- `packages/flux-compiler/src/schema-compiler/shape-validation-rules-reaction.ts`
  - reaction shape validation rules
- `packages/flux-compiler/src/schema-compiler/authoring-transform.ts`
  - authoring-time schema transformations (canonicalization, sugar lowering)
- `packages/flux-compiler/src/schema-compiler/shape-validation-analyze.ts`
  - schema shape validation analysis entry (field classification + region parameter validation driving per-node validation)
- `packages/flux-compiler/src/schema-compiler/shape-validation-node-fields.ts`
  - per-node field shape validation helpers (authoring-time value shape checks)
- `packages/flux-compiler/src/schema-compiler/shape-validation-predicates.ts`
  - shape-validation predicate and context helpers (`ActionValidationContext`, component-target contract resolution typing)
- `packages/flux-compiler/src/schema-compiler/shape-validation-traversal.ts`
  - shape validation tree traversal (validation traversal state, host-action context propagation)
- `packages/flux-compiler/src/schema-compiler/flux-value-shape-validation.ts`
  - `ValueShape` runtime-shape validation helpers
- `packages/flux-compiler/src/schema-compiler/action-selector-validation.ts`
  - action selector classification (built-in / component / namespaced) and capability checks during compile
- `packages/flux-compiler/src/schema-compiler/runtime-value-compilation.ts`
  - compiled runtime value helpers (array/object value states, value evaluation result shaping)
- `packages/flux-compiler/src/schema-compiler/validation-compiler.ts`
  - schema input validation entry (`createValidateSchemaInput`) for compiled schema validation
- `packages/flux-compiler/src/action-compiler.ts`
  - compiled action program assembly for static/ad-hoc precompile paths
  - `extractLegacyPayload` has been deleted; legacy payload extraction is no longer needed
- `packages/flux-compiler/src/compile-symbol-table.ts`
  - compile-time `$` symbol visibility substrate
- `packages/flux-compiler/src/schema-compiler-helpers.ts`
  - shared schema-compiler helpers (compile depth cap, plugin appliers, schema root preparation)
- `packages/flux-compiler/src/reaction-compiler.ts`
  - compiled reaction plan assembly (watches, dependsOn roots, static-ness analysis)
- `packages/flux-compiler/src/source-compiler.ts`
  - compiled data-source assembly (formula-backed and action-backed source compilation)
- `packages/flux-compiler/src/validation-lowering.ts`
  - authoring-time validation rule lowering (required/minLength/minItems/triggers → `CompiledValidationRule`)

Keep compiler-specific shape handling in `flux-compiler`.

Do not move generic validation helpers back into compiler modules when they can live in `packages/flux-runtime/src/validation/` or `@nop-chaos/flux-core`.

### Validation runtime flow

- `packages/flux-runtime/src/validation-runtime.ts`
  - sync validator execution entry point
- `packages/flux-runtime/src/form-runtime-validation.ts`
  - field validation orchestration
  - subtree validation entry points
  - async debounce and stale-run cancellation
- `packages/flux-runtime/src/form-runtime-owner.ts`
  - owner-local validation orchestration shared by `FormRuntime`
  - full-traversal / subtree validation coordination
  - dependent revalidation, external-error publication, owner summary computation
  - `applyChangesAndRevalidate(...)` sequencing, including the transitional lifecycle rule that owner-local writes can commit before validation resumes against the next active model generation
- `packages/flux-runtime/src/form-runtime-owner-field-states.ts`
  - shared field-state merge helpers used by owner-local external-error rebuild paths
- `packages/flux-runtime/src/form-runtime.ts`
  - `FormRuntime` assembly and form-specific specialization
  - submit orchestration, touched/visited/dirty policy, ordinary value writes, array mutation dispatch
- `packages/flux-runtime/src/form-runtime-submit-flow.ts`
  - form submit flow orchestration (async submit sequence, commit/before-submit hooks)
- `packages/flux-runtime/src/form-runtime-submit.ts`
  - submit entry point and submit state management
- `packages/flux-runtime/src/form-runtime-field-ops.ts`
  - field registration and update operations
- `packages/flux-runtime/src/form-runtime-values.ts`
  - form value write helpers and batch update operations
- `packages/flux-runtime/src/form-runtime-lifecycle.ts`
  - form lifecycle helpers (mount/unmount/dispose coordination)
- `packages/flux-runtime/src/form-runtime-status.ts`
  - form status publication and summary helpers
- `packages/flux-runtime/src/form-runtime-array-ops.ts`
  - array field mutation operations (add/remove/move)
- `packages/flux-runtime/src/form-runtime-types.ts`
  - form-runtime-internal type definitions
- `packages/flux-runtime/src/form-runtime-derived-state.ts`
  - derived field state computation (dirty/visited/touched tracking from registered field values)
- `packages/flux-runtime/src/form-runtime-owner-external-errors.ts`
  - external error injection and reconciliation
- `packages/flux-runtime/src/form-runtime-owner-lifecycle.ts`
  - form runtime lifecycle state machine (active/refreshing/disposed), dispose and refresh logic
- `packages/flux-runtime/src/form-runtime-owner-validation-utils.ts`
  - owner-local validation utility helpers shared by `FormRuntimeOwner` (lifecycle-blocked validation results, debounce cancellation glue)
- `packages/flux-runtime/src/form-store-diagnostics-bridge.ts`
  - form store diagnostics bridge (owner-matched diagnostics snapshots/summaries from live `FormRuntime` instances)
- `packages/flux-runtime/src/runtime-host-projection-scope.ts`
  - host projection scope store for projected scope views
- `packages/flux-runtime/src/runtime-owned-factories.ts`
  - factory functions for creating validation scope runtimes and other runtime-owned resources
- `packages/flux-runtime/src/form-path-state.ts`
  - per-path field state management utilities
- error classification utilities (`isAbortError`, etc.) come from `@nop-chaos/flux-core` (code-health wave 1 removed the one-line `src/error-utils.ts` forwarding module)

These files own runtime sequencing and form lifecycle behavior.

They should not become generic helper dumps.

### Validation modules

- `packages/flux-runtime/src/validation/rules.ts`
  - compiled dependency path helpers (`collectValidationDependencyPaths` — the file's only export). Schema rule extraction and trigger normalization belong to the compiler, not here: see `packages/flux-compiler/src/validation-lowering.ts` in the Compiler boundary section.
- `packages/flux-runtime/src/validation/message.ts`
  - default validation message construction
  - reads the global `MessageFormatter` from `@nop-chaos/flux-core/i18n-sink` (the only stateful read in validation)
- `packages/flux-runtime/src/validation/errors.ts`
  - validation error shaping and normalization helpers
- `packages/flux-runtime/src/validation/validators.ts`
  - built-in sync validator implementations
- `packages/flux-runtime/src/validation/registry.ts`
  - validator registration and lookup
- `packages/flux-runtime/src/validation/index.ts`
  - barrel for validation internals

This directory is the default home for reusable validation helpers.

### Action and request flow

Note:

- Action execution framework has been extracted to `@nop-chaos/flux-action-core`.
- Action precompile ownership (`compileAction(...)` / `compileActions(...)`) lives in `@nop-chaos/flux-compiler`.
- `flux-runtime` owns the `ActionRuntimeAdapter` implementation and runtime-host infrastructure.

### Action execution boundary (`@nop-chaos/flux-action-core`)

- `packages/flux-action-core/src/action-dispatcher.ts`
  - top-level action dispatch orchestration
  - dispatch ordering across built-in / component / namespaced paths
  - selector classification + args evaluation before runtime invocation
  - debounce, retry, and timeout composition entry
  - consumes `ActionRuntimeAdapter` as the single runtime invocation outlet for built-in / component / namespaced actions
- `packages/flux-action-core/src/action-core.ts`
  - action-evaluation helpers
  - compiled-value evaluation in action context
  - action monitor payload/result shaping
  - result classification and branch bindings
- `packages/flux-action-core/src/operation-control.ts`
  - timeout / retry / abort helpers (generic async execution control)
  - shared by action and request execution paths
- `packages/flux-core/src/utils/debounce.ts`
  - debounce utilities for action execution
  - re-exported by `flux-action-core` (`cancelPendingDebounce`, `scheduleDebounce`)

Runtime compiler ownership rule:

- `@nop-chaos/flux-action-core` must stay compiler-independent at runtime.
- Action dispatch consumes injected `actionProgramCompiler` / `expressionCompiler` contracts from runtime assembly instead of importing `@nop-chaos/flux-compiler` directly.
- `packages/flux-runtime/src/runtime-factory.ts` is the owner that wires compiler implementations into the action dispatcher/runtime adapter boundary.

### Action adapter and runtime-specific execution (`flux-runtime`)

- `packages/flux-runtime/src/action-adapter.ts`
  - implements `ActionRuntimeAdapter` interface from `flux-core`
  - provides the unified runtime invocation boundary for built-in, component-targeted, and namespaced actions
  - keeps built-in payload args-centric at the adapter surface; narrower DTO normalization stays inside runtime implementation details
  - delegates to form/page/surface runtimes via `ActionContext`
- `packages/flux-runtime/src/runtime-action-helpers.ts`
  - runtime-owned async validation helpers and ajax-side request glue
  - delegates generic request-control resolution to `@nop-chaos/flux-action-core`

### Request and async-data boundary (`flux-runtime`)

- `packages/flux-runtime/src/async-data/request-runtime.ts`
  - request execution (`executeApiSchema`)
  - adaptor application
  - request cancellation plumbing
  - shared request substrate behind ajax actions, form submit actions, async validation actions, and data-source producer requests
- `packages/flux-runtime/src/async-data/request-runtime-adaptor.ts`
  - request/response adaptor shaping shared by request execution paths
- `packages/flux-runtime/src/async-data/api-cache.ts`
  - cache store for request results
- `packages/flux-runtime/src/async-data/async-governance.ts`
  - runtime-local async run governance shared by data-source, reaction, and async validation paths
  - internal substrate only; not evidence of a separate request/data package owner
- `packages/flux-runtime/src/async-data/source-executor.ts`
  - anonymous source execution body orchestration
  - shared runtime substrate for source-enabled props; React host helpers should call into this path rather than own a separate source semantic model
  - evaluates formula sources directly and routes action-backed source bodies through action dispatch
- `packages/flux-runtime/src/async-data/data-source-state.ts`
  - data source state types and utilities
- `packages/flux-runtime/src/async-data/data-source-runtime-utils.ts`
  - shared utilities for data source runtime implementations
- `packages/flux-runtime/src/async-data/reaction-runtime-helpers.ts`
  - reaction runtime helper functions (limit reporting, watch evaluation, ID generation)
- `packages/flux-runtime/src/async-data/formula-data-source-controller.ts`
  - formula-based data source controller
- `packages/flux-runtime/src/async-data/api-data-source-controller.ts`
  - thin API data-source controller coordinator (`start` / `stop` / `refresh` / `reset` shell)
- `packages/flux-runtime/src/async-data/api-data-source-controller-types.ts`
  - API data-source controller input contract and mutable controller-state shape
- `packages/flux-runtime/src/async-data/api-data-source-controller-state.ts`
  - controller-local state creation, state publication, async-governance settle helpers, and stop-condition evaluation
- `packages/flux-runtime/src/async-data/api-data-source-controller-runtime.ts`
  - request execution, cache/publish flow, request dedup, stale-settle handling, and refresh orchestration
- `packages/flux-runtime/src/async-data/api-data-source-controller-helpers.ts`
  - helper functions for API data source controller (abort helpers, state transforms, request-state shaping)
- `packages/flux-runtime/src/async-data/request-in-flight-registry.ts`
  - per-key in-flight request dedup registry (same-key concurrent requests share one run and abort on dispose)
- `packages/flux-runtime/src/async-data/blob-download.ts`
  - blob download execution helpers (content-disposition filename extraction, object-URL revoke timing)

### Source and reaction runtime (`flux-runtime`)

- `packages/flux-runtime/src/async-data/data-source-runtime.ts`
  - barrel for formula-backed and action-backed data-source controllers plus anonymous source execution
  - does not own a second action executor
- `packages/flux-runtime/src/async-data/source-registry.ts`
  - scope-scoped source registration and replacement
  - source invalidation/refresh routing
  - source debug snapshot ownership
  - migrated from `let disposed = false` to `AbortController` for async cancellation
- `packages/flux-runtime/src/async-data/source-observer.ts`
  - source observation helpers (snapshot shaping, input-equality guards for observed sources)
- action-backed remote data-source controllers own refresh/poll/status/publication lifecycle; their remote producer requests should target the ajax action / `ActionRuntimeAdapter` path while preserving owner-local orchestration
- source-enabled prop helpers in `flux-react` are host wiring over these runtime-owned source modules, not an ownership boundary of their own
- `packages/flux-runtime/src/async-data/reaction-runtime.ts`
  - scope-scoped reaction registration and replacement
  - reaction scheduling / loop guard behavior
  - reaction debug snapshot ownership
  - uses `helpers.dispatch` port to consume action-core dispatcher
  - migrated from `let disposed = false` to `AbortController` for async cancellation
  - `registerReaction(input)` now returns a `ReactionRegistration` whose concrete object is a `ForceableReactionRegistration` (extends base with `force(paths?)`); the `force` closure is hidden behind the base return type so existing callers stay transparent
- `packages/flux-runtime/src/renderer-reaction-handle.ts`
  - `createRendererReactionHandle(...)` builds a `ReactionHandle` from a `CompiledReactionPlan` for `kind: 'reaction'` fields
  - synthesizes a static watch, self-subscribes to scope changes on `dependsOn` roots, applies `filterScopeChangeByIgnoredRoots` for `ignoreWritesTo`, and maintains the ready/pause state machine
  - per-fire `AbortController` chain (new fire aborts in-flight) composed via `composeAbortSignals(...)` in `abort-signal-helpers.ts`
- `runtime-factory.ts` exposes `registerRendererReaction(input)` on `RendererRuntime`, parallel to `registerReaction`; it returns a `ReactionHandle` (not the internal `ForceableReactionRegistration`) because the React lazy proxy needs `dispatch`/`force`/`ready`/`pause`/`resume`
- `runtime-factory.ts` still uses the boolean `disposed` pattern for synchronous dispose gating (by design)
- `packages/flux-runtime/src/abort-signal-helpers.ts`
  - `composeAbortSignals` shared per-fire cancellation composition (used by the renderer reaction handle)
- `packages/flux-runtime/src/surface-runtime.ts`
  - shared dialog/drawer surface ownership
  - stack-based open/close behavior and disposal hooks
- `packages/flux-runtime/src/surface-hooks.ts`
  - surface lifecycle hook dispatch (`dispatchInOwner` — close/submit-success/submit-error hooks with `$formData` / `$result` / `$hook` bindings)
- `packages/flux-runtime/src/status-owner.ts`
  - readonly status-summary publication helpers such as `statusPath` projection and owner-status binding helpers
  - cleanup-safe `statusPath` publication semantics, including the supported `publishOwnerStatus(scope, statusPath, undefined)` unmount cleanup path
- `packages/flux-runtime/src/scope-change.ts`
  - changed-path dependency matching
- `packages/flux-runtime/src/runtime-plugins.ts`
  - plugin ordering and similar hot-path coordination helpers

### Action/capability/import host boundaries

- `packages/flux-runtime/src/action-scope.ts`
  - lexical namespaced-action lookup
  - scope-local namespace registration and debug snapshot ownership
- `packages/flux-runtime/src/component-handle-registry.ts`
  - lexical component-handle registration and lookup by `cid` or `componentId`
  - debugger-facing handle debug-data ownership
- `packages/flux-runtime/src/composite-field-handle.ts`
  - composite field (array-form) component handle creation (`addItem` / `removeItem` / `moveItem`)
- `packages/flux-runtime/src/form-component-handle.ts`
  - form component handle creation (`submit` / `validate` / `reset` / `refresh` / value methods)
- `packages/flux-runtime/src/input-component-handle.ts`
  - input component handle creation (`clear` / `reset` / `focus` / `open` / scan methods)
- `packages/flux-runtime/src/surface-component-handle.ts`
  - dialog/drawer surface component handle creation (`open` / `close` / `toggle`)
- `packages/flux-runtime/src/refresh-nearest.ts`
  - nearest refresh target resolution across component handles and data sources (`refresh-nearest` API)
- `packages/flux-runtime/src/imports.ts`
  - import-module load dedupe
  - action-scope-local imported namespace registration lifecycle
  - expression-helper publication for imported aliases
- `packages/flux-runtime/src/import-stack.ts`
  - ImportFrame/ImportStack frame lifecycle management
  - alias visibility and import-frame push/pop
  - expression-binding resolution for imported aliases

These modules are runtime-host infrastructure.

They should not be folded into `ScopeRef`, pure domain cores, or generic renderer components.

Important boundary note:

- `flux-action-core` still knows how to classify selectors (`built-in` vs `component:<method>` vs `namespace:method`) and evaluate compiled payloads.
- But it no longer reaches directly into component or namespace providers as an execution boundary concern; all three action families now enter runtime through `ActionRuntimeAdapter`.
- `ActionScope` and `ComponentHandleRegistry` remain runtime-owned capability registries, not parallel action executors and not action-core-owned infrastructure.

### Scope and state plumbing

- `packages/flux-runtime/src/scope.ts`
  - scope store creation
  - lexical lookup behavior
  - scope materialization and update behavior
- `packages/flux-runtime/src/form-store.ts`
  - form store state updates (`createFormStore`; page/surface store updates live in `page-store.ts` / `surface-store.ts`) — the legacy zustand bodies of `scope-store.ts`/`form-store.ts`/`page-store.ts`/`surface-store.ts` were retired in WI9; all four are kernel-backed facades over `state-kernel/kernel-record-store.ts` (shared observer registry / change helpers live in `scope-store-shared.ts`, which dissolved the scope-store↔kernel-scope-store dependency cycle)
- `packages/flux-runtime/src/state-kernel/` — the state-management kernel (owner: `docs/architecture/state-management-kernel.md`)
  - `kernel.ts` — StateKernel implementation with pluggable record storage (`get/set/update/batch`, `subscribeDeps`, `watch`, `computed`, `local`); production default is the signal backend (WI11, `kernel-signal-backend.ts` over `alien-signals`, `ScopeSignalRegistry` path→signal cells); the stage-A storage survives only as a test-local replica (`__tests__/stage-a-kernel-replica.ts`, registered via the test-level `options.backend` seam) — zustand left flux-runtime with WI11
  - `kernel-contract.ts` — internal contract types (WI1 freeze; never exported from the package barrel)
  - kernel diagnostic surfaces (FW-13, plan `2026-12-28-fw13-debugger-perf-diagnostics-plan.md`): three READ-ONLY / pure-counting channels attached as NON-ENUMERABLE members on the kernel object (WI6 `__graphEdgeStats__` precedent) — `__kernelReadEdges__()` (① real read-edge snapshot `{graphTrack, degraded, edges[{fromPath, entrySeq, roots, armedGraphEdge}]}`; collector-recorded per-entry dep paths, root granularity; `degraded: true` + `armedGraphEdge: false` on backends without `subscribeRoots`, no fabrication), `__fanoutStats__(topN?)` (② per-path write→flush/candidates/rechecks/hits counting bypass inside the flush loop; instance-cohesive, path-level ranking only, never changes candidate/notification sets), `__formulaEvalStats__()` (③ per-computed-node eval counts behind the explicit module-level gate `setKernelFormulaEvalCountersEnabled` — not `import.meta.env`; off = single boolean check, zero counters). The frozen `kernel-contract.ts` surface is unchanged; diagnostics-only boundaries, never exported from a barrel.
  - kernel per-write timeline (FW-9, plan `2026-12-28-fw9-commit-profile-why-verdict-plan.md`): `__kernelWriteTimeline__()` — fourth READ-ONLY NON-ENUMERABLE diagnostic member, pushed at the SAME FW-13 `recordFlush` bypass point (no second instrumentation): per-flush `{revision, paths, notifiedCount, timestamp}` ring buffer (capacity 256, overflow overwrites oldest and reports `dropped`/`degraded` honestly); instance-cohesive, never changes candidate/notification sets (red line 3), consumed by nop-debugger's `diag:commit` commit-profile alignment.
  - `kernel-record-store.ts` — kernel record container backing the form/page/surface store facades (WI9; per-store revision record = always-notify-on-commit, cached snapshot identity)
  - `kernel-scope-store.ts` — kernel adapter for `ScopeStore` (snapshot/lastChange/subscribe face)
  - `projected-scope.ts` — parameterized ProjectedScope + readonly binding (WI3 merged wrapper; reached via the internal `project()` extension)
  - `item-scope.ts` — unified `createItemScope` per-item scope keyed cache (WI4; reached via the internal `__createItemScope__` extension)
  - `locals.ts` — unified locals channel (`$slot` frames, `$form/$crud/$page` readonly views, `$_crud.*`/`$_picker.*` LocalCell storage; WI5)
  - `surface.ts` — unified `scope.surface(kind, options)` child-scope construction + per-runtime child-scope factory registry (WI6)
  - `scope-kernel-extensions.ts` — attaches `computed`/`watch`/`subscribeDeps`/`hitsDependencies` to scope objects (WI7/WI12 internal extensions)
  - `scope-subscribe-deps.ts` — single change channel for dependency subscriptions (WI12 entry; WI9 single-form convergence). FW-1 (plan `2026-12-28-fw1-store-channel-deps-index-plan.md`): kernel-channel entries carrying a static `deps` set are root-bucket indexed and hit-tested inside the kernel flush loop (kernel-scope-store registers business change paths into the flush change via the annotated `__writeRecord__` write — per-store-class ruling: flush change ≡ `getLastChange()` for this store class); `deps: undefined` entries stay conservative alwaysBucket with the in-module hit test (source-registry diagnostics-before-hit ordering, node-resolution fallback OR gate); backplane channels (store-backed adapters, composite, local projections) keep the in-module filter/hit-test path unchanged.
- `packages/flux-runtime/src/form-runtime-owner-traversal.ts`
  - owner validation traversal (`runOwnerValidationForm` / `runOwnerValidationSubtree`) behind an explicit `OwnerTraversalContext` seam; the aggregate error state (errors/fieldErrors/validatedPaths) is local to the traversal entry; shared `pushDependentValidationFailure` publisher (code-health wave 1)
- `packages/flux-runtime/src/form-store-owned.ts`
  - owned form store projection (per-owner summary state, owned field-state separation, `createOwnedFormStore`)
- `packages/flux-runtime/src/page-store.ts`
  - page store creation and state updates (data, refresh tick)
- `packages/flux-runtime/src/surface-store.ts`
  - surface store creation and state updates (entry stack, uncontrolled-open tracking)
- `packages/flux-runtime/src/form-runtime-state.ts`
  - initial form field-state derivation
- `packages/flux-runtime/src/form-runtime-array.ts`
  - runtime-specific array field-state remapping
- `packages/flux-runtime/src/form-runtime-registration.ts`
  - runtime field registration lookup and synchronization
- `packages/flux-runtime/src/form-runtime-subtree.ts`
  - subtree target collection helpers

`ScopeRef` remains the data lookup/update contract only.

Do not turn it into a mixed behavior registry for:

- namespaced actions
- component handles
- source/reaction runtime entries
- import loaders or debugger state

### Page and node runtime helpers

- `packages/flux-runtime/src/page-runtime.ts`
  - page runtime creation
  - page-shell state such as refresh tick and root scope ownership
- `packages/flux-runtime/src/node-runtime.ts`
  - resolved node meta and prop evaluation helpers
- `packages/flux-runtime/src/node-resolver.ts`
  - runtime target resolution across nearest-owner semantics, component targets, and compatibility carriers

### Projected form runtime (form-advanced detail-view, current state)

- `packages/flux-renderers-form-advanced/src/detail-view/projected-form-runtime.ts` owns the form-runtime/store projection half for InlineForm-style child forms (complements the runtime-owned ProjectedScope half above, which is the ScopeRef projection).
- Single-projection construction (smk-followups M2-WI3, 2026-12-26): `createProjectedFormRuntime(parentForm, options)` is the single authoritative entry. With `storeProjection: { ownerRootPath, scalarValueAlias?, projectValues? }` and `store` omitted, it internally constructs the projected store from the same `createPathBinding` instance, so the store half's `toAbsolute` mapping and the runtime half's `prefixPath` mapping come from one construction call; an explicit `store` still bypasses internal construction (characterization contract preserved). The four consumption points (object-field / array-field `createItemFormProxy` / condition-builder `createItemForm` / variant-field `createVariantFormProxy`) all use the single-call form; ad-hoc paired `createProjectedFormStore` construction is gone from production code (the export survives only for the two characterization suites that consume it directly).

## Diagnostics And AI Extension Packages

- `@nop-chaos/nop-debugger` attaches at the host boundary (`decorateEnv` / plugin / `setRuntime` / `setComponentRegistry`); it is diagnostics infrastructure, not part of the `flux-core → flux-runtime → flux-react` execution chain, and it never mutates runtime semantics.
- Dependency-direction note (M0, plan 2026-11-22-mmr-m0): `nop-debugger` holds a runtime `dependencies` edge on `@nop-chaos/flux-react` — introduced when its panel hooks migrated off the npm `use-sync-external-store/shim/with-selector` onto flux-react's compiler-safe fork. This is a legal downward edge (debugger UI consumes the render layer's subscription hook, the same layer every renderer package sits on); it does not make the debugger part of the execution chain, and the npm shim is no longer imported anywhere under `packages/*/src`.
- `@nop-chaos/nop-debugger-ai` depends ON `nop-debugger` + `flux-renderers-ai` (never the reverse). `nop-debugger` carries zero AI imports/dependencies — mechanically asserted by its boundary test. The AI capability is host-opt-in and removable as a whole (default-off, zero-load when unregistered).
- The AI extension consumes read-only debugger automation plus the controller-level schema-patch seam (validate/audit/apply-revert with a host-registered applier); it does not reinterpret or bypass runtime ownership — schema truth stays host-owned. Contract: `docs/architecture/nop-debugger-ai.md`.

## Where To Add A New Validation Rule

For a new built-in sync rule:

1. Add schema extraction in `packages/flux-compiler/src/validation-lowering.ts` if the rule has schema syntax — authoring-time lowering lives there (`collectSchemaValidationRules` / `normalizeValidationTriggers` / `normalizeValidationVisibilityTriggers` → `CompiledValidationRule`); it is compiled into node output and consumed by the runtime.
2. Add the validator implementation in `packages/flux-runtime/src/validation/validators.ts`.
3. Add default messaging in `packages/flux-runtime/src/validation/message.ts` if needed.
4. Add focused coverage in existing runtime validation suites such as `packages/flux-runtime/src/__tests__/validation-rules.test.ts`, `packages/flux-runtime/src/validation/validation-lifecycle-contracts.test.ts`, `packages/flux-runtime/src/validation/validators.test.ts`, or other colocated validation contract tests.
5. Add or update integration coverage in active runtime test files such as `packages/flux-runtime/src/__tests__/runtime-validation.test.ts`, `packages/flux-runtime/src/__tests__/runtime-validation-compiled.test.ts`, `packages/flux-runtime/src/__tests__/owner-validation-lifecycle-contracts.test.ts`, `packages/flux-runtime/src/__tests__/form-validation-resilience.test.ts`, or other colocated runtime contract tests when behavior changes.

For async rules:

- keep the generic rule shape in compiled validation metadata
- keep debounce and stale-run behavior in `packages/flux-runtime/src/form-runtime-validation.ts`
- do not force async request flow into the sync validator registry

## `flux-compiler` Versus `validation/`

Keep code in `packages/flux-compiler/src/schema-compiler.ts` when it is primarily about schema shape:

- region extraction
- node tree traversal
- deep nested structure normalization
- ownership of compiled node paths
- renderer-driven field splitting into meta, props, regions, and events

Keep code in `packages/flux-runtime/src/validation/` when it is primarily about validation semantics:

- consuming the compiled validation rules produced by authoring-time lowering (`packages/flux-compiler/src/validation-lowering.ts` → `CompiledValidationRule`)
- reading normalized triggers from compiled validation metadata (schema-side extraction and normalization live in the compiler)
- building messages
- shaping validation errors
- implementing reusable rule checks
- managing validator lookup

If a helper can be reused without knowledge of compiled regions or deep schema transformation, it usually belongs in `packages/flux-runtime/src/validation/`.

## Renderer Shared Primitives

Shared field chrome lives in `packages/flux-renderers-form/src/renderers/shared/`.

`resolveGap` is part of the shared renderer/runtime surface through `@nop-chaos/flux-react`; `flux-renderers-basic` no longer keeps a local duplicate copy.

`crud-renderer.tsx` builds its `$crud` binding through the internal `project()` scope extension of the merged WI3 ProjectedScope (`packages/flux-runtime/src/state-kernel/projected-scope.ts`); the former `createReadonlyScopeBinding` public exports (flux-runtime/flux-react roots) were removed in WI3 (plan `2026-12-23-2300-1-wi3-scopeview-normalization-plan.md`, Decision D3).

`schema-compiler-registry.test.ts` no longer imports `@nop-chaos/flux-renderers-data`.

`content` → `data` single-hook edge (SD-03, plan `2026-12-26-code-health-wave-2-plan.md`, 2026-12-26): `useItemScopeBinding` lives in `packages/flux-renderers-data/src/use-item-scope-binding.ts` (co-located with the WI4/WI5 `item-scope.ts` adapter it wraps) and is exported from the data barrel; `flux-renderers-content/src/cards-renderer.tsx` consumes it through a single barrel import (accept-and-annotate comment at the import site, `table-cell-chrome.tsx` adjudication form). Rationale: cards and list are the same-family item containers; the WI4 unified item-scope construction owner is the data package, and hosting the hook beside `createItemScopeOn` keeps a single item-scope adapter alive instead of parameterizing container extras (rowRef / option-row / reorder stay with each component). The former content-local `item-scope.ts` adapter mirror was deleted with it.

`@nop-chaos/flux-renderers-form` root now keeps an explicit named shared field-extension surface for first-party renderer packages instead of a blanket wildcard export of the entire field-utils barrel. Shared field chrome, validation-trigger helpers, and controller hooks that are intentionally cross-package stay documented and named; additional internal helpers should not re-expand through root `export *` patterns.

Use that area for small repeated presentation primitives such as:

- field labels
- field hints
- help text
- validation message chrome

Do not add a shared primitive just because two controls look similar once.

Add one when:

- markup is repeated across multiple controls
- accessibility semantics stay consistent after extraction
- the primitive removes renderer noise without hiding field-specific behavior

## Maintenance Rule

No runtime entry file should become the default home for new behavior.

When in doubt, prefer one more focused module over growing a general-purpose file.

Corollary:

- if a concern has become its own stable runtime boundary (`action-scope`, component handles, imported namespace lifecycle, operation control, status publication), keep it in its focused module instead of re-inlining it into `index.ts` or `action-runtime.ts`

Current rule for plugin ordering:

- sort renderer plugins once at runtime creation
- lower `priority` runs first
- equal priorities preserve original declaration order

## Compatibility Layer Cleanup

The `selection`/`target` compatibility aliases for `selectionTarget` have been removed from the report-designer manifest (`report-designer-manifest.ts`); only `selectionTarget` remains in scope data.

## Package Entry Boundaries

`@nop-chaos/flux-react` root exports are now limited to the stable renderer/runtime surface. Internal orchestration helpers and raw contexts that are still needed by renderer packages live behind `@nop-chaos/flux-react/unstable`.

`@nop-chaos/flux` is now the supported host-facing facade package.

Its boundary is intentionally narrower than the internal package graph:

- hosts should create the default renderer stack through `createFluxRendererRegistry()` or `createFluxSchemaRenderer()` from `@nop-chaos/flux`
- hosts should import Flux package CSS through `@nop-chaos/flux/style.css`
- hosts should not import `@nop-chaos/flux-core`, `@nop-chaos/flux-runtime`, `@nop-chaos/flux-react`, or `@nop-chaos/flux-renderers-*` directly for ordinary page rendering
- `@nop-chaos/flux` may compose those internal packages at build time, but the packed manifest must not expose them as host-install requirements

The facade package currently owns the release-shaped host contract only:

- stable renderer creation entry points
- stable host env/schema/registry-facing types owned by the facade package
- CSS isolation boundary under `.nop-flux-root`

It does not change code ownership of runtime/compiler/react modules. Internal runtime semantics still belong to their existing packages.

Current unstable-only examples (live `@nop-chaos/flux-react/unstable` re-export set; `RenderNodes` and the raw contexts such as `FormContext` / `ScopeContext` / `RuntimeContext` were stabilized into the root barrel on 2026-05-26 and are no longer unstable-only):

- internal helper surfaces such as `createHelpers`, `mergeActionContext`, `EMPTY_SCOPE_DATA`, and `rendererHooks`
- raw context exports that are not yet part of the stable barrel, such as `RenderInstancePathContext` / `StructuralLoopContext` / `useRequiredContext`
- runtime-owned internals re-exported for bridge use, such as `publishOwnerStatus` and `executeApiObject` (the `createProjectedScopeStore` slot was removed in WI3)

The WI3 merged ProjectedScope remains runtime-owned (`packages/flux-runtime/src/state-kernel/projected-scope.ts`) and is reachable only through the internal `project()` extension attached to runtime scopes — deliberately not on any package barrel (no new public exports, plan `2026-12-23-2300-1-wi3-scopeview-normalization-plan.md`).

`useSyncExternalStoreWithSelector` is exported from the `@nop-chaos/flux-react` root (2026-08-07, plan `2026-08-07-1023-2` 18-01 方案 B): the flux-react-internal fork was promoted to the stable barrel so the `@nop-chaos/flux` facade's ESM shim (`flux-bundle/src/use-sync-external-store-shim.ts`) can consume it through the bare specifier `@nop-chaos/flux-react` instead of a cross-package `../../flux-react/src/...` relative import. The npm `use-sync-external-store` shim stays out of flux-react (its dependency was removed as unused); the flux-bundle vite alias that redirects `use-sync-external-store/*` to the facade shim remains load-bearing for @tiptap/react's CJS shim imports in the browser bundle.

The same rule now applies to `@nop-chaos/flow-designer-renderers`: the root entry keeps the stable schema/manifest registration surface, while Xyflow bridge primitives, palette/canvas internals, and designer context helpers move behind `@nop-chaos/flow-designer-renderers/unstable`.

### `@nop-chaos/flux-renderers-industrial`（I15.2 增量）

Industrial HMI/SCADA 域包，注册 `scada-canvas` 单 renderer（`registerScadaRenderers`）。边界要点（详见 `docs/components/industrial-hmi/design-renderer.md`、`renderer-boundary-audit.md`）：

- **契约归属**：`scada-canvas` 是**自包含域组件**——组态 JSON（`config`）为唯一事实源，leafer 场景树是其渲染投影（引擎内部状态不进 React scope、不写 scope，INV-4/INV-5 边界）；渲染期经标准 RendererComponentProps（props/meta/regions/helpers）。
- **引擎依赖**：leafer-ui + `@leafer-in/viewport`（A1 固化 `tree: { type: 'viewport' }`）为包内私有依赖；App 三层模型（ground/tree/sky）显式创建（gate-3 类 mock↔真实漂移修复），sky 层承载交互覆盖物（hover 高亮）。
- **事件通道（D-1 裁定）**：schema 级 `events` 注册为整体 prop（flux-compiler 无点号字段支持），renderer 桥接层经 `createNormalizedActionEvent` + `helpers.dispatch` 派发——与平台 props.events 通道同源，不新增平行事件协议。
- **数据桥接**：点表 flux 轨经 `useScopeSelector` + flux-formula（复用平台能力，不重复实现 scope 订阅）；高频点表刷新经刷新流水线合帧（不逐点 setState 直刷 React，性能红线）。
- **测试句柄**：`window.__flux_scada_<cid>` 引擎侧唯一所有权（`engine/test-handle.ts`），生产裁剪属 host 配置；e2e 程序化断言锚点（roadmap 测试纪律：canvas 一律 Playwright 程序化断言、禁截图、不引 node-canvas）。
- **性能红线**：1 万点批量注入合并帧（renderDelta=1）、10 万图元首屏 <2s / 拖动 ≥45fps / 内存 ≤320MB（`docs/analysis/industrial-hmi/benchmark-report.md` 固化口径）。

## Namespaced Host Provider Result Contract

Workbench host families that publish namespaced providers through `ActionScope` should converge on one result baseline:

- provider adapters own host-command normalization at the package boundary instead of forwarding `Record<string, unknown> + as any` glue into domain cores
- host command failures surface through top-level `ActionResult.error`
- any payload returned by the domain core remains available in `ActionResult.data`
- when a host/core failure is not already an `Error`, provider adapters should preserve the original payload through `Error.cause` instead of flattening it into `String(error)`
- renderer-owned bridge helpers that must adapt host-specific structured failure context such as Flow Designer command `reason` or create-dialog submit failure results should keep that context reachable through the final `ActionResult.cause` / monitor details rather than dropping it at the bridge boundary

`spreadsheet-renderers` and `report-designer-renderers` now follow this baseline through package-local host action providers, matching the established flow/word host family pattern.

## Bundle Default Registration Face (2026-09-06, current state)

`@nop-chaos/flux` (flux-bundle) default facade registers **9 renderer families** in `registerDefaultFluxRenderers` — basic, form, form-advanced, data, content, layout, **mobile** (pull-refresh/infinite-scroll/swipe-cell/countdown 等, via `@nop-chaos/flux-renderers-mobile` workspace dep + `registerMobileRenderers` — nop-chaos-next 壳的移动端形态依赖本缺省注册；plan 820 勘误：mall-mobile 退役后 mobile 由 host-registered 改为缺省注册, live 核对 2026-10-31), **scheduling** (kanban/calendar/gantt/barcode-input, via `@nop-chaos/flux-renderers-scheduling` workspace dep + `registerSchedulingRenderers`), and **3d** (`registerThreeRenderers` — registration is synchronous while the three.js implementation loads lazily through `createLazyRendererComponent` on the first `three-canvas` node, so three.js never enters the main chunk), **mobile** and **scheduling** follow the same unified lazy mechanism since FW-4 (2026-12-28): `registerMobileRenderers` / `registerSchedulingRenderers` stay synchronous definition registrations while their implementation components load lazily through `createLazyRendererComponent` async chunks (mobile package entry no longer re-exports implementation components). The bundle `style.css` re-exports the scheduling package styles via `@import`; the `ai`, `graph`, and **xlang-debug-editor** families are host-registered on demand — followups WI4 (2026-12-26) unbound `@nop-chaos/flux-xlang-debug` from the flux-bundle dist entirely (import/re-export/default registration/devDep removed, xlang chunk gone from dist; hosts self-install `@nop-chaos/flux-xlang-debug` and call `registerXlangDebugEditorRenderers(registry)`, same shape as ai/graph), which also removed the flux-bundle `zustand` peer (dist zero zustand runtime imports: the scheduling vanilla stores now use a scheduling package-local minimal store factory). The scheduling and mobile packages stay devDependencies of flux-bundle and are bundled (not externalized) — they introduce no new runtime package boundary for hosts; hosts embedding the facade get mobile, scheduling, and 3d renderers by default and must register the other families explicitly.

## Related Documents

- `docs/references/terminology.md`
- `docs/architecture/form-validation.md`
- `docs/architecture/renderer-runtime.md`
- `docs/architecture/flux-core.md`
