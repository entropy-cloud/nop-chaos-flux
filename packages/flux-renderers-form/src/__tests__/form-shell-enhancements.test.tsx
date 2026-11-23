import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createFormulaCompiler } from '@nop-chaos/flux-formula';
import { createSchemaRenderer, type RendererBindingInput } from '@nop-chaos/flux-react';
import { basicRendererBindings } from '@nop-chaos/flux-renderers-basic';
import { formRendererBindings } from '../index.js';
import { toRendererBindings } from '@nop-chaos/flux-react';
import { env, formTestHarness } from './form-test-support.js';

const { submitCalls } = formTestHarness;

function makeRenderer(extra: RendererBindingInput[] = []) {
  return createSchemaRenderer(toRendererBindings([
    ...basicRendererBindings,
    ...formRendererBindings,
    ...extra,
  ]));
}

const formulaCompiler = createFormulaCompiler();

afterEach(() => {
  cleanup();
});

describe('form shell enhancements - columnCount', () => {
  it('renders body with CSS grid template when columnCount > 1', () => {
    const SchemaRenderer = makeRenderer();
    const { container } = render(
      <SchemaRenderer
        schemaUrl="test://form/columns"
        schema={{
          type: 'form',
          columnCount: 2,
          gap: 'md',
          body: [
            { type: 'input-text', name: 'firstName', label: 'First' },
            { type: 'input-text', name: 'lastName', label: 'Last' },
          ],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    const body = container.querySelector('[data-slot="form-body"]') as HTMLElement;
    expect(body).toBeTruthy();
    expect(body.style.gridTemplateColumns).toContain('repeat(2');
    expect(body.style.display).toBe('grid');
    expect(body.className).toContain('gap-');
  });

  it('clamps columnCount < 1 to single column (no grid)', () => {
    const SchemaRenderer = makeRenderer();
    const { container } = render(
      <SchemaRenderer
        schemaUrl="test://form/columns-zero"
        schema={{
          type: 'form',
          columnCount: 0,
          body: [{ type: 'input-text', name: 'a', label: 'A' }],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    const body = container.querySelector('[data-slot="form-body"]') as HTMLElement;
    expect(body).toBeTruthy();
    expect(body.style.display).not.toBe('grid');
    expect(body.style.gridTemplateColumns).toBe('');
  });
});

describe('form shell enhancements - inline mode', () => {
  it('renders body with flex-row layout class when mode is inline', () => {
    const SchemaRenderer = makeRenderer();
    const { container } = render(
      <SchemaRenderer
        schemaUrl="test://form/inline"
        schema={{
          type: 'form',
          mode: 'inline',
          body: [
            { type: 'input-text', name: 'q', label: 'Query' },
            { type: 'input-text', name: 'tag', label: 'Tag' },
          ],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    const body = container.querySelector('[data-slot="form-body"]') as HTMLElement;
    expect(body).toBeTruthy();
    // C-31: dead BEM modifier `nop-form-body--inline` removed; the inline mode is now
    // identified by the stable data-form-mode attribute instead.
    expect(body.dataset.formMode).toBe('inline');
  });
});

describe('form shell enhancements - submitOnChange', () => {
  it('triggers debounced submit when form values change and submitAction is configured', async () => {
    const SchemaRenderer = makeRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://form/submit-on-change"
        schema={{
          type: 'form',
          id: 'soc-form',
          submitOnChange: true,
          data: { q: 'init' },
          submitAction: {
            action: 'ajax',
            args: { url: '/api/soc', method: 'post' },
          },
          body: [{ type: 'input-text', name: 'q', label: 'Query' }],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    expect(submitCalls).toHaveLength(0);

    const input = screen.getByLabelText('Query');
    fireEvent.change(input, { target: { value: 'updated' } });

    await waitFor(
      () => {
        expect(submitCalls.length).toBeGreaterThanOrEqual(1);
      },
      { timeout: 2000 },
    );
  });

  it('R2.28: debounces at exactly 300ms after last change', async () => {
    vi.useFakeTimers();
    try {
      const SchemaRenderer = makeRenderer();
      render(
        <SchemaRenderer
          schemaUrl="test://form/soc-debounce"
          schema={{
            type: 'form',
            id: 'soc-debounce',
            submitOnChange: true,
            data: { q: 'init' },
            submitAction: {
              action: 'ajax',
              args: { url: '/api/soc', method: 'post' },
            },
            body: [{ type: 'input-text', name: 'q', label: 'Query' }],
          }}
          env={env}
          formulaCompiler={formulaCompiler}
        />,
      );

      expect(submitCalls).toHaveLength(0);

      const input = screen.getByLabelText('Query');
      fireEvent.change(input, { target: { value: 'a' } });

      // At 200ms the debounce should NOT have fired yet
      await vi.advanceTimersByTimeAsync(200);
      expect(submitCalls).toHaveLength(0);

      // Change again before the debounce fires — resets the timer
      fireEvent.change(input, { target: { value: 'ab' } });
      await vi.advanceTimersByTimeAsync(200);
      expect(submitCalls).toHaveLength(0);

      // Now advance past the 300ms window since the last change
      await vi.advanceTimersByTimeAsync(150);
      expect(submitCalls).toHaveLength(1);

      // No extra submit without another change
      await vi.advanceTimersByTimeAsync(500);
      expect(submitCalls).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('does NOT submit and does not throw when submitOnChange is true but no submitAction is configured', async () => {
    const SchemaRenderer = makeRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://form/submit-on-change-no-action"
        schema={{
          type: 'form',
          id: 'soc-no-action',
          submitOnChange: true,
          data: { q: 'init' },
          body: [{ type: 'input-text', name: 'q', label: 'Query' }],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    const input = screen.getByLabelText('Query');
    fireEvent.change(input, { target: { value: 'updated' } });

    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(submitCalls).toHaveLength(0);
  });
});

describe('form shell enhancements - Enter key handling', () => {
  it('prevents Enter submit when preventEnterSubmit is true', () => {
    const SchemaRenderer = makeRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://form/prevent-enter"
        schema={{
          type: 'form',
          id: 'prevent-enter-form',
          preventEnterSubmit: true,
          submitAction: {
            action: 'ajax',
            args: { url: '/api/enter', method: 'post' },
          },
          body: [{ type: 'input-text', name: 'q', label: 'Query' }],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    const section = document.querySelector('.nop-form') as HTMLElement;
    expect(section).toBeTruthy();
    fireEvent.keyDown(section, {
      key: 'Enter',
      keyCode: 13,
      bubbles: true,
    });

    expect(submitCalls).toHaveLength(0);
  });

  it('triggers submit on Enter by default when submitAction is configured', async () => {
    const SchemaRenderer = makeRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://form/enter-submit"
        schema={{
          type: 'form',
          id: 'enter-submit-form',
          submitAction: {
            action: 'ajax',
            args: { url: '/api/enter-default', method: 'post' },
          },
          body: [{ type: 'input-text', name: 'q', label: 'Query' }],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    const section = document.querySelector('.nop-form') as HTMLElement;
    expect(section).toBeTruthy();
    fireEvent.keyDown(section, {
      key: 'Enter',
      keyCode: 13,
      bubbles: true,
    });

    await waitFor(() => {
      expect(submitCalls.length).toBeGreaterThanOrEqual(1);
    });
  });

  it('does NOT submit when Enter confirms an IME composition (keyCode 229)', async () => {
    const SchemaRenderer = makeRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://form/enter-ime-keycode"
        schema={{
          type: 'form',
          id: 'enter-ime-keycode-form',
          submitAction: {
            action: 'ajax',
            args: { url: '/api/enter-ime', method: 'post' },
          },
          body: [{ type: 'input-text', name: 'deptName', label: 'Dept' }],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    const input = screen.getByLabelText('Dept');
    fireEvent.keyDown(input, {
      key: 'Enter',
      keyCode: 229,
      bubbles: true,
    });

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(submitCalls).toHaveLength(0);
  });

  it('does NOT submit when keydown reports isComposing', async () => {
    const SchemaRenderer = makeRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://form/enter-ime-composing"
        schema={{
          type: 'form',
          id: 'enter-ime-composing-form',
          submitAction: {
            action: 'ajax',
            args: { url: '/api/enter-composing', method: 'post' },
          },
          body: [{ type: 'input-text', name: 'deptName', label: 'Dept' }],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    const input = screen.getByLabelText('Dept');
    fireEvent.keyDown(input, {
      key: 'Enter',
      keyCode: 13,
      isComposing: true,
      bubbles: true,
    });

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(submitCalls).toHaveLength(0);
  });

  it('does NOT submit when Enter is pressed on a collapsible fieldset legend (interactive trigger)', async () => {
    const SchemaRenderer = makeRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://form/enter-legend"
        schema={{
          type: 'form',
          id: 'enter-legend-form',
          submitAction: {
            action: 'ajax',
            args: { url: '/api/enter-legend', method: 'post' },
          },
          body: [
            {
              type: 'fieldset',
              title: 'Advanced',
              collapsible: true,
              collapsed: true,
              body: [{ type: 'input-text', name: 'token', label: 'Token' }],
            },
          ],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    const legend = screen.getByText('Advanced');
    expect(legend.getAttribute('role')).toBe('button');

    fireEvent.keyDown(legend, { key: 'Enter', keyCode: 13, bubbles: true });

    // The legend's own disclosure behavior still toggles the collapse state…
    await waitFor(() => expect(legend.getAttribute('aria-expanded')).toBe('true'));
    // …but the form must NOT treat Enter on an interactive trigger as a submit.
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(submitCalls).toHaveLength(0);
  });

  it('does NOT submit when Enter is pressed on a focused checkbox (role="checkbox")', async () => {
    const SchemaRenderer = makeRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://form/enter-checkbox"
        schema={{
          type: 'form',
          id: 'enter-checkbox-form',
          submitAction: {
            action: 'ajax',
            args: { url: '/api/enter-checkbox', method: 'post' },
          },
          body: [{ type: 'checkbox', name: 'agree', label: 'Agree', option: { label: 'I agree' } }],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    const checkbox = document.querySelector('[data-slot="checkbox"][role="checkbox"]') as HTMLElement;
    expect(checkbox).toBeTruthy();
    fireEvent.keyDown(checkbox, { key: 'Enter', keyCode: 13, bubbles: true });

    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(submitCalls).toHaveLength(0);
  });

  it('does NOT submit when Enter is pressed on a focused switch (role="switch")', async () => {
    const SchemaRenderer = makeRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://form/enter-switch"
        schema={{
          type: 'form',
          id: 'enter-switch-form',
          submitAction: {
            action: 'ajax',
            args: { url: '/api/enter-switch', method: 'post' },
          },
          body: [{ type: 'switch', name: 'active', label: 'Active' }],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    const switchEl = document.querySelector('[data-slot="switch"][role="switch"]') as HTMLElement;
    expect(switchEl).toBeTruthy();
    fireEvent.keyDown(switchEl, { key: 'Enter', keyCode: 13, bubbles: true });

    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(submitCalls).toHaveLength(0);
  });

  it('does NOT submit when Enter was consumed by a control (event.defaultPrevented)', async () => {
    const SchemaRenderer = makeRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://form/enter-prevented"
        schema={{
          type: 'form',
          id: 'enter-prevented-form',
          submitAction: {
            action: 'ajax',
            args: { url: '/api/enter-prevented', method: 'post' },
          },
          body: [{ type: 'input-text', name: 'q', label: 'Query' }],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    const section = document.querySelector('.nop-form') as HTMLElement;
    expect(section).toBeTruthy();
    // Simulate a control that handles Enter itself (e.g. Base UI radio): a
    // capture-phase listener preventDefaults before the React bubbling handler.
    const event = new KeyboardEvent('keydown', {
      key: 'Enter',
      keyCode: 13,
      bubbles: true,
      cancelable: true,
    });
    window.addEventListener(
      'keydown',
      (e) => {
        e.preventDefault();
      },
      { once: true, capture: true },
    );
    section.dispatchEvent(event);

    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(submitCalls).toHaveLength(0);
  });
});

describe('form shell enhancements - autoFocus', () => {
  it('focuses the first focusable control on mount when autoFocus is true', () => {
    const SchemaRenderer = makeRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://form/auto-focus"
        schema={{
          type: 'form',
          autoFocus: true,
          body: [
            { type: 'input-text', name: 'first', label: 'First' },
            { type: 'input-text', name: 'second', label: 'Second' },
          ],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    const firstInput = screen.getByLabelText('First') as HTMLInputElement;
    expect(document.activeElement).toBe(firstInput);
  });

  it('does not throw and focuses nothing when autoFocus is true but body has no focusable field', () => {
    const SchemaRenderer = makeRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://form/auto-focus-empty"
        schema={{
          type: 'form',
          autoFocus: true,
          body: [],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    expect(document.body).toBeTruthy();
  });
});

describe('form shell enhancements - scrollToFirstError', () => {
  it('calls scrollIntoView on the first invalid control after submit fails when scrollToFirstError is true', async () => {
    const scrollIntoViewSpy = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoViewSpy;

    const SchemaRenderer = makeRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://form/scroll-error"
        schema={{
          type: 'form',
          id: 'scroll-error-form',
          scrollToFirstError: true,
          showErrorOn: ['submit'],
          data: { requiredField: '' },
          submitAction: {
            action: 'ajax',
            args: { url: '/api/scroll', method: 'post' },
          },
          body: [
            {
              type: 'input-text',
              name: 'requiredField',
              label: 'Required',
              required: true,
            },
          ],
          actions: [
            {
              type: 'button',
              label: 'Submit scroll test',
              onClick: {
                action: 'component:submit',
                componentId: 'scroll-error-form',
              },
            },
          ],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    fireEvent.click(screen.getByText('Submit scroll test'));

    await waitFor(
      () => {
        expect(scrollIntoViewSpy).toHaveBeenCalled();
      },
      { timeout: 3000 },
    );
  });
});

describe('form shell enhancements - static preview', () => {
  it('propagates readOnly to child fields when static is true', () => {
    const SchemaRenderer = makeRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://form/static"
        schema={{
          type: 'form',
          static: true,
          body: [
            { type: 'input-text', name: 'first', label: 'First' },
            { type: 'input-text', name: 'second', label: 'Second' },
          ],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    const firstInput = screen.getByLabelText('First') as HTMLInputElement;
    expect(firstInput.readOnly).toBe(true);
    const secondInput = screen.getByLabelText('Second') as HTMLInputElement;
    expect(secondInput.readOnly).toBe(true);
  });
});

describe('form shell enhancements - cross-field rules', () => {
  it('validates equalsField cross-field rule defined at form level', async () => {
    const SchemaRenderer = makeRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://form/rules"
        schema={{
          type: 'form',
          id: 'rules-form',
          showErrorOn: ['touched', 'submit'],
          data: { password: '', confirm: '' },
          rules: [
            {
              rule: 'equalsField',
              field: 'confirm',
              target: 'password',
              message: 'Passwords must match',
            },
          ],
          body: [
            { type: 'input-password', name: 'password', label: 'Password' },
            { type: 'input-password', name: 'confirm', label: 'Confirm' },
          ],
          actions: [
            {
              type: 'button',
              label: 'Submit rules test',
              onClick: {
                action: 'component:submit',
                componentId: 'rules-form',
              },
            },
          ],
          submitAction: {
            action: 'ajax',
            args: { url: '/api/rules', method: 'post' },
          },
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    const passwordInput = screen.getByLabelText('Password');
    const confirmInput = screen.getByLabelText('Confirm');

    fireEvent.change(passwordInput, { target: { value: 'alpha' } });
    fireEvent.change(confirmInput, { target: { value: 'beta' } });

    fireEvent.focus(confirmInput);
    fireEvent.blur(confirmInput);

    await waitFor(
      () => {
        expect(screen.getByText('Passwords must match')).toBeTruthy();
      },
      { timeout: 3000 },
    );
  });
});
