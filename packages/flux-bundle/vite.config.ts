import { defineConfig } from 'vite';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import babel from '@rolldown/plugin-babel';
import { fileURLToPath, URL } from 'node:url';
import { workspacePackageAliases } from '../../vite.workspace-alias';

// 所有 use-sync-external-store/* 路径（含 /shim/index.js、/shim/with-selector.js）
// 重定向到本包的 ESM stub。npm 包的 shim 是 CJS，在浏览器 ESM 下会抛
// "does not provide an export named 'useSyncExternalStore'" 或 require('react')。
// stub 用 React 19 原生 useSyncExternalStore + flux-react 的 WithSelector 实现。
const useSyncESMShim = fileURLToPath(
  new URL('./src/use-sync-external-store-shim.ts', import.meta.url),
);

const hostOwnedExternal = [
  /^react(\/.*)?$/,
  /^react-dom(\/.*)?$/,
  /^zustand(\/.*)?$/,
  /^lucide-react(\/.*)?$/,
  /^recharts(\/.*)?$/,
  /^echarts(\/.*)?$/,
  /^i18next(\/.*)?$/,
  /^react-i18next(\/.*)?$/,
  /^@nop-chaos\/ui(\/.*)?$/,
];

export default defineConfig({
  resolve: {
    alias: [
      { find: /^use-sync-external-store(\/.*)?$/, replacement: useSyncESMShim },
      ...Object.entries(workspacePackageAliases).map(([find, replacement]) => ({
        find,
        replacement,
      })),
    ],
  },
  plugins: [
    react(),
    // 对齐 playground（apps/playground/vite.config.ts）：分发产物同样走 React
    // Compiler 自动 memo 化——renderer 行级/项级 memo 保护此前只存在于
    // playground 构建链，npm 消费面（perf 文档 locality 门禁的依赖面）缺失。
    // bail 由 react-compiler-bail-ledger 登记（'use no memo' 4 处）。
    babel({ presets: [reactCompilerPreset({ target: '19' })] }),
  ],
  build: {
    target: 'es2022',
    sourcemap: true,
    minify: false,
    cssCodeSplit: false,
    lib: {
      entry: './src/index.tsx',
      formats: ['es'],
      fileName: 'index',
      cssFileName: 'style',
    },
    rolldownOptions: {
      external: hostOwnedExternal,
      output: {
        // 动态 chunk 必须落盘为独立文件（echarts-setup / chart-renderer /
        // three-canvas 等懒实现，重库只被这些 chunk 引用）：false 会把动态
        // import 内联回单文件，重库相对主 chunk 变静态依赖，宿主侧失去
        // 按需加载边界。
        codeSplitting: true,
        manualChunks(id) {
          // scheduling 族实现（gantt grid / kanban board / barcode-input 等）
          // 经 registerDefaultFluxRenderers 静态注册，此前全部落进主 chunk；
          // 切出独立 chunk 为主 chunk 减负（静态导入关系不变，零行为）。
          if (/[\\/]packages[\\/]flux-renderers-scheduling[\\/]/.test(id)) {
            return 'scheduling';
          }
        },
      },
    },
  },
});
