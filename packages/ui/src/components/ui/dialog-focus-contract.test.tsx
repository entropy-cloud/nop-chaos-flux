import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Dialog, DialogContent } from './dialog.js';

// CX-9 plan 587 m5 characterization: dialog Popup composition order is
// wrap-first then user handler (wrapSurfaceTabFocus → props.onKeyDown), and a
// consumer onKeyDown must never be swallowed. These pins survive the
// useSurfaceFocusWrap migration byte-for-byte.
describe('Dialog onKeyDown composition (m5)', () => {
  afterEach(() => {
    cleanup();
  });

  it('runs wrap before the user handler: Tab from the last focusable reaches props.onKeyDown already wrapped', () => {
    const userOnKeyDown = vi.fn();
    render(
      <Dialog modal={false} open>
        <DialogContent showCloseButton={false} draggable={false} onKeyDown={userOnKeyDown}>
          <input data-testid="first" aria-label="First" />
          <button type="button" data-testid="last">
            Last
          </button>
        </DialogContent>
      </Dialog>,
    );
    const first = screen.getByTestId('first');
    const last = screen.getByTestId('last');

    last.focus();
    fireEvent.keyDown(last, { key: 'Tab' });

    expect(userOnKeyDown).toHaveBeenCalledTimes(1);
    // The wrap already ran when the user handler saw the event (order pin),
    // and the user handler was not swallowed by the wrap layer.
    expect(userOnKeyDown.mock.calls[0]![0].defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(first);
  });

  it('leaves a non-boundary Tab unwrapped: the user handler sees defaultPrevented=false', () => {
    const userOnKeyDown = vi.fn();
    render(
      <Dialog modal={false} open>
        <DialogContent showCloseButton={false} draggable={false} onKeyDown={userOnKeyDown}>
          <input data-testid="first" aria-label="First" />
          <button type="button" data-testid="middle">
            Middle
          </button>
          <button type="button" data-testid="last">
            Last
          </button>
        </DialogContent>
      </Dialog>,
    );
    const middle = screen.getByTestId('middle');
    const first = screen.getByTestId('first');

    middle.focus();
    fireEvent.keyDown(middle, { key: 'Tab' });

    expect(userOnKeyDown).toHaveBeenCalledTimes(1);
    expect(userOnKeyDown.mock.calls[0]![0].defaultPrevented).toBe(false);
    expect(document.activeElement).not.toBe(first);
  });

  it('forwards non-Tab keys to the user handler without wrapping', () => {
    const userOnKeyDown = vi.fn();
    render(
      <Dialog modal={false} open>
        <DialogContent showCloseButton={false} draggable={false} onKeyDown={userOnKeyDown}>
          <input data-testid="first" aria-label="First" />
          <button type="button" data-testid="last">
            Last
          </button>
        </DialogContent>
      </Dialog>,
    );
    const last = screen.getByTestId('last');
    const first = screen.getByTestId('first');

    last.focus();
    fireEvent.keyDown(last, { key: 'ArrowDown' });

    expect(userOnKeyDown).toHaveBeenCalledTimes(1);
    expect(userOnKeyDown.mock.calls[0]![0].key).toBe('ArrowDown');
    expect(document.activeElement).toBe(last);
    expect(document.activeElement).not.toBe(first);
  });
});

// P1-MA3.3-001 regression: initial focus must still enter the dialog popup when
// requestAnimationFrame is stalled (occluded/IAB webview) and when a controlled
// dialog transitions open: false -> true after initial mount.
describe('Dialog initial-focus resilience (P1-MA3.3-001)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  it('moves focus inside the popup even when requestAnimationFrame never ticks', async () => {
    vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation(() => 0);
    vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => undefined);

    render(
      <Dialog open>
        <DialogContent showCloseButton={false} draggable={false}>
          <input data-testid="first-input" aria-label="First" />
        </DialogContent>
      </Dialog>,
    );

    const popup = document.querySelector('[data-slot="dialog-content"]') as HTMLElement | null;
    expect(popup).toBeTruthy();

    await waitFor(
      () => {
        expect(popup!.contains(document.activeElement)).toBe(true);
      },
      { timeout: 300 },
    );
  });

  it('re-arms initial-focus fallback when a controlled dialog opens after mounting closed', async () => {
    function Harness() {
      const [open, setOpen] = React.useState(false);
      return (
        <>
          <button type="button" data-testid="toggle-open" onClick={() => setOpen((v) => !v)}>
            Toggle
          </button>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent showCloseButton={false} draggable={false} initialFocus={() => false}>
              <input data-testid="controlled-first" aria-label="Controlled first" />
            </DialogContent>
          </Dialog>
        </>
      );
    }

    render(<Harness />);
    const toggle = screen.getByTestId('toggle-open');

    fireEvent.click(toggle);
    await waitFor(
      () => {
        expect(document.activeElement).toBe(screen.getByTestId('controlled-first'));
      },
      { timeout: 300 },
    );

    // Close and reopen to verify re-arming works on repeated open transitions.
    fireEvent.click(toggle);
    await waitFor(() => {
      expect(screen.queryByTestId('controlled-first')).toBeNull();
    });
    toggle.focus();
    fireEvent.click(toggle);
    await waitFor(
      () => {
        expect(document.activeElement).toBe(screen.getByTestId('controlled-first'));
      },
      { timeout: 300 },
    );
  });
});

