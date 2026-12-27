import type {
  ExpressionCompileOptions,
  ImportParameterDefinition,
  SchemaDiagnosticCode,
  SchemaDiagnosticSeverity,
} from '@nop-chaos/flux-core';
import { SLOT_LOCALS_KEY } from '@nop-chaos/flux-core';
import type { FormulaAstNode } from '../ast.js';

function buildMemberPath(node: FormulaAstNode): string[] | undefined {
  if (node.type === 'Identifier') {
    return [node.name];
  }

  if (node.type !== 'MemberExpression' || node.computed) {
    return undefined;
  }

  const parent = buildMemberPath(node.object);
  if (!parent) {
    return undefined;
  }

  if (node.property.type === 'Identifier') {
    return [...parent, node.property.name];
  }

  if (node.property.type === 'Literal' && typeof node.property.value === 'string') {
    return [...parent, node.property.value];
  }

  return undefined;
}

function emitSymbolDiagnostics(ast: FormulaAstNode, options?: ExpressionCompileOptions) {
  const symbolTable = options?.symbolTable;
  const report = options?.reportDiagnostic;
  const sourcePath = options?.sourcePath ?? '$';

  if (!symbolTable || !report) {
    return;
  }

  const requiredReport = report;
  const requiredSymbolTable = symbolTable;

  const seen = new Set<string>();

  function isSlotParamBareAccess(path: string[]): boolean {
    if (path.length === 0) {
      return false;
    }

    const resolvedSlot = requiredSymbolTable.resolve(SLOT_LOCALS_KEY);
    return (
      resolvedSlot?.kind === 'slot-root' &&
      resolvedSlot.members?.includes(path[0]) === true
    );
  }

  function emit(
    code: SchemaDiagnosticCode,
    message: string,
    severity: SchemaDiagnosticSeverity = 'error',
  ) {
    const key = `${code}:${message}:${sourcePath}`;
    if (seen.has(key)) {
      return;
    }
    seen.add(key);
    requiredReport({
      code,
      message,
      path: sourcePath,
      severity,
      source: 'core',
    });
  }

  function walk(node: FormulaAstNode) {
    if (node.type === 'Identifier' && node.name.startsWith('$')) {
      const resolved = requiredSymbolTable.resolve(node.name);
      if (!resolved) {
        if (node.name === SLOT_LOCALS_KEY) {
          emit('slot-used-outside-region', '$slot can only be used inside a parameterized region.');
        } else {
          emit(
            'ambient-dollar-reference',
            `Unclassified dollar reference ${node.name} will resolve at runtime only.`,
            'info',
          );
        }
      }
    }

    if (node.type === 'MemberExpression') {
      const path = buildMemberPath(node);
      if (
        path &&
        isSlotParamBareAccess(path) &&
        // `paramsAmbient` regions resolve the bare root as an ordinary scope
        // symbol; only $slot-only regions are the silent-undefined trap.
        !requiredSymbolTable.resolve(path[0])
      ) {
        emit(
          'unknown-slot-param',
          `Parameterized region slot params must be accessed through $slot.${path.join('.')} instead of bare ${path[0]}.`,
          'warning',
        );
      }
      if (path && path[0].startsWith('$')) {
        const resolved = requiredSymbolTable.resolve(path[0]);

        if (!resolved) {
          if (path[0] === SLOT_LOCALS_KEY) {
            emit(
              'slot-used-outside-region',
              '$slot can only be used inside a parameterized region.',
            );
          } else {
            emit('unknown-import-alias', `Unknown import alias ${path[0]}.`);
          }
        } else if (
          resolved.kind === 'slot-root' &&
          path.length > 1 &&
          resolved.members &&
          !resolved.members.includes(path[1])
        ) {
          emit('unknown-slot-param', `Unknown slot param ${path[1]} on $slot.`);
        } else if (
          resolved.kind === 'builtin-namespace' &&
          path.length > 1 &&
          resolved.members &&
          !resolved.members.includes(path[1])
        ) {
          emit('unknown-builtin-member', `Unknown builtin member ${path[1]} on ${path[0]}.`);
        } else if (
          resolved.kind === 'import-alias' &&
          path.length > 1 &&
          resolved.members &&
          !resolved.members.includes(path[1])
        ) {
          emit(
            'unknown-import-member',
            `Unknown imported member ${path[1]} on ${path[0]}.`,
            'warning',
          );
        }
      }
    }

    if (
      node.type === 'Identifier' &&
      isSlotParamBareAccess([node.name]) &&
      // Regions that publish their params as ambient scope variables (loop's
      // item/index, recurse bindings) resolve the bare name legally; only the
      // $slot-only regions (e.g. tree's node) are the silent-undefined trap.
      !requiredSymbolTable.resolve(node.name)
    ) {
      emit(
        'unknown-slot-param',
        `Parameterized region slot params must be accessed through $slot.${node.name} instead of bare ${node.name}.`,
        'warning',
      );
    }

    if (node.type === 'CallExpression' && node.callee.type === 'MemberExpression') {
      const path = buildMemberPath(node.callee);
      if (path && path[0].startsWith('$')) {
        const resolved = requiredSymbolTable.resolve(path[0]);
        const definition = path.length > 1 ? resolved?.memberDefinitions?.[path[1]] : undefined;
        if (definition?.kind === 'function' && definition.params) {
          const requiredCount = definition.params.filter(
            (param: ImportParameterDefinition) => param.required !== false,
          ).length;
          const maxCount = definition.params.length;
          if (node.arguments.length < requiredCount || node.arguments.length > maxCount) {
            emit(
              'invalid-import-function-args',
              `Imported function ${path[0]}.${path[1]} expects ${requiredCount === maxCount ? requiredCount : `${requiredCount}-${maxCount}`} args but got ${node.arguments.length}.`,
            );
          }
        }
      }
    }

    switch (node.type) {
      case 'Literal':
      case 'Identifier':
        return;
      case 'UnaryExpression':
        walk(node.argument);
        return;
      case 'BinaryExpression':
      case 'LogicalExpression':
      case 'NullCoalesceExpression':
        walk(node.left);
        walk(node.right);
        return;
      case 'ConditionalExpression':
        walk(node.test);
        walk(node.consequent);
        walk(node.alternate);
        return;
      case 'ArrayExpression':
        node.elements.forEach(walk);
        return;
      case 'ObjectExpression':
        node.properties.forEach((property) => {
          walk(property.key);
          walk(property.value);
        });
        return;
      case 'MemberExpression':
        walk(node.object);
        if (node.computed) {
          walk(node.property);
        }
        return;
      case 'CallExpression':
        walk(node.callee);
        node.arguments.forEach(walk);
        return;
      case 'ArrowFunctionExpression':
        walk(node.body);
        return;
    }
  }

  walk(ast);
}

export { buildMemberPath, emitSymbolDiagnostics };
