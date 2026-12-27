import { defineConfig } from 'vitest/config';
import baseConfig from './vitest.config';

// FW-12 bench slice (`pnpm bench:kernel-dispatch`). Same root/cwd pinning as
// the stryker slice (P1-MA4.1-009): mergeConfig unions arrays, so the include
// globs from vitest.shared.ts must be REPLACED by spreading the base fields
// explicitly and pinning root to this package — otherwise the include globs
// resolve against process cwd (repo root under some drivers) and the whole
// package's default test set would run here.
export default defineConfig({
  ...(baseConfig as Record<string, unknown>),
  root: __dirname,
  test: {
    ...((baseConfig as { test?: Record<string, unknown> }).test ?? {}),
    include: ['src/state-kernel/__tests__/*.bench.ts'],
  },
});
