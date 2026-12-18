import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { familyHas } from '../../__tests__/overlay-family-skin-contract-helpers.js';
import { describe, expect, it } from 'vitest';
import { Drawer, DrawerContent, DrawerHeader } from './drawer.js';

describe('Drawer', () => {
  it('renders the top-facing drawer contract without rejecting the public top direction', () => {
    render(
      <Drawer open direction="top">
        <DrawerContent>
          <DrawerHeader>Drawer header</DrawerHeader>
          <div>Drawer body</div>
        </DrawerContent>
      </Drawer>,
    );

    const drawerPopup = document.body.querySelector('[data-slot="drawer-popup"]');
    const drawerContent = document.body.querySelector('[data-slot="drawer-content"]');
    const drawerHeader = document.body.querySelector('[data-slot="drawer-header"]');

    expect(drawerPopup).toBeTruthy();
    expect(drawerHeader?.getAttribute('data-direction')).toBe('top');
    expect(drawerContent?.textContent).toContain('Drawer body');
  });

  it('forwards function-style className/style to the drawer content (R3-U25)', () => {
    cleanup();
    render(
      <Drawer open direction="right">
        <DrawerContent
          style={() => ({ backgroundColor: 'rgb(1, 2, 3)' })}
          className={() => 'fn-drawer-class'}
        >
          fn body
        </DrawerContent>
      </Drawer>,
    );

    const drawerContent = document.body.querySelector(
      '[data-slot="drawer-content"]',
    ) as HTMLElement | null;
    expect(drawerContent).toBeTruthy();
    expect(drawerContent?.getAttribute('style')).toContain('rgb(1, 2, 3)');
    expect(drawerContent?.className).toContain('fn-drawer-class');
  });

  it('accepts the retained handleOnly prop without changing renderability', () => {
    cleanup();

    render(
      <Drawer open handleOnly>
        <DrawerContent>Handle-only drawer body</DrawerContent>
      </Drawer>,
    );

    expect(document.body.querySelector('[data-slot="drawer-content"]')?.textContent).toContain(
      'Handle-only drawer body',
    );
  });

  it('uses contained geometry when containerElement is provided', () => {
    cleanup();

    const container = document.createElement('div');
    container.setAttribute('data-testid', 'drawer-container');
    document.body.appendChild(container);

    const { unmount } = render(
      <Drawer open containerElement={container}>
        <DrawerContent>
          <DrawerHeader>Contained drawer</DrawerHeader>
          <div>Contained body</div>
        </DrawerContent>
      </Drawer>,
    );

    const overlay = container.querySelector('[data-slot="drawer-overlay"]');
    const containedRoot = container.querySelector('[data-slot="drawer-contained-root"]');
    const popup = container.querySelector('[data-slot="drawer-popup"]');
    const viewport = popup?.parentElement;

    const carrierCss = readFileSync('src/styles/components.css', 'utf8');
    expect(containedRoot?.className).toContain('relative');
    expect(overlay?.getAttribute('data-contained')).toBe('');
    expect(overlay?.className).not.toContain('fixed');
    expect(viewport?.getAttribute('data-contained')).toBe('');
    expect(viewport?.className).not.toContain('fixed');
    expect(popup?.getAttribute('data-contained')).toBe('');
    expect(popup?.className).not.toContain('fixed');
    for (const marker of [
      '.nop-ui-drawer-overlay[data-contained]',
      '.nop-ui-drawer-viewport[data-contained]',
      '.nop-ui-drawer-popup[data-contained]',
    ]) {
      expect(familyHas(carrierCss, marker, 'absolute'), marker).toBe(true);
    }
    expect(container.textContent).toContain('Contained body');

    unmount();

    expect(container.querySelector('[data-slot="drawer-contained-root"]')).toBeNull();

    container.remove();
  });

  it('uses token-backed overlay chrome instead of hardcoded black alpha', () => {
    cleanup();

    render(
      <Drawer open>
        <DrawerContent>Drawer overlay contract</DrawerContent>
      </Drawer>,
    );

    const overlay = document.body.querySelector('[data-slot="drawer-overlay"]');
    expect(overlay?.className).toContain('nop-ui-drawer-overlay');
    expect(overlay?.className).not.toContain('bg-surface-overlay');
    expect(overlay?.className).not.toContain('bg-black/10');
    const carrierCss = readFileSync('src/styles/components.css', 'utf8');
    expect(familyHas(carrierCss, '.nop-ui-drawer-overlay', 'background-color: var(--surface-overlay)')).toBe(true);
  });
});
