import type { ValidationRule, Slot } from '@nop-chaos/flux-core';
import type { BarcodeInputSchema } from './barcode-input.types.js';

/**
 * Form-model validation contributor: required/minLength/maxLength/pattern/
 * validate rules participate in the host form's validation (submit + field
 * events). Previously these props only ran renderer-local validation on scan.
 */
export function createBarcodeInputFieldValidation(): {
  kind: 'field';
  valueKind: 'scalar';
  getFieldPath(schema: BarcodeInputSchema): string | undefined;
  collectRules(schema: BarcodeInputSchema): ValidationRule[];
} {
  return {
    kind: 'field',
    valueKind: 'scalar',
    getFieldPath(schema) {
      return schema.name;
    },
    collectRules(schema) {
      const rules: ValidationRule[] = [];
      if (schema.required) rules.push({ kind: 'required' });
      if (typeof schema.minLength === 'number')
        rules.push({ kind: 'minLength', value: schema.minLength });
      if (typeof schema.maxLength === 'number')
        rules.push({ kind: 'maxLength', value: schema.maxLength });
      if (schema.pattern) rules.push({ kind: 'pattern', value: schema.pattern });
      if (schema.validate?.action) {
        rules.push({
          kind: 'async',
          action: schema.validate.action,
          debounce: schema.validate.debounce,
          message: schema.validate.message,
        });
      }
      return rules;
    },
  };
}

const formFieldRules: Record<string, Slot> = {
  placeholder: {
    key: 'placeholder',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  required: {
    key: 'required',
    kind: 'prop',
    shape: { kind: 'boolean' },
  },
  readOnly: {
    key: 'readOnly',
    kind: 'prop',
    shape: { kind: 'boolean' },
  },
  clearable: {
    key: 'clearable',
    kind: 'prop',
    shape: { kind: 'boolean' },
  },
  trimContents: {
    key: 'trimContents',
    kind: 'prop',
    shape: { kind: 'boolean' },
  },
  minLength: {
    key: 'minLength',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  maxLength: {
    key: 'maxLength',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  pattern: {
    key: 'pattern',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  validate: {
    key: 'validate',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  name: {
    key: 'name',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  label: {
    key: 'label',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  disabled: {
    key: 'disabled',
    kind: 'prop',
    shape: { kind: 'boolean' },
  },
};

export const barcodeInputFieldRules: Record<string, Slot> = {
  ...formFieldRules,
  formats: {
    key: 'formats',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  continuousScan: {
    key: 'continuousScan',
    kind: 'prop',
    shape: { kind: 'boolean' },
  },
  scanButton: {
    key: 'scanButton',
    kind: 'prop',
    shape: { kind: 'boolean' },
  },
  scanInterval: {
    key: 'scanInterval',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  batchMode: {
    key: 'batchMode',
    kind: 'prop',
    shape: { kind: 'boolean' },
  },
  torchButton: {
    key: 'torchButton',
    kind: 'prop',
    shape: { kind: 'boolean' },
  },
  wasmUrl: {
    key: 'wasmUrl',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  scanButtonClassName: {
    key: 'scanButtonClassName',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  autoSubmit: {
    key: 'autoSubmit',
    kind: 'prop',
    shape: { kind: 'boolean' },
  },
  scanOnFocus: {
    key: 'scanOnFocus',
    kind: 'prop',
    shape: { kind: 'boolean' },
  },
  onScan: {
    key: 'onScan',
    kind: 'event',
  },
  onScanError: {
    key: 'onScanError',
    kind: 'event',
  },
  onMount: {
    key: 'onMount',
    kind: 'event',
  },
  onUnmount: {
    key: 'onUnmount',
    kind: 'event',
  },
};
