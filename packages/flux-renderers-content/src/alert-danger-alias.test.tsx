import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { resolveExplicitFieldRules, type RendererEnv } from '@nop-chaos/flux-core';
import React from 'react';
import {
  createSchemaRenderer,
  toRendererBindings,
  type RendererBindingInput,
} from '@nop-chaos/flux-react';
import { createFormulaCompiler } from '@nop-chaos/flux-formula';
import { contentRendererBindings, contentRendererDefinitions } from './content-renderer-definitions.js';

const env: RendererEnv = {
  fetcher: async function <T>() {
    return { status: 0, data: null as T };
  },
  notify: () => undefined,
};

const pageRenderer: RendererBindingInput = {
  type: 'page',
  component: (props) => <section>{props.regions.body?.render() as React.ReactNode}</section>,
  slots: {
    body: {
      key: 'body',
      kind: 'region',
      regionKey: 'body',
    },
  },
};

function createContentSchemaRenderer() {
  return createSchemaRenderer(
    toRendererBindings([pageRenderer, ...contentRendererBindings]),
  );
}

const formulaCompiler = createFormulaCompiler();

function renderAlert(level: unknown, testid = 'demo-alert') {
  const SchemaRenderer = createContentSchemaRenderer();
  return render(
    <SchemaRenderer
      schemaUrl="test://content/alert-danger-alias"
      schema={{
        type: 'page',
        body: [{ type: 'alert', testid, title: 'Level probe', level } as never],
      }}
      data={{}}
      env={env}
      formulaCompiler={formulaCompiler}
    />,
  );
}

describe('AlertRenderer level danger alias (guide-audit reconciliation Phase 1)', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders level "danger" as the error visual state (alias, not silent info fallback)', () => {
    renderAlert('danger');
    const alert = screen.getByTestId('demo-alert');
    expect(alert.getAttribute('data-level')).toBe('error');
    expect(alert.className).toContain('text-destructive');
  });

  it('keeps level "error" regression unchanged', () => {
    renderAlert('error');
    const alert = screen.getByTestId('demo-alert');
    expect(alert.getAttribute('data-level')).toBe('error');
    expect(alert.className).toContain('text-destructive');
  });

  it('still falls back to info when level is omitted', () => {
    renderAlert(undefined);
    expect(screen.getByTestId('demo-alert').getAttribute('data-level')).toBe('info');
  });

  it('exposes danger in the authoring closed union', () => {
    const alert = contentRendererDefinitions.find((d) => d.type === 'alert');
    const levelRule = alert ? resolveExplicitFieldRules(alert).find((f) => f.key === 'level') : undefined;
    const shape = levelRule?.kind === 'prop' ? levelRule.shape : undefined;
    const values = (shape && shape.kind === 'union' ? shape.anyOf : []).map(
      (entry) => (entry as { kind: string; value?: unknown }).value,
    );
    expect(values).toContain('danger');
  });
});
