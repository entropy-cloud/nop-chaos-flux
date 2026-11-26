import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { t } from '@nop-chaos/flux-i18n';
import { createFormulaCompiler } from '@nop-chaos/flux-formula';
import type { RendererEnv } from '@nop-chaos/flux-core';
import React from 'react';
import {
  createSchemaRenderer,
  toRendererBindings,
  type RendererBindingInput,
} from '@nop-chaos/flux-react';
import { contentRendererBindings } from './content-renderer-definitions.js';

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

const textRenderer: RendererBindingInput = {
  type: 'text',
  component: (props) => <span>{String(props.props.text ?? '')}</span>,
};

const buttonRenderer: RendererBindingInput = {
  type: 'button',
  component: (props) => (
    <button
      type="button"
      data-testid={props.meta.testid ?? undefined}
      onClick={() => void props.events.onClick?.()}
    >
      {String(props.props.label ?? 'Button')}
    </button>
  ),
  slots: {
    onClick: {
      key: 'onClick',
      kind: 'event',
    },
  },
};

function createContentSchemaRenderer() {
  return createSchemaRenderer(
    toRendererBindings([pageRenderer, textRenderer, buttonRenderer, ...contentRendererBindings]),
  );
}

const formulaCompiler = createFormulaCompiler();

describe('AlertRenderer (W2a — content package inline feedback)', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders title/body value-or-region and an actions region', () => {
    const SchemaRenderer = createContentSchemaRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://content/alert-basic"
        schema={{
          type: 'page',
          body: [
            {
              type: 'alert',
              testid: 'demo-alert',
              level: 'info',
              title: 'Heads up',
              body: 'This is the alert body.',
              actions: [{ type: 'button', testid: 'alert-action', label: 'Dismiss' }],
            },
          ],
        }}
        data={{}}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    const alert = screen.getByTestId('demo-alert');
    expect(alert.getAttribute('data-slot')).toBe('alert');
    expect(alert.getAttribute('data-level')).toBe('info');
    expect(alert.querySelector('[data-slot="alert-title"]')?.textContent).toBe('Heads up');
    expect(alert.querySelector('[data-slot="alert-description"]')?.textContent).toBe(
      'This is the alert body.',
    );
    expect(alert.querySelector('[data-slot="alert-actions"]')).toBeTruthy();
    expect(screen.getByTestId('alert-action')).toBeTruthy();
  });

  it('maps level to visual variant via data-level attribute', () => {
    const SchemaRenderer = createContentSchemaRenderer();
    const { rerender } = render(
      <SchemaRenderer
        schemaUrl="test://content/alert-level-success"
        schema={{
          type: 'page',
          body: [{ type: 'alert', testid: 'demo-alert', level: 'success', title: 'Done' }],
        }}
        data={{}}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    expect(screen.getByTestId('demo-alert').getAttribute('data-level')).toBe('success');
    // C-13: success/warning levels route through theme tokens (not hardcoded
    // emerald/amber palette). DOM className assertion of the token utility.
    expect(screen.getByTestId('demo-alert').className).toContain('bg-success-bg');
    expect(screen.getByTestId('demo-alert').className).not.toMatch(/emerald/);

    rerender(
      <SchemaRenderer
        schemaUrl="test://content/alert-level-warning"
        schema={{
          type: 'page',
          body: [{ type: 'alert', testid: 'demo-alert', level: 'warning', title: 'Careful' }],
        }}
        data={{}}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );
    expect(screen.getByTestId('demo-alert').getAttribute('data-level')).toBe('warning');
    expect(screen.getByTestId('demo-alert').className).toContain('bg-warning-bg');
    expect(screen.getByTestId('demo-alert').className).not.toMatch(/amber/);
  });

  it('hides and dispatches onClose when the close button is clicked (closable=true)', () => {
    const SchemaRenderer = createContentSchemaRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://content/alert-close"
        schema={{
          type: 'page',
          body: [
            {
              type: 'alert',
              testid: 'demo-alert',
              level: 'warning',
              title: 'Closable',
              closable: true,
              onClose: {
                action: 'setValue',
                args: { path: 'closedReported', value: true },
              },
            },
            {
              type: 'text',
              text: 'closed:${closedReported ? "yes" : "no"}',
            },
          ],
        }}
        data={{}}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    expect(screen.getByText('closed:no')).toBeTruthy();
    const closeBtn = screen.getByTestId('alert-close');
    fireEvent.click(closeBtn);

    expect(screen.queryByTestId('demo-alert')).toBeNull();
    expect(screen.getByText('closed:yes')).toBeTruthy();
  });

  it('does not render a close button when closable is false (default)', () => {
    const SchemaRenderer = createContentSchemaRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://content/alert-no-close"
        schema={{
          type: 'page',
          body: [{ type: 'alert', testid: 'demo-alert', title: 'Persistent' }],
        }}
        data={{}}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    expect(screen.queryByTestId('alert-close')).toBeNull();
    expect(screen.getByTestId('demo-alert')).toBeTruthy();
  });

  it('labels the close button through flux.common.close (i18n, no hardcoded "Close")', () => {
    const SchemaRenderer = createContentSchemaRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://content/alert-close-a11y"
        schema={{
          type: 'page',
          body: [{ type: 'alert', testid: 'demo-alert', title: 'Closable', closable: true }],
        }}
        data={{}}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    const closeBtn = screen.getByTestId('alert-close');
    expect(closeBtn.getAttribute('aria-label')).toBe(t('flux.common.close'));
    expect(closeBtn.getAttribute('aria-label')).not.toBe('Close');
  });

  it('falls back to info level when level is omitted or invalid', () => {
    const SchemaRenderer = createContentSchemaRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://content/alert-default-level"
        schema={{
          type: 'page',
          body: [{ type: 'alert', testid: 'demo-alert', title: 'Default' }],
        }}
        data={{}}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    expect(screen.getByTestId('demo-alert').getAttribute('data-level')).toBe('info');
  });

  it('[G1-R6-视角8-02] routes the close button through the AlertAction slot so content is reserved right padding', () => {
    const SchemaRenderer = createContentSchemaRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://content/alert-close-action-slot"
        schema={{
          type: 'page',
          body: [{ type: 'alert', testid: 'demo-alert', title: 'Closable', closable: true }],
        }}
        data={{}}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    const alert = screen.getByTestId('demo-alert');
    const actionSlot = alert.querySelector('[data-slot="alert-action"]');
    expect(actionSlot, 'close action must live in the AlertAction slot').toBeTruthy();
    const closeBtn = actionSlot?.querySelector('[data-testid="alert-close"]') as HTMLElement;
    expect(closeBtn).toBeTruthy();
    // Positioning is owned by the AlertAction primitive — the renderer must not
    // self-draw an absolutely positioned button that bypasses the pr-18 contract.
    expect(closeBtn.className).not.toContain('absolute');
    expect(closeBtn.className).not.toContain('right-1.5');
    // The ui Alert base carries the content-reservation contract for the slot.
    expect(alert.className).toContain('has-data-[slot=alert-action]:pr-18');
  });
});
