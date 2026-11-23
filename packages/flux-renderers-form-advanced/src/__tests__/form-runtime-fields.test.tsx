import React from 'react';
import { describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createFormulaCompiler } from '@nop-chaos/flux-formula';
import { initFluxI18n, resetFluxI18n } from '@nop-chaos/flux-i18n';
import { createSchemaRenderer, toRendererBindings } from '@nop-chaos/flux-react';
import { formRendererBindings } from '@nop-chaos/flux-renderers-form';
import { formAdvancedRendererBindings } from '../index.js';
import { buttonRenderer, env, submitCalls } from '../test-support.js';
import { installFormAdvancedTestHooks } from '../test-support.js';

installFormAdvancedTestHooks();

const allFormDefs = [...formRendererBindings, ...formAdvancedRendererBindings];

resetFluxI18n();
initFluxI18n({ lng: 'en-US', fallbackLng: 'en-US' });

describe('formRendererBindings - runtime-registered composite fields', () => {
  it('validates a runtime-registered complex field and blocks submit', async () => {
    cleanup();
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...allFormDefs, buttonRenderer]));

    render(
      <SchemaRenderer
        schemaUrl="test://flux-renderers-form-advanced/__tests__/form-runtime-fields.test.tsx#1"
        schema={{
          type: 'form',
          showErrorOn: 'submit',
          data: {
            tags: [],
          },
          submitAction: {
            action: 'ajax',
            args: {
              url: '/api/tags',
              method: 'post',
            },
          },
          body: [
            {
              type: 'tag-list',
              name: 'tags',
              label: 'Tag List',
              required: true,
              tags: ['alpha', 'beta'],
            },
          ],
          actions: [
            {
              type: 'button',
              label: 'Submit tags',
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

    fireEvent.click(screen.getByText('Submit tags'));

    await waitFor(() => {
      expect(submitCalls).toHaveLength(0);
    });
    expect(screen.getByText('Tag List is required')).toBeTruthy();
    expect(document.querySelector('[data-slot="field-control"]')).toBeTruthy();
    expect(submitCalls).toHaveLength(0);

    fireEvent.click(screen.getByText('alpha'));

    await waitFor(() => {
      expect(screen.queryByText('Tag List is required')).toBeNull();
    });

    fireEvent.click(screen.getByText('Submit tags'));

    await waitFor(() => {
      expect(submitCalls).toHaveLength(1);
    });

    expect(submitCalls[0]).toMatchObject({ tags: ['alpha'] });
  });

  it('submits and validates a runtime-registered key-value editor', async () => {
    cleanup();
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...allFormDefs, buttonRenderer]));

    render(
      <SchemaRenderer
        schemaUrl="test://flux-renderers-form-advanced/__tests__/form-runtime-fields.test.tsx#2"
        schema={{
          type: 'form',
          showErrorOn: 'submit',
          data: {
            metadata: [],
          },
          submitAction: {
            action: 'ajax',
            args: {
              url: '/api/metadata',
              method: 'post',
            },
          },
          body: [
            {
              type: 'key-value',
              name: 'metadata',
              label: 'Metadata',
              addLabel: 'Add metadata entry',
            },
          ],
          actions: [
            {
              type: 'button',
              label: 'Submit metadata',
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

    fireEvent.click(screen.getByText('Submit metadata'));

    expect(await screen.findByText('Metadata must contain at least 1 item(s)')).toBeTruthy();
    expect(document.querySelector('[data-slot="field-control"]')).toBeTruthy();
    expect(submitCalls).toHaveLength(0);

    const firstMetadataCall = submitCalls.length;

    fireEvent.click(screen.getByText('Add metadata entry'));
    fireEvent.change(screen.getByPlaceholderText('Key'), { target: { value: 'env' } });
    fireEvent.click(screen.getByText('Submit metadata'));

    expect(await screen.findByText('Entry 1 value is required')).toBeTruthy();
    expect(submitCalls).toHaveLength(firstMetadataCall);

    fireEvent.change(screen.getByPlaceholderText('Value'), { target: { value: 'prod' } });
    fireEvent.click(screen.getByText('Submit metadata'));

    await waitFor(() => {
      expect(submitCalls).toHaveLength(1);
    });

    expect(submitCalls[0]).toMatchObject({
      metadata: [{ key: 'env', value: 'prod' }],
    });
  });

  it('renders child validation state for runtime-registered key-value cells', async () => {
    cleanup();
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...allFormDefs, buttonRenderer]));

    render(
      <SchemaRenderer
        schemaUrl="test://flux-renderers-form-advanced/__tests__/form-runtime-fields.test.tsx#3"
        schema={{
          type: 'form',
          showErrorOn: ['touched', 'dirty', 'submit'],
          data: {
            metadata: [{ key: '', value: '' }],
          },
          body: [
            {
              type: 'key-value',
              name: 'metadata',
              label: 'Metadata',
            },
          ],
        }}
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    const keyInput = screen.getByPlaceholderText('Key');
    const valueInput = screen.getByPlaceholderText('Value');
    const keyField = keyInput.closest('div');
    const valueField = valueInput.closest('div');

    fireEvent.change(valueInput, { target: { value: 'prod' } });
    fireEvent.focus(keyInput);
    fireEvent.blur(keyInput);

    expect(await screen.findByText('Entry 1 key is required')).toBeTruthy();
    expect(keyField?.hasAttribute('data-child-field-visited')).toBe(true);
    expect(keyField?.hasAttribute('data-child-field-touched')).toBe(true);
    expect(keyField?.hasAttribute('data-child-field-invalid')).toBe(true);
    expect(valueField?.hasAttribute('data-child-field-invalid')).toBe(false);

    fireEvent.change(keyInput, { target: { value: 'env' } });

    await waitFor(() => {
      expect(screen.queryByText('Entry 1 key is required')).toBeNull();
    });

    await waitFor(() => {
      expect((keyInput as HTMLInputElement).value).toBe('env');
    });
    expect(valueField?.hasAttribute('data-child-field-dirty')).toBe(true);
  });

  it('submits and validates a runtime-registered array editor', async () => {
    cleanup();
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...allFormDefs, buttonRenderer]));

    render(
      <SchemaRenderer
        schemaUrl="test://flux-renderers-form-advanced/__tests__/form-runtime-fields.test.tsx#4"
        schema={{
          type: 'form',
          showErrorOn: 'submit',
          data: {
            reviewers: [],
          },
          submitAction: {
            action: 'ajax',
            args: {
              url: '/api/reviewers',
              method: 'post',
            },
          },
          body: [
            {
              type: 'array-editor',
              name: 'reviewers',
              label: 'Reviewers',
              itemLabel: 'Reviewer',
            },
          ],
          actions: [
            {
              type: 'button',
              label: 'Submit reviewers',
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

    fireEvent.click(screen.getByText('Submit reviewers'));

    expect(await screen.findByText('Reviewers must contain at least 1 item(s)')).toBeTruthy();
    expect(document.querySelector('[data-slot="field-control"]')).toBeTruthy();
    expect(submitCalls).toHaveLength(0);

    const firstReviewerCall = submitCalls.length;

    fireEvent.click(screen.getByText('Add item'));
    fireEvent.change(screen.getByPlaceholderText('Reviewer 1'), { target: { value: 'alice' } });
    fireEvent.click(screen.getByText('Submit reviewers'));

    await waitFor(() => {
      expect(submitCalls).toHaveLength(firstReviewerCall + 1);
    });

    expect(Array.isArray(submitCalls[0].reviewers)).toBe(true);
    expect(submitCalls[0].reviewers[0]).toMatchObject({ value: 'alice' });
  });

  it('tracks runtime-registered array editor child interaction state', async () => {
    cleanup();
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([...allFormDefs, buttonRenderer]));

    render(
      <SchemaRenderer
        schemaUrl="test://flux-renderers-form-advanced/__tests__/form-runtime-fields.test.tsx#5"
        schema={{
          type: 'form',
          showErrorOn: ['touched', 'submit'],
          data: {
            reviewers: [{ value: '' }],
          },
          body: [
            {
              type: 'array-editor',
              name: 'reviewers',
              label: 'Reviewers',
              itemLabel: 'Reviewer',
            },
          ],
        }}
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    fireEvent.focus(screen.getByPlaceholderText('Reviewer 1'));
    fireEvent.blur(screen.getByPlaceholderText('Reviewer 1'));
    fireEvent.change(screen.getByPlaceholderText('Reviewer 1'), { target: { value: 'alice' } });
    fireEvent.change(screen.getByPlaceholderText('Reviewer 1'), { target: { value: '' } });

    const childField = screen.getByPlaceholderText('Reviewer 1').closest('div');

    await waitFor(() => {
      expect(childField?.hasAttribute('data-child-field-visited')).toBe(true);
      expect(childField?.hasAttribute('data-child-field-touched')).toBe(true);
      expect(childField?.hasAttribute('data-child-field-dirty')).toBe(true);
      expect(childField?.hasAttribute('data-child-field-invalid')).toBe(false);
    });
  });
});
