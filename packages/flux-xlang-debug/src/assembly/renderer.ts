import type { RendererDefinition, BaseSchema, RendererRegistry, Slot } from '@nop-chaos/flux-core';
import { createLazyRendererComponent, bindComponent, installBindings } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';

export { createCompileService, type CompileFetcherAdapterOptions } from './compile-service.js';

/** xlang-debug-editor schema（plan 621 M4：被消费 prop 均需 field rule）。 */
export interface XlangDebugEditorSchema extends BaseSchema {
  type: 'xlang-debug-editor';
  /** 调试文档锚点（gutter/sync/诊断编译共用）。 */
  sourcePath: string;
  /** WS 网关地址（/ws/xlang-debugger）。 */
  serverUrl?: string;
  /** 初始源码。 */
  initialSource?: string;
}

/**
 * 注册面组件 = 懒边界（plan 2474 Phase 1，three-canvas 先例）：definition/field
 * rules 同步、实现（xlang-debug-editor.js 携 CE/lezer 重图）动态 chunk 按需加载。
 * 本模块属 **轻路径**（@nop-chaos/flux-xlang-debug/definitions 注册面，bundle 门面
 * 唯一 import 点）——不得静态 import 重模块，lazy-loading-guard.test.ts 守卫。
 */
const LazyXlangDebugEditorRenderer = createLazyRendererComponent<XlangDebugEditorSchema>(() =>
  import('./xlang-debug-editor.js').then((m) => m.XlangDebugEditorRenderer),
);

export const xlangDebugEditorFieldRules: Record<string, Slot> = {
  sourcePath: {
    key: 'sourcePath',
    kind: 'prop',
    shape: { kind: 'string' },
    required: true,
    authoring: {
      displayName: 'Source Path',
      description: 'Debug document anchor shared by gutter/sync/diagnostics.',
    },
  },
  serverUrl: {
    key: 'serverUrl',
    kind: 'prop',
    shape: { kind: 'string' },
    required: true,
    authoring: {
      displayName: 'Server URL',
      description: 'WS gateway address (/ws/xlang-debugger).',
    },
  },
  initialSource: {
    key: 'initialSource',
    kind: 'prop',
    shape: { kind: 'string' },
    authoring: {
      displayName: 'Initial Source',
      description: 'Initial xlang source text.',
      editorType: 'textarea',
    },
  },
};

export const xlangDebugEditorRendererDefinition: RendererDefinition = {
  unknownPropPolicy: 'closed',
  type: 'xlang-debug-editor',
  displayName: 'Xlang Debug Editor',
  category: 'advanced',
  sourcePackage: '@nop-chaos/flux-xlang-debug',
  slots: xlangDebugEditorFieldRules,
};

export const xlangDebugEditorRendererBinding: RendererBinding = bindComponent(
  xlangDebugEditorRendererDefinition,
  LazyXlangDebugEditorRenderer,
);

/** 注册进 flux renderer registry（照 registerCodeEditorRenderers 先例）。 */
export function registerXlangDebugEditorRenderers(registry: RendererRegistry): void {
  installBindings(registry, [xlangDebugEditorRendererBinding]);
}
