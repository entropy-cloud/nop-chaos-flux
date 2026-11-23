import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RendererEnv } from '@nop-chaos/flux-core';
import { createSchemaRenderer } from '@nop-chaos/flux-react';
import { basicRendererBindings } from '../index.js';
import { toRendererBindings } from '@nop-chaos/flux-react';
import { createBasicSchemaRenderer, env, formulaCompiler } from '../test-support.js';
import { formRendererBindings } from './basic-page-layout.test-support.js';

describe('basicRendererDefinitions tabs behavior', () => {
  afterEach(() => {
    cleanup();
  });

  it('passes tab item slot bindings to title, toolbar, and body regions', async () => {
    const SchemaRenderer = createBasicSchemaRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://basic/page-layout"
        schema={{
          type: 'tabs',
          value: 'second',
          items: [
            {
              key: 'first',
              title: { type: 'text', text: 'title:${$slot.item.key}:${$slot.index}:${$slot.key}' },
              toolbar: {
                type: 'text',
                text: 'toolbar:${$slot.item.key}:${$slot.index}:${$slot.key}',
              },
              body: { type: 'text', text: 'body:${$slot.item.key}:${$slot.index}:${$slot.key}' },
            },
            {
              key: 'second',
              title: { type: 'text', text: 'title:${$slot.item.key}:${$slot.index}:${$slot.key}' },
              toolbar: {
                type: 'text',
                text: 'toolbar:${$slot.item.key}:${$slot.index}:${$slot.key}',
              },
              body: { type: 'text', text: 'body:${$slot.item.key}:${$slot.index}:${$slot.key}' },
            },
          ],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('title:first:0:first')).toBeTruthy();
      expect(screen.getByText('title:second:1:second')).toBeTruthy();
      expect(screen.getByText('toolbar:second:1:second')).toBeTruthy();
      expect(screen.getByText('body:second:1:second')).toBeTruthy();
    });
  });

  it('honors container-level mountOnEnter/unmountOnExit (remount on reactivate)', async () => {
    const SchemaRenderer = createBasicSchemaRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://basic/tabs-container-mount"
        schema={{
          type: 'tabs',
          mountOnEnter: true,
          unmountOnExit: true,
          items: [
            { key: 'a', title: 'A', body: [{ type: 'text', text: 'BODY-A' }] },
            { key: 'b', title: 'B', body: [{ type: 'text', text: 'BODY-B' }] },
          ],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    // 容器级 mountOnEnter+unmountOnExit：仅激活 tab 挂载
    await waitFor(() => expect(screen.getByText('BODY-A')).toBeTruthy());
    expect(screen.queryByText('BODY-B')).toBeNull();

    // 切到 B → A 卸载、B 挂载
    fireEvent.click(screen.getByText('B'));
    await waitFor(() => expect(screen.getByText('BODY-B')).toBeTruthy());
    expect(screen.queryByText('BODY-A')).toBeNull();

    // 切回 A → B 卸载、A 重新挂载（remount → 重新加载）
    fireEvent.click(screen.getByText('A'));
    await waitFor(() => expect(screen.getByText('BODY-A')).toBeTruthy());
    expect(screen.queryByText('BODY-B')).toBeNull();
  });

  it('keeps disabled tabs non-interactive after compiler normalization', async () => {
    const SchemaRenderer = createBasicSchemaRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://basic/page-layout-tabs-disabled"
        schema={{
          type: 'tabs',
          items: [
            { key: 'overview', title: 'Overview', body: [{ type: 'text', text: 'Overview body' }] },
            { key: 'settings', title: 'Settings', disabled: true, body: [{ type: 'text', text: 'Settings body' }] },
          ],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'Settings' }).getAttribute('aria-disabled')).toBe('true');
      expect(screen.getByText('Overview body')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('tab', { name: 'Settings' }));

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'Overview' }).getAttribute('aria-selected')).toBe('true');
      expect(screen.getByRole('tab', { name: 'Settings' }).getAttribute('aria-selected')).toBe('false');
      expect(screen.getByText('Overview body')).toBeTruthy();
    });
  });

  it('keeps nested form values when switching tabs', async () => {
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...basicRendererBindings, ...formRendererBindings]));
    render(
      <SchemaRenderer
        schemaUrl="test://basic/page-layout-tabs-form-retention"
        schema={{
          type: 'tabs',
          items: [
            {
              key: 'info',
              title: 'Basic Info',
              body: [
                {
                  type: 'form',
                  body: [{ type: 'input-text', name: 'firstName', label: 'First Name' }],
                },
              ],
            },
            {
              key: 'contact',
              title: 'Contact',
              body: [
                {
                  type: 'form',
                  body: [{ type: 'input-text', name: 'email', label: 'Email' }],
                },
              ],
            },
          ],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    await waitFor(() => expect(screen.getByLabelText('First Name')).toBeTruthy());
    const firstNameInput = screen.getByLabelText('First Name') as HTMLInputElement;
    fireEvent.change(firstNameInput, { target: { value: 'Alice' } });
    expect(firstNameInput.value).toBe('Alice');

    fireEvent.click(screen.getByText('Contact'));
    await waitFor(() => expect(screen.getByLabelText('Email')).toBeTruthy());

    fireEvent.click(screen.getByText('Basic Info'));
    await waitFor(() => {
      expect((screen.getByLabelText('First Name') as HTMLInputElement).value).toBe('Alice');
    });
  });

  it('keeps inactive tab panels mounted as the supported baseline', async () => {
    const SchemaRenderer = createBasicSchemaRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://basic/page-layout-tabs-mounted-panels"
        schema={{
          type: 'tabs',
          value: 'first',
          items: [
            { key: 'first', title: 'First', body: [{ type: 'text', text: 'First body' }] },
            { key: 'second', title: 'Second', body: [{ type: 'text', text: 'Second body' }] },
          ],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('First body')).toBeTruthy();
      expect(screen.getByText('Second body')).toBeTruthy();
      expect(screen.getByRole('tab', { name: 'First' }).getAttribute('aria-selected')).toBe('true');
      expect(screen.getByRole('tab', { name: 'Second' }).getAttribute('aria-selected')).toBe('false');
    });

    const panels = Array.from(document.querySelectorAll('[data-slot="tabs-content"]'));
    expect(panels).toHaveLength(2);

    fireEvent.click(screen.getByRole('tab', { name: 'Second' }));

    await waitFor(() => {
      const nextPanels = Array.from(document.querySelectorAll('[data-slot="tabs-content"]'));
      expect(nextPanels).toHaveLength(2);
      expect(screen.getByText('First body')).toBeTruthy();
      expect(screen.getByText('Second body')).toBeTruthy();
      expect(screen.getByRole('tab', { name: 'First' }).getAttribute('aria-selected')).toBe('false');
      expect(screen.getByRole('tab', { name: 'Second' }).getAttribute('aria-selected')).toBe('true');
    });
  });

  it('uses data-slot markers for tabs internal structure instead of nop-tabs region classes', () => {
    const SchemaRenderer = createBasicSchemaRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://basic/page-layout"
        schema={{
          type: 'page',
          body: [
            {
              type: 'tabs',
              items: [{ key: 'first', title: 'First', body: [{ type: 'text', text: 'First body' }] }],
            },
          ],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );
    const tabsRoot = document.querySelector('[data-slot="tabs-root"]');
    const tabsContent = document.querySelector('[data-slot="tabs-content"]');

    expect(tabsRoot).toBeTruthy();
    expect(tabsContent).toBeTruthy();
    expect(document.querySelector('.nop-tabs-root')).toBeNull();
    expect(document.querySelector('.nop-tabs-content')).toBeNull();
  });

  // docs/testing/2026/10-10.md #39: a horizontal TabsList scrolls horizontally
  // only — overflow-y must be hidden, because the triggers' line-variant
  // after: indicator extends ~1px past the list padding box and computed
  // overflow-y:auto (the CSS default when only overflow-x is set) materialized
  // a phantom vertical scrollbar on every horizontal tab bar.
  it('scrolls horizontal tab lists on the x axis only (no phantom vertical scrollbar)', () => {
    const SchemaRenderer = createBasicSchemaRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://basic/page-layout-tabs-overflow-contract"
        schema={{
          type: 'tabs',
          items: [
            { key: 'first', title: 'First', body: [{ type: 'text', text: 'First body' }] },
            { key: 'second', title: 'Second', body: [{ type: 'text', text: 'Second body' }] },
          ],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );
    const tablist = screen.getByRole('tablist');
    expect(tablist.className).toContain('overflow-x-auto');
    expect(tablist.className).toContain('overflow-y-hidden');
  });

  it('leaves vertical (sidebar) tab lists without the horizontal overflow contract', () => {
    const SchemaRenderer = createBasicSchemaRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://basic/page-layout-tabs-overflow-vertical"
        schema={{
          type: 'tabs',
          tabsMode: 'sidebar',
          items: [
            { key: 'first', title: 'First', body: [{ type: 'text', text: 'First body' }] },
            { key: 'second', title: 'Second', body: [{ type: 'text', text: 'Second body' }] },
          ],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );
    const tablist = screen.getByRole('tablist');
    expect(tablist.className).not.toContain('overflow-x-auto');
    expect(tablist.className).not.toContain('overflow-y-hidden');
  });
});

describe('basicRendererDefinitions tabs onChange type namespace + ctx (CX-10 / 09-03)', () => {
  afterEach(() => {
    cleanup();
  });

  it('dispatches onChange with namespaced tabs:change type and full ctx (${type}/${value} resolve)', async () => {
    const urls: string[] = [];
    const fetcher = vi.fn(async (api: { url?: string }) => {
      urls.push(api?.url ?? '');
      return { status: 0, data: null as never };
    }) as unknown as RendererEnv['fetcher'];
    const SchemaRenderer = createBasicSchemaRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://basic/tabs-ctx"
        schema={{
          type: 'page',
          body: [
            {
              type: 'tabs',
              value: 'first',
              onChange: {
                action: 'ajax',
                args: { url: '/type-${type}-value-${value}' },
              },
              items: [
                { key: 'first', title: 'First', body: [{ type: 'text', text: 'First body' }] },
                { key: 'second', title: 'Second', body: [{ type: 'text', text: 'Second body' }] },
              ],
            },
          ],
        }}
        env={{ ...env, fetcher }}
        formulaCompiler={formulaCompiler}
      />,
    );

    await waitFor(() => expect(screen.getByText('First body')).toBeTruthy());
    fireEvent.click(screen.getByText('Second'));

    await waitFor(() => expect(urls).toContain('/type-tabs:change-value-second'));
  });
});

// FM-036: base-ui delays the `hidden` flip on kept-mounted inactive panels
// until its animations-finished callback; a long/restarted animation on the
// panel delays it indefinitely (crud-views-export double-view stacking,
// FM-1a). The renderer must hide an inactive panel at render time.
describe('tabs inactive panel immediate hidden (FM-036 regression)', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('sets hidden on the deactivated panel without waiting for animations', async () => {
    const SchemaRenderer = createBasicSchemaRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://basic/tabs-fm036-immediate-hidden"
        schema={{
          type: 'tabs',
          value: 'first',
          items: [
            { key: 'first', title: 'First', body: { type: 'text', text: 'first-body' } },
            { key: 'second', title: 'Second', body: { type: 'text', text: 'second-body' } },
          ],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    await waitFor(() => expect(screen.getByText('first-body')).toBeTruthy());
    const firstPanel = screen.getByText('first-body').closest('[data-slot="tabs-content"]') as HTMLElement;
    expect(firstPanel).toBeTruthy();
    // Simulate a long-running CSS animation on the panel: base-ui's flip
    // would never complete while this is pending.
    Object.defineProperty(firstPanel, 'getAnimations', {
      configurable: true,
      value: () => [{ finished: new Promise<void>(() => {}) }],
    });

    fireEvent.click(screen.getByText('Second'));

    await waitFor(() => expect(screen.getByText('second-body')).toBeTruthy());
    expect(firstPanel.hasAttribute('hidden')).toBe(true);
    expect(screen.getByText('first-body').closest('[data-slot="tabs-content"]')).toBe(firstPanel);
  });
});
