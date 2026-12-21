import type { Capability, RendererHostContract } from '../schema-diagnostics/index.js';
import type { ValueShape } from '../value-shape.js';
import type { BaseSchema, NamedSchemaKeys, ScopePolicy, Slot } from './schema.js';

/**
 * Generic (BaseSchema-face) schema keys: named keys every renderer accepts,
 * excluding the discriminator. Slot declarations on these keys live in
 * `genericSlots` (the `SlotKey<S>` formula excludes them from `slots`).
 */
export type GenericSchemaKey = Exclude<keyof NamedSchemaKeys<BaseSchema>, 'type'>;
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

export type RendererClass = 'instance-renderer' | 'flux-owner-renderer' | 'domain-host-renderer';

/**
 * Component-capability entry (M1b Phase 3 五件套收敛): the former
 * the former five-type contract vocabulary reduced to a single alias — a `Capability`
 * carrying its tooling `displayName`. One type serves the declaration
 * channel (`componentCapabilityContracts`), the authoring view
 * (`ResolvedAuthoringContract.componentCapabilityContracts`), and the
 * action-selector validation face.
 */
export type CapabilityContract = Capability & { displayName: string };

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
 * Renderer value semantics (author-visible field value shape), separate from
 * the structural `ValueShape` prop IR and the validation-level
 * `ValidationContributor.valueKind` classification.
 */
export type ValueSemanticKind = 'scalar' | 'array' | 'range' | 'file';
export type ValueCardinality = 'single' | 'multiple' | 'single-or-multiple' | 'range';
export type ValueModeField = 'multiple' | 'valueMode';
export type ValueBoundaryShape = 'scalar' | 'object' | 'array' | 'delimited-string';
export type ValueEmptyValue =
  | { kind: 'undefined' }
  | { kind: 'empty-array' }
  | { kind: 'empty-string' }
  | { kind: 'null' };
export interface ValueEmptyContext {
  multiple?: boolean;
  valueMode?: string;
}
export interface ValueEmptyRule {
  when?: ValueEmptyContext;
  value: ValueEmptyValue;
}
export type ValueNormalizeKind = 'range-swap' | 'upload-value-mode';
export interface ValueContractNormalization {
  kind: ValueNormalizeKind;
  uses?: readonly string[];
}
export interface ValueContract {
  valueKind: ValueSemanticKind | readonly ValueSemanticKind[];
  emptyValue: readonly ValueEmptyRule[];
  cardinality: ValueCardinality;
  modeFields?: readonly ValueModeField[];
  boundaryShape: ValueBoundaryShape | readonly ValueBoundaryShape[];
  normalize?: ValueContractNormalization;
  valueAdaptation?: {
    transformInAction?: boolean;
    transformOutAction?: boolean;
  };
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
  componentCapabilityContracts?: readonly CapabilityContract[];
  injectedLocals?: Readonly<Record<string, Omit<SymbolInfo, 'name'> & { shape?: ValueShape }>>;
  sourcePackage?: string;
  /**
   * Whether the renderer's prop model is a closed set (M1a, roadmap §3 M1):
   * unknown bare properties emit `unknown-property` diagnostics (gated by
   * strictMode / unknownBarePropertyPolicy / data- prefix). Replaces the
   * derived `hasClosedPropModel`; declarations must state it explicitly.
   */
  unknownPropPolicy?: 'open' | 'closed';
  /**
   * Slot declarations (roadmap §2.2, M1b): the single explicit-declaration
   * carrier — the former `fields` array is deleted (M1b Phase 3). Consumed
   * through `resolveDefinitionSlots` / `findExplicitFieldRule`
   * (slots → genericSlots → classification ladder).
   */
  slots?: Readonly<Record<string, Slot>>;
  /**
   * Generic-schema-key slot overrides (M1b Goals): slots declared on keys the
   * `SlotKey<S>` formula excludes (BaseSchema named keys such as `title` /
   * `label` / `disabled` — flow-designer `title` overrides to a region,
   * button `disabled` overrides to a meta carrier with its prop contract
   * uploaded). Consumed by the explicit-declaration lookup AFTER `slots` and
   * BEFORE the classification ladder, reproducing the legacy explicit-fields
   * find-first override semantics. Keys are type-disjoint from `slots`.
   */
  genericSlots?: Readonly<Partial<Record<GenericSchemaKey, Slot>>>;
  authoringTransform?: (context: RendererAuthoringTransformContextLike<S>) => S;
  schemaValidator?: (context: RendererSchemaValidationContextLike<S>) => void;
  scopePolicy?: ScopePolicy;
  actionScopePolicy?: 'inherit' | 'new';
  componentRegistryPolicy?: 'inherit' | 'new';
  validation?: ValidationContributor<S>;
  /**
   * Declarative value-semantics metadata. Orthogonal to the structural
   * `ValueShape` prop IR and the validation-level
   * `ValidationContributor.valueKind` classification.
   */
  valueContract?: ValueContract;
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
