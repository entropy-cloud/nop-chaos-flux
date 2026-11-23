import type {
  ActionSchema,
  ActionShapeFields,
  CompiledActionProgram,
} from './actions.js';
import type {
  CompileSymbolTable,
  CompiledRuntimeValue,
  ExpressionCompileOptions,
  ExpressionCompiler,
} from './compilation.js';
import type { SchemaCompileDiagnosticsOptions } from './schema-diagnostics-types.js';
import type { ValueShape } from '../value-shape.js';
import type { MetaKey } from '../constants.js';
import type {
  SchemaObject,
  SchemaPath,
  SchemaValue,
  XuiImportSpec,
} from './schema-base-types.js';

export type {
  ApiSchema,
  ExecutableApiRequest,
  OperationControlConfig,
  PreparedApiRequest,
  Primitive,
  RequestDedupStrategy,
  SchemaObject,
  SchemaPath,
  SchemaValue,
  XuiImportSpec,
} from './schema-base-types.js';

export interface FieldCompileSchemaOptions {
  basePath?: SchemaPath;
  parentPath?: SchemaPath;
  schemaUrl?: string;
  signal?: AbortSignal;
  parentScopePolicy?: ScopePolicy;
  symbolTable?: CompileSymbolTable;
  preparedImports?: ReadonlyMap<string, import('./compilation.js').PreparedImportSpec>;
  importLoader?: import('./actions.js').ImportedLibraryLoader;
  resolveImportUrl?: (schemaUrl: string, from: string, options?: Record<string, unknown>) => string;
  diagnostics?: SchemaCompileDiagnosticsOptions;
  validation?: import('./schema-validation-types.js').SchemaCompileValidationOptions;
}

export type ValidationTrigger = 'change' | 'blur' | 'submit';
export type ValidationVisibilityTrigger = 'touched' | 'dirty' | 'visited' | 'submit';
export type ScopePolicy = 'inherit' | 'form';

/**
 * Top-level slot kind vocabulary (7 kinds).
 *
 * Used by top-level renderer `fields` (`SchemaFieldRule[]`). Nested
 * `fieldRules` use the {@link SchemaDefRuleKind} subset-plus-extension
 * ({@link SchemaDefRule}).
 *
 * - `value` merged into `prop` (no separate compile branch existed).
 * - `value-or-region` merged into `region` via `allowSource` (region is
 *   extracted only for schema-input values; `allowSource` keeps the
 *   source-carrier escape at compile time).
 * - `schema`/`schema-array` merged into `schema-def` (nested declaration
 *   extraction channel).
 * - `ignored` renamed `raw`: known key, accepted, NOT deep-compiled — the
 *   declarative raw pass-through channel (distinct from the unknown-key
 *   `unknownPropPolicy` diagnostic axis).
 * - Top-level `action` removed (nested-only alias of `event`).
 * - `literal` is nested-only (`SchemaDefRuleKind`): value preserved verbatim
 *   without expression evaluation.
 */
export type SlotKind =
  | 'prop'
  | 'meta'
  | 'region'
  | 'event'
  | 'reaction'
  | 'schema-def'
  | 'raw';

/**
 * Nested `fieldRules` kind vocabulary: the top-level slots minus `meta`,
 * plus the nested-only `literal` (verbatim preservation) and `action`
 * (event synonym).
 */
export type SchemaDefRuleKind = Exclude<SlotKind, 'meta'> | 'literal' | 'action';

export type FrameWrapMode = boolean | 'label' | 'group' | 'none';

export interface BaseSchema extends SchemaObject {
  type: string;
  id?: string;
  name?: string;
  label?: string;
  title?: string | SchemaInput;
  className?: string;
  frameClassName?: string;
  classAliases?: Record<string, string>;
  when?: boolean | string;
  visible?: boolean | string;
  hidden?: boolean | string;
  disabled?: boolean | string;
  testid?: string;
  frameWrap?: FrameWrapMode;
  validateOn?: ValidationTrigger | ValidationTrigger[];
  showErrorOn?: ValidationVisibilityTrigger | ValidationVisibilityTrigger[];
  onMount?: ActionSchema | ActionSchema[];
  onUnmount?: ActionSchema | ActionSchema[];
  'xui:imports'?: XuiImportSpec[];
}

export type SchemaInput = BaseSchema | BaseSchema[];

/**
 * Named responsive breakpoints (aligned with Tailwind's default scale).
 * Used by style-level responsive props (flex responsiveDirection) and the
 * structural `responsive` variant container.
 */
export type ResponsiveBreakpoint = 'sm' | 'md' | 'lg' | 'xl' | '2xl';

/**
 * A single structural variant of a `responsive` container. `min`/`max` accept
 * a named breakpoint or an arbitrary pixel width; matching is declarative
 * order — the first variant satisfying both bounds wins, otherwise the first
 * variant without bounds (the default tree) is rendered.
 */
export interface ResponsiveVariantSchema extends SchemaObject {
  key?: string;
  min?: ResponsiveBreakpoint | number;
  max?: ResponsiveBreakpoint | number;
  body?: BaseSchema[];
}

/**
 * Structural responsive container: renders exactly one variant subtree per
 * viewport. Variants are matched in declaration order — the first whose
 * `min`/`max` bounds are satisfied wins; when nothing matches, the first
 * variant without bounds (the default tree) is rendered. `min` is inclusive,
 * `max` is exclusive (matching `min-width` / `max-width: <max - 1>px`).
 *
 * Unlike style-level responsive props (flex responsiveDirection), switching
 * variants rebuilds the whole subtree — the pattern Sundial uses for its
 * desktop shell ↔ mobile shell split.
 */
export interface ResponsiveSchema extends BaseSchema {
  type: 'responsive';
  variants: ResponsiveVariantSchema[];
}

export interface FieldRemarkSchema extends SchemaObject {
  icon?: string;
  content: string;
  placement?: 'top' | 'right' | 'bottom' | 'left';
  trigger?: ('click' | 'hover' | 'focus')[];
}

export interface BoundFieldSchemaBase extends BaseSchema {
  name: string;
  readOnly?: boolean | string;
  required?: boolean | string;
  mode?: 'normal' | 'horizontal';
  labelAlign?: 'top' | 'left' | 'right' | 'inherit';
  labelWidth?: string | number;
  hint?: string;
  description?: string;
  remark?: FieldRemarkSchema;
  labelRemark?: FieldRemarkSchema;
  /** className applied to the label element. amis: labelClassName. */
  labelClassName?: string;
  /** className applied to the input control wrapper. amis: inputClassName. */
  inputClassName?: string;
  /** className applied to the description element. amis: descriptionClassName. */
  descriptionClassName?: string;
  /** Value format validation: 'email', 'url', 'integer', etc. */
  format?: 'email' | 'url' | 'integer';
}

/**
 * Top-level renderer `fields` entry. Kind vocabulary: {@link SlotKind}.
 * (The Slot/SchemaDefRule discriminated-union form migration is M1b; the
 * structural members stay as-is in M1a.)
 */
export interface SchemaFieldRule {
  /**
   * Field key. Required in top-level `fields` array form; in nested
   * `fieldRules` record form the record key provides it and `key` may be
   * omitted (when present it must equal the record key).
   */
  key?: string;
  kind: SlotKind;
  /**
   * Value shape constraint. Top-level boolean fields use `'boolean'` for
   * literal normalization; nested `fieldRules` may declare the broader
   * union. Expression strings (`${...}`) are exempt at validation time.
   */
  valueType?: 'boolean' | 'string' | 'number' | 'object' | 'array';
  /**
   * Compiled-key carrier with dual semantics (resolved by context):
   * - top-level `fields`: the region key under which the extracted subtree
   *   is registered (`renderer` reads `props.regions[regionKey]`);
   * - nested `fieldRules`: the compiled key written into the item that
   *   receives the region key string (renderer reads `item.<regionKey>`
   *   e.g. `item.titleRegionKey`).
   */
  regionKey?: string;
  /**
   * Region key suffix for nested `fieldRules` region extraction. Defaults to
   * the field key. May contain dots to produce a dotted region key
   * (e.g. `'quickEditBody'` for field `body`, `'popOver.content'` for
   * field `popOver`).
   */
  regionKeySuffix?: string;
  /**
   * When the nested field value is a plain object (not schema input), the
   * schema subtree lives at `value[sourceKey]`. Extraction removes that
   * leaf and writes the compiled key (per `regionKey` semantics).
   */
  sourceKey?: string;
  /** Field is required (missing value is reported) — nested validation. */
  required?: boolean;
  /** String must be non-empty (combined with `valueType: 'string'`). */
  nonEmpty?: boolean;
  /**
   * Region rule that also accepts plain (non-schema) values — the former
   * `value-or-region` marker (M1a kind merge). Compile dispatch already
   * falls back on non-schema input; tooling (drop-target/container
   * detection, e.g. page-designer `getDropRegionKeys` /
   * `hasStructuralRegion`) uses this to exclude template-slot regions.
   */
  valueFallback?: boolean;
  allowSource?: boolean;
  sourceStateKey?: string;
  /**
   * Declared parameter names for parameterized regions.
   * Only valid when kind is 'region'.
   * Names must not start with '$' (reserved for slot-frame metadata).
   * At runtime, these bindings are published under the reserved $slot frame
   * rather than flattened into top-level scope names.
   */
  params?: readonly string[];
  /**
   * When true, the child scope created for this parameterized region is
   * isolated from parent lexical scope.
   * Defaults to false (inherits parent scope).
   */
  isolate?: boolean;
  /**
   * When true, the field is compiled into `TemplateNode.structuralFields`
   * instead of `propsProgram`. The renderer is responsible for evaluating
   * the compiled value in a custom scope (e.g. per loop item) using
   * `helpers.evaluateCompiled()`. Only valid when kind is 'prop'.
   * When combined with `params`, the compiler includes those symbols in
   * the compilation context so expressions can reference them.
   */
  lazyEval?: boolean;
  /**
   * Custom field-level compilation hook for props that need renderer-owned
   * compilation semantics, such as props that contain nested template schemas.
   */
  compile?: FieldCompileFn;
  /**
   * Inline value-shape + tooling contract (RM-3, plan 605): the single-entry
   * alternative to declaring the same prop a second time in the renderer's
   * `propContracts`. Only meaningful for `kind: 'prop'` entries. Read through
   * `resolveRendererPropContracts`; never materialized into `TemplateNode`.
   * `kind: 'event'` entries (RM-5, plan 607) carry the event-form carrier
   * `RendererEventFieldContract` (displayName/description/payload, no shape),
   * read through `resolveRendererEventContracts`.
   */
  contract?:
    | import('./renderer-definition-types.js').RendererFieldContract
    | import('./renderer-definition-types.js').RendererEventFieldContract;
}

/**
 * Nested `fieldRules` entry: same structural members as {@link SchemaFieldRule}
 * with the nested-only kind vocabulary {@link SchemaDefRuleKind} (`literal`
 * verbatim preservation, `action` event synonym; no `meta`).
 */
export type SchemaDefRule = Omit<SchemaFieldRule, 'kind'> & { kind: SchemaDefRuleKind };

/**
 * Tooling metadata carried by a slot alongside its shape (M1a spike snapshot
 * of the current inline `contract` minus `shape`; the full contract/authoring
 * convergence is M1b).
 */
export interface SlotAuthoring {
  displayName?: string;
  description?: string;
  editorType?: string;
  defaultValue?: unknown;
  required?: boolean;
}

/**
 * Top-level slot declaration — the roadmap §2.2 target form (M1a Phase 5
 * spike). Seven discriminated kinds; `value-or-region` is absorbed by
 * `region.allowSource` and `ignored` renamed `raw` (roadmap §2.2 r4).
 *
 * Compiler consumption of this form (fields → slots migration) is M1b; this
 * type is the spike's Record-completeness probe surface and M1b's target.
 */
export type Slot =
  | {
      key: string;
      kind: 'prop';
      shape: ValueShape;
      lazyEval?: boolean;
      compile?: FieldCompileFn;
      authoring?: SlotAuthoring;
      /**
       * Spike discoveries (M1a Phase 5): the roadmap §2.2 sketch omitted the
       * lazy-eval region params and the source-prop channel members that real
       * declarations carry — `loop.itemData`/`recurse.itemData` declare
       * `lazyEval` + `params`; `text.text`/`command-palette.source` declare
       * `allowSource` + `sourceStateKey`. Without these the merged Slot form
       * cannot express the current compiler inputs.
       */
      params?: readonly string[];
      allowSource?: boolean;
      sourceStateKey?: string;
    }
  | { key: string; kind: 'meta' }
  | {
      key: string;
      kind: 'region';
      regionKey?: string;
      regionKeySuffix?: string;
      params?: readonly string[];
      isolate?: boolean;
      /** Former `value-or-region` marker: the slot also accepts plain (non-schema) values. */
      valueFallback?: boolean;
      allowSource?: boolean;
      sourceStateKey?: string;
    }
  | { key: string; kind: 'event'; payload?: ValueShape; authoring?: SlotAuthoring }
  | { key: string; kind: 'reaction' }
  | {
      key: string;
      kind: 'schema-def';
      shape: ValueShape;
      sourceKey?: string;
      regionKey?: string;
      regionKeySuffix?: string;
    }
  | { key: string; kind: 'raw' };

/**
 * Named (non-index-signature) keys of T. `SchemaObject` declares
 * `[key: string]: SchemaValue`, so plain `keyof` on schema interfaces yields
 * `string | number` and every `Exclude` against it collapses — the roadmap
 * §2.5 `SlotKey` formula (validated by the M1a Phase 5 spike) only bites when
 * both sides strip the index signature first.
 */
type NamedSchemaKeys<T> = {
  [K in keyof T as string extends K ? never : number extends K ? never : K]: unknown;
};

/**
 * Slot keys of a renderer schema: every named schema key that is not generic
 * (`BaseSchema`), not a meta key, and not the discriminator itself. The
 * `Record<SlotKey<S>, Slot>` completeness check (roadmap §2.5) holds only
 * when every schema key is explicitly slotted.
 */
export type SlotKey<S extends BaseSchema> = Exclude<
  keyof NamedSchemaKeys<BaseSchema & S>,
  keyof NamedSchemaKeys<BaseSchema> | MetaKey | 'type'
>;

export interface FieldCompileContext {
  expressionCompiler: ExpressionCompiler;
  symbolTable: CompileSymbolTable;
  sourcePath: string;
  compileValue: <T = unknown>(
    input: T,
    sourcePath?: string,
    options?: Omit<ExpressionCompileOptions, 'sourcePath'>,
  ) => CompiledRuntimeValue<T>;
  compileActions: (
    input: ActionSchema | ActionSchema[],
    sourcePath?: string,
    options?: Omit<ExpressionCompileOptions, 'sourcePath'>,
  ) => CompiledActionProgram;
  compileSchema: (input: SchemaInput, options?: FieldCompileSchemaOptions) => unknown;
}

export type FieldCompileFn = (value: unknown, context: FieldCompileContext) => unknown;


export interface BaseDataSourceSchema extends BaseSchema {
  type: 'data-source';
  name?: string;
  mergeToScope?: boolean;
  resultMapping?: Record<string, SchemaValue>;
  statusPath?: string;
  dependsOn?: string[];
  initialData?: SchemaValue;
  mergeStrategy?: 'replace' | 'append' | 'prepend' | 'merge' | 'upsert';
  mergeKey?: string;
  /**
   * Raw boolean expression (no `${}` wrapper). Evaluated in the source owner scope
   * at refresh time; when falsy (or when evaluation throws, following Flux `when`
   * semantics) the refresh is skipped and no request is sent.
   */
  sendOn?: string;
}

export interface SourceActionSchema extends ActionShapeFields {
  action?: string;
  formula?: SchemaValue;
}

export interface SourceSchema extends SourceActionSchema {
  type: 'source';
}

export interface FormulaDataSourceSchema extends BaseDataSourceSchema, ActionShapeFields {
  formula: SchemaValue;
  action?: never;
  api?: never;
}

export interface ActionDataSourceSchema extends BaseDataSourceSchema, SourceActionSchema {
  action: string;
  args?: Record<string, SchemaValue>;
  interval?: number;
  stopWhen?: string;
  silent?: boolean;
  /**
   * Whether to automatically fetch on mount/start. Defaults to `true`.
   * When `false`, the source is still registered but the first refresh is skipped;
   * `refresh()` / `component:refresh` can still trigger a fetch manually.
   * A `${...}` expression string is compiled to a dynamic boolean gate.
   */
  initFetch?: boolean | string;
  /**
   * Dispatched after a successful fetch completes. Payload available to the action:
   * `{ data, dataUpdatedAt }`.
   */
  onSuccess?: ActionSchema | ActionSchema[];
  /**
   * Dispatched after a fetch fails. Payload available to the action:
   * `{ error, failureCount }`.
   */
  onError?: ActionSchema | ActionSchema[];
}

export type DataSourceSchema = FormulaDataSourceSchema | ActionDataSourceSchema;

export interface ReactionSchema extends BaseSchema {
  type: 'reaction';
  watch: SchemaValue;
  dependsOn?: string[];
  when?: string;
  immediate?: boolean;
  debounce?: number;
  once?: boolean;
  actions: ActionSchema;
}

/**
 * Schema shape for a `kind: 'reaction'` field (e.g. CRUD `loadAction`).
 *
 * Distinct from `ReactionSchema`: `ReactionSchema` is the standalone
 * `<reaction>` renderer schema; `ReactiveActionSchema` is a field-level action
 * that combines imperative dispatch (renderer controls timing) with reactive
 * triggering (re-fires when `dependsOn` roots change).
 *
 * - `dependsOn`: REQUIRED. Root-level scope paths that should trigger a re-fire.
 *   Per `docs/architecture/dependency-tracking.md` §3.3 authors declare roots
 *   (`user`, not `user.name`); deep paths are folded to the root at runtime
 *   and emit a compile-time warning.
 * - `ignoreWritesTo`: OPTIONAL. Root-level paths whose writes this reaction
 *   should not re-trigger itself on (e.g. server-pagination corrections).
 *
 * v1 does not support `immediate` / `debounce` / `once` / `control` on this
 * schema; the renderer owns initial-fire gating via `ReactionHandle.ready()`.
 *
 * @see docs/plans/2026-07-07-loadAction-reaction-kind-plan.md
 */
export interface ReactiveActionSchema extends ActionSchema {
  dependsOn: string[];
  ignoreWritesTo?: string[];
}

export interface DynamicRendererSchema extends BaseSchema {
  type: 'dynamic-renderer';
  loadAction: ActionSchema;
  body?: SchemaInput;
  /**
   * Whether to automatically trigger `loadAction` on mount. Defaults to `true`
   * (backward compatible). When `false`, the renderer skips the auto-load on
   * mount and stays in the `body` region (or empty) state until
   * `component:refresh` is invoked.
   */
  autoLoad?: boolean;
}
