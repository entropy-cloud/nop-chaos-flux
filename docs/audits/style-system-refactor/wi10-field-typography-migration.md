# M1-WI10 Field Typography Migration Audit

> Plan: [m1-wi10-field-typography-migration-plan.md](../../plans/style-system-refactor/m1-wi10-field-typography-migration-plan.md)
> Roadmap: `docs/roadmaps/style-system-refactor-roadmap.md` M1-WI10
> Related: [WI5 control density contract](wi5-control-density-contract.md), [WI9 overlay family convergence](wi9-overlay-family-convergence.md)
> Executor: `wi10-executor` · Date: 2026-12-18

## 1. Result Summary

- `packages/flux-react/src/default-spacing.css` field typography now consumes the WI5 `--field-*` / `--fieldset-legend-*` tokens: label size/weight/line-height, horizontal label `padding-top`, error/hint/description message size/line-height, remark size (no line-height), legend size/weight.
- Selectors, `@layer base`, spacing rules, colors and every other declaration are byte-identical; only the migrated declaration values changed.
- Renderer CSS inventory found **no** field value that is exactly a WI5 token **with the same semantics**, so no renderer CSS changed. The 0.875rem field errors, 500/600 labels, item labels and loading text are registered as WI11 handoff (migrating them to the 12px message token would change visuals).
- Computed real-browser probe: 10 subjects / 17,390 property values, **0 differences** (identical `dataHash` before/after).
- Both visual specs compare exit 0 with **no PNG or threshold change** (all token values equal the literals they replaced).
- Ratchet unchanged at `2464/46/93/1862/2602/0/0` (no growth, no decline, baseline untouched).
- Full verification: `pnpm typecheck`, `build`, `lint`, `test`, `check` all exit 0.

## 2. `default-spacing.css` Inventory And Disposition

File: `packages/flux-react/src/default-spacing.css` (only this file changed in Phase 1).

| Rule / selector                                                        | Property / value                                                                | Disposition                                                                                      | Successor |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | --------- |
| `.nop-field [data-slot='field-label']`                                 | `font-size: 13px`                                                               | **Migrated** → `var(--field-label-font-size)`                                                    | —         |
| `.nop-field [data-slot='field-label']`                                 | `font-weight: 500`                                                              | **Migrated** → `var(--field-label-font-weight)`                                                  | —         |
| `.nop-field [data-slot='field-label']`                                 | `line-height: 1.4`                                                              | **Migrated** → `var(--field-label-line-height)`                                                  | —         |
| label-left / label-right `[data-slot='field-label']`                   | `padding-top: 6px`                                                              | **Migrated** → `var(--field-label-padding-top)`                                                  | —         |
| `.nop-field [data-slot='field-error']`                                 | `font-size: 12px` / `line-height: 1.4`                                          | **Migrated** → `var(--field-message-font-size)` / `var(--field-message-line-height)`             | —         |
| `.nop-field [data-slot='field-hint'], [data-slot='field-description']` | `font-size: 12px` / `line-height: 1.4`                                          | **Migrated** → same message tokens                                                               | —         |
| `[data-slot='field-remark'], [data-slot='field-label-remark']`         | `font-size: 11px`                                                               | **Migrated** → `var(--field-remark-font-size)`; no line-height added (inherits)                  | —         |
| `.nop-fieldset legend`                                                 | `font-size: 0.875rem` / `font-weight: 500`                                      | **Migrated** → `var(--fieldset-legend-font-size)` / `var(--fieldset-legend-font-weight)`         | —         |
| `.nop-fieldset legend`                                                 | `padding: 4px var(--space-field-label-gap)`                                     | **Registered, not migrated** — layout literal, no WI5 typography token; minting one is forbidden | WI11/WI17 |
| `.nop-field [data-slot='field-required']`                              | `margin-left: 2px`                                                              | **Registered, not migrated** — no semantic token exists                                          | WI11/WI17 |
| `.nop-node-error`                                                      | `font-size: 0.75rem; line-height: 1rem; gap: 0.375rem; padding: 0.25rem 0.5rem` | **Registered, not migrated** — node error surface is not the field typography family             | WI11/WI17 |
| `.nop-node-error [data-slot='node-error-retry']`                       | `font-size: 0.6875rem; line-height: 1rem; padding-inline: 0.25rem`              | **Registered, not migrated** — same reason                                                       | WI11/WI17 |
| field colors                                                           | `color: var(--nop-field-error, #b53b2c)`, `hsl(var(--muted-foreground))`        | **Kept** — colors are out of WI10 scope; the local fallback is a host-compat contract            | WI14/WI15 |
| horizontal label width                                                 | `width: var(--field-label-width, auto)`                                         | **Kept** — host-provided custom property with `auto` fallback; no token exists                   | WI11/WI17 |

## 3. Renderer CSS Recursive Inventory

Scan: every `packages/flux-renderers-*/src/**/*.css` (recursive), grepping `-error`, `-label`, `-hint`, `-remark`, `legend` and field-adjacent `font-size` / `font-weight`. Rule applied: migrate only when the value is exactly a WI5 token **and** the semantics match; otherwise register.

| File                                                  | Rule                                                                              | Value                                           | Disposition                                                                                                                                                   |
| ----------------------------------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `flux-renderers-form/src/styles.css`                  | `[data-slot='select-error']`                                                      | `font-size: 0.875rem`                           | **Register → WI11.** Equals `--fieldset-legend-font-size` numerically, different semantics (error message); the message token is 12px → would change visuals. |
| `flux-renderers-form/src/styles.css`                  | `[data-slot='radio-group-error']`, `[data-slot='checkbox-group-error']`           | `font-size: 0.875rem`                           | **Register → WI11.** Same reasoning; destructive color stays untouched.                                                                                       |
| `flux-renderers-form/src/styles.css`                  | `[data-slot='checkbox-label']`                                                    | `font-weight: 500`                              | **Register → WI11.** Value equals `--field-label-font-weight`/`--control-font-weight` but it is an option label, not the field label.                         |
| `flux-renderers-form/src/styles.css`                  | `[data-slot='switch-label']`                                                      | `font-weight: 600`                              | **Register → WI11.** No WI5 token.                                                                                                                            |
| `flux-renderers-form/src/styles.css`                  | `[data-slot='radio-group-item-label']`, `[data-slot='checkbox-group-item-label']` | `font-weight: 500`                              | **Register → WI11.** Item labels, not field labels.                                                                                                           |
| `flux-renderers-form/src/styles.css`                  | `[data-slot='radio-group-loading']`, `[data-slot='checkbox-group-loading']`       | `font-size: 0.875rem`                           | **Register → WI11.** No semantic field token.                                                                                                                 |
| `flux-renderers-form/src/styles.css`                  | `.nop-markdown h1/h2/h3/pre/code`                                                 | `1.5/1.25/1.125rem`, `0.8125rem`, `0.85em`      | **Checked, none.** Markdown preview content typography, not field chrome.                                                                                     |
| `flux-renderers-layout/src/styles.css`                | wizard/steps/collapse text incl. `[data-slot='wizard-step-error']`                | `0.75rem`–`0.875rem`                            | **Checked, none.** Wizard/steps/collapse text is not the field family (plan's explicit scope note).                                                           |
| `flux-renderers-form-advanced/src/styles.css`         | markdown editor headings/pre/code                                                 | `1.375/1.1875/1.0625rem`, `0.8125rem`, `0.85em` | **Checked, none.** Editor/markdown content, no field label/hint/error/remark/legend.                                                                          |
| `flux-renderers-ai/src/styles.css`                    | `[data-slot='ai-chat-error']` and chat text                                       | `0.875rem`, `0.8125rem`, …                      | **Register (no action).** AI conversation surface, not Flux field chrome.                                                                                     |
| `flux-renderers-industrial/src/styles.css`            | `.nop-scada-canvas-error`                                                         | `font-size: 0.875rem`                           | **Register (no action).** Canvas error overlay, not field chrome.                                                                                             |
| `flux-renderers-industrial/src/editor/styles.css`     | `.nop-scada-editor-field-error`, `.nop-scada-editor-group-label`                  | `font-size: 11px`                               | **Register (no action).** Equals `--field-remark-font-size` numerically but is an error/group label in the SCADA editor, not a field remark.                  |
| `flux-renderers-map/src/styles.css`                   | `[data-slot='map-error']`                                                         | `font-size: 0.875rem`                           | **Register (no action).** Map error state, not field chrome.                                                                                                  |
| `flux-renderers-scheduling/src/calendar/calendar.css` | `.nop-batch-scheduler-error`, `.nop-batch-scheduler-label`                        | `12px`, `13px`                                  | **Register (no action).** Scheduling UI; equal values but unrelated semantics.                                                                                |
| `flux-renderers-content/src/diff-view/diff-view.css`  | diff text sizes                                                                   | `11px`–`14px`                                   | **Checked, none.** Diff viewer content.                                                                                                                       |
| `flux-renderers-graph/src/styles.css`                 | node label                                                                        | `13px`                                          | **Checked, none.** Graph node label.                                                                                                                          |
| `packages/ui/src/styles/*`                            | UI `Label` / `Field` typography (e.g. `text-sm leading-none font-medium`)         | Tailwind utilities                              | **Out of scope** per plan Non-Goals: separate UI label system recorded by WI8; successor WI11/WI17.                                                           |

No renderer CSS file was modified (`git diff` shows only `default-spacing.css` for CSS sources).

## 4. Contract Tests

| Test file                                                              | Change                                                                                                                                                                                                                                                                                                                                                                   | Result                            |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------- |
| `packages/flux-react/src/__tests__/default-spacing-contract.test.ts`   | Added a `field typography token contract (M1-WI10)` describe: exact `var(--field-*)` consumers, 2 message-token consumers (error rule + combined hint/description rule), absence of all migrated literals (`13px/12px/11px/0.875rem/1.4/6px/500`), registered residuals still present, remark rule still has no `line-height`. Existing structural assertions untouched. | 8/8 pass                          |
| `packages/theme-tokens/src/control-size-contract.test.ts`              | Field compatibility describe tightened from literal-or-token to exact `var(--token)` form; added negative assertions (wrong token and literal both rejected). Token registry value assertions untouched.                                                                                                                                                                 | 13/13 in file; package 43/43 pass |
| `packages/theme-tokens/src/__tests__/control-size-contract-helpers.ts` | `hasCssLiteralOrToken` → `hasCssToken` (exact `var(--token)` only). No ruler copy.                                                                                                                                                                                                                                                                                       | typecheck/lint clean              |
| Other tests                                                            | None needed: full `pnpm test` exposed no other failure (the plan's named list is covered; no sonner rerun was required).                                                                                                                                                                                                                                                 | full suite exit 0                 |

## 5. Computed Probe (Real Browser)

Method (temporary, deleted before delivery):

- Temporary `apps/playground/src/wi10-probe-mount.tsx` + `wi10-probe-route.tsx` registered on the `#/wi10-probe` domain route (both registration edits reverted; files deleted). The mount is a plain form with no replica/page skin roots, so the `linear-replica.css` field-label color override and the `bisheng-replica.css` `.nop-field > span` 12px override are **not** in effect (they are scoped under `.ln-root/.ln-dialog` and `.bs-inspector-body`). No page-level selector override is in the probe path; no allowlist entry was needed.
- Subjects (10): label default/top, label left, label right, required marker, error, hint, description, field remark, label remark, fieldset legend. The hint subject uses a direct `FieldFrame` because the schema `hint` region does not resolve a plain string in this runtime; hint is only visible while focused.
- Property set: every enumerable `getComputedStyle` property plus every `--tw-*` custom property discovered in the document stylesheets and inline styles (86 names at capture), stable-sorted. Allowlist: **none**.
- Driver: `_tmp/wi10-probe.mjs` (flux-test-server launcher → headless Chrome, fresh Vite dev server `http://127.0.0.1:4317`). Evidence: `_tmp/wi10-computed-{before,after}.json` + `.meta.json` (gitignored, not delivered).

| Phase  | runId                                              | Captured at              | gitHead                                    | sourceHash (56 files)                                              | dataHash                                                           | Subjects / property values |
| ------ | -------------------------------------------------- | ------------------------ | ------------------------------------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------ | -------------------------- |
| before | `2026-12-18T16-08-00-070Z-wi10-field-probe-before` | 2026-12-18T16:08:02.472Z | `4c830dae08f628b45c580a49c4f6d839da85d138` | `4abac5eff107642afca3e434a08a148212bf4dc7a37702f999daaa9caf32d6f4` | `d571e4ea698a09886463a80880f5dec83eb1c773869934a78ff61aebe04abcf1` | 10 / 17,390                |
| after  | `2026-12-18T16-14-34-368Z-wi10-field-probe-after`  | 2026-12-18T16:14:54.888Z | `4c830dae08f628b45c580a49c4f6d839da85d138` | `56daf52311263a937ba26bf4916d110dc500ce214b175d73d86ca5460f62b32e` | `d571e4ea698a09886463a80880f5dec83eb1c773869934a78ff61aebe04abcf1` | 10 / 17,390                |

Result: **0 diffs** over all 17,390 property values; identical `dataHash`. Sample before values: label 13px/500/18.2px, horizontal padding-top 6px, error/hint/description 12px/16.8px, remark 11px (inherited line-height), legend 14px/500. The after run is on the final CSS source; the sourceHash difference is exactly the migration.

## 6. Visual Compare

Fresh managed dev server `http://127.0.0.1:4317`; `node packages/flux-test-server/dist/cli.js run --spec <spec> --base-url http://127.0.0.1:4317 --timeout 180000 --visual compare`.

| Spec                                                  | runId                                              | Result                      |
| ----------------------------------------------------- | -------------------------------------------------- | --------------------------- |
| `tests/e2e/flux/style-system-baseline.flux-spec.ts`   | `2026-12-18T16-32-58-391Z-style-system-baseline`   | exit 0, 1 passed (59,899ms) |
| `tests/e2e/flux/airtable-replica-visual.flux-spec.ts` | `2026-12-18T16-34-09-149Z-airtable-replica-visual` | exit 0, 1 passed (8,174ms)  |

No PNG was written or modified and no threshold changed (`compare` never writes baselines; `git status tests/e2e/` is clean).

## 7. Style Ratchet

`node scripts/check-style-system-ratchet.mjs` and `--json` exit 0:

`unlayeredCssRules=2464 unlayeredCssFiles=46 importantDeclarations=93 arbitraryUtilityTokens=1862 literalColorTokens=2602 duplicateGlobalTokenNames=0 duplicateGlobalTokenExtraDefinitions=0`

Identical to the pre-change baseline (`2464/46/93/1862/2602/0/0`): no growth, no decline, so `--update-baselines` was **not** run and the baseline note is untouched.

## 8. Full Verification

| Command          | Result                                        |
| ---------------- | --------------------------------------------- |
| `pnpm typecheck` | exit 0 — 49/49 turbo tasks                    |
| `pnpm build`     | exit 0 — 49/49 turbo tasks                    |
| `pnpm lint`      | exit 0 — 49/49 turbo tasks after script chain |
| `pnpm test`      | exit 0 — 93/93 turbo test tasks               |
| `pnpm check`     | exit 0 — full static-check chain              |
| ratchet          | exit 0 — metrics unchanged (see §7)           |
| visual compare   | exit 0 both specs (see §6)                    |

Host prerequisite check: the compiled playground artifact `apps/playground/dist/assets/index-CVbUZyjP.css` contains both the token definitions (`--field-label-font-size:13px`, `--fieldset-legend-font-size:.875rem`) and their `var(...)` consumers, proving the host Tailwind input imports `@nop-chaos/theme-tokens/styles.css` (no fallback literal masks the migration; `flux-react` does not depend on theme-tokens directly).

## 9. Residuals And Handoff

- Registered residuals in `default-spacing.css`: legend `padding: 4px`, `field-required` `margin-left: 2px`, `.nop-node-error` typography/retry, field colors and the `--field-label-width` `auto` fallback (no WI5 semantic token; minting forbidden) → WI11/WI17.
- Renderer-private field typography (form 0.875rem errors, 500/600 labels, item labels, loading) → **WI11** renderer/basic control normalization; values differ from the WI5 field token family and migrating them now would change visuals.
- UI `Label`/`Field` typography stays a separate UI label system (WI8 record) → later UI field migration (WI11/WI17) if adopted.
- No new token, no token value change, no layer change, no `!important`, no dependency/lockfile change.

## 10. Deviations

- None against Phases 1–3. The probe hint subject is rendered through a direct `FieldFrame` (documented in §5) because the schema `hint` region does not resolve a plain string; the CSS under test is the same live rule.
