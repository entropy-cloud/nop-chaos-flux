import type { RendererDefinition, Slot, SlotKey } from '@nop-chaos/flux-core';
import { TabsRenderer } from './tabs.js';

import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import type { TabsSchema } from './schemas.js';
export const tabsRendererDefinition: RendererDefinition = {
  unknownPropPolicy: 'closed',

  type: 'tabs',
  displayName: 'Tabs',
  category: 'layout',
  sourcePackage: '@nop-chaos/flux-renderers-basic',
  componentCapabilityContracts: [
    {
      id: 'setValue',
      displayName: 'Set Value',
      description: 'Set the active tab value on the current tabs instance.',
      args: {
        kind: 'object',
        fields: {
          value: { kind: 'unknown' },
        },
        optional: ['value'],
      },
      result: { kind: 'unknown' },
    },
    {
      id: 'getValue',
      displayName: 'Get Value',
      description: 'Read the current active tab value.',
      result: { kind: 'string' },
    },
    {
      id: 'addTab',
      displayName: 'Add Tab',
      description:
        'Insert a tab item (value auto-generated when absent; out-of-range index appends). Refused under controlled items ownership.',
      args: {
        kind: 'object',
        fields: {
          item: { kind: 'object', fields: {} },
          index: { kind: 'number' },
        },
        optional: ['index'],
      },
      result: { kind: 'unknown' },
    },
    {
      id: 'removeTab',
      displayName: 'Remove Tab',
      description:
        'Remove the tab item by value; removing the active tab migrates the active pointer (nearest-right → nearest-left). The last remaining tab is guarded.',
      args: {
        kind: 'object',
        fields: {
          value: { kind: 'string' },
        },
      },
      result: { kind: 'unknown' },
    },
    {
      id: 'renameTab',
      displayName: 'Rename Tab',
      description: 'Rename the tab item identified by value (blank titles are refused).',
      args: {
        kind: 'object',
        fields: {
          value: { kind: 'string' },
          title: { kind: 'string' },
        },
      },
      result: { kind: 'unknown' },
    },
    {
      id: 'moveTab',
      displayName: 'Move Tab',
      description:
        'Move the tab item identified by value to a target index (clamped to the collection bounds).',
      args: {
        kind: 'object',
        fields: {
          value: { kind: 'string' },
          toIndex: { kind: 'number' },
        },
      },
      result: { kind: 'unknown' },
    },
  ],
  slots: {
    toolbar: {
      key: 'toolbar',
      kind: 'region',
      regionKey: 'toolbar',
    },
    onChange: {
      key: 'onChange',
      kind: 'event',
    },
    items: {
      key: 'items',
      kind: 'prop',
      shape: {
        kind: 'array',
        item: {
          kind: 'schema-definition',
          fieldRules: {
            title: {
              kind: 'region',
              allowSource: true,
              regionKey: 'titleRegionKey',
              params: ['item', 'index', 'key'],
            },
            body: {
              kind: 'region',
              regionKey: 'bodyRegionKey',
              params: ['item', 'index', 'key'],
            },
            toolbar: {
              kind: 'region',
              regionKey: 'toolbarRegionKey',
              params: ['item', 'index', 'key'],
            },
            disabled: 'prop',
          },
        },
      },
      authoring: {
        displayName: 'Items',
        description:
          'Tab item collection. Each item carries title (region) / body / toolbar regions plus key/disabled flags.',
        editorType: 'object-array',
      },
    },
    value: {
      key: 'value',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    defaultValue: {
      key: 'defaultValue',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    valueOwnership: {
      key: 'valueOwnership',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    valueStatePath: {
      key: 'valueStatePath',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    statusPath: {
      key: 'statusPath',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    mountOnEnter: {
      key: 'mountOnEnter',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    unmountOnExit: {
      key: 'unmountOnExit',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    orientation: {
      key: 'orientation',
      kind: 'prop',
      shape: {
        kind: 'union',
        anyOf: [
          { kind: 'literal', value: 'horizontal' },
          { kind: 'literal', value: 'vertical' },
        ],
      },
      authoring: {
        displayName: 'Orientation',
        editorType: 'select',
        defaultValue: 'horizontal',
      },
    },
    variant: {
      key: 'variant',
      kind: 'prop',
      shape: {
        kind: 'union',
        anyOf: [
          { kind: 'literal', value: 'default' },
          { kind: 'literal', value: 'line' },
        ],
      },
      authoring: {
        displayName: 'Variant',
        editorType: 'select',
        defaultValue: 'default',
      },
    },
    tabsMode: {
      key: 'tabsMode',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    sidePosition: {
      key: 'sidePosition',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    closable: {
      key: 'closable',
      kind: 'prop',
      shape: { kind: 'boolean' },
    },
    draggable: {
      key: 'draggable',
      kind: 'prop',
      shape: { kind: 'boolean' },
    },
    addable: {
      key: 'addable',
      kind: 'prop',
      shape: { kind: 'boolean' },
    },
    itemsOwnership: {
      key: 'itemsOwnership',
      kind: 'prop',
      shape: {
        kind: 'union',
        anyOf: [
          { kind: 'literal', value: 'local' },
          { kind: 'literal', value: 'controlled' },
          { kind: 'literal', value: 'scope' },
        ],
      },
      authoring: {
        displayName: 'Items Ownership',
        description:
          'Collection ownership axis for view management. local: component-session collection after the first management mutation; scope: mutations write back to itemsStatePath; controlled: mutations are refused.',
        editorType: 'select',
        defaultValue: 'local',
      },
    },
    itemsStatePath: {
      key: 'itemsStatePath',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: {
        displayName: 'Items State Path',
        description:
          "Scope read/write path for the tab item collection under itemsOwnership: 'scope'.",
        editorType: 'expression',
      },
    },
    contentClassName: {
      key: 'contentClassName',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    toolbarClassName: {
      key: 'toolbarClassName',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    onTabAdd: {
      key: 'onTabAdd',
      kind: 'event',
    },
    onTabClose: {
      key: 'onTabClose',
      kind: 'event',
    },
    onTabRename: {
      key: 'onTabRename',
      kind: 'event',
    },
    onTabMove: {
      key: 'onTabMove',
      kind: 'event',
    },
  } satisfies Record<SlotKey<TabsSchema>, Slot>,
};

export const tabsRendererBinding: RendererBinding = bindComponent(
  tabsRendererDefinition,
  TabsRenderer,
);
