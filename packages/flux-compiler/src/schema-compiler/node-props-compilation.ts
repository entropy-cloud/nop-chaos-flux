import type {
  ActionSchema,
  ActionSourceLocation,
  BaseSchema,
  CompileNodeOptions,
  CompileSchemaOptions,
  CompiledRuntimeValue,
  ExpressionCompiler,
  FieldCompileContext,
  ReactiveActionSchema,
  RendererRegistry,
  SchemaInput,
  TemplateNode,
  TemplateRegion,
} from '@nop-chaos/flux-core';
import {
  createTemplateRegion,
  isSchemaInput,
  resolveExplicitFieldRules,
  resolveRendererPropContracts,
  slotRuleRequiresBooleanLiteral,
} from '@nop-chaos/flux-core';
import { classifyField } from './fields.js';
import { inspectSchemaNodeFields, isNamespacedSchemaKey } from './shape-validation.js';
import type { SchemaCompilerDiagnosticsContext } from './diagnostics.js';
import { pushRegionParamSymbols } from './symbol-helpers.js';
import { SchemaCompileFailureError } from './compile-failure.js';
import { compileRuntimeValueTree } from './runtime-value-compilation.js';
import {
  createCompileFailureNode,
  findSchemaDefinitionShape,
  classifySchemaDefinitionValue,
  isSourceCarrier,
  normalizeBooleanLikeCandidate,
} from './node-compiler-helpers.js';
import type { CompileSchemaToTemplateNodesFn } from './node-compiler-helpers.js';
import { compileActions } from '../action-compiler.js';

const SLOT_RENAME_PROP_NAMES = ['itemName', 'indexName', 'keyName'] as const;

/**
 * Loop/recurse-style nodes expose dynamic `$slot` members to their body
 * regions: literal `itemName`/`indexName`/`keyName` props rename the default
 * `item`/`index`/`key` params, and a literal `itemData` object publishes its
 * keys into the loop scratch scope. Compile-time symbol analysis needs those
 * statically-knowable members so `$slot.<name>` expressions resolve (plan 595).
 */
function collectRenamedSlotParams(schema: BaseSchema): string[] {
  const members: string[] = [];
  for (const prop of SLOT_RENAME_PROP_NAMES) {
    const value = (schema as Record<string, unknown>)[prop];
    if (typeof value === 'string' && value.length > 0) {
      members.push(value);
    }
  }
  const itemData = (schema as Record<string, unknown>).itemData;
  if (itemData && typeof itemData === 'object' && !Array.isArray(itemData)) {
    for (const key of Object.keys(itemData as Record<string, unknown>)) {
      if (key.length > 0) {
        members.push(key);
      }
    }
  }
  return members;
}

type NodePropCompilationResult =
  | { kind: 'node'; node: TemplateNode }
  | {
      kind: 'props';
      structuralFields: Record<string, CompiledRuntimeValue<unknown>>;
      compiledPropEntries: Record<string, CompiledRuntimeValue<unknown>>;
      regions: Record<string, TemplateRegion>;
      rawEventPlans: Record<string, ActionSchema | ActionSchema[]>;
      rawReactionPlans: Record<string, ReactiveActionSchema>;
      sourcePropKeys: Set<string>;
      sourceStatePropKeys: Record<string, string>;
    };

export function compileNodePropEntries(input: {
  schema: BaseSchema;
  renderer: CompileNodeOptions['renderer'];
  path: string;
  depth: number;
  diagnostics: SchemaCompilerDiagnosticsContext;
  expressionCompiler: ExpressionCompiler;
  symbolTable: NonNullable<CompileNodeOptions['symbolTable']>;
  options: CompileNodeOptions;
  namedActionOrigins: Map<string, ActionSourceLocation>;
  registry: RendererRegistry;
  fieldInspection: ReturnType<typeof inspectSchemaNodeFields>;
  compileSchemaToTemplateNodes: CompileSchemaToTemplateNodesFn;
}): NodePropCompilationResult {
  const {
    schema,
    renderer,
    path,
    depth,
    diagnostics,
    expressionCompiler,
    symbolTable,
    options,
    namedActionOrigins,
    registry,
    fieldInspection,
    compileSchemaToTemplateNodes,
  } = input;
  const contracts = resolveRendererPropContracts(renderer);
  const reportDiagnostic = diagnostics.enabled ? diagnostics.emit : undefined;
  const compiledPropEntries: Record<string, CompiledRuntimeValue<unknown>> = {};
  const sourcePropKeys = new Set<string>();
  const sourceStatePropKeys: Record<string, string> = {};
  const regions: Record<string, TemplateRegion> = {};
  const rawEventPlans: Record<string, ActionSchema | ActionSchema[]> = {};
  const rawReactionPlans: Record<string, ReactiveActionSchema> = {};

    const lazyEvalRules = resolveExplicitFieldRules(renderer).filter((f) => f.lazyEval && f.key);
    const lazyEvalKeys = new Set(lazyEvalRules.map((f) => f.key as string));

    const structuralFields: Record<
      string,
      import('@nop-chaos/flux-core').CompiledRuntimeValue<unknown>
    > = {};
    for (const rule of lazyEvalRules) {
      const rawValue = (schema as Record<string, unknown>)[rule.key as string];
      if (rawValue === undefined) continue;

      const params = rule.params;
      const lazySymbolTable = params?.length
        ? symbolTable.push({
            id: `${path}.${rule.key}:lazy-eval`,
            kind: 'region',
            symbols: Object.fromEntries(
              params.map((p) => [p, { name: p, kind: 'ambient' as const }]),
            ),
          })
        : symbolTable;

      structuralFields[rule.key as string] = expressionCompiler.compileValue(rawValue, {
        symbolTable: lazySymbolTable,
        sourcePath: `${path}.${rule.key}`,
        reportDiagnostic,
      });
    }

    for (const key of Object.keys(schema)) {
      if (fieldInspection.skippedPropKeys.has(key) || isNamespacedSchemaKey(key)) {
        // M2 Phase 3: the skip channel must not be fully silent — undiagnosed
        // skips surface as warning-level diagnostics (compile behavior is not
        // flipped; shape-validation and unknown-property errors keep their own
        // error-severity diagnostics, so live channels see no duplicates).
        if (!isNamespacedSchemaKey(key) && !fieldInspection.diagnosedSkipKeys.has(key)) {
          diagnostics.emit({
            code: 'invalid-property-value' as import('@nop-chaos/flux-core').SchemaDiagnosticCode,
            path: `${path}.${key}`,
            message: `Property "${key}" was skipped during compilation (failed declared shape validation) for renderer type "${renderer.type}".`,
            severity: 'warning',
          });
        }
        continue;
      }

      const rule = classifyField(renderer, key);
      const value = schema[key];

      if (rule.kind === 'raw' || rule.kind === 'meta') {
        continue;
      }

      if (rule.kind === 'event') {
        rawEventPlans[key] = value as ActionSchema | ActionSchema[];
        continue;
      }

      if (rule.kind === 'reaction') {
        rawReactionPlans[key] = value as ReactiveActionSchema;
        continue;
      }

      if (lazyEvalKeys.has(key)) {
        continue;
      }

      // Merged region gate (M1a: `value-or-region` folded into `region`):
      // extraction happens only for schema-input values, with the
      // source-carrier escape (`allowSource`) preserved at compile time. A
      // region rule with a non-schema value falls through to the prop path —
      // the former value-or-region prop fallback.
      const treatAsRegion =
        rule.kind === 'region' &&
        isSchemaInput(value) &&
        !(rule.allowSource && isSourceCarrier(value));

      if (treatAsRegion) {
        const regionMeta = {
          params: rule.params,
          isolate: rule.isolate,
          paramsAmbient: rule.paramsAmbient === true,
        };
        // Loop/recurse rename channel: literal `itemName`/`indexName`/`keyName`
        // props rename the default `item`/`index`/`key` slot params at runtime,
        // so compile-time symbol analysis must accept the renamed members too
        // (plan 595: otherwise every renamed loop body fails fail-fast with a
        // false `unknown-slot-param`).
        const regionSlotParams = [...(rule.params ?? []), ...collectRenamedSlotParams(schema)];
        const compileAtNextDepth = (s: SchemaInput, o?: CompileSchemaOptions) =>
          compileSchemaToTemplateNodes(s, o ?? {}, depth + 1);
        regions[rule.regionKey ?? key] = createTemplateRegion(
          rule.regionKey ?? key,
          value,
          `${path}.${rule.regionKey ?? key}`,
          (inputValue, regionOptions) =>
            compileAtNextDepth(inputValue, {
              ...regionOptions,
              schemaUrl: regionOptions?.schemaUrl ?? options.schemaUrl,
              schemaRevision: regionOptions?.schemaRevision ?? options.schemaRevision,
              sourcePositions: regionOptions?.sourcePositions ?? options.sourcePositions,
              namedActionOrigins: regionOptions?.namedActionOrigins ?? namedActionOrigins,
              preparedImports: options.preparedImports,
              componentTargets: regionOptions?.componentTargets ?? options.componentTargets,
              subtreeSupply: regionOptions?.subtreeSupply ?? options.subtreeSupply,
              subtreeSupplyCollect:
                regionOptions?.subtreeSupplyCollect ?? options.subtreeSupplyCollect,
              originMap: regionOptions?.originMap ?? options.originMap,
              diagnostics: diagnostics.enabled
                ? {
                    enabled: true,
                    continueOnError: diagnostics.continueOnError,
                    maxIssues: diagnostics.maxIssues,
                    reporter: (issue) => diagnostics.emit(issue),
                  }
                : regionOptions?.diagnostics,
              symbolTable: pushRegionParamSymbols(
                symbolTable,
                regionSlotParams,
                `${path}.${rule.regionKey ?? key}:slot`,
                regionMeta.paramsAmbient,
              ),
            }),
          regionMeta,
        );
        continue;
      }

      if (rule.compile) {
        const fieldContext: FieldCompileContext = {
          expressionCompiler,
          symbolTable,
          sourcePath: `${path}.${key}`,
          compileValue: <T = unknown>(
            input: T,
            sourcePathOverride?: string,
            compileValueOptions?: Omit<
              import('@nop-chaos/flux-core').ExpressionCompileOptions,
              'sourcePath'
            >,
          ) =>
            expressionCompiler.compileValue(input, {
              ...compileValueOptions,
              symbolTable: compileValueOptions?.symbolTable ?? symbolTable,
              sourcePath: sourcePathOverride ?? `${path}.${key}`,
              reportDiagnostic: compileValueOptions?.reportDiagnostic ?? reportDiagnostic,
            }),
          compileActions: (
            input: ActionSchema | ActionSchema[],
            sourcePathOverride?: string,
            compileActionOptions?: Omit<
              import('@nop-chaos/flux-core').ExpressionCompileOptions,
              'sourcePath'
            >,
          ) =>
            compileActions(input, expressionCompiler, {
              ...compileActionOptions,
              symbolTable: compileActionOptions?.symbolTable ?? symbolTable,
              sourcePath: sourcePathOverride ?? `${path}.${key}`,
              basePath: sourcePathOverride ?? `${path}.${key}`,
              reportDiagnostic: compileActionOptions?.reportDiagnostic ?? reportDiagnostic,
            }),
          compileSchema: (input: SchemaInput, compileOptions?: CompileSchemaOptions) =>
            compileSchemaToTemplateNodes(
              input,
              {
                ...compileOptions,
                schemaUrl: compileOptions?.schemaUrl ?? options.schemaUrl,
                schemaRevision: compileOptions?.schemaRevision ?? options.schemaRevision,
                sourcePositions: compileOptions?.sourcePositions ?? options.sourcePositions,
                namedActionOrigins: compileOptions?.namedActionOrigins ?? namedActionOrigins,
                preparedImports: compileOptions?.preparedImports ?? options.preparedImports,
                symbolTable: compileOptions?.symbolTable ?? symbolTable,
                componentTargets: compileOptions?.componentTargets ?? options.componentTargets,
              },
              depth + 1,
            ),
        };

        try {
          compiledPropEntries[key] = compileRuntimeValueTree(rule.compile(value, fieldContext));
        } catch (error) {
          const message =
            error instanceof Error
              ? `Custom field compilation failed: ${error.message}`
              : 'Custom field compilation failed.';
          const fieldPath = `${path}.${key}`;
          diagnostics.emit({
            code: 'invalid-schema' as import('@nop-chaos/flux-core').SchemaDiagnosticCode,
            path: fieldPath,
            message,
            severity: 'error',
          });

          if (!diagnostics.continueOnError) {
            throw new SchemaCompileFailureError(fieldPath, [
              {
                code: 'invalid-schema' as import('@nop-chaos/flux-core').SchemaDiagnosticCode,
                path: fieldPath,
                message,
                severity: 'error',
                source: 'core',
              },
            ]);
          }

          return {
            kind: 'node',
            node: createCompileFailureNode({
              schema,
              path,
              message,
              schemaUrl: (options as CompileNodeOptions & { schemaUrl?: string }).schemaUrl,
            }),
          };
        }
        continue;
      }

      // Schema-definition classification pipeline (propContracts.shape):
      // the single nested-handling entry point. The classified value keeps
      // event/action/literal fields as preserve-literal envelopes and
      // region/schema fields as extracted regions, so the props program never
      // expression-evaluates nested action/schema templates.
      const schemaDefinitionMatch = findSchemaDefinitionShape(contracts[key]);
      const classifiedValue = schemaDefinitionMatch
        ? classifySchemaDefinitionValue({
            value,
            match: schemaDefinitionMatch,
            path: `${path}.${key}`,
            key,
            regions,
            registry,
            emitDiagnostic: (issue) =>
              diagnostics.emit({
                ...issue,
                source: 'core',
                sourceLocation: options.schemaUrl ? { file: options.schemaUrl } : undefined,
              }),
            compileSchema: (
              s: SchemaInput,
              o?: CompileSchemaOptions,
              regionMeta?: {
                params?: readonly string[];
                isolate?: boolean;
                paramsAmbient?: boolean;
              },
            ) =>
              compileSchemaToTemplateNodes(
                s,
                {
                  ...o,
                  schemaUrl: o?.schemaUrl ?? options.schemaUrl,
                  schemaRevision: o?.schemaRevision ?? options.schemaRevision,
                  sourcePositions: o?.sourcePositions ?? options.sourcePositions,
                  namedActionOrigins: o?.namedActionOrigins ?? namedActionOrigins,
                  preparedImports: o?.preparedImports ?? options.preparedImports,
                  componentTargets: o?.componentTargets ?? options.componentTargets,
                  subtreeSupply: o?.subtreeSupply ?? options.subtreeSupply,
                  subtreeSupplyCollect: o?.subtreeSupplyCollect ?? options.subtreeSupplyCollect,
                  originMap: o?.originMap ?? options.originMap,
                  diagnostics: diagnostics.enabled
                    ? {
                        enabled: true,
                        continueOnError: diagnostics.continueOnError,
                        maxIssues: diagnostics.maxIssues,
                        reporter: (issue) => diagnostics.emit(issue),
                      }
                    : o?.diagnostics,
                  symbolTable: regionMeta?.params?.length
                    ? pushRegionParamSymbols(
                        o?.symbolTable ?? symbolTable,
                        [...regionMeta.params, ...collectRenamedSlotParams(schema)],
                        `${path}.${key}:slot`,
                        regionMeta.paramsAmbient,
                      )
                    : (o?.symbolTable ?? symbolTable),
                },
                depth + 1,
              ),
          })
        : value;

      compiledPropEntries[key] = expressionCompiler.compileValue(classifiedValue, {
        symbolTable,
        sourcePath: `${path}.${key}`,
        transform: slotRuleRequiresBooleanLiteral(rule) ? normalizeBooleanLikeCandidate : undefined,
        reportDiagnostic,
      });

      if (rule.allowSource) {
        sourcePropKeys.add(key);

        if (rule.sourceStateKey) {
          sourceStatePropKeys[key] = rule.sourceStateKey;
        }
      }
    }

  return {
    kind: 'props',
    structuralFields,
    compiledPropEntries,
    regions,
    rawEventPlans,
    rawReactionPlans,
    sourcePropKeys,
    sourceStatePropKeys,
  };
}
