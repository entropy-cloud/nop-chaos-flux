import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * 统一延迟加载守护（源级，3d lazy-loading-guard.test.ts 同构）：宿主注册路径
 * （scheduling-renderer-definitions*.ts / definitions/*.ts）不得静态 import 实现
 * 组件模块——只能经动态 `import(...)` 异步装载（flux-react
 * `createLazyRendererComponent`）。包入口 index.ts 不得静态再导出实现组件。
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

const DEFINITION_FILES: Array<{ file: string; specifiers: string[] }> = [
  { file: 'scheduling-renderer-definitions.ts', specifiers: [] },
  {
    file: 'scheduling-renderer-definitions-aux.ts',
    specifiers: ['./calendar/calendar.js', './barcode-input/barcode-input.js'],
  },
  { file: 'definitions/gantt.ts', specifiers: ['../gantt/gantt.js'] },
  { file: 'definitions/kanban.ts', specifiers: ['../kanban/kanban-board.js'] },
];

describe('scheduling unified lazy-loading guard (renderer-definitions is the host registration path)', () => {
  it('registers via createLazyRendererComponent + dynamic import of every implementation module', async () => {
    for (const entry of DEFINITION_FILES.filter((e) => e.specifiers.length > 0)) {
      const source = await readSource(entry.file);
      expect(source, `${entry.file} must use createLazyRendererComponent`).toContain(
        'createLazyRendererComponent',
      );
      for (const specifier of entry.specifiers) {
        expect(source, `${entry.file} must dynamic-import ${specifier}`).toContain(
          `import('${specifier}')`,
        );
      }
    }
  });

  it('definition files have no static import of implementation modules', async () => {
    for (const entry of DEFINITION_FILES) {
      const source = await readSource(entry.file);
      for (const specifier of entry.specifiers) {
        expect(findStaticImports(source, specifier), `${entry.file} static import of ${specifier}`).toEqual(
          [],
        );
      }
    }
  });

  it('package entry has no static edge to implementation modules', async () => {
    const source = await readSource('index.ts');
    for (const specifier of [
      './gantt/gantt.js',
      './kanban/kanban-board.js',
      './calendar/calendar.js',
      './barcode-input/barcode-input.js',
    ]) {
      expect(findStaticImports(source, specifier), `static edge to ${specifier}`).toEqual([]);
    }
  });
});
