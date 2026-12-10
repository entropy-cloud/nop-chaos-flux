import { describe, expect, it, vi } from 'vitest';
import type { EvalContext, RendererEnv, ScopeDependencyCollector } from '@nop-chaos/flux-core';
import { createFormulaCompiler, createFormulaRegistry } from './index.js';
import { evaluateAst } from './evaluator.js';
import { parseFormula } from './parser.js';
import type { FormulaAstNode, IdentifierNode, ObjectExpressionNode, PropertyNode } from './ast.js';

const env: RendererEnv = {
  fetcher: async <T>() => ({ status: 0, data: null as T }),
  notify: () => undefined,
};

function createContext(
  data: Record<string, unknown>,
  collector?: ScopeDependencyCollector,
): EvalContext {
  return {
    resolve(path: string) {
      return path.split('.').reduce<unknown>((current, segment) => {
        if (current == null || typeof current !== 'object') {
          return undefined;
        }

        return (current as Record<string, unknown>)[segment];
      }, data);
    },
    has(path: string) {
      return this.resolve(path) !== undefined;
    },
    materialize() {
      return data;
    },
    collector,
  };
}

const loc = { start: 0, end: 0 };

function literal(value: unknown): FormulaAstNode {
  return { type: 'Literal', value, raw: JSON.stringify(value), loc } as FormulaAstNode;
}

function identifier(name: string, binding?: IdentifierNode['binding']): FormulaAstNode {
  return { type: 'Identifier', name, binding, loc } as FormulaAstNode;
}

function unary(op: string, argument: FormulaAstNode): FormulaAstNode {
  return { type: 'UnaryExpression', op, argument, loc } as FormulaAstNode;
}

function binary(op: string, left: FormulaAstNode, right: FormulaAstNode): FormulaAstNode {
  return { type: 'BinaryExpression', op, left, right, loc } as FormulaAstNode;
}

function member(
  object: FormulaAstNode,
  property: FormulaAstNode,
  input: { computed?: boolean; optional?: boolean } = {},
): FormulaAstNode {
  return {
    type: 'MemberExpression',
    object,
    property,
    computed: input.computed ?? false,
    optional: input.optional ?? false,
    loc,
  } as FormulaAstNode;
}

function property(key: FormulaAstNode, value: FormulaAstNode, computed = false): PropertyNode {
  return {
    type: 'Property',
    key,
    value,
    computed,
    shorthand: false,
    loc,
  } as PropertyNode;
}

function objectExpression(properties: PropertyNode[]): ObjectExpressionNode {
  return { type: 'ObjectExpression', properties, loc } as ObjectExpressionNode;
}

function call(callee: FormulaAstNode, args: FormulaAstNode[]): FormulaAstNode {
  return { type: 'CallExpression', callee, arguments: args, loc } as FormulaAstNode;
}

function arrow(params: string[], body: FormulaAstNode): FormulaAstNode {
  return {
    type: 'ArrowFunctionExpression',
    params: params.map((name) => ({ type: 'Identifier', name, loc })),
    body,
    loc,
  } as FormulaAstNode;
}

describe('evaluateAst', () => {
  it('preserves member-call receivers and supports imported $ aliases', () => {
    const registry = createFormulaRegistry();
    createFormulaCompiler(registry);
    registry.registerNamespace('$calc', {
      base: 2,
      add(this: { base: number }, value: number) {
        return this.base + value;
      },
    });

    expect(
      evaluateAst(parseFormula('$calc.add(3)'), {
        env,
        context: createContext({}),
        registry: registry.getSnapshot(),
      }),
    ).toBe(5);

    expect(
      evaluateAst(parseFormula('$demo.value'), {
        env,
        context: createContext({
          $demo: { value: 'imported' },
        }),
      }),
    ).toBe('imported');
  });

  it('supports lambda shadowing, optional members, instanceof, and dependency collection', () => {
    const registry = createFormulaRegistry();
    createFormulaCompiler(registry);
    const collector = {
      recordPath: vi.fn(),
      recordWildcard: vi.fn(),
    };

    expect(
      evaluateAst(parseFormula('ARRAYMAP(items, x => x + tax)[1]'), {
        env,
        context: createContext({ items: [1, 2], tax: 10, x: 100 }, collector),
        registry: registry.getSnapshot(),
      }),
    ).toBe(12);
    expect(
      evaluateAst(parseFormula('user?.name'), {
        env,
        context: createContext({ user: null }),
      }),
    ).toBeUndefined();
    expect(() =>
      evaluateAst(parseFormula('created instanceof $Ctor'), {
        env,
        context: createContext({ created: new Date(), $Ctor: Date }),
      }),
    ).toThrow(/instanceof operator is not allowed/);

    expect(
      evaluateAst(parseFormula('missing'), {
        env,
        context: createContext({}, collector),
      }),
    ).toBeUndefined();
    expect(collector.recordPath).toHaveBeenCalledWith('items');
    expect(collector.recordPath).toHaveBeenCalledWith('tax');
    expect(collector.recordPath).toHaveBeenCalledWith('missing');
  });

  it('reports and throws on invalid call targets', () => {
    const registry = createFormulaRegistry();
    createFormulaCompiler(registry);
    const reportError = vi.fn();

    expect(() =>
      evaluateAst(parseFormula('value()'), {
        env,
        context: createContext({ value: 1 }),
        registry: registry.getSnapshot(),
        reportError,
      }),
    ).toThrow(/Call target is not a function/);

    expect(reportError).toHaveBeenCalledWith(
      expect.any(Error),
      expect.objectContaining({
        source: 'formula-evaluator',
      }),
    );
  });

  it('covers identifier bindings, logical aliases, members, object keys, and callable resolution', () => {
    const registry = createFormulaRegistry();
    createFormulaCompiler(registry);
    registry.registerNamespace('TOOLS', { value: 4, label: 'namespace' });
    registry.registerFunction('LAZY_CAPTURE', (...args: Array<() => unknown>) => args.map((arg) => arg()), {
      invoke: 'lazy',
    });
    registry.registerFunction('APPLY2', (fn: (left: number, right: number) => number) => fn(2, 3));

    const collector = {
      recordPath: vi.fn(),
      recordWildcard: vi.fn(),
    };
    const context = createContext(
      {
        plainValue: 'plain',
        libValue: 'library',
        scopeBag: { value: 5 },
        obj: {
          prefix: 'ctx',
          method(this: { prefix: string }, suffix: string) {
            return `${this.prefix}:${suffix}`;
          },
          value: 99,
          dyn: 'dynamic-value',
        },
        propName: 'dyn',
      },
      collector,
    );

    const snapshot = registry.getSnapshot();

    expect(evaluateAst(identifier('TOOLS', 'namespace'), { env, context, registry: snapshot })).toEqual({
      value: 4,
      label: 'namespace',
    });
    expect(typeof evaluateAst(identifier('SUM'), { env, context, registry: snapshot })).toBe('function');
    expect(evaluateAst(identifier('plainValue'), { env, context })).toBe('plain');
    expect(evaluateAst(identifier('libValue', 'library'), { env, context })).toBe('library');

    expect(evaluateAst(parseFormula('0 and missing.value'), { env, context })).toBe(0);
    expect(evaluateAst(parseFormula('1 or missing.value'), { env, context })).toBe(1);

    expect(
      evaluateAst(
        objectExpression([
          property(identifier('plainKey'), literal(1)),
          property(literal('fixed'), literal(2)),
          property(identifier('propName'), literal(3), true),
        ]),
        { env, context },
      ),
    ).toEqual({
      plainKey: 1,
      fixed: 2,
      dyn: 3,
    });

    expect(
      evaluateAst(member(identifier('scopeBag', 'scope'), identifier('value')), { env, context }),
    ).toBe(5);
    expect(
      evaluateAst(member(identifier('obj'), identifier('propName'), { computed: true }), {
        env,
        context,
      }),
    ).toBe('dynamic-value');
    expect(
      evaluateAst(member(identifier('missingObj'), identifier('value'), { optional: true }), {
        env,
        context,
      }),
    ).toBeUndefined();
    expect(() =>
      evaluateAst(member(identifier('missingObj'), identifier('value')), { env, context }),
    ).toThrow(/Cannot access member/);

    expect(
      evaluateAst(call(member(identifier('obj'), identifier('method')), [literal('suffix')]), {
        env,
        context,
      }),
    ).toBe('ctx:suffix');
    expect(() =>
      evaluateAst(call(member(identifier('obj'), identifier('value')), []), { env, context }),
    ).toThrow(/Call target is not a function/);
    expect(
      evaluateAst(
        call(identifier('LAZY_CAPTURE'), [binary('+', literal(1), literal(2)), literal(7)]),
        { env, context, registry: snapshot },
      ),
    ).toEqual([3, 7]);
    expect(
      evaluateAst(
        call(identifier('APPLY2'), [
          arrow(['left', 'right'], binary('+', identifier('left'), identifier('right'))),
        ]),
        { env, context, registry: snapshot },
      ),
    ).toBe(5);

    expect(collector.recordPath).toHaveBeenCalledWith('plainValue');
    expect(collector.recordPath).toHaveBeenCalledWith('scopeBag.value');
    expect(collector.recordPath).not.toHaveBeenCalledWith('libValue');
  });

  it('reports unsupported unary and binary operators', () => {
    createFormulaCompiler();
    const reportError = vi.fn();

    expect(() =>
      evaluateAst(binary('//', literal(6), literal(3)), {
        env,
        context: createContext({}),
        reportError,
      }),
    ).toThrow(/Unsupported binary operator/);

    expect(() =>
      evaluateAst(unary('typeof', literal(1)), {
        env,
        context: createContext({}),
        reportError,
      }),
    ).toThrow(/Unsupported unary operator/);

    expect(reportError).toHaveBeenCalledTimes(2);
  });

  it('covers remaining expression branches for arrays, nullish, conditionals, and primitive operators', () => {
    createFormulaCompiler();
    const context = createContext({ left: null, right: 'fallback', flag: false });

    expect(evaluateAst(parseFormula('left ?? right'), { env, context })).toBe('fallback');
    expect(evaluateAst(parseFormula('flag ? 1 : 2'), { env, context })).toBe(2);
    expect(evaluateAst(parseFormula('[1, 2, 3]'), { env, context })).toEqual([1, 2, 3]);
    expect(evaluateAst(parseFormula('!0'), { env, context })).toBe(true);
    expect(evaluateAst(parseFormula('~1'), { env, context })).toBe(-2);
    expect(evaluateAst(parseFormula('-3'), { env, context })).toBe(-3);
    expect(evaluateAst(parseFormula('+"4"'), { env, context })).toBe(4);
    expect(evaluateAst(parseFormula('8 / 2'), { env, context })).toBe(4);
    expect(evaluateAst(parseFormula('7 % 4'), { env, context })).toBe(3);
    expect(evaluateAst(parseFormula('2 ** 3'), { env, context })).toBe(8);
    expect(evaluateAst(parseFormula('1 < 2'), { env, context })).toBe(true);
    expect(evaluateAst(parseFormula('2 <= 2'), { env, context })).toBe(true);
    expect(evaluateAst(parseFormula('3 > 2'), { env, context })).toBe(true);
    expect(evaluateAst(parseFormula('3 >= 3'), { env, context })).toBe(true);
    expect(evaluateAst(parseFormula('5 | 2'), { env, context })).toBe(7);
    expect(evaluateAst(parseFormula('5 ^ 1'), { env, context })).toBe(4);
    expect(evaluateAst(parseFormula('6 & 3'), { env, context })).toBe(2);
    expect(evaluateAst(parseFormula('1 << 2'), { env, context })).toBe(4);
    expect(evaluateAst(parseFormula('8 >> 1'), { env, context })).toBe(4);
    expect(evaluateAst(parseFormula('8 >>> 1'), { env, context })).toBe(4);
    expect(evaluateAst(parseFormula('1 == 1'), { env, context })).toBe(true);
    expect(evaluateAst(parseFormula('1 != 2'), { env, context })).toBe(true);
    expect(evaluateAst(parseFormula('1 !== 2'), { env, context })).toBe(true);
    expect(() => evaluateAst(parseFormula('1 instanceof 3'), { env, context })).toThrow(/instanceof operator is not allowed/);
  });

  it('throws when evaluation depth exceeds limit', () => {
    let expr = '1';
    for (let i = 0; i < 300; i++) {
      expr = `(${expr} + 1)`;
    }
    expect(() => evaluateAst(parseFormula(expr), { env, context: createContext({}) })).toThrow(
      /depth limit exceeded/,
    );
  });

  it('restores collector after expression throws', () => {
    createFormulaCompiler();
    const recordPath = vi.fn();
    const outerCollector: ScopeDependencyCollector = {
      recordPath,
      recordWildcard: vi.fn(),
    };
    const ctx = createContext({ x: 1 }, outerCollector);

    evaluateAst(parseFormula('x'), { env, context: ctx });
    expect(recordPath).toHaveBeenCalledWith('x');

    recordPath.mockClear();
    expect(() =>
      evaluateAst(parseFormula('nonexistent.foo.bar.baz()'), { env, context: ctx }),
    ).toThrow();

    recordPath.mockClear();
    evaluateAst(parseFormula('x'), { env, context: ctx });
    expect(recordPath).toHaveBeenCalledWith('x');
  });

  it('blocks dangerous member access (constructor, __proto__, prototype)', () => {
    createFormulaCompiler();
    const ctx = createContext({ obj: { safe: 1 } });

    expect(() => evaluateAst(parseFormula('obj.constructor'), { env, context: ctx })).toThrow(
      /not allowed/,
    );
    expect(() => evaluateAst(parseFormula('obj.__proto__'), { env, context: ctx })).toThrow(
      /not allowed/,
    );
    expect(() => evaluateAst(parseFormula('obj.prototype'), { env, context: ctx })).toThrow(
      /not allowed/,
    );
  });

  it('blocks Object.prototype method names from member access', () => {
    createFormulaCompiler();
    const ctx = createContext({ obj: { safe: 1 } });

    const blockedKeys = [
      'toString', 'valueOf', 'hasOwnProperty',
      'isPrototypeOf', 'propertyIsEnumerable',
      '__defineGetter__', '__defineSetter__',
      '__lookupGetter__', '__lookupSetter__',
    ];

    for (const key of blockedKeys) {
      expect(() => evaluateAst(parseFormula(`obj.${key}`), { env, context: ctx })).toThrow(
        /not allowed/,
      );
    }
  });

  it('blocks Object.prototype method names via computed access', () => {
    createFormulaCompiler();
    const blockedKeys = ['toString', 'valueOf', 'hasOwnProperty'];
    for (const key of blockedKeys) {
      const ctx = createContext({ obj: { safe: 1 }, key });
      expect(() => evaluateAst(parseFormula('obj[key]'), { env, context: ctx })).toThrow(
        /not allowed/,
      );
    }
  });

  it('blocks dangerous keys via computed member access', () => {
    createFormulaCompiler();
    const ctx = createContext({ obj: { safe: 1 }, key: 'constructor' });

    expect(() => evaluateAst(parseFormula('obj[key]'), { env, context: ctx })).toThrow(
      /not allowed/,
    );
  });

  it('blocks dangerous keys in object literals', () => {
    createFormulaCompiler();
    const ctx = createContext({});

    expect(() => evaluateAst(parseFormula('{constructor: 1}'), { env, context: ctx })).toThrow(
      /not allowed/,
    );
    expect(() => evaluateAst(parseFormula('{__proto__: 1}'), { env, context: ctx })).toThrow(
      /not allowed/,
    );
    expect(() => evaluateAst(parseFormula('{prototype: 1}'), { env, context: ctx })).toThrow(
      /not allowed/,
    );
  });

  it('object literal results have null prototype', () => {
    createFormulaCompiler();
    const ctx = createContext({});

    const result = evaluateAst(parseFormula('{a: 1, b: 2}'), { env, context: ctx });
    expect(Object.getPrototypeOf(result)).toBeNull();
    expect(result).toEqual(expect.objectContaining({ a: 1, b: 2 }));
  });
});

describe('onUndefinedVariable callback', () => {
  it('calls onUndefinedVariable for a simple undefined scope variable', () => {
    const onUndefinedVariable = vi.fn();

    evaluateAst(parseFormula('nonexistent'), {
      env,
      context: createContext({}),
      onUndefinedVariable,
    });

    expect(onUndefinedVariable).toHaveBeenCalledWith({ variableName: 'nonexistent' });
  });

  it('does NOT call onUndefinedVariable for an existing scope variable', () => {
    const onUndefinedVariable = vi.fn();

    evaluateAst(parseFormula('user'), {
      env,
      context: createContext({ user: { name: 'Alice' } }),
      onUndefinedVariable,
    });

    expect(onUndefinedVariable).not.toHaveBeenCalled();
  });

  it('calls onUndefinedVariable for a scope-bound member expression with undefined root', () => {
    const onUndefinedVariable = vi.fn();

    evaluateAst(member(identifier('record', 'scope'), identifier('field'), { optional: true }), {
      env,
      context: createContext({}),
      onUndefinedVariable,
    });

    expect(onUndefinedVariable).toHaveBeenCalledWith({ variableName: 'record.field' });
  });

  it('does NOT call onUndefinedVariable for $Math namespace variable', () => {
    const registry = createFormulaRegistry();
    createFormulaCompiler(registry);
    const onUndefinedVariable = vi.fn();

    evaluateAst(identifier('$Math', 'namespace'), {
      env,
      context: createContext({}),
      registry: registry.getSnapshot(),
      onUndefinedVariable,
    });

    expect(onUndefinedVariable).not.toHaveBeenCalled();
  });
});

describe('evaluator security & callable invocation parity (P1-MA2.1-004 / P1-MA2.1-005)', () => {
  it('passes eager argument values to object methods and shadowed lambda params named after lazy builtins', () => {
    const registry = createFormulaRegistry();
    createFormulaCompiler(registry);
    const snapshot = registry.getSnapshot();

    const receivedMemberArgs: unknown[] = [];
    const receivedShadowArgs: unknown[] = [];
    const ctx = createContext({
      api: {
        IF(...args: unknown[]) {
          receivedMemberArgs.push(...args);
          return args;
        },
      },
      customIf(...args: unknown[]) {
        receivedShadowArgs.push(...args);
        return args;
      },
    });

    expect(
      evaluateAst(parseFormula('api.IF(1 + 1, 2 + 2)'), {
        env,
        context: ctx,
        registry: snapshot,
      }),
    ).toEqual([2, 4]);
    expect(receivedMemberArgs).toEqual([2, 4]);

    expect(
      evaluateAst(parseFormula('((IF) => IF(3 + 1, 4 + 1))(customIf)'), {
        env,
        context: ctx,
        registry: snapshot,
      }),
    ).toEqual([4, 5]);
    expect(receivedShadowArgs).toEqual([4, 5]);

    // Unshadowed builtin IF must remain lazy (dead branch never throws).
    expect(
      evaluateAst(parseFormula('IF(true, 10, missingObj.prop)'), {
        env,
        context: ctx,
        registry: snapshot,
      }),
    ).toBe(10);
  });

  it('uses null-prototype lambda frames and registry snapshots so __proto__/constructor never leak Object.prototype', () => {
    const registry = createFormulaRegistry();
    createFormulaCompiler(registry);
    const snapshot = registry.getSnapshot();

    expect(Object.getPrototypeOf(snapshot.functions)).toBeNull();
    expect(Object.getPrototypeOf(snapshot.functionMeta)).toBeNull();
    expect(Object.getPrototypeOf(snapshot.namespaces)).toBeNull();

    expect(
      evaluateAst(parseFormula('((a, __proto__) => __proto__)(1, 42)'), {
        env,
        context: createContext({}),
        registry: snapshot,
      }),
    ).toBe(42);

    expect(
      evaluateAst(parseFormula('((__proto__) => __proto__)(99)'), {
        env,
        context: createContext({}),
        registry: snapshot,
      }),
    ).toBe(99);

    // Unbound AST identifiers for prototype properties must not resolve via registry prototype chain.
    const emptyNullContext = createContext(Object.create(null));
    expect(
      evaluateAst(parseFormula('constructor'), {
        env,
        context: emptyNullContext,
        registry: snapshot,
      }),
    ).toBeUndefined();
    expect(
      evaluateAst(parseFormula('__proto__'), {
        env,
        context: emptyNullContext,
        registry: snapshot,
      }),
    ).toBeUndefined();
  });
});
