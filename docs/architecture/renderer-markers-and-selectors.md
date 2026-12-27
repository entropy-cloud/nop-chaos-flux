# Renderer Markers And Selector Protocol

This document defines the current DOM marker and selector protocol for Flux renderers.

- This is a stable architecture rule, not a migration guide.
- One-time migration work belongs under `docs/plans/`.
- `docs/architecture/styling-system.md` remains the umbrella styling architecture document.
- This file defines the narrower selector contract for root markers, `data-slot`, and `data-*` / `aria-*` state semantics.

## Purpose

Flux needs a stable DOM protocol for:

1. renderer-aware testing
2. host integration and external targeting
3. AI/automation inspection
4. consistent alignment with shadcn/ui and Radix markers

The goal is not to remove every class. The goal is to keep one coherent marker system.

## Marker Layers

### Layer 1: shadcn/ui native markers

Use shadcn/ui and Radix markers as-is:

- `data-slot`
- `data-state`
- `role`
- `aria-*`

Do not wrap these with redundant renderer-specific BEM classes.

### Why `data-slot` in addition to `role`

`role` and `data-slot` do different jobs.

Use `role` for accessibility semantics and user-level interaction meaning:

- `button`
- `dialog`
- `checkbox`
- `tab`
- `tabpanel`

This is the right layer for:

1. screen-reader semantics
2. keyboard interaction expectations
3. high-level user-facing test queries such as `getByRole(...)`

Use `data-slot` for internal structure identity:

- `dialog-content`
- `dialog-title`
- `dialog-close`
- `table-header`
- `table-pagination`
- `container-body`

`role` answers: "what kind of control is this?"

`data-slot` answers: "which structural part of the component is this?"

Why `role` alone is not enough:

- many elements share the same role, for example multiple buttons in one dialog
- some structural nodes should not expose a dedicated role at all
- internal regions such as headers, toolbars, pagination areas, or close affordances need stable structure-level targeting

Selector priority:

1. prefer `role`, label, and text queries when you want user semantics
2. use `data-slot` when you need stable component-internal structure targeting
3. use Flux root markers when you need renderer-level identity

### Canvas / scene-graph interaction surfaces (non-native a11y)

When a renderer hosts a third-party scene-graph/canvas engine (e.g. leafer in `scada-canvas` / `scada-editor-canvas`, or a flow-designer canvas) that paints onto a plain `<div>`, that wrapper has **no native landmark/region semantics**. Screen readers cannot identify the canvas region's purpose. Such wrappers must explicitly expose:

- `role="application"` — tells assistive technology this is a rich interactive application region (not generic flow content)
- `aria-label` (resolved via i18n key, not hardcoded) — the accessible name of the canvas region

Same-type renderers (e.g. runtime + editor variants) must apply the contract consistently. This a11y defect is invisible to pure-logic unit tests; guard it with DOM attribute-level assertions (`getAttribute('role')` / `getAttribute('aria-label')`), not `not.toThrow`. Source: `docs/bugs/78` (HCAX-2), lesson sunk via `docs/plans/2026-08-08-1527-2` (HCA-LL). Flow-designer canvas roots using `role="button"` are documented in `docs/architecture/flow-designer/design.md`.

### Layer 2: Flux semantic markers

Flux renderer markers exist to describe renderer-owned business structure.

Keep:

- root semantic class markers such as `nop-container`, `nop-page`, `nop-table`, `nop-field`
- renderer state attributes such as `data-field-dirty`, `data-field-invalid`

Do not use root marker classes as a license for renderer component code to inject implicit visual styling.

Example: `FieldFrame` may emit `nop-field`, `data-slot="field-label"`, and `data-field-invalid`, but renderer component code must not rely on `nop-field` to inject implicit `grid`, `gap-*`, padding, or color styling. Package-owned base CSS may still key default themeable rules off `nop-field` together with slot selectors.

### UI-only marker namespace (`nop-ui-*`, M1-WI8/WI9)

The shared UI component library (`packages/ui`) emits its own default-skin hooks in a UI-only namespace, separate from renderer markers:

- `nop-ui-*` markers (`nop-ui-checkbox*`, `nop-ui-radio-group*`, `nop-ui-switch*`, `nop-ui-tabs*`, `nop-ui-badge*`, `nop-ui-card*`, `nop-ui-dropdown-menu-*`, `nop-ui-context-menu-*`, `nop-ui-menubar-*`, `nop-ui-command-*`; M1-WI9 adds `nop-ui-dialog-*`, `nop-ui-sheet-*`, `nop-ui-drawer-*`, `nop-ui-alert-dialog-*`, `nop-ui-popover-*`, `nop-ui-hover-card-*`, `nop-ui-tooltip-*`, `nop-ui-navigation-menu-*`) are owned by `packages/ui/src/styles/components.css` (`@layer components`). Renderer, designer or app CSS must not target them.
- Existing renderer-facing markers stay unchanged and keep their meaning: `nop-checkbox`, `nop-switch`, `nop-radio-group`, `nop-tabs`, `nop-card`, `nop-command`, `nop-menubar`, `nop-context-menu`, `nop-dropdown-menu`. The UI carrier never repurposes those names, because renderer wrappers (for example `input-choice-renderers.tsx`, `tabs.tsx`, `card.tsx`) already emit them on their own roots.
- Naming: `nop-ui-<component>[-<part>][-<variant|size|state>]`. A marker identifies one element on the ancestor chain; the same marker literal appears at most once per UI source file (`check:ui-family-nesting`).
- `data-slot` remains the structural identity (shadcn/Base UI convention) and is caller-overridable; `nop-ui-*` markers are the skin hooks that survive caller overrides. Keep both and keep existing `data-slot` values (including `CommandInput data-slot="input-group-control"`).
- Precedence is unchanged: consumer/schema utilities (`@layer utilities`) override component defaults (`@layer components`); `nop-ui-*` is not a renderer root-marker contract and carries no host-selector guarantees.
- Overlay family (M1-WI9) data contract: `data-contained` (dialog/drawer geometry), `data-top-anchored`, `data-no-center`, `data-draggable` (dialog content/header), `data-full` (dialog), `data-resizable` (drawer resize handle) join the Base UI state attributes (`data-open`/`data-closed`/`data-starting-style`/`data-ending-style`/`data-side`/`data-size`/`data-swipe-direction`/`data-direction`). `data-slot` values are unchanged (`drawer-popup` carries the visual skin, `drawer-content` stays the inner flex wrapper). Group markers (`group/alert-dialog-content`, `group/drawer-content`, `group/navigation-menu`, `group/navigation-menu-trigger`) remain in TSX.

### Field selector contract attributes (stable, host-visible)

Beyond structural `data-slot`, FieldFrame exposes stable, host-visible attributes so downstream consumers (e2e adapters, host integration, AI inspection) can locate a field by name and know its control type without reverse-engineering id/slot/role:

- `data-field={name}` — the field's schema name, on the FieldFrame root (`.nop-field`). Present for every wrapped field regardless of control type; this is the single stable name hook (checkbox/switch interactive elements do NOT carry `${name}-control`).
- `data-renderer={rendererType}` — the schema control type (e.g. `input-text`, `select`, `checkbox`, `input-number`), sourced from `NodeMetaContext.type` (`templateNode.rendererType`). Emitted only when a `NodeMetaContext` provider is present (production render path); absent when `FieldFrame` is rendered in isolation without a provider.

Companion option/column hooks (not on FieldFrame):

- combobox popup state: `[data-slot="combobox-content"][data-open]` — the **currently open** popup. Closed popups keep their options in the DOM in a real browser (the exit-animation layer retains them, `pointer-events: none`, zero-size), and a popup that has never been opened carries neither `data-open` nor `data-closed`. Consumers must scope through this attribute.
- combobox options: `[data-slot="combobox-content"][data-open] [data-slot="combobox-item"][data-value={option.value}]` — locate a select option by value, **within the open popup**. The option's visible text is still `option.label`, not `value`.

  Two scoping traps this contract exists to prevent: a bare `[data-slot="combobox-item"]` query matches options belonging to every select on the page (closed popups are not unmounted), and `:not([data-closed])` also matches never-opened popups, which have no options of the field you are targeting.

- table cells: `<td data-field={column.name}>` — locate a column cell by field name, replacing fragile column-index arithmetic.

Contract rules: these attributes are production-resident (never debug-gated), additive (existing `data-slot`/`controlId` are unchanged), and frozen by `packages/flux-renderers-form/src/__tests__/field-controls-dom-contract.test.tsx` and `packages/flux-renderers-form/src/__tests__/select-combobox-dom-contract.test.tsx`.

### Async-load readiness markers (registered 2026-10-14, plan 593 C1–C3)

Form, CRUD, and table renderers expose machine-readable async-load state so downstream E2E can wait for real data readiness instead of `networkidle` or `force-click`:

- **Form root**: `data-load-state="idle|loading|loaded|error"` — state machine owned by the form's `loadAction` (see `form-load-action.ts`). `loading` is set while the load is in-flight; `loaded` on success; `error` on failure (refresh catch, not abort); `idle` before first load or when `autoLoad: false`. Frozen by `packages/flux-renderers-form/src/__tests__/form-load-state-contract.test.tsx`.
- **CRUD root**: `data-load-state="idle|loading|ready|error"` — same vocabulary as form, but the success settle value is `ready` (not `loaded`). Source-refresh mode projects `sourceRefreshInFlight` into the same attribute. Frozen by `packages/flux-renderers-data/src/__tests__/crud-load-state-contract.test.tsx`.
- **Table root**: `data-loading` (presence-only) and `aria-busy="true"` while the table is loading. The overlay projection is gated: non-infinite pagination shows the overlay; infinite pagination (no overlay by contract) relies on `data-loading` + empty-row placeholder only. Same CRUD contract test.
- **Table empty-row placeholder**: a loading table with no rows emits a single row carrying `data-loading-placeholder` (both regular and virtual-body paths). E2E and host code can distinguish "truly empty" from "still loading" without reverse-engineering row counts.

The form/crude success vocabulary intentionally differs (`loaded` vs `ready`) — do not unify; each is frozen by its own contract test.

### Overlay open/close lifecycle markers (registered 2026-10-14, plan 593 C4)

The Base UI overlay family (popover / dropdown-menu / alert-dialog) freezes the following close-timing contract:

- **Open state**: a visible popup carries `data-open`. A **modal** surface (alert-dialog) additionally marks the background `[data-base-ui-inert]` while open; the marker clears once the surface is gone.
- **Completion signal = detach**: the popup element is removed from the DOM when closed. Consumers must use detach (`waitFor(() => expect(locator).toHaveCount(0))`) as the completion signal — not `data-closed`.
- **`data-closed` window is real-browser-only**: in a real browser the exit-animation layer briefly retains the popup with `data-closed` before detaching. In happy-dom (no real animation timeline) Base UI's `useAnimationsFinished` fires immediately and the popup detaches on the same tick — `data-closed` is never observable there. The happy-dom unit contract therefore freezes `data-open` + detach + modal-inert-clear only; the `data-closed` window is documented as a real-browser fact and reserved for the e2e layer. (Verified by probe during plan 593 closure audit F1.)
- **Default `data-slot`**: `popover-content`, `dropdown-menu-content`, `alert-dialog-content` are emitted by default when not overridden. **Override is a feature**: consumers (e.g. `dirty-close-guard`) may pass `data-slot` to replace the default; the override path is explicit (`props['data-slot'] ?? 默认`) and frozen by contract tests.
- **DropdownMenu outside-press**: the dropdown-menu popup closes on `pointerdown` outside the popup (Base UI default `outsidePressEvent: 'sloppy'`). This is production UX; E2E must not force-click through it — wait for the popup to detach instead.
- Frozen by `packages/ui/src/components/ui/overlay-close-lifecycle-contract.test.tsx`.

### AlertDialogAction loading passthrough (registered 2026-10-14, plan 593 C5)

`AlertDialogAction` accepts a `loading` prop and forwards it to the inner `Button`:

- `loading={true}` → action button carries `data-loading`, `aria-busy="true"`, and `disabled`; the disabled state also blocks the Close primitive from firing on click (no dialog close on double-submit).
- `loading` omitted or `false` → no busy attributes; click closes the dialog as before.
- Frozen by `packages/ui/src/components/ui/alert-dialog-action-loading-contract.test.tsx`.

### Layer 3: Visual classes

Visual styling belongs to:

- Tailwind utility classes
- schema-driven `className`
- `classAliases`
- shadcn/ui variant classes

These are not part of the structural selector protocol.

## Root Marker Rules

Use root marker classes only for renderer identity.

Examples:

- `nop-container`
- `nop-page`
- `nop-table`
- `nop-chart`
- `nop-field`

Rules:

- root markers use the `nop-` prefix
- root markers identify the renderer type only
- root markers must not encode internal regions or state
- root markers must not cause renderer component code to smuggle in implicit layout or color rules

### Universal Root Anchors: `data-renderer` And `data-cid`

Every renderer root element carries, in addition to its `nop-<type>` class, two stable attributes:

- `data-renderer={rendererType}` — the schema renderer type (for example `container`, `input-text`, `table`). It is the machine-readable renderer identity; tooling queries renderer roots with `[data-renderer]` / `[data-renderer='<type>']`.
- `data-cid={cid}` — the component instance id. It is the stable per-instance anchor for design-time tooling and per-node debugging.

Injection rules:

- `data-cid` is injected by the existing channels (auto-renderer props, FieldFrame chain, hand-written roots) and stays single-point per node — the stamp never adds it, because a second copy on the same node would break tooling's uniqueness assumption. Registered deviation (post-terminal audit B5): a control root may repeat its instance cid on a second node for control-level targeting when the dual anchor is frozen on the component's audit card — the `select` wrapper (`data-slot="select-wrapper"`, `docs/audits/dom-structure/select.md`) is the sanctioned precedent; the FieldFrame frame root remains the field-instance anchor either way
- `data-renderer` is stamped centrally: the auto path injects it via props, and custom `component` definitions get a clone-stamp on their rendered output root — descending context-provider chains to the host element, falling through component elements whose props forwarding reaches the DOM, skipping Fragment/structural outputs, and skipping `wrap: true` field-family definitions whose visible root is the FieldFrame frame (the frame root already carries both anchors; inner stamping would duplicate them). When a component root swallows the stamp (no props forwarding), the stamp drills the root-delegation chain — `props.render` and a first child that itself delegates via `render` (the Base UI `Tooltip.Root → TooltipTrigger render={…}` pattern, audit B2) — so tooltip-wrapped buttons still expose `[data-renderer='button']`; content children without a `render` prop are never stamped (a fake root inside the subtree would break the one-root-per-instance targeting assumption)
- FieldFrame's existing `data-renderer` (see Field selector contract attributes) is the field-family instance of this rule; its value semantics (`NodeMetaContext.type`) are the reference for the central injection
- a renderer whose root bypasses both channels must still end up with the anchor on its visible root or carry a registered exemption on its audit card
- portal-surface renderers attach the anchors to their portal content root; a renderer that returns `null` while closed is exempt until mounted; schema-level `frameWrap: false` is an explicit opt-out of the frame contract — the instance anchor is exempt with the opt-out recorded on the audit card

A universal `nop-renderer` marker class is explicitly rejected: it duplicates `data-renderer` without adding information and would create a third marker vocabulary. Machine targeting uses `[data-renderer]`; human, styling, and test targeting use `nop-<type>` and `data-slot`.

## Internal Region Rules

Renderer-internal regions use `data-slot`, not BEM region classes.

Examples:

- `data-slot="page-header"`
- `data-slot="container-body"`
- `data-slot="table-pagination"`

Do not introduce or preserve renderer-internal region classes such as:

- `nop-page__header`
- `nop-container__footer`
- `nop-table__pagination`

## Structural Flatness Contract

The default structure of a renderer is its natural DOM. Nesting is not free: every wrapper element between the renderer root and its content must pay rent by carrying exactly one of the following responsibilities:

1. multi-region grouping (header/body/footer/toolbar structure)
2. a scroll region (overflow container)
3. a layout scope the component's own contract requires (flex/grid container, canvas/engine mount point)
4. a portal/surface boundary (dialog/drawer/popover mounting)

Rules:

- a wrapper that exists must declare its role with `data-slot` — an unnamed wrapper div is a defect, not a style detail
- leaf renderers (text, tpl, icon, badge-style single-element output) put root markers on the natural element and render no root wrapper
- decorative-only wrappers (rounding/background/positioning around a single child) are collapsed into the child or the root; a wrapper kept because of a documented external constraint (e.g. a third-party library overwrites `id`/`data-testid` on its mount node) is registered as a forced wrapper on the component's audit card with the constraint named, not silently kept
- audit method: render the component in default config, enumerate every element between root and first content/interactive element, attribute each to one of the responsibilities above; results are recorded on the per-component audit cards under `docs/audits/dom-structure/` per `docs/audits/dom-structure-checklist.md`

## Design-Time Frame Protocol

Designer affordances around a renderer node — selection frame, hover outline, drop hint — follow an overlay protocol, not a wrapper protocol:

- frames are never rendered inside the renderer component subtree, and never inserted as the parent wrapper of the renderer root
- frames render in an external overlay layer mounted at the canvas root: absolutely positioned, `pointer-events: none`, geometry derived from the target's `getBoundingClientRect()`; the reference implementation is `CanvasOverlay` (`packages/page-designer-renderers/src/canvas-overlay.tsx`)
- frame element identity: `id="nop-frame-${cid}"` plus `data-frame-for="${cid}"`, where `cid` is the target renderer root's `data-cid`; target lookup is `[data-cid="${cid}"]`. In designer canvases whose projected nodes anchor by session id instead (no `data-cid` on the document node, e.g. page-designer's `data-psid`), the anchor falls back to that session id, the lookup keeps the canvas's existing channel, and `data-frame-for` records whichever anchor was used
- the production render path emits no frame elements; frame markup is design-time only

Rejected alternatives:

- wrapping the component in a frame div breaks parent flex/grid semantics (gap counts, `flex-1`, grid track placement) and violates the flatness contract
- nesting the frame inside the component couples design-time chrome to production DOM and pollutes every structural test

## State Rules

Renderer state uses `data-*` or `aria-*`, not BEM modifier classes.

Examples:

- `data-field-visited`
- `data-field-touched`
- `data-field-dirty`
- `data-field-invalid`
- `aria-invalid`

Do not use modifier classes such as:

- `nop-field--dirty`
- `nop-field--invalid`
- `nop-table__row--interactive`
- `nop-icon--check`

State attributes in this project are generally presence-only:

```tsx
<label
  className="nop-field"
  data-field-dirty={fieldState.dirty ? '' : undefined}
  data-field-invalid={showError ? '' : undefined}
/>
```

### Timeline v2 controlled current-event markers (registered 2026-08-05)

`timeline` v2 (controlled current event) publishes the following state markers:

- `data-state="active"` on the current-event `timeline-item` (Radix state vocabulary; distinct from steps' `data-current` by contract — do not unify)
- `data-active-index` on the `timeline-root` (logical-order index of the active event; absent when no active state)
- `data-clickable` on each `timeline-item` — present only when `onChange` is declared (click-seek reachable, `tabindex` + Enter/Space); absence means display-only
- `data-ownership` on the `timeline-root` (`local`/`controlled`/`scope`, mirrors steps)

## Schema-Authored Data Attributes

`schema` 作者可以直接在 flex / text / icon 节点上书写 `data-slot` 与任意 `data-*` 属性（如 `data-node-variant`），渲染器将其原样转发到 DOM 根元素。用途：schema 驱动的结构标记样式（典型场景：Flow Designer 节点 body 用 `data-slot="dt-node"` + `data-node-variant="approval"` 组合，配合 `flow-designer-nodes.css` 的 `[data-slot='dt-node'][data-node-variant='...']` 选择器实现钉钉卡片视觉）。

转发规则（`collectDataAttrs`，`packages/flux-renderers-basic/src/utils.ts`）：

- 白名单：`data-slot`（`data-` 前缀的子集）与全部 `/^data-/` 前缀键。
- 值类型：仅 string（非空）与有限 number（转字符串）；boolean / 对象 / 空字符串 / 求值失败的表达式结果一律跳过，不输出空属性。
- 非 `data-*` 的未知键不转发（与现有 open prop model 行为一致——编译期保留在 `props.props`，但渲染器不落 DOM）。

此机制只影响上述三个渲染器；其它渲染器如需同类转发，按同一 helper + 契约测试模式扩展（`__tests__/data-attrs-passthrough.test.tsx`）。

## Testing Guidance

Prefer the most semantic selector available in this order:

1. `getByRole` / label / text queries
2. shadcn/ui native markers such as `data-slot` or `data-state`
3. Flux root markers such as `.nop-field` or `.nop-table`
4. schema-driven `data-testid`

Examples:

- keep `input.closest('.nop-field')`
- prefer `[data-slot="input"]` over `.nop-input`
- prefer `hasAttribute('data-field-invalid')` over class modifier checks

## Performance Note

This selector protocol is not performance-driven.

- `class`, `data-*`, and `aria-*` are all ordinary DOM attributes
- replacing a class with a `data-*` attribute is not treated as a meaningful hot-path optimization by itself
- the primary benefits are semantic consistency, test stability, and alignment with shadcn/ui and Radix

If performance is the concern, focus first on:

1. rerender frequency
2. subscription granularity
3. DOM size
4. selector complexity

## Decision Checklist

When adding or changing renderer DOM markers:

- Is this a root renderer identity? Use a root `nop-*` class if needed.
- Is this a renderer root anchor attribute? `data-renderer` / `data-cid` come from the central render path — do not hand-write them per component.
- Is this an internal region? Use `data-slot`.
- Is this a state signal? Use `data-*` or `aria-*`.
- Is this only visual? Use Tailwind or schema-driven classes, not semantic markers.
- Is this a new wrapper element? It must pay rent (see Structural Flatness Contract) and declare `data-slot`.
- Is this a design-time frame? Follow the overlay protocol — never render it inside the component subtree.
- Is this a one-time migration concern? Put it in `docs/plans/`, not here.

Additional package-CSS guardrails that follow from the current live baseline:

- package-owned selectors such as debugger `.ndbg-*` internals must be anchored under a stable package root (`.nop-debugger`, `.nop-debugger-launcher`, package `data-slot`, etc.) instead of publishing bare global helper classes
- package CSS may read host/public CSS variables with fallback values, but it must not publish shared token defaults onto `.nop-theme-root` or other global theme roots from a late-loaded runtime stylesheet
- when a package owns reusable chrome but the visible color should follow config/runtime metadata, prefer a tokenized slot/state path (for example Flow Designer palette `--fd-palette-accent`) over hardcoded id-to-class presentation tables
- runtime `<style>` injection is single-dedup only, never per-instance (registered 2026-12-26, plan `2026-12-26-code-health-wave-2` ARCH-02): `ColorizeView` (`packages/flux-code-editor/src/code-editor-renderer/colorize.tsx`) delivers lezer `HighlightStyle.getRules()` output as a monotonic ruleset-keyed singleton in `document.head` — `<style data-colorize-rules="<content-hash>">`, one element per unique ruleset (content-keyed Map), elements never removed mid-render (a stale ruleset is inert because token span classes come only from the active HighlightStyle), SSR-safe via a `typeof document` guard. This is the adjudicated exception to the unlayered-rule prohibition: the rules are emitted by the lezer style module at runtime, so they cannot ride the Cascade Layer Contract carriers (build-time CSS pregeneration is the deferred alternative); it joins the nop-debugger single-id-dedup live-baseline family as keyed delivery. Per-instance inline `<style>` emission is banned. Scope carve-out (registered 2026-12-27, plan `2026-12-27-code-health-wave-3` ARCH-04): the ban targets runtime delivery of framework-owned style rules (lezer highlight rules, package-level CSS baselines); consumer-config-keyed per-instance CSS custom properties, anchored on the instance's own `data-*` attribute and held by the React lifecycle, are a sanctioned family (same family as the inline style attribute) — registered example: `ChartStyle` in `packages/ui/src/components/ui/chart.tsx` (verbatim shadcn pattern, consumed via the flux-renderers-data chart-renderer). Discriminant tests: `packages/flux-code-editor/src/__tests__/code-editor-colorize.test.tsx` (ARCH-02 describe)

## Empty-State, Loading, And Inline Affordance Conventions

Conventions converged by the cq-5 round (live baseline: tree/list/chart/crud/echarts/diff-view):

- **Empty states**: content-level empty containers use the ui `Empty` component where a standalone content block is rendered (transfer, tree-option-list). Canvas-internal lightweight text fallbacks use `data-slot="<component>-empty"` (e.g. `tree-empty`, `list-empty`, `diff-view-empty`) with `flux.common.noData` (or the component's domain key) — never a bare unmarked div.
- **Loading feedback**: `Spinner` (ui) for operation/inline feedback (it carries `role="status"`); `Skeleton` for structural placeholders of unmounted canvases (kanban/gantt/calendar surfaces). For purely decorative inline glyphs, pass `aria-hidden="true"` to `Spinner` — AT suppression wins over the built-in `role="status"` and matches a bare icon's prior behavior; never hand-roll `Loader2 + animate-spin` (it silently drops the spinner contract).
- **Inline text-level affordances**: bare `<button type="button" data-slot="…">` is allowed for text-level inline affordances inside authored content (the `tabs.tsx` nested-button ARIA constraint is the precedent); control-level interactive chrome uses the ui `Button`. When deviating, leave a comment stating the constraint (see `flux-renderers-basic/src/tabs.tsx`).

## Cascade Layers And Marker Selectors (M1-WI3)

Canonical layer order, live owners and the `!important` policy are owned by [Cascade Layer Contract (M1-WI3)](./styling-system.md#cascade-layer-contract-m1-wi3) in `docs/architecture/styling-system.md`.

- `data-slot`, component-owned `data-*`/`data-variant`/`data-size`/`data-state`, `aria-*`, and root markers are the stable hooks across layers; selectors anchor on those documented markers instead of recreating internal structure.
- Since M1-WI7, shared control default skins anchor on stable `nop-*` marker classes (`nop-button`, `nop-button-variant-*`, `nop-button-size-*`, `nop-input`, `nop-textarea`, `nop-toggle*`, `nop-select-*`, `nop-native-select*`, `nop-input-group*`, `nop-button-group*`) in `@layer components`, because callers may override `data-slot`. Since M1-WI8, the selection/content/menu families use the UI-only `nop-ui-*` namespace (see “UI-only marker namespace” above) for the same reason. Semantic `data-variant`/`data-size`/orientation attributes remain on the elements for state styling and tests; consumer/schema utilities (utilities layer) still override component defaults.
- `@layer components` is reserved for shared UI component defaults via `packages/ui/src/styles/components.css`; its selectors use the component's own slot/state hooks.
- `@layer base` carries global element/layout defaults and package-owned renderer/designer shipped defaults anchored under package roots/markers.
- `@layer skin` is app/host only and scopes overrides or token values to a page root/scope/theme attributes; it must not invent private component internals or use `!important`.
- `@layer utilities` is the highest layer for schema-node explicit `className`/`classAliases`; utilities are the author override surface.
- unlayered selectors are a registered terminal surface, not a new hook surface: after M2-WI26 the residual register (`scripts/baselines/style-system-residual-baseline.json`, schemaVersion 2) IS the terminal state and the only categories are `terminal-adjudicated-keep` (12 page-skin rows re-registered from the retired `page-skin-approved-waiver` category without migration; WI19–WI23 computed probes proved every kept rule is a counterfactual loser when layered) and `normative-approved` (permanent non-debt registration: media/accessibility hard constraints plus per-rule computed-probe-evidenced vendor-win residuals) (settlements in `docs/audits/style-system-refactor/wi17-residual-baseline.md`, `docs/audits/style-system-refactor/wi18-nonpage-residual-clearance.md`, `docs/audits/style-system-refactor/wi19-small-page-batch-skin-migration.md`, `docs/audits/style-system-refactor/wi20-medium-page-batch-skin-migration.md`, `docs/audits/style-system-refactor/wi21-sundial-replication-skin-migration.md`, `docs/audits/style-system-refactor/wi22-linear-deepseek-skin-migration.md`, `docs/audits/style-system-refactor/wi23-pih-skin-migration.md`; M2-WI19 moved stripe/bisheng/cal/antdpro/shell skins, M2-WI20 moved notion/landing/airtable skins, M2-WI21 moved sundial/replication skins, M2-WI22 moved linear/deepseek skins, M2-WI23 moved the pih skin into `@layer skin` and M2-WI26 retired the waiver category into the terminal register — out-of-register unlayered rules = 0 and out-of-register `!important` = 0 are hard failures); the ratchet is a permanent no-growth gate at the terminal freeze `136/18/27/1841/2484/0/0` (tightened 2026-12-20 by the post-terminal remediation plan), and new selectors belong in the owning layer. **No new page-skin waiver will ever be accepted; out-of-register = hard fail; any keep requires a new approved plan.**

## Test Placement Convention

Per-package single convention, resolved as (cq-5 Phase 6):

- A package whose tests are majority-colocated under `src/__tests__/` treats `src/__tests__/` as its test home (new tests go there) — e.g. flux-renderers-form-advanced, flux-renderers-data, flux-renderers-form.
- A package whose tests are majority next-to-source treats same-directory as its convention — e.g. flux-renderers-scheduling, flux-renderers-layout, flux-renderers-mobile, flux-renderers-content.
- Subunit cluster directories (`composite-field/`, `condition-builder/`, `detail-view/`, `diff-view/`) are cohesion units, not mixing: tests inside a subunit stay beside the subunit source even when the package's loose-test home is `__tests__/`.
- Never mix for the same unit: new tests follow the convention of the directory they target.
