import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { resolveExplicitFieldRules } from '@nop-chaos/flux-core';
import type { RendererDefinition } from '@nop-chaos/flux-core';
import { createLayoutSchemaRenderer, env, formulaCompiler } from './test-support.js';
import { layoutRendererDefinitions } from './layout-renderer-definitions.js';

function renderWizard(steps: unknown[]) {
  const SchemaRenderer = createLayoutSchemaRenderer();
  return render(
    <SchemaRenderer
      schemaUrl="test://layout/wizard-description-region"
      schema={{
        type: 'page',
        body: [{ type: 'wizard', testid: 'demo-wizard', steps } as never],
      }}
      data={{}}
      env={env}
      formulaCompiler={formulaCompiler}
    />,
  );
}

const navDescription = () =>
  document.querySelector('[data-slot="wizard-step-nav-description"]');

describe('Wizard step description region (guide-audit reconciliation Phase 2)', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders description region form in the step nav', () => {
    renderWizard([
      {
        title: 'Account',
        description: [{ type: 'text', text: 'region-desc-A' }],
        body: [{ type: 'text', text: 'A-body' }],
      },
      { title: 'Profile', body: [{ type: 'text', text: 'B-body' }] },
    ]);

    const desc = navDescription();
    expect(desc, 'description region renders beneath the title').toBeTruthy();
    expect(desc?.textContent).toContain('region-desc-A');
  });

  it('keeps static string description regression unchanged', () => {
    renderWizard([
      {
        title: 'Account',
        description: 'plain-desc-A',
        body: [{ type: 'text', text: 'A-body' }],
      },
    ]);

    expect(navDescription()?.textContent).toBe('plain-desc-A');
  });

  it('declares the description region rule mirroring title', () => {
    const wizard = (layoutRendererDefinitions as RendererDefinition[]).find(
      (d) => d.type === 'wizard',
    );
    const rules = wizard ? resolveExplicitFieldRules(wizard) : [];
    const stepsRule = rules.find((f) => f.key === 'steps');
    const itemRules =
      stepsRule?.kind === 'prop' && stepsRule.shape?.kind === 'array'
        ? stepsRule.shape.item?.kind === 'schema-definition'
          ? stepsRule.shape.item.fieldRules
          : undefined
        : undefined;
    const desc = itemRules?.description as
      | { kind: string; regionKey?: string; params?: string[]; isolate?: boolean }
      | undefined;
    expect(desc).toMatchObject({
      kind: 'region',
      regionKey: 'descriptionRegionKey',
      params: ['step', 'index', 'key'],
      isolate: false,
    });
  });
});
