import { describe, expect, it } from 'vitest';
import type { RendererEnv } from '@nop-chaos/flux-core';
import { createFormulaCompiler } from './formula-compiler.js';
import { createFormulaRegistry } from '../registry.js';
import { createEvalContext } from '../evaluate.js';

const env: RendererEnv = {
  fetcher: async <T>() => ({ status: 0, data: null as T }),
  notify: () => undefined,
};

describe('formula compiler compile cache', () => {
  it('returns the same compiled instance for the same expression source', () => {
    const compiler = createFormulaCompiler();
    const first = compiler.compileExpression('${a + b}');
    const second = compiler.compileExpression('${a + b}');
    expect(second).toBe(first);
  });

  it('returns the same compiled instance for the same template source', () => {
    const compiler = createFormulaCompiler();
    const first = compiler.compileTemplate('hello ${name}');
    const second = compiler.compileTemplate('hello ${name}');
    expect(second).toBe(first);
  });

  it('caches expressions and templates under disjoint keys', () => {
    const compiler = createFormulaCompiler();
    const template = compiler.compileTemplate('hello ${name}');
    const expression = compiler.compileExpression('"hello " + name');
    expect(template.kind).toBe('template');
    expect(expression.kind).toBe('expression');
    expect(compiler.compileExpression('"hello " + name')).toBe(expression);
  });

  it('treats the same options object as one key and fresh options as a miss', () => {
    const compiler = createFormulaCompiler();
    const optionsA = { libraryNames: new Set(['math']) };
    const withA = compiler.compileExpression('${x}', optionsA);
    const withAAgain = compiler.compileExpression('${x}', optionsA);
    const withB = compiler.compileExpression('${x}', { libraryNames: new Set(['stats']) });
    expect(withAAgain).toBe(withA);
    expect(withB).not.toBe(withA);
  });

  it('does not reuse cached forms after the registry mutates', () => {
    const registry = createFormulaRegistry();
    registry.registerFunction('double', (x: number) => x * 2);
    const compiler = createFormulaCompiler(registry);
    const before = compiler.compileExpression('${double(x)}');
    registry.registerFunction('triple', (x: number) => x * 3);
    const after = compiler.compileExpression('${double(x)}');
    expect(after).not.toBe(before);
  });

  it('evicts the oldest entry beyond the cache limit', () => {
    const compiler = createFormulaCompiler();
    const first = compiler.compileExpression('${v0}');
    for (let i = 0; i < 1100; i += 1) {
      compiler.compileExpression(`\${item${i}}`);
    }
    const recompiled = compiler.compileExpression('${v0}');
    expect(recompiled).not.toBe(first);
  });

  it('keeps exec semantics identical across cache hits (static-folded and dynamic)', () => {
    const compiler = createFormulaCompiler();
    const folded = compiler.compileExpression<number>('${1 + 2}');
    expect(folded.exec({} as never, env)).toBe(3);
    expect(compiler.compileExpression<number>('${1 + 2}')).toBe(folded);

    const dynamic = compiler.compileExpression<number>('${a + b}');
    const scope = {
      id: 'test',
      path: 'test',
      value: { a: 1, b: 2 },
      get(path: string) {
        return path.split('.').reduce<unknown>((cur, seg) => {
          if (cur == null || typeof cur !== 'object') return undefined;
          return (cur as Record<string, unknown>)[seg];
        }, { a: 1, b: 2 });
      },
      has(path: string) {
        return this.get(path) !== undefined;
      },
      readOwn: () => ({ a: 1, b: 2 }),
      readVisible: () => ({ a: 1, b: 2 }),
      materializeVisible: () => ({ a: 1, b: 2 }),
      update: () => undefined,
      merge: () => {},
    };
    expect(dynamic.exec(createEvalContext(scope as never), env)).toBe(3);
    expect(compiler.compileExpression<number>('${a + b}').exec(createEvalContext(scope as never), env)).toBe(3);
  });
});

// mmr M5 Phase 3 T4-2 discriminators (plan
// 2026-11-28-mmr-m5-static-analysis-perf-plan.md): the compile-cache key
// moves from whole-options object identity to semantic key members
// {libraryNames value sequence, symbolTable identity, reportDiagnostic
// identity, epoch}. sourcePath stays OUT of the key (diagnostics-only face —
// withSourcePath clones in compile-node.ts:14-29 must not force a miss);
// transform stays OUT (compile-time irrelevant: static-eval reads only
// options.symbolTable; transform is applied per-callsite by applyTransform).
describe('formula compiler semantic cache key (mmr M5 T4-2)', () => {
  function makeSymbolTable(id: string) {
    return {
      frames: [{ id, kind: 'root' as const, symbols: {} }],
      push() {
        return this;
      },
      resolve: () => undefined,
    };
  }

  it('hits the cache for fresh option objects with identical semantic key members', () => {
    const compiler = createFormulaCompiler();
    const symbolTable = makeSymbolTable('shared');
    const reportDiagnostic = () => undefined;
    const first = compiler.compileExpression('${user.name}', {
      symbolTable,
      reportDiagnostic,
    });
    // Fresh option objects with identical semantic content must hit — this is
    // the withSourcePath clone scenario (compile-node.ts:14-29 clones
    // per-segment), currently a guaranteed miss under object-identity keys.
    const second = compiler.compileExpression('${user.name}', {
      symbolTable,
      reportDiagnostic,
    });
    expect(Object.is(second, first)).toBe(true);
  });

  it('does not split the key on sourcePath or transform differences', () => {
    const compiler = createFormulaCompiler();
    const symbolTable = makeSymbolTable('shared');
    const reportDiagnostic = () => undefined;
    const first = compiler.compileExpression('${user.name}', {
      symbolTable,
      reportDiagnostic,
      sourcePath: 'props.a',
    });
    const second = compiler.compileExpression('${user.name}', {
      symbolTable,
      reportDiagnostic,
      sourcePath: 'props.b[0]',
    });
    expect(Object.is(second, first)).toBe(true);

    const third = compiler.compileExpression('${user.name}', {
      symbolTable,
      reportDiagnostic,
      sourcePath: 'props.a',
      transform: (v: unknown) => v,
    });
    expect(Object.is(third, first)).toBe(true);
  });

  it('keeps semantic option differences as distinct cache keys (no false sharing)', () => {
    const compiler = createFormulaCompiler();
    const symbolTableA = makeSymbolTable('a');
    const symbolTableB = makeSymbolTable('b');
    const reportA = () => undefined;
    const reportB = () => undefined;

    const viaA = compiler.compileExpression('${x}', {
      symbolTable: symbolTableA,
      reportDiagnostic: reportA,
    });
    const viaAAgain = compiler.compileExpression('${x}', {
      symbolTable: symbolTableA,
      reportDiagnostic: reportA,
    });
    expect(Object.is(viaAAgain, viaA)).toBe(true);

    const viaReportB = compiler.compileExpression('${x}', {
      symbolTable: symbolTableA,
      reportDiagnostic: reportB,
    });
    expect(viaReportB).not.toBe(viaA);

    const viaTableB = compiler.compileExpression('${x}', {
      symbolTable: symbolTableB,
      reportDiagnostic: reportA,
    });
    expect(viaTableB).not.toBe(viaA);

    const viaLibrary = compiler.compileExpression('${x}', {
      libraryNames: new Set(['math']),
      symbolTable: symbolTableA,
      reportDiagnostic: reportA,
    });
    expect(viaLibrary).not.toBe(viaA);

    const viaLibraryAgain = compiler.compileExpression('${x}', {
      libraryNames: new Set(['math']),
      symbolTable: symbolTableA,
      reportDiagnostic: reportA,
    });
    expect(Object.is(viaLibraryAgain, viaLibrary)).toBe(true);
  });
});
