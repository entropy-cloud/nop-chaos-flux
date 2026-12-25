# Theme Compatibility Design

## Purpose

This document defines how Flow Designer and related renderer surfaces stay visually self-contained while remaining compatible with host-controlled themes.

The goal is not to introduce a React `ThemeProvider` requirement. The goal is to make renderer and Flow Designer visuals respond to host CSS through stable classes and CSS variables.

## Current Code Anchors

- `apps/playground/src/App.tsx`
- `apps/playground/src/styles.css`
- `apps/playground/src/pages/flow-designer-page.tsx`
- `packages/flux-react/src/index.tsx`
- `packages/nop-debugger/src/panel.tsx`
- `packages/flow-designer-renderers/src/index.tsx`
- `packages/flow-designer-renderers/src/canvas-bridge.tsx`
- `apps/playground/src/styles-theme-utilities.css`

## Host Integration Fast Path

New to theming this repo? Follow, in order: (1) `../../flux-guide/theming-and-skins-tutorial.md` — the canonical step-by-step recipe (import order, theme variants, token override scopes, dark mode, density, portal inheritance, a worked reskin example); (2) `docs/references/style-troubleshooting.md` when a style "does not apply"; (3) `flux-guide/14-theming.md` for the schema-author-facing token inventory and layer cheat sheet. This document remains the normative owner contract behind all three.

## Main Rule

`theme compatibility is a CSS contract, not a runtime provider contract`

That means:

- renderers emit stable DOM class names
- shared visuals read CSS variables
- the project defines default values for those variables
- hosts may override those variables from any ancestor scope
- runtime, page store, form store, and designer core do not need a theme state model

Ownership summary:

- schema owns author-authored explicit visual/layout choices that must stay visible at usage sites
- component/renderers own stable DOM/class structure and component chrome where the package owns reusable visuals
- theme/token layers own CSS-variable defaults, host overrides, and cross-surface visual coherence

## Design Goals

- keep standalone usage working without a host shell
- keep current visuals unchanged after the migration
- let host applications theme the mounted subtree without editing runtime code
- avoid coupling renderer packages to one specific host framework or token package
- let different hosts scope themes per subtree, not only per document root

## Non Goals

- no required `ThemeProvider`
- no theme values stored in `RendererEnv`
- no theme state in `ActionScope`, `ScopeRef`, page runtime, or form runtime
- no requirement that all consuming applications use Tailwind

## Theme Root Contract

### `.nop-flux-root`

`@nop-chaos/flux/style.css` scopes facade-owned layout and form chrome selectors under `.nop-flux-root`.

Responsibilities:

- give the host-facing package a stable CSS isolation root
- prevent facade-owned `[data-slot='...']` selectors from leaking into AMIS, shell, or ordinary host pages
- let hosts opt into Flux visuals by mounting the renderer subtree inside the facade wrapper instead of relying on document-global selectors

Current boundary rules for the facade stylesheet:

- package-owned selectors in the host-facing facade must be rooted at `.nop-flux-root`
- facade CSS must not add raw `html`, `body`, or `:root` selectors
- host token defaults still come from `@nop-chaos/ui` and theme token layers; the facade stylesheet only scopes Flux-specific structure and field chrome

### `.nop-theme-root`

`.nop-theme-root` is the canonical shared theme scope for the project.

Responsibilities:

- define default project-wide visual tokens
- scope host overrides to a mounted subtree
- provide one predictable root for dialogs, debugger UI, Flux renderer surfaces, and Flow Designer renderers

Any host may place `.nop-theme-root` on:

- an application shell root
- a page root
- a local embedded widget container

The renderer tree must work in all three cases.

### `.fd-theme-root`

`.fd-theme-root` remains an optional Flow Designer specialization marker. It is not the owner of default `--fd-*` token publication.

Responsibilities:

- identify Flow Designer subtrees that want local Flow-specific overrides
- provide an optional stable hook for host-authored Flow Designer-only token aliases
- keep host-authored aliases on the mounted Flow root without fighting the package defaults below

Current live baseline (plan 475 Phase 3 contract change):

- the Flow Designer package publishes the `--fd-*` token family on the `.nop-designer` scope in `designer-theme.css` (surface tokens, grid/minimap colors, node accent identity colors, alignment guides)
- minimap node fill (ux-r7): the light-mode `--fd-minimap-node` must stay a _readable_ value on the light minimap background — `rgba(15,23,42,0.92)` was re-adjudicated as the FD-1 "black blocks" defect and replaced by `rgba(71,85,105,0.55)` (slate-500/55%); consumption passes the token through `style.fill` (React Flow MiniMap), where `var()` resolves normally, so the inline fallback only serves bare hosts and mirrors the light token value
- consumption sites keep the `var(--fd-x, fallback)` form; the fallback only serves bare hosts that mount designer markup without the `.nop-designer` assembly
- mode-dependent tokens are re-declared in a `[data-mode='dark']` descendant block; `data-mode` lives on `:root`, matching the theme-tokens dark trigger (single source of truth). Node accent identity colors (`--fd-node-accent-*`) do not flip between modes
- where possible the published values reference theme-tokens semantic surfaces (`--surface-*`, `--shadow-*`) with literal fallbacks, so classic/glass theme blocks retune designer chrome without extra selectors
- hosts may override `--fd-*` from any ancestor scope; to beat the package defaults a host override must target the `.nop-designer` scope itself (inner element or higher-specificity selector) and, for mode-dependent tokens, re-declare in its own `[data-mode='dark']` block — the dark block appears later in the package stylesheet, so same-specificity host declarations in an earlier stylesheet lose to the package dark block
- the former prohibition ("package defaults do not re-publish those tokens on `.fd-theme-root` or `.nop-designer`") is explicitly lifted as of plan 475: the dead token surface (fallback reads with no definitions anywhere) made per-package dark support impossible

## Token Layers

### Shared project tokens

Shared project visuals use `--nop-*` tokens.

Examples:

- `--nop-app-bg`
- `--nop-app-text`
- `--nop-surface`
- `--nop-border`
- `--nop-accent`
- `--nop-invalid-border`
- `--nop-dialog-backdrop`

These tokens cover:

- playground shell surfaces
- generic Flux renderer controls
- dialogs
- debugger panel and launcher

### Flow Designer tokens

Flow Designer visuals use `--fd-*` tokens.

Examples:

- `--fd-page-bg`
- `--fd-panel-bg`
- `--fd-canvas-bg`
- `--fd-node-bg`
- `--fd-node-border-active`
- `--fd-edge-stroke`
- `--fd-port-input`
- `--fd-danger`

These should usually default to shared `--nop-*` values instead of defining unrelated colors.

Example host-authored alias pattern:

```css
.fd-theme-root {
  --fd-panel-bg: var(--nop-surface);
  --fd-border: var(--nop-border);
  --fd-text: var(--nop-app-text);
  --fd-primary: var(--nop-primary);
}
```

## Theme Token Single Source And Extension Contract (M1-WI4)

> Evidence snapshot: `docs/audits/style-system-refactor/wi4-theme-token-contract.md`. This section is the owner contract for shared token values, semantic color mapping, and host/page extensions.

### Token classes and color format

| Token class                     | Examples                                                                                                              | Value format                                                                                                          | Consumption                                                                           |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| HSL-channel color               | `--background`, `--primary`, `--secondary*`, `--warning-bg`, `--danger*`, `--destructive*`, `--sidebar*`, `--chart-*` | bare `H S% L%` channel triplet after merging bare `:root` + the four theme blocks and resolving `var(--token)` chains | `hsl(var(--token))` only; never use the bare channel as a color                       |
| Full-color surface/overlay      | `--surface-*`, `--card-surface`, `--border-surface`, `--dialog-overlay-bg`, `--table-header-bg`, `--table-hover-bg`   | complete CSS color (for example `rgba(...)`, `hsl(...)`, `color-mix(...)`)                                            | `var(--token)` only; never wrap it in a second `hsl()`                                |
| Geometry, shadow and typography | `--radius`, `--radius-*`, `--shadow-*`, `--space-*`, `--table-*`, `--overlay-*`, `--icon-*`, `--transition-*`         | dimension/CSS value                                                                                                   | direct `var(--token)`                                                                 |
| Semantic control tokens         | `--control-*`, `--field-*`, `--fieldset-legend-*`, `--selection-*`, `--switch-*`                                      | dimension / unitless ratio / weight value (px, rem, ratio)                                                            | direct `var(--token)`; scope-overridable only in non-global host/page scopes (M1-WI5) |

`--color-*` entries are Tailwind theme mappings, not token values. Every semantic mapping is the direct form `hsl(var(--token))` with no nested or fallback value. `danger-foreground` keeps the live value `hsl(var(--danger-foreground))` (not `primary-foreground`). Surface/overlay extensions are complete colors and are mapped with `var(--...)` without adding `hsl()`.

### Single sources

- **Token values:** `packages/theme-tokens/src/styles.css` is the only owner of shared global token values: the bare `:root` block, the four `:root[data-theme='classic'|'glass'][data-mode='light'|'dark']` blocks, and no app duplicate `:root` block. `apps/playground/src/styles.css` and `styles-theme-utilities.css` no longer declare shared token roots, palette blocks, radius or sidebar tokens.
- **Semantic color mapping:** the canonical 39-key `@theme` color mapping lives in `packages/theme-tokens/src/styles.css` (`@theme static inline`, after the token definitions). It is the union of the 29 previously app-owned keys and the 10 preset-only keys (`danger`, `secondary`, `sidebar`, `sidebar-foreground`, `sidebar-primary`, `sidebar-primary-foreground`, `sidebar-accent`, `sidebar-accent-foreground`, `sidebar-border`, `sidebar-ring`). `static` keeps all 39 `--color-*` variables emitted for raw CSS; `inline` keeps utility declarations inlined. No `--radius-*` keys belong in `@theme`.
- **Radius/geometry:** radius values are defined only by theme-tokens (`--radius: var(--radius-md)` resolves to 12px). Tailwind radius utilities are mapped by `packages/tailwind-preset` with the visual-equivalent formulas `sm: calc(var(--radius) - 4px)`, `md: calc(var(--radius) - 2px)`, `lg: var(--radius)`, `xl: calc(var(--radius) + 4px)`; the preset does not duplicate radius tokens.
- **Tailwind preset ownership:** the preset owns `backgroundColor.surface*`, `boxShadow`, `borderRadius` formulas, `fontFamily`, `animation`, `keyframes`, `darkMode` and `plugins`. It does **not** own semantic colors; `createNopTailwindPreset(extension)` rejects any extension that supplies a `RESERVED_SEMANTIC_COLOR_KEYS` key (39 keys, exactly the CSS `--color-*` key set) at the top level or below it (for example `colors.primary` or `colors.sidebar.foreground`).
- **Light popover preservation:** classic-light and glass-light declare `--popover: 30 20% 98%` and `--popover-foreground: 25 15% 35%` (the values the removed playground root used to supply). Dark blocks keep `--popover: var(--card)` / `--popover-foreground: var(--card-foreground)`. `--info-bg` was removed with no consumers.
- **Sidebar validity repair:** app-level `--sidebar*: hsl(var(--card))` full-color overrides were removed. The remaining theme-tokens channel tokens make `hsl(var(--sidebar*))` a valid color again (previously `hsl(hsl(...))`); this is an approved syntax repair, not a visual redesign.

### Host/page skin naming and scope

- New host skin tokens use the `--host-*` namespace and are declared inside a host scope. Use `HostTokenExtension` / `defineHostTokenExtension` to declare the token CSS file and `tailwindThemeExtension`, then pass it through `createNopTailwindPreset(extension)`. Map full-color tokens as `var(--host-accent)` and channel tokens as `hsl(var(--host-accent))`.
- New page/skin tokens use a page namespace prefix (`--at-*`, `--nt-*`, `--sd-*`, `--repl-*`, `--page-*`) and are declared only inside a page scope (for example `.at-root` / `.at-dialog`), never in a new global `:root` block.
- **M2-WI24 consumption precedent:** residual consumption-position literal colors of non-page chrome CSS were converged under this contract — dead fallbacks of globally-declared tokens were deleted, and repeated chrome values were deduped into non-global page/package-scope tokens (`--page-*` on the playground shell scope, `--repl-chrome-*` on the repl shells, component-scope tokens in ai/calendar). The reverse boundary is equally binding: `var(--token, <literal>)` consumptions whose token is deliberately never declared (class (g) in the M2-WI24 sanctioned-constants register) are the sanctioned host-override-first pattern — the fallback literal is load-bearing and must not be deleted nor re-declared at a component scope. Evidence: `docs/audits/style-system-refactor/wi24-literal-color-token-convergence.md`.
- **M2-WI25 arbitrary-utility precedent:** consumption positions that already read a mapped `--color-*` theme variable through the arbitrary form (`bg-[var(--color-muted)]`) may converge to the 39-key semantic utility (`bg-muted`) — metric-neutral and value-equal by `@theme static inline` resolution (computed probe, light+dark). Arbitrary `var()` consumptions of non-`@theme` page/host scope tokens (`--nop-*`, `--fd-*`, `--space-block-gap`) stay in the arbitrary form: they are sanctioned class (B) in the M2-WI25 register, and no new global token may be invented to eliminate them (the M1-WI4 prohibition stands). Evidence: `docs/audits/style-system-refactor/wi25-arbitrary-utility-token-convergence.md`.
- **M2-WI26 terminal freeze:** the M1-WI4 token contract is unchanged; M2-WI26 froze the token residual as the terminal exemption values — `literalColorTokens` 2496 (permanent classes (a)–(h), including the (g) live public-override fallback contract above) and `arbitraryUtilityTokens` 1841 (permanent classes A–E). No successor token work item exists; any reopen is an explicit owner-line adjudication under a new roadmap. Evidence: `docs/audits/style-system-refactor/wi26-terminal-acceptance.md` (cross-references wi24 §2/§4 and wi25 §2/§4).
- **Sanctioned control-token scope overrides (M1-WI5):** `--control-*`, `--field-*`, `--fieldset-legend-*`, `--selection-*` and `--switch-*` are the shared semantic control size/density/typography family. Hosts and pages may override them on a non-global scope (for example `.nop-theme-root`, a page root class such as `.at-root`, or an embedded widget root) to tune density or field typography. They remain theme-tokens-owned defaults and must never be redeclared on global `:root`; shared base/radius/sidebar names (`--background`, `--primary`, `--radius`, `--sidebar*`, ...) remain forbidden in host/page scopes. `validatePageSkinDeclaration` accepts these prefixes only when the selector is non-global and reports a "must be scoped to a non-global host/page container" error for `:root`. Defaults, values and the component compatibility matrix live in `docs/audits/style-system-refactor/wi5-control-density-contract.md`.
- New extensions must not redefine shared theme-tokens-owned names (`--background`, `--primary`, `--radius`, `--sidebar*`, ...). The live contract test scans only global `:root`/`@theme` blocks for theme-tokens-owned names.
- **Legacy debt (WI15):** existing page-scope overrides of shared names in replica CSS (airtable/notion/bisheng/cal/pih/stripe/linear/deepseek `.at-root, .at-dialog { --background… }`) and global `:root` page tokens in `replication.css` (`--repl-*`) are recorded legacy debt and are not migrated in WI4. ~~`flux-guide/14-theming.md`/README ownership wording is deferred~~ Closed (post-terminal audit D3, 2026-12-20): `flux-guide/14-theming.md` now carries the aligned import order, the cascade-layer "who wins" table, the portal/density sections and the corrected namespace wording.

### Preset extension merge

`deepAdditiveMerge(base, extension, { reservedColorKeys })` is a pure deep additive merge: plain objects merge recursively; arrays and primitives may only set new keys; an extension that conflicts with an existing base leaf throws an error containing the JSON path (for example `backgroundColor.surface`); any reserved semantic color key at the top of `colors` or under it throws before merging; neither base nor extension is mutated. New namespaces (for example `colors.host.primary`, `colors.host.primary.foreground`, `backgroundColor.surface-brand`) are allowed. `createNopTailwindPreset(extension)` returns `darkMode` + the merged `theme.extend` + `plugins`.

### Host Tailwind pipeline requirement

Hosts that compile Tailwind must import `@nop-chaos/theme-tokens/styles.css` in the Tailwind CSS input (the playground imports it after `tailwindcss` and `@config`). The JS preset no longer provides semantic color mappings, so omitting the theme-tokens stylesheet drops both the `--color-*` variables and the semantic color utilities. `@nop-chaos/flux/style.css` embeds only the `layers.css` cascade order, not the theme-tokens main styles: hosts still import `@nop-chaos/theme-tokens/styles.css` explicitly. Hosts that do not compile Tailwind can consume the bare CSS token values directly. Since M1-WI7, `@nop-chaos/ui/styles.css` additionally contains Tailwind v4 `@reference`/`@apply`/`@custom-variant` directives (the `@layer components` default-skin carrier in `packages/ui/src/styles/components.css`), so it must be part of the Tailwind v4 compilation input as well — non-Tailwind hosts consume the prebuilt `dist/styles/*` output or the `@nop-chaos/flux` facade bundle instead of importing the source stylesheet directly.

### Handoff

- WI5/WI6 (control sizing and portal theme inheritance) add tokens through this contract.
- WI7+ component/renderer migrations keep consuming semantic utilities; they must not reintroduce a second color mapping or global token root.
- WI15 owns the legacy page-scope and `--repl-*` cleanup.

## Portal Theme Scope Inheritance (M1-WI6)

> Evidence snapshot: `docs/audits/style-system-refactor/wi6-portal-theme-scope.md`. Owner contract for `ThemeScope`, portal container selection and explicit container precedence.

### Problem

Base UI React portals (`*Primitive.Portal`, `FloatingPortal`) inject popup nodes into `document.body` by default. CSS variables, font/color, and state attributes set on a page/skin scope root are therefore not inherited by dialogs, popovers, menus, tooltips and other portal surfaces. Replica pages previously duplicated token declarations onto `.xx-dialog` selectors; M1-WI6 lets page-local scope roots own portal containers instead.

### Public API (`@nop-chaos/ui`)

- `ThemeScope` renders `[data-slot="theme-scope"]` (props may override `data-slot`) with `as?: 'div' | 'section'` (default `div`) and `portalScopeRoot?: boolean` (default `false`). It forwards ordinary div props, `className`, `style`, `id`, `role`, `data-*` and the React 19 ref-as-prop to the root. Inside the root it renders the portal host `[data-slot="theme-scope-portal-host"]` with inline `position: fixed; top: 0; left: 0; width: 0; height: 0; overflow: visible; z-index: 1999` (`GLOBAL_Z_INDEX_BASELINE_VALUE - 1`). The host is **not** `display: contents`; it is a fixed, zero-size out-of-flow node so it does not participate in flex/grid/flow and acts as the `(0, 0)` viewport origin for absolute positioners. The scope root must **not** create a containing block with `transform`, `filter`, `perspective`, `contain`, `will-change` or equivalent properties: a transformed/filtered root changes what the fixed host is relative to.
- `PortalContainerProvider` explicitly supplies a container (`HTMLElement | ShadowRoot | null | undefined`) to its subtree; the closest provider wins. `usePortalContainer()` returns `undefined` outside any provider (legacy `document.body` fallback), `null` while a container is pending (wait, do **not** fall back to body), or the element/host.
- `PortalScopeBridge` takes `children` and `portal` slots and wires page-local scope registration to the sibling `DialogHost`. It keeps a `Map<owner, host>` keyed by a stable per-`ThemeScope` owner symbol; only a `ThemeScope` with `portalScopeRoot` inside the bridge registration context (the context wraps only `children`, never the `portal` slot) registers. Selection is **outermost** by DOM containment of `host.parentElement` scope roots (an outer root that contains an inner root wins; otherwise stable first-registered order). Unregistering is identity-checked by owner token. The bridge container starts as `null` (pending) and its mount effect falls back to `undefined` only if nothing registered; registrations are cleared back to `undefined` after a registration existed. Nested `ThemeScope`/`PageRenderer` instances inside dialog content (portal slot) cannot register and cannot steal the outer host.
- `PageRenderer` renders its root as `<ThemeScope as="section" portalScopeRoot className="nop-page …">`, so every JSON page schema (including `.at-root` / `.nt-root` pages) automatically owns a scope host and `.xx-dialog` token duplication is no longer required. `SchemaRenderer` wraps `<RenderNodes>` and `<DialogHost>` in `<PortalScopeBridge portal={<DialogHost />}>` inside its existing providers; runtime/schema/actions APIs do not change and the existing `DialogHost` remains a sibling context.

### Explicit stacking contract

The host creates an overlay-band stacking context at z-index **1999** (`GLOBAL_Z_INDEX_BASELINE_VALUE - 1`): above legacy app chrome at `z-50` and below Sonner `Toaster` (10000). Overlays inside the host continue to reserve `useGlobalZIndex` values (>= 2000), preserving open-order stacking within one page scope. Across independent/nested `ThemeScope` hosts the level is the host stack level (equal 1999 → DOM order); cross-host ordering is a recorded boundary handed to WI9. An **ancestor stacking context** that is higher or independent still constrains what the host can compete with — 1999 is not a guarantee of being globally topmost across such ancestors.

### Portal contract and precedence

- All 12 direct Base UI portal call-site files plus `Menubar` (through `DropdownMenuPortal`) call `usePortalContainer()`: `dialog`, `sheet`, `alert-dialog`, `drawer`, `popover`, `hover-card`, `select`, `combobox`, `dropdown-menu`, `context-menu`, `tooltip`, `navigation-menu`. Each Portal receives a `container` expression: `container !== undefined ? container : scopeContainer`.
- Explicit `container` / `containerElement` props win: explicit element injects there, explicit `null` waits (never body), `undefined` falls back to scope. `DialogContent` passes `containerElement ?? undefined` and `DialogPortal` falls back to scope only for `undefined`; `DrawerPortal` uses `container !== undefined ? container : (containerElement ?? scopeContainer)`. `Dialog`/`Drawer` contained geometry (`isContained` classes) is decided only by an explicit `containerElement`, not by the scope host. Content wrappers without a previous container prop (Popover, HoverCard, Select, Combobox, DropdownMenu, ContextMenu, Tooltip, NavigationMenu; Menubar through DropdownMenuContent) accept an optional `container` prop typed from Base UI Portal props so a scope subtree can explicitly fall back to `document.body` or a custom element.
- Without a scope (no provider, bridge fallback `undefined`) every portal keeps its old `document.body` behavior. Pending `null` from a `ThemeScope` host or provider renders nothing until the host exists.
- Custom React portals must use `usePortalContainer()` and pass `portalContainer ?? document.body` to `createPortal`; `packages/flux-renderers-scheduling/src/barcode-input/barcode-scanner-overlay.tsx` is the only remaining product `createPortal` and waits for a pending scope (`null`) instead of falling back. Its focus trap must be activated only after the portal container is ready (`useFocusTrap` takes `scopeKey` so a host-identity change re-initializes the trap).
- `Toaster`/Sonner still manages its own internal portal and `ToasterProps` exposes no `container` (only `containerAriaLabel`) — **concluded WI9 boundary**: the toaster portal cannot join the WI6 portal-container contract, Toaster stays sonner-owned and unchanged, and its surface is not migrated into the UI carrier.
- Deleting the replica `.at-dialog` duplicate declarations (`.at-root, .at-dialog`) is **WI14** cleanup; this work item only makes real pages obtain the scope automatically.
- Relationship to WI3/WI4/WI5: the portal host inherits the normal cascade/token context (WI3 layer order, WI4 single token source, WI5 sanctioned control-token scope overrides); no token value, layer or visual class is changed here.

## Replica Pilot Page Scope Rules (M1-WI14)

> Evidence snapshot: `docs/audits/style-system-refactor/wi14-replica-pilot-migration.md`. Owner contract for the three pilot replica page skins (airtable, notion, sundial).

- **One token scope per page**: a replica page declares its design tokens on the page scope root only (`.at-root`, `.nt-root`, `.sd-root`). `.xx-dialog` must not repeat that token block: since M1-WI6 the page root owns the portal host, so dialogs, drawers and popups inherit the page tokens. `.xx-dialog` may keep real visual declarations (background, color, border, radius) and deliberate dark-mode token overrides (`html[data-mode='dark'] .sd-dialog`).
- **Light-only isolation is registered, not deleted**: a light-only replica pins the shared shadcn/table tokens (`--background`, `--foreground`, `--card`, … `--table-header-bg`, `--table-striped-bg`) inside its page scope so global `data-mode="dark"` cannot repaint it. These declarations are intentional and stay until a computed probe proves equality in every probed state and mode (light and dark); a token that differs in dark mode is not a duplicate.
- **Brand anatomy stays page-namespaced**: `--at-*`, `--nt-*`, `--sd-*` tokens and the replica skin classes are page-owned and are not migrated into theme-tokens.
- **`!important` only decreases**: pilot overrides prefer plain declarations. An `!important` flag is kept only when a computed winner proof shows it changes a value; otherwise it is converted to a normal declaration (unlayered page CSS already beats layered defaults).
- **Source contract**: `apps/playground/src/complex-pages/__tests__/replica-pilot-contract.test.ts` (+ helper/registry) locks the registered light-isolation sets, the absence of duplicate `.xx-dialog` token blocks, the `!important` and recreated-control-selector allowlists (only-decrease) and the absence of global `:root` brand tokens.
- **Handoff**: non-pilot replicas (bisheng/cal/pih/stripe/linear/deepseek/antdpro/…), `replication.css` global `--repl-*`, `styles-theme-utilities.css` and the playground overlay overrides remain WI15.

## Remaining Replica Pages And App Shell Scope Rules (M1-WI15)

> Evidence snapshot: `docs/audits/style-system-refactor/wi15-remaining-pages-shell-cleanup.md`. Owner contract for the eight non-pilot replica page skins (antdpro, bisheng, cal, deepseek, landing, linear, pih, stripe) and the playground shell.

- **One token scope per page, extended**: the WI14 rule now holds for all eleven replica pages. `.adp-dialog`, `.cal-dialog` (light and dark), `.ln-dialog`, `.pih-dialog` and `.st-dialog` no longer repeat their `.xx-root` token blocks; they keep real visual declarations and inherit tokens through the M1-WI6 portal host. The computed probe compared every closed-set custom property on a synthetic dialog mount in the live portal host against the inherited root value (0 mismatches in every context).
- **Shared-token overrides are registered**: page scopes pin theme-tokens-owned names only as registered entries in `apps/playground/src/complex-pages/__tests__/replica-remaining-contract-registry.ts` (89 declarations): bisheng `.bs-root` 17, cal `.cal-root` 14 light + 14 dark, deepseek `.dsh-root` 2 (semantic remap), linear `.ln-root` 3 (dark table contrast), pih `.pih-root` 23, stripe `.st-root` 16. Light-only pins stay until a computed probe proves equality in every state and mode.
- **Global `--repl-*` tokens stay global and registered**: `replication.css` `:root` / `:root[data-mode='dark']` carry 11 mall/OCR token names (17 declarations) consumed by the mobile canvas, desktop mall pages and the OCR workbench. They are a page-family namespace, not a theme-tokens duplicate; localizing them would duplicate the set across at least two page scopes with no computed gain. New global brand tokens are forbidden.
- **App shell overlay overrides stay with an owner**: `[data-slot='dialog-overlay']` (`--dialog-overlay-bg`, 0.7 black) and `[data-slot='drawer-overlay']` (0.6 black) deliberately differ from the `@layer components` carrier default (`--surface-overlay` = `rgba(15, 23, 42, 0.4)`); deleting them changes computed values. Owner: WI16 (visual acceptance) / WI17 (vocabulary).
- **Dark trigger**: `data-mode` remains the only dark trigger. The six `.dark .json-viewer` rules in `apps/playground/src/styles.css` were dead (`.dark` has no producer) and were deleted. Do not add `.dark` classes or ungated `prefers-color-scheme` blocks.
- **App shell tokens are demo-shell owned**: the `.nop-theme-root` block (67 custom properties) has zero name overlap with theme-tokens; it is playground demo-shell styling, not a second token source.
- **M2-WI19 layer migration (stripe / bisheng / cal / antdpro / playground shell)**: those page skins now live in single `@layer skin` blocks (skin < utilities per the cascade contract), with per-rule competition adjudications kept at their historical unlayered positions where layering provably regresses the winner (stripe `.st-table thead th` vs the table renderer's `text-foreground` utility; bisheng palette group-header/item/button rules vs flow-designer renderer utilities and `.react-flow__controls` vs the unlayered xyflow vendor stylesheet; cal Booker `calendar-grid-cell` / weekday-header density rules vs `h-16` / `py-1` utilities; antdpro `nop-table` transition-property narrowing vs the `transition-colors` utility). The playground shell skin is layered; the 7 zero-subject shell vocabulary rules (`.field-source` / `.field-group` / `.inspector-field*` / `.inspector-empty`) were deleted after a full-repo grep found zero live class consumers (registry kept-list emptied, entries moved to `REMOVED_SHELL_RULES`). Evidence: `docs/audits/style-system-refactor/wi19-small-page-batch-skin-migration.md`.
- **M2-WI20 layer migration (notion / landing / airtable)**: those page skins also live in single `@layer skin` blocks with computed-probe equality (0 diffs; notion/airtable light+dark with their 16-pin light-isolation sets intact, landing/airtable wide + 700px-narrow-viewport sampling of their `@media` degradation blocks). Reduced competition adjudications stay unlayered where layering provably regresses the winner: notion `.nt-table [data-slot='table-head']` (vs `text-foreground`) and its kanban tag-filter/column/header rules (vs `flex`/`border`/`border-b`/`rounded-lg`); landing `.lp-stats` and its ≤900px `.lp-hero` / `.lp-docs-shell` degradation rules (vs `flex-row`); airtable `.at-grid [data-slot='table-head']` (vs `text-foreground`). Evidence: `docs/audits/style-system-refactor/wi20-medium-page-batch-skin-migration.md`.
- **M2-WI21 layer migration (sundial / replication)**: the sundial page skin and the shared business-replication page-family skin (`replication.css`, 7 consumer pages) also live in single `@layer skin` blocks with computed-probe equality (0 diffs; sundial light+dark incl. the dark-dialog contrast gate, replication light on all 7 consumer pages plus dark for andon/doc-ocr). The global `:root` / `:root[data-mode='dark']` `--repl-*` token blocks stay global inside the layer (custom-property resolution is layer-independent; the namespace is a registered page-family exception, not a theme-tokens duplicate). Kept unlayered after live counterfactual adjudication: sundial `.sd-detail-actions` (vs `mt-1`) and the settings-save button padding (vs `px-10`); replication 19 rules — 14 utilities/layer competitors (`text-rose-600`/`text-[24px]`/`text-[15px]`/`h-full`/`bg-muted`/`gap-2`/`justify-end`/`h-10`/`text-xs`, plus the filter form-body/form-actions `gap: 1rem`/`justify-content: flex-start` family) and 4 inline-winner `!important` rules (nop-floating-panel inline `bottom`, flex-renderer inline schema `gap`) — with the WI15-era progress-indicator flag removed as redundant at its keep-unlayered position and the two level-hot flags cleared inside the layer via doubled-class specificity compensation (same-file competition, not branch (b)). Evidence: `docs/audits/style-system-refactor/wi21-sundial-replication-skin-migration.md`.
- **M2-WI22 layer migration (linear / deepseek) + dark-gating closure**: the linear (154 rules) and deepseek (168 rules) page skins now live in single `@layer skin` blocks with computed-probe equality (0 diffs). The WI16-handover ungated `@media (prefers-color-scheme: dark)` deepseek toast block was the last registered ungated prefers-color-scheme exception; M2-WI22 dropped the media shell and re-gated the rule to the bare `[data-mode='dark']` attribute (the toast container sits under `.nop-theme-root`, matching theme.ts's `documentElement` mount and the sonner palette MutationObserver). This is a roadmap-sanctioned behavior change (system-dark + app-light users now get the dark toast base rgb(53,54,56); system-light + app-dark users gain the lifted rgb(67,69,74) — four-quadrant CDP probe before/after in the audit). Kept unlayered: the two dsh toast rules (unlayered sonner injected vendor CSS wins over any layered declaration — `normative-approved` branch (b)) and six sidebar/tool/composer utilities-competition rules; linear keeps 43 utilities-competition rules incl. its `@media (max-width: 899px)` degradation block. The "no ungated prefers-color-scheme blocks" contract has zero remaining violations. Evidence: `docs/audits/style-system-refactor/wi22-linear-deepseek-skin-migration.md`.- **M2-WI23 layer migration (pih) — page-waiver migration complete**: the pih page skin (226 rules, incl. both `.pih-root` token blocks with the 23 registered shared-token pins riding inside the layer unchanged) moved into a single `@layer skin` block with computed-probe equality (0 diffs across nine interaction states × wide/narrow + real-pointer hover + synthetic floater mounts). 21 utilities-competition rules keep unlayered positions (waiver-shrink only, no branch (b)); the `.pih-dialog` portal token-inheritance path is unchanged (the WI22-style linear pre-probe applies — page-scope tokens resolve identically inside the layer). With M2-WI23 **the remaining-page migration queue is empty**: every `page-skin-approved-waiver` row now carries only its adjudicated kept competition rules; WI24/WI25 own the token-count metrics and WI26 owns the terminal hard gate. Evidence: `docs/audits/style-system-refactor/wi23-pih-skin-migration.md`.

- **Source contract**: `apps/playground/src/complex-pages/__tests__/replica-remaining-contract.test.ts` (+ helper/registry) locks the registered shared-token scopes, the absence of `.xx-dialog` token blocks, the `!important` allowlist (only-decrease, 9 entries), the global `:root` token set, the overlay overrides and the `@layer utilities` vocabulary. Per-page recreated-control-selector budgets are frozen as `{count, multiset sha256}` and may only shrink.

## Overlay Family Anatomy And Toaster Boundary (M1-WI9)

M1-WI9 moved the eight overlay families' default skins into the UI carrier (`packages/ui/src/styles/components.css`, `@layer components`). The host-facing contract is unchanged: overlay surfaces still resolve through the published semantic tokens (`--popover`/`--popover-foreground`, `--surface-overlay`, `--foreground`/`--background` for the inverted tooltip), the five `--overlay-anatomy-*` tokens and the `--overlay-size-*` ladder are unchanged and no token was added, and `data-slot` values are unchanged. Hosts should keep targeting `data-slot`/role; `nop-ui-*` markers are UI-internal skin hooks with no host-selector guarantee. Consumer utilities in the `utilities` layer now always win over the migrated defaults (this is the WI3 layer contract, not a value change). Since M2-WI19 the playground `[data-slot='dialog-overlay']`/`[data-slot='drawer-overlay']` color overrides live in `@layer skin` (still above the components-layer defaults, so the 0.7/0.6 black values are unchanged for non-utility consumers; a utility class applied to an overlay now wins per the layer contract — no live consumer exists).

`Toaster` boundary is concluded: Sonner's `ToasterProps` has no `container` prop (only `containerAriaLabel`), so its internal portal cannot join the WI6 portal-container contract; the toaster stays sonner-owned and unchanged.

> Host-facing consequence (post-terminal audit C3): **page-scoped tokens never reach toasts.** The sonner portal mounts under `document.body`, outside any `.nop-theme-root`/page scope, and its theme follows `documentElement[data-mode]` only. A page skin that must restyle toasts therefore targets `documentElement`-gated rules with its own values — see the deepseek precedent (`complex-pages/deepseek-replica.css:1224-1229`, bare `[data-mode='dark']`-gated toast rgb rules, registered `normative-approved` branch (b)); that gating depends on the bare `data-mode` attribute and breaks silently if the trigger contract changes.

## Dark Mode Contract (plan 471 / visual-quality V1)

Dark mode is attribute-driven with a **single trigger: the `data-mode` attribute** on `document.documentElement`.

### Trigger

- Tokens: `packages/theme-tokens/src/styles.css` declares values on `:root[data-theme=…][data-mode=…]` blocks (classic/glass × light/dark). The bare `:root` block carries light-value fallbacks for the semantic status colors (`--success/--success-bg/--warning/--warning-bg/--info/--danger/--danger-foreground/--destructive/--destructive-foreground`) plus the secondary-surface family (`--secondary/--secondary-surface/--secondary-surface-hover/--secondary-foreground`, post-terminal audit A3) so bare hosts resolve them; every themed block re-declares those names and wins by specificity. The former `--danger-bg` bare-root fallback was removed (zero consumers, post-terminal audit A2).
- Tailwind `dark:` variants: the preset (`packages/tailwind-preset/src/index.ts`) sets `darkMode: ['selector', '[data-mode="dark"]']`, so `dark:` utilities compile to `:where([data-mode="dark"], [data-mode="dark"] *)` selectors and activate from the same attribute. The former `['class', '.dark']` trigger is retired — no host code ever added the class.
- One attribute (`data-mode='dark'`) therefore flips tokens and `dark:` utilities together. Do not introduce `.dark` classes, `prefers-color-scheme` media blocks without a data-mode gate, or other ad-hoc triggers in package CSS.
- WCAG gates on theme-token values (plan 500 / R2-4): the four themed blocks are regression-locked by `theme-tokens` unit assertions that parse each block's token triplets and compute WCAG ratios — dark secondary pair ≥4.5, white-on-primary ≥4.5, primary vs dark background ≥3, destructive vs card ≥4.5, light destructive/success pairs ≥4.5, and both dark blocks must re-declare `--popover`/`--popover-foreground` (the bare `:root` `--popover: var(--card)` + a host light-value override otherwise leaves overlays light in dark mode). Any future token value change must keep these gates green or re-adjudicate the affected family.
- `color-scheme` follows `data-mode`: the host root keeps `color-scheme: light` for light and re-declares `color-scheme: dark` inside `[data-mode='dark'] .nop-theme-root` — do not re-pin a single value on the root.

### Host integration

1. Import `@nop-chaos/theme-tokens/layers.css` first (before Tailwind, UI, or `@nop-chaos/theme-tokens/styles.css` CSS) to pin the canonical cascade layer order; `@nop-chaos/flux/style.css` already embeds this import. Then import `@nop-chaos/theme-tokens/styles.css` once. When Tailwind compiles the host stylesheet, this import must be inside the Tailwind CSS input so the canonical 39-key `@theme` color mapping is processed (the JS preset no longer owns semantic colors); see “Theme Token Single Source And Extension Contract (M1-WI4)”.
2. Set `document.documentElement.setAttribute('data-theme', …)` and `setAttribute('data-mode', …)` before first render (bare-host fallbacks: unset attributes still resolve light fallbacks for the semantic status colors).
3. Optional: a runtime switcher mutates the two attributes and persists them (playground reference implementation: `apps/playground/src/theme.ts` + `theme-switcher.tsx`, storage key `flux.theme`).

### Package adaptation rules

- Renderer packages add dark visuals either through preset `dark:` utilities or through `[data-mode='dark']` descendant selectors. No other trigger may be hand-written.
- Gated system-preference fallback is the sanctioned pattern for optional dark polish: `@media (prefers-color-scheme: dark)` **plus** a `:root:not([data-mode='light'])` gate so an explicit attribute always wins (reference: `packages/flux-renderers-ai/src/styles.css` notice-bar fallbacks).
- Legacy dual-trigger selectors (`.dark .x, [data-mode='dark'] .x`) still work; the `.dark` half is redundant and may be dropped when the file is next touched for other reasons (watch-only note: `packages/flux-renderers-mobile/src/styles.css`).
- Per-component dark adaptation work is owned by the visual-quality roadmap domain work items (V5–V11b), not by the foundation.

## Host Integration Model

Hosts may integrate at CSS level only.

Typical host strategies:

### Strategy 1: override on document root

```css
:root[data-theme='classic'][data-mode='dark'] {
  --nop-app-text: hsl(var(--foreground));
  --nop-surface: hsl(var(--card));
  --nop-border: hsl(var(--border));
}
```

### Strategy 2: override on local mount container

```css
.host-flow-shell {
  --nop-app-text: hsl(var(--foreground));
  --fd-canvas-bg: hsl(var(--muted));
}
```

### Strategy 3: map host tokens to project tokens

```css
.host-flow-shell {
  --nop-surface: hsl(var(--card));
  --nop-app-text: hsl(var(--foreground));
  --nop-primary: hsl(var(--primary));
}
```

No JavaScript bridge is required for theme propagation in these cases.

## Renderer Ownership Rules

### Runtime and state layers do not own theme

Do not put theme state into:

- `RendererEnv`
- `ScopeRef`
- `ActionScope`
- `PageRuntime`
- `FormRuntime`
- `DesignerCore`

These layers may expose data that indirectly affects visuals, but not host theme identity.

### Renderer layers own class structure

Renderer packages are responsible for:

- stable DOM structure
- stable class namespaces
- reading CSS variables instead of hardcoded colors where visuals are package-owned

For Flow Designer specifically:

- renderer-owned structural chrome includes toolbar shells, overlay hit areas, and shared fallback token hooks
- `config.nodeTypes` / `config.edgeTypes` own author-authored node/edge appearance and visible type metadata when present
- package fallbacks may exist for standalone defaults, but they must stay secondary to config-driven visuals and metadata

They are not responsible for inventing hidden page- or feature-specific layout defaults that the schema/host should control explicitly.

### Schema owns explicit author choices

Schema-driven `className` / `classAliases` remain the owner for author-authored visual/layout choices that should stay explicit at the usage site.

Examples:

- page-specific spacing
- feature-specific stack/grid choices
- one-off layout tuning for a concrete schema subtree

Theme compatibility should not be used as a reason to move these explicit choices into hidden package CSS.

### Theme layer owns defaults and host overrides

Theme roots and token layers are responsible for:

- default token values
- subtree-scoped host overrides
- keeping dialogs, debugger surfaces, Flow Designer surfaces, and generic renderer surfaces inside one coherent token family

This is why theme compatibility stays a CSS-variable contract rather than a runtime state model.

### Playground owns only demo-shell styling

The playground may still define page-shell visuals, but package-owned visuals should not depend on playground-only CSS files.

That means:

- `apps/playground/src/styles.css` may style home page, cards, and documentation-like shells
- reusable renderer visuals must live with the package or in a shared style entry

Current live baseline for in-scope workbench packages:

- `apps/playground/src/styles.css` consumes the public `@nop-chaos/ui/base.css` entry instead of importing `packages/ui/src/*` directly
- `@nop-chaos/word-editor-renderers` ships its default `--nop-*` fallback tokens from `packages/word-editor-renderers/src/styles.css`, so standalone word-editor surfaces do not rely on playground CSS to define `--nop-app-bg`, `--nop-border`, or `--nop-playground-stage-bg`
- `@nop-chaos/ui` `Toaster` now maps Sonner `--normal-*` variables through valid theme color functions instead of handing Sonner bare HSL fragment tokens, so toast chrome stays compatible with public `--popover*` and `--border` token publication
- `@nop-chaos/flow-designer-renderers` publishes the `--fd-*` token family on the `.nop-designer` scope (plan 475 Phase 3 — see the `.fd-theme-root` section above for the full contract): mode-dependent tokens re-declare under `[data-mode='dark']`, node accent identity colors ride `--fd-node-accent-*` instead of hardcoded `nodeType.id -> hex` tables, and consumption sites keep `var(--fd-x, fallback)` reads so bare-host mounts still resolve
- `@nop-chaos/flux-code-editor` default chrome now derives from shared semantic theme tokens rather than light-only package-local rgba/hex defaults, so the editor follows host theme variables even when `editorTheme` stays on its default path
- `@nop-chaos/nop-debugger` runtime CSS no longer writes debugger defaults onto `.nop-theme-root`; debugger and launcher surfaces read `var(--nop-debugger-*, fallback)` locally, and internal `.ndbg-*` selectors stay anchored under debugger-owned roots
- shared sidebar defaults publish raw HSL fragments in `@nop-chaos/theme-tokens`; the canonical 39-key `@theme static inline` mapping in `packages/theme-tokens/src/styles.css` maps sidebar utilities and `--color-sidebar*` variables through `hsl(var(--sidebar...))` so default-theme roots stay valid without host-only theme attributes. `@nop-chaos/tailwind-preset` no longer carries semantic color mappings (only surface/boxShadow/borderRadius/font/animation extensions plus additive merge)
- `report-field-panel` package-owned styling now lives in `packages/report-designer-renderers/src/report-field-panel.css` via stable `data-slot="report-field-panel-*"` markers instead of playground-only `.field-*` classes

## Migration Rules

### 1. Migrate hardcoded visuals to variables without changing output

When converting a color or shadow:

- first create a token whose default value matches the existing literal
- then replace the literal with the token reference
- do not change the actual visual unless the task explicitly asks for a redesign

### 2. Prefer class-based CSS over inline style for reusable surfaces

Inline styles are allowed for:

- geometry derived from runtime data, such as x/y positioning
- pixel values coming from current graph state

Inline styles should not be used for:

- stable colors
- borders
- shadows
- typography tokens
- button chrome

### 2a. Host contract: inline style outranks every stylesheet rule

A renderer inline style beats every stylesheet declaration at any layer, any
specificity — the only stylesheet mechanism that wins is `!important`, which
this repo bans. Treat every renderer inline write as a **host override
dead-end**: no page-skin or host CSS can restate that property (post-terminal
audit C1; this exact mechanism produced the 4 replication inline-winner
`!important` rows, all since retired).

- Schema authors: a semantic prop that resolves to an inline style (numeric
  `gap` → inline `gap: Npx` via `resolve-gap.ts`) cannot be overridden by
  `className` — change the prop, not the CSS.
- Renderers: stable chrome must be written as a token-consumption inline
  (`var(--nop-<panel>-<prop>, <default>)`), never a literal. Sanctioned
  existing surfaces:

  | Renderer write                             | Overridable variable              | Default     |
  | ------------------------------------------ | --------------------------------- | ----------- |
  | `nop-floating-panel` `bottom`              | `--nop-floating-panel-bottom`     | `0px`       |
  | `nop-floating-panel` top radii             | `--nop-floating-panel-radius`     | `16px`      |
  | `nop-floating-panel` background/foreground | `--nop-floating-panel-bg` / `-fg` | card tokens |

  Runtime/behavioral geometry stays inline by design (position/left/right/
  height, drag `touchAction`, chart heights, designer accent colors).

- Anything outside these categories that is written inline and needs host
  theming is a defect: tokenize it like audit C1 did for the floating panel.

### 3. Keep host override points stable

Once a token or class becomes a documented host hook, avoid renaming it casually.

### 4. Dialog and debugger surfaces must stay inside the same token model

Dialogs and debugger UI are not special cases.

They should use the same `--nop-*` token family so host theming stays coherent across:

- main renderer tree
- shared dialogs
- floating debugger UI

## First Migration Slice

> Superseded (post-terminal audit C5): the `.fd-theme-root` step below never
> shipped as written — the live designer contract is the plan-475 model where
> `.nop-designer` owns `--fd-*` publication (see "Designer Token Family"
> above). The paragraph is kept as the historical slice record.

The first migration slice uses `.nop-theme-root` as the root and keeps visuals unchanged.

Scope (historical):

- add `.nop-theme-root` at the playground app root (already done)
- Dialog host and debugger already inherit `.nop-theme-root` from app root
- designer token publication landed as `.nop-designer` owning `--fd-*` (plan-475), not `.fd-theme-root`
- introduce token defaults that reproduce current colors exactly
- move Flow Designer package-owned reusable visuals into package CSS
- leave geometry-oriented inline positioning in place where runtime data is required

## Expected Result

After this migration:

- standalone Flow Designer still looks the same
- hosts can override subtree visuals through CSS only
- Flow Designer package surfaces are no longer blocked by hardcoded reusable colors
- debugger and dialogs follow the same theme root model as the rest of the renderer tree

## Related Docs

- `docs/architecture/styling-system.md` - Semantic props vs Tailwind, style presets
- `docs/architecture/renderer-markers-and-selectors.md` - Stable DOM/class marker protocol

## Follow-up Work

- continue reducing package-level inline visual styles in playground-only demo shells when they do not belong in package-owned CSS
- extend package-owned CSS for more generic Flux renderer surfaces if they need stronger host-level consistency
- add a host integration example showing token mapping from an external shell into `.nop-theme-root`
