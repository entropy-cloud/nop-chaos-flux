import type { Slot, SlotKey } from '@nop-chaos/flux-core';
import type { FormSchema } from '../../schemas.js';

export const formDefinitionSlotsB = {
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
} satisfies Partial<Record<SlotKey<FormSchema>, Slot>>;
