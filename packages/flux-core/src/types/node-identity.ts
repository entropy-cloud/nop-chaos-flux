import type {
  CompiledRuntimeValue,
  RuntimeValueState,
  CompiledDataSource,
  CompiledReaction,
  CompiledReactionPlan,
} from './compilation.js';
import type {
  CompiledRendererContract,
  TemplateCompiledActionProgram,
} from './compiled-renderer-contract.js';
import type { ResolvedNodeMeta, ResolvedNodeProps } from './resolved-node-types.js';
import type { BaseSchema, SchemaPath } from './schema.js';
import type { ScopeDependencySet, ScopeRef } from './scope.js';

type WrapProvidersFn = (
  wrapProvider: (kind: string, value: unknown, children: unknown) => unknown,
  values: Record<string, unknown>,
  children: unknown,
) => unknown;

declare const snapshotIdBrand: unique symbol;

/**
 * Identity of one `compile()` invocation (M2 plan 2026-11-26-mmr-m2, roadmap
 * §2.6). Stamped onto every `TemplateNode` of the produced tree; the render
 * layer resolves the node's component through the snapshot-scoped registry
 * recorded under this id, so two runtimes compiling the same type never
 * cross-resolve. Generated and recorded by the compiler (flux-compiler
 * `compile()` single point); the index itself lives in `snapshot-index.ts`.
 */
export type SnapshotId = number & { readonly [snapshotIdBrand]: 'SnapshotId' };

/**
 * Compiler-computed static analysis results.
 * Computed bottom-up during schema compilation (post-order traversal).
 *
 * @see docs/plans/131-static-analysis-optimization-plan.md
 */
export interface StaticAnalysisResult {
  /**
   * This node and all descendants are fully static.
   * True only when ALL conditions are met:
   * - Renderer declares staticCapable: true
   * - Props have no expressions (propsProgram.isStatic)
   * - No name binding in schema
   * - No event handlers (eventPlans is empty)
   * - No scope creation (scopePlan doesn't create scope)
   * - All children are static (recursive, computed bottom-up)
   */
  isStaticContent: boolean;

  /**
   * Extracted dependency paths from expressions.
   * Empty array if node is fully static.
   * Used for fine-grained reactivity tracking.
   */
  dependencies: readonly string[];
}

export type TemplateNodeId = number;
export type RepeatedTemplateId = string;
export type RuntimeId = string;
export type InstanceKey = string;

export interface InstanceFrame {
  repeatedTemplateId: RepeatedTemplateId;
  instanceKey: InstanceKey;
}

export interface TemplateRegion {
  key: string;
  path: SchemaPath;
  node: TemplateNode | readonly TemplateNode[] | null;
  /**
   * Declared parameter names for parameterized regions (see SlotRule.params).
   * When present, region instantiation publishes a reserved $slot frame containing
   * the provided bindings rather than flattening them into ordinary top-level scope names.
   */
  params?: readonly string[];
  /**
   * When true, the child scope created for this parameterized region is
   * isolated from parent lexical scope.
   */
  isolate?: boolean;
  /**
   * When true, the region also publishes each param as an ordinary top-level
   * scope variable at runtime (loop/list-style ambient channel), so bare-name
   * access is legal and compile-time analysis suppresses the bare-access
   * `unknown-slot-param` warning. Defaults to false (`$slot` frame only).
   */
  paramsAmbient?: boolean;
}

export type ScopePlan =
  | { kind: 'inherit' }
  | { kind: 'child'; bindings?: Readonly<Record<string, CompiledRuntimeValue<unknown>>> }
  | { kind: 'form' }
  | { kind: 'dialog' }
  | {
      kind: 'repeated-item';
      item?: string;
      index?: string;
      key?: string;
      record?: string;
    };

export type ValidationPlan = import('./validation.js').CompiledFormValidationModel;
export type RuntimeProgramState<T = unknown> = RuntimeValueState<T>;

export interface NodeRuntimeState {
  meta: Record<string, RuntimeValueState<unknown>>;
  props?: RuntimeValueState<Record<string, unknown>>;
  metaDependencies?: ScopeDependencySet;
  propsDependencies?: ScopeDependencySet;
  resolvedMeta?: ResolvedNodeMeta;
  resolvedProps?: Readonly<Record<string, unknown>>;
  _staticPropsResult?: ResolvedNodeProps;
  _lastPropsResult?: ResolvedNodeProps;
  /** Cached reference-stable result for the unpublished-scope pending path (see resolveNodeProps). */
  _pendingPropsResult?: ResolvedNodeProps;
}

export type NodeMetaProgram = {
  id?: CompiledRuntimeValue<string | undefined>;
  className?: CompiledRuntimeValue<string | undefined>;
  frameClassName?: CompiledRuntimeValue<string | undefined>;
  when?: CompiledRuntimeValue<boolean | unknown>;
  visible?: CompiledRuntimeValue<boolean | unknown>;
  hidden?: CompiledRuntimeValue<boolean | unknown>;
  disabled?: CompiledRuntimeValue<boolean | undefined>;
  testid?: CompiledRuntimeValue<string | undefined>;
  frameWrap?: CompiledRuntimeValue<boolean | 'label' | 'group' | 'none' | undefined>;
  /** contextMenu meta capability: static authoring config (items), v1 without expression evaluation. */
  contextMenu?: CompiledRuntimeValue<unknown>;
};

export interface TemplateProviderPlan {
  actionScope: boolean;
  componentRegistry: boolean;
  classAliases: boolean;
}

export interface TemplateImportsPlan {
  imports: readonly import('./schema.js').XuiImportSpec[];
  resolvedImports: readonly import('./schema.js').XuiImportSpec[];
  preparedImports: readonly import('./compilation.js').PreparedImportSpec[];
  staticMeta?: Readonly<Record<string, import('./compilation.js').ImportedLibraryStaticMeta>>;
}

export interface TemplateClassAliasesPlan {
  aliases: Readonly<Record<string, string>>;
}

export interface TemplateNode<S extends BaseSchema = BaseSchema> {
  /**
   * CompiledNode discriminant (M2 plan 2026-11-26-mmr-m2, roadmap §2.6):
   * every compiled node is a `render` node; fragment containers, compile
   * failures and empty inputs are the sibling kinds of {@link CompiledNode}.
   */
  readonly kind: 'render';
  readonly templateNodeId: TemplateNodeId;
  readonly id: string;
  readonly type: S['type'];
  readonly schema: S;
  readonly templatePath: SchemaPath;
  readonly schemaUrl?: string;
  readonly schemaRevision?: string;
  /**
   * Compile-invocation identity (M2 Phase 2, roadmap §2.6). Present on every
   * node produced through `SchemaCompiler.compile()`; absent only on
   * snapshot-less trees (hand-assembled nodes, `compileNode` output) which
   * resolve components through the bootstrap WeakMap instead of the
   * authoritative per-snapshot registry.
   */
  readonly snapshotId?: SnapshotId;
  readonly rendererType: string;
  readonly component: CompiledRendererContract;
  readonly propsProgram: CompiledRuntimeValue<Record<string, unknown>>;
  readonly metaProgram: NodeMetaProgram;
  readonly structuralWhen?: CompiledRuntimeValue<boolean | unknown>;
  readonly structuralFields?: Readonly<Record<string, CompiledRuntimeValue<unknown>>>;
  readonly eventPlans: Readonly<Record<string, TemplateCompiledActionProgram>>;
  /**
   * Compiled plans for `kind: 'reaction'` fields (e.g. CRUD `loadAction`).
   * Parallel to `eventPlans`; each entry pairs a compiled action program with
   * its declared root-level dependencies. Optional because most renderers have
   * no reaction fields.
   *
   * @see docs/plans/2026-07-07-loadAction-reaction-kind-plan.md
   */
  readonly reactionPlans?: Readonly<Record<string, CompiledReactionPlan>>;
  readonly lifecycleActions?: Readonly<{
    onMount?: TemplateCompiledActionProgram;
    onUnmount?: TemplateCompiledActionProgram;
  }>;
  readonly regions: Readonly<Record<string, TemplateRegion>>;
  readonly providerPlan?: TemplateProviderPlan;
  readonly providerWrap?: WrapProvidersFn;
  readonly classAliasesPlan?: TemplateClassAliasesPlan;
  readonly importsPlan?: TemplateImportsPlan;
  readonly scopePlan: ScopePlan;
  readonly validationPlan?: ValidationPlan;
  readonly validationOwnerPlan?: import('./validation.js').ValidationOwnerPlan;
  readonly sourcePropKeys: readonly string[];
  readonly sourceStatePropKeys: Readonly<Record<string, string>>;
  /**
   * Compiler-computed static analysis results.
   * Used by framework adapters for optimization decisions.
   * Computed bottom-up during schema compilation (children first, then parents).
   *
   * @see docs/plans/131-static-analysis-optimization-plan.md
   */
  readonly staticAnalysis?: StaticAnalysisResult;

  /**
   * Compiled data sources - all expressions pre-compiled.
   * Replaces runtime access to raw schema.sources.
   *
   * @see docs/plans/132-runtime-schema-dependency-elimination-plan.md
   */
  readonly compiledSources?: readonly CompiledDataSource[];

  /**
   * Compiled reactions - all expressions pre-compiled.
   * Replaces runtime access to raw schema.reactions.
   *
   * @see docs/plans/132-runtime-schema-dependency-elimination-plan.md
   */
  readonly compiledReactions?: readonly CompiledReaction[];
  readonly namedActionPlans?: Readonly<Record<string, TemplateCompiledActionProgram>>;
}

/**
 * Compiled product (M2 plan 2026-11-26-mmr-m2, roadmap §2.6): the four-kind
 * discriminated union replacing the shape-ambiguous `CompiledTemplate`.
 * `render` is the plain compiled node (TemplateNode members reused at the
 * type level — no field duplication); `nodes` is the Fragment container with
 * no own id; `error` / `empty` kinds are produced from M2 Phase 3's error
 * domain split (declared here from Phase 1 so the union is closed).
 */
export type CompiledNode =
  | TemplateNode
  | { readonly kind: 'nodes'; readonly children: readonly CompiledNode[] }
  | {
      readonly kind: 'error';
      readonly path: SchemaPath;
      readonly diagnostics: readonly import('./schema-diagnostics-types.js').SchemaDiagnostic[];
      readonly fallback?: CompiledNode;
    }
  | { readonly kind: 'empty'; readonly reason: 'no-input' | 'authored' | 'pruned' };

/**
 * Compile result: single compiled node, a fragment container, or `null`
 * (nothing to render). `arity` is independent node metadata — an array root
 * compiles to a `nodes` container AND `arity: 'many'` (roadmap §2.6).
 */
export interface CompiledSchema {
  readonly node: CompiledNode | null;
  readonly arity: 'single' | 'many';
  readonly schemaUrl?: string;
  readonly schemaRevision?: string;
  /**
   * Snapshot this tree was compiled under (P1-MA1.1-001). Consumers release
   * the per-snapshot registry entry via `releaseSnapshotRegistry` when the
   * compiled tree leaves use (schema-renderer effect cleanup).
   */
  readonly snapshotId?: SnapshotId;
}

export interface NodeState {
  metaState: Record<string, RuntimeProgramState<unknown>>;
  propsState?: RuntimeProgramState<Record<string, unknown>>;
  metaDependencies?: ScopeDependencySet;
  propsDependencies?: ScopeDependencySet;
  resolvedMeta?: unknown;
  resolvedProps?: unknown;
  mounted: boolean;
}

export interface NodeInstance<S extends BaseSchema = BaseSchema> {
  cid?: number;
  instancePath?: readonly InstanceFrame[];
  templateNode: TemplateNode<S>;
  scope: ScopeRef;
  state: NodeState;
}

export interface ResolutionContext {
  runtimeId: RuntimeId;
  instancePath?: readonly InstanceFrame[];
}

export interface ScopeSnapshot {
  id?: string;
  path?: string;
  label?: string;
  data: Record<string, unknown>;
}

export interface NodeInspectPayload {
  cid: number;
  instancePath?: readonly InstanceFrame[];
  state?: NodeState;
  scopeChain?: readonly ScopeSnapshot[];
  resolvedMeta?: unknown;
  resolvedProps?: unknown;
}

export type InspectResult =
  | { kind: 'resolved'; payload: NodeInspectPayload }
  | { kind: 'notMaterialized'; cid?: number; instancePath?: readonly InstanceFrame[] }
  | { kind: 'notFound' };

export interface NodeRefRegistry {
  resolveCid(cid: number): NodeInstance | undefined;
  inspectCid(cid: number): InspectResult;
}
