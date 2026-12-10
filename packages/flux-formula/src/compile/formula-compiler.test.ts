import { describe, expect, it, vi } from 'vitest';
import type { RendererEnv } from '@nop-chaos/flux-core';
import { createFormulaCompiler } from './formula-compiler.js';
import { compileNode } from './compile-node.js';
import { createFormulaRegistry } from '../registry.js';
import { createEvalContext } from '../evaluate.js';
import { dateHelper } from '../date-helper.js';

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

  it('replays cached diagnostics with caller sourcePath on cache hits for expressions and templates (P1-MA2.1-003 / P1-MA1.1-003)', () => {
    const compiler = createFormulaCompiler();
    const seen: Array<{ code: string; path: string }> = [];
    const reportDiagnostic = (issue: { code: string; path: string }) => {
      seen.push({ code: issue.code, path: issue.path });
    };

    const firstExpr = compiler.compileExpression('${ $Math.typo() }', {
      sourcePath: '$.props.a',
      reportDiagnostic,
    });
    const secondExpr = compiler.compileExpression('${ $Math.typo() }', {
      sourcePath: '$.props.b',
      reportDiagnostic,
    });

    expect(Object.is(secondExpr, firstExpr)).toBe(true);
    expect(seen).toEqual([
      { code: 'unknown-builtin-member', path: '$.props.a' },
      { code: 'unknown-builtin-member', path: '$.props.b' },
    ]);

    seen.length = 0;
    const firstTmpl = compiler.compileTemplate('val=${ $Math.typo() }', {
      sourcePath: '$.items[0]',
      reportDiagnostic,
    });
    const secondTmpl = compiler.compileTemplate('val=${ $Math.typo() }', {
      sourcePath: '$.items[1]',
      reportDiagnostic,
    });

    expect(Object.is(secondTmpl, firstTmpl)).toBe(true);
    expect(seen).toEqual([
      { code: 'unknown-builtin-member', path: '$.items[0]' },
      { code: 'unknown-builtin-member', path: '$.items[1]' },
    ]);
  });
});

describe('static-eval sandbox, computed keys, multi-level namespaces, and immutability (P0-MA2.1-001 / P1-MA1.1-001 / P1-MA1.1-002)', () => {
  function makeScope(data: Record<string, unknown>) {
    const get = (path: string) =>
      path.split('.').reduce<unknown>((cur, seg) => {
        if (cur == null || typeof cur !== 'object') return undefined;
        return (cur as Record<string, unknown>)[seg];
      }, data);
    const scope = {
      id: 'test',
      path: 'test',
      value: data,
      get,
      has: (path: string) => get(path) !== undefined,
      readOwn: () => data,
      readVisible: () => data,
      materializeVisible: () => data,
      update: () => undefined,
      merge: () => {},
    };
    return createEvalContext(scope as never);
  }

  it('does not fold dynamic computed object keys and preserves their dependencies', () => {
    const compiler = createFormulaCompiler();
    const compiled = compiler.compileExpression<Record<string, unknown>>('${ { [dynKey]: 42 } }');

    expect('staticValue' in compiled).toBe(false);
    expect(compiled.projectDependencies?.()).toContain('dynKey');
    expect(compiled.exec(makeScope({ dynKey: 'price' }), env)).toEqual({ price: 42 });
    expect(compiled.exec(makeScope({ dynKey: 'qty' }), env)).toEqual({ qty: 42 });
  });

  it('still folds static computed object keys when accessed for a primitive result', () => {
    const compiler = createFormulaCompiler();
    const compiled = compiler.compileExpression<number>('${ { ["a" + "b"]: 42 }.ab }');
    expect(compiled.staticValue).toBe(42);
  });

  it('blocks compile-time dangerous member access and global Math / $Date mutation', () => {
    const compiler = createFormulaCompiler();
    const originalPi = Math.PI;
    const originalFormat = dateHelper.format;

    expect(Object.isFrozen(dateHelper)).toBe(true);

    const mutateMath = compiler.compileExpression(
      '${ $Math.__defineGetter__("PI", () => 999) }',
    );
    expect(Math.PI).toBe(originalPi);
    expect('staticValue' in mutateMath).toBe(false);
    expect(() => mutateMath.exec(makeScope({}), env)).toThrow(/not allowed|failed/);

    const mutateDate = compiler.compileExpression(
      '${ $Date.__defineGetter__("format", () => 1) }',
    );
    expect(dateHelper.format).toBe(originalFormat);
    expect('staticValue' in mutateDate).toBe(false);
    expect(() => mutateDate.exec(makeScope({}), env)).toThrow(/not allowed|failed/);

    for (const expr of [
      '${ $Math.constructor }',
      '${ $Date.__proto__ }',
      '${ $Math.toString() }',
      '${ $Math.hasOwnProperty("abs") }',
      '${ { constructor: 1 } }',
      '${ { __proto__: { polluted: 1 } } }',
    ]) {
      const compiled = compiler.compileExpression(expr);
      expect('staticValue' in compiled).toBe(false);
      expect(() => compiled.exec(makeScope({}), env)).toThrow(/not allowed|failed/);
    }
  });

  it('folds multi-level builtin namespace calls using leaf member key', () => {
    const registry = createFormulaRegistry();
    registry.registerNamespace('$Deep', {
      nested: {
        double(x: number) {
          return x * 2;
        },
      },
    });
    const compiler = createFormulaCompiler(registry);
    const compiled = compiler.compileExpression<number>('${ $Deep.nested.double(21) }');

    expect(compiled.staticValue).toBe(42);
    expect(compiled.exec(makeScope({}), env)).toBe(42);
  });

  it('does not cache mutable array/object expression results across exec calls', () => {
    const compiler = createFormulaCompiler();
    const arrExpr = compiler.compileExpression<number[]>('${ [1, 2] }');
    expect('staticValue' in arrExpr).toBe(false);

    const a1 = arrExpr.exec(makeScope({}), env);
    a1.push(999);
    const a2 = arrExpr.exec(makeScope({}), env);
    expect(a2).toEqual([1, 2]);

    const objExpr = compiler.compileExpression<Record<string, number>>('${ { a: 1 } }');
    expect('staticValue' in objExpr).toBe(false);
    const o1 = objExpr.exec(makeScope({}), env);
    o1.a = 99;
    const o2 = objExpr.exec(makeScope({}), env);
    expect(o2).toEqual({ a: 1 });
  });
});

describe('compileNode all-static composite folding (P1-MA2.1-002 / P1-MA1.1-004)', () => {
  it('folds all-static expression/template children inside plain objects and arrays', () => {
    const compiler = createFormulaCompiler();

    const objNode = compileNode(
      { count: '${ 1 + 2 }', label: 'hi ${ "world" }', nested: { max: '${ $Math.max(2, 9) }' } },
      compiler,
    );
    expect(objNode).toEqual({
      kind: 'static-node',
      value: { count: 3, label: 'hi world', nested: { max: 9 } },
    });

    const arrNode = compileNode(['${ $Math.max(1, 5) }', 'Count: ${ 1 + 2 }'], compiler);
    expect(arrNode).toEqual({
      kind: 'static-node',
      value: [5, 'Count: 3'],
    });
  });

  it('keeps nested __nopPreserveLiteral envelopes intact while folding sibling constant expressions', () => {
    const compiler = createFormulaCompiler();
    const envelope = { __nopPreserveLiteral: true, value: { action: 'ajax', args: { q: '${row}' } } };
    const node = compileNode(
      { sum: '${ 1 + 2 }', action: envelope },
      compiler,
    );

    expect(node.kind).toBe('static-node');
    if (node.kind === 'static-node') {
      expect(node.value.sum).toBe(3);
      expect(node.value.action).toBe(envelope);
    }
  });

  it('emits diagnostics for repeated invalid expressions inside composite objects via compileNode', () => {
    const compiler = createFormulaCompiler();
    const reportDiagnostic = vi.fn();
    compileNode(
      { a: '${ $Math.typo() }', b: '${ $Math.typo() }' },
      compiler,
      { sourcePath: '$.props', reportDiagnostic },
    );

    expect(reportDiagnostic).toHaveBeenCalledTimes(2);
    expect(reportDiagnostic).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ code: 'unknown-builtin-member', path: '$.props.a' }),
    );
    expect(reportDiagnostic).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ code: 'unknown-builtin-member', path: '$.props.b' }),
    );
  });
});
