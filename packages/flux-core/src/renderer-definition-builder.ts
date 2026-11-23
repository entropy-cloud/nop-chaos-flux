import type { RendererDefinition } from './types/renderer-definition-types.js';

/**
 * Builder for `RendererDefinition` declaration literals (cq-2 Phase 5).
 * `family` pins the package-wide invariants (category/sourcePackage and a
 * defaultSchema factory) once; each entry then only states what varies.
 * Since M1a Phase 2 the declaration carries no component — the component is
 * paired with the produced definition in a `RendererBinding`
 * (`@nop-chaos/flux-react`). The produced objects are structurally identical
 * to the former hand-written literals minus `component`, so registry behavior
 * and the contract gates (`schema-prop-coverage`, `finite-prop-contracts`)
 * are unaffected.
 */
export function defineRendererFamily(options: {
  sourcePackage?: string;
  defaultSchema?: (type: string) => Record<string, unknown>;
}) {
  const { defaultSchema: familyDefaultSchema, ...familyRest } = options;
  return function defineRenderer<S extends Record<string, unknown>>(
    entry: Omit<RendererDefinition, 'sourcePackage' | 'defaultSchema' | 'type'> & {
      type: string;
      defaultSchema?: S;
    },
  ): RendererDefinition {
    return {
      ...familyRest,
      ...entry,
      defaultSchema:
        entry.defaultSchema ??
        (familyDefaultSchema
          ? (familyDefaultSchema as (type: string) => Record<string, unknown>)(entry.type)
          : undefined),
    } as RendererDefinition;
  };
}
