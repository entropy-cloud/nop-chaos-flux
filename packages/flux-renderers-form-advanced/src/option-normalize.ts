import { projectOption, projectOptions } from '@nop-chaos/flux-core';

/**
 * valueKey/labelKey option normalization for the selection fields (transfer /
 * picker). The projection rules live in `@nop-chaos/flux-core`; this module
 * keeps the historical export surface and `{label,value,disabled?,raw}` shape.
 */
export interface NormalizedOption {
  label: string;
  value: string | number | boolean;
  disabled?: boolean;
  raw: unknown;
}

/**
 * Normalize an arbitrary candidate into the canonical {label,value} form.
 *
 * Resolution order for each option record:
 *  1. `valueKey` / `labelKey` (when declared) — explicit author mapping.
 *  2. `{label,value}` short-circuit — already-canonical records pass through.
 *  3. fallback `value` <- `value` ?? `id`, `label` <- `label` ?? `name` ?? `value`.
 *
 * Primitives (string/number/boolean) become `{label: String(v), value: v}`.
 */
export function normalizeOption(
  candidate: unknown,
  valueKey: string | undefined,
  labelKey: string | undefined,
): NormalizedOption | undefined {
  return projectOption(candidate, { valueKey, labelKey, includeRaw: true }) as
    | NormalizedOption
    | undefined;
}

export function normalizeOptions(
  options: unknown,
  valueKey: string | undefined,
  labelKey: string | undefined,
): NormalizedOption[] {
  return projectOptions(options, { valueKey, labelKey, includeRaw: true }) as NormalizedOption[];
}

/**
 * Resolve the display label for a currently-selected value, degrading gracefully
 * when the value is no longer present in the candidate set (picker-selection-mismatch
 * failure path): falls back to the raw value stringified, then to a placeholder.
 */
export function resolveSelectedLabel(
  selectedValue: unknown,
  options: NormalizedOption[],
  placeholder: string,
): string {
  if (selectedValue === undefined || selectedValue === null || selectedValue === '') {
    return placeholder;
  }

  if (Array.isArray(selectedValue)) {
    if (selectedValue.length === 0) {
      return placeholder;
    }
    return selectedValue
      .map((item) => resolveSelectedLabel(item, options, placeholder))
      .filter((label) => label !== placeholder)
      .join(', ');
  }

  const match = options.find((option) => option.value === selectedValue);
  if (match) {
    return match.label;
  }

  return typeof selectedValue === 'string' ? selectedValue : String(selectedValue);
}
