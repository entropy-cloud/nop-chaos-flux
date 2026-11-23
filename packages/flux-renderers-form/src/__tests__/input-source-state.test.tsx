import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createSchemaRenderer } from '@nop-chaos/flux-react';
import { createFormulaCompiler } from '@nop-chaos/flux-formula';
import { formRendererBindings } from '../index.js';
import { toRendererBindings } from '@nop-chaos/flux-react';
import { env, formStateProbeRenderer, selectOption } from './form-test-support.js';

afterEach(() => {
  cleanup();
});

describe('input renderer source state branches', () => {
  it('renders a string source error for select options', () => {
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...formRendererBindings]));

    render(
      <SchemaRenderer
        schemaUrl="test://form/input-source-state#select-error"
        schema={{
          type: 'form',
          body: [
            {
              type: 'select',
              name: 'role',
              label: 'Role',
              options: [],
              optionsSourceState: {
                loading: false,
                status: 'error',
                error: 'Options failed',
              },
            },
          ],
        }}
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    expect(screen.getByText('Options failed')).toBeTruthy();
    const alert = screen.getByRole('alert');
    const trigger = screen.getByRole('combobox', { name: 'Role' });
    expect(trigger.getAttribute('aria-required')).toBeNull();
    expect(trigger.getAttribute('aria-describedby')).toBe(alert.id);
    expect(trigger.getAttribute('aria-errormessage')).toBe(alert.id);
  });

  it('announces async option loading as a polite status message', () => {
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...formRendererBindings]));

    render(
      <SchemaRenderer
        schemaUrl="test://form/input-source-state#loading"
        schema={{
          type: 'form',
          body: [
            {
              type: 'select',
              name: 'role',
              label: 'Role',
              options: [],
              optionsSourceState: {
                loading: true,
                status: 'loading',
              },
            },
            {
              type: 'radio-group',
              name: 'status',
              label: 'Status',
              options: [],
              optionsSourceState: {
                loading: true,
                status: 'loading',
              },
            },
            {
              type: 'checkbox-group',
              name: 'tags',
              label: 'Tags',
              options: [],
              optionsSourceState: {
                loading: true,
                status: 'loading',
              },
            },
          ],
        }}
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    expect(document.querySelector('[data-slot="select-loading"]')?.getAttribute('role')).toBe('status');
    expect(document.querySelector('[data-slot="select-loading"]')?.getAttribute('aria-live')).toBe('polite');
    expect(document.querySelector('[data-slot="radio-group-loading"]')?.getAttribute('role')).toBe('status');
    expect(document.querySelector('[data-slot="radio-group-loading"]')?.getAttribute('aria-live')).toBe('polite');
    expect(document.querySelector('[data-slot="checkbox-group-loading"]')?.getAttribute('role')).toBe('status');
    expect(document.querySelector('[data-slot="checkbox-group-loading"]')?.getAttribute('aria-live')).toBe('polite');
  });

  it('publishes required semantics on select controls', () => {
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...formRendererBindings]));

    render(
      <SchemaRenderer
        schemaUrl="test://form/input-source-state#select-required"
        schema={{
          type: 'form',
          body: [
            {
              type: 'select',
              name: 'role',
              label: 'Role',
              required: true,
              options: [{ label: 'Admin', value: 'admin' }],
            },
          ],
        }}
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    expect(screen.getByRole('combobox', { name: 'Role' }).getAttribute('aria-required')).toBe('true');
  });

  it('updates form state when a select option is chosen in the browser contract path', async () => {
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...formRendererBindings, formStateProbeRenderer]));

    render(
      <SchemaRenderer
        schemaUrl="test://form/input-source-state#select-change"
        schema={{
          type: 'form',
          data: {
            role: 'viewer',
          },
          body: [
            {
              type: 'select',
              name: 'role',
              label: 'Role',
              options: [
                { label: 'Viewer', value: 'viewer' },
                { label: 'Admin', value: 'admin' },
              ],
            },
            {
              type: 'form-state-probe',
              name: 'role',
            },
          ],
        }}
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    await selectOption('Role', 'Admin');

    await waitFor(() => {
      expect(screen.getByTestId('form-state:role').textContent).toBe('"admin"');
    });
  });

  it('renders an object message source error for radio-group options', () => {
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...formRendererBindings]));

    render(
      <SchemaRenderer
        schemaUrl="test://form/input-source-state#radio-error"
        schema={{
          type: 'form',
          body: [
            {
              type: 'radio-group',
              name: 'status',
              label: 'Status',
              options: [],
              optionsSourceState: {
                loading: false,
                status: 'error',
                error: { message: 'Remote options unavailable' },
              },
            },
          ],
        }}
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    const error = screen.getByText('Remote options unavailable');
    expect(error).toBeTruthy();
    // plan 2026-09-28-4: the error id is cid-qualified for instance uniqueness;
    // assert the association, not the literal id.
    const errorId = error.getAttribute('id');
    expect(errorId).toBeTruthy();
    expect(errorId).toContain('status');
    expect(document.querySelector('[data-slot="radio-group-options"]')?.getAttribute('aria-describedby')).toBe(
      errorId,
    );
    expect(
      document.querySelector('[data-slot="radio-group-options"]')?.getAttribute('aria-errormessage'),
    ).toBe(errorId);
  });

  it('falls back to the default source error message for checkbox-group options', () => {
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...formRendererBindings]));

    render(
      <SchemaRenderer
        schemaUrl="test://form/input-source-state#checkbox-error"
        schema={{
          type: 'form',
          body: [
            {
              type: 'checkbox-group',
              name: 'tags',
              label: 'Tags',
              options: [],
              optionsSourceState: {
                loading: false,
                status: 'error',
                error: { code: 'bad-gateway' },
              },
            },
          ],
        }}
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    const error = screen.getByText('Failed to load options.');
    expect(error).toBeTruthy();
    expect(error.getAttribute('role')).toBe('alert');
    // plan 2026-09-28-4: cid-qualified instance id; assert the association.
    const errorId = error.getAttribute('id');
    expect(errorId).toBeTruthy();
    expect(document.querySelector('[data-slot="checkbox-group-wrapper"]')?.getAttribute('aria-describedby')).toBe(
      errorId,
    );
  });

  it('adds programmatic group names to radio-group and checkbox-group roots', () => {
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...formRendererBindings]));

    render(
      <SchemaRenderer
        schemaUrl="test://form/input-source-state#group-names"
        schema={{
          type: 'form',
          body: [
            {
              type: 'radio-group',
              name: 'status',
              label: 'Status',
              options: [{ label: 'Draft', value: 'draft' }],
            },
            {
              type: 'checkbox-group',
              name: 'tags',
              label: 'Tags',
              options: [{ label: 'Stable', value: 'stable' }],
            },
          ],
        }}
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    expect(screen.getByRole('radiogroup', { name: 'Status' })).toBeTruthy();
    // RM-2 (plan 604): the group frame adds a <fieldset> (role=group, named by
    // its legend) around the checkbox-group's own group container, so the
    // accessible name now matches both — assert the name is present.
    expect(screen.getAllByRole('group', { name: 'Tags' }).length).toBeGreaterThan(0);
  });

  it('removes checkbox-group values when an already-selected option is unchecked', async () => {
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([
      ...formRendererBindings,
      formStateProbeRenderer,
    ]));

    render(
      <SchemaRenderer
        schemaUrl="test://form/input-source-state#checkbox-remove"
        schema={{
          type: 'form',
          data: {
            tags: ['stable'],
          },
          body: [
            {
              type: 'checkbox-group',
              name: 'tags',
              label: 'Tags',
              options: [
                { label: 'Stable', value: 'stable' },
                { label: 'Beta', value: 'beta' },
              ],
            },
            {
              type: 'form-state-probe',
              name: 'tags',
            },
          ],
        }}
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    fireEvent.click(screen.getByRole('checkbox', { name: /Stable/ }));

    await waitFor(() => {
      expect(screen.getByTestId('form-state:tags').textContent).toBe('[]');
    });
  });

  it('ignores malformed choice options from dynamic sources instead of rendering broken items', async () => {
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...formRendererBindings]));

    render(
      <SchemaRenderer
        schemaUrl="test://form/input-source-state#invalid-options"
        schema={{
          type: 'form',
          body: [
            {
              type: 'select',
              name: 'role',
              label: 'Role',
              options: [null, { label: 'Admin' }, { value: 'editor' }, { label: 'Viewer', value: 'viewer' }],
            },
            {
              type: 'radio-group',
              name: 'status',
              label: 'Status',
              options: [{ label: 'Draft', value: 'draft' }, { label: 'Broken', value: 1 }, 'bad'],
            },
            {
              type: 'checkbox-group',
              name: 'tags',
              label: 'Tags',
              options: [{ label: 'Stable', value: 'stable' }, { label: 1, value: 'bad' }, undefined],
            },
          ],
        }}
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    fireEvent.click(screen.getByRole('combobox', { name: 'Role' }));
    expect(await screen.findByRole('option', { name: 'Viewer' })).toBeTruthy();
    expect(screen.queryByRole('option', { name: 'Admin' })).toBeNull();
    expect(screen.getByRole('radio', { name: /Draft/ })).toBeTruthy();
    expect(screen.queryByRole('radio', { name: 'Broken' })).toBeNull();
    expect(screen.getByRole('checkbox', { name: /Stable/ })).toBeTruthy();
  });
});
