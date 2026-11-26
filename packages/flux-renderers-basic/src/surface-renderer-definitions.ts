import type {
  RendererDefinition,
  Slot,
  SlotContractPair,
  SlotEventPair,
  SlotKey,
} from '@nop-chaos/flux-core';
import { CommandPaletteRenderer } from './command-palette.js';
import { DialogRenderer } from './dialog.js';
import { DrawerRenderer } from './drawer.js';
import { compileOpenBinding } from './surface-open-binding.js';

import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';


import type { CommandPaletteSchema } from './schemas.js';
const surfaceEventContracts: Record<string, SlotEventPair> = {
  onOpen: {
    payload: {
      kind: 'object' as const,
      fields: {
        surfaceId: { kind: 'string' as const },
        kind: { kind: 'string' as const },
        open: { kind: 'boolean' as const },
      },
    },
    authoring: {
      displayName: 'Open',
      description: 'Runs after the surface becomes open.',
    },
  },
  onClose: {
    payload: {
      kind: 'object' as const,
      fields: {
        surfaceId: { kind: 'string' as const },
        kind: { kind: 'string' as const },
        open: { kind: 'boolean' as const },
      },
    },
    authoring: {
      displayName: 'Close',
      description: 'Runs after the surface becomes closed.',
    },
  },
  onConfirm: {
    payload: {
      kind: 'object' as const,
      fields: {
        surfaceId: { kind: 'string' as const },
        kind: { kind: 'string' as const },
        open: { kind: 'boolean' as const },
      },
    },
    authoring: {
      displayName: 'Confirm',
      description:
        'Runs when the user activates the auto-generated Confirm button (only fires when "confirm" is truthy and "actions" is omitted).',
    },
  },
};

const sizePropContract: SlotContractPair = {
  shape: {
    kind: 'union' as const,
    anyOf: [
      { kind: 'literal' as const, value: 'xs' },
      { kind: 'literal' as const, value: 'sm' },
      { kind: 'literal' as const, value: 'md' },
      { kind: 'literal' as const, value: 'lg' },
      { kind: 'literal' as const, value: 'xl' },
      { kind: 'literal' as const, value: 'full' },
    ],
  },
  authoring: {
    displayName: 'Size',
    description:
      'Preset size token. The host maps the six tiers onto the surface geometry; "full" expands to 100vw/100vh (dialog) or 100% (drawer).',
    editorType: 'select',
  },
};

const dimensionPropContract = (displayName: string, description: string): SlotContractPair => ({
  shape: {
    kind: 'union' as const,
    anyOf: [{ kind: 'string' as const }, { kind: 'number' as const }],
  },
  authoring: {
    displayName,
    description,
    editorType: 'text',
  },
});

const booleanPropContract = (displayName: string, description: string): SlotContractPair => ({
  shape: { kind: 'boolean' as const },
  authoring: {
    displayName,
    description,
    editorType: 'switch',
  },
});

const stringPropContract = (displayName: string, description: string): SlotContractPair => ({
  shape: { kind: 'string' as const },
  authoring: {
    displayName,
    description,
    editorType: 'text',
  },
});

const confirmPropContract: SlotContractPair = {
  shape: {
    kind: 'union' as const,
    anyOf: [{ kind: 'boolean' as const }, { kind: 'string' as const }],
  },
  authoring: {
    displayName: 'Confirm',
    description:
      'When truthy and "actions" is omitted, auto-generates [Cancel][Confirm] buttons. Boolean true uses the i18n default; a string provides the confirm button label.',
    editorType: 'text',
  },
};

const sharedSurfaceSlots: Record<string, Slot> = {
  title: { key: 'title', kind: 'region', valueFallback: true, regionKey: 'title' },
  body: { key: 'body', kind: 'region', regionKey: 'body' },
  actions: { key: 'actions', kind: 'region', regionKey: 'actions' },
  header: { key: 'header', kind: 'region', regionKey: 'header' },
  footer: { key: 'footer', kind: 'region', regionKey: 'footer' },
  onOpen: { key: 'onOpen', kind: 'event', ...surfaceEventContracts.onOpen },
  onClose: { key: 'onClose', kind: 'event', ...surfaceEventContracts.onClose },
  onConfirm: { key: 'onConfirm', kind: 'event', ...surfaceEventContracts.onConfirm },
  data: { key: 'data', kind: 'prop', shape: { kind: 'unknown' } },
  open: compileOpenBinding,
  defaultOpen: { key: 'defaultOpen', kind: 'prop', shape: { kind: 'boolean' } },
  statusPath: { key: 'statusPath', kind: 'prop', shape: { kind: 'unknown' } },
  container: { key: 'container', kind: 'prop', shape: { kind: 'unknown' } },
};

const surfaceHandleCapabilityContracts = [
  {
    id: 'open',
    displayName: 'Open',
    description:
      'Open the declarative surface. No-op when already open or when the surface is externally controlled via the `open` prop; returns { ok: true, skipped: true } in those cases.',
  },
  {
    id: 'close',
    displayName: 'Close',
    description:
      'Close the declarative surface. No-op when already closed or when the surface is externally controlled via the `open` prop; returns { ok: true, skipped: true } in those cases.',
  },
  {
    id: 'toggle',
    displayName: 'Toggle',
    description:
      'Toggle the declarative surface open/close state. No-op when the surface is externally controlled via the `open` prop; returns { ok: true, skipped: true } in that case.',
  },
] as const;

export const dialogRendererDefinition: RendererDefinition = {
  unknownPropPolicy: 'closed',
  type: 'dialog',
  displayName: 'Dialog',
  category: 'layout',
  sourcePackage: '@nop-chaos/flux-renderers-basic',
  componentCapabilityContracts: surfaceHandleCapabilityContracts,
  slots: {
    ...sharedSurfaceSlots,
    closeOnOutsideClick: {
      key: 'closeOnOutsideClick',
      kind: 'prop',
      ...booleanPropContract(
        'Close on outside click',
        'Closes the dialog when the overlay is clicked. Defaults to true.',
      ),
    },
    draggable: {
      key: 'draggable',
      kind: 'prop' as const,
      shape: { kind: 'boolean' },
    },
    allowFullscreen: {
      key: 'allowFullscreen',
      kind: 'prop' as const,
      shape: { kind: 'boolean' },
    },
    closeOnEsc: {
      key: 'closeOnEsc',
      kind: 'prop',
      ...booleanPropContract(
        'Close on Esc',
        'Closes the dialog when the Escape key is pressed. Defaults to true.',
      ),
    },
    size: {
      key: 'size',
      kind: 'prop',
      ...sizePropContract,
    },
    width: {
      key: 'width',
      kind: 'prop',
      ...dimensionPropContract(
        'Width override',
        'Explicit width (number = px, otherwise CSS length). Overrides the size-derived width when set.',
      ),
    },
    height: {
      key: 'height',
      kind: 'prop',
      ...dimensionPropContract(
        'Height override',
        'Explicit height (number = px, otherwise CSS length). Overrides the size-derived height when set.',
      ),
    },
    showCloseButton: {
      key: 'showCloseButton',
      kind: 'prop',
      ...booleanPropContract(
        'Show close button',
        'Renders the top-right close affordance. Defaults to true.',
      ),
    },
    showMask: {
      key: 'showMask',
      kind: 'prop',
      ...booleanPropContract('Show mask', 'Renders the surface overlay mask. Defaults to true.'),
    },
    confirm: {
      key: 'confirm',
      kind: 'prop',
      ...confirmPropContract,
    },
    isolate: {
      key: 'isolate',
      kind: 'prop',
      ...booleanPropContract(
        'Scope isolation',
        'When true, cuts off parent scope inheritance — the dialog body only sees own data. Defaults to false.',
      ),
    },
    bodyClassName: {
      key: 'bodyClassName',
      kind: 'prop',
      ...stringPropContract('Body className', 'className applied to DialogBody.'),
    },
    headerClassName: {
      key: 'headerClassName',
      kind: 'prop',
      ...stringPropContract('Header className', 'className applied to DialogHeader.'),
    },
    footerClassName: {
      key: 'footerClassName',
      kind: 'prop',
      ...stringPropContract('Footer className', 'className applied to DialogFooter.'),
    },
  } satisfies Record<string, Slot>,
};

export const dialogRendererBinding: RendererBinding = bindComponent(
  dialogRendererDefinition,
  DialogRenderer,
);

export const drawerRendererDefinition: RendererDefinition = {
  unknownPropPolicy: 'closed',
  type: 'drawer',
  displayName: 'Drawer',
  category: 'layout',
  sourcePackage: '@nop-chaos/flux-renderers-basic',

  componentCapabilityContracts: surfaceHandleCapabilityContracts,
  slots: {
    ...sharedSurfaceSlots,
    side: {
      key: 'side',
      kind: 'prop' as const,
      shape: { kind: 'unknown' },
    },
    closeOnOutside: {
      key: 'closeOnOutside',
      kind: 'prop',
      ...booleanPropContract(
        'Close on outside click',
        'Closes the drawer when the overlay is clicked. Defaults to true. Mirrors dialog closeOnOutsideClick (E2f asymmetric-bug fix).',
      ),
    },
    resizable: {
      key: 'resizable',
      kind: 'prop',
      ...booleanPropContract(
        'Resizable',
        'Renders a resize handle on the drawer edge. Local state (resets on reopen).',
      ),
    },
    closeOnEsc: {
      key: 'closeOnEsc',
      kind: 'prop',
      ...booleanPropContract(
        'Close on Esc',
        'Closes the drawer when the Escape key is pressed. Defaults to true.',
      ),
    },
    size: {
      key: 'size',
      kind: 'prop',
      ...sizePropContract,
    },
    width: {
      key: 'width',
      kind: 'prop',
      ...dimensionPropContract(
        'Width override',
        'Explicit width for left/right drawers (number = px, otherwise CSS length). Overrides the size-derived width.',
      ),
    },
    height: {
      key: 'height',
      kind: 'prop',
      ...dimensionPropContract(
        'Height override',
        'Explicit height for top/bottom drawers (number = px, otherwise CSS length). Overrides the size-derived height.',
      ),
    },
    showCloseButton: {
      key: 'showCloseButton',
      kind: 'prop',
      ...booleanPropContract(
        'Show close button',
        'Renders the surface-level close affordance. Defaults to true.',
      ),
    },
    showMask: {
      key: 'showMask',
      kind: 'prop',
      ...booleanPropContract('Show mask', 'Renders the surface overlay mask. Defaults to true.'),
    },
    confirm: {
      key: 'confirm',
      kind: 'prop',
      ...confirmPropContract,
    },
    isolate: {
      key: 'isolate',
      kind: 'prop',
      ...booleanPropContract(
        'Scope isolation',
        'When true, cuts off parent scope inheritance — the drawer body only sees own data. Defaults to false.',
      ),
    },
    bodyClassName: {
      key: 'bodyClassName',
      kind: 'prop',
      ...stringPropContract('Body className', 'className applied to DrawerBody.'),
    },
    headerClassName: {
      key: 'headerClassName',
      kind: 'prop',
      ...stringPropContract('Header className', 'className applied to DrawerHeader.'),
    },
    footerClassName: {
      key: 'footerClassName',
      kind: 'prop',
      ...stringPropContract('Footer className', 'className applied to DrawerFooter.'),
    },
  } satisfies Record<string, Slot>,
};

export const drawerRendererBinding: RendererBinding = bindComponent(
  drawerRendererDefinition,
  DrawerRenderer,
);

export const commandPaletteRendererDefinition: RendererDefinition = {
  unknownPropPolicy: 'closed',
  type: 'command-palette',
  displayName: 'Command Palette',
  category: 'layout',
  sourcePackage: '@nop-chaos/flux-renderers-basic',
  defaultSchema: { type: 'command-palette', items: [] },

  componentCapabilityContracts: surfaceHandleCapabilityContracts,
  slots: {
    items: {
      key: 'items',
      kind: 'prop' as const,
      shape: { kind: 'unknown' },
    },
    groups: {
      key: 'groups',
      kind: 'prop' as const,
      shape: { kind: 'unknown' },
    },
    source: {
      key: 'source',
      kind: 'prop' as const,
      shape: { kind: 'unknown' },
      allowSource: true,
      sourceStateKey: 'sourceState',
    },
    placeholder: {
      key: 'placeholder',
      kind: 'prop',
      ...stringPropContract(
        'Placeholder',
        'Search input placeholder text. Defaults to the i18n "search" message.',
      ),
    },
    shouldFilter: {
      key: 'shouldFilter',
      kind: 'prop',
      ...booleanPropContract(
        'Should Filter',
        'cmdk built-in query filtering. Disable to drive items with schema expressions (external filtering). Defaults to true.',
      ),
    },
    emptyText: {
      key: 'emptyText',
      kind: 'prop',
      ...stringPropContract(
        'Empty text',
        'Empty state copy shown when no items match. Defaults to the i18n "no results" message.',
      ),
    },
    hotkey: {
      key: 'hotkey',
      kind: 'prop',
      ...stringPropContract(
        'Hotkey',
        'Local invocation key binding, e.g. "mod+k". No-op on controlled palettes (open prop); no conflict arbitration — global keybindings are G-B2 scope.',
      ),
    },
    open: compileOpenBinding,
    defaultOpen: {
      key: 'defaultOpen',
      kind: 'prop' as const,
      shape: { kind: 'boolean' },
    },
    statusPath: {
      key: 'statusPath',
      kind: 'prop' as const,
      shape: { kind: 'unknown' },
    },
    container: {
      key: 'container',
      kind: 'prop' as const,
      shape: { kind: 'unknown' },
    },
    closeOnEsc: {
      key: 'closeOnEsc',
      kind: 'prop',
      ...booleanPropContract(
        'Close on Esc',
        'Closes the palette when the Escape key is pressed. Defaults to true.',
      ),
    },
    closeOnOutsideClick: {
      key: 'closeOnOutsideClick',
      kind: 'prop',
      ...booleanPropContract(
        'Close on outside click',
        'Closes the palette when the overlay or outside area is pressed. Defaults to true.',
      ),
    },
    showMask: {
      key: 'showMask',
      kind: 'prop',
      ...booleanPropContract('Show mask', 'Renders the overlay mask. Defaults to true.'),
    },
    onOpen: {
      key: 'onOpen',
      kind: 'event',
      ...surfaceEventContracts.onOpen,
    },
    onClose: {
      key: 'onClose',
      kind: 'event',
      ...surfaceEventContracts.onClose,
    },
    onCommand: {
      key: 'onCommand',
      kind: 'event' as const,
      payload: {
        kind: 'object' as const,
        fields: {
          id: { kind: 'string' as const },
          item: { kind: 'unknown' as const },
          groupId: { kind: 'string' as const },
        },
      },
      authoring: {
        displayName: 'Command',
        description:
          'Runs when a command item is executed, after the palette closes (close-then-dispatch).',
      },
    },
  } satisfies Record<SlotKey<CommandPaletteSchema>, Slot>,
};

export const commandPaletteRendererBinding: RendererBinding = bindComponent(
  commandPaletteRendererDefinition,
  CommandPaletteRenderer,
);
