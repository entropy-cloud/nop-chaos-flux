import { fileURLToPath, URL } from 'node:url';

// Record<string, string>: the 76-key literal type blows TS's stack depth when
// compared against Vite's Alias/PluginOption unions (pre-existing playground
// vite.config.ts TS2321/TS2769, collapsed to a nominal map here).
export const workspacePackageAliases: Record<string, string> = {
  '@nop-chaos/flux-core': fileURLToPath(
    new URL('./packages/flux-core/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/flux-action-core': fileURLToPath(
    new URL('./packages/flux-action-core/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/flux-compiler': fileURLToPath(
    new URL('./packages/flux-compiler/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/flux-formula': fileURLToPath(
    new URL('./packages/flux-formula/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/flux-i18n': fileURLToPath(
    new URL('./packages/flux-i18n/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/flux-print-core': fileURLToPath(
    new URL('./packages/flux-print-core/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/flux-print-renderers': fileURLToPath(
    new URL('./packages/flux-print-renderers/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/flux-i18n/locales/zh-CN': fileURLToPath(
    new URL('./packages/flux-i18n/src/locales/zh-CN.ts', import.meta.url),
  ),
  '@nop-chaos/flux-i18n/locales/en-US': fileURLToPath(
    new URL('./packages/flux-i18n/src/locales/en-US.ts', import.meta.url),
  ),
  '@nop-chaos/nop-debugger': fileURLToPath(
    new URL('./packages/nop-debugger/src/index.tsx', import.meta.url),
  ),
  '@nop-chaos/nop-debugger/share-evidence': fileURLToPath(
    new URL('./packages/nop-debugger/src/share-evidence.ts', import.meta.url),
  ),
  '@nop-chaos/nop-debugger-ai/panel': fileURLToPath(
    new URL('./packages/nop-debugger-ai/src/panel/index.ts', import.meta.url),
  ),
  '@nop-chaos/nop-debugger-ai': fileURLToPath(
    new URL('./packages/nop-debugger-ai/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/flux-runtime': fileURLToPath(
    new URL('./packages/flux-runtime/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/flux-react-bindings': fileURLToPath(
    new URL('./packages/flux-react-bindings/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/flux-react/default-spacing.css': fileURLToPath(
    new URL('./packages/flux-react/src/default-spacing.css', import.meta.url),
  ),
  '@nop-chaos/flux-react/unstable': fileURLToPath(
    new URL('./packages/flux-react/src/unstable.ts', import.meta.url),
  ),
  '@nop-chaos/flux-react/test-support': fileURLToPath(
    new URL('./packages/flux-react/src/test-support.ts', import.meta.url),
  ),
  '@nop-chaos/flux-react': fileURLToPath(
    new URL('./packages/flux-react/src/index.tsx', import.meta.url),
  ),
  '@nop-chaos/flux/style.css': fileURLToPath(
    new URL('./packages/flux-bundle/src/style.css', import.meta.url),
  ),
  '@nop-chaos/flux': fileURLToPath(
    new URL('./packages/flux-bundle/src/index.tsx', import.meta.url),
  ),
  '@nop-chaos/flux-renderers-basic/styles.css': fileURLToPath(
    new URL('./packages/flux-renderers-basic/src/styles.css', import.meta.url),
  ),
  '@nop-chaos/flux-renderers-basic': fileURLToPath(
    new URL('./packages/flux-renderers-basic/src/index.tsx', import.meta.url),
  ),
  '@nop-chaos/flux-renderers-form/definitions': fileURLToPath(
    new URL('./packages/flux-renderers-form/src/definitions.ts', import.meta.url),
  ),
  '@nop-chaos/flux-renderers-form/styles.css': fileURLToPath(
    new URL('./packages/flux-renderers-form/src/styles.css', import.meta.url),
  ),
  '@nop-chaos/flux-renderers-form': fileURLToPath(
    new URL('./packages/flux-renderers-form/src/index.tsx', import.meta.url),
  ),
  '@nop-chaos/flux-renderers-form-advanced/styles.css': fileURLToPath(
    new URL('./packages/flux-renderers-form-advanced/src/styles.css', import.meta.url),
  ),
  '@nop-chaos/flux-renderers-form-advanced': fileURLToPath(
    new URL('./packages/flux-renderers-form-advanced/src/index.tsx', import.meta.url),
  ),
  '@nop-chaos/flux-renderers-mobile/styles.css': fileURLToPath(
    new URL('./packages/flux-renderers-mobile/src/styles.css', import.meta.url),
  ),
  '@nop-chaos/flux-renderers-data': fileURLToPath(
    new URL('./packages/flux-renderers-data/src/index.tsx', import.meta.url),
  ),
  '@nop-chaos/flux-renderers-mobile': fileURLToPath(
    new URL('./packages/flux-renderers-mobile/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/flux-renderers-content/styles.css': fileURLToPath(
    new URL('./packages/flux-renderers-content/src/styles.css', import.meta.url),
  ),
  '@nop-chaos/flux-renderers-content': fileURLToPath(
    new URL('./packages/flux-renderers-content/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/flux-renderers-ai/styles.css': fileURLToPath(
    new URL('./packages/flux-renderers-ai/src/styles.css', import.meta.url),
  ),
  '@nop-chaos/flux-renderers-ai/rich-text': fileURLToPath(
    new URL('./packages/flux-renderers-ai/src/rich-text/index.ts', import.meta.url),
  ),
  '@nop-chaos/flux-renderers-ai': fileURLToPath(
    new URL('./packages/flux-renderers-ai/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/flux-renderers-layout/styles.css': fileURLToPath(
    new URL('./packages/flux-renderers-layout/src/styles.css', import.meta.url),
  ),
  '@nop-chaos/flux-renderers-layout': fileURLToPath(
    new URL('./packages/flux-renderers-layout/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/theme-tokens/styles.css': fileURLToPath(
    new URL('./packages/theme-tokens/src/styles.css', import.meta.url),
  ),
  '@nop-chaos/theme-tokens/layers.css': fileURLToPath(
    new URL('./packages/theme-tokens/src/layers.css', import.meta.url),
  ),
  '@nop-chaos/theme-tokens': fileURLToPath(
    new URL('./packages/theme-tokens/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/flux-renderers-scheduling/styles.css': fileURLToPath(
    new URL('./packages/flux-renderers-scheduling/src/styles.css', import.meta.url),
  ),
  '@nop-chaos/flux-renderers-scheduling': fileURLToPath(
    new URL('./packages/flux-renderers-scheduling/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/flux-renderers-graph/styles.css': fileURLToPath(
    new URL('./packages/flux-renderers-graph/src/styles.css', import.meta.url),
  ),
  '@nop-chaos/flux-renderers-graph': fileURLToPath(
    new URL('./packages/flux-renderers-graph/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/flux-renderers-3d': fileURLToPath(
    new URL('./packages/flux-renderers-3d/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/flux-renderers-industrial/styles.css': fileURLToPath(
    new URL('./packages/flux-renderers-industrial/src/styles.css', import.meta.url),
  ),
  // plan 2026-08-08-0900-1 Phase 4 / P2 #40：editor/styles.css 别名须在 editor（前缀匹配）之前，
  // 否则 vite 把 editor/styles.css 解析成 editor/index.ts/styles.css（ENOTDIR）。
  '@nop-chaos/flux-renderers-industrial/editor/styles.css': fileURLToPath(
    new URL('./packages/flux-renderers-industrial/src/editor/styles.css', import.meta.url),
  ),
  '@nop-chaos/flux-renderers-industrial/editor': fileURLToPath(
    new URL('./packages/flux-renderers-industrial/src/editor/index.ts', import.meta.url),
  ),
  // plan 809 M1：runtime 子路径（jsdom/node-safe 注册面）须在裸键之前（前缀匹配，
  // editor/styles.css 同排布纪律）。
  '@nop-chaos/flux-renderers-industrial/runtime': fileURLToPath(
    new URL('./packages/flux-renderers-industrial/src/runtime.ts', import.meta.url),
  ),
  '@nop-chaos/flux-renderers-industrial': fileURLToPath(
    new URL('./packages/flux-renderers-industrial/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/flux-renderers-pivot/styles.css': fileURLToPath(
    new URL('./packages/flux-renderers-pivot/src/styles.css', import.meta.url),
  ),
  '@nop-chaos/flux-renderers-pivot': fileURLToPath(
    new URL('./packages/flux-renderers-pivot/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/flux-renderers-map/styles.css': fileURLToPath(
    new URL('./packages/flux-renderers-map/src/styles.css', import.meta.url),
  ),
  '@nop-chaos/flux-renderers-map': fileURLToPath(
    new URL('./packages/flux-renderers-map/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/flux-code-editor': fileURLToPath(
    new URL('./packages/flux-code-editor/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/flux-code-editor/code-editor-styles.css': fileURLToPath(
    new URL('./packages/flux-code-editor/src/code-editor-styles.css', import.meta.url),
  ),
  '@nop-chaos/flux-xlang-lang': fileURLToPath(
    new URL('./packages/flux-xlang-lang/src/index.ts', import.meta.url),
  ),
  // plan 2474：子路径键必须在裸键之前（前缀匹配首键生效，form definitions 块同排布）
  '@nop-chaos/flux-xlang-debug/definitions': fileURLToPath(
    new URL('./packages/flux-xlang-debug/src/assembly/renderer.ts', import.meta.url),
  ),
  '@nop-chaos/flux-xlang-debug': fileURLToPath(
    new URL('./packages/flux-xlang-debug/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/ui/styles.css': fileURLToPath(
    new URL('./packages/ui/src/styles/index.css', import.meta.url),
  ),
  '@nop-chaos/ui/base.css': fileURLToPath(
    new URL('./packages/ui/src/styles/base.css', import.meta.url),
  ),
  '@nop-chaos/ui/chart': fileURLToPath(
    new URL('./packages/ui/src/components/ui/chart.tsx', import.meta.url),
  ),
  '@nop-chaos/ui/lib/utils': fileURLToPath(
    new URL('./packages/ui/src/lib/utils.ts', import.meta.url),
  ),
  '@nop-chaos/ui/lib/i18n': fileURLToPath(
    new URL('./packages/ui/src/lib/i18n.ts', import.meta.url),
  ),
  '@nop-chaos/ui': fileURLToPath(new URL('./packages/ui/src/index.ts', import.meta.url)),
  '@nop-chaos/spreadsheet-core': fileURLToPath(
    new URL('./packages/spreadsheet-core/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/spreadsheet-renderers/canvas-styles.css': fileURLToPath(
    new URL('./packages/spreadsheet-renderers/src/canvas-styles.css', import.meta.url),
  ),
  '@nop-chaos/spreadsheet-renderers': fileURLToPath(
    new URL('./packages/spreadsheet-renderers/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/report-designer-core': fileURLToPath(
    new URL('./packages/report-designer-core/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/report-designer-nop-report': fileURLToPath(
    new URL('./packages/report-designer-nop-report/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/report-designer-renderers/report-field-panel.css': fileURLToPath(
    new URL('./packages/report-designer-renderers/src/report-field-panel.css', import.meta.url),
  ),
  '@nop-chaos/report-designer-renderers': fileURLToPath(
    new URL('./packages/report-designer-renderers/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/flow-designer-core': fileURLToPath(
    new URL('./packages/flow-designer-core/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/editor-core': fileURLToPath(
    new URL('./packages/editor-core/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/page-designer-core': fileURLToPath(
    new URL('./packages/page-designer-core/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/page-designer-renderers': fileURLToPath(
    new URL('./packages/page-designer-renderers/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/flux-renderers-dashboard/styles.css': fileURLToPath(
    new URL('./packages/flux-renderers-dashboard/src/styles.css', import.meta.url),
  ),
  '@nop-chaos/flux-renderers-dashboard': fileURLToPath(
    new URL('./packages/flux-renderers-dashboard/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/flow-designer-renderers/unstable': fileURLToPath(
    new URL('./packages/flow-designer-renderers/src/unstable.ts', import.meta.url),
  ),
  '@nop-chaos/flow-designer-renderers/designer-theme.css': fileURLToPath(
    new URL('./packages/flow-designer-renderers/src/designer-theme.css', import.meta.url),
  ),
  '@nop-chaos/flow-designer-renderers': fileURLToPath(
    new URL('./packages/flow-designer-renderers/src/index.tsx', import.meta.url),
  ),
  '@nop-chaos/word-editor-core': fileURLToPath(
    new URL('./packages/word-editor-core/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/word-editor-renderers': fileURLToPath(
    new URL('./packages/word-editor-renderers/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/word-editor-renderers/styles.css': fileURLToPath(
    new URL('./packages/word-editor-renderers/src/styles.css', import.meta.url),
  ),
  '@nop-chaos/flux-test-server': fileURLToPath(
    new URL('./packages/flux-test-server/src/index.ts', import.meta.url),
  ),
  '@nop-chaos/flux-test-driver': fileURLToPath(
    new URL('./packages/flux-test-driver/src/index.ts', import.meta.url),
  ),
};
