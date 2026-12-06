import type { Slot, SlotKey } from '@nop-chaos/flux-core';
import type { FormSchema } from '../../schemas.js';

export const formDefinitionSlotsA = {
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
} satisfies Partial<Record<SlotKey<FormSchema>, Slot>>;
