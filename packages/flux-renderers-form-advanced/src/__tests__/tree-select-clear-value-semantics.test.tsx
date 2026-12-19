import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createFormulaCompiler } from '@nop-chaos/flux-formula';
import { createSchemaRenderer, toRendererBindings } from '@nop-chaos/flux-react';
import { basicRendererBindings } from '@nop-chaos/flux-renderers-basic';
import { formRendererBindings } from '@nop-chaos/flux-renderers-form';
import { formAdvancedRendererBindings } from '../index.js';
import { env, formStateProbeRenderer } from '../test-support.js';
import { installFormAdvancedTestHooks } from '../test-support.js';

installFormAdvancedTestHooks();

afterEach(() => {
  cleanup();
});

const formulaCompiler = createFormulaCompiler();

const treeOptions = [
  {
    label: 'Fruit',
    value: 'fruit',
    children: [
      { label: 'Apple', value: 'apple' },
      { label: 'Banana', value: 'banana' },
    ],
  },
];

function renderSchema(schema: object, schemaUrl: string) {
  const SchemaRenderer = createSchemaRenderer(toRendererBindings([
    ...basicRendererBindings,
    ...formRendererBindings,
    ...formAdvancedRendererBindings,
    formStateProbeRenderer,
  ]));
  return render(
    <SchemaRenderer
      schemaUrl={schemaUrl}
      schema={schema as any}
      env={env}
      formulaCompiler={formulaCompiler}
    />,
  );
}

function formStateText(path: string): string {
  return screen.getByTestId(`form-state:${path}`).textContent ?? '';
}

// Contract alignment: the tree-select clear button and the component:clear
// handle must write the SAME empty-value semantics into the form model.
// Single-select clears to undefined (probe renders `null`), multi-select to [].
describe('tree-select clear value semantics (clear button vs component:clear)', () => {
  it('clear button writes undefined for single-select, matching component:clear', async () => {
    renderSchema(
      {
        type: 'form',
        id: 'f',
        data: { pick: 'apple' },
        body: [
          {
            type: 'tree-select',
            id: 'ts',
            name: 'pick',
            label: 'Pick',
            treeMode: 'single',
            clearable: true,
            options: treeOptions,
          },
          { type: 'form-state-probe', name: 'pick' },
        ],
      },
      'test://tree-select-clear-value-semantics#button',
    );

    await waitFor(() => expect(formStateText('pick')).toBe('"apple"'));

    const clearButton = document.querySelector<HTMLButtonElement>('button[aria-label="Clear"]');
    expect(clearButton).toBeTruthy();
    fireEvent.click(clearButton!);

    await waitFor(() => expect(formStateText('pick')).toBe('null'));
  });

  it('component:clear writes undefined for single-select — both channels converge', async () => {
    renderSchema(
      {
        type: 'form',
        id: 'f',
        data: { pick: 'apple' },
        body: [
          {
            type: 'tree-select',
            id: 'ts',
            name: 'pick',
            label: 'Pick',
            treeMode: 'single',
            options: treeOptions,
          },
          {
            type: 'button',
            label: 'ClearBtn',
            onClick: { action: 'component:clear', componentId: 'ts' },
          },
          { type: 'form-state-probe', name: 'pick' },
        ],
      },
      'test://tree-select-clear-value-semantics#handle',
    );

    await waitFor(() => expect(formStateText('pick')).toBe('"apple"'));

    fireEvent.click(screen.getByText('ClearBtn'));
    await waitFor(() => expect(formStateText('pick')).toBe('null'));
  });

  it('clear button empties multi-select to [] like component:clear', async () => {
    renderSchema(
      {
        type: 'form',
        id: 'f',
        data: { picks: ['apple'] },
        body: [
          {
            type: 'tree-select',
            id: 'ts',
            name: 'picks',
            label: 'Picks',
            treeMode: 'checkbox',
            clearable: true,
            options: treeOptions,
          },
          { type: 'form-state-probe', name: 'picks' },
        ],
      },
      'test://tree-select-clear-value-semantics#multi',
    );

    await waitFor(() => expect(formStateText('picks')).toBe('["apple"]'));

    const clearButton = document.querySelector<HTMLButtonElement>('button[aria-label="Clear"]');
    expect(clearButton).toBeTruthy();
    fireEvent.click(clearButton!);

    await waitFor(() => expect(formStateText('picks')).toBe('[]'));
  });
});
