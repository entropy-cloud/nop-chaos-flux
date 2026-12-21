import { getIn } from './utils/path.js';

export type OptionFieldLookup = 'property' | 'path';

export interface ReadOptionFieldOptions {
  lookup?: OptionFieldLookup;
}

/**
 * Read one option field from a candidate record.
 *
 * The default `'property'` lookup reads the literal key (dotted keys are not
 * paths). `'path'` keeps the `getIn` dotted-path semantics used by tree and
 * table option consumers. Present-but-undefined properties stay undefined —
 * callers decide whether presence means "do not fall back".
 */
export function readOptionField(
  record: unknown,
  key: string,
  options?: ReadOptionFieldOptions,
): unknown {
  if (record === null || typeof record !== 'object') {
    return undefined;
  }
  if (options?.lookup === 'path') {
    return getIn(record, key);
  }
  return (record as Record<string, unknown>)[key];
}

export interface ProjectOptionConfig {
  valueKey?: string;
  labelKey?: string;
  /** Keys tried, in order, when the explicit value key is not present. */
  fallbackValueKeys?: readonly string[];
  /** Keys tried, in order, when the explicit label key is not present. */
  fallbackLabelKeys?: readonly string[];
  /** Coerce non-primitive candidate/value into strings like option-normalize (default true). */
  coerceNonPrimitiveValues?: boolean;
  /** Require a string label; missing/non-string labels reject the candidate. */
  stringLabelOnly?: boolean;
  /** Reject primitive/non-record candidates. */
  recordsOnly?: boolean;
  /** Copy original record fields into the projected option. */
  preserveExtra?: boolean;
  /** Attach `raw` (the original candidate) to the projected option. */
  includeRaw?: boolean;
  /** Emit the normalized `disabledTip` field (always present as true/string or undefined). */
  includeDisabledTip?: boolean;
}

export interface ProjectedOption {
  [key: string]: unknown;
  label: string;
  value: string | number | boolean;
  disabled?: boolean;
  disabledTip?: string;
  raw?: unknown;
}

export interface ProjectedChoiceOption extends ProjectedOption {
  disabled?: boolean;
  disabledTip?: string;
}

export interface ProjectedChoiceGroup {
  label: string;
  options: ProjectedChoiceOption[];
}

const DEFAULT_VALUE_FALLBACK_KEYS = ['value', 'id'] as const;
const DEFAULT_LABEL_FALLBACK_KEYS = ['label', 'name'] as const;

function asKeyedRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function resolveByKeys(
  record: Record<string, unknown>,
  explicitKey: string | undefined,
  fallbackKeys: readonly string[],
): unknown {
  if (explicitKey && explicitKey in record) {
    return record[explicitKey];
  }
  for (const key of fallbackKeys) {
    if (key in record) {
      return record[key];
    }
  }
  return undefined;
}

function toOptionValue(
  value: unknown,
  coerceNonPrimitiveValues: boolean,
): string | number | boolean | undefined {
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (value === null || value === undefined) {
    return undefined;
  }
  if (!coerceNonPrimitiveValues) {
    return undefined;
  }
  return String(value);
}

/**
 * Normalize an arbitrary option candidate into the canonical shape.
 *
 * Key resolution is presence-based (mirrors option-normalize): an explicit key
 * present with `undefined` blocks fallback; a missing explicit key falls back
 * to the configured keys in order. Records fall back to `value`/`id` and
 * `label`/`name`; a non-null label is stringified and a missing label falls
 * back to `String(value)`.
 */
export function projectOption(
  candidate: unknown,
  config: ProjectOptionConfig = {},
): ProjectedOption | undefined {
  const coerceNonPrimitiveValues = config.coerceNonPrimitiveValues !== false;
  const valueKeys = config.fallbackValueKeys ?? DEFAULT_VALUE_FALLBACK_KEYS;
  const labelKeys = config.fallbackLabelKeys ?? DEFAULT_LABEL_FALLBACK_KEYS;
  const record = asKeyedRecord(candidate);

  if (record) {
    const rawValue = resolveByKeys(record, config.valueKey, valueKeys);
    const value = toOptionValue(rawValue, coerceNonPrimitiveValues);
    if (value === undefined) {
      return undefined;
    }

    const rawLabel = resolveByKeys(record, config.labelKey, labelKeys);
    let label: string;
    if (config.stringLabelOnly) {
      if (typeof rawLabel !== 'string') {
        return undefined;
      }
      label = rawLabel;
    } else {
      label = rawLabel !== undefined && rawLabel !== null ? String(rawLabel) : String(value);
    }

    const projected: ProjectedOption = config.preserveExtra
      ? ({ ...record, label, value } as ProjectedOption)
      : { label, value };
    projected.disabled = record.disabled === true ? true : undefined;
    if (config.includeDisabledTip) {
      projected.disabledTip =
        typeof record.disabledTip === 'string' ? record.disabledTip : undefined;
    }
    if (config.includeRaw) {
      projected.raw = candidate;
    }
    return projected;
  }

  if (config.recordsOnly) {
    return undefined;
  }

  const primitiveValue = toOptionValue(candidate, coerceNonPrimitiveValues);
  if (primitiveValue === undefined) {
    return undefined;
  }

  const projected: ProjectedOption = {
    label: String(primitiveValue),
    value: primitiveValue,
  };
  projected.disabled = undefined;
  if (config.includeDisabledTip) {
    projected.disabledTip = undefined;
  }
  if (config.includeRaw) {
    projected.raw = candidate;
  }
  return projected;
}

export function projectOptions(
  options: unknown,
  config: ProjectOptionConfig = {},
): ProjectedOption[] {
  if (!Array.isArray(options)) {
    return [];
  }

  const result: ProjectedOption[] = [];
  for (const candidate of options) {
    const projected = projectOption(candidate, config);
    if (projected) {
      result.push(projected);
    }
  }
  return result;
}

/**
 * Strict choice projection (`select`/`radio-group`/`checkbox-group`/`button-group-select`):
 * records only, string label and primitive value required, extra metadata kept,
 * `disabled` true-or-undefined and `disabledTip` string-or-undefined.
 */
export function projectChoiceOptions(options: unknown): ProjectedChoiceOption[] {
  if (!Array.isArray(options)) {
    return [];
  }
  return projectOptions(options, {
    valueKey: 'value',
    labelKey: 'label',
    fallbackValueKeys: ['value'],
    fallbackLabelKeys: ['label'],
    coerceNonPrimitiveValues: false,
    stringLabelOnly: true,
    recordsOnly: true,
    preserveExtra: true,
    includeRaw: false,
    includeDisabledTip: true,
  }) as ProjectedChoiceOption[];
}

export function projectChoiceGroups(groups: unknown): ProjectedChoiceGroup[] {
  if (!Array.isArray(groups)) {
    return [];
  }

  const result: ProjectedChoiceGroup[] = [];
  for (const entry of groups) {
    if (!entry || typeof entry !== 'object') {
      continue;
    }
    const candidate = entry as { label?: unknown; options?: unknown };
    if (typeof candidate.label !== 'string' || !Array.isArray(candidate.options)) {
      continue;
    }
    const options = projectChoiceOptions(candidate.options);
    if (options.length === 0) {
      continue;
    }
    result.push({ label: candidate.label, options });
  }
  return result;
}
