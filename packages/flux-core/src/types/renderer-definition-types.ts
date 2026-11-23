import type { Capability, RendererHostContract } from '../schema-diagnostics/index.js';
import type { ValueShape } from '../value-shape.js';
import type { BaseSchema, SchemaFieldRule, ScopePolicy } from './schema.js';
import type { SymbolInfo } from './compilation.js';
import type {
  RendererAuthoringTransformContextLike,
  RendererSchemaValidationContextLike,
} from './schema-diagnostics-types.js';
import type {
  ChildValidationMode,
  ValidationOwnerBoundaryKind,
  ValidationRule,
} from './validation.js';

export type RendererClass =
  | 'instance-renderer'
  | 'flux-owner-renderer'
  | 'domain-host-renderer';

export interface RendererPropContract {
  shape: ValueShape;
  displayName: string;
  description?: string;
  editorType?: string;
  defaultValue?: unknown;
  required?: boolean;
}

/**
 * Field-entry contract carrier (RM-3, plan 605): a `fields` entry may carry
 * its value shape + tooling metadata inline via `contract`, so a prop no
 * longer needs a second declaration in `propContracts`. `shape` is required,
 * matching `RendererPropContract`. `required` carries the same dual
 * semantics as `propContracts.required`: a compile-time missing-property
 * diagnostic plus the tooling surface (distinct from `SchemaFieldRule.required`,
 * which is nested-validation semantics). `payload` is reserved for the RM-5
 * event-contract convergence (`resolveRendererEventContracts` consumes
 * `payload` since RM-5/plan 607). The contract never
 * materializes into `TemplateNode` — it is read through
 * `resolveRendererPropContracts` at authoring/validation time.
 */
export interface RendererFieldContract {
  shape: ValueShape;
  displayName?: string;
  description?: string;
  editorType?: string;
  defaultValue?: unknown;
  required?: boolean;
  payload?: ValueShape;
}

/**
 * Event-entry contract carrier (RM-5, plan 607): a `fields` entry with
 * `kind: 'event'` may carry its authoring metadata inline via `contract` —
 * the single-source replacement for the removed
 * `RendererDefinition.fields` entry record. Read through
 * `resolveRendererEventContracts`; never materialized into `TemplateNode`.
 * Unlike `RendererFieldContract` (prop entries) it carries no `shape` member:
 * the payload shape lives in `payload`.
 */
export interface RendererEventFieldContract {
  displayName?: string;
  description?: string;
  payload?: ValueShape;
}

export interface RendererEventContract {
  displayName: string;
  description?: string;
  payload?: ValueShape;
}

export interface RendererCapabilityContract extends Capability {
  displayName: string;
}

export interface RendererValidationDefaults {
  defaultChildContractMode?: ChildValidationMode;
  collectDescendantValidation?: boolean;
}

export interface RendererCompilationDefinition {
  artifacts?: readonly ('data-source' | 'reaction')[];
}

export interface ValidationCollectContext<S extends BaseSchema = BaseSchema> {
  schema: S;
  renderer: RendererDefinition<S>;
  path: string;
  fieldPathPrefix?: string;
}

export interface ValidationContributor<S extends BaseSchema = BaseSchema> {
  kind: 'field' | 'container' | 'none';
  valueKind?: 'scalar' | 'array' | 'object';
  ownerResolution?: ValidationOwnerBoundaryKind;
  childContractMode?: ChildValidationMode;
  getFieldPath?(schema: S, ctx: ValidationCollectContext<S>): string | undefined;
  collectRules?(schema: S, ctx: ValidationCollectContext<S>): ValidationRule[];
  getChildFieldPathPrefix?(schema: S, ctx: ValidationCollectContext<S>): string | false | undefined;
}

/**
 * JSON-semantic renderer declaration. Lives in core and knows nothing about
 * React: it names the schema slots, field rules and contracts a renderer
 * accepts. The component lives in its `RendererBinding` counterpart
 * (`@nop-chaos/flux-react`) — exactly one layer knows React.
 *
 * M1a (plan 2026-11-22-mmr-m1a-metamodel-core-plan) merged the former
 * `RendererDefinitionShape` / `RendererDefinition` pair into this single
 * declaration type.
 */
export interface RendererDefinition<S extends BaseSchema = BaseSchema> {
  type: S['type'];
  displayName?: string;
  icon?: string;
  category?: string;
  defaultSchema?: Partial<S>;
  rendererClass?: RendererClass;
  rendererTraits?: readonly string[];
  componentCapabilityContracts?: readonly RendererCapabilityContract[];
  injectedLocals?: Readonly<Record<string, Omit<SymbolInfo, 'name'> & { shape?: ValueShape }>>;
  sourcePackage?: string;
  fields?: readonly SchemaFieldRule[];
  /**
   * Whether the renderer's prop model is a closed set (M1a, roadmap §3 M1):
   * unknown bare properties emit `unknown-property` diagnostics (gated by
   * strictMode / unknownBarePropertyPolicy / data- prefix). Replaces the
   * derived `hasClosedPropModel`; declarations must state it explicitly.
   */
  unknownPropPolicy?: 'open' | 'closed';
  /**
   * Slot-declaration form (roadmap §2.2) — M1b's migration target. M1a keeps
   * `fields` as the compiler-consumed carrier; this placeholder exists so the
   * Phase 5 spike's Record-completeness probe types attach to definitions.
   */
  slots?: Readonly<Record<string, import('./schema.js').Slot>>;
  authoringTransform?: (context: RendererAuthoringTransformContextLike<S>) => S;
  schemaValidator?: (context: RendererSchemaValidationContextLike<S>) => void;
  scopePolicy?: ScopePolicy;
  actionScopePolicy?: 'inherit' | 'new';
  componentRegistryPolicy?: 'inherit' | 'new';
  validation?: ValidationContributor<S>;
  validationDefaults?: RendererValidationDefaults;
  compilation?: RendererCompilationDefinition;
  wrap?: boolean;
  frameRootTag?: 'div' | 'label';
  /**
   * Default `frameWrap` for this renderer type when the schema does not
   * declare one. Group-choice renderers (radio-group / checkbox-group) declare
   * `'group'` so their multi-option control area is wrapped in fieldset/legend
   * instead of a `<label>` — a label wrapper forwards gap-area clicks to the
   * first option control and silently selects it (plan 460 B3).
   */
  frameWrap?: 'label' | 'group' | 'none';
  staticCapable?: boolean;
  hostContract?: RendererHostContract;
}