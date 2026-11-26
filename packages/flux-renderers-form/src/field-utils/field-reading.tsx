import {
  type CompiledValidationBehavior,
  type FormFieldStateSnapshot,
  type RendererComponentProps,
  type Slot,
  type SlotContractPair,
  type ValidationError,
} from '@nop-chaos/flux-core';
import { shouldShowFieldError, resolveRendererSlotContent } from '@nop-chaos/flux-react';

export const formLabelSlot: Slot = {
  key: 'label',
  kind: 'region',
  valueFallback: true,
  regionKey: 'label',
};

export const formBooleanSlots: Record<string, Slot> = {
  readOnly: { key: 'readOnly', kind: 'prop', shape: { kind: 'boolean' } },
  required: { key: 'required', kind: 'prop', shape: { kind: 'boolean' } },
};

export const formFieldChromeSlots: Record<string, Slot> = {
  hint: { key: 'hint', kind: 'region', valueFallback: true, regionKey: 'hint' },
  description: {
    key: 'description',
    kind: 'region',
    valueFallback: true,
    regionKey: 'description',
  },
  remark: { key: 'remark', kind: 'prop', shape: { kind: 'unknown' } },
  labelRemark: { key: 'labelRemark', kind: 'prop', shape: { kind: 'unknown' } },
  labelAlign: { key: 'labelAlign', kind: 'prop', shape: { kind: 'unknown' } },
  labelWidth: { key: 'labelWidth', kind: 'prop', shape: { kind: 'unknown' } },
};

/**
 * Plan 462: shared `propContracts` for the form-field fields that every
 * input renderer inherits via `formFieldRules`. Spread this into each
 * input renderer's `propContracts` to keep the contract surface
 * synchronized with the field-rule surface (single source of truth:
 * `formFieldRules` for the rule list, `formFieldContracts` for the
 * validator shapes). New fields added to `formFieldRules` MUST also be
 * added here.
 */
const validationTriggerLiterals = ['change', 'blur', 'submit'].map((v) => ({
  kind: 'literal' as const,
  value: v,
}));

const validationVisibilityLiterals = ['touched', 'dirty', 'visited', 'submit'].map((v) => ({
  kind: 'literal' as const,
  value: v,
}));

const requiredDependentContract = (displayName: string, description: string): SlotContractPair => ({
  shape: {
    kind: 'object',
    fields: {
      path: { kind: 'string' },
      equals: { kind: 'unknown' },
      message: { kind: 'string' },
    },
    optional: ['equals', 'message'],
  },
  authoring: {
    displayName,
    description,
    editorType: 'object',
  },
});

const formFieldContracts: Record<string, SlotContractPair> = {
  readOnly: {
    shape: { kind: 'boolean' },
    authoring: {
      displayName: 'Read Only',
      description: 'Renders the field as non-editable; user input is ignored.',
      editorType: 'switch',
    },
  },
  required: {
    shape: { kind: 'boolean' },
    authoring: {
      displayName: 'Required',
      description: 'Field is mandatory; empty submission fails validation.',
      editorType: 'switch',
    },
  },
  validateOn: {
    shape: {
      kind: 'union',
      anyOf: [
        ...validationTriggerLiterals,
        { kind: 'array', item: { kind: 'union', anyOf: validationTriggerLiterals } },
      ],
    },
    authoring: {
      displayName: 'Validate On',
      description:
        'Validation triggers for this field (single trigger or array); defaults to the form policy.',
      editorType: 'select',
    },
  },
  showErrorOn: {
    shape: {
      kind: 'union',
      anyOf: [
        ...validationVisibilityLiterals,
        { kind: 'array', item: { kind: 'union', anyOf: validationVisibilityLiterals } },
      ],
    },
    authoring: {
      displayName: 'Show Error On',
      description:
        "When this field's error becomes visible (single trigger or array); defaults to the form policy.",
      editorType: 'select',
    },
  },
  equalsField: {
    shape: { kind: 'string' },
    authoring: {
      displayName: 'Equals Field',
      description: 'Value must equal the current value of the named sibling field.',
    },
  },
  notEqualsField: {
    shape: { kind: 'string' },
    authoring: {
      displayName: 'Not Equals Field',
      description: 'Value must differ from the current value of the named sibling field.',
    },
  },
  requiredWhen: requiredDependentContract(
    'Required When',
    'Field becomes mandatory when the referenced scope path equals the given value.',
  ),
  requiredUnless: requiredDependentContract(
    'Required Unless',
    'Field is mandatory unless the referenced scope path equals the given value.',
  ),
  labelAlign: {
    shape: {
      kind: 'union',
      anyOf: ['top', 'left', 'right'].map((v) => ({ kind: 'literal', value: v })),
    },
    authoring: {
      displayName: 'Label Align',
      description:
        'Position of the label relative to the input. top stacks; left/right are inline.',
      editorType: 'select',
      defaultValue: 'left',
    },
  },
  format: {
    shape: {
      kind: 'union',
      anyOf: [
        { kind: 'literal', value: 'email' },
        { kind: 'literal', value: 'url' },
        { kind: 'literal', value: 'integer' },
      ],
    },
    authoring: {
      displayName: 'Format',
      description: 'Value format validation rule (email, url, integer).',
      editorType: 'select',
    },
  },
};

/**
 * Shared form-field slot fragment (M1b Phase 2 split of `formFieldRules`):
 * `formFieldSlots` carries the schema-own keys, `formFieldGenericSlots` the
 * generic BaseSchema-face keys (`label` / `name` / `validateOn` /
 * `showErrorOn`). The dual export preserves the legacy single-array order —
 * consumers spread both fragments into `slots` / `genericSlots`.
 */
export const formFieldSlots: Record<string, Slot> = {
  value: { key: 'value', kind: 'prop', shape: { kind: 'unknown' } },
  ...formBooleanSlots,
  // Compiler-consumed validation behavior/rules (flux-compiler
  // validation-collection + validation-lowering read these from any
  // field-contributing schema node).
  equalsField: { key: 'equalsField', kind: 'prop', shape: { kind: 'unknown' } },
  notEqualsField: { key: 'notEqualsField', kind: 'prop', shape: { kind: 'unknown' } },
  requiredWhen: { key: 'requiredWhen', kind: 'prop', shape: { kind: 'unknown' } },
  requiredUnless: { key: 'requiredUnless', kind: 'prop', shape: { kind: 'unknown' } },
  ...formFieldChromeSlots,
};

export const formFieldGenericSlots: Record<string, Slot> = {
  label: formLabelSlot,
  name: { key: 'name', kind: 'prop', shape: { kind: 'unknown' } },
  validateOn: { key: 'validateOn', kind: 'prop', shape: { kind: 'unknown' } },
  showErrorOn: { key: 'showErrorOn', kind: 'prop', shape: { kind: 'unknown' } },
};

/**
 * RM-4 (plan 606): contract-bearing variant of the form-field slot fragment
 * for the input-renderer family. Each slot carries its `formFieldContracts`
 * entry by spread (single object, not a copy); `format` existed only in the
 * former contract record (no rule side) and is appended as a standalone
 * entry. The plain `formFieldSlots` stays contract-free for consumers that
 * never declared the shared contract surface (form-advanced fields,
 * date/hidden renderers, ...) — attaching the contracts there would have
 * grown their resolved contract view.
 */
export const formFieldContractSlots: Record<string, Slot> = {
  value: { key: 'value', kind: 'prop', shape: { kind: 'unknown' } },
  readOnly: { key: 'readOnly', kind: 'prop', ...formFieldContracts.readOnly },
  required: { key: 'required', kind: 'prop', ...formFieldContracts.required },
  // Compiler-consumed validation behavior/rules (flux-compiler
  // validation-collection + validation-lowering read these from any
  // field-contributing schema node).
  equalsField: { key: 'equalsField', kind: 'prop', ...formFieldContracts.equalsField },
  notEqualsField: { key: 'notEqualsField', kind: 'prop', ...formFieldContracts.notEqualsField },
  requiredWhen: { key: 'requiredWhen', kind: 'prop', ...formFieldContracts.requiredWhen },
  requiredUnless: { key: 'requiredUnless', kind: 'prop', ...formFieldContracts.requiredUnless },
  hint: { key: 'hint', kind: 'region', valueFallback: true, regionKey: 'hint' },
  description: {
    key: 'description',
    kind: 'region',
    valueFallback: true,
    regionKey: 'description',
  },
  remark: { key: 'remark', kind: 'prop', shape: { kind: 'unknown' } },
  labelRemark: { key: 'labelRemark', kind: 'prop', shape: { kind: 'unknown' } },
  labelAlign: { key: 'labelAlign', kind: 'prop', ...formFieldContracts.labelAlign },
  labelWidth: { key: 'labelWidth', kind: 'prop', shape: { kind: 'unknown' } },
  format: { key: 'format', kind: 'prop', ...formFieldContracts.format },
};

export const formFieldContractGenericSlots: Record<string, Slot> = {
  label: formLabelSlot,
  name: { key: 'name', kind: 'prop', shape: { kind: 'unknown' } },
  validateOn: { key: 'validateOn', kind: 'prop', ...formFieldContracts.validateOn },
  showErrorOn: { key: 'showErrorOn', kind: 'prop', ...formFieldContracts.showErrorOn },
};

export function resolveFieldLabelContent(
  props: Pick<RendererComponentProps, 'props' | 'meta' | 'regions'>,
) {
  return resolveRendererSlotContent(props, 'label');
}

export function resolveFieldLabelText(
  props: Pick<RendererComponentProps, 'props' | 'meta'>,
  fallback?: string,
) {
  if (typeof props.props.label === 'string' && props.props.label) {
    return props.props.label;
  }

  return fallback;
}

export function getChildFieldUiState(input: {
  behavior: CompiledValidationBehavior;
  fieldState: FormFieldStateSnapshot;
}) {
  const error = input.fieldState.error;
  const touched = input.fieldState.touched;
  const dirty = input.fieldState.dirty;
  const visited = input.fieldState.visited;
  const showError = Boolean(
    error &&
    shouldShowFieldError(input.behavior, {
      touched,
      dirty,
      visited,
      submitting: input.fieldState.submitting,
      submitAttempted: input.fieldState.submitAttempted,
    }),
  );

  return {
    error,
    touched,
    dirty,
    visited,
    showError,
    className: undefined,
    'data-child-field-visited': visited ? '' : undefined,
    'data-child-field-touched': touched ? '' : undefined,
    'data-child-field-dirty': dirty ? '' : undefined,
    'data-child-field-invalid': showError ? '' : undefined,
  } satisfies {
    error: ValidationError | undefined;
    touched: boolean;
    dirty: boolean;
    visited: boolean;
    showError: boolean;
    className: undefined;
    'data-child-field-visited': '' | undefined;
    'data-child-field-touched': '' | undefined;
    'data-child-field-dirty': '' | undefined;
    'data-child-field-invalid': '' | undefined;
  };
}
