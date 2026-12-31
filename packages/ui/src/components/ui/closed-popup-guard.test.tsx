import React from 'react';
import { render, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './select.js';

/**
 * e2e23-p3 regression pin: the same closed-pointer guard the dialog family
 * received in e2e23-f1b now also arms the select/combobox popup surfaces —
 * base-ui keeps the closed popup mounted during its exit transition and in
 * render-throttled environments that remnant swallows the next coordinate
 * click (cal-replica confirm radio right after a combobox item select).
 * Closed (data-closed) popup must be pointer-transparent; reopening
 * (data-open) must restore input.
 *
 * ComboboxContent wires the same guard (ref on the popup) but its popup
 * immediately unmounts in jsdom (base-ui onOpenChange cascade), so the
 * deterministic unit case lives on the select popup, which shares the same
 * `useClosedPointerGuard` hook and attribute contract; the combobox face is
 * covered end-to-end by tests/e2e/flux/cal-replica-interactions.flux-spec.ts
 * (solo green, e2e23-p3 batch).
 */
describe('closed popup pointer guard — select popup surface', () => {
  it('select popup: data-closed → pointer-events none, data-open → restored', async () => {
    function Harness() {
      const [open, setOpen] = React.useState(true);
      return (
        <Select open={open} onOpenChange={setOpen}>
          <SelectTrigger>
            <SelectValue placeholder="Pick" />
          </SelectTrigger>
          <SelectContent data-testid="guarded-select-content">
            <SelectItem value="a">Alpha</SelectItem>
          </SelectContent>
        </Select>
      );
    }
    render(<Harness />);
    const popup = document.querySelector('[data-testid="guarded-select-content"]') as HTMLDivElement | null;
    expect(popup).toBeTruthy();
    expect(popup!.style.pointerEvents).not.toBe('none');

    popup!.setAttribute('data-closed', '');
    popup!.removeAttribute('data-open');
    await waitFor(() => {
      expect(popup!.style.pointerEvents).toBe('none');
    });

    popup!.removeAttribute('data-closed');
    popup!.setAttribute('data-open', '');
    await waitFor(() => {
      expect(popup!.style.pointerEvents).toBe('');
    });
  });

  // e2e23-p5 regression pin: a closed remnant descendant carrying an explicit
  // `pointer-events: auto` (e.g. the gantt bars layer inside a closed dialog)
  // is still hit-testable under a pe:none ancestor — the guard must suppress
  // explicit-auto descendants while closed and restore them on reopen.
  it('select popup: closed guard suppresses explicit pe:auto descendants, reopen restores', async () => {
    function Harness() {
      const [open, setOpen] = React.useState(true);
      return (
        <Select open={open} onOpenChange={setOpen}>
          <SelectTrigger>
            <SelectValue placeholder="Pick" />
          </SelectTrigger>
          <SelectContent data-testid="guarded-select-content-descendant">
            <div data-testid="pe-auto-layer" style={{ pointerEvents: 'auto' }}>
              layer
            </div>
            <SelectItem value="a">Alpha</SelectItem>
          </SelectContent>
        </Select>
      );
    }
    render(<Harness />);
    const popup = document.querySelector('[data-testid="guarded-select-content-descendant"]') as HTMLDivElement | null;
    expect(popup).toBeTruthy();
    const layer = document.querySelector('[data-testid="pe-auto-layer"]') as HTMLDivElement;
    expect(layer.style.pointerEvents).toBe('auto');

    popup!.setAttribute('data-closed', '');
    popup!.removeAttribute('data-open');
    await waitFor(() => {
      expect(popup!.style.pointerEvents).toBe('none');
      expect(layer.style.pointerEvents).toBe('none');
      expect(layer.dataset.closedPeWasAuto).toBe('true');
    });

    popup!.removeAttribute('data-closed');
    popup!.setAttribute('data-open', '');
    await waitFor(() => {
      expect(popup!.style.pointerEvents).toBe('');
      expect(layer.style.pointerEvents).toBe('auto');
      expect(layer.dataset.closedPeWasAuto).toBeUndefined();
    });
  });
});
