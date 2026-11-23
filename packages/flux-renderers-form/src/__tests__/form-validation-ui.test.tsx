import React from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ApiSchema, ApiRequestContext } from '@nop-chaos/flux-core';
import { changeLanguage, initFluxI18n, resetFluxI18n } from '@nop-chaos/flux-i18n';
import { createFormulaCompiler } from '@nop-chaos/flux-formula';
import { createSchemaRenderer } from '@nop-chaos/flux-react';
import { basicRendererBindings } from '@nop-chaos/flux-renderers-basic';
import { formRendererBindings } from '../index.js';
import { toRendererBindings } from '@nop-chaos/flux-react';
import { buttonRenderer, env, formTestHarness } from './form-test-support.js';

const { submitCalls } = formTestHarness;

beforeEach(async () => {
  resetFluxI18n();
  initFluxI18n({ lng: 'en-US', fallbackLng: 'en-US' });
  await changeLanguage('en-US');
});

afterEach(() => {
  resetFluxI18n();
});

describe('formRendererDefinitions - validation timing and visibility', () => {
  it('blocks submit when compiled validation rules fail', async () => {
    cleanup();
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...formRendererBindings, buttonRenderer]));

    render(
      <SchemaRenderer
        schemaUrl="test://form/validation-ui"
        schema={{
          type: 'form',
          data: {
            email: '',
          },
          submitAction: {
            action: 'ajax',
            args: {
              url: '/api/email',
              method: 'post',
            },
          },
          body: [
            {
              type: 'input-email',
              name: 'email',
              label: 'Email',
              required: true,
              validate: { debounce: 300, message: 'Check email' },
            },
          ],
          actions: [
            {
              type: 'button',
              label: 'Submit email',
              onClick: {
                action: 'submitForm',
              },
            },
          ],
        }}
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    fireEvent.click(screen.getByText('Submit email'));

    expect(submitCalls).toHaveLength(0);
    expect(await screen.findByText('Email is required')).toBeTruthy();
  });

  it('validates fields on blur and renders async validating feedback', async () => {
    cleanup();
    let resolveValidation:
      | ((value: {
          status: number;
          data: { valid: boolean; message?: string };
        }) => void)
      | undefined;
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...formRendererBindings, buttonRenderer]));

    render(
      <SchemaRenderer
        schemaUrl="test://form/validation-ui"
        schema={{
          type: 'form',
          data: {
            username: 'alice',
          },
          body: [
            {
              type: 'input-text',
              name: 'username',
              label: 'Username',
              validate: {
                action: {
                  action: 'ajax',
                  args: {
                    url: '/api/validate-username',
                    method: 'post',
                  },
                },
                message: 'Username already exists',
              },
            },
          ],
        }}
        env={{
          ...env,
          fetcher: async function <T>(api: ApiSchema, ctx: ApiRequestContext) {
            if (api.url === '/api/validate-username') {
              return await new Promise((resolve) => {
                resolveValidation = resolve as typeof resolveValidation;
              });
            }

            submitCalls.push(ctx.scope.readOwn());
            return {
                            status: 0,
              data: ctx.scope.readOwn() as T,
            };
          },
        }}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    const usernameInput = screen.getByDisplayValue('alice');
    fireEvent.blur(usernameInput);

    expect(await screen.findByText('Validating...')).toBeTruthy();

    resolveValidation?.({
            status: 0,
      data: {
        valid: false,
        message: 'Username already exists',
      },
    });

    await waitFor(() => {
      expect(screen.getByText('Username already exists')).toBeTruthy();
    });
  });

  it('only shows field errors after touch and marks field state classes', async () => {
    cleanup();
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...formRendererBindings, buttonRenderer]));

    render(
      <SchemaRenderer
        schemaUrl="test://form/validation-ui"
        schema={{
          type: 'form',
          data: {
            email: '',
          },
          body: [
            {
              type: 'input-email',
              name: 'email',
              label: 'Email',
              required: true,
            },
          ],
        }}
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    const input = screen.getByLabelText(/Email/);
    const field = input.closest('.nop-field');

    expect(screen.queryByText('Email is required')).toBeNull();

    fireEvent.focus(input);
    expect(field?.hasAttribute('data-field-visited')).toBe(true);

    fireEvent.change(input, { target: { value: 'foo' } });
    expect(field?.hasAttribute('data-field-dirty')).toBe(true);
    expect(screen.queryByText('Email is required')).toBeNull();

    fireEvent.change(input, { target: { value: '' } });
    fireEvent.blur(input);

    expect(await screen.findByText('Email is required')).toBeTruthy();
    expect(field?.hasAttribute('data-field-touched')).toBe(true);
    expect(field?.hasAttribute('data-field-invalid')).toBe(true);
  });

  it('binds validation errors to the real input-text and textarea controls', async () => {
    cleanup();
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...formRendererBindings, buttonRenderer]));

    render(
      <SchemaRenderer
        schemaUrl="test://form/validation-ui"
        schema={{
          type: 'form',
          data: {
            title: '',
            notes: '',
          },
          submitAction: {
            action: 'ajax',
            args: {
              url: '/api/post',
              method: 'post',
            },
          },
          body: [
            {
              type: 'input-text',
              name: 'title',
              label: 'Title',
              required: true,
            },
            {
              type: 'textarea',
              name: 'notes',
              label: 'Notes',
              required: true,
            },
          ],
          actions: [
            {
              type: 'button',
              label: 'Submit post',
              onClick: {
                action: 'submitForm',
              },
            },
          ],
        }}
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    fireEvent.click(screen.getByText('Submit post'));

    await screen.findByText('Title is required');
    await screen.findByText('Notes is required');

    const titleInput = screen.getByRole('textbox', { name: 'Title' });
    const notesTextarea = screen.getByRole('textbox', { name: 'Notes' });

    // plan 2026-09-28-4: FieldFrame error ids are instance-unique (cid
    // suffix); assert the describedby chain resolves to the real error
    // elements instead of literal ids.
    const titleError = screen.getByText('Title is required');
    const notesError = screen.getByText('Notes is required');
    expect(titleInput.getAttribute('aria-describedby')).toBe(titleError.id);
    expect(titleInput.getAttribute('aria-errormessage')).toBe(titleError.id);
    expect(notesTextarea.getAttribute('aria-describedby')).toBe(notesError.id);
    expect(notesTextarea.getAttribute('aria-errormessage')).toBe(notesError.id);
  });

  it('keeps form semantic markers free of implicit layout classes', () => {
    cleanup();
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...formRendererBindings, buttonRenderer]));

    const { container } = render(
      <SchemaRenderer
        schemaUrl="test://form/validation-ui"
        schema={{
          type: 'form',
          body: [{ type: 'input-text', name: 'email', label: 'Email' }],
          actions: [{ type: 'button', label: 'Submit' }],
        }}
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    const form = container.querySelector('section.nop-form');
    expect(form).toBeTruthy();
    expect(form?.className).toBe('nop-form');
    expect(form?.querySelector('[data-slot="form-body"]')).toBeTruthy();
    expect(form?.querySelector('[data-slot="form-actions"]')).toBeTruthy();
  });

  it('omits the actions slot when no actions region is present', () => {
    cleanup();
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...formRendererBindings, buttonRenderer]));

    const { container } = render(
      <SchemaRenderer
        schemaUrl="test://form/validation-ui"
        schema={{
          type: 'form',
          body: [{ type: 'input-text', name: 'email', label: 'Email' }],
        }}
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    const form = container.querySelector('section.nop-form');
    expect(form).toBeTruthy();
    expect(form?.querySelector('[data-slot="form-body"]')).toBeTruthy();
    expect(form?.querySelector('[data-slot="form-actions"]')).toBeNull();
  });

  it('supports visited-only error visibility without changing validation timing', async () => {
    cleanup();
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...formRendererBindings, buttonRenderer]));

    render(
      <SchemaRenderer
        schemaUrl="test://form/validation-ui"
        schema={{
          type: 'form',
          validateOn: 'submit',
          showErrorOn: 'visited',
          data: {
            email: '',
          },
          submitAction: {
            action: 'ajax',
            args: {
              url: '/api/email',
              method: 'post',
            },
          },
          body: [
            {
              type: 'input-email',
              name: 'email',
              label: 'Email',
              required: true,
            },
          ],
          actions: [
            {
              type: 'button',
              label: 'Submit email',
              onClick: {
                action: 'submitForm',
              },
            },
          ],
        }}
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    expect(screen.queryByText('Email is required')).toBeNull();

    fireEvent.click(screen.getByText('Submit email'));
    expect(screen.queryByText('Email is required')).toBeNull();

    fireEvent.focus(screen.getByLabelText(/Email/));

    expect(await screen.findByText('Email is required')).toBeTruthy();
    expect(submitCalls).toHaveLength(0);
  });

  it('supports dirty-based field visibility override', async () => {
    cleanup();
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...formRendererBindings, buttonRenderer]));

    render(
      <SchemaRenderer
        schemaUrl="test://form/validation-ui"
        schema={{
          type: 'form',
          validateOn: ['blur', 'change', 'submit'],
          showErrorOn: 'submit',
          data: {
            email: '',
          },
          body: [
            {
              type: 'input-email',
              name: 'email',
              label: 'Email',
              minLength: 5,
              showErrorOn: 'dirty',
            },
          ],
        }}
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    const input = screen.getByLabelText(/Email/);
    fireEvent.blur(input);
    expect(screen.queryByText('Email must be at least 5 characters')).toBeNull();

    fireEvent.change(input, { target: { value: 'a' } });

    expect(await screen.findByText('Email must be at least 5 characters')).toBeTruthy();
  });

  it('respects submit-only validation policy until form submission', async () => {
    cleanup();
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...formRendererBindings, buttonRenderer]));

    render(
      <SchemaRenderer
        schemaUrl="test://form/validation-ui"
        schema={{
          type: 'form',
          validateOn: 'submit',
          data: {
            email: '',
          },
          submitAction: {
            action: 'ajax',
            args: {
              url: '/api/email',
              method: 'post',
            },
          },
          body: [
            {
              type: 'input-email',
              name: 'email',
              label: 'Email',
              required: true,
            },
          ],
          actions: [
            {
              type: 'button',
              label: 'Submit email',
              onClick: {
                action: 'submitForm',
              },
            },
          ],
        }}
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    const input = screen.getByLabelText(/Email/);
    fireEvent.focus(input);

    await waitFor(() => {
      expect(screen.queryByText('Email is required')).toBeNull();
    });

    fireEvent.click(screen.getByText('Submit email'));

    expect(await screen.findByText('Email is required')).toBeTruthy();
    fireEvent.focus(input);
    await waitFor(() => {
      expect(screen.getByText('Email is required')).toBeTruthy();
    });
    expect(submitCalls).toHaveLength(0);
  });

  it('respects field-level change validation override', async () => {
    cleanup();
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...formRendererBindings, buttonRenderer]));

    render(
      <SchemaRenderer
        schemaUrl="test://form/validation-ui"
        schema={{
          type: 'form',
          validateOn: 'submit',
          data: {
            email: '',
          },
          body: [
            {
              type: 'input-email',
              name: 'email',
              label: 'Email',
              required: true,
              validateOn: ['change', 'submit'],
            },
          ],
        }}
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    const input = screen.getByLabelText(/Email/);
    fireEvent.blur(input);
    expect(screen.queryByText('Email is required')).toBeNull();

    fireEvent.change(input, { target: { value: 'a@example.com' } });

    await waitFor(() => {
      expect(screen.queryByText('Email is required')).toBeNull();
    });
  });

  it('validates page-owned root fields outside form on blur', async () => {
    cleanup();
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([
      ...basicRendererBindings,
      ...formRendererBindings,
    ]));

    render(
      <SchemaRenderer
        schemaUrl="test://page/validation-ui"
        schema={{
          type: 'page',
          body: [
            {
              type: 'input-email',
              name: 'email',
              label: 'Email',
              required: true,
            },
          ],
        }}
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    const input = screen.getByLabelText(/Email/);
    fireEvent.focus(input);
    fireEvent.blur(input);

    expect(await screen.findByText('Email is required')).toBeTruthy();
  });

  it('adds required and alert semantics to radio-group async errors', async () => {
    cleanup();
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...formRendererBindings]));

    render(
      <SchemaRenderer
        schemaUrl="test://form/validation-ui#radio-aria"
        schema={{
          type: 'form',
          body: [
            {
              type: 'radio-group',
              name: 'status',
              label: 'Status',
              required: true,
              optionsSourceState: { status: 'error', error: 'Failed to load choices' },
              options: [],
            },
          ],
        }}
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    const group = document.querySelector('[data-slot="radio-group-options"]');
    expect(group?.getAttribute('aria-required')).toBe('true');
    expect(document.querySelector('[data-slot="radio-group-error"]')?.getAttribute('role')).toBe('alert');
  });

  it('adds group semantics to checkbox-group roots', () => {
    cleanup();
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...formRendererBindings]));

    render(
      <SchemaRenderer
        schemaUrl="test://form/validation-ui#checkbox-group-aria"
        schema={{
          type: 'form',
          body: [
            {
              type: 'checkbox-group',
              name: 'tags',
              label: 'Tags',
              required: true,
              options: [{ label: 'Stable', value: 'stable' }],
            },
          ],
        }}
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    const group = document.querySelector('[data-slot="checkbox-group-wrapper"]');
    expect(group?.getAttribute('role')).toBe('group');
    expect(group?.getAttribute('aria-required')).toBe('true');
  });
});
