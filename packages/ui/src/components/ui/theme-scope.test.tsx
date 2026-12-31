import React from 'react';
import { createPortal } from 'react-dom';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { GLOBAL_Z_INDEX_BASELINE_VALUE } from '../../hooks/use-global-z-index.js';
import {
  PortalContainerProvider,
  PortalScopeBridge,
  ThemeScope,
  usePortalContainer,
  type PortalContainer,
} from './theme-scope.js';
import { Dialog, DialogContent, DialogTitle } from './dialog.js';
import { Popover, PopoverContent, PopoverTrigger } from './popover.js';

afterEach(() => {
  cleanup();
});

function ContainerProbe({ onValue }: { onValue: (value: PortalContainer | undefined) => void }) {
  const value = usePortalContainer();
  onValue(value);
  return null;
}

function hostOf(root: ParentNode = document): HTMLElement | null {
  return root.querySelector<HTMLElement>('[data-slot="theme-scope-portal-host"]');
}

describe('ThemeScope portalHostLayer (e2e23-f1 opt-in body host)', () => {
  it('hoists the portal host to document.body only when portalHostLayer=\'document-body\'', () => {
    const { container } = render(
      <div style={{ overflowY: 'auto', height: '100px' }}>
        <ThemeScope id="hoisted-scope" portalHostLayer="document-body">
          <span>child</span>
        </ThemeScope>
      </div>,
    );
    expect(container.querySelectorAll('[data-slot="theme-scope-portal-host"]').length).toBe(0);
    const hoisted = document.body.querySelectorAll<HTMLDivElement>('[data-slot="theme-scope-portal-host"]');
    expect(hoisted.length).toBe(1);
    expect(hoisted[0].parentElement).toBe(document.body);
    expect(hoisted[0].style.position).toBe('fixed');
    expect(hoisted[0].style.zIndex).toBe('1999');
    cleanup();
    expect(document.body.querySelectorAll('[data-slot="theme-scope-portal-host"]').length).toBe(0);
  });

  it('keeps the host in the scope subtree by default even inside a scroll container', () => {
    document.body
      .querySelectorAll('[data-slot="theme-scope-portal-host"]')
      .forEach((host) => host.remove());
    const { container } = render(
      <div style={{ overflowY: 'auto', height: '100px' }}>
        <ThemeScope id="inplace-scope">
          <span>child</span>
        </ThemeScope>
      </div>,
    );
    const root = container.querySelector<HTMLElement>('[data-slot="theme-scope"]');
    const host = hostOf(root!);
    expect(host?.parentElement).toBe(root);
  });
});

describe('ThemeScope API and host geometry', () => {
  it('renders a div root by default, forwards props/ref and keeps an out-of-flow fixed host', () => {
    const ref = React.createRef<HTMLDivElement>();
    const { container } = render(
      <div style={{ display: 'flex' }}>
        <ThemeScope
          ref={ref}
          id="skin-scope"
          className="skin at-root"
          style={{ color: 'rgb(1, 2, 3)' }}
          data-mode="dark"
          role="region"
        >
          <span data-testid="scope-child">child</span>
        </ThemeScope>
      </div>,
    );
    const root = container.querySelector<HTMLElement>('[data-slot="theme-scope"]');
    expect(root?.tagName).toBe('DIV');
    expect(ref.current).toBe(root);
    expect(root?.id).toBe('skin-scope');
    expect(root?.className).toBe('skin at-root');
    expect(root?.getAttribute('data-mode')).toBe('dark');
    expect(root?.getAttribute('role')).toBe('region');
    expect(root?.style.color).toBe('rgb(1, 2, 3)');
    expect(screen.getByTestId('scope-child').parentElement).toBe(root);

    const host = hostOf(root!);
    expect(host).toBeTruthy();
    expect(host?.parentElement).toBe(root);
    expect(host?.style.position).toBe('fixed');
    expect(host?.style.top).toBe('0px');
    expect(host?.style.left).toBe('0px');
    expect(host?.style.width).toBe('0px');
    expect(host?.style.height).toBe('0px');
    expect(host?.style.overflow).toBe('visible');
    expect(host?.style.zIndex).toBe(String(GLOBAL_Z_INDEX_BASELINE_VALUE - 1));
    expect(host?.style.zIndex).toBe('1999');
    expect(host?.style.display).not.toBe('contents');
    expect(host?.style.transform).toBe('');
  });

  it('supports as="section", data-slot override and a callback ref', () => {
    let callbackNode: HTMLDivElement | null = null;
    render(
      <ThemeScope
        as="section"
        data-slot="custom-scope"
        ref={(node) => {
          callbackNode = node;
        }}
      >
        section child
      </ThemeScope>,
    );
    const root = document.querySelector<HTMLElement>('[data-slot="custom-scope"]');
    expect(root?.tagName).toBe('SECTION');
    expect(callbackNode).toBe(root);
    expect(root?.querySelector('[data-slot="theme-scope-portal-host"]')).toBeTruthy();
  });

  it('gives nested scopes independent hosts and the nearest provider wins', () => {
    const seen: Array<PortalContainer | undefined> = [];
    render(
      <ThemeScope>
        <ThemeScope>
          <ContainerProbe onValue={(value) => seen.push(value)} />
        </ThemeScope>
      </ThemeScope>,
    );
    const hosts = Array.from(document.querySelectorAll('[data-slot="theme-scope-portal-host"]'));
    expect(hosts).toHaveLength(2);
    expect(hosts[0]).not.toBe(hosts[1]);
    expect(seen[0]).toBeNull();
    expect(seen[seen.length - 1]).toBe(hosts[0]);
  });
});

describe('PortalContainerProvider and usePortalContainer', () => {
  it('returns undefined without a provider, null for an explicit null and the element otherwise', () => {
    const seen: Array<PortalContainer | undefined> = [];
    const probe = <ContainerProbe onValue={(value) => seen.push(value)} />;

    const { unmount } = render(probe);
    expect(seen[seen.length - 1]).toBeUndefined();
    unmount();

    const container = document.createElement('div');
    const first = render(<PortalContainerProvider container={null}>{probe}</PortalContainerProvider>);
    expect(seen[seen.length - 1]).toBeNull();
    first.rerender(<PortalContainerProvider container={container}>{probe}</PortalContainerProvider>);
    expect(seen[seen.length - 1]).toBe(container);
    first.rerender(
      <PortalContainerProvider container={undefined}>{probe}</PortalContainerProvider>,
    );
    expect(seen[seen.length - 1]).toBeUndefined();
    first.unmount();
  });

  it('waits while the provider is null and renders a popover into the late host afterwards', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const popover = (
      <PortalContainerProvider container={null}>
        <Popover open>
          <PopoverTrigger>Pending popover trigger</PopoverTrigger>
          <PopoverContent>Pending popover</PopoverContent>
        </Popover>
      </PortalContainerProvider>
    );
    const view = render(popover);
    expect(document.querySelector('[data-slot="popover-content"]')).toBeNull();
    view.rerender(
      <PortalContainerProvider container={container}>
        <Popover open>
          <PopoverTrigger>Pending popover trigger</PopoverTrigger>
          <PopoverContent>Pending popover</PopoverContent>
        </Popover>
      </PortalContainerProvider>,
    );
    await waitFor(() => expect(container.querySelector('[data-slot="popover-content"]')).toBeTruthy());
    expect(document.body.querySelector(':scope > [data-slot="popover-content"]')).toBeNull();
    container.remove();
  });

  it('waits while the provider is null and renders the dialog into the late host afterwards', async () => {
    const container = document.createElement('div');
    container.setAttribute('data-testid', 'late-host');
    document.body.appendChild(container);

    const dialog = (
      <PortalContainerProvider container={null}>
        <Dialog open>
          <DialogContent>
            <DialogTitle>Pending dialog</DialogTitle>
          </DialogContent>
        </Dialog>
      </PortalContainerProvider>
    );
    const view = render(dialog);
    expect(document.querySelector('[data-slot="dialog-content"]')).toBeNull();

    view.rerender(
      <PortalContainerProvider container={container}>
        <Dialog open>
          <DialogContent>
            <DialogTitle>Pending dialog</DialogTitle>
          </DialogContent>
        </Dialog>
      </PortalContainerProvider>,
    );
    await waitFor(() => expect(container.querySelector('[data-slot="dialog-content"]')).toBeTruthy());
    expect(document.body.querySelector(':scope > [data-slot="dialog-content"]')).toBeNull();
    expect(container.querySelector('[data-slot="dialog-content"]')?.textContent).toContain(
      'Pending dialog',
    );
    container.remove();
  });
});

describe('PortalScopeBridge ownership', () => {
  it('stays pending on first render and falls back to undefined after effects when nothing registers', async () => {
    const seen: Array<PortalContainer | undefined> = [];
    render(
      <PortalScopeBridge portal={<ContainerProbe onValue={(value) => seen.push(value)} />}>
        <span>plain content</span>
      </PortalScopeBridge>,
    );
    expect(seen[0]).toBeNull();
    expect(seen[seen.length - 1]).toBeUndefined();

    render(
      <PortalScopeBridge
        portal={
          <>
            <ContainerProbe onValue={(value) => seen.push(value)} />
            <Dialog open>
              <DialogContent>
                <DialogTitle>Body fallback dialog</DialogTitle>
              </DialogContent>
            </Dialog>
          </>
        }
      >
        <span>plain content</span>
      </PortalScopeBridge>,
    );
    const dialog = await screen.findByText('Body fallback dialog');
    expect(dialog.closest('[data-slot="theme-scope"]')).toBeNull();
    expect(document.body.contains(dialog)).toBe(true);
  });

  it('only registers portalScopeRoot scopes and keeps the outermost host across nested mount/unmount', () => {
    const seen: Array<PortalContainer | undefined> = [];
    const probe = <ContainerProbe onValue={(value) => seen.push(value)} />;

    const plain = render(
      <PortalScopeBridge portal={probe}>
        <ThemeScope>
          <span>plain nested scope</span>
        </ThemeScope>
      </PortalScopeBridge>,
    );
    expect(seen[seen.length - 1]).toBeUndefined();
    plain.unmount();

    seen.length = 0;
    const harness = (nested: boolean) => (
      <PortalScopeBridge portal={probe}>
        <ThemeScope portalScopeRoot>
          <span>page root</span>
          {nested ? (
            <ThemeScope portalScopeRoot>
              <span>nested page root</span>
            </ThemeScope>
          ) : null}
        </ThemeScope>
      </PortalScopeBridge>
    );
    const view = render(harness(false));
    const outerHost = hostOf();
    expect(outerHost).toBeTruthy();
    expect(seen[seen.length - 1]).toBe(outerHost);

    view.rerender(harness(true));
    expect(document.querySelectorAll('[data-slot="theme-scope"]')).toHaveLength(2);
    expect(seen[seen.length - 1]).toBe(outerHost);

    view.rerender(harness(false));
    expect(document.querySelectorAll('[data-slot="theme-scope"]')).toHaveLength(1);
    expect(seen[seen.length - 1]).toBe(outerHost);

    view.rerender(
      <PortalScopeBridge portal={probe}>
        <span>no scope root</span>
      </PortalScopeBridge>,
    );
    expect(seen[seen.length - 1]).toBeUndefined();
  });

  it('does not let a ThemeScope in the portal slot register or steal the outer host', () => {
    const seen: Array<PortalContainer | undefined> = [];
    render(
      <PortalScopeBridge
        portal={
          <>
            <ContainerProbe onValue={(value) => seen.push(value)} />
            <ThemeScope as="section" portalScopeRoot>
              <span>nested page rendered inside dialog host</span>
            </ThemeScope>
          </>
        }
      >
        <ThemeScope portalScopeRoot>
          <span>page root</span>
        </ThemeScope>
      </PortalScopeBridge>,
    );
    const outerHost = hostOf();
    expect(outerHost).toBeTruthy();
    expect(seen[seen.length - 1]).toBe(outerHost);
    const portalSlotScope = Array.from(document.querySelectorAll('[data-slot="theme-scope"]')).find(
      (root) => !root.contains(outerHost),
    );
    expect(portalSlotScope).toBeTruthy();
    expect(portalSlotScope?.contains(hostOf()!)).toBe(false);
  });

  it('mount-time open dialog in a page scope lands in the page host, never as a body child', async () => {
    render(
      <PortalScopeBridge
        portal={
          <Dialog open>
            <DialogContent>
              <DialogTitle>Mount-time dialog</DialogTitle>
            </DialogContent>
          </Dialog>
        }
      >
        <ThemeScope portalScopeRoot>
          <span>page root</span>
        </ThemeScope>
      </PortalScopeBridge>,
    );
    const dialog = await screen.findByText('Mount-time dialog');
    const content = dialog.closest('[data-slot="dialog-content"]');
    expect(content).toBeTruthy();
    expect(content?.closest('[data-slot="theme-scope-portal-host"]')).toBe(hostOf());
    expect(document.body.querySelector(':scope > [data-slot="dialog-content"]')).toBeNull();
    expect(
      document.querySelector('[data-slot="dialog-content"]')?.closest('[data-slot="theme-scope"]'),
    ).toBeTruthy();
  });

  it('renders a ThemeScope initial context as pending null then the mounted host', () => {
    const seen: Array<PortalContainer | undefined> = [];
    render(
      <ThemeScope>
        <ContainerProbe onValue={(value) => seen.push(value)} />
      </ThemeScope>,
    );
    expect(seen[0]).toBeNull();
    const host = hostOf();
    expect(host).toBeTruthy();
    expect(seen[seen.length - 1]).toBe(host);
  });
});

function CustomPortal({ children }: { children: React.ReactNode }) {
  const container = usePortalContainer();
  if (container === undefined) {
    return createPortal(<div data-testid="custom-portal">{children}</div>, document.body);
  }
  if (container === null) {
    return null;
  }
  return createPortal(<div data-testid="custom-portal">{children}</div>, container);
}

describe('custom createPortal consumers and inherited styles', () => {
  it('land in the scope host and inherit the scope font styles through an unclassed fixture', () => {
    render(
      <ThemeScope
        style={{ fontSize: '23px', color: 'rgb(12, 34, 56)', fontFamily: '"Scope Test Sans"' }}
      >
        <CustomPortal>
          <span data-testid="inherited-fixture">inherited</span>
        </CustomPortal>
      </ThemeScope>,
    );
    const fixture = screen.getByTestId('custom-portal');
    expect(hostOf()?.contains(fixture)).toBe(true);
    const style = getComputedStyle(fixture);
    expect(style.fontSize).toBe('23px');
    expect(style.color).toBe('rgb(12, 34, 56)');
    expect(style.fontFamily).toContain('Scope Test Sans');
  });

  it('fall back to document.body outside any scope and wait inside a null provider', () => {
    const first = render(
      <CustomPortal>
        <span>body fixture</span>
      </CustomPortal>,
    );
    expect(screen.getByTestId('custom-portal').parentElement).toBe(document.body);
    first.unmount();

    const waiting = render(
      <PortalContainerProvider container={null}>
        <CustomPortal>
          <span>pending fixture</span>
        </CustomPortal>
      </PortalContainerProvider>,
    );
    expect(document.querySelector('[data-testid="custom-portal"]')).toBeNull();
    const container = document.createElement('div');
    waiting.rerender(
      <PortalContainerProvider container={container}>
        <CustomPortal>
          <span>pending fixture</span>
        </CustomPortal>
      </PortalContainerProvider>,
    );
    expect(container.querySelector('[data-testid="custom-portal"]')?.textContent).toContain(
      'pending fixture',
    );
  });

  it('renders an actual popover into the host and its unclassed descendant inherits scope font size', async () => {
    render(
      <ThemeScope style={{ fontSize: '21px' }}>
        <Popover open>
          <PopoverTrigger>Open popover</PopoverTrigger>
          <PopoverContent>
            <span data-testid="popover-inherited">popover text</span>
          </PopoverContent>
        </Popover>
      </ThemeScope>,
    );
    const descendant = await screen.findByTestId('popover-inherited');
    expect(descendant.closest('[data-slot="theme-scope-portal-host"]')).toBe(hostOf());
    expect(getComputedStyle(descendant).fontSize).toBe('21px');
  });
});
