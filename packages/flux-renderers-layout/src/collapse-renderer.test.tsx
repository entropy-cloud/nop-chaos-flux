import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createLayoutSchemaRenderer, env, formulaCompiler } from './test-support.js';

function collapseRoot() {
  return document.querySelector('.nop-collapse') as HTMLElement;
}

function triggers() {
  return document.querySelectorAll('[data-slot="collapse-trigger"]');
}

describe('CollapseRenderer (W3a — collapsible content group)', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders nop-collapse marker with title/body regions for each item', () => {
    const SchemaRenderer = createLayoutSchemaRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://layout/collapse-basic"
        schema={{
          type: 'page',
          body: [
            {
              type: 'collapse',
              testid: 'demo-collapse',
              items: [
                { title: 'Panel A', body: [{ type: 'text', text: 'body-A' }] },
                { title: 'Panel B', body: [{ type: 'text', text: 'body-B' }] },
              ],
            },
          ],
        }}
        data={{}}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    const root = collapseRoot();
    expect(root).toBeTruthy();
    expect(root.getAttribute('data-slot')).toBe('collapse-root');
    expect(triggers().length).toBe(2);
    expect(screen.getByText('Panel A')).toBeTruthy();
    expect(screen.getByText('Panel B')).toBeTruthy();
  });

  it('expands an item on click and dispatches onChange (multiple=true default)', async () => {
    const SchemaRenderer = createLayoutSchemaRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://layout/collapse-expand"
        schema={{
          type: 'page',
          body: [
            {
              type: 'collapse',
              items: [
                { key: 'a', title: 'Panel A', body: [{ type: 'text', text: 'body-A' }] },
                { key: 'b', title: 'Panel B', body: [{ type: 'text', text: 'body-B' }] },
              ],
              onChange: {
                action: 'setValue',
                args: { path: 'collapseChanged', value: true },
              },
            },
            { type: 'text', text: 'changed:${collapseChanged ? "yes" : "no"}' },
          ],
        }}
        data={{}}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    const firstItem = document.querySelector('[data-item-key="a"]');
    expect(firstItem?.getAttribute('data-open')).toBeNull();

    fireEvent.click(triggers()[0]);

    await waitFor(() => {
      expect(
        document.querySelector('[data-item-key="a"]')?.getAttribute('data-open'),
      ).not.toBeNull();
    });
    expect(screen.getByText('changed:yes')).toBeTruthy();
  });

  it('enforces single-select mutual exclusion when multiple=false', async () => {
    const SchemaRenderer = createLayoutSchemaRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://layout/collapse-single"
        schema={{
          type: 'page',
          body: [
            {
              type: 'collapse',
              multiple: false,
              items: [
                { key: 'a', title: 'A', body: [{ type: 'text', text: 'body-A' }] },
                { key: 'b', title: 'B', body: [{ type: 'text', text: 'body-B' }] },
              ],
            },
          ],
        }}
        data={{}}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    expect(collapseRoot().getAttribute('data-multiple')).toBe('false');

    fireEvent.click(triggers()[0]);
    await waitFor(() =>
      expect(
        document.querySelector('[data-item-key="a"]')?.getAttribute('data-open'),
      ).not.toBeNull(),
    );

    fireEvent.click(triggers()[1]);
    await waitFor(() =>
      expect(
        document.querySelector('[data-item-key="b"]')?.getAttribute('data-open'),
      ).not.toBeNull(),
    );
    expect(
      document.querySelector('[data-item-key="a"]')?.getAttribute('data-open'),
    ).toBeNull();
  });

  it('respects controlled ownership (value drives expand state, clicks do not mutate)', () => {
    const SchemaRenderer = createLayoutSchemaRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://layout/collapse-controlled"
        schema={{
          type: 'page',
          body: [
            {
              type: 'collapse',
              valueOwnership: 'controlled',
              value: 'a',
              items: [
                { key: 'a', title: 'A', body: [{ type: 'text', text: 'body-A' }] },
                { key: 'b', title: 'B', body: [{ type: 'text', text: 'body-B' }] },
              ],
            },
          ],
        }}
        data={{}}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    expect(
      document.querySelector('[data-item-key="a"]')?.getAttribute('data-open'),
    ).not.toBeNull();

    fireEvent.click(triggers()[1]);
    // Controlled: value 'a' still drives state; clicking 'b' dispatches onChange
    // but does NOT locally flip state (parent must update value).
    expect(
      document.querySelector('[data-item-key="a"]')?.getAttribute('data-open'),
    ).not.toBeNull();
    expect(
      document.querySelector('[data-item-key="b"]')?.getAttribute('data-open'),
    ).toBeNull();
  });

  it('writes back to scope when valueOwnership=scope and valueStatePath is set', async () => {
    const SchemaRenderer = createLayoutSchemaRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://layout/collapse-scope"
        schema={{
          type: 'page',
          body: [
            {
              type: 'collapse',
              valueOwnership: 'scope',
              valueStatePath: 'expandedKey',
              multiple: false,
              items: [
                { key: 'a', title: 'A', body: [{ type: 'text', text: 'body-A' }] },
                { key: 'b', title: 'B', body: [{ type: 'text', text: 'body-B' }] },
              ],
            },
            { type: 'text', text: 'scope:${expandedKey ?? "none"}' },
          ],
        }}
        data={{}}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    fireEvent.click(triggers()[1]);
    await waitFor(() => expect(screen.getByText('scope:b')).toBeTruthy());
    expect(
      document.querySelector('[data-item-key="b"]')?.getAttribute('data-open'),
    ).not.toBeNull();
  });

  it('renders title region when title is provided as schema content', async () => {
    const SchemaRenderer = createLayoutSchemaRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://layout/collapse-title-region"
        schema={{
          type: 'page',
          body: [
            {
              type: 'collapse',
              items: [
                {
                  title: 'Custom Title',
                  body: [{ type: 'text', text: 'content' }],
                },
              ],
            },
          ],
        }}
        data={{}}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    expect(screen.getByText('Custom Title')).toBeTruthy();
    fireEvent.click(triggers()[0]);
    await waitFor(() => expect(screen.getByText('content')).toBeTruthy());
  });

  it('renders disabled items as locked triggers that cannot toggle and do not dispatch onChange', async () => {
    const SchemaRenderer = createLayoutSchemaRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://layout/collapse-disabled"
        schema={{
          type: 'page',
          body: [
            {
              type: 'collapse',
              items: [
                { key: 'a', title: 'A', body: [{ type: 'text', text: 'body-A' }] },
                { key: 'b', title: 'B', disabled: true, body: [{ type: 'text', text: 'body-B' }] },
              ],
              onChange: {
                action: 'setValue',
                args: { path: 'collapseChanged', value: true },
              },
            },
            { type: 'text', text: 'changed:${collapseChanged ? "yes" : "no"}' },
          ],
        }}
        data={{}}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    const disabledItem = document.querySelector('[data-item-key="b"]');
    expect(disabledItem?.getAttribute('data-disabled')).toBe('true');
    // The ui CollapsibleTrigger maps `disabled` to Base UI's aria-disabled
    // contract (native `disabled` attribute is not emitted by the primitive).
    expect(triggers()[1].getAttribute('aria-disabled')).toBe('true');

    // Clicking the disabled trigger does not open the panel…
    fireEvent.click(triggers()[1]);
    await waitFor(() => {
      expect(
        document.querySelector('[data-item-key="b"]')?.getAttribute('data-open'),
      ).toBeNull();
    });
    // …and does not dispatch onChange.
    expect(screen.getByText('changed:no')).toBeTruthy();

    // A sibling enabled item still toggles normally.
    fireEvent.click(triggers()[0]);
    await waitFor(() => {
      expect(
        document.querySelector('[data-item-key="a"]')?.getAttribute('data-open'),
      ).not.toBeNull();
    });
    expect(screen.getByText('changed:yes')).toBeTruthy();
  });

  it('[G1-R2-视角3-01] disabled trigger carries a visual disabled contract (dimmed, hover suppressed)', () => {
    const SchemaRenderer = createLayoutSchemaRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://layout/collapse-disabled-visual"
        schema={{
          type: 'page',
          body: [
            {
              type: 'collapse',
              items: [
                { key: 'a', title: 'A', body: [{ type: 'text', text: 'body-A' }] },
                { key: 'b', title: 'B', disabled: true, body: [{ type: 'text', text: 'body-B' }] },
              ],
            },
          ],
        }}
        data={{}}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    const enabledTrigger = triggers()[0] as HTMLElement;
    const disabledTrigger = triggers()[1] as HTMLElement;
    // Base UI emits aria-disabled (no native disabled attr), so the disabled
    // state must be styled through the aria-disabled CSS channel: dimmed and
    // with pointer events off so the enabled-only hover feedback cannot fire.
    expect(disabledTrigger.getAttribute('aria-disabled')).toBe('true');
    const styles = readFileSync(join(import.meta.dirname, 'styles.css'), 'utf8');
    const disabledBlock = styles.match(
      /\.nop-collapse \[data-slot='collapse-trigger'\]\[aria-disabled='true'\] \{[^}]*\}/,
    );
    expect(disabledBlock).toBeTruthy();
    expect(disabledBlock![0]).toContain('pointer-events: none');
    expect(disabledBlock![0]).toContain('opacity: 0.5');
    // Enabled sibling: Base UI emits aria-disabled="false", which the
    // `[aria-disabled='true']` CSS channel does not match — hover feedback and
    // full opacity stay intact.
    expect(enabledTrigger.getAttribute('aria-disabled')).not.toBe('true');
  });

  it('degrades scope ownership without valueStatePath to local controlled with a dev warning', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const SchemaRenderer = createLayoutSchemaRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://layout/collapse-scope-degraded"
        schema={{
          type: 'page',
          body: [
            {
              type: 'collapse',
              valueOwnership: 'scope',
              items: [
                { key: 'a', title: 'A', body: [{ type: 'text', text: 'body-A' }] },
              ],
            },
          ],
        }}
        data={{}}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    // Degradation warning emitted.
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('valueOwnership=scope requires valueStatePath'),
    );

    // Clicking still expands locally (no silent no-op).
    fireEvent.click(triggers()[0]);
    await waitFor(() => {
      expect(
        document.querySelector('[data-item-key="a"]')?.getAttribute('data-open'),
      ).not.toBeNull();
    });
  });

  it('renders tone bar, count and leading region markers from item semantics', () => {
    const SchemaRenderer = createLayoutSchemaRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://layout/collapse-semantics"
        schema={{
          type: 'page',
          body: [
            {
              type: 'collapse',
              items: [
                {
                  key: 'overdue',
                  title: '逾期',
                  tone: 'danger',
                  count: 3,
                  leading: { type: 'text', text: 'LEAD' },
                  body: [{ type: 'text', text: 'body-overdue' }],
                },
                { key: 'plain', title: '普通', body: [{ type: 'text', text: 'body-plain' }] },
              ],
            },
          ],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    const overdueTrigger = document.querySelector('[data-item-key="overdue"] [data-slot="collapse-trigger"]');
    expect(overdueTrigger).toBeTruthy();
    expect(overdueTrigger!.getAttribute('data-tone')).toBe('danger');
    expect(overdueTrigger!.querySelector('[data-slot="collapse-tone-bar"]')).toBeTruthy();
    expect(overdueTrigger!.querySelector('[data-slot="collapse-count"]')?.textContent).toBe('3');
    expect(overdueTrigger!.querySelector('[data-slot="collapse-leading"]')?.textContent).toContain('LEAD');

    // Items without semantics keep the previous trigger shape.
    const plainTrigger = document.querySelector('[data-item-key="plain"] [data-slot="collapse-trigger"]');
    expect(plainTrigger!.getAttribute('data-tone')).toBeNull();
    expect(plainTrigger!.querySelector('[data-slot="collapse-tone-bar"]')).toBeNull();
    expect(plainTrigger!.querySelector('[data-slot="collapse-count"]')).toBeNull();
    expect(plainTrigger!.querySelector('[data-slot="collapse-leading"]')).toBeNull();
    expect(plainTrigger!.textContent).toContain('普通');
  });

  it('renders an expression-driven count value', () => {
    const SchemaRenderer = createLayoutSchemaRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://layout/collapse-count-expr"
        schema={{
          type: 'page',
          body: [
            {
              type: 'collapse',
              items: [
                { key: 'a', title: 'A', count: '${cnt}', body: [{ type: 'text', text: 'x' }] },
              ],
            },
          ],
        }}
        data={{ cnt: 7 }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );
    expect(
      document.querySelector('[data-item-key="a"] [data-slot="collapse-count"]')?.textContent,
    ).toBe('7');
  });
});
