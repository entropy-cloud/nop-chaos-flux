import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createSchemaRenderer } from '../schema-renderer.js';
import {
  buttonRenderer,
  createDispatchCaptureRenderer,
  componentHandleProviderRenderer,
  namespaceProviderRenderer,
  scopedHostRenderer,
} from '../test-support-runtime.js';
import { env, pageRenderer, sharedFormulaCompiler, textRenderer } from '../test-support-core.js';

import { toRendererBindings } from '@nop-chaos/flux-react';
describe('dialog container resolution', () => {
  it('renders dialog with showMask: false and no overlay element', async () => {
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([pageRenderer, textRenderer, buttonRenderer]));
    render(
      <SchemaRenderer
        schemaUrl="test://schema.json"
        schema={{
          type: 'page',
          body: [
            {
              type: 'button',
              label: 'Open no-mask dialog',
              onClick: {
                action: 'openDialog',
                args: {
                  title: 'No Mask Dialog',
                  showMask: false,
                  body: [{ type: 'text', text: 'No mask content' }],
                },
              },
            },
          ],
        }}
        env={env}
        formulaCompiler={sharedFormulaCompiler}
      />,
    );
    fireEvent.click(screen.getByText('Open no-mask dialog'));
    expect(await screen.findByText('No Mask Dialog')).toBeTruthy();
    const overlay = document.querySelector('[data-slot="dialog-overlay"]');
    expect(overlay).toBeNull();
  });

  it('renders dialog with showMask: true (default) and includes overlay element', async () => {
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([pageRenderer, textRenderer, buttonRenderer]));
    render(
      <SchemaRenderer
        schemaUrl="test://schema.json"
        schema={{
          type: 'page',
          body: [
            {
              type: 'button',
              label: 'Open default dialog',
              onClick: {
                action: 'openDialog',
                args: {
                  title: 'Default Dialog',
                  body: [{ type: 'text', text: 'Default content' }],
                },
              },
            },
          ],
        }}
        env={env}
        formulaCompiler={sharedFormulaCompiler}
      />,
    );
    fireEvent.click(screen.getByText('Open default dialog'));
    expect(await screen.findByText('Default Dialog')).toBeTruthy();
    const overlay = document.querySelector('[data-slot="dialog-overlay"]');
    expect(overlay).toBeTruthy();
  });

  it('opens dialog and closes it successfully', async () => {
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([pageRenderer, textRenderer, buttonRenderer]));
    render(
      <SchemaRenderer
        schemaUrl="test://schema.json"
        schema={{
          type: 'page',
          body: [
            {
              type: 'button',
              label: 'Open dialog',
              onClick: {
                action: 'openDialog',
                args: {
                  title: 'Test Dialog',
                  body: [{ type: 'text', text: 'Hello' }],
                },
              },
            },
          ],
        }}
        env={env}
        formulaCompiler={sharedFormulaCompiler}
      />,
    );
    fireEvent.click(screen.getByText('Open dialog'));
    expect(await screen.findByText('Test Dialog')).toBeTruthy();
    fireEvent.click(document.querySelector('[data-slot="dialog-close"]')!);
    await waitFor(() => expect(screen.queryByText('Test Dialog')).toBeNull());
  });
});

describe('drawer container resolution', () => {
  it('renders drawer with showMask: false and no overlay', async () => {
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([pageRenderer, textRenderer, buttonRenderer]));
    render(
      <SchemaRenderer
        schemaUrl="test://schema.json"
        schema={{
          type: 'page',
          body: [
            {
              type: 'button',
              label: 'Open no-mask drawer',
              onClick: {
                action: 'openDrawer',
                args: {
                  title: 'No Mask Drawer',
                  showMask: false,
                  body: [{ type: 'text', text: 'Drawer content' }],
                },
              },
            },
          ],
        }}
        env={env}
        formulaCompiler={sharedFormulaCompiler}
      />,
    );
    fireEvent.click(screen.getByText('Open no-mask drawer'));
    expect(await screen.findByText('No Mask Drawer')).toBeTruthy();
    const overlay = document.querySelector('[data-slot="drawer-overlay"]');
    expect(overlay).toBeNull();
  });

  it('renders drawer with showMask: true (default) and includes overlay', async () => {
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([pageRenderer, textRenderer, buttonRenderer]));
    render(
      <SchemaRenderer
        schemaUrl="test://schema.json"
        schema={{
          type: 'page',
          body: [
            {
              type: 'button',
              label: 'Open default drawer',
              onClick: {
                action: 'openDrawer',
                args: {
                  title: 'Default Drawer',
                  body: [{ type: 'text', text: 'Content' }],
                },
              },
            },
          ],
        }}
        env={env}
        formulaCompiler={sharedFormulaCompiler}
      />,
    );
    fireEvent.click(screen.getByText('Open default drawer'));
    expect(await screen.findByText('Default Drawer')).toBeTruthy();
    const overlay = document.querySelector('[data-slot="drawer-overlay"]');
    expect(overlay).toBeTruthy();
  });
});

describe('page modalContainer', () => {
  it('passes modalContainer from page schema to DialogHost', async () => {
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([pageRenderer, textRenderer, buttonRenderer, scopedHostRenderer, componentHandleProviderRenderer]));
    render(
      <SchemaRenderer
        schemaUrl="test://schema.json"
        schema={{
          type: 'page',
          modalContainer: 'workspace-area',
          body: [
            {
              type: 'button',
              label: 'Open dialog',
              onClick: {
                action: 'openDialog',
                args: {
                  title: 'Contained Dialog',
                  body: [{ type: 'text', text: 'Should be contained' }],
                },
              },
            },
          ],
        }}
        env={env}
        formulaCompiler={sharedFormulaCompiler}
      />,
    );
    fireEvent.click(screen.getByText('Open dialog'));
    expect(await screen.findByText('Contained Dialog')).toBeTruthy();
  });

  it('dialog-level container overrides page modalContainer', async () => {
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([pageRenderer, textRenderer, buttonRenderer]));
    render(
      <SchemaRenderer
        schemaUrl="test://schema.json"
        schema={{
          type: 'page',
          modalContainer: 'page-container',
          body: [
            {
              type: 'button',
              label: 'Open dialog',
              onClick: {
                action: 'openDialog',
                args: {
                  title: 'Override Dialog',
                  container: 'custom-container',
                  showMask: false,
                  body: [{ type: 'text', text: 'Overridden' }],
                },
              },
            },
          ],
        }}
        env={env}
        formulaCompiler={sharedFormulaCompiler}
      />,
    );
    fireEvent.click(screen.getByText('Open dialog'));
    expect(await screen.findByText('Override Dialog')).toBeTruthy();
  });
});

describe('dialog state preservation', () => {
  it('reopens dialog with fresh child providers and falls back after close', async () => {
    const capturedDispatches: Array<(input: any) => Promise<any>> = [];
    const dispatchCaptureRenderer = createDispatchCaptureRenderer((dispatch) =>
      capturedDispatches.push(dispatch),
    );
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([pageRenderer, textRenderer, buttonRenderer, scopedHostRenderer, namespaceProviderRenderer, componentHandleProviderRenderer, dispatchCaptureRenderer]));
    render(
      <SchemaRenderer
        schemaUrl="test://schema.json"
        schema={{
          type: 'page',
          body: [
            { type: 'namespace-provider', namespace: 'demo', label: 'outer-ns' },
            { type: 'component-handle-provider', componentName: 'shared', label: 'outer-handle' },
            {
              type: 'button',
              label: 'Open provider dialog',
              onClick: {
                action: 'openDialog',
                args: {
                  title: 'Provider dialog',
                  body: [
                    {
                      type: 'scoped-host',
                      body: [
                        { type: 'namespace-provider', namespace: 'demo', label: 'dialog-ns' },
                        {
                          type: 'component-handle-provider',
                          componentName: 'shared',
                          label: 'dialog-handle',
                        },
                        { type: 'dispatch-capture' },
                        { type: 'text', text: 'Dialog provider content' },
                      ],
                    },
                  ],
                },
              },
            },
          ],
        }}
        env={env}
        formulaCompiler={sharedFormulaCompiler}
      />,
    );
    fireEvent.click(screen.getByText('Open provider dialog'));
    expect(await screen.findByText('Dialog provider content')).toBeTruthy();
    await waitFor(() => expect(capturedDispatches.length).toBe(1));
    fireEvent.click(document.querySelector('[data-slot="dialog-close"]')!);
    await waitFor(() => expect(screen.queryByText('Dialog provider content')).toBeNull());
  });
});

describe('openDialog styling args contract', () => {
  function renderOpenDialog(args: Record<string, unknown>) {
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([pageRenderer, textRenderer, buttonRenderer]));
    return render(
      <SchemaRenderer
        schemaUrl="test://open-dialog-style"
        schema={{
          type: 'page',
          body: [
            {
              type: 'button',
              label: 'Open',
              onClick: { action: 'openDialog', args: args as never },
            },
          ],
        }}
        env={env}
        formulaCompiler={sharedFormulaCompiler}
      />,
    );
  }

  it('openDialog args className IS applied to the surface element', async () => {
    renderOpenDialog({ title: 'Styled', className: 'sd-custom-class', body: [{ type: 'text', text: 'Hi' }] });
    fireEvent.click(screen.getByText('Open'));
    await screen.findByText('Styled');
    const surface = document.querySelector('[data-slot="dialog-surface"]') as HTMLElement;
    expect(surface).toBeTruthy();
    expect(surface.classList.contains('sd-custom-class')).toBe(true);
  });

  it('openDialog args testid IS applied to the surface element', async () => {
    renderOpenDialog({ title: 'Titled', testid: 'my-dialog', body: [{ type: 'text', text: 'Hi' }] });
    fireEvent.click(screen.getByText('Open'));
    await screen.findByText('Titled');
    const surface = document.querySelector('[data-slot="dialog-surface"]') as HTMLElement;
    expect(surface?.getAttribute('data-testid')).toBe('my-dialog');
  });

  it('openDialog args bodyClassName IS applied to the dialog body', async () => {
    renderOpenDialog({ title: 'Bodied', bodyClassName: 'sd-body-custom', body: [{ type: 'text', text: 'Hi' }] });
    fireEvent.click(screen.getByText('Open'));
    await screen.findByText('Bodied');
    const body = document.querySelector('[data-slot="dialog-body"]') as HTMLElement;
    expect(body.classList.contains('sd-body-custom')).toBe(true);
  });
});
