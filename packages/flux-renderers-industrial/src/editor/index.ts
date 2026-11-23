import { type RendererRegistry  } from '@nop-chaos/flux-core';
import { industrialEditorRendererBindings } from './renderer-definitions.js';

import { installBindings } from '@nop-chaos/flux-react';
/**
 * 编辑器 subpath 入口（`@nop-chaos/flux-renderers-industrial/editor`，E4.2 落地 / E5.1+ 完整实现）。
 *
 * **包结构裁定**：方案 A（design-architecture.md §4.4.1）——编辑器实现放入既有
 * `flux-renderers-industrial` 的 `src/editor/` subpath，经独立注册函数 + subpath `/editor` export +
 * 模块图隔离（主入口 `src/index.ts` 不 import 本模块），保证 `@leafer-in/editor` 不污染 runtime bundle。
 *
 * **公共面**（design-renderer.md §11）：
 * - 注册入口：`registerScadaEditorRenderers`（独立于 runtime `registerScadaRenderers`）
 * - 类型：`ScadaEditorCanvasSchema` / `ScadaEditorCanvasEvents` / `ScadaEditorTestHandle`
 */
export type { ScadaEditorCanvasSchema, ScadaEditorCanvasEvents, ScadaEditorViewportPolicy } from './schemas.js';
export type { ScadaEditorTestHandle } from './editor-test-handle.js';
// plan 2026-08-08-1931-2 Phase 5 / P2-2：包公共面导出 session 投影 type（Omit undoStack），
// 不泄漏内部 UndoStack 实现类（域内部 INV-4）。实现接口 ScadaEditorSession 仅供 editor 域内部 relative path 消费。
export type { ScadaEditorSessionPublic, ScadaEditorMode, ScadaCommitPolicy } from './editor-session.js';
// plan 522 / L5.4（design-template-station.md §5）：模板/站点模型类型 + 宿主 storage 契约 + 内存 store 工厂。
export type { ScadaTemplate, ScadaTemplateStorage } from './template/template-model.js';
export type { ScadaScreenMeta, ScadaStation, ScadaStationStorage } from './station/station-model.js';
export { createInMemoryTemplateStorage } from './template/template-model.js';
export { createInMemoryStationStorage, EMPTY_SCREEN_DOCUMENT } from './station/station-model.js';
// plan 522 / L5.5（design-renderer.md §13.2）：preview 注入通道类型（host 自接通道时消费）。
export type { PreviewInjectionSurface, PreviewDataInjectorOptions } from './preview/preview-data-injector.js';

/**
 * 编辑器 renderer 定义数组（plan 2026-08-09-1300-1 Phase 2 / 1931-P2-4）。
 *
 * 与主入口 `industrialRendererDefinitions`（`src/index.ts`）对称导出——供 host 自定义注册
 * （选择性注册 editor renderer / 自建 registry / 顺序控制），与所有兄弟 `flux-renderers-*` 包注册模式对齐。
 * `registerScadaEditorRenderers` 仍是一键全注册便捷入口。
 */
export { industrialEditorRendererDefinitions, industrialEditorRendererBindings } from './renderer-definitions.js';
export {
  SCADA_EDITOR_MANIFEST_V1,
  SCADA_EDITOR_MANIFEST_COMMAND_TYPES,
  resolveScadaEditorManifest,
  scadaEditorHostContract,
} from './scada-editor-manifest.js';
export {
  SCADA_EDITOR_DOMAIN_KIND,
  SCADA_EDITOR_DOMAIN_COMMANDS,
  hasScadaDiffChanges,
  createScadaEditorDomainAdapter,
  registerScadaEditorDomain,
} from './editor-core-adapter.js';

/**
 * `scada-editor-canvas` renderer 注册入口（design-renderer.md §11）。
 *
 * 注册 `scada-editor-canvas` renderer 定义（E5.1 完整 fields/regions）。
 * 与 runtime `registerScadaRenderers`（主入口 `src/index.ts`）**完全独立**——
 * 不注册 runtime 内置图元（图元库面板经 runtime `registerScadaSymbols` 复用，design-renderer.md §3）。
 */
export function registerScadaEditorRenderers(registry: RendererRegistry) {
  return installBindings(registry, industrialEditorRendererBindings);
}
