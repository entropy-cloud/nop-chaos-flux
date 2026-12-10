import type {
  CompiledValueNode,
  ExpressionCompileOptions,
  FormulaCompiler,
  StaticValueNode,
} from '@nop-chaos/flux-core';
import { isPlainObject } from '@nop-chaos/flux-core';
import { isPureExpression } from '../template.js';

function hasStaticValue<T>(value: { staticValue?: T }): value is { staticValue: T } {
  return Object.prototype.hasOwnProperty.call(value, 'staticValue');
}

function withSourcePath(
  options: ExpressionCompileOptions | undefined,
  segment: string,
): ExpressionCompileOptions | undefined {
  if (!options?.sourcePath) {
    return options;
  }

  return {
    ...options,
    sourcePath: segment.startsWith('[')
      ? `${options.sourcePath}${segment}`
      : `${options.sourcePath}.${segment}`,
    transform: undefined,
  };
}

function applyTransform<T>(value: T, options?: ExpressionCompileOptions): T {
  return options?.transform ? (options.transform(value) as T) : value;
}

function describeCompilationError(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  return String(error);
}

function handleCompilationError<T>(
  label: 'Expression' | 'Template',
  input: T,
  error: unknown,
  options?: ExpressionCompileOptions,
): StaticValueNode<T> {
  options?.reportDiagnostic?.({
    code: 'unhandled-compilation-error',
    message: `${label} compilation failed: ${describeCompilationError(error)}`,
    path: options?.sourcePath ?? '',
    source: 'core',
    cause: error,
  });
  return {
    kind: 'static-node',
    value: applyTransform(input, options),
  } as StaticValueNode<T>;
}

function isPreservedLiteralEnvelope(
  value: unknown,
): value is { __nopPreserveLiteral: true; value: unknown } {
  return (
    isPlainObject(value) &&
    (value as Record<string, unknown>).__nopPreserveLiteral === true &&
    'value' in (value as Record<string, unknown>)
  );
}

function compileNode<T>(
  input: T,
  formulaCompiler: FormulaCompiler,
  options?: ExpressionCompileOptions,
): CompiledValueNode<T> {
  if (isPreservedLiteralEnvelope(input)) {
    return {
      kind: 'static-node',
      value: applyTransform(input.value as T, options),
    } as StaticValueNode<T>;
  }

  if (typeof input === 'string') {
    if (!formulaCompiler.hasExpression(input)) {
      return {
        kind: 'static-node',
        value: applyTransform(input, options),
      } as StaticValueNode<T>;
    }

    const trimmed = input.trim();
    if (isPureExpression(trimmed)) {
      try {
        const compiled = formulaCompiler.compileExpression<T>(input, options);
        const isStaticVal = hasStaticValue(compiled);
        if (isStaticVal) {
          return {
            kind: 'static-node',
            value: applyTransform(compiled.staticValue, options),
          } as StaticValueNode<T>;
        }

        return {
          kind: 'expression-node',
          source: input,
          compiled,
        };
      } catch (error) {
        return handleCompilationError('Expression', input, error, options);
      }
    }

    try {
      const compiled = formulaCompiler.compileTemplate<T>(input, options);
      if (hasStaticValue(compiled)) {
        return {
          kind: 'static-node',
          value: applyTransform(compiled.staticValue, options),
        } as StaticValueNode<T>;
      }

      return {
        kind: 'template-node',
        source: input,
        compiled,
      };
    } catch (error) {
      return handleCompilationError('Template', input, error, options);
    }
  }

  if (Array.isArray(input)) {
    const items = input.map((item: unknown, index) =>
      compileNode(item, formulaCompiler, withSourcePath(options, `[${index}]`)),
    );

    if (items.every((item) => item.kind === 'static-node')) {
      let changed = false;
      const folded = items.map((item, index) => {
        const raw = input[index];
        const next = isPreservedLiteralEnvelope(raw)
          ? raw
          : (item as StaticValueNode<unknown>).value;
        if (!Object.is(next, raw)) {
          changed = true;
        }
        return next;
      });
      return {
        kind: 'static-node',
        value: applyTransform((changed ? folded : input) as T, options),
      } as StaticValueNode<T>;
    }

    return {
      kind: 'array-node',
      items,
    } as CompiledValueNode<T>;
  }

  if (isPlainObject(input)) {
    const objectInput = input as Record<string, unknown>;
    const keys = Object.keys(objectInput);
    const entries = Object.fromEntries(
      keys.map((key) => [
        key,
        compileNode(objectInput[key], formulaCompiler, withSourcePath(options, key)),
      ]),
    );
    const hasDynamic = keys.some((key) => entries[key].kind !== 'static-node');

    if (!hasDynamic) {
      let changed = false;
      const foldedEntries: [string, unknown][] = keys.map((key) => {
        const raw = objectInput[key];
        const next = isPreservedLiteralEnvelope(raw)
          ? raw
          : (entries[key] as StaticValueNode<unknown>).value;
        if (!Object.is(next, raw)) {
          changed = true;
        }
        return [key, next];
      });
      return {
        kind: 'static-node',
        value: applyTransform(
          (changed ? Object.fromEntries(foldedEntries) : input) as T,
          options,
        ),
      } as StaticValueNode<T>;
    }

    return {
      kind: 'object-node',
      keys,
      entries,
    } as CompiledValueNode<T>;
  }

  return {
    kind: 'static-node',
    value: applyTransform(input, options),
  } as StaticValueNode<T>;
}

export { compileNode };
