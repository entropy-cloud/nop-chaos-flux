import { defineConfig, type PluginOption } from 'vite';
import { fileURLToPath } from 'node:url';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import babel from '@rolldown/plugin-babel';
import tailwindcss from '@tailwindcss/vite';
import { visualizer } from 'rollup-plugin-visualizer';
import { workspacePackageAliases } from '../../vite.workspace-alias.ts';
import { deriveDevServerPort, resolveWorktreeRoot } from '../../packages/flux-test-server/src/worktree-port.ts';

const repoRoot = resolveWorktreeRoot(fileURLToPath(new URL('.', import.meta.url)));
const devServerPort = process.env.FLUX_DEV_PORT
  ? Number(process.env.FLUX_DEV_PORT)
  : deriveDevServerPort(repoRoot);

export default defineConfig(({ mode }) => ({
  // M7: production builds trim the debugger kernel to the minimal collector
  // (`__VUE_OPTIONS_API__`-style literal replacement; dev/test stay true)
  define: {
    __FLUX_DEVTOOLS__: mode === 'production' ? 'false' : 'true',
  },
  resolve: {
    alias: workspacePackageAliases,
  },
  // plan 2476（item 22）：xlang 在线调试 e2e——dev 代理至 D1 mock 服务器
  // （scripts/__tests__/fixtures/xlang-debug-mock-server.mjs，E4 起 Node harness 孵化，
  // 见 e2e-legacy-xlang-debug.harness.test.ts；无 mock 服务器时仅这两个路径不可用，
  // 其余 dev 功能不受影响）
  server: {
    port: devServerPort,
    // Long-running dev servers lose FSEvents notifications on macOS in this
    // large worktree (observed on 4175 after ~2 days: file edits stopped
    // reaching Vite, so CSS/JS were served from a stale compile cache and HMR
    // went silent). Polling is reliable here at a small CPU/latency cost.
    watch: { usePolling: true },
    proxy: {
      '/ws/xlang-debugger': {
        target: 'ws://127.0.0.1:4180',
        ws: true,
      },
      '/r/nop-xlang-debug': {
        target: 'http://127.0.0.1:4180',
        changeOrigin: true,
      },
    },
  },
  plugins: [
    tailwindcss(),
    react(),
    babel({ presets: [reactCompilerPreset({ target: '19' })] }),
    mode === 'analyze'
      ? visualizer({
          filename: 'dist/stats.html',
          gzipSize: true,
          brotliSize: true,
          open: false,
        })
      : undefined,
  ].filter(Boolean) as PluginOption[],
  build: {
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/')) {
            return 'react-vendor';
          }
          // Workspace packages resolve to absolute source paths via
          // vite.workspace-alias (package-name substring matching never hits —
          // the vendor chunks silently collapsed into the entry chunk). Match
          // the resolved package directory instead.
          if (/[\\/]packages[\\/]spreadsheet-(core|renderers)[\\/]/.test(id)) {
            return 'spreadsheet';
          }
          if (/[\\/]packages[\\/]flow-designer-(core|renderers)[\\/]/.test(id)) {
            return 'flow-designer';
          }
          if (/[\\/]packages[\\/]report-designer-(core|renderers)[\\/]/.test(id)) {
            return 'report-designer';
          }
          if (/[\\/]packages[\\/]word-editor-(core|renderers)[\\/]/.test(id)) {
            return 'word-editor';
          }
          if (/[\\/]packages[\\/]flux-code-editor[\\/]/.test(id)) {
            return 'code-editor';
          }
          if (/[\\/]packages[\\/]ui[\\/]/.test(id)) {
            return 'ui';
          }
        },
      },
    },
  },
}));
