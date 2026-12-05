import type { NormalizedOption } from './option-normalize.js';

interface SelectedEntry {
  value: string | number | boolean;
  label: string;
}

export const EMPTY_VALUES: unknown[] = [];

export function toArrayValue(value: unknown): (string | number | boolean)[] {
  if (Array.isArray(value)) {
    return value.filter(
      (item): item is string | number | boolean =>
        typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean',
    );
  }
  if (value === undefined || value === null || value === '') {
    return [];
  }
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return [value];
  }
  return [];
}

export function buildSelectedEntries(
  selectedValues: (string | number | boolean)[],
  options: NormalizedOption[],
  valueIndex?: Map<unknown, NormalizedOption>,
): SelectedEntry[] {
  // O(S+N) via the prebuilt value index; the find-chain was O(S×N) per value
  // change (plan 2026-09-29-6 R2-P12).
  const index = valueIndex ?? new Map(options.map((option) => [option.value, option]));
  return selectedValues.map((value) => {
    const match = index.get(value);
    return {
      value,
      label: match ? match.label : typeof value === 'string' ? value : String(value),
    };
  });
}

/** Pane windowing gate (plan 2026-09-29-6): below this, all options mount. */
export const TRANSFER_PANE_VIRTUAL_THRESHOLD = 200;
