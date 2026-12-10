import type { EvalContext, RendererEnv, UndefinedVariableInfo } from '@nop-chaos/flux-core';
import type { FormulaAstNode, IdentifierNode, MemberExpressionNode } from './ast.js';
import { customEquals, installBuiltins } from './builtins.js';
import { createFormulaRegistry, type FormulaRegistrySnapshot } from './registry.js';

const defaultRegistry = createFormulaRegistry();
installBuiltins(defaultRegistry);

const MAX_EVAL_DEPTH = 256;
export const DANGEROUS_MEMBER_KEYS = new Set([
  '__proto__', 'constructor', 'prototype',
  'toString', 'valueOf', 'hasOwnProperty',
  'isPrototypeOf', 'propertyIsEnumerable',
  '__defineGetter__', '__defineSetter__',
  '__lookupGetter__', '__lookupSetter__',
]);

interface LambdaFrame {
  values: Record<string, unknown>;
  parent?: LambdaFrame;
}

interface EvaluateOptions {
  env: RendererEnv;
  context: EvalContext;
  registry?: FormulaRegistrySnapshot;
  reportError?: (error: unknown, details?: Record<string, unknown>) => void;
  onUndefinedVariable?: (info: UndefinedVariableInfo) => void;
}

interface ResolvedCallable {
  receiver: unknown;
  fn: (...args: any[]) => any;
  name?: string;
}

const FRAME_NOT_FOUND = Symbol('FRAME_NOT_FOUND');

function lookupFrame(frame: LambdaFrame | undefined, name: string): unknown {
  let current = frame;
  while (current) {
    if (Object.prototype.hasOwnProperty.call(current.values, name)) {
      return current.values[name];
    }
    current = current.parent;
  }
  return FRAME_NOT_FOUND;
}

function toPropertyKey(value: unknown): string | number | symbol {
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'symbol') {
    return value;
  }
  return String(value);
}

function createExpressionError(message: string): Error {
  return new Error(message);
}

/**
 * Thrown by the evaluator for member access on a null/undefined base with a
 * non-optional chain. This is a cross-package discrimination contract: the
 * runtime layer tolerates it (wrapped once by the formula compiler) as
 * "scope variable not published yet". The message is part of the public
 * surface and must stay verbatim.
 */
export class UnpopulatedScopeAccessError extends Error {
  constructor() {
    super('Cannot access member of null or undefined');
    this.name = 'UnpopulatedScopeAccessError';
  }
}

function normalizeLogicalName(name: string): string {
  return name === 'and' ? '&&' : name === 'or' ? '||' : name;
}

const LEGAL_PRIMITIVE_OPERAND = new Set(['number', 'string', 'boolean', 'bigint']);

function isLegalOperand(value: unknown): boolean {
  return (
    value === null || value === undefined || LEGAL_PRIMITIVE_OPERAND.has(typeof value)
  );
}

function reportIllegalOperand(
  reportError: ((error: unknown, details?: Record<string, unknown>) => void) | undefined,
  op: string,
  value: unknown,
): void {
  reportError?.(
    createExpressionError(`Binary '${op}' requires primitive operands; received ${typeof value}`),
    { op, operandType: typeof value },
  );
}

function applyBinaryOperator(
  op: string,
  left: unknown,
  right: unknown,
  reportError?: (error: unknown, details?: Record<string, unknown>) => void,
): unknown {
  switch (op) {
    case '+': {
      if (!isLegalOperand(left)) {
        reportIllegalOperand(reportError, op, left);
        return undefined;
      }
      if (!isLegalOperand(right)) {
        reportIllegalOperand(reportError, op, right);
        return undefined;
      }
      // Explicit JS `+` semantics for primitive operands (was an untyped cast —
      // cq-6 Phase 1; behavior pinned by the characterisation matrix).
      if (typeof left === 'string' || typeof right === 'string') {
        return String(left) + String(right);
      }
      if (typeof left === 'bigint' && typeof right === 'bigint') {
        return left + right;
      }
      if (typeof left === 'bigint' || typeof right === 'bigint') {
        throw createExpressionError("Cannot mix BigInt and other types, use explicit conversions");
      }
      return (left as number) + (right as number);
    }
    case '-':
      return Number(left) - Number(right);
    case '*':
      return Number(left) * Number(right);
    case '/':
      return Number(left) / Number(right);
    case '%':
      return Number(left) % Number(right);
    case '**':
      return Number(left) ** Number(right);
    case '<': {
      if (!isLegalOperand(left)) {
        reportIllegalOperand(reportError, op, left);
        return undefined;
      }
      if (!isLegalOperand(right)) {
        reportIllegalOperand(reportError, op, right);
        return undefined;
      }
      // String pairs compare lexicographically; everything else numeric
      // (bigint via Number — precision only degrades past 2^53, documented).
      if (typeof left === 'string' && typeof right === 'string') {
        return left < right;
      }
      return (left as number) < (right as number);
    }
    case '<=': {
      if (!isLegalOperand(left)) {
        reportIllegalOperand(reportError, op, left);
        return undefined;
      }
      if (!isLegalOperand(right)) {
        reportIllegalOperand(reportError, op, right);
        return undefined;
      }
      // String pairs compare lexicographically; everything else numeric
      // (bigint via Number — precision only degrades past 2^53, documented).
      if (typeof left === 'string' && typeof right === 'string') {
        return left <= right;
      }
      return (left as number) <= (right as number);
    }
    case '>': {
      if (!isLegalOperand(left)) {
        reportIllegalOperand(reportError, op, left);
        return undefined;
      }
      if (!isLegalOperand(right)) {
        reportIllegalOperand(reportError, op, right);
        return undefined;
      }
      // String pairs compare lexicographically; everything else numeric
      // (bigint via Number — precision only degrades past 2^53, documented).
      if (typeof left === 'string' && typeof right === 'string') {
        return left > right;
      }
      return (left as number) > (right as number);
    }
    case '>=': {
      if (!isLegalOperand(left)) {
        reportIllegalOperand(reportError, op, left);
        return undefined;
      }
      if (!isLegalOperand(right)) {
        reportIllegalOperand(reportError, op, right);
        return undefined;
      }
      // String pairs compare lexicographically; everything else numeric
      // (bigint via Number — precision only degrades past 2^53, documented).
      if (typeof left === 'string' && typeof right === 'string') {
        return left >= right;
      }
      return (left as number) >= (right as number);
    }
    case '|':
      return Number(left) | Number(right);
    case '^':
      return Number(left) ^ Number(right);
    case '&':
      return Number(left) & Number(right);
    case '<<':
      return Number(left) << Number(right);
    case '>>':
      return Number(left) >> Number(right);
    case '>>>':
      return Number(left) >>> Number(right);
    case 'instanceof':
      throw createExpressionError('instanceof operator is not allowed in expressions');
    case '==':
    case '===':
      return customEquals(left, right);
    case '!=':
    case '!==':
      return !customEquals(left, right);
    default:
      throw createExpressionError(`Unsupported binary operator ${op}`);
  }
}

function applyUnaryOperator(op: string, value: unknown): unknown {
  switch (op) {
    case '!':
      return !value;
    case '~':
      return ~Number(value);
    case '-':
      return -Number(value);
    case '+':
      return Number(value);
    default:
      throw createExpressionError(`Unsupported unary operator ${op}`);
  }
}

// mmr M5 T4-3 discriminator surface (plan
// 2026-11-28-mmr-m5-static-analysis-perf-plan.md): counts closure-tree
// constructions per AST. Pre-fix the tree is rebuilt on every evaluateAst
// call (count = call count); the per-AST reuse fix lands count = 1 per AST.
const closureBuildCounts = new WeakMap<FormulaAstNode, number>();

export function readEvaluateAstClosureBuildCount(ast: FormulaAstNode): number | undefined {
  return closureBuildCounts.get(ast);
}

interface EvalCallState {
  context: EvalContext;
  registry: FormulaRegistrySnapshot;
  reportError?: (error: unknown, details?: Record<string, unknown>) => void;
  onUndefinedVariable?: (info: UndefinedVariableInfo) => void;
  depth: number;
}

type AstBoundEvaluator = (state: EvalCallState, node: FormulaAstNode, frame?: LambdaFrame) => unknown;

// mmr M5 T4-3 (plan 2026-11-28-mmr-m5-static-analysis-perf-plan.md): per-AST
// evaluator closure reuse. The closure tree is built once per AST identity
// and every per-call quantity — context, registry (fresh snapshot per call),
// reportError, onUndefinedVariable, and the eval-depth guard — is carried by
// the per-call state instead of being captured at build time. A stale
// first-call registry capture would break namespace/function resolution
// after a registry mutation (iter1 Major-3); the registry is therefore read
// from `state` at each use.
const astEvaluators = new WeakMap<FormulaAstNode, AstBoundEvaluator>();

function buildAstEvaluator(): AstBoundEvaluator {
  const evaluateNode = (state: EvalCallState, node: FormulaAstNode, frame?: LambdaFrame): unknown => {
    state.depth += 1;
    if (state.depth > MAX_EVAL_DEPTH) {
      throw createExpressionError(`Evaluation depth limit exceeded (${MAX_EVAL_DEPTH})`);
    }
    try {
      switch (node.type) {
        case 'Literal':
          return node.value;
        case 'Identifier':
          return evaluateIdentifier(state, node, frame);
        case 'UnaryExpression':
          return applyUnaryOperator(node.op, evaluateNode(state, node.argument, frame));
        case 'BinaryExpression':
          return applyBinaryOperator(
            node.op,
            evaluateNode(state, node.left, frame),
            evaluateNode(state, node.right, frame),
            state.reportError,
          );
        case 'LogicalExpression': {
          const left = evaluateNode(state, node.left, frame);
          const op = normalizeLogicalName(node.op);
          return op === '&&'
            ? left
              ? evaluateNode(state, node.right, frame)
              : left
            : left
              ? left
              : evaluateNode(state, node.right, frame);
        }
        case 'NullCoalesceExpression': {
          const left = evaluateNode(state, node.left, frame);
          return left ?? evaluateNode(state, node.right, frame);
        }
        case 'ConditionalExpression':
          return evaluateNode(state, node.test, frame)
            ? evaluateNode(state, node.consequent, frame)
            : evaluateNode(state, node.alternate, frame);
        case 'ArrayExpression':
          return node.elements.map((element) => evaluateNode(state, element, frame));
        case 'ObjectExpression': {
          const result: Record<string, unknown> = Object.create(null);
          for (const property of node.properties) {
            const key = property.computed
              ? evaluateNode(state, property.key, frame)
              : property.key.type === 'Identifier'
                ? property.key.name
                : property.key.type === 'Literal'
                  ? property.key.value
                  : evaluateNode(state, property.key, frame);
            const keyStr = String(key);
            if (DANGEROUS_MEMBER_KEYS.has(keyStr)) {
              throw createExpressionError(`Object key '${keyStr}' is not allowed in expressions`);
            }
            result[keyStr] = evaluateNode(state, property.value, frame);
          }
          return result;
        }
        case 'MemberExpression':
          return evaluateMember(state, node, frame);
        case 'CallExpression':
          return evaluateCall(state, node, frame);
        case 'ArrowFunctionExpression': {
          const params = node.params;
          if (params.length === 1) {
            const paramName = params[0].name;
            return (...args: unknown[]) => {
              const values: Record<string, unknown> = Object.create(null);
              values[paramName] = args[0];
              return evaluateNode(state, node.body, { values, parent: frame });
            };
          }
          return (...args: unknown[]) => {
            const values: Record<string, unknown> = Object.create(null);
            for (let i = 0; i < params.length; i++) {
              values[params[i].name] = args[i];
            }
            return evaluateNode(state, node.body, { values, parent: frame });
          };
        }
      }
    } finally {
      state.depth -= 1;
    }
  };

  const evaluateIdentifier = (state: EvalCallState, node: IdentifierNode, frame?: LambdaFrame): unknown => {
    const frameValue = lookupFrame(frame, node.name);
    if (frameValue !== FRAME_NOT_FOUND) {
      return frameValue;
    }

    const registry = state.registry;

    if (node.binding === 'namespace') {
      return Object.hasOwn(registry.namespaces, node.name)
        ? registry.namespaces[node.name]
        : undefined;
    }

    if (node.binding === undefined) {
      if (Object.hasOwn(registry.namespaces, node.name)) {
        return registry.namespaces[node.name];
      }
      if (Object.hasOwn(registry.functions, node.name)) {
        return registry.functions[node.name];
      }
    }

    if (node.binding !== 'library') {
      state.context.collector?.recordPath(node.name);
    }

    const resolved = state.context.resolve(node.name);

    if (resolved === undefined && !state.context.has(node.name) && node.binding !== 'library') {
      state.onUndefinedVariable?.({
        variableName: node.name,
      });
    }

    return resolved;
  };

  const evaluateMemberTarget = (state: EvalCallState, node: MemberExpressionNode, frame?: LambdaFrame) => {
    const objectValue = evaluateNode(state, node.object, frame);

    if (objectValue === undefined && node.object.type === 'Identifier' && node.object.binding === 'scope') {
      state.onUndefinedVariable?.({
        variableName: `${node.object.name}.${node.property.type === 'Identifier' ? node.property.name : '(computed)'}`,
      });
    }

    if (objectValue == null) {
      if (node.optional) {
        return { value: undefined, receiver: undefined, name: undefined };
      }
      throw new UnpopulatedScopeAccessError();
    }

    const propertyValue = node.computed
      ? evaluateNode(state, node.property, frame)
      : node.property.type === 'Identifier'
        ? node.property.name
        : evaluateNode(state, node.property, frame);

    if (
      !node.computed &&
      node.object.type === 'Identifier' &&
      node.object.binding === 'scope' &&
      typeof propertyValue === 'string'
    ) {
      state.context.collector?.recordPath(`${node.object.name}.${propertyValue}`);
    }

    const key = toPropertyKey(propertyValue);
    if (typeof key === 'string' && DANGEROUS_MEMBER_KEYS.has(key)) {
      throw createExpressionError(`Access to '${key}' is not allowed in expressions`);
    }
    return {
      value: (objectValue as Record<PropertyKey, unknown>)[key],
      receiver: objectValue,
      name: typeof propertyValue === 'string' ? propertyValue : undefined,
    };
  };

  const evaluateMember = (state: EvalCallState, node: MemberExpressionNode, frame?: LambdaFrame): unknown => {
    return evaluateMemberTarget(state, node, frame).value;
  };

  const resolveCallable = (state: EvalCallState, node: FormulaAstNode, frame?: LambdaFrame): ResolvedCallable => {
    if (node.type === 'MemberExpression') {
      const resolved = evaluateMemberTarget(state, node, frame);
      if (typeof resolved.value !== 'function') {
        throw createExpressionError('Call target is not a function');
      }
      return {
        receiver: resolved.receiver,
        fn: resolved.value as (...args: any[]) => any,
        name: resolved.name,
      };
    }

    const fn = evaluateNode(state, node, frame);
    if (typeof fn !== 'function') {
      throw createExpressionError('Call target is not a function');
    }

    return {
      receiver: undefined,
      fn: fn as (...args: any[]) => any,
      name: node.type === 'Identifier' ? node.name : undefined,
    };
  };

  const evaluateCall = (
    state: EvalCallState,
    node: Extract<FormulaAstNode, { type: 'CallExpression' }>,
    frame?: LambdaFrame,
  ): unknown => {
    const callable = resolveCallable(state, node.callee, frame);
    const isUnshadowedBuiltin =
      node.callee.type === 'Identifier' &&
      callable.receiver === undefined &&
      callable.name !== undefined &&
      lookupFrame(frame, callable.name) === FRAME_NOT_FOUND &&
      Object.hasOwn(state.registry.functions, callable.name) &&
      callable.fn === state.registry.functions[callable.name];
    const invokeMode = isUnshadowedBuiltin
      ? (state.registry.functionMeta[callable.name!]?.invoke ?? 'eager')
      : 'eager';
    const args =
      invokeMode === 'lazy'
        ? node.arguments.map((arg) => () => evaluateNode(state, arg, frame))
        : node.arguments.map((arg) => evaluateNode(state, arg, frame));

    return callable.fn.apply(callable.receiver, args);
  };

  return (state: EvalCallState, node: FormulaAstNode, frame?: LambdaFrame) =>
    evaluateNode(state, node, frame);
}

export function evaluateAst(ast: FormulaAstNode, options: EvaluateOptions): unknown {
  let evaluator = astEvaluators.get(ast);
  if (!evaluator) {
    closureBuildCounts.set(ast, (closureBuildCounts.get(ast) ?? 0) + 1);
    evaluator = buildAstEvaluator();
    astEvaluators.set(ast, evaluator);
  }
  const state: EvalCallState = {
    context: options.context,
    registry: options.registry ?? defaultRegistry.getSnapshot(),
    reportError: options.reportError,
    onUndefinedVariable: options.onUndefinedVariable,
    depth: 0,
  };

  try {
    return evaluator(state, ast);
  } catch (error) {
    options.reportError?.(error, { source: 'formula-evaluator' });
    throw error;
  }
}
