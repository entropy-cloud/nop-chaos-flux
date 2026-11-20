# 100 field engagement gate: unarmed programmatic focus fell back to validate-on-blur

Date: 2026-11-21
Discovered in: E3 Wave 9 batch migration (plan `docs/plans/2026-11-20-e3-batch-migration-wave9-plan.md`), disclosed independently by BOTH engines (flux-test driver and Playwright oracle) on `complex-pages-interaction-state` "form-wizard: picker opens on a real pointer click".

## Symptom

On the form-wizard demo, the FIRST real pointer click on the step-2 department picker trigger did not open the picker: the trigger's `aria-expanded` stayed `false`. A SECOND click worked. Playwright's oracle run failed with the same signature ("real pointer click must open the picker"), so this was a live product regression, not an engine artifact.

## Root cause (two layers)

1. **Plan 550's engagement gate arms per-element via React `onFocus`.** A control focused programmatically (APG wizard step-entry focus) that is blurred without a real gesture on it must skip `touchField` + blur-validation, because the inserted required error shifts the layout between pointerdown and pointerup and swallows the in-flight click on another control.
2. **The arming event never fires for base-ui triggers.** `ComboboxPrimitive.Trigger` consumes `focusin` for its own open-state management; React's delegated `onFocus` (and even a synthetic bubbling `focusin` dispatch) does not reach `createFieldHandlers.onFocus`, so the per-element engagement entry is missing at blur time. The old fallback `controlEngagement.get(target)?.engaged ?? true` treated "unknown" as engaged → silent blur ran blur-validation → `角色不能为空` inserted mid-press → the click never landed. The plan-550 defect was back.

Diagnosis path: in-page event capture (`pointerdown`/`blur` order), DOM node-stamp identity checks (no remount), temporary module instrumentation (which revealed `onFocus` never fired while `onBlur` did — the asymmetry that pinned base-ui's focusin consumption), plus a direct `.focus(); .blur()` probe reproducing the error without any pointer at all.

## Fix

`packages/flux-renderers-form/src/field-utils/field-handlers.tsx`: keep the per-element gate, and add a module-level **native gesture trail** — capture-phase `focus`/`pointerdown`/`keydown` listeners on `document`. When a blur target has NO engagement entry (React arming was bypassed), the verdict defers to the trail instead of defaulting to "engaged":

- blur target not the natively-focused element → unknown territory, never suppress (unchanged);
- a real gesture landed within the control since its focus → engaged, validate;
- programmatic focus, then a gesture elsewhere (the wizard case) or no gesture at all → silent blur, skip touch + validate.

## Tests

`packages/flux-renderers-form/src/__tests__/field-blur-native-trail.test.tsx` (4 discriminating cases):

1. programmatic focus + blur, no gesture → no touch/validate;
2. programmatic focus + pointerdown on ANOTHER control + blur (the wizard picker click) → no touch/validate;
3. programmatic focus + pointerdown on the control itself → touch/validate run;
4. target the trail never saw focused → still validates (unknown never suppresses).

## Protection

The migrated e2e spec `tests/e2e/flux/complex-pages-interaction-state.flux-spec.ts` pins the full chain (real click → picker opens → rows render → pick → value writeback) on the flux engine; the Playwright oracle red (same signature) is resolved by the same product fix, re-verified by the batch-9 oracle run recorded in the design-doc §5.5 ledger.
