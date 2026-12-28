# Action Scope And Imports

## Purpose

This document defines the active extension model for non-built-in actions and declarative external library imports.

Use it when:

- extending the action system for complex domain hosts such as flow-designer or report-designer
- introducing declarative external library imports through `xui:imports`
- deciding how schema fragments should invoke host or imported capabilities
- changing the boundary between data scope, action dispatch, and host runtime bridges

This document replaces the earlier lexical-scope-method-dispatch proposal. The active direction is not to turn `ScopeRef` into a general method table, but to add a separate action-scope layer that keeps data lookup and behavior lookup distinct.

It also defines a separate component-targeted invocation model for actions that need to locate a specific rendered component instance by `componentId` and invoke an explicitly exposed capability such as form submission. (`componentName` targeting was removed; `componentId` resolves `handle.id` first, then `handle.name`.)

## Normative Baseline

The architecture baseline keeps these properties:

- `ScopeRef` is a data scope, not a behavior registry; see `packages/flux-runtime/src/scope.ts`
- source/reaction runtime ownership may still be scoped by `ScopeRef.id`, but that ownership should live in runtime sidecars rather than as methods on `ScopeRef`
- if a scope-scoped runtime sidecar is needed, prefer a `RendererRuntime`-owned `scopeEntries` structure keyed by `ScopeRef.id`
- actions are dispatched by a centralized built-in dispatcher keyed by `action.action`; see `packages/flux-action-core/src/action-dispatcher.ts`
- `ActionSchema` uses `action: string` and optional structured fields such as `args?: Record<string, SchemaValue>`; see `packages/flux-core/src/types/actions.ts`
- React renderers can only change descendant scope explicitly through fragment render options such as `render({ scope })` or `render({ bindings })`; see `packages/flux-react/src/helpers.tsx` and `packages/flux-react/src/render-nodes.tsx`
- flow-designer and report-designer architecture already assume `schema reads fixed host scope snapshot` and `writes go through namespaced actions`; see `docs/architecture/flow-designer/design.md` and `docs/architecture/report-designer/design.md`

Those constraints mean the extension model must preserve:

- data scope semantics
- namespaced action semantics
- explicit component instance targeting when a caller must reach one specific renderer instance
- explicit host-scope rendering boundaries
- pure domain-core package boundaries

## Problem

The current action model is effective for platform actions such as:

- `setValue`
- `ajax`
- `openDialog`
- `openDrawer`
- `closeSurface`
- `refreshTable`
- `submitForm`

But it becomes awkward for complex domain hosts and imported libraries because:

- every new domain action tends to push more logic toward a centralized dispatcher
- complex hosts often end up with direct imperative calls in renderer code instead of going through the schema action pipeline
- external library capabilities have no first-class declarative import and invocation model
- action authors sometimes need to reach one specific component instance such as a form, table, or designer shell by id or name
- data scope and behavior lookup are currently forced through unrelated mechanisms

Flow-designer demonstrates the current capability-facade boundary. The runtime exposes a `designer` namespace provider through `ActionScope`, and schema-visible actions such as toolbar commands can dispatch `designer:*`. Internal components (inspector, palette, canvas handlers) use direct `core.dispatch()` calls, which is correct owner-internal behavior — they are not schema-rendered and do not need to route through ActionScope.

## Main Design Rule

Keep two distinct lookup systems:

- data scope resolves values such as `${doc.name}` or `${activeNode.id}`
- action scope resolves callable namespaces such as `designer:addNode` or `demo:open`

And add a third explicit targeting mechanism:

- component registry resolves one specific rendered component instance such as `componentId: userForm`

Do not overload `ScopeRef` so that one mechanism must serve both roles.

Static contract note:

- namespace-targeted capabilities and component-targeted capabilities may share the same structural method-contract language
- runtime lookup still remains split between `ActionScope` and `ComponentHandleRegistry`
- do not force both into one runtime registry just because they share similar method metadata

## Mental Model

The current runtime should be read as five distinct layers:

- `ScopeRef` = data lexical scope
- `ActionScope` = capability lexical scope
- `ComponentHandleRegistry` = instance-target capability lookup
- `xui:imports` = declarative provisioning of imported namespace providers into an import-owned child `ActionScope`
- `xui:actions` = schema-local named action chain definitions, compiled into `ActionScope` registrations with lexical inheritance

### Relationship To Host Projection And Import Frames

The runtime must keep four different concepts separate even when one owner publishes more than one of them:

- `Host Projection` = readonly host snapshot admitted into schema-visible data scope
- `ActionScope` = lexical namespace lookup for namespaced actions
- `ComponentHandleRegistry` = instance-target lookup for one mounted renderer/component handle
- `ImportFrame` / `ImportStack` = lexical alias ownership for imported helpers and imported namespace lifetime

These layers are related, but they must not be collapsed into one generic "host boundary" bag.

Rules:

- `Host Projection` is about readonly data visibility. It does not by itself imply `actionScopePolicy: 'new'`.
- `ComponentHandleRegistry` is about instance lookup. It does not replace `ActionScope`, and `ActionScope` does not replace it.
- `xui:imports` is an import declaration, not a host projection declaration, not a component-registration declaration, and not a renderer policy flag.
- `ImportFrame` tracks lexical alias ownership (`$demo`) and import lifetime; the import-owned child `ActionScope` carries imported capability providers (`demo:open`).
- A renderer may own more than one of these boundaries at once, but each boundary still keeps its own contract and lifecycle.

Practical reading shortcut:

- `${activeNode.id}` is `Host Projection` / scope visibility
- `designer:addNode` is `ActionScope` lookup
- `component:submit` with `componentId` targets `ComponentHandleRegistry`
- `$demo.formatName(...)` is `ImportFrame` expression alias visibility
- `submitOrder` resolved from `xui:actions` is schema-local named action chain lookup

Important consequences:

- Flux does not use a global action registry as the primary extension model
- namespaced behavior resolves from the current `ActionScope` first, then walks the parent `ActionScope` chain
- `xui:imports` does not make JSON executable by itself; it only declares that a subtree needs an external namespace provider attached to its local capability scope

## Why Not Global Action Registry

The active design intentionally avoids a single global namespace table.

Why:

- one page can embed multiple workbench-like hosts such as designer, spreadsheet, or report shells
- dialogs and explicitly rendered fragments may need the same namespace name inside different host boundaries
- child hosts must be able to shadow parent namespace providers deliberately without mutating application-global state
- page composition should not depend on which subtree registered `designer`, `spreadsheet`, or `report-designer` first

This is why `ActionScope` is lexical.

Typical shape:

```text
RootActionScope
  -> PageActionScope
    -> DesignerActionScope(namespaces: designer)
      -> DialogActionScope(optional child shadowing)
```

Resolution always starts at the current action boundary and walks upward. That keeps imported and host-provided capabilities local to the subtree that owns them.

## Non-Goals

This design does not attempt to:

- migrate built-in platform actions into a generic scope method table
- let domain cores such as `@nop-chaos/flow-designer-core` depend on `ScopeRef`
- introduce implicit bare-name override semantics such as `save` shadowing `save`
- make action visibility depend on sibling render order
- allow arbitrary remote JavaScript execution without a controlled loader boundary

## Dynamic Domain Libraries

When the shipped low-code platform code is fixed and tenant- or project-specific logic must be loaded dynamically, the active model is:

- schema declares required capabilities through `xui:imports`
- the host decides whether and how a library may be loaded through `env.importLoader`
- the imported module exposes a namespace provider, not arbitrary ambient code execution

Recommended boundary split:

- Flux runtime owns lexical visibility, lifetime, ref-counting, retry, and teardown for imported namespaces
- the host owns module resolution, trust policy, tenancy checks, version routing, integrity checks, caching, and actual dynamic loading
- imported libraries own their domain-specific behavior only after the host has allowed that module to load

This is especially important for workbench-like hosts such as `flow-designer`.

`flow-designer` may host domain-specific libraries, but it should not itself interpret those domain semantics. A tenant-specific action-graph codec, state-machine codec, or workflow validator should live in the dynamically loaded namespace provider rather than in `@nop-chaos/flow-designer-core`.

Practical recommendation:

- do not put raw URLs into schema
- treat `spec.from` as a logical module identifier such as `@tenant/acme-action-graph`
- let the host `importLoader` resolve that identifier to an allowed remote or local module according to platform policy

## Core Concepts

### Data Scope

`ScopeRef` remains the data lookup and update mechanism.

It keeps current semantics:

- path lookup along the parent chain via `get(path)`
- own-scope writes via `update(path, value)`
- visible lexical reads via `readVisible()` and explicit plain-object materialization via `materializeVisible()` when a flattened snapshot is required

It must not become the main registry for arbitrary callable behaviors.

### Action Scope

`ActionScope` is a new runtime layer for behavior lookup.

It resolves namespaced actions that are not built-in platform actions.

Normative shape is directionally:

```ts
interface ActionScope {
  id: string;
  parent?: ActionScope;
  resolve(actionName: string): ResolvedActionHandler | undefined;
  registerNamespace(namespace: string, provider: ActionNamespaceProvider): () => void;
  unregisterNamespace(namespace: string): void;
  listNamespaces(): readonly string[];
  getDebugSnapshot?(): {
    id: string;
    parentId?: string;
    namespaces: Array<{
      namespace: string;
      providerKind?: string;
      methods?: readonly string[];
    }>;
  };
}

interface ResolvedActionHandler {
  namespace: string;
  method: string;
  provider: ActionNamespaceProvider;
  sourceScopeId: string;
}

interface ActionNamespaceProvider {
  invoke(
    method: string,
    payload: Record<string, unknown> | undefined,
    ctx: ActionContext,
  ): Promise<ActionResult> | ActionResult;
  dispose?(): void;
  listMethods?(): readonly string[];
}
```

### Host Bridge

Complex domain hosts should continue to expose a bridge, not their internal store implementation.

For example, flow-designer should keep a bridge shaped like the documented `DesignerBridge` in `docs/architecture/flow-designer/api.md:98`, and spreadsheet/report designer should keep typed command dispatch contracts consistent with the active family owner docs plus any future contract drafts under `docs/architecture/report-designer/`.

The action-scope layer sits on top of that bridge and maps namespaced actions to bridge commands.

### Component Handle Registry

Some actions are not best expressed as host-scoped namespace lookup. They need to locate one concrete rendered component instance by `componentId` and invoke an explicitly exposed capability.

Common examples:

- submit a specific form instance
- refresh a specific table instance
- export a specific designer shell
- focus or open a specific widget instance

This requires a separate registry for component handles.

Current live shape:

```ts
interface ComponentHandleRegistry {
  id: string;
  parent?: ComponentHandleRegistry;
  unregister(handle: ComponentHandle): void;
  register(handle: ComponentHandle, options?: { cid?: number }): () => void;
  resolve(target: ComponentTarget): ComponentHandle | undefined;
  inspectCid?(cid: number): InspectResult;
  getHandleByCid?(cid: number): ComponentHandle | undefined;
}

interface ComponentTarget {
  _targetCid?: number;
  componentId?: string;
}

interface ComponentHandle {
  id?: string;
  name?: string;
  type: string;
  ref?: HTMLElement | null;
  capabilities: ComponentCapabilities;
}

interface ComponentCapabilities {
  store?: unknown;
  invoke(
    method: string,
    payload: Record<string, unknown> | undefined,
    ctx: ComponentCapabilityActionContext,
  ): Promise<ComponentCapabilityResult> | ComponentCapabilityResult;
  hasMethod?(method: string): boolean;
  listMethods?(): readonly string[];
}
```

`store` is optional metadata, not the public contract. The public contract is the explicitly exposed capability surface. `_targetCid` is a runtime/debugger-oriented direct mounted-instance target and exists alongside the human-authored `componentId` path instead of replacing it.

### Shared Contract Language Versus Runtime Lookup

Flux should distinguish:

- **how a capability is described statically**
- **how a capability is resolved at runtime**

The current baseline keeps runtime lookup split:

- `ActionScope` resolves namespace capabilities
- `ComponentHandleRegistry` resolves instance-targeted capabilities

That split should remain even when the two paths share a common static method-contract model.

Recommended common contract direction:

```ts
interface CapabilityMethodContract {
  args?: FluxValueShape;
  result?: FluxValueShape;
  description?: string;
  deprecated?: boolean;
}
```

Use it in two different envelopes:

- host manifest capability methods (`designer:addNode`)
- renderer/component capability metadata (`component:submit`, `component:refresh`)

Current code anchor:

- shared method contract: `packages/flux-core/src/schema-diagnostics/manifest.ts`
- shared host payload validator: `packages/flux-core/src/schema-diagnostics/value-shape-runtime.ts`
- ordinary renderer capability metadata: `packages/flux-core/src/types/renderer-core.ts`

This does not imply that every capability-bearing renderer is a host boundary.

Representative distinction:

- `form`, `table`, and `crud` are Flux-native owner renderers with instance-targeted capability surfaces
- `designer-page` / `report-designer-page` / `spreadsheet-page` / `word-editor-page` are domain host renderers with namespace-targeted host capability publication

Do not collapse those two envelopes into one because:

- namespace lookup is lexical and family-oriented
- component lookup is instance-targeted and registry-oriented
- host manifest also carries projection, family, version, and publication attribution, which ordinary component handles do not need

Cross-reference: `docs/architecture/capability-contract-model.md`

Provider-boundary rule:

- namespace providers should validate payloads against the shared `FluxValueShape` runtime helper before dispatching bridge/core commands
- omitted `args` means the method accepts no payload; providers should return a stable contract error instead of coercing arbitrary objects to `{}`
- methods that publish closed object args with `unknownKeys: 'reject'` must reject extra keys consistently across compiler and runtime

### DOM Ref Access

Some imported providers or host bridges need access to one mounted element rather than only imperative methods.

Current baseline:

- `ComponentHandle` may expose `ref?: HTMLElement | null`
- renderers register that ref through the existing `ComponentHandleRegistry`
- callers resolve the handle first, then read `handle.ref`

Preferred access pattern:

1. resolve a concrete component by `componentId` (resolves `handle.id` first, then `handle.name`) or structural target
2. verify the handle is currently materialized
3. read `handle.ref` when the renderer deliberately exposes a DOM anchor

This keeps DOM access explicit and instance-scoped. DOM refs should not be copied into `ActionContext` or import namespace context snapshots because they are mounted-instance properties, not stable lexical data.

### Store Versus Capability

A component may have a store, a runtime object, both, or neither.

Examples:

- form has `FormRuntime` and a store-backed state model
- page has `PageRuntime` and a store-backed state model
- flow-designer host has a bridge and a graph runtime, but the public capability should still be exposed through a handle rather than leaking its entire internal state object
- some widgets may expose useful methods such as `focus()` or `open()` without having a meaningful public store at all

Because of that, the design must not assume:

- every addressable component has a store
- every store method is safe to expose externally
- a missing explicit handler should automatically fall through to arbitrary store method invocation

Instead, each component handle must explicitly map the methods it chooses to expose.

### Why Not Fall Through To Store Methods

Automatic fallback from special cases to arbitrary store methods looks convenient, but it creates an unstable public boundary.

Problems:

- not every component has a store
- store methods often include internal mutation helpers that should not become schema-callable API
- callers cannot know which store methods are stable contracts versus implementation details
- monitoring, permissions, validation, and error handling become inconsistent

Therefore the rule is:

- a component may optionally attach its store to the handle for diagnostics or specialized host code
- externally callable behavior must still be explicitly surfaced through `capabilities.invoke()`
- no implicit fallback from unknown method name to `handle.store[method]`

### `xui:imports`

`xui:imports` is the declarative dependency import mechanism for action namespaces.

Its runtime job is narrow:

- load an external module through the host-controlled import loader
- ask that module to create an `ActionNamespaceProvider`
- register that provider on the owning local `ActionScope`

In other words, `xui:imports` is one provisioning path for `ActionScope`, not a separate dispatch system.

It is intentionally modeled after import semantics:

- declaration-oriented, not event-oriented
- independent of sibling order
- repeatable and idempotent
- actually loaded once per normalized import key
- visible by scope, not by render sequence

It is not a normal imperative node whose meaning depends on whether it renders before another sibling.

## Why Not Lexical Method Dispatch On `ScopeRef`

The earlier lexical-method idea identified a real pain point, but it is not the right main mechanism here.

Reasons:

- current `ScopeRef` in `packages/flux-runtime/src/scope.ts:128` is a data contract, not a behavior contract
- React fragment scope replacement is explicit, so hidden method shadowing would be hard to reason about
- flow/report designer docs already standardize on namespaced actions and bridge dispatch, not implicit bare method lookup
- package boundaries would be damaged if domain cores had to register methods on `ScopeRef`

The active design therefore keeps namespaced action lookup explicit and separate.

## Action Resolution Model

### Resolution Order

When an action is dispatched, `flux-action-core` should classify it in this order before handing final invocation to the runtime adapter:

1. built-in platform action handled directly by the core dispatcher
2. component-targeted action matching `component:<method>` through `ComponentHandleRegistry`
3. schema-local named action resolved from `xui:actions` on the current node, then walking ancestor nodes
4. namespaced action resolved from the current `ActionScope`
5. parent `ActionScope` chain lookup
6. not-found error with namespace and scope trace

This means built-in actions such as `ajax` and `submitForm` remain first-class runtime features, component-targeted calls such as `component:submit` stay explicit, schema-local named action chains resolve from `xui:actions` definitions before reaching `ActionScope`, and namespaced calls such as `designer:addNode` or `demo:open` continue to resolve through `ActionScope`. The important execution-boundary rule is that selector classification lives in `flux-action-core`, while the final built-in/component/namespace invocation is unified behind `ActionRuntimeAdapter` inside `flux-runtime`.

### Naming Rule

Use explicit namespaces.

Preferred examples:

- `designer:addNode`
- `designer:export`
- `spreadsheet:setCellValue`
- `report-designer:preview`
- `demo:open`
- `chart:render`

Do not make the design depend on implicit bare action names like `save` or `validate`.

For clarity, the runtime action namespace separator is `:` for dispatched action names such as `designer:addNode`, `report-designer:preview`, and `demo:open`.

Built-in platform actions do not use namespace lookup. Their selectors stay plain camelCase action names such as `ajax`, `setValue`, `refreshSource`, `openDialog`, `openDrawer`, `closeSurface`, and `showToast`. Host-channel actions `print` (env.print), `copy` (env.clipboard) and `download` (fetcher blob + runtime download pipeline) join the same registry per the 2026-09-26 host-channels contract (`docs/discussions/2026-09-26-host-channels-print-clipboard-download-toast-url.md`).

Schema authoring preference:

- **New schema should prefer `openDialog`** for opening dialogs. The name is more explicit and consistent with `openDrawer`.
- Both `openDialog` and `openDrawer` are the canonical selectors; there are no `dialog` / `drawer` action names in the live built-in registry (`BUILT_IN_ACTION_REGISTRY` in `packages/flux-core/src/constants.ts`) — schemas written with bare `dialog` / `drawer` action names are rejected as unknown actions.
- When writing new examples or shared schema libraries, use `openDialog` / `openDrawer` consistently.
- Prefer `closeSurface` for closing the current surface. `closeDialog` and `closeDrawer` remain supported compatibility aliases.

Compatibility note:

- older built-in selectors such as `submitForm` and `refreshTable` may still exist in code and tests during convergence
- new schema authoring should prefer semantic-owner or instance-targeted entry points instead of re-expanding those older built-ins into examples when a narrower contract exists

### Built-In Versus Extended Actions

Built-in actions stay inside the centralized `@nop-chaos/flux-action-core` dispatcher because they are platform semantics.

Examples:

- data mutation in the current scope or form
- dialog and drawer stack control
- AJAX execution
- form submission
- `showToast` and navigation feedback

Extended actions should be delegated only when they are domain-specific or import-provided.

Examples:

- graph editing commands for flow-designer
- workbook/report editing commands for report-designer
- imported library capabilities such as `demo:open`

### Action-Bearing Field Kinds

There are three action-bearing `SchemaFieldRule` kinds, distinguished by trigger mode:

- `event` — pure imperative. The renderer fires the compiled action when the user interacts. Surfaced as `props.events[key]` (`RendererEventHandler`).
- `prop` — eager + reactive (existing, unchanged). The compiled value is resolved into `props` ahead of renderer render; no action dispatch.
- `reaction` — hybrid reactive + imperative. Auto-fires on declared `dependsOn` root changes, the renderer may also call `dispatch()`/`force()`, and timing is renderer-owned via `ready()`/`pause()`/`resume()`. Surfaced as `props.reactions[key]` (`ReactionHandle`). `ReactiveActionSchema` requires `dependsOn: string[]` (root-level paths) and supports optional `ignoreWritesTo?: string[]` self-write filtering; v1 does not support `immediate`/`debounce`/`once`/`control` on this schema.

See `docs/plans/2026-07-07-loadAction-reaction-kind-plan.md` for the source design.

## Schema Shape

The current `ActionSchema` contract uses `action: string` and structured fields, not a separate `type` union.

The extension path should stay compatible with that model.

Recommended authoring shape:

```ts
interface ActionSchema {
  action: string;
  args?: Record<string, SchemaValue>;
  control?: Record<string, SchemaValue>;
  when?: string;
  parallel?: ActionSchema[];
  retry?: { times: number; delay?: number };
  timeout?: number;
  then?: ActionSchema | ActionSchema[];
  onError?: ActionSchema | ActionSchema[];
  // existing fields remain valid
}
```

Examples:

```json
{
  "action": "designer:addNode",
  "args": {
    "nodeType": "task",
    "position": {
      "x": "${canvas.defaultX}",
      "y": "${canvas.defaultY}"
    }
  }
}
```

```json
{
  "action": "demo:open",
  "args": {
    "id": "${activeNode.id}",
    "mode": "inspect"
  }
}
```

`args` should continue to be object-shaped, not positional arrays. That keeps expression evaluation, future extensibility, and debugging aligned with the current schema runtime.

Authoring rule:

- event entry points such as `onClick`, `onChange`, `submitAction`, and `reaction.actions` should accept one root `ActionSchema` object
- action lists remain a runtime convenience or a lowered internal form, not the preferred authoring root shape

Current runtime baseline:

- the dispatcher evaluates payload from `args`
- namespaced actions follow the same payload rule as built-in and component actions: payload lives under `args`
- `when` now acts as a structured precondition; a false result returns a normal `ActionResult` with `skipped: true`
- `parallel` now runs child actions with `Promise.allSettled`-style aggregate semantics and returns an aggregate `ActionResult` with `results` in stable input order
- `retry` now supports a first-cut fixed-count/fixed-delay policy and returns `attempts` on the final `ActionResult`
- `timeout` now returns a structured `ActionResult` with `timedOut: true`; timeout control composes with the parent abort signal instead of replacing it, so upstream cancellation still reaches timed request-style and namespaced work while non-cancellable actions may still finish in the background after the timeout-classified result has been published
- `then` is the success branch and `onError` is the failure branch for chained actions
- `result`, `error`, and `prevResult` are now injected through transient action-evaluation bindings for chained branches rather than via ambient scope publication

### Cancellation Ownership

`cancelled` and `timedOut` are not ad hoc UI hints. They are normalized action/operation-control result semantics owned by the action/runtime execution stack.

Rules:

- abort classification belongs to the shared action/operation-control layer, not to individual renderers, debugger panels, or higher-level aggregators inventing their own narrow `AbortError` checks
- request-style built-ins and other cancellable helpers should normalize abort into structured `ActionResult` failure-class results such as `{ ok: false, cancelled: true }` or `{ ok: false, cancelled: true, timedOut: true }`
- higher-level owners may consume those normalized results and fold them into owner-local state machines, but they should not reinterpret cancellation by requiring thrown exceptions when a structured cancelled result already exists
- UI/debugger layers may present cancellation differently, but they should follow the shared normalized result semantics rather than define a second incompatible cancellation vocabulary
- non-cancellable work that only times out structurally may still settle later in the background; that late settlement must not change the original timeout-classified `ActionResult`

### Chained Action Result Context

For expressions evaluated inside `then` and `onError`, the reserved branch-result context is:

- `result`: the triggering `ActionResult`
- `error`: `result.error` for failure-branch evaluation
- `prevResult`: the prior result in the current action chain when one exists

These names are reserved for chained-action evaluation. They are not ordinary `ScopeRef` data and must not be modeled as ambient host or page scope fields.

For namespaced host providers and renderer-owned host bridges, the triggering `result` should preserve structured failure context instead of only publishing a flattened message:

- if the host/core failure payload is not already an `Error`, adapt it to `ActionResult.error` with the original payload preserved on `Error.cause`
- if a renderer-owned bridge adds host-specific context such as Flow Designer command `reason` or a create-dialog submitAction failed result, keep that structured context reachable from `ActionResult.cause`
- structured `{ ok: false, cancelled: true }` and `{ ok: false, cancelled: true, timedOut: true }` results remain the canonical cancellation vocabulary even when a renderer decides to notify or report the failure locally

The same preservation rule applies to imported namespace setup failures:

- schema preload and runtime import-load wrappers may add alias/schema context to the outer error message, but they should keep the original loader rejection on `Error.cause` even when that rejection is a non-`Error` structured payload
- report surfaces that forward import failures (env diagnostic hooks, plugin `onError`) should report that normalized wrapper `Error` instead of replacing the rejection with a fresh cause-less string error

In practice this means payload should be authored under `args`:

```json
{
  "action": "designer:addNode",
  "args": {
    "nodeType": "task",
    "position": {
      "x": 160,
      "y": 120
    }
  }
}
```

For component-targeted invocation, use `component:<method>` syntax:

```json
{
  "action": "component:submit",
  "componentId": "userForm"
}
```

```json
{
  "action": "component:validate",
  "componentId": "userForm"
}
```

```json
{
  "action": "component:refresh",
  "componentId": "ordersTable",
  "args": {
    "reason": "external-filter-changed"
  }
}
```

The method name is extracted from the action string after the `component:` prefix. Additional arguments are passed through `args` if needed.

Preferred targeting matrix:

- component instance -> `component:<method>` plus `componentId`
- surface family -> built-in `closeSurface`, which closes the current surface by default and only needs `surfaceId` for an explicit non-default target
- runtime-owned source entry -> built-in `refreshSource` plus `targetId`, where the target value is the source `name`

amis `reload` → Flux mapping (NOT-ADOPTED 字面 `reload`):

- Flux 在 action-dispatch pipeline **没有**字面 `reload` built-in（`built-in-actions.ts` switch 无 `reload` case；故意拒绝 amis 术语）。
- amis 的 `reload`（定向重载命名目标，非整页）在 Flux 由两条**定向**路径实现，均**不**触发整页 `refreshTable`：
  - `refreshSource` + `targetId`：按 source `name` 重载（`built-in-actions.ts:194-210` → `action-adapter.ts:325-342` → `async-data/source-registry.ts:341`，调用 `controller.refresh()`，**不调** `ctx.page?.refresh()`）。
  - `component:refresh` + `componentId`：按组件实例重载（`action-runners.ts:70-137` → `action-adapter.ts:352-431`，调用 `handle.capabilities.invoke('refresh', ...)`，**不调** `ctx.page?.refresh()`）。
- 整页刷新是**独立的** `refreshTable`（`built-in-actions.ts:185-193` → `action-adapter.ts:317-323`，唯一调 `ctx.page?.refresh()` 并递增 `refreshTick` 的路径）。
- 回归锚：`refreshSource`/`component:refresh` 后 `page.refreshTick` **不变**（`packages/flux-runtime/src/__tests__/runtime-actions-advanced.test.ts`「does not bump page refreshTick」断言锁定）。

Compatibility carriers:

- built-in `setValue` / `setValues` belong to the lexical scope-write family, not the component-targeting family. Their canonical baseline is to write the current dispatch scope only. If schema needs to target a concrete form or component instance, prefer `component:setValue` / `component:setValues`.
- **Contextual built-ins resolve to the nearest enclosing owner — prefer them over `componentId`.** `submitForm` submits `ctx.form` (the nearest form, resolved via `useCurrentForm()`); `closeSurface`/`closeDialog`/`closeDrawer` close `ctx.dialogId` or the top surface. A button inside a form's `actions` region should use `{ "action": "submitForm" }`, not `{ "action": "component:submit", "componentId": "..." }`. Reserve `component:<method>` + `componentId` for **cross-tree** targets that are not the enclosing owner — e.g. refreshing a sibling/ancestor CRUD from inside a dialog (`component:refresh`). When the target genuinely is the current form/surface, explicit targeting is redundant and brittle (it breaks if the id is renamed or the fragment is reused).
- overloaded path-style targeting fields such as `componentPath` are not the preferred authoring baseline for new schema when stable instance targeting by `componentId` is available

## Action Scope Ownership

### Ownership Principle

`ActionScope` belongs to runtime hosts and import containers, not to pure domain cores.

That means:

- `designer-page` may create a designer action scope
- `report-designer-page` may create a report action scope
- an import-aware container may create an action scope for imported namespaces
- `@nop-chaos/flow-designer-core` and future spreadsheet core packages should not import `ScopeRef` or know about the action-scope protocol

Component handles follow the same ownership principle:

- handles are registered by runtime hosts or renderer instances
- pure domain cores do not register themselves in the UI registry directly
- registration lifecycle follows renderer mount/unmount ownership

### Bridge Mapping

Host renderers should expose action namespaces by adapting a bridge.

Example shape:

```ts
interface DesignerActionProviderInput {
  bridge: DesignerBridge;
}

function createDesignerActionProvider(input: DesignerActionProviderInput): ActionNamespaceProvider {
  return {
    async invoke(method, payload, ctx) {
      switch (method) {
        case 'addNode':
          return {
            ok: true,
            data: input.bridge.dispatch({
              type: 'addNode',
              nodeType: String(payload?.nodeType ?? ''),
              position: payload?.position as { x: number; y: number } | undefined,
            }),
          };
        case 'export':
          return {
            ok: true,
            data: input.bridge.dispatch({ type: 'export' as never }),
          };
        default:
          return { ok: false, error: new Error(`Unknown designer method: ${method}`) };
      }
    },
  };
}
```

The important point is not the exact code, but the boundary:

- schema talks to namespaced actions
- the provider maps that to bridge commands
- the bridge talks to the domain runtime

### Component Handle Example

Form is the representative example for component-targeted invocation.

```ts
function createFormComponentHandle(form: FormRuntime): ComponentHandle {
  return {
    id: form.id,
    type: 'form',
    capabilities: {
      store: form.store,
      async invoke(method, payload) {
        switch (method) {
          case 'submit':
            return form.submit(payload?.api as never);
          case 'validate':
            return form.validateForm();
          case 'reset':
            form.reset(payload?.values as object | undefined);
            return { ok: true };
          case 'setValue':
            form.setValue(String(payload?.name ?? ''), payload?.value);
            return { ok: true };
          default:
            return { ok: false, error: new Error(`Unknown form method: ${method}`) };
        }
      },
    },
  };
}
```

The important rule is that `submit`, `validate`, `reset`, and `setValue` are explicit public capabilities. The caller is not permitted to assume that every property or method on the underlying store is externally callable.

## `xui:actions` Design

### Purpose

`xui:actions` provides schema-local named action chain definitions. It solves action chain duplication in JSON schema: when multiple buttons or events share the same action chain (e.g., validate → submit → closeSurface), authors currently must inline the full chain at each usage point.

With `xui:actions`, the chain is defined once and referenced by name:

```json
{
  "type": "form",
  "xui:actions": {
    "submitOrder": {
      "action": "validate",
      "then": {
        "action": "app:submitOrder",
        "then": { "action": "closeSurface" }
      }
    },
    "saveDraft": {
      "action": "app:saveDraft",
      "then": { "action": "showToast", "args": { "message": "已保存草稿" } }
    }
  },
  "actions": [
    { "type": "button", "label": "提交", "onClick": { "action": "submitOrder" } },
    { "type": "button", "label": "保存草稿", "onClick": { "action": "saveDraft" } }
  ]
}
```

Note: `actions` is the form's button UI region. `xui:actions` is the named action chain definition block. They are distinct concepts sharing no relationship beyond proximity.

### Any Node Can Define

Any schema node may carry `xui:actions`, not just the root. Child nodes inherit parent definitions through lexical lookup:

```json
{
  "type": "page",
  "xui:actions": {
    "refresh": { "action": "refreshSource", "targetId": "mainData" }
  },
  "body": [
    {
      "type": "form",
      "xui:actions": {
        "submit": {
          "action": "validate",
          "then": { "action": "app:submit", "then": { "action": "refresh" } }
        }
      },
      "body": [
        {
          "type": "dialog",
          "xui:actions": {
            "confirm": { "action": "submit" }
          },
          "body": [
            { "type": "button", "onClick": { "action": "confirm" } },
            { "type": "button", "onClick": { "action": "refresh" } }
          ]
        }
      ]
    }
  ]
}
```

The button `confirm` in the dialog resolves to the dialog's `xui:actions.confirm`, which references `submit` from the form's `xui:actions`, which references `refresh` from the page's `xui:actions`.

### Lexical Inheritance Rules

- child nodes see their own `xui:actions` first, then walk up ancestor nodes
- same name on a child node shadows the parent definition
- `xui:actions` names do not use namespace syntax; they are plain identifiers (e.g., `submitOrder`, not `form:submitOrder`)
- `xui:actions` names must not contain `:` to avoid confusion with namespaced actions

### Execution Scope Semantics

`xui:actions` uses lexical visibility for name resolution, but the resolved action program executes against the caller's runtime `ActionContext`.

That means two different scope questions have different answers:

- **which named action definition is selected**: lexical lookup from the current node to ancestors
- **which data scope expression evaluation reads and writes**: the runtime `ActionContext.scope` of the dispatch site

Normative rules:

- resolving `{ "action": "submitOrder" }` chooses the nearest visible `xui:actions.submitOrder` by lexical ancestry
- once resolved, the compiled action chain evaluates `when`, `args`, `then`, `onError`, and nested action expressions against the caller's current runtime scope rather than the defining node's data scope
- `xui:actions` does not implicitly capture or freeze the declaring node's `ScopeRef`
- if the same named action is invoked from a row scope, dialog scope, or form scope, expression reads should see that caller-visible runtime data just like any inline action dispatched from the same location

This model intentionally treats `xui:actions` as a schema-local named program, not as a closure object. Name visibility is lexical; data binding is runtime.

Example:

```json
{
  "type": "form",
  "xui:actions": {
    "submitCurrent": {
      "action": "ajax",
      "args": {
        "url": "/api/orders/${id}",
        "method": "post",
        "data": {
          "customer": "${customerName}"
        }
      }
    }
  },
  "body": [
    {
      "type": "table",
      "rowActions": [
        {
          "type": "button",
          "label": "Submit Row",
          "onClick": { "action": "submitCurrent" }
        }
      ]
    }
  ]
}
```

When `submitCurrent` is triggered from a table row action, the action name still resolves lexically to the form's `xui:actions.submitCurrent`, but `${id}` and `${customerName}` should resolve from the row/button dispatch context if that is the current runtime scope at invocation time. The definition site controls visibility; the call site controls data context.

### Resolution In The Action Pipeline

`xui:actions` is resolved at step 3 of the resolution order, before `ActionScope` namespace lookup:

1. built-in platform action
2. component-targeted action (`component:<method>`)
3. **`xui:actions` named action chain** (current node → ancestor walk)
4. namespaced action through `ActionScope`
5. parent `ActionScope` chain
6. not-found error

This ordering ensures:

- built-in actions can never be shadowed by `xui:actions` definitions
- component targeting remains explicit
- `xui:actions` names (plain identifiers) never collide with namespaced actions (`ns:method`)
- if a `xui:actions` definition references another name (e.g., `{ "action": "refresh" }`), that reference goes through the same resolution pipeline, allowing chains to compose across `xui:actions` boundaries

### Compile-Time Behavior

The compiler treats `xui:actions` as a field on any schema node:

- each named action chain in `xui:actions` is compiled using the same `compileActions()` pipeline that compiles inline `ActionSchema`
- the compilation produces `CompiledActionProgram` entries keyed by name
- at runtime, when a node with `xui:actions` is instantiated, its compiled definitions are registered on the node's `ActionScope` as locally available named programs
- the registration is lifecycle-aware: definitions are available during the node's active lifetime and cleaned up when the node unmounts

This means `xui:actions` compiles down to the same `ActionScope` registration mechanism that `xui:imports` uses. The difference is the registration source: `xui:actions` comes from compiled schema-local definitions, while `xui:imports` comes from dynamically loaded external modules.

### Relationship To `xui:imports`

- `xui:actions` defines named action chains in schema; `xui:imports` provisions external namespace providers
- `xui:actions` names are plain identifiers; `xui:imports` namespaces use `ns:method` syntax
- an `xui:actions` definition may reference an imported namespace: `{ "action": "demo:open", "args": {...} }` resolves through `ActionScope` after the `xui:actions` lookup itself
- both contribute registrations to `ActionScope` at the declaring node's boundary
- both follow lexical inheritance and lifecycle rules

### Relationship To Built-In Actions

`xui:actions` does not replace built-in platform actions. It provides schema-local named wrappers around them:

```json
{
  "xui:actions": {
    "submitAndClose": {
      "action": "validate",
      "then": {
        "action": "ajax",
        "args": { "url": "mutation://orders" },
        "then": { "action": "closeSurface" }
      }
    }
  }
}
```

The built-in actions (`ajax`, `closeSurface`) remain platform semantics; `validate` is a component capability invoked via `component:validate`, not a built-in action name. `xui:actions` simply gives action chains a reusable name in the schema.

### Naming Restrictions

- names must be plain identifiers without `:` (to avoid collision with namespaced actions)
- names must not match built-in action names (e.g., `ajax`, `setValue`, `closeSurface`) — the compiler should emit a diagnostic if a name collides with a built-in, since it would be unreachable
- names should use camelCase to match the existing action naming convention

### When Not To Use

`xui:actions` is a convenience for reducing JSON duplication. It should not be used when:

- a single button has a unique action chain that no other element references — inline is clearer
- the action chain is a single step with no branching — `{ "action": "ajax", "args": {...} }` is already concise enough

## `xui:imports` Design

### Semantics

`xui:imports` behaves like import declaration semantics, not like sequential execution.

It is also not a value-editor codec API by itself.

That distinction matters for graph-backed authoring controls:

- `xui:imports` is a good way to provision a dynamic namespace such as `actionGraph`
- but a field-like control that edits one value should still be modeled as an owner component with a `name`-bound value contract
- imported namespaces then implement semantic actions owned by that control, instead of replacing the control's own value lifecycle

In other words:

- `xui:imports` provisions behavior
- owner components still own value binding, internal state, and commit semantics

### Owner Semantic Actions Backed By Imports

Some owner components need dynamic domain conversion logic while still behaving like ordinary value viewers or value editors.

Recommended pattern:

- the owner component defines semantic action entry points for value adaptation such as `transformInAction`, `transformOutAction`, and `validateValueAction`
- those semantic action fields accept normal `ActionSchema`
- schema authors may bind them to imported namespaces such as `actionGraph:toGraph` or `actionGraph:validate`
- the owner component dispatches those semantic actions at the appropriate lifecycle point and consumes `ActionResult.data`

The important boundary is that the imported namespace provides the conversion or validation behavior, but the owner control still owns:

- reading the current value from `name` or `value`
- storing internal viewer/editor state or draft state
- deciding when transforms and validation run
- writing the committed value back to `name` when the control is editable

The concrete owner pattern and the default payload rule are documented in:

- `docs/architecture/value-adaptation-and-detail-field.md`

Rules:

- order-independent
- repeatable
- deduplicated by normalized import key
- scope-visible according to the container that declares it
- not tied to sibling render order

Current runtime notes:

- imports are treated as declaration-time capability requirements, not as child-node side effects
- render/execute must not enter an imported subtree until the required imports for that boundary are ready
- root schema rendering may pre-collect declared imports and preload them before rendering descendants that depend on those namespaces
- loaded import libraries are treated as static runtime resources; the runtime may stop publishing a namespace at a lexical boundary, but it does not automatically unload the underlying library on unmount

The loading, caching, and lexical scoping mechanics for `xui:imports` are defined in `docs/architecture/module-cache-and-import-stack.md`. That document covers the three-layer architecture (ModuleCache, env-level URL resolution, ImportStack) and the migration path from the current flat `__imports` scope map to a proper stack-based model.

### Recommended Authoring Model

Prefer container-level imports rather than a body node with execution-like semantics.

Recommended shape:

```json
{
  "type": "container",
  "xui:imports": [{ "from": "demo-lib", "as": "demo" }],
  "body": [
    {
      "type": "button",
      "onClick": {
        "action": "demo:open",
        "args": { "id": "${id}" }
      }
    }
  ]
}
```

This avoids the misleading impression that import success depends on whether the import node rendered before the button.

It also matches the runtime contract: imports are preloaded/gated for the declaring boundary before descendant expressions or actions are allowed to execute.

`xui:imports` may also project imported aliases into the expression environment. If a container imports `{ from: 'demo-lib', as: 'demo' }`, then actions dispatch through `demo:method` while expressions may access an expression-facing imported binding as `$demo`.

Examples:

```json
{
  "type": "text",
  "text": "${$demo.formatName(user.firstName, user.lastName)}"
}
```

The import declaration remains one mechanism, but the architectural contract should describe two distinct runtime channels rather than one undifferentiated object:

- action namespace view: `demo:open`
- expression helper view: `$demo.formatName(...)`

Recommended boundary:

- expressions may call imported helper functions for value computation
- actions may dispatch imported capability methods through the action namespace
- authors should keep the usage model narrow: compute in expressions, perform effects through actions

This distinction is about contract clarity, not about forbidding expression-side imports. The same library import may back both channels, but the docs should not describe `${$demo.open(...)}` and `demo:open` as equivalent authoring paths.

### Import Spec

Recommended minimal shape:

```ts
interface XuiImportSpec {
  from: string;
  as: string;
  options?: Record<string, SchemaValue>;
}
```

`from` should be a controlled module identifier, not an arbitrary untrusted URL.

### Import Loader

Recommended runtime boundary:

```ts
interface ImportedLibraryModule {
  createNamespace(
    context: ImportedNamespaceContext,
  ): Promise<ActionNamespaceProvider> | ActionNamespaceProvider;
  createExpressionHelpers?(
    context: ImportedNamespaceContext,
  ): Promise<Record<string, unknown>> | Record<string, unknown>;
}

interface ImportedLibraryLoader {
  load(spec: XuiImportSpec): Promise<ImportedLibraryModule>;
}
```

The loader may cache modules globally, but scope visibility is still controlled by the action-scope chain.

Expression-helper visibility follows the same owning lexical boundary as the import declaration, but helper publication still belongs to the value/evaluation surface rather than the action dispatch surface.

### Normative Runtime Semantics

These behaviors are baseline architecture, not optional convenience details.

- import visibility is lexical by owning `ActionScope`, not global
- module loads are deduplicated by normalized module key
- scope registrations are deduplicated and reference-counted per owning `ActionScope`
- same-scope alias collisions fail fast instead of silently overriding another provider
- import aliases must not shadow reserved runtime-owned bindings or namespaces. Current reserved aliases include the internal named-action namespace `__xui_actions__` plus the live `$...` runtime exports published by Flux owners such as `$form`, `$page`, `$crud`, `$designer`, `$slot`, `$surface`, and `$resource`.
- unmount or boundary replacement releases the owned registration through the action-scope lifecycle
- schema preparation resolves and preloads declared imports before template compilation, so ordinary node execution does not install per-node loading placeholders

Recommended expression-helper semantics:

- imported expression helpers should be treated as value-computation helpers, not as a second effect-dispatch path
- helper publication should remain lexical by the declaring boundary, just like action namespaces
- if an imported library exposes both action methods and expression helpers, the doc surface should describe those as two channels with different usage intent, even if they come from one module load

The current preload-first behavior is especially important:

- ordinary schema imports are either prepared before compile or fail before node execution begins
- after a preload failure, the schema does not continue into node-local import execution with a partially ready namespace boundary
- once prepared imports are installed, namespaced dispatch resolves against the synchronous imported namespace provider owned by that lexical boundary

Reserved-alias rule:

- `xui:imports` alias validation must reject reserved names before namespace collision checks run.
- `__xui_actions__` is runtime-reserved for schema-local named actions and cannot be claimed by imports.
- Expression-facing imported aliases (`$demo`) must remain disjoint from Flux-owned bindings (`$form`, `$page`, `$crud`, `$designer`, `$slot`, `$surface`, `$resource`). Imported helper visibility is lexical, but it is not allowed to override owner/runtime exports.

### Deduplication Rules

There are two distinct dedupe layers.

#### Module Load Dedupe

Equivalent import specs should load once.

Recommended cache key:

- normalized `from`
- normalized static loader options if they affect the module instance

Repeated declarations with the same normalized key should reuse the same pending or resolved load.

#### Scope Registration Dedupe

Even if a module loads once globally, each declaring action scope may register its own visible namespace facade.

This means:

- one module load can back many scope-local namespace registrations
- visibility remains lexical by container ownership, not globally ambient

### Namespace Collision Rules

Within the same action scope:

- same `from` + same `as` + equivalent options -> allowed and idempotent
- different `from` with the same `as` -> error
- different options with the same `as` but semantically different namespace behavior -> error unless an explicit merge rule exists

Across parent/child action scopes:

- child scopes may shadow parent namespaces deliberately
- the runtime must make the winning namespace debuggable

### Import Visibility

Import visibility is owned by the container that declares the import.

Recommended rule:

- all descendants of the declaring container can resolve that imported namespace through action-scope inheritance
- siblings do not gain access because one sibling happened to render first
- parent containers do not automatically see child imports

That produces stable behavior:

```text
PageActionScope
  -> ContainerActionScope(namespaces: demo)
    -> ButtonA -> demo:open
    -> ButtonB -> demo:close
    -> ChildPanel -> demo:validate
```

Imported namespaces and component-targeted handles are complementary:

- imports expose capabilities by namespace within an action scope
- component handles expose capabilities by instance identity through the component registry

Do not try to model imported library capabilities by pretending they are component instances, and do not force component instance invocation through generic namespace lookup when a caller needs one exact target.

## Runtime Integration

### FW-6 Action Write-Batching Window

The dispatcher opens a framework-level write-batching window around every
dispatch loop (`ActionDispatcherConfig.writeBatch`, optional hook — dispatcher
stays kernel-decoupled; the implementation lives in flux-runtime's state-kernel
module, `beginKernelActionWriteWindow` / `endKernelActionWriteWindow` in
`packages/flux-runtime/src/state-kernel/kernel.ts`, wired at
`runtime-factory.ts`).

Semantics (FW-6, 2026-12-28):

- Store writes executed by action handlers inside one dispatch — including
  writes across `await` segments (async handler shapes) — collapse into a
  single kernel flush notification; the deferred flush carries the union of
  pending paths (kernel-scope-store merges per-write `ScopeChange.paths` during
  the window), so subscriber wake sets equal the union of the per-write wake
  sets (roadmap red line 3) — no more, no less.
- Delivery timing: pending writes drain at the earlier of the current
  macrotask boundary or window end. A write followed by a slow async step is
  therefore notified promptly (next macrotask), not held until dispatch end;
  by the time `dispatch()` resolves, every executed write has been flushed.
- Error paths: the window closes in the dispatch `finally`; writes executed
  before a failing step are flushed exactly once (kernel batch finally
  semantics preserved).
- Writes outside action dispatch (direct handler `scope.update` calls outside
  any dispatch, form/page/surface record-store commits, host-projection
  scope writes) are unaffected: the window defers only kernel-scope-store
  business writes; kernel-record stores and host-projection scopes opt out
  (`deferInActionWriteWindow: false` / `syncWritesInActionWindow`) because
  their subscribers attach/detach per commit and must observe every write —
  a deferred notification can arrive after the subscriber detached and
  dead-lock the render cascade.
- There is no per-action opt-out whitelist: no inventoried action shape
  requires per-write notification semantics (FW-6 Phase 1 inventory).
- Consumer contract change: code that assumed a scope write is visible to
  scope subscribers synchronously within the click/dispatch tick must now
  await the settle (`await dispatch(...)` resolves only after the drain;
  UI assertions use `findByText`/`waitFor`).

### Renderer Runtime Surface

The runtime already needs an action-scope-aware dispatch path, and the contract should remain consistent with the current `RendererRuntime.dispatch()` shape in `packages/flux-core/src/types/renderer-core.ts` (the root `packages/flux-core/src/index.ts` entry only re-exports that type surface).

One reasonable evolution path is:

```ts
interface ActionDispatchContext extends ActionContext {
  actionScope?: ActionScope;
}
```

or an equivalent internal mechanism where runtime can derive the current action scope from the active render host.

The key rule is:

- do not force all callers to know the full action-scope chain manually
- do make action-scope use explicit at host boundaries
- do preserve the caller's runtime `ActionContext.scope` when dispatching a resolved `xui:actions` program; action-scope lookup must not silently switch data evaluation back to the definition site's data scope

The runtime will also need a component-target dispatch path for actions that identify `componentId`.

Recommended internal direction:

```ts
interface ActionRuntimeExtensions {
  actionScope?: ActionScope;
  componentRegistry?: ComponentHandleRegistry;
}
```

The concrete placement can evolve, but runtime must be able to:

- resolve namespaced actions through the current action scope
- resolve component-targeted actions through the current component registry
- keep both mechanisms available without making normal callers assemble these chains by hand

### React Integration

React integration must follow current explicit fragment rendering rules.

That means host renderers must explicitly render schema fragments with the correct host scope and, if introduced, the correct host action scope.

Current data-scope precedent already exists through `RenderRegionHandle.render(options)` and `helpers.render(..., options)` in `docs/architecture/renderer-runtime.md:163` and `docs/architecture/renderer-runtime.md:215`.

The same explicitness should hold for action-scope-aware subtrees.

Do not assume that creating an action scope inside a renderer automatically changes all descendants unless the renderer explicitly renders those descendants through that host boundary.

The same rule applies to component-target registration:

- renderer instances register handles during owned lifecycle
- descendant fragments only see those handles if they execute inside the same runtime host tree
- there is no hidden global ambient registry that bypasses renderer ownership

### Component-Targeted Action Resolution

Component-targeted actions use `component:<method>` syntax and are resolved separately from namespaced action lookup.

Recommended order:

1. built-in platform action
2. component-targeted action matching `component:<method>` pattern
3. schema-local named action from `xui:actions`
4. namespaced action through `ActionScope`
5. not-found error

Execution model for `component:<method>`:

1. match action name against `component:<method>` pattern
2. extract method name from action string
3. locate the target component by `componentId`
4. validate that the component handle exposes the requested method
5. call `capabilities.invoke(method, payload, ctx)`
6. return a normal `ActionResult`

This keeps instance targeting and namespace targeting conceptually separate while providing a concise syntax.

## Flow-Designer Use

### What This Solves

Flow-designer needs schema-driven toolbar, inspector, dialog, and shortcut actions to reach a graph runtime bridge without exposing the raw graph store.

This design helps by:

- keeping `designer:*` as explicit namespaced actions
- allowing the host renderer to register a `designer` namespace provider on a local action scope
- letting toolbar/inspector schema fragments call `designer:*` actions through the normal action pipeline
- preserving the architecture rule that schema reads host snapshot but writes through commands
- still allowing other parts of the page to target one specific designer shell through a component handle when explicit instance addressing is needed

### What This Does Not Solve

It does not mean every pointer move or drag delta should go through action dispatch.

High-frequency canvas interactions still belong in the imperative canvas/bridge layer, which then emits normalized commands at stable boundaries.

### Recommended Flow-Designer Shape

- `designer-page` creates a designer bridge
- `designer-page` injects a fixed host data scope for `doc`, `selection`, `activeNode`, `activeEdge`, and runtime summary
- `designer-page` also owns a local action scope with the `designer` namespace provider
- toolbar, inspector, and dialog schema fragments are rendered explicitly inside that host boundary
- schema-driven fragments use `designer:*` actions; internal components (inspector, palette, canvas) use direct `core.dispatch()` calls which is correct owner-internal behavior

This aligns with the existing bridge and fixed-host-scope intent in `docs/architecture/flow-designer/api.md` and `docs/architecture/flow-designer/design.md`.

## Report-Designer And Spreadsheet Use

The same pattern applies to spreadsheet and report-designer, but the provider should map to typed command buses rather than ad hoc free-form methods.

Normative runtime baseline:

- `report-designer-page` creates a local `ActionScope` boundary and registers `report-designer` on that boundary
- `spreadsheet-page` creates a local `ActionScope` boundary and registers `spreadsheet` on that boundary
- sibling hosts therefore do not depend on parent-scope registration order when exposing host-owned namespace providers

Examples:

- `spreadsheet:setCellValue`
- `spreadsheet:mergeRange`
- `report-designer:preview`
- `report-designer:updateMeta`

Component-targeted invocation is also useful here when multiple instances exist on one page and one caller must target a specific host by `componentId`.

This keeps the action model consistent with `docs/architecture/report-designer/design.md:303` and, when reviewing the future package/API target, the typed command draft in `docs/architecture/report-designer/contracts.md:314`.

## Security Model For Imports

`xui:imports` must be a controlled capability system, not arbitrary script execution.

Rules:

- `from` should resolve through a trusted registry or loader policy
- imported modules should expose a constrained namespace provider API rather than raw ambient execution
- hosts may reject imports by policy, environment, or allowlist
- import failures should produce explicit runtime diagnostics

Do not treat this as equivalent to injecting a script tag.

## Lifecycle Rules

### Registration

Host and import namespace registration must be lifecycle-aware.

Rules:

- register when the owning host/container becomes active
- unregister when the owning host/container unmounts or is replaced
- call provider `dispose()` if present
- avoid registering from arbitrary render-phase code

### Loading States

The active baseline no longer treats node execution as an import-loading phase.

Normative implementation semantics:

- `SchemaRenderer` / runtime preparation collects all reachable `xui:imports` before compilation.
- Each declared import is resolved, loaded, and queried for static meta through `ImportedLibraryModule.getStaticMeta()` before the template is compiled.
- If preload fails, compilation is blocked and the schema does not enter node execution with a partially ready import boundary.
- During node execution, `NodeRenderer` only installs a synchronous import-owned capability boundary from compiled `importsPlan` data plus already prepared imports.
- Namespaced dispatch therefore does not see node-local `loading` placeholders for ordinary schema imports; the relevant outcomes are `prepared successfully` or `compile/render blocked by preload failure`.
- Loader failures are still reported through the normal env diagnostic path during preparation, and import registrations remain reference-counted per action scope once installed.

## Diagnostics

There is no action-monitor mechanism: dispatch results are plain `ActionResult` values and the old `finishAction` monitor seam was removed (plan `2026-08-07-2228-3`). Failure observability is provided by:

- the `onActionError` diagnostic hook and plugin `onError` callbacks, which receive thrown errors before they are normalized into `{ ok: false, error }` results
- the env `notify('error', …)` path, which reports unhandled failure-class results exactly once
- the `ActionScope` debug snapshot contract below, which keeps debugger and host tooling out of `ActionScope` private maps while still allowing stable inspection-oriented integrations

Useful fields include:

- original `action.action`
- resolved namespace
- resolved method name
- source action scope id
- whether the provider came from a host bridge or an imported library
- import/load state when relevant
- component target id or name when component-targeted invocation is used
- resolved component type when a component handle is invoked

This is necessary because debugging namespaced action resolution otherwise becomes opaque.

## Performance Guidance

- do not add speculative method-resolution caches until the ownership and invalidation model is real
- do cache module loads for normalized import specs
- prefer stable namespace provider instances per host/container lifecycle
- keep action-scope lookup simple exact-match resolution, not fuzzy search or dynamic inheritance rules
- keep component-target resolution explicit and indexed by stable ids/names rather than tree walking on every dispatch

## Implementation Baseline And Remaining Follow-Up

- `ActionScope`, `ActionNamespaceProvider`, `ComponentHandleRegistry`, and `component:<method>` dispatch are already part of the runtime baseline
- host families such as Flow Designer, Spreadsheet, and Report Designer already publish local namespaced providers through `ActionScope`
- `xui:imports` is already part of the active import/capability model
- remaining follow-up is about narrowing mixed adoption boundaries, especially where owner-shell code still uses direct host/runtime calls for internal coordination while schema-facing interactions already use namespaced actions

## Node-Local Versus Owner-Local Capability Boundaries

Not all action-scope and component-registry boundaries have the same creation owner.

### Node-Local Optional Execution Boundaries

These are capability boundaries that belong to a specific node and are compiled into the node-local `renderPlan.wrapProviders` closure at compile time.

- `classAliases` publication — compiled into the node's render plan; `NodeRenderer` executes the closure without re-deriving it at React render time
- `xui:imports`-driven import boundary — the schema is prepared before compilation, all declared imports are preloaded, and the compiled node carries prepared import metadata; runtime then synchronously creates the node-local import boundary, pushes an `ImportFrame`, and attaches imported namespace providers to a child `ActionScope`

Rule: if the boundary truly belongs to the node itself and can be determined from the schema at compile time, it is a node-local optional execution boundary. The compiled closure receives the current parent boundary and children as inputs.

Important clarification:

- `xui:imports` should be read as "this node introduces an import-owned lexical boundary", not as "every import declaration is the same thing as a host owner boundary".
- The node-local import boundary always creates a child `ActionScope`, because imported namespace capabilities resolve through capability scope and then fall back through the parent `ActionScope` chain. That does not make `Host Projection`, `ComponentHandleRegistry`, `ImportFrame`, and `ActionScope` interchangeable concepts.

### Owner-Local Data And Runtime Boundaries

These are boundaries that belong to specific concrete owner nodes and are created by those owners at runtime:

- page data scope + `PageRuntime` — created by the page renderer/host
- form data scope + `FormRuntime` — created by the form renderer
- fragment child data scope — created by `RenderNodes` when `options.bindings` is passed
- dialog/drawer surface scope + `SurfaceRuntime`/`SurfaceStore` — created per opened surface by the dialog/drawer host

Rule: these boundaries are not compiled into a generic `NodeRenderer` provider layer. Each is created and published by the concrete owner. `NodeRenderer` does not receive these as props for the purpose of re-publishing them.

Cross-reference: `docs/architecture/renderer-runtime.md` → "Execution Boundary Ownership Matrix" for the complete classification table.

## Decisions

The active decisions from this document are:

- preserve `ScopeRef` as data scope only
- add a separate action-scope layer for namespaced behavior lookup
- add a separate component-handle registry for instance-targeted capability lookup
- allow the two capability paths to share a structural contract language without forcing one shared runtime lookup mechanism
- keep built-in platform actions centralized and explicit
- use namespaced actions for domain hosts and imported libraries
- do not treat store methods as automatically callable public API; components explicitly expose supported capabilities
- define `xui:imports` with declaration-style import semantics: order-independent, repeatable, deduplicated, and scope-visible by container ownership
- keep `Host Projection`, `ActionScope`, `ComponentHandleRegistry`, and `ImportFrame` as four distinct layers even when one owner publishes more than one of them
- require imported boundaries to preload/gate before descendant execution, instead of relying on render order or best-effort late registration
- implement lexical alias ownership through runtime `ImportStack` frames rather than any flat root import map; nearest import frame wins and sibling-only aliases stay isolated
- release imported namespace registrations when the declaring render boundary unmounts or changes schema ownership; keep module loading deduplicated, but do not let stale namespace bindings remain attached to an action scope after release
- define `xui:actions` as schema-local named action chain definitions on any schema node, compiled to `ActionScope` registrations with lexical inheritance; resolved before `ActionScope` namespace lookup in the resolution pipeline; names are plain identifiers without `:` to avoid collision with namespaced actions

## Related Documents

- `docs/architecture/flux-core.md`
- `docs/architecture/renderer-runtime.md`
- `docs/architecture/flow-designer/design.md`
- `docs/architecture/flow-designer/api.md`
- `docs/architecture/report-designer/design.md`
- `docs/architecture/report-designer/contracts.md`
