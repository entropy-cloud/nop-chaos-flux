import { transformSync } from '@babel/core';
import { reactCompilerPreset } from '@vitejs/plugin-react';
import type { PluginOption } from 'vite';
import { createSharedVitestConfig } from '../../vitest.shared';

// IS-w2b-date-family-001 回归基线（arm11 R6 落钉 / R7 修复后保留）：按产品
// 构建基线（apps/playground 全量 reactCompilerPreset）为 calendar.tsx 启用
// 编译器变换。产品链中 React Compiler 对 Calendar 整体 bail（String.raw 标签
// 模板 cooked≠raw）→ components 身份稳定性由手动 useCallback/useMemo 承担
//（arm11 R7 恢复，见 docs/audits/2026-12-10-arm11-R7-calendar-compiler-bail-fix.md）；
// 此变换使单测环境与产品基线保持同源（Calendar bail / CalendarDayButton 编译成功），
// 回归钉在该语义下验证。
function reactCompilerForCalendarVitest(): PluginOption {
  return {
    name: 'arm11-r6-react-compiler-calendar',
    enforce: 'pre',
    transform(code, id) {
      const cleanId = id.split('?')[0] ?? '';
      if (!/[/]components[/]ui[/]calendar\.tsx$/.test(cleanId)) return null;
      const compilerPreset = reactCompilerPreset({ target: '19' }) as { preset: unknown };
      const result = transformSync(code, {
        filename: cleanId,
        babelrc: false,
        configFile: false,
        sourceType: 'module',
        parserOpts: { plugins: ['jsx', 'typescript'] },
        presets: [compilerPreset.preset],
      });
      if (!result?.code) return null;
      return { code: result.code, map: result.map ?? null };
    },
  };
}

const config = createSharedVitestConfig({
  environment: 'happy-dom',
  coverage: {
    provider: 'v8',
    reporter: ['text', 'json-summary'],
    include: ['src/**/*.{ts,tsx}'],
    exclude: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'src/**/__tests__/**'],
    thresholds: {
      branches: 70,
      functions: 70,
      lines: 70,
      statements: 70,
    },
  },
});

// IS-w2b-date-family-001 回归基线挂载点见上方 reactCompilerForCalendarVitest。
config.plugins = [
  reactCompilerForCalendarVitest(),
  ...((config.plugins as unknown[]) ?? []),
];

export default config;
