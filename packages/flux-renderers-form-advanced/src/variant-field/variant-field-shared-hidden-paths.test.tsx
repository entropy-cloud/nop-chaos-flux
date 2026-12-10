import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { formAdvancedRendererBindings } from '../index.js';
import { basicRendererBindings } from '@nop-chaos/flux-renderers-basic';
import { formRendererBindings } from '@nop-chaos/flux-renderers-form';
import { createSchemaRenderer, toRendererBindings } from '@nop-chaos/flux-react';
import { env, formulaCompiler, makeCapturingFetcher } from '../test-support.js';
import { installFormAdvancedTestHooks } from '../test-support.js';

installFormAdvancedTestHooks();

beforeEach(() => {
  cleanup();
});

afterEach(() => {
  cleanup();
});

function fieldErrors(): NodeListOf<HTMLElement> {
  return document.querySelectorAll('[data-slot="field-error"]');
}

/**
 * P1-MA1.4-007 regression: `hiddenVariantChildPaths` collected inactive
 * variants' child fields WITHOUT subtracting the active variant's own child
 * fields. Cross-variant shared names (the classic `http`/`ws` discriminated
 * union, both declaring a required `url`) were therefore marked hidden on the
 * ACTIVE branch too, and the default `hiddenFieldPolicy: 'skip'` made submit
 * validation silently skip the visible required field.
 */
describe('variant-field shared child names are never hidden on the active variant (P1-MA1.4-007)', () => {
  it('submit with an empty shared required field surfaces a field error and blocks submit', async () => {
    const submitValues: Record<string, unknown>[] = [];
    const fetcher = makeCapturingFetcher(submitValues);
    const SchemaRenderer = createSchemaRenderer(
      toRendererBindings([
        ...basicRendererBindings,
        ...formRendererBindings,
        ...formAdvancedRendererBindings,
      ]),
    );

    render(
      <SchemaRenderer
        schemaUrl="test://variant-field-shared-hidden-paths"
        schema={
          {
            type: 'form',
            id: 'f',
            showErrorOn: ['touched', 'submit'],
            data: { payload: null },
            submitAction: { action: 'ajax', args: { url: '/api/endpoint', method: 'post' } },
            body: [
              {
                type: 'variant-field',
                id: 'vf',
                name: 'payload',
                label: 'Endpoint',
                defaultVariant: 'http',
                variants: [
                  {
                    key: 'http',
                    label: 'HTTP',
                    content: [
                      { type: 'input-text', name: 'url', required: true, placeholder: 'HttpUrl' },
                      { type: 'input-text', name: 'method', placeholder: 'Method' },
                    ],
                  },
                  {
                    key: 'ws',
                    label: 'WebSocket',
                    content: [
                      { type: 'input-text', name: 'url', required: true, placeholder: 'WsUrl' },
                      { type: 'input-text', name: 'subprotocol', placeholder: 'Subprotocol' },
                    ],
                  },
                ],
              },
              { type: 'button', label: 'SaveEndpoint', onClick: { action: 'submitForm' } },
            ],
          } as never
        }
        env={{ ...env, fetcher: fetcher as never }}
        formulaCompiler={formulaCompiler}
      />,
    );

    await waitFor(() => expect(screen.getByPlaceholderText('HttpUrl')).toBeTruthy());

    fireEvent.click(screen.getByText('SaveEndpoint'));
    await waitFor(() => {
      expect(fieldErrors().length).toBeGreaterThan(0);
    });
    expect(submitValues).toHaveLength(0);

    // Filling the shared required field lets submit through.
    fireEvent.change(screen.getByPlaceholderText('HttpUrl'), { target: { value: '/api/x' } });
    fireEvent.click(screen.getByText('SaveEndpoint'));
    await waitFor(() => {
      expect(submitValues).toHaveLength(1);
    });
    expect(fieldErrors().length).toBe(0);
  });
});
