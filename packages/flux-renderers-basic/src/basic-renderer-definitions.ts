import type { RendererDefinition } from '@nop-chaos/flux-core';
import { tabsRendererBinding } from './tabs-renderer-definition.js';
import {
  commandPaletteRendererBinding,
  dialogRendererBinding,
  drawerRendererBinding,
} from './surface-renderer-definitions.js';
import { auxRendererBindings } from './aux-renderer-definitions.js';
import type { RendererBinding } from '@nop-chaos/flux-react';
import { layoutRendererBindings } from './definitions/layout.js';
import {
  badgeRendererBinding,
  iconRendererBinding,
  textRendererBinding,
} from './definitions/content.js';
import { buttonRendererBinding } from './definitions/actions.js';
import { keyboardRendererBinding } from './definitions/logic.js';

export const basicRendererBindings: RendererBinding[] = [
  ...auxRendererBindings,
  ...layoutRendererBindings,
  textRendererBinding,
  buttonRendererBinding,
  iconRendererBinding,
  badgeRendererBinding,
  keyboardRendererBinding,
  dialogRendererBinding,
  drawerRendererBinding,
  commandPaletteRendererBinding,
  tabsRendererBinding,
];

export const basicRendererDefinitions: RendererDefinition[] = basicRendererBindings.map(
  (binding) => binding.definition,
);
