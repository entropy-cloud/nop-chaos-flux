import type { RendererDefinition, RendererRegistry } from '@nop-chaos/flux-core';
import { installBindings } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import { fieldsetRendererBinding } from './renderers/fieldset.js';
import { formRendererBinding } from './renderers/form-definition.js';
import { hiddenRendererBinding } from './renderers/hidden-renderer.js';
import { inputRendererBindings } from './renderers/input.js';
import { dateRendererBindings } from './renderers/date-renderer-definitions.js';
import { markdownEditorRendererBinding } from './renderers/markdown-editor-renderer.js';
import { formAtomsRendererBindings } from './renderers/form-atoms-renderer-definitions.js';
import { inputCityRendererBinding, orgSelectRendererBindings } from './renderers/org/org-renderer-definitions.js';
import { inputSignatureRendererBinding } from './renderers/signature-renderer-definitions.js';
import { inputVerificationRendererBinding } from './renderers/verification-renderer-definitions.js';
import { cronEditorRendererBinding } from './renderers/cron-editor-renderer-definitions.js';

export { formRendererBinding, formRendererDefinition } from './renderers/form-definition.js';
export { fieldsetRendererDefinition } from './renderers/fieldset.js';
export { hiddenRendererDefinition } from './renderers/hidden-renderer.js';
export { inputRendererDefinitions } from './renderers/input.js';
export { dateRendererDefinitions } from './renderers/date-renderer-definitions.js';
export { markdownEditorRendererDefinition } from './renderers/markdown-editor-renderer.js';
export { formAtomsRendererDefinitions } from './renderers/form-atoms-renderer-definitions.js';
export { inputCityRendererDefinition, orgSelectRendererDefinitions } from './renderers/org/org-renderer-definitions.js';
export { inputSignatureRendererDefinition } from './renderers/signature-renderer-definitions.js';
export { inputVerificationRendererDefinition } from './renderers/verification-renderer-definitions.js';
export { cronEditorRendererDefinition } from './renderers/cron-editor-renderer-definitions.js';

export const formRendererBindings: RendererBinding[] = [
  formRendererBinding,
  fieldsetRendererBinding,
  hiddenRendererBinding,
  ...inputRendererBindings,
  ...dateRendererBindings,
  markdownEditorRendererBinding,
  ...formAtomsRendererBindings,
  ...orgSelectRendererBindings,
  inputCityRendererBinding,
  inputSignatureRendererBinding,
  inputVerificationRendererBinding,
  cronEditorRendererBinding,
];

export const formRendererDefinitions: RendererDefinition[] = formRendererBindings.map(
  (binding) => binding.definition,
);

export function registerFormRenderers(registry: RendererRegistry) {
  return installBindings(registry, formRendererBindings);
}
