# Styling System Design

## Purpose

This document defines how the low-code framework handles styling in a TailwindCSS-first environment, including:

- Relationship between semantic props and Tailwind classes
- When to use semantic props vs raw className
- `classAliases` mechanism for reusable class definitions
- shadcn/ui component library integration
- `variant` / `intent` / `level` naming boundaries

This is the umbrella styling architecture document.

- Use this file for renderer styling contracts, semantic props, class aliasing, spacing rules, and shadcn/ui integration.
- Use `docs/architecture/variant-vocabulary.md` for the focused naming contract around `variant`, `intent`, `level`, `primary`, `danger`, `destructive`, `success`, and `warning`.
- Use `docs/architecture/renderer-markers-and-selectors.md` for the focused DOM marker protocol: which root `nop-*` markers stay, when `data-slot` replaces renderer-internal regions, and when state must move to `data-*` / `aria-*`.
- If the two ever appear to disagree, this file defines the higher-level styling architecture and `renderer-markers-and-selectors.md` must be aligned to it.

## UI Component Library: shadcn/ui

### Why shadcn/ui

The framework uses shadcn/ui components (from `@nop-chaos/ui`) as the UI component layer for these reasons:

1. **Separation of Concerns**
   - **UI Interaction Layer** (shadcn/ui): hover, focus, keyboard navigation, accessibility, animations
   - **Business Logic Layer** (flux-runtime): action dispatch, form state, validation, data binding
   - **Schema Layer** (flux-core): JSON-driven configuration, semantic props

2. **No Lock-in**: shadcn/ui is "copy-paste" components, not a black-box library. We own the code and can modify it.

3. **TailwindCSS Native**: Built on Tailwind classes, matches our styling system perfectly.

4. **Accessibility Built-in**: radix-ui primitives provide ARIA support, keyboard navigation, focus management out of the box.

5. **Variant System**: `class-variance-authority` (cva) provides clean component-local variant/size APIs that map naturally to schema props. `variant` is not a global enum; see `docs/architecture/variant-vocabulary.md` for when to use `variant`, `intent`, or `level`.

For the detailed DOM marker contract around `role`, `data-slot`, root `nop-*` markers, and state attributes, see `docs/architecture/renderer-markers-and-selectors.md`.

### Architecture Integration

```
┌─────────────────────────────────────────────────────────────┐
│                     JSON Schema                              │
│  { type: "button", variant: "default", label: "Submit" }    │
└─────────────────────────┬───────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────────────┐
│                     flux-compiler                            │
│  - Compile schema → props/meta/regions/events               │
└─────────────────────────┬───────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────────────┐
│                  flux-runtime (stateless)                    │
│  - Instantiate compiled schema                               │
│  - Resolve expressions                                       │
│  - Provide runtime values to renderers                       │
└─────────────────────────┬───────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────────────┐
│                   flux-react (renderers)                     │
│  - ButtonRenderer receives: { variant, size, disabled, ... }│
│  - Pass props to @nop-chaos/ui Button                        │
└─────────────────────────┬───────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────────────┐
│                   @nop-chaos/ui (shadcn)                     │
│  - Button handles: hover, focus, disabled styles             │
│  - radix-ui provides: keyboard nav, ARIA                     │
│  - cva generates: Tailwind classes for variants              │
└─────────────────────────────────────────────────────────────┘
```

### What shadcn/ui Handles

| Concern             | Owner     | Example                                       |
| ------------------- | --------- | --------------------------------------------- |
| Hover/focus styles  | shadcn/ui | `hover:bg-primary/90`, `focus-visible:ring-2` |
| Keyboard navigation | radix-ui  | Tab, Enter, Escape handling                   |
| Accessibility       | radix-ui  | ARIA attributes, roles                        |
| Animation           | Tailwind  | `transition-colors`, `animate-in`             |
| Variant styles      | cva       | `variant="destructive"` → red background      |
| Size styles         | cva       | `size="sm"` → smaller padding                 |

### What flux-runtime Handles

| Concern        | Owner          | Example                             |
| -------------- | -------------- | ----------------------------------- |
| Disabled state | schema/runtime | `disabled: "${$form.submitting}"`   |
| Visibility     | schema/runtime | `visible: "${hasPermission}"`       |
| Click action   | schema/runtime | `onClick: { action: "submitForm" }` |
| Label text     | schema/runtime | `label: "${i18n.submit}"`           |
| Form binding   | schema/runtime | `name: "email"` with validation     |

### Component Props Mapping

Renderer maps schema props to shadcn/ui component props:

```typescript
// flux-renderers-basic/src/button.tsx
function ButtonRenderer(props: RendererComponentProps<ButtonSchema>) {
  return (
    <Button
      variant={props.props.variant}      // schema → component
      size={props.props.size}            // schema → component
      disabled={props.meta.disabled}     // runtime → component
      onClick={props.events.onClick}     // action → handler
    >
      {props.props.label}
    </Button>
  );
}
```

### Dependency Profile

Core dependencies (shared across most components):

- `radix-ui` - UI primitives (Dialog, Select, Tabs, etc.)
- `class-variance-authority` - Variant/size class generation
- `clsx` + `tailwind-merge` - Tailwind class merging via `cn()`
- `lucide-react` - Icon library

Excluded dependencies (not needed for basic rendering):

- `react-hook-form` - Form validation (flux has its own)
- `zod` - Schema validation (flux has its own)
- `recharts` - Charts (separate concern)
- `cmdk` - Command palette (separate concern)
- `date-fns` - Date utilities (separate concern)

### Included Components

The authoritative list is `packages/ui/src/index.ts`. Current core components:

- Button, Checkbox, Switch, RadioGroup
- Dialog, Sheet, Drawer
- Select, NativeSelect, Input, InputGroup, Textarea, Label
- Tabs, DropdownMenu, Popover, Tooltip
- Table, Card, Badge, Avatar
- ScrollArea, Separator, Progress
- Alert, AlertDialog, Skeleton, Spinner
- Accordion, Breadcrumb, Calendar, Carousel, Collapsible
- Command, Combobox, ContextMenu, HoverCard
- InputOTP, Kbd, Menubar, NavigationMenu, Pagination
- RadioGroup, Resizable, Sidebar, Slider
- Toggle, ToggleGroup
- Field, ButtonGroup, Empty, Item, JsonViewer
- Toaster + toast (from sonner)
- Toolbar components (UndoRedoControls, ClipboardControls, etc.)
- ColorPicker, Rating, Direction, DirtyCloseGuard, ScrollMask
- `@nop-chaos/ui/chart` subpath (recharts isolated from the main barrel)

### Shared Token Ownership Baseline

- Repo-level shared UI token defaults belong to `@nop-chaos/theme-tokens`, not to `apps/playground` or other host-private stylesheets.
- When `@nop-chaos/ui` components consume stable utility families exposed through `@nop-chaos/tailwind-preset`, the backing CSS variables must exist in the public `theme-tokens` stylesheet on the supported path.
- Current explicit baseline: shared sidebar utilities such as `bg-sidebar`, `text-sidebar-foreground`, and sidebar border/ring mappings depend on `--sidebar*` defaults provided by `packages/theme-tokens/src/styles.css`.
- Current explicit baseline: `--sidebar*` defaults are published as raw HSL fragments (`var(--card)`, `var(--foreground)`, `var(--border)`, etc.), and the canonical 39-key `@theme` color mapping in `packages/theme-tokens/src/styles.css` wraps them with `hsl(var(...))` when emitting public color utilities. `@nop-chaos/tailwind-preset` no longer owns semantic color or sidebar mappings; it keeps only backgroundColor surfaces, boxShadow, borderRadius formulas, fontFamily, animation, keyframes, darkMode and plugins.
- Playground or host apps may override these variables for product-specific theming, but those overrides are not the owner of the default cross-package contract.

### Theme Token Ownership And Extension Contract (M1-WI4)

- Single source: shared token values plus the canonical 39-key `@theme` semantic color mapping live only in `packages/theme-tokens/src/styles.css`; radius/geometry tokens are owned there too, while Tailwind radius utilities come from the preset's `calc(var(--radius) ± …)` formulas. The preset no longer owns `colors`/`sidebar` mappings and exports `RESERVED_SEMANTIC_COLOR_KEYS` to reject extensions that try to replace them.
- Color format: HSL-channel tokens are consumed only as `hsl(var(--token))`; full-color surface/overlay tokens are consumed as `var(--token)` and must not be wrapped in `hsl()` again. Host and page skin extensions use `--host-*` / page-prefixed names inside their own scope, never new global shared-token roots.
- Extension merge: `createNopTailwindPreset(extension)` deep-adds new namespaces only (base-leaf or reserved-key conflicts throw a path-bearing error, no input mutation).
- Host Tailwind pipeline: import `@nop-chaos/theme-tokens/styles.css` in the Tailwind input; full contract, legacy WI15 debt and handoff are in [theme-compatibility.md](theme-compatibility.md#theme-token-single-source-and-extension-contract-m1-wi4) and the [WI4 audit snapshot](../audits/style-system-refactor/wi4-theme-token-contract.md).

### How to add a new shadcn/ui component

1. Copy the shadcn/ui component source into `packages/ui/src/components/ui/<name>.tsx`.
2. Ensure imports use `@/lib/utils` → `../../lib/utils` (relative path within the package).
3. Add `export * from './components/ui/<name>';` to `packages/ui/src/index.ts`.
4. If the component needs a new dependency (e.g. a radix primitive), add it to `packages/ui/package.json`.
5. Verify with `pnpm --filter @nop-chaos/ui typecheck && pnpm --filter @nop-chaos/ui build`.

## Design Principles

## Architecture Guardrails (Bug-Derived)

These constraints prevent silent styling regressions in monorepo and renderer integration flows:

- Tailwind class generation must be treated as a runtime dependency, not an assumption. In monorepo apps, `@source` coverage and path correctness are required.
- `@source` and `@config` paths must be validated relative to the CSS file location, especially after directory moves.
- Semantic marker classes (for testing and host integration) are architecture contracts and should not be removed during visual refactors.
- **STY2 (LOCK)**: Flux utility classNames（如 `text-destructive`）经 Tailwind v4 生成，**仅默认 stylesheet bundle 即生效，不需要独立 helper.css 或 `.amis-scope` scope-prefix**。Tailwind v4 经 `apps/playground/src/styles.css` 的 `@source "../../../packages"` 扫描全 packages 源，配合 `@nop-chaos/theme-tokens/styles.css` 的 canonical 39-key `@theme` 颜色映射（如 `--color-destructive: hsl(var(--destructive))`）生成；Flux 全仓**不引入平行 helper.css，也无 `.amis-scope` 选择器**。重新引入 helper.css 或 scope-prefix 属于回归（对应 doc-14 §I NOT-ADOPTED #1807/#5553/#5502；见 `docs/bugs/14-tailwind-v4-monorepo-content-scan-canvas-invisible-fix.md`）。该保证由 repo-structure guard 锁定：`packages/ui/src/__tests__/styling-no-helper-css.test.ts`。

Use `docs/references/architecture-guardrails-from-bugs.md` for practical diagnostics and regression checks.

### 1. TailwindCSS as the Foundation

All styling ultimately resolves to TailwindCSS classes. The framework does not introduce a parallel styling system.

```
Schema → (semantic props OR className OR classAliases) → Tailwind classes → DOM
```

### 2. Three Authoring Modes

| Mode           | User Type                | Example                                       |
| -------------- | ------------------------ | --------------------------------------------- |
| Semantic Props | Visual editor users      | `direction: "row", gap: "md"`                 |
| Raw className  | Developers               | `className: "flex flex-row gap-4"`            |
| classAliases   | Both (reusable patterns) | `className: "card"` → expands to full classes |

All modes can coexist. Semantic props and classAliases both convert to Tailwind classes internally.

### 3. Semantic Props as Sugar

Semantic props are "syntax sugar" that:

- Improve readability in JSON schema
- Enable visual editor UI (dropdowns, sliders)
- Provide type-safe, validated input
- Convert to Tailwind classes at render time

Example transformation:

```json
{
  "type": "container",
  "direction": "row",
  "gap": "md",
  "align": "center"
}
```

Internally converts to:

```json
{
  "type": "container",
  "className": "flex flex-row gap-4 items-center justify-center"
}
```

## classAliases Mechanism

### Purpose

Long Tailwind class strings are:

- Hard to read in schema
- Hard to maintain (change requires updating multiple places)
- Not semantic (what does `bg-white rounded-lg shadow-md p-4` mean?)

### Why `classAliases` (not `styles` or `stylePresets`)

| Name           | Problem                                               |
| -------------- | ----------------------------------------------------- |
| `styles`       | Misleading - suggests inline styles `{color: red}`    |
| `stylePresets` | Too long                                              |
| `classNames`   | Confusing - looks like an array of class names        |
| `classAliases` | Accurate - expresses "short name → long name" mapping |

The name `classAliases` clearly expresses:

1. It's about CSS **classes** (not styles)
2. It's an **alias** mechanism (short name expands to full definition)

### Schema Definition

```typescript
interface BaseSchema {
  type: string;
  classAliases?: Record<string, string>; // Alias name → Tailwind classes
  className?: string; // Applied to the renderer component (control)
  frameClassName?: string; // Applied to the FieldFrame wrapper (.nop-field)
  // ...
}
```

### Usage Example

```json
{
  "type": "page",
  "classAliases": {
    "card": "bg-white rounded-lg shadow-md p-4 border border-gray-200",
    "card-hover": "hover:shadow-lg hover:border-blue-300",
    "heading": "text-2xl font-bold text-gray-900",
    "text-muted": "text-sm text-gray-500",
    "btn": "px-4 py-2 rounded font-medium transition-colors",
    "btn-primary": "btn bg-blue-500 text-white hover:bg-blue-600",
    "btn-danger": "btn bg-red-500 text-white hover:bg-red-600"
  },
  "body": [
    {
      "type": "container",
      "className": "card card-hover",
      "body": [
        { "type": "text", "text": "Title", "className": "heading" },
        { "type": "text", "text": "Description", "className": "text-muted" },
        { "type": "button", "label": "Submit", "className": "btn-primary" }
      ]
    }
  ]
}
```

### Nested Alias Expansion

Aliases can reference other aliases:

```json
{
  "classAliases": {
    "btn": "px-4 py-2 rounded font-medium",
    "btn-primary": "btn bg-blue-500 text-white",
    "btn-lg": "btn text-lg px-6 py-3"
  }
}
```

`btn-primary` expands to: `px-4 py-2 rounded font-medium bg-blue-500 text-white`

### Resolution Algorithm

```typescript
function resolveClassAliases(
  className: string | undefined,
  aliases: Record<string, string> | undefined,
  visited: Set<string> = new Set(),
): string {
  if (!className || !aliases) return className ?? '';

  return className
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((token) => {
      // Prevent circular references
      if (visited.has(token)) {
        return [token];
      }

      // Not an alias, keep as-is
      if (!aliases[token]) {
        return [token];
      }

      // Expand alias recursively
      visited.add(token);
      const expanded = resolveClassAliases(aliases[token], aliases, visited);
      visited.delete(token);

      return expanded.split(/\s+/).filter(Boolean);
    })
    .join(' ');
}
```

### Scope Inheritance

`classAliases` defined at page level are available to all children:

```
page (classAliases: {card, btn})
  └── container (className: "card")  ✓ resolves
       └── button (className: "btn") ✓ resolves
```

Child components can add their own aliases that extend parent aliases:

```json
{
  "type": "page",
  "classAliases": { "btn": "px-4 py-2 rounded" },
  "body": [
    {
      "type": "form",
      "classAliases": { "btn": "px-4 py-2 rounded font-bold" },
      "body": [{ "type": "button", "className": "btn" }]
    }
  ]
}
```

Child aliases override parent aliases with the same name.

### Implementation Location

| Package      | Responsibility                                                                                                                                                                                        |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `flux-core`  | `resolveClassAliases` and `mergeClassAliases` utility functions                                                                                                                                       |
| `flux-react` | `NodeRenderer` derives the merged alias map from parent context + node-local `classAliases`, publishes that map through `ClassAliasesContext`, and resolves concrete `className` values during render |

## Renderer Styling Contract

### Renderer Categories

Not all renderers follow the same styling rules. Renderers fall into two categories:

**Layout renderers** (container, flex, page, panel, grid, etc.) are transparent structural wrappers. They emit marker classes plus explicit schema-authored semantic overrides and otherwise defer shipped defaults to schema classes or package CSS baselines. The host/schema author controls gap, direction, padding, and spacing, while package CSS may still provide theme-tunable baseline flow/gap defaults through root markers and slot selectors.

**Widget renderers** (condition-builder, tag-list, key-value, array-editor, table, tree, code-editor, etc.) are complete, ready-to-use UI controls built on shadcn/ui. They ship with full internal styling — layout, spacing, typography — as part of their visual design. Schema-level `className` is for consumer customization overrides, not the primary styling mechanism.

### Core Principle (Layout Renderers): Identity Only, No Implicit Layout

Layout renderers must follow a strict separation:

| Layer                                 | Owns                                                                                                                                   | Does NOT own                                                                    |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| **Renderer (code)**                   | Structural marker class (`nop-container`, `nop-flex`), ARIA attributes, DOM structure, explicit semantic overrides requested by schema | implicit gap, direction, padding, margin, width, height not requested by schema |
| **Schema (classAliases + className)** | Author-controlled visual and layout choices that should stay explicit at usage sites                                                   | Hidden default layout injected by renderer code                                 |
| **Component/UI layer**                | Component chrome, variant/size styling, stable class structure                                                                         | Page- or feature-specific layout decisions that only the schema/host can know   |
| **Global CSS / theme layer**          | Interaction pseudo-states (`[data-selected]`, `:hover`), design tokens (`--foreground`, `--primary`), host overrides                   | Replacing schema-authored explicit layout choices with hidden defaults          |

**Why**: A container used inside a card needs `gap-1` (4px), the same container in a form needs `gap-4` (16px), and in a list item it needs `gap-0`. The renderer cannot predict the correct value. When a renderer hardcodes `gap-4`, schema authors cannot see this hidden style and cannot override it without knowing it exists.

### Interaction on Layout Renderers

`onClick` is a supported schema event on `flex`/`container` (flux-renderers-basic). It is an **interaction** capability, orthogonal to the styling contract: the renderer attaches the handler to the root marker element (`nop-flex`/`nop-container`) and dispatches via `props.events.onClick`; it adds no implicit styles (no cursor/pointer classes are injected — hover affordance stays the schema/global-CSS layer's job, e.g. `nop-haptic` or host CSS).

### Widget Renderer Styling

Widget renderers are self-styled UI controls. Their internal components use Tailwind classes directly (flex, gap, padding, grid, etc.) because the visual design is intentional and complete out-of-the-box. Widget renderers still follow these rules:

- Emit a root marker class (`nop-table`, `nop-condition-builder`, etc.) for CSS targeting and host integration.
- Use `data-slot` for internal regions.
- Use `data-*` / `aria-*` for state, not BEM-style modifier classes.
- Respect schema `className` and `classAliases` for consumer overrides.

### Rule: No Hardcoded Layout Styles in Renderer Code

Renderer components emit marker classes and schema-derived classes only. Default spacing comes from theme CSS in `@layer base` (`flux-react/default-spacing.css`), not from renderer component code, including container flex-child cases where semantic props change layout structure but the default gap baseline still remains CSS-owned. This ensures defaults are theme-tunable and always overridable by Tailwind utilities.

```
// Good: renderer is a transparent wrapper (default spacing comes from CSS)
<div className={classNames('nop-container', props.meta.className)}>
  {children}
</div>

// Bad: renderer injects invisible hardcoded layout
<div className={classNames('nop-container grid gap-4', props.meta.className)}>
  {children}
</div>
```

The default spacing rules in `@layer base` apply `display: flex`, `flex-direction`, `gap`, and `padding` to layout renderer slots (page-body, form-body, fieldset-body, container-body, tabs-content, field-frame). For containers, the baseline targets the `container-body` wrapper on the header/footer and semantic flex-child paths, and the container root itself via the `data-container-bare` marker on the no-wrapper (bare) path; renderer code only contributes explicit direction, wrap, alignment, and gap overrides requested by schema props. These defaults remain overridable because Tailwind utilities live in `@layer utilities` which takes precedence over `@layer base`.

### Mobile Infrastructure Helper Classes

`@nop-chaos/ui` ships three groups of mobile-focused helper classes via `packages/ui/src/styles/mobile.css` (loaded by `index.css`). Contract source: `docs/architecture/mobile-responsive-baseline.md` §2 / §10.

| Class                                                                                                           | Purpose                                                                                         | Notes                                                                                                                                                                                                                                                                                |
| --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `nop-safe-top` / `nop-safe-bottom` / `nop-safe-left` / `nop-safe-right`                                         | Safe-area padding via `env(safe-area-inset-*)`                                                  | Apply to fixed bars, page header/footer, BottomSheet containers, full-screen dialog content. Degrades to 0 on non-notch devices.                                                                                                                                                     |
| `nop-hairline` (base) + `nop-hairline-top` / `nop-hairline-right` / `nop-hairline-bottom` / `nop-hairline-left` | 0.5px hairline borders via `::after` + `transform: scale(0.5)`                                  | Use the base class for `position: relative` context, pair with one direction modifier to draw the edge（单横线命名，不用 `--modifier` 形态，与 Marker Class Naming 规则一致）. Color via `--nop-hairline-color` (defaults to `hsl(var(--border))`). Adapts scale to 0.333 on 3x DPI. |
| `nop-haptic`                                                                                                    | Press feedback (`:active { opacity: 0.7 }`, `cursor: pointer`, `transition: opacity 0.1s ease`) | Enabled by default on `Button`; enabled on `Card` only when `onClick` is provided. Disabled state naturally does not trigger `:active`.                                                                                                                                              |

These classes are part of the public `@nop-chaos/ui` styling surface; dist consumers inherit them via `@nop-chaos/ui/styles.css`.

### Per-Slot ClassName Props

Layout containers support per-slot `className` props for controlling inner slot styling (grid layout, flex direction on body, etc.):

- `className` on schema targets the renderer component's root element (the control itself)
- `frameClassName` on schema targets the FieldFrame wrapper element (the `.nop-field` label/fieldset)
- `bodyClassName`, `headerClassName`, `footerClassName`, `toolbarClassName`, `actionsClassName`, `titleClassName`, `contentClassName` target the corresponding `data-slot` wrapper

See `docs/architecture/container-spacing-design.md` → "Per-Slot ClassName Override" for the complete prop-to-slot mapping table.

### Marker Class Naming

Renderer marker classes use the `nop-` prefix for root-level semantic markers only:

| Renderer  | Marker class           | Purpose                               |
| --------- | ---------------------- | ------------------------------------- |
| Container | `nop-container`        | Enables CSS targeting for state rules |
| Flex      | `nop-flex`             | Flex wrapper marker                   |
| Text      | (none)                 | Inline element, no wrapper needed     |
| Button    | (handled by shadcn/ui) | `data-slot="button"` via shadcn       |

Renderer component code must NOT hardcode implicit visual styles onto marker classes. Marker classes still exist primarily for CSS selectors, debugging, host integration, and test anchoring. Themeable shipped defaults such as gap, padding, flex-direction, and field chrome spacing may be provided by package-owned `@layer base` CSS using root markers together with slot selectors, as in `flux-react/default-spacing.css`.

This includes `FieldFrame`: `nop-field` is a semantic field marker. Label/control/error spacing comes from `@layer base` CSS rules using `--space-*` theme tokens, not from renderer component code.

Flow-designer follows the same ownership rule: node and edge visual choices belong to `config.nodeTypes[].appearance`, `config.edgeTypes[].appearance`, schema `className`, and `classAliases`. Renderer code may keep structural chrome and narrow fallback defaults, but those fallbacks must remain secondary to config-defined visuals and metadata.

Rules:

- Keep root semantic markers such as `nop-container`, `nop-page`, `nop-table`, `nop-field`.
- Do not introduce new BEM-style internal region classes such as `nop-page__header` or `nop-table__pagination`.
- Express internal renderer regions with `data-slot`.
- Express renderer state with `data-*` or `aria-*`, not with `--modifier` classes.

This rule is about semantic boundary clarity, not raw DOM performance. Replacing a class with a `data-*` attribute is not treated as a hot-path optimization by itself.

### Exception: Semantic Props Are Explicit

When a schema author writes `"direction": "column"`, `"direction": "row"`, `"gap": "md"`, or alignment props, these are **explicit** declarations visible in the schema. The renderer may convert these to Tailwind classes because the author chose them. The rule only forbids **implicit** styles the author did not request. This applies to layout renderers; widget renderers already include styling as part of their design.

### Layout Renderer 选型决策

Container、Flex、Grid 是三种不同层次的布局渲染器，选择取决于需要的结构复杂度：

| 场景                                                      | 推荐                       | 理由                                                     |
| --------------------------------------------------------- | -------------------------- | -------------------------------------------------------- |
| 需要 header/body/footer 三段式壳层                        | `container`                | 支持 regions                                             |
| 需要纯 flex 布局（justify/alignContent/baseline/reverse） | `flex`                     | 原生 prop 直接映射，单层 DOM                             |
| 需要 CSS Grid 布局（colSpan/rowSpan）                     | `grid`                     | 在 `flux-renderers-layout`，columns/colSpan/rowSpan prop |
| 简单 flex 行/列，仅 direction/gap/align，无 header/footer | `container` 或 `flex` 均可 | container 更轻量（但需了解 className 路由）              |

#### Container 的 className 路由（关键差异）

```html
<!-- type: "container" 的 DOM 结构（wrapper 形态：有 header/footer，或使用了 semantic flex props） -->
<div class="nop-container [schema-className]">
  ← className 挂在外层，不控制布局
  <div data-slot="container-body" data-flex class="flex [bodyClassName]">
    ← 内层 flex 容器 ...children...
  </div>
</div>

<!-- bare 形态：无 header/footer 且无 semantic flex props（plan 641 UR-14 免包装） -->
<div class="nop-container [schema-className]" data-container-bare>
  ← children 直挂根下，className 布局类真正作用于内容
</div>
```

- **bare 形态**：无 `container-body` 包装；外层 `className` 的布局类（`flex` 等）直接控制子节点排列；`@layer base` 默认纵向节奏（`flex-col` + `--space-form-item-gap` gap）经 `data-container-bare` 标记落在根上，作者工具类按层序覆盖
- **wrapper 形态**（有 header/footer，或使用 semantic props）：**`className`** → 外层 `nop-container`，不影响子节点排列；**`bodyClassName`** → 内层 `data-slot="container-body"`，实际控制子节点布局；**semantic props**（`direction`/`wrap`/`gap`/`align`）→ 同样作用于内层 body div

因此：

- bare container 想加 flex → 直接写外层 `className: "flex flex-row gap-4"`（免包装后作用于内容）
- wrapper 形态的 container 想加 flex → 用 semantic prop（`direction`/`wrap`/`gap`）或 `bodyClassName: "flex flex-row gap-4"`；仅写 `className: "flex flex-row"` 时布局类挂外层不达内容（此时内容仍有 `container-body` 包装）
- 需要自适应换行 → `wrap: true`（flex 和 container 均支持）

## Spacing Conventions

### Context-Based Spacing Guide

Following shadcn/ui's approach: spacing is context-specific, always explicit at the usage site, but guided by these conventions:

| Context                                                    | Typical gap | Tailwind                      | Notes                                                                                                                                                                   |
| ---------------------------------------------------------- | ----------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Card internal sections                                     | 16px        | `gap-4`                       | Header / body / footer separation                                                                                                                                       |
| Icon + adjacent text                                       | 12px        | `gap-3`                       | Horizontal header layouts                                                                                                                                               |
| Title + subtitle                                           | 4px         | `mt-1` or `gap-1`             | Tight text pairing                                                                                                                                                      |
| Form fields (between)                                      | 16px        | `gap-4`                       | Vertical form spacing                                                                                                                                                   |
| Label + input (within field)                               | 8px         | `gap-2`                       | Input group internal                                                                                                                                                    |
| Badge / chip spacing                                       | 8px         | `gap-2`                       | Horizontal tag groups                                                                                                                                                   |
| Footer items (between)                                     | 8px         | `gap-2`                       | Left/right footer split                                                                                                                                                 |
| Host-surface functional blocks (pagination / summary bars) | 12px        | `mt-[var(--space-block-gap)]` | Vertical rhythm between toolbar ↔ content ↔ pagination/footer slots; one token (`--space-block-gap: 12px` in `theme-tokens`), three pagination bars share it (plan 490) |

These values are **conventions, not enforced defaults**. Every usage site declares its spacing explicitly via classAliases or semantic props.

### Recommended classAlias Patterns

For schema authors, these alias patterns provide consistent, self-documenting spacing:

```json
{
  "classAliases": {
    "stack": "flex flex-col",
    "stack-xs": "flex flex-col gap-1",
    "stack-sm": "flex flex-col gap-2",
    "stack-md": "flex flex-col gap-4",
    "stack-lg": "flex flex-col gap-6",

    "hstack": "flex flex-row items-center",
    "hstack-xs": "flex flex-row items-center gap-1",
    "hstack-sm": "flex flex-row items-center gap-2",
    "hstack-md": "flex flex-row items-center gap-3",
    "hstack-lg": "flex flex-row items-center gap-4"
  }
}
```

These utility classes are currently imported by the playground from `apps/playground/src/styles-theme-utilities.css` and available globally there. Schema authors can use them directly in `className` without defining their own `classAliases`.

Usage in schema:

```json
{
  "type": "container",
  "className": "stack-xs",
  "body": [
    { "type": "text", "body": "Title", "className": "font-semibold" },
    { "type": "text", "body": "Description", "className": "text-muted-foreground" }
  ]
}
```

### Why Not a Global Default Gap?

A global default gap would reduce boilerplate but creates the exact problem we are solving: invisible styles that surprise schema authors. Consider:

- Title+subtitle in a card: needs 4px gap
- Same title+subtitle in a sidebar: needs 2px gap
- Same title+subtitle in a table cell: needs 0px gap

No single default is correct for all contexts. The `stack-*` alias convention reduces boilerplate while keeping the intent visible.

## Overlay Size Ladder And Anatomy（plan 490）

All four overlay components — `Dialog`, `Sheet`, `Drawer`, `AlertDialog` — share ONE size vocabulary: the `--overlay-size-*` ladder defined in `packages/theme-tokens/src/styles.css` (`:root`). `size` is the only legal width entry; ad-hoc Tailwind width classes on overlay content elements are gate-blocked by `overlay-adhoc-width` in `scripts/audit/find-ui-consistency-gaps.mjs`.

### Size Ladder

| Tier   | Token                 | Value                            | Default owner                            |
| ------ | --------------------- | -------------------------------- | ---------------------------------------- |
| `xs`   | `--overlay-size-xs`   | `360px`                          | AlertDialog (`size="sm"` prop → xs tier) |
| `sm`   | `--overlay-size-sm`   | `480px`                          | Sheet, Drawer (default)                  |
| `base` | `--overlay-size-base` | `560px`                          | Dialog (`base` / `default`)              |
| `md`   | `--overlay-size-md`   | `720px`                          | —                                        |
| `lg`   | `--overlay-size-lg`   | `960px`                          | —                                        |
| `xl`   | `--overlay-size-xl`   | `min(1280px, calc(100% - 4rem))` | —                                        |

The ladder is strictly monotonic and 8pt-aligned; monotonicity is pinned by `theme-tokens` unit tests. Changing a tier = changing the token value once — every overlay follows.

### Component Contract

- **Dialog**: `size` prop (`xs | sm | base | md | lg | xl | default`); `default` maps to `base`. Width renders inline from `var(--overlay-size-*)`; `max-w-[calc(100%-2rem)]` stays as the narrow-viewport fallback (component-internal, not consumer-tunable).
- **Sheet**: `size` prop (default `sm`). Side sheets keep `w-3/4` below `sm:` as the narrow-viewport fallback; from `sm:` up the tier cap (`sm:max-w-[var(--overlay-size-*)]`) applies. Top/bottom sheets are height-driven and unaffected.
- **Drawer**: `size` prop (default `sm`) — the tier is the drawer's initial width (same `w-3/4` + `sm:` cap mechanics as Sheet). User resize (pointer drag / arrow keys) keeps the existing free-adjustment semantics (160px–90% clamp) and overrides via inline width.
- **AlertDialog**: historical prop names kept (`default | sm`) but remapped onto the ladder — `default` → `sm` tier (480px), `sm` → `xs` tier (360px) — so "sm is narrower" stays intuitive. `data-size` emits the mapped tier (`sm` / `xs`).

Changing tiers via component `className` (`max-w-*`, `w-*`, `sm:max-w-*`, `sm:w-*` literal classes) is a review + gate violation. Pick a `size`; if no tier fits, the fix is a new ladder decision, not a per-call-site override.

### Shared Anatomy

One three-section rhythm shared by all four overlays via `--overlay-anatomy-*` tokens (`:root` in `theme-tokens`):

| Token                                       | Value | Consumed by                                                                           |
| ------------------------------------------- | ----- | ------------------------------------------------------------------------------------- |
| `--overlay-anatomy-body-padding-x`          | 24px  | Dialog body padding-x; Sheet/Drawer/AlertDialog header/body/footer horizontal padding |
| `--overlay-anatomy-footer-gap`              | 8px   | Dialog/AlertDialog/Sheet/Drawer footer gap                                            |
| `--overlay-anatomy-footer-button-min-width` | 72px  | Dialog/AlertDialog footer buttons                                                     |
| `--overlay-anatomy-title-font-size`         | 14px  | Dialog/Sheet/Drawer/AlertDialog titles                                                |
| `--overlay-anatomy-content-border-radius`   | 6px   | Dialog content; AlertDialog content + footer                                          |

Overlay surface colors ride the base semantic tokens (`--popover`/`--card`); their dark-mode parity is WCAG-gated by the theme-token tests — see `docs/architecture/theme-compatibility.md` (plan 500 / R2-4).

Position-specific tokens (`--dialog-top-offset`, `--dialog-stack-step`) stay dialog-owned; hover floaters (Popover / DropdownMenu / Tooltip) are content-sized by design and deliberately outside the ladder.

## Actions Alignment Contract（plan 499）

Schema-level form actions and surface footer channels share one alignment contract. The form renderer's `[data-slot='form-actions']` container defaults (base layer, `default-spacing.css`):

- **Narrow viewport**（<40rem）: `flex-direction: column-reverse` — the confirm button renders on top (primary position in stacked layout), matching ui `DialogFooter`.
- **sm+（≥40rem, same breakpoint as ui's `sm:`）**: `flex-direction: row; justify-content: flex-end` — confirm rightmost.
- **Button min-width**: `var(--overlay-anatomy-footer-button-min-width)` (72px) on `button` descendants at sm+.

Gap tokens are intentionally split: form-actions keeps `--space-form-actions-gap` (12px); surface footer channels keep `--overlay-anatomy-footer-gap` (8px). `actionsClassName` on the form schema remains the explicit override escape hatch (utilities layer wins over base layer); the `flex justify-end gap-2` defaults previously injected by flux-renderers-data schemas (query-filter/data-schema-validation) are now redundant but harmless.

Drawer footer stacking (full-breakpoint column, no right alignment) is a separate open adjudication (R2-2a D-1 / H5-12) and deliberately outside this contract.

## Dialog / Form Action Button Convention

All dialog and form action buttons follow a fixed ordering rule:

| Position  | Role                | `variant`                 | Examples         |
| --------- | ------------------- | ------------------------- | ---------------- |
| **Left**  | Secondary / dismiss | `outline` / `destructive` | 取消, 关闭, 驳回 |
| **Right** | Primary / confirm   | `primary` / `default`     | 保存, 确定, 通过 |

**Rule**: `actions` array MUST be `[secondary, primary]`. This aligns with Ant Design, shadcn/ui Dialog, and macOS HIG conventions.

**Alignment**: Action buttons are right-aligned by the base-layer form-actions contract (see 「Actions Alignment Contract」 above, plan 499) — no schema-side class is required. `actionsClassName` remains available as an explicit override; the `flex justify-end gap-2` defaults still present in some flux-renderers-data schemas are redundant legacy from before the base-layer contract landed.

**Examples**:

```json
// Dialog form actions — correct order
"actions": [
  { "type": "button", "label": "取消", "variant": "outline", "onClick": { "action": "closeSurface" } },
  { "type": "button", "label": "保存", "variant": "primary", "onClick": { "action": "submitForm" } }
]

// Approval dialog with destructive secondary
"actions": [
  { "type": "button", "label": "驳回", "variant": "destructive", "onClick": { ... } },
  { "type": "button", "label": "通过", "variant": "primary", "onClick": { ... } }
]
```

This convention is enforced by review — there is no runtime validation of button order.

## Current Implementation

### Container Schema

`packages/flux-renderers-basic/src/container.tsx`:

The ContainerRenderer root renders a `<div>` with only a marker class. Shipped default body flow/gap comes from package CSS, while semantic props still map to explicit overrides on the inner body slot:

```typescript
// Container renderer (simplified)
<div className={classNames('nop-container', props.meta.className)}>
  {children}
</div>
```

When semantic props (`direction`, `gap`, `align`, `wrap`) are present, the renderer wraps children in a flex inner div and only adds the classes explicitly requested by those props:

```typescript
{useFlexChild ? (
  <div className={classNames(flexClasses, gapClass)}>
    {children}
  </div>
) : (
  children
)}
```

The outer wrapper (`nop-container`) never injects layout styles. The inner semantic path must also avoid inventing defaults: for example, `direction` classes are emitted only when the schema explicitly sets `direction`, not as an implicit fallback.

### Semantic Prop Mapping

| Prop        | Values                                                                                                                                                                                                 | Tailwind Output                                                 |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| `direction` | `'row'` \| `'column'`                                                                                                                                                                                  | `flex-row` \| `flex-col` only when explicitly present in schema |
| `wrap`      | `boolean`                                                                                                                                                                                              | `flex-wrap`                                                     |
| `align`     | `'start'` \| `'center'` \| `'end'` \| `'stretch'`                                                                                                                                                      | `items-* justify-*`                                             |
| `gap`       | Named tokens: `'none'` \| `'xs'` \| `'sm'` \| `'md'` \| `'lg'` \| `'xl'` → Tailwind gap classes<br>Number values → inline style with px unit<br>Arbitrary CSS string values → inline style passthrough | `gap-*` or `style={{gap: '...'}}`                               |

### Gap Token Mapping

```typescript
// packages/flux-react/src/resolve-gap.ts
export function resolveGap(gap: number | string | undefined): {
  className?: string;
  style?: React.CSSProperties;
} {
  if (gap === undefined) return {};
  if (typeof gap === 'number') return { style: { gap: `${gap}px` } };
  const tokenClass = GAP_TOKENS[gap];
  if (tokenClass) return { className: tokenClass };
  return { style: { gap } };
}
```

## className Merging Rule

When both semantic props and `className` are provided, merge them:

```typescript
const finalClassName = classNames(
  'nop-container',
  flexClasses, // from semantic props (only when props are present)
  props.meta.className, // user-provided className (after alias resolution)
);
```

User-provided `className` takes precedence for conflicts (Tailwind's last-wins behavior).

## Decision Matrix

| Scenario                  | Recommendation                              |
| ------------------------- | ------------------------------------------- |
| Simple layout (flex, gap) | Semantic props (`direction`, `gap`)         |
| Complex custom styling    | Direct `className` with Tailwind            |
| Repeated patterns         | Define in `classAliases`, reference by name |
| Visual editor             | Semantic props only (editor provides UI)    |
| Developer-authored schema | Either mode, prefer semantic for clarity    |

## Component Guidelines

### When to Add Semantic Props

Add semantic props when:

- The prop is commonly used (layout, spacing, alignment)
- Visual editor needs a friendly control (dropdown, slider)
- The prop maps cleanly to Tailwind tokens

Do NOT add semantic props when:

- The styling is one-off or rarely used
- The prop would be too complex to validate
- Raw className is simpler and more flexible

### Example: Good Semantic Props

```typescript
interface ContainerSchema {
  direction?: 'row' | 'column';
  gap?: 'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  align?: 'start' | 'center' | 'end' | 'stretch';
  padding?: 'none' | 'sm' | 'md' | 'lg';
}
```

### Example: Avoid Over-Abstracting

```typescript
// Bad: Too many props, confusing overlap
interface BadSchema {
  direction?: string;
  flexDir?: string;
  flexDirection?: string;
  gapSize?: number;
  spacing?: number;
  spaceBetween?: number;
}
```

## Performance-Critical Domain: Spreadsheet Canvas

The Renderer Styling Contract above governs the typical low-code renderers (buttons, forms, containers) where each component renders independently. The spreadsheet canvas is a fundamentally different rendering domain: it renders **thousands of homogeneous cells** in a single subtree, making Tailwind's per-element class strategy unsuitable.

### Why Tailwind Doesn't Scale Here

A typical visible spreadsheet area renders ~100 rows × 26 columns = **2,600 cells**. Applying Tailwind to each cell causes:

1. **DOM bloat**: ~80 chars of Tailwind classes × 2,600 cells = ~200 KB extra DOM text
2. **Continuous values**: Font sizes (13px), colors(#FF5733), font families(宋体) are continuous values Tailwind cannot express as utility classes
3. **Rule matching cost**: Each cell must match 10+ CSS rules at layout time

### Hybrid CSS Strategy

The spreadsheet canvas uses a three-layer hybrid approach instead:

| Layer                           | When                                                                         | How                                     |
| ------------------------------- | ---------------------------------------------------------------------------- | --------------------------------------- |
| Predefined CSS classes (`ss-*`) | CellStyle properties with finite value sets (bold, alignment, border style)  | Dedicated CSS file: `canvas-styles.css` |
| Inline `style`                  | CellStyle properties with continuous values (font size, font family, colors) | React `style` prop                      |
| `data-*` attributes             | Interaction state (selected, editing, range highlight)                       | CSS attribute selectors                 |

This is a self-contained rendering subtree. The `ss-*` classes stay inside the canvas boundary and do not leak to the outer shell (toolbar, sidebar, dialogs), which continues to use shadcn/ui + Tailwind.

### Architecture Boundary

```
┌─────────────────────────────────────────────────────────────┐
│ Outer shell (toolbar, sidebar, inspector, dialogs)            │
│   shadcn/ui + Tailwind — matches this document                │
├─────────────────────────────────────────────────────────────┤
│ Spreadsheet Canvas (grid, cells, row/col headers, selection)   │
│   Predefined CSS (ss-*) + inline style + data-* — perf-first  │
└─────────────────────────────────────────────────────────────┘
```

### Key Design Points

1. **Baseline class `ss-cell`**: Carries Excel-default styles (Calibri 11pt, 22px height, left-aligned, gray gridlines). Only non-default properties produce additional classes or inline styles.
2. **`ss-*` prefix**: Namespace-isolated from `nop-*` marker classes and Tailwind utilities.
3. **`data-*` for state**: Follows the same pattern as shadcn/ui's `data-state` and flux renderer's `data-field-*`.
4. **Current implementation uses the documented hybrid split**: `spreadsheet-grid.tsx` now routes finite `CellStyle` values through `cell-style-map.ts` into `ss-*` classes while keeping continuous values and geometry in inline style. Package-owned structural classes such as `spreadsheet-grid`, `row-header`, and `col-header` remain acceptable inside this high-volume canvas subtree; they are not the same concern as generic renderer root markers.
5. **Spreadsheet grid table shell is an explicit exception, not a general primitive bypass**: the canvas keeps raw `<table>/<thead>/<tbody>/<tr>/<td>/<th>` semantics for virtualization, sticky geometry, and assistive grid navigation, but interactive controls inside the shell should still use `@nop-chaos/ui` primitives such as `Input` and `Button`.

### Full Design Doc

See `docs/architecture/report-designer/spreadsheet-canvas-css.md` for the complete hybrid CSS design rationale, property classification table, class inventory, and performance optimization strategies.

CSS file: `packages/spreadsheet-renderers/src/canvas-styles.css`

### Copy-Assembled CSS: No `@apply` in Build Output

Packages that copy-assemble `.css` files to `dist/` via `copy-build-assets.mjs` (e.g., `flux-renderers-scheduling`) must not use Tailwind `@apply` directives in those CSS files. The copy step performs no Tailwind/PostCSS processing — `@apply` reaches consumers unresolved, creating invalid CSS in Tailwind v4 builds.

**Rule**: Any `.css` file listed in a `copy-build-assets.mjs` command must contain only standard CSS. Replace `@apply` with its expanded CSS properties before merging:

| `@apply` shorthand                    | Standard CSS equivalent                                               |
| ------------------------------------- | --------------------------------------------------------------------- |
| `@apply flex flex-col h-full min-h-0` | `display: flex; flex-direction: column; height: 100%; min-height: 0;` |
| `@apply bg-green-400`                 | `background-color: #4ade80;`                                          |
| `@apply ring-2 ring-red-500`          | `box-shadow: 0 0 0 2px #ef4444;`                                      |

If a package does need Tailwind-processed CSS, add a PostCSS build step with `tailwindcss` as a devDependency rather than using `copy-build-assets.mjs`. Currently no package does this; `calendar.css`, `kanban.css`, and `gantt.css` in `flux-renderers-scheduling` have all been resolved to standard CSS (audited 2026-07-23 — zero `@apply` across the entire monorepo).

## Style Surface Inventory And Pre-Refactor Baseline (M1-WI1)

- Inventory, coverage matrix and version-pinned baseline manifest: `docs/audits/style-system-refactor/wi1-style-surface-matrix.md` (source commit `c1cde0c8cf07f499bc6bf54ca82487e002190006`; 51 CSS files / 20,240 lines, non-CSS style sources, 33-tag `style-system-baseline` plus the 3 refreshed `airtable-replica-visual` PNGs).
- This is the entry point for the WI2 style-regression ratchet and for every later WI's baseline extension: WI2 counts unlayered CSS / `!important` / arbitrary values / literal colors / duplicated token sources; later WIs must add or cite a baseline tag for their surface family before changing it (gaps and successors are listed per family in matrix §4).
- M1-WI1 establishes the pre-refactor baseline only: no production styles, tokens, cascade layers or component contracts were changed. The `--visual write|compare|none` runbook and the `--timeout 180000` requirement live in `docs/references/e2e-test-diagnostic-guide.md` §Style-system baseline suite (M1-WI1).

## Style Regression Guard And Migration Metrics (M1-WI2)

- Guard, baseline and snapshot: `scripts/check-style-system-ratchet.mjs` + `scripts/baselines/style-system-ratchet-baseline.json`; full definitions, exclusions, hotspot audit and reconciliation are in `docs/audits/style-system-refactor/wi2-style-regression-baseline.md`; contract tests live in `scripts/__tests__/check-style-system-ratchet.test.ts`. Detail is intentionally owned by the audit snapshot rather than duplicated here.
- Commands: `node scripts/check-style-system-ratchet.mjs` (same as `pnpm check:style-system-ratchet`, wired into `pnpm check`), `node scripts/check-style-system-ratchet.mjs --json` for `{metrics, duplicateGlobalTokens}`, and `node scripts/check-style-system-ratchet.mjs --update-baselines [--note <reason>]` to consciously re-register. `--root <dir>` / `--baseline <file>` exist for fixture tests; the default check mode never writes files.
- Metrics (7 keys, fixed order): `unlayeredCssRules`, `unlayeredCssFiles`, `importantDeclarations`, `arbitraryUtilityTokens`, `literalColorTokens`, `duplicateGlobalTokenNames`, `duplicateGlobalTokenExtraDefinitions`. They cover `packages/` + `apps/` only, excluding `node_modules`, `dist`, `.turbo`, `coverage`, `temp`, `test-results`, `.git` and test paths (shared `isTestFile` substring match on `.test.`, `.spec.`, `__tests__`, `test-support` — covers `*.test-support.ts(x)`, `test-support.tsx`, `foo-test-support.ts`); CSS metrics include `packages/flux-test-server/src/theme/tokens.css`, while duplicate-token owner scanning excludes `packages/flux-test-server/**` (independent viewer/console theme).
- Counters are deterministic text/AST heuristics: comments/strings are structurally removed in CSS; JavaScript/TypeScript strings come from the TypeScript parser AST (not bare scanner/regex); JSON uses `JSON.parse`; arbitrary-value utility tokens use bracket/quote-aware whitespace and colon segmentation; literal colors count hex `#[0-9a-fA-F]{3,8}\b` occurrences and balanced `rgb|rgba|hsl|hsla|oklch|oklab|lab|lch|color|hwb(...)` calls whose body does not contain `var(`. The hex regex is a deliberately conservative heuristic (it may match 5/7-digit fragments or `url(#abc)`), not an exact color-semantic parser; do not "fix" it inline in a style WI.
- Ratchet policy (**permanent gate**, M1-WI17): the gate is not migration scaffolding and stays wired into `pnpm check` after the mission closes; it is never removed as "migration done". Any metric above its registered baseline, any new duplicated token name, or any new owner file for an existing duplicated token fails exit 1; values below baseline pass exit 0 and print a tighten hint. `duplicateGlobalTokens` is name → sorted owner-file list and its derived name count / extra-definition count must agree with `metrics`. `schemaVersion: 1` requires exactly the seven metric keys; missing/extra keys or invalid values fail. Re-register only with explicit `--update-baselines`, with a reason appended to `_header.reRegistrationNotes` (UTC date + metrics delta + rationale) or passed via `--note`; the script preserves existing notes and never invents reasons. A tightening is expected to carry a `--note` (procedure convention; the script still accepts note-less updates for tooling parity). Run metadata (`measuredAt`, `_header.lastUpdated`, `sourceCommit`) is documented in the WI2 audit.
- Residual risk: the five count metrics are totals-only, so moving debt between files without changing totals is not caught (the duplicate-token map does catch a new owner file for a duplicated name). This is accepted and recorded; WI3+ reviews must watch file-ownership moves.
- Relationship to WI1 and successors: WI1 (`docs/audits/style-system-refactor/wi1-style-surface-matrix.md`) owns the style-surface inventory, coverage matrix and visual baseline tags; before changing a surface family, add or cite its WI1 baseline tag. WI2 owns the migration debt ratchet only (no production style/runtime change). WI3+ must keep every metric flat or lower; token single-source work starts with WI4, UI/overlay/layout/renderer/app families follow the WI1 matrix owners, and WI17 settles the residual as a registered per-file baseline behind the permanent gate (see “Guardrail Settlement And Residual Baseline (M1-WI17)”).

## Guardrail Settlement And Residual Baseline (M1-WI17)

M1-WI17 turns the WI2 ratchet into a **permanent gate**, not migration scaffolding: `check:style-system-ratchet` stays in `pnpm check`, growth always fails, and a decrease is tightened via `--update-baselines --note`. Settled metrics are `1562/23/34/1862/2565/0/0`; WI17 registers the residual, retires zero-hit allowlist identities and updates metadata without migrating or deleting anything metric-bearing.

- **Residual baseline**: `scripts/baselines/style-system-residual-baseline.json` registers the 24 residual rows (23 unlayered files + `diff-view.css`, `!important`-only) with category/owner/reason/successor per row; `scripts/__tests__/check-style-system-ratchet.test.ts` enforces full-set equality against live `collectStyleMetrics().byFile` (one-row-changed negative fixture). Growth is still gated by the WI2 ratchet.
- **Page-skin decision**: app page/host skin in `apps/**` is an **approved permanent waiver**, not migration debt. Reason: apps are the skin boundary and `@layer skin` is a discipline for override scope, not a precondition; the residual is stable and per-file owned. Consequence: those rules stay in the unlayered origin and outrank every layer for their selectors, so new page skin should still prefer `@layer skin`. Package exceptions, the print/reduced-motion sanctions, the viewer theme and legacy utilities keep named owners and successors.
- **M2-WI18 residual clearance**: every non page-skin residual row was cleared or reclassified. The ledger now holds only `page-skin-approved-waiver` rows plus `normative-approved` rows — branch (a) media/accessibility hard constraints (calendar-print, ui `base.css` reduced-motion reset) and branch (b) per-rule vendor-win residuals kept at their unlayered/important cascade position because the computed probe proved layering necessarily regresses the winner (xyflow/CodeMirror vendor CSS, layered utilities competition; evidence in `docs/audits/style-system-refactor/wi18-nonpage-residual-clearance.md`). `normative-approved` is permanent non-debt registration: it may only shrink and stays covered by the ratchet no-growth gate and the residual reconciliation test. Retired categories: `renderer-framework-exception`, `test-viewer-theme`, `print-media`, `reduced-motion`, `vendor-important`, `legacy-utilities`.
- **M2-WI19 small-page batch migration**: stripe / bisheng / cal / antdpro page skins and the playground shell moved into single `@layer skin` blocks with computed-probe equality (0 diffs; light+dark for cal/antdpro, classic/glass × light/dark quadrants + overlay competition points for the shell). Ledger waiver rows 13 → 12 (the `styles.css` row is fully cleared; stripe/bisheng/cal/antdpro keep reduced rows for per-rule utilities/vendor-competition adjudications that cannot be expressed layered — 1/5/2/1 rules). The 7 zero-subject shell vocabulary rules were deleted (zero live consumers). Evidence: `docs/audits/style-system-refactor/wi19-small-page-batch-skin-migration.md`.
- **M2-WI20 medium-page batch migration**: notion / landing / airtable page skins moved into single `@layer skin` blocks with computed-probe equality (0 diffs; light+dark for notion/airtable with their light-isolation pins intact, wide + 700px-narrow-viewport sampling for landing/airtable media degradation). All three files keep reduced waiver rows for per-rule utilities-competition adjudications that cannot be expressed layered — notion 4, landing 3, airtable 1 (table-head/stat/hero rules whose `text-foreground`/`flex-row`/`border`/`flex` utility competitors win from `@layer skin`). Remaining fully-unlayered page-skin rows: pih, deepseek, linear, replication, sundial (WI21–WI23 own sundial/replication, linear/deepseek, pih + styles-theme-utilities). Ledger ratchet tightened `1186/18/34/…` → `857/18/34/1862/2561/0/0`. Evidence: `docs/audits/style-system-refactor/wi20-medium-page-batch-skin-migration.md`.
- **M2-WI21 sundial/replication skin migration**: the sundial page skin (121 rules) and the shared business-replication page-family skin (145 rules + 7 `!important`) moved into single `@layer skin` blocks with computed-probe equality (real Chrome; sundial light+dark across workbench/analytics/settings/detail/todo-dialog incl. the dark-dialog contrast gate; replication across all 7 consumer pages light plus andon/doc-ocr dark). Kept unlayered after live counterfactual adjudication: sundial 2 rules (`.sd-detail-actions` vs `mt-1`, settings-save padding vs `px-10`), replication 19 rules (14 utilities/layer competition rules, 4 inline-winner `!important` rules — the flex renderer writes inline `gap` from the schema and nop-floating-panel writes inline `bottom`, so stylesheet `!important` is the only winner — and the progress-indicator gold rule whose WI15-era flag proved redundant at its keep-unlayered position). The WI15 `!important` registry reasons ("stylesheet competitor" for the gap flags, "Base UI inline style" for the progress flag) were corrected to inline/layered-utilities winners; `importantDeclarations` 34 → 31. The global `:root`/`:root[data-mode='dark']` `--repl-*` token blocks stay global inside the layer (registry-pinned page-family namespace). Remaining fully-unlayered page-skin rows: pih, deepseek, linear (WI22–WI23 own linear/deepseek, pih + styles-theme-utilities). Ledger ratchet tightened `857/18/34/…` → `612/18/31/1862/2561/0/0`. Evidence: `docs/audits/style-system-refactor/wi21-sundial-replication-skin-migration.md`.
- **M2-WI22 linear/deepseek skin migration**: the linear page skin (154 rules) and the deepseek page skin (168 rules) moved into single `@layer skin` blocks with computed-probe equality (real Chrome; linear six pages × wide 1440 + narrow 800 = 0 diffs; deepseek four-quadrant system-media × data-mode matrix = 0 non-toast diffs). Kept unlayered after live counterfactual adjudication: linear 43 rules (utilities winners: the `@media (max-width: 899px)` `.ln-adaptive-*` narrow-viewport degradation block, the `.ln-issues-table` row-state/`:has`-selection/th/td family, the `.ln-btn` base/size/variant/transition family, kanban card/header overrides, `.ln-root .text-muted-foreground`/dialog-input/`.ln-avatar` families — layer order beats the two-class page selectors), deepseek 8 rules — the two dsh toast rules (base + the `[data-mode='dark']`-gated dark rule) stay unlayered because unlayered sonner injected vendor CSS wins over any layered declaration (registered `normative-approved` branch (b), WI18 mechanism), plus six sidebar/tool/composer utilities-competition rules. The WI16-handover ungated `@media (prefers-color-scheme: dark)` deepseek toast block was re-gated to the bare `[data-mode='dark']` attribute (dark-trigger contract restored; sanctioned behavior change with four-quadrant before/after probe evidence — the two cross-quadrant swaps rgb(53,54,56)/rgb(67,69,74) are roadmap-approved). The `.ln-root`/`.dsh-root` page-scope token blocks (3 linear + 2 deepseek registered pins) ride inside the layer unchanged. Remaining fully-unlayered page-skin rows: pih + styles-theme-utilities (WI23). Ledger ratchet tightened `612/18/31/1862/2561/0/0` → `341/18/31/1862/2561/0/0`. Evidence: `docs/audits/style-system-refactor/wi22-linear-deepseek-skin-migration.md`.
- **M2-WI23 pih skin migration**: the pih page skin (226 rules, the largest single page) moved into a single `@layer skin` block with computed-probe equality (real Chrome; pih-workspace nine interaction states × wide 1440 + narrow 900 = 0 diffs, ~30 real-pointer hover faces + synthetic floater/modal mounts, bubble-actions hover-show face included). Kept unlayered after live relayer-counterfactual adjudication: 21 rules — the `@media (max-width: 960px)` `.pih-brand` degradation rule (utilities `flex-col` wins from `@layer skin`), the `.pih-status-hud` align-items rule, the tabs-list overflow rule, the ai-conversations family (root gap, search padding, list gap, item padding/font-size, item-active background), the ai-chat reasoning/tool-call/sender/textarea/token-usage family, the model/tool combobox chrome family and the bubble-actions hover-show `display` pair (utilities/renderer winners on every kept rule — waiver-shrink only, no branch (b)). With M2-WI23 **all page-waiver migration is done**: every remaining waiver row carries only its adjudicated kept rules, and WI24/WI25 own the token metrics while WI26 owns the final hard-gate rewrite (`unlayered=0 / non-sanctioned important=0`). Ledger ratchet tightened `341/18/31/1862/2561/0/0` → `136/18/31/1862/2561/0/0`. Evidence: `docs/audits/style-system-refactor/wi23-pih-skin-migration.md`.
- **M2-WI24 literal-color token convergence (re-adjudicated)**: consumption-position literal colors of the non-page chrome families converged — dead global-token fallbacks deleted (theme-utilities `--surface-*`/`--border-surface`, calendar `--surface-overlay`/`--shadow-md`, ai `--shadow-xs`), same-file dead `--repl-*` fallbacks deleted, repeated chrome colors deduped into non-global page/package-scope tokens (`--page-lift-shadow`/`--page-node-shadow`/`--page-dt-muted` on `.nop-theme-root`, 15 `--repl-chrome-*` on the repl shells, `--ai-*-shadow-dark`, `--calendar-panel-shadow`), and the zero-consumer `theme-card` / `nop-glass-card-glow` utilities vocabulary was deleted (WI18 follow-up; the local `shadow-none` mention lived only inside the deleted compound selector — schema consumers are covered by Tailwind core). Ledger ratchet tightened `136/18/31/1862/2561/0/0` → `136/18/31/1862/2496/0/0`. Evidence: `docs/audits/style-system-refactor/wi24-literal-color-token-convergence.md`.
- **M2-WI26 terminal acceptance**: the terminal hard gate is **register-relative zero** — the 20-row residual register (schemaVersion 2) IS the terminal state, and the mechanical expression is the stacked existing gates kept at exact equality: (i) the WI2 ratchet fails on any metric above the terminal freeze `136/18/27/1841/2484/0/0` (tightened 2026-12-20 by the post-terminal remediation plan: important 31→27, literalColorTokens 2496→2484), (ii) the residual reconciliation test fails on any out-of-register live row (`unregistered live residual row`), and (iii) any decrease demands one conscious `--update-baselines --note` tightening. The `page-skin-approved-waiver` category is **retired** from the contract and the baseline schema: the 12 page-skin rows were re-registered as `terminal-adjudicated-keep` without migration (WI19–WI23 computed probes proved every kept rule is a counterfactual loser when layered; forced migration = visual regression). The registered `!important` breakdown is terminal (27 = 14 print + 4 reduced-motion + 9 branch (b); the 4 replication inline-winner flags were retired by the post-terminal remediation plan `docs/plans/style-system-refactor/post-terminal-remediation-plan.md` — the floating panel consumes `--nop-floating-panel-bottom/-radius` so skins override by variable scope, and the 3 gap flags were retired by aligning the owning page schemas). Token terminal values (D3): `literalColorTokens` 2496 — permanent classes (a)–(h) are the terminal exemption; the drafting-phase `≤2361` ambition was falsified (wi24 audit §3) and adjudicated as accepted, with **no successor token work item**; `arbitraryUtilityTokens` 1841 — permanent classes A–E are the terminal exemption; B1 full named-ization and the dynamic-scale equivalence line (`w-[240px]` → `w-60`) are adjudicated as not relaxed, not widened, no successor — reopen events are explicit owner-line adjudications under a future Tailwind scale/theme-token extension roadmap. Ledger ratchet note (no metric change, terminal registration only). Evidence: `docs/audits/style-system-refactor/wi26-terminal-acceptance.md`; cross-references: wi24 audit §2/§4, wi25 audit §2/§4.
- **Final entry states**: `!important` allowlist = 7 files (5 historical); legacy `nop-gradient-*`/`nop-glass-card` retained (2 schema consumers each); `theme-card`/`nop-glass-card-glow` deleted by M2-WI24 (zero consumers, see the M2-WI24 bullet above); `--dialog-overlay-bg` retained (real consumer in `apps/playground/src/styles.css`).
- Settlement record: `docs/audits/style-system-refactor/wi17-residual-baseline.md`.

### Literal-Color Sanctioned-Constants Register (M2-WI24)

M2-WI24 fixed the permanent classification of the remaining `literalColorTokens` residual (2496 at close). These classes are **permanent exemptions, not migration debt**; the drafting-phase `≤ 2361` count ambition was falsified by the Phase 1 statement-level recount (target-family consumption positions = 292, of which ~75 are contract-mandated live fallbacks and ~110 are single-point chrome) and was **adjudicated by M2-WI26 (D3, option 1): classes (a)–(h) are the terminal-gate exemption baseline with terminal value `literalColorTokens` 2496; no successor token work item exists** (the `unlayered=0` clause is unaffected). Per-item evidence and the family × count final table live in the wi24 audit snapshot (§2/§4):

- **(a) Canvas/drawing/chart palettes** — industrial `symbols/**`, spreadsheet `canvas-styles.css`, `echarts-theme.ts`, three/leafer/scada/map demo sources, print spot colors (`#999` print-grid ink family, `calendar-print.css`). Visual constants of canvas/print engines.
- **(b) Syntax-highlight / CodeMirror theme single-sources** — `diff-view.css` (158, all declaration-position), `code-editor-styles.css` theme block, nop-debugger viewer theme.
- **(c) Replica page palettes** — replica-skin CSS declaration blocks and page-schemas JSON; page themes are frozen per the replica contract (WI14/WI15) and are page-scope single sources, not debt.
- **(d) mock-backend / demo schema content colors** — mock-backend fixtures, demo page schemas, the playground dash-stat hover accent set.
- **(e) Functional control demo/enumeration values** — `ui/color-picker.tsx` and control-lab pages.
- **(f) Token single-source definitions** — theme-tokens `styles.css` (declaration-position values plus its identity-gradient declarations). Token definition literals are permanently legal by the M1-WI4 contract.
- **(g) Live public-override token fallbacks (~75)** — `var(--nop-*, <literal>)` / `var(--fd-*, <literal>)` consumptions whose token is deliberately never declared (mobile/industrial-editor/report/code-editor/default-spacing families, flow-designer-nodes `--fd-node-accent-*`). The fallback IS the bare-host value; deleting it breaks standalone hosts, declaring it on a component scope breaks the ancestor host-override API (plan-475 contract). Permanent.
- **(h) Single-point sanctioned chrome (~110)** — one-off chrome constants with no token equivalent (andon/wms/ocr remaining chromes, designer gradients, ai marquee masks, shadow singles). Rewriting them is metric-neutral (N=1 dedupe) and visual-risky; keep + register.

### Arbitrary-Utility Sanctioned-Classes Register (M2-WI25)

M2-WI25 fixed the permanent classification of the remaining `arbitraryUtilityTokens` residual (1841 at close, after 21 value-equivalent migrations from 1862). These classes are **permanent exemptions, not migration debt**; M2-WI26 (D3) froze 1841 as the terminal value with classes A–E as the terminal exemption — B1 full named-ization (metric-neutral) and the dynamic-scale equivalence line (`w-[240px]` → `w-60`) are adjudicated as not relaxed, not widened, no successor. Per-item evidence, the family × count final table and the Phase-2/3/4 per-item adjudication records live in the wi25 audit snapshot (§1–§4):

- **(A) Structural attribute/selector variants (330)** — bare `[&>…]`/`[flux:batch-bar]` selectors and `data-[…]`/`aria-[…]`/`has-[…]`/`group-data-[…]`/`in-[…]`/`peer-data-[…]` variant predicates in ui components and widget renderers. Selector expression surface of the `data-slot`/`data-*` state contract, not spacing or design values.
- **(B) Semantic token `var()` arbitrary values (547)** — `text-[var(--nop-body-copy)]`, `border-[var(--nav-border)]`, `mt-[var(--space-block-gap)]` (plan-490 form). These already consume semantic tokens and satisfy the M1-WI4 single-source contract at the consumption site; page/host scope tokens (`--nop-*`, `--fd-*`) make named-utility rewriting metric-neutral. WI26 may adjudicate a full named-ization pass as a pure expression-surface optimization, not as debt.
- **(C) Widget/ui internal layout arbitrary values** — w/h/min-\*/rounded/z/etc. inside ui components and widget renderers: the visual design body under the "complete, styled UI controls" contract. Schema `className` remains the consumer override path.
- **(D) Schema/page-JSON explicit layout values** — page-schemas JSON arbitrary classNames and palettes (sundial/antdpro/tree-crud families): positive examples of "styling comes from schema / always explicit at usage site", frozen per the replica page-theme contract (same boundary as the WI24 (c)/(d) classes, with which the `#hex` arbitrary-color subset is dual-counted).
- **(E) One-off design values** — `max-w-[1100px]`, `tracking-[0.16em]`, `h-[70vh]`, demo content hex (`bg-[#0b1220]` in scada/three demos), non-ladder spacing (`gap-[18px]`, `w-[240px]`). No exact named/token equivalent exists; migrating them would change visuals or require new global tokens (M1-WI4 prohibition). The alias-ladder expansion question (`stack-*`/`hstack-*` tiers) and any relaxation of the WI25 migration line (integer 4px-scale, ≤64px control spacing) are WI26 adjudication inputs.

## Control Default Skin Migration (M1-WI7)

WI7 migrated the shared input/action control default skins from TSX `cva()`/Tailwind class tables into the single `@layer components` carrier `packages/ui/src/styles/components.css`:

- **Scope (9 files)**: `button`, `button-group`, `input`, `textarea`, `input-group`, `select`, `native-select`, `toggle`, `toggle-group` in `packages/ui/src/components/ui/`. Calendar and the flux button renderer consume the compatibility helpers; WI8 owns Checkbox/RadioGroup/Switch/Tabs/Badge/Card/Menu-family chrome, WI9 the overlay family, WI10 the field typography migration in `default-spacing.css`.
- **Carrier headers**: `@reference "tailwindcss";`, `@reference "../../../theme-tokens/src/styles.css";`, and `@custom-variant dark (&:where([data-mode='dark'], [data-mode='dark'] *))` — no `@plugin` (motion utilities are explicit CSS keyframes/rules inside the same block). The carrier is compiled through the Tailwind v4 pipeline; see the host requirement in `theme-compatibility.md`.
- **Selector contract**: stable `nop-*` markers are the primary hooks (`nop-button`/`nop-button-variant-*`/`nop-button-size-*`, `nop-button-group*`, `nop-input`, `nop-textarea`, `nop-input-group*`, `nop-select-*`, `nop-native-select*`, `nop-toggle*`), because `data-slot` is caller-overridable (100+ Button call sites replace it). Semantic data attributes are emitted for state/tests: Button/Toggle `data-variant`/`data-size`, ButtonGroup orientation, InputGroup `data-align`/`data-input-group-size`, Select/NativeSelect `data-size`, SelectContent `data-open`/`data-closed`/`data-side`/`data-align-trigger`. InputGroup overrides require the `nop-input`/`nop-textarea` marker plus `[data-slot='input-group-control']` so raw slot visitors (e.g. CommandInput) stay unsyled.
- **WI5 tokens**: the migrated rules consume the `--control-*`/`--field-*` family (heights, shared paddings, icon/gap, font sizes, unitless line-height ratios × font-size, weight, radius, ring width, disabled opacity, textarea min-height). All WI5 exceptions stay literal: Button/Toggle sm `min(var(--radius-md),12px)`, NativeSelect xs `rounded-[calc(var(--radius)-2px)]` with `text-xs`, Select xs `text-sm`, Input sm `text-sm` + compact padding, Input/Textarea mobile `text-base` → `md:text-sm`, compact typography inherits line-height, and all vertical/end/icon-inline/min-width/icon-only/`file:h-6` paddings remain component-private literals.
- **Precedence**: consumer/schema utilities (`@layer utilities`) still win over the components layer; the toolbar IconToggleControls active state was made state-scoped (`aria-pressed:bg-muted aria-pressed:text-foreground`) to preserve its historical computed appearance, verified by a real-browser computed-style probe (131,665 properties, 0 diffs) and the WI1 visual baselines.
- **Contract tests**: `packages/ui/src/__tests__/control-default-skin-contract.test.ts` (carrier/TSX/markers/tokens/negative fixtures), updated `cascade-layer-contract` (non-empty single-layer carrier), `button-pressed-variants`, `v12c/v12f` consistency pins, and flux renderer button tests. Audit snapshot: `docs/audits/style-system-refactor/wi7-control-skin-migration.md`.

## Selection And Content Chrome Migration (M1-WI8)

M1-WI8 extends the same single `@layer components` carrier with the selection controls, content chrome and menu/command family (WI7 migrated the input/action controls):

- **Scope (10 files)**: `checkbox`, `radio-group`, `switch`, `tabs`, `badge`, `card`, `dropdown-menu`, `context-menu`, `menubar`, `command` in `packages/ui/src/components/ui/`. `navigation-menu` remains with the WI9 overlay/navigation family, and the WI5 Badge/Label/Field outliers keep their recorded successors (Badge geometry → WI16/WI17, Label/Field typography → WI10).
- **UI-only marker namespace**: every new carrier hook is `nop-ui-*` (`nop-ui-checkbox*`, `nop-ui-radio-group*`, `nop-ui-switch*`, `nop-ui-tabs*`, `nop-ui-badge*`, `nop-ui-card*`, `nop-ui-dropdown-menu-*`, `nop-ui-context-menu-*`, `nop-ui-menubar-*`, `nop-ui-command-*`). Renderer-owned markers (`nop-checkbox`, `nop-switch`, `nop-radio-group`, `nop-tabs`, `nop-card`, `nop-command`, ...) are unchanged; renderer CSS keeps targeting them, and the UI carrier never repurposes them. See `docs/architecture/renderer-markers-and-selectors.md`.
- **Selector and data contract**: markers are the primary hooks (data-slot stays caller-overridable and keeps its existing values, including `CommandInput data-slot="input-group-control"`). State attributes: Checkbox `data-shape`; RadioGroup `data-layout="default"` only when no `render` prop is passed; Switch `data-size`; TabsList `data-variant` and TabsTrigger Base UI `data-active`; Badge `data-slot="badge"` + variant; Card `data-size` and `data-interactive` (from `typeof onClick === 'function'`); menu parts keep their Base UI state/data-side attributes. `peer` and `group/*` marker classes stay in TSX.
- **Helpers**: `badgeVariants` and `tabsListVariants` stay `cva()` shells that emit `nop-ui-*` marker strings, so `VariantProps<typeof ...>` typing keeps working; no duplicate helper was added.
- **WI5 token consumption**: selection (`--selection-control-size`, `--selection-control-radius`, `--selection-control-indicator-size`, `--radio-indicator-size`), switch (`--switch-width-{sm,md}`, `--switch-height-{sm,md}`, `--switch-thumb-size-{sm,md}`), plus `--control-ring-width`, `--control-disabled-opacity`, `--control-border-width`, `--control-radius`, `--control-gap-md`, `--control-font-size-sm`, `--control-font-weight` and icon-size tokens. Geometry with no WI5 token (Badge `h-5`/`rounded-4xl`/`px-2`/`py-0.5`/`text-xs`/`gap-1`/icon 12px, Tabs paddings and trigger height, Card/Menu scale, menu/command item radii) stays literal and is registered in the WI8 audit; no token was added.
- **Resolved radius/shadow values**: because the carrier references only `tailwindcss` + theme-tokens (not the app preset), preset-overridden utilities are written explicitly: `rounded-[var(--radius)]`, `rounded-[calc(var(--radius)-2px)]`, `rounded-[calc(var(--radius)-4px)]`, `rounded-[calc(var(--radius)+4px)]`, `shadow-[var(--shadow-md)]`/`[var(--shadow-lg)]`/`[var(--shadow-sm)]`. The TabsTrigger `rounded-md` expectation is now the explicit `calc(var(--radius) - 2px)` value, never the bare utility.
- **`!important` disposition**: Badge `[&>svg]:size-3!` → non-important `[&>svg]:size-3` (consumers already render 12px); menubar destructive svg color → non-important carrier rule; Command root `rounded-xl!` → non-important carrier rule; cross-component consumer overrides stay in TSX and are registered (CommandDialog→DialogContent `rounded-xl!`, CommandInput→InputGroup `h-8! rounded-lg! shadow-none! ...`, CommandItem→dialog content `rounded-lg!`). The allowed `!` set only shrinks.
- **Menu ownership**: one grouped marker selector carries the shared content/item/label/separator/shortcut/indicator/sub-trigger skin; dropdown/context/menubar differences follow as separate rules, and `DropdownMenuPopup`/`Positioner` plus sub-content markers are included. `jscpd` stays at the 572-clone baseline.
- **Evidence**: audit snapshot `docs/audits/style-system-refactor/wi8-selection-content-chrome.md` (migration matrix, real-browser computed probe before/after, layer order, visual classification, ratchet); contract test `packages/ui/src/__tests__/selection-content-skin-contract.test.ts`.

## Overlay Family Convergence (M1-WI9)

M1-WI9 extends the same single `@layer components` carrier to the overlay family (`dialog`, `sheet`, `drawer`, `alert-dialog`, `popover`, `hover-card`, `tooltip`, `navigation-menu` in `packages/ui/src/components/ui/`). The plan is `docs/plans/style-system-refactor/m1-wi9-overlay-family-convergence-plan.md`; the evidence snapshot is `docs/audits/style-system-refactor/wi9-overlay-family-convergence.md`.

- **Carrier headers unchanged**: exactly two `@reference` lines (`tailwindcss`, theme-tokens) plus the dark `@custom-variant`; no `@plugin`, no `!important`, one `@layer components` block. Motion is explicit CSS keyframes/variables (the existing `enter`/`exit` keyframes), never the app's `tailwindcss-animate` plugin.
- **UI-only markers**: every overlay hook is `nop-ui-*`. Renderer/app markers (`nop-dialog`, `nop-drawer`, `nop-hover-card`, `nop-tooltip`, `nop-navigation-menu`, `nop-toaster`) are kept and never repurposed. `navigationMenuTriggerStyle` stays a `cva()` shell that emits the marker (so `VariantProps` keeps working).

| Family         | Carrier markers                                                                                                                                |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Dialog         | `nop-ui-dialog-overlay`, `-content`, `-header`, `-body`, `-footer`, `-title`, `-description`, `-close`                                         |
| Sheet          | `nop-ui-sheet-overlay`, `-content`, `-header`, `-footer`, `-title`, `-description`, `-close`                                                   |
| Drawer         | `nop-ui-drawer-overlay`, `-viewport`, `-popup`, `-handle`, `-header`, `-body`, `-footer`, `-title`, `-description`, `-close`, `-resize-handle` |
| AlertDialog    | `nop-ui-alert-dialog-overlay`, `-content`, `-header`, `-footer`, `-media`, `-title`, `-description`                                            |
| Popover        | `nop-ui-popover-positioner`, `-content`, `-header`, `-title`, `-description`                                                                   |
| HoverCard      | `nop-ui-hover-card-positioner`, `-content`                                                                                                     |
| Tooltip        | `nop-ui-tooltip-positioner`, `-content`, `-arrow`                                                                                              |
| NavigationMenu | `nop-ui-navigation-menu-root`, `-trigger`, `-positioner`, `-popup`, `-content`, `-viewport`, `-list`, `-item`, `-link`, `-indicator`, `-arrow` |

- **Data attributes**: `data-contained` (dialog/drawer geometry), `data-top-anchored`, `data-no-center`, `data-draggable` (dialog content/header), `data-full` (dialog), `data-resizable` (drawer, already present). Existing `data-size`/`data-side`/`data-open`/`data-closed`/`data-starting-style`/`data-ending-style`/`data-swipe-direction`/`data-direction` stay. Group markers (`group/alert-dialog-content`, `group/drawer-content`, `group/navigation-menu`, `group/navigation-menu-trigger`, `group/command-item`) stay in TSX.
- **Drawer has two faces**: the visual skin targets `[data-slot="drawer-popup"]` (`nop-ui-drawer-popup`); the inner `[data-slot="drawer-content"]` keeps only the `group/drawer-content flex h-full flex-col` structural wrapper (explicit TSX allowlist). Same for the contained root `relative block size-full`.
- **Preset-only utilities**: `bg-surface-overlay` → `background-color: var(--surface-overlay)`; `rounded-lg/md/sm/xl/*-t/r/l/b-xl` → explicit `var(--radius)` / `calc(var(--radius) ± Npx)`; `shadow-md/lg` → `shadow-[var(--shadow-md|lg)]` (so `--tw-shadow` composition with `ring-*` is preserved). The navigation popup's bare `shadow` is Tailwind's default scale value (no project token): it stays in TSX as a registered exception (writing it in the carrier would add literal colors or a preset-dependent `shadow-sm`).
- **Anatomy tokens**: the five existing `--overlay-anatomy-*` tokens are consumed unchanged. No new anatomy token was added: every candidate (`header-padding-y` 16px/0px, `footer-padding-y` 16px, `close-inset` 8px, `description-font-size` 14px) is either a Tailwind scale value or not equal across the consuming families, so it stays a family literal (registered in the WI9 audit).
- **Shared selectors** carry only properties whose computed value is identical across the grouped families (backdrop inset/background/blur; the popover surface color pair; `isolate` on backdrops and floating positioners). Tooltip inversion (`bg-foreground`/`text-background`), no ring/shadow, radius and every shadow/anatomy difference stay family-specific.

### Animation mapping

Old app-plugin utilities are reimplemented per family as explicit rules with `--tw-enter-*`/`--tw-exit-*` resets, `animation-name: enter|exit`, `animation-duration` and side translate variables:

- fade/zoom open-close: dialog overlay/content, drawer overlay/popup, alert-dialog overlay/content, popover, hover-card, tooltip (dialog content adds `zoom-in-95` only when not draggable and not `noCenter`);
- starting/ending-style motion: sheet overlay/content (side translate), drawer popup (per-swipe-direction translate), navigation popup (scale 90/opacity) and content (activation-direction translate);
- `duration-*`/`ease-*` keep both their transition and their old plugin animation side effects (`animation-duration`/`animation-timing-function` are written explicitly where the plugin used to set them).

Inert/dead utilities deleted and registered: `data-[state=delayed-open]` (tooltip), `data-[motion^=from-]`, `data-[state=hidden|visible]` (navigation indicator), `group-data-[viewport=false]` (navigation content), `xs:w-(--popup-width)`, `easing-[ease]`. `font-heading` stays in TSX (inert app utility, allowlisted).

### `!important` disposition

- Tooltip arrow `top-1/2!` ×4 (left/right/inline-start/inline-end) are **retained**: Base UI writes an inline `top` from the arrow middleware, and the important declaration is the only way to center the arrow (`top-1/2` + `-translate-y-1/2`). Computed evidence is in the WI9 audit. Carrier has zero `!important`.
- CommandDialog→DialogContent `rounded-xl!` and CommandItem→dialog-content `rounded-lg!` were **shrunk to non-important** (`rounded-xl`, `in-data-[slot=dialog-content]:rounded-lg`): the utilities layer already wins over the components carrier, computed value unchanged (16px / 12px). Remaining CommandInput→InputGroup `!` overrides stay WI7/WI8-owned and registered there.

### Scope decisions and handoffs

- **Combobox is deferred**: it is a 16-part composite input (InputGroup + chips) whose floating layer has no anatomy/size-ladder participation, and WI7's InputGroup skin is its actual carrier; it keeps its current TSX skin and `nop-combobox` marker. Successor: WI11 (renderer/basic control normalization) with WI14 as fallback owner; recorded in the WI9 audit.
- **Toaster boundary concluded**: Sonner's `ToasterProps` has no `container` (only `containerAriaLabel`), so the toaster's internal portal cannot join the WI6 portal-container contract. Toaster stays sonner-owned and unchanged.
- **Playground overlay overrides are not removable now**: `apps/playground/src/styles.css` `[data-slot='dialog-overlay'] { background-color: var(--dialog-overlay-bg) }` and `[data-slot='drawer-overlay'] { background-color: rgba(0,0,0,0.6) }` are unlayered rules that deliberately change the overlay color (computed 0.7 black / 0.6 black vs `--surface-overlay` 0.4). Deleting them would change computed values, so they are assigned to **WI14/WI15** page-migration cleanup; `--dialog-overlay-bg` keeps this single consumer until then.
- WI16 still owns the final whole-project visual rebaseline.

## Designer And Editor CSS Normalization (M1-WI13)

WI13 extends the renderer-default normalization to the designer/editor surfaces: flow designer, page designer, report designer, spreadsheet, word editor, code editor, print designer and xlang debug (8 files, 2,379 lines before migration, all unlayered).

- **Wrapped into `@layer base` (8 files, one block each, `M1-WI13` header)**: `flow-designer-renderers/src/designer-theme.css`, `page-designer-renderers/src/page-designer-tokens.css`, `report-designer-renderers/src/report-field-panel.css`, `spreadsheet-renderers/src/canvas-styles.css`, `word-editor-renderers/src/styles.css`, `flux-code-editor/src/code-editor-styles.css`, `flux-print-renderers/src/print-designer.css`, `flux-xlang-debug/src/xlang-debug.css`. Selectors, declaration values and order are preserved; files are prettier-formatted (whitespace only) and multi-line custom-property values are verified in the computed probe.
- **Registered rule-level exceptions (15 rules, `keep-unlayered-registered`)**: each file keeps exactly one `@layer base` block; the registered rules follow it unlayered with owner `designer/editor shipped defaults`, a recorded reason and count. They exist because unlayered vendor CSS (`@xyflow/react/dist/style.css`, CodeMirror `style-mod`) or the inverted important cascade would otherwise win inside `base`. Whole-file exceptions are not used. Allowlist: `packages/ui/src/__tests__/designer-editor-css-layering-contract-helpers.ts`.
- **`!important` disposition**: 7 textual matches / 6 declarations in 2 allowlisted files (`designer-theme.css` 4, `canvas-styles.css` 2; the 7th match is a comment reference). All 6 stay unlayered as registered exceptions: moving them into `base` flips the winner against utilities-layer `!important` (probe evidence, important-bearing variants). No `!important` was added or removed and the WI3 file allowlist identity is unchanged.
- **Vendor competition**: the computed probe mounts the real xyflow canvas, a real CodeMirror editor with its search panel and a second CodeMirror inside `.xlang-debug-editor-main`. Every vendor-lost rule is registered (see above); no vendor import or TSX change was made (`vendor-layer-import` count 0).
- **Canvas kernel untouched**: CSS-only migration, no delivered TSX/JS change; canvas/SVG drawing code stays out of scope.
- **Page compensation stays inventory-only**: `apps/playground/src/flow-designer-nodes.css`-family rules (see the audit for exact files/counts: `flow-designer-nodes.css`, `styles-theme-utilities.css` designer rules, `styles.css` report/spreadsheet-toolbar overrides) are handed to WI14/WI15; WI13 deletes none. WI1 routed `flow-designer-nodes.css` to WI13, but it is app-level shell CSS (`@layer utilities`), so WI13 adjudicates it as WI15-owned and only inventories it.
- **Computed-only surfaces** (computed-only, no pixel tag): code editor (454 lines), print designer (216), report field panel (99), page tokens (9) and xlang debug (310) are proven by the computed probe only and handed to WI16 for final visual acceptance (DOM gate forbids adding visual sites).
- **Evidence**: audit `docs/audits/style-system-refactor/wi13-designer-editor-css.md`; ratchet tightened from `1865/27/93/1862/2602/0/0` to `1598/23/93/1862/2602/0/0` (only unlayered rules/files drop, by 267 rules / 4 files after the 15 registered exceptions). Computed probe: 8 files, 282 rules, 346 selector alternatives, 1,539 captures, 1,111,595 compared values, 1,144 contract utility wins + 1,926 prettier-whitespace equivalents + 0 unapproved. Three visual tags were rebaselined as approved improvements (`designer-flow`, `designer-report`, `spreadsheet`; approval source: roadmap M1-WI13 + WI3 layer contract).

## Replica Pilot Page Skin Migration (M1-WI14)

M1-WI14 closes the pilot replica scope debt left by WI4/WI6 for the three pilot pages (airtable, notion, sundial; plan `docs/plans/style-system-refactor/m1-wi14-replica-pilot-migration-plan.md`, audit `docs/audits/style-system-refactor/wi14-replica-pilot-migration.md`).

- **Scope roots own tokens**: `.at-root` / `.nt-root` / `.sd-root` are the only token scopes in the pilot CSS; the `.xx-dialog` token duplicates were merged away (M1-WI6 portal-host inheritance). `.xx-dialog` keeps its real visual declarations and the sundial dark-mode token override.
- **Registered light-isolation**: airtable and notion each pin 16 shared base tokens (owner/reason/count in the contract registry) because the replicas are light-only; they are not duplicate theme-tokens values in dark mode.
- **`!important`**: the pilot CSS now has zero `!important` declarations (was 42); the 40 sundial and 1 airtable flags were converted to normal declarations after the computed probe showed no value changed, plus one exact-duplicate rule removed. The repo ratchet tightened from `1598/23/93/1862/2602/0/0` to `1597/23/51/1862/2602/0/0`.
- **Evidence**: computed probe 7 routes × light/dark, recursive rule→subject matrix 100% covered (338 groups before / 337 after, 138 explicit custom properties, 68 dialog surfaces, 90 synthetic fixtures); before `wi14-probe-before-2026-12-19T03-55-41-306Z` / after `wi14-probe-after-2026-12-19T04-50-39-417Z`; 13,584 compared captures with 0 value differences (the 40 removed `.sd-dialog` subject keys are proven equal through subtree root custom properties). Visual compare of `style-system-baseline` + `airtable-replica-visual` exit 0 without rebaseline (thresholds unchanged).
- **Contract**: `apps/playground/src/complex-pages/__tests__/replica-pilot-contract.test.ts` (21 tests) + helper/registry.

## Remaining Pages And App Shell Cleanup (M1-WI15)

M1-WI15 closes the remaining replica/shell scope debt left by WI4/WI6/WI9/WI13/WI14 (plan `docs/plans/style-system-refactor/m1-wi15-remaining-pages-shell-cleanup-plan.md`, audit `docs/audits/style-system-refactor/wi15-remaining-pages-shell-cleanup.md`).

- **Token-scope convergence**: 7 `.xx-dialog` token blocks merged into their page roots (antdpro light/dark, cal light/dark, linear, pih, stripe); `.xx-dialog` keeps its real visual declarations. One byte-identical bisheng `.bs-debug-flow` duplicate removed.
- **`!important`**: in-scope 26 declarations -> 9. 17 flags were converted to normal declarations after the computed probe showed no value change; 5 conversions were rolled back because their subject value changed (the flag was doing real work), and 4 stay registered (two xyflow controls vs unlayered vendor CSS, mall panel lift vs renderer inline style, banner progress indicator vs Base UI inline style). Repo `importantDeclarations` 51 -> 34.
- **Registered exceptions**: global `--repl-*` tokens (11 names / 17 declarations), page-scope shared-token pins (89), overlay overrides (2, owner WI16/WI17), and the 44-name `@layer utilities` vocabulary with a per-class consumer inventory (10 zero-consumer entries kept as vocabulary debt, including the vendor-generated `react-flow__controls`).
- **Dead shell rules**: 28 zero-subject / zero-consumer rules removed from `styles.css` (old `report-demo-*` slots and legacy field/inspector/log/shortcuts classes; the report demo now uses `WorkbenchShell`). Seven zero-subject rules with same-named consumers were kept and registered.
- **Evidence**: before probe `wi15-probe-before-2026-12-19T07-55-10-373Z` / after `wi15-probe-after-2026-12-19T08-29-20-048Z`; 53-route surface, recursive closed rule matrix (1354 -> 1312 alternatives), 345 closed-set custom properties, synthetic subject pass with 100% `matches()` assertion, 0 unapproved computed differences. Ratchet tightened from `1597/23/51/1862/2602/0/0` to `1562/23/34/1862/2565/0/0`.
- **Contract**: `apps/playground/src/complex-pages/__tests__/replica-remaining-contract.test.ts` (12 tests) + helper/registry.

## Domain Renderer CSS Normalization (M1-WI12)

WI12 extends the renderer-default normalization to the domain renderer packages (`ai`, `mobile`, `scheduling`, `industrial`, `map`, `graph`, `pivot`, `dashboard`):

- **Wrapped into `@layer base` (11 files, one block each, `M1-WI12` header)**: `flux-renderers-ai/src/styles.css`, `flux-renderers-mobile/src/styles.css`, `flux-renderers-scheduling/src/{calendar/calendar,gantt/gantt,kanban/kanban,barcode-input/barcode-input}.css`, `flux-renderers-industrial/src/{styles,editor/styles}.css`, `flux-renderers-map/src/styles.css`, `flux-renderers-pivot/src/styles.css`, `flux-renderers-dashboard/src/styles.css`. Selectors, declaration values and order are preserved; files are prettier-formatted and the multi-line custom-property values (`--ai-sender-mono`, `--ai-md-mono`) are verified in the computed probe.
- **Graph**: `flux-renderers-graph/src/styles.css` already had one `@layer base` block; its 10 top-level unlayered rules were merged into that block in original order (no second block).
- **Exceptions**: `flux-renderers-scheduling/src/styles.css` stays an import-only manifest (`@import` inside a layer is dropped by browsers, so it must not be wrapped); `flux-renderers-scheduling/src/calendar/utils/calendar-print.css` stays unlayered as `keep-unlayered-registered` (owner: scheduling print; reason: moving its 14 print `!important` into `base` would invert important cascade order, print cannot be probe-proven and there is no host override path; count=14). `flux-renderers-3d` has no CSS (`checked-none`, canvas-drawn).
- **Consequence**: schema/consumer utilities and page skin now override these domain defaults per the cascade contract. Utility-competing probe subjects show the intended wins; a host-imported unlayered third-party sheet (`katex/dist/katex.min.css` for AI markdown math margins) now wins where it previously lost, which is the same cascade contract outcome and is recorded in the WI12 audit.
- **Contract**: `packages/ui/src/__tests__/domain-renderer-css-layering-contract.test.ts` pins the hardcoded 14-file discovery set, the single base block per wrapped file, the graph single block, the import-only manifest, the calendar-print unlayered 14-important budget, the WI3 allowlist identity, and negative fixtures (unlayered, media-nested unlayered, overreaching layer, multi-name statement, important increment, graph drift).
- **Handoff**: page compensation styles remain inventory-only for WI14/WI15; the print designer CSS belongs to WI13.
- **Evidence**: audit `docs/audits/style-system-refactor/wi12-domain-renderer-css.md`; ratchet tightened from `2221/39/93/1862/2602/0/0` to `1865/27/93/1862/2602/0/0` (only unlayered rules/files drop; calendar-print's 12 unlayered rules and the import manifest remain unlayered).

## Renderer CSS Layering Normalization (M1-WI11)

WI11 moved package-owned renderer defaults out of the unlayered origin into the cascade contract:

- **Migrated files**: `flux-renderers-form`, `flux-renderers-content` (incl. `diff-view/diff-view.css`), `flux-renderers-layout`, `flux-renderers-form-advanced` → `@layer base`; shared UI primitives `packages/ui/src/styles/table.css` and `mobile.css` → `@layer components`. Each file has exactly one `@layer` block with a `M1-WI11` header; selectors/values/order are preserved; the delivered files are prettier-formatted (whitespace-only differences) (only the wrapper and the documented `@import` relocation in content).
- **Not in scope**: `flux-renderers-mobile` belongs to WI12; `flux-renderers-data` has no private CSS; `flux-renderers-basic` was already layered (recorded only).
- **Consequence**: schema/consumer utilities and page skin now override these defaults per the cascade contract. Utility-competing probe subjects show the intended wins; page-level compensations remain inventory items for WI14/WI15 (not deleted here).
- **Exceptions**: `packages/flux-renderers-content/src/diff-view/diff-view.css` keeps its one registered `!important` (`grid-template-columns`, ≤640px media) inside `@layer base` with computed evidence; any further unlayered rule needs a registered exception with owner/reason/count.
- **Evidence**: computed probe matrix (243 top-level rules, 74 declared/97 consumed custom properties; 2,058,399 property comparisons; default-variant differences limited to the documented diff-view `.border-r` utility selector case and probe-relative wizard-status positions), visual compares with 6 baseline refreshes (5 approved improvements + 1 AA-equivalent), ratchet tightened from `2464/46/93/2083/2602/0/0` to `2221/39/93/1862/2602/0/0` (unlayered rules/files dropped; arbitrary utilities already reduced by WI7–WI10). Audit: `docs/audits/style-system-refactor/wi11-renderer-css-layering.md`.

## Cascade Layer Contract (M1-WI3)

Canonical order is single-sourced in `packages/theme-tokens/src/layers.css`: `@layer properties, theme, base, components, skin, utilities;` — `properties < theme < base < components < skin < utilities`. `properties` is Tailwind v4's internal fallback layer (generated `@property` fallback rules); it has no source-authored rules and may only appear in that order statement. Every other source `@layer ...;` order statement (single- or multi-name) is forbidden; only named `@layer <name> { ... }` blocks are legal. Entry points import `@nop-chaos/theme-tokens/layers.css` before Tailwind/UI/app CSS: `apps/playground/src/main.tsx` does so as its first import and `packages/flux-bundle/src/style.css` includes it before its other imports. External hosts follow the same order rule (see `docs/architecture/theme-compatibility.md`). Evidence snapshot: `docs/audits/style-system-refactor/wi3-cascade-layer-contract.md`; contract test: `packages/ui/src/__tests__/cascade-layer-contract.test.ts`.

| Layer        | Owner (source may write here)                                                                                                               | Allowed content                                                                                                           | Forbidden                                                                                                                                                                   |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `properties` | Tailwind v4 generator only                                                                                                                  | Tailwind internal `@property` fallback output                                                                             | Any source `@layer properties { ... }` block or source rule                                                                                                                 |
| `theme`      | Tailwind theme generation only                                                                                                              | Generated theme variables                                                                                                 | Any source `@layer theme { ... }` block (tokens remain in theme-tokens `@theme`/`:root`)                                                                                    |
| `base`       | Package-owned shipped defaults: any `packages/**/src/**/*.css`; historical app exception `apps/playground/src/styles-theme-utilities.css`   | Resets and package-owned shipped default layout/chrome                                                                    | Page/host skin; shared component default skins; `@layer base` in any other `apps/**` file                                                                                   |
| `components` | Shared UI only: `packages/ui/src/styles/**`; carrier `packages/ui/src/styles/components.css` imported by `packages/ui/src/styles/index.css` | Shared UI component default skins via `data-slot`, `data-variant`, `data-size`, `data-state`, ARIA hooks (WI7–WI9 target) | Renderer/designer or app CSS; host skin; `!important`; new unlayered component defaults                                                                                     |
| `skin`       | Apps/host only (`apps/**`; external host stylesheets)                                                                                       | Page/host skin scoped by page root/scope/theme attributes; token overrides; styling documented markers                    | Any `packages/**` source; `!important`; re-creating internal component structure                                                                                            |
| `utilities`  | Tailwind compiler output plus schema-node explicit `className`/`classAliases`                                                               | Highest-precedence node-level utilities                                                                                   | Source-authored `@layer utilities` except legacy debt `apps/playground/src/styles-theme-utilities.css` and `apps/playground/src/flow-designer-nodes.css` (must only shrink) |

### Component Default Skins, Precedence, And Migration

- Shared UI component defaults belong in `@layer components`, with `packages/ui/src/styles/components.css` as the canonical carrier. WI7–WI9 migrate shipped `cva()`/Tailwind class-table defaults there using stable `nop-*` marker classes plus component `data-slot`/`data-variant`/`data-size`/`data-state`/ARIA hooks. WI7 has migrated Button, ButtonGroup, Input, Textarea, InputGroup, Select, NativeSelect, Toggle, and ToggleGroup (see “Control Default Skin Migration (M1-WI7)”); do not add new default skins through `cva()` utilities — new default skins go into the carrier. Component renderers/designers keep package-owned shipped defaults in `@layer base`; page/host skin goes only to `@layer skin`.
- Precedence is decided by layer order, never by `!important`. `!important` must not be used for layer competition. After M2-WI26 the residual is a **terminal register** with exactly two categories: `terminal-adjudicated-keep` (12 page-skin rows re-registered from the retired `page-skin-approved-waiver` category, whose kept competition/inline/vendor-winner rules were probe-proven counterfactual losers when layered) and `normative-approved` (permanent non-debt registration: (a) the sanctioned accessibility reset `@media (prefers-reduced-motion: reduce)` in `packages/ui/src/styles/base.css`, the print stylesheet `@media print` in `packages/flux-renderers-scheduling/src/calendar/utils/calendar-print.css`, and (b) per-rule vendor-win residuals whose computed probe proves layering necessarily regresses the pre-migration winner). `@layer components` and `@layer skin` never contain `!important`. The allowlist only shrinks; any new file or new unlayered rule fails the contract test, and totals are ratcheted by WI2 `check:style-system-ratchet` at the terminal freeze `136/18/27/1841/2484/0/0` (tightened by the post-terminal remediation plan, 2026-12-20). The registered `!important` breakdown is terminal: 27 = 14 print (branch a) + 4 reduced-motion (branch a) + 9 branch (b) (designer-theme 4 + styles-theme-utilities 2 + spreadsheet 2 + diff-view 1); the 4 replication inline-winner flags were retired via the floating-panel token surface + page-schema gap alignment (audit C1/C2); any important outside this breakdown is a hard failure. **No new page-skin waiver will ever be accepted; out-of-register = hard fail; any keep requires a new approved plan.**
- Unlayered rules are not an owned layer. After the M2-WI26 terminal settlement the register IS the terminal state, not an open migration queue (`scripts/baselines/style-system-residual-baseline.json`, schemaVersion 2, audit `docs/audits/style-system-refactor/wi26-terminal-acceptance.md`): 20 rows, each with category/owner/reason/successor, reconciled row-by-row against live `collectStyleMetrics().byFile`. Out-of-register unlayered rules = 0 and out-of-register `!important` = 0 are hard failures; migration of a registered row requires an independently approved new plan. Fragility note (post-terminal audit C4): some kept-unlayered rules win by naming Tailwind utility classes in their selectors (e.g. `.repl-banner .text-rose-600`, `.repl-mall-titlecard .text-\[15px\]` in `replication.css`) — renaming those Tailwind classes silently flips the winner while the register still counts the row, so any such rename must re-adjudicate the affected register rows. New unlayered styles remain prohibited; any migration must preserve layer semantics and re-verify the WI1 baselines.
- Migration ownership: WI4 owns token single-source cleanup without changing layer ownership; WI7–WI9 own shared UI default skins via `components.css` and marker hooks; WI10–WI13 own renderer/designer shipped defaults in package `@layer base`; WI14–WI15 own host/page `@layer skin` and `!important` debt cleanup (allowlist shrinks only, WI2 metrics flat or lower); WI17 settles the residual baseline and makes the ratchet permanent. Every migration updates fixtures when an ownership boundary intentionally changes, re-runs the WI1 `style-system-baseline`/relevant replica visual compare green, and keeps exact live owners and the `!important` allowlist current in the WI3 audit snapshot.

## Control Size, Density And Field Typography Contract (M1-WI5)

> Evidence snapshot: [WI5 audit snapshot](../audits/style-system-refactor/wi5-control-density-contract.md). Token values live only in the bare `:root` of `packages/theme-tokens/src/styles.css`; the source-contract test is `packages/theme-tokens/src/control-size-contract.test.ts`; the field CSS mapping is owned with `docs/architecture/container-spacing-design.md` §Field Typography Tokens (M1-WI5). This work item freezes the minimum semantic token set and compatibility map: **no component class table, `default-spacing.css`, theme block, or visual value is migrated here.**

### Two independent axes

- **Geometry size** covers height, horizontal padding, icon, gap and radius. It uses the `--control-height-*`, `--control-padding-x*`, `--control-icon-size-*`, `--control-gap-*` and `--control-radius*` families.
- **Typography size** covers font-size, unitless line-height ratio and font weight. It uses the `--control-font-size-*`, `--control-line-height-*` and `--control-font-weight` families; field typography has its own `--field-*` / `--fieldset-legend-*` family.
- `sm` intentionally means different things on the two axes today (Button/Toggle sm geometry is `h-7` with compact 0.8rem type; Input/Select/NativeSelect sm uses `text-sm`). The contract keeps the axes separate so WI7–WI9 can migrate them without silently unifying the drift. Never infer typography from a geometry token name.

### Token registry

All values are ordinary CSS custom properties (no `!important`, no `@layer` change, no `@theme` entry). The only `var()` references are `var(--radius)` and `var(--radius-md)`; no `--spacing-*`/`--text-*`/`--font-*` scale reference and no numeric scale copy (`--padding-4`, `--gap-4`, `--text-14`, ...).

| Token                                | Value                         |
| ------------------------------------ | ----------------------------- |
| `--control-height-xs`                | `1.5rem`                      |
| `--control-height-sm`                | `1.75rem`                     |
| `--control-height-md`                | `2rem`                        |
| `--control-height-lg`                | `2.25rem`                     |
| `--field-textarea-min-height`        | `4rem`                        |
| `--control-padding-x`                | `0.625rem`                    |
| `--control-padding-x-compact`        | `0.5rem`                      |
| `--field-padding-x`                  | `0.75rem`                     |
| `--control-icon-size-xs`             | `0.75rem`                     |
| `--control-icon-size-sm`             | `0.875rem`                    |
| `--control-icon-size-md`             | `1rem`                        |
| `--control-gap-xs`                   | `0.25rem`                     |
| `--control-gap-md`                   | `0.375rem`                    |
| `--control-font-size-xs`             | `0.75rem`                     |
| `--control-font-size-sm`             | `0.875rem`                    |
| `--control-font-size-base`           | `1rem`                        |
| `--control-font-size-compact`        | `0.8rem`                      |
| `--control-line-height-xs`           | `calc(1 / 0.75)`              |
| `--control-line-height-sm`           | `calc(1.25 / 0.875)`          |
| `--control-line-height-base`         | `calc(1.5 / 1)`               |
| `--control-font-weight`              | `500`                         |
| `--field-label-font-size`            | `13px`                        |
| `--field-label-line-height`          | `1.4`                         |
| `--field-label-font-weight`          | `500`                         |
| `--field-label-padding-top`          | `6px`                         |
| `--field-message-font-size`          | `12px`                        |
| `--field-message-line-height`        | `1.4`                         |
| `--field-remark-font-size`           | `11px`                        |
| `--fieldset-legend-font-size`        | `0.875rem`                    |
| `--fieldset-legend-font-weight`      | `500`                         |
| `--control-border-width`             | `1px`                         |
| `--control-ring-width`               | `3px`                         |
| `--control-disabled-opacity`         | `0.5`                         |
| `--control-radius`                   | `var(--radius)`               |
| `--control-radius-compact`           | `min(var(--radius-md), 10px)` |
| `--selection-control-size`           | `1rem`                        |
| `--selection-control-radius`         | `4px`                         |
| `--selection-control-indicator-size` | `0.875rem`                    |
| `--radio-indicator-size`             | `0.5rem`                      |
| `--switch-width-sm`                  | `24px`                        |
| `--switch-height-sm`                 | `14px`                        |
| `--switch-width-md`                  | `32px`                        |
| `--switch-height-md`                 | `18.4px`                      |
| `--switch-thumb-size-sm`             | `0.75rem`                     |
| `--switch-thumb-size-md`             | `1rem`                        |

The three `--control-line-height-{xs,sm,base}` values are Tailwind v4 **unitless ratios** (`calc(1 / 0.75)`, `calc(1.25 / 0.875)`, `calc(1.5 / 1)`), not rem lengths, so overriding a single font-size still scales line-height. `text-[0.8rem]` has no explicit line-height today: there is deliberately no `--control-line-height-compact`. `--switch-thumb-size-*` is rem (`size-3`/`size-4`), while switch track width/height are the current px literals. `--control-border-width` is reused by selection controls; there is no duplicate `--selection-control-border-width`.

### Current component compatibility matrix (frozen, no visual change)

| Component                 | Size / state           | Height                                                                                                                                | Horizontal padding                                              | Typography                                                            | Icon / gap                                                        | Radius                                                                  |
| ------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | --------------------------------------------------------------------- | ----------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Button                    | xs / sm / default / lg | `h-6` = xs, `h-7` = sm, `h-8` = md, `h-9` = lg; icon-only `icon-xs`/`icon-sm`/`icon`/`icon-lg` use `size-6/7/8/9` as derived geometry | `px-2` xs = compact, `px-2.5` otherwise = `--control-padding-x` | `text-xs` xs, `text-[0.8rem]` sm, `text-sm` default/lg; `font-medium` | `size-3`/`size-3.5`/`size-4`; `gap-1` xs/sm, `gap-1.5` default/lg | `rounded-lg`; xs compact (10px); sm 12px exception                      |
| Input                     | sm / default           | `h-7` sm, `h-8` default; `file:h-6` derived                                                                                           | `px-2` sm = compact, `px-3` default = `--field-padding-x`       | `text-sm` sm, `text-base` then `md:text-sm` default                   | `ring-3`, `opacity-50`                                            | `rounded-lg` (no sm radius difference)                                  |
| Textarea                  | default                | `min-h-16` = `--field-textarea-min-height`                                                                                            | `px-2.5` = `--control-padding-x`                                | `text-base` then `md:text-sm`                                         | `ring-3`, `opacity-50`                                            | `rounded-lg`                                                            |
| Select (SelectTrigger)    | xs / sm / default      | `h-7` xs/sm, `h-8` default                                                                                                            | `pl-2.5` = `--control-padding-x`; `pr-2` private                | `text-sm` at every size                                               | `gap-1.5`; icon `size-4`                                          | `rounded-lg`; sm compact (10px)                                         |
| NativeSelect              | xs / sm / default      | `h-8` default, `h-7` sm/xs                                                                                                            | `pl-2.5` = `--control-padding-x`; `pr-8` private                | `text-sm` default/sm, `text-xs` xs                                    | icon `size-4`                                                     | `rounded-lg` default; sm compact; xs `rounded-md` formula               |
| Toggle                    | sm / default / lg      | `h-7`/`h-8`/`h-9`; `min-w-7/8/9` derived                                                                                              | `px-2.5` = `--control-padding-x`                                | `text-sm` default/lg, `text-[0.8rem]` sm; `font-medium`               | `size-3.5` sm, `size-4` fallback; `gap-1`                         | `rounded-lg`; sm 12px exception                                         |
| Tabs                      | list / trigger         | list `h-8`                                                                                                                            | trigger `px-1.5` private                                        | trigger `text-sm`, `font-medium`                                      | trigger `gap-1.5`, icon `size-4`                                  | list `rounded-lg`; trigger `rounded-md` formula                         |
| Checkbox / RadioGroupItem | default                | `size-4` = `--selection-control-size`                                                                                                 | —                                                               | —                                                                     | checkbox indicator `size-3.5`; radio dot `size-2`; border 1px     | checkbox square `rounded-[4px]`; checkbox circle / radio `rounded-full` |
| Switch                    | sm / default           | track `w-[24px] h-[14px]` / `w-[32px] h-[18.4px]`                                                                                     | —                                                               | —                                                                     | thumb `size-3` sm / `size-4` default                              | `rounded-full`                                                          |

### Drift / outlier register (explicitly frozen, not unified here)

- `Button/Toggle sm 0.8rem`: Button/Toggle sm uses `text-[0.8rem]` (`--control-font-size-compact`, inherits line-height) while `Input/Select/NativeSelect sm text-sm` uses the 0.875rem token pair. Unification belongs to WI8/WI9.
- `Input sm 8px vs Button/Toggle/Select sm 10px`: Input sm `px-2` maps to `--control-padding-x-compact`; Button/Toggle/Select sm use 10px `--control-padding-x`.
- `Input default 12px vs Button/Toggle/Select default 10px`: Input default `px-3` maps to `--field-padding-x`; Button/Toggle/Select default use 10px.
- `Select xs text-sm vs NativeSelect xs text-xs`: Select xs keeps `text-sm`; NativeSelect xs uses `text-xs`.
- `Button xs 10px`: compact radius is `min(var(--radius-md), 10px)`; `Button sm / Toggle sm 12px`: `rounded-[min(var(--radius-md),12px)]` is an independent exception. `NativeSelect xs / TabsTrigger` use `rounded-md calc(var(--radius) - 2px)` (10px) and must never be aliased to `--control-radius-compact`.
- `Input/Textarea mobile text-base vs md:text-sm`: below the `md` breakpoint they use base typography then sm; Select is always `text-sm`.
- `vertical padding` is not tokenized: Input `py-1`, Textarea `py-2`, Select `py-2`, NativeSelect `py-1`/`py-0.5`/`py-0`, and TabsTrigger `py-0.5` stay component-private for WI7/WI8.
- `compact and remark line-height inherit`: no `--control-line-height-compact` fake value; `text-[0.8rem]` has no explicit line-height, and the remark rule (`field-remark` / `field-label-remark`) sets no line-height. Both inherit by design.
- `component-private`: end/icon-inline paddings (`has-data-[icon=inline-end]:pr-2` / `pr-1.5`, `has-data-[icon=inline-start]:pl-2` / `pl-1.5`), Select/NativeSelect `pr-2` / `pr-8`, TabsTrigger `pl-1` / `pr-1`, Toggle `min-w-7/8/9`, Button `icon-only size-6/7/8/9`, Input `file:h-6`, and all vertical padding remain out of the token family and are handed to WI7/WI8; `--control-padding-x` does not claim to cover every padding.
- `out-of-M1-WI5-contract`: Badge geometry (WI8 successor) — `h-5` (20px), `rounded-4xl`, `px-2`, `gap-1`, `text-xs`, icon `size-3`, `ring-[3px]`; `focus-visible:ring-[3px]` is the same 3px focus value as `--control-ring-width` but Badge adoption is WI8.
- `out-of-M1-WI5-contract`: UI `Label`/`Field` typography (WI8/WI10 successor) — `Label text-sm leading-none font-medium`; `FieldLabel leading-snug`; `FieldTitle text-sm leading-snug font-medium`; `FieldLegend legend text-base / label text-sm / font-medium`; `FieldDescription text-sm leading-normal font-normal`. This is a separate UI label system, not the Flux renderer field token family.

### Density scope contract and non-goals

- Host/page may tune density by overriding `--control-*`, `--field-*`, `--fieldset-legend-*`, `--selection-*` and `--switch-*` in a **non-global host/page scope** (for example `.nop-theme-root`, a page root class such as `.at-root`, or an embedded widget root). The sanctioned carve-out is recorded in `docs/architecture/theme-compatibility.md` §Theme Token Single Source And Extension Contract (M1-WI4); global `:root` overrides remain forbidden, and shared base/radius/sidebar names remain forbidden. Do not duplicate values in theme blocks and do not use `!important`.
- There is no `data-density` attribute selector, runtime density switch, React prop, or schema field in this work item; density is CSS-variable scope only.
- `--space-*` keeps its exact 11-token layout-spacing role (including `--space-block-gap`). Field typography tokens are separate from spacing. Ordinary local padding/gap stays Tailwind utilities (no `--padding-4`/`--gap-4` scale copies, no `--spacing-*`/`--text-*` references, no new `--space-*`).
- This work item does not migrate Button/Input/Select/Toggle/Checkbox/Radio/Switch/Tabs/Badge class tables and does not touch `packages/flux-react/src/default-spacing.css`.

### Handoff

- **WI7–WI9:** replace the component class-table literals with these semantic tokens (in `@layer components` / marker hooks per the WI3 cascade contract), preserving the exact compat matrix and every drift listed above; use `--control-radius-compact` only for Button xs / Select sm / NativeSelect sm, never for the 12px or `rounded-md` exceptions.
- **WI10 (done):** `default-spacing.css` field literals are replaced with `var(--field-*)` / `var(--fieldset-legend-*)`, preserving selector scope and inherited line-height; the WI1 baselines were re-compared green without rebaselining. The exact mapping lives in `docs/architecture/container-spacing-design.md` §Field Typography Tokens (M1-WI5); evidence is in `docs/audits/style-system-refactor/wi10-field-typography-migration.md`.
- **WI8:** adopt Badge geometry and the UI `Label`/`Field` typography outliers if their design needs them; do not silently widen the WI5 token set.
- **WI17:** final debt/vocabulary closure. Until WI7–WI10 land, the tokens have no live consumers and visual behavior is unchanged (captured by the WI1 `style-system-baseline` and `airtable-replica-visual` compare in the audit snapshot).

## Non-Goals

- NOT a CSS-in-JS solution - aliases resolve to plain Tailwind classes
- NOT a replacement for semantic props - both serve different purposes
- NOT runtime theme switching - aliases are resolved at compile/render time

## Related Docs

- `docs/architecture/theme-compatibility.md` - CSS variables and host theming
- `docs/architecture/renderer-runtime.md` - Renderer props resolution
- `docs/architecture/renderer-markers-and-selectors.md` - DOM marker protocol
- `packages/ui/src/index.ts` - Authoritative UI component export list
- `packages/flux-core/src/index.ts` - `BaseSchema.classAliases` type
- `packages/flux-core/src/class-aliases.ts` - Resolution implementation

## Collapse 语义 trigger marker 契约（2026-08-16）

`collapse` 的 trigger 支持 schema 语义驱动（`tone`/`count`/`leading`，见 `docs/architecture/responsive-and-renderer-enhancements.md` D2）。**渲染器只发 marker，视觉全部归宿主 CSS**：

| Marker                                                         | 条件                            | 说明                                                                 |
| -------------------------------------------------------------- | ------------------------------- | -------------------------------------------------------------------- |
| `data-tone="<brand\|info\|warning\|danger\|success\|neutral>"` | item 声明 `tone`                | trigger 根属性，语义色（如 Sundial 分组头色调条）                    |
| `[data-slot="collapse-tone-bar"]`                              | 同上                            | 色调条占位（当前 `size-0.5 self-stretch`，宿主 CSS 自定义尺寸/颜色） |
| `[data-slot="collapse-count"]`                                 | item 声明 `count`（值或表达式） | 等宽计数（monospace 由宿主 CSS 控制）                                |
| `[data-slot="collapse-leading"]`                               | item 声明 `leading` region      | title 前自定义节点（图标等）                                         |

未声明语义字段时 trigger 结构与既有行为完全一致（向后兼容）。宿主 CSS 可按 marker 定制（Sundial 复刻页 `sundial-replica.css` 的 `.sd-section` 覆盖可用原生 marker 替代）。

## flux-test-server viewer/console token 对齐注（WT7，2026-11-30）

flux-test-server 的 report viewer 与 diagnostic console（`packages/flux-test-server`）不走 playground styles.css，其 shadcn token 真值是**单源** `src/theme/tokens.css`（light+dark 全 HSL 套；`[data-mode='dark']` 主机制 + `.dark` 别名），由 `build-console.mjs` 与 `build-report-viewer.mjs` 双管线拼接进 Tailwind `compile()` 输入。约定与全局一致：组件只用语义 utility（`bg-muted`/`text-destructive`…），硬编码 hex 禁止（flake-panel WT7 迁移后全清）；过渡动画只用 `flux-fade-in`/`flux-panel-transition` opt-in 类，`prefers-reduced-motion` 下硬降级。真实浏览器 getComputedStyle 是 token 值的唯一有效判据（happy-dom 自定义属性解析不完整，不作判据）。详见 flux-test-backend-design §10.7。

## flux-test-server viewer/console 视觉对标精修对齐注（WT10，2026-11-30）

WT10（plan `docs/plans/2026-11-30-wt10-visual-parity-polish-plan.md`，§Design Spec 为绑定规格）在不动 WT7 token 架构的前提下对 viewer/console 做**值与组件类**层的精修：①状态四色 token（`--status-pass/fail/timeout/flaky`，emerald/red/amber/violet 系，light+dark 双值，`@theme` 映射为 `bg-pass`/`text-fail` 等语义 utility）——行左缘 3px 色条（`.flux-status-edge[data-status]`）与徽标（`.flux-status-badge[data-status]`，12% 透明度色底 + 同色文字，✓✕ 判定标记为 CSS `::before` 内容，DOM 文本保持 verbatim 以守水合契约）；②5 级字阶（`flux-type-page-title/section/body/meta/code`，1.5rem/1rem/0.875rem/0.75rem/0.8125rem，标题行高 1.2 正文 1.5）；③交互类 vocabulary 扩充：`.flux-row-hover`（bg-muted/50 + 120ms，CSS `:hover` 伪类实现——水合零 mismatch 不变量下唯一合法 hover 通道）、`.flux-chip[data-tier]`/`.flux-tab-trigger[data-active]`（active 实底/其余 ghost，tier 由确定性 prerender 状态推导的 data 属性驱动）、`.flux-duration-bar[data-ramp]`（4px amber 三档比例时长条）、`.flux-call-dim`（call log 重复行淡显 60%）、`.flux-flake-tier-0..3`、`.flux-expand-transition`（150ms 折叠展开，reduced-motion 硬降级）。应用层 widget 面（viewer/console 非布局渲染器）不受 marker-class-only 约束，沿 @nop-chaos/ui + cn()；所有新类在 tokens.css 单源、双管线重建后生效。详见 flux-test-backend-design §10.9。
