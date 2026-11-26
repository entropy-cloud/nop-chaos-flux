import type { CompiledActionProgram } from './actions.js';
import type { RendererDefinition, ValidationContributor } from './renderer-definition-types.js';

/**
 * Runtime subset of `RendererDefinition` materialized onto every compiled
 * template node. Derived from the definition (RM-1 plan 603). M1b Phase 3
 * 瘦身: the zero-reader `Pick` copies are deleted (fields, validationDefaults,
 * compilation, scopePolicy, staticCapable, type, wrap, frameRootTag,
 * frameWrap — all read through `component.definition.X` at runtime); the
 * kept face is `validation` plus the two policy members and the `definition`
 * identity reference — the React-side component is resolved from it via the
 * install channel (`resolveRendererComponent`, M1a Phase 2), never embedded
 * as a callable here.
 *
 * The former generic `<S extends BaseSchema>` parameter existed only to make
 * the deleted covariant `type: S['type']` copy check out; with the copies
 * gone the face is non-generic and the `definition` member stores its
 * `BaseSchema`-erased form (a concrete-schema `RendererDefinition<S>` is
 * assignable to it).
 */
export interface CompiledRendererContract {
  validation?: ValidationContributor;
  actionScopePolicy?: 'inherit' | 'new';
  componentRegistryPolicy?: 'inherit' | 'new';
  definition: RendererDefinition;
}

export function toCompiledRendererContract(
  definition: RendererDefinition,
): CompiledRendererContract {
  const contract = {
    actionScopePolicy: definition.actionScopePolicy,
    componentRegistryPolicy: definition.componentRegistryPolicy,
    validation: definition.validation,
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
