import { type RendererRegistry  } from '@nop-chaos/flux-core';
import { mapRendererBindings } from './map-renderer-definitions.js';

import { installBindings } from '@nop-chaos/flux-react';
export type {
  MapSchema,
  MapBasemapSchema,
  MapVisualMapSchema,
  MapRegionDatum,
  MapPinDatum,
  MapBuiltinGeojsonName,
  MapClickPayload,
  MapType,
} from './schemas.js';

export { mapRendererDefinitions, mapRendererBindings } from './map-renderer-definitions.js';

export function registerMapRenderers(registry: RendererRegistry) {
  return installBindings(registry, mapRendererBindings);
}
