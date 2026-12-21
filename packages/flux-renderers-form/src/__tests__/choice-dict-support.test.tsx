import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, waitFor } from '@testing-library/react';
import { createSchemaRenderer } from '@nop-chaos/flux-react';
import { createFormulaCompiler } from '@nop-chaos/flux-formula';
import { basicRendererBindings } from '@nop-chaos/flux-renderers-basic';
import { formRendererBindings } from '../index.js';
import { toRendererBindings } from '@nop-chaos/flux-react';
import { env } from './form-test-support.js';

const SchemaRenderer = createSchemaRenderer(
  toRendererBindings([...basicRendererBindings, ...formRendererBindings]),
);
const formulaCompiler = createFormulaCompiler();

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function choiceForm(
  type: 'checkbox-group' | 'radio-group',
  dict: string,
  extra: Record<string, unknown> = {},
) {
  return {
    type: 'form',
    body: [{ type, name: 'choice', label: 'Choice', dict, ...extra }],
  };
}

function renderChoiceForm(schema: object, envOverride?: Record<string, unknown>) {
  return render(
    <SchemaRenderer
      schemaUrl="test://choice-dict-support"
      schema={schema as React.ComponentProps<typeof SchemaRenderer>['schema']}
      env={{ ...env, ...envOverride }}
      formulaCompiler={formulaCompiler}
    />,
  );
}

const CHOICE_TYPES = [
  { type: 'checkbox-group', slot: 'checkbox-group' },
  { type: 'radio-group', slot: 'radio-group' },
] as const;

describe.each(CHOICE_TYPES)('$type dict support', ({ type, slot }) => {
  it('loads options through env.loadDict', async () => {
    const loadDict = vi.fn(async (name: string) => ({
      name,
      options: [
        { label: 'Dict Alpha', value: 'alpha', code: 'ALPHA', description: 'Alpha option' },
        { label: 'Dict Beta', value: 'beta', code: 'BETA' },
      ],
    }));
    const { container } = renderChoiceForm(choiceForm(type, 'roles'), { loadDict });

    await waitFor(() => {
      expect(container.textContent).toContain('Dict Alpha');
      expect(container.textContent).toContain('Dict Beta');
    });
    expect(loadDict).toHaveBeenCalledWith('roles', expect.any(AbortSignal));
  });

  it('prefers dict options over inline options', async () => {
    const loadDict = vi.fn(async (name: string) => ({
      name,
      options: [{ label: 'Dict Option', value: 'dict' }],
    }));
    const { container } = renderChoiceForm(
      choiceForm(type, 'roles', {
        options: [{ label: 'Inline Option', value: 'inline' }],
      }),
      { loadDict },
    );

    await waitFor(() => {
      expect(container.textContent).toContain('Dict Option');
    });
    expect(container.textContent).not.toContain('Inline Option');
  });

  it('renders the error slot when its dict fails to load', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const loadDict = vi.fn(async () => {
      throw new Error('network down');
    });
    const { container } = renderChoiceForm(choiceForm(type, 'roles'), { loadDict });

    await waitFor(() => {
      const errorSlot = container.querySelector(`[data-slot="${slot}-error"]`);
      expect(errorSlot).toBeTruthy();
      expect(errorSlot?.getAttribute('role')).toBe('alert');
      expect(errorSlot?.textContent).toContain('Failed to load options.');
    });
    warnSpy.mockRestore();
  });

  it('renders the loading slot while a changed dict is loading', async () => {
    const loadDict = vi.fn(async (name: string, _signal?: AbortSignal) => {
      if (name === 'first') {
        return { name, options: [{ label: 'First Option', value: '1' }] };
      }
      return await new Promise<{ name: string; options: Array<{ label: string; value: string }> }>(
        () => undefined,
      );
    });

    const first = renderChoiceForm(choiceForm(type, 'first'), { loadDict });
    await waitFor(() => {
      expect(first.container.textContent).toContain('First Option');
    });

    first.rerender(
      <SchemaRenderer
        schemaUrl="test://choice-dict-support"
        schema={choiceForm(type, 'second') as React.ComponentProps<typeof SchemaRenderer>['schema']}
        env={{ ...env, loadDict }}
        formulaCompiler={formulaCompiler}
      />,
    );

    await waitFor(() => {
      expect(first.container.querySelector(`[data-slot="${slot}-loading"]`)).toBeTruthy();
    });
  });
});
