import React from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ScopeRef } from '@nop-chaos/flux-core';
import { createSchemaRenderer, toRendererBindings } from '@nop-chaos/flux-react';
import type { RendererBindingInput } from '@nop-chaos/flux-react';
import { useRenderScope } from '@nop-chaos/flux-react';
import { basicRendererBindings } from '@nop-chaos/flux-renderers-basic';
import { formRendererBindings } from '@nop-chaos/flux-renderers-form';
import { dataRendererBindings } from '@nop-chaos/flux-renderers-data';
import { formAdvancedRendererBindings } from '../index.js';
import {
  formStateProbeRenderer,
  formulaCompiler,
  installFormAdvancedTestHooks,
} from '../test-support.js';

installFormAdvancedTestHooks();

beforeEach(() => {
  cleanup();
});

afterEach(() => {
  cleanup();
});

// WI1 followups regression pin (Phase 2): the popup surface's `$_picker`
// state lives in a writable LocalCell. The probe publishes through the same
// fixed path names the binding protocol defines and exposes the cell-facing
// read surfaces the pins assert on.
type ScopeSubscribeDepsView = {
  subscribeDeps?: (
    options: { deps?: { paths: string[]; wildcard: boolean; broadAccess: boolean } },
    listener: () => void,
  ) => (() => void) | undefined;
};

function LocalsCellProbeRenderer() {
  const scope = useRenderScope();
  const [hits, setHits] = React.useState(0);
  React.useEffect(() => {
    const unsubscribe = (scope as ScopeRef & ScopeSubscribeDepsView).subscribeDeps?.(
      { deps: { paths: ['$_picker.selection'], wildcard: false, broadAccess: false } },
      () => setHits((current) => current + 1),
    );
    return () => unsubscribe?.();
  }, [scope]);
  const viaCell = scope.get('$_picker.selection');
  const ownKeys = Object.keys(scope.readOwn());
  return (
    <div>
      <pre data-testid="probe-cell-get">{JSON.stringify(viaCell ?? null)}</pre>
      <pre data-testid="probe-read-own-picker">{String(ownKeys.includes('$_picker'))}</pre>
      <pre data-testid="probe-sub-hits">{String(hits)}</pre>
      <button
        type="button"
        data-testid="probe-publish"
        onClick={() => {
          scope.update('$_picker.selection', ['c2']);
          scope.update('$_picker.rows', [{ id: 'c2', title: 'Gamma' }]);
        }}
      >
        publish
      </button>
    </div>
  );
}

const localsCellProbeRenderer: RendererBindingInput = {
  type: 'locals-cell-probe',
  component: LocalsCellProbeRenderer,
};

function renderProbeSchema() {
  const SchemaRenderer = createSchemaRenderer(
    toRendererBindings([
      ...basicRendererBindings,
      ...formRendererBindings,
      ...formAdvancedRendererBindings,
      ...dataRendererBindings,
      localsCellProbeRenderer,
      formStateProbeRenderer,
    ]),
  );
  return render(
    <SchemaRenderer
      schemaUrl="test://picker-locals-cell"
      schema={
        {
          type: 'form',
          id: 'f',
          data: { owner: undefined },
          body: [
            {
              type: 'picker',
              id: 'pk',
              name: 'owner',
              label: 'Owner',
              valueField: 'id',
              labelField: 'title',
              pickerPopup: { title: 'Pick owner' },
              pickerSchema: {
                type: 'container',
                body: [{ type: 'locals-cell-probe' }],
              },
            },
            { type: 'form-state-probe', name: 'owner' },
            { type: 'form-state-probe' },
          ],
        } as never
      }
      env={{
        fetcher: async function <T>() {
          return { status: 0, data: null as T };
        },
        notify: () => undefined,
      }}
      formulaCompiler={formulaCompiler}
    />,
  );
}

describe('picker: $_picker LocalCell activation (WI1 followups Phase 2 pins)', () => {
  it('resolves get through the cell, keeps readOwn clean, and fires path subscriptions on publish', () => {
    renderProbeSchema();
    fireEvent.click(document.querySelector('[data-slot="picker-trigger"]')!);
    screen.getByText('Pick owner');

    expect(screen.getByTestId('probe-cell-get').textContent).toBe('[]');
    expect(screen.getByTestId('probe-read-own-picker').textContent).toBe('false');
    expect(screen.getByTestId('probe-sub-hits').textContent).toBe('0');

    fireEvent.click(screen.getByTestId('probe-publish'));

    expect(screen.getByTestId('probe-cell-get').textContent).toBe('["c2"]');
    expect(screen.getByTestId('probe-read-own-picker').textContent).toBe('false');
    expect(Number(screen.getByTestId('probe-sub-hits').textContent)).toBeGreaterThanOrEqual(1);
  });

  it('keeps the business snapshot free of $_picker after content publish', async () => {
    renderProbeSchema();

    fireEvent.click(document.querySelector('[data-slot="picker-trigger"]')!);
    screen.getByText('Pick owner');
    fireEvent.click(screen.getByTestId('probe-publish'));

    await waitFor(() => {
      expect(screen.getByTestId('probe-cell-get').textContent).toBe('["c2"]');
    });
    const values = JSON.parse(
      screen.getAllByTestId('form-state:')[0]?.textContent ?? '{}',
    ) as Record<string, unknown>;
    expect(values.owner).toBeUndefined();
    expect(Object.keys(values).some((key) => key.startsWith('$_picker'))).toBe(false);
  });
});
