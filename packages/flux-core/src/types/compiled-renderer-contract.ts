import type { CompiledActionProgram } from './actions.js';
import type { BaseSchema } from './schema.js';
import type {
  RendererDefinition,
  ValidationContributor,
} from './renderer-definition-types.js';

/**
 * Runtime subset of `RendererDefinition` materialized onto every compiled
 * template node. Derived from the definition (RM-1 plan 603): the
 * non-generic channels are `Pick`ed (renaming or removing a definition key
 * breaks here at compile time) and `validation` references `ValidationContributor`
 * by name, so new members of shared channel types flow through without a
 * hand-copy to miss. `definition` is the identity reference back to the
 * registered declaration — the React-side component is resolved from it via
 * the install channel (`resolveRendererComponent`, M1a Phase 2), never
 * embedded as a callable here.
 *
 * Variance constraint (RM-1 execution finding): `S` must appear only in the
 * covariant `type` slot. Generic-schema slots (`validation?: ValidationContributor<S>`)
 * or `Pick`ing S-generic members make cross-instantiation comparisons
 * (`CompiledRendererContract<PageSchema>` → `CompiledRendererContract<BaseSchema>`
 * under `TemplateNode`) resolve through the same-generic-interface shortcut,
 * which measures `S` as invariant and breaks every concrete-schema renderer's
 * `definition` assignment. The non-generic `ValidationContributor` reference
 * keeps the runtime objects identical (the compiler copies `definition.validation`
 * wholesale) while keeping the type-level chain covariant. For the same reason
 * the `definition` member is stored in its `BaseSchema`-erased form: a
 * concrete-schema `RendererDefinition<S>` is assignable to it, but a generic
 * member would measure `S` as invariant across instantiations.
 */
export type CompiledRendererContract<S extends BaseSchema = BaseSchema> = {
  type: S['type'];
  validation?: ValidationContributor;
} & Pick<
  RendererDefinition<S>,
  | 'scopePolicy'
  | 'actionScopePolicy'
  | 'componentRegistryPolicy'
  | 'fields'
  | 'validationDefaults'
  | 'compilation'
  | 'wrap'
  | 'frameRootTag'
  | 'frameWrap'
  | 'staticCapable'
> & {
  definition: RendererDefinition;
};

export function toCompiledRendererContract(
  definition: RendererDefinition,
): CompiledRendererContract {
  const contract = {
    type: definition.type,
    scopePolicy: definition.scopePolicy,
    actionScopePolicy: definition.actionScopePolicy,
    componentRegistryPolicy: definition.componentRegistryPolicy,
    fields: definition.fields,
    validation: definition.validation,
    validationDefaults: definition.validationDefaults,
    compilation: definition.compilation,
    wrap: definition.wrap,
    frameRootTag: definition.frameRootTag,
    frameWrap: definition.frameWrap,
    staticCapable: definition.staticCapable,
  };
  // `definition` is an identity reference, not copied payload: defined
  // non-enumerably so serialized compiled snapshots (JSON.stringify /
  // structuredClone) do not duplicate the whole declaration per node — the
  // §5.3 snapshot-size ratchet (plan 619) and M2's per-snapshot definition
  // maps (roadmap §2.6) both require the node face to stay lean. In-memory
  // readers (install-channel component resolution) access it directly.
  Object.defineProperty(contract, 'definition', {
    value: definition,
    enumerable: false,
    writable: false,
    configurable: false,
  });
  return contract as CompiledRendererContract;
}

export type TemplateCompiledActionProgram = CompiledActionProgram;
