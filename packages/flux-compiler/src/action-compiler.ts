import type {
  ActionSchema,
  ActionSourceLocation,
  ActionSourceOrigin,
  AuthorSourceSpan,
  CompiledActionControl,
  CompiledActionNode,
  CompiledActionPayload,
  CompiledActionProgram,
  CompiledActionTargeting,
  CompiledRuntimeValue,
  ExpressionCompiler,
  ExpressionCompileOptions,
} from '@nop-chaos/flux-core';
import { getBuiltInActionDefinition, isSchemaInput } from '@nop-chaos/flux-core';

/**
 * C8.3 P1-2 (CX-11): schema-valued args (e.g. `openDialog`/`openDrawer` `body`)
 * are compiled as STATIC via the `__nopPreserveLiteral` envelope — mirroring
 * the dispatcher-side preservation in `evaluateSurfaceArgs`
 * (flux-action-core/built-in-actions.ts). The dispatcher always overwrites
 * schema args with the raw source value, so eagerly compiling nested event
 * templates inside the body is wasted work AND a silent-failure hazard: a
 * dotted template (`${item.label}`) throws against the dispatch scope (item is
 * undefined) and the whole surface open fails before the preservation loop.
 * Keeping the body static means nested templates stay raw and are evaluated
 * lazily in the surface scope at event-dispatch time.
 */
function preserveSchemaArgs(
  action: ActionSchema,
  args: Record<string, unknown>,
): Record<string, unknown> {
  let changed = false;
  const preserved: Record<string, unknown> = {};

  const definition = getBuiltInActionDefinition(action.action);
  const actionClassKeys = new Set<string>();
  if (definition) {
    for (const [key, spec] of Object.entries(definition.fieldRules)) {
      const kind = typeof spec === 'string' ? spec : spec.kind;
      if (kind === 'action' || kind === 'event') {
        actionClassKeys.add(key);
      }
    }
  }

  for (const [key, value] of Object.entries(args)) {
    if (isSchemaInput(value) || actionClassKeys.has(key)) {
      preserved[key] = { __nopPreserveLiteral: true, value };
      changed = true;
    } else {
      preserved[key] = value;
    }
  }
  return changed ? preserved : args;
}
function compilePayload(
  action: ActionSchema,
  compiler: ExpressionCompiler,
  options?: ExpressionCompileOptions,
): CompiledActionPayload {
  const payload: CompiledActionPayload = {};

  if (action.args !== undefined) {
    payload.args = compiler.compileValue<Record<string, unknown>>(
      preserveSchemaArgs(action, action.args),
      options,
    );
  }

  return payload;
}

function compileTargeting(action: ActionSchema): CompiledActionTargeting {
  return {
    _targetCid: action._targetCid,
    _targetTemplateId: action._targetTemplateId,
    targetId: action.targetId,
    componentId: action.componentId,
    dialogId: action.dialogId,
    surfaceId: action.surfaceId,
  };
}

function compileControl(action: ActionSchema): CompiledActionControl {
  return {
    control: action.control,
    timeout: action.timeout,
    retry: action.retry,
    debounce: action.debounce,
    continueOnError: action.continueOnError,
  };
}

export const MAX_ACTION_COMPILE_DEPTH = 128;

function escapePointerSegment(segment: string): string {
  return segment.replace(/~/g, '~0').replace(/\//g, '~1');
}

function appendPointer(base: string | undefined, segment: string): string | undefined {
  if (base === undefined) return undefined;
  const escaped = escapePointerSegment(segment);
  return base === '' || base === '/' ? `/${escaped}` : `${base}/${escaped}`;
}

function buildActionSourceOrigin(
  actionName: string,
  compiledPath: string,
  authorPointer: string | undefined,
  options?: ActionCompilerOptions,
): ActionSourceOrigin | undefined {
  const hasOriginInput =
    authorPointer !== undefined ||
    options?.assetId !== undefined ||
    options?.schemaRevision !== undefined ||
    options?.namedActionOrigins !== undefined ||
    options?.importedNamespaceOrigins !== undefined ||
    options?.sourcePositions !== undefined;
  if (!hasOriginInput) {
    return undefined;
  }

  const position =
    authorPointer !== undefined ? options?.sourcePositions?.get(authorPointer) : undefined;
  const callSite: ActionSourceLocation = {
    ...(options?.assetId !== undefined ? { assetId: options.assetId } : {}),
    ...(options?.schemaRevision !== undefined
      ? { schemaRevision: options.schemaRevision }
      : { missingRevisionReason: 'unprovided' as const }),
    ...(authorPointer !== undefined ? { authorPointer } : {}),
    compiledPath,
    ...(position !== undefined ? { position } : {}),
  };

  let definitionSite: ActionSourceLocation | undefined =
    typeof actionName === 'string' ? options?.namedActionOrigins?.get(actionName) : undefined;
  if (!definitionSite && typeof actionName === 'string' && actionName.includes(':')) {
    const colonIndex = actionName.indexOf(':');
    const alias = actionName.slice(0, colonIndex);
    const importOrigin = options?.importedNamespaceOrigins?.get(alias);
    if (importOrigin) {
      definitionSite = importOrigin;
    }
  }

  return {
    compiledPath,
    callSite,
    ...(definitionSite ? { definitionSite } : {}),
  };
}

function withActionSourcePath(
  options: ExpressionCompileOptions | undefined,
  sourcePath: string,
): ExpressionCompileOptions {
  return options ? { ...options, sourcePath } : { sourcePath };
}

function compileActionNode(
  action: ActionSchema,
  compiler: ExpressionCompiler,
  basePath: string,
  options?: ActionCompilerOptions,
  depth = 0,
  authorPointer?: string,
): CompiledActionNode {
  if (depth > MAX_ACTION_COMPILE_DEPTH) {
    throw new Error(
      `Action compilation depth exceeded ${MAX_ACTION_COMPILE_DEPTH} at ${basePath}. ` +
        `Check for excessively nested action chains (then/onError/onSettled/parallel).`,
    );
  }

  const sourceOrigin = buildActionSourceOrigin(action.action, basePath, authorPointer, options);
  const node: CompiledActionNode = {
    action: action.action,
    payload: compilePayload(action, compiler, withActionSourcePath(options, `${basePath}.args`)),
    targeting: compileTargeting(action),
    control: compileControl(action),
    source: action,
    sourcePath: basePath,
    ...(sourceOrigin ? { sourceOrigin } : {}),
  };

  if (action.when !== undefined) {
    node.when = compiler.compileValue(
      action.when,
      withActionSourcePath(options, `${basePath}.when`),
    ) as unknown as CompiledRuntimeValue<boolean>;
  }

  if (action.preventDefault !== undefined) {
    node.preventDefault = compiler.compileValue(
      action.preventDefault,
      withActionSourcePath(options, `${basePath}.preventDefault`),
    ) as unknown as CompiledRuntimeValue<boolean>;
  }

  if (action.stopPropagation !== undefined) {
    node.stopPropagation = compiler.compileValue(
      action.stopPropagation,
      withActionSourcePath(options, `${basePath}.stopPropagation`),
    ) as unknown as CompiledRuntimeValue<boolean>;
  }

  const nextDepth = depth + 1;

  if (action.then !== undefined) {
    const isArray = Array.isArray(action.then);
    const thenActions: ActionSchema[] = Array.isArray(action.then) ? action.then : [action.then];
    const branchPointer = appendPointer(authorPointer, 'then');
    node.then = thenActions.map((a, i) =>
      compileActionNode(
        a,
        compiler,
        `${basePath}.then[${i}]`,
        options,
        nextDepth,
        isArray ? appendPointer(branchPointer, String(i)) : branchPointer,
      ),
    );
  }

  if (action.onError !== undefined) {
    const isArray = Array.isArray(action.onError);
    const onErrorActions: ActionSchema[] = Array.isArray(action.onError)
      ? action.onError
      : [action.onError];
    const branchPointer = appendPointer(authorPointer, 'onError');
    node.onError = onErrorActions.map((a, i) =>
      compileActionNode(
        a,
        compiler,
        `${basePath}.onError[${i}]`,
        options,
        nextDepth,
        isArray ? appendPointer(branchPointer, String(i)) : branchPointer,
      ),
    );
  }

  if (action.onSettled !== undefined) {
    const isArray = Array.isArray(action.onSettled);
    const onSettledActions: ActionSchema[] = Array.isArray(action.onSettled)
      ? action.onSettled
      : [action.onSettled];
    const branchPointer = appendPointer(authorPointer, 'onSettled');
    node.onSettled = onSettledActions.map((a, i) =>
      compileActionNode(
        a,
        compiler,
        `${basePath}.onSettled[${i}]`,
        options,
        nextDepth,
        isArray ? appendPointer(branchPointer, String(i)) : branchPointer,
      ),
    );
  }

  if (action.parallel !== undefined) {
    const branchPointer = appendPointer(authorPointer, 'parallel');
    node.parallel = action.parallel.map((a, i) =>
      compileActionNode(
        a,
        compiler,
        `${basePath}.parallel[${i}]`,
        options,
        nextDepth,
        appendPointer(branchPointer, String(i)),
      ),
    );
  }

  return node;
}

function isPayloadFullyStatic(payload: CompiledActionPayload): boolean {
  const values = [payload.args];

  return values.every((v) => v === undefined || v.isStatic);
}

function isNodeFullyStatic(node: CompiledActionNode, depth = 0): boolean {
  if (depth > MAX_ACTION_COMPILE_DEPTH) return true;

  if (node.when !== undefined && !node.when.isStatic) {
    return false;
  }

  if (node.preventDefault !== undefined && !node.preventDefault.isStatic) {
    return false;
  }

  if (node.stopPropagation !== undefined && !node.stopPropagation.isStatic) {
    return false;
  }

  if (!isPayloadFullyStatic(node.payload)) {
    return false;
  }

  const nextDepth = depth + 1;
  const branches = [node.then, node.onError, node.onSettled, node.parallel];

  for (const branch of branches) {
    if (branch !== undefined && !branch.every((n) => isNodeFullyStatic(n, nextDepth))) {
      return false;
    }
  }

  return true;
}

export interface ActionCompilerOptions extends ExpressionCompileOptions {
  basePath?: string;
  authorPointer?: string;
  assetId?: string;
  schemaRevision?: string;
  sourcePositions?: ReadonlyMap<string, AuthorSourceSpan>;
  namedActionOrigins?: ReadonlyMap<string, ActionSourceLocation>;
  importedNamespaceOrigins?: ReadonlyMap<string, ActionSourceLocation>;
}

export function compileAction(
  action: ActionSchema,
  compiler: ExpressionCompiler,
  options?: ActionCompilerOptions,
): CompiledActionProgram {
  const basePath = options?.basePath ?? '$';
  const node = compileActionNode(action, compiler, basePath, options, 0, options?.authorPointer);

  return {
    nodes: [node],
    isFullyStatic: isNodeFullyStatic(node),
  };
}

export function compileActions(
  actions: ActionSchema | ActionSchema[],
  compiler: ExpressionCompiler,
  options?: ActionCompilerOptions,
): CompiledActionProgram {
  const basePath = options?.basePath ?? '$';
  const isArray = Array.isArray(actions);
  const actionArray = isArray ? actions : [actions];
  const nodes = actionArray.map((a, i) =>
    compileActionNode(
      a,
      compiler,
      `${basePath}[${i}]`,
      options,
      0,
      isArray ? appendPointer(options?.authorPointer, String(i)) : options?.authorPointer,
    ),
  );

  return {
    nodes,
    isFullyStatic: nodes.every(isNodeFullyStatic),
  };
}

export type { CompiledActionNode, CompiledActionProgram };
