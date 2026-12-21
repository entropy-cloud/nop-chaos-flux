import React from 'react';
import { createRendererRegistry } from '@nop-chaos/flux-core';
import { createFormulaCompiler } from '@nop-chaos/flux-formula';
import { createDefaultEnv, createSchemaRenderer } from '@nop-chaos/flux-react';
import { registerBasicRenderers } from '@nop-chaos/flux-renderers-basic';
import { registerContentRenderers } from '@nop-chaos/flux-renderers-content';
import { registerDataRenderers } from '@nop-chaos/flux-renderers-data';
import { registerFormAdvancedRenderers } from '@nop-chaos/flux-renderers-form-advanced';
import { registerFormRenderers } from '@nop-chaos/flux-renderers-form/definitions';
import { registerLayoutRenderers } from '@nop-chaos/flux-renderers-layout';
import { registerMobileRenderers } from '@nop-chaos/flux-renderers-mobile';
import { registerSchedulingRenderers } from '@nop-chaos/flux-renderers-scheduling';
import { registerThreeRenderers } from '@nop-chaos/flux-renderers-3d';
// plan 2474 Phase 2：只经轻子路径进包（重 index 禁触——renderer-lazy-loading.md 约定）；
// definition/field rules 同步注册，CE/lezer 实现落异步 chunk（three-canvas 同型懒边界）
import { registerXlangDebugEditorRenderers } from '@nop-chaos/flux-xlang-debug/definitions';
import './style.css';

import type {
  FluxRendererEnv,
  FluxRendererRegistry,
  FluxSchemaRendererComponent,
  FluxSchemaRendererProps,
} from './types.js';

export { registerXlangDebugEditorRenderers } from '@nop-chaos/flux-xlang-debug/definitions';

export type {
  FluxApiRequest,
  FluxApiRequestContext,
  FluxApiResponse,
  FluxRendererDefinition,
  FluxRendererEnv,
  FluxRendererRegistry,
  FluxSchema,
  FluxSchemaNode,
  FluxSchemaRendererComponent,
  FluxSchemaRendererProps,
  FluxSchemaValue,
} from './types.js';

export const FLUX_ROOT_CLASS = 'nop-flux-root';

export function registerDefaultFluxRenderers(registry: FluxRendererRegistry): FluxRendererRegistry {
  registerBasicRenderers(registry);
  registerFormRenderers(registry);
  registerFormAdvancedRenderers(registry);
  registerDataRenderers(registry);
  registerContentRenderers(registry);
  registerLayoutRenderers(registry);
  // mobile 交互族（pull-refresh/infinite-scroll/swipe-cell/countdown/...）：
  // 壳（nop-chaos-next）的移动端形态依赖本 bundle 缺省注册
  registerMobileRenderers(registry);
  registerSchedulingRenderers(registry);
  // 3D 渲染族：注册同步、实现经 createLazyRendererComponent 落在 three-canvas
  // 异步 chunk——three.js 只在首个 three-canvas 节点渲染时加载，不进主 chunk
  registerThreeRenderers(registry);
  // xlang 在线调试编辑器（plan 2474）：同型懒边界——definition 同步注册，
  // codemirror/lezer 实现只在首个 'xlang-debug-editor' 节点渲染时加载
  registerXlangDebugEditorRenderers(registry);
  return registry;
}

export function createFluxRendererRegistry(): FluxRendererRegistry {
  return registerDefaultFluxRenderers(createRendererRegistry());
}

export function createDefaultFluxEnv(input?: Partial<FluxRendererEnv>): FluxRendererEnv {
  return createDefaultEnv(input);
}

export function createFluxSchemaRendererWithRegistry(
  registry: FluxRendererRegistry,
): FluxSchemaRendererComponent {
  const SchemaRenderer = createSchemaRenderer();
  const formulaCompiler = createFormulaCompiler();

  return function FluxSchemaRenderer(props: FluxSchemaRendererProps) {
    return (
      <div className={FLUX_ROOT_CLASS}>
        <SchemaRenderer
          schema={props.schema}
          schemaUrl={props.schemaUrl}
          schemaRevision={props.schemaRevision}
          env={props.env}
          data={props.data}
          formulaCompiler={formulaCompiler}
          registry={registry}
          plugins={props.plugins}
          pageStore={props.pageStore}
          surfaceRuntime={props.surfaceRuntime}
          moduleCache={props.moduleCache}
          parentScope={props.parentScope}
          actionScope={props.actionScope}
          componentRegistry={props.componentRegistry}
          strictValidation={props.strictValidation}
          monitor={props.monitor}
          onRuntimeChange={props.onRuntimeChange}
          onComponentRegistryChange={props.onComponentRegistryChange}
          onActionScopeChange={props.onActionScopeChange}
          onActionError={props.onActionError}
        />
      </div>
    );
  };
}

export function createFluxSchemaRenderer(): FluxSchemaRendererComponent {
  return createFluxSchemaRendererWithRegistry(createFluxRendererRegistry());
}
