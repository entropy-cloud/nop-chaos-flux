# 100 Condition-Builder SelectValue Renders Raw Operator Token (notion case 07 live drift)

## Problem

The condition-builder condition row's operator trigger rendered the internal
token `select_equals` instead of the user-visible label (「等于」). Discovered
via the notion-replica-interactions filter builder (E3 Wave 13 Phase 1):
flux case 07 and the old Playwright oracle both red with the same live
signature (registered in `docs/testing/e2e-baseline-ledger.md` 2026-11-23
增补节). The field dropdown itself correctly offered and kept 「状态」 — that
half of the recorded symptom was an assertion artifact: `FieldSelect` renders
the chosen label into a combobox `<input>` value, which never appears in the
builder's `textContent`.

## Diagnostic Method

- Reproduced live on the playground notion-database page: added a condition,
  opened the field combobox (all four fields incl. 「状态」 present and
  selectable), then read the operator trigger DOM —
  `<span data-slot="select-value">select_equals</span>`.
- Inspected
  `packages/flux-renderers-form-advanced/src/condition-builder/operator-select.tsx`:
  `Select` root received only `value`/`onValueChange`.
- Decisive evidence: `@base-ui/react` `SelectRoot.d.ts` (v1.3.0) — the
  `items` prop doc states "When specified, `<Select.Value>` renders the label
  of the selected item instead of the raw value". Without it, Base UI falls
  back to the raw value string.

## Root Cause

`OperatorSelect` (and the same latent pattern in `ValueInput`'s single-value
`Select`) did not pass the `items` map to the Base UI `Select` root, so
`SelectValue` rendered the raw internal op token instead of the operator
label.

## Fix

- `operator-select.tsx`: pass
  `items={Object.fromEntries(operators.map((op) => [op.value, op.label]))}`.
- `value-input.tsx`: same `items` map for the option `Select` (latent
  identical defect whenever option label ≠ value).

## Tests

- `packages/flux-renderers-form-advanced/src/condition-builder/operator-select.test.tsx`
  (discriminating regression): asserts the Select root receives the full
  value→label items map; red before the fix (no `items` passed), green after.
- Dual-engine proof (flux case 07 + old Playwright oracle): tracked in E3
  Wave 13 plan `docs/plans/2026-11-24-e3-batch-migration-wave13-plan.md`
  Phase 1; see ledger closure note for the rerun record.

## Notes

- Field-dropdown half of the recorded symptom needed no product fix; the flux
  twin's whitebox assertion was refined to read the combobox input value and
  the op/value trigger user-visible text (and to fail on any internal
  `select_*` token in the op display), which is a strictly stronger
  assertion than the original `textContent` scan.
