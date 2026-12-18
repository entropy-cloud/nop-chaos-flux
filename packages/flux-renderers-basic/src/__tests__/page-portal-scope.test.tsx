import React from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { RendererComponentProps } from '@nop-chaos/flux-core';
import { Popover, PopoverContent, PopoverTrigger } from '@nop-chaos/ui';
import {
  createBasicSchemaRenderer,
  env,
  formulaCompiler,
  type RendererBindingInput,
} from '../test-support.js';

function PagePortalProbe(_props: RendererComponentProps) {
  return (
    <Popover open>
      <PopoverTrigger>Page portal trigger</PopoverTrigger>
      <PopoverContent>
        <span data-testid="page-portal-probe">Page portal content</span>
      </PopoverContent>
    </Popover>
  );
}

const pagePortalProbeRenderer: RendererBindingInput = {
  type: 'page-portal-probe',
  component: PagePortalProbe,
};

afterEach(cleanup);

describe('PageRenderer portal theme scope', () => {
  it('renders the page root as a section.nop-page.at-root theme scope with a portal host', async () => {
    const SchemaRenderer = createBasicSchemaRenderer([pagePortalProbeRenderer]);
    const { container } = render(
      <SchemaRenderer
        schemaUrl="test://basic/page-portal-scope"
        schema={{
          type: 'page',
          className: 'at-root',
          testid: 'page-scope-root',
          body: [{ type: 'page-portal-probe' }],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );
    const root = container.querySelector<HTMLElement>('section.nop-page.at-root');
    expect(root).toBeTruthy();
    expect(root?.getAttribute('data-slot')).toBe('theme-scope');
    expect(root?.getAttribute('data-testid')).toBe('page-scope-root');
    const host = root?.querySelector<HTMLElement>('[data-slot="theme-scope-portal-host"]');
    expect(host).toBeTruthy();
    expect(host?.parentElement).toBe(root);

    const content = await screen.findByTestId('page-portal-probe');
    expect(host?.contains(content)).toBe(true);
    expect(content.closest('[data-slot="theme-scope"]')).toBe(root);
    expect(content.closest('[data-slot="theme-scope-portal-host"]')).toBe(host);
    expect(document.body.contains(content)).toBe(true);
    expect(content.parentElement).not.toBe(document.body);
  });

  it('keeps page root className merging and existing children structure', () => {
    const SchemaRenderer = createBasicSchemaRenderer();
    const { container } = render(
      <SchemaRenderer
        schemaUrl="test://basic/page-portal-scope-structure"
        schema={{
          type: 'page',
          className: 'at-root',
          title: 'Scoped page title',
          body: [{ type: 'text', text: 'Scoped page body' }],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );
    const root = container.querySelector<HTMLElement>('section.nop-page.at-root');
    expect(root?.tagName).toBe('SECTION');
    expect(root?.className).toBe('nop-page at-root');
    expect(root?.querySelector('[data-slot="page-header"]')).toBeTruthy();
    expect(root?.querySelector('[data-slot="page-body"]')?.textContent).toContain('Scoped page body');
    expect(root?.querySelectorAll('[data-slot="theme-scope-portal-host"]')).toHaveLength(1);
  });

  it('keeps body fallback for a schema without a PageRenderer scope root', async () => {
    const SchemaRenderer = createBasicSchemaRenderer([pagePortalProbeRenderer]);
    render(
      <SchemaRenderer
        schemaUrl="test://basic/no-page-scope-root"
        schema={{
          type: 'flex',
          body: [{ type: 'page-portal-probe' }],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );
    const content = await screen.findByTestId('page-portal-probe');
    await waitFor(() => expect(content.closest('[data-slot="theme-scope"]')).toBeNull());
    expect(content.closest('[data-slot="theme-scope"]')).toBeNull();
    expect(content.parentElement).not.toBe(document.body);
    expect(document.body.contains(content)).toBe(true);
  });
});
