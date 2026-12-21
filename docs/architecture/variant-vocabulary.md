# Variant Vocabulary Normalization

> Status: active (rationale + compiler enforcement notes)
> Canonical vocabulary: `docs/references/widget-vocabulary.md` §4（variant/intent/level/size 受控词表、Button 13 值兼容例外、`danger` vs `destructive` 分层、Decision Rules 与长期目标词表）。本页保留动机、shadcn 案例与当前 compiler finite-value 校验现状；规范词表以规范页为准，本页不再维护平行取值表。

## Purpose

This document explains why Flux separates visual and semantic styling vocabulary in schema and UI component contracts, and records how the compiler enforces finite prop values today.

The short rule (normative definitions live in `docs/references/widget-vocabulary.md` §4):

- `variant` means **component-local visual form**.
- `intent` means **semantic action intent**.
- `level` means **passive status severity**.
- Business discriminants must use domain names such as `kind`, `case`, `branchKey`, or `discriminator`, not styling `variant`.

## Why This Needs A Rule

The word `variant` is overloaded in the current codebase:

- shadcn-style UI components use `variant` for cva visual branches.
- Flux public schema exposes `button.variant` and `tabs.variant`.
- Flow Designer toolbar previously used `variant: 'default' | 'accent' | 'danger'` and Report Designer toolbar previously used `variant: 'default' | 'primary' | 'danger'` for domain action semantics; both now use `intent`.
- `variant-field` uses `variant` as a business data discriminant in tests and examples.

These are different concepts. Keeping one field name for all of them makes authoring ambiguous and makes validator/editor metadata harder to reason about.

## How shadcn/ui Uses `variant`

shadcn/ui does not define one global `variant` enum. Each component owns its own cva variant vocabulary. Representative upstream-style Button vocabulary is:

```ts
type ButtonVariant = 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link';
```

Important points:

- `default` is the filled primary-looking button because it uses the theme `primary` token.
- shadcn itself does not use `variant="primary"` for Button; Flux extends the copied component with a schema-facing `primary` main-action variant (cva entry annotated as the schema-facing convention) — the live compatibility set is owned by `docs/references/widget-vocabulary.md` §4.
- shadcn uses `destructive`; Flux keeps `destructive` (shadcn-facing) and additionally registers `danger` (schema-facing, AMIS `level`-mapped). Both render the destructive visual — the mapping is deliberate dual-track, not drift; the layering rule lives in `widget-vocabulary.md` §4.
- Other components may have different variant sets, for example Alert commonly has only `default | destructive`.
- Local projects may extend copied shadcn components, but that does not make the added values globally valid.

Representative current `@nop-chaos/ui` examples (non-normative inventory of UI/private values):

| Component                              | Current UI/private variant values                                                                                                                                                                                                           | Public schema status                                             |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `Button`                               | `default`, `primary`, `destructive`/`danger`, `outline`, `secondary`, `ghost`, `link`, `info`, `success`, `warning`, `light`, `dark` (13-value union: 6 shadcn-inherited + Flux schema-facing extension; `danger` ≡ `destructive` visually) | Public through `button.variant`                                  |
| `TabsList`                             | `default`, `line`                                                                                                                                                                                                                           | Public through `tabs.variant`                                    |
| `Badge`                                | `default`, `destructive`, `outline`, `secondary`, `ghost`, `link`, `success`, `warning`                                                                                                                                                     | UI-private; Flux schema should prefer `level` for passive status |
| `Alert`                                | `default`, `destructive`                                                                                                                                                                                                                    | UI-private unless an alert renderer exposes it explicitly        |
| `DropdownMenuItem` / `ContextMenuItem` | `default`, `destructive`                                                                                                                                                                                                                    | UI-private action item visual branch                             |
| `SidebarLayout`                        | `sidebar`, `floating`, `inset`                                                                                                                                                                                                              | UI-private layout mode                                           |
| `FieldLegend`                          | `legend`, `label`                                                                                                                                                                                                                           | UI-private rendering mode                                        |

## Naming Vocabulary

The normative naming matrix (which field name to use for visual form, action semantics, passive status, size/density, layout mode, business discriminant) is maintained only in `docs/references/widget-vocabulary.md` §4. Do not duplicate or diverge from that matrix here.

## Normative Rules

### 0. Current Enforcement Status

This section records live compiler enforcement; accepted token values and their normative rules are owned by `docs/references/widget-vocabulary.md` §4.

Current compiler baseline:

- `validateSchema(...)` and compile diagnostics validate statically knowable renderer prop values against registered `propContracts.shape` `literal` / `union` / primitive / array / object constraints.
- `button.variant: "primary"` is a valid public value (the 13-value compatibility set) and compiles without diagnostics; values outside the 13-value union (e.g. `"totally-bogus"`) emit `invalid-property-value`.
- Dynamic expressions such as `button.variant: "${expr}"` and source-shaped authored values are intentionally skipped by compile-time finite-value validation because their runtime result is not statically knowable.
- Invalid finite prop values are skipped from prop lowering the same way error-severity unknown properties are skipped, so compile output does not silently normalize unsupported authored values into renderer props.

Relevant implementation baseline:

- `packages/flux-compiler/src/schema-compiler/shape-validation-utils.ts` uses `propContracts` to build accepted key sets.
- `packages/flux-compiler/src/schema-compiler/shape-validation.ts` reports both unknown keys and invalid finite prop values, while still invoking renderer-owned `schemaValidator` hooks for nested/domain-specific validation.
- `packages/flux-compiler/src/schema-compiler/flux-value-shape-validation.ts` is the reusable `FluxValueShape` validator shared by ordinary renderer props and host capability args.
- `packages/flux-renderers-basic/src/basic-renderer-definitions.ts` declares `button.variant` and `tabs.variant` as finite unions consumed by validation.

### 1. Do Not Create A Global `variant` Enum

`variant` is component-local: a value valid for one component is not automatically valid for another. This is why the naming matrix and accepted values live per contract in `widget-vocabulary.md` §4 rather than in one global enum.

### 2. Button Variants: AMIS Compatibility Set

The live public `button.variant` contract intentionally keeps the full 13-value AMIS-compatible set, including `primary` and the schema-facing `danger` alias; the exact list, mapping rationale, and migration target are owned by `widget-vocabulary.md` §4. This compatibility set is enforced by the compiler finite-value baseline in §0 above.

### 3. Use `intent` For Toolbar Action Contracts

Toolbar/workbench buttons express semantic action roles (save, delete, publish, export, retry) through `intent` with the `neutral/primary/danger/warning/success/info` vocabulary owned by `widget-vocabulary.md` §4. Flow Designer and Report Designer toolbar schemas use `intent` instead of semantic `variant` values. Migration decisions follow the canonical Decision Rules; this document no longer carries a parallel migration value table.

### 4. Use `level` For Passive Visual Status

Badges, status pills, alert summaries, and non-action visual messages carry passive severity through `level` (`info/success/warning/danger`, canonical owner `widget-vocabulary.md` §4).

Rationale for scope exceptions (non-normative notes preserved here):

- Action/runtime notification APIs currently use host notification levels `info | success | warning | error`, not visual status `danger`. This includes `showToast.args.level` and `RendererEnv.notify(...)`; do not silently rewrite notification `error` to `danger` unless that API is intentionally migrated.
- Compiler, validation, and diagnostics APIs use diagnostic severity words such as `error` and `warning`. Do not translate diagnostic `error` to visual `danger` inside diagnostics contracts. If a visual renderer displays diagnostics as badges or pills, that renderer may map diagnostic severity to its own visual `level` vocabulary at the display boundary.

### 5. Keep `danger` And `destructive` At Different Layers

Lexical layering and the `button.variant: "danger"` registered alias are normative in `widget-vocabulary.md` §4. Rationale: `danger` is the Flux semantic/status word (`intent`/`level`), `destructive` is the shadcn-compatible visual variant value, and mapping between them belongs inside renderer/UI adapter code.

### 6. Do Not Use Styling `variant` For Business Data Shape

Discriminated value editors, object unions, and domain cases use domain-specific names (`kind`, `case`, `branchKey`, `activeKind`, `detectKindAction`) rather than styling `variant`; see `widget-vocabulary.md` §4. The renderer named `variant-field` is historical terminology for a union-like field renderer; inside values and future APIs prefer domain-specific discriminants.

## Decision Rules

The ordered Decision Rules (visual branch → `variant`; action meaning → `intent`; passive severity → `level`; shape/business discrimination → domain name; structural layout → `mode`/`layout`/`placement`) are maintained only in `docs/references/widget-vocabulary.md` §4.

## Current Target Vocabulary

The long-range authoring target vocabulary (component-local `variant` target sets, `ActionIntent`, `StatusLevel`) and its relationship to the live `button.variant` 13-value compatibility set are owned by `docs/references/widget-vocabulary.md` §4. This page no longer carries a separate target table.

## Related Files

- `docs/references/widget-vocabulary.md` — canonical schema-property vocabulary (including variant/intent/level rules).
- `packages/ui/src/components/ui/button.tsx` - current shadcn-compatible Button variant source.
- `packages/ui/src/components/ui/tabs.tsx` - current TabsList variant source.
- `packages/flux-renderers-basic/src/schemas.ts` - public `button.variant` and `tabs.variant` schema contracts.
- `packages/flux-compiler/src/schema-compiler/shape-validation.ts` - current schema structural diagnostics path.
- `packages/flux-compiler/src/schema-compiler/shape-validation-utils.ts` - accepted-key metadata usage for `propContracts`.
- `docs/references/flux-json-conventions.md` - JSON authoring naming conventions.
- `scripts/analyze-variant-vocabulary.mjs` - current repository scanner for `variant` definitions and usages.
