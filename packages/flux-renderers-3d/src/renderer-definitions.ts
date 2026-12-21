import { type RendererDefinition, type RendererRegistry } from '@nop-chaos/flux-core';
import { createLazyRendererComponent, bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import { installBindings } from '@nop-chaos/flux-react';
import type { ThreeCanvasSchema } from './schemas.js';
import type { Slot, SlotKey } from '@nop-chaos/flux-core';

// 统一延迟加载机制（flux-react createLazyRendererComponent）：three.js 全量留在
// three-canvas 异步 chunk（renderer-definitions 是宿主注册路径，禁止静态触达 three）。
const LazyThreeCanvasRenderer = createLazyRendererComponent<ThreeCanvasSchema>(() =>
  import('./renderer/three-canvas.js').then((m) => m.ThreeCanvasRenderer),
);

export const threeCanvasRendererDefinition: RendererDefinition = {
  unknownPropPolicy: 'closed',

  type: 'three-canvas',
  displayName: 'Three Canvas',
  category: '3d',
  slots: {
    scene: {
      key: 'scene',
      kind: 'prop',
      shape: { kind: 'unknown' },
      authoring: {
        displayName: 'Scene Config',
        description:
          'Three.js scene config (camera/lights/environment/models). See docs/components/threejs-integration/design-renderer.md §1. Source-enabled.',
        editorType: 'code',
      },
    },
    bindings: {
      key: 'bindings',
      kind: 'prop',
      shape: {
        kind: 'array',
        item: {
          kind: 'schema-definition',
          fieldRules: {
            // 字面量保留位（plan 469 Fix）：表达式字符串（${expr}/convert）必须原样到达绑定桥
            // （design-data-binding.md §1，求值入口在 useBindingBridge，不在 props 编译层）。
            // 编译器包 preserve-literal 信封，渲染器经 binding-literals.ts 解包。
            source: { kind: 'literal', sourceKey: 'expression' },
            condition: { kind: 'literal', sourceKey: 'expression' },
            transform: { kind: 'literal', sourceKey: 'convert' },
          },
        },
      },
      authoring: {
        displayName: 'Data Bindings',
        description:
          'DataBinding[]: scope expression → model property with optional transform/condition (I2.2). See design-data-binding.md §1.',
        editorType: 'code',
      },
    },
    dataSources: {
      key: 'dataSources',
      kind: 'prop',
      shape: { kind: 'unknown' },
      authoring: {
        displayName: 'Data Sources',
        description:
          'IndustrialTagConfig[] declarative industrial data sources (id/url/tags/polling), wired to env.openSocket via IndustrialAdapter. See docs/components/threejs-integration/design-protocol.md §4. Static config — no ${} expressions.',
        editorType: 'code',
      },
    },
    events: {
      key: 'events',
      kind: 'prop',
      shape: { kind: 'unknown' },
      authoring: {
        displayName: 'Events',
        description:
          'Schema-level event hooks (onObjectClick/onObjectHover/onReady/onError). Dispatched via createNormalizedActionEvent + helpers.dispatch.',
        editorType: 'code',
      },
    },
    height: {
      key: 'height',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: {
        displayName: 'Height',
        description:
          "Container height (CSS value, plan 473 V3-F4). Default '400px'. Pure container styling — not scene semantics.",
        editorType: 'text',
        defaultValue: '400px',
      },
    },
    loading: {
      key: 'loading',
      kind: 'region',
      regionKey: 'loading',
    },
    empty: {
      key: 'empty',
      kind: 'region',
      regionKey: 'empty',
    },
  } satisfies Record<SlotKey<ThreeCanvasSchema>, Slot>,
};

export const threeCanvasRendererBinding: RendererBinding = bindComponent(
  threeCanvasRendererDefinition,
  LazyThreeCanvasRenderer,
);

export function registerThreeRenderers(registry: RendererRegistry) {
  return installBindings(registry, [threeCanvasRendererBinding]);
}
