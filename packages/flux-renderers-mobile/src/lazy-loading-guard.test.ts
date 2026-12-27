import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * 统一延迟加载守护（源级，3d lazy-loading-guard.test.ts 同构）：宿主注册路径
 * （mobile-renderer-definitions*.ts）不得静态 import 实现组件模块——只能经
 * `import('./x.js')` 异步装载（flux-react `createLazyRendererComponent`）。
 * 包入口 index.ts 不得静态再导出实现组件（3d「heavy re-exports trimmed」先例）。
 * `import type` 编译期擦除，不算边。
 */
const dir = path.dirname(fileURLToPath(import.meta.url));

function readSource(file: string): Promise<string> {
  return readFile(path.join(dir, file), 'utf8');
}

/** 静态边 = 顶层 `import ... from 'x'` / 裸 `import 'x'` / `export ... from 'x'`。 */
export function findStaticImports(source: string, specifier: string): string[] {
  const escaped = specifier.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const patterns = [
    new RegExp(`^[ \\t]*import\\s+(?!type\\b)[\\s\\S]{0,400}?from\\s*['"]${escaped}['"]`, 'gm'),
    new RegExp(`^[ \\t]*import(?![ \\t]*\\()[ \\t]*['"]${escaped}['"]`, 'gm'),
    new RegExp(`^[ \\t]*export\\s+[\\s\\S]{0,400}?from\\s*['"]${escaped}['"]`, 'gm'),
  ];
  return patterns.flatMap((pattern) => source.match(pattern) ?? []);
}

const DEFINITION_FILES = [
  'mobile-renderer-definitions.ts',
  'mobile-renderer-definitions-extended.ts',
  'mobile-renderer-definitions-aux.ts',
];

const IMPLEMENTATION_MODULES = [
  './pull-refresh.js',
  './infinite-scroll.js',
  './swipe-cell.js',
  './countdown.js',
  './notice-bar.js',
  './picker-view.js',
  './wheel-picker.js',
  './wheel-date-picker.js',
  './wheel-time-picker.js',
  './wheel-cascader.js',
  './image-viewer.js',
  './index-bar.js',
  './number-keyboard.js',
  './floating-panel.js',
  './floating-bubble.js',
  './action-sheet.js',
];

describe('mobile unified lazy-loading guard (renderer-definitions is the host registration path)', () => {
  it('registers via createLazyRendererComponent + dynamic import of every implementation module', async () => {
    for (const file of DEFINITION_FILES) {
      const source = await readSource(file);
      expect(source, `${file} must use createLazyRendererComponent`).toContain(
        'createLazyRendererComponent',
      );
      expect(source, `${file} must load implementations via dynamic import`).toMatch(
        /import\('\.\/[a-z-]+\.js'\)/,
      );
    }
  });

  it('definition files have no static import of implementation modules', async () => {
    for (const file of DEFINITION_FILES) {
      const source = await readSource(file);
      for (const specifier of IMPLEMENTATION_MODULES) {
        expect(findStaticImports(source, specifier), `${file} static import of ${specifier}`).toEqual(
          [],
        );
      }
    }
  });

  it('package entry has no static edge to implementation modules (heavy re-exports trimmed)', async () => {
    const source = await readSource('index.ts');
    for (const specifier of IMPLEMENTATION_MODULES) {
      expect(findStaticImports(source, specifier), `static edge to ${specifier}`).toEqual([]);
    }
  });
});
