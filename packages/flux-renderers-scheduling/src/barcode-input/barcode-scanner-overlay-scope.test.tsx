import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { PortalContainerProvider, ThemeScope } from '@nop-chaos/ui';
import { BarcodeScannerOverlay } from './barcode-scanner-overlay.js';

const mockUseBarcodeDetect = vi.hoisted(() => vi.fn<any>(() => ({
  result: null,
  isScanning: false,
  error: null,
})));

vi.mock('./hooks/use-barcode-camera.js', () => ({
  useBarcodeCamera: () => ({
    videoRef: { current: null },
    isActive: false,
    error: null,
    start: vi.fn(),
    stop: vi.fn(),
  }),
}));

vi.mock('./hooks/use-barcode-detect.js', () => ({
  useBarcodeDetect: mockUseBarcodeDetect,
}));

vi.mock('./hooks/use-barcode-torch.js', () => ({
  useBarcodeTorch: () => ({
    isAvailable: false,
    isOn: false,
    toggle: vi.fn(),
  }),
}));

describe('BarcodeScannerOverlay portal theme scope', () => {
  afterEach(cleanup);

  it('renders into the theme scope host and initializes the focus trap on first focusable', async () => {
    render(
      <ThemeScope>
        <BarcodeScannerOverlay open={true} onClose={vi.fn()} onScan={vi.fn()}>
          <button type="button" data-testid="barcode-extra-focus">
            Extra focus target
          </button>
        </BarcodeScannerOverlay>
      </ThemeScope>,
    );
    const overlay = await waitFor(() => {
      const element = document.querySelector<HTMLElement>('[data-slot="barcode-scanner-overlay"]');
      expect(element).toBeTruthy();
      return element as HTMLElement;
    });
    const scopeRoot = document.querySelector<HTMLElement>('[data-slot="theme-scope"]');
    const host = scopeRoot?.querySelector<HTMLElement>('[data-slot="theme-scope-portal-host"]');
    expect(scopeRoot).toBeTruthy();
    expect(host).toBeTruthy();
    expect(overlay.parentElement).toBe(host);
    expect(overlay.closest('[data-slot="theme-scope"]')).toBe(scopeRoot);
    expect(document.body.querySelector(':scope > [data-slot="barcode-scanner-overlay"]')).toBeNull();

    const closeButton = overlay.querySelector<HTMLButtonElement>('[data-slot="barcode-scanner-close"]')!;
    const extraTarget = overlay.querySelector<HTMLButtonElement>('[data-testid="barcode-extra-focus"]')!;
    await waitFor(() => expect(document.activeElement).toBe(closeButton));

    extraTarget.focus();
    fireEvent.keyDown(extraTarget, { key: 'Tab' });
    expect(document.activeElement).toBe(closeButton);

    closeButton.focus();
    fireEvent.keyDown(closeButton, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(extraTarget);
  });

  it('rescans focus trap initialization when the scope host arrives after a pending provider', async () => {
    const host = document.createElement('div');
    host.setAttribute('data-testid', 'barcode-late-host');
    document.body.appendChild(host);

    const view = render(
      <PortalContainerProvider container={null}>
        <BarcodeScannerOverlay open={true} onClose={vi.fn()} onScan={vi.fn()}>
          <button type="button" data-testid="barcode-pending-extra">
            Pending extra target
          </button>
        </BarcodeScannerOverlay>
      </PortalContainerProvider>,
    );
    expect(document.querySelector('[data-slot="barcode-scanner-overlay"]')).toBeNull();
    expect(document.body.querySelector(':scope > [data-slot="barcode-scanner-overlay"]')).toBeNull();

    view.rerender(
      <PortalContainerProvider container={host}>
        <BarcodeScannerOverlay open={true} onClose={vi.fn()} onScan={vi.fn()}>
          <button type="button" data-testid="barcode-pending-extra">
            Pending extra target
          </button>
        </BarcodeScannerOverlay>
      </PortalContainerProvider>,
    );
    const overlay = await waitFor(() => {
      const element = host.querySelector<HTMLElement>('[data-slot="barcode-scanner-overlay"]');
      expect(element).toBeTruthy();
      return element as HTMLElement;
    });
    const closeButton = overlay.querySelector<HTMLButtonElement>('[data-slot="barcode-scanner-close"]')!;
    await waitFor(() => expect(document.activeElement).toBe(closeButton));
    host.remove();
  });

  it('restores focus to the previously focused element when the overlay closes', async () => {
    const opener = document.createElement('button');
    opener.type = 'button';
    opener.setAttribute('data-testid', 'barcode-opener');
    document.body.appendChild(opener);
    opener.focus();

    const view = render(
      <ThemeScope>
        <BarcodeScannerOverlay open={true} onClose={vi.fn()} onScan={vi.fn()} />
      </ThemeScope>,
    );
    const closeButton = await waitFor(() => {
      const target = document.querySelector<HTMLButtonElement>('[data-slot="barcode-scanner-close"]');
      expect(target).toBeTruthy();
      return target as HTMLButtonElement;
    });
    await waitFor(() => expect(document.activeElement).toBe(closeButton));

    view.rerender(
      <ThemeScope>
        <BarcodeScannerOverlay open={false} onClose={vi.fn()} onScan={vi.fn()} />
      </ThemeScope>,
    );
    await waitFor(() => expect(document.querySelector('[data-slot="barcode-scanner-overlay"]')).toBeNull());
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });
});
