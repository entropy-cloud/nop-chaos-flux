import React from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { BaseSchema } from '@nop-chaos/flux-core';
import { initFluxI18n, resetFluxI18n, changeLanguage } from '@nop-chaos/flux-i18n';
import { createFormulaCompiler } from '@nop-chaos/flux-formula';
import { createSchemaRenderer, toRendererBindings } from '@nop-chaos/flux-react';
import { formRendererBindings } from '../index.js';
import { env, formStateProbeRenderer, formTestHarness } from './form-test-support.js';

const { formStateProbeRenderCounts } = formTestHarness;

beforeEach(async () => {
  resetFluxI18n();
  initFluxI18n({ lng: 'en-US', fallbackLng: 'en-US' });
  await changeLanguage('en-US');
});

afterEach(() => {
  resetFluxI18n();
  cleanup();
});

function renderFilterLikeForm(commitDebounceMs: number | undefined) {
  cleanup();
  const SchemaRenderer = createSchemaRenderer(
    toRendererBindings([...formRendererBindings, formStateProbeRenderer]),
  );
  const field: BaseSchema = {
    type: 'input-text',
    name: 'filterText',
    label: 'Filter',
  };
  if (commitDebounceMs !== undefined) {
    (field as Record<string, unknown>).commitDebounceMs = commitDebounceMs;
  }
  render(
    <SchemaRenderer
      schemaUrl="test://form/input-commit-debounce"
      schema={{
        type: 'form',
        data: { filterText: '' },
        body: [field, { type: 'form-state-probe', name: 'filterText' }],
      }}
      env={env}
      formulaCompiler={createFormulaCompiler()}
    />,
  );
  return screen.getByLabelText('Filter') as HTMLInputElement;
}

function probeText() {
  return screen.getByTestId('form-state:filterText').textContent;
}

describe('input-text commit-debounce (FW-7)', () => {
  it('baseline (no knob): every keystroke commits immediately — re-render equality base', async () => {
    const input = renderFilterLikeForm(undefined);
    await waitFor(() => expect(probeText()).toBe('""'));
    const countBefore = formStateProbeRenderCounts.filterText ?? 0;

    fireEvent.change(input, { target: { value: 'a' } });
    await waitFor(() => expect(probeText()).toBe('"a"'));
    expect(input.value).toBe('a');

    fireEvent.change(input, { target: { value: 'ab' } });
    await waitFor(() => expect(probeText()).toBe('"ab"'));
    // Every keystroke re-renders the store consumer: base behavior set.
    expect(formStateProbeRenderCounts.filterText ?? 0).toBeGreaterThan(countBefore + 1);
  });

  it('commitDebounceMs: intermediate keystrokes do not commit; final value equals last typed', async () => {
    const input = renderFilterLikeForm(30);
    await waitFor(() => expect(probeText()).toBe('""'));

    fireEvent.change(input, { target: { value: 'a' } });
    // DOM shows the draft immediately, but the store has NOT been written yet.
    expect(input.value).toBe('a');
    expect(probeText()).toBe('""');

    fireEvent.change(input, { target: { value: 'ab' } });
    expect(input.value).toBe('ab');

    // Behavior guard: after the typing sequence settles, the store final
    // value equals the last typed value (debounce never loses input).
    await waitFor(() => expect(probeText()).toBe('"ab"'), { timeout: 2000 });
    expect(input.value).toBe('ab');
  });

  it('commitDebounceMs: intermediate re-render set ⊆ base re-render set (red-line-3 discriminator)', async () => {
    const input = renderFilterLikeForm(200);
    await waitFor(() => expect(probeText()).toBe('""'));
    const countBefore = formStateProbeRenderCounts.filterText ?? 0;

    // Two keystrokes inside the debounce window: the store consumer must not
    // re-render for either intermediate state (subset of the base behavior,
    // which re-renders it per keystroke).
    fireEvent.change(input, { target: { value: 'a' } });
    fireEvent.change(input, { target: { value: 'ab' } });
    expect(input.value).toBe('ab');
    expect(formStateProbeRenderCounts.filterText ?? 0).toBe(countBefore);

    // Settle: the final flush renders the consumer (equality at settle).
    await waitFor(() => expect(probeText()).toBe('"ab"'), { timeout: 2000 });
    expect(formStateProbeRenderCounts.filterText ?? 0).toBe(countBefore + 1);
  });

  it('commitDebounceMs: blur flushes the pending draft immediately', async () => {
    const input = renderFilterLikeForm(5000);
    await waitFor(() => expect(probeText()).toBe('""'));

    fireEvent.change(input, { target: { value: 'blur-me' } });
    expect(probeText()).toBe('""');
    fireEvent.blur(input);
    await waitFor(() => expect(probeText()).toBe('"blur-me"'), { timeout: 2000 });
  });
});
