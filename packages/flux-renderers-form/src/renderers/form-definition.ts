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
import { formDefinitionSlotsA } from './form-definition-parts/slots-a.js';
import { formDefinitionSlotsB } from './form-definition-parts/slots-b.js';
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
    ...formDefinitionSlotsA,
    ...formDefinitionSlotsB,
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
