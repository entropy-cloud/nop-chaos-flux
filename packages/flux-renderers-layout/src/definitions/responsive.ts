import type { RendererDefinition, Slot, SlotKey } from '@nop-chaos/flux-core';
import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import { ResponsiveRenderer } from '../responsive-renderer.js';
import type { ResponsiveSchema } from '../schemas.js';

const responsiveRendererDefinition =     {
      unknownPropPolicy: 'closed',

      type: 'responsive',
      displayName: 'Responsive',
      category: 'layout',
      sourcePackage: '@nop-chaos/flux-renderers-layout',
      slots: {
        variants: {
          key: 'variants',
          kind: 'prop',
          shape: {
            kind: 'array',
            item: {
              kind: 'schema-definition',
              fieldRules: {
                key: 'literal',
                min: 'literal',
                max: 'literal',
                body: {
                  kind: 'region',
                  regionKey: 'bodyRegionKey',
                  params: ['variant', 'index', 'key'],
                  isolate: false,
                },
              },
            },
          },
          authoring: {
            displayName: 'Variants',
            description:
              'Structural responsive variants. First variant whose min/max bounds match wins; otherwise the first variant without bounds (default tree) renders.',
            editorType: 'object-array',
          },
        },
      } satisfies Record<SlotKey<ResponsiveSchema>, Slot>,
    } satisfies RendererDefinition<ResponsiveSchema>;

export const responsiveRendererBinding: RendererBinding = bindComponent(
  responsiveRendererDefinition,
  ResponsiveRenderer,
);
