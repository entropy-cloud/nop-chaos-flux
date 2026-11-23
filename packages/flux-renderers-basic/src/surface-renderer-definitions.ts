import type {
  RendererDefinition,
} from '@nop-chaos/flux-core';
import { CommandPaletteRenderer } from './command-palette.js';
import { DialogRenderer } from './dialog.js';
import { DrawerRenderer } from './drawer.js';
import { compileOpenBinding } from './surface-open-binding.js';

import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
const surfaceEventContracts = {
  onOpen: {
    displayName: 'Open',
    description: 'Runs after the surface becomes open.',
    payload: {
      kind: 'object' as const,
      fields: {
        surfaceId: { kind: 'string' as const },
        kind: { kind: 'string' as const },
        open: { kind: 'boolean' as const },
      },
    },
  },
  onClose: {
    displayName: 'Close',
    description: 'Runs after the surface becomes closed.',
    payload: {
      kind: 'object' as const,
      fields: {
        surfaceId: { kind: 'string' as const },
        kind: { kind: 'string' as const },
        open: { kind: 'boolean' as const },
      },
    },
  },
  onConfirm: {
    displayName: 'Confirm',
    description:
      'Runs when the user activates the auto-generated Confirm button (only fires when "confirm" is truthy and "actions" is omitted).',
    payload: {
      kind: 'object' as const,
      fields: {
        surfaceId: { kind: 'string' as const },
        kind: { kind: 'string' as const },
        open: { kind: 'boolean' as const },
      },
    },
  },
};

const sizePropContract = {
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
  displayName: 'Size',
  description:
    'Preset size token. The host maps the six tiers onto the surface geometry; "full" expands to 100vw/100vh (dialog) or 100% (drawer).',
  editorType: 'select',
};

const dimensionPropContract = (displayName: string, description: string) => ({
  shape: {
    kind: 'union' as const,
    anyOf: [{ kind: 'string' as const }, { kind: 'number' as const }],
  },
  displayName,
  description,
  editorType: 'text',
});

const booleanPropContract = (displayName: string, description: string) => ({
  shape: { kind: 'boolean' as const },
  displayName,
  description,
  editorType: 'switch',
});

const stringPropContract = (displayName: string, description: string) => ({
  shape: { kind: 'string' as const },
  displayName,
  description,
  editorType: 'text',
});

const confirmPropContract = {
  shape: {
    kind: 'union' as const,
    anyOf: [{ kind: 'boolean' as const }, { kind: 'string' as const }],
  },
  displayName: 'Confirm',
  description:
    'When truthy and "actions" is omitted, auto-generates [Cancel][Confirm] buttons. Boolean true uses the i18n default; a string provides the confirm button label.',
  editorType: 'text',
};

const sharedSurfaceFields = [
  { key: 'title', kind: 'region' as const, valueFallback: true as const, regionKey: 'title' },
  { key: 'body', kind: 'region' as const, regionKey: 'body' },
  { key: 'actions', kind: 'region' as const, regionKey: 'actions' },
  { key: 'header', kind: 'region' as const, regionKey: 'header' },
  { key: 'footer', kind: 'region' as const, regionKey: 'footer' },
  { key: 'onOpen', kind: 'event' as const, contract: surfaceEventContracts.onOpen },
  { key: 'onClose', kind: 'event' as const, contract: surfaceEventContracts.onClose },
  { key: 'onConfirm', kind: 'event' as const, contract: surfaceEventContracts.onConfirm },
  { key: 'data', kind: 'prop' as const },
  compileOpenBinding,
  { key: 'defaultOpen', kind: 'prop' as const, valueType: 'boolean' as const },
  { key: 'statusPath', kind: 'prop' as const },
  { key: 'container', kind: 'prop' as const },
];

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
  fields: sharedSurfaceFields.concat([
    {
      key: 'closeOnOutsideClick',
      kind: 'prop' as const,
      valueType: 'boolean' as const,
      contract: booleanPropContract(
        'Close on outside click',
        'Closes the dialog when the overlay is clicked. Defaults to true.',
      ),
    },
    { key: 'draggable', kind: 'prop' as const, valueType: 'boolean' as const },
    { key: 'allowFullscreen', kind: 'prop' as const, valueType: 'boolean' as const },
    {
      key: 'closeOnEsc',
      kind: 'prop' as const,
      valueType: 'boolean' as const,
      contract: booleanPropContract(
        'Close on Esc',
        'Closes the dialog when the Escape key is pressed. Defaults to true.',
      ),
    },
    { key: 'size', kind: 'prop' as const, contract: sizePropContract },
    {
      key: 'width',
      kind: 'prop' as const,
      contract: dimensionPropContract(
        'Width override',
        'Explicit width (number = px, otherwise CSS length). Overrides the size-derived width when set.',
      ),
    },
    {
      key: 'height',
      kind: 'prop' as const,
      contract: dimensionPropContract(
        'Height override',
        'Explicit height (number = px, otherwise CSS length). Overrides the size-derived height when set.',
      ),
    },
    {
      key: 'showCloseButton',
      kind: 'prop' as const,
      valueType: 'boolean' as const,
      contract: booleanPropContract(
        'Show close button',
        'Renders the top-right close affordance. Defaults to true.',
      ),
    },
    {
      key: 'showMask',
      kind: 'prop' as const,
      valueType: 'boolean' as const,
      contract: booleanPropContract('Show mask', 'Renders the surface overlay mask. Defaults to true.'),
    },
    { key: 'confirm', kind: 'prop' as const, contract: confirmPropContract },
    {
      key: 'isolate',
      kind: 'prop' as const,
      valueType: 'boolean' as const,
      contract: booleanPropContract(
        'Scope isolation',
        'When true, cuts off parent scope inheritance — the dialog body only sees own data. Defaults to false.',
      ),
    },
    {
      key: 'bodyClassName',
      kind: 'prop' as const,
      contract: stringPropContract('Body className', 'className applied to DialogBody.'),
    },
    {
      key: 'headerClassName',
      kind: 'prop' as const,
      contract: stringPropContract('Header className', 'className applied to DialogHeader.'),
    },
    {
      key: 'footerClassName',
      kind: 'prop' as const,
      contract: stringPropContract('Footer className', 'className applied to DialogFooter.'),
    },
  ]),
};

export const dialogRendererBinding: RendererBinding = bindComponent(dialogRendererDefinition, DialogRenderer);

export const drawerRendererDefinition: RendererDefinition = {
  unknownPropPolicy: 'closed',
  type: 'drawer',
  displayName: 'Drawer',
  category: 'layout',
  sourcePackage: '@nop-chaos/flux-renderers-basic',
  
  componentCapabilityContracts: surfaceHandleCapabilityContracts,
  fields: sharedSurfaceFields.concat([
    { key: 'side', kind: 'prop' as const },
    {
      key: 'closeOnOutside',
      kind: 'prop' as const,
      valueType: 'boolean' as const,
      contract: booleanPropContract(
        'Close on outside click',
        'Closes the drawer when the overlay is clicked. Defaults to true. Mirrors dialog closeOnOutsideClick (E2f asymmetric-bug fix).',
      ),
    },
    {
      key: 'resizable',
      kind: 'prop' as const,
      valueType: 'boolean' as const,
      contract: booleanPropContract(
        'Resizable',
        'Renders a resize handle on the drawer edge. Local state (resets on reopen).',
      ),
    },
    {
      key: 'closeOnEsc',
      kind: 'prop' as const,
      valueType: 'boolean' as const,
      contract: booleanPropContract(
        'Close on Esc',
        'Closes the drawer when the Escape key is pressed. Defaults to true.',
      ),
    },
    { key: 'size', kind: 'prop' as const, contract: sizePropContract },
    {
      key: 'width',
      kind: 'prop' as const,
      contract: dimensionPropContract(
        'Width override',
        'Explicit width for left/right drawers (number = px, otherwise CSS length). Overrides the size-derived width.',
      ),
    },
    {
      key: 'height',
      kind: 'prop' as const,
      contract: dimensionPropContract(
        'Height override',
        'Explicit height for top/bottom drawers (number = px, otherwise CSS length). Overrides the size-derived height.',
      ),
    },
    {
      key: 'showCloseButton',
      kind: 'prop' as const,
      valueType: 'boolean' as const,
      contract: booleanPropContract(
        'Show close button',
        'Renders the surface-level close affordance. Defaults to true.',
      ),
    },
    {
      key: 'showMask',
      kind: 'prop' as const,
      valueType: 'boolean' as const,
      contract: booleanPropContract('Show mask', 'Renders the surface overlay mask. Defaults to true.'),
    },
    { key: 'confirm', kind: 'prop' as const, contract: confirmPropContract },
    {
      key: 'isolate',
      kind: 'prop' as const,
      valueType: 'boolean' as const,
      contract: booleanPropContract(
        'Scope isolation',
        'When true, cuts off parent scope inheritance — the drawer body only sees own data. Defaults to false.',
      ),
    },
    {
      key: 'bodyClassName',
      kind: 'prop' as const,
      contract: stringPropContract('Body className', 'className applied to DrawerBody.'),
    },
    {
      key: 'headerClassName',
      kind: 'prop' as const,
      contract: stringPropContract('Header className', 'className applied to DrawerHeader.'),
    },
    {
      key: 'footerClassName',
      kind: 'prop' as const,
      contract: stringPropContract('Footer className', 'className applied to DrawerFooter.'),
    },
  ]),
};

export const drawerRendererBinding: RendererBinding = bindComponent(drawerRendererDefinition, DrawerRenderer);

export const commandPaletteRendererDefinition: RendererDefinition = {
  unknownPropPolicy: 'closed',
  type: 'command-palette',
  displayName: 'Command Palette',
  category: 'layout',
  sourcePackage: '@nop-chaos/flux-renderers-basic',
  defaultSchema: { type: 'command-palette', items: [] },
  
  componentCapabilityContracts: surfaceHandleCapabilityContracts,
  fields: [
    { key: 'items', kind: 'prop' as const },
    { key: 'groups', kind: 'prop' as const },
    {
      key: 'source',
      kind: 'prop' as const,
      allowSource: true,
      // Loading/error transient state lands on props so the source-prop
      // controller's snapshot changes even when the fetched value is
      // unchanged — a failing source must re-render (to the empty state),
      // not freeze the node's prop bag. tree-controls precedent.
      sourceStateKey: 'sourceState',
    },
    {
      key: 'placeholder',
      kind: 'prop' as const,
      contract: stringPropContract(
        'Placeholder',
        'Search input placeholder text. Defaults to the i18n "search" message.',
      ),
    },
    {
      key: 'shouldFilter',
      kind: 'prop' as const,
      valueType: 'boolean' as const,
      contract: booleanPropContract(
        'Should Filter',
        'cmdk built-in query filtering. Disable to drive items with schema expressions (external filtering). Defaults to true.',
      ),
    },
    {
      key: 'emptyText',
      kind: 'prop' as const,
      contract: stringPropContract(
        'Empty text',
        'Empty state copy shown when no items match. Defaults to the i18n "no results" message.',
      ),
    },
    {
      key: 'hotkey',
      kind: 'prop' as const,
      contract: stringPropContract(
        'Hotkey',
        'Local invocation key binding, e.g. "mod+k". No-op on controlled palettes (open prop); no conflict arbitration — global keybindings are G-B2 scope.',
      ),
    },
    compileOpenBinding,
    { key: 'defaultOpen', kind: 'prop' as const, valueType: 'boolean' as const },
    { key: 'statusPath', kind: 'prop' as const },
    { key: 'container', kind: 'prop' as const },
    {
      key: 'closeOnEsc',
      kind: 'prop' as const,
      valueType: 'boolean' as const,
      contract: booleanPropContract(
        'Close on Esc',
        'Closes the palette when the Escape key is pressed. Defaults to true.',
      ),
    },
    {
      key: 'closeOnOutsideClick',
      kind: 'prop' as const,
      valueType: 'boolean' as const,
      contract: booleanPropContract(
        'Close on outside click',
        'Closes the palette when the overlay or outside area is pressed. Defaults to true.',
      ),
    },
    {
      key: 'showMask',
      kind: 'prop' as const,
      valueType: 'boolean' as const,
      contract: booleanPropContract('Show mask', 'Renders the overlay mask. Defaults to true.'),
    },
    { key: 'onOpen', kind: 'event' as const, contract: surfaceEventContracts.onOpen },
    { key: 'onClose', kind: 'event' as const, contract: surfaceEventContracts.onClose },
    {
      key: 'onCommand',
      kind: 'event' as const,
      contract: {
        displayName: 'Command',
        description:
          'Runs when a command item is executed, after the palette closes (close-then-dispatch).',
        payload: {
          kind: 'object' as const,
          fields: {
            id: { kind: 'string' as const },
            item: { kind: 'unknown' as const },
            groupId: { kind: 'string' as const },
          },
        },
      },
    },
  ],
};

export const commandPaletteRendererBinding: RendererBinding = bindComponent(commandPaletteRendererDefinition, CommandPaletteRenderer);
