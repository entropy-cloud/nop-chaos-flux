import { type RendererRegistry  } from '@nop-chaos/flux-core';
import { graphRendererBindings } from './graph-definitions.js';

import { installBindings } from '@nop-chaos/flux-react';
export type {
  GraphSchema,
  GraphNode,
  GraphEdge,
  GraphLayout,
  GraphOrientation,
  GraphLevel,
} from './schemas.js';

export { graphRendererDefinitions, graphRendererBindings } from './graph-definitions.js';

export function registerGraphRenderers(registry: RendererRegistry) {
  return installBindings(registry, graphRendererBindings);
}
