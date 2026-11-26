import { describe, expectTypeOf, it } from 'vitest';
import type {
  BaseSchema,
  CompiledRendererContract,
  RendererDefinition,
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
