import type { RendererDefinition } from '@nop-chaos/flux-core';
import { stepsRendererBinding, timelineRendererBinding } from './process-display-definitions.js';
import { wizardRendererBinding } from './wizard-renderer-definition.js';
import { resizableRendererBinding } from './resizable-renderer-definition.js';
import type { RendererBinding } from '@nop-chaos/flux-react';
import { gridRendererBinding } from './definitions/grid.js';
import { collapseRendererBinding } from './definitions/collapse.js';
import { buttonGroupRendererBinding } from './definitions/button-group.js';
import { dropdownButtonRendererBinding } from './definitions/dropdown-button.js';
import { responsiveRendererBinding } from './definitions/responsive.js';

export const layoutRendererBindings: RendererBinding[] = [
  wizardRendererBinding,
  gridRendererBinding,
  collapseRendererBinding,
  buttonGroupRendererBinding,
  dropdownButtonRendererBinding,
  stepsRendererBinding,
  timelineRendererBinding,
  responsiveRendererBinding,
  resizableRendererBinding,
];

export const layoutRendererDefinitions: RendererDefinition[] = layoutRendererBindings.map(
  (binding) => binding.definition,
);
