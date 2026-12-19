import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { formAdvancedRendererBindings } from '../index.js';
import { basicRendererBindings } from '@nop-chaos/flux-renderers-basic';
import { formRendererBindings } from '@nop-chaos/flux-renderers-form';
import { createSchemaRenderer, toRendererBindings } from '@nop-chaos/flux-react';
import { env, formStateProbeRenderer, formulaCompiler } from '../test-support.js';
import { installFormAdvancedTestHooks } from '../test-support.js';

installFormAdvancedTestHooks();

const allFormDefs = [...formRendererBindings, ...formAdvancedRendererBindings];

beforeEach(() => {
  cleanup();
});

afterEach(() => {
  cleanup();
});

function renderSchema(schema: object, url: string) {
  const SchemaRenderer = createSchemaRenderer(toRendererBindings([
    ...basicRendererBindings,
    ...allFormDefs,
    formStateProbeRenderer,
  ]));
  return render(
    <SchemaRenderer
      schemaUrl={url}
      schema={schema as never}
      env={env}
      formulaCompiler={formulaCompiler}
    />,
  );
}

function resolveFormState(testId: string): unknown {
  return JSON.parse(screen.getByTestId(testId).textContent ?? 'null') ?? null;
}

const ROWS = [
  { name: 'persisted', locked: 'true' },
  { name: 'new', locked: '' },
];

// E11 (flux-contract-alignment): removeWhen declares params
// ['record','index','value'] but the row scope extra payload only carried
// { index } — `record` was always undefined. These tests pin that
// `${record.<field>}` resolves against the current row object for each of
// the three renderers that declare the param list.
describe('removeWhen record param injection', () => {
  it('input-table: record resolves to the row object', async () => {
    renderSchema({
      type: 'form',
      id: 'f',
      data: { rows: ROWS },
      body: [
        {
          type: 'input-table',
          id: 't',
          name: 'rows',
          label: 'Rows',
          columns: [{ label: 'Name' }, { label: 'Locked' }],
          item: [
            { type: 'input-text', name: 'name', placeholder: 'Name' },
            { type: 'input-text', name: 'locked', placeholder: 'Locked' },
          ],
          removeWhen: '${record.locked !== "true"}',
        },
        { type: 'form-state-probe', name: 'rows' },
      ],
    }, 'test://remove-when-record-input-table');

    await waitFor(() => {
      expect(resolveFormState('form-state:rows')).toHaveLength(2);
    });

    const removeButtons = Array.from(
      document.querySelectorAll<HTMLButtonElement>('[data-slot="input-table-remove"]'),
    );
    expect(removeButtons).toHaveLength(2);
    expect(removeButtons[0].disabled).toBe(true);
    expect(removeButtons[1].disabled).toBe(false);
  });

  it('combo: record resolves to the row object', async () => {
    renderSchema({
      type: 'form',
      id: 'f',
      data: { lines: ROWS },
      body: [
        {
          type: 'combo',
          id: 'c',
          name: 'lines',
          label: 'Lines',
          items: [
            { type: 'input-text', name: 'name', placeholder: 'Name' },
            { type: 'input-text', name: 'locked', placeholder: 'Locked' },
          ],
          removeWhen: '${record.locked !== "true"}',
        },
        { type: 'form-state-probe', name: 'lines' },
      ],
    }, 'test://remove-when-record-combo');

    await waitFor(() => {
      expect(resolveFormState('form-state:lines')).toHaveLength(2);
    });

    const removeButtons = Array.from(
      document.querySelectorAll<HTMLButtonElement>('[data-slot="combo-remove"]'),
    );
    expect(removeButtons).toHaveLength(2);
    expect(removeButtons[0].disabled).toBe(true);
    expect(removeButtons[1].disabled).toBe(false);
  });

  it('array-field: record resolves to the item object', async () => {
    renderSchema({
      type: 'form',
      id: 'f',
      data: { rows: ROWS },
      body: [
        {
          type: 'array-field',
          id: 'a',
          name: 'rows',
          label: 'Rows',
          itemKind: 'object',
          item: [
            { type: 'input-text', name: 'name', placeholder: 'Name' },
            { type: 'input-text', name: 'locked', placeholder: 'Locked' },
          ],
          removeWhen: '${record.locked !== "true"}',
        },
        { type: 'form-state-probe', name: 'rows' },
      ],
    }, 'test://remove-when-record-array-field');

    await waitFor(() => {
      expect(resolveFormState('form-state:rows')).toHaveLength(2);
    });

    const removeButtons = Array.from(
      document.querySelectorAll<HTMLButtonElement>('[data-slot="array-field-item"] button'),
    );
    expect(removeButtons.length).toBe(2);
    expect(removeButtons[0].disabled).toBe(true);
    expect(removeButtons[1].disabled).toBe(false);
  });
});
