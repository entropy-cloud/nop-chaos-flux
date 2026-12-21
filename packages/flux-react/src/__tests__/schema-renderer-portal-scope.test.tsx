import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { bindComponent } from '@nop-chaos/flux-react-bindings';
import type { RendererBinding } from '@nop-chaos/flux-react-bindings';
import { Popover, PopoverContent, PopoverTrigger, ThemeScope } from '@nop-chaos/ui';
import { createSchemaRenderer } from '../schema-renderer.js';
import { toRendererBindings } from '@nop-chaos/flux-react';
import { buttonRenderer } from '../test-support-runtime.js';
import { env, pageRenderer, sharedFormulaCompiler, textRenderer } from '../test-support-core.js';

const scopedPageRenderer: RendererBinding = bindComponent(
  {
    type: 'page',
    slots: {
      body: {
        key: 'body',
        kind: 'region',
        regionKey: 'body',
      },
      onMount: { key: 'onMount', kind: 'event' },
    },
    validationDefaults: {
      collectDescendantValidation: true,
    },
  },
  (props) => (
    <ThemeScope as="section" portalScopeRoot className="nop-page at-root">
      {props.regions.body?.render() as React.ReactNode}
    </ThemeScope>
  ),
);

const portalPopoverRenderer: RendererBinding = bindComponent(
  { type: 'portal-popover-probe' },
  () => (
    <Popover open>
      <PopoverTrigger>Nested portal trigger</PopoverTrigger>
      <PopoverContent>
        <span data-testid="nested-page-popover">Nested page popover</span>
      </PopoverContent>
    </Popover>
  ),
);

function createRenderer(extra: RendererBinding[] = []) {
  return createSchemaRenderer(
    toRendererBindings([scopedPageRenderer, textRenderer, buttonRenderer, portalPopoverRenderer, ...extra]),
  );
}

function outerPageRoot(): HTMLElement {
  const root = document.querySelector<HTMLElement>('section.nop-page.at-root');
  if (!root) {
    throw new Error('scoped page root not rendered');
  }
  return root;
}

function hostInside(root: ParentNode): HTMLElement | null {
  return root.querySelector<HTMLElement>('[data-slot="theme-scope-portal-host"]');
}

afterEach(cleanup);

describe('SchemaRenderer portal scope bridge', () => {
  it('routes a real openDialog DialogHost surface into the page portal host', async () => {
    const SchemaRenderer = createRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://scoped-page-dialog"
        schema={{
          type: 'page',
          className: 'at-root',
          body: [
            {
              type: 'button',
              label: 'Open scoped dialog',
              onClick: {
                action: 'openDialog',
                args: {
                  title: 'Scoped dialog',
                  body: [{ type: 'text', text: 'Scoped dialog content' }],
                },
              },
            },
          ],
        }}
        env={env}
        formulaCompiler={sharedFormulaCompiler}
      />,
    );
    const root = outerPageRoot();
    const host = hostInside(root);
    expect(host).toBeTruthy();

    fireEvent.click(screen.getByText('Open scoped dialog'));
    const content = await screen.findByText('Scoped dialog content');
    const surface = content.closest<HTMLElement>('[data-slot="dialog-surface"]');
    expect(surface).toBeTruthy();
    expect(host?.contains(surface)).toBe(true);
    expect(surface?.closest('[data-slot="theme-scope"]')).toBe(root);
    expect(document.body.querySelector(':scope > [data-slot="dialog-surface"]')).toBeNull();
  });

  it('does not fall back to the body for a mount-time openDialog in a page scope', async () => {
    const SchemaRenderer = createRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://scoped-mount-dialog"
        schema={{
          type: 'page',
          className: 'at-root',
          onMount: {
            action: 'openDialog',
            args: {
              title: 'Mount-time scoped dialog',
              body: [{ type: 'text', text: 'Mount-time dialog content' }],
            },
          },
          body: [{ type: 'text', text: 'Mount-time page body' }],
        }}
        env={env}
        formulaCompiler={sharedFormulaCompiler}
      />,
    );
    const root = outerPageRoot();
    const host = hostInside(root);
    const content = await screen.findByText('Mount-time dialog content');
    const surface = content.closest<HTMLElement>('[data-slot="dialog-surface"]');
    expect(surface).toBeTruthy();
    expect(host?.contains(surface)).toBe(true);
    expect(surface?.closest('[data-slot="theme-scope"]')).toBe(root);
    expect(document.body.querySelector(':scope > [data-slot="dialog-surface"]')).toBeNull();
  });

  it('keeps the body fallback for a schema without a page scope root', async () => {
    const SchemaRenderer = createSchemaRenderer(
      toRendererBindings([pageRenderer, textRenderer, buttonRenderer]),
    );
    render(
      <SchemaRenderer
        schemaUrl="test://unscoped-dialog"
        schema={{
          type: 'page',
          body: [
            {
              type: 'button',
              label: 'Open fallback dialog',
              onClick: {
                action: 'openDialog',
                args: {
                  title: 'Fallback dialog',
                  body: [{ type: 'text', text: 'Fallback dialog content' }],
                },
              },
            },
          ],
        }}
        env={env}
        formulaCompiler={sharedFormulaCompiler}
      />,
    );
    expect(document.querySelector('section.nop-page.at-root')).toBeNull();
    fireEvent.click(screen.getByText('Open fallback dialog'));
    const content = await screen.findByText('Fallback dialog content');
    await waitFor(() =>
      expect(content.closest('[data-slot="theme-scope"]')).toBeNull(),
    );
    expect(content.closest('[data-slot="theme-scope"]')).toBeNull();
    expect(document.body.contains(content)).toBe(true);
    expect(content.closest('[data-slot="dialog-surface"]')).toBeTruthy();
  });

  it('does not let a nested PageRenderer inside dialog content steal the outer host', async () => {
    const SchemaRenderer = createRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://scoped-nested-page-dialog"
        schema={{
          type: 'page',
          className: 'at-root',
          body: [
            {
              type: 'button',
              label: 'Open outer dialog',
              onClick: {
                action: 'openDialog',
                args: {
                  title: 'Outer dialog',
                  body: [
                    {
                      type: 'page',
                      className: 'at-root',
                      body: [
                        { type: 'text', text: 'Nested page content' },
                        { type: 'portal-popover-probe' },
                        {
                          type: 'button',
                          label: 'Open inner dialog',
                          onClick: {
                            action: 'openDialog',
                            args: {
                              title: 'Inner dialog',
                              body: [{ type: 'text', text: 'Inner dialog content' }],
                            },
                          },
                        },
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
    const outerRoot = outerPageRoot();
    const outerHost = hostInside(outerRoot);

    fireEvent.click(screen.getByText('Open outer dialog'));
    const nestedText = await screen.findByText('Nested page content');
    const outerSurface = screen.getByText('Outer dialog').closest<HTMLElement>(
      '[data-slot="dialog-surface"]',
    );
    expect(outerHost?.contains(outerSurface)).toBe(true);

    const nestedRoot = nestedText.closest<HTMLElement>('section.nop-page.at-root');
    expect(nestedRoot).toBeTruthy();
    expect(nestedRoot).not.toBe(outerRoot);
    const nestedHost = hostInside(nestedRoot!);
    expect(nestedHost).toBeTruthy();
    expect(nestedHost).not.toBe(outerHost);

    const nestedPopover = await screen.findByTestId('nested-page-popover');
    expect(nestedHost?.contains(nestedPopover)).toBe(true);
    expect(outerSurface?.contains(nestedPopover)).toBe(true);

    expect(outerHost?.contains(outerSurface)).toBe(true);
    fireEvent.click(screen.getByText('Open inner dialog'));
    const innerContent = await screen.findByText('Inner dialog content');
    const innerSurface = innerContent.closest<HTMLElement>('[data-slot="dialog-surface"]');
    expect(innerSurface).toBeTruthy();
    expect(outerHost?.contains(innerSurface)).toBe(true);
    expect(nestedHost?.contains(innerSurface)).toBe(false);
  });

  it('cleans up the dialog content after close and keeps the outer host container', async () => {
    const SchemaRenderer = createRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://scoped-close-dialog"
        schema={{
          type: 'page',
          className: 'at-root',
          body: [
            {
              type: 'button',
              label: 'Open closeable dialog',
              onClick: {
                action: 'openDialog',
                args: {
                  title: 'Closeable dialog',
                  body: [{ type: 'text', text: 'Closeable dialog content' }],
                },
              },
            },
          ],
        }}
        env={env}
        formulaCompiler={sharedFormulaCompiler}
      />,
    );
    const root = outerPageRoot();
    const host = hostInside(root);
    fireEvent.click(screen.getByText('Open closeable dialog'));
    await screen.findByText('Closeable dialog content');
    fireEvent.click(document.querySelector('[data-slot="dialog-close"]')!);
    await waitFor(() => expect(screen.queryByText('Closeable dialog content')).toBeNull());
    expect(host).toBeTruthy();
    expect(host?.isConnected).toBe(true);
    expect(hostInside(root)).toBe(host);
  });
});
