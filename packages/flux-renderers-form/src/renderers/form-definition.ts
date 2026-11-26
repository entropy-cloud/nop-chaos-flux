import {
  toJsonPointer,
  type BaseSchema,
  type RendererDefinition,
  type RendererSchemaValidationContext,
} from '@nop-chaos/flux-core';
import { FormRenderer } from './form.js';
import type { FormSchema } from '../schemas.js';
import { validateHiddenFieldPolicySchema } from './hidden-field-policy-schema.js';

import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import type { Slot, SlotKey } from '@nop-chaos/flux-core';
function validateFormSchema(context: RendererSchemaValidationContext<BaseSchema>) {
  if (context.schema.type !== 'form') {
    return;
  }

  const schema = context.schema as FormSchema;
  const { path, emit } = context;

  if (schema.body !== undefined && !Array.isArray(schema.body)) {
    emit({
      code: 'invalid-property-shape',
      path: toJsonPointer(path, 'body'),
      message: 'form.body must be an array of schema nodes.',
    });
  }

  if (schema.actions !== undefined && !Array.isArray(schema.actions)) {
    emit({
      code: 'invalid-property-shape',
      path: toJsonPointer(path, 'actions'),
      message: 'form.actions must be an array of schema nodes.',
    });
  }

  if (
    schema.data !== undefined &&
    (!schema.data || typeof schema.data !== 'object' || Array.isArray(schema.data))
  ) {
    emit({
      code: 'invalid-property-shape',
      path: toJsonPointer(path, 'data'),
      message: 'form.data must be an object when provided.',
    });
  }

  if (schema.columnCount !== undefined) {
    if (typeof schema.columnCount !== 'number' || !Number.isFinite(schema.columnCount)) {
      emit({
        code: 'invalid-property-shape',
        path: toJsonPointer(path, 'columnCount'),
        message: 'form.columnCount must be a number when provided.',
      });
    }
  }

  if (schema.rules !== undefined) {
    if (!Array.isArray(schema.rules)) {
      emit({
        code: 'invalid-property-shape',
        path: toJsonPointer(path, 'rules'),
        message: 'form.rules must be an array of cross-field rule descriptors when provided.',
      });
    } else {
      schema.rules.forEach((entry, index) => {
        if (!entry || typeof entry !== 'object') {
          emit({
            code: 'invalid-property-shape',
            path: toJsonPointer(path, 'rules', index),
            message: 'form.rules entries must be objects.',
          });
          return;
        }
        if (entry.rule !== 'equalsField' && entry.rule !== 'notEqualsField') {
          emit({
            code: 'invalid-property-shape',
            path: toJsonPointer(path, 'rules', index, 'rule'),
            message:
              'form.rules entry.rule must be one of: equalsField, notEqualsField. Other rule kinds are managed per-field.',
          });
        }
        if (typeof entry.field !== 'string' || entry.field.length === 0) {
          emit({
            code: 'invalid-property-shape',
            path: toJsonPointer(path, 'rules', index, 'field'),
            message: 'form.rules entry.field must be a non-empty string.',
          });
        }
        if (typeof entry.target !== 'string' || entry.target.length === 0) {
          emit({
            code: 'invalid-property-shape',
            path: toJsonPointer(path, 'rules', index, 'target'),
            message: 'form.rules entry.target must be a non-empty string.',
          });
        }
      });
    }
  }

  validateHiddenFieldPolicySchema(context);
}

export const formRendererDefinition: RendererDefinition = {
  unknownPropPolicy: 'closed',

  type: 'form',
  displayName: 'Form',
  category: 'form',
  sourcePackage: '@nop-chaos/flux-renderers-form',
  defaultSchema: { type: 'form', body: [], actions: [] },
  rendererClass: 'flux-owner-renderer',
  rendererTraits: ['semantic-owner', 'interaction-owner'],
  componentCapabilityContracts: [
    {
      id: 'submit',
      displayName: 'Submit',
      description: 'Submit the current form instance.',
    },
    {
      id: 'refresh',
      displayName: 'Refresh',
      description:
        'Re-runs the form loadAction (same channel the loadAction event contract backs). Takes no args.',
    },
    {
      id: 'validate',
      displayName: 'Validate',
      description: 'Validate the current form and return a validation result.',
      result: {
        kind: 'object',
        fields: {
          ok: { kind: 'boolean' },
          errors: { kind: 'array', item: { kind: 'unknown' } },
        },
        optional: ['errors'],
      },
    },
    {
      id: 'reset',
      displayName: 'Reset',
      description: 'Reset the current form values.',
      args: {
        kind: 'object',
        fields: {
          values: { kind: 'object', fields: {} },
        },
        optional: ['values'],
      },
    },
    {
      id: 'setValue',
      displayName: 'Set Value',
      description: 'Set one field value on the current form.',
      args: {
        kind: 'object',
        fields: {
          name: { kind: 'string' },
          value: { kind: 'unknown' },
        },
      },
    },
    {
      id: 'setValues',
      displayName: 'Set Values',
      description: 'Merge multiple field values into the current form.',
      args: {
        kind: 'object',
        fields: {
          values: { kind: 'object', fields: {} },
        },
      },
    },
    {
      id: 'getValues',
      displayName: 'Get Values',
      description: 'Read the current form values snapshot.',
      result: {
        kind: 'object',
        fields: {},
      },
    },
  ],
  injectedLocals: {
    $form: {
      kind: 'injected-local',
      shape: {
        kind: 'object',
        fields: {
          id: { kind: 'string' },
          name: { kind: 'string' },
          submitting: { kind: 'boolean' },
          validating: { kind: 'boolean' },
          dirty: { kind: 'boolean' },
          touched: { kind: 'boolean' },
          visited: { kind: 'boolean' },
          valid: { kind: 'boolean' },
          invalid: { kind: 'boolean' },
          hasErrors: { kind: 'boolean' },
          errorCount: { kind: 'number' },
        },
        optional: ['id', 'name'],
      },
    },
  },
  slots: {
    body: {
      key: 'body',
      kind: 'region',
      regionKey: 'body',
    },
    actions: {
      key: 'actions',
      kind: 'region',
      regionKey: 'actions',
    },
    data: {
      key: 'data',
      kind: 'prop',
      shape: { kind: 'object', fields: {} },
      authoring: {
        displayName: 'Initial Data',
        description: 'Initial form values at mount time.',
        editorType: 'object',
      },
    },
    autoInit: {
      key: 'autoInit',
      kind: 'prop',
      shape: { kind: 'boolean' },
      authoring: {
        displayName: 'Auto Init',
        description: 'When true (default), initAction runs automatically after mount.',
        editorType: 'boolean',
        defaultValue: true,
      },
    },
    initAction: {
      key: 'initAction',
      kind: 'event',
      authoring: {
        displayName: 'Init',
        description: 'Runs after the form runtime is created.',
      },
    },
    loadAction: {
      key: 'loadAction',
      kind: 'event',
      authoring: {
        displayName: 'Load',
        description:
          'Fetches initial values into the form after mount (gated by autoLoad). Also backs the form refresh handle.',
      },
    },
    autoLoad: {
      key: 'autoLoad',
      kind: 'prop',
      shape: { kind: 'boolean' },
      authoring: {
        displayName: 'Auto Load',
        description:
          'When true (default), loadAction runs automatically after mount and its result becomes the form values.',
        editorType: 'boolean',
        defaultValue: true,
      },
    },
    submitAction: {
      key: 'submitAction',
      kind: 'event',
      authoring: {
        displayName: 'Submit',
        description: 'Primary submit pipeline for the form.',
      },
    },
    onSubmitSuccess: {
      key: 'onSubmitSuccess',
      kind: 'event',
      authoring: {
        displayName: 'Submit Success',
        description: 'Runs after submit resolves successfully.',
      },
    },
    onSubmitError: {
      key: 'onSubmitError',
      kind: 'event',
      authoring: {
        displayName: 'Submit Error',
        description: 'Runs after submit fails.',
      },
    },
    onValidateError: {
      key: 'onValidateError',
      kind: 'event',
      authoring: {
        displayName: 'Validate Error',
        description: 'Runs when validation blocks submission.',
      },
    },
    statusPath: {
      key: 'statusPath',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: {
        displayName: 'Status Path',
        description:
          'Scope path that publishes the form status summary (validation and touch state) to the parent scope.',
        editorType: 'path',
      },
    },
    valuesPath: {
      key: 'valuesPath',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: {
        displayName: 'Values Path',
        description:
          'Scope path that publishes a snapshot of the current form values to the parent scope.',
        editorType: 'path',
      },
    },
    hiddenFieldPolicy: {
      key: 'hiddenFieldPolicy',
      kind: 'prop',
      shape: {
        kind: 'object',
        fields: {
          validateWhenHidden: { kind: 'boolean' },
          clearValueWhenHidden: { kind: 'boolean' },
        },
        optional: ['validateWhenHidden', 'clearValueWhenHidden'],
      },
      authoring: {
        displayName: 'Hidden Field Policy',
        description: 'Controls how hidden fields participate in validation and clearing.',
        editorType: 'hidden-field-policy',
      },
    },
    mode: {
      key: 'mode',
      kind: 'prop',
      shape: {
        kind: 'union',
        anyOf: [
          { kind: 'literal', value: 'normal' },
          { kind: 'literal', value: 'horizontal' },
          { kind: 'literal', value: 'inline' },
        ],
      },
      authoring: {
        displayName: 'Mode',
        description: 'Controls form layout mode.',
        editorType: 'select',
        defaultValue: 'normal',
      },
    },
    labelAlign: {
      key: 'labelAlign',
      kind: 'prop',
      shape: {
        kind: 'union',
        anyOf: [
          { kind: 'literal', value: 'top' },
          { kind: 'literal', value: 'left' },
          { kind: 'literal', value: 'right' },
        ],
      },
      authoring: {
        displayName: 'Label Align',
        description: 'Controls label alignment in horizontal layout.',
        editorType: 'select',
      },
    },
    labelWidth: {
      key: 'labelWidth',
      kind: 'prop',
      shape: { kind: 'unknown' },
      authoring: {
        displayName: 'Label Width',
        description:
          'Label column width (e.g. "120px" or a grid ratio number); horizontal mode only.',
        editorType: 'text',
      },
    },
    gap: {
      key: 'gap',
      kind: 'prop',
      shape: { kind: 'unknown' },
      authoring: {
        displayName: 'Gap',
        description: 'Spacing between body fields (stack-*/hstack-* aliases or a raw length).',
        editorType: 'gap',
      },
    },
    bodyClassName: {
      key: 'bodyClassName',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: {
        displayName: 'Body Class Name',
        description: 'Additional className applied to the form body region.',
        editorType: 'text',
      },
    },
    actionsClassName: {
      key: 'actionsClassName',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: {
        displayName: 'Actions Class Name',
        description: 'Additional className applied to the form actions region.',
        editorType: 'text',
      },
    },
    columnCount: {
      key: 'columnCount',
      kind: 'prop',
      shape: { kind: 'number' },
      authoring: {
        displayName: 'Column Count',
        description:
          'Renders the form body as a CSS grid with the given number of columns. Values < 1 are clamped to 1 (single column).',
        editorType: 'number',
      },
    },
    submitScope: {
      key: 'submitScope',
      kind: 'prop',
      shape: {
        kind: 'union',
        anyOf: [
          { kind: 'literal', value: 'local' },
          { kind: 'literal', value: 'surface' },
        ],
      },
      authoring: {
        displayName: 'Submit Scope',
        description:
          "local (default): only this form's own lifecycle handlers fire. surface: submit also triggers the enclosing surface's onSubmitSuccess/onSubmitError callback.",
        editorType: 'select',
        defaultValue: 'local',
      },
    },
    submitOnChange: {
      key: 'submitOnChange',
      kind: 'prop',
      shape: { kind: 'boolean' },
      authoring: {
        displayName: 'Submit On Change',
        description:
          'When true and a submitAction or target is configured, debounced (300ms) submit is triggered automatically whenever form values change. The initial mount snapshot is ignored.',
        editorType: 'boolean',
        defaultValue: false,
      },
    },
    target: {
      key: 'target',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: {
        displayName: 'Submit Target',
        description:
          'AMIS-parity: deliver form values to the named component (resolved via the component registry, typically a crud). The target querySubmit capability receives { values } and merges them into its query.',
        editorType: 'text',
      },
    },
    preventEnterSubmit: {
      key: 'preventEnterSubmit',
      kind: 'prop',
      shape: { kind: 'boolean' },
      authoring: {
        displayName: 'Prevent Enter Submit',
        description:
          'When true, pressing Enter inside the form does NOT trigger submit. Default behavior (when false or unset): Enter triggers submit if a submitAction is configured.',
        editorType: 'boolean',
        defaultValue: false,
      },
    },
    autoFocus: {
      key: 'autoFocus',
      kind: 'prop',
      shape: { kind: 'boolean' },
      authoring: {
        displayName: 'Auto Focus',
        description: 'When true, focuses the first focusable control in the form body after mount.',
        editorType: 'boolean',
        defaultValue: false,
      },
    },
    scrollToFirstError: {
      key: 'scrollToFirstError',
      kind: 'prop',
      shape: { kind: 'boolean' },
      authoring: {
        displayName: 'Scroll To First Error',
        description:
          'When true, the existing focus-on-first-invalid behavior additionally calls scrollIntoView({ behavior: "smooth", block: "center" }).',
        editorType: 'boolean',
        defaultValue: false,
      },
    },
    static: {
      key: 'static',
      kind: 'prop',
      shape: {
        kind: 'union',
        anyOf: [{ kind: 'boolean' }, { kind: 'string' }],
      },
      booleanLike: true,
      authoring: {
        displayName: 'Static (read-only preview)',
        description:
          'When truthy, propagates a read-only presentation snapshot to all child fields via FormLayoutContext. Actions region is not hidden.',
        editorType: 'static',
        defaultValue: false,
      },
    },
    rules: {
      key: 'rules',
      kind: 'prop',
      shape: { kind: 'array', item: { kind: 'unknown' } },
      authoring: {
        displayName: 'Cross-field Rules',
        description:
          'Form-level cross-field validation rules. Each entry translates to a field-level rule on the referenced field. Supported rule kinds: equalsField, notEqualsField.',
        editorType: 'cross-field-rules',
      },
    },
  } satisfies Record<SlotKey<FormSchema>, Slot>,
  genericSlots: {
    validateOn: {
      key: 'validateOn',
      kind: 'prop',
      shape: {
        kind: 'union',
        anyOf: [
          { kind: 'literal', value: 'change' },
          { kind: 'literal', value: 'blur' },
          { kind: 'literal', value: 'submit' },
          {
            kind: 'array',
            item: {
              kind: 'union',
              anyOf: [
                { kind: 'literal', value: 'change' },
                { kind: 'literal', value: 'blur' },
                { kind: 'literal', value: 'submit' },
              ],
            },
          },
        ],
      },
      authoring: {
        displayName: 'Validate On',
        description:
          'Default validation triggers for fields in this form (single trigger or array). Default: blur.',
        editorType: 'select',
      },
    },
    showErrorOn: {
      key: 'showErrorOn',
      kind: 'prop',
      shape: {
        kind: 'union',
        anyOf: [
          { kind: 'literal', value: 'touched' },
          { kind: 'literal', value: 'dirty' },
          { kind: 'literal', value: 'visited' },
          { kind: 'literal', value: 'submit' },
          {
            kind: 'array',
            item: {
              kind: 'union',
              anyOf: [
                { kind: 'literal', value: 'touched' },
                { kind: 'literal', value: 'dirty' },
                { kind: 'literal', value: 'visited' },
                { kind: 'literal', value: 'submit' },
              ],
            },
          },
        ],
      },
      authoring: {
        displayName: 'Show Error On',
        description:
          'Default error-visibility policy for fields in this form (single trigger or array). Default: touched + submit.',
        editorType: 'select',
      },
    },
  },
  scopePolicy: 'form',
  validationDefaults: {
    defaultChildContractMode: 'ignore',
  },
  componentRegistryPolicy: 'new',
  schemaValidator: validateFormSchema,
};

export const formRendererBinding: RendererBinding = bindComponent(
  formRendererDefinition,
  FormRenderer,
);
