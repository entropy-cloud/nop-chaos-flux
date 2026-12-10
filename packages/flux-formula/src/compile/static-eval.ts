import type { ExpressionCompileOptions, RendererEnv } from '@nop-chaos/flux-core';
import { DANGEROUS_MEMBER_KEYS, evaluateAst } from '../evaluator.js';
import type { FormulaAstNode } from '../ast.js';
import { toEvalContext } from '../scope.js';
import type { FormulaRegistrySnapshot } from '../registry.js';
import { buildMemberPath } from './symbol-diagnostics.js';

// Impure namespace members must stay call-time (same contract as the `t()`
// builtin's "not collapsed into a static literal" precedent in builtins.ts) —
// folding them freezes the compile-time value into the compile cache for the
// whole session (plan 839 N3).
const IMPURE_NAMESPACE_MEMBERS = new Set(['$Date.now', '$Date.today', '$Math.random']);

function evaluateStaticAst(
  ast: FormulaAstNode,
  registry: FormulaRegistrySnapshot,
  options?: ExpressionCompileOptions,
): { static: true; value: unknown } | { static: false } {
  const symbolTable = options?.symbolTable;
  const staticEnv: RendererEnv = {
    fetcher: async <T>() => ({ status: 0, data: undefined as T }),
    notify: () => undefined,
  };
  const staticContext = toEvalContext({});

  function evaluateNode(
    node: FormulaAstNode,
  ): { static: true; value: unknown } | { static: false } {
    switch (node.type) {
      case 'Literal':
        return { static: true, value: node.value };
      case 'Identifier': {
        if (!node.name.startsWith('$')) {
          return { static: false };
        }

        const resolved = symbolTable?.resolve(node.name);
        if (resolved?.kind === 'builtin-namespace') {
          return { static: true, value: registry.namespaces[node.name] };
        }

        return { static: false };
      }
      case 'UnaryExpression': {
        const argument = evaluateNode(node.argument);
        if (!argument.static) {
          return argument;
        }
        return {
          static: true,
          value: evaluateAst(node, { env: staticEnv, context: staticContext, registry }),
        };
      }
      case 'BinaryExpression':
      case 'LogicalExpression':
      case 'NullCoalesceExpression': {
        const left = evaluateNode(node.left);
        const right = evaluateNode(node.right);
        if (!left.static || !right.static) {
          return { static: false };
        }
        const value = evaluateAst(node, { env: staticEnv, context: staticContext, registry });
        return { static: true, value };
      }
      case 'ConditionalExpression': {
        const test = evaluateNode(node.test);
        const consequent = evaluateNode(node.consequent);
        const alternate = evaluateNode(node.alternate);
        if (!test.static || !consequent.static || !alternate.static) {
          return { static: false };
        }
        const value = evaluateAst(node, { env: staticEnv, context: staticContext, registry });
        return { static: true, value };
      }
      case 'ArrayExpression': {
        const values: unknown[] = [];
        for (const element of node.elements) {
          const evaluated = evaluateNode(element);
          if (!evaluated.static) {
            return evaluated;
          }
          values.push(evaluated.value);
        }
        return { static: true, value: values };
      }
      case 'ObjectExpression': {
        const result: Record<string, unknown> = Object.create(null);
        for (const property of node.properties) {
          const value = evaluateNode(property.value);
          if (!value.static) {
            return value;
          }
          let key: string | undefined;
          if (property.computed) {
            const keyEval = evaluateNode(property.key);
            if (!keyEval.static) {
              return { static: false };
            }
            key = String(keyEval.value);
          } else {
            key =
              property.key.type === 'Identifier'
                ? property.key.name
                : property.key.type === 'Literal'
                  ? String(property.key.value)
                  : undefined;
          }
          if (key === undefined || DANGEROUS_MEMBER_KEYS.has(key)) {
            return { static: false };
          }
          result[key] = value.value;
        }
        return { static: true, value: result };
      }
      case 'MemberExpression': {
        if (node.computed) {
          return { static: false };
        }
        const leafKey =
          node.property.type === 'Identifier'
            ? node.property.name
            : node.property.type === 'Literal' && typeof node.property.value === 'string'
              ? node.property.value
              : undefined;
        if (leafKey === undefined || DANGEROUS_MEMBER_KEYS.has(leafKey)) {
          return { static: false };
        }
        const root = evaluateNode(node.object);
        if (!root.static || root.value == null || typeof root.value !== 'object') {
          return { static: false };
        }
        if (!Object.hasOwn(root.value, leafKey)) {
          return { static: false };
        }
        return {
          static: true,
          value: (root.value as Record<string, unknown>)[leafKey],
        };
      }
      case 'CallExpression': {
        if (node.callee.type !== 'MemberExpression') {
          return { static: false };
        }

        const calleePath = buildMemberPath(node.callee);
        if (!calleePath || calleePath.length < 2) {
          return { static: false };
        }

        if (calleePath.some((segment) => DANGEROUS_MEMBER_KEYS.has(segment))) {
          return { static: false };
        }

        const rootSymbol = symbolTable?.resolve(calleePath[0]);
        if (rootSymbol?.kind !== 'builtin-namespace') {
          return { static: false };
        }

        if (IMPURE_NAMESPACE_MEMBERS.has(calleePath.join('.'))) {
          return { static: false };
        }

        const objectValue = evaluateNode(node.callee.object);
        if (
          !objectValue.static ||
          objectValue.value == null ||
          typeof objectValue.value !== 'object'
        ) {
          return { static: false };
        }

        const leafKey = calleePath[calleePath.length - 1];
        if (!Object.hasOwn(objectValue.value, leafKey)) {
          return { static: false };
        }

        const fn = (objectValue.value as Record<string, unknown>)[leafKey];
        if (typeof fn !== 'function') {
          return { static: false };
        }

        const args: unknown[] = [];
        for (const arg of node.arguments) {
          const evaluated = evaluateNode(arg);
          if (!evaluated.static) {
            return evaluated;
          }
          args.push(evaluated.value);
        }

        return {
          static: true,
          value: (fn as (...args: unknown[]) => unknown).apply(objectValue.value, args),
        };
      }
      case 'ArrowFunctionExpression':
        return { static: false };
    }
  }

  try {
    const result = evaluateNode(ast);
    if (!result.static) {
      return result;
    }
    if (
      result.value !== null &&
      (typeof result.value === 'object' || typeof result.value === 'function')
    ) {
      return { static: false };
    }
    return result;
    // Errors routed through static evaluation catch — eval errors are captured by inline try/catch
  } catch {
    return { static: false };
  }
}

export { evaluateStaticAst };
