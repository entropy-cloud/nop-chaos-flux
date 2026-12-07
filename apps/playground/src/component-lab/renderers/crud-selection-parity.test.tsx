import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { CrudLabPage } from './crud-lab-page';

/**
 * P1-MA3.1b-R07 (arm9 R3): the cards/list mode Select buttons and the page-level
 * selection counter must share one source of truth. After each toggle click the
 * footer "Selected: n" count must equal the number of items whose button shows
 * "✓ Selected" (counter parity).
 */

function readCounter(scenario: HTMLElement): number {
  const footer = within(scenario).getByText(/Selected: \d+ \/ Total: \d+/);
  const match = footer.textContent?.match(/Selected: (\d+)/);
  return match ? Number(match[1]) : Number.NaN;
}

async function assertSelectionParity(scenario: HTMLElement, testid: string) {
  await waitFor(() => {
    const toggles = within(scenario).getAllByTestId(testid);
    const selectedCount = toggles.filter((toggle) =>
      toggle.textContent?.includes('✓ Selected'),
    ).length;
    expect(selectedCount).toBeGreaterThan(0);
    expect(readCounter(scenario)).toBe(selectedCount);
  });
}

afterEach(() => {
  cleanup();
});

describe('CrudLabPage cards/list mode selection counter parity (P1-MA3.1b-R07)', () => {
  it('cards mode: counter tracks actual toggled-on items', async () => {
    render(<CrudLabPage />);

    const scenario = await screen.findByTestId(
      'scenario-crud-cards-mode',
      {},
      { timeout: 10_000 },
    );
    const toggles = await within(scenario).findAllByTestId(
      'cards-mode-toggle',
      {},
      { timeout: 10_000 },
    );
    expect(toggles.length).toBeGreaterThan(1);

    fireEvent.click(toggles[0]);
    fireEvent.click(toggles[1]);
    await assertSelectionParity(scenario, 'cards-mode-toggle');

    fireEvent.click(toggles[0]);
    await assertSelectionParity(scenario, 'cards-mode-toggle');
  });

  it('list mode: counter tracks actual toggled-on items', async () => {
    render(<CrudLabPage />);

    const scenario = await screen.findByTestId(
      'scenario-crud-list-mode',
      {},
      { timeout: 10_000 },
    );
    const toggles = await within(scenario).findAllByTestId(
      'list-mode-toggle',
      {},
      { timeout: 10_000 },
    );
    expect(toggles.length).toBeGreaterThan(1);

    fireEvent.click(toggles[0]);
    fireEvent.click(toggles[1]);
    await assertSelectionParity(scenario, 'list-mode-toggle');

    fireEvent.click(toggles[1]);
    await assertSelectionParity(scenario, 'list-mode-toggle');
  });
});
