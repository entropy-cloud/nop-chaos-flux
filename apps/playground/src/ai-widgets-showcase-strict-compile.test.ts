import { describe, expect, it } from 'vitest';
import { createRendererRegistry } from '@nop-chaos/flux-core';
import { validateSchema } from '@nop-chaos/flux-compiler';
import { createExpressionCompiler, createFormulaCompiler } from '@nop-chaos/flux-formula';
import { registerBasicRenderers } from '@nop-chaos/flux-renderers-basic';
import { registerContentRenderers } from '@nop-chaos/flux-renderers-content';
import { registerLayoutRenderers } from '@nop-chaos/flux-renderers-layout';
import { registerAiRenderers } from '@nop-chaos/flux-renderers-ai';
import { SCHEMA } from './pages/ai-widgets-demo.js';
import aiComponentHandleExample from './ai/ai-component-handle-example.json';

/**
 * P1-MA1.3-002 (arm10 R3, arm9 MV-LIVE-003) regression pin: the
 * ai-widgets-showcase schema targets `ai-chat` through `component:setSenderDraft`
 * actions. Under strict compile validation every component-targeted selector
 * must resolve against a collected component target — which requires the
 * ai-chat node to carry a node-level `id:` matching the action `componentId:`.
 * Any `unvalidated-component-target` diagnostic here means the id↔componentId
 * pairing regressed and the capability contract validation silently went dark
 * for this page.
 */
describe('P1-MA1.3-002 — ai-widgets-showcase strict compile component targets', () => {
  it('compiles the ai-widgets-showcase schema with zero unvalidated-component-target diagnostics', () => {
    const registry = createRendererRegistry();
    registerBasicRenderers(registry);
    registerContentRenderers(registry);
    registerLayoutRenderers(registry);
    registerAiRenderers(registry);

    const diagnostics = validateSchema({
      schema: SCHEMA,
      registry,
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
      options: {
        validation: {
          unknownBarePropertyPolicy: 'error',
          strictMode: true,
        },
      },
    });

    // P3-MA1.1-003 (arm11 R2): full-face assertion — any diagnostic, not just
    // unvalidated-component-target, fails the pin.
    expect(diagnostics).toEqual([]);
  });

  it('compiles the ai-component-handle-example json schema with zero strict diagnostics', () => {
    const registry = createRendererRegistry();
    registerBasicRenderers(registry);
    registerContentRenderers(registry);
    registerLayoutRenderers(registry);
    registerAiRenderers(registry);

    const diagnostics = validateSchema({
      schema: aiComponentHandleExample as never,
      registry,
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
      options: {
        validation: {
          unknownBarePropertyPolicy: 'error',
          strictMode: true,
        },
      },
    });

    expect(diagnostics).toEqual([]);
  });
});
