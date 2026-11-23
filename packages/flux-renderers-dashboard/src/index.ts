import { type RendererRegistry  } from '@nop-chaos/flux-core';
import { dashboardRendererBinding } from './dashboard-definitions.js';
import { dashboardEditorRendererBinding } from './editor/dashboard-editor-definitions.js';

import { installBindings } from '@nop-chaos/flux-react';
export type {
  DashboardLayoutSchema,
  DashboardPanelSchema,
} from './schemas.js';
export { DashboardRenderer } from './dashboard-renderer.js';
export { dashboardRendererDefinition, dashboardRendererBinding } from './dashboard-definitions.js';
export { DashboardEditorRenderer } from './editor/dashboard-editor-renderer.js';
export { dashboardEditorRendererDefinition, dashboardEditorRendererBinding } from './editor/dashboard-editor-definitions.js';
export {
  DASHBOARD_EDITOR_MANIFEST_V1,
  DASHBOARD_EDITOR_COMMAND_TYPES,
  resolveDashboardEditorManifest,
  dashboardEditorHostContract,
} from './editor/dashboard-editor-manifest.js';
export {
  panelToPixels,
  snapToGrid,
  clampPanelPosition,
  clampPanelSize,
  dragPanel,
  resizePanel,
  findOverlappingPanels,
  sanitizePanels,
  resolveCanvasHeight,
  DEFAULT_COLS,
  DEFAULT_ROW_HEIGHT,
  DEFAULT_GAP,
  type ResizeHandle,
} from './layout-math.js';

export function registerDashboardRenderers(registry: RendererRegistry) {
  return installBindings(registry, [
    dashboardRendererBinding,
    dashboardEditorRendererBinding,
  ]);
}
