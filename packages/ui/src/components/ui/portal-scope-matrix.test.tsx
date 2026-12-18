import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { familyHas } from '../../__tests__/overlay-family-skin-contract-helpers.js';
import { afterEach, describe, expect, it } from 'vitest';
import { ThemeScope } from './theme-scope.js';
import { Dialog, DialogContent, DialogOverlay, DialogPortal, DialogTitle } from './dialog.js';
import { Sheet, SheetContent } from './sheet.js';
import { AlertDialog, AlertDialogContent } from './alert-dialog.js';
import { Drawer, DrawerContent, DrawerPortal } from './drawer.js';
import { Popover, PopoverContent, PopoverTrigger } from './popover.js';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './select.js';
import {
  Combobox,
  ComboboxContent,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from './combobox.js';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from './dropdown-menu.js';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from './context-menu.js';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './tooltip.js';
import { HoverCard, HoverCardContent, HoverCardTrigger } from './hover-card.js';
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from './navigation-menu.js';
import {
  Menubar,
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarTrigger,
} from './menubar.js';

afterEach(() => {
  cleanup();
});

type PortalContainerProp = HTMLElement | null | undefined;

interface PortalFamily {
  name: string;
  popup: string;
  triggerText?: string;
  render: (container?: PortalContainerProp) => React.ReactNode;
}

const portalFamilies: PortalFamily[] = [
  {
    name: 'Dialog',
    popup: 'dialog-content',
    render: () => (
      <Dialog open>
        <DialogContent>
          <DialogTitle>Dialog popup</DialogTitle>
        </DialogContent>
      </Dialog>
    ),
  },
  {
    name: 'Sheet',
    popup: 'sheet-content',
    render: () => (
      <Sheet open>
        <SheetContent>Sheet popup</SheetContent>
      </Sheet>
    ),
  },
  {
    name: 'AlertDialog',
    popup: 'alert-dialog-content',
    render: () => (
      <AlertDialog open>
        <AlertDialogContent>AlertDialog popup</AlertDialogContent>
      </AlertDialog>
    ),
  },
  {
    name: 'Drawer',
    popup: 'drawer-content',
    render: () => (
      <Drawer open>
        <DrawerContent>Drawer popup</DrawerContent>
      </Drawer>
    ),
  },
  {
    name: 'Popover',
    popup: 'popover-content',
    render: (container) => (
      <Popover open>
        <PopoverTrigger>Popover trigger</PopoverTrigger>
        <PopoverContent container={container}>Popover popup</PopoverContent>
      </Popover>
    ),
  },
  {
    name: 'Select',
    popup: 'select-content',
    render: (container) => (
      <Select open>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent container={container}>
          <SelectItem value="a">Select popup</SelectItem>
        </SelectContent>
      </Select>
    ),
  },
  {
    name: 'Combobox',
    popup: 'combobox-content',
    render: (container) => (
      <Combobox open>
        <ComboboxInput />
        <ComboboxContent container={container}>
          <ComboboxList>
            <ComboboxItem value="a">Combobox popup</ComboboxItem>
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    ),
  },
  {
    name: 'DropdownMenu',
    popup: 'dropdown-menu-content',
    triggerText: 'Dropdown trigger',
    render: (container) => (
      <DropdownMenu open>
        <DropdownMenuTrigger>Dropdown trigger</DropdownMenuTrigger>
        <DropdownMenuContent container={container}>
          <DropdownMenuItem>Dropdown popup</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    ),
  },
  {
    name: 'ContextMenu',
    popup: 'context-menu-content',
    render: (container) => (
      <ContextMenu open>
        <ContextMenuTrigger>Context trigger</ContextMenuTrigger>
        <ContextMenuContent container={container}>
          <ContextMenuItem>Context popup</ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
    ),
  },
  {
    name: 'Tooltip',
    popup: 'tooltip-content',
    render: (container) => (
      <TooltipProvider>
        <Tooltip open>
          <TooltipTrigger>Tooltip trigger</TooltipTrigger>
          <TooltipContent container={container}>Tooltip popup</TooltipContent>
        </Tooltip>
      </TooltipProvider>
    ),
  },
  {
    name: 'HoverCard',
    popup: 'hover-card-content',
    render: (container) => (
      <HoverCard open>
        <HoverCardTrigger>HoverCard trigger</HoverCardTrigger>
        <HoverCardContent container={container}>HoverCard popup</HoverCardContent>
      </HoverCard>
    ),
  },
  {
    name: 'NavigationMenu',
    popup: 'navigation-menu-content',
    triggerText: 'Navigation trigger',
    render: (container) => (
      <NavigationMenu container={container}>
        <NavigationMenuList>
          <NavigationMenuItem>
            <NavigationMenuTrigger>Navigation trigger</NavigationMenuTrigger>
            <NavigationMenuContent>
              <NavigationMenuLink>Navigation popup</NavigationMenuLink>
            </NavigationMenuContent>
          </NavigationMenuItem>
        </NavigationMenuList>
      </NavigationMenu>
    ),
  },
  {
    name: 'Menubar',
    popup: 'menubar-content',
    triggerText: 'Menubar trigger',
    render: (container) => (
      <Menubar>
        <MenubarMenu>
          <MenubarTrigger>Menubar trigger</MenubarTrigger>
          <MenubarContent container={container}>
            <MenubarItem>Menubar popup</MenubarItem>
          </MenubarContent>
        </MenubarMenu>
      </Menubar>
    ),
  },
];

function openFamily(family: PortalFamily, container?: PortalContainerProp) {
  const view = render(<ThemeScope>{family.render(container)}</ThemeScope>);
  if (family.triggerText) {
    fireEvent.click(screen.getByText(family.triggerText));
  }
  return view;
}

function hostOf(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-slot="theme-scope-portal-host"]');
}

describe('all UI portal families live-open inside ThemeScope', () => {
  it.each(portalFamilies)('$name renders its opened popup through the portal host', async (family) => {
    openFamily(family);
    await waitFor(() => expect(document.querySelector(`[data-slot="${family.popup}"]`)).toBeTruthy());
    const popup = document.querySelector<HTMLElement>(`[data-slot="${family.popup}"]`)!;
    const host = hostOf();
    expect(host).toBeTruthy();
    expect(host?.contains(popup)).toBe(true);
    expect(popup.closest('[data-slot="theme-scope"]')).toBeTruthy();
    expect(popup.parentElement).not.toBe(document.body);
    const outsideScope = Array.from(
      document.querySelectorAll<HTMLElement>(`[data-slot="${family.popup}"]`),
    ).filter((element) => !element.closest('[data-slot="theme-scope"]'));
    expect(outsideScope).toHaveLength(0);
  });
});

const contentFamilies = portalFamilies.filter((family) => family.name !== 'Dialog' && family.name !== 'Sheet' && family.name !== 'AlertDialog' && family.name !== 'Drawer');

describe('explicit container props win over the scope host', () => {
  it.each(contentFamilies)('$name content container accepts an explicit custom container', async (family) => {
    const custom = document.createElement('div');
    custom.setAttribute('data-testid', 'custom-portal-container');
    document.body.appendChild(custom);
    openFamily(family, custom);
    await waitFor(() =>
      expect(custom.querySelector(`[data-slot="${family.popup}"]`)).toBeTruthy(),
    );
    const popup = custom.querySelector<HTMLElement>(`[data-slot="${family.popup}"]`)!;
    expect(hostOf()?.contains(popup)).toBe(false);
    expect(popup.closest('[data-slot="theme-scope"]')).toBeNull();
    cleanup();
    custom.remove();
  });

  it('PopoverContent container={null} waits instead of falling back to the scope host', () => {
    openFamily(portalFamilies.find((family) => family.name === 'Popover')!, null);
    expect(document.querySelector('[data-slot="popover-content"]')).toBeNull();
  });

  it('PopoverContent container={document.body} exposes a body fallback escape hatch', async () => {
    openFamily(portalFamilies.find((family) => family.name === 'Popover')!, document.body);
    const popup = await screen.findByText('Popover popup');
    expect(popup.closest('[data-slot="popover-content"]')).toBeTruthy();
    expect(popup.closest('[data-slot="theme-scope"]')).toBeNull();
    expect(document.body.contains(popup)).toBe(true);
  });
});

describe('Dialog and Drawer explicit containerElement geometry', () => {
  it('Dialog containerElement wins and keeps contained overlay/content geometry', () => {
    const custom = document.createElement('div');
    document.body.appendChild(custom);
    render(
      <ThemeScope>
        <Dialog open containerElement={custom}>
          <DialogContent>
            <DialogTitle>Contained dialog</DialogTitle>
          </DialogContent>
        </Dialog>
      </ThemeScope>,
    );
    const content = custom.querySelector<HTMLElement>('[data-slot="dialog-content"]')!;
    const overlay = custom.querySelector<HTMLElement>('[data-slot="dialog-overlay"]')!;
    const carrierCss = readFileSync('src/styles/components.css', 'utf8');
    expect(content).toBeTruthy();
    expect(content.getAttribute('data-contained')).toBe('');
    expect(content.classList.contains('fixed')).toBe(false);
    expect(overlay.getAttribute('data-contained')).toBe('');
    expect(familyHas(carrierCss, '.nop-ui-dialog-content[data-contained]', 'absolute')).toBe(true);
    expect(familyHas(carrierCss, '.nop-ui-dialog-overlay', 'inset-0')).toBe(true);
    expect(hostOf()?.contains(content)).toBe(false);
    expect(content.closest('[data-slot="theme-scope"]')).toBeNull();
    custom.remove();
  });

  it('Drawer containerElement wins and keeps contained geometry', () => {
    const custom = document.createElement('div');
    document.body.appendChild(custom);
    render(
      <ThemeScope>
        <Drawer open containerElement={custom}>
          <DrawerContent>Contained drawer</DrawerContent>
        </Drawer>
      </ThemeScope>,
    );
    const popup = custom.querySelector<HTMLElement>('[data-slot="drawer-popup"]')!;
    const overlay = custom.querySelector<HTMLElement>('[data-slot="drawer-overlay"]')!;
    const carrierCss = readFileSync('src/styles/components.css', 'utf8');
    expect(custom.querySelector('[data-slot="drawer-contained-root"]')).toBeTruthy();
    expect(popup.getAttribute('data-contained')).toBe('');
    expect(popup.classList.contains('fixed')).toBe(false);
    expect(overlay.getAttribute('data-contained')).toBe('');
    expect(familyHas(carrierCss, '.nop-ui-drawer-popup[data-contained]', 'absolute')).toBe(true);
    expect(hostOf()?.contains(popup)).toBe(false);
    custom.remove();
  });

  it('DialogPortal preserves explicit container={null} waiting and explicit body precedence', () => {
    const view = render(
      <ThemeScope>
        <Dialog open>
          <DialogPortal container={null}>
            <DialogOverlay />
          </DialogPortal>
        </Dialog>
      </ThemeScope>,
    );
    expect(document.querySelector('[data-slot="dialog-overlay"]')).toBeNull();
    view.rerender(
      <ThemeScope>
        <Dialog open>
          <DialogPortal container={document.body}>
            <DialogOverlay />
          </DialogPortal>
        </Dialog>
      </ThemeScope>,
    );
    const overlay = document.querySelector<HTMLElement>('[data-slot="dialog-overlay"]');
    expect(overlay).toBeTruthy();
    expect(overlay?.closest('[data-slot="theme-scope"]')).toBeNull();
    expect(overlay?.closest('[data-slot="theme-scope-portal-host"]')).toBeNull();
  });

  it('DrawerPortal preserves explicit container={null} waiting and explicit custom precedence', () => {
    const custom = document.createElement('div');
    document.body.appendChild(custom);
    const view = render(
      <ThemeScope>
        <Drawer open>
          <DrawerPortal container={null}>
            <span data-testid="drawer-portal-child">drawer portal child</span>
          </DrawerPortal>
        </Drawer>
      </ThemeScope>,
    );
    expect(screen.queryByTestId('drawer-portal-child')).toBeNull();
    view.rerender(
      <ThemeScope>
        <Drawer open>
          <DrawerPortal container={custom}>
            <span data-testid="drawer-portal-child">drawer portal child</span>
          </DrawerPortal>
        </Drawer>
      </ThemeScope>,
    );
    expect(custom.querySelector('[data-testid="drawer-portal-child"]')).toBeTruthy();
    expect(hostOf()?.contains(screen.getByTestId('drawer-portal-child'))).toBe(false);
    custom.remove();
  });
});
