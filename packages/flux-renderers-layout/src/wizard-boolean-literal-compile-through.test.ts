import { describe, expect, it } from 'vitest';
import { resolveRendererPropContracts, type SchemaDefinitionShape } from '@nop-chaos/flux-core';
import { layoutRendererDefinitions } from './layout-renderer-definitions.js';
import { isStepDisabled } from './wizard-renderer.js';

function getWizardStepsShape(): SchemaDefinitionShape {
  const wizardDef = layoutRendererDefinitions.find((def) => def.type === 'wizard');
  // RM-4 (plan 606): prop contracts live on the fields entries — read through
  // the centralized dual-read helper.
  const stepsContract = resolveRendererPropContracts(wizardDef!).steps;
  const shape = stepsContract?.shape;
  if (shape?.kind !== 'array' || shape.item.kind !== 'schema-definition') {
    throw new Error('wizard steps contract schema-definition not found in production definitions');
  }
  return shape.item;
}

describe('wizard step.disabled — compile-through boolean-literal contract (unified pipeline)', () => {
  it('production wizard contract declares steps.disabled as literal kind (envelope auto-wrapping)', () => {
    const itemShape = getWizardStepsShape();

    // disabled → literal: the compiler auto-wraps into __nopPreserveLiteral.
    expect(itemShape.fieldRules.disabled).toBe('literal');

    // title → region (plain-value fallback via non-schema input, no nested
    // valueFallback marker); body/actions → region with params preserved.
    expect(itemShape.fieldRules.title).toEqual(
      expect.objectContaining({
        kind: 'region',
        regionKey: 'titleRegionKey',
        params: ['step', 'index', 'key'],
      }),
    );
    expect(itemShape.fieldRules.body).toEqual(
      expect.objectContaining({
        kind: 'region',
        regionKey: 'bodyRegionKey',
        params: ['step', 'index', 'key'],
      }),
    );
    expect(itemShape.fieldRules.actions).toEqual(
      expect.objectContaining({
        kind: 'region',
        regionKey: 'actionsRegionKey',
        params: ['step', 'index', 'key'],
      }),
    );
  });

  it('isStepDisabled resolves the compiler-produced envelope (renderer-side unwrap)', () => {
    // Contract: after the migration, the renderer must treat the compiler-emitted
    // `{__nopPreserveLiteral:true, value:true}` envelope as a disabled step.
    expect(isStepDisabled({ disabled: { __nopPreserveLiteral: true, value: true } } as never)).toBe(true);
    expect(isStepDisabled({ disabled: { __nopPreserveLiteral: true, value: false } } as never)).toBe(false);
    expect(isStepDisabled({ disabled: true } as never)).toBe(true);
    expect(isStepDisabled({ disabled: false } as never)).toBe(false);
    expect(isStepDisabled({ disabled: 'true' } as never)).toBe(true);
  });
});
