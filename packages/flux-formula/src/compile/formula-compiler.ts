import type {
  CompiledExpression,
  CompiledStringTemplate,
  EvalContext,
  ExpressionCompileOptions,
  FormulaCompiler,
  RendererEnv,
} from '@nop-chaos/flux-core';
import { bindAst, type BindingContext } from '../bind-ast.js';
import { installBuiltins } from '../builtins.js';
import { evaluateAst } from '../evaluator.js';
import { parseFormula } from '../parser.js';
import { normalizeExpressionSource, parseTemplateSegments } from '../template.js';
import { toEvalContext } from '../scope.js';
import type { FormulaRegistry, FormulaRegistrySnapshot } from '../registry.js';
import { createFormulaRegistry } from '../registry.js';
import { rewriteFilterPipeSyntax } from './pipe-syntax.js';
import { emitSymbolDiagnostics } from './symbol-diagnostics.js';
import { evaluateStaticAst } from './static-eval.js';
import { projectAstDependencyRoots } from './dependency-projection.js';

function ensureCompileOptions(
  options: ExpressionCompileOptions | undefined,
  getSnapshot: () => FormulaRegistrySnapshot,
  builtinSymbolTables: WeakMap<FormulaRegistrySnapshot, ExpressionCompileOptions['symbolTable']>,
): ExpressionCompileOptions {
  if (options?.symbolTable) {
    return options;
  }

  const registry = getSnapshot();
  let symbolTable = builtinSymbolTables.get(registry);

  if (!symbolTable) {
    const symbols = Object.fromEntries(
      Object.keys(registry.namespaces).map((name) => [
        name,
        {
          name,
          kind: 'builtin-namespace' as const,
          members: Object.keys(registry.namespaces[name] as Record<string, unknown>),
        },
      ]),
    );

    symbolTable = {
      frames: [{ id: 'default-builtins', kind: 'root', symbols }],
      push(_frame) {
        return this;
      },
      resolve(name: string) {
        return symbols[name];
      },
    };
    builtinSymbolTables.set(registry, symbolTable);
  }

  return {
    ...options,
    symbolTable,
  };
}

type CompiledTemplateSegment =
  | { type: 'text'; value: string }
  | {
      type: 'expr';
      value: {
        ast: ReturnType<typeof parseFormula>;
      };
    };

// monitor removed — kept as noop for ExpressionExecutionEnv reportError compatibility
function createExpressionMonitorReporter(_env: RendererEnv, _source: string) {
  return (_error: unknown, _details?: Record<string, unknown>) => {};
}

function createFormulaCompiler(formulaRegistry?: FormulaRegistry): FormulaCompiler {
  const registry = formulaRegistry ?? createFormulaRegistry();
  installBuiltins(registry);

  const getSnapshot: () => FormulaRegistrySnapshot = () => registry.getSnapshot();

  // Compile cache: re-running lexer→parser→binder→diagnostics→static-eval for the
  // same source is the dominant per-render cost when raw expression strings are
  // evaluated per row/per cell (table classNameExpr/checkableWhen, keyboard.tsx).
  // The registry snapshot identity is stable between mutations; any mutation bumps
  // the epoch so stale compiled forms are never reused. Options participate by
  // SEMANTIC key members (mmr M5 T4-2, plan
  // 2026-11-28-mmr-m5-static-analysis-perf-plan.md): libraryNames value
  // sequence, symbolTable identity, reportDiagnostic identity, epoch.
  // sourcePath stays out of the key (diagnostics-only face — withSourcePath
  // clones in compile-node.ts must not force a miss); transform stays out
  // (compile-time irrelevant: static-eval reads only options.symbolTable and
  // transform is applied per-callsite by compile-node's applyTransform).
  const compileCache = new Map<string, CompiledExpression<unknown> | CompiledStringTemplate<unknown>>();
  const COMPILE_CACHE_LIMIT = 1024;
  const symbolTableIds = new WeakMap<NonNullable<ExpressionCompileOptions['symbolTable']>, number>();
  const reporterIds = new WeakMap<NonNullable<ExpressionCompileOptions['reportDiagnostic']>, number>();
  let nextSymbolTableId = 1;
  let nextReporterId = 1;
  let epochSnapshot: FormulaRegistrySnapshot | undefined;
  let epoch = 0;

  function currentEpoch(): number {
    const snapshot = getSnapshot();
    if (snapshot !== epochSnapshot) {
      epochSnapshot = snapshot;
      epoch += 1;
    }
    return epoch;
  }

  function cacheKey(
    kind: 'expr' | 'tmpl',
    source: string,
    options: ExpressionCompileOptions | undefined,
  ): string {
    const parts: string[] = [kind, source, String(currentEpoch())];
    parts.push(`L:${options?.libraryNames ? [...options.libraryNames].sort().join(',') : ''}`);
    if (options?.symbolTable) {
      let symbolTableId = symbolTableIds.get(options.symbolTable);
      if (symbolTableId === undefined) {
        symbolTableId = nextSymbolTableId;
        nextSymbolTableId += 1;
        symbolTableIds.set(options.symbolTable, symbolTableId);
      }
      parts.push(`S:${symbolTableId}`);
    } else {
      parts.push('S:-');
    }
    if (options?.reportDiagnostic) {
      let reporterId = reporterIds.get(options.reportDiagnostic);
      if (reporterId === undefined) {
        reporterId = nextReporterId;
        nextReporterId += 1;
        reporterIds.set(options.reportDiagnostic, reporterId);
      }
      parts.push(`R:${reporterId}`);
    } else {
      parts.push('R:-');
    }
    return parts.join('\u0000');
  }

  function cacheGet<T>(key: string): T | undefined {
    const cached = compileCache.get(key);
    if (cached !== undefined) {
      // LRU refresh on hit.
      compileCache.delete(key);
      compileCache.set(key, cached);
    }
    return cached as T | undefined;
  }

  function cacheSet(key: string, compiled: CompiledExpression<unknown> | CompiledStringTemplate<unknown>): void {
    compileCache.set(key, compiled);
    if (compileCache.size > COMPILE_CACHE_LIMIT) {
      const oldest = compileCache.keys().next().value;
      if (oldest !== undefined) {
        compileCache.delete(oldest);
      }
    }
  }

  const builtinSymbolTables = new WeakMap<FormulaRegistrySnapshot, ExpressionCompileOptions['symbolTable']>();

  function buildBindingContext(options?: ExpressionCompileOptions): BindingContext {
    const registry = getSnapshot();
    const libraryNames = new Set(options?.libraryNames ?? []);
    const namespaceNames = new Set(Object.keys(registry.namespaces));

    for (const frame of options?.symbolTable?.frames ?? []) {
      for (const info of Object.values(frame.symbols)) {
        if (info.kind === 'builtin-namespace') {
          namespaceNames.add(info.name);
        } else {
          libraryNames.add(info.name);
        }
      }
    }

    return {
      libraryNames,
      namespaceNames,
      functionNames: new Set(Object.keys(registry.functions)),
    };
  }

  return {
    hasExpression(input: string) {
      return typeof input === 'string' && input.includes('${');
    },
    getFormulaNamespaces() {
      return registry.getSnapshot().namespaces;
    },
    compileExpression<T = unknown>(
      source: string,
      options?: ExpressionCompileOptions,
    ): CompiledExpression<T> {
      const cacheK = cacheKey('expr', source, options);
      const cachedResult = cacheGet<CompiledExpression<T>>(cacheK);
      if (cachedResult) {
        return cachedResult;
      }

      const resolvedOptions = ensureCompileOptions(options, getSnapshot, builtinSymbolTables);
      const normalized = rewriteFilterPipeSyntax(normalizeExpressionSource(source));
      const ast = parseFormula(normalized);
      bindAst(ast, buildBindingContext(resolvedOptions));
      emitSymbolDiagnostics(ast, resolvedOptions);
      const staticEval = evaluateStaticAst(ast, getSnapshot(), resolvedOptions);
      const dependencyRoots = projectAstDependencyRoots(ast);

      const compiled: CompiledExpression<T> = {
        kind: 'expression',
        source,
        ...(staticEval.static ? { staticValue: staticEval.value as T } : {}),
        projectDependencies: () => dependencyRoots,
        exec(input: EvalContext, env: RendererEnv): T {
          if (staticEval.static) {
            return staticEval.value as T;
          }

          const context = toEvalContext(input);

          try {
            return evaluateAst(ast, {
              env,
              context,
              registry: getSnapshot(),
              reportError: createExpressionMonitorReporter(env, source),
              onUndefinedVariable: env.onUndefinedVariable,
            }) as T;
          } catch (error) {
            const wrappedError = new Error(`Expression evaluation failed for: ${source}`, {
              cause: error,
            });
            createExpressionMonitorReporter(env, source)(wrappedError, {
              source: 'formula-compiler',
            });
            throw wrappedError;
          }
        },
      };
      cacheSet(cacheK, compiled);
      return compiled;
    },
    compileTemplate<T = unknown>(
      source: string,
      options?: ExpressionCompileOptions,
    ): CompiledStringTemplate<T> {
      const cacheK = cacheKey('tmpl', source, options);
      const cachedResult = cacheGet<CompiledStringTemplate<T>>(cacheK);
      if (cachedResult) {
        return cachedResult;
      }

      const resolvedOptions = ensureCompileOptions(options, getSnapshot, builtinSymbolTables);
      const bindingContext = buildBindingContext(resolvedOptions);
      const segments: CompiledTemplateSegment[] = parseTemplateSegments(source).map((segment) => {
        if (segment.type === 'text') {
          return {
            type: 'text',
            value: segment.value,
          };
        }

        return {
          type: 'expr' as const,
          value: (() => {
            const ast = parseFormula(rewriteFilterPipeSyntax(segment.value));
            bindAst(ast, bindingContext);
            emitSymbolDiagnostics(ast, resolvedOptions);
            return { ast };
          })(),
        };
      });

      const staticSegments = segments.map((segment) => {
        if (segment.type === 'text') {
          return { static: true as const, value: segment.value };
        }

        const evaluated = evaluateStaticAst(segment.value.ast, getSnapshot(), resolvedOptions);
        if (!evaluated.static) {
          return evaluated;
        }

        return {
          static: true as const,
          value: evaluated.value == null ? '' : String(evaluated.value),
        };
      });
      const staticTemplate = staticSegments.every((segment) => segment.static)
        ? (staticSegments.map((segment) => segment.value).join('') as T)
        : undefined;

      const dependencyRoots = Array.from(
        segments.reduce((accumulator, segment) => {
          if (segment.type === 'expr') {
            for (const root of projectAstDependencyRoots(segment.value.ast)) {
              accumulator.add(root);
            }
          }
          return accumulator;
        }, new Set<string>()),
      ).sort();

      const compiledTemplate: CompiledStringTemplate<T> = {
        kind: 'template',
        source,
        ...(staticTemplate !== undefined ? { staticValue: staticTemplate } : {}),
        projectDependencies: () => dependencyRoots,
        exec(input: EvalContext, env: RendererEnv): T {
          if (staticTemplate !== undefined) {
            return staticTemplate;
          }

          const context = toEvalContext(input);
          const result = segments
            .map((segment) => {
              if (segment.type === 'text') {
                return segment.value;
              }

              try {
                const evaluated = evaluateAst(segment.value.ast, {
                  env,
                  context,
                  registry: getSnapshot(),
                  reportError: createExpressionMonitorReporter(env, source),
                  onUndefinedVariable: env.onUndefinedVariable,
                });

                return evaluated == null ? '' : String(evaluated);
              } catch (segmentError) {
                const wrappedError = new Error(`Template evaluation failed for: ${source}`, {
                  cause: segmentError,
                });
                createExpressionMonitorReporter(env, source)(wrappedError, {
                  source: 'formula-compiler-template',
                });
                throw wrappedError;
              }
            })
            .join('');

          return result as T;
        },
      };
      cacheSet(cacheK, compiledTemplate);
      return compiledTemplate;
    },
  };
}

export { createFormulaCompiler };
