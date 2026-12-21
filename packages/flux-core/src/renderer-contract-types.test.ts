import { describe, expectTypeOf, it } from 'vitest';
import type {
  BaseSchema,
  CompiledRendererContract,
  RendererDefinition,
  RendererPlatform,
  RendererSupportContract,
  RendererSupportLevel,
  ValidationContributor,
} from './index.js';

/**
 * RM-1 (plan 603) type pins: the compiled renderer contract must stay a
 * declared-type derivation of the renderer definition subset. A
 * reintroduced hand-copy that drifts from `ValidationContributor` must fail
 * here at compile time instead of silently forking the contract. M1b Phase 3
 * 瘦身: the zero-reader Pick copies are gone — the kept face is `validation`,
 * the two policy members, and the `definition` identity reference.
 */
describe('CompiledRendererContract single-source derivation (RM-1)', () => {
  it('validation channel is exactly ValidationContributor, not a hand-copy', () => {
    expectTypeOf<CompiledRendererContract['validation']>().toEqualTypeOf<
      ValidationContributor<BaseSchema> | undefined
    >();
  });

  it('policy channels are exactly the definition policy members', () => {
    expectTypeOf<CompiledRendererContract['actionScopePolicy']>().toEqualTypeOf<
      RendererDefinition<BaseSchema>['actionScopePolicy']
    >();
    expectTypeOf<CompiledRendererContract['componentRegistryPolicy']>().toEqualTypeOf<
      RendererDefinition<BaseSchema>['componentRegistryPolicy']
    >();
  });

  it('definition channel is the BaseSchema-erased RendererDefinition reference', () => {
    expectTypeOf<CompiledRendererContract['definition']>().toEqualTypeOf<
      RendererDefinition<BaseSchema>
    >();
  });
});

/**
 * WI10 static metadata extension: RendererDefinition only gains the two
 * genuinely missing fields (`support` and `a11yPattern`). Proposal fields
 * reuse existing names (`type`/`displayName`/`category`/`validation.valueKind`);
 * `inherits` is derived, never an author field.
 */
describe('RendererDefinition metadata integrity (WI10)', () => {
  it('pins the exported platform and support-level unions', () => {
    expectTypeOf<RendererPlatform>().toEqualTypeOf<'web' | 'mobile'>();
    expectTypeOf<RendererSupportLevel>().toEqualTypeOf<
      'full' | 'adapted' | 'readonly' | 'unsupported'
    >();
  });

  it('pins the RendererSupportContract shape', () => {
    expectTypeOf<RendererSupportContract>().toEqualTypeOf<{
      platforms: readonly RendererPlatform[];
      levels?: Partial<Record<RendererPlatform, RendererSupportLevel>>;
    }>();
  });

  it('exposes support and a11yPattern as optional definition fields', () => {
    expectTypeOf<RendererDefinition['support']>().toEqualTypeOf<
      RendererSupportContract | undefined
    >();
    expectTypeOf<RendererDefinition['a11yPattern']>().toEqualTypeOf<string | undefined>();
  });

  it('does not add inherits or parallel proposal fields', () => {
    expectTypeOf<'inherits'>().not.toMatchTypeOf<keyof RendererDefinition>();
    expectTypeOf<'id'>().not.toMatchTypeOf<keyof RendererDefinition>();
    expectTypeOf<'name'>().not.toMatchTypeOf<keyof RendererDefinition>();
    expectTypeOf<'kind'>().not.toMatchTypeOf<keyof RendererDefinition>();
    expectTypeOf<'platforms'>().not.toMatchTypeOf<keyof RendererDefinition>();
  });

  it('rejects unknown platforms in support declarations', () => {
    const definition: RendererDefinition = {
      type: 'metadata-fixture',
      // @ts-expect-error desktop is not a RendererPlatform
      support: { platforms: ['desktop'] },
    };
    expectTypeOf(definition).toEqualTypeOf<RendererDefinition>();
  });
});
