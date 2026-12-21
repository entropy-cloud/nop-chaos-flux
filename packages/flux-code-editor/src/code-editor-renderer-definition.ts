import type { CapabilityContract, RendererDefinition, Slot } from '@nop-chaos/flux-core';
import { formFieldChromeSlots } from '@nop-chaos/flux-renderers-form';
/* Adjudication 01-06: cross-package coupling code-editor→form for formFieldChromeRules. Minimal scope (1 function). Accept-and-annotate: extraction to shared package not warranted until a 3rd consumer appears. */
import type { CodeEditorSchema } from './types.js';

export const codeEditorFieldRules: Record<string, Slot> = {
  ...formFieldChromeSlots,
  value: {
    key: 'value',
    kind: 'prop',
    shape: { kind: 'string' },
    authoring: {
      displayName: 'Value',
      description: 'Initial or controlled editor text value.',
      editorType: 'textarea',
    },
  },
  diffValue: {
    key: 'diffValue',
    kind: 'prop',
    shape: { kind: 'string' },
    authoring: {
      displayName: 'Diff Value',
      description:
        'Original text for side-by-side diff rendering. When set, the editor switches to a two-pane MergeView (left = diffValue, right = value).',
      editorType: 'textarea',
    },
  },
  colorize: {
    key: 'colorize',
    kind: 'prop',
    shape: { kind: 'boolean' },
    authoring: {
      displayName: 'Colorize',
      description:
        'When true (and diffValue is not set), render the value as a read-only statically-highlighted <pre> without instantiating an EditorView. Orthogonal to readOnly.',
      editorType: 'boolean',
    },
  },
  language: {
    key: 'language',
    kind: 'prop',
    shape: { kind: 'string' },
    required: true,
    authoring: {
      displayName: 'Language',
      description: 'Code editor language mode.',
      editorType: 'select',
    },
  },
  mode: {
    key: 'mode',
    kind: 'prop',
    shape: { kind: 'string' },
    authoring: {
      displayName: 'Mode',
      description: 'Optional editor mode override such as template mode.',
      editorType: 'text',
    },
  },
  placeholder: {
    key: 'placeholder',
    kind: 'prop',
    shape: { kind: 'string' },
    authoring: {
      displayName: 'Placeholder',
      description: 'Placeholder shown when the editor is empty.',
      editorType: 'text',
    },
  },
  readOnly: {
    key: 'readOnly',
    kind: 'prop',
    shape: { kind: 'boolean' },
  },
  required: {
    key: 'required',
    kind: 'prop',
    shape: { kind: 'boolean' },
  },
  expressionConfig: {
    key: 'expressionConfig',
    kind: 'prop',
    shape: { kind: 'object', fields: {} },
    authoring: {
      displayName: 'Expression Config',
      description: 'Expression-mode variables, functions, and lint settings.',
      editorType: 'object',
    },
  },
  sqlConfig: {
    key: 'sqlConfig',
    kind: 'prop',
    shape: { kind: 'object', fields: {} },
    authoring: {
      displayName: 'SQL Config',
      description: 'SQL-mode tables, dialect, snippets, variables, and preview settings.',
      editorType: 'object',
    },
  },
  editorTheme: {
    key: 'editorTheme',
    kind: 'prop',
    shape: { kind: 'string' },
    authoring: {
      displayName: 'Editor Theme',
      description: 'Editor color theme.',
      editorType: 'select',
    },
  },
  lineNumbers: {
    key: 'lineNumbers',
    kind: 'prop',
    shape: { kind: 'boolean' },
    authoring: {
      displayName: 'Line Numbers',
      description: 'Whether to show line numbers.',
      editorType: 'boolean',
    },
  },
  folding: {
    key: 'folding',
    kind: 'prop',
    shape: { kind: 'boolean' },
    authoring: {
      displayName: 'Folding',
      description: 'Whether code folding affordances are enabled.',
      editorType: 'boolean',
    },
  },
  autoHeight: {
    key: 'autoHeight',
    kind: 'prop',
    shape: { kind: 'boolean' },
    authoring: {
      displayName: 'Auto Height',
      description: 'Whether the editor grows with its content.',
      editorType: 'boolean',
    },
  },
  allowFullscreen: {
    key: 'allowFullscreen',
    kind: 'prop',
    shape: { kind: 'boolean' },
    authoring: {
      displayName: 'Allow Fullscreen',
      description: 'Whether the editor exposes fullscreen controls.',
      editorType: 'boolean',
    },
  },
  options: {
    key: 'options',
    kind: 'prop',
    shape: { kind: 'object', fields: {} },
    authoring: {
      displayName: 'Options',
      description: 'Additional editor options bag.',
      editorType: 'object',
    },
  },
  height: {
    key: 'height',
    kind: 'prop',
    shape: { kind: 'unknown' },
    authoring: {
      displayName: 'Height',
      description: 'Editor height.',
      editorType: 'text',
    },
  },
  width: {
    key: 'width',
    kind: 'prop',
    shape: { kind: 'unknown' },
    authoring: {
      displayName: 'Width',
      description: 'Editor width.',
      editorType: 'text',
    },
  },
  onChange: {
    key: 'onChange',
    kind: 'event',
    payload: { kind: 'string' },
    authoring: {
      displayName: 'Change',
      description: 'Runs when the editor value changes.',
    },
  },
  onFocus: {
    key: 'onFocus',
    kind: 'event',
    authoring: {
      displayName: 'Focus',
      description: 'Runs when the editor receives focus.',
    },
  },
  onBlur: {
    key: 'onBlur',
    kind: 'event',
    authoring: {
      displayName: 'Blur',
      description: 'Runs when the editor loses focus.',
    },
  },
  onEditorMount: {
    key: 'onEditorMount',
    kind: 'event',
    payload: {
      kind: 'object',
      fields: { editorId: { kind: 'string' } },
    },
    authoring: {
      displayName: 'Editor Mount',
      description:
        'Runs after the CodeMirror editor (or MergeView) is mounted. Payload: { editorId }. Use the `getEditorView` component handle for imperative access to the EditorView instance.',
    },
  },
  label: {
    key: 'label',
    kind: 'region',
    regionKey: 'label',
    valueFallback: true,
  },
};

export const codeEditorCapabilityContracts = [
  {
    id: 'clear',
    displayName: 'Clear',
    description: 'Clear the editor content (sets value to empty string).',
  },
  {
    id: 'reset',
    displayName: 'Reset',
    description: 'Reset the editor content to its initial value.',
  },
  {
    id: 'focus',
    displayName: 'Focus',
    description: 'Focus the editor.',
  },
  {
    id: 'getEditorView',
    displayName: 'Get EditorView',
    description:
      'Return the underlying CodeMirror EditorView instance. Result is an unserializable EditorView reference (treat as opaque handle).',
    result: { kind: 'unknown' },
  },
] as const satisfies readonly CapabilityContract[];

export const codeEditorRendererDefinition: RendererDefinition = {
  unknownPropPolicy: 'closed',
  type: 'code-editor',
  displayName: 'Code Editor',
  category: 'form',
  sourcePackage: '@nop-chaos/flux-code-editor',
  componentCapabilityContracts: codeEditorCapabilityContracts,
  slots: codeEditorFieldRules,
  validation: {
    kind: 'field',
    valueKind: 'scalar',
    getFieldPath(schema: CodeEditorSchema) {
      return typeof schema.name === 'string' ? schema.name : undefined;
    },
    collectRules(schema: CodeEditorSchema) {
      const rules: Array<{ kind: 'required'; message?: string }> = [];
      if (schema.required) {
        rules.push({ kind: 'required', message: `${schema.label || 'Code'} cannot be empty` });
      }
      return rules;
    },
  },
  wrap: true,
};
